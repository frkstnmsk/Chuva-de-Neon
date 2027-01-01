// CHUVA DE NEON — ataque-estados (recortado do antigo abas/inventario.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { caminhoBase, pausarSync, retornarSync } from "../ficha/sincronizacao.js?v=20270101-concentracao1";
import { pidDaFichaAberta } from "../combate/turnos-travas.js?v=20270101-concentracao1";
import { ref, get, update, remove } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { criarAcaoPendente } from "../mestre/pedidos-mestre.js?v=20270101-concentracao1";
import { colocarItensArremessadosNoCenario } from "../mestre/banco-cenarios.js?v=20270101-concentracao1";
import { MANOBRAS_COMBATE } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { caminhoMesa } from "../base/mesa.js?v=20270101-concentracao1";



// ---------------------------------------------------------------------
// PARTE 2: uso/dar item (Passo 17)
// ---------------------------------------------------------------------

// Rótulo do estado de saúde atual (ex: "Machucado"/"Muito Machucado"),
// lido do mesmo cálculo acima — usado só pra nomear a penalidade no
// detalhamento da rolagem de ataque (ver formatarPenalidadesAtaque).
function estadoSaudeLabelAtual() {
    return (window._estadoSaudeAtual && window._estadoSaudeAtual.label) || "";
}

// Lista, em texto, cada penalidade/bônus não-zero que entrou na rolagem
// de ataque (estado de saúde, recuo, precisão) — ex: "-4 muito machucado,
// -1 recuo, -1 precisão". Devolve "—" quando não há nenhuma.
function formatarPenalidadesAtaque(penalidadeSaude, modRecuo, modPrecisao, modificadorExtra = 0, modMovimento = 0, modCQC = 0, modEscuro = 0) {
    const partes = [];
    if (penalidadeSaude) {
        const rotulo = estadoSaudeLabelAtual().toLowerCase() || "estado de saúde";
        partes.push(`${penalidadeSaude >= 0 ? "+" : ""}${penalidadeSaude} ${rotulo}`);
    }
    if (modRecuo) partes.push(`${modRecuo >= 0 ? "+" : ""}${modRecuo} recuo`);
    if (modPrecisao) partes.push(`${modPrecisao >= 0 ? "+" : ""}${modPrecisao} precisão`);
    if (modificadorExtra) partes.push(`${modificadorExtra >= 0 ? "+" : ""}${modificadorExtra} contra-ataque (Aparar)`);
    if (modMovimento) partes.push(`${modMovimento >= 0 ? "+" : ""}${modMovimento} movimento`);
    if (modEscuro) partes.push(`${modEscuro >= 0 ? "+" : ""}${modEscuro} escuro/mira às cegas`);
    if (modCQC) partes.push(`${modCQC >= 0 ? "+" : ""}${modCQC} CQC (1x1)`);
    return partes.length ? partes.join(", ") : "—";
}

// Bloco de 4 linhas com o detalhamento completo de uma rolagem de
// ataque (ver resolverAtaque): rolagem bruta do d20, modificador de
// perícia isolado (perícia + ajustes estruturados, ou -1 se destreinada
// — SEM o estado de saúde embutido), penalidades separadas (estado de
// saúde/recuo/precisão/movimento) e o resultado final. Falha crítica
// (nat 1 OU resultado final <= 1) mostra "CRÍTICO NEGATIVO" no lugar do
// número; acerto crítico (resultado final 20 ou mais — dobra o dano,
// ver resolverAtaque) mostra "CRÍTICO POSITIVO" — só destaques visuais;
// não mudam se o ataque acerta ou erra, que continua comparando
// resultadoAtaque com a dificuldade.
export function formatarDetalheRolagemAtaque({ brutoAtaque, periciaBase, penalidadeSaude, modRecuo, modPrecisao, resultadoAtaque, modificadorExtra = 0, modMovimento = 0, modCQC = 0, modEscuro = 0, criticoPositivo = false, criticoNegativo = false }) {
    const penalidadesTexto = formatarPenalidadesAtaque(penalidadeSaude, modRecuo, modPrecisao, modificadorExtra, modMovimento, modCQC, modEscuro);
    const resultadoTexto = criticoNegativo
        ? "CRÍTICO NEGATIVO"
        : (criticoPositivo ? `${resultadoAtaque} — CRÍTICO POSITIVO` : `${resultadoAtaque}`);
    return `rolagem: ${brutoAtaque}\n`
        + `modificador de perícia: ${periciaBase >= 0 ? "+" : ""}${periciaBase}\n`
        + `penalidades: ${penalidadesTexto}\n`
        + `resultado: ${resultadoTexto}`;
}

// Status de Alcance Limitado (Delimitar alcance) de quem está sendo
// controlado nesta tela agora. Mesma ideia de meuStatusAgarrado().
export function meuStatusAlcanceLimitado() {
    const meuPid = pidDaFichaAberta();
    if (!meuPid) return null;
    const participantes = (estado.combateAtivoCache && estado.combateAtivoCache.participantes) || {};
    return (participantes[meuPid] && participantes[meuPid].alcanceLimitado) || null;
}

// Alcance (Curto/Médio/Longo) de um golpe — mesma inferência usada em
// golpeBloqueadoPorAgarrar, mas distinguindo Médio de Longo (importa
// pra a exceção do Médio no Delimitar alcance). Prioriza o alcance
// cadastrado na própria manobra (Soco/Chute/etc); pra arma equipada,
// sem "alcance" próprio no banco, infere pela perícia vinculada — sem
// como saber Médio nesse caso (só via manobra explícita), então cai
// pra Longo se não for uma das perícias de combate bem próximo.
export function alcanceDoGolpe(nomeAtaque, nomePericia) {
    const manobra = MANOBRAS_COMBATE.find(m => m.nome === nomeAtaque);
    if (manobra && ["Curto", "Médio", "Longo"].includes(manobra.alcance)) {
        return manobra.alcance;
    }
    return PERICIAS_ALCANCE_CURTO_AGARRADO.includes(nomePericia) ? "Curto" : "Longo";
}

// Delimitar alcance (manual): "escolha um alcance único pra poder ser
// utilizado. Alcance médio sempre pode ser utilizado em limite de curta
// distância causando metade do dano." — ou seja: só o alcance escolhido
// vale cheio; Médio (se não for o escolhido) ainda é permitido, mas com
// dano pela metade; qualquer outro alcance fica bloqueado.
export function verificarAlcanceLimitado(statusAlcance, alcanceGolpe) {
    if (!statusAlcance || !statusAlcance.ativo) return { bloqueado: false, meioDano: false };
    if (alcanceGolpe === statusAlcance.valor) return { bloqueado: false, meioDano: false };
    if (alcanceGolpe === "Médio") return { bloqueado: false, meioDano: true };
    return { bloqueado: true, meioDano: false };
}

// Agarrar (manual): "impossibilita golpes de alcance médio e longo".
// Pra manobras desarmadas com dano (Soco/Chute/Joelhada/Cotovelada), o
// alcance vem direto da própria manobra (MANOBRAS_COMBATE). Pra uma
// arma equipada, o sistema não guarda "alcance" por item — só a perícia
// vinculada — então o alcance é inferido a partir dela: perícias de
// combate bem próximo (curtas/desarmadas) liberam o golpe; arma de fogo
// e armas de alcance longo continuam bloqueadas.
const PERICIAS_ALCANCE_CURTO_AGARRADO = [
    "CQC", "Karatê Cobra Kai", "Jiu Jitsu", "Força Bruta", "Briga de Rua",
    "Muay Thai", "Boxe", "Lâminas Curtas", "Contundentes Curtas"
];
export function golpeBloqueadoPorAgarrar(nomeAtaque, nomePericia) {
    const manobra = MANOBRAS_COMBATE.find(m => m.nome === nomeAtaque);
    if (manobra && manobra.alcance && manobra.alcance !== "Variável") {
        return manobra.alcance === "Médio" || manobra.alcance === "Longo";
    }
    return !PERICIAS_ALCANCE_CURTO_AGARRADO.includes(nomePericia);
}

// Status de Agarrado (manual) de quem está sendo controlado nesta tela
// agora — a própria ficha do jogador, ou o NPC que o Mestre estiver
// atuando como. `null` se não estiver agarrado ou fora de combate.
export function meuStatusAgarrado() {
    const meuPid = pidDaFichaAberta();
    if (!meuPid) return null;
    const participantes = (estado.combateAtivoCache && estado.combateAtivoCache.participantes) || {};
    return (participantes[meuPid] && participantes[meuPid].agarrado) || null;
}

// Status de Imobilizado (CQC nível 4) de quem está sendo controlado
// nesta tela agora. Diferente de Agarrado, bloqueia QUALQUER golpe
// (ver checagem em resolverAtaque) — não só alcance médio/longo.
export function meuStatusImobilizado() {
    const meuPid = pidDaFichaAberta();
    if (!meuPid) return null;
    const participantes = (estado.combateAtivoCache && estado.combateAtivoCache.participantes) || {};
    return (participantes[meuPid] && participantes[meuPid].imobilizado) || null;
}

// Status de Desacordado (Jiu Jitsu nível 3) de quem está sendo
// controlado nesta tela agora — inconsciente, bloqueia TUDO igual
// Imobilizado (ver checagem em resolverAtaque), mas sem teste pra se
// libertar sozinho (ver definirDesacordado/soltarDesacordado em
// mestre.js).
export function meuStatusDesacordado() {
    const meuPid = pidDaFichaAberta();
    if (!meuPid) return null;
    const participantes = (estado.combateAtivoCache && estado.combateAtivoCache.participantes) || {};
    return (participantes[meuPid] && participantes[meuPid].desacordado) || null;
}

// Status de Desmaio Temporizado (Parte 5.5 do plano de automação dos
// materiais químicos — Sedativo nível 2/3/4: "desmaia por N turnos").
// Diferente de meuStatusDesacordado() acima (um booleano só, preso a
// `participante.desacordado`), esse efeito é uma entrada normal de
// `statusAtivos` (tipo "desmaio_temporizado", gerada por
// aplicarDesmaioTemporizado em mestre.js) com contagem regressiva
// própria — acorda sozinho quando zera, sem o Mestre precisar clicar
// em nada (ver processarStatusInicioTurno). Devolve a primeira entrada
// ativa encontrada (ou `null`), com `origem`/`turnosRestantes` prontos
// pra montar a mensagem de bloqueio em resolverAtaque.
export function meuStatusDesmaioTemporizado() {
    const meuPid = pidDaFichaAberta();
    if (!meuPid) return null;
    const participantes = (estado.combateAtivoCache && estado.combateAtivoCache.participantes) || {};
    const statusAtivos = (participantes[meuPid] && participantes[meuPid].statusAtivos) || {};
    const entrada = Object.values(statusAtivos).find(s => s && s.tipo === "desmaio_temporizado" && (Number(s.turnosRestantes) || 0) > 0);
    return entrada || null;
}

// Conta o disparo desta arma nesta ficha dentro do "turno" atual (ver
// resetarDisparosTurno) e devolve o número dele (1 = primeiro disparo).
// Persiste em combateAtivo/disparosPorFicha/{fichaId}/{itemId} pra que
// o modificador de Recuo acumule corretamente entre disparos seguidos
// do mesmo personagem, mesmo se ele reabrir a ficha no meio do turno.
export async function proximoNumeroDisparo(itemId) {
    const chave = String(itemId || "sem_id");
    const idDisparo = estado.modoNpc ? `npc_${estado.npcAtualId}` : estado.fichaAtualId;
    pausarSync();
    try {
        const snap = await get(ref(db, caminhoMesa(`combateAtivo/disparosPorFicha/${idDisparo}/${chave}`)));
        const atual = snap.exists() ? (Number(snap.val()) || 0) : 0;
        const proximo = atual + 1;
        await update(ref(db, caminhoMesa(`combateAtivo/disparosPorFicha/${idDisparo}`)), { [chave]: proximo });
        return proximo;
    } finally {
        retornarSync();
    }
}

// Tira o item arremessado do inventário e manda pro cenário (junto das
// peças anexadas, se for uma arma com carregador/acessórios).
export async function soltarItemArremessado(itemId, nomePersonagem) {
    const inventario = estado.fichaAtual.inventario || {};
    const item = inventario[itemId];
    if (!item) return;
    const pilha = Number(item.quantidade) > 1;
    const anexos = pilha ? [] : [item.arma?.carregadorId, ...(item.arma?.acessoriosIds || [])].filter(id => id && inventario[id]);
    const solto = id => ({ ...inventario[id], id, equipada: false, dentroDe: null, compartimentoId: null });
    const itens = [solto(itemId), ...anexos.map(solto)];
    if (pilha) itens[0].quantidade = 1;
    const payload = {
        tipoPersonagem: estado.modoNpc ? "npc" : "ficha",
        refId: estado.modoNpc ? estado.npcAtualId : estado.fichaAtualId,
        nomePersonagem, itens, quando: Date.now()
    };
    try {
        if (estado.isMestre) {
            await colocarItensArremessadosNoCenario(payload);
        } else {
            await criarAcaoPendente({
                tipo: "item_arremessado", fichaId: estado.fichaAtualId, nomeJogador: nomePersonagem,
                detalhe: `${nomePersonagem} arremessou ${item.nome}.`, payload
            });
        }
        if (pilha) await update(ref(db, `${caminhoBase()}/inventario/${itemId}`), { quantidade: Number(item.quantidade) - 1 });
        else for (const { id } of itens) await remove(ref(db, `${caminhoBase()}/inventario/${id}`));
    } catch (err) {
        console.error(err);
        toast(`Falha ao mover ${item.nome} pro cenário.`, "erro");
    }
}
