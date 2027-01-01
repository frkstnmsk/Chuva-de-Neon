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
// Dark Net — item obtido conforme o resultado da rolagem (Creators,
// BlackPrint e P2C).
//
// 15 (dificuldade base) entrega o preço mais barato e 20 ou mais entrega
// o mais caro. Os preços cadastrados são ordenados e divididos entre os
// resultados de 15 a 20. Sorteio só entre itens da mesma faixa:
//   - até 6 preços diferentes: cada faixa é um preço só (sorteia apenas
//     em caso de empate);
//   - 7 ou mais: 15 e 20 continuam exatos, e os preços intermediários
//     são repartidos entre 16, 17, 18 e 19.
// ---------------------------------------------------------------------
export function precosDoResultado(precos, resultado) {
    const n = precos.length;
    const k = Math.max(0, Math.min(5, resultado - 15));
    if (n <= 6) return [precos[Math.floor(k * n / 6)]];
    if (k === 0) return [precos[0]];
    if (k === 5) return [precos[n - 1]];
    return precos.slice(1 + Math.floor((k - 1) * (n - 2) / 4), 1 + Math.floor(k * (n - 2) / 4));
}

export function sortearItemPorResultado(itens, resultado) {
    if (!Array.isArray(itens) || itens.length === 0) return null;
    const preco = it => Number(it.valor) || 0;
    const precos = [...new Set(itens.map(preco))].sort((a, b) => a - b);
    const faixa = precosDoResultado(precos, resultado);
    const candidatos = itens.filter(it => faixa.includes(preco(it)));
    return candidatos[Math.floor(Math.random() * candidatos.length)];
}
