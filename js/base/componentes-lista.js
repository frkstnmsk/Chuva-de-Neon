// CHUVA DE NEON — componentes-lista (recortado do antigo ficha.js)
import { estado } from "./estado.js?v=20270101-concentracao1";
import { ouvirNpcs } from "../mestre/banco-npcs.js?v=20270101-concentracao1";


export function nomeDeFicha(fichaId) {
    const f = estado.todasAsFichasCache[fichaId];
    return f && f.config && f.config.nomeExibicao ? f.config.nomeExibicao : fichaId;
}

// Rótulos amigáveis pro cabeçalho de #mestre-corpo (ver
// mestre-corpo-titulo) — mesmo texto dos botões .mestre-acao em
// ficha.html, só que num lugar só pra não desalinhar se um dia mudar.
export const ROTULOS_ACAO_MESTRE = {
    xp: "Dar XP",
    dado: "Rolar Dado",
    dano: "Causar Dano",
    condicao: "Causar Condição",
    "efeito-quimico": "Aplicar Efeito Químico",
    npcs: "NPCs",
    dashboard: "Fichas ativas",
    biblioteca: "Biblioteca de Itens",
    "biblioteca-receitas": "Biblioteca de Receitas"
};

// Limpa e esconde o conteúdo aberto em #mestre-corpo (ver "×" ligado em
// configurarPainelMestre). Some com dataset.acaoAberta também, senão o
// listener em tempo real da Biblioteca (ver linha ~754/767 acima)
// reabriria o painel sozinho na próxima atualização do Banco Global.
// fecharAcaoMestre foi movida pra mestre/painel-mestre.js no Passo
// 27 do plano de modularização de ficha.js — usada só ali dentro
// (configurarPainelMestre), por isso não precisou de export.

// abrirAcaoMestre foi movida pra mestre/acoes-pendentes.js no Passo
// 26 do plano de modularização de ficha.js — ver import no topo
// deste arquivo. Continua chamando montarPainelXpMultiplo,
// montarPainelCondicaoMestre, montarPainelNpcs,
// montarPainelBibliotecaItens, montarPainelBibliotecaReceitas e
// montarDashboardFichas, cada uma já movida pro seu próprio módulo
// (mestre/painel-mestre.js, mestre/npcs.js e mestre/bibliotecas.js —
// ver imports no topo de mestre/acoes-pendentes.js).

// Painel de "Dar XP" com seleção múltipla: cada ficha ativa vira uma
// linha com checkbox; o XP digitado é enviado pra todas as marcadas de
// uma vez (em paralelo), com feedback de quantas fichas foram atualizadas.
// montarPainelXpMultiplo foi movida pra mestre/painel-mestre.js no
// Passo 27 do plano de modularização de ficha.js — ver import no
// topo deste arquivo.

// prefillValue (opcional): pré-seleciona um valor (formato "ficha::{id}"
// ou "npc::{id}", igual às options) assim que ele existir na lista.
// Necessário pro atalho da pendência "explosao_raio" (Fase 4) — como os
// NPCs chegam de forma assíncrona via ouvirNpcs, tentar `select.value =`
// synchronously logo após criar o select podia falhar se o alvo for um
// NPC ainda não carregado; aqui a seleção é reaplicada de novo assim que
// a lista de NPCs preencher.
export function criarSelectFichas(incluirNpcs, prefillValue = null) {
    const select = document.createElement("select");
    select.innerHTML = '<option value="">-- escolha --</option>';
    Object.keys(estado.todasAsFichasCache).forEach(id => {
        const opt = document.createElement("option");
        opt.value = incluirNpcs ? `ficha::${id}` : id;
        opt.innerText = nomeDeFicha(id);
        select.appendChild(opt);
    });
    if (prefillValue) select.value = prefillValue;
    if (incluirNpcs) {
        // NPCs carregados de forma assíncrona — popula via listener separado.
        ouvirNpcs((npcs) => {
            npcs.forEach(npc => {
                if (select.querySelector(`option[value="npc::${npc.id}"]`)) return;
                const opt = document.createElement("option");
                opt.value = `npc::${npc.id}`;
                opt.innerText = `[NPC] ${npc.nome}`;
                select.appendChild(opt);
            });
            if (prefillValue) select.value = prefillValue;
        });
    }
    return select;
}

// Igual a criarSelectFichas, mas SÓ de um lado (só fichas de jogador OU
// só NPCs) — usado pelo painel "Causar Condição" (ver
// montarPainelCondicaoMestre logo abaixo), que pede duas caixas
// separadas em vez de uma única lista misturada: uma pra escolher um
// jogador, outra pra escolher um NPC. O valor sempre sai no formato
// "ficha::{id}" / "npc::{id}", igual ao select combinado, pra poder
// reaproveitar o mesmo split(\"::\") no resto do código.
// criarSelectPersonagemPorTipo, obterOuCriarParticipanteMestre,
// CONDICOES_MESTRE e montarPainelCondicaoMestre foram movidos pra
// mestre/painel-mestre.js no Passo 27 do plano de modularização de
// ficha.js — ver import no topo deste arquivo.

// montarPainelNpcs, abrirEdicaoNpcDetalhado, montarFormularioNpcDetalhado
// e montarChecklistReducaoNpc foram movidos pra mestre/npcs.js no
// Passo 28 do plano de modularização de ficha.js — ver import no
// topo deste arquivo.

// montarPainelBibliotecaItens, montarPainelBibliotecaReceitas e
// montarDashboardFichas foram movidos pra mestre/bibliotecas.js no
// Passo 29 do plano de modularização de ficha.js (ficha.js não
// precisou de import próprio: só mestre/acoes-pendentes.js os chama).
// montarBarraFiltro, itemPassaFiltroCategoria e
// montarListaComScrollInfinito continuam aqui embaixo (são usados
// também por mestre/npcs.js, mestre/bibliotecas.js e outros painéis).

export function criarInput(tipo, placeholder) {
    const input = document.createElement("input");
    input.type = tipo;
    input.placeholder = placeholder;
    return input;
}

// ---------------------------------------------------------------------
// Categoria como texto livre com sugestão (plano-busca-categorias.txt,
// Fase A) — usada pelos 3 bancos (NPCs, Itens Globais, Receitas
// Globais). Calcula, na hora, os valores distintos de `campo` já em uso
// num cache (sem vazio, sem duplicata, ordenado alfabético) — não
// existe lista de categorias sincronizada à parte no Firebase, é sempre
// derivada do que já está salvo nos registros.
// ---------------------------------------------------------------------
export function categoriasDistintas(cache, campo = "categoria") {
    const vistas = new Set();
    (cache || []).forEach(registro => {
        const valor = (registro && registro[campo] || "").trim();
        if (valor) vistas.add(valor);
    });
    return [...vistas].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

// ---------------------------------------------------------------------
// Scroll infinito genérico: em vez de jogar a lista inteira no DOM de
// uma vez (o Banco Global de Itens/Receitas só cresce com o tempo),
// renderiza só a primeira leva (tamanhoPagina) e vai completando o
// resto conforme o usuário rola pra perto do fim — mesma ideia do feed
// do Instagram. Usa um IntersectionObserver numa "sentinela" invisível
// no fim da lista: quando ela entra na área visível do container que
// rola de verdade (scrollRoot), carrega mais um lote.
// ---------------------------------------------------------------------
// ---------------------------------------------------------------------
// Barra de busca por nome + filtro de categoria (plano-busca-categorias.txt,
// Fase B) — reaproveitada pelos 3 painéis de listagem do Banco Global
// (NPCs, Itens, Receitas). O filtro de categoria funciona em AND com o
// texto digitado, e a lista de categorias do <select> é recalculada na
// hora a partir do cache atual (mesmo espírito de categoriasDistintas,
// Fase A — só que aqui cada opção já vem com a contagem entre
// parênteses). `campo` é o nome do campo de categoria no objeto: varia
// entre os 3 bancos ("categoria" pra NPCs/Receitas, "categoriaBanco"
// pra Itens — ver nota sobre a colisão de nome em prepararModalItem).
// ---------------------------------------------------------------------
const SEM_CATEGORIA = "__sem_categoria__";

export function montarBarraFiltro(corpo, { placeholderBusca = "Buscar por nome..." } = {}) {
    const linha = document.createElement("div");
    linha.style.display = "flex";
    linha.style.gap = "8px";
    linha.style.flexWrap = "wrap";
    linha.style.marginBottom = "10px";

    const busca = criarInput("text", placeholderBusca);
    busca.style.flex = "1 1 200px";

    const selectCategoria = document.createElement("select");
    selectCategoria.style.flex = "1 1 160px";

    linha.append(busca, selectCategoria);
    corpo.appendChild(linha);

    // Recalcula as <option> do select a partir do cache atual, mantendo
    // a categoria selecionada se ela ainda existir entre as opções
    // (senão volta pra "Todas as categorias" — ex.: categoria escolhida
    // que não tem mais nenhum registro).
    function popularSelectCategoria(cache, campo = "categoria") {
        const valorAtual = selectCategoria.value;
        const contagem = new Map();
        let semCategoria = 0;
        (cache || []).forEach(registro => {
            const valor = (registro && registro[campo] || "").trim();
            if (!valor) { semCategoria++; return; }
            contagem.set(valor, (contagem.get(valor) || 0) + 1);
        });
        selectCategoria.innerHTML = "";
        const optTodas = document.createElement("option");
        optTodas.value = "";
        optTodas.innerText = "Todas as categorias";
        selectCategoria.appendChild(optTodas);
        [...contagem.keys()].sort((a, b) => a.localeCompare(b, "pt-BR")).forEach(cat => {
            const opt = document.createElement("option");
            opt.value = cat;
            opt.innerText = `${cat} (${contagem.get(cat)})`;
            selectCategoria.appendChild(opt);
        });
        if (semCategoria > 0) {
            const opt = document.createElement("option");
            opt.value = SEM_CATEGORIA;
            opt.innerText = `Sem categoria (${semCategoria})`;
            selectCategoria.appendChild(opt);
        }
        selectCategoria.value = [...selectCategoria.options].some(o => o.value === valorAtual) ? valorAtual : "";
    }

    return { busca, selectCategoria, popularSelectCategoria };
}

// Testa um registro (npc / item / receita) contra o <select> de
// categoria montado acima. Select em "" (Todas) sempre passa.
export function itemPassaFiltroCategoria(registro, selectCategoria, campo = "categoria") {
    const filtro = selectCategoria.value;
    if (!filtro) return true;
    const valor = (registro && registro[campo] || "").trim();
    if (filtro === SEM_CATEGORIA) return !valor;
    return valor === filtro;
}

export function montarListaComScrollInfinito({ container, scrollRoot, itens, renderItem, tamanhoPagina = 20, mensagemVazia = "Nada encontrado.", contadorEl = null }) {
    container.innerHTML = "";
    if (contadorEl) contadorEl.innerText = "";
    if (!itens.length) {
        container.innerHTML = `<p class="hint">${mensagemVazia}</p>`;
        return;
    }

    let carregados = 0;
    const sentinela = document.createElement("div");
    sentinela.className = "scroll-infinito-sentinela";
    container.appendChild(sentinela);

    const observer = new IntersectionObserver((entradas) => {
        if (entradas.some(e => e.isIntersecting)) carregarMais();
    }, { root: scrollRoot || null, rootMargin: "300px" });

    function carregarMais() {
        const proximos = itens.slice(carregados, carregados + tamanhoPagina);
        proximos.forEach(it => container.insertBefore(renderItem(it), sentinela));
        carregados += proximos.length;
        if (contadorEl) {
            contadorEl.innerText = carregados < itens.length
                ? `Mostrando ${carregados} de ${itens.length} — role pra ver mais`
                : `${itens.length} no total`;
        }
        if (carregados >= itens.length) observer.disconnect();
    }

    carregarMais();
    if (carregados < itens.length) observer.observe(sentinela);
}
