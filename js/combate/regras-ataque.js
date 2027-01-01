// CHUVA DE NEON — regras-ataque (recortado do antigo regras.js)
import { ATRIBUTOS_SECUNDARIOS } from "../ficha/regras-atributos.js?v=20270101-concentracao1";
import { atributoPrimarioEfetivo, calcularDerivados } from "../ficha/regras-modificadores.js?v=20270101-concentracao1";
import { rolarDado } from "../base/regras-rolagem.js?v=20270101-concentracao1";


// ---------------------------------------------------------------------
// Gerenciador de Combate — dificuldade defensiva do alvo.
//
// O manual não define uma fórmula fechada pra "esquivar/resistir" a um
// ataque, então esta é uma regra caseira adotada pro Gerenciador de
// Combate automatizado: dificuldade = 10 + o atributo defensivo ligado
// ao TIPO de ataque recebido. Ataques de precisão/agilidade (armas de
// fogo, lâminas, CQC) usam Agilidade (esquiva); ataques de força bruta
// contundente usam Constituição (encaixar o golpe). Ajuste o mapa
// abaixo se a sua mesa usar outra convenção.
// ---------------------------------------------------------------------
export const ATRIBUTO_DEFESA_POR_PERICIA = {
    "Armas de Fogo de Pequeno Porte": "agilidade",
    "Armas de Fogo de Médio Porte": "agilidade",
    "Armas de Fogo de Grande Porte": "agilidade",
    "Lâminas Curtas": "agilidade",
    "Lâminas Longas": "agilidade",
    "Armas Brancas Exóticas": "agilidade",
    "CQC": "agilidade",
    "Contundentes Curtas": "constituicao",
    "Contundentes Longas": "constituicao"
};

export function atributoDefesaPorPericia(periciaUso) {
    return ATRIBUTO_DEFESA_POR_PERICIA[periciaUso] || "agilidade";
}

// Dificuldade defensiva de um jogador (ficha completa) contra um
// ataque: baseDificuldade + o atributo indicado (primário ou
// secundário), já com modificadores estruturados aplicados.
// `baseDificuldade` varia por manobra (manual pg. 49-50: Soco = 8,
// Chute/Arma branca = 9, Joelhada/Cotovelada = 10) — o padrão é 10 pra
// manter compatibilidade com manobras que já usam essa base (Agarrar,
// Derrubar etc.) ou pra chamadas que não informam uma manobra específica.
export function calcularDificuldadeDefesaJogador(dadosPrimarios, atributoChave, modificadoresPlanos, baseDificuldade = 10) {
    const base10 = Number(baseDificuldade) || 0;
    const ehSecundario = ATRIBUTOS_SECUNDARIOS.some(a => a.key === atributoChave);
    if (ehSecundario) {
        const derivados = calcularDerivados(dadosPrimarios, modificadoresPlanos);
        const sec = derivados.secundarios[atributoChave];
        return base10 + (sec ? sec.total : 0);
    }
    return base10 + atributoPrimarioEfetivo(dadosPrimarios, atributoChave, modificadoresPlanos);
}

// Dano total de uma arma (base + escala, se corpo a corpo): usado pelo
// Gerenciador de Combate pra resolver dano automaticamente. O atributo
// de escala é o mesmo atributo-base da perícia vinculada à arma (ex:
// Força pra Boxe, Destreza pra Lâminas Curtas).
export function calcularDanoTotalArma(armaConfig, atributoEscalaValor) {
    const base = Number(armaConfig?.danoBase) || 0;
    const mult = armaConfig?.escalaMult || 0;
    const bonusEscala = mult ? Math.floor(mult * (Number(atributoEscalaValor) || 0)) : 0;
    return base + bonusEscala;
}

// ---------------------------------------------------------------------
// Dano desarmado (Soco/Chute/Joelhada/Cotovelada — manual pg. 49-50):
// "1dForça + Força [escala]". O dado tem faces iguais ao valor de Força
// do personagem (mínimo 1 face, pra não quebrar com Força 0), e o bônus
// de escala usa a mesma fórmula de calcularDanoTotalArma (base 0 aqui,
// porque golpe desarmado não tem "dano base" fixo de arma).
// ---------------------------------------------------------------------
// `opcoes` carrega as especificidades de perícia de combate (manual pg.
// 22, ver calcularEspecificidadeGolpe em dados-manual.js):
// - dadoMultiplicador: multiplica o resultado do dado (Boxe multiplica
//   pelo valor da perícia).
// - danoMaximoSemRolar: em vez de rolar o dado, usa o valor máximo
//   (faces) direto — golpes desarmados de Karatê Cobra Kai e Força
//   Bruta não precisam de rolagem de Força.
export function calcularDanoDesarmado(forcaValor, escalaMult, opcoes = {}) {
    const { dadoMultiplicador = 1, danoMaximoSemRolar = false } = opcoes;
    const forca = Math.max(1, Number(forcaValor) || 1);
    const dado = danoMaximoSemRolar ? forca : rolarDado(forca);
    const mult = Number(dadoMultiplicador) || 1;
    const dadoTotal = dado * mult;
    const bonusEscala = calcularDanoTotalArma({ danoBase: 0, escalaMult }, forca);
    return { faces: forca, dado, dadoMultiplicador: mult, dadoTotal, bonusEscala, total: dadoTotal + bonusEscala };
}

// ---------------------------------------------------------------------
// Dificuldade de acerto de Arma de Fogo (manual pg. 95-97): cada arma
// tem uma dificuldade base impressa (14 a 19), subtraída da Percepção
// do ATACANTE (mira/instinto — quanto mais perceptivo, mais fácil
// acertar). Diferente da dificuldade defensiva de combate corpo a
// corpo (10 + atributo do ALVO), que continua em
// calcularDificuldadeDefesaJogador.
// ---------------------------------------------------------------------
export function calcularDificuldadeArmaFogo(dificuldadeBase, percepcaoAtacante) {
    return (Number(dificuldadeBase) || 0) - (Number(percepcaoAtacante) || 0);
}
