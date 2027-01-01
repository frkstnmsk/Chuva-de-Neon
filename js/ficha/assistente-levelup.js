// CHUVA DE NEON — assistente-levelup (recortado do antigo ficha.js)
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, set, update } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { ATRIBUTOS_PRIMARIOS } from "./regras-atributos.js?v=20270101-concentracao1";
import { MAX_ATRIBUTO_JOGO } from "../base/regras-rolagem.js?v=20270101-concentracao1";
import { PERICIAS_MANUAL, atendeRequisitoPericia } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { iniciarLevelUpSeNecessario, confirmarPassoAtributo, executarPassoDadoVida, gastarPontoPericiaLevelUp, finalizarLevelUp, podeComprarEspecializacao, gastarPontoEspecializacaoLevelUp } from "./levelup.js?v=20270101-concentracao1";
import { registrarRolagem } from "./calendario.js?v=20270101-concentracao1";
import { el, toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { caminhoBase } from "./sincronizacao.js?v=20270101-concentracao1";
import { escapeHtml } from "./tela-geral.js?v=20270101-concentracao1";
import { gerarIdLocal } from "../inventario/janela-salvar.js?v=20270101-concentracao1";
import { nomeDeFicha } from "../base/componentes-lista.js?v=20270101-concentracao1";
import { renderizarVinculosConcentracao, pontosConcentracaoPendentes } from "../pericias/concentracao.js?v=20270101-concentracao1";


// =====================================================================
// LEVEL UP (modal inadiável de 3 passos)
// =====================================================================

export function verificarLevelUpPendente() {
    if (estado.isMestre) return;
    // Aceita os dois campos que marcam "criação concluída" (podem estar
    // dessincronizados em fichas antigas): não interfere com a criação
    // em andamento, mas também não trava o level up se um dos dois já
    // foi marcado como concluído.
    if (!estado.fichaAtual.criacao.concluida && !estado.fichaAtual.dados.criacaoConcluida) return;
    const precisava = iniciarLevelUpSeNecessario(estado.fichaAtual);
    if (precisava) {
        set(ref(db, `${caminhoBase()}/levelUpPendente`), estado.fichaAtual.levelUpPendente);
    }
    if (estado.fichaAtual.levelUpPendente && estado.fichaAtual.levelUpPendente.ativo) {
        abrirModalLevelUp();
    } else {
        el.modalLevelup.classList.remove("active");
    }
}

function abrirModalLevelUp() {
    el.modalLevelup.classList.add("active");
    modoDistribuicaoPericiaLevelUp = "aumentar"; // reseta o toggle a cada abertura do modal
    renderPassoLevelUp();
}

// Estado puramente de UI (não é salvo na ficha): qual das duas opções
// do passo 3 está selecionada no momento — "aumentar" nível de perícia
// (comportamento já existente) ou "especializar" (nova opção). Trocar
// isso não gasta ponto nenhum, só decide qual lista o passo 3 mostra.
let modoDistribuicaoPericiaLevelUp = "aumentar";

// Salva dados + perícias + levelUpPendente num único update atômico,
// disparando o listener do Firebase apenas uma vez (mesmo padrão de
// salvarWizardStep). Evita que uma gravação intermediária (ex: dados já
// atualizados mas levelUpPendente ainda com o valor antigo) dispare o
// listener no meio do caminho: isso fazia verificarLevelUpPendente()
// regravar um levelUpPendente desatualizado por cima do que a gente
// tinha acabado de salvar/remover, travando o jogador na tela de level
// up (parecia "não sai da tela" / "pontos infinitos").
async function salvarEstadoLevelUp() {
    await update(ref(db, `${caminhoBase()}`), {
        dados: estado.fichaAtual.dados,
        pericias: estado.fichaAtual.pericias,
        levelUpPendente: estado.fichaAtual.levelUpPendente
    });
}

function renderPassoLevelUp() {
    const lvl = estado.fichaAtual.levelUpPendente;
    el.levelupCorpo.innerHTML = "";
    el.levelupBotoes.innerHTML = "";
    if (!lvl) return;

    if (lvl.passo === 1) {
        el.levelupCorpo.innerHTML = `<p class="hint">Passo 1 de 3 — Escolha 1 atributo para subir +1 ponto.</p>`;
        const grid = document.createElement("div");
        grid.className = "distribuicao-grid";
        ATRIBUTOS_PRIMARIOS.forEach(attr => {
            const btn = document.createElement("button");
            btn.className = "btn-ghost";
            btn.type = "button";
            btn.innerText = `${attr.label} (atual: ${estado.fichaAtual.dados[attr.key] || 0})`;
            btn.disabled = (estado.fichaAtual.dados[attr.key] || 0) >= MAX_ATRIBUTO_JOGO;
            btn.addEventListener("click", async () => {
                confirmarPassoAtributo(estado.fichaAtual, attr.key);
                await salvarEstadoLevelUp();
                renderPassoLevelUp();
            });
            grid.appendChild(btn);
        });
        el.levelupCorpo.appendChild(grid);

    } else if (lvl.passo === 2) {
        el.levelupCorpo.innerHTML = `<p class="hint">Passo 2 de 3 — Role o dado de vida extra, baseado na sua Constituição (${estado.fichaAtual.dados.constituicao || 0}).</p>`;
        if (!lvl.dadoVidaRolado) {
            const btn = document.createElement("button");
            btn.className = "btn-lime"; btn.type = "button"; btn.innerText = "Rolar dado de vida";
            btn.addEventListener("click", async () => {
                const r = executarPassoDadoVida(estado.fichaAtual);
                await salvarEstadoLevelUp();
                if (r) {
                    const quem = estado.isMestre ? `Mestre (${estado.modoNpc ? (estado.fichaAtual?.config?.nomeExibicao || estado.npcAtualId) : (nomeDeFicha(estado.fichaAtualId) || "—")})` : (estado.fichaAtual?.config?.nomeExibicao || estado.sessao.nome || "Jogador");
                    const resultadoRolado = r.rerolagens.length
                        ? `${r.rerolagens.join(", ")} (abaixo do mínimo de ${r.minimo}, rerolado) → ${r.valorFinal}`
                        : `${r.valorFinal}`;
                    await registrarRolagem({
                        quem,
                        modificador: r.bonus,
                        resultado: r.total,
                        detalhe: `Rolagem de PV: ${resultadoRolado}. Valor mínimo exigido: ${r.minimo}. Bônus de CON: ${r.bonus}. Total aplicado ao HP: ${r.total}`
                    });
                }
                renderPassoLevelUp();
            });
            el.levelupCorpo.appendChild(btn);
        } else {
            const r = lvl.dadoVidaRolado;
            const detalheReroll = r.rerolagens && r.rerolagens.length
                ? ` (rerolado ${r.rerolagens.length}x, abaixo do mínimo de ${r.minimo}: ${r.rerolagens.join(", ")})`
                : "";
            el.levelupCorpo.innerHTML += `<p class="entity-nome">1d${r.faces} (${r.valorFinal}${detalheReroll}) + ${r.bonus} = +${r.total} PV</p>`;
            const btn = document.createElement("button");
            btn.className = "btn-lime"; btn.type = "button"; btn.innerText = "Continuar →";
            btn.addEventListener("click", () => renderPassoLevelUp());
            el.levelupCorpo.appendChild(btn);
        }

    } else if (lvl.passo === 3) {
        el.levelupCorpo.innerHTML = `<p class="hint">Passo 3 de 3 — Distribua ${lvl.pontosPericia} ponto(s) de perícia (pode ser em perícias novas).</p>`;

        // Toggle entre as duas opções de gasto do ponto de perícia:
        // aumentar o nível (comportamento já existente, intocado) ou
        // comprar uma especialização (nova opção, regras do manual:
        // nível 3+ da perícia, comprando em ordem 3 → 4 → 5).
        const toggle = document.createElement("div");
        toggle.className = "distribuicao-toggle";
        toggle.style.display = "flex";
        toggle.style.gap = "8px";
        toggle.style.marginBottom = "10px";
        const btnAumentar = document.createElement("button");
        btnAumentar.type = "button";
        btnAumentar.innerText = "Aumentar perícia";
        btnAumentar.className = modoDistribuicaoPericiaLevelUp === "aumentar" ? "btn-lime" : "btn-ghost";
        btnAumentar.addEventListener("click", () => {
            modoDistribuicaoPericiaLevelUp = "aumentar";
            renderPassoLevelUp();
        });
        const btnEspecializar = document.createElement("button");
        btnEspecializar.type = "button";
        btnEspecializar.innerText = "Comprar especialização";
        btnEspecializar.className = modoDistribuicaoPericiaLevelUp === "especializacao" ? "btn-lime" : "btn-ghost";
        btnEspecializar.addEventListener("click", () => {
            modoDistribuicaoPericiaLevelUp = "especializacao";
            renderPassoLevelUp();
        });
        toggle.appendChild(btnAumentar);
        toggle.appendChild(btnEspecializar);
        el.levelupCorpo.appendChild(toggle);

        if (lvl.pontosPericia === 0) {
            // Sem pontos restantes, não faz sentido mostrar nenhuma das duas
            // listas (mantém o comportamento de antes: só o botão de finalizar).
        } else if (modoDistribuicaoPericiaLevelUp === "especializacao") {
            const aviso = document.createElement("p");
            aviso.className = "hint";
            aviso.innerText = "Comprar uma especialização consome 1 ponto de perícia, mas não aumenta o nível da perícia. Só perícias com nível 3 ou mais são elegíveis.";
            el.levelupCorpo.appendChild(aviso);

            const grid = document.createElement("div");
            grid.className = "distribuicao-grid";
            const elegiveis = Object.entries(estado.fichaAtual.pericias).filter(([, p]) => (Number(p.nivel) || 0) >= 3);
            if (elegiveis.length === 0) {
                const vazio = document.createElement("p");
                vazio.className = "hint";
                vazio.innerText = "Nenhuma perícia com nível 3 ou mais ainda. Aumente uma perícia até o nível 3 pra poder especializá-la.";
                grid.appendChild(vazio);
            }
            elegiveis
                .sort((a, b) => a[1].nome.localeCompare(b[1].nome))
                .forEach(([id, p]) => {
                    const check = podeComprarEspecializacao(p);
                    const linha = document.createElement("div");
                    linha.className = "distribuicao-linha";
                    const especializacoesTexto = (p.especializacoes && p.especializacoes.length)
                        ? `Especializações: ${p.especializacoes.slice().sort().join(", ")}`
                        : "Sem especializações ainda";
                    if (check.ok) {
                        linha.innerHTML = `
                            <span>${p.nome} (nível ${p.nivel}) — ${especializacoesTexto}</span>
                            <div class="stepper">
                                <button type="button" class="btn-ghost btn-comprar-especializacao">Comprar especialização nível ${check.proximoNivel}</button>
                            </div>
                        `;
                        linha.querySelector(".btn-comprar-especializacao").addEventListener("click", async () => {
                            if (gastarPontoEspecializacaoLevelUp(estado.fichaAtual, p.nome)) {
                                await salvarEstadoLevelUp();
                                renderPassoLevelUp();
                                toast("Especialização comprada. Escreva ela na aba Especializações depois do Level Up.");
                            }
                        });
                    } else {
                        linha.innerHTML = `
                            <span>${p.nome} (nível ${p.nivel}) — ${especializacoesTexto}</span>
                            <div class="stepper">
                                <span class="hint">${check.motivo}</span>
                            </div>
                        `;
                    }
                    grid.appendChild(linha);
                });
            el.levelupCorpo.appendChild(grid);
        } else {
            const grid = document.createElement("div");
            grid.className = "distribuicao-grid";
            PERICIAS_MANUAL.forEach(p => {
                const existente = Object.entries(estado.fichaAtual.pericias).find(([, pr]) => pr.nome === p.nome);
                const nivelAtual = existente ? existente[1].nivel : 0;
                const requisito = nivelAtual === 0 ? atendeRequisitoPericia(p.nome, estado.fichaAtual.dados, estado.fichaAtual.pericias) : { ok: true };
                const linha = document.createElement("div");
                linha.className = "distribuicao-linha";
                linha.innerHTML = `
                    <span>${p.nome}</span>
                    <div class="stepper">
                        <span class="stepper-valor">${nivelAtual}</span>
                        <button type="button" class="btn-ghost btn-mais"${requisito.ok ? "" : " disabled"} title="${requisito.ok ? "" : escapeHtml(requisito.motivo)}">+</button>
                    </div>
                `;
                linha.querySelector(".btn-mais").addEventListener("click", async () => {
                    if (!requisito.ok) { toast(requisito.motivo, "erro"); return; }
                    if (gastarPontoPericiaLevelUp(estado.fichaAtual, p.nome, gerarIdLocal)) {
                        await salvarEstadoLevelUp();
                        renderPassoLevelUp();
                    }
                });
                grid.appendChild(linha);
            });
            el.levelupCorpo.appendChild(grid);
        }

        if (lvl.pontosPericia === 0) {
            const btn = document.createElement("button");
            btn.className = "btn-lime"; btn.type = "button"; btn.innerText = "Finalizar Level Up";
            btn.addEventListener("click", async () => {
                const pendentesConcentracao = pontosConcentracaoPendentes();
                if (pendentesConcentracao.length) {
                    toast(`Vincule todos os pontos de Concentração antes de finalizar o Level Up. Pendentes: ${pendentesConcentracao.join(", ")}.`, "erro");
                    return;
                }
                finalizarLevelUp(estado.fichaAtual);
                await salvarEstadoLevelUp(); // levelUpPendente = null aqui apaga a chave no update()
                el.modalLevelup.classList.remove("active");
                toast("Nível aumentado!");
            });
            el.levelupBotoes.appendChild(btn);
        }
        renderizarVinculosConcentracao(el.levelupCorpo);
    }
}
