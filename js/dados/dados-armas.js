// CHUVA DE NEON — dados do manual: armas
import { CLASSES_PROTECAO, ehArma, ehArmaDeFogo, ehCarregador, ehProjetil } from "./dados-itens.js?v=20270101-concentracao1";

// ---------------------------------------------------------------------
// Calibres (manual pg. 53) — cada calibre pertence a uma Classe de
// Proteção (é o calibre que a classe engloba). Colete usa só a Classe
// (campo único: até que calibre ele aguenta). Carregador, projétil e
// arma de fogo usam os DOIS campos: primeiro a Classe (restringe as
// opções abaixo), depois o Calibre específico dentro dela — é esse
// calibre específico que casa os três entre si (carregar/recarregar),
// não mais a classe inteira.
// ---------------------------------------------------------------------
export const CALIBRES = [
    // Classe I — abaixo do que um colete de serviço padrão (9mm/.40)
    // já resolve. .38 Special entra aqui (não na II): é mais fraco que
    // 9mm/.45 na prática, apesar do nome parecer "maior" que 9mm.
    { key: "22lr", label: ".22 LR", classeProtecao: "I" },
    { key: "380acp", label: ".380 ACP", classeProtecao: "I" },
    { key: "32acp", label: ".32 ACP", classeProtecao: "I" },
    { key: "38special", label: ".38 Special", classeProtecao: "I" },
    // Classe II — pistola de serviço padrão (polícia/segurança privada
    // em qualquer lugar do mundo hoje). 10mm Auto é o "irmão mais forte"
    // do .45 ACP na mesma família de pistola semiauto de serviço.
    { key: "9mm", label: "9mm", classeProtecao: "II" },
    { key: "40sw", label: ".40 S&W", classeProtecao: "II" },
    { key: "45acp", label: ".45 ACP", classeProtecao: "II" },
    { key: "10mmauto", label: "10mm Auto", classeProtecao: "II" },
    // Classe III — o teto do que colete macio (não-rígido) ainda para.
    // .357 SIG + .44 Magnum são literalmente o par de referência do
    // nível real equivalente (não o .357 Magnum, que é mais fraco e
    // pertence à mesma faixa do 9mm/.45 da Classe II). .41 Magnum fica
    // no meio dos dois, como na vida real.
    { key: "357sig", label: ".357 SIG", classeProtecao: "III" },
    { key: "41mag", label: ".41 Magnum", classeProtecao: "III" },
    { key: "44mag", label: ".44 Magnum", classeProtecao: "III" },
    // Classe IIIA — fuzil leve/carabina: já exige placa rígida, nenhum
    // colete macio (I/II/III) para. 5.45x39mm é o calibre do AK-74 (o
    // "outro" AK, ao lado do 7.62x39 do AK-47/AKM); .300 AAC Blackout é
    // a carabina americana moderna mais comum em fuzil compacto/silenciado.
    { key: "556x45", label: "5.56x45mm", classeProtecao: "IIIA" },
    { key: "545x39", label: "5.45x39mm", classeProtecao: "IIIA" },
    { key: "762x39", label: "7.62x39mm", classeProtecao: "IIIA" },
    { key: "300blk", label: ".300 AAC Blackout", classeProtecao: "IIIA" },
    // Classe IV — fuzil pesado/DMR de longo alcance. Trocado o .30-06
    // (fora de uso militar desde os anos 50, hoje é calibre de arma de
    // caça/colecionador) por três calibres que continuam em uso real
    // hoje: 6.5 Creedmoor (o mais popular em fuzil de precisão militar e
    // civil atualmente) e 7.62x54mmR (o par "do outro lado", calibre do
    // Dragunov/PKM, ainda padrão em vários exércitos e milícias).
    { key: "762x51", label: "7.62x51mm (.308)", classeProtecao: "IV" },
    { key: "65creedmoor", label: "6.5 Creedmoor", classeProtecao: "IV" },
    { key: "300wm", label: ".300 Winchester Magnum", classeProtecao: "IV" },
    { key: "762x54r", label: "7.62x54mmR", classeProtecao: "IV" },
    // Classe V — anti-material/sniper pesado, acima de qualquer colete
    // vestível. 14.5x114mm é o calibre soviético de metralhadora
    // pesada/fuzil anti-material (KPV), o equivalente "do outro lado"
    // do .50 BMG, ainda em uso em conflitos atuais.
    { key: "338lapua", label: ".338 Lapua", classeProtecao: "V" },
    { key: "50bmg", label: ".50 BMG", classeProtecao: "V" },
    { key: "145x114", label: "14.5x114mm", classeProtecao: "V" },
    // Escopeta 12 gauge — mesmo cano, munições bem diferentes entre si em
    // poder real. Por isso entram como várias entradas de CALIBRES em vez
    // de uma só, cada uma na Classe de Proteção que corresponde ao
    // impacto real dela — mesmo padrão já usado pra qualquer outro
    // calibre aqui (1 calibre = 1 Classe):
    //   - Chumbo fino/Birdshot: munição de caça de pequeno porte, é
    //     parada até por colete fraco — Classe I.
    //   - Buckshot: chumbo grosso, os grãos se comportam como pistola de
    //     baixa velocidade — Classe II.
    //   - Slug (chumbo maciço comum): bate forte mas achata contra colete
    //     de topo, não perfura de verdade — Classe III (par do .44 Mag).
    //   - Slug Sabot (encamisado moderno, alta velocidade): aí sim já
    //     deixa de ser "ameaça de pistola" — derruba colete macio de topo
    //     e é tratado como ameaça de classe rifle — Classe IIIA, junto
    //     dos fuzis leves.
    { key: "12gauge_birdshot", label: "12 Gauge — Chumbo fino (Birdshot)", classeProtecao: "I" },
    { key: "12gauge_buckshot", label: "12 Gauge — Buckshot", classeProtecao: "II" },
    { key: "12gauge_slug", label: "12 Gauge — Slug", classeProtecao: "III" },
    { key: "12gauge_slug_sabot", label: "12 Gauge — Slug Sabot", classeProtecao: "IIIA" }
];

export function calibresPorClasse(classeKey) {
    return CALIBRES.filter(c => c.classeProtecao === classeKey);
}

export function rotuloCalibre(calibreKey) {
    const c = CALIBRES.find(c => c.key === calibreKey);
    return c ? c.label : calibreKey;
}

// ---------------------------------------------------------------------
// Redução do Dano por Colete x Calibre (manual pg. 53, "Proteção
// Balística" > "Redução do dano") — passo 1 do plano
// (plano-reducao-dano-colete.txt): ordem fixa entre as Classes de
// Proteção, pra dar pra comparar "quantas classes acima" o calibre do
// tiro está em relação à classe do colete que parou (ou não) o
// impacto. Reaproveita a MESMA ordem já usada em CLASSES_PROTECAO
// acima, só extraindo as keys — se um dia mudar a lista lá, a ordem
// daqui muda junto, sem precisar duplicar manualmente.
// ---------------------------------------------------------------------
const ORDEM_CLASSES_PROTECAO = CLASSES_PROTECAO.map(c => c.key);

function indiceClasseProtecao(classeKey) {
    const i = ORDEM_CLASSES_PROTECAO.indexOf(classeKey);
    return i === -1 ? null : i;
}

// Diferença de posição entre o calibre do tiro e a classe do colete:
//   <= 0  -> calibre igual ou inferior à classe do colete
//   === 1 -> calibre uma classe acima
//   >= 2  -> calibre duas classes acima ou mais
// Devolve null quando a comparação não é possível (calibre sem
// classeProtecao cadastrada, ou colete sem classe setada) — quem
// consome isso (calcularDanoContraColete, em regras.js) trata null
// como "sem regra nova, aplica a redução normal do item", pra nunca
// quebrar um item antigo ou mal configurado.
export function diferencaClasseCalibreVsColete(calibreKey, classeColeteKey) {
    const calibre = CALIBRES.find(c => c.key === calibreKey);
    if (!calibre) return null;
    const iCalibre = indiceClasseProtecao(calibre.classeProtecao);
    const iColete = indiceClasseProtecao(classeColeteKey);
    if (iCalibre === null || iColete === null) return null;
    return iCalibre - iColete;
}

// ---------------------------------------------------------------------
// Dilaceração (item 7 do plano de saúde/complicações) — campo `arma.
// dilacera` (schema de arma, junto com `dilaceraEmGolpeNormal`) é
// SEMPRE manual, marcado item a item na criação/edição da arma. Isto
// aqui só dá o PADRÃO SUGERIDO no formulário (checkbox nasce marcada,
// continua 100% editável): calibre Classe V (.338 Lapua/.50 BMG) já
// nasce sugerindo Dilacera — cobre calibres especiais/futuros que
// também sejam Classe V, sem precisar listar caso a caso. Arma branca
// nasce sempre com dilacera:false (não tem calibre pra sugerir nada).
// ---------------------------------------------------------------------
export function calibreSugereDilacera(calibreKey) {
    const c = CALIBRES.find(c => c.key === calibreKey);
    return !!(c && c.classeProtecao === "V");
}

// ---------------------------------------------------------------------
// Calibres de escopeta (munição 12 gauge) — regra própria: diferente de
// qualquer outra arma de fogo do sistema, uma arma nesse calibre NÃO usa
// carregador. Ela é carregada projétil a projétil, direto do estoque de
// munição no inventário (ver consumirMunicaoSeArmaDeFogo em ficha.js).
// Todas as variantes saem do mesmo cano, então uma arma cadastrada em
// qualquer uma delas aceita munição de qualquer uma das outras também.
// ---------------------------------------------------------------------
export const CALIBRES_ESCOPETA = ["12gauge_birdshot", "12gauge_buckshot", "12gauge_slug", "12gauge_slug_sabot"];

export function ehCalibreEscopeta(calibreKey) {
    return CALIBRES_ESCOPETA.includes(calibreKey);
}

// Calibres que "casam" com o calibre informado pra fins de carregador/
// projétil compatível. Pra qualquer calibre comum isso é só ele mesmo;
// pra calibre de escopeta, os dois tipos (buckshot/slug) são
// intercambiáveis entre si, porque é a mesma arma física.
export function calibresCompativeis(calibreKey) {
    if (ehCalibreEscopeta(calibreKey)) return CALIBRES_ESCOPETA;
    return [calibreKey];
}

// Só carregador, projétil e arma de fogo têm o segundo campo (Calibre
// específico) — colete continua só com a Classe de Proteção (até que
// calibre ele aguenta, sem precisar dizer qual calibre exato).
export function tagUsaCalibreEspecifico(tagKey, periciaUso) {
    if (ehCarregador(tagKey) || ehProjetil(tagKey)) return true;
    if (ehArma(tagKey) && ehArmaDeFogo(periciaUso)) return true;
    return false;
}

// ---------------------------------------------------------------------
// Armas de Fogo — Alcance e Recuo (manual pg. 95-97). Recuo tem efeito
// mecânico direto: penalidade acumulada nos disparos seguintes no mesmo
// turno do personagem.
// ---------------------------------------------------------------------
export const ALCANCES_ARMA_FOGO = [
    { key: "curtissimo", label: "Curtíssimo" },
    { key: "curtissimo_curto", label: "Curtíssimo/Curto" },
    { key: "curto", label: "Curto" },
    { key: "curto_medio", label: "Curto/Médio" },
    { key: "medio", label: "Médio" },
    { key: "medio_longo", label: "Médio/Longo" },
    { key: "longo", label: "Longo" }
];

// Padrões de recuo do manual — cada arma cadastrada escolhe um destes.
// O modificador é calculado por número do disparo dentro do turno atual
// do personagem (1º, 2º, 3º...), não pelo total de turnos do combate.
export const PADROES_RECUO = [
    { key: "comum", label: "Comum (–1 no 2º tiro, –2 no 3º em diante)" },
    { key: "forte", label: "Forte (1º tiro sem penalidade, –2 do 2º em diante)" },
    { key: "bipe", label: "Só controlável com bipé/apoio (–3 em todos os disparos sem apoio)" }
];

export function rotuloPadraoRecuo(key) {
    const p = PADROES_RECUO.find(p => p.key === key);
    return p ? p.label : key;
}

export function rotuloAlcanceArmaFogo(key) {
    const a = ALCANCES_ARMA_FOGO.find(a => a.key === key);
    return a ? a.label : key;
}

// Modificador de recuo pro N-ésimo disparo desta arma no turno atual
// (numeroDoTiro começa em 1, pro primeiro disparo do turno).
export function modificadorRecuo(padraoKey, numeroDoTiro) {
    const n = Number(numeroDoTiro) || 1;
    if (n <= 1) return padraoKey === "bipe" ? -3 : 0;
    switch (padraoKey) {
        case "comum": return n === 2 ? -1 : -2;
        case "forte": return -2;
        case "bipe": return -3;
        default: return 0;
    }
}
