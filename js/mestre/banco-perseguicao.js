// CHUVA DE NEON — banco-perseguicao (recortado do antigo mestre.js)
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, set, get, update, push, remove, onValue } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { caminhoMesa } from "../base/mesa.js?v=20270101-concentracao1";
import { vencedorPerseguicao } from "../veiculos/regras-veiculos-uso.js?v=20270101-concentracao1";
import { bairroPerseguicao } from "../dados/dados-manual.js?v=20270101-concentracao1";


// =====================================================================
// GERENCIADOR DE PERSEGUIÇÃO — Fase 7 do plano (ver
// plano-veiculos-fase2.txt, seção "FASE 7"), construído em sub-fases
// incrementais (mesmo espírito de plano-veiculos-fase6-NOTA.txt):
// 7a estrutura de dados + iniciar/encerrar, 7b teste de pontuação por
// volta, 7c rota de fuga, 7d (Manobra da Fase 4 como ação de volta +
// anúncio do vencedor ao fim das voltas necessárias) — todas já
// implementadas abaixo.
//
// Arquitetura: nó PRÓPRIO `perseguicaoAtiva`, singleton por mesa — MESMO
// padrão de combateAtivo (onValue em tempo real, participantes
// keyed por id), mas em nó separado de propósito: perseguição tem
// regras de turno bem diferentes de combate (não é ordem de
// iniciativa attack/defesa, é "todo mundo testa Dirigir Veículos por
// volta e acumula pontos" — ver plano-veiculos-fase2.txt).
//
// Formato de perseguicaoAtiva:
//   ativo:              bool
//   cenarioId:          string — de qual cenário essa perseguição saiu
//                        (o botão "Iniciar" só aparece com 2+ veículos
//                        presentes nele, ver montarDetalheCenario em
//                        ficha.js), só informativo aqui.
//   bairro:             chave de BAIRROS_PERSEGUICAO (dados-manual.js)
//   voltasNecessarias:  number — copiado do bairro no momento de
//                        iniciar (não muda se a tabela for editada
//                        depois, igual custo de item comprado)
//   voltaAtual:         number, começa em 1
//   participantes: {
//     {participanteId}: {
//       tipo: "ficha" | "npc", refId, nome,
//       veiculoId,              // qual veículo esse piloto usa
//       lado: "perseguido" | "perseguidor",
//       pontos: number,         // 0 ao entrar
//       agiuNestaVolta: bool    // já testou/tentou algo nesta volta
//     }
//   }
//   log: {}                     // {entryId}: {volta, participanteId,
//                                // resultado, pontos, texto} — Fase 7b
//                                // (tentativa de rota de fuga, Fase 7c,
//                                // grava tipo:"rota_fuga" + sucesso no
//                                // lugar de pontos)
//   rotasFuga: { perseguido: number, perseguidor: number } // Fase 7c —
//                                // contador de rotas ENCONTRADAS (só
//                                // sucesso soma), consumido por
//                                // vencedorPerseguicao (regras.js)
//   resultadoFinal: { vencedor, pontosPerseguido, pontosPerseguidor } |
//                                // undefined — Fase 7d: gravado por
//                                // aplicarAvancoOuFimDeVolta assim que
//                                // voltaAtual passaria de
//                                // voltasNecessarias. Presença deste
//                                // campo é o sinal (ficha.js/mestre.js)
//                                // de que a corrida acabou e só falta o
//                                // Mestre clicar "Encerrar" pra zerar o nó.
// =====================================================================

export function ouvirPerseguicaoAtiva(callback) {
    return onValue(ref(db, caminhoMesa("perseguicaoAtiva")), (snap) => {
        callback(snap.exists() ? snap.val() : { ativo: false, participantes: {} });
    });
}

// Inicia uma perseguição/corrida ligada a um cenário. `participantesEntrada`
// é um array de { tipo, refId, nome, veiculoId, lado } montado pelo
// Mestre no mini-formulário (ver montarFormularioIniciarPerseguicao em
// ficha.js) — cada um vira uma entrada em perseguicaoAtiva/participantes
// com pontos: 0. Precisa de pelo menos 1 perseguido e 1 perseguidor
// (a checagem de "2+ veículos no cenário" já foi feita na UI antes de
// mostrar o botão — aqui é só a validação mínima de novo, por segurança,
// já que nada impede chamar esta função fora da UI normal).
export async function iniciarPerseguicao(cenarioId, bairroKey, participantesEntrada) {
    if (!Array.isArray(participantesEntrada) || participantesEntrada.length < 2) {
        throw new Error("Selecione pelo menos 2 pilotos pra iniciar a perseguição.");
    }
    const temPerseguido = participantesEntrada.some(p => p.lado === "perseguido");
    const temPerseguidor = participantesEntrada.some(p => p.lado === "perseguidor");
    if (!temPerseguido || !temPerseguidor) {
        throw new Error("Precisa de pelo menos um perseguido e um perseguidor.");
    }

    const bairro = bairroPerseguicao(bairroKey);
    if (!bairro) throw new Error("Bairro inválido.");

    const participantes = {};
    participantesEntrada.forEach(p => {
        const novaRef = push(ref(db, caminhoMesa("perseguicaoAtiva/participantes")));
        participantes[novaRef.key] = {
            tipo: p.tipo, refId: p.refId, nome: p.nome || p.refId,
            veiculoId: p.veiculoId || null,
            lado: p.lado,
            pontos: 0,
            agiuNestaVolta: false
        };
    });

    await set(ref(db, caminhoMesa("perseguicaoAtiva")), {
        ativo: true,
        cenarioId,
        bairro: bairroKey,
        voltasNecessarias: bairro.voltas,
        voltaAtual: 1,
        participantes,
        log: {},
        // Contador de rotas de fuga ENCONTRADAS (sucesso no teste de
        // Velocidade), por lado — Fase 7c. Alimenta vencedorPerseguicao
        // (regras.js) direto no formato que ela já espera:
        // { perseguido: number, perseguidor: number }.
        rotasFuga: { perseguido: 0, perseguidor: 0 }
    });
}

// Tira um piloto da perseguição em andamento (ex.: capotou e saiu de
// cena) sem encerrar a perseguição inteira pros outros.
export async function removerParticipantePerseguicao(participanteId) {
    await remove(ref(db, caminhoMesa(`perseguicaoAtiva/participantes/${participanteId}`)));
}

// Encerra a perseguição (mesmo padrão de encerrarCombate — zera o nó
// inteiro, não guarda histórico depois de encerrado).
export async function encerrarPerseguicao() {
    await set(ref(db, caminhoMesa("perseguicaoAtiva")), { ativo: false, participantes: {} });
}

// ---- Fase 7d: avançar volta ou encerrar a corrida ----
//
// Chamada por registrarPontosPerseguicao e
// registrarTentativaRotaFugaPerseguicao depois de marcar
// `agiuNestaVolta` de quem acabou de agir (Testar Dirigir Veículos,
// Rota de Fuga, ou Manobra — Fase 4 integrada como ação de volta desde
// esta sub-fase). `participantesAtualizados` já reflete o efeito desta
// ação (pontos somados ou agiuNestaVolta marcado) — os dois chamadores
// montam essa cópia atualizada porque o snapshot lido no início da
// função ainda não tem a mudança que está sendo gravada agora.
// `rotasFugaAtualizado` idem, já refletindo incremento se houver.
//
// Se nem todo mundo já agiu nesta volta, não faz nada (a volta
// continua). Se todo mundo já agiu:
//   - ainda faltam voltas → avança voltaAtual e reseta agiuNestaVolta
//     de todo mundo pra rodada seguinte (mesmo comportamento das Fases
//     7b/7c antes desta sub-fase);
//   - a próxima volta passaria de voltasNecessarias → a corrida acabou:
//     calcula o vencedor (vencedorPerseguicao, regras.js) e grava em
//     perseguicaoAtiva/resultadoFinal + uma linha de log anunciando o
//     resultado. NÃO avança voltaAtual além do necessário nem zera o
//     nó sozinha — o Mestre confere o card e clica "Encerrar Perseguição"
//     (encerrarPerseguicao, já existente) quando quiser, igual ao fim
//     de combate.
function aplicarAvancoOuFimDeVolta(estado, participantesAtualizados, rotasFugaAtualizado, atualizacoes) {
    const todosAgiram = Object.values(participantesAtualizados).every(p => !!p.agiuNestaVolta);
    if (!todosAgiram) return;

    const proximaVolta = (Number(estado.voltaAtual) || 1) + 1;
    const voltasNecessarias = Number(estado.voltasNecessarias) || null;

    if (voltasNecessarias && proximaVolta > voltasNecessarias) {
        const resultado = vencedorPerseguicao({ participantes: participantesAtualizados }, rotasFugaAtualizado);
        atualizacoes[caminhoMesa("perseguicaoAtiva/resultadoFinal")] = resultado;

        const novaRefLog = push(ref(db, caminhoMesa("perseguicaoAtiva/log")));
        const rotuloVencedor = resultado.vencedor === "empate"
            ? "empate"
            : (resultado.vencedor === "perseguido" ? "o(s) perseguido(s)" : "o(s) perseguidor(es)");
        atualizacoes[caminhoMesa(`perseguicaoAtiva/log/${novaRefLog.key}`)] = {
            volta: estado.voltaAtual || 1,
            tipo: "resultado_final",
            texto: `Fim da corrida — venceu ${rotuloVencedor} (${resultado.pontosPerseguido} perseguido x ${resultado.pontosPerseguidor} perseguidor).`
        };
        return;
    }

    atualizacoes[caminhoMesa("perseguicaoAtiva/voltaAtual")] = proximaVolta;
    Object.keys(participantesAtualizados).forEach(pid => {
        atualizacoes[caminhoMesa(`perseguicaoAtiva/participantes/${pid}/agiuNestaVolta`)] = false;
    });
}

// ---- Fase 7b: teste de pontuação por volta ----
//
// Registra o resultado de "Testar Dirigir Veículos" (ou de uma Manobra
// rolada DENTRO de uma perseguição ativa — Fase 7d, ver
// resolverManobraVeiculo em ficha.js) de UM piloto na volta atual: soma
// `pontosGanhos` (já calculado por pontosPorResultadoTesteFuga,
// regras.js — quem chama decide, esta função só grava) em
// participantes/{id}/pontos, marca `agiuNestaVolta: true` pra ele, e
// grava uma linha de log. `origemTexto`, se informado (ex.: "Manobra:
// Drift"), substitui o texto padrão "Testar Dirigir Veículos" no log —
// só pra deixar claro de onde veio a pontuação. Delega em
// aplicarAvancoOuFimDeVolta a decisão de avançar a volta ou encerrar a
// corrida quando todo mundo já tiver agido.
export async function registrarPontosPerseguicao(participanteId, pontosGanhos, resultadoBruto, origemTexto = null) {
    const snap = await get(ref(db, caminhoMesa("perseguicaoAtiva")));
    if (!snap.exists() || !snap.val().ativo) throw new Error("Nenhuma perseguição ativa no momento.");
    const estado = snap.val();
    if (estado.resultadoFinal) throw new Error("Essa corrida já acabou — peça pro Mestre encerrar a perseguição antes de agir de novo.");
    const participantes = estado.participantes || {};
    if (!participantes[participanteId]) throw new Error("Você não está mais na perseguição.");

    const pontosAtuais = Number(participantes[participanteId].pontos) || 0;
    const atualizacoes = {};
    atualizacoes[caminhoMesa(`perseguicaoAtiva/participantes/${participanteId}/pontos`)] = pontosAtuais + (Number(pontosGanhos) || 0);
    atualizacoes[caminhoMesa(`perseguicaoAtiva/participantes/${participanteId}/agiuNestaVolta`)] = true;

    const novaRefLog = push(ref(db, caminhoMesa("perseguicaoAtiva/log")));
    atualizacoes[caminhoMesa(`perseguicaoAtiva/log/${novaRefLog.key}`)] = {
        volta: estado.voltaAtual || 1,
        participanteId,
        resultado: Number(resultadoBruto) || 0,
        pontos: Number(pontosGanhos) || 0,
        texto: `${participantes[participanteId].nome}${origemTexto ? ` (${origemTexto})` : ""}: resultado ${Number(resultadoBruto) || 0} → +${Number(pontosGanhos) || 0} ponto(s)`
    };

    // Cópia local já refletindo pontos + agiuNestaVolta desta ação —
    // participantes[pid] sempre existe aqui, já que a lista vem do
    // próprio snapshot lido acima.
    const participantesAtualizados = {};
    Object.entries(participantes).forEach(([pid, p]) => {
        participantesAtualizados[pid] = pid === participanteId
            ? { ...p, pontos: pontosAtuais + (Number(pontosGanhos) || 0), agiuNestaVolta: true }
            : p;
    });
    aplicarAvancoOuFimDeVolta(estado, participantesAtualizados, estado.rotasFuga || { perseguido: 0, perseguidor: 0 }, atualizacoes);

    await update(ref(db), atualizacoes);
}

// ---- Fase 7c: rota de fuga ----
//
// Registra o resultado de "Tentar Rota de Fuga" de UM piloto na volta
// atual: diferente de registrarPontosPerseguicao (Fase 7b), NÃO soma
// pontos — "abre mão da pontuação da volta" (plano-veiculos-fase2.txt,
// Fase 7) — só marca `agiuNestaVolta: true` (a tentativa consome a ação
// da volta do mesmo jeito) e, se `sucesso`, incrementa
// perseguicaoAtiva/rotasFuga/{lado} em 1 (contador que
// vencedorPerseguicao, regras.js, já sabe ler desde a Fase 7a — só
// faltava quem gravasse). Mesma lógica de avanço/fim de volta de
// registrarPontosPerseguicao, via aplicarAvancoOuFimDeVolta (Fase 7d).
export async function registrarTentativaRotaFugaPerseguicao(participanteId, sucesso, resultadoBruto) {
    const snap = await get(ref(db, caminhoMesa("perseguicaoAtiva")));
    if (!snap.exists() || !snap.val().ativo) throw new Error("Nenhuma perseguição ativa no momento.");
    const estado = snap.val();
    if (estado.resultadoFinal) throw new Error("Essa corrida já acabou — peça pro Mestre encerrar a perseguição antes de agir de novo.");
    const participantes = estado.participantes || {};
    const participante = participantes[participanteId];
    if (!participante) throw new Error("Você não está mais na perseguição.");

    const atualizacoes = {};
    atualizacoes[caminhoMesa(`perseguicaoAtiva/participantes/${participanteId}/agiuNestaVolta`)] = true;

    const rotasFugaAtualizado = { ...(estado.rotasFuga || { perseguido: 0, perseguidor: 0 }) };
    if (sucesso) {
        rotasFugaAtualizado[participante.lado] = (Number(rotasFugaAtualizado[participante.lado]) || 0) + 1;
        atualizacoes[caminhoMesa(`perseguicaoAtiva/rotasFuga/${participante.lado}`)] = rotasFugaAtualizado[participante.lado];
    }

    const novaRefLog = push(ref(db, caminhoMesa("perseguicaoAtiva/log")));
    atualizacoes[caminhoMesa(`perseguicaoAtiva/log/${novaRefLog.key}`)] = {
        volta: estado.voltaAtual || 1,
        participanteId,
        tipo: "rota_fuga",
        resultado: Number(resultadoBruto) || 0,
        sucesso: !!sucesso,
        texto: `${participante.nome}: tentou rota de fuga, resultado ${Number(resultadoBruto) || 0} → ${sucesso ? "✅ encontrou (abriu mão da pontuação da volta)" : "❌ não encontrou (abriu mão da pontuação da volta)"}`
    };

    const participantesAtualizados = {};
    Object.entries(participantes).forEach(([pid, p]) => {
        participantesAtualizados[pid] = pid === participanteId ? { ...p, agiuNestaVolta: true } : p;
    });
    aplicarAvancoOuFimDeVolta(estado, participantesAtualizados, rotasFugaAtualizado, atualizacoes);

    await update(ref(db), atualizacoes);
}

// Override manual do Mestre — avança a volta e reseta quem já agiu,
// mesmo que nem todo mundo tenha testado ainda (ex.: um jogador ausente
// da mesa naquela rodada e o Mestre não quer travar os outros).
export async function avancarVoltaManualPerseguicao() {
    const snap = await get(ref(db, caminhoMesa("perseguicaoAtiva")));
    if (!snap.exists() || !snap.val().ativo) return;
    const estado = snap.val();
    const atualizacoes = { [caminhoMesa("perseguicaoAtiva/voltaAtual")]: (Number(estado.voltaAtual) || 1) + 1 };
    Object.keys(estado.participantes || {}).forEach(pid => {
        atualizacoes[caminhoMesa(`perseguicaoAtiva/participantes/${pid}/agiuNestaVolta`)] = false;
    });
    await update(ref(db), atualizacoes);
}
