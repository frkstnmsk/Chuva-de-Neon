// CHUVA DE NEON — regras-rolagem (recortado do antigo regras.js)

// Limite de atributo fora da criação (level up), diferente do limite de
// criação (5, em criacao.js). Usado tanto pela UI de level up quanto,
// agora, validado de novo aqui no backend antes de gastar o ponto.
export const MAX_ATRIBUTO_JOGO = 7;

// Limite de atributo NA criação de personagem (manual pg. 19): valor
// canônico usado por criacao.js (wizard do jogador) e também pela
// sugestão de PV por Nível de NPC (ver faixaPvSugeridaNpc em
// npc-detalhado.js) — um personagem só ultrapassa esse teto em Level
// Up/Treinamento, nunca na criação.
export const MAX_ATRIBUTO_CRIACAO = 5;

// Limite de TREINO (não de level up!) pra Força e Constituição — regra
// do Esteroide (catálogo de drogas, dados-manual.js): com o uso ativo,
// cada um dos dois pode chegar a 9 em vez do limite humano normal (7),
// mas só via treinamento gradual — nunca de graça ao subir de nível
// (levelup.js continua usando MAX_ATRIBUTO_JOGO puro, sem checar
// esteroide, de propósito).
// `fichaAtual.usaEsteroides` é um flag manual que só o Mestre marca (ver
// checkbox em ficha.html), representando a decisão narrativa de que
// aquele personagem está de fato tomando a droga.
const ATRIBUTOS_ESTEROIDE = ["forca", "constituicao"];
export function limiteTreinoAtributo(fichaAtual, chaveAtributo) {
    if (fichaAtual?.usaEsteroides && ATRIBUTOS_ESTEROIDE.includes(chaveAtributo)) {
        return 9;
    }
    return MAX_ATRIBUTO_JOGO;
}

// ---------------------------------------------------------------------
// XP necessária para o próximo nível: nível atual x 100 (manual pg. 31).
// ---------------------------------------------------------------------
export function xpNecessariaProximoNivel(nivelAtual) {
    return (Number(nivelAtual) || 1) * 100;
}

// ---------------------------------------------------------------------
// Dado de vida extra ao subir de nível, baseado na Constituição ATUAL
// (manual pg. 31): Constituição 1 → 1d18+1, 2 → 1d20+2, 3 → 1d22+3, ...
// Padrão: dado = d(16 + 2*CON), bônus fixo = CON.
// ---------------------------------------------------------------------
export function dadoVidaPorConstituicao(constituicao) {
    const con = Math.max(1, Number(constituicao) || 1);
    return { faces: 16 + (con * 2), bonus: con };
}

export function rolarDadoVida(constituicao) {
    const { faces, bonus } = dadoVidaPorConstituicao(constituicao);
    // Regra de mínimo: o resultado não pode ser menor que metade do
    // valor do dado + 1. Em vez de travar nesse mínimo, rerola o dado
    // (naturalmente, de novo) até sair um valor >= mínimo — `rerolagens`
    // guarda cada tentativa descartada, pro log poder mostrar o
    // caminho completo até o valor final válido.
    const minimo = Math.floor(faces / 2) + 1;
    const rerolagens = [];
    let valorFinal = 1 + Math.floor(Math.random() * faces);
    while (valorFinal < minimo) {
        rerolagens.push(valorFinal);
        valorFinal = 1 + Math.floor(Math.random() * faces);
    }
    return { faces, bonus, minimo, rerolagens, valorFinal, total: valorFinal + bonus };
}

// ---------------------------------------------------------------------
// Tempo de treinamento/estudo (manual pg. 31):
// Atributos físicos (Destreza/Força/Constituição): novo nível x 9 dias.
// Atributos mentais (Sabedoria/Inteligência): novo nível x 9 dias.
// Perícias físicas e mentais: novo nível x 8 dias.
// ---------------------------------------------------------------------
export const ATRIBUTOS_FISICOS_TREINO = ["forca", "constituicao", "destreza"];
export const ATRIBUTOS_MENTAIS_TREINO = ["sabedoria", "inteligencia"];

export function tempoTreinoAtributo(novoNivel) {
    return (Number(novoNivel) || 0) * 9;
}

export function tempoTreinoPericia(novoNivel) {
    return (Number(novoNivel) || 0) * 8;
}

// ---------------------------------------------------------------------
// Dado de rolagem genérico (d20 padrão pra testes do Mestre / Log).
// ---------------------------------------------------------------------
export function rolarD20() {
    return 1 + Math.floor(Math.random() * 20);
}

export function rolarDado(faces) {
    return 1 + Math.floor(Math.random() * Number(faces || 20));
}

// ---------------------------------------------------------------------
// Teste de reanimação — ao morrer (0 PV ou 0 Energia), o jogador tem
// uma última chance: rola 3d20, precisa de 11+ em CADA um dos três
// dados pra sobreviver (volta a 1 PV). Errar qualquer um dos três é
// morte definitiva — ver verificarMorte()/tentarReanimacao() em
// ficha.js, que trava a edição da ficha inteira depois disso (só o
// Mestre em Godmode continua conseguindo mexer).
// ---------------------------------------------------------------------
export const DIFICULDADE_REANIMACAO = 11;

export function rolarTesteReanimacao() {
    const dados = [rolarD20(), rolarD20(), rolarD20()];
    const sucessos = dados.map(d => d >= DIFICULDADE_REANIMACAO);
    return {
        dados,
        sucessos,
        sucessoTotal: sucessos.every(Boolean)
    };
}

// ---------------------------------------------------------------------
// Teste de Constituição contra Sangramento (Golpe Perfurante) — decide
// SE o ferimento sangra (a rolagem em mestre.js só entra em
// aplicarSangramento se este teste FALHAR). dificuldade = 10 + nível da
// arma + agravante do local mirado (difExtra — manual: Torso +1,
// Cabeça +2, Membro/Extremidade sem agravante extra). Continua sendo a
// rolagem "d20 + Constituição do alvo" comparada contra essa
// dificuldade — ver testarSangramento em mestre.js, que faz a rolagem
// de verdade e decide se chama aplicarSangramento.
// ---------------------------------------------------------------------
export function dificuldadeSangramento(nivelArma, difExtra = 0) {
    return 10 + (Number(nivelArma) || 0) + (Number(difExtra) || 0);
}

// ---------------------------------------------------------------------
// Teste de Desmaio (regra padrão da mesa, não automatizada — o sistema
// só avisa o Mestre pra resolver manualmente): PRA ACORDAR de um
// desmaio, quando não houver nenhuma regra mais específica cobrindo o
// caso (ex.: Desacordado do Jiu Jitsu nível 3 é inconsciência mas SEM
// teste pra se libertar sozinho — regra específica do manual, não usa
// isto aqui), o padrão é um teste de Constituição, dificuldade 15.
// Agravantes (como o +4 do golpe contundente na Cabeça — ver
// LOCAIS_MIRA em dados-manual.js) somam em cima dessa base.
// ---------------------------------------------------------------------
export const DIFICULDADE_BASE_DESMAIO = 15;

export function dificuldadeDesmaio(difExtra = 0) {
    return DIFICULDADE_BASE_DESMAIO + (Number(difExtra) || 0);
}

// ---------------------------------------------------------------------
// Infecção — Complicações de ferimentos (manual, seção "Saúde e PVs" /
// "Complicações"). O manual descreve DOIS gatilhos pro mesmo teste de
// Constituição vs. Infecção, ambos usando esta função:
//
// 1) Tratamento malfeito: ficar em ambiente sujo, não isolar o
//    ferimento exposto, ou receber tratamento em local não higienizado
//    / com equipamento não esterilizado — dificuldade FIXA 18. Falha:
//    aumenta o tempo de repouso necessário em 50%.
// 2) Ferimento profundo/traumático: mantém risco de infecção mesmo com
//    tratamento ADEQUADO — dificuldade VARIÁVEL entre 18 e 22 (a
//    critério do Mestre, conforme gravidade/exposição). Esse teste se
//    repete uma vez por cena até o personagem receber tratamento
//    médico (incluindo a própria cena do tratamento).
//
// Itens/tratamento reduzem a dificuldade na hora do teste (ex.: Soro
// Fisiológico: -2 — manual, Equipamentos médicos). `modificadorItens`
// é sempre um valor a SUBTRAIR da dificuldade base (positivo = mais
// fácil resistir). Falha em Remover Projétil com complicação deixa o
// projétil alojado — infecção GARANTIDA, sem rolar este teste (ver
// aplicarInfeccao em mestre.js, chamada direto nesse caso).
// ---------------------------------------------------------------------
export const DIFICULDADE_INFECCAO_MINIMA = 18;
export const DIFICULDADE_INFECCAO_MAXIMA = 22;

