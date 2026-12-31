// CHUVA DE NEON — dados do manual: perseguicao

// =====================================================================
// CORRIDA E PERSEGUIÇÃO (manual pg. 42) — Fase 7 do plano (ver
// plano-veiculos-fase2.txt, seção "FASE 7").
// =====================================================================
//
// Tabelas preenchidas com os valores do manual (pg. 42, seções "Rotas
// de fuga" / "Bairros e voltas necessárias (sem rotas de fuga)" /
// "Dificuldade para Encontrar Rotas de Fuga por Bairro" / "Pontuação
// em testes de fuga").
//
// BAIRROS_PERSEGUICAO: cada entrada é um "cenário" de perseguição —
//   key                  — id estável (Firebase/log, nunca muda)
//   label                — nome exibido na UI
//   voltas               — number | null — quantas voltas a perseguição
//                           dura nesse bairro
//   dificuldadeRotaFuga  — number | null — dificuldade do teste de
//                           Velocidade pra "Tentar rota de fuga" (manual
//                           pg. 42), que abre mão da pontuação da volta
//   penalidadePerseguidor — number — modificador do perseguidor nesse
//                           bairro (manual: periferia/industrial dão
//                           -1 ao perseguidor); 0 quando o bairro não
//                           dá penalidade nenhuma.
export const BAIRROS_PERSEGUICAO = [
    { key: "periferia", label: "Periferia", voltas: 8, dificuldadeRotaFuga: 12, penalidadePerseguidor: -1 },
    { key: "industrial", label: "Industrial", voltas: 7, dificuldadeRotaFuga: 13, penalidadePerseguidor: -1 },
    { key: "comercial", label: "Comercial", voltas: 5, dificuldadeRotaFuga: 14, penalidadePerseguidor: 0 },
    { key: "classeMedia", label: "Classe Média", voltas: 4, dificuldadeRotaFuga: 14, penalidadePerseguidor: 0 },
    { key: "rico", label: "Rico", voltas: 3, dificuldadeRotaFuga: 16, penalidadePerseguidor: 0 }
];

export function bairroPerseguicao(key) {
    return BAIRROS_PERSEGUICAO.find(b => b.key === key) || null;
}

// Helper de conveniência pra UI (ficha.js), mesmo padrão de
// tabelaPontuacaoFugaCadastrada abaixo: true assim que o bairro tiver
// uma dificuldadeRotaFuga cadastrada (não-null). Enquanto for null, o
// botão "Tentar Rota de Fuga" da perseguição (Fase 7c) fica desabilitado
// com aviso "dados ainda não cadastrados" — sem dificuldade inventada.
export function bairroTemDificuldadeRotaFuga(bairroKeyOuBairro) {
    const bairro = typeof bairroKeyOuBairro === "string" ? bairroPerseguicao(bairroKeyOuBairro) : bairroKeyOuBairro;
    return !!bairro && bairro.dificuldadeRotaFuga !== null && bairro.dificuldadeRotaFuga !== undefined;
}

export function listarBairrosPerseguicao() {
    return BAIRROS_PERSEGUICAO;
}

// TABELA_PONTUACAO_FUGA: mesma tabela dos rachas citada pelo manual
// como igual à de perseguição — resultado do teste de Dirigir Veículos
// (contra a dificuldade combinada na mesa) → pontos ganhos na volta,
// incluindo "+1 ponto extra por +2 acima de 20" (aplicado à parte, ver
// pontosPorResultadoTesteFuga em regras.js, que soma esse extra por
// cima do valor de faixa encontrado aqui). Formato: array de faixas
// { min, max, pontos }, checadas em ordem — `max: null` = sem teto.
// Faixas do manual pg. 42 (a de resultado 1 é a falha crítica).
export const TABELA_PONTUACAO_FUGA = [
    { min: 1, max: 1, pontos: -3 },
    { min: 2, max: 2, pontos: -2 },
    { min: 3, max: 3, pontos: -1 },
    { min: 4, max: 11, pontos: 0 },
    { min: 12, max: 13, pontos: 1 },
    { min: 14, max: 16, pontos: 2 },
    { min: 17, max: 18, pontos: 3 },
    { min: 19, max: 19, pontos: 4 },
    { min: 20, max: null, pontos: 5 }
];

// Helper de conveniência pra UI (ficha.js): true assim que alguém
// preencher pelo menos uma faixa da tabela acima. Enquanto vazia, os
// botões de "Testar Dirigir Veículos" da perseguição (Fase 7b) ficam
// desabilitados com aviso "dados ainda não cadastrados" — mesmo padrão
// já usado pro upgrade de veículo.
export function tabelaPontuacaoFugaCadastrada() {
    return TABELA_PONTUACAO_FUGA.length > 0;
}
