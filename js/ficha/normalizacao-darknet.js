// CHUVA DE NEON — normalizacao-darknet (recortado do antigo normalizacao.js)


// Determinações eram um único textarea de texto livre (linhas "1. ...",
// "2. ...") e viraram uma caixa de texto por slot — a quantidade de
// slots depende do Nível do personagem (ver maxDeterminacoes em
// abas/determinacoes.js: 3 no nível 1, 6 no nível 3, 9 no nível 6, 10 no nível 9).
// Aqui só normalizamos o formato de armazenamento pra um array de
// strings; fichas já migradas (raw já é array) passam direto, e o
// texto livre antigo é quebrado por linha, descartando a numeração
// manual que o próprio jogador digitava.
// Credenciais da Dark Net — modelo novo (ver plano-darknet-credenciais.txt,
// Parte 1): cada credencial passou de string solta pra um objeto com
// nome + pontuação (só usada por sites com fórmula tipo P2K — ver
// DARKNET_SITES_PONTUACAO em ficha.js) + avaliações (só usada por sites
// tipo Creators/RabbitHole/BlackPrint — ver DARKNET_SITES_AVALIACAO).
// Sites sem fórmula (Dm, Void, P2C, DarkArt) recebem o mesmo formato de
// objeto, só que pontuacao/avaliacoes nunca são lidos/editados neles.
//
// Aceita as DUAS formas que podem chegar do Realtime Database:
//   - formato ANTIGO: { [siteId]: string[] } — cada string vira uma
//     credencial nova com pontuacao 0 e avaliacoes [].
//   - formato NOVO: { [siteId]: object[] } — cada objeto é limpo campo
//     a campo (nunca confia cegamente no que veio do banco).
// Qualquer outra coisa (null, tipo errado, item corrompido dentro da
// lista) é descartada sem quebrar o resto — mesmo espírito defensivo
// das outras normalizações deste arquivo.
function gerarIdCredencialDarknet() {
    return "cred_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
}

function normalizarAvaliacaoDarknet(raw) {
    if (!raw || typeof raw !== "object") return null;
    const estrelas = Math.max(1, Math.min(5, Math.round(Number(raw.estrelas)) || 1));
    return {
        id: (typeof raw.id === "string" && raw.id) ? raw.id : gerarIdCredencialDarknet(),
        estrelas,
        texto: typeof raw.texto === "string" ? raw.texto : "",
        autor: typeof raw.autor === "string" ? raw.autor : "",
        data: typeof raw.data === "string" ? raw.data : ""
    };
}

// Contato salvo de uma credencial do site Dm (plano-darknet-passo9.txt,
// Parte 1). Só lido/editado pelo site "dm" — nos demais sites o array
// existe mas fica vazio e ignorado, mesmo espírito de pontuacao/avaliacoes.
function normalizarContatoDm(raw) {
    if (!raw || typeof raw !== "object") return null;
    return {
        id: (typeof raw.id === "string" && raw.id) ? raw.id : gerarIdCredencialDarknet(),
        numero: typeof raw.numero === "string" ? raw.numero : String(raw.numero ?? ""),
        nome: typeof raw.nome === "string" ? raw.nome : String(raw.nome ?? "")
    };
}

// Item à venda cadastrado numa credencial do site Creators ou BlackPrint
// (plano-darknet-passo9.txt, Parte 1 e 5). Usado depois pelo sorteio por
// dificuldade em regras.js (dificuldadeItemDarknet / sortearItemPorResultado).
function normalizarItemVendaDarknet(raw) {
    if (!raw || typeof raw !== "object") return null;
    return {
        id: (typeof raw.id === "string" && raw.id) ? raw.id : gerarIdCredencialDarknet(),
        nome: typeof raw.nome === "string" ? raw.nome : String(raw.nome ?? ""),
        valor: Math.max(0, Number(raw.valor) || 0),
        tipo: raw.tipo === "assinatura" ? "assinatura" : "unico"
    };
}

// Stats do site Void (seguidores / posts / seguindo). Sempre presente no
// objeto normalizado, mas só editado pelo site "void" (ver
// DARKNET_SITES_STATS em ficha.js).
function normalizarStatsVoidDarknet(raw) {
    const r = (raw && typeof raw === "object") ? raw : {};
    return {
        seguidores: Math.max(0, Math.round(Number(r.seguidores)) || 0),
        posts: Math.max(0, Math.round(Number(r.posts)) || 0),
        seguindo: Math.max(0, Math.round(Number(r.seguindo)) || 0)
    };
}

function normalizarCredencialDarknet(raw) {
    // Formato antigo: a própria credencial era uma string.
    if (typeof raw === "string") {
        return {
            id: gerarIdCredencialDarknet(),
            nome: raw,
            pontuacao: 0,
            status: 0,
            avaliacoes: [],
            contatos: [],
            stats: normalizarStatsVoidDarknet(null),
            itens: []
        };
    }
    if (!raw || typeof raw !== "object") return null;
    return {
        id: (typeof raw.id === "string" && raw.id) ? raw.id : gerarIdCredencialDarknet(),
        nome: typeof raw.nome === "string" ? raw.nome : String(raw.nome ?? ""),
        pontuacao: Math.max(0, Number(raw.pontuacao) || 0),
        status: Math.floor(Number(raw.status) || 0),
        verificado: raw.verificado === true,
        niveisRecusados: Array.isArray(raw.niveisRecusados)
            ? raw.niveisRecusados.map(Number).filter(n => n >= 1 && n <= 5)
            : [],
        avaliacoes: Array.isArray(raw.avaliacoes)
            ? raw.avaliacoes.map(normalizarAvaliacaoDarknet).filter(Boolean)
            : [],
        contatos: Array.isArray(raw.contatos)
            ? raw.contatos.map(normalizarContatoDm).filter(Boolean)
            : [],
        stats: normalizarStatsVoidDarknet(raw.stats),
        itens: Array.isArray(raw.itens)
            ? raw.itens.map(normalizarItemVendaDarknet).filter(Boolean)
            : []
    };
}

export function normalizarDarknetCredenciais(raw) {
    const saida = {};
    if (!raw || typeof raw !== "object") return saida;
    for (const [siteId, lista] of Object.entries(raw)) {
        saida[siteId] = Array.isArray(lista)
            ? lista.map(normalizarCredencialDarknet).filter(Boolean)
            : [];
    }
    return saida;
}

export function normalizarDeterminacoes(raw) {
    if (Array.isArray(raw)) return raw;
    if (typeof raw === "string" && raw.trim()) {
        return raw
            .split("\n")
            .map(linha => linha.replace(/^\s*\d+[.)]\s*/, "").trim())
            .filter(Boolean);
    }
    return [];
}
