// CHUVA DE NEON — assistente-criacao (recortado do antigo ficha.js)
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, update } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { ATRIBUTOS_PRIMARIOS } from "./regras-atributos.js?v=20270101-concentracao1";
import { calcularDerivados } from "./regras-modificadores.js?v=20270101-concentracao1";
import { PERICIAS_MANUAL, atendeRequisitoPericia } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { funcaoDe, calcularPontosAtributoTotais, aplicarAtributosFixosFuncao, aplicarItemPericiaInicialFuncao, opcoesPericiaFuncao, pontosFuncaoDe, LIMITES_CRIACAO, pontosBonusPorDesvantagens, MAX_DESVANTAGENS, listaFuncoes } from "./criacao.js?v=20270101-concentracao1";
import { el, toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { caminhoBase, pausarSync, retornarSync } from "./sincronizacao.js?v=20270101-concentracao1";
import { modificadoresAtuais, renderizarTudo, escapeHtml } from "./tela-geral.js?v=20270101-concentracao1";
import { gerarIdLocal } from "../inventario/janela-salvar.js?v=20270101-concentracao1";
import { renderizarVinculosConcentracao, pontosConcentracaoPendentes } from "../pericias/concentracao.js?v=20270101-concentracao1";


// montarGerenciadorCombate foi movida pra abas/combate.js no Passo
// 23 do plano de modularização (junto com renderizarAlertaIniciativaCombate
// e montarPainelIniciativaJogador, ver comentários acima). Ver
// docs/estado-compartilhado.md e plano-modularizacao-ficha-js.txt.

// GERENCIADOR DE CENÁRIO (Mestre) — montarGerenciadorCenario,
// montarDetalheCenario, montarSecaoPerseguicaoCenario,
// montarFormularioIniciarPerseguicao e montarFormularioVeiculoCenario
// foram movidos pra abas/cenario.js no Passo 21 do plano de
// modularização (junto com o estado de módulo
// cenarioAbertoIdNoGerenciador). Ver docs/estado-compartilhado.md e
// plano-modularizacao-ficha-js.txt.

// =====================================================================
// CRIAÇÃO DE PERSONAGEM (wizard obrigatório)
// =====================================================================

export function verificarCriacaoPendente() {
    if (estado.isMestre) { el.avisoCriacaoPendente.style.display = "none"; return; }
    if (estado.fichaAtual.criacao.concluida || estado.fichaAtual.dados.criacaoConcluida) {
        el.avisoCriacaoPendente.style.display = "none";
        return;
    }
    el.avisoCriacaoPendente.style.display = "flex";
}

document.getElementById("btn-continuar-criacao").addEventListener("click", abrirWizardCriacao);

// Fecha o wizard sem perder progresso (tudo já foi salvo incrementalmente
// a cada "Avançar"/mudança de bônus). O aviso "Continuar Criação" na tela
// principal continua visível pra reabrir de onde parou. Isso corrige o
// bug de não conseguir cadastrar Desvantagem durante a criação: o modal
// cobria a tela inteira e não tinha nenhuma forma de saída além de
// terminar todo o wizard, então a aba "Vantagens / Desvantagens" (onde
// se cadastra a Desvantagem) ficava inacessível.
document.getElementById("btn-fechar-criacao-temporariamente").addEventListener("click", () => {
    el.modalCriacao.classList.remove("active");
    verificarCriacaoPendente();
});

function abrirWizardCriacao() {
    el.modalCriacao.classList.add("active");
    renderEtapaCriacao();
}

async function salvarEstadoCriacao() {
    pausarSync();
    try {
        await update(ref(db, `${caminhoBase()}/criacao`), estado.fichaAtual.criacao);
    } finally {
        retornarSync();
    }
}

// Salva dados + perícias + criação em um único update atômico, disparando
// o listener do Firebase apenas uma vez (com o estado final completo).
// Usar sempre que o wizard precisar persistir múltiplos campos de uma vez.
async function salvarWizardStep() {
    pausarSync();
    try {
        await update(ref(db, `${caminhoBase()}`), {
            dados: estado.fichaAtual.dados,
            pericias: estado.fichaAtual.pericias,
            criacao: estado.fichaAtual.criacao
        });
    } finally {
        retornarSync();
    }
}

export function renderEtapaCriacao() {
    el.criacaoCorpo.innerHTML = "";
    el.criacaoBotoes.innerHTML = "";

    const c = estado.fichaAtual.criacao;
    if (c.etapa === 1) renderEtapaFuncao();
    else if (c.etapa === 2) renderEtapaAtributos();
    else if (c.etapa === 3) renderEtapaPericiasLivres();
    else if (c.etapa === 4) renderEtapaPericiasFuncao();
    else if (c.etapa === 5) renderEtapaDesvantagensBonus();
    else if (c.etapa === 6) renderEtapaRevisao();
}

function botaoCriacao(texto, classe, onClick, desabilitado) {
    const btn = document.createElement("button");
    btn.className = classe; btn.type = "button"; btn.innerText = texto;
    btn.disabled = !!desabilitado;
    btn.addEventListener("click", onClick);
    el.criacaoBotoes.appendChild(btn);
    return btn;
}

// ---- Etapa 1: Função ----
function renderEtapaFuncao() {
    const c = estado.fichaAtual.criacao;
    el.criacaoCorpo.innerHTML = `<div class="criacao-etapa-label">Etapa 1 de 6 — Função</div>`;
    const grid = document.createElement("div");
    grid.className = "funcao-grid";
    listaFuncoes().forEach(f => {
        const card = document.createElement("div");
        card.className = "funcao-card" + (c.funcaoEscolhida === f.key ? " selecionada" : "");
        card.innerHTML = `<span class="funcao-nome">${f.label}</span><span class="funcao-desc">${f.descricao}</span><span class="funcao-desc">Item inicial: ${f.itemInicial}</span>`;
        card.addEventListener("click", () => { c.funcaoEscolhida = f.key; renderEtapaCriacao(); });
        grid.appendChild(card);
    });
    el.criacaoCorpo.appendChild(grid);

    const f = funcaoDe(c.funcaoEscolhida);
    if (f && f.atributosEscolha) {
        const wrap = document.createElement("div");
        wrap.className = "modal-field";
        wrap.innerHTML = `<label>Escolha o atributo extra (${f.atributosEscolha.grupo.map(a => a === "carisma" ? "Carisma" : "Manipulação").join(" ou ")})</label>`;
        const select = document.createElement("select");
        select.innerHTML = '<option value="">-- escolha --</option>' + f.atributosEscolha.grupo.map(a => `<option value="${a}">${a === "carisma" ? "Carisma" : "Manipulação"}</option>`).join("");
        select.value = c.escolhaAtributoFuncao || "";
        select.addEventListener("change", () => { c.escolhaAtributoFuncao = select.value; });
        wrap.appendChild(select);
        el.criacaoCorpo.appendChild(wrap);
    }

    const podeAvancar = !!c.funcaoEscolhida && (!f || !f.atributosEscolha || !!c.escolhaAtributoFuncao);
    botaoCriacao("Avançar →", "btn-lime", async () => {
        const totalAtributosJaDistribuidos = ATRIBUTOS_PRIMARIOS.reduce((acc, a) => acc + (estado.fichaAtual.dados[a.key] || 0), 0);
        if (c.etapa1JaConfirmadaAntes && totalAtributosJaDistribuidos > 0) {
            if (!confirm("Trocar a função agora reinicia a distribuição de atributos e perícias já feita. Continuar?")) return;
        }
        c.etapa1JaConfirmadaAntes = true;
        aplicarAtributosFixosFuncao(estado.fichaAtual, c.funcaoEscolhida, c.escolhaAtributoFuncao);
        aplicarItemPericiaInicialFuncao(estado.fichaAtual, c.funcaoEscolhida);
        c.pontosAtributosRestantes = calcularPontosAtributoTotais(c.funcaoEscolhida);
        c.pontosFuncaoRestantes = pontosFuncaoDe(c.funcaoEscolhida);
        c.etapa = 2;
        await salvarWizardStep();
        renderEtapaCriacao();
    }, !podeAvancar);
}

// ---- Etapa 2: Atributos livres ----
function renderEtapaAtributos() {
    const c = estado.fichaAtual.criacao;
    el.criacaoCorpo.innerHTML = `<div class="criacao-etapa-label">Etapa 2 de 6 — Atributos</div>`;
    const banner = document.createElement("div");
    banner.className = "pontos-restantes-banner";
    banner.innerHTML = `<span>Pontos de atributo restantes</span><strong>${c.pontosAtributosRestantes}</strong>`;
    el.criacaoCorpo.appendChild(banner);

    const grid = document.createElement("div");
    grid.className = "distribuicao-grid";
    ATRIBUTOS_PRIMARIOS.forEach(attr => {
        const linha = document.createElement("div");
        linha.className = "distribuicao-linha";
        const valorAtual = estado.fichaAtual.dados[attr.key] || 0;
        linha.innerHTML = `
            <span>${attr.label}</span>
            <div class="stepper">
                <button type="button" class="btn-ghost btn-menos">−</button>
                <span class="stepper-valor">${valorAtual}</span>
                <button type="button" class="btn-ghost btn-mais">+</button>
            </div>
        `;
        linha.querySelector(".btn-menos").addEventListener("click", () => {
            if (estado.fichaAtual.dados[attr.key] > 0) {
                estado.fichaAtual.dados[attr.key]--;
                c.pontosAtributosRestantes++;
                renderEtapaCriacao();
            }
        });
        linha.querySelector(".btn-mais").addEventListener("click", () => {
            if (c.pontosAtributosRestantes > 0 && estado.fichaAtual.dados[attr.key] < LIMITES_CRIACAO.maxAtributo) {
                estado.fichaAtual.dados[attr.key]++;
                c.pontosAtributosRestantes--;
                renderEtapaCriacao();
            }
        });
        grid.appendChild(linha);
    });
    el.criacaoCorpo.appendChild(grid);
    const hint = document.createElement("p");
    hint.className = "hint";
    hint.innerText = `Limite por atributo na criação: ${LIMITES_CRIACAO.maxAtributo}.`;
    el.criacaoCorpo.appendChild(hint);

    botaoCriacao("← Voltar", "btn-ghost", () => { c.etapa = 1; salvarEstadoCriacao(); renderEtapaCriacao(); });
    botaoCriacao("Avançar →", "btn-lime", async () => {
        c.etapa = 3;
        await salvarWizardStep();
        renderEtapaCriacao();
    }, c.pontosAtributosRestantes > 0);
}

// ---- Etapa 3: Perícias livres (5 pontos) ----
function renderEtapaPericiasLivres() {
    const c = estado.fichaAtual.criacao;
    el.criacaoCorpo.innerHTML = `<div class="criacao-etapa-label">Etapa 3 de 6 — Perícias livres</div>`;
    const banner = document.createElement("div");
    banner.className = "pontos-restantes-banner";
    banner.innerHTML = `<span>Pontos de perícia restantes</span><strong>${c.pontosPericiasRestantes}</strong>`;
    el.criacaoCorpo.appendChild(banner);
    montarSeletorPericiasGenerico(c, "pontosPericiasRestantes", null);

    botaoCriacao("← Voltar", "btn-ghost", () => { c.etapa = 2; salvarEstadoCriacao(); renderEtapaCriacao(); });
    botaoCriacao("Avançar →", "btn-lime", async () => {
        c.etapa = 4;
        await salvarWizardStep();
        renderEtapaCriacao();
    }, c.pontosPericiasRestantes > 0);
}

// ---- Etapa 4: Perícias exclusivas da função ----
function renderEtapaPericiasFuncao() {
    const c = estado.fichaAtual.criacao;
    const f = funcaoDe(c.funcaoEscolhida);
    el.criacaoCorpo.innerHTML = `<div class="criacao-etapa-label">Etapa 4 de 6 — Perícias da função (${f ? f.label : ""})</div>`;

    if (!f || !f.periciasEscolha || c.pontosFuncaoRestantes === 0) {
        el.criacaoCorpo.innerHTML += `<p class="hint">Sua função não tem pontos extras de perícia pra distribuir aqui.</p>`;
        botaoCriacao("← Voltar", "btn-ghost", () => { c.etapa = 3; salvarEstadoCriacao(); renderEtapaCriacao(); });
        botaoCriacao("Avançar →", "btn-lime", async () => { c.etapa = 5; await salvarEstadoCriacao(); renderEtapaCriacao(); });
        return;
    }

    const banner = document.createElement("div");
    banner.className = "pontos-restantes-banner";
    banner.innerHTML = `<span>Pontos exclusivos de função restantes</span><strong>${c.pontosFuncaoRestantes}</strong>`;
    el.criacaoCorpo.appendChild(banner);

    const opcoes = opcoesPericiaFuncao(c.funcaoEscolhida);
    montarSeletorPericiasGenerico(c, "pontosFuncaoRestantes", opcoes.map(o => o.nome));

    botaoCriacao("← Voltar", "btn-ghost", () => { c.etapa = 3; salvarEstadoCriacao(); renderEtapaCriacao(); });
    botaoCriacao("Avançar →", "btn-lime", async () => {
        c.etapa = 5;
        await salvarWizardStep();
        renderEtapaCriacao();
    }, c.pontosFuncaoRestantes > 0);
}

// Monta um seletor de perícias com stepper, gastando de `campoPontos` em
// `c[campoPontos]`. Se `restricaoNomes` for um array, só essas perícias
// aparecem (pontos exclusivos de função); se null, mostra a lista toda.
// `onMudou`, se fornecido, é chamado após cada alteração em vez do
// comportamento padrão (re-renderizar a etapa atual do wizard) — usado
// pelo distribuidor de pontos bônus, que tem sua própria função de render.
function montarSeletorPericiasGenerico(c, campoPontos, restricaoNomes, onMudou, limitePericia, destinoContainer) {
    const rerender = onMudou || (() => renderEtapaCriacao());
    const limite = limitePericia || LIMITES_CRIACAO.maxPericia;
    const destino = destinoContainer || el.criacaoCorpo;
    const todasPericias = restricaoNomes
        ? PERICIAS_MANUAL.filter(p => restricaoNomes.includes(p.nome))
        : PERICIAS_MANUAL;

    const grid = document.createElement("div");
    grid.className = "distribuicao-grid";

    todasPericias.forEach(p => {
        const existente = Object.entries(estado.fichaAtual.pericias).find(([, pr]) => pr.nome === p.nome);
        const nivelAtual = existente ? existente[1].nivel : 0;
        // Requisito de acesso (ex.: Força Bruta exige Força 9 e Briga de
        // Rua/Contundentes 5 — manual pg. 22): só entra em jogo pra quem
        // ainda não tem a perícia (nível 0). Quem já tem nível ≥ 1 nunca
        // é bloqueado por isso.
        const requisito = (nivelAtual === 0 && !(estado.isMestre && estado.godmodeAtivo))
            ? atendeRequisitoPericia(p.nome, estado.fichaAtual.dados, estado.fichaAtual.pericias)
            : { ok: true };
        const linha = document.createElement("div");
        linha.className = "distribuicao-linha";
        linha.innerHTML = `
            <span>${p.nome}</span>
            <div class="stepper">
                <button type="button" class="btn-ghost btn-menos">−</button>
                <span class="stepper-valor">${nivelAtual}</span>
                <button type="button" class="btn-ghost btn-mais"${requisito.ok ? "" : " disabled"} title="${requisito.ok ? "" : escapeHtml(requisito.motivo)}">+</button>
            </div>
        `;
        linha.querySelector(".btn-menos").addEventListener("click", () => {
            // Sempre lê/escreve em estado.fichaAtual.criacao "ao vivo" (nunca no `c`
            // capturado no momento da renderização): como cada snapshot novo
            // do Firebase substitui estado.fichaAtual inteiro por um objeto novo
            // (normalizarFicha), um `c` antigo guardado no closure do botão
            // fica "órfão" — mexer nele não afeta mais a ficha real, e o
            // gasto some silenciosamente ao salvar. Isso é o que causava o
            // desincronismo dos pontos bônus ao trocar de aba.
            const criacaoAtual = estado.fichaAtual.criacao;
            if (nivelAtual > 0 && existente) {
                estado.fichaAtual.pericias[existente[0]].nivel--;
                if (estado.fichaAtual.pericias[existente[0]].nivel === 0) delete estado.fichaAtual.pericias[existente[0]];
                criacaoAtual[campoPontos]++;
                rerender();
            }
        });
        linha.querySelector(".btn-mais").addEventListener("click", () => {
            const criacaoAtual = estado.fichaAtual.criacao;
            if (criacaoAtual[campoPontos] <= 0) return;
            if (nivelAtual >= limite) return;
            if (!requisito.ok) { toast(requisito.motivo, "erro"); return; }
            if (existente) {
                estado.fichaAtual.pericias[existente[0]].nivel++;
            } else {
                const id = gerarIdLocal();
                estado.fichaAtual.pericias[id] = { nome: p.nome, nivel: 1, descricao: "", modificadores: [], especializacoes: [], legado: false };
            }
            criacaoAtual[campoPontos]--;
            rerender();
        });
        grid.appendChild(linha);
    });
    destino.appendChild(grid);
    renderizarVinculosConcentracao(destino);
    const hint = document.createElement("p");
    hint.className = "hint";
    hint.innerText = `Limite por perícia aqui: ${limite}.`;
    destino.appendChild(hint);
}

// ---- Etapa 5: Desvantagens + pontos bônus ----
function renderEtapaDesvantagensBonus() {
    const c = estado.fichaAtual.criacao;
    el.criacaoCorpo.innerHTML = `<div class="criacao-etapa-label">Etapa 5 de 6 — Desvantagens e pontos bônus</div>`;
    el.criacaoCorpo.innerHTML += `<p class="hint">Cadastre suas desvantagens na aba "Vantagens / Desvantagens" antes de avançar (3 pontos bônus por desvantagem, no máximo ${MAX_DESVANTAGENS} desvantagens, até ${MAX_DESVANTAGENS * 3} pontos bônus no total). Use o botão "Fechar temporariamente ✕" no topo desta janela pra acessar aquela aba — seu progresso na criação fica salvo.</p>`;

    // O pool de pontos bônus é recalculado a partir do nº de desvantagens
    // cadastradas, mas o que já foi GASTO fica guardado e persistido em
    // criacao.bonusGasto — assim o saldo nunca se perde num refresh, e o
    // jogador pode gastar tanto agora quanto depois (fora do wizard).
    const bonusTotal = pontosBonusPorDesvantagens(estado.fichaAtual);
    const bonusJaGasto = c.bonusGasto || 0;
    c.pontosBonusDesvantagens = Math.max(0, bonusTotal - bonusJaGasto);

    const banner = document.createElement("div");
    banner.className = "pontos-restantes-banner";
    banner.innerHTML = `<span>Pontos bônus disponíveis (de desvantagens)</span><strong>${c.pontosBonusDesvantagens}</strong>`;
    el.criacaoCorpo.appendChild(banner);

    if (bonusTotal > 0) {
        montarDistribuidorBonus(c, () => { salvarEstadoCriacao(); renderEtapaCriacao(); });
        el.criacaoCorpo.innerHTML += `<p class="hint">Pontos bônus não gastos agora continuam disponíveis depois — dá pra gastar em Atributos ou Perícias a qualquer momento, mesmo fora da criação.</p>`;
    }

    botaoCriacao("← Voltar", "btn-ghost", () => { c.etapa = 4; salvarEstadoCriacao(); renderEtapaCriacao(); });
    botaoCriacao("Avançar →", "btn-lime", async () => {
        c.etapa = 6;
        await salvarWizardStep();
        renderEtapaCriacao();
    });
}

// Distribuidor de pontos bônus (atributo OU perícia), usado tanto no
// wizard (etapa 5) quanto na aba de Vantagens/Desvantagens fora da
// criação. `onMudou` é chamado depois de cada gasto/devolução, pra
// re-renderizar. `container`, se fornecido, é onde o distribuidor é
// desenhado (padrão: o corpo do wizard de criação).
export function montarDistribuidorBonus(c, onMudou, container) {
    const destino = container || el.criacaoCorpo;
    const wrap = document.createElement("div");
    wrap.className = "distribuicao-grid";

    ATRIBUTOS_PRIMARIOS.forEach(attr => {
        const linha = document.createElement("div");
        linha.className = "distribuicao-linha";
        const valorAtual = estado.fichaAtual.dados[attr.key] || 0;
        linha.innerHTML = `
            <span>${attr.label}</span>
            <div class="stepper">
                <button type="button" class="btn-ghost btn-menos">−</button>
                <span class="stepper-valor">${valorAtual}</span>
                <button type="button" class="btn-ghost btn-mais">+</button>
            </div>
        `;
        // Assim como no seletor de perícias, sempre lê/escreve em
        // estado.fichaAtual.criacao "ao vivo" — nunca no `c` capturado no momento
        // da renderização — pra não perder o gasto quando um snapshot novo
        // do Firebase chega enquanto o wizard está aberto (ex: o jogador
        // cadastrou a desvantagem em outra aba, como o hint desta etapa pede).
        linha.querySelector(".btn-menos").addEventListener("click", async () => {
            const criacaoAtual = estado.fichaAtual.criacao;
            const gastoNisso = (criacaoAtual.bonusGastoDetalhe && criacaoAtual.bonusGastoDetalhe[`attr:${attr.key}`]) || 0;
            if (valorAtual <= 0 || gastoNisso <= 0) return;
            estado.fichaAtual.dados[attr.key]--;
            criacaoAtual.bonusGasto = (criacaoAtual.bonusGasto || 0) - 1;
            criacaoAtual.pontosBonusDesvantagens = (criacaoAtual.pontosBonusDesvantagens || 0) + 1;
            if (!criacaoAtual.bonusGastoDetalhe) criacaoAtual.bonusGastoDetalhe = {};
            criacaoAtual.bonusGastoDetalhe[`attr:${attr.key}`] = gastoNisso - 1;
            // Grava dados + criacao num update atômico só (salvarWizardStep),
            // com o sync pausado do início ao fim. Antes eram duas escritas
            // separadas (update(dados) e depois salvarEstadoCriacao()), e o
            // listener em tempo real podia disparar entre as duas, recarregar
            // estado.fichaAtual.criacao com o bonusGasto ainda ANTIGO (o gasto não
            // tinha sido salvo ainda) e essa cópia velha acabava sendo o que
            // ia pro Firebase — desfazendo o débito silenciosamente e
            // deixando o jogador gastar o mesmo ponto bônus de novo.
            await salvarWizardStep();
            onMudou();
        });
        linha.querySelector(".btn-mais").addEventListener("click", async () => {
            const criacaoAtual = estado.fichaAtual.criacao;
            if (criacaoAtual.pontosBonusDesvantagens <= 0) return;
            if (valorAtual >= LIMITES_CRIACAO.maxAtributo) return;
            estado.fichaAtual.dados[attr.key]++;
            criacaoAtual.bonusGasto = (criacaoAtual.bonusGasto || 0) + 1;
            criacaoAtual.pontosBonusDesvantagens = (criacaoAtual.pontosBonusDesvantagens || 0) - 1;
            if (!criacaoAtual.bonusGastoDetalhe) criacaoAtual.bonusGastoDetalhe = {};
            criacaoAtual.bonusGastoDetalhe[`attr:${attr.key}`] = ((criacaoAtual.bonusGastoDetalhe[`attr:${attr.key}`]) || 0) + 1;
            await salvarWizardStep();
            onMudou();
        });
        wrap.appendChild(linha);
    });
    destino.appendChild(wrap);

    // Perícias — reaproveita o seletor genérico, mas descontando do pool
    // de bônus em vez do pool de criação normal. Limite por perícia na
    // criação é 3 (LIMITES_CRIACAO.maxPericia), igual ao resto do wizard —
    // não 5 (esse valor era o limite de NÍVEL geral pós-criação, não o
    // limite de criação, e tinha ficado grudado aqui por engano).
    const tituloPericias = document.createElement("p");
    tituloPericias.className = "hint";
    tituloPericias.innerText = "Ou gaste em perícias:";
    destino.appendChild(tituloPericias);

    montarSeletorPericiasGenerico(estado.fichaAtual.criacao, "pontosBonusDesvantagens", null, async () => {
        const criacaoAtual = estado.fichaAtual.criacao;
        criacaoAtual.bonusGasto = bonusTotalMenosRestante(criacaoAtual);
        // Mesmo problema do stepper de atributo acima: usar salvarWizardStep()
        // pra gravar pericias + dados + criacao numa escrita atômica só, em
        // vez de três updates separados. Com escritas separadas, o listener
        // em tempo real podia recarregar estado.fichaAtual.criacao (com o bonusGasto
        // ainda antigo) entre uma escrita e outra, e esse valor velho acabava
        // sendo persistido por cima do débito real — permitindo gastar o
        // mesmo ponto bônus repetidas vezes.
        await salvarWizardStep();
        onMudou();
    }, LIMITES_CRIACAO.maxPericia, destino);
}

function bonusTotalMenosRestante(c) {
    const bonusTotal = pontosBonusPorDesvantagens(estado.fichaAtual);
    return bonusTotal - c.pontosBonusDesvantagens;
}

// ---- Etapa 6: Revisão final ----
function renderEtapaRevisao() {
    const c = estado.fichaAtual.criacao;
    el.criacaoCorpo.innerHTML = `<div class="criacao-etapa-label">Etapa 6 de 6 — Revisão</div>`;
    const resumo = document.createElement("div");
    resumo.innerHTML = `
        <p class="hint">Função: <strong>${funcaoDe(c.funcaoEscolhida)?.label || "—"}</strong></p>
        <p class="hint">Atributos: ${ATRIBUTOS_PRIMARIOS.map(a => `${a.label} ${estado.fichaAtual.dados[a.key] || 0}`).join(" · ")}</p>
        <p class="hint">Perícias: ${Object.values(estado.fichaAtual.pericias).map(p => `${p.nome} ${p.nivel}`).join(" · ") || "nenhuma"}</p>
        <p class="hint">Confira tudo. Depois de confirmar, a edição de atributos e perícias fica travada até o próximo Level Up (o Treinamento aplica o ganho automaticamente, sem destravar a ficha).</p>
    `;
    el.criacaoCorpo.appendChild(resumo);

    botaoCriacao("← Voltar", "btn-ghost", () => { c.etapa = 5; salvarEstadoCriacao(); renderEtapaCriacao(); });
    botaoCriacao("Confirmar e começar a jogar", "btn-lime", async () => {
        const pendentesConcentracao = pontosConcentracaoPendentes();
        if (pendentesConcentracao.length) {
            toast(`Vincule todos os pontos de Concentração antes de concluir a criação. Pendentes: ${pendentesConcentracao.join(", ")}.`, "erro");
            return;
        }
        c.concluida = true;
        estado.fichaAtual.dados.criacaoConcluida = true;
        estado.fichaAtual.dados.funcao = c.funcaoEscolhida; // persiste a função nos dados da ficha
        // PV/Energia atual começam no máximo calculado.
        const modificadoresPlanos = modificadoresAtuais();
        const derivados = calcularDerivados(estado.fichaAtual.dados, modificadoresPlanos);
        estado.fichaAtual.dados.pvAtual = Math.round(derivados.recursos.pv.total);
        estado.fichaAtual.dados.energiaAtual = Math.round(derivados.recursos.energia.total);
        // Mesma classe de bug do distribuidor de bônus: usar salvarWizardStep()
        // pra gravar dados + pericias + criacao numa escrita atômica só, com o
        // sync pausado do início ao fim. Antes eram duas escritas separadas
        // (update(dados) e depois salvarEstadoCriacao()), sem nunca regravar
        // pericias — e o listener em tempo real podia disparar bem nesse
        // intervalo, recarregando a ficha inteira com uma versão do banco
        // ainda sem o último ponto bônus de perícia (se aquela gravação
        // anterior, do passo 5, ainda não tivesse concluído por completo),
        // fazendo a perícia desaparecer na hora de confirmar.
        await salvarWizardStep();
        el.modalCriacao.classList.remove("active");
        toast("Personagem criado! Boa sorte na Chuva de Neon.");
        // Atualiza a UI imediatamente, sem esperar o próximo snapshot do
        // Firebase — o listener real eventualmente confirma o mesmo
        // estado, mas a resposta visual não deve depender desse roundtrip.
        verificarCriacaoPendente();
        renderizarTudo();
    });
}
