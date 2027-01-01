// CHUVA DE NEON — pedidos-mestre (recortado do antigo mestre.js)
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, set, get, update, push, remove, onValue } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { caminhoMesa } from "../base/mesa.js?v=20270101-concentracao1";
import { ehIdSaldoDeItem, idItemDoSaldo, campoSaldoDoItem, arredondarMoeda } from "../dados/dados-manual.js?v=20270101-concentracao1";


// ---------------------------------------------------------------------
// Sistema de Aprovação do Mestre — nenhuma ação "destrutiva" do jogador
// (remover item, mudar categoria, gastar dinheiro, dar item pra outro
// jogador) acontece na hora. Ela entra numa fila compartilhada, o
// Mestre vê em tempo real e só executa de fato quando confirma.
// ---------------------------------------------------------------------
export function ouvirAcoesPendentes(callback) {
    return onValue(ref(db, caminhoMesa("acoesPendentes")), (snap) => {
        if (!snap.exists()) { callback([]); return; }
        const valores = snap.val();
        callback(Object.entries(valores).map(([id, v]) => ({ id, ...v })).sort((a, b) => (a.criadoEm || 0) - (b.criadoEm || 0)));
    });
}

// tipo: "remover_item" | "mover_item" | "guardar_item" | "gastar_dinheiro" | "mover_dinheiro" | "dar_item" | "pegar_item_cenario" | "melhorar_veiculo_terceiro" | "reparar_veiculo_terceiro" | "instalar_implante" | "remover_implante" | "solicitar_item" | "solicitar_dinheiro"
export async function criarAcaoPendente({ tipo, fichaId, nomeJogador, detalhe, payload }) {
    const novaRef = push(ref(db, caminhoMesa("acoesPendentes")));
    await set(novaRef, { tipo, fichaId, nomeJogador: nomeJogador || fichaId, detalhe: detalhe || "", payload: payload || {}, criadoEm: Date.now() });
    return novaRef.key;
}

export async function rejeitarAcaoPendente(acaoId) {
    await remove(ref(db, caminhoMesa(`acoesPendentes/${acaoId}`)));
}

// Reversão do coma (item 6 do plano de saúde/complicações) — SEMPRE
// manual, chamada só pelo Mestre em Godmode, pelos dois caminhos
// documentados no plano: tratamento em hospital (item 3) OU Cirurgia de
// Campo (item 8) bem-sucedidos numa ferida relevante. O sistema não
// reverte sozinho só porque um teste passou — os dois tratamentos só
// SINALIZAM (histórico/badge) que a condição foi atendida; quem desliga
// de fato é o Mestre, aqui. Ao desligar, marca `saiuDoComaPendente` —
// consumida na PRÓXIMA recuperação de PV iniciada (dobra diasNecessarios,
// ver confirmarAcaoPendente "iniciar_recuperacao_pv" acima).
export async function reverterComaGodmode(fichaId) {
    await update(ref(db, caminhoMesa(`fichas/${fichaId}/dados`)), {
        coma: null,
        saiuDoComaPendente: true
    });
}

// "Acordar" do Desmaio Genérico (item 4) — sempre manual, resolvido pela
// mesa (teste de Constituição narrado, não rolado pelo sistema). Só
// desliga o badge/aviso; não há efeito mecânico pra reverter.
export async function acordarDesmaioGodmode(fichaId) {
    await update(ref(db, caminhoMesa(`fichas/${fichaId}/dados`)), { desmaiado: false });
}

// Executa de fato a ação pendente no banco e remove da fila. Só deve
// ser chamada pelo Mestre (a UI já restringe isso).
//
// Helpers pra debitar/creditar um saldo de uma ficha, aceitando tanto
// um saldo normal (fichas/{id}/saldos/{saldoId}) quanto a carteira
// digital de um item (fichas/{id}/inventario/{itemId}/saldoValor) —
// mesma dualidade de sempre, ver ehIdSaldoDeItem/idItemDoSaldo.
export async function debitarSaldoFicha(fichaId, saldoId, valor) {
    if (ehIdSaldoDeItem(saldoId)) {
        const itemId = idItemDoSaldo(saldoId);
        const campo = campoSaldoDoItem(saldoId);
        const snap = await get(ref(db, caminhoMesa(`fichas/${fichaId}/inventario/${itemId}/${campo}`)));
        const atual = snap.exists() && snap.val() !== null ? Number(snap.val()) : 0;
        await update(ref(db, caminhoMesa(`fichas/${fichaId}/inventario/${itemId}`)), { [campo]: arredondarMoeda(atual - valor) });
    } else {
        const snap = await get(ref(db, caminhoMesa(`fichas/${fichaId}/saldos/${saldoId}/valor`)));
        const atual = snap.exists() && snap.val() !== null ? Number(snap.val()) : 0;
        await update(ref(db, caminhoMesa(`fichas/${fichaId}/saldos/${saldoId}`)), { valor: arredondarMoeda(atual - valor) });
    }
}

export async function creditarSaldoFicha(fichaId, saldoId, valor) {
    if (ehIdSaldoDeItem(saldoId)) {
        const itemId = idItemDoSaldo(saldoId);
        const campo = campoSaldoDoItem(saldoId);
        const snap = await get(ref(db, caminhoMesa(`fichas/${fichaId}/inventario/${itemId}/${campo}`)));
        const atual = snap.exists() && snap.val() !== null ? Number(snap.val()) : 0;
        await update(ref(db, caminhoMesa(`fichas/${fichaId}/inventario/${itemId}`)), { [campo]: arredondarMoeda(atual + valor) });
    } else {
        const snap = await get(ref(db, caminhoMesa(`fichas/${fichaId}/saldos/${saldoId}/valor`)));
        const atual = snap.exists() && snap.val() !== null ? Number(snap.val()) : 0;
        await update(ref(db, caminhoMesa(`fichas/${fichaId}/saldos/${saldoId}`)), { valor: arredondarMoeda(atual + valor) });
    }
}
