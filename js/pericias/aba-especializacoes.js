// abas/especializacoes.js
// ---------------------------------------------------------------------
// Aba Especializações + o campo "Substância" (vício) do modal de
// Desvantagem, que fica fisicamente ligado a essa aba no HTML.
//
// Movido do ficha.js como parte do plano de modularização (ver
// docs/estado-compartilhado.md e plano-modularizacao-ficha-js.txt).
// ---------------------------------------------------------------------

import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { el } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { renderizarListaSimples, escapeHtml } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { resumoModificadores } from "../saude/drogas-medicamentos.js?v=20270101-concentracao1";
import { CATALOGO_DROGAS } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { ATRIBUTOS_PRIMARIOS } from "../ficha/regras-atributos.js?v=20270101-concentracao1";
import { podeAdicionarCaracteristica } from "../ficha/permissoes-receitas.js?v=20270101-concentracao1";
import { categoriaEspecializacao, resumoSlotsEspecializacaoAtributo, especializacoesDePericiaPendentes } from "../ficha/levelup.js?v=20270101-concentracao1";
import { vinculosConcentracao } from "./concentracao.js?v=20270101-concentracao1";

export function renderizarEspecializacoes() {
    const resumo = document.getElementById("resumo-slots-especializacao-atributo");
    if (resumo) {
        const r = resumoSlotsEspecializacaoAtributo(estado.fichaAtual);
        resumo.textContent = `Slots de especialização de atributo: ${r.usados}/${r.total} em uso (nível ${r.nivel}) — liberam nos níveis 3, 6 e 9.`;
        const pendentes = especializacoesDePericiaPendentes(estado.fichaAtual);
        resumo.textContent += pendentes.length
            ? ` Compradas e ainda não escritas: ${pendentes.map(p => `${p.nome} (nível ${p.nivel})`).join(", ")}.`
            : " Especialização de perícia: compre ao subir de nível para poder escrever aqui.";
    }
    const botao = document.getElementById("btn-add-especializacao");
    botao.style.display = podeAdicionarCaracteristica("especializacoes") ? "inline-block" : "none";
    renderizarListaSimples(el.listaEspecializacoes, estado.fichaAtual.especializacoes || {}, (id, v) => {
        const ehAtributo = categoriaEspecializacao(v) === "atributo";
        const attr = ehAtributo ? ATRIBUTOS_PRIMARIOS.find(a => a.key === v.atributoVinculado) : null;
        const vinculo = ehAtributo
            ? `Atributo: ${attr ? attr.label : "(não definido)"}`
            : (v.periciaVinculada ? `Perícia: ${v.periciaVinculada}${v.nivelEspecializacao ? ` (nível ${v.nivelEspecializacao})` : ""}` : null);
        return {
            nome: v.nome || "(sem nome)",
            sub: [vinculo, v.descricao || null].filter(Boolean).join(" — "),
            direita: resumoModificadores(v)
        };
    }, "especializacoes");

    // Especializações de Concentração são registros próprios dentro da
    // perícia: aparecem nesta aba para consulta, mas não entram na lista
    // persistida de especializações compradas nem consomem slots.
    const vinculadas = vinculosConcentracao().filter(v => Number(v.ponto) >= 3);
    if (vinculadas.length) {
        const vazio = el.listaEspecializacoes.querySelector(".entity-list-empty");
        if (vazio) vazio.remove();
        vinculadas.forEach(v => {
            const li = document.createElement("li");
            li.className = "locked-visual";
            li.style.cursor = "default";
            li.innerHTML = `<div class="entity-main"><span class="entity-nome">${escapeHtml(v.nome || "(sem nome)")}</span><span class="entity-sub">Concentração — ponto ${Number(v.ponto)} · Perícia: ${escapeHtml(v.pericia)}</span><span class="entity-sub">${escapeHtml(v.descricao || "")}</span></div><div class="entity-badges"><span class="mod-pill">Vínculo de Concentração</span></div>`;
            el.listaEspecializacoes.appendChild(li);
        });
    }
}

// Mostra/esconde o campo "Substância" no modal de Desvantagem, conforme
// o Nome digitado contém "vício"/"vicio" — e preenche o datalist com o
// catálogo do manual, pra sugerir só (não trava em texto livre, porque
// mesa pode ter droga homebrew).
export function configurarCampoSubstanciaVicio() {
    if (el.modalSubstanciaVicioOpcoes) {
        el.modalSubstanciaVicioOpcoes.innerHTML = CATALOGO_DROGAS.map(d => `<option value="${escapeHtml(d.nome)}">`).join("");
    }
    if (!el.modalNome) return;
    el.modalNome.addEventListener("input", () => {
        if (!estado.modalContexto || estado.modalContexto.lista !== "desvantagens" || !el.modalCampoSubstanciaVicio) return;
        const ehVicio = /vic[ií]o/i.test(el.modalNome.value);
        el.modalCampoSubstanciaVicio.style.display = ehVicio ? "flex" : "none";
    });
}
