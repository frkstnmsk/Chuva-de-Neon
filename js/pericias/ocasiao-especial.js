// CHUVA DE NEON — ocasiao-especial (recortado do antigo ficha.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { modificadoresOcasionaisDaPericia, modificadoresOcasionaisDoAlvo } from "../ficha/regras-modificadores.js?v=20270101-concentracao1";
import { periciaUsoComoArray, ehFerramentaCriacaoGeral, PERICIAS_FERRAMENTA_CRIACAO } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { itemPodeUsarEmCasa } from "../inventario/regras-inventario.js?v=20270101-concentracao1";
import { el, toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { alternarModificadorOcasional, escapeHtml, penalidadeTestesAtual } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { rolarERegistrar, modificadorDePericiaComPenalidade } from "./rolagem-testes.js?v=20270101-concentracao1";
import { htmlCheckboxConcentrado, deltaConcentrado } from "./concentracao.js?v=20270101-concentracao1";


// ---------------------------------------------------------------------
// Ocasião Especial (ver regras.js/modificadoresOcasionaisDaPericia):
// helpers reaproveitados por QUALQUER fluxo que role uma perícia vinda
// de "Usar" um item — item comum (rolarComPericiaDoItem), Explosivo
// (abrirModalArmarExplosivo) e, por tabela (já que os dois chamam
// rolarComPericiaDoItem por baixo), Kit de Ferramentas de Criação geral,
// Eletrônico multi-perícia e Destrave/Arrombar também ganham o checkbox
// de graça, sem precisar mexer neles.
// ---------------------------------------------------------------------
export function htmlCheckboxesOcasionais(ocasionais, nomePericia) {
    if (!ocasionais.length) return "";
    return `
        <div class="pericia-ocasionais" style="margin-top:10px;">
            ${ocasionais.map((o, idx) => `
                <label class="checkbox-inline" style="margin-top:4px;">
                    <input type="checkbox" class="ocasional-check" data-idx="${idx}" ${o.ativo ? "checked" : ""}>
                    ${escapeHtml(o.origem)} (${o.valor >= 0 ? "+" : ""}${o.valor} em ${escapeHtml(nomePericia)})
                </label>
            `).join("")}
        </div>
    `;
}

// Lê o estado das checkboxes ".ocasional-check" DENTRO de `container`
// (escopado — não usa document.querySelectorAll — porque a aba
// Perícias pode ter suas próprias checkboxes de ocasião especial na
// tela ao mesmo tempo que um modal como este está aberto). Devolve o
// delta a somar na rolagem de agora e já dispara a persistência de
// cada modificador que mudou de estado (mesmo padrão fire-and-forget
// de alternarAtivoEntidade — a sincronização em tempo real cuida do
// resto, inclusive de refletir na aba Perícias depois).
export function lerDeltaOcasionais(container, ocasionais, baseAlvo = null) {
    let delta = 0;
    if (!container) return delta;
    container.querySelectorAll(".ocasional-check").forEach(chk => {
        const o = ocasionais[Number(chk.dataset.idx)];
        if (!o) return;
        if (chk.checked !== o.ativo) {
            delta += (chk.checked ? o.valor : -o.valor);
            alternarModificadorOcasional(o, chk.checked, baseAlvo);
        }
    });
    return delta + deltaConcentrado(container);
}

// ---------------------------------------------------------------------
// Variante de htmlCheckboxesOcasionais/lerDeltaOcasionais acima, só que
// pro alvo "dificuldade:acertar" (geral + por perícia — ver
// listaAlvosModificador em regras.js) em vez de um bônus de rolagem: o
// rótulo mostra "dificuldade -X" (mesma convenção de pericias.js/
// abrirModalSelecionarAlvo) em vez de "+X em {perícia}", já que o valor
// desconta da DIFICULDADE do golpe, não soma no d20. Classe CSS própria
// (".ocasional-dificuldade-check") pra não colidir com o par acima
// quando os dois grupos aparecem juntos na mesma tela.
// ---------------------------------------------------------------------
export function htmlCheckboxesOcasionaisDificuldade(ocasionais) {
    if (!ocasionais.length) return "";
    return `
        <div class="pericia-ocasionais" style="margin-top:10px;">
            ${ocasionais.map((o, idx) => `
                <label class="checkbox-inline" style="margin-top:4px;">
                    <input type="checkbox" class="ocasional-dificuldade-check" data-idx="${idx}" ${o.ativo ? "checked" : ""}>
                    ${escapeHtml(o.origem)} (dificuldade ${o.valor >= 0 ? "-" : "+"}${Math.abs(o.valor)})
                </label>
            `).join("")}
        </div>
    `;
}

export function lerDeltaOcasionaisDificuldade(container, ocasionais) {
    let delta = 0;
    if (!container) return delta;
    container.querySelectorAll(".ocasional-dificuldade-check").forEach(chk => {
        const o = ocasionais[Number(chk.dataset.idx)];
        if (!o) return;
        if (chk.checked !== o.ativo) {
            delta += (chk.checked ? o.valor : -o.valor);
            alternarModificadorOcasional(o, chk.checked);
        }
    });
    return delta + deltaConcentrado(container);
}

// Junta os dois alvos possíveis de "Dificuldade: Acertar" (geral +
// específico da perícia do golpe) numa lista só — mesma combinação
// montada em abrirModalSelecionarAlvo, reaproveitada aqui pelos fluxos
// que NÃO passam por aquele modal (Contra-ataque do Aparar, Disparar e
// Avançar do CQC nível 4 — ver mais abaixo).
export function ocasionaisDificuldadeAcertarDoGolpe(nomePericia) {
    return [
        ...modificadoresOcasionaisDoAlvo(estado.fichaAtual, "dificuldade:acertar"),
        ...modificadoresOcasionaisDoAlvo(estado.fichaAtual, `dificuldade:acertar:pericia:${nomePericia}`)
    ];
}

// Anexa os checkboxes de Ocasião Especial da perícia usada numa manobra
// de combate (Agarrar, Desarmar, Derrubar, Delimitar, Retomar,
// Imobilizar, Imobilizar Jiu Jitsu) dentro de el.alvoCampoExtra — SOMA
// ao conteúdo que a manobra já monte ali (ex.: o checkbox de CQC nível
// 2 em Derrubar), nunca sobrescreve. Devolve a lista de ocasionais
// (pode vir vazia) pra guardar no contexto da manobra e reaproveitar
// depois, em alvoConfirmar, na hora de ler o delta.
export function anexarDificuldadeNoCampoExtra(nomePericia) {
    const ocasionais = ocasionaisDificuldadeAcertarDoGolpe(nomePericia);
    if (ocasionais.length) {
        el.alvoCampoExtra.style.display = "block";
        el.alvoCampoExtra.innerHTML += htmlCheckboxesOcasionaisDificuldade(ocasionais);
    }
    return ocasionais;
}

export function anexarOcasionaisNoCampoExtra(nomePericia) {
    const ocasionais = modificadoresOcasionaisDaPericia(estado.fichaAtual, nomePericia);
    const concentradoHtml = htmlCheckboxConcentrado(nomePericia);
    if (ocasionais.length || concentradoHtml) {
        el.alvoCampoExtra.style.display = "block";
        el.alvoCampoExtra.innerHTML += htmlCheckboxesOcasionais(ocasionais, nomePericia) + concentradoHtml;
    }
    return ocasionais;
}

// "Usar" um item/arma do inventário: rola d20 + o total da perícia
// vinculada a ele (nível + modificadores estruturados que apontam pra
// essa perícia). Regra global: por ser um teste de perícia, se o
// personagem estiver no nível 0 naquela perícia (ou nem tiver o
// registro dela), o modificador aplicado é -1, não o total calculado.
// Rola de fato a perícia vinculada ao uso de um item — extraído de
// rolarUsoItem pra poder ser chamado tanto direto (item com periciaUso
// fixo) quanto depois de escolher qual perícia usar (Kit de Ferramentas
// de Criação geral — ver abrirModalEscolherPericiaItem).
//
// Se a perícia usada tem algum modificador de Ocasião Especial (ver
// bloco acima), abre um passo extra de confirmação com os checkboxes
// antes de rolar — item comum sem nenhuma especialização vinculada
// continua rolando direto, sem esse passo a mais no meio.
// Teto de rolagem de um item (ver tagPermiteLimiteRolagemPorNivel em
// dados-manual.js e checkbox "Limitar rolagem" no modal): devolve o
// nivelTag do item quando o checkbox está marcado e o item tem nível
// válido, ou null (sem teto) caso contrário — repassado como
// `limiteNivel` pra modificadorDePericiaComPenalidade/calcularTotalPericia.
export function limiteRolagemDoItem(it) {
    if (!it || !it.limitarRolagemPorNivel) return null;
    const nivel = Number(it.nivelTag);
    return nivel > 0 ? nivel : null;
}

// Mesma ideia de limiteRolagemDoItem acima, só que pra rolagem de
// CRIAR uma receita (aba Receitas) — que rola por perícia, não por um
// item específico escolhido na hora (diferente do "Usar" de inventário,
// que já sabe qual item está sendo usado). Aqui é preciso primeiro
// descobrir qual(is) Ferramenta de Criação da ficha serve(m) pra essa
// perícia:
// - Química -> tag "ferramenta_criacao_quimica"
// - Biomecânica -> tag "ferramenta_criacao_biomecanica"
// - qualquer uma de PERICIAS_FERRAMENTA_CRIACAO (Mecânica Automotiva,
//   Armeiro, Ofícios Utilitários, Explosivos, Eletrônica) -> tag
//   "ferramenta_criacao" (kit geral, serve pras 5 de uma vez)
// Critério (sem adicionar um seletor de ferramenta na UI): se o
// personagem não tem nenhuma ferramenta daquele tipo, ou tem pelo
// menos uma SEM "Limitar rolagem" marcado, a rolagem fica sem teto —
// presume-se que ele usaria essa ferramenta livre. Só capa quando
// TODAS as ferramentas daquele tipo estão marcadas, usando a de maior
// nível entre elas (a melhor que ele tem).
export function limiteRolagemCriacaoParaPericia(nomePericia) {
    let tagAlvo;
    if (nomePericia === "Química") tagAlvo = "ferramenta_criacao_quimica";
    else if (nomePericia === "Biomecânica") tagAlvo = "ferramenta_criacao_biomecanica";
    else if (PERICIAS_FERRAMENTA_CRIACAO.includes(nomePericia)) tagAlvo = "ferramenta_criacao";
    else return null;

    const itensFerramenta = Object.values(estado.fichaAtual.inventario || {}).filter(it => it && it.tag === tagAlvo);
    if (!itensFerramenta.length) return null;
    if (itensFerramenta.some(it => !it.limitarRolagemPorNivel)) return null;
    const niveis = itensFerramenta.map(it => Number(it.nivelTag) || 0).filter(n => n > 0);
    return niveis.length ? Math.max(...niveis) : null;
}

// Item usado direto "Em casa" (kit de bancada, notebook etc. — ver
// itemPodeUsarEmCasa em inventario.js) ganha esse sufixo no nome que
// vai pro Log de Dados, pra ficar claro de onde a ferramenta veio sem
// precisar abrir a ficha e conferir.
function rotuloUsoItem(it) {
    return itemPodeUsarEmCasa(it) ? `${it.nome} (em casa)` : it.nome;
}

export async function rolarComPericiaDoItem(it, nomePericia, modificadoresPlanos) {
    const ocasionais = modificadoresOcasionaisDaPericia(estado.fichaAtual, nomePericia);
    const concentradoHtml = htmlCheckboxConcentrado(nomePericia);
    if (!ocasionais.length && !concentradoHtml) {
        const modificadorFinal = modificadorDePericiaComPenalidade(nomePericia, estado.fichaAtual.dados, estado.fichaAtual.pericias, modificadoresPlanos, penalidadeTestesAtual(), limiteRolagemDoItem(it));
        await rolarERegistrar(`${rotuloUsoItem(it)} (${nomePericia})`, modificadorFinal, nomePericia === "CQC");
        return;
    }
    abrirModalConfirmarOcasionaisUso(it, nomePericia, modificadoresPlanos, ocasionais);
}

function abrirModalConfirmarOcasionaisUso(it, nomePericia, modificadoresPlanos, ocasionais) {
    const concentradoHtml = htmlCheckboxConcentrado(nomePericia);
    let modal = document.getElementById("modal-ocasionais-uso-item");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "modal-ocasionais-uso-item";
        modal.className = "panel combate-painel-jogador";
        document.body.appendChild(modal);
    }
    modal.innerHTML = `
        <div class="combate-painel-topo">
            <span class="eyebrow">Usar ${escapeHtml(it.nome)}</span>
            <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
        </div>
        <h4>${escapeHtml(nomePericia)}</h4>
        <p class="hint">Marque as condições que se aplicam a este uso antes de rolar.</p>
        <div id="ocasionais-uso-item-lista">${htmlCheckboxesOcasionais(ocasionais, nomePericia)}${concentradoHtml}</div>
        <div class="modal-btns">
            <button type="button" class="btn-lime" id="btn-confirmar-ocasionais-uso">Rolar ${escapeHtml(nomePericia)}</button>
        </div>
    `;
    modal.querySelector(".combate-fechar").addEventListener("click", () => modal.remove());
    modal.querySelector("#btn-confirmar-ocasionais-uso").addEventListener("click", async () => {
        const delta = lerDeltaOcasionais(modal.querySelector("#ocasionais-uso-item-lista"), ocasionais);
        modal.remove();
        const modificadorFinal = modificadorDePericiaComPenalidade(nomePericia, estado.fichaAtual.dados, estado.fichaAtual.pericias, modificadoresPlanos, penalidadeTestesAtual(), limiteRolagemDoItem(it)) + delta;
        await rolarERegistrar(`${rotuloUsoItem(it)} (${nomePericia})`, modificadorFinal, nomePericia === "CQC");
    });
    document.body.appendChild(modal);
}

// ---------------------------------------------------------------------
// Helper "base": abre o modal de checkboxes de Ocasião Especial e resolve
// com o delta escolhido (0 se não tiver ocasional nenhum ou se o jogador
// fechar sem confirmar — quem chama decide se cancela ou rola com delta
// 0 nesse caso). Reaproveitado por rolarComPossibilidadeDeOcasionais
// (rolagem simples) e por qualquer rolagem com lógica própria depois do
// resultado (ex.: executarManobraEsquivar, que ainda guarda uma esquiva
// extra) que não pode simplesmente delegar tudo pra rolarERegistrar.
// ---------------------------------------------------------------------
export function abrirModalDeltaOcasionais(nomeAlvo, ocasionais, nomePericia = null) {
    const concentradoHtml = nomePericia ? htmlCheckboxConcentrado(nomePericia) : "";
    if (!ocasionais.length && !concentradoHtml) return Promise.resolve({ confirmado: true, delta: 0 });
    return new Promise((resolve) => {
        let modal = document.getElementById("modal-ocasionais-rolagem");
        if (!modal) {
            modal = document.createElement("div");
            modal.id = "modal-ocasionais-rolagem";
            modal.className = "panel combate-painel-jogador";
            document.body.appendChild(modal);
        }
        modal.innerHTML = `
            <div class="combate-painel-topo">
                <span class="eyebrow">${escapeHtml(nomeAlvo)}</span>
                <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
            </div>
            <p class="hint">Marque as condições que se aplicam a esta rolagem antes de rolar.</p>
            <div id="ocasionais-rolagem-lista">${htmlCheckboxesOcasionais(ocasionais, nomeAlvo)}${concentradoHtml}</div>
            <div class="modal-btns">
                <button type="button" class="btn-lime" id="btn-confirmar-ocasionais-rolagem">Rolar ${escapeHtml(nomeAlvo)}</button>
            </div>
        `;
        const fechar = () => { modal.remove(); resolve({ confirmado: false, delta: 0 }); };
        modal.querySelector(".combate-fechar").addEventListener("click", fechar);
        modal.querySelector("#btn-confirmar-ocasionais-rolagem").addEventListener("click", () => {
            const delta = lerDeltaOcasionais(modal.querySelector("#ocasionais-rolagem-lista"), ocasionais);
            modal.remove();
            resolve({ confirmado: true, delta });
        });
        document.body.appendChild(modal);
    });
}

// ---------------------------------------------------------------------
// Mesma ideia de abrirModalDeltaOcasionais acima, só que pro par de
// alvos "dificuldade:acertar" (geral + por perícia — ver
// ocasionaisDificuldadeAcertarDoGolpe) em vez de rolagem: usado pelo
// Contra-ataque do Aparar, que dispara o golpe sozinho (sem passar pelo
// modal de seleção de alvo de abrirModalSelecionarAlvo) mas ainda
// precisa oferecer o checkbox quando o jogador tiver algum modificador
// desses cadastrado como Ocasião Especial. Sem nenhum ocasional pro
// alvo, resolve direto (Promise já resolvida), sem abrir modal nenhum —
// não muda o comportamento de sempre pra quem não usa essa mecânica.
//
// Atenção (limite conhecido): o Contra-ataque já foi CONSUMIDO (ver
// consumirContraAtaquePendente, chamado antes desta função) no momento
// em que este modal abre — cancelar aqui (botão × ou clique fora) perde
// o uso do contra-ataque mesmo assim, igual perderia se o jogador
// simplesmente decidisse não atacar depois de já ter sido avisado que
// tinha um contra-ataque pendente. Fora isso (jogador realmente sem
// nenhum ocasional cadastrado, o caso mais comum), nada muda: resolve
// instantâneo, sem essa tela a mais no meio.
// ---------------------------------------------------------------------
export function abrirModalDeltaOcasionaisDificuldade(nomeAlvo, ocasionais, nomePericia = null) {
    const concentradoHtml = nomePericia ? htmlCheckboxConcentrado(nomePericia) : "";
    if (!ocasionais.length && !concentradoHtml) return Promise.resolve({ confirmado: true, delta: 0 });
    return new Promise((resolve) => {
        let modal = document.getElementById("modal-ocasionais-dificuldade");
        if (!modal) {
            modal = document.createElement("div");
            modal.id = "modal-ocasionais-dificuldade";
            modal.className = "panel combate-painel-jogador";
            document.body.appendChild(modal);
        }
        modal.innerHTML = `
            <div class="combate-painel-topo">
                <span class="eyebrow">${escapeHtml(nomeAlvo)}</span>
                <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
            </div>
            <p class="hint">Marque as condições que se aplicam a este golpe antes de confirmar.</p>
            <div id="ocasionais-dificuldade-lista">${htmlCheckboxesOcasionaisDificuldade(ocasionais)}${concentradoHtml}</div>
            <div class="modal-btns">
                <button type="button" class="btn-lime" id="btn-confirmar-ocasionais-dificuldade">Confirmar ataque</button>
            </div>
        `;
        const fechar = () => { modal.remove(); resolve({ confirmado: false, delta: 0 }); };
        modal.querySelector(".combate-fechar").addEventListener("click", fechar);
        modal.querySelector("#btn-confirmar-ocasionais-dificuldade").addEventListener("click", () => {
            const delta = lerDeltaOcasionaisDificuldade(modal.querySelector("#ocasionais-dificuldade-lista"), ocasionais);
            modal.remove();
            resolve({ confirmado: true, delta });
        });
        document.body.appendChild(modal);
    });
}

// ---------------------------------------------------------------------
// Versão "genérica" do passo de confirmação acima (abrirModalConfirmarOcasionaisUso
// é só pro uso de item) — reaproveitada por QUALQUER rolagem solta de
// perícia ou atributo (primário/secundário) feita fora do fluxo de item:
// botão "🎲" da lista de Perícias e dos cards de Atributos. Se o alvo
// rolado (`pericia:X`, `atributo:X`, `secundario:X`...) tiver algum
// modificador de Ocasião Especial cadastrado (especialização/vantagem
// que aumenta ou diminui a dificuldade/modificador só numa situação
// pontual), abre o mesmo modal de "aperte pra rolar" com os checkboxes
// antes de rolar de fato — sem nenhum ocasional pro alvo, rola direto,
// sem esse passo a mais no meio (comportamento antigo preservado).
// `modificadorBase` já deve vir pronto do jeito que já era calculado
// antes (inclui os modificadores permanentes e os ocasionais que já
// estejam ligados) — o delta aqui cobre só o que mudar de estado nesta
// tela antes de confirmar, igual lerDeltaOcasionais já faz pro uso de item.
// ---------------------------------------------------------------------
export async function rolarComPossibilidadeDeOcasionais(nomeAlvo, alvoModificador, modificadorBase, ehCQC = false, dificuldade = null) {
    const ocasionais = modificadoresOcasionaisDoAlvo(estado.fichaAtual, alvoModificador);
    const nomePericia = String(alvoModificador || "").startsWith("pericia:") ? String(alvoModificador).slice(7) : null;
    const { confirmado, delta } = await abrirModalDeltaOcasionais(nomeAlvo, ocasionais, nomePericia);
    if (!confirmado) return undefined;
    return rolarERegistrar(nomeAlvo, modificadorBase + delta, ehCQC, dificuldade);
}

export async function rolarUsoItem(it, modificadoresPlanos) {
    // Kit de Ferramentas de Criação (geral — manual pg. 71): o mesmo kit
    // serve pra Explosivos, Mecânica Automotiva, Armeiro, Ofícios
    // Utilitários e Eletrônica (ver ehFerramentaCriacaoGeral em
    // dados-manual.js) — por isso não fica travado numa perícia só na
    // criação do item; a escolha é feita aqui, na hora de usar.
    if (ehFerramentaCriacaoGeral(it.tag) && !it.periciaUso) {
        abrirModalEscolherPericiaItem(it, PERICIAS_FERRAMENTA_CRIACAO, modificadoresPlanos, "Kit de Ferramentas de Criação (geral) — serve pra Explosivos, Mecânica Automotiva, Armeiro, Ofícios Utilitários e Eletrônica. Escolha qual perícia rolar agora.");
        return;
    }
    // Eletrônico pode ficar vinculado a mais de uma perícia ao mesmo
    // tempo (Hacking e Programação — ver ehTagMultiPericia em
    // dados-manual.js). Com as duas marcadas, pergunta qual rolar agora,
    // igual ao Kit de Ferramentas de Criação geral acima.
    const periciasItem = periciaUsoComoArray(it.periciaUso);
    if (periciasItem.length > 1) {
        abrirModalEscolherPericiaItem(it, periciasItem, modificadoresPlanos, "Este item está vinculado a mais de uma perícia. Escolha qual rolar agora.");
        return;
    }
    const nomePericia = periciasItem[0];
    if (!nomePericia) { toast("Este item não tem perícia vinculada.", "erro"); return; }
    await rolarComPericiaDoItem(it, nomePericia, modificadoresPlanos);
}

// Escolha de qual perícia rolar quando um item serve pra mais de uma
// ao mesmo tempo — usado tanto pelo Kit de Ferramentas de Criação
// (geral) quanto por itens Eletrônico com Hacking + Programação
// vinculados (ver rolarUsoItem acima).
function abrirModalEscolherPericiaItem(it, opcoes, modificadoresPlanos, textoAjuda) {
    let modal = document.getElementById("modal-escolher-pericia-kit");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "modal-escolher-pericia-kit";
        modal.className = "panel combate-painel-jogador";
        document.body.appendChild(modal);
    }
    modal.innerHTML = `
        <div class="combate-painel-topo">
            <span class="eyebrow">Usar ${escapeHtml(it.nome)}</span>
            <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
        </div>
        <h4>Escolha a perícia</h4>
        <p class="hint">${escapeHtml(textoAjuda)}</p>
        <div class="combate-lista" id="kit-pericia-opcoes"></div>
    `;
    const opcoesDiv = modal.querySelector("#kit-pericia-opcoes");
    opcoes.forEach(nome => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn-lime";
        btn.style.width = "100%";
        btn.style.marginBottom = "6px";
        btn.innerText = nome;
        btn.addEventListener("click", async () => {
            modal.remove();
            await rolarComPericiaDoItem(it, nome, modificadoresPlanos);
        });
        opcoesDiv.appendChild(btn);
    });
    modal.querySelector(".combate-fechar").addEventListener("click", () => modal.remove());
}
