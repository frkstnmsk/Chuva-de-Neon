// ============================================================
// alvo.js — dados de QUEM ESTÁ SENDO ALVO/DEFENDENDO.
//
// Jogador e NPC detalhado passam pelo mesmo cálculo: os dois viram uma
// "ficha" normalizada e somam os mesmos buffs/debuffs (itens, vantagens,
// desvantagens, especializações, fatos universais, drogas, abstinência e
// efeitos temporários de combate). Nada aqui lê a ficha aberta na tela.
// ============================================================

import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, get } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { caminhoMesa } from "../base/mesa.js?v=20270101-concentracao1";
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { normalizarFicha, normalizarNpcComoFicha } from "../ficha/normalizacao-ficha.js?v=20270101-concentracao1";
import { coletarModificadores, calcularDerivados } from "../ficha/regras-modificadores.js?v=20270101-concentracao1";
import { calcularEstadoSaude, calcularEstadoEnergia, temPericiaTreinada } from "../saude/regras-estado.js?v=20270101-concentracao1";

// Penalidades temporárias de combate (sedativo, psicotrópico...) do alvo.
function penalidadesTemporarias(tipo, refId) {
    const participantes = (estado.combateAtivoCache && estado.combateAtivoCache.participantes) || {};
    const p = Object.values(participantes).find(x => x.tipo === tipo && x.refId === refId);
    const todos = [];
    for (const status of Object.values((p && p.statusAtivos) || {})) {
        if (!status || status.tipo !== "penalidade_temporizada") continue;
        if ((Number(status.turnosRestantes) || 0) <= 0) continue;
        for (const alvo of [].concat(status.alvos || [])) {
            if (alvo) todos.push({ alvo, valor: Number(status.valor) || 0, origem: `Efeito temporário: ${status.origem || status.label || "?"}` });
        }
    }
    return todos;
}

// Retorna null se o alvo não existe. `ficha` é null só pro NPC "rápido"
// (sem mini-ficha detalhada, não tem o que somar além dos efeitos
// temporários, que vêm em `modificadores`).
export async function carregarAlvo(tipo, refId) {
    const snap = await get(ref(db, caminhoMesa(`${tipo === "ficha" ? "fichas" : "npcs"}/${refId}`)));
    if (!snap.exists()) return null;
    const raw = snap.val();
    const ficha = tipo === "ficha"
        ? normalizarFicha(raw)
        : (raw.modoDetalhado && raw.atributosPrimarios ? normalizarNpcComoFicha(refId, raw) : null);
    const temporarias = penalidadesTemporarias(tipo, refId);
    if (!ficha) return { raw, ficha: null, modificadores: temporarias, estadoSaude: null, estadoEnergia: null };

    const cal = estado.calendarioAtual;
    const modificadores = [
        ...coletarModificadores(ficha, cal ? cal.diaIndice : null, cal ? cal.hora : null),
        ...temporarias
    ];
    const derivados = calcularDerivados(ficha.dados, modificadores);
    const override = ficha.dados.pvMaximoOverride;
    const pvMax = (override !== null && override !== undefined && override !== "")
        ? (Number(override) || 0)
        : Math.round(derivados.recursos.pv.total) + (Number(ficha.dados.pvBonusExtra) || 0);
    const pvAtual = (ficha.dados.pvAtual !== null && ficha.dados.pvAtual !== undefined) ? Number(ficha.dados.pvAtual) : pvMax;
    const estadoSaude = calcularEstadoSaude(pvAtual, pvMax, temPericiaTreinada(ficha.pericias, "Tolerância"), false);
    const energiaMax = Math.round(derivados.recursos.energia.total);
    const energiaAtual = (ficha.dados.energiaAtual !== null && ficha.dados.energiaAtual !== undefined) ? Number(ficha.dados.energiaAtual) : energiaMax;
    const estadoEnergia = calcularEstadoEnergia(energiaAtual, energiaMax, false);
    return { raw, ficha, modificadores, derivados, estadoSaude, estadoEnergia };
}
