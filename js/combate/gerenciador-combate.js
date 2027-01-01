// CHUVA DE NEON — gerenciador-combate (recortado do antigo abas/combate.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { escapeHtml, badgeEstadoEnergiaCombate, badgeEstadoSaudeCombate, badgeStatusAtivosCombate } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { abrirModalBonusIniciativaCQC, abrirModalDispararAvancar } from "./selecao-alvos.js?v=20270101-concentracao1";
import { npcParticipanteIdCombate } from "./turnos-travas.js?v=20270101-concentracao1";
import { criarSelectFichas, nomeDeFicha } from "../base/componentes-lista.js?v=20270101-concentracao1";
import { resetarDisparosTurno, tentarLevantarDerrubado } from "./manobras-corpo-a-corpo.js?v=20270101-concentracao1";
import { tentarLibertarImobilizado } from "./manobras-distancia.js?v=20270101-concentracao1";
import { montarPainelAcoesPendentes } from "../mestre/acoes-pendentes.js?v=20270101-concentracao1";
import { montarFormularioNpcDetalhado } from "../mestre/npcs.js?v=20270101-concentracao1";
import { adicionarParticipanteCombate, encerrarCombate, iniciarIniciativaCombate, participantesElegiveisCQCIniciativa, removerParticipanteCombate } from "../mestre/combate-iniciativa.js?v=20270101-concentracao1";
import { avancarTurnoCombate } from "../mestre/combate-turnos.js?v=20270101-concentracao1";
import { curarOssosQuebrados, soltarAgarrado, soltarDesacordado } from "../mestre/combate-condicoes.js?v=20270101-concentracao1";
import { ouvirNpcs } from "../mestre/banco-npcs.js?v=20270101-concentracao1";


// =====================================================================
// GERENCIADOR DE COMBATE (Mestre) — adicionar/remover participantes,
// criar NPC direto pra dentro do combate, encerrar a cena.
// =====================================================================
export function montarGerenciadorCombate(corpoOriginal) {
    // Layout em duas colunas: a principal com tudo que já existia
    // (participantes, iniciativa etc.) e uma caixa lateral fixa com as
    // Ações Pendentes, pra o Mestre confirmar gasto de ação (e qualquer
    // outra pendência) sem sair da aba de Combate.
    const layout = document.createElement("div");
    layout.style.display = "flex";
    layout.style.gap = "16px";
    layout.style.alignItems = "flex-start";
    layout.style.flexWrap = "wrap";
    corpoOriginal.appendChild(layout);

    const colPrincipal = document.createElement("div");
    colPrincipal.style.flex = "2";
    colPrincipal.style.minWidth = "280px";
    layout.appendChild(colPrincipal);

    const colLateral = document.createElement("div");
    colLateral.style.flex = "1";
    colLateral.style.minWidth = "240px";
    colLateral.style.position = "sticky";
    colLateral.style.top = "10px";
    colLateral.className = "panel";
    layout.appendChild(colLateral);

    const tituloLateral = document.createElement("h4");
    tituloLateral.innerText = `Ações Pendentes${estado.pendentesCache.length ? ` (${estado.pendentesCache.length})` : ""}`;
    colLateral.appendChild(tituloLateral);

    const corpoLateral = document.createElement("div");
    colLateral.appendChild(corpoLateral);
    montarPainelAcoesPendentes(corpoLateral);

    // A partir daqui, o resto da função continua igual — só que
    // preenchendo a coluna principal em vez do corpo inteiro do modal.
    const corpo = colPrincipal;

    const aviso = document.createElement("p");
    aviso.className = "hint";
    aviso.innerText = "Participantes daqui aparecem como alvo no botão \"Usar\" de arma dos jogadores. Encerre o combate quando a cena acabar.";
    corpo.appendChild(aviso);

    const listaParticipantes = document.createElement("div");
    listaParticipantes.style.display = "flex";
    listaParticipantes.style.flexDirection = "column";
    listaParticipantes.style.gap = "8px";
    listaParticipantes.style.margin = "10px 0";
    corpo.appendChild(listaParticipantes);

    function renderParticipantes() {
        const participantes = (estado.combateAtivoCache && estado.combateAtivoCache.participantes) || {};
        const ids = Object.keys(participantes);
        listaParticipantes.innerHTML = "";
        if (!ids.length) {
            listaParticipantes.innerHTML = `<p class="hint">Nenhum participante no combate ainda.</p>`;
            return;
        }
        ids.forEach(pid => {
            const p = participantes[pid];
            const linha = document.createElement("div");
            linha.className = "npc-card";
            linha.style.flexDirection = "row";
            linha.style.alignItems = "center";
            linha.style.justifyContent = "space-between";
            linha.innerHTML = `<span>${p.tipo === "ficha" ? "🧑" : "👤"} ${escapeHtml(p.nome)} <span class="entity-sub">(${p.tipo === "ficha" ? "jogador" : "NPC"})</span></span>`;
            const btnRemover = document.createElement("button");
            btnRemover.className = "btn-red"; btnRemover.type = "button"; btnRemover.innerText = "Remover";
            btnRemover.addEventListener("click", async () => { await removerParticipanteCombate(pid); });
            linha.appendChild(btnRemover);
            listaParticipantes.appendChild(linha);
        });
    }
    renderParticipantes();

    // ---- Adicionar ficha de jogador ----
    const secaoFicha = document.createElement("div");
    secaoFicha.className = "section-header";
    secaoFicha.innerText = "Adicionar ficha de jogador";
    corpo.appendChild(secaoFicha);
    const selectFichaAdd = criarSelectFichas(false);
    const btnAddFicha = document.createElement("button");
    btnAddFicha.className = "btn-lime"; btnAddFicha.type = "button"; btnAddFicha.innerText = "+ Adicionar ao combate";
    btnAddFicha.addEventListener("click", async () => {
        if (!selectFichaAdd.value) { toast("Escolha uma ficha.", "erro"); return; }
        const jaEsta = Object.values((estado.combateAtivoCache && estado.combateAtivoCache.participantes) || {}).some(p => p.tipo === "ficha" && p.refId === selectFichaAdd.value);
        if (jaEsta) { toast("Essa ficha já está no combate.", "erro"); return; }
        const resultado = await adicionarParticipanteCombate({ tipo: "ficha", refId: selectFichaAdd.value, nome: nomeDeFicha(selectFichaAdd.value) });
        toast(resultado && resultado.entrouComIniciativa
            ? `Jogador adicionado ao combate já em andamento — iniciativa ${resultado.iniciativa}, já entrou na fila.`
            : "Jogador adicionado ao combate.");
    });
    corpo.append(selectFichaAdd, btnAddFicha);

    // ---- Adicionar NPC já salvo ----
    const secaoNpcSalvo = document.createElement("div");
    secaoNpcSalvo.className = "section-header";
    secaoNpcSalvo.innerText = "Adicionar NPC salvo";
    corpo.appendChild(secaoNpcSalvo);
    const selectNpcAdd = document.createElement("select");
    selectNpcAdd.innerHTML = '<option value="">-- escolha --</option>';
    ouvirNpcs((npcs) => {
        const valorAtual = selectNpcAdd.value;
        selectNpcAdd.innerHTML = '<option value="">-- escolha --</option>';
        npcs.forEach(npc => {
            const opt = document.createElement("option");
            opt.value = npc.id;
            opt.innerText = npc.nome;
            selectNpcAdd.appendChild(opt);
        });
        selectNpcAdd.value = valorAtual;
    });
    const btnAddNpc = document.createElement("button");
    btnAddNpc.className = "btn-lime"; btnAddNpc.type = "button"; btnAddNpc.innerText = "+ Adicionar ao combate";
    btnAddNpc.addEventListener("click", async () => {
        if (!selectNpcAdd.value) { toast("Escolha um NPC.", "erro"); return; }
        const jaEsta = Object.values((estado.combateAtivoCache && estado.combateAtivoCache.participantes) || {}).some(p => p.tipo === "npc" && p.refId === selectNpcAdd.value);
        if (jaEsta) { toast("Esse NPC já está no combate.", "erro"); return; }
        const nomeOpt = selectNpcAdd.options[selectNpcAdd.selectedIndex].innerText;
        const resultado = await adicionarParticipanteCombate({ tipo: "npc", refId: selectNpcAdd.value, nome: nomeOpt });
        toast(resultado && resultado.entrouComIniciativa
            ? `NPC adicionado ao combate já em andamento — iniciativa ${resultado.iniciativa}, já entrou na fila.`
            : "NPC adicionado ao combate.");
    });
    corpo.append(selectNpcAdd, btnAddNpc);

    // ---- Criar novo NPC direto no combate ----
    // O formulário completo (nome, atributos, perícias, proteção etc.)
    // fica escondido até o Mestre clicar no botão — evita que o
    // Gerenciador de Combate fique poluído quando ele só quer
    // adicionar participantes já existentes.
    const secaoNovoNpc = document.createElement("div");
    secaoNovoNpc.className = "section-header";
    secaoNovoNpc.innerText = "Criar novo NPC";
    corpo.appendChild(secaoNovoNpc);

    const btnToggleNovoNpc = document.createElement("button");
    btnToggleNovoNpc.className = "btn-ghost";
    btnToggleNovoNpc.type = "button";
    const atualizarTextoToggle = () => {
        btnToggleNovoNpc.innerText = estado.combateNpcFormVisivel
            ? "− Fechar formulário de novo NPC"
            : "+ Criar novo NPC (entra direto no combate)";
    };
    atualizarTextoToggle();
    corpo.appendChild(btnToggleNovoNpc);

    const areaNovoNpcCombate = document.createElement("div");
    areaNovoNpcCombate.style.display = estado.combateNpcFormVisivel ? "block" : "none";
    areaNovoNpcCombate.style.marginTop = "10px";
    corpo.appendChild(areaNovoNpcCombate);

    const mostrarFormNovoNpcCombate = () => {
        areaNovoNpcCombate.innerHTML = "";
        montarFormularioNpcDetalhado(areaNovoNpcCombate, null, async (novoId, nome) => {
            if (novoId) {
                const resultado = await adicionarParticipanteCombate({ tipo: "npc", refId: novoId, nome });
                toast(resultado && resultado.entrouComIniciativa
                    ? `${nome} criado e adicionado ao combate já em andamento — iniciativa ${resultado.iniciativa}, já entrou na fila.`
                    : `${nome} criado e adicionado ao combate.`);
            }
            mostrarFormNovoNpcCombate();
        });
    };
    if (estado.combateNpcFormVisivel) mostrarFormNovoNpcCombate();

    btnToggleNovoNpc.addEventListener("click", () => {
        estado.combateNpcFormVisivel = !estado.combateNpcFormVisivel;
        areaNovoNpcCombate.style.display = estado.combateNpcFormVisivel ? "block" : "none";
        atualizarTextoToggle();
        if (estado.combateNpcFormVisivel && !areaNovoNpcCombate.hasChildNodes()) {
            mostrarFormNovoNpcCombate();
        }
    });

    // ---- Iniciativa / ordem de turnos ----
    const secaoIniciativa = document.createElement("div");
    secaoIniciativa.className = "section-header";
    secaoIniciativa.innerText = "Iniciativa";
    corpo.appendChild(secaoIniciativa);

    const avisoIniciativa = document.createElement("p");
    avisoIniciativa.className = "hint";
    avisoIniciativa.innerText = "Ao iniciar, todo mundo na lista de participantes acima rola 1d20 + Agilidade automaticamente. Quem tiver o maior resultado age primeiro. Cada personagem ganha 1 ação por turno + 1 ação extra a cada 5 pontos de Velocidade Total.";
    corpo.appendChild(avisoIniciativa);

    const listaIniciativa = document.createElement("div");
    listaIniciativa.style.display = "flex";
    listaIniciativa.style.flexDirection = "column";
    listaIniciativa.style.gap = "6px";
    listaIniciativa.style.margin = "10px 0";
    corpo.appendChild(listaIniciativa);

    function renderIniciativa() {
        const { ativo, ordemTurnos = [], participantes = {}, turnoAtual, rodada } = estado.combateAtivoCache || {};
        listaIniciativa.innerHTML = "";
        if (!ativo || !ordemTurnos.length) {
            listaIniciativa.innerHTML = `<p class="hint">Combate ainda não iniciado.</p>`;
            return;
        }
        const cabecalho = document.createElement("p");
        cabecalho.className = "eyebrow";
        cabecalho.innerText = `Rodada ${rodada || 1}`;
        listaIniciativa.appendChild(cabecalho);
        ordemTurnos.forEach(pid => {
            const p = participantes[pid];
            if (!p) return;
            const linha = document.createElement("div");
            linha.className = "combate-linha" + (pid === turnoAtual ? " combate-linha-ativa" : "");
            const qtdEsquivas = Number(p.esquivasDisponiveis) || 0;
            const badgeEsquiva = qtdEsquivas > 0 ? ` <span title="Tem ${qtdEsquivas} ação(ões) de Esquiva/Bloqueio guardada(s)">🛡️${qtdEsquivas > 1 ? `×${qtdEsquivas}` : ""}</span>` : "";
            const qtdAcoesGuardadas = Number(p.acoesGuardadas) || 0;
            const badgeAcaoGuardada = qtdAcoesGuardadas > 0 ? ` <span title="Tem ${qtdAcoesGuardadas} ação(ões) guardada(s) — pode agir fora do próprio turno">⏳${qtdAcoesGuardadas > 1 ? `×${qtdAcoesGuardadas}` : ""}</span>` : "";
            const temContraAtaque = !!(estado.combateAtivoCache.contraAtaquePendente && estado.combateAtivoCache.contraAtaquePendente[pid]);
            const badgeContraAtaque = temContraAtaque ? ` <span title="Aparou! Tem um contra-ataque imediato guardado (modificador -1)">🗡️</span>` : "";
            const badgeAgarrado = (p.agarrado && p.agarrado.ativo)
                ? ` <span class="mod-pill negativo" title="Agarrado por ${escapeHtml(p.agarrado.porNome)} — golpes de alcance médio/longo bloqueados, dano pela metade">🔗 Agarrado</span> <button type="button" class="btn-ghost btn-soltar-agarrado" data-soltar-agarrado="${pid}" style="padding:2px 6px;font-size:0.7rem;">Soltar</button>`
                : "";
            const badgeAlcance = (p.alcanceLimitado && p.alcanceLimitado.ativo)
                ? ` <span class="mod-pill negativo" title="Alcance limitado a ${p.alcanceLimitado.valor} por ${escapeHtml(p.alcanceLimitado.porNome)} — use Retomar alcance pra tirar">📏 Alcance: ${p.alcanceLimitado.valor}</span>`
                : "";
            const badgeDerrubado = (p.derrubado && p.derrubado.ativo)
                ? ` <span class="mod-pill negativo" title="Derrubado por ${escapeHtml(p.derrubado.porNome)} — dificuldade pra ser acertado cai -3; gasta 1 ação pra se levantar">🔻 Derrubado</span> <button type="button" class="btn-ghost btn-levantar-derrubado" data-levantar-derrubado="${pid}" style="padding:2px 6px;font-size:0.7rem;">Levantar</button>`
                : "";
            const badgeImobilizado = (p.imobilizado && p.imobilizado.ativo)
                ? ` <span class="mod-pill negativo" title="Imobilizado por ${escapeHtml(p.imobilizado.porNome)} — não consegue atacar nem se mover; teste Destreza (dificuldade ${p.imobilizado.dificuldadeEscape}) no próprio turno pra se libertar">🔒 Imobilizado</span> <button type="button" class="btn-ghost btn-libertar-imobilizado" data-libertar-imobilizado="${pid}" style="padding:2px 6px;font-size:0.7rem;">Testar Destreza</button>`
                : "";
            // Desacordado (Jiu Jitsu nível 3 — ver definirDesacordado em
            // mestre.js): sem teste de auto-libertação, então o único
            // jeito de tirar é o Mestre clicar em "Acordar" aqui.
            const badgeDesacordado = (p.desacordado && p.desacordado.ativo)
                ? ` <span class="mod-pill negativo" title="Desacordado por ${escapeHtml(p.desacordado.porNome)} (Jiu Jitsu nível 3) — inconsciente, não age nem se defende">💤 Desacordado</span> <button type="button" class="btn-ghost btn-acordar-desacordado" data-acordar-desacordado="${pid}" style="padding:2px 6px;font-size:0.7rem;">Acordar</button>`
                : "";
            // Ossos quebrados (Jiu Jitsu níveis 4/5 — ver
            // definirOssosQuebrados em mestre.js): fica só como nota pro
            // Mestre aplicar a penalidade nos testes físicos seguintes;
            // não some sozinho (sem cura automática no sistema), então
            // tem um botão "Curar" pro Mestre limpar quando fizer sentido
            // na narrativa (primeiros socorros, cura, fim de cena etc.).
            const badgeOssosQuebrados = (p.ossosQuebrados && p.ossosQuebrados.ativo)
                ? ` <span class="mod-pill negativo" title="Ossos quebrados por ${escapeHtml(p.ossosQuebrados.porNome)} — reduz ${p.ossosQuebrados.pontosPenalidade} ponto(s) qualquer ação física (a critério do Mestre)${p.ossosQuebrados.arrastaSomente ? "; ambas as pernas quebradas — só dá pra se arrastar, testando Tolerância dificuldade 15" : (p.ossosQuebrados.pernasQuebradas >= 1 ? "; perna quebrada — impossibilita correr" : "")}">🦴 Ossos quebrados</span> <button type="button" class="btn-ghost btn-curar-ossos" data-curar-ossos="${pid}" style="padding:2px 6px;font-size:0.7rem;">Curar</button>`
                : "";
            // Disparar e Avançar só é acionável aqui pro NPC que o Mestre
            // estiver "atuando como" no momento (estado.modoNpc) — precisa dos
            // dados de inventário/perícia daquele personagem carregados
            // como estado.fichaAtual, igual as outras manobras de combate.
            const podeDispararAvancarNpc = estado.modoNpc && pid === npcParticipanteIdCombate() && p.dispararAvancarDisponivel && !p.dispararAvancarUsado;
            const botaoDispararAvancar = podeDispararAvancarNpc
                ? ` <button type="button" class="btn-ghost btn-disparar-avancar-cqc" data-disparar-avancar-cqc="${pid}" style="padding:2px 6px;font-size:0.7rem;" title="CQC nível 4 — 2 disparos com pistola, fora da ordem de turno">🔫 Disparar e Avançar</button>`
                : "";
            const badgeSaude = badgeEstadoSaudeCombate(p);
            const badgeEnergia = badgeEstadoEnergiaCombate(p);
            const badgeStatus = badgeStatusAtivosCombate(p);
            // Infecção (Complicações de ferimentos — manual): flag
            // persistente, agora derivada do sistema de feridas (ver
            // sincronizarFlagInfeccaoAgregada em saude.js). Etapa 5 do
            // plano: "Testar Infecção" e "Tratar" saíram daqui — a
            // primeira mora na aba Saúde, vinculada à ferida específica
            // (abrirModalTestarInfeccaoFerida em ficha.js); a segunda
            // deixou de existir como ação solta (o que fecha a infecção
            // agora é tratar a ferida em si, não um botão de limpar flag).
            // O badge continua só como indicador visual pro Mestre
            // acompanhar durante o combate, sem nenhuma ação vinculada.
            const badgeInfeccao = (p.infeccao && p.infeccao.ativo)
                ? ` <span class="mod-pill negativo" title="Tempo de repouso necessário +50% até tratamento médico${p.infeccao.garantida ? " (infecção garantida)" : ""}${p.infeccao.origem ? ` — ${escapeHtml(p.infeccao.origem)}` : ""}">🦠 Infectado</span>`
                : "";
            const badgeIniciativaTravada = p.iniciativaTravada
                ? ` <span class="mod-pill negativo" title="Tirou 1 no d20 da iniciativa — perde esse turno inteiro (0 ações). Ao encerrar o turno, rerrola automaticamente e reordena a fila.">🎲1 Perdeu o turno</span>`
                : "";
            const acaoExtraCQCTexto = Number(p.acoesExtraCQCMax) > 0 ? ` <span title="CQC nível 5 (Agente Impossível) — ação extra só pra rolagens de CQC">🥋 ${p.acoesExtraCQC}/${p.acoesExtraCQCMax} ação CQC</span>` : "";
            linha.innerHTML = `
                <span class="combate-nome">${escapeHtml(p.nome)}${badgeEsquiva}${badgeAcaoGuardada}${badgeContraAtaque}${badgeAgarrado}${badgeAlcance}${badgeDerrubado}${badgeImobilizado}${badgeDesacordado}${badgeOssosQuebrados}${botaoDispararAvancar}${badgeSaude}${badgeEnergia}${badgeStatus}${badgeInfeccao}${badgeIniciativaTravada}</span>
                <span>Iniciativa ${p.iniciativa} (1d20:${p.rolagemBruta} + Agi ${p.modAgilidade}${p.bonusCQCIniciativa ? " + 1 CQC nível 2" : ""}${p.bonusCobraKaiIniciativa ? ` + ${p.bonusCobraKaiIniciativa} Cobra Kai` : ""})</span>
                <span>${p.pv}/${p.pvMax} PV</span>
                <span>${p.acoes}/${p.acoesMax} ações${acaoExtraCQCTexto}</span>
            `;
            const btnSoltar = linha.querySelector("[data-soltar-agarrado]");
            if (btnSoltar) {
                btnSoltar.addEventListener("click", async (e) => {
                    e.stopPropagation();
                    await soltarAgarrado(pid);
                });
            }
            const btnLevantar = linha.querySelector("[data-levantar-derrubado]");
            if (btnLevantar) {
                btnLevantar.addEventListener("click", async (e) => {
                    e.stopPropagation();
                    await tentarLevantarDerrubado(pid);
                });
            }
            const btnLibertar = linha.querySelector("[data-libertar-imobilizado]");
            if (btnLibertar) {
                btnLibertar.addEventListener("click", async (e) => {
                    e.stopPropagation();
                    await tentarLibertarImobilizado(pid);
                });
            }
            const btnAcordar = linha.querySelector("[data-acordar-desacordado]");
            if (btnAcordar) {
                btnAcordar.addEventListener("click", async (e) => {
                    e.stopPropagation();
                    await soltarDesacordado(pid);
                });
            }
            const btnCurarOssos = linha.querySelector("[data-curar-ossos]");
            if (btnCurarOssos) {
                btnCurarOssos.addEventListener("click", async (e) => {
                    e.stopPropagation();
                    await curarOssosQuebrados(pid);
                });
            }
            const btnDispararAvancar = linha.querySelector("[data-disparar-avancar-cqc]");
            if (btnDispararAvancar) {
                btnDispararAvancar.addEventListener("click", (e) => {
                    e.stopPropagation();
                    abrirModalDispararAvancar();
                });
            }
            listaIniciativa.appendChild(linha);
        });
    }
    renderIniciativa();

    const btnIniciarIniciativa = document.createElement("button");
    btnIniciarIniciativa.className = "btn-lime"; btnIniciarIniciativa.type = "button";
    btnIniciarIniciativa.innerText = "Iniciar Combate (rolar iniciativa)";
    btnIniciarIniciativa.addEventListener("click", async () => {
        try {
            // CQC nível 2 e nível 4: antes de rolar, oferece o +1 de
            // iniciativa (nível 2) e a reserva de ação pra "Disparar e
            // Avançar" (nível 4) — os dois são condicionais a uma
            // escolha narrativa, então pergunta via checkbox em vez de
            // aplicar sozinho (ver participantesElegiveisCQCIniciativa
            // em mestre.js).
            //
            // CQC nível 5 ("Agente Impossível"): diferente dos outros
            // dois, é SEMPRE ativo pra quem tem o nível — sem checkbox,
            // sem escolha. Reaproveita a mesma lista `elegiveis` (já
            // inclui nivel >= 2, então nivel >= 5 também) pra montar o
            // mapa automaticamente.
            const elegiveis = await participantesElegiveisCQCIniciativa();
            let bonusMap = {};
            let dispararMap = {};
            if (elegiveis.length) {
                const resultado = await abrirModalBonusIniciativaCQC(elegiveis);
                if (resultado === null) return; // Mestre cancelou
                bonusMap = resultado.bonusMap;
                dispararMap = resultado.dispararMap;
            }
            const acaoExtraCQCMap = {};
            elegiveis.filter(e => e.nivel >= 5).forEach(e => { acaoExtraCQCMap[e.id] = true; });
            await iniciarIniciativaCombate(bonusMap, dispararMap, acaoExtraCQCMap);
            toast("Combate iniciado! Iniciativa rolada para todos.");
        } catch (e) {
            toast(e.message || "Falha ao iniciar o combate.", "erro");
        }
    });

    const btnAvancarTurno = document.createElement("button");
    btnAvancarTurno.className = "btn-blue"; btnAvancarTurno.type = "button";
    btnAvancarTurno.innerText = "Avançar Turno →";
    btnAvancarTurno.addEventListener("click", async () => {
        try {
            const { nome, notasStatus } = await avancarTurnoCombate();
            await resetarDisparosTurno(); // zera o Recuo acumulado junto com a virada de turno
            toast(`Turno de ${nome}.`);
            (notasStatus || []).forEach(nota => toast(nota, "erro"));
        } catch (e) {
            toast(e.message || "Falha ao avançar o turno.", "erro");
        }
    });

    corpo.append(btnIniciarIniciativa, btnAvancarTurno);

    // ---- Encerrar combate ----
    const secaoEncerrar = document.createElement("div");
    secaoEncerrar.className = "section-header";
    secaoEncerrar.innerText = "Fim de cena";
    corpo.appendChild(secaoEncerrar);
    const btnEncerrar = document.createElement("button");
    btnEncerrar.className = "btn-red"; btnEncerrar.type = "button"; btnEncerrar.innerText = "Encerrar Combate";
    btnEncerrar.addEventListener("click", async () => {
        if (!confirm("Remover todos os participantes do combate ativo?")) return;
        await encerrarCombate();
        toast("Combate encerrado.");
    });
    corpo.appendChild(btnEncerrar);
}
