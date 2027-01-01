// CHUVA DE NEON — selecao-alvos (recortado do antigo ficha.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { resolverAtaque } from "../inventario/resolver-ataque.js?v=20270101-concentracao1";
import { modificadoresOcasionaisDaPericia, modificadoresOcasionaisDoAlvo } from "../ficha/regras-modificadores.js?v=20270101-concentracao1";
import { TIPOS_DANO, ehArma, ehArmaDeFogo, LOCAIS_MIRA, difModLocalMira } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { listaArmasInventario } from "../inventario/regras-inventario.js?v=20270101-concentracao1";
import { marcarDispararAvancarUsado } from "../mestre/combate-turnos.js?v=20270101-concentracao1";
import { el, toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { modificadoresAtuais, escapeHtml } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { htmlCheckboxesOcasionais, lerDeltaOcasionais, htmlCheckboxesOcasionaisDificuldade, lerDeltaOcasionaisDificuldade, ocasionaisDificuldadeAcertarDoGolpe, anexarDificuldadeNoCampoExtra, anexarOcasionaisNoCampoExtra } from "../pericias/ocasiao-especial.js?v=20270101-concentracao1";
import { reducaoAcertarDaManobra } from "./manobras-corpo-a-corpo.js?v=20270101-concentracao1";
import { resolverArremessar } from "./manobras-distancia.js?v=20270101-concentracao1";
import { pidDaFichaAberta } from "./turnos-travas.js?v=20270101-concentracao1";
import { htmlCheckboxConcentrado, deltaConcentrado } from "../pericias/concentracao.js?v=20270101-concentracao1";


// Contexto da ação que está esperando o jogador escolher um alvo no
// modal compartilhado #modal-selecionar-alvo (Atacar, Agarrar,
// Desarmar, Derrubar, Delimitar/Retomar alcance, Imobilizar, Imobilizar
// via Jiu Jitsu, Quebrar Ossos via Jiu Jitsu). Cada abrirModalSelecionarAlvo*
// preenche o campo correspondente antes de abrir o modal; só um fica
// preenchido por vez. Exportado como objeto (em vez de variáveis soltas)
// pra configurarModalSelecionarAlvo poder ser movida pra abas/pericias.js
// (Passo 15) e continuar lendo/zerando esses valores dali.
export const contextoAlvo = {
    ataque: null,
    agarrar: null,
    desarmar: null,
    derrubar: null,
    delimitar: null,
    retomar: null,
    imobilizar: null,
    imobilizarJJ: null,
    quebrarOssosJJ: null,
};

export function abrirModalSelecionarAlvo(it, modificadoresPlanos) {
    const participantes = (estado.combateAtivoCache && estado.combateAtivoCache.participantes) || {};
    // Não deixa o atacante se selecionar como alvo de si mesmo (ficha OU
    // o NPC que o Mestre estiver controlando no momento).
    const opcoes = Object.entries(participantes).filter(([, p]) =>
        !(p.tipo === "ficha" && p.refId === estado.fichaAtualId) &&
        !(estado.modoNpc && p.tipo === "npc" && p.refId === estado.npcAtualId)
    );
    if (!opcoes.length) { toast("Não há outros participantes no combate pra atacar.", "erro"); return; }
    // NPCs primeiro, jogadores (fichas) por último — evita miss-click
    // atacando o colega sem querer, já que jogadores costumam ser o
    // "alvo padrão" mais raro em combate (a maioria dos ataques é
    // contra NPC). Mantém a ordem original dentro de cada grupo.
    opcoes.sort(([, a], [, b]) => (a.tipo === "ficha" ? 1 : 0) - (b.tipo === "ficha" ? 1 : 0));

    // Dificuldade: Acertar (ver regras.js/listaAlvosModificador) —
    // junta os dois alvos possíveis (geral "dificuldade:acertar" +
    // específico da perícia deste golpe, ex.: Especialização em Lâminas
    // Curtas cobrindo faca/adaga) numa lista só, igual ocasionaisPericia
    // acima, mas mirando a DIFICULDADE do ataque em vez da rolagem.
    const ocasionaisDificuldadeAcertar = [
        ...modificadoresOcasionaisDoAlvo(estado.fichaAtual, "dificuldade:acertar"),
        ...modificadoresOcasionaisDoAlvo(estado.fichaAtual, `dificuldade:acertar:pericia:${it.periciaUso}`)
    ];
    contextoAlvo.ataque = { item: it, modificadoresPlanos, ocasionaisPericia: modificadoresOcasionaisDaPericia(estado.fichaAtual, it.periciaUso), ocasionaisDificuldadeAcertar };
    el.alvoTitulo.innerText = `Atacar com ${it.nome}`;
    el.alvoSelect.innerHTML = "";
    opcoes.forEach(([pid, p]) => {
        const opt = document.createElement("option");
        opt.value = pid;
        opt.innerText = `${p.nome} (${p.tipo === "ficha" ? "jogador" : "NPC"})`;
        el.alvoSelect.appendChild(opt);
    });

    // Golpes Mirados (manual): todo golpe pode ser mirado — a Cabeça
    // muda de dificuldade conforme o tipo de golpe (arma de fogo x
    // corpo a corpo/arma branca), mas continua disponível pros dois —
    // ver LOCAIS_MIRA/difModLocalMira em dados-manual.js.
    const ehFogoItem = ehArma(it.tag) && ehArmaDeFogo(it.periciaUso) && !(it.arma && it.arma.desarmado);
    // Dano extra (arma branca — ver campo "Tipo de dano extra" no modal
    // de criação de item): se o item tem os dois tipos cadastrados,
    // oferece a escolha AQUI, junto do resto das opções do golpe — o
    // valor do dano não muda, só o tipo (afeta redução de armadura e
    // regras específicas por tipo).
    const tipoDanoExtraItem = (it.arma && it.arma.tipoDanoExtra) || null;
    const seletorTipoDanoHtml = tipoDanoExtraItem ? `
        <label for="alvo-tipo-dano-select">Tipo de dano</label>
        <select id="alvo-tipo-dano-select">
            <option value="padrao">${escapeHtml(TIPOS_DANO.find(t => t.key === it.arma.tipoDano)?.label || it.arma.tipoDano)} (padrão)</option>
            <option value="extra">${escapeHtml(TIPOS_DANO.find(t => t.key === tipoDanoExtraItem)?.label || tipoDanoExtraItem)}</option>
        </select>
    ` : "";
    // Ocasião Especial da perícia usada neste golpe (ver regras.js —
    // ex.: especialização em Boxe com +1 situacional): oferece o checkbox
    // aqui mesmo, na hora de atacar, em vez de obrigar o jogador a ir na
    // aba Perícias marcar antes. Vem pré-marcado com o estado atual
    // (`o.ativo`) só pra refletir o que já está ligado; o estado final
    // de cada um (ligado ou não nesta rolagem) é lido e aplicado direto
    // no ataque em alvoConfirmar, além de persistido pra ficar
    // consistente com a aba Perícias depois.
    const concentradoHtml = htmlCheckboxConcentrado(it.periciaUso);
    const ocasionaisHtml = contextoAlvo.ataque.ocasionaisPericia.length ? `
        <div class="pericia-ocasionais" style="margin-top:10px;">
            ${contextoAlvo.ataque.ocasionaisPericia.map((o, idx) => `
                <label class="checkbox-inline" style="margin-top:4px;">
                    <input type="checkbox" class="alvo-ocasional-check" data-idx="${idx}" ${o.ativo ? "checked" : ""}>
                    ${escapeHtml(o.origem)} (${o.valor >= 0 ? "+" : ""}${o.valor} em ${escapeHtml(it.periciaUso)})
                </label>
            `).join("")}
        </div>
    ` : "";
    // Dificuldade: Acertar em Ocasião Especial (ver comentário acima, na
    // montagem de ocasionaisDificuldadeAcertar) — mesmo padrão visual de
    // ocasionaisHtml, mas o rótulo mostra "dificuldade -X" (convenção já
    // usada em pericias.js) em vez de "+X na rolagem", já que este alvo
    // não soma na rolagem, desconta da dificuldade do golpe.
    const ocasionaisDificuldadeHtml = ocasionaisDificuldadeAcertar.length ? `
        <div class="pericia-ocasionais" style="margin-top:10px;">
            ${ocasionaisDificuldadeAcertar.map((o, idx) => `
                <label class="checkbox-inline" style="margin-top:4px;">
                    <input type="checkbox" class="alvo-ocasional-dificuldade-check" data-idx="${idx}" ${o.ativo ? "checked" : ""}>
                    ${escapeHtml(o.origem)} (dificuldade ${o.valor >= 0 ? "-" : "+"}${Math.abs(o.valor)})
                </label>
            `).join("")}
        </div>
    ` : "";
    el.alvoCampoExtra.style.display = "block";
    el.alvoCampoExtra.innerHTML = `
        ${seletorTipoDanoHtml}
        <label for="alvo-local-mira-select">Mirar em</label>
        <select id="alvo-local-mira-select">
            ${LOCAIS_MIRA.map(l => {
                const dif = difModLocalMira(l, ehFogoItem);
                return `<option value="${l.key}">${escapeHtml(l.label)}${dif ? ` (dificuldade +${dif})` : ""}</option>`;
            }).join("")}
        </select>
        ${ehFogoItem ? `
        <label for="alvo-movimento-select" style="margin-top:10px;">Movimento (combate à distância)</label>
        <select id="alvo-movimento-select">
            <option value="nenhum">Nenhum</option>
            <option value="alvoMovimento">Alvo em movimento (-2)</option>
            <option value="alvoCarro">Alvo dentro de carro em movimento (-3)</option>
            <option value="ambosMovimento">Ambos em movimento (-4)</option>
        </select>
        <label class="checkbox-inline" style="margin-top:10px;">
            <input type="checkbox" id="alvo-escuro-check"> Escuro / mira às cegas (-5 no ataque)
        </label>
        <label class="checkbox-inline" style="margin-top:6px;">
            <input type="checkbox" id="alvo-queima-roupa-check"> Tiro à queima-roupa em alvo dominado/agarrado (dano quadruplicado)
        </label>
        <label for="alvo-combatentes-input" style="margin-top:10px;">Combatentes adicionais na linha de tiro (+1 dificuldade cada)</label>
        <input type="number" id="alvo-combatentes-input" min="0" step="1" value="0">
        ` : ""}
        ${ocasionaisHtml}
        ${concentradoHtml}
        ${ocasionaisDificuldadeHtml}
    `;
    el.modalSelecionarAlvo.classList.add("active");
}

// Preenche o <select> de alvos do modal compartilhado — usado por todas
// as variantes (ataque, Agarrar, Delimitar/Retomar alcance).
function preencherOpcoesDeAlvo() {
    const participantes = (estado.combateAtivoCache && estado.combateAtivoCache.participantes) || {};
    const opcoes = Object.entries(participantes).filter(([, p]) =>
        !(p.tipo === "ficha" && p.refId === estado.fichaAtualId) &&
        !(estado.modoNpc && p.tipo === "npc" && p.refId === estado.npcAtualId)
    );
    // NPCs primeiro, jogadores por último — mesma lógica de
    // abrirModalSelecionarAlvo, evita miss-click no colega.
    opcoes.sort(([, a], [, b]) => (a.tipo === "ficha" ? 1 : 0) - (b.tipo === "ficha" ? 1 : 0));
    el.alvoSelect.innerHTML = "";
    opcoes.forEach(([pid, p]) => {
        const opt = document.createElement("option");
        opt.value = pid;
        opt.innerText = `${p.nome} (${p.tipo === "ficha" ? "jogador" : "NPC"})`;
        el.alvoSelect.appendChild(opt);
    });
    return opcoes.length;
}

// Mesma modal de seleção de alvo, reaproveitada pra manobra "Agarrar"
// (contexto separado de contextoAlvo.ataque, já que não usa item de arma).
export function abrirModalSelecionarAlvoAgarrar(nomePericia, modificador) {
    el.alvoTitulo.innerText = `Agarrar com ${nomePericia}`;
    el.alvoCampoExtra.style.display = "none";
    el.alvoCampoExtra.innerHTML = "";
    const ocasionais = anexarOcasionaisNoCampoExtra(nomePericia);
    const ocasionaisDif = anexarDificuldadeNoCampoExtra(nomePericia);
    contextoAlvo.agarrar = { nomePericia, modificador, ocasionais, ocasionaisDif };
    if (!preencherOpcoesDeAlvo()) { toast("Não há outros participantes no combate pra agarrar.", "erro"); contextoAlvo.agarrar = null; return; }
    el.modalSelecionarAlvo.classList.add("active");
}

// Mesma modal de seleção de alvo, reaproveitada pra manobra "Desarmar"
// (contexto separado, igual Agarrar — sem campo extra, só escolhe o alvo).
export function abrirModalSelecionarAlvoDesarmar(nomePericia, modificador) {
    el.alvoTitulo.innerText = `Desarmar com ${nomePericia}`;
    el.alvoCampoExtra.style.display = "none";
    el.alvoCampoExtra.innerHTML = "";
    const ocasionais = anexarOcasionaisNoCampoExtra(nomePericia);
    const ocasionaisDif = anexarDificuldadeNoCampoExtra(nomePericia);
    contextoAlvo.desarmar = { nomePericia, modificador, ocasionais, ocasionaisDif };
    if (!preencherOpcoesDeAlvo()) { toast("Não há outros participantes no combate pra desarmar.", "erro"); contextoAlvo.desarmar = null; return; }
    el.modalSelecionarAlvo.classList.add("active");
}

// Mesma modal de seleção de alvo, reaproveitada pra manobra "Derrubar"
// (contexto separado, igual Agarrar/Desarmar). CQC nível 2 ("derrubar
// uma vez. Causa dano contundente Destreza D") é condicional a estar
// avançando contra um oponente armado pra derrubá-lo — não dá pra
// detectar isso automaticamente, então aparece como checkbox no campo
// extra da modal (mesma ideia de abrirModalBonusIniciativaCQC pra
// iniciativa), só quando o personagem TEM o nível.
export function abrirModalSelecionarAlvoDerrubar(nomePericia, modificador, nivelCQC = 0) {
    el.alvoTitulo.innerText = `Derrubar com ${nomePericia}`;
    if (nivelCQC >= 2) {
        el.alvoCampoExtra.style.display = "block";
        el.alvoCampoExtra.innerHTML = `
            <label style="display:flex;align-items:flex-start;gap:6px;">
                <input type="checkbox" id="alvo-cqc-derrubar-check">
                <span>Avançando contra oponente armado pra derrubá-lo (CQC nível ${nivelCQC}) — causa dano contundente extra (Destreza escala D) se acertar</span>
            </label>
        `;
    } else {
        el.alvoCampoExtra.style.display = "none";
        el.alvoCampoExtra.innerHTML = "";
    }
    const ocasionais = anexarOcasionaisNoCampoExtra(nomePericia);
    const ocasionaisDif = anexarDificuldadeNoCampoExtra(nomePericia);
    contextoAlvo.derrubar = { nomePericia, modificador, ocasionais, ocasionaisDif };
    if (!preencherOpcoesDeAlvo()) { toast("Não há outros participantes no combate pra derrubar.", "erro"); contextoAlvo.derrubar = null; return; }
    el.modalSelecionarAlvo.classList.add("active");
}

// "Imobilizar" (CQC nível 4, manual pg. 23 — ver MANOBRA_IMOBILIZAR_CQC
// em dados-manual.js): só faz sentido contra quem JÁ está Derrubado
// ("Após derrubar pode imobilizar o alvo"), então a lista de alvos é
// filtrada aqui em vez de reaproveitar preencherOpcoesDeAlvo() (que
// mostra todo mundo).
export function abrirModalSelecionarAlvoImobilizar(nomePericia, modificador) {
    const participantes = (estado.combateAtivoCache && estado.combateAtivoCache.participantes) || {};
    const opcoes = Object.entries(participantes).filter(([, p]) => p.derrubado && p.derrubado.ativo);
    if (!opcoes.length) { toast("Ninguém no combate está Derrubado agora — Imobilizar só funciona depois de Derrubar o alvo.", "erro"); return; }

    el.alvoTitulo.innerText = `Imobilizar com ${nomePericia}`;
    el.alvoCampoExtra.style.display = "none";
    el.alvoCampoExtra.innerHTML = "";
    const ocasionais = anexarOcasionaisNoCampoExtra(nomePericia);
    const ocasionaisDif = anexarDificuldadeNoCampoExtra(nomePericia);
    contextoAlvo.imobilizar = { nomePericia, modificador, ocasionais, ocasionaisDif };
    el.alvoSelect.innerHTML = "";
    opcoes.forEach(([pid, p]) => {
        const opt = document.createElement("option");
        opt.value = pid;
        opt.innerText = `${p.nome} (Derrubado)`;
        el.alvoSelect.appendChild(opt);
    });
    el.modalSelecionarAlvo.classList.add("active");
}

// "Imobilizar (Jiu Jitsu)" (Jiu Jitsu nível 2, manual pg. 22 — ver
// MANOBRA_IMOBILIZAR_JIUJITSU em dados-manual.js): mesma ideia de
// abrirModalSelecionarAlvoImobilizar acima (só quem está Derrubado),
// mas com um campo extra pra oferecer o checkbox "Desacordar" (Jiu
// Jitsu nível 3) quando o personagem tem o nível.
export function abrirModalSelecionarAlvoImobilizarJJ(nomeBase, modificador, nivelJJ) {
    const participantes = (estado.combateAtivoCache && estado.combateAtivoCache.participantes) || {};
    const opcoes = Object.entries(participantes).filter(([, p]) => p.derrubado && p.derrubado.ativo);
    if (!opcoes.length) { toast("Ninguém no combate está Derrubado agora — Imobilizar só funciona depois de Derrubar o alvo.", "erro"); return; }

    el.alvoTitulo.innerText = `Imobilizar (Jiu Jitsu) com ${nomeBase}`;
    if (Number(nivelJJ) >= 3) {
        el.alvoCampoExtra.style.display = "block";
        el.alvoCampoExtra.innerHTML = `
            <label style="display:flex;align-items:flex-start;gap:6px;">
                <input type="checkbox" id="alvo-jj-desacordar-check">
                <span>Desacordar o alvo em vez de só imobilizar (Jiu Jitsu nível 3) — inconsciente, sem teste pra se libertar sozinho</span>
            </label>
        `;
    } else {
        el.alvoCampoExtra.style.display = "none";
        el.alvoCampoExtra.innerHTML = "";
    }
    const ocasionais = anexarOcasionaisNoCampoExtra(nomeBase);
    const ocasionaisDif = anexarDificuldadeNoCampoExtra(nomeBase);
    contextoAlvo.imobilizarJJ = { nomeBase, modificador, nivelJJ, ocasionais, ocasionaisDif };
    el.alvoSelect.innerHTML = "";
    opcoes.forEach(([pid, p]) => {
        const opt = document.createElement("option");
        opt.value = pid;
        opt.innerText = `${p.nome} (Derrubado)`;
        el.alvoSelect.appendChild(opt);
    });
    el.modalSelecionarAlvo.classList.add("active");
}

// "Quebrar ossos" (Jiu Jitsu níveis 4/5, manual pg. 22 — ver
// MANOBRA_QUEBRAR_OSSOS_JIUJITSU em dados-manual.js): só faz sentido
// contra quem EU já estou imobilizando agora ("Com o alvo imobilizado
// [...]") — filtra por imobilizado.porPid === meuPid, diferente de
// Imobilizar (CQC/Jiu Jitsu) que filtra por Derrubado.
export function abrirModalQuebrarOssosJJ(modificadorNaoUsado, nivelJJ) {
    const participantes = (estado.combateAtivoCache && estado.combateAtivoCache.participantes) || {};
    const meuPid = pidDaFichaAberta();
    const opcoes = Object.entries(participantes).filter(([, p]) => p.imobilizado && p.imobilizado.ativo && meuPid && p.imobilizado.porPid === meuPid);
    if (!opcoes.length) { toast("Você precisa estar Imobilizando alguém agora pra Quebrar ossos.", "erro"); return; }

    contextoAlvo.quebrarOssosJJ = { nivelJJ };
    el.alvoTitulo.innerText = "Quebrar ossos (Jiu Jitsu)";
    el.alvoCampoExtra.style.display = "block";
    el.alvoCampoExtra.innerHTML = Number(nivelJJ) >= 5
        ? `
            <label style="display:flex;align-items:flex-start;gap:6px;">
                <input type="checkbox" id="alvo-jj-membro-inferior-check">
                <span>Atingir um membro inferior (Jiu Jitsu nível 5) — impossibilita correr; ambas as pernas quebradas, só dá pra se arrastar (teste de Tolerância, dificuldade 15)</span>
            </label>
        `
        : "";
    el.alvoSelect.innerHTML = "";
    opcoes.forEach(([pid, p]) => {
        const opt = document.createElement("option");
        opt.value = pid;
        opt.innerText = `${p.nome} (Imobilizado por você)`;
        el.alvoSelect.appendChild(opt);
    });
    el.modalSelecionarAlvo.classList.add("active");
}

// Infecção — Complicações de ferimentos (manual; ver dificuldadeInfeccao
// em regras.js). Etapa 5 do plano: o modal "Testar Infecção" saiu do
// Gerenciador de Combate e virou parte da aba Saúde, vinculado a uma
// FERIDA específica (abrirModalTestarInfeccaoFerida, junto com o resto
// da aba Saúde, mais abaixo neste arquivo) — em vez de um participante
// de combate solto. O caso "aplicar infecção direto, sem teste" (falha
// em Remover Projétil com complicação) já é automático dentro de
// tratarFerida (saude.js), então não precisa mais de um botão dedicado
// aqui.

// CQC nível 2 e nível 4 (manual): checkbox pré-rolagem de iniciativa —
// nível 2 pergunta quem está avançando contra oponentes armados pra
// derrubá-los (+1 na iniciativa); nível 4 (Disparar e Avançar, filtra
// `elegiveis` pra nivel >= 4) pergunta quem vai reservar 1 ação do
// próprio 1º turno pra disparar 2x fora da ordem de turno (ver
// iniciarIniciativaCombate em mestre.js). Só chamada quando
// participantesElegiveisCQCIniciativa() já achou pelo menos 1
// personagem nivel >= 2 — devolve uma Promise que resolve com
// {bonusMap, dispararMap} (mapas {participanteId: true} dos marcados em
// cada seção), ou `null` se o Mestre fechar/cancelar sem confirmar (o
// botão então não rola a iniciativa de ninguém, pra não perder a chance
// de aplicar os bônus).
export function abrirModalBonusIniciativaCQC(elegiveis) {
    return new Promise((resolve) => {
        let modal = document.getElementById("modal-bonus-cqc-iniciativa");
        if (!modal) {
            modal = document.createElement("div");
            modal.id = "modal-bonus-cqc-iniciativa";
            modal.className = "panel combate-painel-jogador";
            document.body.appendChild(modal);
        }
        const linhas = elegiveis.map(e => `
            <label style="display:flex;align-items:center;gap:8px;padding:4px 0;">
                <input type="checkbox" data-cqc-iniciativa="${e.id}">
                <span>${escapeHtml(e.nome)} — CQC nível ${e.nivel}</span>
            </label>
        `).join("");
        const elegiveisNivel4 = elegiveis.filter(e => e.nivel >= 4);
        const linhasNivel4 = elegiveisNivel4.map(e => `
            <label style="display:flex;align-items:center;gap:8px;padding:4px 0;">
                <input type="checkbox" data-cqc-disparar="${e.id}">
                <span>${escapeHtml(e.nome)} — CQC nível ${e.nivel}</span>
            </label>
        `).join("");
        const blocoNivel4 = elegiveisNivel4.length ? `
            <h4 style="margin-top:14px;">Disparar e Avançar (nível 4)</h4>
            <p class="hint">Marque quem vai reservar 1 ação do 1º turno pra disparar 2x fora da ordem de turno (libera um botão próprio no Gerenciador de Combate).</p>
            <div class="combate-lista">${linhasNivel4}</div>
        ` : "";
        modal.innerHTML = `
            <div class="combate-painel-topo">
                <span class="eyebrow">CQC nível 2 e 4</span>
                <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
            </div>
            <h4>Bônus de iniciativa (+1)</h4>
            <p class="hint">Marque quem está avançando contra oponentes armados pra derrubá-los antes de rolar a iniciativa.</p>
            <div class="combate-lista">${linhas}</div>
            ${blocoNivel4}
            <button type="button" class="btn-lime" id="btn-confirmar-bonus-cqc-iniciativa" style="margin-top:10px;width:100%;">Rolar iniciativa</button>
        `;
        const fechar = (resultado) => { modal.remove(); resolve(resultado); };
        modal.querySelector(".combate-fechar").addEventListener("click", () => fechar(null));
        modal.querySelector("#btn-confirmar-bonus-cqc-iniciativa").addEventListener("click", () => {
            const bonusMap = {};
            modal.querySelectorAll("[data-cqc-iniciativa]").forEach(chk => {
                if (chk.checked) bonusMap[chk.dataset.cqcIniciativa] = true;
            });
            const dispararMap = {};
            modal.querySelectorAll("[data-cqc-disparar]").forEach(chk => {
                if (chk.checked) dispararMap[chk.dataset.cqcDisparar] = true;
            });
            fechar({ bonusMap, dispararMap });
        });
    });
}

// "Disparar e Avançar" (CQC nível 4, manual pg. 23): dispara 2x com uma
// pistola (Armas de Fogo de Pequeno Porte) equipada contra um único
// alvo, fora da ordem de turno — cada disparo reaproveita resolverAtaque
// (mesmas modais/penalidades/dano de um tiro normal), só com
// ehDisparoAvancarCQC:true pra pular o consumo de ação (já foi
// reservada na hora de rolar a iniciativa, ver iniciarIniciativaCombate
// em mestre.js) — igual ao contra-ataque do Aparar, que já faz esse
// mesmo bypass. Só chamada quando dispararAvancarDisponivel &&
// !dispararAvancarUsado (ver badge/botão no Gerenciador de Combate).
export function abrirModalDispararAvancar() {
    const meuPid = pidDaFichaAberta();
    const meuParticipante = meuPid && estado.combateAtivoCache.participantes && estado.combateAtivoCache.participantes[meuPid];
    if (!meuParticipante || !meuParticipante.dispararAvancarDisponivel || meuParticipante.dispararAvancarUsado) {
        toast("Disparar e Avançar não está disponível agora.", "erro");
        return;
    }
    const itemPistola = listaArmasInventario(estado.fichaAtual).find(a => a.periciaUso === "Armas de Fogo de Pequeno Porte" && a.equipada);
    if (!itemPistola) {
        toast("Equipe uma pistola (Armas de Fogo de Pequeno Porte) pra poder Disparar e Avançar.", "erro");
        return;
    }

    const participantes = (estado.combateAtivoCache && estado.combateAtivoCache.participantes) || {};
    const opcoes = Object.entries(participantes).filter(([pid]) => pid !== meuPid);
    if (!opcoes.length) { toast("Não há outros participantes no combate pra disparar.", "erro"); return; }
    // Mesma lógica de abrirModalSelecionarAlvo: NPCs primeiro, jogadores
    // por último, pra evitar miss-click disparando no colega.
    opcoes.sort(([, a], [, b]) => (a.tipo === "ficha" ? 1 : 0) - (b.tipo === "ficha" ? 1 : 0));

    let modal = document.getElementById("modal-disparar-avancar-cqc");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "modal-disparar-avancar-cqc";
        modal.className = "panel combate-painel-jogador";
        document.body.appendChild(modal);
    }
    const opts = opcoes.map(([pid, p]) => `<option value="${pid}">${escapeHtml(p.nome)} (${p.tipo === "ficha" ? "jogador" : "NPC"})</option>`).join("");
    // Dificuldade: Acertar em Ocasião Especial (ver
    // Ocasião Especial da perícia usada: usa o mesmo mecanismo de
    // modificadores ocasionais das vantagens, inclusive o +1 de
    // Concentração dos pontos 1–2.
    const ocasionaisPericiaDisparo = modificadoresOcasionaisDaPericia(estado.fichaAtual, itemPistola.periciaUso);
    const ocasionaisPericiaDisparoHtml = htmlCheckboxesOcasionais(ocasionaisPericiaDisparo, itemPistola.periciaUso);
    // Dificuldade: Acertar (alvo separado dos bônus da perícia).
    const ocasionaisDificuldadeDisparo = ocasionaisDificuldadeAcertarDoGolpe(itemPistola.periciaUso);
    const ocasionaisDificuldadeDisparoHtml = ocasionaisDificuldadeDisparo.length
        ? `<div id="disparar-avancar-ocasionais-lista">${htmlCheckboxesOcasionaisDificuldade(ocasionaisDificuldadeDisparo)}</div>`
        : "";
    modal.innerHTML = `
        <div class="combate-painel-topo">
            <span class="eyebrow">Disparar e Avançar — CQC nível 4</span>
            <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
        </div>
        <h4>Escolha o alvo</h4>
        <p class="hint">2 disparos com "${escapeHtml(itemPistola.nome)}", fora da ordem de turno, usando a ação já reservada do seu 1º turno.</p>
        <label for="disparar-avancar-alvo-select">Alvo</label>
        <select id="disparar-avancar-alvo-select">${opts}</select>
        <div id="disparar-avancar-pericia-ocasionais-lista">${ocasionaisPericiaDisparoHtml}${htmlCheckboxConcentrado(itemPistola.periciaUso)}</div>
        ${ocasionaisDificuldadeDisparoHtml}
        <button type="button" class="btn-lime" id="btn-confirmar-disparar-avancar" style="margin-top:10px;width:100%;">Disparar (2x)</button>
    `;
    modal.querySelector(".combate-fechar").addEventListener("click", () => modal.remove());
    modal.querySelector("#btn-confirmar-disparar-avancar").addEventListener("click", async () => {
        const alvoId = document.getElementById("disparar-avancar-alvo-select").value;
        const reducaoDificuldadeOcasional = lerDeltaOcasionaisDificuldade(modal.querySelector("#disparar-avancar-ocasionais-lista"), ocasionaisDificuldadeDisparo);
        const bonusConcentracao = lerDeltaOcasionais(modal.querySelector("#disparar-avancar-pericia-ocasionais-lista"), ocasionaisPericiaDisparo);
        modal.remove();
        await resolverDispararAvancar(alvoId, itemPistola, reducaoDificuldadeOcasional, bonusConcentracao);
    });
}

async function resolverDispararAvancar(alvoId, itemPistola, reducaoDificuldadeOcasional = 0, bonusConcentracao = 0) {
    const meuPid = pidDaFichaAberta();
    const meuParticipante = meuPid && estado.combateAtivoCache.participantes && estado.combateAtivoCache.participantes[meuPid];
    if (!meuParticipante || !meuParticipante.dispararAvancarDisponivel || meuParticipante.dispararAvancarUsado) {
        toast("Disparar e Avançar não está disponível agora.", "erro");
        return;
    }
    const alvo = estado.combateAtivoCache.participantes && estado.combateAtivoCache.participantes[alvoId];
    if (!alvo) { toast("Alvo inválido — pode ter saído do combate.", "erro"); return; }
    if (alvo.tipo === "ficha" && !confirm(`Você está atacando outro jogador (${alvo.nome}). Tem certeza?`)) {
        return;
    }

    const modificadoresPlanos = modificadoresAtuais();
    toast(`CQC nível 4 — Disparar e Avançar: 2 disparos em ${alvo.nome}, fora da ordem de turno.`);
    await resolverAtaque(itemPistola, modificadoresPlanos, { ...alvo, _pid: alvoId }, { ehDisparoAvancarCQC: true, reducaoDificuldadeOcasional, modificadorExtra: bonusConcentracao });
    await resolverAtaque(itemPistola, modificadoresPlanos, { ...alvo, _pid: alvoId }, { ehDisparoAvancarCQC: true, reducaoDificuldadeOcasional, modificadorExtra: bonusConcentracao });
    await marcarDispararAvancarUsado(meuPid);
    toast(`Disparar e Avançar concluído — pode avançar com sua movimentação livre (igual à Velocidade) em direção aos inimigos restantes.`);
}

// "Arremessar" (CQC nível 3+): a ação sempre acerta UM único alvo (dano
// + teste de Derrubar só nele) — o que escala com "até 3" é o NÚMERO
// de combatentes envolvidos na cena, não a quantidade de gente
// arremessada ao mesmo tempo. Por isso usa dropdown de alvo único
// (igual ao resto das manobras) + um campo numérico "combatentes
// adicionais" que soma ao modificador, em vez de checkboxes de
// múltiplos alvos.
// Manobra desarmada: arremessa o(s) PRÓPRIO ALVO (manual pg. 23: "...
// modificador +1 para arremessá-los ou derrubá-los"), não uma arma —
// por isso não depende de item de inventário nenhum.
// Devolve void — chama resolverArremessar direto ao confirmar.
export function abrirModalArremessar(nomePericia, modificadorBase) {
    const participantes = (estado.combateAtivoCache && estado.combateAtivoCache.participantes) || {};
    const opcoes = Object.entries(participantes).filter(([, p]) =>
        !(p.tipo === "ficha" && p.refId === estado.fichaAtualId) &&
        !(estado.modoNpc && p.tipo === "npc" && p.refId === estado.npcAtualId)
    );
    if (!opcoes.length) { toast("Não há outros participantes no combate pra arremessar.", "erro"); return; }
    // NPCs primeiro, jogadores por último — evita miss-click arremessando o colega.
    opcoes.sort(([, a], [, b]) => (a.tipo === "ficha" ? 1 : 0) - (b.tipo === "ficha" ? 1 : 0));

    // Ocasião Especial da perícia usada (ver htmlCheckboxesOcasionais/
    // lerDeltaOcasionais acima): mesma checagem que já vale pra
    // Agarrar/Desarmar/Derrubar/Delimitar/Retomar/Imobilizar — Arremessar
    // não passava por isso ainda.
    const ocasionaisArremessar = modificadoresOcasionaisDaPericia(estado.fichaAtual, nomePericia);
    const ocasionaisDificuldade = ocasionaisDificuldadeAcertarDoGolpe(nomePericia);

    let modal = document.getElementById("modal-arremessar-cqc");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "modal-arremessar-cqc";
        modal.className = "panel combate-painel-jogador";
        document.body.appendChild(modal);
    }
    const opts = opcoes.map(([pid, p]) => `<option value="${pid}">${escapeHtml(p.nome)} (${p.tipo === "ficha" ? "jogador" : "NPC"})</option>`).join("");
    modal.innerHTML = `
        <div class="combate-painel-topo">
            <span class="eyebrow">Arremessar — CQC nível 3+</span>
            <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
        </div>
        <h4>Escolha o alvo</h4>
        <p class="hint">Arremessa o alvo escolhido (dano Força [escala C], contusão). Cada combatente adicional na cena (além de 1, até 2) dá +1 no modificador do ataque.</p>
        <label for="arremessar-alvo-select">Alvo</label>
        <select id="arremessar-alvo-select">${opts}</select>
        <label for="arremessar-combatentes-input" style="margin-top:8px;">Combatentes adicionais (além de 1, máx. 2)</label>
        <input type="number" id="arremessar-combatentes-input" min="0" max="2" value="0" step="1">
        <div id="arremessar-ocasionais-lista">${htmlCheckboxesOcasionais(ocasionaisArremessar, nomePericia)}${htmlCheckboxConcentrado(nomePericia)}${htmlCheckboxesOcasionaisDificuldade(ocasionaisDificuldade)}</div>
        <button type="button" class="btn-lime" id="btn-confirmar-arremessar" style="margin-top:10px;width:100%;">Arremessar</button>
    `;
    modal.querySelector(".combate-fechar").addEventListener("click", () => modal.remove());
    modal.querySelector("#btn-confirmar-arremessar").addEventListener("click", async () => {
        const alvoId = document.getElementById("arremessar-alvo-select").value;
        const alvo = estado.combateAtivoCache.participantes && estado.combateAtivoCache.participantes[alvoId];
        if (!alvo) { toast("Alvo inválido — pode ter saído do combate.", "erro"); return; }
        if (alvo.tipo === "ficha" && !confirm(`Você está atacando outro jogador (${alvo.nome}). Tem certeza?`)) {
            return;
        }
        const combatentesInput = document.getElementById("arremessar-combatentes-input");
        const bonusPorAlvoExtra = Math.min(2, Math.max(0, Number(combatentesInput.value) || 0));
        const reducaoAcertar = reducaoAcertarDaManobra(nomePericia, modal.querySelector("#arremessar-ocasionais-lista"), ocasionaisDificuldade);
        const deltaOcasional = lerDeltaOcasionais(modal.querySelector("#arremessar-ocasionais-lista"), ocasionaisArremessar);
        modal.remove();
        await resolverArremessar(nomePericia, modificadorBase + deltaOcasional, alvoId, bonusPorAlvoExtra, reducaoAcertar);
    });
}

// Delimitar alcance (manual): além do alvo, escolhe QUAL alcance vai
// ficar disponível pra vítima (Curto/Médio/Longo) — usa o campo extra
// do modal compartilhado pra isso.
export function abrirModalSelecionarAlvoDelimitar(nomePericia, modificador) {
    el.alvoTitulo.innerText = `Delimitar alcance com ${nomePericia}`;
    if (!preencherOpcoesDeAlvo()) { toast("Não há outros participantes no combate pra delimitar o alcance.", "erro"); contextoAlvo.delimitar = null; return; }
    el.alvoCampoExtra.style.display = "block";
    el.alvoCampoExtra.innerHTML = `
        <label for="alvo-alcance-select">Alcance a impor no alvo</label>
        <select id="alvo-alcance-select">
            <option value="Curto">Curto</option>
            <option value="Médio">Médio</option>
            <option value="Longo">Longo</option>
        </select>
    `;
    const ocasionais = anexarOcasionaisNoCampoExtra(nomePericia);
    contextoAlvo.delimitar = { nomePericia, modificador, ocasionais };
    el.modalSelecionarAlvo.classList.add("active");
}

// Retomar alcance (manual): só precisa do alvo — a dificuldade já é
// fixa (pontuação da delimitação de alcance que o alvo colocou nele).
// Só faz sentido em quem JÁ está com o alcance limitado agora — inclui
// você mesmo (o caso normal: tirar a própria limitação) e também
// permite "retomar" o alcance de um aliado limitado, se fizer sentido
// na mesa.
export function abrirModalSelecionarAlvoRetomar(nomePericia, modificador) {
    const participantes = (estado.combateAtivoCache && estado.combateAtivoCache.participantes) || {};
    const opcoes = Object.entries(participantes).filter(([, p]) => p.alcanceLimitado && p.alcanceLimitado.ativo);
    if (!opcoes.length) { toast("Ninguém no combate está com o alcance limitado agora.", "erro"); return; }

    el.alvoTitulo.innerText = `Retomar alcance com ${nomePericia}`;
    el.alvoCampoExtra.style.display = "none";
    el.alvoCampoExtra.innerHTML = "";
    const ocasionais = anexarOcasionaisNoCampoExtra(nomePericia);
    contextoAlvo.retomar = { nomePericia, modificador, ocasionais };
    el.alvoSelect.innerHTML = "";
    opcoes.forEach(([pid, p]) => {
        const opt = document.createElement("option");
        opt.value = pid;
        opt.innerText = `${p.nome} (limitado a ${p.alcanceLimitado.valor})`;
        el.alvoSelect.appendChild(opt);
    });
    el.modalSelecionarAlvo.classList.add("active");
}
