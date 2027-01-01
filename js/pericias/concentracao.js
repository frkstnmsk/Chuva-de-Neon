// CHUVA DE NEON — vínculos nativos da perícia Concentração.
import { db } from "../base/firebase-config.js?v=20270101-p2k11";
import { ref, update } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { estado } from "../base/estado.js?v=20270101-p2k11";
import { caminhoBase, caminhoLista } from "../ficha/sincronizacao.js?v=20270101-p2k11";
import { toast } from "../base/elementos-tela.js?v=20270101-p2k11";
import { PERICIAS_MANUAL } from "../dados/dados-pericias.js?v=20270101-p2k11";
import { podeEditarPericiaAtributo } from "../ficha/permissoes-receitas.js?v=20270101-p2k11";
import { listaAlvosModificador } from "../ficha/regras-atributos.js?v=20270101-p2k11";

const NOME = "Concentração";
const comoLista = valor => Array.isArray(valor) ? valor : (valor && typeof valor === "object" ? Object.keys(valor).sort((a, b) => Number(a) - Number(b)).map(k => valor[k]) : []);
const escapeHtml = valor => String(valor ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const normalizarNomePericia = valor => String(valor ?? "").normalize("NFC").trim().toLocaleLowerCase("pt-BR");

export function periciaConcentracao(ficha = estado.fichaAtual) {
    return Object.entries(ficha?.pericias || {}).find(([, p]) => p?.nome === NOME) || null;
}

export function vinculosConcentracao(ficha = estado.fichaAtual) {
    const entrada = periciaConcentracao(ficha);
    const nivel = Math.max(0, Number(entrada?.[1]?.nivel) || 0);
    return comoLista(entrada?.[1]?.vinculos)
        .filter(v => v && Number(v.ponto) >= 1 && Number(v.ponto) <= nivel && Number(v.ponto) <= 5)
        .sort((a, b) => Number(a.ponto) - Number(b.ponto));
}

// Um vínculo de nível 1 ou 2 concede apenas +1 quando a rolagem é
// explicitamente marcada como concentrada. Nunca acumula dois +1.
export function temBonusConcentracao(ficha, nomePericia) {
    const alvo = normalizarNomePericia(nomePericia);
    return !!alvo && vinculosConcentracao(ficha).some(v => Number(v.ponto) <= 2 && normalizarNomePericia(v.pericia) === alvo);
}

export function pontosConcentracaoPendentes(ficha = estado.fichaAtual) {
    const entrada = periciaConcentracao(ficha);
    const nivel = Math.min(5, Math.max(0, Number(entrada?.[1]?.nivel) || 0));
    const existentes = new Set(comoLista(entrada?.[1]?.vinculos).map(v => Number(v?.ponto)));
    return Array.from({ length: nivel }, (_, i) => i + 1).filter(n => !existentes.has(n));
}

export function htmlCheckboxConcentrado(nomePericia, ficha = estado.fichaAtual) {
    const alvo = normalizarNomePericia(nomePericia);
    if (!alvo) return "";
    const vinculos = vinculosConcentracao(ficha).filter(v => normalizarNomePericia(v.pericia) === alvo);
    const partes = [];
    // Pontos 1–2: bônus fixo de +1 quando o jogador declara que está concentrado.
    if (vinculos.some(v => Number(v.ponto) <= 2)) {
        partes.push(`<label class="checkbox-inline" style="display:block;margin-top:8px;"><input type="checkbox" class="rolagem-concentrado"> Concentrado (+1)</label>`);
    }
    // Pontos 3–5: cada especialização vinculada à perícia tem seu próprio
    // acionador na rolagem. Os modificadores não são passivos: só entram
    // quando o jogador marca a especialização correspondente.
    vinculos.filter(v => Number(v.ponto) >= 3).forEach(v => {
        const mods = (Array.isArray(v.modificadores) ? v.modificadores : [])
            .filter(m => m && m.alvo === `pericia:${nomePericia}` && Number(m.valor));
        const delta = mods.reduce((total, m) => total + (Number(m.valor) || 0), 0);
        if (!delta) return;
        const rotulo = escapeHtml(v.nome || `Concentração ${v.ponto}`);
        partes.push(`<label class="checkbox-inline" style="display:block;margin-top:8px;"><input type="checkbox" class="rolagem-concentracao-mod" data-delta="${delta}"> ${rotulo} (${delta > 0 ? "+" : ""}${delta})</label>`);
    });
    return partes.join("");
}

export function deltaConcentrado(container) {
    if (!container) return 0;
    let delta = container.querySelector(".rolagem-concentrado")?.checked ? 1 : 0;
    container.querySelectorAll(".rolagem-concentracao-mod:checked").forEach(chk => {
        delta += Number(chk.dataset.delta) || 0;
    });
    return delta;
}

function salvarPericias() {
    return update(ref(db, `${caminhoBase()}/${caminhoLista("pericias")}`), estado.fichaAtual.pericias || {});
}

function opcoesPericia() {
    const cadastradas = Object.values(estado.fichaAtual.pericias || {}).filter(p => p && p.nome && p.nome !== NOME);
    const porNome = new Map(cadastradas.map(p => [p.nome, p]));
    for (const p of PERICIAS_MANUAL) if (p.nome !== NOME && !porNome.has(p.nome)) porNome.set(p.nome, { nome: p.nome, nivel: 0 });
    return [...porNome.values()].sort((a, b) => a.nome.localeCompare(b.nome));
}

export function abrirEditorVinculoConcentracao(ponto = null, existente = null, containerAtual = null) {
    const entrada = periciaConcentracao();
    if (!entrada) return;
    const [idConcentracao, pericia] = entrada;
    const nivel = Math.max(0, Number(pericia.nivel) || 0);
    const vinculos = comoLista(pericia.vinculos);
    const livres = Array.from({ length: nivel }, (_, i) => i + 1).filter(n => !vinculos.some(v => Number(v.ponto) === n));
    const pontoEscolhido = existente ? Number(existente.ponto) : (ponto && livres.includes(Number(ponto)) ? Number(ponto) : livres[0]);
    if (!pontoEscolhido) { toast("Todos os pontos de Concentração já têm vínculo."); return; }

    const modal = document.createElement("div");
    modal.className = "panel combate-painel-jogador";
    // O Level Up usa .modal-overlay (z-index 9999). Este editor é aberto
    // por cima dele e precisa ficar acima da camada de bloqueio.
    modal.style.zIndex = "10001";
    modal.id = "modal-vinculo-concentracao";
    const nivelEspecial = pontoEscolhido >= 3;
    const opcoes = opcoesPericia();
    modal.innerHTML = `
      <div class="combate-painel-topo"><span class="eyebrow">Concentração — ponto ${pontoEscolhido}</span><button type="button" class="combate-fechar" aria-label="Fechar">×</button></div>
      <p class="hint">${nivelEspecial ? "A partir do nível 3, registre a especialização vinculada. O vínculo não consome uma compra da aba Especializações." : "Escolha a perícia que receberá +1 quando você marcar Concentrado na rolagem."}</p>
      <div class="modal-field"><label>Perícia vinculada</label><select id="concentracao-pericia"><option value="">— escolha —</option>${opcoes.map(p => `<option value="${escapeHtml(p.nome)}">${escapeHtml(p.nome)} (nível ${Number(p.nivel) || 0})</option>`).join("")}</select></div>
      ${nivelEspecial ? `<div class="modal-field"><label>Nome da especialização</label><input id="concentracao-nome" maxlength="100" placeholder="Nome livre" value="${escapeHtml(existente?.nome || "")}"></div><div class="modal-field"><label>Descrição / efeito</label><textarea id="concentracao-descricao" rows="4" placeholder="Descreva livremente a especialização">${escapeHtml(existente?.descricao || "")}</textarea></div><div class="modal-field"><label>Modificadores automáticos</label><div id="concentracao-lista-modificadores"></div><button type="button" class="btn-blue" id="concentracao-add-modificador">+ Adicionar modificador</button><p class="hint">Use os mesmos alvos e valores disponíveis para itens, vantagens e especializações. Modificadores direcionados à perícia vinculada aparecem como checkbox na hora da rolagem; os demais alvos seguem o funcionamento normal.</p></div>` : ""}
      <div class="modal-btns"><button type="button" class="btn-lime" id="concentracao-salvar">Salvar vínculo</button></div>`;
    const fechar = () => modal.remove();
    modal.querySelector("#concentracao-pericia").value = existente?.pericia || "";
    modal.querySelector(".combate-fechar").addEventListener("click", fechar);
    if (nivelEspecial) {
        const listaMods = modal.querySelector("#concentracao-lista-modificadores");
        const montarLinha = (mod = {}) => {
            const linha = document.createElement("div"); linha.className = "modificador-row";
            const select = document.createElement("select"); select.className = "mod-alvo";
            listaAlvosModificador(Object.values(estado.fichaAtual.pericias || {})).forEach(a => { const opt = document.createElement("option"); opt.value = a.value; opt.textContent = a.label; select.appendChild(opt); });
            select.value = mod.alvo || "";
            const valor = document.createElement("input"); valor.type = "number"; valor.step = "any"; valor.className = "mod-valor"; valor.value = mod.valor ?? 0; valor.setAttribute("aria-label", "Valor do modificador");
            const ocasionalLabel = document.createElement("label"); ocasionalLabel.className = "checkbox-inline";
            const ocasional = document.createElement("input"); ocasional.type = "checkbox"; ocasional.className = "mod-ocasional"; ocasional.checked = !!mod.ocasional;
            ocasionalLabel.append(ocasional, document.createTextNode(" Ocasião especial"));
            const remover = document.createElement("button"); remover.type = "button"; remover.className = "btn-ghost"; remover.textContent = "Remover"; remover.addEventListener("click", () => linha.remove());
            linha.append(select, valor, ocasionalLabel, remover); listaMods.appendChild(linha);
        };
        (existente?.modificadores || []).forEach(montarLinha);
        modal.querySelector("#concentracao-add-modificador").addEventListener("click", () => montarLinha());
    }
    modal.querySelector("#concentracao-salvar").addEventListener("click", async () => {
        const nomePericia = modal.querySelector("#concentracao-pericia").value;
        if (!nomePericia) { toast("Escolha uma perícia.", "erro"); return; }
        const alvo = opcoes.find(p => p.nome === nomePericia);
        if (nivelEspecial) {
            if ((Number(alvo?.nivel) || 0) < pontoEscolhido) { toast(`A perícia escolhida precisa estar no nível ${pontoEscolhido} ou superior.`, "erro"); return; }
            const anterior = vinculos.find(v => Number(v.ponto) === pontoEscolhido - 1);
            if (pontoEscolhido > 3 && (!anterior || anterior.pericia !== nomePericia)) {
                toast(`O ponto ${pontoEscolhido} exige o vínculo de nível ${pontoEscolhido - 1} na mesma perícia.`, "erro"); return;
            }
            const posteriorIncompativel = vinculos.some(v => Number(v.ponto) > pontoEscolhido && v.pericia !== nomePericia);
            if (posteriorIncompativel) { toast("Há uma especialização de nível superior vinculada a outra perícia. Ajuste primeiro o vínculo superior.", "erro"); return; }
        }
        const nome = nivelEspecial ? modal.querySelector("#concentracao-nome").value.trim() : "";
        const descricao = nivelEspecial ? modal.querySelector("#concentracao-descricao").value.trim() : "";
        const modificadores = nivelEspecial ? [...modal.querySelectorAll("#concentracao-lista-modificadores .modificador-row")].map(row => ({ alvo: row.querySelector(".mod-alvo").value, valor: Number(row.querySelector(".mod-valor").value) || 0, ...(row.querySelector(".mod-ocasional").checked ? { ocasional: true, ativoOcasional: false } : {}) })).filter(m => m.alvo && m.valor !== 0) : [];
        if (nivelEspecial && !nome) { toast("Dê um nome à especialização.", "erro"); return; }
        if (!existente && !estado.isMestre && !confirm("Criar este vínculo? Depois de salvo, somente o Mestre poderá alterá-lo ou removê-lo.")) return;
        const atual = estado.fichaAtual.pericias[idConcentracao];
        atual.vinculos = [...comoLista(atual.vinculos).filter(v => Number(v.ponto) !== pontoEscolhido), {
            ponto: pontoEscolhido, pericia: nomePericia, nome, descricao, modificadores
        }].sort((a, b) => Number(a.ponto) - Number(b.ponto));
        await salvarPericias();
        fechar();
        if (containerAtual) renderizarVinculosConcentracao(containerAtual);
        toast("Vínculo de Concentração salvo.");
    });
    document.body.appendChild(modal);
}

export async function removerVinculoConcentracao(ponto, containerAtual = null) {
    if (!estado.isMestre) return;
    const entrada = periciaConcentracao();
    if (!entrada) return;
    const p = entrada[1];
    const numero = Number(ponto);
    const vinculosAtuais = comoLista(p.vinculos);
    const possuiPosteriores = vinculosAtuais.some(v => Number(v.ponto) > numero);
    if (possuiPosteriores && !confirm(`Remover o ponto ${numero} também removerá os vínculos de nível superior, que dependem dele. Continuar?`)) return;
    p.vinculos = vinculosAtuais.filter(v => Number(v.ponto) < numero);
    await salvarPericias();
    if (containerAtual) renderizarVinculosConcentracao(containerAtual);
    toast(possuiPosteriores ? "Vínculo e dependentes removidos." : "Vínculo removido.");
}

export function renderizarVinculosConcentracao(container) {
    const entrada = periciaConcentracao();
    if (!entrada || !container) return;
    const [, p] = entrada;
    const nivel = Math.min(5, Math.max(0, Number(p.nivel) || 0));
    const vinculos = vinculosConcentracao();
    const livres = Array.from({ length: nivel }, (_, i) => i + 1).filter(n => !vinculos.some(v => Number(v.ponto) === n));
    container.querySelectorAll(":scope > .concentracao-vinculos-ui").forEach(node => node.remove());
    const wrap = document.createElement("section");
    wrap.className = "distribuicao-grid concentracao-vinculos-ui";
    wrap.style.marginTop = "12px";
    wrap.innerHTML = `<p class="hint"><strong>Vínculos de Concentração:</strong> ${vinculos.length}/${nivel}. Níveis 1–2 dão +1 ao marcar Concentrado; níveis 3–5 registram especializações próprias, sem consumir compras da aba Especializações.</p>`;
    vinculos.forEach(v => {
        const linha = document.createElement("div");
        linha.className = "distribuicao-linha";
        linha.innerHTML = `<span><strong>Ponto ${Number(v.ponto)} — ${escapeHtml(v.pericia)}</strong>${Number(v.ponto) >= 3 ? `<small class="entity-sub">${escapeHtml(v.nome || "(sem nome)")} — ${escapeHtml(v.descricao || "")}</small>` : `<small class="entity-sub">+1 quando Concentrado</small>`}</span>`;
        if (estado.isMestre) {
            const acoes = document.createElement("div"); acoes.className = "stepper";
            const editar = document.createElement("button"); editar.type = "button"; editar.className = "btn-ghost"; editar.textContent = "Alterar";
            editar.addEventListener("click", e => { e.stopPropagation(); abrirEditorVinculoConcentracao(Number(v.ponto), v, container); });
            const excluir = document.createElement("button"); excluir.type = "button"; excluir.className = "btn-ghost"; excluir.textContent = "Remover"; excluir.addEventListener("click", e => { e.stopPropagation(); removerVinculoConcentracao(v.ponto, container); });
            acoes.append(editar, excluir); linha.appendChild(acoes);
        }
        wrap.appendChild(linha);
    });
    if (livres.length && (estado.isMestre || podeEditarPericiaAtributo())) {
        const btn = document.createElement("button"); btn.type = "button"; btn.className = "btn-ghost"; btn.textContent = `Vincular ponto ${livres[0]} de Concentração`;
        btn.addEventListener("click", e => { e.stopPropagation(); abrirEditorVinculoConcentracao(livres[0], null, container); });
        wrap.appendChild(btn);
    }
    container.appendChild(wrap);
}
