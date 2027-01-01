// CHUVA DE NEON — combate-iniciativa (recortado do antigo mestre.js)
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, set, get, update, push, remove, onValue } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { caminhoMesa } from "../base/mesa.js?v=20270101-concentracao1";
import { rolarD20 } from "../base/regras-rolagem.js?v=20270101-concentracao1";
import { calcularDerivados, somaModificadoresPara } from "../ficha/regras-modificadores.js?v=20270101-concentracao1";
import { calcularEstadoSaude, aplicarEstadoSaudeVelocidade, temPericiaTreinada, calcularEstadoEnergia } from "../saude/regras-estado.js?v=20270101-concentracao1";
import { carregarAlvo } from "../combate/alvo.js?v=20270101-concentracao1";
import { bonusCobraKaiIniciativa } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { nivelDaPericia } from "./mestre-config.js?v=20270101-concentracao1";


// ---------------------------------------------------------------------
// Gerenciador de Combate — lista compartilhada de participantes ativos
// (jogadores e/ou NPCs), usada pra alimentar o seletor de alvo no botão
// "Usar" das armas na ficha do jogador.
// ---------------------------------------------------------------------
export function ouvirCombateAtivo(callback) {
    return onValue(ref(db, caminhoMesa("combateAtivo")), (snap) => {
        callback(snap.exists() ? snap.val() : { ativo: false, participantes: {} });
    });
}

// Se o combate ainda não teve a iniciativa rolada (Mestre só está
// montando a lista de participantes antes de clicar "Iniciar Combate"),
// mantém o comportamento de sempre: entra na lista pelada, sem
// iniciativa, e rola junto com todo mundo quando o Mestre iniciar.
//
// Mas se o combate JÁ está rolando (ordemTurnos existe e não está
// vazio) — ex: um jogador entra na cena no meio do tiroteio, ou o
// Mestre traz um NPC de reforço no meio da rodada — o recém-chegado
// precisa da própria rolagem de iniciativa (1d20 + Agilidade, mesma
// fórmula/stats de iniciarIniciativaCombate) pra já entrar na fila de
// turnos, em vez de ficar parado esperando o próximo combate pra agir.
export async function adicionarParticipanteCombate({ tipo, refId, nome }) {
    const snapAtual = await get(ref(db, caminhoMesa("combateAtivo")));
    const estadoAtual = snapAtual.exists() ? snapAtual.val() : {};
    const iniciativaJaRolada = !!(estadoAtual.ativo && Array.isArray(estadoAtual.ordemTurnos) && estadoAtual.ordemTurnos.length);

    await update(ref(db, caminhoMesa("combateAtivo")), { ativo: true });
    const novaRef = push(ref(db, caminhoMesa("combateAtivo/participantes")));
    const participanteId = novaRef.key;
    const base = { tipo, refId, nome: nome || refId };

    // Infecção (ver aplicarInfeccao/curarInfeccao acima) é uma flag
    // PERSISTENTE do personagem, não do participante de combate (que é
    // recriado a cada combate). Se o personagem já estiver infectado de
    // antes, o badge precisa aparecer assim que ele entra na luta, sem
    // precisar que o Mestre role o teste de novo.
    const caminhoInfeccaoPersistente = tipo === "ficha" ? `fichas/${refId}/dados/infeccao` : tipo === "npc" ? `npcs/${refId}/infeccao` : null;
    const infeccaoHerdada = caminhoInfeccaoPersistente ? (await get(ref(db, caminhoMesa(caminhoInfeccaoPersistente)))) : null;
    if (infeccaoHerdada && infeccaoHerdada.exists() && infeccaoHerdada.val() && infeccaoHerdada.val().ativo) {
        base.infeccao = infeccaoHerdada.val();
    }

    if (!iniciativaJaRolada) {
        await set(novaRef, base);
        return { id: participanteId, entrouComIniciativa: false };
    }

    // Mesma combinação Godmode + "ignorar penalidade de saúde" usada em
    // iniciarIniciativaCombate/avancarTurnoCombate — a rolagem tardia
    // tem que respeitar o mesmo Godmode que já vale pro resto do combate.
    const [snapGodmode, snapIgnorarSaude] = await Promise.all([
        get(ref(db, caminhoMesa("godmode"))),
        get(ref(db, caminhoMesa("godmodeIgnorarPenalidadeSaude")))
    ]);
    const godmodeAtivo = snapGodmode.exists() ? !!snapGodmode.val() : false;
    const ignorarPenalidadeSaude = godmodeAtivo && (snapIgnorarSaude.exists() ? !!snapIgnorarSaude.val() : false);

    const stats = await calcularStatsCombateParticipante(base, ignorarPenalidadeSaude);
    const rolagemBruta = rolarD20();
    const acoesMax = calcularAcoesMax(stats.velocidade);
    // Bônus automático de Karatê Cobra Kai (manual pg. 22) continua
    // valendo pra quem entra depois. Os bônus condicionais de CQC
    // (nível 2/4 — dependem de uma escolha narrativa feita ANTES da
    // rolagem, ver participantesElegiveisCQCIniciativa) ficam de fora
    // dessa entrada tardia, já que ela não passa pela modal de
    // pré-iniciativa; o Mestre pode ajustar na mão se for o caso.
    const bonusCobraKai = bonusCobraKaiIniciativa(stats.nivelCobraKai);
    // Mesma regra da "iniciativa travada" de iniciarIniciativaCombate:
    // tirou 1 no d20? Perde esse primeiro turno (0 ações). Rerrola ao
    // encerrar o turno, dentro de avancarTurnoCombate.
    const perdeuPrimeiroTurno = rolagemBruta === 1;

    const participanteCompleto = {
        ...base,
        ...stats,
        rolagemBruta,
        iniciativa: rolagemBruta + stats.modAgilidade + bonusCobraKai,
        bonusCQCIniciativa: false,
        bonusCobraKaiIniciativa: bonusCobraKai,
        acoesMax,
        acoes: perdeuPrimeiroTurno ? 0 : acoesMax,
        iniciativaTravada: perdeuPrimeiroTurno,
        dispararAvancarDisponivel: false,
        dispararAvancarUsado: false,
        acoesExtraCQCMax: 0,
        acoesExtraCQC: 0,
        esquivasDisponiveis: 0,
        acoesGuardadas: 0
    };

    await set(novaRef, participanteCompleto);

    // Reordena a fila inteira com o recém-chegado incluído (mesmo
    // critério de ordenarPorIniciativa: maior iniciativa age primeiro,
    // empate decide pelo modAgilidade). `turnoAtual` é guardado pelo id,
    // não pelo índice, então quem já estava agindo não perde a vez só
    // porque a lista mudou de posição.
    const participantesAtualizados = { ...(estadoAtual.participantes || {}), [participanteId]: participanteCompleto };
    const novaOrdem = ordenarPorIniciativa(participantesAtualizados);
    await update(ref(db, caminhoMesa("combateAtivo")), { ordemTurnos: novaOrdem });

    return { id: participanteId, entrouComIniciativa: true, iniciativa: participanteCompleto.iniciativa };
}

export async function removerParticipanteCombate(participanteId) {
    await remove(ref(db, caminhoMesa(`combateAtivo/participantes/${participanteId}`)));
}

export async function encerrarCombate() {
    await set(ref(db, caminhoMesa("combateAtivo")), { ativo: false, participantes: {} });
}

// ---------------------------------------------------------------------
// Iniciativa / ordem de turnos (manual: 1d20 + Agilidade decide a ordem;
// 1 ação por turno + 1 ação extra a cada 5 pontos de Velocidade Total).
//
// Reaproveita a MESMA lista de participantes do Gerenciador de Combate
// acima (combateAtivo/participantes) — não cria uma fila separada.
// Ao "Iniciar Combate", cada participante ganha: iniciativa (rolagem +
// Agilidade), velocidade total, PV atual/máximo e ações do turno. Esses
// campos ficam gravados dentro do próprio nó `combateAtivo`, junto com
// `rodada`, `ordemTurnos` (array de ids na ordem de agir) e `turnoAtual`.
// ---------------------------------------------------------------------

// Regra de ações extras: 1 ação base + 1 a cada 5 pontos de Velocidade
// Total (modificadores negativos não geram ações extras, mas também não
// derrubam abaixo da ação base).
export function calcularAcoesMax(velocidadeTotal) {
    const v = Math.max(Number(velocidadeTotal) || 0, 0);
    return 1 + Math.floor(v / 5);
}

// Busca Agilidade, Velocidade e PV (atual/máximo) de um participante já
// existente em combateAtivo/participantes — seja ele ficha de jogador ou
// NPC (detalhado ou "rápido"). Usa as MESMAS fórmulas de regras.js que o
// resto da ficha usa, já com modificadores estruturados aplicados.
// `ignorarPenalidadeSaude` (default false): já vem combinado — só é true
// quando o Godmode está ativo E o sub-toggle "ignorar penalidade de
// saúde" também está marcado (ver ouvirGodmode/ouvirIgnorarPenalidadeSaude
// acima e iniciarIniciativaCombate abaixo, que monta essa combinação).
// Quando true, a penalidade de Machucado/Muito Machucado é ignorada pra
// todo mundo no combate — jogadores e NPCs — igual ao que já acontece na
// ficha (ver ficha.js).
export async function calcularStatsCombateParticipante(participante, ignorarPenalidadeSaude = false) {
    // Jogador e NPC detalhado: mesmo cálculo, com os mesmos buffs/debuffs.
    const alvo = await carregarAlvo(participante.tipo, participante.refId);
    if (!alvo) return statsCombatePadrao();
    if (alvo.ficha) {
        const ficha = alvo.ficha;
        const modificadoresPlanos = alvo.modificadores;
        const derivados = calcularDerivados(ficha.dados, modificadoresPlanos);
        // Soma o bônus permanente de PV ganho em Level Up (dado de vida),
        // guardado em dados.pvBonusExtra — mesma regra usada em ficha.js
        // pra mostrar o PV máximo na ficha. Sem isso o Gerenciador de
        // Combate mostrava um PV máximo desatualizado pro jogador que já
        // tinha subido de nível. dados.pvMaximoOverride (ajustado em
        // Godmode direto na ficha) tem prioridade sobre o cálculo, se
        // estiver definido.
        const pvMaxCalculado = Math.round(derivados.recursos.pv.total) + (Number(ficha.dados.pvBonusExtra) || 0);
        const overridePv = ficha.dados.pvMaximoOverride;
        const pvMax = (overridePv !== null && overridePv !== undefined && overridePv !== "") ? (Number(overridePv) || 0) : pvMaxCalculado;
        const pvAtual = (ficha.dados.pvAtual !== null && ficha.dados.pvAtual !== undefined)
            ? Number(ficha.dados.pvAtual) : pvMax;
        // Machucado/Muito Machucado (ver regras.js) também valem pra
        // Velocidade e Agilidade DENTRO do combate — ações extras por
        // turno (calcularAcoesMax) e iniciativa (1d20+Agilidade) usam os
        // valores já penalizados, igual a qualquer outro teste.
        const temTolerancia = temPericiaTreinada(ficha.pericias, "Tolerância");
        const estadoSaude = calcularEstadoSaude(pvAtual, pvMax, temTolerancia, ignorarPenalidadeSaude);
        const velocidadeAjustada = aplicarEstadoSaudeVelocidade(derivados.secundarios.velocidade, estadoSaude).total;
        // Karatê Cobra Kai (manual pg. 22): "a cada dois pontos na
        // perícia bônus +1 na iniciativa" — automático, sem checkbox
        // (ver bonusCobraKaiIniciativa em dados-manual.js), somado na
        // rolagem de iniciativa em iniciarIniciativaCombate abaixo.
        const nivelCobraKai = nivelDaPericia(ficha.pericias, "Karatê Cobra Kai");
        // Energia — mesma automação da Ficha (ver regras.js): Energia
        // Baixa/Crítica penaliza modAgilidade (teste físico) igual ao
        // estado de saúde; em 0 de Energia, o participante está morto.
        const energiaMax = Math.round(derivados.recursos.energia.total);
        const energiaAtual = (ficha.dados.energiaAtual !== null && ficha.dados.energiaAtual !== undefined)
            ? Number(ficha.dados.energiaAtual) : energiaMax;
        const estadoEnergia = calcularEstadoEnergia(energiaAtual, energiaMax, ignorarPenalidadeSaude);
        return {
            modAgilidade: Math.round(derivados.secundarios.agilidade.total) + estadoSaude.penalidadeTestes + estadoEnergia.penalidadeFisica,
            velocidade: Math.round(velocidadeAjustada),
            pv: pvAtual,
            pvMax,
            estadoSaude: estadoSaude.estado,
            estadoSaudeLabel: estadoSaude.label,
            energia: energiaAtual,
            energiaMax,
            estadoEnergia: estadoEnergia.estado,
            estadoEnergiaLabel: estadoEnergia.label,
            nivelCobraKai
        };
    }

    const npc = alvo.raw;

    // NPC "rápido" (gerador simples) só guarda Agilidade solta, sem
    // Velocidade separada — usamos a própria Agilidade como Velocidade
    // Total pra fins de ações extras. Pra um cálculo fiel de Velocidade
    // ((Destreza+Constituição)/2), cadastre o NPC no modo detalhado. Sem
    // perícias cadastradas, não há como ter Tolerância treinada — limiar
    // de "Muito Machucado" fica sempre em 1/3 aqui.
    const pvMaxRapido = Number(npc.pvs) || 0;
    const pvAtualRapido = (npc.pvAtual !== null && npc.pvAtual !== undefined) ? Number(npc.pvAtual) : pvMaxRapido;
    const estadoSaudeRapido = calcularEstadoSaude(pvAtualRapido, pvMaxRapido, false, ignorarPenalidadeSaude);
    const agilidadeBase = Number(npc.agilidade) || 0;
    const velocidadeAjustadaRapido = aplicarEstadoSaudeVelocidade({ total: agilidadeBase, ajustes: [] }, estadoSaudeRapido).total;
    // Energia — o gerador rápido não tem atributos primários separados,
    // só a Constituição solta; usamos a mesma fórmula do manual (6 +
    // Constituição) pro máximo. Sem campo pra editar a Energia atual
    // aqui, conta sempre como cheia (sem penalidade) até esse NPC ser
    // recadastrado no modo detalhado.
    const energiaMaxRapido = 6 + (Number(npc.constituicao) || 0);
    const energiaAtualRapido = (npc.energiaAtual !== null && npc.energiaAtual !== undefined) ? Number(npc.energiaAtual) : energiaMaxRapido;
    const estadoEnergiaRapido = calcularEstadoEnergia(energiaAtualRapido, energiaMaxRapido, ignorarPenalidadeSaude);
    return {
        modAgilidade: agilidadeBase + somaModificadoresPara("secundario:agilidade", alvo.modificadores) + estadoSaudeRapido.penalidadeTestes + estadoEnergiaRapido.penalidadeFisica,
        velocidade: Math.round(velocidadeAjustadaRapido),
        pv: pvAtualRapido,
        pvMax: pvMaxRapido,
        estadoSaude: estadoSaudeRapido.estado,
        estadoSaudeLabel: estadoSaudeRapido.label,
        energia: energiaAtualRapido,
        energiaMax: energiaMaxRapido,
        estadoEnergia: estadoEnergiaRapido.estado,
        estadoEnergiaLabel: estadoEnergiaRapido.label
    };
}

function statsCombatePadrao() {
    return {
        modAgilidade: 0, velocidade: 0, pv: 0, pvMax: 0, estadoSaude: null, estadoSaudeLabel: null,
        energia: 0, energiaMax: 0, estadoEnergia: null, estadoEnergiaLabel: null
    };
}

// Ordena por iniciativa decrescente; empate é decidido pelo maior
// modificador de Agilidade (regra caseira de dificuldade defensiva
// do módulo de regras — combateAtivo é a única fonte de estado de
// combate deste sistema).
export function ordenarPorIniciativa(participantes) {
    return Object.keys(participantes).sort((a, b) => {
        const A = participantes[a], B = participantes[b];
        if (B.iniciativa !== A.iniciativa) return B.iniciativa - A.iniciativa;
        return (B.modAgilidade ?? 0) - (A.modAgilidade ?? 0);
    });
}

// Inicia o combate: rola 1d20 + Agilidade pra cada participante já
// cadastrado em combateAtivo/participantes, calcula ações do turno e
// grava a ordem de iniciativa. Chamar DEPOIS de montar a lista de
// participantes pelo painel existente (adicionarParticipanteCombate).
// ---------------------------------------------------------------------
// CQC nível 2 (manual): "Avançar em direção a oponentes armados e
// derrubá-los tem modificador +1 em sua iniciativa [...]" — é
// condicional a uma escolha narrativa (nem todo personagem com CQC
// nível 2 está necessariamente fazendo esse avanço quando a iniciativa
// é rolada), então não dá pra aplicar automático feito o resto dos
// bônus de CQC. Em vez disso, ficha.js pergunta ao Mestre via checkbox
// ANTES de rolar (ver abrirModalBonusIniciativaCQC/iniciarIniciativaCombate
// mais abaixo). Esta função varre os participantes cadastrados no
// combate e devolve só quem TEM o nível pra oferecer a escolha —
// funciona pra ficha de jogador e NPC detalhado (NPC "rápido" não tem
// perícias cadastradas, então nunca aparece na lista).
//
// Mesma lista é reaproveitada em ficha.js pra oferecer o checkbox de
// CQC nível 4 ("Disparar e Avançar" — filtra pra nivel >= 4 na hora de
// montar a modal), já que os dois bônus são perguntados no mesmo passo
// pré-rolagem de iniciativa.
// ---------------------------------------------------------------------
export async function participantesElegiveisCQCIniciativa() {
    const snap = await get(ref(db, caminhoMesa("combateAtivo/participantes")));
    const participantesBase = snap.exists() ? snap.val() : {};
    const elegiveis = [];
    for (const [id, base] of Object.entries(participantesBase)) {
        let pericias = null;
        let nome = base.nome;
        if (base.tipo === "ficha") {
            const s = await get(ref(db, caminhoMesa(`fichas/${base.refId}`)));
            if (s.exists()) {
                const f = s.val();
                pericias = f.pericias || null;
                nome = (f.config && f.config.nomeExibicao) || nome;
            }
        } else {
            const s = await get(ref(db, caminhoMesa(`npcs/${base.refId}`)));
            if (s.exists()) {
                const n = s.val();
                if (n.modoDetalhado) pericias = n.pericias || null;
                nome = n.nome || nome;
            }
        }
        if (!pericias) continue;
        const entradaCQC = Object.values(pericias).find(p => p.nome === "CQC");
        const nivel = entradaCQC ? (Number(entradaCQC.nivel) || 0) : 0;
        if (nivel >= 2) elegiveis.push({ id, nome, nivel });
    }
    return elegiveis;
}

export async function iniciarIniciativaCombate(bonusIniciativaCQC = {}, dispararAvancarCQC = {}, acaoExtraCQC = {}) {
    const snap = await get(ref(db, caminhoMesa("combateAtivo/participantes")));
    const participantesBase = snap.exists() ? snap.val() : {};
    const ids = Object.keys(participantesBase);
    if (!ids.length) {
        throw new Error("Adicione ao menos um participante antes de iniciar o combate.");
    }

    // Lida uma única vez, antes do loop — com Godmode ativo E o
    // sub-toggle "ignorar penalidade de saúde" marcado, a penalidade de
    // Machucado/Muito Machucado sai zerada pra todos os participantes
    // (jogadores e NPCs) já no cálculo de iniciativa.
    const [snapGodmode, snapIgnorarSaude] = await Promise.all([
        get(ref(db, caminhoMesa("godmode"))),
        get(ref(db, caminhoMesa("godmodeIgnorarPenalidadeSaude")))
    ]);
    const godmodeAtivo = snapGodmode.exists() ? !!snapGodmode.val() : false;
    const ignorarPenalidadeSaude = godmodeAtivo && (snapIgnorarSaude.exists() ? !!snapIgnorarSaude.val() : false);

    const participantesAtualizados = {};
    for (const id of ids) {
        const base = participantesBase[id];
        const stats = await calcularStatsCombateParticipante(base, ignorarPenalidadeSaude);
        const rolagemBruta = rolarD20();
        const acoesMax = calcularAcoesMax(stats.velocidade);
        // CQC nível 2: +1 na iniciativa, só pra quem o Mestre marcou no
        // checkbox de abrirModalBonusIniciativaCQC (ver comentário em
        // participantesElegiveisCQCIniciativa acima) — bonusCQCIniciativa
        // fica salvo no participante só pra exibir a origem do +1 na UI
        // (badge "🥋 +1 CQC" no Gerenciador de Combate).
        const bonusCQC = bonusIniciativaCQC[id] ? 1 : 0;
        // Karatê Cobra Kai (manual pg. 22): +1 na iniciativa a cada 2
        // pontos na perícia — automático (sem checkbox, diferente do
        // +1 de CQC nível 2 acima, que É condicional a uma escolha
        // narrativa). Ver bonusCobraKaiIniciativa em dados-manual.js e
        // nivelCobraKai calculado em calcularStatsCombateParticipante.
        const bonusCobraKai = bonusCobraKaiIniciativa(stats.nivelCobraKai);
        // CQC nível 4 ("Disparar e Avançar" — manual pg. 23): quem foi
        // marcado no checkbox de abrirModalBonusIniciativaCQC reserva já
        // AGORA 1 ação do próprio 1º turno (o manual: "utilizando uma
        // ação do seu primeiro turno") — fica marcado como já gasta no
        // contador de ações, e dispararAvancarDisponivel libera o botão
        // "Disparar e Avançar" em ficha.js (resolverDispararAvancar),
        // que resolve os 2 disparos fora da ordem de turno. Como
        // avancarTurnoCombate só RESTAURA `acoes` pro máximo cheio ao
        // virar rodada (nunca no meio dela), essa reserva persiste até
        // o próprio 1º turno de quem marcou chegar.
        const dispararAvancar = !!dispararAvancarCQC[id];
        // CQC nível 5 ("Agente Impossível" — manual: "recebe uma ação
        // extra em seu turno para rolagens de CQC"). Diferente do nível
        // 2/4, não é condicional a nenhuma escolha narrativa — é sempre
        // ativo pra quem tem o nível, então ficha.js já manda esse mapa
        // pronto (filtrando nivel >= 5 na mesma lista de elegiveis que
        // monta os outros dois mapas), sem checkbox de confirmação.
        // Guardado num contador SEPARADO de `acoes` (acoesExtraCQC),
        // porque só serve pra rolagens de CQC (ver checarConsumoDeAcao/
        // ehCQC em ficha.js) — resetado a cada rodada em
        // avancarTurnoCombate, igual `acoes`.
        const temAcaoExtraCQC = !!acaoExtraCQC[id];
        // Regra da "iniciativa travada": quem tira 1 no d20 da própria
        // rolagem de iniciativa perde o primeiro turno inteiro (0 ações,
        // não age). Ao encerrar esse turno (ver avancarTurnoCombate),
        // rerrola o d20 e reordena a fila com a nova iniciativa — se
        // tirar 1 de novo, perde o turno seguinte também, e assim por
        // diante.
        const perdeuPrimeiroTurno = rolagemBruta === 1;
        participantesAtualizados[id] = {
            ...base,
            ...stats,
            rolagemBruta,
            iniciativa: rolagemBruta + stats.modAgilidade + bonusCQC + bonusCobraKai,
            bonusCQCIniciativa: !!bonusCQC,
            bonusCobraKaiIniciativa: bonusCobraKai,
            acoesMax,
            acoes: perdeuPrimeiroTurno ? 0 : (dispararAvancar ? Math.max(0, acoesMax - 1) : acoesMax),
            iniciativaTravada: perdeuPrimeiroTurno,
            dispararAvancarDisponivel: dispararAvancar,
            dispararAvancarUsado: false,
            acoesExtraCQCMax: temAcaoExtraCQC ? 1 : 0,
            acoesExtraCQC: temAcaoExtraCQC ? 1 : 0,
            // Ações de Esquiva/Bloqueio guardadas (manual pg. ~48): só
            // ficam disponíveis DEPOIS que o personagem já teve seu
            // próprio turno na rodada. Por isso começa em 0 pra todo
            // mundo — se alguém agir antes de você na primeira rodada,
            // você ainda não tem ação carregada e não pode
            // esquivar/bloquear. É um CONTADOR (não mais um booleano):
            // normalmente vale 1 (a guarda automática de fim de turno),
            // mas pode acumular mais se o personagem usar a manobra
            // "Esquivar" no próprio turno (ver adicionarEsquivaExtra),
            // permitindo esquivar de mais de um golpe na mesma rodada.
            esquivasDisponiveis: 0,
            // Ações guardadas (ver avancarTurnoCombate/confirmarAcaoPendente,
            // tipo "guardar_acao_combate"): começa em 0 — só ganha
            // conteúdo quando o Mestre aprova guardar ação(ões) sobrando
            // do fim de um turno.
            acoesGuardadas: 0
        };
    }

    const ordemTurnos = ordenarPorIniciativa(participantesAtualizados);

    await update(ref(db, caminhoMesa("combateAtivo")), {
        ativo: true,
        rodada: 1,
        ordemTurnos,
        turnoAtual: ordemTurnos[0],
        participantes: participantesAtualizados
    });

    return { ordemTurnos, participantes: participantesAtualizados };
}
