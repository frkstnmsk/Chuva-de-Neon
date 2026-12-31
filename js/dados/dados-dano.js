// CHUVA DE NEON — dados do manual: dano

// Tipos de dano físico, usados na configuração de armas.
export const TIPOS_DANO = [
    { key: "contusao", label: "Contusão" },
    { key: "perfuracao_comum", label: "Perfuração comum" },
    { key: "perfuracao_especial", label: "Perfuração especial (tiro)" },
    { key: "corte", label: "Corte" },
    { key: "explosao", label: "Explosão" },
    { key: "fogo", label: "Fogo" },
    { key: "eletrico", label: "Elétrico" },
    { key: "frio", label: "Frio / gelo" },
    { key: "especial", label: "Especial (ácido, mental, outro)" }
];

// ---------------------------------------------------------------------
// Golpes Mirados (manual): todo golpe pode ser mirado num local do
// corpo, cada um com seu próprio agravante de dificuldade — mas só
// alguns têm efeitos extras (sangramento, amputação, desmaio). Não
// mirar (golpe "Padrão") é narrado aleatoriamente, sem nenhum efeito
// extra, e é sempre reduzido pelo equipamento de TORSO.
//
// localArmadura: qual "slot" de Proteção (ver LOCAIS_PROTECAO) reduz o
// dano recebido nesse local — cada item de Proteção só reduz dano de
// golpes mirados (ou não mirados) na MESMA parte do corpo que ele
// protege (ver localProtegido no item, dados-manual.js).
//
// sangramento: regra de Golpes Perfurantes (manual) — null quando o
// local não tem regra própria (Padrão). difExtra soma em cima da
// dificuldade base do teste de Constituição (10 + nível da arma, ver
// dificuldadeSangramento em regras.js); turnos e fracaoDano definem a
// duração e o dano fixo por turno (fração do dano causado pelo golpe
// que sangrou — SEM rolar dado, valor fixo).
// ---------------------------------------------------------------------
// ---------------------------------------------------------------------
// Golpes Mirados por lado (extensão da diferenciação de local — o
// jogador antes só mirava em "Membro"/"Extremidade" de forma genérica
// e o lado (esquerdo/direito) era sorteado depois só pra fins de
// registro da ferida, plano-silhueta-saude.txt Fase 1). Agora o
// próprio jogador escolhe o lado NA HORA de atacar — os 8 locais
// específicos abaixo substituem as duas entradas genéricas antigas
// ("membro"/"extremidade"), cada um herdando exatamente o mesmo difMod/
// localArmadura/sangramento do grupo a que pertencia (o manual não
// diferencia mecanicamente braço de perna, nem mão de pé — só Membro
// vs. Extremidade). sortearLocalDetalhado (mais abaixo) não precisa
// mudar: quando a chave já é uma das 8 específicas (sem grupo em
// SUB_LOCAIS_FERIDA), ela já devolve a própria chave sem sortear nada.
//
// Redução de armadura (Proteção) continua igual — colete/braçadeira
// não tem lado, então localArmadura continua "membro"/"extremidade"
// genérico nos 8 locais novos, só pra saber COM QUAL peça de Proteção
// a redução deve ser calculada (ver aplicarDano em mestre.js).
export const LOCAIS_MIRA = [
    { key: "padrao", label: "Padrão (sem mirar)", difMod: 0, localArmadura: "torso", sangramento: null },
    { key: "torso", label: "Torso", difMod: 1, localArmadura: "torso", sangramento: { difExtra: 1, turnos: 3, fracaoDano: 1 / 4 } },
    { key: "braco_esquerdo", label: "Braço esquerdo", difMod: 2, localArmadura: "membro", sangramento: { difExtra: 0, turnos: 2, fracaoDano: 1 / 4 } },
    { key: "braco_direito", label: "Braço direito", difMod: 2, localArmadura: "membro", sangramento: { difExtra: 0, turnos: 2, fracaoDano: 1 / 4 } },
    { key: "perna_esquerda", label: "Perna esquerda", difMod: 2, localArmadura: "membro", sangramento: { difExtra: 0, turnos: 2, fracaoDano: 1 / 4 } },
    { key: "perna_direita", label: "Perna direita", difMod: 2, localArmadura: "membro", sangramento: { difExtra: 0, turnos: 2, fracaoDano: 1 / 4 } },
    { key: "mao_esquerda", label: "Mão esquerda", difMod: 3, localArmadura: "extremidade", sangramento: { difExtra: 0, turnos: 2, fracaoDano: 1 / 4 } },
    { key: "mao_direita", label: "Mão direita", difMod: 3, localArmadura: "extremidade", sangramento: { difExtra: 0, turnos: 2, fracaoDano: 1 / 4 } },
    { key: "pe_esquerda", label: "Pé esquerdo", difMod: 3, localArmadura: "extremidade", sangramento: { difExtra: 0, turnos: 2, fracaoDano: 1 / 4 } },
    { key: "pe_direita", label: "Pé direito", difMod: 3, localArmadura: "extremidade", sangramento: { difExtra: 0, turnos: 2, fracaoDano: 1 / 4 } },
    // Cabeça: dificuldade normal +2 (corpo a corpo/arma branca); só um
    // TIRO de arma de fogo especificamente na cabeça usa +4 — e é o
    // único caso que aumenta o dano em 1/3 (ver difModLocalMira e
    // bonusDanoFracaoLocalMira abaixo).
    { key: "cabeca", label: "Cabeça", difMod: 2, difModArmaFogo: 4, localArmadura: "cabeca", sangramento: { difExtra: 2, turnos: 3, fracaoDano: 1 / 3 } }
];

export function localMiraPorKey(key) {
    return LOCAIS_MIRA.find(l => l.key === key) || LOCAIS_MIRA[0];
}

// ---------------------------------------------------------------------
// Lateralidade da FERIDA registrada (plano-silhueta-saude.txt, Fase 1):
// desde a diferenciação de Golpes Mirados por lado (acima), o próprio
// jogador já escolhe o braço/perna/mão/pé específico no ataque — a
// chave de LOCAIS_MIRA JÁ chega pronta pra virar ferida.local, sem
// precisar sortear nada.
//
// SUB_LOCAIS_FERIDA/sortearLocalDetalhado abaixo ficam só por
// COMPATIBILIDADE: uma Ação Pendente antiga (golpe resolvido antes
// desta mudança, ainda na fila com localMiraKey = "membro"/
// "extremidade" genérico) ou qualquer chamador externo que ainda passe
// essas duas chaves genéricas continua sorteando um lado em vez de
// quebrar. Nenhum caminho novo do sistema gera mais essas duas chaves.
//
// Isso é PURAMENTE cosmético/de registro: a redução de dano por
// Proteção continua usando a chave genérica de localArmadura acima
// ("membro"/"extremidade", sem lado) — colete/braçadeira de Proteção
// não tem lado hoje, então não faz diferença nenhuma pra armadura qual
// braço/perna específico foi escolhido (ver plano, seção "FORA DESTE
// PLANO").
export const SUB_LOCAIS_FERIDA = {
    membro: ["braco_esquerdo", "braco_direito", "perna_esquerda", "perna_direita"],
    extremidade: ["mao_esquerda", "mao_direita", "pe_esquerda", "pe_direita"]
};

// As 10 zonas "finais" que a silhueta de Saúde desenha (plano-silhueta-
// saude.txt, Fase 2/3) — mesmas chaves usadas em ferida.local depois do
// sorteio de lado (sortearLocalDetalhado abaixo), mais "torso"/"cabeca"
// que não têm lado. Usado por agruparFeridasPorLocal (saude.js) pra
// sempre devolver as 10 zonas, mesmo as sem nenhuma ferida.
export const ZONAS_SILHUETA = [
    "cabeca", "torso",
    "braco_esquerdo", "braco_direito",
    "perna_esquerda", "perna_direita",
    "mao_esquerda", "mao_direita",
    "pe_esquerda", "pe_direita"
];

export const LABELS_LOCAL_FERIDA = {
    cabeca: "Cabeça",
    torso: "Torso",
    braco_esquerdo: "Braço esquerdo",
    braco_direito: "Braço direito",
    perna_esquerda: "Perna esquerda",
    perna_direita: "Perna direita",
    mao_esquerda: "Mão esquerda",
    mao_direita: "Mão direita",
    pe_esquerda: "Pé esquerdo",
    pe_direita: "Pé direito",
    // Chaves genéricas antigas (feridas criadas ANTES deste plano, sem
    // lado sorteado) — mantidas só pra rótulo continuar legível em
    // fichas antigas; sortearLocalDetalhado nunca produz essas duas.
    membro: "Membro (lado indefinido)",
    extremidade: "Extremidade (lado indefinido)"
};

export function labelLocalFerida(localKey) {
    return LABELS_LOCAL_FERIDA[localKey] || localKey;
}

// Sorteia o local DETALHADO de uma ferida a partir de uma chave de
// LOCAIS_MIRA. Desde a diferenciação de Golpes Mirados por lado, a
// própria chave de LOCAIS_MIRA já é um local específico (braco_esquerdo,
// pe_direita etc.) na imensa maioria dos casos — SUB_LOCAIS_FERIDA não
// tem grupo pra essas chaves, então a função só devolve a própria
// chave de volta, sem sortear nada. O sorteio de verdade só acontece
// por COMPATIBILIDADE, se alguma coisa ainda passar a chave genérica
// antiga "membro"/"extremidade" (ex.: uma Ação Pendente criada antes
// desta mudança). Chamar UMA vez por golpe só — reaproveitar o mesmo
// resultado se o mesmo golpe gerar mais de uma ferida (ex.: Sangramento
// + Corte vinculados), pra não sortear lados diferentes pro mesmo
// ferimento (só relevante mesmo no caso de compatibilidade acima).
export function sortearLocalDetalhado(localMiraKey) {
    const grupo = SUB_LOCAIS_FERIDA[localMiraKey];
    if (!grupo) return localMiraKey;
    return grupo[Math.floor(Math.random() * grupo.length)];
}

// Dificuldade efetiva de mirar num local: só a Cabeça muda conforme o
// tipo de ataque (manual: "Atirar com arma de fogo especificamente na
// cabeça tem dificuldade aumentada em +4"); os demais locais (e a
// própria Cabeça em golpe corpo a corpo/arma branca) usam o difMod normal.
export function difModLocalMira(local, ehFogo) {
    if (ehFogo && local.difModArmaFogo != null) return local.difModArmaFogo;
    return local.difMod;
}

// Bônus de dano (manual): só dispara quando o golpe é um TIRO de arma
// de fogo especificamente na Cabeça.
export function bonusDanoFracaoLocalMira(local, ehFogo) {
    return (local.key === "cabeca" && ehFogo) ? 1 / 3 : 0;
}

// ---------------------------------------------------------------------
// Tipos de dano com efeitos obrigatórios de Golpe Mirado (manual):
// perfurante sangra, cortante amputa, contundente (na Cabeça) agrava o
// teste de desmaio.
// ---------------------------------------------------------------------
export function ehDanoPerfurante(tipoDanoKey) {
    return tipoDanoKey === "perfuracao_comum" || tipoDanoKey === "perfuracao_especial";
}

export function ehDanoCortante(tipoDanoKey) {
    return tipoDanoKey === "corte";
}

export function ehDanoContundente(tipoDanoKey) {
    return tipoDanoKey === "contusao";
}

// Tags cujo item pode ter redução de dano configurada (coletes, placas
// balísticas, etc — manual pg. 52-53). Um mesmo item pode reduzir vários
// tipos de dano diferentes, cada um com seu próprio valor de redução.
export const TAGS_REDUCAO_DANO = ["colete"];
export function tagPodeReduzirDano(tagKey) {
    return TAGS_REDUCAO_DANO.includes(tagKey);
}

// Parte do corpo que um item de Proteção cobre — escolhida na criação
// do item. Reaproveita as mesmas 4 regiões dos Golpes Mirados (ver
// LOCAIS_MIRA acima), sem o local "Padrão" (que não é uma parte
// específica do corpo).
export const LOCAIS_PROTECAO = [
    { key: "cabeca", label: "Cabeça" },
    { key: "torso", label: "Torso" },
    { key: "membro", label: "Membros (braços ou pernas)" },
    { key: "extremidade", label: "Extremidades (pés ou mãos)" }
];

export function rotuloLocalProtecao(key) {
    const l = LOCAIS_PROTECAO.find(l => l.key === key);
    return l ? l.label : key;
}

// Tags que exigem escolher a parte do corpo protegida — hoje, as mesmas
// que podem ter redução de dano configurada.
export function tagExigeLocalProtegido(tagKey) {
    return tagPodeReduzirDano(tagKey);
}

// Escalas de arma corpo a corpo (bônus sobre o atributo).
export const ESCALAS_ARMA = [
    { key: "E", label: "Escala E (metade do atributo)", mult: 0.5 },
    { key: "D", label: "Escala D (1x o atributo)", mult: 1 },
    { key: "C", label: "Escala C (2x o atributo)", mult: 2 },
    { key: "B", label: "Escala B (4x o atributo)", mult: 4 },
    { key: "A", label: "Escala A (5x o atributo)", mult: 5 },
    { key: "S", label: "Escala S (7x o atributo)", mult: 7 }
];

// Modificações comuns de arma (manual, pg. 65) — usadas como sugestão
// no modal de configuração de arma; o jogador pode digitar outras.
export const MODIFICACOES_ARMA_SUGERIDAS = [
    "Aumento de dano (+1/4 do dano)",
    "Aumento de escala",
    "Maior cadência (+1/3 disparos por turno)",
    "Counter",
    "Duelista",
    "Sedenta por Sangue"
];
