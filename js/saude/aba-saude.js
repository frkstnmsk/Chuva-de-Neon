// CHUVA DE NEON — aba-saude (recortado do antigo abas/saude.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { el, toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { escapeHtml } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { acoesDeTratamentoParaFerida, tituloTipoFerida, tituloLocalFerida, tituloEstadoFerida, excluirFeridaGodmode, aplicarTickSangramentoManual } from "./feridas-tratamento.js?v=20270101-concentracao1";
import { avaliarAvisoCustoVida } from "../ficha/topo-avisos.js?v=20270101-concentracao1";
import { TRATAMENTOS_FERIDA } from "./regras-ferimentos.js?v=20270101-concentracao1";
import { todosOsSaldos } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { ouvirFeridas } from "./regras-saude.js?v=20270101-concentracao1";
import { reverterComaGodmode, acordarDesmaioGodmode } from "../mestre/pedidos-mestre.js?v=20270101-concentracao1";
import { pagarCustoSemanal } from "../mestre/passar-dia.js?v=20270101-concentracao1";
import { curarInfeccaoPersistente } from "../mestre/combate-condicoes.js?v=20270101-concentracao1";
import { ouvirAvisoCustoVida } from "../ficha/calendario.js?v=20270101-concentracao1";
import { renderizarRecuperacaoPV, atualizarStatusTopoCarrossel } from "../ficha/aba-atributos.js?v=20270101-concentracao1";
import { configurarSilhuetaSaude, renderizarSilhuetaSaude } from "./saude-silhueta.js?v=20270101-concentracao1";
import { abrirModalTratarFerida, abrirModalTestarInfeccaoFerida } from "./saude-tratamento.js?v=20270101-concentracao1";

// abas/saude.js
// ---------------------------------------------------------------------
// Aba Saúde — badges de estado (Machucado/Muito Machucado, Em coma,
// Desmaiado, Energia Baixa/Crítica/Morte), a silhueta visual do corpo
// (SVG, 10 zonas clicáveis com a caixinha de feridas por local), a
// lista de cards de feridas (renderizarSaude, com os painéis do Mestre
// pra reverter coma / acordar desmaio) — Passo 24 — e agora (Passo 25,
// parte 2) os implantes/próteses (renderizarImplantes,
// renderizarImplantesPendentesMestre), o tratamento de feridas
// (abrirModalTratarFerida, abrirModalTestarInfeccaoFerida) e os dois
// listeners por-ficha desta aba (configurarSaude, configurarAvisoCustoVida).
//
// Movido do ficha.js como parte do plano de modularização (ver
// docs/estado-compartilhado.md e plano-modularizacao-ficha-js.txt).
// O que ainda ficou em ficha.js por ser usado também fora desta aba
// (mestreInstalarImplanteSemTeste, testarAdaptacaoImplante,
// aplicarDanoUsoImplanteGodmode, decrementarItemMedico,
// implantesContagemELimite, avaliarAvisoCustoVida, normalizarTextoBusca,
// modificadoresAtuais, alternarModificadorOcasional, excluirFeridaGodmode,
// aplicarTickSangramentoManual) só ganhou `export`, mesmo critério usado
// nos passos anteriores (ex.: abas/combate.js com
// avaliarReacaoPendente/travarAcoesForaDoTurno).
//
// Preservei de propósito um detalhe do código original em
// renderizarSaude: a linha de `feridasOrdenadas` lê a variável solta
// `feridasCache` (sem o prefixo `estado.`) em vez de `estado.feridasCache`
// — já existia assim antes da extração, não é bug novo daqui.
// ---------------------------------------------------------------------

// Atualiza o badge de aviso "Machucado"/"Muito Machucado" (some quando o
// personagem está saudável).
export function renderizarEstadoSaude(estadoSaude) {
    if (!el.estadoSaudeBadge) return;
    if (!estadoSaude || !estadoSaude.estado) {
        el.estadoSaudeBadge.style.display = "none";
        el.estadoSaudeBadge.innerHTML = "";
        return;
    }
    el.estadoSaudeBadge.style.display = "block";
    el.estadoSaudeBadge.classList.toggle("muito-machucado", estadoSaude.estado === "muito_machucado");
    const efeitoVelocidade = estadoSaude.metadeVelocidade ? "Velocidade cai pela metade" : `Velocidade ${estadoSaude.penalidadeVelocidade}`;
    el.estadoSaudeBadge.innerHTML = `<strong>${escapeHtml(estadoSaude.label)}</strong> — ${efeitoVelocidade} · ${estadoSaude.penalidadeTestes} em todos os testes`;
}

// Badge "Em coma" (item 6 do plano de saúde/complicações) — some sozinho
// quando dados.coma.ativo não está setado. A entrada em coma só acontece
// via Ação Pendente "confirmar_coma" (aplicarDano em mestre.js, quando
// PV cai abaixo de 1/10 do total, ou complicação da Cirurgia de Campo —
// ver saude.js); a SAÍDA é sempre manual, feita pelo Mestre em Godmode
// (botão "Reverter coma" no painel do Mestre — ver renderizarSaude e
// reverterComaGodmode em mestre.js), então esse badge é só leitura.
export function renderizarComaBadge(d) {
    if (!el.comaBadge) return;
    if (!d.coma || !d.coma.ativo) {
        el.comaBadge.style.display = "none";
        el.comaBadge.innerHTML = "";
        return;
    }
    el.comaBadge.style.display = "block";
    el.comaBadge.innerHTML = `<strong>💤 Em coma</strong> — a saída só acontece manualmente, pelo Mestre (tratamento em hospital ou Cirurgia de Campo bem-sucedidos sinalizam a reversão).`;
}

// Badge "Desmaiado" (item 4 do plano de saúde/complicações) — só um
// aviso visual, sem nenhum efeito mecânico automático. Some sozinho
// quando dados.desmaiado não está setado; "acordar" é sempre manual,
// resolvido pela mesa (botão do Mestre — ver acordarDesmaioGodmode em
// mestre.js).
export function renderizarDesmaioBadge(d) {
    if (!el.desmaioBadge) return;
    if (!d.desmaiado) {
        el.desmaioBadge.style.display = "none";
        el.desmaioBadge.innerHTML = "";
        return;
    }
    el.desmaioBadge.style.display = "block";
    el.desmaioBadge.innerHTML = `<strong>😵 Desmaiado</strong> — acordar é resolvido pela mesa (teste de Constituição narrado), o Mestre desliga o aviso quando fizer sentido na cena.`;
}

// Atualiza o badge de aviso "Energia Baixa"/"Energia Crítica"/"Morte"
// (some quando a Energia atual está saudável) — mesmo padrão visual de
// renderizarEstadoSaude acima.
export function renderizarEstadoEnergia(estadoEnergia) {
    if (!el.estadoEnergiaBadge) return;
    if (!estadoEnergia || !estadoEnergia.estado) {
        el.estadoEnergiaBadge.style.display = "none";
        el.estadoEnergiaBadge.innerHTML = "";
        return;
    }
    el.estadoEnergiaBadge.style.display = "block";
    el.estadoEnergiaBadge.classList.toggle("energia-critica", estadoEnergia.estado === "energia_critica");
    el.estadoEnergiaBadge.classList.toggle("morte", estadoEnergia.estado === "morte");
    if (estadoEnergia.morte) {
        el.estadoEnergiaBadge.innerHTML = `<strong>${escapeHtml(estadoEnergia.label)}</strong> — Energia chegou a 0. O personagem não sobrevive ao esgotamento.`;
        return;
    }
    el.estadoEnergiaBadge.innerHTML = `<strong>${escapeHtml(estadoEnergia.label)}</strong> — ${estadoEnergia.penalidadeFisica} em testes físicos${estadoEnergia.penalidadeMental ? ` · ${estadoEnergia.penalidadeMental} em testes mentais` : ""}`;
}

export function renderizarSaude() {
    if (!el.saudeLista) return;
    configurarSilhuetaSaude();

    // Painel do Mestre pra reverter coma (item 6 do plano de saúde/
    // complicações) — sempre manual, nunca automático (ver
    // reverterComaGodmode em mestre.js). Fica visível só quando o
    // Mestre está com uma ficha aberta que está atualmente em coma.
    if (el.mestreComaPainel) {
        const emComa = estado.isMestre && !estado.modoNpc && estado.fichaAtual?.dados?.coma?.ativo;
        if (emComa) {
            el.mestreComaPainel.style.display = "";
            el.mestreComaPainel.innerHTML = `<p class="hint">💤 Esta ficha está em coma. A saída é sempre manual — confirme só se o tratamento em hospital ou a Cirurgia de Campo (bem-sucedidos) justificarem, na cena.</p>
                <button type="button" class="btn-lime" id="btn-reverter-coma">Reverter coma</button>`;
            const btnReverterComa = document.getElementById("btn-reverter-coma");
            if (btnReverterComa) {
                btnReverterComa.addEventListener("click", async () => {
                    try {
                        await reverterComaGodmode(estado.fichaAtualId);
                        toast("Coma revertido — a próxima recuperação de PV dessa ficha vai levar o dobro do tempo.");
                    } catch (err) {
                        console.error(err);
                        toast("Falha ao reverter o coma.", "erro");
                    }
                });
            }
        } else {
            el.mestreComaPainel.style.display = "none";
            el.mestreComaPainel.innerHTML = "";
        }
    }

    // Painel do Mestre pra "acordar" o Desmaio Genérico (item 4) — só
    // desliga o badge/aviso; sem efeito mecânico (ver
    // acordarDesmaioGodmode em mestre.js).
    if (el.mestreDesmaioPainel) {
        const desmaiado = estado.isMestre && !estado.modoNpc && estado.fichaAtual?.dados?.desmaiado;
        if (desmaiado) {
            el.mestreDesmaioPainel.style.display = "";
            el.mestreDesmaioPainel.innerHTML = `<p class="hint">😵 Esta ficha está com o aviso de Desmaio ativo. "Acordar" é sempre resolvido pela mesa (teste de Constituição narrado).</p>
                <button type="button" class="btn-lime" id="btn-acordar-desmaio">Acordar (desligar aviso)</button>`;
            const btnAcordarDesmaio = document.getElementById("btn-acordar-desmaio");
            if (btnAcordarDesmaio) {
                btnAcordarDesmaio.addEventListener("click", async () => {
                    try {
                        await acordarDesmaioGodmode(estado.fichaAtualId);
                        toast("Aviso de Desmaio desligado.");
                    } catch (err) {
                        console.error(err);
                        toast("Falha ao desligar o aviso de Desmaio.", "erro");
                    }
                });
            }
        } else {
            el.mestreDesmaioPainel.style.display = "none";
            el.mestreDesmaioPainel.innerHTML = "";
        }
    }

    // Painel do Mestre pra curar uma infecção "solta": aplicada
    // manualmente (Painel do Mestre → Aplicar condição, ou durante
    // combate) sem estar ligada a nenhuma ferida específica — ou cuja
    // ferida já foi tratada/excluída, mas por algum motivo o espelho
    // agregado (dados.infeccao) não foi limpo junto (curarInfeccao só
    // funciona durante um combate ativo, porque busca o caminho
    // persistente a partir do registro do participante — depois que o
    // combate acaba, não tem mais como chegar nele por ali). Sem este
    // botão, essa infecção ficava travada pra sempre sem nenhuma forma
    // de remover pela interface.
    if (el.mestreInfeccaoPainel) {
        const infeccaoAtiva = estado.isMestre && !estado.modoNpc && estado.fichaAtual?.dados?.infeccao?.ativo;
        if (infeccaoAtiva) {
            const info = estado.fichaAtual.dados.infeccao;
            el.mestreInfeccaoPainel.style.display = "";
            el.mestreInfeccaoPainel.innerHTML = `<p class="hint">🦠 Esta ficha está com Infecção ativa${info.garantida ? " (garantida)" : ""}${info.origem ? ` — ${info.origem}` : ""}. Tempo de repouso +50% até curar.</p>
                <button type="button" class="btn-lime" id="btn-curar-infeccao-persistente">Curar infecção</button>`;
            const btnCurarInfeccao = document.getElementById("btn-curar-infeccao-persistente");
            if (btnCurarInfeccao) {
                btnCurarInfeccao.addEventListener("click", async () => {
                    try {
                        await curarInfeccaoPersistente("ficha", estado.fichaAtualId);
                        toast("Infecção curada.");
                    } catch (err) {
                        console.error(err);
                        toast("Falha ao curar a infecção.", "erro");
                    }
                });
            }
        } else {
            el.mestreInfeccaoPainel.style.display = "none";
            el.mestreInfeccaoPainel.innerHTML = "";
        }
    }

    if (estado.modoNpc) {
        if (el.saudeSilhuetaWrap) el.saudeSilhuetaWrap.style.display = "none";
        if (el.btnMestreAplicarFerida) el.btnMestreAplicarFerida.style.display = "none";
        el.saudeLista.innerHTML = `<p class="entity-list-empty" style="cursor:default;">NPCs ainda não entram no sistema de feridas.</p>`;
        return;
    }
    if (el.saudeSilhuetaWrap) el.saudeSilhuetaWrap.style.display = "";
    if (el.btnMestreAplicarFerida) el.btnMestreAplicarFerida.style.display = estado.isMestre ? "inline-block" : "none";
    renderizarSilhuetaSaude();
    if (!estado.feridasCache.length) {
        el.saudeLista.innerHTML = `<p class="entity-list-empty" style="cursor:default;">Nenhuma ferida registrada.</p>`;
        return;
    }

    const feridasOrdenadas = [...estado.feridasCache].sort((a, b) => (b.criadaEm || 0) - (a.criadaEm || 0));

    el.saudeLista.innerHTML = feridasOrdenadas.map(ferida => {
        const acoes = acoesDeTratamentoParaFerida(ferida);
        const badgeInfeccao = ferida.infeccaoAtiva
            ? `<span class="mod-pill negativo">🦠 Infeccionada${ferida.infeccaoGarantida ? " (garantida)" : ""}</span>`
            : "";
        // Fase A.1 (plano mestre-tratar-feridas): antes os botões de
        // tratamento ficavam escondidos por completo quando estado.isMestre —
        // o que também escondia o único caminho até o botão Godmode
        // "Tratar automaticamente" (mora dentro do modal aberto por
        // este botão). Mestre agora vê os mesmos botões que o jogador;
        // dentro do modal, ele ganha o botão extra de Godmode (ver
        // abrirModalTratarFerida).
        const botoesTratamento = acoes.map(acao => `<button type="button" class="btn-lime btn-tratar-ferida" data-ferida-id="${ferida.id}" data-acao="${acao}">${escapeHtml(TRATAMENTOS_FERIDA[acao].label)}</button>`).join(" ");
        const semAcao = !acoes.length && ferida.estado !== "tratada"
            ? `<span class="hint">Nenhum tratamento disponível no momento.</span>` : "";
        // Testar Infecção (Etapa 5 do plano): migrado pra cá, vinculado à
        // ferida específica — só o Mestre dispara, a qualquer momento
        // enquanto a ferida não estiver "tratada" (não depende de já
        // estar infeccionada, igual o antigo botão do Gerenciador de
        // Combate).
        const botaoTestarInfeccao = (estado.isMestre && ferida.estado !== "tratada")
            ? `<button type="button" class="btn-ghost btn-testar-infeccao-ferida" data-ferida-id="${ferida.id}" title="Teste de Constituição vs. Infecção (manual: Complicações de ferimentos)">🦠 Testar Infecção</button>`
            : "";
        // Fase B (plano mestre-tratar-feridas): Godmode ganha um botão
        // pra apagar a ferida inteira, sem passar por "tratada" nem
        // deixar histórico — diferente de tratar, isso é irreversível,
        // por isso o confirm() antes de chamar removerFerida (saude.js).
        const botaoExcluirFerida = (estado.isMestre && estado.godmodeAtivo)
            ? `<button type="button" class="btn-ghost btn-excluir-ferida-godmode" data-ferida-id="${ferida.id}" title="Apaga a ferida por completo, sem histórico — Godmode">🗑️ Excluir ferida (Godmode)</button>`
            : "";
        // Sangramento continua existindo (e fazendo dano) mesmo fora de
        // combate ou depois do Gerenciador de Combate encerrado — ver
        // aplicarTickSangramento (saude.js). Badge só aparece pro Mestre,
        // só na ferida "sangramento" ainda aberta (não tratada) e só
        // enquanto sobrar tick — cada clique aplica 1 tick (dano fixo +
        // desconta 1 do contador) na hora que fizer sentido narrativamente.
        const ticksSangramentoRestantes = Number(ferida.turnosRestantes) || 0;
        const badgeSangramentoTick = (estado.isMestre && ferida.tipo === "sangramento" && ferida.estado === "aberta" && ticksSangramentoRestantes > 0)
            ? `<button type="button" class="mod-pill negativo btn-tick-sangramento" data-ferida-id="${ferida.id}" title="Aplica 1 tick de sangramento agora: ${ferida.danoPorTurno || 0} de dano fixo, desconta 1 do contador. Use fora de combate (dentro de combate o tick já é automático a cada turno).">🩸 Sangrando — ${ticksSangramentoRestantes} tick(s) restante(s) (aplicar)</button>`
            : "";

        const historico = Object.values(ferida.historico || {}).sort((a, b) => (a.data || 0) - (b.data || 0));
        const historicoHtml = historico.length
            ? `<details class="ferida-historico">
                <summary>Histórico (${historico.length})</summary>
                <ul>${historico.map(h => `<li>${escapeHtml(h.acao || "")}${h.quem ? ` — ${escapeHtml(h.quem)}` : ""}: ${escapeHtml(h.resultado || "")}</li>`).join("")}</ul>
               </details>`
            : "";

        return `
        <div class="ferida-card" data-ferida-id="${ferida.id}">
            <div class="ferida-topo">
                <span class="ferida-tipo">${tituloTipoFerida(ferida.tipo)}${ferida.local ? ` — ${tituloLocalFerida(ferida.local)}` : ""}</span>
                <span class="mod-pill${ferida.estado === "tratada" ? " positivo" : ""}">${tituloEstadoFerida(ferida.estado)}</span>
                ${badgeInfeccao}
            </div>
            ${ferida.origem ? `<div class="hint">Origem: ${escapeHtml(ferida.origem)}</div>` : ""}
            <div class="ferida-acoes">${botoesTratamento}${semAcao}${botaoTestarInfeccao}${botaoExcluirFerida}${badgeSangramentoTick}</div>
            ${historicoHtml}
        </div>`;
    }).join("");

    el.saudeLista.querySelectorAll(".btn-tratar-ferida").forEach(btn => {
        btn.addEventListener("click", () => abrirModalTratarFerida(btn.dataset.feridaId, btn.dataset.acao));
    });
    if (estado.isMestre) {
        el.saudeLista.querySelectorAll(".btn-testar-infeccao-ferida").forEach(btn => {
            btn.addEventListener("click", () => abrirModalTestarInfeccaoFerida(btn.dataset.feridaId));
        });
        el.saudeLista.querySelectorAll(".btn-excluir-ferida-godmode").forEach(btn => {
            btn.addEventListener("click", () => excluirFeridaGodmode(btn.dataset.feridaId));
        });
        el.saudeLista.querySelectorAll(".btn-tick-sangramento").forEach(btn => {
            btn.addEventListener("click", () => aplicarTickSangramentoManual(btn.dataset.feridaId));
        });
    }
}

// =====================================================================
// PARTE 2 (Passo 25): Implantes/Próteses e Tratamento de Feridas
// =====================================================================

// =====================================================================
// SAÚDE (ver plano-sistema-saude-ferimentos.txt, Etapa 3): feridas
// persistentes da ficha atualmente aberta. Diferente dos outros
// listeners deste arquivo, este é específico de UMA ficha (estado.fichaAtualId)
// e não do conjunto compartilhado da mesa — por isso precisa ser
// re-registrado sempre que a ficha ativa muda (Mestre trocando de
// personagem no selectFicha, ou alternando entre ficha/NPC). Chamado a
// cada snapshot de ativarSincronizacao(); o guard de id evita
// reassinar o listener à toa quando nada mudou.
// Escopo desta fase: só ficha de jogador — em modo NPC a lista fica
// vazia (feridas de NPC ficam de fora por enquanto).
// =====================================================================
export function configurarSaude() {
    const alvo = !estado.modoNpc && estado.fichaAtualId ? estado.fichaAtualId : null;
    if (alvo === estado.feridasFichaIdOuvida) return;
    estado.feridasFichaIdOuvida = alvo;
    if (estado.unsubFeridas) { estado.unsubFeridas(); estado.unsubFeridas = null; }
    if (!alvo) {
        estado.feridasCache = [];
        renderizarSaude();
        return;
    }
    estado.unsubFeridas = ouvirFeridas(alvo, (lista) => {
        estado.feridasCache = lista || [];
        renderizarSaude();
        // O 🩸 Sangramento do topo (fora de combate) sai destas feridas —
        // um tic aplicado, ou uma ferida nova, tem que refletir na hora.
        atualizarStatusTopoCarrossel();
        // Etapa 6: uma ferida abrindo/fechando pode travar ou destravar
        // a recuperação de PV — re-renderiza o painel com o último
        // contexto (d, pvMaximoTotal) conhecido, sem esperar a próxima
        // atualização da ficha em si.
        if (estado.ultimoContextoRecuperacaoPV) {
            renderizarRecuperacaoPV(estado.ultimoContextoRecuperacaoPV.d, estado.ultimoContextoRecuperacaoPV.pvMaximoTotal);
        }
    });
}

// =====================================================================
// AVISO DE CUSTO DE VIDA (Domingo)
// =====================================================================

export function configurarAvisoCustoVida() {
    ouvirAvisoCustoVida((pendentes) => {
        estado.ultimoAvisoCustoVida = pendentes || {};
        avaliarAvisoCustoVida();
    });

    el.custoVidaConfirmar.addEventListener("click", async () => {
        if (!estado.fichaAtual || !estado.fichaAtualId) return;
        const saldoId = el.custoVidaOrigem.value;
        const saldo = todosOsSaldos(estado.fichaAtual).find(s => s.id === saldoId);
        if (!saldo) { toast("Escolha um saldo válido.", "erro"); return; }
        const pendenteId = el.modalCustoVida.dataset.pendenteId || "";
        const total = await pagarCustoSemanal(estado.fichaAtualId, estado.fichaAtual, saldoId, pendenteId);
        toast(`Pago CN$ ${total} (${saldo.nome}).`);
        el.modalCustoVida.classList.remove("active");
        // Não precisa chamar avaliarAvisoCustoVida aqui na mão: o
        // listener da ficha (onValue, linha ~774) vai ecoar esse
        // pagamento (custoVidaPagos/{pendenteId} recém-marcado) e disparar
        // avaliarAvisoCustoVida de novo sozinho — se sobrar mais algum
        // pendente na fila (ex.: Timeskip que atravessou 2+ Domingos), o
        // modal reabre automaticamente pro próximo.
    });
}
