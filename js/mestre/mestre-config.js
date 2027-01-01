// CHUVA DE NEON — mestre-config (recortado do antigo mestre.js)
import { nivelDaPericia } from "../saude/regras-saude.js?v=20270101-concentracao1";
export { nivelDaPericia };
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, set, get, update, push, onValue } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { caminhoMesa } from "../base/mesa.js?v=20270101-concentracao1";
import { rolarDado } from "../base/regras-rolagem.js?v=20270101-concentracao1";
import { registrarRolagem } from "../ficha/calendario.js?v=20270101-concentracao1";
import { calcularStatsCombateParticipante } from "./combate-iniciativa.js?v=20270101-concentracao1";

// =====================================================================
// CHUVA DE NEON — Painel exclusivo do Mestre
// =====================================================================
// Tudo que só o Mestre pode fazer: dar XP, ativar godmode (ignora a
// trava de edição), rolar dado, causar dano, gerenciar NPCs, avançar o
// dia (com a regra de Domingo) e confirmar avanço de treinamento.

// Nível de uma perícia pelo nome, direto do objeto `pericias` da ficha
// (jogador) ou `pericias`/`periciasNpc` de um NPC — 0 se não tiver.

// Normaliza texto pra comparação tolerante a acento/caixa (ex.: "Frágil",
// "fragil", "FRÁGIL" batem todos igual).
export function normalizarTexto(txt) {
    return String(txt || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim()
        .toLowerCase();
}

// Desvantagem "Frágil" (manual pg. 18): cadastrada como entrada
// freeform em `desvantagens` (sem código/id fixo — o jogador digita o
// nome), então a detecção é por texto normalizado, batendo tanto
// "Frágil" quanto variações de caixa/acento. Só conta entradas ativas
// (`ativo !== false` — mesma regra usada em coletarModificadores, ver
// regras.js).
export const MULTIPLICADOR_DANO_FRAGIL = 2; // dobro do dano recebido (manual pg. 18: +100%)
// Recuperação de PV em andamento (manual, "Saúde e PVs"): "Danos
// recebidos quando em recuperação são aumentados em 50%".
export const MULTIPLICADOR_DANO_RECUPERACAO = 1.5;
export function temDesvantagemFragil(desvantagens) {
    return Object.values(desvantagens || {}).some(
        (d) => d && d.ativo !== false && normalizarTexto(d.nome) === "fragil"
    );
}

// ---------------------------------------------------------------------
// Padrão de vida — valores semanais fixos do manual (pg. 105-106).
// ---------------------------------------------------------------------
export const PADROES_DE_VIDA = [
    { key: "miseravel", label: "Miserável", custoSemanal: 100, limiteRecuperacaoSemTratamento: 0 },
    { key: "pobre", label: "Pobre", custoSemanal: 200, limiteRecuperacaoSemTratamento: 20 },
    { key: "tranquilo", label: "Tranquilo", custoSemanal: 400, limiteRecuperacaoSemTratamento: 40 },
    { key: "playboy", label: "Playboy", custoSemanal: 1000, limiteRecuperacaoSemTratamento: 60 },
    { key: "rico", label: "Rico", custoSemanal: 2000, limiteRecuperacaoSemTratamento: 80 }
];

export function custoSemanalPadraoDeVida(key) {
    const p = PADROES_DE_VIDA.find(p => p.key === key);
    return p ? p.custoSemanal : 0;
}

export function limiteRecuperacaoSemTratamento(key) {
    const p = PADROES_DE_VIDA.find(p => p.key === key);
    return p ? p.limiteRecuperacaoSemTratamento : 0;
}

export function custoSemanalTotal(fichaAtual) {
    const base = custoSemanalPadraoDeVida(fichaAtual.dados.padraoDeVida);
    const extras = Object.values(fichaAtual.gastosExtras || {}).reduce((acc, g) => acc + (Number(g.valor) || 0), 0);
    return base + extras;
}

// ---------------------------------------------------------------------
// Lista de fichas ativas (dashboard do Mestre).
// ---------------------------------------------------------------------
export function ouvirTodasAsFichas(callback) {
    return onValue(ref(db, caminhoMesa("fichas")), (snap) => {
        callback(snap.exists() ? snap.val() : {});
    });
}

// ---------------------------------------------------------------------
// Dar XP
// ---------------------------------------------------------------------
// `titulo` (opcional, texto livre — ex: "Sessão 12: venceram os capangas
// do Kessler") fica registrado junto com o valor e a data em
// fichas/{id}/xpHistorico, pro Mestre conseguir olhar depois "já dei XP
// dessa sessão pra esse jogador?" sem depender de memória (ver
// montarPainelXpMultiplo, ficha.js). Edições diretas no campo XP da
// ficha (fora deste fluxo) continuam possíveis pro Mestre, mas não
// passam por aqui — não geram registro no histórico.
export async function darXp(fichaId, quantidade, titulo = "") {
    const snap = await get(ref(db, caminhoMesa(`fichas/${fichaId}/dados/xp`)));
    const xpAtual = snap.exists() ? Number(snap.val()) : 0;
    await update(ref(db, caminhoMesa(`fichas/${fichaId}/dados`)), { xp: xpAtual + Number(quantidade) });
    const novaRef = push(ref(db, caminhoMesa(`fichas/${fichaId}/xpHistorico`)));
    await set(novaRef, {
        valor: Number(quantidade),
        titulo: (titulo || "").trim(),
        data: Date.now()
    });
}

// Listener em tempo real do histórico de XP de UMA ficha — usado tanto
// pela caixa de histórico na aba Perfil (visível pro Mestre e pro
// jogador dono da ficha) quanto por qualquer outro lugar que precise
// saber o que já foi concedido. Mais recente primeiro.
export function ouvirXpHistorico(fichaId, callback) {
    return onValue(ref(db, caminhoMesa(`fichas/${fichaId}/xpHistorico`)), (snap) => {
        if (!snap.exists()) { callback([]); return; }
        const valores = snap.val();
        const registros = Object.entries(valores).map(([id, v]) => ({ id, ...v }));
        registros.sort((a, b) => (b.data || 0) - (a.data || 0));
        callback(registros);
    });
}

// ---------------------------------------------------------------------
// Godmode — toggle global. Quando ativo, a trava de edição (atributos/
// perícias só na criação/levelup/treino) é ignorada pro Mestre em
// QUALQUER ficha que ele esteja olhando.
// ---------------------------------------------------------------------
export function ouvirGodmode(callback) {
    return onValue(ref(db, caminhoMesa("godmode")), (snap) => callback(snap.exists() ? !!snap.val() : false));
}

export async function definirGodmode(ativo) {
    await set(ref(db, caminhoMesa("godmode")), !!ativo);
}

// Sub-opção do Godmode (ver acima): por padrão, Godmode ligado NÃO
// desliga a penalidade de Machucado/Muito Machucado sozinho — só quando
// esse toggle também estiver marcado. Guardado à parte (não dentro de
// "godmode") justamente pra poder ficar marcado/desmarcado independente
// do Godmode estar ativo ou não no momento em que for usado.
export function ouvirIgnorarPenalidadeSaude(callback) {
    return onValue(ref(db, caminhoMesa("godmodeIgnorarPenalidadeSaude")), (snap) => callback(snap.exists() ? !!snap.val() : false));
}

export async function definirIgnorarPenalidadeSaude(ativo) {
    await set(ref(db, caminhoMesa("godmodeIgnorarPenalidadeSaude")), !!ativo);
}

// ---------------------------------------------------------------------
// Fator de preço de materiais (veículos) — toggle por mesa, mesmo padrão
// de godmode acima. Algumas mesas encarecem o custo de materiais em
// relação ao valor "de fábrica" do manual (CUSTOS_UPGRADE_VEICULO,
// dados-manual.js); em vez de reescrever a tabela do manual por mesa,
// guarda-se só um percentual de ajuste (pode ser negativo, pra mesas que
// barateiam) aplicado por cima do preço de referência na hora de exibir.
// Não muda em nada os MATERIAIS consumidos (Fase 3) — só o texto de CN$
// mostrado como referência, que já era só informativo, o narrador decide
// se cobra à parte. 0 = sem ajuste (preço padrão do manual).
// ---------------------------------------------------------------------
export function ouvirFatorPrecoMateriaisVeiculo(callback) {
    return onValue(ref(db, caminhoMesa("fatorPrecoMateriaisVeiculo")), (snap) => callback(snap.exists() ? (Number(snap.val()) || 0) : 0));
}

export async function definirFatorPrecoMateriaisVeiculo(percentual) {
    await set(ref(db, caminhoMesa("fatorPrecoMateriaisVeiculo")), Number(percentual) || 0);
}

// ---------------------------------------------------------------------
// Fator de preço da Dark Net (Creators/BlackPrint) — toggle por mesa,
// mesmo padrão do fator de veículos acima. Define quantos CN$ de
// diferença em relação ao item mais barato cadastrado equivalem a +1 de
// dificuldade no sorteio (ver dificuldadeItemDarknet em regras.js,
// plano-darknet-passo9.txt Parte 4). 0 = sem fórmula ainda configurada
// (dificuldadeItemDarknet trata 0 como "todo item cai na base, 15").
// Valor padrão sugerido pelo plano: 50.
// ---------------------------------------------------------------------
export function ouvirFatorPrecoDarknet(callback) {
    return onValue(ref(db, caminhoMesa("fatorPrecoDarknet")), (snap) => callback(snap.exists() ? (Number(snap.val()) || 0) : 50));
}

export async function definirFatorPrecoDarknet(valor) {
    await set(ref(db, caminhoMesa("fatorPrecoDarknet")), Number(valor) || 0);
}

// ---------------------------------------------------------------------
// Rolar dado (Mestre) — vai direto pro Log de Dados.
// ---------------------------------------------------------------------
export async function mestreRolarDado({ faces = 20, modificador = 0, quem = "Mestre", detalhe = "" }) {
    const bruto = rolarDado(faces);
    const resultado = bruto + Number(modificador || 0);
    await registrarRolagem({ quem, modificador, resultado, detalhe: detalhe || `d${faces}: ${bruto}${modificador ? (modificador >= 0 ? "+" : "") + modificador : ""}` });
    return { bruto, resultado };
}

// ---------------------------------------------------------------------
// Causar dano — resolve dano contra jogador ou NPC, já descontando a
// redução de armadura equipada (colete/placa com reducoesDano casando
// com o tipo de dano recebido — manual pg. 52-53). Retorna o resumo
// completo pro Mestre/automação montarem a mensagem do Log de Dados.
// ---------------------------------------------------------------------
// ---------------------------------------------------------------------
// Causar dano — resolve dano contra jogador ou NPC, já descontando a
// redução de armadura equipada (manual pg. 52-53). Golpes Mirados
// (manual): a redução só conta os itens de Proteção cujo localProtegido
// bate com `localArmadura` (o local mirado do golpe — ver LOCAIS_MIRA
// em dados-manual.js). `localArmadura` null/omitido = comportamento
// antigo, sem filtrar por local (usado por ferramentas manuais do
// Mestre que não têm noção de golpe mirado). Retorna o resumo completo
// pro Mestre/automação montarem a mensagem do Log de Dados.
// ---------------------------------------------------------------------
// ---------------------------------------------------------------------
// Sincroniza PV/PV máximo/estado de saúde (e o resto que depende deles —
// velocidade, modAgilidade) do(s) participante(s) do Gerenciador de
// Combate que correspondem a um alvo (ficha ou NPC), IMEDIATAMENTE após
// dano ou cura — sem esperar o próximo avanço de turno (avancarTurnoCombate
// já fazia essa sincronia, mas só pra TODOS os participantes de uma vez,
// na troca de turno; um jogador batendo num alvo no meio da rodada ficava
// sem refletir na tela dos outros até alguém passar de turno). Só mexe em
// algo se houver combate ativo E esse alvo estiver de fato entre os
// participantes — nas demais situações (dano fora de combate) não faz
// nada. Chamada por aplicarDano e curarAlvo logo depois de gravarem o
// pvAtual "de verdade" na ficha/NPC.
export async function sincronizarParticipantesCombateDoAlvo(alvoTipo, alvoId) {
    const snapCombate = await get(ref(db, caminhoMesa("combateAtivo")));
    if (!snapCombate.exists()) return;
    const estado = snapCombate.val() || {};
    if (!estado.ativo || !estado.participantes) return;
    const pares = Object.entries(estado.participantes).filter(([, p]) => p && p.tipo === alvoTipo && p.refId === alvoId);
    if (!pares.length) return;

    const snapIgnorarSaude = await get(ref(db, caminhoMesa("godmodeIgnorarPenalidadeSaude")));
    const snapGodmode = await get(ref(db, caminhoMesa("godmode")));
    const godmodeAtivo = snapGodmode.exists() ? !!snapGodmode.val() : false;
    const ignorarPenalidadeSaude = godmodeAtivo && (snapIgnorarSaude.exists() ? !!snapIgnorarSaude.val() : false);

    const atualizacoes = {};
    for (const [pid, participante] of pares) {
        const stats = await calcularStatsCombateParticipante(participante, ignorarPenalidadeSaude);
        atualizacoes[`participantes/${pid}/pv`] = stats.pv;
        atualizacoes[`participantes/${pid}/pvMax`] = stats.pvMax;
        atualizacoes[`participantes/${pid}/estadoSaude`] = stats.estadoSaude;
        atualizacoes[`participantes/${pid}/estadoSaudeLabel`] = stats.estadoSaudeLabel;
        atualizacoes[`participantes/${pid}/modAgilidade`] = stats.modAgilidade;
        atualizacoes[`participantes/${pid}/velocidade`] = stats.velocidade;
    }
    await update(ref(db, caminhoMesa("combateAtivo")), atualizacoes);
}
