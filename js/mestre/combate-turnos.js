// CHUVA DE NEON — combate-turnos (recortado do antigo mestre.js)
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, set, get, update, remove } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { caminhoMesa } from "../base/mesa.js?v=20270101-concentracao1";
import { rolarD20 } from "../base/regras-rolagem.js?v=20270101-concentracao1";
import { registrarRolagem } from "../ficha/calendario.js?v=20270101-concentracao1";
import { processarStatusInicioTurno } from "./sangramento-status.js?v=20270101-concentracao1";
import { calcularAcoesMax, calcularStatsCombateParticipante, ordenarPorIniciativa } from "./combate-iniciativa.js?v=20270101-concentracao1";
import { criarAcaoPendente } from "./pedidos-mestre.js?v=20270101-concentracao1";


// Passa a vez pro próximo participante na ordem de iniciativa. A cada
// troca de turno (não só ao virar rodada), RECALCULA a Velocidade Total
// (e portanto o teto de ações) de todo mundo a partir do PV atual — e
// só ao voltar ao início da ordem restaura o contador de ações pro novo
// máximo cheio.
//
// Isso importa porque Machucado/Muito Machucado cortam Velocidade, e o
// PV de alguém pode mudar no meio da própria rodada (levou dano antes
// da vez dele agir) depois que "Iniciar Combate" já tinha calculado as
// ações máximas uma vez lá atrás. Sem recalcular a cada troca de turno,
// o Gerenciador de Combate continuava oferecendo ações de antes de o
// personagem ficar Machucado/Muito Machucado.
export async function avancarTurnoCombate() {
    const snap = await get(ref(db, caminhoMesa("combateAtivo")));
    const estado = snap.val();

    if (!estado?.ativo || !estado.ordemTurnos?.length) {
        throw new Error("Não há combate com iniciativa em andamento.");
    }

    const { ordemTurnos, turnoAtual, participantes, rodada } = estado;
    const indiceAtual = ordemTurnos.indexOf(turnoAtual);
    const proximoIndice = (indiceAtual + 1) % ordemTurnos.length;
    const novoTurno = ordemTurnos[proximoIndice];
    const virouRodada = proximoIndice === 0;

    const atualizacoes = { turnoAtual: novoTurno };

    // Quem estava agindo agora "guarda" mais uma ação de Esquiva/Bloqueio
    // pro próximo golpe que receber, até usá-la (ver usarEsquivaBloqueio).
    // É somado (não sobrescrito) porque o personagem pode já ter
    // acumulado esquivas extras usando a manobra "Esquivar" no próprio
    // turno (ver adicionarEsquivaExtra) — a guarda automática de fim de
    // turno não deve zerar esse estoque.
    if (participantes[turnoAtual]) {
        const esquivasAtuais = Number(participantes[turnoAtual].esquivasDisponiveis) || 0;
        atualizacoes[`participantes/${turnoAtual}/esquivasDisponiveis`] = esquivasAtuais + 1;
    }

    // Guardar ação: se quem está encerrando o turno ainda tem ação(ões)
    // do turno sobrando (não gastou tudo), isso vira uma pergunta pro
    // Mestre na fila de Ações Pendentes ("guardar_acao_combate" — ver
    // confirmarAcaoPendente abaixo) em vez de simplesmente perder as
    // ações. Se o Mestre aprovar, elas viram "ações guardadas"
    // (acoesGuardadas) que o personagem pode gastar depois, MESMO fora
    // do seu próprio turno — ver consumirAcaoCombate, que recorre a
    // acoesGuardadas quando `acoes` já está zerado, e
    // checarConsumoDeAcao em ficha.js, que libera a rolagem fora do
    // turno quando há acoesGuardadas disponíveis. Se o Mestre rejeitar,
    // nada muda — as ações que sobraram simplesmente se perdem, igual
    // já acontecia antes dessa funcionalidade existir.
    if (participantes[turnoAtual]) {
        const acoesSobrando = Number(participantes[turnoAtual].acoes) || 0;
        if (acoesSobrando > 0) {
            const nomeQuemEncerrou = participantes[turnoAtual].nome || turnoAtual;
            await criarAcaoPendente({
                tipo: "guardar_acao_combate",
                fichaId: turnoAtual,
                nomeJogador: nomeQuemEncerrou,
                detalhe: `${nomeQuemEncerrou} encerrou o turno com ${acoesSobrando} ação(ões) sobrando. Guardar para usar fora do turno?`,
                payload: { participanteId: turnoAtual, quantidade: acoesSobrando }
            });
        }
    }

    if (virouRodada) {
        atualizacoes.rodada = (rodada || 1) + 1;
    }

    // Tick System (Sangramento e outros efeitos por turno): processa os
    // status de quem está prestes a agir ANTES do recálculo de PV/
    // Velocidade/estado de saúde logo abaixo — assim o dano do tick já
    // entra nesse mesmo recálculo, e não só na próxima troca de turno.
    let notasStatus = [];
    // Psicotrópico nível 2 / Parte 5.1: se quem está prestes a agir
    // ENTROU neste turno com "perde_acao_temporizado" ainda ativo
    // (turnosRestantes > 0 antes do tick abaixo decrementar), o turno
    // que está começando agora consome 1 ação da economia normal —
    // checado com o status de ANTES do tick de propósito: mesmo no
    // turno em que o efeito acaba (turnosRestantes vira 0 agora), ele
    // ainda estava ativo quando este turno começou, então ainda vale
    // pra este turno (só não vale mais a partir do próximo).
    const bloqueiaAcaoNovoTurno = !!(participantes[novoTurno] && participantes[novoTurno].statusAtivos &&
        Object.values(participantes[novoTurno].statusAtivos).some(s => s && s.tipo === "perde_acao_temporizado" && (Number(s.turnosRestantes) || 0) > 0));
    if (participantes[novoTurno]) {
        const { statusFinal, notas } = await processarStatusInicioTurno(novoTurno, participantes[novoTurno]);
        if (statusFinal) {
            atualizacoes[`participantes/${novoTurno}/statusAtivos`] = statusFinal;
            // Já aplicado direto no nó da ficha/NPC por aplicarDano() lá
            // dentro — refletir aqui também pra não ler o PV velho da
            // rodada passada no loop de recálculo abaixo.
            participantes[novoTurno] = { ...participantes[novoTurno], statusAtivos: statusFinal };
        }
        notasStatus = notas;
    }

    // Regra da "iniciativa travada" (ver iniciarIniciativaCombate e
    // adicionarParticipanteCombate): quem tirou 1 no d20 da iniciativa
    // perdeu o turno que está terminando agora (ficou com 0 ações,
    // travado, sem poder agir). Ao encerrar esse turno — ou seja, agora,
    // na troca pra quem vem a seguir — rerrola o d20 dele. Se tirar 1 de
    // novo, o próximo turno dele TAMBÉM fica travado; senão, destrava
    // (some o iniciativaTravada) e a fila inteira é reordenada com a
    // nova iniciativa. `novoTurno` já foi decidido acima a partir da
    // ordem ATUAL da fila, então reordenar aqui não atropela quem é o
    // próximo a agir agora — só muda a partir de onde a fila continua
    // dali pra frente.
    let precisaReordenarFila = false;
    if (participantes[turnoAtual] && participantes[turnoAtual].iniciativaTravada) {
        const travado = participantes[turnoAtual];
        const novaRolagem = rolarD20();
        const bonusCQCAtual = travado.bonusCQCIniciativa ? 1 : 0;
        const bonusCobraKaiAtual = Number(travado.bonusCobraKaiIniciativa) || 0;
        const novaIniciativa = novaRolagem + (Number(travado.modAgilidade) || 0) + bonusCQCAtual + bonusCobraKaiAtual;
        const aindaTravado = novaRolagem === 1;
        atualizacoes[`participantes/${turnoAtual}/rolagemBruta`] = novaRolagem;
        atualizacoes[`participantes/${turnoAtual}/iniciativa`] = novaIniciativa;
        atualizacoes[`participantes/${turnoAtual}/iniciativaTravada`] = aindaTravado;
        // Atualiza a cópia local também, pra tanto o recálculo de ações
        // do loop abaixo (que usa Math.min contra o valor atual de
        // `acoes`) quanto o reordenamento da fila usarem o valor novo.
        participantes[turnoAtual] = { ...travado, rolagemBruta: novaRolagem, iniciativa: novaIniciativa, iniciativaTravada: aindaTravado, acoes: aindaTravado ? 0 : travado.acoesMax };
        precisaReordenarFila = true;
        notasStatus = [
            ...notasStatus,
            `${travado.nome} tinha perdido o turno (rolou 1 na iniciativa) e rerrolou ao encerrá-lo: novo resultado ${novaRolagem}, iniciativa ${novaIniciativa}.${aindaTravado ? " Tirou 1 de novo — perde o próximo turno também." : " Destravado, volta a agir normalmente no próximo turno."}`
        ];
    }

    // Mesma combinação Godmode + "ignorar penalidade de saúde" usada em
    // iniciarIniciativaCombate — recalcular tem que respeitar o mesmo
    // Godmode que já vale pro resto do combate.
    const [snapGodmode, snapIgnorarSaude] = await Promise.all([
        get(ref(db, caminhoMesa("godmode"))),
        get(ref(db, caminhoMesa("godmodeIgnorarPenalidadeSaude")))
    ]);
    const godmodeAtivo = snapGodmode.exists() ? !!snapGodmode.val() : false;
    const ignorarPenalidadeSaude = godmodeAtivo && (snapIgnorarSaude.exists() ? !!snapIgnorarSaude.val() : false);

    for (const id of ordemTurnos) {
        if (!participantes[id]) continue;
        const statsAtualizados = await calcularStatsCombateParticipante(participantes[id], ignorarPenalidadeSaude);
        const acoesMaxAtualizado = calcularAcoesMax(statsAtualizados.velocidade);
        atualizacoes[`participantes/${id}/modAgilidade`] = statsAtualizados.modAgilidade;
        atualizacoes[`participantes/${id}/velocidade`] = statsAtualizados.velocidade;
        atualizacoes[`participantes/${id}/pv`] = statsAtualizados.pv;
        atualizacoes[`participantes/${id}/pvMax`] = statsAtualizados.pvMax;
        atualizacoes[`participantes/${id}/estadoSaude`] = statsAtualizados.estadoSaude;
        atualizacoes[`participantes/${id}/estadoSaudeLabel`] = statsAtualizados.estadoSaudeLabel;
        atualizacoes[`participantes/${id}/energia`] = statsAtualizados.energia;
        atualizacoes[`participantes/${id}/energiaMax`] = statsAtualizados.energiaMax;
        atualizacoes[`participantes/${id}/estadoEnergia`] = statsAtualizados.estadoEnergia;
        atualizacoes[`participantes/${id}/estadoEnergiaLabel`] = statsAtualizados.estadoEnergiaLabel;
        atualizacoes[`participantes/${id}/acoesMax`] = acoesMaxAtualizado;
        // Rodada virando: reseta pro novo máximo cheio (comportamento de
        // sempre). Meio da rodada: só TRAVA o contador de ações restantes
        // no novo teto se ele tiver caído (ex: tinha 3/3 guardadas,
        // machucou e o novo máximo é 1 — trava em 1); nunca aumenta o
        // que já foi gasto de volta.
        atualizacoes[`participantes/${id}/acoes`] = virouRodada
            ? acoesMaxAtualizado
            : Math.min(Number(participantes[id].acoes) || 0, acoesMaxAtualizado);
        // CQC nível 5: mesma lógica de reset/trava do `acoes` normal,
        // só que baseada em acoesExtraCQCMax (0 pra quem não tem o
        // nível — nunca escreve nada além de 0 nesse caso).
        const acoesExtraCQCMax = Number(participantes[id].acoesExtraCQCMax) || 0;
        if (acoesExtraCQCMax > 0) {
            atualizacoes[`participantes/${id}/acoesExtraCQC`] = virouRodada
                ? acoesExtraCQCMax
                : Math.min(Number(participantes[id].acoesExtraCQC) || 0, acoesExtraCQCMax);
        }
    }

    // Aplica o desconto de 1 ação do "perde_acao_temporizado" (ver
    // bloqueiaAcaoNovoTurno acima) só DEPOIS do loop que acabou de
    // decidir `acoes` de todo mundo pra esta troca de turno — assim o
    // desconto vale independente de ter virado rodada ou não (mesma
    // lógica em qualquer um dos dois ramos do `acoes` calculados
    // acima). Nunca deixa negativo.
    if (bloqueiaAcaoNovoTurno && participantes[novoTurno]) {
        const chaveAcoesNovoTurno = `participantes/${novoTurno}/acoes`;
        const acoesCalculadas = Number(atualizacoes[chaveAcoesNovoTurno] ?? participantes[novoTurno].acoes) || 0;
        atualizacoes[chaveAcoesNovoTurno] = Math.max(0, acoesCalculadas - 1);
        notasStatus = [
            ...notasStatus,
            `${participantes[novoTurno].nome || novoTurno}: efeito psicotrópico ativo consome 1 ação deste turno.`
        ];
    }

    if (precisaReordenarFila) {
        atualizacoes.ordemTurnos = ordenarPorIniciativa(participantes);
    }

    await update(ref(db, caminhoMesa("combateAtivo")), atualizacoes);

    for (const nota of notasStatus) {
        await registrarRolagem({ quem: "Tick de status", modificador: 0, resultado: nota, detalhe: nota });
    }

    return { turnoAtual: novoTurno, nome: (participantes[novoTurno] && participantes[novoTurno].nome) || novoTurno, notasStatus };
}

// Consome 1 ação do turno do participante (chamar isso na hora de uma
// rolagem/ataque durante o combate ativo). Nunca deixa negativo.
export async function consumirAcaoCombate(participanteId) {
    const caminho = ref(db, caminhoMesa(`combateAtivo/participantes/${participanteId}/acoes`));
    const snap = await get(caminho);
    const atual = snap.exists() ? Number(snap.val()) : 0;

    if (atual > 0) {
        const novo = atual - 1;
        await set(caminho, novo);
        return novo;
    }

    // Sem ação do turno atual sobrando: tenta gastar de uma ação
    // guardada (ver "guardar_acao_combate" em avancarTurnoCombate/
    // confirmarAcaoPendente) — é isso que permite ao personagem agir
    // fora do seu próprio turno, desde que o Mestre já tenha aprovado
    // guardar a ação antes. Se também não houver ação guardada, não faz
    // nada (mesmo comportamento de antes: nunca fica negativo).
    const caminhoGuardadas = ref(db, caminhoMesa(`combateAtivo/participantes/${participanteId}/acoesGuardadas`));
    const snapGuardadas = await get(caminhoGuardadas);
    const guardadasAtual = snapGuardadas.exists() ? Number(snapGuardadas.val()) : 0;
    if (guardadasAtual > 0) {
        await set(caminhoGuardadas, guardadasAtual - 1);
    }
    return 0;
}

// Consome 1 ação EXTRA de CQC (nível 5, "Agente Impossível" — manual:
// "recebe uma ação extra em seu turno para rolagens de CQC"). Separada
// de consumirAcaoCombate porque essa ação só serve pra rolagens
// especificamente de CQC (ver checarConsumoDeAcao/ehCQC em ficha.js,
// que só recorre a este contador quando o normal já zerou) — nunca é
// somada ao `acoes` normal, senão viraria uma ação genérica igual
// qualquer outra. Nunca deixa negativo.
export async function consumirAcaoExtraCQC(participanteId) {
    const caminho = ref(db, caminhoMesa(`combateAtivo/participantes/${participanteId}/acoesExtraCQC`));
    const snap = await get(caminho);
    const atual = snap.exists() ? Number(snap.val()) : 0;
    const novo = Math.max(0, atual - 1);
    await set(caminho, novo);
    return novo;
}

// Marca que o "Disparar e Avançar" de CQC nível 4 (ver iniciarIniciativaCombate
// acima, que reserva a ação) já foi usado nesta rodada — chamado por
// resolverDispararAvancar em ficha.js depois de resolver os 2 disparos,
// só pra sumir com o botão (a ação em si já tinha sido descontada na
// hora de rolar a iniciativa, não aqui).
export async function marcarDispararAvancarUsado(participanteId) {
    await set(ref(db, caminhoMesa(`combateAtivo/participantes/${participanteId}/dispararAvancarUsado`)), true);
}

// Reseta o Recuo de UMA arma específica de UM personagem/NPC específico
// (combateAtivo/disparosPorFicha/{idDisparo}/{itemId}) — chamado assim
// que a ação de disparo é efetivamente gasta (consumida na hora ou
// validada depois pelo Mestre, ver confirmarAcaoPendente abaixo).
// Regra: dá pra puxar o gatilho até 3 vezes por ação (mais, com
// especializações que aumentem esse limite); o modificador de Recuo só
// vale pros disparos SUBSEQUENTES dentro da MESMA sequência de disparos
// de UMA ação — uma vez que a ação acaba (é gasta), a próxima sequência
// de disparos (próxima ação) começa do zero, sem penalidade.
export async function resetarRecuoArma(idDisparo, itemId) {
    if (!idDisparo || !itemId) return;
    await remove(ref(db, caminhoMesa(`combateAtivo/disparosPorFicha/${idDisparo}/${itemId}`)));
}

// Usa UMA das ações de Esquiva/Bloqueio guardadas do alvo pra anular (ou
// reduzir) um golpe recebido (manual: "no seu turno, você tem uma ação
// de bloqueio/esquiva que fica guardada para quando receber um golpe").
// Só funciona se houver ao menos 1 disponível no estoque (o alvo já
// teve seu turno nesta rodada, ou usou a manobra "Esquivar" no próprio
// turno pra guardar uma extra — ver adicionarEsquivaExtra). Cada golpe
// recebido consome no máximo 1 do estoque, nunca mais — mesmo tendo 2+
// esquivas guardadas, um único golpe só "gasta" uma; o resto fica
// guardado pro PRÓXIMO golpe que vier a acertar o personagem (isso já
// é garantido pela própria mecânica: responderReacaoPendente só chama
// esta função uma vez por golpe). Retorna true se conseguiu consumir
// (golpe anulado/reduzido) ou false se o alvo não tinha nenhuma
// esquiva guardada.
export async function usarEsquivaBloqueio(participanteId) {
    const caminho = ref(db, caminhoMesa(`combateAtivo/participantes/${participanteId}/esquivasDisponiveis`));
    const snap = await get(caminho);
    const disponivel = snap.exists() ? Number(snap.val()) || 0 : 0;
    if (disponivel <= 0) return false;
    await set(caminho, disponivel - 1);
    return true;
}

// Concede uma esquiva extra guardada a um participante quando ele usa a
// manobra "Esquivar" no próprio turno (ver renderizarManobrasCombate em
// ficha.js), em vez de só contar com a guarda automática de fim de
// turno. Empilha em cima do que já estiver guardado — permite anular
// mais de um golpe recebido na mesma rodada (cada golpe ainda consome
// só 1, ver usarEsquivaBloqueio).
export async function adicionarEsquivaExtra(participanteId) {
    const caminho = ref(db, caminhoMesa(`combateAtivo/participantes/${participanteId}/esquivasDisponiveis`));
    const snap = await get(caminho);
    const atual = snap.exists() ? Number(snap.val()) || 0 : 0;
    const novo = atual + 1;
    await set(caminho, novo);
    return novo;
}

// ---------------------------------------------------------------------
// Contra-ataque imediato do Aparar (manual: "pode atacar imediatamente
// com modificador -1"). Fica guardado por participante — quem aparou
// tem até seu próximo ataque (não precisa esperar o próprio turno) pra
// usá-lo; ficha.js consome isso sozinho no fluxo normal de "Usar" arma,
// aplicando o modificador e mirando automaticamente em quem atacou.
// ---------------------------------------------------------------------
export async function definirContraAtaquePendente(participanteId, dados) {
    await set(ref(db, caminhoMesa(`combateAtivo/contraAtaquePendente/${participanteId}`)), dados);
}

export async function consumirContraAtaquePendente(participanteId) {
    const caminho = ref(db, caminhoMesa(`combateAtivo/contraAtaquePendente/${participanteId}`));
    const snap = await get(caminho);
    if (!snap.exists()) return null;
    await remove(caminho);
    return snap.val();
}
