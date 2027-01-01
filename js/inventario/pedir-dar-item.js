// CHUVA DE NEON — pedir-dar-item (recortado do antigo abas/inventario.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { el, toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { escapeHtml } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { abrirModalEdicao, abrirModalNovo } from "./janela-base.js?v=20270101-concentracao1";
import { contextoDarItem } from "./usar-item.js?v=20270101-concentracao1";
import { criarAcaoPendente } from "../mestre/pedidos-mestre.js?v=20270101-concentracao1";
import { transferirItemEntreFichas, lerMoverItemLivre } from "../mestre/transferir-item.js?v=20270101-concentracao1";
import { listaCategorias, nomeCategoria } from "./regras-inventario.js?v=20270101-concentracao1";
import { rotuloTag } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { buscarItensGlobaisPorNome } from "../dados/itens-globais.js?v=20270101-concentracao1";


// ---------------------------------------------------------------------
// "Solicitar item" — jogador escolhe um item do Banco Global (ou cria um
// novo lá, se ainda não existir) e manda um pedido pra fila de Ações
// Pendentes; o Mestre só aprova/rejeita (ver "solicitar_item" em
// mestre.js e o botão "Inspecionar item" em mestre/acoes-pendentes.js).
// Painel simples, à parte do modal genérico de entidade — só busca +
// selecionar + escolher categoria de destino.
// ---------------------------------------------------------------------
let itemBancoSelecionadoParaSolicitar = null;

function popularCategoriaSolicitarItem() {
    if (!estado.fichaAtual) return;
    const escolhaAnterior = el.solicitarItemCategoria.value;
    const categorias = listaCategorias(estado.fichaAtual);
    el.solicitarItemCategoria.innerHTML = categorias.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.nome)}</option>`).join("");
    if (categorias.some(c => c.id === escolhaAnterior)) el.solicitarItemCategoria.value = escolhaAnterior;
}

function resetarPainelSolicitarItem() {
    itemBancoSelecionadoParaSolicitar = null;
    el.solicitarItemBusca.value = "";
    el.solicitarItemOpcoes.style.display = "none";
    el.solicitarItemOpcoes.innerHTML = "";
    el.solicitarItemSelecionadoHint.style.display = "none";
    el.solicitarItemInspecionar.disabled = true;
    el.solicitarItemEnviar.disabled = true;
}

export function configurarSolicitarItem() {
    el.btnSolicitarItem.addEventListener("click", () => {
        const abrir = el.painelSolicitarItem.style.display === "none";
        el.painelSolicitarItem.style.display = abrir ? "block" : "none";
        if (abrir) { popularCategoriaSolicitarItem(); resetarPainelSolicitarItem(); }
    });

    el.solicitarItemCancelar.addEventListener("click", () => {
        el.painelSolicitarItem.style.display = "none";
        resetarPainelSolicitarItem();
    });

    el.solicitarItemBusca.addEventListener("input", () => {
        itemBancoSelecionadoParaSolicitar = null;
        el.solicitarItemInspecionar.disabled = true;
        el.solicitarItemEnviar.disabled = true;
        el.solicitarItemSelecionadoHint.style.display = "none";
        const encontrados = buscarItensGlobaisPorNome(estado.itensGlobaisCache, el.solicitarItemBusca.value);
        el.solicitarItemOpcoes.innerHTML = "";
        if (!encontrados.length) {
            el.solicitarItemOpcoes.style.display = el.solicitarItemBusca.value.trim() ? "block" : "none";
            if (el.solicitarItemBusca.value.trim()) {
                el.solicitarItemOpcoes.innerHTML = `<div class="opcao-vazia">Nenhum item encontrado — clique em "+ Criar novo item no Banco" se ele ainda não existe.</div>`;
            }
            return;
        }
        encontrados.forEach(it => {
            const div = document.createElement("div");
            div.className = "opcao";
            div.innerText = `${it.nome} — ${rotuloTag(it.tag)}${it.peso ? ` · ${it.peso} kg` : ""}`;
            div.addEventListener("click", () => {
                itemBancoSelecionadoParaSolicitar = it;
                el.solicitarItemBusca.value = it.nome;
                el.solicitarItemOpcoes.style.display = "none";
                el.solicitarItemInspecionar.disabled = false;
                el.solicitarItemEnviar.disabled = false;
                el.solicitarItemSelecionadoHint.style.display = "block";
                el.solicitarItemSelecionadoHint.innerHTML = `Selecionado: <strong>${escapeHtml(it.nome)}</strong> (${escapeHtml(rotuloTag(it.tag))}${it.nivelTag ? `, nível ${it.nivelTag}` : ""})`;
            });
            el.solicitarItemOpcoes.appendChild(div);
        });
        el.solicitarItemOpcoes.style.display = "block";
    });

    el.solicitarItemInspecionar.addEventListener("click", () => {
        if (!itemBancoSelecionadoParaSolicitar) return;
        abrirModalEdicao("itensGlobais", itemBancoSelecionadoParaSolicitar.id);
    });

    // "+ Criar novo item no Banco" — abre o mesmo modal completo de item
    // (tag, peso, perícia, dano etc.) que o Mestre usa na Biblioteca, só
    // que agora liberado pro jogador criar (nunca editar — ver
    // abrirModalNovo/salvarItemBancoDoModal em ficha.js). Depois de
    // salvo, o jogador busca o nome de novo aqui pra selecionar e enviar
    // o pedido.
    el.solicitarItemCriarNovo.addEventListener("click", () => {
        abrirModalNovo("itensGlobais");
    });

    el.solicitarItemEnviar.addEventListener("click", async () => {
        if (!estado.fichaAtual || !estado.fichaAtualId || estado.isMestre) return;
        if (!itemBancoSelecionadoParaSolicitar) { toast("Escolha um item do Banco Global primeiro.", "erro"); return; }
        const categoriaDestino = el.solicitarItemCategoria.value || "levando";
        const nomeCategoriaDestino = nomeCategoria(estado.fichaAtual, categoriaDestino);
        const nomeJogador = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || estado.fichaAtualId;
        await criarAcaoPendente({
            tipo: "solicitar_item",
            fichaId: estado.fichaAtualId,
            nomeJogador,
            detalhe: `${nomeJogador} está solicitando o item "${itemBancoSelecionadoParaSolicitar.nome}" (pra "${nomeCategoriaDestino}").`,
            payload: {
                itemGlobalId: itemBancoSelecionadoParaSolicitar.id,
                itemNome: itemBancoSelecionadoParaSolicitar.nome,
                categoriaDestino
            }
        });
        toast("Pedido de item enviado ao Mestre.");
        el.painelSolicitarItem.style.display = "none";
        resetarPainelSolicitarItem();
    });
}

export function configurarDarItem() {
    el.darItemCancelar.addEventListener("click", () => {
        el.modalDarItem.classList.remove("active");
        contextoDarItem.atual = null;
    });
    el.modalDarItem.addEventListener("click", (e) => {
        if (e.target === el.modalDarItem) {
            el.modalDarItem.classList.remove("active");
            contextoDarItem.atual = null;
        }
    });
    el.darItemConfirmar.addEventListener("click", async () => {
        if (!contextoDarItem.atual || !estado.fichaAtualId) return;
        const fichaDestinoId = el.darItemSelect.value;
        if (!fichaDestinoId) { toast("Escolha pra quem dar o item.", "erro"); return; }
        const { itemId, item } = contextoDarItem.atual;
        const nomeJogador = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || estado.fichaAtualId;
        const nomeDestino = (estado.todasAsFichasCache[fichaDestinoId] && estado.todasAsFichasCache[fichaDestinoId].config && estado.todasAsFichasCache[fichaDestinoId].config.nomeExibicao) || fichaDestinoId;
        // Se o Mestre liberou "mover item sem aprovação" nesta mesa, a
        // entrega acontece na hora (e só fica registrada no Registro).
        let moverLivre = false;
        try { moverLivre = await lerMoverItemLivre(); } catch (e) { console.warn(e); }
        if (moverLivre) {
            const resultado = await transferirItemEntreFichas(estado.fichaAtualId, itemId, fichaDestinoId);
            if (!resultado.ok) {
                toast(`Não deu pra entregar: ${resultado.motivo}`, "erro");
            } else {
                toast(`"${item.nome}" entregue para ${nomeDestino}.`);
                el.modalDarItem.classList.remove("active");
                contextoDarItem.atual = null;
            }
            return;
        }
        await criarAcaoPendente({
            tipo: "dar_item",
            fichaId: estado.fichaAtualId,
            nomeJogador,
            detalhe: `${nomeJogador} quer dar "${item.nome}" para ${nomeDestino}.`,
            payload: { itemId, itemNome: item.nome, fichaDestinoId, fichaDestinoNome: nomeDestino }
        });
        toast("Pedido de transferência enviado ao Mestre.");
        el.modalDarItem.classList.remove("active");
        contextoDarItem.atual = null;
    });
}
