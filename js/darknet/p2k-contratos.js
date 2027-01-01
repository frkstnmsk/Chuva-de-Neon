// CHUVA DE NEON — contratos do Pay to Kill (P2K)
// Rolagem com sucesso gera um contrato (nível 1 a 5) que fica na fila do
// Mestre. Quando ele confirma, a pontuação (= nível) e o pagamento (se
// houver) caem direto na ficha.
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, get, set, update, push, serverTimestamp, onValue } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { caminhoMesa, obterMesaIdAtual } from "../base/mesa.js?v=20270101-concentracao1";
import { todosOsSaldos, ehIdSaldoDeItem, idItemDoSaldo, campoSaldoDoItem, subtipoSaldoDoId, arredondarMoeda } from "../dados/dados-saldos.js?v=20270101-concentracao1";

export const DIFICULDADE_P2K = 15;

// Serviços e pagamento médio conforme o manual (seção Dark Net).
export const CONTRATOS_P2K = {
    1: { nome: "Serviço de porrada", pontos: 1, pagamento: 0.1, unidade: "moedas" },
    2: { nome: "Serviço de internação", pontos: 2, pagamento: 0.2, unidade: "moedas" },
    3: { nome: "Serviço de morte", pontos: 3, pagamento: 1, unidade: "moedas" },
    4: { nome: "Serviço profissional", pontos: 5, pagamento: 2, unidade: "moedas" },
    5: { nome: "Serviço de chacina", pontos: null, pagamento: 3, unidade: "notas" }
};

// A rolagem só decide SE aparece trabalho (sucesso contra a dificuldade 15).
// O nível é sorteado, com chances iguais, entre os que o jogador aceita; com
// um só, é ele. Níveis 4 e 5 só entram pra perfil verificado pela administração.
// Devolve 0 quando não há nenhum nível possível.
export function sortearNivelContrato(credencial = {}) {
    const recusados = credencial.niveisRecusados || [];
    const niveis = [1, 2, 3, 4, 5].filter(n => !recusados.includes(n) && (n < 4 || credencial.verificado));
    return niveis.length ? niveis[Math.floor(Math.random() * niveis.length)] : 0;
}

export function textoPontos(nivel) {
    const p = CONTRATOS_P2K[nivel].pontos;
    return p === null ? "pontuação definida pelo Mestre" : `+${p} de pontuação`;
}

// Pontuação e selo de verificado ficam em `p2kPerfis/{ficha}/{credencial}`,
// fora da ficha: o jogador escreve na própria ficha, mas nesse nó só o Mestre
// (ver database.rules.json). O que estiver dentro da ficha é ignorado.
let perfis = {};

export function aplicarPerfisP2K(fichaId, lista) {
    if (!perfis._migrado) return;
    for (const c of lista) {
        const p = perfis[fichaId]?.[c.id];
        c.pontuacao = Number(p?.pontos) || 0;
        c.verificado = p?.verificado === true;
    }
}

export function ouvirPerfisP2K(aoMudar) {
    onValue(ref(db, caminhoMesa("p2kPerfis")), (snap) => { perfis = snap.val() || {}; aoMudar(); });
}

// Só no site do Mestre, uma única vez: leva o que já existia nas fichas.
export async function migrarPerfisP2K() {
    if ((await get(ref(db, caminhoMesa("p2kPerfis/_migrado")))).exists()) return;
    const atuais = (await get(ref(db, caminhoMesa("p2kPerfis")))).val() || {};
    const fichas = (await get(ref(db, caminhoMesa("fichas")))).val() || {};
    const gravacoes = { _migrado: true };
    for (const [fichaId, ficha] of Object.entries(fichas)) {
        for (const c of Object.values(ficha?.darknetCredenciais?.p2k || {})) {
            if (!c?.id || atuais[fichaId]?.[c.id]) continue;
            gravacoes[`${fichaId}/${c.id}`] = { pontos: Number(c.pontuacao) || 0, verificado: c.verificado === true };
        }
    }
    await update(ref(db, caminhoMesa("p2kPerfis")), gravacoes);
}

// Alteração manual do Mestre (campo "pontos" ou "verificado"), já registrada.
export async function definirPerfilP2K(fichaId, credencial, campo, valor) {
    const caminho = ref(db, caminhoMesa(`p2kPerfis/${fichaId}/${credencial.id}/${campo}`));
    const snap = await get(caminho);
    const antes = campo === "pontos" ? Number(snap.val()) || 0 : snap.val() === true;
    if (antes === valor) return;
    await set(caminho, valor);
    const nick = credencial.nome ? ` (${credencial.nome})` : "";
    await registrarLogP2K(fichaId, campo === "pontos"
        ? `P2K${nick}: Mestre alterou a pontuação ${antes} → ${valor}.`
        : `P2K${nick}: perfil ${valor ? "verificado pelo Mestre" : "deixou de ser verificado"}.`);
}

// Grava no Registro da ficha (só o Mestre tem permissão de escrever lá).
export async function registrarLogP2K(fichaId, texto) {
    try {
        await set(push(ref(db, `logs/${obterMesaIdAtual()}/${fichaId}`)), { t: serverTimestamp(), tipo: "ficha", texto: texto.slice(0, 380) });
    } catch (err) {
        console.warn("P2K: não consegui gravar no Registro", err);
    }
}

export function textoPagamento(nivel) {
    const c = CONTRATOS_P2K[nivel];
    const unidade = c.pagamento === 1 ? c.unidade.slice(0, -1) : c.unidade;
    return `${String(c.pagamento).replace(".", ",")} ${unidade}`;
}

// Uma chave por credencial: só um contrato em aberto por vez.
const idAcaoContrato = (fichaId, credencialId) => `p2k_${fichaId}_${credencialId}`;

export async function contratoEmAberto(fichaId, credencialId) {
    const snap = await get(ref(db, caminhoMesa(`acoesPendentes/${idAcaoContrato(fichaId, credencialId)}`)));
    return snap.exists() ? snap.val() : null;
}

export async function criarContratoP2K({ fichaId, credencialId, nomeJogador, nick, nivel, resultado }) {
    const nickTexto = nick ? ` (${nick})` : "";
    await set(ref(db, caminhoMesa(`acoesPendentes/${idAcaoContrato(fichaId, credencialId)}`)), {
        tipo: "contrato_p2k",
        fichaId,
        nomeJogador,
        detalhe: `${nomeJogador}${nickTexto} concluiu o pedido de Pay to Kill?`,
        payload: { credencialId, nivel, resultado },
        criadoEm: Date.now()
    });
}

// "Sim" do Mestre: pontuação, pagamento e saída da fila numa gravação só.
// extras.saldoDestinoId vazio = só pontuação.
export async function confirmarContratoP2K(acao, extras = {}) {
    const { fichaId, payload } = acao;
    const nivel = Number(payload.nivel);
    if (!CONTRATOS_P2K[nivel]) throw new Error("Nível de contrato inválido.");

    const snapAcao = await get(ref(db, caminhoMesa(`acoesPendentes/${acao.id}`)));
    if (!snapAcao.exists()) throw new Error("Esse contrato já foi resolvido.");

    const snapFicha = await get(ref(db, caminhoMesa(`fichas/${fichaId}`)));
    const ficha = snapFicha.exists() ? snapFicha.val() : {};
    const lista = Object.entries(ficha.darknetCredenciais?.p2k || {});
    const achada = lista.find(([, c]) => c && c.id === payload.credencialId);
    if (!achada) throw new Error("A credencial P2K desse contrato não existe mais. Recuse o pedido.");
    const [, credencial] = achada;

    const base = `fichas/${fichaId}`;
    const pontos = CONTRATOS_P2K[nivel].pontos ?? Math.floor(Number(extras.pontos));
    if (!(pontos >= 0) || (CONTRATOS_P2K[nivel].pontos === null && extras.pontos === "")) throw new Error("Informe a pontuação desse serviço.");
    const perfil = (await get(ref(db, caminhoMesa(`p2kPerfis/${fichaId}/${credencial.id}`)))).val();
    const migrado = (await get(ref(db, caminhoMesa("p2kPerfis/_migrado")))).exists();
    const antes = Number(perfil ? perfil.pontos : (!migrado && credencial.pontuacao)) || 0;
    const verificado = perfil ? perfil.verificado === true : (!migrado && credencial.verificado === true);
    if (nivel >= 4 && !verificado) throw new Error(`Nível ${nivel} exige perfil verificado. Verifique o perfil ou recuse o pedido.`);
    if (extras.faltaDestino) throw new Error("Escolha a forma de pagamento e a carteira que vai receber.");
    let pago = "sem pagamento agora";
    const gravacoes = {
        [`p2kPerfis/${fichaId}/${credencial.id}/pontos`]: antes + pontos,
        [`p2kPerfis/${fichaId}/${credencial.id}/verificado`]: verificado,
        [`acoesPendentes/${acao.id}`]: null
    };

    const saldoId = extras.saldoDestinoId;
    if (saldoId) {
        const valor = arredondarMoeda(extras.valor);
        if (!(valor > 0)) throw new Error("Informe o valor do pagamento.");
        const saldo = saldosDaFicha(ficha).find(s => s.id === saldoId);
        if (!saldo) throw new Error("Esse saldo não existe mais na ficha. Escolha outro.");
        const caminho = ehIdSaldoDeItem(saldoId)
            ? `${base}/inventario/${idItemDoSaldo(saldoId)}/${campoSaldoDoItem(saldoId)}`
            : `${base}/saldos/${saldoId}/valor`;
        gravacoes[caminho] = arredondarMoeda(saldo.valor + valor);
        pago = `pago ${valor.toLocaleString("pt-BR")} em ${saldo.nome} (manual: ${textoPagamento(nivel)})`;
    }

    await update(ref(db, caminhoMesa()), gravacoes);
    await registrarLogP2K(fichaId, `P2K${credencial.nome ? ` (${credencial.nome})` : ""}: contrato nível ${nivel} — ${CONTRATOS_P2K[nivel].nome} CONCLUÍDO (rolagem ${payload.resultado}). Pontuação ${antes} → ${antes + pontos}; ${pago}.`);
}

// Carteira antiga só tinha saldoValor: conta como notas (mesma regra de
// normalizacao-inventario.js), pra um pagamento não apagar o que já havia.
function saldosDaFicha(ficha) {
    const inventario = Object.fromEntries(Object.entries(ficha.inventario || {}).map(([id, it]) =>
        [id, it.tag === "eletronico" ? { ...it, saldoNotas: it.saldoNotas ?? it.saldoValor ?? 0 } : it]));
    return todosOsSaldos({ ...ficha, inventario });
}

const FORMAS_PAGAMENTO = {
    moedas: "Moedas (carteira digital)",
    notas: "Notas (carteira digital)",
    cn: "CN$ (coroas)"
};

// Miolo do cartão do Mestre: contrato, forma de pagamento, carteira (ou
// saldo) de destino e valor. Devolve ler() com o que foi escolhido.
export function montarCamposContratoP2K(card, acao, ficha) {
    const nivel = Number(acao.payload?.nivel);
    const contrato = CONTRATOS_P2K[nivel];
    if (!contrato) return { ler: () => ({}) };

    const criar = (tag, props = {}) => {
        const el = Object.assign(document.createElement(tag), props);
        if (tag !== "div") el.style.width = "100%";
        return el;
    };
    const info = criar("div", { className: "hint", textContent: `Contrato nível ${nivel} — ${contrato.nome} · ${textoPontos(nivel)} · pagamento do manual: ${textoPagamento(nivel)}` });

    const forma = criar("select");
    forma.add(new Option("Sem pagamento agora (só pontuação)", ""));
    for (const [id, nome] of Object.entries(FORMAS_PAGAMENTO)) forma.add(new Option(`Pagar em ${nome}`, id));

    const destino = criar("select", { hidden: true });
    const aviso = criar("div", { className: "hint", hidden: true });
    const valor = criar("input", { type: "number", min: "0", step: "0.1", placeholder: "Valor a pagar", hidden: true });
    const pontos = criar("input", { type: "number", min: "0", step: "1", placeholder: "Pontuação desse serviço", hidden: contrato.pontos !== null });

    const saldos = ficha ? saldosDaFicha(ficha) : [];

    forma.addEventListener("change", () => {
        const escolhida = forma.value;
        const opcoes = saldos.filter(s => escolhida === "cn" ? !s.virtual : subtipoSaldoDoId(s.id) === escolhida);
        destino.length = 0;
        if (opcoes.length !== 1) destino.add(new Option(escolhida === "cn" ? "-- em qual saldo? --" : "-- em qual carteira digital? --", ""));
        opcoes.forEach(s => destino.add(new Option(`${s.nome} (${s.valor})`, s.id)));
        destino.hidden = !escolhida || !opcoes.length;
        valor.hidden = destino.hidden;
        aviso.hidden = !escolhida || opcoes.length > 0;
        aviso.textContent = escolhida === "cn"
            ? "Esse personagem não tem nenhum saldo em CN$."
            : "Esse personagem não tem carteira digital. No inventário, edite um item Eletrônico dele e marque como carteira digital.";
        // Só sugere o valor do manual na mesma moeda; não há conversão definida.
        valor.value = escolhida === contrato.unidade ? contrato.pagamento : "";
    });

    card.append(info, forma, destino, aviso, valor, pontos);
    return {
        ler: () => ({
            pontos: pontos.value,
            ...(!forma.value ? {} : destino.value
                ? { saldoDestinoId: destino.value, valor: Number(valor.value) }
                : { faltaDestino: true })
        })
    };
}
