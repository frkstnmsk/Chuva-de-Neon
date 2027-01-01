// CHUVA DE NEON — aba-receitas (recortado do antigo abas/receitas.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { el, toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { escapeHtml, modificadoresAtuais, penalidadeTestesAtual, penalidadeEnergiaParaPericia } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { limiteRolagemCriacaoParaPericia } from "../pericias/ocasiao-especial.js?v=20270101-concentracao1";
import { receitaLivreDoSlot, receitasModuloDetonacaoDisponiveis, concederReceitaConhecida, removerReceitaConhecida, receitasExtrasDaPericia } from "../ficha/permissoes-receitas.js?v=20270101-concentracao1";
import { calcularTotalPericia } from "../saude/regras-estado.js?v=20270101-concentracao1";
import { PERICIAS_CRIACAO_ITEM } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { formatarIngredientes, abrirModalEscolherMateriais } from "./criacao-receita.js?v=20270101-concentracao1";
import { abrirModalCriarReceita } from "./janela-criar-receita.js?v=20270101-concentracao1";


export function renderizarReceitas() {
    if (!el.receitasLista) return;
    const entradasCriacao = Object.values(estado.fichaAtual.pericias || {})
        .filter(p => PERICIAS_CRIACAO_ITEM.includes(p.nome));
    const modificadoresPlanos = modificadoresAtuais();

    const corpoHtml = !entradasCriacao.length
        ? `<p class="entity-list-empty" style="cursor:default;">Nenhuma perícia de criação de item (Mecânica Automotiva, Armeiro, Ofícios Utilitários, Explosivos, Eletrônica ou Química) cadastrada nesta ficha ainda.</p>`
        : entradasCriacao.map(p => {
            const nivelPericia = Number(p.nivel) || 0;
            const calcPericia = calcularTotalPericia(p, estado.fichaAtual.dados, modificadoresPlanos, penalidadeTestesAtual() + penalidadeEnergiaParaPericia(p.nome), limiteRolagemCriacaoParaPericia(p.nome));

            // Um "slot" por nível de 1 até o nível atual da perícia — cada
            // um comporta exatamente 1 receita gratuita (origem "livre").
            const slotsHtml = [];
            for (let nivel = 1; nivel <= nivelPericia; nivel++) {
                const livre = receitaLivreDoSlot(p.nome, nivel);
                if (livre) {
                    const r = estado.receitasGlobaisCache.find(g => g.id === livre.receitaGlobalId);
                    const detalhes = r ? [
                        (r.dificuldade || r.dificuldade === 0) ? `Dificuldade ${r.dificuldade}` : null,
                        (r.dificuldadeArmar || r.dificuldadeArmar === 0) ? `Dificuldade de armar ${r.dificuldadeArmar}` : null,
                        r.tempoCriacao ? `Tempo: ${escapeHtml(r.tempoCriacao)}` : null,
                        formatarIngredientes(r) ? `Materiais: ${escapeHtml(formatarIngredientes(r))}` : null,
                        (r.custo || r.custo === 0) ? `Custo: CN$ ${r.custo}` : null
                    ].filter(Boolean).join(" · ") : null;
                    slotsHtml.push(`
                        <li class="receita-slot receita-slot-preenchido" style="cursor:default;">
                            <div class="entity-main">
                                <span class="entity-nome">Nível ${nivel} · ${escapeHtml(r ? (r.nome || "(receita sem nome)") : "(receita removida do Banco Global)")}</span>
                                ${detalhes ? `<span class="entity-sub">${detalhes}</span>` : ""}
                                ${r?.descricao ? `<span class="entity-sub">${escapeHtml(r.descricao)}</span>` : ""}
                            </div>
                            <div class="entity-badges">
                                ${r ? `<button type="button" class="btn-rolar btn-blue receita-criar" data-receita-id="${r.id}" data-pericia="${escapeHtml(p.nome)}" data-modificador="${calcPericia.total}" title="Rolar ${p.nome} (${calcPericia.total >= 0 ? "+" : ""}${calcPericia.total}) pra criar">🎲 Criar</button>` : ""}
                                ${r ? `<button type="button" class="btn-ghost receita-editar" data-receita-editar-id="${r.id}" title="Editar essa receita no Banco Global">Editar</button>` : ""}
                            </div>
                            <span class="hint-inline">Gratuita — travada${estado.isMestre ? "" : " (só o Mestre pode trocar)"}</span>
                            ${estado.isMestre ? `<button type="button" class="btn-red receita-remover" data-id="${livre.id}">Remover</button>` : ""}
                        </li>
                    `);
                } else {
                    const opcoes = estado.receitasGlobaisCache.filter(r => r.periciaVinculada === p.nome && (Number(r.nivel) || 1) === nivel);
                    if (opcoes.length) {
                        slotsHtml.push(`
                            <li class="receita-slot receita-slot-vazio" data-pericia="${escapeHtml(p.nome)}" data-nivel="${nivel}">
                                <label>Nível ${nivel} — escolha sua receita gratuita</label>
                                <select class="receita-slot-select">
                                    ${opcoes.map(r => `<option value="${r.id}">${escapeHtml(r.nome || "(sem nome)")}</option>`).join("")}
                                </select>
                                <button type="button" class="btn-lime receita-slot-confirmar">Adquirir</button>
                            </li>
                        `);
                    } else {
                        slotsHtml.push(`
                            <li class="receita-slot receita-slot-vazio" data-pericia="${escapeHtml(p.nome)}" data-nivel="${nivel}">
                                <p class="hint">Nenhuma receita de nível ${nivel} cadastrada ainda no Banco Global pra ${escapeHtml(p.nome)}.</p>
                                <button type="button" class="btn-ghost receita-slot-criar">+ Criar receita nível ${nivel}</button>
                            </li>
                        `);
                    }
                }
            }

            // Módulos de detonação (manual pg. 81): SÓ pra Explosivos — um
            // slot grátis A MAIS por nível, em paralelo ao slot normal de
            // bomba acima, só que a receita vem de Ofícios Utilitários ou
            // Eletrônica (quem cria módulo de verdade — ver
            // receitasModuloDetonacaoDisponiveis). tipoSlot="modulo"
            // mantém os dois slots (bomba e módulo) do mesmo nível
            // independentes um do outro.
            const moduloSlotsHtml = [];
            if (p.nome === "Explosivos") {
                for (let nivel = 1; nivel <= nivelPericia; nivel++) {
                    const livre = receitaLivreDoSlot(p.nome, nivel, "modulo");
                    if (livre) {
                        const r = estado.receitasGlobaisCache.find(g => g.id === livre.receitaGlobalId);
                        const item = r?.itemGlobalId ? estado.itensGlobaisCache.find(it => it.id === r.itemGlobalId) : null;
                        moduloSlotsHtml.push(`
                            <li class="receita-slot receita-slot-preenchido" style="cursor:default;">
                                <div class="entity-main">
                                    <span class="entity-nome">Nível ${nivel} · ${escapeHtml(r ? (r.nome || "(receita sem nome)") : "(receita removida do Banco Global)")}</span>
                                    ${item?.descricao ? `<span class="entity-sub">${escapeHtml(item.descricao)}</span>` : (r?.descricao ? `<span class="entity-sub">${escapeHtml(r.descricao)}</span>` : "")}
                                </div>
                                <div class="entity-badges">
                                    ${r ? `<button type="button" class="btn-rolar btn-blue receita-criar" data-receita-id="${r.id}" data-pericia="${escapeHtml(r.periciaVinculada)}" data-modificador="${calcularTotalPericia(Object.values(estado.fichaAtual.pericias || {}).find(pp => pp.nome === r.periciaVinculada) || { nome: r.periciaVinculada, nivel: 0 }, estado.fichaAtual.dados, modificadoresPlanos, penalidadeTestesAtual() + penalidadeEnergiaParaPericia(r.periciaVinculada), limiteRolagemCriacaoParaPericia(r.periciaVinculada)).total}" title="Rolar ${escapeHtml(r.periciaVinculada)} pra criar">🎲 Criar</button>` : ""}
                                    ${r ? `<button type="button" class="btn-ghost receita-editar" data-receita-editar-id="${r.id}" title="Editar essa receita no Banco Global">Editar</button>` : ""}
                                </div>
                                <span class="hint-inline">Módulo de detonação — gratuita — travada${estado.isMestre ? "" : " (só o Mestre pode trocar)"}</span>
                                ${estado.isMestre ? `<button type="button" class="btn-red receita-remover" data-id="${livre.id}">Remover</button>` : ""}
                            </li>
                        `);
                    } else {
                        const opcoes = receitasModuloDetonacaoDisponiveis(nivel);
                        if (opcoes.length) {
                            moduloSlotsHtml.push(`
                                <li class="receita-slot receita-slot-vazio" data-pericia="${escapeHtml(p.nome)}" data-nivel="${nivel}" data-tipo-slot="modulo">
                                    <label>Nível ${nivel} — escolha seu módulo de detonação gratuito</label>
                                    <select class="receita-slot-select">
                                        ${opcoes.map(r => `<option value="${r.id}">${escapeHtml(r.nome || "(sem nome)")} (${escapeHtml(r.periciaVinculada)})</option>`).join("")}
                                    </select>
                                    <button type="button" class="btn-lime receita-slot-confirmar">Adquirir</button>
                                </li>
                            `);
                        } else {
                            moduloSlotsHtml.push(`
                                <li class="receita-slot receita-slot-vazio" data-pericia="${escapeHtml(p.nome)}" data-nivel="${nivel}" data-tipo-slot="modulo">
                                    <p class="hint">Nenhuma receita de módulo de detonação de nível ${nivel} cadastrada ainda no Banco Global (Ofícios Utilitários/Eletrônica, item com tag "Módulo de Detonação").</p>
                                </li>
                            `);
                        }
                    }
                }
            }

            // Se o nível da perícia CAIU depois de uma receita gratuita já
            // ter sido concedida num nível mais alto (ex: penalidade,
            // ajuste do Mestre), essa receita não é apagada — só some da
            // lista de slots ativos (o for acima só vai até nivelPericia).
            // Mostra ela aqui, marcada como "guardada", pra não parecer que
            // sumiu: se a perícia voltar a esse nível, ela reaparece no
            // slot normalmente (mesmo registro, mesmo id).
            const guardadas = Object.entries(estado.fichaAtual.receitasConhecidas || {})
                .filter(([, c]) => c.periciaVinculada === p.nome && c.origem === "livre" && Number(c.nivel) > nivelPericia)
                .map(([id, c]) => ({ id, ...c }))
                .sort((a, b) => a.nivel - b.nivel);
            const guardadasHtml = guardadas.length
                ? `<div class="hint-inline" style="margin-top:10px;">Guardadas (nível acima do atual da perícia — voltam a ficar disponíveis se a perícia subir de novo)</div>
                   <ul class="entity-list">${guardadas.map(x => {
                       const r = estado.receitasGlobaisCache.find(g => g.id === x.receitaGlobalId);
                       return `
                        <li class="entidade-desativada" style="cursor:default;">
                            <div class="entity-main">
                                <span class="entity-nome">Nível ${x.nivel} · ${escapeHtml(r ? (r.nome || "(sem nome)") : "(receita removida do Banco Global)")}${x.tipoSlot === "modulo" ? " (módulo de detonação)" : ""}</span>
                            </div>
                            ${r ? `<button type="button" class="btn-ghost receita-editar" data-receita-editar-id="${r.id}" title="Editar essa receita no Banco Global">Editar</button>` : ""}
                            ${estado.isMestre ? `<button type="button" class="btn-red receita-remover" data-id="${x.id}">Remover</button>` : ""}
                        </li>`;
                   }).join("")}</ul>`
                : "";

            const extras = receitasExtrasDaPericia(p.nome);
            const extrasHtml = extras.length
                ? `<div class="hint-inline" style="margin-top:10px;">Receitas adquiridas em jogo (adicionadas pelo Mestre ou aprendidas com Engenharia)</div>
                   <ul class="entity-list">${extras.map(x => {
                       const r = estado.receitasGlobaisCache.find(g => g.id === x.receitaGlobalId);
                       const podeCriar = r && Number(x.nivel) <= nivelPericia;
                       return `
                        <li style="cursor:default;">
                            <div class="entity-main">
                                <span class="entity-nome">Nível ${x.nivel} · ${escapeHtml(r ? (r.nome || "(sem nome)") : "(receita removida do Banco Global)")}</span>
                                ${r?.descricao ? `<span class="entity-sub">${escapeHtml(r.descricao)}</span>` : ""}
                                ${!podeCriar && r ? `<span class="entity-sub">Perícia ainda não chegou no nível ${x.nivel} pra criar isso.</span>` : ""}
                            </div>
                            <div class="entity-badges">
                                ${podeCriar ? `<button type="button" class="btn-rolar btn-blue receita-criar" data-receita-id="${r.id}" data-pericia="${escapeHtml(p.nome)}" data-modificador="${calcPericia.total}" title="Rolar ${p.nome} (${calcPericia.total >= 0 ? "+" : ""}${calcPericia.total}) pra criar">🎲 Criar</button>` : ""}
                                ${r ? `<button type="button" class="btn-ghost receita-editar" data-receita-editar-id="${r.id}" title="Editar essa receita no Banco Global">Editar</button>` : ""}
                            </div>
                            <span class="hint-inline">${x.origem === "engenharia" ? `aprendida com Engenharia por ${escapeHtml(x.adicionadoPorNome || "—")}` : `adicionada por ${escapeHtml(x.adicionadoPorNome || "—")}`}</span>
                            ${estado.isMestre ? `<button type="button" class="btn-red receita-remover" data-id="${x.id}">Remover</button>` : ""}
                        </li>`;
                   }).join("")}</ul>`
                : "";

            // Mestre pode adicionar qualquer receita já cadastrada no Banco
            // Global a este personagem específico, fora dos slots gratuitos
            // (representa algo adquirido/ensinado durante a sessão).
            const todasDaPericia = estado.receitasGlobaisCache.filter(r => r.periciaVinculada === p.nome);
            const formExtraMestre = estado.isMestre && todasDaPericia.length
                ? `
                    <li class="receita-slot receita-extra-form" data-pericia="${escapeHtml(p.nome)}">
                        <label>Adicionar receita extra a este personagem (Mestre)</label>
                        <select class="receita-extra-select">
                            ${todasDaPericia.map(r => `<option value="${r.id}" data-nivel="${Number(r.nivel) || 1}">Nível ${Number(r.nivel) || 1} — ${escapeHtml(r.nome || "(sem nome)")}</option>`).join("")}
                        </select>
                        <button type="button" class="btn-ghost receita-extra-confirmar">+ Adicionar ao personagem</button>
                    </li>
                `
                : "";

            const moduloSlotsSecao = moduloSlotsHtml.length
                ? `<div class="hint-inline" style="margin-top:10px;">Módulos de detonação (um grátis por ponto em Explosivos — manual pg. 81)</div><ul class="entity-list">${moduloSlotsHtml.join("")}</ul>`
                : "";

            return `
                <div class="section-header">${escapeHtml(p.nome)} <span class="hint-inline">nível ${nivelPericia}</span></div>
                ${nivelPericia < 1 ? `<p class="hint">Perícia ainda em nível 0 — nenhuma receita gratuita disponível.</p>` : `<ul class="entity-list">${slotsHtml.join("")}${formExtraMestre}</ul>`}
                ${moduloSlotsSecao}
                ${extrasHtml}
                ${guardadasHtml}
            `;
        }).join("");

    el.receitasLista.innerHTML = `${corpoHtml}<button type="button" class="btn-lime" id="btn-add-receita" style="margin-top:12px;">+ Cadastrar nova receita no Banco Global</button>`;
    document.getElementById("btn-add-receita")?.addEventListener("click", () => abrirModalCriarReceita());

    // Escolher a receita gratuita de um slot vazio (dentre as já
    // cadastradas no Banco Global pra aquele nível/perícia — ou, se
    // data-tipo-slot="modulo", dentre as receitas de módulo de
    // detonação daquele nível, que são de OUTRA perícia — ver
    // receitasModuloDetonacaoDisponiveis).
    el.receitasLista.querySelectorAll(".receita-slot-confirmar").forEach(btn => {
        btn.addEventListener("click", async () => {
            const li = btn.closest(".receita-slot");
            const periciaNome = li.dataset.pericia;
            const nivel = Number(li.dataset.nivel);
            const tipoSlot = li.dataset.tipoSlot === "modulo" ? "modulo" : "bomba";
            const select = li.querySelector(".receita-slot-select");
            if (!select || !select.value) return;
            await concederReceitaConhecida(periciaNome, nivel, select.value, "livre", tipoSlot);
        });
    });

    // Nenhuma receita cadastrada ainda nesse nível: cria uma nova no
    // Banco Global já pré-preenchida com perícia/nível, e ao salvar ela
    // já vira automaticamente a receita gratuita desse slot.
    el.receitasLista.querySelectorAll(".receita-slot-criar").forEach(btn => {
        btn.addEventListener("click", () => {
            const li = btn.closest(".receita-slot");
            abrirModalCriarReceita(null, {
                periciaVinculada: li.dataset.pericia,
                nivel: Number(li.dataset.nivel),
                origem: "livre"
            });
        });
    });

    // Mestre: adicionar receita extra (fora do slot gratuito) a este personagem.
    el.receitasLista.querySelectorAll(".receita-extra-confirmar").forEach(btn => {
        btn.addEventListener("click", async () => {
            const li = btn.closest(".receita-slot");
            const periciaNome = li.dataset.pericia;
            const select = li.querySelector(".receita-extra-select");
            if (!select || !select.value) return;
            const nivel = Number(select.selectedOptions[0]?.dataset.nivel) || 1;
            await concederReceitaConhecida(periciaNome, nivel, select.value, "mestre");
        });
    });

    // Mestre: remover uma receita conhecida (gratuita ou extra).
    el.receitasLista.querySelectorAll(".receita-remover").forEach(btn => {
        btn.addEventListener("click", () => removerReceitaConhecida(btn.dataset.id));
    });

    // Editar a receita já conhecida direto no Banco Global (mesma modal
    // usada pra criar — ver abrirModalCriarReceita — e disponível tanto
    // pro jogador quanto pro Mestre, já que o Banco Global é
    // compartilhado entre todo mundo, igual o de itens). Como a edição
    // é no registro global, ela afeta qualquer outra ficha/mesa que use
    // essa mesma receita.
    el.receitasLista.querySelectorAll(".receita-editar").forEach(btn => {
        btn.addEventListener("click", () => {
            const receita = estado.receitasGlobaisCache.find(g => g.id === btn.dataset.receitaEditarId);
            if (!receita) { toast("Receita não encontrada no Banco Global.", "erro"); return; }
            abrirModalCriarReceita(receita);
        });
    });

    // Criar o item da receita: primeiro escolhe quais materiais do
    // inventário vai usar (a qualidade deles influencia a rolagem — ver
    // abrirModalEscolherMateriais), depois rola a perícia vinculada e
    // registra no Log de Dados.
    el.receitasLista.querySelectorAll(".receita-criar").forEach(btn => {
        btn.addEventListener("click", () => {
            const receita = estado.receitasGlobaisCache.find(g => g.id === btn.dataset.receitaId);
            if (!receita) { toast("Receita não encontrada no Banco Global.", "erro"); return; }
            abrirModalEscolherMateriais(receita, btn.dataset.pericia, Number(btn.dataset.modificador) || 0);
        });
    });
}
