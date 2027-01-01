// CHUVA DE NEON — saude-silhueta (recortado do antigo abas/saude.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { el } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { escapeHtml } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { acoesDeTratamentoParaFerida, tituloTipoFerida, tituloEstadoFerida } from "./feridas-tratamento.js?v=20270101-concentracao1";
import { TRATAMENTOS_FERIDA } from "./regras-ferimentos.js?v=20270101-concentracao1";
import { ZONAS_SILHUETA, labelLocalFerida } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { agruparFeridasPorLocal } from "./regras-saude.js?v=20270101-concentracao1";
import { abrirModalTratarFerida } from "./saude-tratamento.js?v=20270101-concentracao1";


// Silhueta visual (plano-silhueta-saude.txt, Fases 2-4): o SVG em
// ficha.html é markup estático (as 10 zonas não são recriadas a cada
// renderizarSaude, diferente da lista de cards abaixo dele), então os
// listeners de clique só precisam ser ligados UMA vez — guardado por
// este flag. `zonaSilhuetaSelecionada` e `ultimoAgrupadoSilhueta`
// ficam fora da função pra o clique (que não tem os dados de novo)
// conseguir reconstruir a legenda com o estado mais recente conhecido.
let silhuetaSaudeInicializada = false;
let zonaSilhuetaSelecionada = null;
let ultimoAgrupadoSilhueta = null;

// Mapa fixo id-da-zona -> chave de ferida.local: mesmas 10 chaves de
// ZONAS_SILHUETA (dados-manual.js), só convertendo "_" (usado nas
// chaves) pra "-" (usado nos ids do SVG). Centro (cx/cy) de cada zona é
// hardcoded a partir da geometria fixa desenhada em ficha.html — usado
// só pra posicionar ícone/badge por cima da forma (Fase 4).
const CENTROS_ZONA_SILHUETA = {
    cabeca: { x: 100, y: 32 },
    torso: { x: 100, y: 135 },
    braco_direito: { x: 47, y: 132 },
    braco_esquerdo: { x: 153, y: 132 },
    perna_direita: { x: 81, y: 267 },
    perna_esquerda: { x: 119, y: 267 },
    mao_direita: { x: 47, y: 204 },
    mao_esquerda: { x: 153, y: 204 },
    pe_direita: { x: 81, y: 354 },
    pe_esquerda: { x: 119, y: 354 }
};

const ICONE_POR_ESTADO_VISUAL = { sangrando: "🩸", infeccionada: "🦠", amputado: "✂️" };
const CLASSE_POR_ESTADO_VISUAL = {
    amputado: "zona-amputada", sangrando: "zona-sangrando",
    infeccionada: "zona-infeccionada", aberta: "zona-aberta", tratada: "zona-tratada"
};
const TODAS_CLASSES_ESTADO_SILHUETA = ["zona-aberta", "zona-sangrando", "zona-infeccionada", "zona-amputada", "zona-tratada", "zona-indefinida"];

const NS_SVG = "http://www.w3.org/2000/svg";
function criarElementoSvg(tag, atributos) {
    const elemento = document.createElementNS(NS_SVG, tag);
    Object.entries(atributos || {}).forEach(([chave, valor]) => elemento.setAttribute(chave, valor));
    return elemento;
}

// Fecha a caixinha flutuante e desmarca a zona selecionada — usado ao
// clicar de novo na mesma zona, clicar fora, no "×", ou quando a zona
// selecionada fica sem feridas depois de um tratamento (renderizarSilhuetaSaude
// chama isso na atualização ao vivo).
function fecharPopoverSilhueta() {
    zonaSilhuetaSelecionada = null;
    if (el.saudeSilhuetaSvg) {
        el.saudeSilhuetaSvg.querySelectorAll(".zona-corpo").forEach(z => z.classList.remove("zona-selecionada"));
    }
    if (el.saudeSilhuetaPopover) el.saudeSilhuetaPopover.style.display = "none";
    if (el.saudeSilhuetaLegenda) {
        el.saudeSilhuetaLegenda.innerText = "Clique numa parte do corpo para ver as feridas daquele local.";
    }
}

// Posiciona a caixinha (left/top em % do wrap) do lado do marcador que
// sobra mais espaço na tela: zona na metade esquerda do desenho (braço/
// mão/perna/pé DIREITO do personagem, que fica desenhado à esquerda —
// ver comentário em ficha.html) abre a caixinha pra direita dela; zona
// na metade direita do desenho abre pra esquerda. Usa os mesmos
// centros hardcoded de CENTROS_ZONA_SILHUETA (viewBox 200x400) que a
// Fase 4 já usa pra posicionar ícone/badge.
function posicionarPopoverSilhueta(zonaKey) {
    if (!el.saudeSilhuetaPopover) return;
    const centro = CENTROS_ZONA_SILHUETA[zonaKey];
    if (!centro) return;
    const leftPercent = (centro.x / 200) * 100;
    const topPercent = (centro.y / 400) * 100;
    const abrePraDireita = leftPercent < 50;
    el.saudeSilhuetaPopover.classList.remove("seta-esquerda", "seta-direita");
    if (abrePraDireita) {
        el.saudeSilhuetaPopover.classList.add("seta-esquerda");
        el.saudeSilhuetaPopover.style.left = `calc(${leftPercent}% + 20px)`;
        el.saudeSilhuetaPopover.style.right = "auto";
        el.saudeSilhuetaPopover.style.transform = "translateY(-50%)";
    } else {
        el.saudeSilhuetaPopover.classList.add("seta-direita");
        el.saudeSilhuetaPopover.style.left = "auto";
        el.saudeSilhuetaPopover.style.right = `calc(${100 - leftPercent}% + 20px)`;
        el.saudeSilhuetaPopover.style.transform = "translateY(-50%)";
    }
    el.saudeSilhuetaPopover.style.top = `${topPercent}%`;
}

// Monta o conteúdo da caixinha (Fase 5): lista de feridas da zona, cada
// uma com os MESMOS botões de tratamento que já existem na lista de
// cards abaixo — reaproveita acoesDeTratamentoParaFerida e
// abrirModalTratarFerida (ficha.js), nenhuma lógica de tratamento nova.
export function renderizarPopoverSilhueta(zonaKey, zona) {
    if (!el.saudeSilhuetaPopoverCorpo) return;
    const nomeLocal = labelLocalFerida(zonaKey);
    if (!zona || !zona.feridas.length) {
        el.saudeSilhuetaPopoverCorpo.innerHTML = `<p class="saude-silhueta-popover-titulo">${escapeHtml(nomeLocal)}</p><p class="saude-silhueta-popover-vazio">Nenhuma ferida aqui.</p>`;
        return;
    }
    const avisoIndefinido = zona.indefinido
        ? `<p class="hint">Inclui ferida antiga de lado indefinido (registrada antes deste sistema saber diferenciar esquerdo/direito).</p>` : "";
    const feridasHtml = zona.feridas.map(ferida => {
        const acoes = acoesDeTratamentoParaFerida(ferida);
        const botoes = acoes.map(acao => `<button type="button" class="btn-lime btn-tratar-ferida" data-ferida-id="${ferida.id}" data-acao="${acao}">${escapeHtml(TRATAMENTOS_FERIDA[acao].label)}</button>`).join(" ");
        const semAcao = !acoes.length && ferida.estado !== "tratada" ? `<span class="hint">Nenhum tratamento disponível no momento.</span>` : "";
        const badgeInfeccao = ferida.infeccaoAtiva ? `<span class="mod-pill negativo">🦠 Infeccionada</span>` : "";
        return `<div class="saude-silhueta-popover-ferida">
            <div class="saude-silhueta-popover-ferida-topo">
                <strong>${tituloTipoFerida(ferida.tipo)}</strong>
                <span class="mod-pill${ferida.estado === "tratada" ? " positivo" : ""}">${tituloEstadoFerida(ferida.estado)}</span>
                ${badgeInfeccao}
            </div>
            <div class="saude-silhueta-popover-acoes">${botoes}${semAcao}</div>
        </div>`;
    }).join("");
    el.saudeSilhuetaPopoverCorpo.innerHTML = `<p class="saude-silhueta-popover-titulo">${escapeHtml(nomeLocal)}</p>${avisoIndefinido}${feridasHtml}`;
    el.saudeSilhuetaPopoverCorpo.querySelectorAll(".btn-tratar-ferida").forEach(btn => {
        btn.addEventListener("click", () => abrirModalTratarFerida(btn.dataset.feridaId, btn.dataset.acao));
    });
}

export function configurarSilhuetaSaude() {
    if (silhuetaSaudeInicializada || !el.saudeSilhuetaSvg) return;
    silhuetaSaudeInicializada = true;
    el.saudeSilhuetaSvg.querySelectorAll(".zona-corpo").forEach(zona => {
        zona.addEventListener("click", (evento) => {
            evento.stopPropagation();
            const jaSelecionada = zona.dataset.zona === zonaSilhuetaSelecionada;
            if (jaSelecionada) {
                fecharPopoverSilhueta();
                return;
            }
            const zonaDados = ultimoAgrupadoSilhueta ? ultimoAgrupadoSilhueta[zona.dataset.zona] : null;
            if (!zonaDados || !zonaDados.feridas.length) {
                // Clicar numa zona sem ferida não abre a caixinha (plano,
                // Fase 5) — só um aviso rápido na legenda, sem selecionar nada.
                if (el.saudeSilhuetaLegenda) el.saudeSilhuetaLegenda.innerText = "Nenhuma ferida aqui.";
                return;
            }
            el.saudeSilhuetaSvg.querySelectorAll(".zona-corpo").forEach(z => z.classList.remove("zona-selecionada"));
            zonaSilhuetaSelecionada = zona.dataset.zona;
            zona.classList.add("zona-selecionada");
            if (el.saudeSilhuetaLegenda) el.saudeSilhuetaLegenda.innerText = "";
            renderizarPopoverSilhueta(zona.dataset.zona, zonaDados);
            posicionarPopoverSilhueta(zona.dataset.zona);
            if (el.saudeSilhuetaPopover) el.saudeSilhuetaPopover.style.display = "";
        });
    });
    if (el.saudeSilhuetaPopoverFechar) {
        el.saudeSilhuetaPopoverFechar.addEventListener("click", (evento) => {
            evento.stopPropagation();
            fecharPopoverSilhueta();
        });
    }
    if (el.saudeSilhuetaPopover) {
        // Clique DENTRO da caixinha (ex.: nos botões de tratamento) não
        // deve borbulhar até o listener de "clicar fora fecha" abaixo.
        el.saudeSilhuetaPopover.addEventListener("click", (evento) => evento.stopPropagation());
    }
    // "Fecha ao clicar fora" (plano, Fase 5) — um único listener no
    // documento, só ativo enquanto alguma zona estiver selecionada.
    document.addEventListener("click", () => {
        if (zonaSilhuetaSelecionada) fecharPopoverSilhueta();
    });
}

// Redesenha as 10 zonas conforme o agrupamento mais recente de
// estado.feridasCache (plano, Fases 3-4): classe de cor por "pior estado",
// contorno tracejado pra zona com ferida de lado indefinido, ícone de
// estado e badge numérico quando há 2+ feridas na mesma zona.
export function renderizarSilhuetaSaude() {
    if (!el.saudeSilhuetaSvg) return;

    const agrupado = estado.modoNpc ? null : agruparFeridasPorLocal(estado.feridasCache);
    ultimoAgrupadoSilhueta = agrupado;

    if (el.saudeSilhuetaOverlays) el.saudeSilhuetaOverlays.innerHTML = "";

    ZONAS_SILHUETA.forEach(zonaKey => {
        const idSvg = `zona-${zonaKey.replace(/_/g, "-")}`;
        const elementoZona = document.getElementById(idSvg);
        if (!elementoZona) return;

        elementoZona.classList.remove(...TODAS_CLASSES_ESTADO_SILHUETA);
        const zona = agrupado ? agrupado[zonaKey] : null;
        if (!zona || !zona.piorEstado) return; // zona vazia — fica só no contorno neutro

        const classeEstado = CLASSE_POR_ESTADO_VISUAL[zona.piorEstado];
        if (classeEstado) elementoZona.classList.add(classeEstado);
        if (zona.indefinido) elementoZona.classList.add("zona-indefinida");

        if (!el.saudeSilhuetaOverlays) return;
        const centro = CENTROS_ZONA_SILHUETA[zonaKey];
        if (!centro) return;

        const icone = ICONE_POR_ESTADO_VISUAL[zona.piorEstado];
        if (icone) {
            const textoIcone = criarElementoSvg("text", { x: centro.x, y: centro.y, class: `zona-icone${zona.piorEstado === "sangrando" ? " zona-icone-pulsando" : ""}` });
            textoIcone.textContent = icone;
            el.saudeSilhuetaOverlays.appendChild(textoIcone);
        }

        // Badge de contagem: só quando há 2+ feridas na mesma zona (Fase
        // 4) — canto superior direito da forma, deslocado do centro.
        if (zona.feridas.length >= 2) {
            const bx = centro.x + 14, by = centro.y - 14;
            el.saudeSilhuetaOverlays.appendChild(criarElementoSvg("circle", { cx: bx, cy: by, r: 8, class: "zona-badge-fundo" }));
            const textoBadge = criarElementoSvg("text", { x: bx, y: by, class: "zona-badge-texto" });
            textoBadge.textContent = String(zona.feridas.length);
            el.saudeSilhuetaOverlays.appendChild(textoBadge);
        }
    });

    // Se a zona atualmente selecionada mudou de conteúdo (ex: ferida
    // tratada/removida agora mesmo), atualiza a caixinha sem esperar
    // outro clique — fecha sozinha se a zona ficou sem nenhuma ferida.
    if (zonaSilhuetaSelecionada) {
        const zonaDados = agrupado ? agrupado[zonaSilhuetaSelecionada] : null;
        if (!zonaDados || !zonaDados.feridas.length) {
            fecharPopoverSilhueta();
        } else {
            renderizarPopoverSilhueta(zonaSilhuetaSelecionada, zonaDados);
        }
    }
}
