// CHUVA DE NEON — passar-dia (recortado do antigo mestre.js)
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, set, get, update, remove, onValue } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { caminhoMesa } from "../base/mesa.js?v=20270101-concentracao1";
import { calcularPvMaximo } from "../ficha/regras-atributos.js?v=20270101-concentracao1";
import { avancarRecuperacaoPV } from "../saude/regras-estado.js?v=20270101-concentracao1";
import { horasTotaisCalendario } from "../ficha/regras-modificadores.js?v=20270101-concentracao1";
import { passarUmDia, avancarNDias, dispararAvisoCustoVida } from "../ficha/calendario.js?v=20270101-concentracao1";
import { avancarDiasTreinamento } from "../pericias/regras-treinamento.js?v=20270101-concentracao1";
import { ehIdSaldoDeItem, idItemDoSaldo, campoSaldoDoItem } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { custoSemanalPadraoDeVida } from "./mestre-config.js?v=20270101-concentracao1";


// Recuperação de PVs (manual) — usado tanto por "Passar o dia" (1 dia)
// quanto pelo Timeskip (N dias): pra cada ficha com dados/recuperacaoPV
// ativa (autorizada antes pelo Mestre via Ação Pendente, ver
// confirmarAcaoPendente "iniciar_recuperacao_pv" abaixo), avança
// `quantidadeDias`, credita o PV proporcional recuperado e devolve um
// resumo por ficha (pra reportar ao Mestre quanto PV voltou e, se a
// recuperação terminou antes do fim do período, quantos dias sobraram).
async function processarRecuperacoesPV(fichasAtivas, quantidadeDias, diaIndiceAtual) {
    const recuperacoesPV = [];
    for (const [fichaId, ficha] of Object.entries(fichasAtivas)) {
        const rec = ficha.dados && ficha.dados.recuperacaoPV;
        const avanco = avancarRecuperacaoPV(rec, quantidadeDias);
        if (!avanco) continue;

        const pvMax = calcularPvMaximo(ficha, diaIndiceAtual);
        const pvAtualAntes = Number(ficha.dados.pvAtual ?? pvMax);
        const pvAtualDepois = Math.min(pvMax, pvAtualAntes + avanco.pvRecuperadosNestaLeva);

        await update(ref(db, caminhoMesa(`fichas/${fichaId}/dados`)), {
            pvAtual: pvAtualDepois,
            recuperacaoPV: {
                ...rec,
                diasDecorridos: avanco.novoDiasDecorridos,
                ativa: !avanco.completo
            }
        });

        // Repouso completo: as feridas já tratadas (que é a única forma
        // de o repouso ter começado — ver bloqueio em
        // renderizarRecuperacaoPV, atributos.js) somem da ficha, e
        // qualquer infecção pendente é curada junto — inclusive a
        // "solta" (aplicada via condição/combate, sem ferida vinculada;
        // ver aplicarInfeccao/curarInfeccaoPersistente em mestre.js),
        // que sincronizarFlagInfeccaoAgregada sozinha não alcançaria por
        // não haver ferida nenhuma pra olhar.
        if (avanco.completo) {
            const snapFeridas = await get(ref(db, caminhoMesa(`fichas/${fichaId}/feridas`)));
            if (snapFeridas.exists()) {
                const feridas = snapFeridas.val();
                for (const [feridaId, ferida] of Object.entries(feridas)) {
                    if (ferida && ferida.estado === "tratada") {
                        await remove(ref(db, caminhoMesa(`fichas/${fichaId}/feridas/${feridaId}`)));
                    }
                }
            }
            await remove(ref(db, caminhoMesa(`fichas/${fichaId}/dados/infeccao`)));
        }

        recuperacoesPV.push({
            fichaId,
            nomeFicha: (ficha.config && ficha.config.nomeExibicao) || fichaId,
            pvRecuperados: avanco.pvRecuperadosNestaLeva,
            pvAtual: pvAtualDepois,
            pvMax,
            completo: avanco.completo,
            diasSobrando: avanco.diasSobrando
        });
    }
    return recuperacoesPV;
}

// ---------------------------------------------------------------------
// Fase 8 do plano de efeitos médicos (Torniquete Tático) — limitação
// registrada como "sem automação", só um LEMBRETE pro Mestre (nunca
// dano automático — dano permanente em membro é grave demais pra
// automatizar sem confirmação humana). Reaproveita o MESMO mecanismo
// dos popups de treinamento acima (fila num nó da mesa, ouvida em
// tempo real pelo Mestre) — chamada por passarODia/passarVariosDias
// abaixo, então a checagem só acontece nos saltos de Passar o
// Dia/Timeskip (que avançam em blocos de 24h — não existe um "avançar
// só X horas" nesta base). Granularidade grosseira, mas ainda cobre o
// caso real: o torniquete não passa despercebido além do próximo corte
// de dia.
// Diferente de popupTreinamento (que reconstrói a fila inteira a cada
// chamada, porque representa "todo treino ativo AGORA"), aqui cada
// aviso é INCREMENTAL — usa `update()` em vez de `set()` — porque um
// torniquete já avisado (`torniquete.avisado`) não entra de novo, então
// sobrescrever o nó inteiro apagaria avisos anteriores ainda não
// descartados pelo Mestre.
// ---------------------------------------------------------------------
async function sinalizarAvisosTorniquete(fichasAtivas, calendario) {
    const avisos = [];
    for (const [fichaId, ficha] of Object.entries(fichasAtivas)) {
        const torniquete = ficha.dados && ficha.dados.torniquete;
        if (!torniquete || torniquete.avisado) continue;
        const ativoDesde = Number(torniquete.ativoDesde);
        if (!Number.isFinite(ativoDesde)) continue;
        const horasAgora = horasTotaisCalendario(calendario.diaIndice, calendario.hora);
        if (horasAgora === null || horasAgora - ativoDesde < 1) continue;
        avisos.push({
            fichaId,
            nomeFicha: (ficha.config && ficha.config.nomeExibicao) || fichaId,
            itemNome: torniquete.itemNome || "Torniquete"
        });
        await update(ref(db, caminhoMesa(`fichas/${fichaId}/dados/torniquete`)), { avisado: true });
    }
    if (avisos.length) {
        await update(ref(db, caminhoMesa("avisoTorniquete")), Object.fromEntries(avisos.map((a, i) => [`t${i}_${Date.now()}`, { ...a, timestamp: Date.now() }])));
    }
    return avisos;
}

export function ouvirAvisoTorniquete(callback) {
    return onValue(ref(db, caminhoMesa("avisoTorniquete")), (snap) => {
        if (!snap.exists()) { callback([]); return; }
        const valores = snap.val();
        callback(Object.entries(valores).map(([id, v]) => ({ id, ...v })));
    });
}

export async function descartarAvisoTorniquete(avisoId) {
    await remove(ref(db, caminhoMesa(`avisoTorniquete/${avisoId}`)));
}

// ---------------------------------------------------------------------
// Flashbang: botão do Mestre que dispara o efeito de tela em TODOS os
// clientes logados nessa mesa (jogadores e o próprio Mestre) ao mesmo
// tempo — grava só um timestamp; quem está ouvindo (ver
// configurarFlashbang em ficha.js) decide sozinho a sequência visual
// (mensagem "FLASHBANG" por meio segundo, tela branca por 3 segundos).
// `set` (não `update`/lista) de propósito: não precisa de histórico, só
// do último disparo — e cada clique sobrescreve o anterior, então dois
// cliques seguidos ainda disparam duas vezes (timestamps diferentes).
export async function dispararFlashbang() {
    await set(ref(db, caminhoMesa("flashbang")), { timestamp: Date.now() });
}

export function ouvirFlashbang(callback) {
    return onValue(ref(db, caminhoMesa("flashbang")), (snap) => {
        if (!snap.exists()) return;
        const valor = snap.val();
        callback(Number(valor.timestamp) || 0);
    });
}

// ---------------------------------------------------------------------
// Passar o Dia — avança o calendário, dispara aviso de Domingo, e
// dispara o popup de treinamento pra cada ficha com treino ativo.
// ---------------------------------------------------------------------
export async function passarODia(calendarioAtual, fichasAtivas) {
    const { calendario, virouDomingo } = await passarUmDia(calendarioAtual);

    if (virouDomingo) {
        await dispararAvisoCustoVida();
        // Ganho fixo semanal — creditado automaticamente (sem precisar de
        // confirmação do jogador, diferente do custo semanal, que continua
        // exigindo confirmação via aviso). Vai sempre pro saldo "limpo"
        // (Dinheiro limpo na conta).
        for (const [fichaId, ficha] of Object.entries(fichasAtivas)) {
            const ganhoFixo = Number(ficha.dados && ficha.dados.ganhoFixo) || 0;
            if (ganhoFixo > 0) {
                const atual = Number(ficha.saldos && ficha.saldos.limpo && ficha.saldos.limpo.valor) || 0;
                await update(ref(db, caminhoMesa(`fichas/${fichaId}/saldos/limpo`)), { valor: atual + ganhoFixo });
            }
        }
    }

    // Sinaliza popup de treinamento pro Mestre, por ficha com treino
    // ativo. `dias: 1` porque "Passar o Dia" sempre avança 1 dia só (ver
    // passarVariosDias abaixo pro caso do Timeskip, que avança N).
    const popups = [];
    for (const [fichaId, ficha] of Object.entries(fichasAtivas)) {
        if (ficha.treinamento && ficha.treinamento.ativo) {
            popups.push({ fichaId, nomeFicha: (ficha.config && ficha.config.nomeExibicao) || fichaId, dias: 1 });
        }
    }
    if (popups.length) {
        await set(ref(db, caminhoMesa("popupTreinamento")), Object.fromEntries(popups.map((p, i) => [`p${i}_${Date.now()}`, { ...p, timestamp: Date.now() }])));
    }

    const avisosTorniquete = await sinalizarAvisosTorniquete(fichasAtivas, calendario);

    const recuperacoesPV = await processarRecuperacoesPV(fichasAtivas, 1, calendario.diaIndice);

    return { calendario, virouDomingo, popups, avisosTorniquete, recuperacoesPV };
}

// ---------------------------------------------------------------------
// Timeskip — avança N dias de uma vez (botão "Timeskip" no calendário
// do Mestre). Mesma ideia de passarODia acima, mas: (1) o calendário só
// é escrito uma vez no final, e (2) dispara UM aviso de custo de vida
// pra CADA Domingo atravessado no período (não um só), formando uma
// fila — cada ficha paga um de cada vez, e o próximo só aparece depois
// que o anterior for pago (ver avaliarAvisoCustoVida em ficha.js).
export async function passarVariosDias(calendarioAtual, fichasAtivas, quantidade) {
    const { calendario, domingos } = await avancarNDias(calendarioAtual, quantidade);

    if (domingos > 0) {
        await dispararAvisoCustoVida(domingos);
        // Ganho fixo semanal — creditado automaticamente uma vez por
        // Domingo atravessado (mesma regra de passarODia, só que
        // multiplicada pela quantidade de Domingos do período).
        for (const [fichaId, ficha] of Object.entries(fichasAtivas)) {
            const ganhoFixo = Number(ficha.dados && ficha.dados.ganhoFixo) || 0;
            if (ganhoFixo > 0) {
                const atual = Number(ficha.saldos && ficha.saldos.limpo && ficha.saldos.limpo.valor) || 0;
                await update(ref(db, caminhoMesa(`fichas/${fichaId}/saldos/limpo`)), { valor: atual + ganhoFixo * domingos });
            }
        }
    }

    // Sinaliza popup de treinamento pro Mestre, por ficha com treino
    // ativo — igual passarODia, mas com `dias: quantidade`: ao confirmar
    // o popup, o treino avança os N dias inteiros do Timeskip de uma vez
    // (via confirmarAvancoTreinamento → avancarDiasTreinamento), com os
    // dias excedentes cascateando pra fila de espera em vez de se
    // perderem (ver treinamento.js).
    const popups = [];
    for (const [fichaId, ficha] of Object.entries(fichasAtivas)) {
        if (ficha.treinamento && ficha.treinamento.ativo) {
            popups.push({ fichaId, nomeFicha: (ficha.config && ficha.config.nomeExibicao) || fichaId, dias: quantidade });
        }
    }
    if (popups.length) {
        await set(ref(db, caminhoMesa("popupTreinamento")), Object.fromEntries(popups.map((p, i) => [`p${i}_${Date.now()}`, { ...p, timestamp: Date.now() }])));
    }

    const avisosTorniquete = await sinalizarAvisosTorniquete(fichasAtivas, calendario);

    // Recuperação de PVs (manual) — pra cada ficha com uma recuperação
    // já autorizada pelo Mestre e em andamento (dados/recuperacaoPV, ver
    // criarAcaoPendente "iniciar_recuperacao_pv" / confirmarAcaoPendente
    // abaixo), avança os `quantidade` dias do Timeskip dentro dela,
    // credita o PV proporcional recuperado nesta leva e — se a
    // recuperação terminar ANTES do fim do Timeskip — registra quantos
    // dias sobraram sem uso. O resumo (recuperacoesPV) volta pro Mestre
    // ver o que aconteceu com cada ficha durante esse período.
    const recuperacoesPV = await processarRecuperacoesPV(fichasAtivas, quantidade, calendario.diaIndice);

    return { calendario, domingos, popups, avisosTorniquete, recuperacoesPV };
}

export function ouvirPopupTreinamento(callback) {
    return onValue(ref(db, caminhoMesa("popupTreinamento")), (snap) => {
        if (!snap.exists()) { callback([]); return; }
        const valores = snap.val();
        callback(Object.entries(valores).map(([id, v]) => ({ id, ...v })));
    });
}

export async function confirmarAvancoTreinamento(fichaId, popupId, dias = 1) {
    const snap = await get(ref(db, caminhoMesa(`fichas/${fichaId}`)));
    if (!snap.exists()) return [];
    const ficha = snap.val();
    if (!ficha.treinamento) return [];
    const concluidos = avancarDiasTreinamento(ficha, dias);
    await update(ref(db, caminhoMesa(`fichas/${fichaId}`)), { treinamento: ficha.treinamento, dados: ficha.dados, pericias: ficha.pericias });
    if (popupId) await remove(ref(db, caminhoMesa(`popupTreinamento/${popupId}`)));
    return concluidos;
}

export async function descartarPopupTreinamento(popupId) {
    await remove(ref(db, caminhoMesa(`popupTreinamento/${popupId}`)));
}

// ---------------------------------------------------------------------
// Aplica o custo de vida semanal de uma ficha (chamado pelo jogador ou
// Mestre ao responder o aviso de Domingo), debitando do saldo escolhido
// (por id, ex: "limpo", "sujo", "bolso" ou um saldo customizado).
// ---------------------------------------------------------------------
// `pendenteId` identifica QUAL Domingo pendente da fila (ver
// avisoCustoVida/pendentes em calendario.js) está sendo pago agora.
// Marcamos ele como pago só nesta ficha (custoVidaPagos/{pendenteId}),
// já que cada jogador tem seu próprio ritmo de pagamento — se um
// Timeskip atravessou 2 Domingos, essa mesma função é chamada 2 vezes
// (uma por pendente), e o próximo aviso só reaparece pro jogador depois
// que este for confirmado (ver avaliarAvisoCustoVida em ficha.js).
export async function pagarCustoSemanal(fichaId, fichaAtual, saldoId, pendenteId) {
    const custoBase = custoSemanalPadraoDeVida(fichaAtual.dados.padraoDeVida);
    const extras = Object.values(fichaAtual.gastosExtras || {}).reduce((acc, g) => acc + (Number(g.valor) || 0), 0);
    const total = custoBase + extras;
    const atualizacoesDados = { ultimoPagamentoCustoVida: Date.now() };
    if (pendenteId) atualizacoesDados[`custoVidaPagos/${pendenteId}`] = true;
    if (ehIdSaldoDeItem(saldoId)) {
        const itemId = idItemDoSaldo(saldoId);
        const campo = campoSaldoDoItem(saldoId);
        const item = (fichaAtual.inventario && fichaAtual.inventario[itemId]) || {};
        const atual = Number(item[campo]) || 0;
        await update(ref(db, caminhoMesa(`fichas/${fichaId}/inventario/${itemId}`)), { [campo]: atual - total });
        await update(ref(db, caminhoMesa(`fichas/${fichaId}/dados`)), atualizacoesDados);
        return total;
    }
    const saldo = (fichaAtual.saldos && fichaAtual.saldos[saldoId]) || { valor: 0 };
    const atual = Number(saldo.valor) || 0;
    await update(ref(db, caminhoMesa(`fichas/${fichaId}/saldos/${saldoId}`)), { valor: atual - total });
    await update(ref(db, caminhoMesa(`fichas/${fichaId}/dados`)), atualizacoesDados);
    return total;
}
