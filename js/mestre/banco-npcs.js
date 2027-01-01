// CHUVA DE NEON — banco-npcs (recortado do antigo mestre.js)
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, set, update, push, remove, onValue } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { caminhoMesa } from "../base/mesa.js?v=20270101-concentracao1";
import { calcularSecundariosNpc } from "./npc-detalhado.js?v=20270101-concentracao1";

// ---------------------------------------------------------------------
// NPCs — gerador rápido de ficha de combate.
// ---------------------------------------------------------------------
export function ouvirNpcs(callback) {
    return onValue(ref(db, caminhoMesa("npcs")), (snap) => {
        if (!snap.exists()) { callback([]); return; }
        const valores = snap.val();
        callback(Object.entries(valores).map(([id, v]) => ({ id, ...v })));
    });
}

export async function excluirNpc(npcId) {
    await remove(ref(db, caminhoMesa(`npcs/${npcId}`)));
}

// ---------------------------------------------------------------------
// NPCs — Mini-Ficha Detalhada (Módulo 2). Sem pontos iniciais fixos e
// sem restrição de Função/Desvantagens: o Mestre digita os atributos
// primários livremente e o sistema calcula os secundários (ver
// npc-detalhado.js), com opção de sobrescrever qualquer um na mão.
// Reaproveita o mesmo nó `npcs/{id}` do gerador rápido — os dois
// convivem na mesma lista, diferenciados pelo campo `modoDetalhado`.
// ---------------------------------------------------------------------
export async function criarNpcDetalhado({ nome, npcDetalhado, reducoesDano, categoria, modelo }) {
    const secundarios = secundariosDoNpc(npcDetalhado);
    const novaRef = push(ref(db, caminhoMesa("npcs")));
    await set(novaRef, {
        nome: nome || "NPC sem nome",
        // Categoria em texto livre, opcional — só pra busca/filtro no
        // Painel de NPCs (plano-busca-categorias.txt, Fase A). "" =
        // "Sem categoria" na hora de listar/filtrar.
        categoria: categoria || "",
        // "Modelo" (plano-npc-modelo.txt): NPC marcado assim entra no
        // seletor "Preencher a partir de um modelo" do formulário de
        // criação — só serve pra pré-preencher um NPC NOVO (independente
        // desde a criação, nunca fica vinculado ao modelo original).
        modelo: !!modelo,
        pvs: secundarios.recursos.pv.valor,
        pvAtual: secundarios.recursos.pv.valor,
        periciasResumo: resumoPericiasNpc(npcDetalhado),
        itensEssenciais: "",
        atributos: resumoAtributosPrimariosNpc(npcDetalhado),
        atributosSecundarios: resumoSecundariosNpc(secundarios),
        agilidade: secundarios.secundarios.agilidade.valor,
        constituicao: Number(npcDetalhado.atributosPrimarios?.constituicao) || 0,
        // Array multi-tipo (mesmo modelo dos itens de proteção do
        // jogador): [{ tipo: "corte", valor: 2 }, { tipo: "perfurante", valor: 4 }, ...]
        reducoesDano: Array.isArray(reducoesDano) ? reducoesDano : [],
        criadoEm: Date.now(),
        modoDetalhado: true,
        vulgo: npcDetalhado.vulgo || "",
        idade: npcDetalhado.idade || "",
        funcaoNarrativa: npcDetalhado.funcaoNarrativa || "",
        // Nível do NPC (opcional, default 1) — só alimenta a sugestão de
        // faixa de PV na mini-ficha (ver faixaPvSugeridaNpc em
        // npc-detalhado.js); não trava nem recalcula nada sozinho aqui.
        nivel: Math.max(1, Number(npcDetalhado.nivel) || 1),
        atributosPrimarios: npcDetalhado.atributosPrimarios,
        secundariosOverride: npcDetalhado.secundariosOverride,
        periciasNpc: npcDetalhado.periciasNpc || {},
        // Ficha completa (Módulo 3) — ver normalizarNpcComoFicha em
        // normalizacao.js. Só existe pra NPC modoDetalhado.
        inventario: npcDetalhado.inventario || {},
        categoriasInventario: npcDetalhado.categoriasInventario || {},
        energiaAtual: npcDetalhado.energiaAtual ?? null
    });
    return novaRef.key;
}

export async function atualizarNpcDetalhado(npcId, { nome, npcDetalhado, reducoesDano, pvAtual, categoria, modelo }) {
    const secundarios = secundariosDoNpc(npcDetalhado);
    await update(ref(db, caminhoMesa(`npcs/${npcId}`)), {
        nome: nome || "NPC sem nome",
        categoria: categoria || "",
        modelo: !!modelo,
        pvs: secundarios.recursos.pv.valor,
        pvAtual: pvAtual !== undefined && pvAtual !== null ? Number(pvAtual) : secundarios.recursos.pv.valor,
        periciasResumo: resumoPericiasNpc(npcDetalhado),
        atributos: resumoAtributosPrimariosNpc(npcDetalhado),
        atributosSecundarios: resumoSecundariosNpc(secundarios),
        agilidade: secundarios.secundarios.agilidade.valor,
        constituicao: Number(npcDetalhado.atributosPrimarios?.constituicao) || 0,
        reducoesDano: Array.isArray(reducoesDano) ? reducoesDano : [],
        // Limpa os campos antigos (1 tipo só) assim que o NPC é salvo de
        // novo no modelo atual, pra não deixar dado fantasma que possa
        // confundir o fallback de compatibilidade em aplicarDano().
        protecaoTipo: null,
        protecaoValor: null,
        modoDetalhado: true,
        vulgo: npcDetalhado.vulgo || "",
        idade: npcDetalhado.idade || "",
        funcaoNarrativa: npcDetalhado.funcaoNarrativa || "",
        nivel: Math.max(1, Number(npcDetalhado.nivel) || 1),
        atributosPrimarios: npcDetalhado.atributosPrimarios,
        secundariosOverride: npcDetalhado.secundariosOverride,
        periciasNpc: npcDetalhado.periciasNpc || {}
    });
}

function secundariosDoNpc(npcDetalhado) {
    return calcularSecundariosNpc(npcDetalhado.atributosPrimarios, npcDetalhado.secundariosOverride);
}

function resumoPericiasNpc(npcDetalhado) {
    const pericias = Object.values(npcDetalhado.periciasNpc || {});
    if (!pericias.length) return "";
    return pericias.map(p => `${p.nome} ${p.nivel}`).join(", ");
}

function resumoAtributosPrimariosNpc(npcDetalhado) {
    const ap = npcDetalhado.atributosPrimarios || {};
    const rotulos = { forca: "For", constituicao: "Con", destreza: "Des", sabedoria: "Sab", inteligencia: "Int", raciocinio: "Rac", carisma: "Car", manipulacao: "Man" };
    return Object.entries(rotulos).map(([k, r]) => `${r} ${ap[k] || 0}`).join(", ");
}

function resumoSecundariosNpc(secundarios) {
    const partes = [
        ...Object.values(secundarios.secundarios).map(s => `${s.label} ${s.valor}`),
        ...Object.values(secundarios.recursos).map(r => `${r.label} ${r.valor}`)
    ];
    return partes.join(", ");
}
