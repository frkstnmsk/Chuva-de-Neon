// CHUVA DE NEON — sangramento-status (recortado do antigo mestre.js)
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, set, get, update, push, remove } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { caminhoMesa } from "../base/mesa.js?v=20270101-concentracao1";
import { rolarD20, rolarDado, dificuldadeSangramento } from "../base/regras-rolagem.js?v=20270101-concentracao1";
import { criarFerida, resolverFimSangramentoNatural } from "../saude/regras-saude.js?v=20270101-concentracao1";
import { aplicarDano, aplicarStatusPorTurno } from "./dano-cura.js?v=20270101-concentracao1";


// Sangramento por Golpe Perfurante (manual): dura 2 ou 3 turnos
// conforme o local mirado, com dano fixo por turno igual a uma fração
// do dano causado pelo golpe que sangrou (1/4 em Torso/Membro/
// Extremidade, 1/3 na Cabeça — SEM rolar dado, o mesmo valor se repete
// em cada turno). Cada golpe que causa Sangramento entra como uma
// entrada NOVA e independente (não sobrescreve/renova a anterior) —
// vários golpes seguidos empilham vários sangramentos simultâneos,
// cada um com sua própria contagem e seu próprio dano fixo, todos
// tickando juntos a cada turno (ver processarStatusInicioTurno abaixo).
// Wrapper fino sobre aplicarStatusPorTurno — mesmo formato de retorno
// { danoPorTurno, turnos } que os chamadores já esperavam, agora com
// `statusId` a mais (Fase D do plano mestre-tratar-feridas): o id da
// entrada em statusAtivos, pra quem cria a ferida persistente
// correspondente (saude.js/criarFerida) poder vincular os dois depois
// — ver vincularFeridaAoStatusSangramento, logo abaixo — e assim a
// ferida sumir sozinha quando o status expirar (processarStatus
// InicioTurno).
export async function aplicarSangramento(participanteId, danoPorTurno, turnos, origem) {
    const resultado = await aplicarStatusPorTurno(participanteId, {
        tipo: "sangramento",
        label: "Sangramento",
        turnosRestantes: turnos,
        danoPorTurno,
        origem
    });
    if (!resultado) return;
    return { danoPorTurno, turnos, statusId: resultado.id };
}

// Fase D.2 (plano mestre-tratar-feridas): grava o id da ferida
// persistente ("sangramento", saude.js) dentro da própria entrada de
// statusAtivos que gerou essa ferida — é esse vínculo que permite a
// ferida sumir sozinha quando o status expira (ver
// processarStatusInicioTurno, branch "sangramento" abaixo). Chamado
// só quando os dois já existem (status criado por aplicarSangramento
// + ferida criada por criarFerida, saude.js) — se qualquer um faltar
// (ex.: alvo é NPC, sem sistema de feridas), o chamador nem invoca
// esta função.
export async function vincularFeridaAoStatusSangramento(participanteId, statusId, feridaId) {
    if (!participanteId || !statusId || !feridaId) return;
    await update(ref(db, caminhoMesa(`combateAtivo/participantes/${participanteId}/statusAtivos/${statusId}`)), { feridaId });
}

// Caminho inverso do vínculo acima: quando a ferida "sangramento" é
// tratada com SUCESSO na aba Saúde (Estancar Sangramento, ou Suturar
// Ferimento fechando ela direto — ver tratarFerida, saude.js), o
// sangramento para NA HORA — não faz sentido a ferida já estar
// "estancada"/"tratada" e o status de combate continuar tickando dano
// por turno até o timer zerar sozinho (essa era a "Decisão em aberto"
// do plano mestre-tratar-feridas-sangramento.txt, resolvida a favor de
// cancelar). Busca, em TODOS os participantes de combate (ficha pode
// não estar mais em combate, ou combate pode nem estar ativo — nesses
// casos não há nada pra cancelar e a função só retorna false sem
// erro), a entrada de statusAtivos tipo "sangramento" vinculada a essa
// feridaId e remove ela (não zera turnosRestantes — remove de vez, já
// que não sobra motivo pra manter o registro). A ferida em si já foi
// atualizada por quem chamou (tratarFerida) — esta função só mexe no
// status de combate.
export async function cancelarStatusSangramentoPorFerida(fichaId, feridaId) {
    if (!fichaId || !feridaId) return false;
    const snap = await get(ref(db, caminhoMesa("combateAtivo/participantes")));
    if (!snap.exists()) return false;
    const participantes = snap.val();
    let cancelado = false;
    for (const [participanteId, participante] of Object.entries(participantes)) {
        if (!participante || participante.tipo !== "ficha" || participante.refId !== fichaId) continue;
        const statusAtivos = participante.statusAtivos || {};
        for (const [chave, status] of Object.entries(statusAtivos)) {
            if (status && status.tipo === "sangramento" && status.feridaId === feridaId) {
                await remove(ref(db, caminhoMesa(`combateAtivo/participantes/${participanteId}/statusAtivos/${chave}`)));
                cancelado = true;
            }
        }
    }
    return cancelado;
}

// Sangramento causado FORA de combate (painel "Causar condição" do
// Mestre, sem iniciativa rolada). Não cria participante nem status em
// combateAtivo — esse nó é apagado por encerrarCombate e só é
// processado a cada troca de turno, então não serve pra uma cena sem
// combate. O sangramento fica gravado no próprio personagem e o Mestre
// aplica cada tic clicando no 🩸 ao lado da barra de vida (ver
// aplicarTickSangramento em saude.js pra ficha e
// aplicarTickSangramentoNpc logo abaixo pra NPC):
// - ficha: mesma dupla de feridas do sangramento em combate (Sangramento
//   com danoPorTurno/turnosRestantes + Corte), só que sem statusId —
//   registrarFeridasDeSangramento já ignora o vínculo quando não há status.
// - NPC (sem sistema de feridas): entrada em npcs/{id}/sangramentos/{chave},
//   com o mesmo par danoPorTurno/turnosRestantes.
export async function aplicarSangramentoForaDeCombate(alvoTipo, alvoId, danoPorTurno, turnos, origem, local) {
    if (!alvoId) return;
    if (alvoTipo === "ficha") {
        await registrarFeridasDeSangramento(true, null, alvoId, local, origem, {
            sangramento: { danoPorTurno, turnos, statusId: null }
        });
        return;
    }
    const novaRef = push(ref(db, caminhoMesa(`npcs/${alvoId}/sangramentos`)));
    await set(novaRef, {
        danoPorTurno,
        turnosRestantes: turnos,
        origem: origem || "",
        local: local || null,
        criadoEm: Date.now()
    });
}

// Um tic de um sangramento de NPC gravado por
// aplicarSangramentoForaDeCombate: aplica o dano fixo (mesmo aplicarDano
// do tick em combate, sem tipo de dano) e desconta 1 do contador; ao
// zerar, a entrada é removida.
export async function aplicarTickSangramentoNpc(npcId, chave) {
    const caminho = ref(db, caminhoMesa(`npcs/${npcId}/sangramentos/${chave}`));
    const snap = await get(caminho);
    if (!snap.exists()) throw new Error("Esse sangramento não existe mais.");
    const sangramento = snap.val();
    const ticksAtuais = Number(sangramento.turnosRestantes) || 0;
    if (ticksAtuais <= 0) {
        await remove(caminho);
        throw new Error("Esse sangramento não tinha mais ticks — foi removido.");
    }
    const dano = Number(sangramento.danoPorTurno) || 0;
    const resultado = dano > 0 ? await aplicarDano("npc", npcId, dano, null) : null;
    const restante = ticksAtuais - 1;
    if (restante <= 0) await remove(caminho);
    else await update(caminho, { turnosRestantes: restante });
    return { dano, turnosRestantes: Math.max(restante, 0), encerrado: restante <= 0, nomeAlvo: resultado ? resultado.nomeAlvo : null, novoPv: resultado ? resultado.novoPv : null };
}

// Tira TODOS os sangramentos de um NPC — os gravados fora de combate
// (npcs/{id}/sangramentos) e, se ele estiver num combate, os status de
// sangramento por turno do participante. NPC não tem aba Saúde (onde o
// jogador estanca/sutura), então "Remover condição" do painel do Mestre
// é o único jeito de parar um sangramento de NPC antes de acabar.
export async function removerSangramentosNpc(npcId, participanteId) {
    await remove(ref(db, caminhoMesa(`npcs/${npcId}/sangramentos`)));
    if (!participanteId) return;
    const snap = await get(ref(db, caminhoMesa(`combateAtivo/participantes/${participanteId}/statusAtivos`)));
    if (!snap.exists()) return;
    for (const [chave, status] of Object.entries(snap.val())) {
        if (status && status.tipo === "sangramento") {
            await remove(ref(db, caminhoMesa(`combateAtivo/participantes/${participanteId}/statusAtivos/${chave}`)));
        }
    }
}

// Novo tipo "dano_continuo" (Parte 5.2 — Tóxico/Inflamável residual).
// Igual ao sangramento no formato (dano fixo por turno, mesma
// contagem regressiva), mas SEM teste de Constituição pra resistir —
// o manual não prevê chance de resistir à exposição química residual
// (diferente do Sangramento por golpe). tipoDanoKey segue pro dano
// aplicado a cada turno em processarStatusInicioTurno, igual
// aplicarDano já recebe em qualquer outro ponto do sistema.
export async function aplicarDanoContinuoQuimico(participanteId, danoPorTurno, turnos, origem, tipoDanoKey) {
    return aplicarStatusPorTurno(participanteId, {
        tipo: "dano_continuo",
        label: "Exposição química",
        turnosRestantes: turnos,
        danoPorTurno,
        origem,
        tipoDanoKey: tipoDanoKey || null
    });
}

// Novo tipo "penalidade_temporizada" (Parte 5.3 — Sedativo 1/3,
// Psicotrópico 1). Modificador negativo com prazo de validade em
// turnos, em um ou mais alvos do sistema de modificadores já existente
// (listaAlvosModificador, regras.js — ex.: "testes_fisicos",
// "testes_mentais", "testes_sociais"). O lado que SOMA esse valor nos
// testes efetivos fica em ficha.js (somaModificadoresPara), lendo
// combateAtivo/participantes/{id}/statusAtivos igual
// calcularModificadoresAbstinencia já lê ficha.desvantagens — aqui só
// grava a entrada.
export async function aplicarPenalidadeTemporizada(participanteId, alvos, valor, turnos, origem) {
    return aplicarStatusPorTurno(participanteId, {
        tipo: "penalidade_temporizada",
        label: origem,
        turnosRestantes: turnos,
        alvos: Array.isArray(alvos) ? alvos : [alvos],
        valor,
        origem
    });
}

// Novo tipo "desmaio_temporizado" (Parte 5.5 — Sedativo 2/3/4,
// "desmaia por N turnos"). Variante do Desacordado ORIGINAL
// (definirDesacordado, ainda usado sem mudança pros casos SEM duração
// fixa — Sedativo nível 3/5) só que com contagem regressiva própria:
// quando turnosRestantes chega em 0, processarStatusInicioTurno acorda
// o participante sozinho, sem precisar do Mestre clicar em nada.
export async function aplicarDesmaioTemporizado(participanteId, turnos, origem) {
    return aplicarStatusPorTurno(participanteId, {
        tipo: "desmaio_temporizado",
        label: "Desmaiado",
        turnosRestantes: turnos,
        origem
    });
}

// Novo tipo "perde_acao_temporizado" (Parte 5.1 do plano de automação
// dos materiais químicos — Psicotrópico nível 2, "falha → perde 1 ação
// por turno durante 2 turnos"). Mesma estrutura de contagem regressiva
// do desmaio temporizado (ver acima), mas em vez de travar o
// participante por completo, cada turno ATIVO dele (ou seja, quando
// chega a vez desse participante agir) consome 1 ação da economia
// normal de turno, em vez de bloquear tudo. O bloqueio em si acontece
// em avancarTurnoCombate, no ponto exato onde `acoes` já é decidido
// pra cada participante (ver bloqueiaAcaoNovoTurno logo abaixo) —
// aqui só grava a entrada de status, igual todo o resto do motor.
export async function aplicarPerdaAcaoTemporizada(participanteId, turnos, origem) {
    return aplicarStatusPorTurno(participanteId, {
        tipo: "perde_acao_temporizado",
        label: "Perda de ação (efeito psicotrópico)",
        turnosRestantes: turnos,
        origem
    });
}

// Novo tipo "teste_atrasado" (Parte 5.4 — Sedativo 2, gatilhos "após N
// turnos"). Não faz nada durante a contagem — ao chegar em
// turnosRestantes 0, processarStatusInicioTurno dispara sozinho um
// teste de resistência (1d20 + periciaResistencia, o valor JÁ
// CALCULADO do alvo, recebido aqui como parâmetro igual o resto do
// motor faz — mesmo padrão de testarSangramento recebendo
// constituicaoAlvo pronto) contra `dificuldade`. Falha empurra
// `consequenciaSeFalhar` como uma NOVA entrada de statusAtivos
// (encadeando aplicarStatusPorTurno de novo). ignoraResistencia (Parte
// 5.8 — Catalizador nível 5) pula a rolagem e trata como falha
// automática quando presente.
export async function aplicarTesteAtrasado(participanteId, turnosAteTeste, periciaResistencia, dificuldade, origem, consequenciaSeFalhar, ignoraResistencia = false) {
    return aplicarStatusPorTurno(participanteId, {
        tipo: "teste_atrasado",
        label: origem,
        turnosRestantes: turnosAteTeste,
        periciaResistencia,
        dificuldade,
        origem,
        consequenciaSeFalhar: consequenciaSeFalhar || null,
        ignoraResistencia: !!ignoraResistencia
    });
}

// Teste de Constituição contra Sangramento (manual): rolado uma vez por
// Golpe Mirado PERFURANTE que causou dano de verdade (golpe "Padrão",
// sem mirar, nunca sangra — manual: "sem efeitos extras") OU por
// qualquer tiro de arma de fogo perfurante (mirado ou não — manual pg.
// 57: "ao ser atingido por um projétil, role um teste de
// Constituição"), ANTES de decidir se aplicarSangramento entra em
// ação. dificuldade = 10 + nível da arma + agravante do local
// (regraLocal.difExtra — dificuldadeSangramento em regras.js; o manual
// não dá uma dificuldade separada pra pág. 57, então a mesma fórmula é
// reaproveitada pra ambos os casos). Sucesso (d20 + Constituição do
// alvo >= dificuldade) resiste — o ferimento não sangra, sem nenhum
// efeito mecânico.
//
// Falha entra como uma entrada nova de Sangramento, mas o CÁLCULO do
// dano/duração muda conforme a origem (ehProjetil):
// - Golpe Mirado corpo a corpo/arma branca (manual pg. 51): dano FIXO
//   = fração do dano original (regraLocal.fracaoDano), por
//   regraLocal.turnos turnos (2 ou 3, conforme o local).
// - Tiro de arma de fogo (manual pg. 57): "1d metade do dano recebido
//   [...] sempre arredondado pra baixo" — um ÚNICO dado é rolado (o
//   próprio tamanho do dado é metade do dano causado, ex.: 20 de dano
//   → 1d10) e o RESULTADO dessa rolagem vale como dano fixo pelos
//   próximos 3 turnos (não é rerolado a cada turno — mesmo padrão do
//   exemplo do manual: "rolou 1d10, resultado 7 [...] receberá por três
//   turnos 7 de dano").
export async function testarSangramento(participanteId, constituicaoAlvo, nivelArma, danoOriginalBruto, regraLocal, ehProjetil = false) {
    if (!participanteId || !regraLocal) return null;
    const dificuldade = dificuldadeSangramento(nivelArma, regraLocal.difExtra);
    const bruto = rolarD20();
    const modConstituicao = Number(constituicaoAlvo) || 0;
    const resultado = bruto + modConstituicao;
    const sucesso = resultado >= dificuldade;
    let sangramento = null;
    let detalheDano = "";
    if (!sucesso) {
        let danoPorTurno, turnos;
        if (ehProjetil) {
            const facesDado = Math.max(1, Math.floor((Number(danoOriginalBruto) || 0) / 2));
            danoPorTurno = rolarDado(facesDado);
            turnos = 3;
            detalheDano = ` (1d${facesDado}: ${danoPorTurno})`;
        } else {
            danoPorTurno = Math.max(0, Math.floor((Number(danoOriginalBruto) || 0) * regraLocal.fracaoDano));
            turnos = regraLocal.turnos;
        }
        sangramento = await aplicarSangramento(participanteId, danoPorTurno, turnos, ehProjetil ? "Tiro de arma de fogo" : "Golpe Mirado perfurante");
    }
    return {
        dificuldade, bruto, modConstituicao, resultado, sucesso, sangramento,
        detalhe: sucesso
            ? `Teste de Constituição vs. Sangramento (dif ${dificuldade}): d20 (${bruto}) ${modConstituicao >= 0 ? "+" : ""}${modConstituicao} = ${resultado} — RESISTIU, não sangrou.`
            : `Teste de Constituição vs. Sangramento (dif ${dificuldade}): d20 (${bruto}) ${modConstituicao >= 0 ? "+" : ""}${modConstituicao} = ${resultado} — FALHOU, começou a SANGRAR${detalheDano} (${sangramento.danoPorTurno} de dano fixo por turno, por ${sangramento.turnos} turnos).`
    };
}

// Teste de Constituição contra Sangramento PROFUNDO (item 7 do plano de
// saúde/complicações, Dilaceração — ver golpeDilacera/
// deveTestarSangramentoProfundo em regras.js): dificuldade FIXA 20
// (não usa a fórmula por nível de arma do Sangramento comum — manual
// não prevê agravante de local nem de arma aqui), dano fixo = metade
// do dano dilacerante que causou (arredondado pra baixo), por 3 turnos
// (mesma duração já usada pro Sangramento de tiro de arma de fogo — o
// manual não dá uma duração própria separada pra esse caso).
// Reaproveita aplicarSangramento (mesma infraestrutura de status por
// turno do Sangramento comum) — as duas entradas empilham normalmente
// se acontecerem juntas (ex.: tiro perfurante que também dilacerou).
export async function testarSangramentoProfundo(participanteId, constituicaoAlvo, danoDilacerante) {
    if (!participanteId) return null;
    const dificuldade = 20;
    const bruto = rolarD20();
    const modConstituicao = Number(constituicaoAlvo) || 0;
    const resultado = bruto + modConstituicao;
    const sucesso = resultado >= dificuldade;
    let sangramento = null;
    if (!sucesso) {
        const danoPorTurno = Math.max(0, Math.floor((Number(danoDilacerante) || 0) / 2));
        sangramento = await aplicarSangramento(participanteId, danoPorTurno, 3, "Dilaceração (Sangramento Profundo)");
    }
    return {
        dificuldade, bruto, modConstituicao, resultado, sucesso, sangramento,
        detalhe: sucesso
            ? `Teste de Constituição vs. Sangramento Profundo (dif ${dificuldade}): d20 (${bruto}) ${modConstituicao >= 0 ? "+" : ""}${modConstituicao} = ${resultado} — RESISTIU, não sangrou.`
            : `Teste de Constituição vs. Sangramento Profundo (dif ${dificuldade}): d20 (${bruto}) ${modConstituicao >= 0 ? "+" : ""}${modConstituicao} = ${resultado} — FALHOU, começou a SANGRAR PROFUNDAMENTE (${sangramento.danoPorTurno} de dano fixo por turno, por ${sangramento.turnos} turnos).`
    };
}

// Fases C e D (plano mestre-tratar-feridas-sangramento.txt): a partir
// de um resultado de testarSangramento OU testarSangramentoProfundo
// (mesmo formato de retorno nos dois — `sangramento` truthy quando
// falhou o teste e começou a sangrar), cria as feridas persistentes
// correspondentes e já deixa tudo vinculado:
// - Ferida "sangramento" (saude.js) — pra tratar com Estancar depois.
// - Ferida "corte" GARANTIDA no mesmo local, sem chance nenhuma (Fase
//   C — antes disso, só existia via chanceFeridaPorDano, então dava
//   pra sangrar sem nunca abrir corte).
// - Vínculo feridaId <-> statusId (Fase D) via
//   vincularFeridaAoStatusSangramento — é esse vínculo que permite a
//   ferida "sangramento" sumir sozinha (removerFerida) quando o status
//   por turno expira sozinho (ver processarStatusInicioTurno abaixo).
// Só roda quando `habilitado` for true (ficha de jogador, dano de
// verdade — NPC não entra no sistema de feridas ainda). Devolve true
// quando a ferida de corte foi garantida aqui, pra quem chama saber
// que não precisa (e não deve) deixar o bloco de "chance de ferida por
// dano" abrir uma segunda em cima do mesmo golpe.
export async function registrarFeridasDeSangramento(habilitado, participanteId, alvoRefId, localFerida, origem, resultadoSangramento) {
    if (!habilitado || !resultadoSangramento || !resultadoSangramento.sangramento) return false;
    const { danoPorTurno, turnos, statusId } = resultadoSangramento.sangramento;
    const feridaSangramento = await criarFerida(alvoRefId, {
        tipo: "sangramento", local: localFerida, origem, danoPorTurno, turnosRestantes: turnos
    });
    await criarFerida(alvoRefId, { tipo: "corte", local: localFerida, origem: `${origem} (sangramento)` });
    if (statusId) {
        await vincularFeridaAoStatusSangramento(participanteId, statusId, feridaSangramento.id);
    }
    return true;
}

// Resolve os status ativos de quem está prestes a agir (chamada com o
// PRÓXIMO turnoAtual, antes do recálculo de PV/Velocidade/estado de
// saúde de avancarTurnoCombate — assim o dano do tick já entra nesse
// mesmo recálculo). Cada entrada em statusAtivos é resolvida
// independente — se houver mais de um efeito de dano por turno
// empilhado (Sangramento e/ou Exposição Química), cada um causa seu
// próprio dano fixo no mesmo turno (e a soma total é logada à parte,
// pra ficar claro no Log de Dados). Retorna as notas de log (uma por
// efeito resolvido, + o total combinado se houver mais de um) pro
// chamador registrar.
//
// Generalizada (Parte 5 do plano de automação dos materiais químicos)
// pra cobrir, além do sangramento original:
// - "dano_continuo": mesmo dano fixo por turno do sangramento, só que
//   passando status.tipoDanoKey pra aplicarDano em vez de null (Parte
//   5.2) — reaproveita o MESMO bloco/contador do sangramento, sem
//   inventar um paralelo.
// - "penalidade_temporizada": não faz nada aqui além da contagem
//   regressiva genérica no rodapé do loop (quem lê o valor é
//   somaModificadoresPara, do lado da ficha) — Parte 5.3.
// - "desmaio_temporizado": idem, só com uma nota de log própria
//   ("acordou") na hora de expirar em vez da genérica "terminou" —
//   Parte 5.5.
// - "teste_atrasado": ao ZERAR a contagem, dispara ele mesmo um teste
//   de resistência (1d20 + periciaResistencia já calculada, contra
//   dificuldade) em vez de só expirar — falha empurra
//   consequenciaSeFalhar como uma NOVA entrada encadeada de
//   statusAtivos (Parte 5.4). ignoraResistencia pula a rolagem e trata
//   como falha automática (Parte 5.8, Catalizador nível 5).
export async function processarStatusInicioTurno(participanteId, participante) {
    const statusAtivos = participante && participante.statusAtivos;
    if (!statusAtivos) return { statusFinal: null, notas: [] };

    const statusFinal = {};
    const notas = [];
    let totalDanoTurno = 0;
    let danosPorTurnoAtivos = 0;

    for (const [chave, status] of Object.entries(statusAtivos)) {
        if (!status || (Number(status.turnosRestantes) || 0) <= 0) continue;

        if (status.tipo === "sangramento" || status.tipo === "dano_continuo") {
            danosPorTurnoAtivos++;
            const dano = Number(status.danoPorTurno) || 0;
            const tipoDanoKey = status.tipo === "dano_continuo" ? (status.tipoDanoKey || null) : null;
            const resultado = await aplicarDano(participante.tipo, participante.refId, dano, tipoDanoKey);
            totalDanoTurno += dano;
            const verbo = status.tipo === "dano_continuo" ? "sofreu exposição química" : "sangrou";
            notas.push(`${resultado.nomeAlvo} ${verbo} (${status.turnosRestantes} turno(s) restante(s)): ${dano} de dano fixo. PV restante: ${resultado.novoPv}.`);
        }

        const restante = (Number(status.turnosRestantes) || 0) - 1;

        if (restante > 0) {
            // Ainda contando — penalidade_temporizada/desmaio_temporizado/
            // teste_atrasado não fazem nada além disso enquanto não
            // zerarem (o efeito deles é lido em outro lugar, ou só
            // dispara na hora de expirar, tratado abaixo).
            statusFinal[chave] = { ...status, turnosRestantes: restante };
            continue;
        }

        // Chegou em 0 — cada tipo expira do seu jeito.
        if (status.tipo === "teste_atrasado") {
            statusFinal[chave] = null; // a entrada de espera some, vira o teste
            const dificuldade = Number(status.dificuldade) || 0;
            const modResistencia = Number(status.periciaResistencia) || 0;
            const bruto = status.ignoraResistencia ? null : rolarD20();
            const resultado = status.ignoraResistencia ? null : bruto + modResistencia;
            const sucesso = status.ignoraResistencia ? false : resultado >= dificuldade;
            const nomeAlvo = participante.nome || participanteId;
            if (sucesso) {
                notas.push(`${nomeAlvo} — Teste de resistência vs. ${status.label || "efeito"} (dif ${dificuldade}): d20 (${bruto}) ${modResistencia >= 0 ? "+" : ""}${modResistencia} = ${resultado} — RESISTIU.`);
            } else {
                const detalheRolagem = status.ignoraResistencia
                    ? "resistência ignorada"
                    : `d20 (${bruto}) ${modResistencia >= 0 ? "+" : ""}${modResistencia} = ${resultado}`;
                notas.push(`${nomeAlvo} — Teste de resistência vs. ${status.label || "efeito"} (dif ${dificuldade}): ${detalheRolagem} — FALHOU.`);
                if (status.consequenciaSeFalhar) {
                    const novoStatus = await aplicarStatusPorTurno(participanteId, status.consequenciaSeFalhar);
                    if (novoStatus) {
                        const { id: novoId, ...dadosNovoStatus } = novoStatus;
                        statusFinal[novoId] = dadosNovoStatus;
                        notas.push(`${nomeAlvo}: ${dadosNovoStatus.label || dadosNovoStatus.tipo} começou.`);
                    }
                }
            }
        } else if (status.tipo === "sangramento") {
            // Fase D (plano mestre-tratar-feridas-sangramento): o
            // sangramento parou sozinho (contagem zerou) — se essa
            // entrada estava vinculada a uma ferida persistente
            // (feridaId, ver registrarFeridasDeSangramento/
            // vincularFeridaAoStatusSangramento), a ferida "sangramento"
            // some sozinha também. NPC não tem sistema de feridas
            // (participante.tipo !== "ficha"), então feridaId nunca
            // deveria existir nesse caso, mas confere mesmo assim.
            statusFinal[chave] = null; // expira — update() remove a chave
            if (status.feridaId && participante.tipo === "ficha") {
                await resolverFimSangramentoNatural(participante.refId, status.feridaId);
                notas.push(`${participante.nome || participanteId} parou de sangrar — a ferida de Sangramento foi encerrada (resta a ferida de Corte/Perfuração para suturar).`);
            } else {
                notas.push(`${participante.nome || participanteId}: Sangramento terminou.`);
            }
        } else if (status.tipo === "desmaio_temporizado") {
            statusFinal[chave] = null; // expira — update() remove a chave
            notas.push(`${participante.nome || participanteId} acordou.`);
        } else if (status.tipo === "perde_acao_temporizado") {
            statusFinal[chave] = null; // expira — update() remove a chave
            notas.push(`${participante.nome || participanteId} recuperou o controle total das próprias ações (efeito psicotrópico passou).`);
        } else {
            statusFinal[chave] = null; // expira — update() remove a chave
            notas.push(`${participante.nome || participanteId}: ${status.label || status.tipo} terminou.`);
        }
    }

    if (danosPorTurnoAtivos > 1) {
        notas.push(`${participante.nome || participanteId}: ${danosPorTurnoAtivos} efeitos de dano por turno empilhados causaram ${totalDanoTurno} de dano combinado neste turno.`);
    }

    return { statusFinal, notas };
}
