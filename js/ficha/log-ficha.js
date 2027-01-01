// =====================================================================
// REGISTRO DE ALTERAÇÕES DAS FICHAS
// =====================================================================
// Quem observa é o site do MESTRE (só quando ele está com a página aberta).
// Para cada ficha de jogador da mesa o site compara "como estava" com "como
// está agora" e grava a diferença em `logs/{mesaId}/{login}` — não importa
// de onde a mudança veio (botão do site, console do navegador, outro
// aparelho). Por isso o log pega até quem altera a ficha por fora do site.
//
// - "Como estava" fica em `logBase/{mesaId}/{login}` (só o Mestre lê/grava).
//   Se o Mestre ficou um tempo sem abrir o site, a primeira abertura
//   compara com esse último estado guardado e registra o que mudou nesse
//   meio tempo (a hora gravada é a da DETECÇÃO, não a da mudança).
// - NPCs ficam de fora: só olha `mesas/{mesaId}/fichas` (jogadores).
// - Só o Mestre da mesa cria entradas, e as Regras do banco não deixam
//   ninguém editar nem apagar uma entrada depois de criada.
// - Quem lê: o Mestre (todas) e cada jogador (só a própria ficha).
// - Ficam de fora de propósito, por serem barulho que muda o tempo todo:
//   PV/energia atuais, ferimentos, estados de combate e anotações.

import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import {
    ref, get, set, update, push, onChildAdded, onChildChanged, serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";

// Campos de `dados` que mudam o tempo todo ou não são "evolução" da ficha.
const DADOS_IGNORADOS = new Set([
    "pvAtual", "energiaAtual", "ultimoPagamentoCustoVida",
    "desmaiado", "saiuDoComaPendente"
]);

const ROTULOS_DADOS = {
    nome: "Nome", vulgo: "Vulgo", idade: "Idade", nacionalidade: "Nacionalidade", funcao: "Função",
    maldade: "Maldade", remorso: "Remorso", status: "Status",
    nivel: "Nível", xp: "XP",
    forca: "Força", constituicao: "Constituição", destreza: "Destreza", sabedoria: "Sabedoria",
    inteligencia: "Inteligência", raciocinio: "Raciocínio", carisma: "Carisma", manipulacao: "Manipulação",
    padraoDeVida: "Padrão de vida", ganhoFixo: "Ganho fixo", criacaoConcluida: "Criação concluída"
};
const ATRIBUTOS = new Set(["forca", "constituicao", "destreza", "sabedoria", "inteligencia", "raciocinio", "carisma", "manipulacao"]);

const MAX_ENTRADAS_POR_MUDANCA = 60;

export function formatarValor(v) {
    if (v === null || v === undefined || v === "") return "—";
    if (typeof v === "boolean") return v ? "sim" : "não";
    if (typeof v === "number") return v.toLocaleString("pt-BR");
    return String(v);
}

// ---------------------------------------------------------------------
// 1) Recorta da ficha só o que importa pro registro (e já num formato
//    que dá pra guardar no banco e comparar depois).
// ---------------------------------------------------------------------
function textoDe(v, chaveReserva) {
    if (v && typeof v === "object") return String(v.nome || v.titulo || chaveReserva);
    if (v === true) return String(chaveReserva);
    return String(v ?? chaveReserva);
}

export function rastrearFicha(ficha) {
    const f = ficha || {};
    const dados = {};
    for (const [k, v] of Object.entries(f.dados || {})) {
        if (DADOS_IGNORADOS.has(k)) continue;
        if (v === null || v === undefined || typeof v === "object") continue;
        dados[k] = v;
    }
    const saldos = {};
    for (const [id, s] of Object.entries(f.saldos || {})) {
        if (!s) continue;
        saldos[id] = { nome: s.nome || id, valor: Number(s.valor) || 0 };
    }
    const inventario = {};
    for (const [id, it] of Object.entries(f.inventario || {})) {
        if (!it) continue;
        const reg = { nome: it.nome || "(sem nome)" };
        if (it.quantidade !== null && it.quantidade !== undefined) reg.quantidade = Number(it.quantidade) || 0;
        if (it.categoria) reg.categoria = String(it.categoria);
        if (it.dentroDe) reg.dentroDe = String(it.dentroDe);
        if (it.saldoValor !== null && it.saldoValor !== undefined) reg.saldoValor = Number(it.saldoValor) || 0;
        inventario[id] = reg;
    }
    const pericias = {};
    for (const [k, v] of Object.entries(f.pericias || {})) {
        if (v && typeof v === "object") {
            const n = v.nivel ?? v.valor ?? v.pontos;
            pericias[k] = n !== undefined ? Number(n) || 0 : JSON.stringify(v);
        } else {
            pericias[k] = (typeof v === "number") ? v : String(v ?? "");
        }
    }
    const listaPorNome = (obj) => {
        const out = {};
        for (const [k, v] of Object.entries(obj || {})) out[k] = textoDe(v, k);
        return out;
    };
    const p2k = { _v: true };
    for (const c of Object.values(f.darknetCredenciais?.p2k || {})) {
        if (!c?.id) continue;
        p2k[c.id] = {
            nome: c.nome || "sem nick", pontuacao: Number(c.pontuacao) || 0, verificado: c.verificado === true,
            niveis: [1, 2, 3, 4, 5].filter(n => !Object.values(c.niveisRecusados || {}).map(Number).includes(n)).join(", ") || "nenhum"
        };
    }
    return {
        p2k, dados, saldos, inventario, pericias,
        vantagens: listaPorNome(f.vantagens),
        desvantagens: listaPorNome(f.desvantagens),
        especializacoes: listaPorNome(f.especializacoes),
        veiculos: listaPorNome(f.veiculos)
    };
}

// ---------------------------------------------------------------------
// 2) Compara dois recortes e devolve as linhas do registro.
// ---------------------------------------------------------------------
function uniao(a, b) { return Array.from(new Set([...Object.keys(a || {}), ...Object.keys(b || {})])); }

export function compararRecortes(antes, depois) {
    const out = [];
    const add = (tipo, texto) => out.push({ tipo, texto });
    const A = antes || {}, D = depois || {};

    // dados (nível, XP, atributos, status...)
    for (const k of uniao(A.dados, D.dados)) {
        const a = (A.dados || {})[k], b = (D.dados || {})[k];
        if (a === b) continue;
        const rotulo = ROTULOS_DADOS[k] || k;
        const tipo = (k === "xp" || k === "nivel") ? "xp" : (ATRIBUTOS.has(k) ? "pericia" : "ficha");
        add(tipo, `${rotulo}: ${formatarValor(a)} → ${formatarValor(b)}`);
    }

    // saldos (dinheiro)
    for (const id of uniao(A.saldos, D.saldos)) {
        const a = (A.saldos || {})[id], b = (D.saldos || {})[id];
        if (!a && b) add("dinheiro", `Saldo criado: ${b.nome} (${formatarValor(b.valor)})`);
        else if (a && !b) add("dinheiro", `Saldo removido: ${a.nome} (tinha ${formatarValor(a.valor)})`);
        else if (a.valor !== b.valor) add("dinheiro", `${b.nome}: ${formatarValor(a.valor)} → ${formatarValor(b.valor)}`);
    }

    // inventário
    for (const id of uniao(A.inventario, D.inventario)) {
        const a = (A.inventario || {})[id], b = (D.inventario || {})[id];
        if (!a && b) {
            add("item", `Item adicionado: ${b.nome}${b.quantidade ? ` (x${b.quantidade})` : ""}${b.categoria ? ` — em ${b.categoria}` : ""}`);
        } else if (a && !b) {
            add("item", `Item removido: ${a.nome}${a.quantidade ? ` (x${a.quantidade})` : ""}`);
        } else if (a && b) {
            const nome = b.nome;
            if (a.nome !== b.nome) add("item", `Item renomeado: ${a.nome} → ${b.nome}`);
            if (a.quantidade !== b.quantidade) add("item", `${nome}: quantidade ${formatarValor(a.quantidade)} → ${formatarValor(b.quantidade)}`);
            if (a.categoria !== b.categoria) add("item", `${nome}: movido de "${a.categoria || "—"}" para "${b.categoria || "—"}"`);
            if (a.dentroDe !== b.dentroDe) add("item", `${nome}: ${b.dentroDe ? "guardado dentro de outro item" : "retirado de dentro de outro item"}`);
            if (a.saldoValor !== b.saldoValor) add("dinheiro", `${nome} (dinheiro físico): ${formatarValor(a.saldoValor)} → ${formatarValor(b.saldoValor)}`);
        }
    }

    // perícias
    for (const k of uniao(A.pericias, D.pericias)) {
        const a = (A.pericias || {})[k], b = (D.pericias || {})[k];
        if (a === b) continue;
        if (a === undefined) add("pericia", `Perícia adquirida: ${k} (${formatarValor(b)})`);
        else if (b === undefined) add("pericia", `Perícia removida: ${k}`);
        else add("pericia", `Perícia ${k}: ${formatarValor(a)} → ${formatarValor(b)}`);
    }

    // P2K (registro antigo, sem esse recorte, só passa a valer daqui pra frente)
    if (A.p2k) {
        for (const id of uniao(A.p2k, D.p2k)) {
            if (id === "_v") continue;
            const a = A.p2k[id], b = (D.p2k || {})[id];
            if (!b) { add("ficha", `P2K: perfil removido: ${a.nome}`); continue; }
            if (!a) add("ficha", `P2K: perfil criado: ${b.nome}`);
            const antes = a || { pontuacao: 0, verificado: false, niveis: "1, 2, 3, 4, 5" };
            if (antes.niveis !== b.niveis) add("ficha", `P2K (${b.nome}): níveis aceitos ${antes.niveis} → ${b.niveis}`);
        }
    }

    // listas simples
    const listas = [
        ["vantagens", "Vantagem", "pericia"], ["desvantagens", "Desvantagem", "pericia"],
        ["especializacoes", "Especialização", "pericia"], ["veiculos", "Veículo", "item"]
    ];
    for (const [chave, rotulo, tipo] of listas) {
        for (const k of uniao(A[chave], D[chave])) {
            const a = (A[chave] || {})[k], b = (D[chave] || {})[k];
            if (a === undefined && b !== undefined) add(tipo, `${rotulo} adicionado(a): ${b}`);
            else if (a !== undefined && b === undefined) add(tipo, `${rotulo} removido(a): ${a}`);
        }
    }
    return out;
}

// ---------------------------------------------------------------------
// 3) Observador (só roda no site do Mestre).
// ---------------------------------------------------------------------
function limparParaBanco(obj) { return JSON.parse(JSON.stringify(obj)); }

export function iniciarObservadorLog(mesaId) {
    if (!mesaId) return;
    const base = {};        // login -> último recorte conhecido
    const fila = {};        // login -> promessa (processa um por vez)
    const refFichas = ref(db, `mesas/${mesaId}/fichas`);

    async function processar(login, ficha) {
        const atual = limparParaBanco(rastrearFicha(ficha));
        let anterior = base[login];
        if (anterior === undefined) {
            const snap = await get(ref(db, `logBase/${mesaId}/${login}`));
            anterior = snap.exists() ? snap.val() : null;
        }
        if (anterior === null) {
            // Primeira vez que o Registro vê essa ficha: só guarda o ponto de partida.
            base[login] = atual;
            await set(ref(db, `logBase/${mesaId}/${login}`), atual);
            return;
        }
        const mudancas = compararRecortes(anterior, atual);
        if (!mudancas.length) { base[login] = atual; return; }

        let linhas = mudancas;
        if (linhas.length > MAX_ENTRADAS_POR_MUDANCA) {
            linhas = [
                ...linhas.slice(0, MAX_ENTRADAS_POR_MUDANCA),
                { tipo: "ficha", texto: `…e mais ${linhas.length - MAX_ENTRADAS_POR_MUDANCA} alteração(ões) de uma vez.` }
            ];
        }
        const lote = {};
        for (const l of linhas) {
            const chave = push(ref(db, `logs/${mesaId}/${login}`)).key;
            lote[chave] = { t: serverTimestamp(), tipo: l.tipo, texto: String(l.texto).slice(0, 380) };
        }
        await update(ref(db, `logs/${mesaId}/${login}`), lote);
        base[login] = atual;
        await set(ref(db, `logBase/${mesaId}/${login}`), atual);
    }

    function enfileirar(snap) {
        const login = snap.key;
        const ficha = snap.val();
        fila[login] = (fila[login] || Promise.resolve())
            .then(() => processar(login, ficha))
            .catch((err) => console.warn("Registro: não consegui processar a ficha de", login, err));
    }

    onChildAdded(refFichas, enfileirar);
    onChildChanged(refFichas, enfileirar);
}
