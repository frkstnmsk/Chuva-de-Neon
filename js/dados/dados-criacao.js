// CHUVA DE NEON — dados do manual: criacao

// ---------------------------------------------------------------------
// Perícia vinculada por tag — usada pelo botão "Usar" do inventário pra
// saber qual perícia rolar quando o jogador usa o item. Reaproveita
// agrupamentos que já existem no manual (as mesmas opções de perícia de
// função do Mecânico e do Pilantra) em vez de inventar listas novas.
// ---------------------------------------------------------------------
export const PERICIAS_ELETRONICO = ["Hacking", "Programação"];
// Ferramenta de Criação "geral" (manual pg. 71): usada nas perícias de
// Ofícios Utilitários, Armeiro, Mecânica Automotiva, Explosivos e
// Eletrônica — TODAS elas de uma vez, é o que torna o kit "geral" (o
// mesmo kit físico serve pra qualquer uma das 5). Por isso o item NÃO
// trava numa perícia só na criação (ver ehFerramentaCriacaoGeral abaixo
// e tagExigePericiaUso/periciasVinculaveisPorTag logo a seguir) — quem
// escolhe é o jogador na hora de "Usar" o kit (ver
// abrirModalEscolherPericiaItem em ficha.js).
// Química e Biomecânica ficam de fora de propósito — cada uma usa um
// kit próprio (Ferramentas de Criação Química, pg. 92; e Ferramenta de
// Criação Biomecânica), com receita igual mas item/perícia distintos.
export const PERICIAS_FERRAMENTA_CRIACAO = ["Mecânica Automotiva", "Armeiro", "Ofícios Utilitários", "Explosivos", "Eletrônica"];
export const PERICIAS_FERRAMENTA_CRIACAO_QUIMICA = ["Química"];
export const PERICIAS_FERRAMENTA_CRIACAO_BIOMECANICA = ["Biomecânica"];

// ---------------------------------------------------------------------
// Receitas (aba "Receitas" da ficha): PERICIAS_CRIACAO_ITEM é a lista
// de perícias de CRIAÇÃO DE ITEM (as mesmas que usam Ferramenta de
// Criação geral, química ou biomecânica, ver PERICIAS_FERRAMENTA_CRIACAO/
// PERICIAS_FERRAMENTA_CRIACAO_QUIMICA/PERICIAS_FERRAMENTA_CRIACAO_BIOMECANICA
// acima) — usada tanto pra saber quais perícias mostrar seção na aba
// quanto pra popular o select de "Perícia de criação vinculada" no
// modal de criar receita. As receitas em si NÃO ficam numa lista
// estática aqui — elas são cadastradas pelo jogador ou pelo Mestre e
// guardadas no Banco Global de Receitas (receitas-globais.js),
// compartilhado entre todas as mesas, igual o Banco Global de Itens —
// ver renderizarReceitas/abrirModalCriarReceita em ficha.js.
// ---------------------------------------------------------------------
export const PERICIAS_CRIACAO_ITEM = [...PERICIAS_FERRAMENTA_CRIACAO, ...PERICIAS_FERRAMENTA_CRIACAO_QUIMICA, ...PERICIAS_FERRAMENTA_CRIACAO_BIOMECANICA];

// Materiais de criação (seção "Materiais" do Manual do Jogador) — a
// lista fechada de tipos de material que uma receita pode exigir como
// ingrediente. Cada receita guarda uma lista de
// { material, qualidade, quantidade } usando exatamente um destes nomes
// (ver abrirModalCriarReceita, em ficha.js, que restringe o seletor a
// esta lista — nada de texto livre). `qualidades` é a lista EXATA de
// tiers que aquele material tem no manual (a maioria é Baixa/Média/Boa;
// CEB e Material Químico usam Alta em vez de Boa); `null` pros materiais
// sem variação de qualidade (preço único no manual): Material bélico e
// Materiais especiais.
export const MATERIAIS_CRIACAO = [
    { nome: "Metal leve", qualidades: ["Baixa", "Média", "Boa"] },
    { nome: "Metal pesado", qualidades: ["Baixa", "Média", "Boa"] },
    { nome: "Material bélico", qualidades: null },
    { nome: "Propelente", qualidades: ["Baixa", "Média", "Boa"] },
    { nome: "Carga Explosiva Bruta (CEB)", qualidades: ["Baixa", "Média", "Alta"] },
    { nome: "Eletrônico", qualidades: ["Baixa", "Média", "Boa"] },
    { nome: "Eletrônico avançado", qualidades: ["Baixa", "Média", "Boa"] },
    { nome: "Material especial", qualidades: null },
    { nome: "Material Químico: Sedativo", qualidades: ["Baixa", "Média", "Alta"] },
    { nome: "Material Químico: Tóxico", qualidades: ["Baixa", "Média", "Alta"] },
    { nome: "Material Químico: Veículo de transporte", qualidades: ["Baixa", "Média", "Alta"] },
    { nome: "Material Químico: Inflamável", qualidades: ["Baixa", "Média", "Alta"] },
    { nome: "Material Químico: Explosivo", qualidades: ["Baixa", "Média", "Alta"] },
    { nome: "Material Químico: Oxidante", qualidades: ["Baixa", "Média", "Alta"] },
    { nome: "Material Químico: Corrosivo", qualidades: ["Baixa", "Média", "Alta"] },
    { nome: "Material Químico: Catalizador", qualidades: ["Baixa", "Média", "Alta"] },
    { nome: "Material Químico: Psicotrópico", qualidades: ["Baixa", "Média", "Alta"] },
    { nome: "Material Químico: Bioquímico", qualidades: ["Baixa", "Média", "Alta"] }
];

export function qualidadesDoMaterial(nomeMaterial) {
    const m = MATERIAIS_CRIACAO.find(m => m.nome === nomeMaterial);
    return m ? m.qualidades : null;
}

export const PERICIAS_DESTRAVE = ["Mão Leve", "Arrombamento"];
export const PERICIAS_ARMA_FOGO = ["Armas de Fogo de Pequeno Porte", "Armas de Fogo de Médio Porte", "Armas de Fogo de Grande Porte"];

// Ferramenta de Criação "geral" — a única tag cujo item serve pra mais
// de uma perícia ao mesmo tempo (as 5 de PERICIAS_FERRAMENTA_CRIACAO).
// Usada em vários pontos pra tratar esse caso especial: não exigir (nem
// mostrar) um select de perícia única na criação do item, e deixar a
// escolha pra hora de "Usar" (ver ficha.js).
export function ehFerramentaCriacaoGeral(tagKey) {
    return tagKey === "ferramenta_criacao";
}

// Tags cujo item TEM a opção de perícia vinculada (mostra o campo no
// modal) — armas, eletrônicos, ferramentas de criação (química e
// biomecânica) e destraves.
export function tagTemPericiaUso(tagKey) {
    return tagKey === "arma" || tagKey === "explosivo" || tagKey === "eletronico" ||
        tagKey === "ferramenta_criacao_quimica" || tagKey === "ferramenta_criacao_biomecanica" ||
        tagKey === "destrave" || tagKey === "produto_quimico";
}

// Tags cujo item PRECISA de uma perícia vinculada pra ter ação de "Usar"
// com rolagem automática (armas, ferramentas de criação — química e
// biomecânica — e destraves — manual pg. 49-50 e regras de teste de
// perícia). Ferramenta de Criação GERAL fica de fora desta lista de
// propósito — ver ehFerramentaCriacaoGeral acima: ela não trava numa
// perícia só na criação, então não "exige" escolher uma aqui.
//
// Eletrônico também fica de fora: nem todo item eletrônico serve pra
// Hackear (ex.: uma lanterna, um carregador) — o campo continua
// disponível (ver tagTemPericiaUso acima) pra quem QUISER vincular
// Hacking a um item específico, mas deixar sem perícia vinculada
// também é válido (o item só não ganha o botão "Usar" com rolagem
// automática).
export function tagExigePericiaUso(tagKey) {
    return tagKey === "arma" || tagKey === "explosivo" ||
        tagKey === "ferramenta_criacao_quimica" || tagKey === "ferramenta_criacao_biomecanica" ||
        tagKey === "destrave" || tagKey === "produto_quimico";
}

// Eletrônico é a única tag (fora Ferramenta de Criação geral, que tem
// mecanismo próprio) cujo item pode ficar vinculado a MAIS DE UMA
// perícia ao mesmo tempo — um item pode servir tanto pra Hackear
// quanto pra Programar. periciaUso guarda um array quando é essa a
// tag; as demais tags continuam guardando uma string única (ou null).
// periciaUsoComoArray normaliza os dois formatos pra quem só quer
// iterar as perícias vinculadas, não importa a tag.
export function ehTagMultiPericia(tagKey) {
    return tagKey === "eletronico";
}

export function periciaUsoComoArray(periciaUso) {
    if (!periciaUso) return [];
    return Array.isArray(periciaUso) ? periciaUso.filter(Boolean) : [periciaUso];
}

// Alguns Eletrônicos guardam dinheiro digital (moedas e notas virtuais
// — um pendrive com cripto, um celular com app de banco), e itens com a
// tag "Dinheiro" (grana física — maços de cash, ver
// transformar_dinheiro_item/depositar_dinheiro_item em mestre.js) são
// isso por natureza. Esses itens podem ser marcados (it.ehSaldo) pra
// funcionar como mais uma "conta" de dinheiro da ficha, com valor
// próprio (it.saldoValor), ao lado dos saldos fixos (sujo/limpo/bolso)
// e customizados. Os ids desses saldos "de item" usam o prefixo
// PREFIXO_SALDO_ITEM pra não colidir com os ids normais e pra dar pra
// rastrear de volta o item de origem — ver idSaldoDeItem /
// ehIdSaldoDeItem / idItemDoSaldo e todosOsSaldos.
export function ehTagQuePodeSerSaldo(tagKey) {
    return tagKey === "eletronico" || tagKey === "dinheiro";
}
