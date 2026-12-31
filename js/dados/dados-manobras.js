// CHUVA DE NEON — dados do manual: manobras

// ---------------------------------------------------------------------
// Golpes desarmados que causam dano automatizável (manual pg. 49-50):
// todos seguem a fórmula "1dForça + Força [escala]" — o dado tem faces
// iguais ao valor de Força do personagem, e a escala é sempre sobre
// Força (independente de qual perícia física foi usada pra rolar o
// golpe, ex: Karatê Cobra Kai usa Destreza pra rolar, mas o dano
// continua escalando com Força, como o manual descreve).
// ---------------------------------------------------------------------
export const ESCALA_MULT_DESARMADO = {
    "Soco": 1,       // Escala D
    "Chute": 1,      // Escala D
    "Joelhada": 2,   // Escala C
    "Cotovelada": 2  // Escala C
};

export function ehGolpeDesarmadoComDano(nomeManobra) {
    return Object.prototype.hasOwnProperty.call(ESCALA_MULT_DESARMADO, nomeManobra);
}

// ---------------------------------------------------------------------
// Dificuldade base de acerto por manobra desarmada (manual pg. 49-50):
// "8 + Agilidade do alvo" (Soco), "9 + Agilidade do alvo" (Chute),
// "10 + Agilidade do alvo" (Joelhada/Cotovelada). Usada junto com
// calcularDificuldadeDefesaJogador (que soma a Agilidade do alvo por
// cima desse valor) — antes disso a base vinha fixa em 10 pra qualquer
// golpe, o que deixava Soco e Chute com dificuldade errada.
// ---------------------------------------------------------------------
export const BASE_DIFICULDADE_GOLPE_DESARMADO = {
    "Soco": 8,
    "Chute": 9,
    "Joelhada": 10,
    "Cotovelada": 10
};

// Perícias de arma branca corpo a corpo (manual pg. 49-50: "Arma
// branca" tem dificuldade "9 + Agilidade do alvo", não os 10 fixos que
// o sistema usava antes pra qualquer arma equipada não-de-fogo).
export const PERICIAS_ARMA_BRANCA = [
    "Lâminas Curtas", "Lâminas Longas", "Contundentes Curtas",
    "Contundentes Longas", "Armas Brancas Exóticas"
];

// Perícias desarmadas que servem pra Aparar (manobra defensiva, manual):
// só as de combate corpo a corpo "de luta", não qualquer perícia física.
export const PERICIAS_APARAR_DESARMADO = ["Karatê Cobra Kai", "Jiu Jitsu", "Força Bruta", "CQC"];

// Todas as perícias com as quais dá pra tentar Aparar um golpe — arma
// branca (curto/longo alcance) OU luta desarmada. Manual: "não é
// possível aparar ataques de arma branca estando desarmado" — por isso
// o código só oferece as opções desarmadas quando o golpe recebido NÃO
// veio de uma perícia de arma branca (ver PERICIAS_ARMA_BRANCA acima).
export const PERICIAS_APARAR = [...PERICIAS_ARMA_BRANCA, ...PERICIAS_APARAR_DESARMADO];

// Devolve a dificuldade base (o número que soma com a Agilidade/Força
// do alvo) pra um ataque, a partir do nome da manobra (golpes
// desarmados clicados na lista de Manobras) ou da perícia usada
// (armas equipadas — arma branca corpo a corpo). Cai pra 10 se não
// achar nenhuma correspondência (mantém o valor genérico do manual
// pra outras manobras, como Agarrar/Derrubar).
export function baseDificuldadeAtaque(nomeManobra, periciaUso) {
    if (Object.prototype.hasOwnProperty.call(BASE_DIFICULDADE_GOLPE_DESARMADO, nomeManobra)) {
        return BASE_DIFICULDADE_GOLPE_DESARMADO[nomeManobra];
    }
    if (PERICIAS_ARMA_BRANCA.includes(periciaUso)) {
        return 9;
    }
    return 10;
}

// ---------------------------------------------------------------------
// Especificidades das perícias de combate desarmado (manual pg. 22).
// A escala/dado padrão de cada golpe (ESCALA_MULT_DESARMADO) é a mesma
// pra qualquer perícia usada pra rolá-lo, mas algumas perícias mudam
// isso quando é ELA que está sendo usada pra rolar o golpe:
//
// - Muay Thai: nos níveis 3 e 5 aumenta a escala de Chute e Joelhada.
// - Boxe: multiplica o dado de dano do Soco (1dForça) pelo valor da
//   perícia.
// - Karatê Cobra Kai: dispensa a rolagem do dado, usando sempre dano
//   máximo (o valor de Força vira o dano do dado direto).
// - Força Bruta: também sempre com dano máximo, e SOMA um bônus de
//   escala em cima da escala padrão do golpe — cumulativo entre níveis:
//   +D no nível 1, +C (adicional) no nível 3, +B (adicional) no nível 5.
//   Ex: Soco (escala D) com Força Bruta nível 5 fica com escala
//   D (do soco) + D + C + B = 1+1+2+4 = 8, não escala B sozinha.
//
// Perícias fora dessa lista (Briga de Rua, CQC, etc.) usam a escala
// padrão do golpe sem alteração.
// ---------------------------------------------------------------------
export function calcularEspecificidadeGolpe(nomeManobra, nomePericia, nivelPericia) {
    const nivel = Number(nivelPericia) || 0;
    let escalaMult = ESCALA_MULT_DESARMADO[nomeManobra] || 0;
    let dadoMultiplicador = 1;
    let danoMaximoSemRolar = false;

    switch (nomePericia) {
        case "Muay Thai":
            if (nomeManobra === "Chute") {
                if (nivel >= 5) escalaMult = 4;       // Escala B
                else if (nivel >= 3) escalaMult = 2;  // Escala C
            } else if (nomeManobra === "Joelhada") {
                if (nivel >= 5) escalaMult = 5;       // Escala A
                else if (nivel >= 3) escalaMult = 4;  // Escala B
            }
            break;

        case "Boxe":
            // Técnica baseada em socos — só se aplica ao Soco, que é o
            // golpe que essa perícia de fato cobre.
            if (nomeManobra === "Soco" && nivel > 0) {
                dadoMultiplicador = nivel;
            }
            break;

        case "Karatê Cobra Kai":
            danoMaximoSemRolar = true;
            break;

        case "Força Bruta":
            danoMaximoSemRolar = true;
            // O adicional de Força Bruta SOMA em cima da escala padrão do
            // golpe (ex: Soco já é escala D sozinho) e é cumulativo entre
            // os níveis — nível 5 já teve o bônus D do nível 1 e o C do
            // nível 3 antes de ganhar o B, não troca um pelo outro.
            // Nível 1: +1 (escala D) · Nível 3: +2 (escala C) · Nível 5: +4 (escala B)
            if (nivel >= 1) escalaMult += 1;
            if (nivel >= 3) escalaMult += 2;
            if (nivel >= 5) escalaMult += 4;
            break;

        default:
            break;
    }

    return { escalaMult, dadoMultiplicador, danoMaximoSemRolar };
}

// ---------------------------------------------------------------------
// Força Bruta — efeitos defensivos (manual pg. 22), além do dano máximo/
// escala já cobertos acima. Só valem quando o GOLPE ESTÁ SENDO ROLADO
// com a perícia Força Bruta (mesmo critério de danoMaximoSemRolar/
// escalaMult logo acima — é a perícia usada NESTE golpe que importa,
// não só ter o nível cadastrado na ficha):
//
// Nível 2: "seus golpes ignoram armadura em pontos igual a sua Força."
// Nível 4: "bloquear seus golpes diminui apenas em 1/4 o dano [em vez
// da metade normal]; para se esquivar [de você] tem penalidade -1;
// seus golpes ignoram armadura em pontos igual ao DOBRO de sua Força"
// (substitui o efeito do nível 2, não soma com ele).
// Nível 5: "esquivar [de você] tem penalidade -2; não é possível
// bloquear [seus] golpes."
// ---------------------------------------------------------------------

// Pontos de armadura ignorados pelo golpe — nível 4 já inclui (substitui)
// o efeito do nível 2, não é cumulativo.
export function ignorarArmaduraForcaBruta(nivelForcaBruta, forcaAtacante) {
    const nivel = Number(nivelForcaBruta) || 0;
    const forca = Number(forcaAtacante) || 0;
    if (nivel >= 4) return forca * 2;
    if (nivel >= 2) return forca;
    return 0;
}

// Penalidade (negativa) no teste de Esquivar de quem está tentando
// esquivar de um golpe rolado com Força Bruta nível 4/5.
export function penalidadeEsquivarContraForcaBruta(nivelForcaBruta) {
    const nivel = Number(nivelForcaBruta) || 0;
    if (nivel >= 5) return -2;
    if (nivel >= 4) return -1;
    return 0;
}

// Como a manobra "Bloquear" se comporta contra um golpe rolado com
// Força Bruta nível 4/5 — null = comportamento padrão (reduz pela
// metade, ver responderReacaoPendente em mestre.js).
export function bloqueioContraForcaBruta(nivelForcaBruta) {
    const nivel = Number(nivelForcaBruta) || 0;
    if (nivel >= 5) return { impossivel: true };
    if (nivel >= 4) return { fracaoDanoRestante: 0.75 }; // reduz só 1/4 (25%) do dano
    return null;
}

// ---------------------------------------------------------------------
// Karatê Cobra Kai (manual pg. 22): "a cada dois pontos na perícia
// bônus +1 na iniciativa e golpes desarmados causam o dano total, não
// sendo necessário rolar Força [dano máximo já coberto acima, em
// danoMaximoSemRolar]. No nível 5 todos os ataques desarmados são
// críticos." Os outros dois efeitos, faltantes até então:
//
// - bonusCobraKaiIniciativa: +1 na iniciativa a cada 2 pontos na
//   perícia (nível 2 → +1, nível 4 → +2 etc.) — automático pra quem
//   tem a perícia, sem depender de escolha narrativa (diferente do +1
//   de CQC nível 2, que É condicional). Somado direto em
//   iniciarIniciativaCombate (mestre.js), igual ao resto da iniciativa.
// - cobraKaiCriticoAutomatico: no nível 5, todo golpe desarmado
//   ROLADO COM Karatê Cobra Kai que acerta já é Acerto Crítico (dano
//   dobrado), sem precisar do resultado final ser exatamente 20 — ver
//   resolverAtaque em ficha.js, que soma essa condição em
//   criticoPositivo assim que o ataque é confirmado como acerto.
// ---------------------------------------------------------------------
export function bonusCobraKaiIniciativa(nivelCobraKai) {
    return Math.floor((Number(nivelCobraKai) || 0) / 2);
}

export function cobraKaiCriticoAutomatico(nivelCobraKai) {
    return Number(nivelCobraKai) >= 5;
}

// Boxe também dá um bônus passivo pra esquivar desarmado (manual pg. 22):
// +2 contra golpes desarmados, +1 contra armas brancas — independe do
// nível, basta ter a perícia. Usado pra mostrar o bônus na manobra
// "Esquivar", que não tem rolagem automatizada (é Agilidade vs. a
// pontuação do ataque sofrido).
export function bonusEsquivaBoxe(nivelBoxe) {
    const nivel = Number(nivelBoxe) || 0;
    if (nivel <= 0) return null;
    return { desarmado: 2, armaBranca: 1 };
}

// ---------------------------------------------------------------------
// Manobras de combate (golpes) — manual pg. 49-50. Cada manobra carrega
// alcance, a lista de perícias que podem testá-la, a fórmula textual de
// dificuldade e o efeito. São fixas: o jogador não cria manobras novas,
// só visualiza essa lista fixa na aba de Combate.
// ---------------------------------------------------------------------
export const MANOBRAS_COMBATE = [
    {
        nome: "Soco",
        alcance: "Médio",
        pericias: ["Boxe", "Força Bruta", "Briga de Rua", "Karatê Cobra Kai"],
        dificuldade: "8 + Agilidade do alvo",
        efeito: "Dano 1dForça + Força D"
    },
    {
        nome: "Chute",
        alcance: "Longo",
        pericias: ["Briga de Rua", "Karatê Cobra Kai", "Força Bruta", "Muay Thai"],
        dificuldade: "9 + Agilidade do alvo",
        efeito: "Dano 1dForça + Força D"
    },
    {
        nome: "Joelhada",
        alcance: "Curto",
        pericias: ["Briga de Rua", "Muay Thai", "Força Bruta"],
        dificuldade: "10 + Agilidade do alvo",
        efeito: "Dano 1dForça + Força C"
    },
    {
        nome: "Cotovelada",
        alcance: "Curto",
        pericias: ["Briga de Rua", "Karatê Cobra Kai", "Força Bruta"],
        dificuldade: "10 + Agilidade do alvo",
        efeito: "Dano 1dForça + Força C"
    },
    {
        nome: "Arma branca",
        alcance: "Longo",
        pericias: ["Lâminas Curtas", "Lâminas Longas", "Contundentes Curtas", "Contundentes Longas", "Armas Brancas Exóticas"],
        dificuldade: "9 + Agilidade do alvo",
        efeito: "Dano variável (de acordo com a arma)"
    },
    {
        nome: "Agarrar",
        alcance: "Médio",
        pericias: ["Briga de Rua", "Jiu Jitsu", "Força Bruta", "CQC"],
        dificuldade: "10 + Força do alvo",
        efeito: "Impossibilita golpes de alcance médio e longo, reduz pela metade os danos da vítima"
    },
    {
        nome: "Desarmar",
        alcance: "Médio",
        pericias: ["Briga de Rua", "Força Bruta", "CQC", "Jiu Jitsu", "Karatê Cobra Kai", "Lâminas Curtas", "Lâminas Longas"],
        dificuldade: "10 + perícia da vítima",
        efeito: "Retira uma arma equipada do alvo"
    },
    {
        nome: "Derrubar",
        alcance: "Curto",
        pericias: ["Briga de Rua", "Jiu Jitsu", "Força Bruta", "CQC", "Karatê Cobra Kai"],
        dificuldade: "10 + Constituição do alvo",
        efeito: "Derruba o alvo; dif. pra acertá-lo cai -3; precisa gastar ação pra se levantar"
    },
    {
        nome: "Aparar",
        alcance: "Curto/Longo",
        pericias: ["Lâminas Curtas", "Lâminas Longas", "Contundentes Curtas", "Contundentes Longas", "Karatê Cobra Kai", "Jiu Jitsu", "Força Bruta", "CQC"],
        dificuldade: "Igual à pontuação do atacante no teste de ataque",
        efeito: "Anula o golpe recebido; pode atacar imediatamente com modificador -1. Não dá pra aparar arma branca desarmado"
    },
    {
        nome: "Bloquear",
        alcance: "Curto",
        pericias: ["Constituição"],
        dificuldade: "10 + perícia do alvo",
        efeito: "Reduz o dano recebido pela metade. Se o dano for perfurante, não reduz nada"
    },
    {
        nome: "Esquivar",
        alcance: "Variável",
        pericias: ["Agilidade"],
        dificuldade: "Igual à pontuação do ataque sofrido",
        efeito: "Anula o golpe recebido"
    },
    {
        nome: "Delimitar alcance",
        alcance: "Variável",
        pericias: [...PERICIAS_APARAR],
        dificuldade: "11 + perícia corpo a corpo do alvo",
        efeito: "Escolhe um alcance único pra ser utilizado nesse combate"
    },
    {
        nome: "Retomar alcance",
        alcance: "Variável",
        pericias: [...PERICIAS_APARAR],
        dificuldade: "Igual à pontuação da delimitação de alcance do adversário",
        efeito: "Retira a limitação de alcance imposta pelo oponente"
    }
];

// ---------------------------------------------------------------------
// "Arremessar" (manual pg. 23, dentro da descrição de CQC nível 3) é
// uma manobra EXCLUSIVA de quem tem CQC nível 3+ — por isso não mora na
// tabela MANOBRAS_COMBATE (que é a lista "aberta pra qualquer perícia"
// do manual, pg. 49-50): só aparece na lista de manobras de ficha.js
// quando o personagem tem o nível (ver renderizarManobrasCombate).
// Guardada separada só pra reaproveitar o mesmo formato de exibição
// (nome/alcance/perícias/dificuldade/efeito) das outras linhas.
//
// IMPORTANTE: isso NÃO é arremessar uma arma (faca/adaga) — é arremessar
// o(s) PRÓPRIO ALVO. Texto do manual: "Para cada inimigo a mais até um
// máximo de 3, você recebe modificador +1 para arremessá-los ou
// derrubá-los. Arremessar causa Força C, teste de derrubar, porém com
// dificuldade aumentada em +2." Não há menção a arma equipada — é
// manobra desarmada (dano tratado como contusão, igual golpe desarmado).
// ---------------------------------------------------------------------
export const MANOBRA_ARREMESSAR_CQC = {
    nome: "Arremessar",
    alcance: "Longo",
    pericias: ["CQC"],
    dificuldade: "9 + agilidade do alvo (dificuldade -1 já embutida do nível 3)",
    efeito: "Exclusiva de CQC nível 3+. Arremessa o(s) alvo(s) (até 3, +1 no ataque por alvo extra); dano Força [escala C] (contusão); cada acerto testa Derrubar (dificuldade +2)"
};

// ---------------------------------------------------------------------
// "Imobilizar" (manual pg. 23, dentro da descrição de CQC nível 4
// "Disparar e Avançar") é outra manobra EXCLUSIVA — só aparece pra quem
// tem CQC nível 4+ (ver renderizarManobrasCombate em ficha.js), igual
// Arremessar acima. Só faz sentido contra um alvo já Derrubado (o
// manual: "Após derrubar pode imobilizar o alvo") — a lista de alvos é
// filtrada pra isso na hora de abrir a modal (ver
// abrirModalSelecionarAlvoImobilizar em ficha.js).
// ---------------------------------------------------------------------
export const MANOBRA_IMOBILIZAR_CQC = {
    nome: "Imobilizar",
    alcance: "Curto",
    pericias: ["CQC"],
    dificuldade: "10 + melhor perícia do alvo entre Jiu Jitsu, CQC ou Briga de Rua",
    efeito: "Exclusiva de CQC nível 4+, só pode ser usada contra um alvo já Derrubado. Sucesso IMOBILIZA o alvo: impede completamente ataques e movimentação até ele testar Destreza (no próprio turno, dificuldade = resultado deste teste de Imobilizar) pra se libertar"
};

// Melhor perícia elegível pra RESISTIR à manobra "Imobilizar" (CQC
// nível 4 — manual: "teste CQC resistido contra Jiu Jitsu, CQC ou Briga
// de Rua do alvo"). Lista fechada e diferente de PERICIAS_APARAR (que
// serve pra Desarmar/Delimitar alcance) porque o manual explicita quais
// perícias valem aqui.
export const PERICIAS_IMOBILIZAR_CQC = ["Jiu Jitsu", "CQC", "Briga de Rua"];

// ---------------------------------------------------------------------
// CQC (manual pg. 20-21): tática militar com bônus progressivos por
// nível. Implementados por enquanto:
//
// Nível 1 (Desarmado): +1 em rolagens de CQC quando o combate é 1x1
// (só o atacante e mais um participante no Gerenciador de Combate), e
// +1 na manobra "Desarmar" quando rolada com CQC de verdade (ver
// resolverDesarmar em ficha.js).
//
// Nível 3 (Esfaquear e Arremessar): golpear com faca ou adaga tem
// dificuldade -1 e ganha +Destreza [escala D, 1x o atributo] de dano
// extra — vale mesmo rolando a perícia Lâminas Curtas em vez de CQC
// (é o NÍVEL de CQC que concede o bônus, não exige rolar com ele). A
// parte de arremessar (MANOBRA_ARREMESSAR_CQC acima) só aparece pra
// quem tem o nível — ver resolverArremessar em ficha.js.
//
// Nível 2 ("Avançar em direção a oponentes armados e derrubá-los tem
// modificador +1 em sua iniciativa e derrubar uma vez. Causa dano
// contundente Destreza D"): condicional a uma escolha narrativa (nem
// todo golpe de Derrubar de quem tem o nível é esse avanço específico),
// então não é automático feito o resto — o +1 de iniciativa e a
// variante de dano de Derrubar entram como checkbox condicional (ver
// participantesElegiveisCQCIniciativa/abrirModalBonusIniciativaCQC e o
// checkbox da modal de Derrubar em ficha.js).
//
// Nível 4 (Disparar e Avançar): duas partes.
// (1) "pode efetuar dois disparos em um alvo fora de seu turno com uma
// pistola, utilizando uma ação do seu primeiro turno" — oferecido igual
// ao bônus de iniciativa do nível 2, no mesmo checkbox pré-rolagem de
// iniciativa (ver abrirModalBonusIniciativaCQC). Marcar reserva 1 ação
// do 1º turno (iniciarIniciativaCombate em mestre.js) e libera um botão
// "Disparar e Avançar" (resolverDispararAvancar em ficha.js) que rola 2
// disparos de Armas de Fogo de Pequeno Porte contra o alvo escolhido,
// fora da ordem de turno normal (mesmo mecanismo de bypass da ação que
// o contra-ataque do Aparar já usa).
// (2) "Após derrubar pode imobilizar o alvo [...] Requer uma ação e
// teste CQC resistido contra Jiu Jitsu, CQC ou Briga de Rua do alvo" —
// vira a manobra exclusiva "Imobilizar" (MANOBRA_IMOBILIZAR_CQC acima),
// só disponível contra quem já está Derrubado. Sucesso trava o alvo
// (ver definirImobilizado em mestre.js): nenhum ataque passa enquanto
// durar (bloqueio TOTAL, mais forte que Agarrar, que só bloqueia
// alcance médio/longo), até um teste de Destreza no próprio turno da
// vítima (ver tentarLibertarImobilizado em ficha.js).
// A "movimentação livre igual à Velocidade" pra avançar em inimigos
// distantes é só narrativa — o sistema não tem grade/posicionamento, só
// registra a nota no Log quando os disparos são resolvidos.
//
// Nível 5 (Agente Impossível): "Além de todos benefícios dos níveis
// anteriores, você recebe uma ação extra em seu turno para rolagens de
// CQC." Diferente do resto — não é condicional a nenhuma escolha
// narrativa, então é automático (nenhum checkbox), mas a restrição
// ("para rolagens de CQC") IMPORTA: não é uma ação genérica a mais, só
// serve quando a rolagem usa a perícia CQC especificamente. Por isso é
// um contador SEPARADO (acoesExtraCQC/acoesExtraCQCMax), nunca somado
// ao `acoes` normal — ver iniciarIniciativaCombate/avancarTurnoCombate/
// consumirAcaoExtraCQC em mestre.js e checarConsumoDeAcao (parâmetro
// ehCQC) em ficha.js, que é quem decide se uma rolagem específica pode
// recorrer a esse contador quando o normal já zerou.
// ---------------------------------------------------------------------
export function bonusCQC1x1(nivelCQC) {
    return Number(nivelCQC) >= 1 ? 1 : 0;
}

// Nível 1: +1 pra desarmar oponentes — só quando a perícia usada pra
// rolar a manobra Desarmar é CQC de verdade (igual ao bônus 1x1 acima).
export function bonusCQCDesarmar(nivelCQC) {
    return Number(nivelCQC) >= 1 ? 1 : 0;
}

// Detecção simples por nome do item — cobre "Faca", "Faca de combate",
// "Adaga ritual" etc. Itens de faca/adaga customizados que fujam desse
// padrão de nome não são detectados automaticamente.
export function ehFacaOuAdaga(nomeItem) {
    return /\bfacas?\b|\badagas?\b/i.test(String(nomeItem || ""));
}

export function bonusCQCFacaAdaga(nivelCQC) {
    if (Number(nivelCQC) < 3) return null;
    return { difAjuste: -1, escalaMultDano: 1 }; // escala D = 1x Destreza
}

// ---------------------------------------------------------------------
// Jiu Jitsu (manual pg. 22): "Técnica baseada em derrubar, imobilizar e
// quebrar ossos." Implementado por completo:
//
// Base (qualquer nível, exige ao menos nível 1): "Ao derrubar alguém
// que não tenha Jiu Jitsu, cause 1/10 do total de PV da vítima." — bônus
// automático de dano na manobra "Derrubar" (manual pg. 49-50) quando
// rolada com a perícia Jiu Jitsu, contra alvo sem a perícia. Ver
// danoQuedaJiuJitsu abaixo e o hook em resolverDerrubar (ficha.js) — o
// "PV total" usado é o PV MÁXIMO do alvo (participante.pvMax, já
// calculado no Gerenciador de Combate), não o atual.
//
// Nível 1 (Quedas): é o próprio nível que HABILITA o bônus acima — o
// manual não descreve nada além do título "Quedas" nesse nível, e o
// parágrafo-base já cobre o efeito (Derrubar é a manobra "de qualquer
// perícia" padrão da lista MANOBRAS_COMBATE, sem exigir nível pra
// existir — só o BÔNUS de dano extra por não-ter-Jiu-Jitsu depende do
// atacante ter pelo menos nível 1 na perícia).
//
// Nível 2 (Imobilização): igual em espírito ao "Imobilizar" do CQC
// nível 4 (MANOBRA_IMOBILIZAR_CQC acima) — por isso REAPROVEITA toda a
// mecânica de status já pronta (definirImobilizado/soltarImobilizado em
// mestre.js, badges 🔒 Imobilizado, bloqueio de ataque em resolverAtaque,
// teste de Destreza pra se libertar). A diferença é só na ROLAGEM: o
// manual diz "vítima não pode fazer nenhuma ação até vencer em um teste
// disputado de Força ou Jiu Jitsu. O usuário pode escolher entre usar a
// perícia Jiu Jitsu, Força ou Destreza nesse teste" — ou seja, tabela
// própria (o atacante rola Jiu Jitsu OU o atributo Força OU o atributo
// Destreza, sua escolha; a dificuldade é 10 + o melhor entre Força e
// Jiu Jitsu do ALVO), diferente da lista fixa do CQC (10 + melhor entre
// Jiu Jitsu/CQC/Briga de Rua do alvo). Ver MANOBRA_IMOBILIZAR_JIUJITSU
// abaixo e resolverImobilizarJiuJitsu/calcularMelhorForcaOuJiuJitsuAlvo
// em ficha.js. Segue a mesma convenção do resto do sistema pra "teste
// disputado" (transformar em dificuldade estática 10 + atributo/perícia
// do alvo — igual Agarrar "10 + Força do alvo", Derrubar "10 +
// Constituição do alvo" etc.), e também exige alvo já Derrubado (mesma
// leitura usada pro Imobilizar do CQC — "imobilizar" no manual de Jiu
// Jitsu é sempre citado junto de "derrubar" no parágrafo-base da perícia).
//
// Nível 3 (Desacordar ao Imobilizar): "Ao vencer no teste disputado, a
// vítima é desacordada se for da vontade do usuário" — oferecido como
// checkbox opcional na mesma modal de alvo do Imobilizar-Jiu-Jitsu
// (só quando nível >= 3). Sucesso com a caixa marcada troca o resultado
// de Imobilizado por um status NOVO, "Desacordado" (definirDesacordado/
// soltarDesacordado em mestre.js) — inconsciente de verdade: bloqueia
// tudo igual Imobilizado, mas SEM teste de Destreza pra se libertar
// sozinho (o manual não dá esse recurso pra quem foi nocauteado) — só
// o Mestre pode "Acordar" a vítima (botão no Gerenciador de Combate).
//
// Níveis 4 e 5 (Quebrar pequenos ossos / Quebrar ossos): "Com o alvo
// imobilizado, o dano é de Destreza C [nível 4] / B [nível 5] e reduz
// em um [nível 4] / dois [nível 5] pontos qualquer ação física, e caso
// seja em um membro inferior, impossibilita correr [só nível 5; ambas
// pernas quebradas = só se arrasta, testando Tolerância dificuldade
// 15]." Vira a manobra exclusiva "Quebrar ossos" (MANOBRA_QUEBRAR_OSSOS_JIUJITSU
// abaixo), só disponível contra quem VOCÊ está imobilizando agora (ver
// abrirModalQuebrarOssosJiuJitsu/resolverQuebrarOssosJiuJitsu em
// ficha.js) — aplica o dano automaticamente (ver danoQuebrarOssosJiuJitsu
// abaixo) e registra o status ossosQuebrados (badge 🦴) com a nota
// textual da penalidade pro Mestre aplicar nos testes físicos seguintes
// da vítima — o sistema não tem uma trava genérica de "penalidade em
// qualquer ação física de um participante específico" (só o dono da
// ficha tem seu próprio estado de saúde/energia calculado), então essa
// parte final fica com o Mestre, igual outras notas só-narrativas já
// existentes no CQC nível 4 (ver comentário acima de MANOBRA_IMOBILIZAR_CQC).
// ---------------------------------------------------------------------

// Bônus de dano da manobra "Derrubar" quando rolada com Jiu Jitsu contra
// alvo sem a perícia — manual: "cause 1/10 do total de PV da vítima".
// pvMaxAlvo é o PV MÁXIMO do participante (não o atual).
export function danoQuedaJiuJitsu(nivelJJAtacante, alvoTemJiuJitsu, pvMaxAlvo) {
    if (Number(nivelJJAtacante) < 1) return 0;
    if (alvoTemJiuJitsu) return 0;
    return Math.floor((Number(pvMaxAlvo) || 0) / 10);
}

export const MANOBRA_IMOBILIZAR_JIUJITSU = {
    nome: "Imobilizar (Jiu Jitsu)",
    alcance: "Curto",
    pericias: ["Jiu Jitsu", "Força", "Destreza"],
    dificuldade: "Teste disputado — 10 + melhor entre Força ou Jiu Jitsu do alvo",
    efeito: "Exclusiva de Jiu Jitsu nível 2+, só pode ser usada contra um alvo já Derrubado. Escolha rolar com Jiu Jitsu, Força ou Destreza. Sucesso IMOBILIZA o alvo (mesmo efeito do CQC nível 4): impede completamente ataques e movimentação até testar Destreza pra se libertar. Jiu Jitsu nível 3: pode escolher Desacordar o alvo em vez disso (sem teste pra se libertar sozinho)."
};

export const MANOBRA_QUEBRAR_OSSOS_JIUJITSU = {
    nome: "Quebrar ossos",
    alcance: "Curto",
    pericias: ["Jiu Jitsu"],
    dificuldade: "Automático — só contra alvo que você já Imobilizou",
    efeito: "Exclusiva de Jiu Jitsu nível 4+, só pode ser usada contra um alvo que você esteja Imobilizando agora. Causa dano automático (Destreza C no nível 4, Destreza B no nível 5) e reduz em 1 (nível 4) ou 2 (nível 5) pontos qualquer ação física da vítima; se atingir um membro inferior (nível 5), impossibilita correr — ambas as pernas quebradas, só dá pra se arrastar (teste de Tolerância, dificuldade 15)."
};

// Escala/label de dano de "Quebrar ossos" por nível de Jiu Jitsu — null
// se o personagem não tem nível suficiente (< 4).
export function danoQuebrarOssosJiuJitsu(nivelJJ) {
    const nivel = Number(nivelJJ) || 0;
    if (nivel >= 5) return { escalaMult: 4, label: "Destreza B", pontosPenalidade: 2 }; // Escala B = 4x
    if (nivel >= 4) return { escalaMult: 2, label: "Destreza C", pontosPenalidade: 1 }; // Escala C = 2x
    return null;
}
