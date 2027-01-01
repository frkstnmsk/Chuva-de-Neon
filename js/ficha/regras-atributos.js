// CHUVA DE NEON — regras-atributos (recortado do antigo regras.js)
import { PERICIAS_MANUAL } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { coletarModificadores, calcularDerivados } from "./regras-modificadores.js?v=20270101-concentracao1";

// =====================================================================
// CHUVA DE NEON — Motor de regras
// =====================================================================
// Tudo que é fórmula do manual mora aqui. Se uma regra mudar numa
// próxima edição do manual, é só ajustar este arquivo.

// Atributos primários (definidos livremente na criação/evolução)
export const ATRIBUTOS_PRIMARIOS = [
    { key: "forca", label: "Força" },
    { key: "constituicao", label: "Constituição" },
    { key: "destreza", label: "Destreza" },
    { key: "sabedoria", label: "Sabedoria" },
    { key: "inteligencia", label: "Inteligência" },
    { key: "raciocinio", label: "Raciocínio" },
    { key: "carisma", label: "Carisma" },
    { key: "manipulacao", label: "Manipulação" }
];

// Atributos secundários: todos calculados a partir dos primários,
// e todos podem receber modificadores estruturados de qualquer entidade.
export const ATRIBUTOS_SECUNDARIOS = [
    { key: "velocidade", label: "Velocidade", formula: d => (d.destreza + d.constituicao) / 2 },
    { key: "agilidade", label: "Agilidade", formula: d => (d.raciocinio + d.destreza) / 2 },
    { key: "percepcao", label: "Percepção", formula: d => (d.inteligencia + d.sabedoria) / 2 },
    { key: "massa_corporea", label: "Massa Corpórea", formula: d => d.forca + d.constituicao },
    { key: "forca_vontade", label: "Força de Vontade", formula: d => d.sabedoria + d.inteligencia }
];

// Recursos: têm um "máximo calculado" e um valor atual editável (ex: PV atual de 80/96)
export const RECURSOS = [
    { key: "pv", label: "PV", formula: d => 50 + (d.constituicao * 4) },
    { key: "energia", label: "Energia", formula: d => 6 + d.constituicao }
];

// Limite de carga "teórico" (sem considerar peso real do inventário) — usado
// só como referência rápida fora da aba de Inventário, se necessário.

// Todos os "alvos" que um modificador pode afetar — usados pra popular os
// seletores do modal e pra rotular o efeito de cada modificador na lista.
// Perícia específica usa PERICIAS_MANUAL (catálogo fechado do livro) como
// fonte principal — assim o seletor sempre mostra TODAS as perícias
// possíveis, mesmo sem nenhuma ficha carregada (ex.: Mestre criando item
// direto no Banco Global, sem personagem aberto) ou quando a ficha aberta
// ainda não pegou aquela perícia (dá pra deixar um modificador pronto pra
// uma perícia que o personagem só vai pegar depois). O parâmetro
// `pericias` (perícias já existentes na ficha aberta, se houver) só entra
// como reforço extra, cobrindo qualquer nome que por acaso não esteja no
// catálogo — na prática nunca deveria acontecer, já que uma perícia só se
// cria escolhendo da lista fechada (ver prepararModalPericia em ficha.js),
// mas mantém a rede de segurança sem quebrar nada.
export function listaAlvosModificador(pericias = []) {
    const alvosFixos = [
        // Duas famílias BEM diferentes de modificador de atributo
        // primário (ver atributoPrimarioEfetivo e calcularTotalPericia
        // logo abaixo pra como cada uma é lida):
        // - "Força" etc. (atributo:X): sobe o valor do atributo em si —
        //   afeta a rolagem do PRÓPRIO atributo, a escala de dano, a
        //   dificuldade de defesa, a carga e os secundários calculados a
        //   partir dele (Velocidade, Agilidade, Massa Corpórea...). NÃO
        //   entra na rolagem de perícia nenhuma.
        // - "Rolagem de Força" etc. (rolagem:X): NÃO muda o valor do
        //   atributo — é um bônus à parte que soma só na rolagem do
        //   próprio atributo E na rolagem de toda perícia baseada nele
        //   (ex.: Rolagem de Destreza soma em Armas de Fogo, Furtividade
        //   etc.). Não muda escala, secundários, carga nem defesa.
        ...ATRIBUTOS_PRIMARIOS.map(a => ({ value: `atributo:${a.key}`, label: a.label })),
        ...ATRIBUTOS_PRIMARIOS.map(a => ({ value: `rolagem:${a.key}`, label: `Rolagem de ${a.label} (+ perícias baseadas nela)` })),
        ...ATRIBUTOS_SECUNDARIOS.map(a => ({ value: `secundario:${a.key}`, label: a.label })),
        { value: "recurso:pv", label: "PV (máximo)" },
        { value: "recurso:energia", label: "Energia (máxima)" },
        // Diferente de "PV (máximo)" acima (que É um modificador comum,
        // somado o tempo todo que a fonte estiver ativa): este é tratado
        // à parte, como uma AÇÃO instantânea — só existe pra item
        // consumível (tag "droga"). Ao consumir, cura o valor cadastrado
        // uma vez só (via curarAlvo, mesma função de qualquer cura) e
        // não entra em efeitosDrogas junto com o resto dos modificadores
        // do item — não faz sentido "curar X PV" durar 4h feito um bônus
        // (ver consumirDroga em ficha.js). Fora de um item consumível
        // (perícia, vantagem, item comum...) fica sem efeito nenhum,
        // porque nada mais lê esse alvo.
        { value: "curar_pv", label: "Recuperar PV (imediato, ao consumir)" },
        { value: "carga_extra", label: "Capacidade de carga (bônus em kg)" },
        { value: "dano", label: "Dano causado (geral)" },
        { value: "defesa", label: "Defesa / redução de dano" },
        { value: "testes_sociais", label: "Testes sociais (geral)" },
        { value: "testes_mentais", label: "Testes mentais (geral)" },
        { value: "testes_fisicos", label: "Testes físicos (geral)" },
        // Redução de dificuldade em teste específico (ver
        // modificadoresOcasionaisDoAlvo mais abaixo e
        // abrirModalTestarInfeccaoFerida em ficha.js): diferente dos alvos
        // acima, aqui o `valor` cadastrado NÃO se soma à rolagem — ele é
        // SUBTRAÍDO da dificuldade daquele teste específico (positivo =
        // mais fácil, mesma convenção do campo "Modificador de itens/
        // tratamento" que já existia). Igual qualquer outro modificador,
        // pode ficar sempre ativo (ex: uma Vantagem permanente) ou marcado
        // "Ocasião especial" (ex: um item consumível, só quando usado
        // naquele teste específico).
        { value: "dificuldade:infeccao", label: "Dificuldade: Resistir a Infecção (valor reduz a dificuldade)" },
        // Modificadores de dificuldade de combate — mesma convenção de
        // "dificuldade:infeccao" acima (valor positivo REDUZ a
        // dificuldade, negativo aumenta), só que aplicados no ataque
        // (ver resolverAtaque em abas/inventario.js) em vez de um teste
        // isolado:
        // - "acertar" geral: soma no ATACANTE, reduz a dificuldade de
        //   TODO golpe que ele desfira (ex.: uma Vantagem de pontaria).
        // - "acertar" por perícia de ataque: mesma ideia, mas só conta
        //   quando o golpe usa aquela perícia específica (ex.:
        //   Especialização que facilita golpear com Lâminas Curtas —
        //   cobre faca, adaga etc.).
        // - "defesa" geral: soma no ALVO (quem está sendo atacado),
        //   aumenta a dificuldade de QUALQUER UM acertá-lo (ex.: uma
        //   Vantagem de reflexos/blindagem).
        { value: "dificuldade:acertar", label: "Dificuldade: Acertar (geral — reduz a dificuldade de QUALQUER golpe seu)" },
        { value: "dificuldade:defesa", label: "Dificuldade: Ser acertado (geral — some no seu golpe recebido; positivo dificulta acertar você)" },
    ];
    const nomesCatalogo = new Set(PERICIAS_MANUAL.map(p => p.nome));
    const nomesExtras = pericias
        .map(p => p.nome)
        .filter(nome => nome && !nomesCatalogo.has(nome));
    const alvosPericias = [
        ...PERICIAS_MANUAL.map(p => ({ value: `pericia:${p.nome}`, label: `Perícia: ${p.nome}` })),
        ...nomesExtras.map(nome => ({ value: `pericia:${nome}`, label: `Perícia: ${nome}` })),
        ...PERICIAS_MANUAL.map(p => ({ value: `dificuldade:acertar:pericia:${p.nome}`, label: `Dificuldade: Acertar com ${p.nome} (reduz a dificuldade de golpes com essa perícia)` })),
        ...nomesExtras.map(nome => ({ value: `dificuldade:acertar:pericia:${nome}`, label: `Dificuldade: Acertar com ${nome} (reduz a dificuldade de golpes com essa perícia)` })),
        ...PERICIAS_MANUAL.map(p => ({ value: `dificuldade:pericia:${p.nome}`, label: `Dificuldade: Teste de ${p.nome} (reduz a dificuldade desse teste)` })),
        ...nomesExtras.map(nome => ({ value: `dificuldade:pericia:${nome}`, label: `Dificuldade: Teste de ${nome} (reduz a dificuldade desse teste)` }))
    ];
    return [...alvosFixos, ...alvosPericias];
}

export function rotuloAlvo(alvo, pericias = []) {
    const encontrado = listaAlvosModificador(pericias).find(a => a.value === alvo);
    if (encontrado) return encontrado.label;
    if (alvo && alvo.startsWith("pericia:")) return `Perícia: ${alvo.slice(8)}`;
    return alvo || "—";
}

// ---------------------------------------------------------------------
// Coleta todos os modificadores estruturados de todas as fontes da ficha.
// Cada fonte é uma lista de entidades { nome, modificadores: [{alvo, valor}] }.
// Retorna um array plano: [{ alvo, valor, origem }]
// ---------------------------------------------------------------------
// ---------------------------------------------------------------------
// PV máximo "final" de uma ficha (base da fórmula + modificadores
// estruturados + bônus de dado de vida do Level Up + override manual do
// Mestre, se houver) — mesma conta repetida em vários pontos de
// ficha.js/mestre.js pra exibir PV de alvo/participante; centralizada
// aqui pra ser reaproveitada pela Recuperação de PVs (avancarRecuperacaoPV
// abaixo, chamado durante o Timeskip em mestre.js, onde não há acesso
// direto aos elementos da UI que normalmente fazem essa conta).
// ---------------------------------------------------------------------
export function calcularPvMaximo(ficha, diaIndiceAtual) {
    const dados = (ficha && ficha.dados) || {};
    const modificadoresPlanos = coletarModificadores(ficha || {}, diaIndiceAtual);
    const base = Math.round(calcularDerivados(dados, modificadoresPlanos).recursos.pv.total) + (Number(dados.pvBonusExtra) || 0);
    const override = dados.pvMaximoOverride;
    const temOverride = override !== null && override !== undefined && override !== "";
    return temOverride ? (Number(override) || 0) : base;
}
