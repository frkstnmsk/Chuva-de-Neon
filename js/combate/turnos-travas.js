// CHUVA DE NEON — turnos-travas (recortado do antigo ficha.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { renderizarReacaoPendente } from "../mestre/acoes-pendentes.js?v=20270101-concentracao1";
import { somaModificadoresPara } from "../ficha/regras-modificadores.js?v=20270101-concentracao1";
import { calcularDificuldadeDefesaJogador } from "./regras-ataque.js?v=20270101-concentracao1";
import { bonusEsquivaBoxe, PERICIAS_APARAR } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { carregarAlvo } from "./alvo.js?v=20270101-concentracao1";
import { el, toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { modificadorDePericiaComPenalidade } from "../pericias/rolagem-testes.js?v=20270101-concentracao1";


// Mostra o modal de Esquiva/Bloqueio pra quem RECEBEU o golpe (não pra
// quem atacou) — é o mesmo estado de combate sincronizado em tempo real
// pra todo mundo, então cada cliente decide localmente se essa reação
// pendente é "sua" (participanteId bate com a própria ficha) ou se é de
// um NPC (nesse caso, o Mestre resolve). O Mestre também vê/responde
// como reforço, caso o jogador-alvo não esteja com a aba aberta.
export function avaliarReacaoPendente() {
    const r = estado.combateAtivoCache && estado.combateAtivoCache.reacaoPendente;
    if (!r) {
        el.modalReacaoDefesa.classList.remove("active");
        return;
    }
    const souOAlvo = !estado.isMestre && meuParticipanteIdCombate() === r.participanteId;
    if (!souOAlvo && !estado.isMestre) {
        el.modalReacaoDefesa.classList.remove("active");
        return;
    }
    // Mestre que dispensou o modal desta reação responde pelo cartão do
    // Painel de Ações Pendentes / Gerenciador de Combate.
    if (estado.isMestre && estado.reacaoModalDispensada === r.timestamp) {
        el.modalReacaoDefesa.classList.remove("active");
        return;
    }
    renderizarReacaoPendente(r);
}

// renderizarReacaoPendente foi movida pra mestre/acoes-pendentes.js
// no Passo 26 do plano de modularização de ficha.js — ver import no
// topo deste arquivo.

// Modificador (d20 + isso) do teste de Esquivar de quem RECEBEU o golpe
// (manual: Agilidade vs. dificuldade = pontuação do ataque sofrido).
// Mesma fórmula de Agilidade de combate usada em
// calcularStatsCombateParticipante (mestre.js) — penalidade de Machucado/
// Muito Machucado (estadoSaude) E de Exausto/Crítico (estadoEnergia), já
// que Agilidade é um teste físico igual iniciativa. Soma o bônus passivo
// de Boxe (manual pg. 22: +2 esquivando de golpe desarmado, +1 de arma
// branca — ver bonusEsquivaBoxe em dados-manual.js) quando o alvo tem a
// perícia, escolhendo o valor certo conforme `ataqueArmaBranca`. NPC
// "rápido" usa a Agilidade solta cadastrada nele (sem perícias, então
// nunca tem Boxe).
export async function calcularModEsquivarParticipante(alvoTipo, alvoRefId, ataqueArmaBranca) {
    const alvo = await carregarAlvo(alvoTipo, alvoRefId);
    if (!alvo) return 0;
    const testesFisicos = somaModificadoresPara("testes_fisicos", alvo.modificadores);
    if (!alvo.ficha) return (Number(alvo.raw.agilidade) || 0) + somaModificadoresPara("secundario:agilidade", alvo.modificadores) + testesFisicos;
    const modAgilidade = Math.round(alvo.derivados.secundarios.agilidade.total) + alvo.estadoSaude.penalidadeTestes + alvo.estadoEnergia.penalidadeFisica;
    const boxe = Object.values(alvo.ficha.pericias || {}).find(p => p.nome === "Boxe");
    const bonusBoxe = boxe ? bonusEsquivaBoxe(boxe.nivel) : null;
    return modAgilidade + testesFisicos + (bonusBoxe ? (ataqueArmaBranca ? bonusBoxe.armaBranca : bonusBoxe.desarmado) : 0);
}

export function modPericiaDoAlvo(alvo, nomePericia) {
    return modificadorDePericiaComPenalidade(nomePericia, alvo.ficha.dados, alvo.ficha.pericias, alvo.modificadores, alvo.estadoSaude.penalidadeTestes, null, alvo.estadoEnergia);
}

// Modificador (d20 + isso) do teste de Aparar de quem RECEBEU o golpe —
// mesma regra pra jogador e NPC detalhado. NPC "rápido" não tem perícias:
// sempre destreinado (-1).
export async function calcularModApararParticipante(alvoTipo, alvoRefId, nomePericia) {
    const alvo = await carregarAlvo(alvoTipo, alvoRefId);
    if (!alvo || !alvo.ficha) return -1;
    return modPericiaDoAlvo(alvo, nomePericia);
}

// Melhor perícia do alvo dentro de uma lista fechada (Delimitar alcance,
// Imobilizar).
export async function calcularMelhorModCorpoACorpoParticipante(alvoTipo, alvoRefId, listaPericias = PERICIAS_APARAR) {
    const alvo = await carregarAlvo(alvoTipo, alvoRefId);
    if (!alvo || !alvo.ficha) return -1;
    return Math.max(-1, ...listaPericias.map(nome => modPericiaDoAlvo(alvo, nome)));
}

export function combateTemParticipantes() {
    return !!(estado.combateAtivoCache && estado.combateAtivoCache.ativo && estado.combateAtivoCache.participantes && Object.keys(estado.combateAtivoCache.participantes).length);
}

// Combate "com iniciativa" (ordem de turnos) ativo = tem ordemTurnos
// gravada, diferente de combateTemParticipantes() (que só checa se há
// alvos cadastrados pro botão "Usar").
export function combateComIniciativaAtivo() {
    return !!(estado.combateAtivoCache && estado.combateAtivoCache.ativo && Array.isArray(estado.combateAtivoCache.ordemTurnos) && estado.combateAtivoCache.ordemTurnos.length);
}

// Acha o id do participante (chave dentro de combateAtivo/participantes)
// que corresponde à ficha atualmente logada, se ela estiver no combate.
export function meuParticipanteIdCombate() {
    if (estado.isMestre || !estado.fichaAtualId) return null;
    const participantes = (estado.combateAtivoCache && estado.combateAtivoCache.participantes) || {};
    const entrada = Object.entries(participantes).find(([, p]) => p.tipo === "ficha" && p.refId === estado.fichaAtualId);
    return entrada ? entrada[0] : null;
}

// Participante da ficha que está ABERTA na tela, seja quem for: o NPC em
// uso, a própria ficha do jogador ou a ficha de um jogador que o Mestre
// está operando (meuParticipanteIdCombate devolve null pro Mestre).
export function pidDaFichaAberta() {
    if (estado.modoNpc) return npcParticipanteIdCombate();
    return estado.isMestre ? participanteIdPorAlvo("ficha", estado.fichaAtualId) : meuParticipanteIdCombate();
}

// Equivalente a meuParticipanteIdCombate(), pro NPC que o Mestre está
// "atuando como" no momento (ver caminhoBase()/estado.modoNpc).
export function npcParticipanteIdCombate() {
    if (!estado.modoNpc || !estado.npcAtualId) return null;
    const participantes = (estado.combateAtivoCache && estado.combateAtivoCache.participantes) || {};
    const entrada = Object.entries(participantes).find(([, p]) => p.tipo === "npc" && p.refId === estado.npcAtualId);
    return entrada ? entrada[0] : null;
}

// Acha o participantId de combate de QUALQUER ficha/npc pelo (tipo,
// refId) — diferente de meuParticipanteIdCombate/npcParticipanteIdCombate
// (que só acham "a própria tela"), usado pela ferramenta genérica
// "Causar dano" do Mestre (que deixa escolher qualquer alvo, dentro ou
// fora do combate) pra saber se dá pra testar Sangramento (Profundo ou
// comum), que depende de status por turno — ver Dilaceração (item 7 do
// plano de saúde/complicações) logo abaixo.
export function participanteIdPorAlvo(tipo, refId) {
    const participantes = (estado.combateAtivoCache && estado.combateAtivoCache.participantes) || {};
    const entrada = Object.entries(participantes).find(([, p]) => p.tipo === tipo && p.refId === refId);
    return entrada ? entrada[0] : null;
}

// Busca ao vivo só a Constituição (defesa) de uma ficha/npc pelo
// (tipo, refId) — mesmo cálculo já usado em resolverArremessar acima,
// extraído aqui pra reaproveitar na ferramenta genérica "Causar dano"
// do Mestre (Dilaceração por explosão, item 7 do plano).
// `somenteBruta` (default false): quando true, devolve a Constituição
// SEMPRE crua, ignorando qualquer modificador "atributo:constituicao" —
// usado pelo teste de Sangramento (que é uma das duas exceções onde
// Constituição não é afetada, junto com PV/Energia; ver
// atributoPrimarioEfetivo em regras.js). Sem esse parâmetro, devolve o
// valor efetivo (base + modificadores), usado por qualquer outro teste
// de Constituição (ex.: Adaptação de implante).
export async function buscarConstituicaoAlvo(tipo, refId, somenteBruta = false) {
    try {
        const alvo = await carregarAlvo(tipo, refId);
        if (!alvo) return 0;
        if (!alvo.ficha) return Number(alvo.raw.constituicao) || 0;
        if (somenteBruta) return Number(alvo.ficha.dados.constituicao) || 0;
        return calcularDificuldadeDefesaJogador(alvo.ficha.dados, "constituicao", alvo.modificadores, 0);
    } catch (err) {
        console.error(err);
        return 0;
    }
}

// Busca ao vivo o modificador total de UMA perícia de resistência
// (ex.: "Resistência Imunológica", "Resistência Mental") de qualquer
// ficha/npc pelo (tipo, refId) — Parte 5.3 do plano de automação dos
// materiais químicos, pra resolver o "d20 + perícia do alvo" ANTES de
// chamar aplicarTesteAtrasado (mestre.js), do mesmo jeito que
// buscarConstituicaoAlvo acima resolve Constituição antes de
// aplicarSangramento/testarSangramentoProfundo.
//
// Não duplica lógica nova: calcularModApararParticipante (abaixo,
// ~15434) já é 100% genérica por nomePericia — mesma regra de "nível 0
// ou perícia ausente vira -1 fixo" já usada em qualquer outro teste do
// sistema — só o nome dela é específico de Aparar por causa de onde
// foi extraída originalmente. Este wrapper só dá um nome que não
// confunde quem estiver lendo o código dos efeitos químicos com
// "aparar".
export async function buscarValorPericiaAlvo(tipo, refId, nomePericia) {
    return calcularModApararParticipante(tipo, refId, nomePericia);
}

// Modificadores de "penalidade_temporizada" (Parte 5.3 do plano de
// automação dos materiais químicos — Sedativo 1/3, Psicotrópico 1)
// ativos em quem está sendo controlado nesta tela agora. Mesmo
// princípio de calcularModificadoresAbstinencia (regras.js) — um
// modificador com prazo de validade —, só que a fonte é
// combateAtivo/participantes/{meuPid}/statusAtivos em vez de
// ficha.desvantagens, então fica do lado da FICHA (aqui) e não em
// coletarModificadores (que é uma função pura, sem acesso ao Firebase
// de combate). Cada `alvo` do array `status.alvos` vira uma entrada
// própria, todas com o mesmo `valor` — mesmo formato plano usado em
// toda parte (coletarModificadores/somaModificadoresPara).
export function modificadoresPenalidadeTemporizada() {
    const meuPid = pidDaFichaAberta();
    if (!meuPid) return [];
    const participantes = (estado.combateAtivoCache && estado.combateAtivoCache.participantes) || {};
    const statusAtivos = (participantes[meuPid] && participantes[meuPid].statusAtivos) || {};
    const todos = [];
    for (const status of Object.values(statusAtivos)) {
        if (!status || status.tipo !== "penalidade_temporizada") continue;
        if ((Number(status.turnosRestantes) || 0) <= 0) continue;
        const origem = `Efeito temporário: ${status.origem || status.label || "?"}`;
        const alvos = Array.isArray(status.alvos) ? status.alvos : [status.alvos];
        for (const alvo of alvos) {
            if (!alvo) continue;
            todos.push({ alvo, valor: Number(status.valor) || 0, origem });
        }
    }
    return todos;
}

// ---------------------------------------------------------------------
// Trava de ações do turno, compartilhada entre toda rolagem em combate
// (perícia solta, manobra de combate, ataque com arma/item):
//   - Jogador: precisa ser o turno dele E ter ação sobrando.
//   - Mestre atuando como NPC: mesma checagem de turno/ações.
//   - Fora de combate com iniciativa, ou personagem fora da lista de
//     participantes: ação livre, sem gasto de turno.
// Em QUALQUER caso, o gasto em si nunca é consumido aqui — só entra na
// fila de Ações Pendentes do Mestre (ver criarAcaoPendente/
// resolverAcaoPendente em mestre.js). Regra da mesa: nenhuma ação ou
// dado rolado em combate gasta ação do turno sozinho, mesmo sendo o
// próprio Mestre controlando o NPC — ele sempre aprova ou recusa na
// fila, igual faria com um jogador.
// Retorna null se a ação não pode prosseguir (toast já disparado), ou
// um objeto { participanteId } — participanteId é null quando não há
// economia de ação a aplicar.
//
// ehCQC (default false): identifica se a rolagem em questão usa
// especificamente a perícia CQC — só importa pro CQC nível 5 ("Agente
// Impossível", manual: "recebe uma ação extra em seu turno para
// rolagens de CQC"). Quando o `acoes` normal já zerou, MAS ehCQC e
// ainda sobra `acoesExtraCQC`, a ação prossegue mesmo assim, usando
// esse contador separado (ver consumirAcaoExtraCQC em mestre.js) — o
// resultado devolve `extraCQC: true` pra quem chamou saber qual contador
// gastar. Cada chamador que já sabe qual perícia está rolando (ver
// resolverAtaque/resolverAgarrar/resolverDesarmar/resolverDerrubar/
// resolverImobilizar/resolverArremessar/resolverDelimitarAlcance/
// resolverRetomarAlcance/rolarERegistrar) passa isso adiante.
// direcionado (default true): se esta ação/rolagem tem um alvo dentro
// do combate (ataque, manobra, uso de arma). Rolagens "soltas" —
// perícia/atributo avulsos, uso de item sem alvo, criação de receita —
// chamam com direcionado=false, pra deixar quem está FORA do combate
// rolar normalmente (não estão fazendo nada contra quem está lutando,
// só não entram na fila de turno/ação daquele combate).
export function checarConsumoDeAcao(ehCQC = false, direcionado = true) {
    if (!combateComIniciativaAtivo()) return { participanteId: null, extraCQC: false };

    if (!estado.isMestre) {
        const meuId = meuParticipanteIdCombate();
        if (!meuId) {
            if (!direcionado) {
                // Fora do combate, mas é uma rolagem solta (não mira
                // ninguém em combate): deixa passar, sem gastar ação de
                // ninguém — quem está de fora não participa da ordem de
                // turnos daquele combate.
                return { participanteId: null, extraCQC: false };
            }
            // Combate com iniciativa ativo, mas esta ficha não é uma das
            // participantes: ela está fora do combate e não pode fazer
            // nada DIRECIONADO a quem está nele (ataque, manobra, usar
            // arma) — evita personagens de fora "agindo contra" um
            // combate do qual não fazem parte.
            toast("Você não está participando deste combate — só dá pra rolar coisas que não mirem em quem está lutando.", "erro");
            return null;
        }
        const p = estado.combateAtivoCache.participantes[meuId];
        const guardadas = p ? (Number(p.acoesGuardadas) || 0) : 0;

        if (estado.combateAtivoCache.turnoAtual !== meuId) {
            // Fora do próprio turno só é permitido gastar uma ação
            // GUARDADA (ver "guardar_acao_combate" em avancarTurnoCombate/
            // confirmarAcaoPendente, em mestre.js) — o Mestre precisa ter
            // aprovado isso antes. consumirAcaoCombate já sabe descontar
            // de acoesGuardadas quando `acoes` normal está zerado.
            if (guardadas > 0) {
                return { participanteId: meuId, extraCQC: false, usouAcaoGuardada: true };
            }
            toast("Não é o seu turno.", "erro");
            return null;
        }
        if (p && Number(p.acoes) <= 0) {
            if (ehCQC && Number(p.acoesExtraCQC) > 0) {
                return { participanteId: meuId, extraCQC: true };
            }
            if (guardadas > 0) {
                return { participanteId: meuId, extraCQC: false, usouAcaoGuardada: true };
            }
            toast(p.iniciativaTravada ? "Tirou 1 na iniciativa — perdeu esse turno, sem ações." : "Sem ações restantes neste turno.", "erro");
            return null;
        }
        return { participanteId: meuId, extraCQC: false };
    }

    if (estado.modoNpc) {
        const npcPid = npcParticipanteIdCombate();
        if (!npcPid) return { participanteId: null, extraCQC: false };
        const p = estado.combateAtivoCache.participantes[npcPid];
        const guardadas = p ? (Number(p.acoesGuardadas) || 0) : 0;

        if (estado.combateAtivoCache.turnoAtual !== npcPid) {
            if (guardadas > 0) {
                return { participanteId: npcPid, extraCQC: false, usouAcaoGuardada: true };
            }
            toast("Não é o turno desse NPC.", "erro");
            return null;
        }
        if (p && Number(p.acoes) <= 0) {
            if (ehCQC && Number(p.acoesExtraCQC) > 0) {
                return { participanteId: npcPid, extraCQC: true };
            }
            if (guardadas > 0) {
                return { participanteId: npcPid, extraCQC: false, usouAcaoGuardada: true };
            }
            toast(p.iniciativaTravada ? "Esse NPC tirou 1 na iniciativa — perdeu esse turno, sem ações." : "Esse NPC não tem ações restantes neste turno.", "erro");
            return null;
        }
        return { participanteId: npcPid, extraCQC: false };
    }

    return { participanteId: null, extraCQC: false };
}

// renderizarAlertaIniciativaCombate foi movida pra abas/combate.js
// no Passo 23 do plano de modularização. Ver docs/estado-compartilhado.md
// e plano-modularizacao-ficha-js.txt.

// Bloqueia rolagens/ações da ficha (perícias, atributos, armas, manobras)
// sempre que houver combate com iniciativa ativo e não for o turno do
// jogador. O Mestre nunca é travado.
//
// Quem está DENTRO do combate mas fora do seu turno (e sem ação
// guardada) fica com tudo travado — perícias, atributos, manobras e
// itens/armas (classe .combate-bloqueio-ativo).
//
// Quem está FORA do combate (meuId null) pode continuar rolando
// perícias/atributos normalmente (não é uma ação "contra" ninguém), mas
// não pode fazer nada direcionado a quem está em combate — manobras de
// combate e uso de armas/itens continuam travados (classe
// .combate-bloqueio-alvo, que trava só .btn-pericia-golpe/.btn-usar-item).
export function travarAcoesForaDoTurno() {
    if (estado.isMestre) return;
    const meuId = meuParticipanteIdCombate();
    const emCombate = combateComIniciativaAtivo();
    const meuTurno = emCombate && !!meuId && estado.combateAtivoCache.turnoAtual === meuId;
    // Ação guardada (ver checarConsumoDeAcao/guardar_acao_combate): se o
    // Mestre já aprovou guardar uma ação, o personagem pode usá-la fora
    // do próprio turno — então a trava geral de botões não se aplica
    // nesse caso (a validação de verdade continua em checarConsumoDeAcao,
    // isso aqui só libera os botões pra chegar até lá).
    const p = meuId ? estado.combateAtivoCache.participantes[meuId] : null;
    const temAcaoGuardada = p && Number(p.acoesGuardadas) > 0;
    // Contra-ataque do Aparar é imediato, mesmo fora do próprio turno: os
    // botões precisam estar liberados pra ele poder ser usado.
    const guardadosContra = emCombate ? estado.combateAtivoCache.contraAtaquePendente : null;
    const temContraAtaque = !!(meuId && guardadosContra && guardadosContra[meuId]);
    const bloquearTudo = emCombate && !!meuId && !meuTurno && !temAcaoGuardada && !temContraAtaque;
    // Fora do combate: só trava o que mira alguém (manobra/arma), não
    // as rolagens simples de perícia/atributo.
    const bloquearAlvo = emCombate && !meuId;
    document.body.classList.toggle("combate-bloqueio-ativo", bloquearTudo);
    document.body.classList.toggle("combate-bloqueio-alvo", bloquearAlvo);
}
