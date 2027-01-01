// CHUVA DE NEON — tela-geral (recortado do antigo ficha.js)
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, update } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { renderizarPerfil } from "./aba-perfil.js?v=20270101-concentracao1";
import { renderizarFinancas } from "./aba-financas.js?v=20270101-concentracao1";
import { renderizarVantagensDesvantagens } from "./aba-vantagens-desvantagens.js?v=20270101-concentracao1";
import { renderizarEspecializacoes } from "../pericias/aba-especializacoes.js?v=20270101-concentracao1";
import { renderizarTreinamento } from "../pericias/aba-treinamento.js?v=20270101-concentracao1";
import { renderizarAtributos } from "./aba-atributos.js?v=20270101-concentracao1";
import { renderizarReceitas } from "../oficina/aba-receitas.js?v=20270101-concentracao1";
import { renderizarPericias } from "../pericias/aba-pericias.js?v=20270101-concentracao1";
import { renderizarInventario } from "../inventario/aba-inventario.js?v=20270101-concentracao1";
import { renderizarVeiculos } from "../veiculos/aba-veiculos.js?v=20270101-concentracao1";
import { renderizarDarknetENotas } from "../darknet/aba-darknet.js?v=20270101-concentracao1";
import { renderizarCenarios } from "../cenario/aba-cenario.js?v=20270101-concentracao1";
import { renderizarLojas } from "../inventario/aba-lojas.js?v=20270101-concentracao1";
import { renderizarCombate } from "../combate/aba-combate.js?v=20270101-concentracao1";
import { renderizarAlertaIniciativaCombate } from "../combate/iniciativa-jogador.js?v=20270101-concentracao1";
import { renderizarImplantes } from "../saude/saude-implantes.js?v=20270101-concentracao1";
import { ATRIBUTOS_SECUNDARIOS } from "./regras-atributos.js?v=20270101-concentracao1";
import { coletarModificadores } from "./regras-modificadores.js?v=20270101-concentracao1";
import { rolarTesteReanimacao, DIFICULDADE_REANIMACAO } from "../base/regras-rolagem.js?v=20270101-concentracao1";
import { buscarPericiaPorNome, ehArma, ehExplosivo } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { itemEhEquipavel } from "../inventario/regras-inventario.js?v=20270101-concentracao1";
import { registrarRolagem } from "./calendario.js?v=20270101-concentracao1";
import { criarAcaoPendente } from "../mestre/pedidos-mestre.js?v=20270101-concentracao1";
import { el, toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { caminhoBase, idAtivo, caminhoLista } from "./sincronizacao.js?v=20270101-concentracao1";
import { abrirModalEdicao } from "../inventario/janela-base.js?v=20270101-concentracao1";
import { modificadoresPenalidadeTemporizada, checarConsumoDeAcao, travarAcoesForaDoTurno } from "../combate/turnos-travas.js?v=20270101-concentracao1";


// Igual coletarModificadores(estado.fichaAtual), mas já injeta o dia atual do
// calendário da mesa — necessário pra calcular o malus de Abstinência
// (ver calcularModificadoresAbstinencia em regras.js) — e, quando em
// combate, os modificadores de "penalidade_temporizada" ativos no
// participante atual (Parte 5.3 do plano de automação dos materiais
// químicos — ver modificadoresPenalidadeTemporizada mais abaixo; fica
// de fora de coletarModificadores porque aquela é uma função pura,
// sem acesso ao Firebase de combate). Único ponto usado por toda a
// ficha do jogador, pra não espalhar `estado.calendarioAtual?.diaIndice` nem
// a leitura de combate em cada chamada.
export function modificadoresAtuais() {
    return [
        ...coletarModificadores(estado.fichaAtual, estado.calendarioAtual ? estado.calendarioAtual.diaIndice : null, estado.calendarioAtual ? estado.calendarioAtual.hora : null),
        ...modificadoresPenalidadeTemporizada()
    ];
}

export function renderizarTudo() {
    if (!estado.fichaAtual) return;
    const modificadoresPlanos = modificadoresAtuais();

    renderizarPerfil();
    renderizarFinancas();
    renderizarAtributos(modificadoresPlanos);
    verificarMorte();
    renderizarPericias(modificadoresPlanos);
    renderizarInventario(modificadoresPlanos);
    renderizarItensEquipadosTopo();
    renderizarImplantes();
    renderizarCombate();
    renderizarVeiculos();
    renderizarCenarios();
    renderizarLojas();
    renderizarVantagensDesvantagens();
    renderizarEspecializacoes();
    renderizarTreinamento();
    renderizarReceitas();
    renderizarDarknetENotas();

    // Reavalia o alerta "VOCÊ ESTÁ EM COMBATE!" (e o travamento de ações
    // fora do turno) sempre que a ficha terminar de carregar/atualizar —
    // não só quando o estado de combate muda (ver configurarCombateAtivo).
    // Sem isso, se o snapshot de combateAtivo chegar ANTES da ficha (caso
    // comum: estado.fichaAtualId ainda vazio no primeiro disparo do listener),
    // meuParticipanteIdCombate() não encontra o participante e o alerta
    // nunca é recalculado depois, mesmo com a ficha já carregada.
    if (!estado.isMestre) {
        renderizarAlertaIniciativaCombate();
        travarAcoesForaDoTurno();
    }
}

// ---------------------------------------------------------------------
// PERFIL
// ---------------------------------------------------------------------

// ---------------------------------------------------------------------
// FINANÇAS — saldos (Mestre edita direto, jogador só vê + solicita
// gasto), padrão de vida/gastos semanais (herdado do Perfil) e ganho
// fixo semanal (jogador declara livremente; creditado automático todo
// Domingo pelo Mestre, sem precisar de aprovação — não mexe em saldo
// alheio, só declara um valor).
// ---------------------------------------------------------------------

// ---------------------------------------------------------------------
// Helper genérico: renderiza uma <ul> de entidades simples (vantagem,
// desvantagem, fato, gasto extra...). `mapeador(id, item)` retorna
// { nome, sub, direita }. `listaChave` identifica de qual campo da
// ficha vieram (pra abrir o modal de edição certo).
// ---------------------------------------------------------------------
export function renderizarListaSimples(container, objeto, mapeador, listaChave) {
    container.innerHTML = "";
    const ids = Object.keys(objeto || {});
    if (!ids.length) {
        container.innerHTML = `<li class="entity-list-empty" style="cursor:default;">Nada cadastrado ainda.</li>`;
        return;
    }
    ids.forEach(id => {
        const item = objeto[id];
        const { nome, sub, direita } = mapeador(id, item);
        // Só entidades com modificadores estruturados ganham o botão de
        // ativo/desativado — o resto (ex: gastos extras) não tem "efeito"
        // pra ligar/desligar.
        const temEfeito = !!(item.modificadores && item.modificadores.length);
        const ativo = item.ativo !== false;
        const li = document.createElement("li");
        li.className = temEfeito && !ativo ? "entidade-desativada" : "";
        li.innerHTML = `
            <div class="entity-main">
                <span class="entity-nome">${escapeHtml(nome)}</span>
                ${sub ? `<span class="entity-sub">${escapeHtml(sub)}</span>` : ""}
            </div>
            <div class="entity-badges">
                ${direita ? `<span class="entity-sub">${escapeHtml(direita)}</span>` : ""}
                ${temEfeito ? `<button type="button" class="btn-toggle-ativo ${ativo ? "ligado" : "desligado"}" title="${ativo ? "Efeito ativo agora — clique pra desativar" : "Efeito desativado agora — clique pra ativar"}">${ativo ? "● Ativo" : "○ Inativo"}</button>` : ""}
            </div>
        `;
        if (temEfeito) {
            li.querySelector(".btn-toggle-ativo").addEventListener("click", (e) => {
                e.stopPropagation();
                alternarAtivoEntidade(listaChave, id, !ativo);
            });
        }
        li.addEventListener("click", () => abrirModalEdicao(listaChave, id));
        container.appendChild(li);
    });
}

// ---------------------------------------------------------------------
// Liga/desliga o efeito (modificadores) de uma entidade qualquer — item,
// vantagem, desvantagem, fato universal ou especialização — sem mexer
// no resto do seu cadastro. `coletarModificadores` (regras.js) ignora
// modificadores de qualquer entidade com `ativo: false`. A sincronização
// em tempo real (ativarSincronizacao) já re-renderiza a ficha inteira
// assim que o Firebase confirma a escrita, então não precisamos chamar
// nenhuma função de render manualmente aqui.
// ---------------------------------------------------------------------
export async function alternarAtivoEntidade(lista, id, novoValor) {
    if (!idAtivo()) return;
    try {
        await update(ref(db, `${caminhoBase()}/${caminhoLista(lista)}/${id}`), { ativo: novoValor });
    } catch (e) {
        toast("Não foi possível atualizar o efeito. Tente de novo.", "erro");
    }
}

// Liga/desliga um único modificador de Ocasião Especial (checkbox que
// aparece direto na linha da perícia — ver renderizarPericias), sem
// precisar abrir o cadastro da especialização/vantagem/item de origem.
// `o` vem de modificadoresOcasionaisDaPericia (regras.js): já traz
// `lista`/`entidadeId`/`modIndex` apontando pro modificador exato dentro
// do array `modificadores` daquela entidade. Mesma lógica de
// alternarAtivoEntidade — grava e deixa a sincronização em tempo real
// re-renderizar sozinha.
export async function alternarModificadorOcasional(o, novoValor, baseAlvo = null) {
    if ((!baseAlvo && !idAtivo()) || !o) return;
    try {
        const caminho = o.vinculoIndex !== undefined && o.vinculoIndex !== null
            ? `${baseAlvo || caminhoBase()}/${baseAlvo ? o.lista : caminhoLista(o.lista)}/${o.entidadeId}/vinculos/${o.vinculoIndex}/modificadores/${o.modIndex}`
            : `${baseAlvo || caminhoBase()}/${baseAlvo ? o.lista : caminhoLista(o.lista)}/${o.entidadeId}/modificadores/${o.modIndex}`;
        const dados = o.concentracaoPadrao
            ? { alvo: o.alvo, valor: Number(o.valor) || 1, ocasional: true, ativoOcasional: novoValor }
            : { ativoOcasional: novoValor };
        await update(ref(db, caminho), dados);
    } catch (e) {
        toast("Não foi possível atualizar o modificador de ocasião especial. Tente de novo.", "erro");
    }
}

// Equipar/desequipar um item do inventário — só item equipado pode ser
// usado (ver itemPodeUsar em inventario.js); pra armas, também é o que
// a manobra "Desarmar" de fato retira do alvo (ver resolverDesarmar).
//
// EQUIPAR (não desequipar) durante combate com iniciativa ativo gasta 1
// ação do turno — mesmo Sistema de Aprovação do Mestre usado pro resto
// das ações (ver checarConsumoDeAcao/criarAcaoPendente): jogador manda
// o gasto pro Mestre aprovar, e Mestre (controlando a própria ficha ou
// um NPC em estado.modoNpc) gasta na hora. Fora de combate com iniciativa, ou
// desequipar, continua sendo ação livre.
export async function alternarEquipadaItem(id, novoValor, nomeItem) {
    if (!idAtivo()) return;

    let consumo = { participanteId: null, direto: false, extraCQC: false };
    if (novoValor) {
        consumo = checarConsumoDeAcao(false);
        if (!consumo) return;
    }

    try {
        await update(ref(db, `${caminhoBase()}/inventario/${id}`), { equipada: novoValor });
    } catch (e) {
        toast("Não foi possível atualizar o item. Tente de novo.", "erro");
        return;
    }

    if (!consumo.participanteId) {
        toast(novoValor ? "Item equipado." : "Item desequipado.");
        return;
    }

    const nomeJogador = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || estado.fichaAtualId;
    await criarAcaoPendente({
        tipo: "gastar_acao_combate",
        fichaId: estado.fichaAtualId,
        nomeJogador,
        detalhe: `${nomeJogador} equipou ${nomeItem || "um item"} e quer gastar 1 ação do turno.`,
        payload: { participanteId: consumo.participanteId, extraCQC: false, ehArmaFogo: false }
    });
    toast("Item equipado — gasto de ação enviado pro Mestre aprovar.");
}

export function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// ---------------------------------------------------------------------
// Texto de detalhamento (hover) — "como cheguei nesse valor": base +
// cada modificador com a origem (item/vantagem/desvantagem/etc.) + total.
// Usado como `title` (tooltip nativo) em atributos, perícias, PV/Energia
// e qualquer outro valor calculado da ficha. `title` nativo já quebra
// linha em "\n" (mesmo truque já usado no tooltip do carregador).
// ---------------------------------------------------------------------
export function textoDetalhamento(label, baseValor, baseLabel, ajustes, totalValor) {
    const fmt = n => {
        const r = Math.round((Number(n) || 0) * 10) / 10;
        return Number.isInteger(r) ? r : r.toFixed(1);
    };
    let texto = `${label}\n${baseLabel}: ${fmt(baseValor)}`;
    (ajustes || []).forEach(a => {
        texto += `\n${a.valor >= 0 ? "+" : ""}${fmt(a.valor)} — ${a.origem}`;
    });
    if (!ajustes || !ajustes.length) texto += "\nSem modificadores ativos.";
    texto += `\n\nTotal: ${fmt(totalValor)}`;
    return texto;
}

// Lista de itens equipados agora (armas equipadas + qualquer outro item
// marcado como equipável e equipado — ver itemEhEquipavel/inventario.js),
// mostrada como pilulazinhas ao lado das barras de PV/Energia no topo.
function renderizarItensEquipadosTopo() {
    if (!el.vitalEquipados) return;
    const inventario = (estado.fichaAtual && estado.fichaAtual.inventario) ? estado.fichaAtual.inventario : {};
    const equipados = Object.values(inventario).filter(it => it && it.categoria === "levando" && itemEhEquipavel(it) && it.equipada);
    if (!equipados.length) {
        el.vitalEquipados.innerHTML = `<span class="vital-equipado-vazio">Nada equipado</span>`;
        return;
    }
    el.vitalEquipados.innerHTML = equipados
        .map(it => `<span class="vital-equipado-pill">${ehArma(it.tag) ? "🗡️" : (ehExplosivo(it.tag) ? "💣" : "✅")} ${escapeHtml(it.nome)}</span>`)
        .join("");
}

// renderizarEstadoSaude, renderizarComaBadge e renderizarDesmaioBadge
// foram movidas pra abas/saude.js no Passo 24 do plano de
// modularização (parte 1: exibição).

// Penalidade de todos os testes por causa do estado de saúde atual
// (0, -2 ou -4 — ver calcularEstadoSaude). Lida do último cálculo feito
// em renderizarAtributos, que sempre roda antes das demais seções.
export function penalidadeTestesAtual() {
    return (window._estadoSaudeAtual && window._estadoSaudeAtual.penalidadeTestes) || 0;
}

// renderizarEstadoEnergia foi movida pra abas/saude.js no Passo 24 do
// plano de modularização (parte 1: exibição).

// Penalidade extra (além do estado de saúde) que o estado de Energia
// atual aplica sobre uma categoria de teste específica ("fisica" ou
// "mental" — ver CATEGORIAS_PERICIA em dados-manual.js). Testes sociais
// e perícias "legado" sem categoria conhecida não são afetados.
export function penalidadeEnergiaPara(categoria, estadoEnergia = window._estadoEnergiaAtual) {
    const estado = estadoEnergia;
    if (!estado || !estado.estado) return 0;
    if (categoria === "fisica") return estado.penalidadeFisica || 0;
    if (categoria === "mental") return estado.penalidadeMental || 0;
    return 0;
}

// Mesma ideia acima, mas resolvendo a categoria a partir do nome da
// perícia (consulta a lista fechada do manual em dados-manual.js).
export function penalidadeEnergiaParaPericia(nomePericia, estadoEnergia) {
    const info = buscarPericiaPorNome(nomePericia);
    return info ? penalidadeEnergiaPara(info.categoria, estadoEnergia) : 0;
}

// Badge de "Machucado"/"Muito Machucado"/"Morte" pra uma linha de
// participante do Gerenciador de Combate — mesmo helper compartilhado
// que badgeEstadoEnergiaCombate() logo abaixo.
export function badgeEstadoSaudeCombate(p) {
    if (!p.estadoSaude) return "";
    const titulo = p.estadoSaude === "morte"
        ? "PV chegou a 0"
        : `-${p.estadoSaude === "muito_machucado" ? "4" : "2"} em todos os testes`;
    return ` <span class="mod-pill negativo" title="${titulo}">${escapeHtml(p.estadoSaudeLabel)}</span>`;
}

// Badge de "Energia Baixa"/"Energia Crítica"/"Morte" pra uma linha de
// participante do Gerenciador de Combate (painel do jogador e painel
// do Mestre reaproveitam esta mesma função) — mesmo padrão visual do
// badge de estado de saúde já usado nessas listas.
export function badgeEstadoEnergiaCombate(p) {
    if (!p.estadoEnergia) return "";
    const titulo = p.estadoEnergia === "morte"
        ? "Energia esgotada"
        : (p.estadoEnergia === "energia_critica" ? "-3 em testes físicos, -2 em testes mentais" : "-2 em testes físicos");
    return ` <span class="mod-pill negativo" title="${titulo}">${escapeHtml(p.estadoEnergiaLabel)}</span>`;
}

// Badge de Infecção (Complicações de ferimentos — manual; ver
// aplicarInfeccao/testarInfeccao em mestre.js). Flag persistente, sem
// contagem de turnos (diferente do Sangramento, abaixo): sozinha não
// causa dano, só aumenta em 50% o tempo de repouso necessário até o
// personagem receber tratamento médico de verdade — mesmo helper
// compartilhado entre o painel do jogador e o do Mestre.
export function badgeInfeccaoCombate(p) {
    if (!p.infeccao || !p.infeccao.ativo) return "";
    const titulo = `Tempo de repouso necessário +50% até tratamento médico${p.infeccao.garantida ? " (infecção garantida)" : ""}${p.infeccao.origem ? ` — ${p.infeccao.origem}` : ""}`;
    return ` <span class="mod-pill negativo" title="${escapeHtml(titulo)}">🦠 Infectado</span>`;
}

// Badges de status ativos por turno (Tick System) pra uma linha de
// participante do Gerenciador de Combate. Um badge por efeito ativo,
// mostrando quantos turnos faltam. Antes era hard-coded pro formato de
// Sangramento (ícone 🩸 + "N de dano fixo por turno" pra QUALQUER
// status) — agora despacha por `status.tipo`, porque os efeitos
// químicos novos (Parte 5 do plano-automacao-materiais-quimicos-v3:
// penalidade_temporizada, teste_atrasado, desmaio_temporizado,
// perde_acao_temporizado) não são dano por turno e mostravam ícone/
// texto errados. Ver mestre.js: aplicarSangramento,
// aplicarDanoContinuoQuimico, aplicarPenalidadeTemporizada,
// aplicarDesmaioTemporizado, aplicarPerdaAcaoTemporizada,
// aplicarTesteAtrasado — cada um grava um `tipo` diferente em
// statusAtivos, lido aqui (Parte 7 do plano).
export function badgeStatusAtivosCombate(p) {
    if (!p.statusAtivos) return "";
    return Object.values(p.statusAtivos)
        .filter(s => s && (Number(s.turnosRestantes) || 0) > 0)
        .map(s => badgeUnicoStatusAtivo(s))
        .join("");
}

// Ícone e texto de UM status ativo, por tipo — ver tabela da Parte 7:
//   sangramento / dano_continuo   → 🩸 "N de dano por turno"
//   penalidade_temporizada        → ⚠️ "valor em alvos, por N turnos"
//   teste_atrasado                → ⏳ "teste em N turnos"
//   desmaio_temporizado           → 💤 "acorda em N turnos"
//   perde_acao_temporizado        → 🌀 "perde 1 ação por turno, N turnos restantes"
// Tipo desconhecido (efeito futuro ainda não coberto aqui) cai num
// badge genérico neutro em vez de quebrar a UI.
function badgeUnicoStatusAtivo(s) {
    const turnos = s.turnosRestantes;
    const origemTitulo = s.origem ? escapeHtml(s.origem) : "";
    switch (s.tipo) {
        case "sangramento":
        case "dano_continuo": {
            const dano = s.danoPorTurno ?? `1d${s.faces || 1}`;
            return ` <span class="mod-pill negativo" title="${origemTitulo} — ${dano} de dano fixo por turno">🩸 ${escapeHtml(s.label || s.tipo)} (${turnos})</span>`;
        }
        case "penalidade_temporizada": {
            const alvos = Array.isArray(s.alvos) ? s.alvos.join(", ") : (s.alvos || "");
            return ` <span class="mod-pill negativo" title="${origemTitulo} — ${s.valor} em ${escapeHtml(alvos)}, por ${turnos} turno(s)">⚠️ ${escapeHtml(s.label || s.tipo)} (${turnos})</span>`;
        }
        case "teste_atrasado":
            return ` <span class="mod-pill negativo" title="${origemTitulo} — teste de ${escapeHtml(s.periciaResistencia || "")} vs dif ${s.dificuldade}, em ${turnos} turno(s)">⏳ ${escapeHtml(s.label || s.tipo)} — teste em ${turnos}</span>`;
        case "desmaio_temporizado":
            return ` <span class="mod-pill negativo" title="${origemTitulo} — acorda sozinho, sem precisar de ninguém confirmar">💤 Desmaiado — acorda em ${turnos}</span>`;
        case "perde_acao_temporizado":
            return ` <span class="mod-pill negativo" title="${origemTitulo} — consome 1 ação normal do turno enquanto durar">🌀 Perde 1 ação por turno (${turnos} restante${turnos === 1 ? "" : "s"})</span>`;
        default:
            return ` <span class="mod-pill negativo" title="${origemTitulo}">${escapeHtml(s.label || s.tipo)} (${turnos})</span>`;
    }
}

// ---------------------------------------------------------------------
// Overlay de Morte (0 PV ou 0 Energia — ver calcularEstadoSaude e
// calcularEstadoEnergia em regras.js). Chamada a cada renderizarTudo(),
// depois que renderizarAtributos() já recalculou window._estadoSaudeAtual
// e window._estadoEnergiaAtual pro ciclo atual.
//
// Godmode do Mestre ignora a trava por completo (mesma filosofia usada
// em podeEditarPericiaAtributo() etc.) — é a única forma de mexer numa
// ficha morta depois da falha na reanimação.
// ---------------------------------------------------------------------
function verificarMorte() {
    if (estado.isMestre && estado.godmodeAtivo) {
        el.overlayMorte.style.display = "none";
        // Godmode ignora o overlay cheio (pra não travar a edição), mas
        // se a ficha ainda estiver morta por baixo, deixa um botão
        // pequeno no canto pra reverter sem precisar mexer no Firebase
        // na mão.
        const definitivaGodmode = !!(estado.fichaAtual.dados && estado.fichaAtual.dados.mortoDeVez);
        const morreuAgoraGodmode = !!((window._estadoSaudeAtual && window._estadoSaudeAtual.morte) || (window._estadoEnergiaAtual && window._estadoEnergiaAtual.morte));
        el.btnReviverGodmode.style.display = (definitivaGodmode || morreuAgoraGodmode) ? "block" : "none";
        return;
    }
    el.btnReviverGodmode.style.display = "none";

    const definitiva = !!(estado.fichaAtual.dados && estado.fichaAtual.dados.mortoDeVez);
    const morreuAgora = !!((window._estadoSaudeAtual && window._estadoSaudeAtual.morte) || (window._estadoEnergiaAtual && window._estadoEnergiaAtual.morte));

    if (!definitiva && !morreuAgora) {
        el.overlayMorte.style.display = "none";
        el.overlayMorte.classList.remove("definitiva");
        el.overlayMorteResultado.innerHTML = "";
        el.overlayMorteResultado.className = "overlay-morte-resultado";
        el.btnNaoQueroMorrer.disabled = false;
        return;
    }

    el.overlayMorte.style.display = "flex";
    el.overlayMorte.classList.toggle("definitiva", definitiva);
    if (definitiva) {
        el.overlayMorteTitulo.innerText = "VOCÊ MORREU!";
        el.overlayMorteTexto.innerText = "A reanimação falhou. Não tem mais volta — só o Mestre pode mexer nessa ficha agora.";
    } else {
        el.overlayMorteTitulo.innerText = "VOCÊ MORREU!";
        el.overlayMorteTexto.innerText = "Role 3d20 contra dificuldade 11. Acerte os três pra voltar com 1 PV.";
    }
}

// Rola o teste de reanimação (3d20, dif 11, precisa dos três) ao
// clicar em "AAAAA NÃO QUERO MORRER". Sucesso total: pvAtual volta a 1
// (e energiaAtual também, se estava em 0, pra não reabrir o overlay na
// hora). Qualquer falha: mortoDeVez fica marcado pra sempre — ver
// verificarMorte() acima.
export async function tentarReanimacao() {
    if (el.btnNaoQueroMorrer.disabled) return;
    el.btnNaoQueroMorrer.disabled = true;

    const resultado = rolarTesteReanimacao();
    const detalheDados = resultado.dados
        .map((d, i) => `${d}${resultado.sucessos[i] ? " ✓" : " ✗"}`)
        .join(" · ");

    el.overlayMorteResultado.className = `overlay-morte-resultado ${resultado.sucessoTotal ? "sucesso" : "falha"}`;
    el.overlayMorteResultado.innerText = `${detalheDados} — ${resultado.sucessoTotal ? "sobreviveu!" : "não resistiu."}`;

    await registrarRolagem({
        quem: `${estado.fichaAtual.dados.nome || estado.fichaAtualId} (reanimação)`,
        modificador: 0,
        resultado: detalheDados,
        detalhe: `Teste de reanimação (dif ${DIFICULDADE_REANIMACAO}, precisa dos 3): ${resultado.sucessoTotal ? "SUCESSO" : "FALHA"}`,
        critico: resultado.sucessoTotal ? "acerto" : "falha"
    });

    if (resultado.sucessoTotal) {
        const atualizacoes = { pvAtual: 1 };
        // energiaAtual null/undefined = Energia cheia por convenção (ver
        // calcularEstadoEnergia) — só mexe se realmente estava em 0 ou
        // menos, pra não zerar a Energia de quem morreu só por causa do PV.
        const energiaAtual = estado.fichaAtual.dados.energiaAtual;
        if (energiaAtual !== null && energiaAtual !== undefined && Number(energiaAtual) <= 0) {
            atualizacoes.energiaAtual = 1;
        }
        await update(ref(db, `${caminhoBase()}/dados`), atualizacoes);
        toast("Reanimação bem-sucedida — voltou com 1 PV.", "sucesso");
    } else {
        await update(ref(db, `${caminhoBase()}/dados`), { mortoDeVez: true });
        toast("A reanimação falhou. Morte definitiva.", "erro");
    }
}

// "Reviver (Godmode)": botão de emergência só visível pro Mestre com
// Godmode ativo (ver verificarMorte() acima), pra destravar uma ficha
// morta sem precisar editar o Firebase na mão. Zera mortoDeVez e
// devolve 1 PV (e 1 Energia, se estava zerada também).
export async function reviverGodmode() {
    if (!(estado.isMestre && estado.godmodeAtivo)) return;
    const atualizacoes = { pvAtual: 1, mortoDeVez: false };
    const energiaAtual = estado.fichaAtual.dados.energiaAtual;
    if (energiaAtual !== null && energiaAtual !== undefined && Number(energiaAtual) <= 0) {
        atualizacoes.energiaAtual = 1;
    }
    await update(ref(db, `${caminhoBase()}/dados`), atualizacoes);
    toast("Ficha revivida via Godmode.", "sucesso");
}

// Máximo "de verdade" de um recurso (PV/Energia): normalmente é só o
// valor calculado pela fórmula do manual (+ bônus de Level Up no caso
// do PV — ver pvBonusExtra), mas em Godmode o Mestre pode sobrescrever
// esse teto na hora — ex: um jogador MUITO acima ou abaixo da curva
// normal do jogo. Guardado em dados.{recursoKey}MaximoOverride; null/
// vazio significa "sem override", volta a usar o valor calculado.
export function maximoComOverride(recursoKey, dados, totalCalculado) {
    const override = dados[recursoKey + "MaximoOverride"];
    return (override !== null && override !== undefined && override !== "") ? (Number(override) || 0) : totalCalculado;
}

export function mostrarDetalheSecundario(key) {
    const attr = ATRIBUTOS_SECUNDARIOS.find(a => a.key === key);
    const d = window._ultimosDerivados;
    if (!attr || !d) return;
    const info = d.secundarios[key];
    let texto = `${attr.label}\nBase (fórmula do manual): ${Math.round(info.base * 10) / 10}`;
    if (info.ajustes.length) {
        texto += "\n\nModificadores:";
        info.ajustes.forEach(a => { texto += `\n  ${a.valor >= 0 ? "+" : ""}${a.valor} — ${a.origem}`; });
    } else {
        texto += "\n\nSem modificadores ativos.";
    }
    texto += `\n\nTotal: ${Math.round(info.total * 10) / 10}`;
    alert(texto);
}
