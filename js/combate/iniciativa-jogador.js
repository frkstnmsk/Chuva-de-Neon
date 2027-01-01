// CHUVA DE NEON — iniciativa-jogador (recortado do antigo abas/combate.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { el } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { escapeHtml, badgeEstadoEnergiaCombate, badgeEstadoSaudeCombate, badgeInfeccaoCombate, badgeStatusAtivosCombate } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { abrirModalDispararAvancar } from "./selecao-alvos.js?v=20270101-concentracao1";
import { avaliarReacaoPendente, travarAcoesForaDoTurno, combateComIniciativaAtivo, meuParticipanteIdCombate } from "./turnos-travas.js?v=20270101-concentracao1";
import { tentarLevantarDerrubado } from "./manobras-corpo-a-corpo.js?v=20270101-concentracao1";
import { tentarLibertarImobilizado } from "./manobras-distancia.js?v=20270101-concentracao1";
import { montarPainelAcoesPendentes, atualizarBadgePendentesLateral } from "../mestre/acoes-pendentes.js?v=20270101-concentracao1";
import { atualizarStatusTopoCarrossel } from "../ficha/aba-atributos.js?v=20270101-concentracao1";
import { ouvirCombateAtivo } from "../mestre/combate-iniciativa.js?v=20270101-concentracao1";
import { ouvirAvisoTorniquete, descartarAvisoTorniquete } from "../mestre/passar-dia.js?v=20270101-concentracao1";
import { soltarAgarrado } from "../mestre/combate-condicoes.js?v=20270101-concentracao1";
import { montarGerenciadorCombate } from "./gerenciador-combate.js?v=20270101-concentracao1";


// =====================================================================
// GERENCIADOR DE COMBATE (compartilhado — Mestre monta, jogador consome)
// =====================================================================

export function configurarCombateAtivo() {
    ouvirCombateAtivo((dadosCombate) => {
        estado.combateAtivoCache = dadosCombate || { ativo: false, participantes: {} };
        // Se o modal do Gerenciador de Combate estiver aberto no momento,
        // atualiza a lista em tempo real.
        if (estado.isMestre && el.modalCombateMestre && el.modalCombateMestre.classList.contains("active")) {
            el.combateMestreCorpo.innerHTML = "";
            montarGerenciadorCombate(el.combateMestreCorpo);
        }
        if (!estado.isMestre) {
            renderizarAlertaIniciativaCombate();
            travarAcoesForaDoTurno();
            if (estado.painelIniciativaJogadorAberto) montarPainelIniciativaJogador();
        }
        avaliarReacaoPendente();
        // Mestre: selo da lateral e gaveta de Ações Pendentes (onde fica o
        // cartão de reação do golpe) acompanham o combate em tempo real.
        if (estado.isMestre) {
            atualizarBadgePendentesLateral();
            if (el.drawerPendentes && el.drawerPendentes.classList.contains("aberto")) {
                montarPainelAcoesPendentes(el.drawerPendentesCorpo);
            }
        }
        // Status só de combate (Derrubado, Agarrado, Imobilizado,
        // Inconsciente, Sangramento...) mudam aqui, não em renderizarTudo()
        // — precisa atualizar o carrossel do topo também neste listener.
        atualizarStatusTopoCarrossel();
    });
}

// =====================================================================
// AVISO DE TORNIQUETE (Mestre) — Fase 8 do plano de efeitos de
// equipamentos médicos. Mesmo mecanismo de fila do popup de
// treinamento (sinalizarAvisosTorniquete em mestre.js, chamada dentro
// de passarODia/passarVariosDias), só que com um único botão de "ok,
// descartar" — este aviso NUNCA aplica dano sozinho, é só um lembrete
// pro Mestre decidir manualmente o que fazer na cena.
// =====================================================================

export function configurarAvisoTorniquete() {
    if (!estado.isMestre || !el.modalAvisoTorniquete) return;
    let filaAvisos = [];

    ouvirAvisoTorniquete((avisos) => {
        filaAvisos = avisos;
        if (avisos.length && !el.modalAvisoTorniquete.classList.contains("active")) {
            mostrarProximoAvisoTorniquete();
        }
    });

    function mostrarProximoAvisoTorniquete() {
        if (!filaAvisos.length) { el.modalAvisoTorniquete.classList.remove("active"); return; }
        const aviso = filaAvisos[0];
        el.avisoTorniqueteTexto.innerText = `${aviso.nomeFicha} está com "${aviso.itemNome}" aplicado há mais de 1h de jogo — risco de dano permanente ao membro (manual). Decida manualmente o que fazer na cena; nada é aplicado sozinho.`;
        el.modalAvisoTorniquete.dataset.avisoId = aviso.id;
        el.modalAvisoTorniquete.classList.add("active");
    }

    el.avisoTorniqueteOk.addEventListener("click", async () => {
        const avisoId = el.modalAvisoTorniquete.dataset.avisoId;
        await descartarAvisoTorniquete(avisoId);
        filaAvisos = filaAvisos.filter(a => a.id !== avisoId);
        el.modalAvisoTorniquete.classList.remove("active");
        setTimeout(mostrarProximoAvisoTorniquete, 300);
    });
}

// ---------------------------------------------------------------------
// Alerta fixo no topo pro jogador: "VOCÊ ESTÁ EM COMBATE!" / "SEU TURNO
// AGORA!". Some sozinho quando o combate com iniciativa acaba.
// ---------------------------------------------------------------------
export function renderizarAlertaIniciativaCombate() {
    let alerta = document.getElementById("alerta-iniciativa-combate");
    const meuId = meuParticipanteIdCombate();
    const estouNoCombate = combateComIniciativaAtivo() && meuId;

    if (!estouNoCombate) {
        if (alerta) alerta.remove();
        return;
    }

    if (!alerta) {
        alerta = document.createElement("button");
        alerta.id = "alerta-iniciativa-combate";
        alerta.type = "button";
        alerta.className = "btn-red combate-alerta-fixo";
        alerta.addEventListener("click", () => {
            estado.painelIniciativaJogadorAberto = true;
            montarPainelIniciativaJogador();
        });
        document.body.appendChild(alerta);
    }

    const meuTurno = estado.combateAtivoCache.turnoAtual === meuId;
    alerta.classList.toggle("combate-meu-turno", meuTurno);
    alerta.textContent = meuTurno ? "SEU TURNO AGORA!" : "VOCÊ ESTÁ EM COMBATE!";
}

// ---------------------------------------------------------------------
// "Gerenciador de Combate do Jogador" — modal com a ordem de iniciativa
// completa, destacando quem está no turno.
// ---------------------------------------------------------------------
export function montarPainelIniciativaJogador() {
    let modal = document.getElementById("modal-iniciativa-jogador");

    if (!combateComIniciativaAtivo()) {
        if (modal) modal.remove();
        estado.painelIniciativaJogadorAberto = false;
        return;
    }

    if (!modal) {
        modal = document.createElement("div");
        modal.id = "modal-iniciativa-jogador";
        modal.className = "panel combate-painel-jogador";
        document.body.appendChild(modal);
    }

    const { ordemTurnos = [], participantes = {}, turnoAtual, rodada } = estado.combateAtivoCache;
    const meuId = meuParticipanteIdCombate();

    const linhas = ordemTurnos.map(pid => {
        const p = participantes[pid];
        if (!p) return "";
        const ativo = pid === turnoAtual;
        const marcadorVoce = pid === meuId ? " (você)" : "";
        const qtdEsquivas = Number(p.esquivasDisponiveis) || 0;
        const badgeEsquiva = qtdEsquivas > 0 ? ` <span title="Tem ${qtdEsquivas} ação(ões) de Esquiva/Bloqueio guardada(s)">🛡️${qtdEsquivas > 1 ? `×${qtdEsquivas}` : ""}</span>` : "";
        const qtdAcoesGuardadas = Number(p.acoesGuardadas) || 0;
        const badgeAcaoGuardada = qtdAcoesGuardadas > 0 ? ` <span title="Tem ${qtdAcoesGuardadas} ação(ões) guardada(s) — dá pra usar fora do seu turno">⏳${qtdAcoesGuardadas > 1 ? `×${qtdAcoesGuardadas}` : ""}</span>` : "";
        const temContraAtaque = !!(estado.combateAtivoCache.contraAtaquePendente && estado.combateAtivoCache.contraAtaquePendente[pid]);
        const badgeContraAtaque = temContraAtaque ? ` <span title="Aparou! Tem um contra-ataque imediato guardado (modificador -1)">🗡️</span>` : "";
        const badgeAgarrado = (p.agarrado && p.agarrado.ativo)
            ? ` <span class="mod-pill negativo" title="Agarrado por ${escapeHtml(p.agarrado.porNome)} — golpes de alcance médio/longo bloqueados, dano pela metade">🔗 Agarrado</span>${pid === meuId ? ` <button type="button" class="btn-ghost btn-soltar-agarrado" data-soltar-agarrado="${pid}" style="padding:2px 6px;font-size:0.7rem;">Soltar</button>` : ""}`
            : "";
        const badgeAlcance = (p.alcanceLimitado && p.alcanceLimitado.ativo)
            ? ` <span class="mod-pill negativo" title="Alcance limitado a ${p.alcanceLimitado.valor} por ${escapeHtml(p.alcanceLimitado.porNome)} — use Retomar alcance pra tirar">📏 Alcance: ${p.alcanceLimitado.valor}</span>`
            : "";
        const badgeDerrubado = (p.derrubado && p.derrubado.ativo)
            ? ` <span class="mod-pill negativo" title="Derrubado por ${escapeHtml(p.derrubado.porNome)} — dificuldade pra ser acertado cai -3; gasta 1 ação pra se levantar">🔻 Derrubado</span>${pid === meuId ? ` <button type="button" class="btn-ghost btn-levantar-derrubado" data-levantar-derrubado="${pid}" style="padding:2px 6px;font-size:0.7rem;">Levantar</button>` : ""}`
            : "";
        // Imobilizado (CQC nível 4 — ver definirImobilizado em mestre.js):
        // bloqueio TOTAL de ataque enquanto durar (diferente de Agarrado,
        // que só bloqueia alcance médio/longo) — só se solta testando
        // Destreza no próprio turno (ver tentarLibertarImobilizado).
        const badgeImobilizado = (p.imobilizado && p.imobilizado.ativo)
            ? ` <span class="mod-pill negativo" title="Imobilizado por ${escapeHtml(p.imobilizado.porNome)} — não consegue atacar nem se mover; teste Destreza (dificuldade ${p.imobilizado.dificuldadeEscape}) no próprio turno pra se libertar">🔒 Imobilizado</span>${pid === meuId ? ` <button type="button" class="btn-ghost btn-libertar-imobilizado" data-libertar-imobilizado="${pid}" style="padding:2px 6px;font-size:0.7rem;">Testar Destreza</button>` : ""}`
            : "";
        // Desacordado (Jiu Jitsu nível 3 — ver definirDesacordado em
        // mestre.js): inconsciente, sem teste pra se libertar sozinho —
        // por isso sem botão aqui; só o Mestre acorda (Gerenciador de
        // Combate do Mestre).
        const badgeDesacordado = (p.desacordado && p.desacordado.ativo)
            ? ` <span class="mod-pill negativo" title="Desacordado por ${escapeHtml(p.desacordado.porNome)} (Jiu Jitsu nível 3) — inconsciente, não age nem se defende; só o Mestre pode acordá-lo">💤 Desacordado</span>`
            : "";
        // Ossos quebrados (Jiu Jitsu níveis 4/5 — ver definirOssosQuebrados
        // em mestre.js): a penalidade em testes físicos e o "só se
        // arrasta" com as duas pernas quebradas ficam a critério do
        // Mestre (ver comentário em MANOBRA_QUEBRAR_OSSOS_JIUJITSU).
        const badgeOssosQuebrados = (p.ossosQuebrados && p.ossosQuebrados.ativo)
            ? ` <span class="mod-pill negativo" title="Ossos quebrados por ${escapeHtml(p.ossosQuebrados.porNome)} — reduz ${p.ossosQuebrados.pontosPenalidade} ponto(s) qualquer ação física (a critério do Mestre)${p.ossosQuebrados.arrastaSomente ? "; ambas as pernas quebradas — só dá pra se arrastar, testando Tolerância dificuldade 15" : (p.ossosQuebrados.pernasQuebradas >= 1 ? "; perna quebrada — impossibilita correr" : "")}">🦴 Ossos quebrados</span>`
            : "";
        // Disparar e Avançar (CQC nível 4 — ver iniciarIniciativaCombate
        // em mestre.js, que reserva a ação): botão só aparece pro dono
        // do participante enquanto não tiver sido usado ainda na rodada.
        const podeDispararAvancar = pid === meuId && p.dispararAvancarDisponivel && !p.dispararAvancarUsado;
        const botaoDispararAvancar = podeDispararAvancar
            ? ` <button type="button" class="btn-ghost btn-disparar-avancar-cqc" data-disparar-avancar-cqc="${pid}" style="padding:2px 6px;font-size:0.7rem;" title="CQC nível 4 — 2 disparos com pistola, fora da ordem de turno">🔫 Disparar e Avançar</button>`
            : "";
        const badgeSaude = badgeEstadoSaudeCombate(p);
        const badgeEnergia = badgeEstadoEnergiaCombate(p);
        const badgeStatus = badgeStatusAtivosCombate(p);
        const badgeInfeccao = badgeInfeccaoCombate(p);
        // Jogador não vê o PV de NPC (só o próprio e o de outros
        // jogadores) — só o Mestre tem essa informação, no Gerenciador de
        // Combate dele (montarGerenciadorCombate). Sem isso o painel do
        // jogador entregava de graça quanto PV um inimigo ainda tinha.
        const pvTexto = p.tipo === "npc" ? "" : `<span>${p.pv}/${p.pvMax} PV</span>`;
        // CQC nível 5: ação extra separada, só pra rolagens de CQC (ver
        // checarConsumoDeAcao/ehCQC) — mostrada à parte do contador
        // normal pra não confundir com uma ação genérica a mais.
        const acaoExtraCQCTexto = Number(p.acoesExtraCQCMax) > 0 ? ` <span title="CQC nível 5 (Agente Impossível) — ação extra só pra rolagens de CQC">🥋 ${p.acoesExtraCQC}/${p.acoesExtraCQCMax} ação CQC</span>` : "";
        return `
            <div class="combate-linha ${ativo ? "combate-linha-ativa" : ""}">
                <span class="combate-nome">${escapeHtml(p.nome)}${marcadorVoce}${badgeEsquiva}${badgeAcaoGuardada}${badgeContraAtaque}${badgeAgarrado}${badgeAlcance}${badgeDerrubado}${badgeImobilizado}${badgeDesacordado}${badgeOssosQuebrados}${botaoDispararAvancar}${badgeSaude}${badgeEnergia}${badgeStatus}${badgeInfeccao}</span>
                <span>Iniciativa ${p.iniciativa}${p.bonusCQCIniciativa ? " (+1 CQC nível 2)" : ""}${p.bonusCobraKaiIniciativa ? ` (+${p.bonusCobraKaiIniciativa} Cobra Kai)` : ""}</span>
                ${pvTexto}
                <span>${p.acoes}/${p.acoesMax} ações${acaoExtraCQCTexto}</span>
            </div>`;
    }).join("");

    modal.innerHTML = `
        <div class="combate-painel-topo">
            <span class="eyebrow">Rodada ${rodada || 1}</span>
            <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
        </div>
        <h4>Gerenciador de Combate do Jogador</h4>
        <div class="combate-lista">${linhas}</div>
    `;

    modal.querySelectorAll("[data-soltar-agarrado]").forEach(btn => {
        btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            await soltarAgarrado(btn.dataset.soltarAgarrado);
        });
    });

    modal.querySelectorAll("[data-levantar-derrubado]").forEach(btn => {
        btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            await tentarLevantarDerrubado(btn.dataset.levantarDerrubado);
        });
    });

    modal.querySelectorAll("[data-libertar-imobilizado]").forEach(btn => {
        btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            await tentarLibertarImobilizado(btn.dataset.libertarImobilizado);
        });
    });

    modal.querySelectorAll("[data-disparar-avancar-cqc]").forEach(btn => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            abrirModalDispararAvancar();
        });
    });

    modal.querySelector(".combate-fechar").addEventListener("click", () => {
        modal.remove();
        estado.painelIniciativaJogadorAberto = false;
    });
}
