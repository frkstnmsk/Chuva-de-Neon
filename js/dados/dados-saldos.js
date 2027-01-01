// CHUVA DE NEON — dados do manual: saldos
import { PERICIAS_DESTRAVE, PERICIAS_ARMA_FOGO, PERICIAS_ELETRONICO, PERICIAS_FERRAMENTA_CRIACAO, PERICIAS_FERRAMENTA_CRIACAO_BIOMECANICA, PERICIAS_FERRAMENTA_CRIACAO_QUIMICA } from "./dados-criacao.js?v=20270101-aparar1";
import { PERICIAS_ARMA_BRANCA } from "./dados-manobras.js?v=20270101-aparar1";

// Perícias que uma arma pode usar (fogo, branca, arremesso e briga).
const PERICIAS_ARMA_COMBATE = [...PERICIAS_ARMA_FOGO, ...PERICIAS_ARMA_BRANCA, "Arremessar", "Briga de Rua"];

export const PREFIXO_SALDO_ITEM = "item:";

// Eletrônicos marcados como carteira digital guardam DOIS saldos
// separados (notas e moedas — pedido do grupo: "mesmo dinheiro
// virtual", mas contados à parte, cada um gastável/movível sozinho).
// "Dinheiro" físico continua com um valor só (saldoValor) — não faz
// sentido separar notas/moedas num maço de cash já representado como
// um único item. Esse subtipo ("notas"/"moedas"/null) fica gravado no
// PRÓPRIO id do saldo (sufixo ":notas" ou ":moedas" — ver
// idSaldoDeItem), pra dar pra distinguir os dois saldos do mesmo item
// em qualquer lugar que só tenha o id à mão (fila de aprovação,
// dropdowns etc.) sem precisar ir consultar o item de novo.
export function idSaldoDeItem(itemId, subtipo = null) {
    return subtipo ? `${PREFIXO_SALDO_ITEM}${itemId}:${subtipo}` : `${PREFIXO_SALDO_ITEM}${itemId}`;
}

export function ehIdSaldoDeItem(saldoId) {
    return typeof saldoId === "string" && saldoId.startsWith(PREFIXO_SALDO_ITEM);
}

export function idItemDoSaldo(saldoId) {
    return ehIdSaldoDeItem(saldoId) ? saldoId.slice(PREFIXO_SALDO_ITEM.length).split(":")[0] : null;
}

// "notas", "moedas", ou null (saldo de item sem subtipo — dinheiro
// físico, ou carteira digital antiga migrada sem quebra ainda).
export function subtipoSaldoDoId(saldoId) {
    if (!ehIdSaldoDeItem(saldoId)) return null;
    const partes = saldoId.slice(PREFIXO_SALDO_ITEM.length).split(":");
    return partes.length > 1 ? partes[1] : null;
}

// Um saldo é "dinheiro virtual" quando vem da parte "notas" OU
// "moedas" de um Eletrônico marcado como carteira digital (ver
// subtipoSaldoDoId) — o dinheiro digital em si (cripto, saldo de app
// de banco etc.). Todo o resto (os 3 saldos fixos da ficha, saldo
// customizado, e dinheiro físico guardado num item com a tag
// "Dinheiro") é "dinheiro normal". Usado pela aba Lojas pra separar os
// dois grupos de saldo na hora de pagar numa loja marcada como
// aceitaDinheiroVirtual (ver lojas.js) — cada forma de pagamento só
// mostra os saldos do grupo correspondente.
export function saldoIdEhVirtual(saldoId) {
    return subtipoSaldoDoId(saldoId) !== null;
}

// Nome do campo em fichas/{id}/inventario/{itemId}/<campo> onde o
// VALOR desse saldo específico está gravado — saldoNotas/saldoMoedas
// pra carteira digital (eletrônico), saldoValor pra tudo o mais
// (dinheiro físico). Centraliza essa escolha pra quem só tem o
// saldoId em mãos (gastar/mover/pegar dinheiro, custo semanal etc.)
// não precisar reimplementar a lógica de qual campo mexer.
export function campoSaldoDoItem(saldoId) {
    const subtipo = subtipoSaldoDoId(saldoId);
    if (subtipo === "notas") return "saldoNotas";
    if (subtipo === "moedas") return "saldoMoedas";
    return "saldoValor";
}

// Arredonda qualquer valor monetário (CN$) pra 1 casa decimal antes de
// gravar (o jogo não usa mais fração de nota/moeda — no máximo 1
// algarismo depois da vírgula). Sem isso, débitos/créditos sucessivos
// em ponto flutuante (ex.: 2 - 1 deveria dar 1, mas se o saldo já
// tinha um resto binário de uma operação anterior, o resultado vira
// algo como 0.9999999999999998 ou 1.1111111111111112 — dízima
// aparente por imprecisão de IEEE754, não por conta nenhuma do jogo)
// — chamado em todo ponto que grava um novo saldo
// (debitarSaldoFicha/creditarSaldoFicha em mestre.js, edição direta
// do Mestre em ficha.js) pra que o arredondamento aconteça uma vez só,
// na escrita, e o erro nunca se acumule de transação em transação.
export function arredondarMoeda(valor) {
    const n = Number(valor) || 0;
    return Math.round(n * 10) / 10;
}

// Lista unificada de saldos pra exibir/escolher em qualquer lugar da
// ficha (grid de Finanças, dropdown de "de onde sai" o gasto, origem do
// pagamento semanal): junta os saldos normais (fichaAtual.saldos) com
// os saldos guardados em itens marcados como carteira digital ou
// dinheiro físico. Eletrônico marcado como carteira digital entra como
// DOIS saldos separados (notas e moedas do mesmo item — ver
// idSaldoDeItem/campoSaldoDoItem); dinheiro físico continua como um só.
// Cada saldo devolvido também traz `virtual` (ver saldoIdEhVirtual) —
// true só pra notas/moedas de carteira digital, false pra tudo o mais
// (fixo, customizado, ou dinheiro físico de item).
export function todosOsSaldos(fichaAtual) {
    const saldosFicha = Object.entries(fichaAtual.saldos || {}).map(([id, s]) => ({
        id, nome: s.nome, valor: arredondarMoeda(s.valor), fixo: !!s.fixo, deItem: false, virtual: false
    }));
    const saldosItem = [];
    Object.entries(fichaAtual.inventario || {}).forEach(([itemId, it]) => {
        if (!it.ehSaldo) return;
        if (it.tag === "eletronico") {
            saldosItem.push({ id: idSaldoDeItem(itemId, "notas"), nome: `${it.nome} (notas)`, valor: arredondarMoeda(it.saldoNotas), fixo: false, deItem: true, itemId, virtual: true });
            saldosItem.push({ id: idSaldoDeItem(itemId, "moedas"), nome: `${it.nome} (moedas)`, valor: arredondarMoeda(it.saldoMoedas), fixo: false, deItem: true, itemId, virtual: true });
        } else {
            saldosItem.push({ id: idSaldoDeItem(itemId), nome: `${it.nome} (dinheiro físico)`, valor: arredondarMoeda(it.saldoValor), fixo: false, deItem: true, itemId, virtual: false });
        }
    });
    return [...saldosFicha, ...saldosItem];
}

export function periciasVinculaveisPorTag(tagKey) {
    switch (tagKey) {
        // "Sem Perícia" fica só aqui (não entra em PERICIAS_ARMA_COMBATE
        // nem em PERICIAS_MANUAL) — é uma opção de vínculo de arma, não
        // uma perícia de personagem de verdade. Como nenhuma perícia da
        // ficha se chama "Sem Perícia", modificadorDePericiaComPenalidade
        // (ficha.js) nunca encontra uma correspondência e aplica a
        // penalidade padrão de manobra sem treinamento (-1 fixo) — a
        // mesma regra já usada em qualquer perícia no nível 0/ausente.
        case "arma": return [...PERICIAS_ARMA_COMBATE, "Sem Perícia"];
        // Explosivo usa a própria perícia de criação (Explosivos) também
        // pra arremessar/detonar — é ela que o botão "Usar"/"Atacar" rola
        // em combate (ver dificuldadeArmar em receitas-globais.js: o
        // manual já trata "criar" e "armar/usar" como testes da mesma
        // perícia).
        case "explosivo": return ["Explosivos", "Sem Perícia"];
        // Produto Químico usa a mesma perícia de criação química (manual
        // pág. 91-93) pra "espalhar"/ativar em área — ver
        // PERICIAS_FERRAMENTA_CRIACAO_QUIMICA acima.
        case "produto_quimico": return PERICIAS_FERRAMENTA_CRIACAO_QUIMICA;
        case "eletronico": return PERICIAS_ELETRONICO;
        case "ferramenta_criacao": return PERICIAS_FERRAMENTA_CRIACAO;
        case "ferramenta_criacao_quimica": return PERICIAS_FERRAMENTA_CRIACAO_QUIMICA;
        case "ferramenta_criacao_biomecanica": return PERICIAS_FERRAMENTA_CRIACAO_BIOMECANICA;
        case "destrave": return PERICIAS_DESTRAVE;
        default: return [];
    }
}
