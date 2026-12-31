// CHUVA DE NEON — dados do manual: pericias

// =====================================================================
// CHUVA DE NEON — Dados fixos do manual
// =====================================================================
// Tudo que é "lista fechada" do livro mora aqui: perícias por categoria,
// funções e seus bônus de criação, manobras de combate, tags de item.
// Separado de regras.js (que guarda fórmulas) pra facilitar manutenção.

// ---------------------------------------------------------------------
// Perícias — lista fechada, dividida por categoria (Física/Mental/Social)
// Cada perícia carrega o(s) atributo(s) sugerido(s) pelo manual (só
// informativo aqui; o atributo-base real de cálculo é fixo por perícia,
// usando o primeiro da lista).
// ---------------------------------------------------------------------
export const CATEGORIAS_PERICIA = [
    { key: "fisica", label: "Física" },
    { key: "mental", label: "Mental" },
    { key: "social", label: "Social" }
];

export const PERICIAS_MANUAL = [
    // ---------- Físicas ----------
    { nome: "Briga de Rua", categoria: "fisica", atributo: "forca" },
    { nome: "Arremessar", categoria: "fisica", atributo: "forca" },
    { nome: "Armas de Fogo de Pequeno Porte", categoria: "fisica", atributo: "destreza" },
    { nome: "Armas de Fogo de Médio Porte", categoria: "fisica", atributo: "destreza" },
    { nome: "Armas de Fogo de Grande Porte", categoria: "fisica", atributo: "destreza" },
    { nome: "Lâminas Curtas", categoria: "fisica", atributo: "destreza" },
    { nome: "Lâminas Longas", categoria: "fisica", atributo: "destreza" },
    { nome: "Contundentes Curtas", categoria: "fisica", atributo: "destreza" },
    { nome: "Contundentes Longas", categoria: "fisica", atributo: "destreza" },
    { nome: "Armas Brancas Exóticas", categoria: "fisica", atributo: "destreza" },
    { nome: "Furtividade", categoria: "fisica", atributo: "destreza" },
    { nome: "Dirigir Veículos", categoria: "fisica", atributo: "destreza" },
    { nome: "Dirigir Veículos Exóticos", categoria: "fisica", atributo: "destreza" },
    { nome: "Resistência Imunológica", categoria: "fisica", atributo: "constituicao" },
    { nome: "Tolerância", categoria: "fisica", atributo: "constituicao" },
    { nome: "Mecânica Automotiva", categoria: "fisica", atributo: "destreza" },
    { nome: "Armeiro", categoria: "fisica", atributo: "destreza" },
    { nome: "Ofícios Utilitários", categoria: "fisica", atributo: "destreza" },
    { nome: "Manobras", categoria: "fisica", atributo: "forca" },
    { nome: "Mão Leve", categoria: "fisica", atributo: "destreza" },
    { nome: "Arrombamento", categoria: "fisica", atributo: "destreza" },
    { nome: "Força Bruta", categoria: "fisica", atributo: "forca" },
    { nome: "Jiu Jitsu", categoria: "fisica", atributo: "destreza" },
    { nome: "Muay Thai", categoria: "fisica", atributo: "forca" },
    { nome: "Boxe", categoria: "fisica", atributo: "forca" },
    { nome: "Karatê Cobra Kai", categoria: "fisica", atributo: "destreza" },
    { nome: "CQC", categoria: "fisica", atributo: "destreza" },

    // ---------- Mentais ----------
    { nome: "Camuflar", categoria: "mental", atributo: "inteligencia" },
    { nome: "Cultura Popular", categoria: "mental", atributo: "inteligencia" },
    { nome: "Explosivos", categoria: "mental", atributo: "inteligencia" },
    { nome: "Eletrônica", categoria: "mental", atributo: "inteligencia" },
    { nome: "Investigação", categoria: "mental", atributo: "inteligencia" },
    { nome: "Procurar", categoria: "mental", atributo: "sabedoria" },
    { nome: "Resistência Mental", categoria: "mental", atributo: "sabedoria" },
    { nome: "Rastreio", categoria: "mental", atributo: "inteligencia" },
    { nome: "Hacking", categoria: "mental", atributo: "inteligencia" },
    { nome: "Programação", categoria: "mental", atributo: "inteligencia" },
    { nome: "Controle Remoto", categoria: "mental", atributo: "raciocinio" },
    { nome: "Desenvolvimento de IA", categoria: "mental", atributo: "inteligencia" },
    { nome: "Cozinhar", categoria: "mental", atributo: "sabedoria" },
    { nome: "Artes", categoria: "mental", atributo: "sabedoria" },
    { nome: "Química", categoria: "mental", atributo: "sabedoria" },
    { nome: "Concentração", categoria: "mental", atributo: "sabedoria" },
    { nome: "Primeiros Socorros", categoria: "mental", atributo: "sabedoria" },
    { nome: "Medicina", categoria: "mental", atributo: "sabedoria" },
    { nome: "Biomecânica", categoria: "mental", atributo: "sabedoria" },
    { nome: "Cirurgia", categoria: "mental", atributo: "sabedoria" },
    { nome: "Engenharia", categoria: "mental", atributo: "sabedoria" },

    // ---------- Sociais ----------
    { nome: "Convencimento", categoria: "social", atributo: "carisma" },
    { nome: "Diplomacia", categoria: "social", atributo: "carisma" },
    { nome: "Intimidação", categoria: "social", atributo: "manipulacao" },
    { nome: "Sentir Motivação", categoria: "social", atributo: "sabedoria" },
    { nome: "Mentir", categoria: "social", atributo: "carisma" },
    { nome: "Sedução", categoria: "social", atributo: "carisma" }
];

export function listaPericiasPorCategoria(categoria) {
    return PERICIAS_MANUAL.filter(p => p.categoria === categoria);
}

export function buscarPericiaPorNome(nome) {
    return PERICIAS_MANUAL.find(p => p.nome === nome);
}

// ---------------------------------------------------------------------
// Requisitos de acesso a perícia (manual pg. 22): algumas perícias só
// podem ser adquiridas (ir de nível 0 para 1) se o personagem já
// cumprir certas condições. Hoje só "Força Bruta" tem essa trava no
// manual — "necessário Força 9 para ter acesso à essa perícia e Briga
// de Rua 5 ou Contundentes [Curtas ou Longas] 5" — mas a estrutura é
// genérica pra caber outras perícias com requisito no futuro.
// ---------------------------------------------------------------------
export const REQUISITOS_PERICIA = {
    "Força Bruta": {
        atributoMinimo: { atributo: "forca", label: "Força", valor: 9 },
        // Precisa de UMA destas (nível mínimo indicado):
        periciaMinimaAlternativas: [
            { nome: "Briga de Rua", nivel: 5 },
            { nome: "Contundentes Curtas", nivel: 5 },
            { nome: "Contundentes Longas", nivel: 5 }
        ]
    }
};

// Verifica se a ficha (dados primários + perícias já cadastradas)
// cumpre o requisito de acesso à perícia `nomePericia`. Perícias sem
// requisito cadastrado em REQUISITOS_PERICIA sempre passam (ok: true).
// Só bloqueia ADQUIRIR a perícia (nível 0 → 1+); não se aplica a quem
// já tem nível ≥ 1, pra não confiscar retroativamente algo já obtido
// antes dessa trava existir ou por meio de vantagem/narrativa do Mestre.
export function atendeRequisitoPericia(nomePericia, dadosPrimarios, periciasFicha) {
    const req = REQUISITOS_PERICIA[nomePericia];
    if (!req) return { ok: true };

    if (req.atributoMinimo) {
        const valorAtual = Number(dadosPrimarios && dadosPrimarios[req.atributoMinimo.atributo]) || 0;
        if (valorAtual < req.atributoMinimo.valor) {
            return {
                ok: false,
                motivo: `Requer ${req.atributoMinimo.label} ${req.atributoMinimo.valor} (atual: ${valorAtual}).`
            };
        }
    }

    if (req.periciaMinimaAlternativas) {
        const lista = Object.values(periciasFicha || {});
        const atende = req.periciaMinimaAlternativas.some(alt => {
            const entrada = lista.find(p => p.nome === alt.nome);
            return (entrada ? Number(entrada.nivel) || 0 : 0) >= alt.nivel;
        });
        if (!atende) {
            const opcoes = req.periciaMinimaAlternativas.map(a => `${a.nome} ${a.nivel}`).join(" ou ");
            return { ok: false, motivo: `Requer ${opcoes}.` };
        }
    }

    return { ok: true };
}

// Requisito pra AUTORAR (criar/registrar) uma receita de nível `nivel`
// vinculada à perícia `periciaVinculada` (ex.: Armeiro): precisa ter
// Engenharia E a própria perícia vinculada em nível ≥ nível do item —
// ex.: receita de uma pistola 1911 (classe de proteção II) exige, no
// mínimo, Engenharia 2 e Armeiro 2. Engenharia é quem "sabe desenhar o
// esquema"; a perícia vinculada é quem "sabe pra que serve o item" —
// as duas juntas autorizam a receita a entrar no Banco Global. Não
// confundir com CRAFTAR/fabricar um item a partir de uma receita já
// pronta (resolverCriacaoReceita) — aquilo só exige a perícia
// vinculada, não Engenharia; este requisito é só pra ORIGINAR a
// receita em si.
export function atendeRequisitoCriarReceita(periciasFicha, nivel, periciaVinculada) {
    const nivelAlvo = Number(nivel) || 1;
    const lista = Object.values(periciasFicha || {});
    const nivelEngenharia = Number(lista.find(p => p.nome === "Engenharia")?.nivel) || 0;
    const nivelPericiaVinculada = Number(lista.find(p => p.nome === periciaVinculada)?.nivel) || 0;
    if (nivelEngenharia < nivelAlvo || nivelPericiaVinculada < nivelAlvo) {
        return {
            ok: false,
            motivo: `Criar uma receita de nível ${nivelAlvo} exige Engenharia ${nivelAlvo} e ${periciaVinculada} ${nivelAlvo} (atual: Engenharia ${nivelEngenharia}, ${periciaVinculada} ${nivelPericiaVinculada}).`
        };
    }
    return { ok: true };
}

// ---------------------------------------------------------------------
// Artes Marciais — tecnicamente perícias físicas de combate corpo a
// corpo, listadas em separado no manual. Entram na categoria Física,
// mas guardamos a lista pra uso na aba de Combate (filtragem de manobra).
// ---------------------------------------------------------------------
export const ARTES_MARCIAIS = ["Jiu Jitsu", "Muay Thai", "Boxe", "Karatê Cobra Kai", "CQC"];

// ---------------------------------------------------------------------
// "Uma arte marcial tem vantagem contra Briga de Rua. A dificuldade ao
// usar Briga de Rua contra uma arte marcial é 2 pontos maior" (manual
// pg. 22). Briga de Rua nunca é usada pra Aparar (manual: "Briga de rua
// não pode ser usada para aparar ataques"), então esse bônus só entra
// na hora de ATACAR com Briga de Rua contra um alvo com nível ≥ 1 em
// qualquer uma das 5 artes marciais — ver resolverAtaque em ficha.js.
// ---------------------------------------------------------------------
export function alvoTemArteMarcialTreinada(periciasAlvo) {
    return Object.values(periciasAlvo || {}).some(p => ARTES_MARCIAIS.includes(p && p.nome) && (Number(p.nivel) || 0) >= 1);
}
