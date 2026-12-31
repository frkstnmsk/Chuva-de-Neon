// CHUVA DE NEON — regras-darknet (recortado do antigo regras.js)


// ---------------------------------------------------------------------
// Dark Net — modificador de rolagem por credencial (ver
// plano-darknet-credenciais.txt, Parte 2). Função pura, sem tocar
// Firebase, pra ser fácil de testar isolada e reaproveitável tanto por
// ficha.js (botão de rolar) quanto por qualquer outro lugar que precise
// só do número.
//
// P2K (manual, seção Dark Net): ranking de pontuação — a cada 15
// pontos acumulados, +1 no modificador da rolagem pra conseguir
// trabalho.
//
// Creators / RabbitHole / BlackPrint (regra da mesa, não fixada pelo
// manual): avaliações de 1 a 5 estrelas escritas pelo Mestre após cada
// trabalho. 4-5 estrelas conta como POSITIVA, 1-3 como NEGATIVA. Cada
// negativa antes de tudo ANULA uma positiva (não é penalidade direta) —
// só o que sobrar de positivas líquidas (nunca abaixo de zero) forma
// pares que valem +1 cada. Ex.: 2 positivas + 1 negativa → sobra 1
// positiva líquida → não fecha par → +0 (exemplo confirmado com o
// jogador).
//
// P2C (regra da mesa): "status" — um número lançado só pelo Mestre
// direto na credencial (não é uma pontuação que o jogador acumula
// jogando, tipo P2K) e que vira o modificador da rolagem 1 pra 1, sem
// fórmula nenhuma por cima (bônus = status, e só).
//
// Sites sem fórmula definida (Dm, Void, DarkArt, ou qualquer outro
// fora da lista) devolvem 0 — não fica sem número, só não bonifica.
export function modificadorDarknet(siteId, credencial = {}) {
    if (siteId === "p2k") {
        return Math.floor((Number(credencial.pontuacao) || 0) / 15);
    }
    if (siteId === "creators" || siteId === "rabbithole" || siteId === "blackprint") {
        const avaliacoes = Array.isArray(credencial.avaliacoes) ? credencial.avaliacoes : [];
        const positivas = avaliacoes.filter(a => (Number(a?.estrelas) || 0) >= 4).length;
        const negativas = avaliacoes.filter(a => {
            const e = Number(a?.estrelas) || 0;
            return e >= 1 && e <= 3;
        }).length;
        const liquido = Math.max(0, positivas - negativas);
        return Math.floor(liquido / 2);
    }
    if (siteId === "p2c") {
        return Number(credencial.status) || 0;
    }
    return 0;
}

// ---------------------------------------------------------------------
// Dark Net — sorteio de item por dificuldade (Creators/BlackPrint, ver
// plano-darknet-passo9.txt Parte 4 e 5). Funções puras, sem tocar
// Firebase, mesmo espírito de modificadorDarknet acima.
//
// Item mais barato cadastrado = dificuldade base 15. Itens mais caros
// somam dificuldade proporcionalmente à diferença de preço em relação ao
// mais barato, usando um fator "CN$ por ponto de dificuldade" ajustável
// pelo Mestre por mesa (fatorPrecoDarknet, mesmo padrão de
// fatorPrecoMateriaisVeiculo). fatorCnPorPonto <= 0 é tratado como "sem
// fórmula configurada" — todo item cai na base, 15.
// ---------------------------------------------------------------------
export function dificuldadeItemDarknet(valor, valorMin, fatorCnPorPonto) {
    if (fatorCnPorPonto <= 0) return 15;
    return 15 + Math.floor((Number(valor) - Number(valorMin)) / fatorCnPorPonto);
}

// Dado o resultado de uma rolagem (1d20 + modificadorDarknet) já
// aprovada na dificuldade base 15, sorteia o item mais caro cadastrado
// cuja dificuldade (calculada por dificuldadeItemDarknet) ainda é <=
// resultado — ou seja, quanto melhor a rolagem, mais caro/raro pode ser
// o item entregue. Devolve null se a lista de itens estiver vazia ou se
// nenhum item tiver dificuldade <= resultado (não deveria acontecer já
// que o mais barato é sempre 15, a mesma dificuldade base do sucesso,
// mas fica protegido mesmo assim).
export function sortearItemPorResultado(itens, resultado, valorMin, fator) {
    if (!Array.isArray(itens) || itens.length === 0) return null;
    const ordenados = [...itens].sort((a, b) => (Number(a.valor) || 0) - (Number(b.valor) || 0));
    const comDificuldade = ordenados.map(it => ({
        ...it,
        dificuldade: dificuldadeItemDarknet(Number(it.valor) || 0, valorMin, fator)
    }));
    return [...comDificuldade].reverse().find(it => resultado >= it.dificuldade) || null;
}
