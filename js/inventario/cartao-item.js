// CHUVA DE NEON — cartao-item (recortado do antigo abas/inventario.js)
import { ligarBotoesUsoEquipar, ligarGuardarTransferir, ligarBotoesArmaSaldo, ligarCliqueEConteudo } from "./cartao-item-acoes.js?v=20270101-concentracao1";
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { escapeHtml, alternarAtivoEntidade } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { abrirModalEdicao } from "./janela-base.js?v=20270101-concentracao1";
import { armaUsaCarregador, anexarAcessorioArma, desanexarAcessorioArma, acoplarModuloExplosivo, desacoplarModuloExplosivo, listaModulosInventario, moduloAcopladoDe } from "./municao-acessorios.js?v=20270101-concentracao1";
import { resumoModificadores } from "../saude/drogas-medicamentos.js?v=20270101-concentracao1";
import { cenarioAtualDoPersonagem } from "../saude/implantes-cirurgia.js?v=20270101-concentracao1";
import "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { itemPodeUsar, itemPodeEquipar, itemEhEquipavel, carregadorEstaAnexado, acessorioEstaAnexado, listaAcessoriosInventario, listaAcessoriosAnexados, limiteAcessoriosArma, ehContainer, itensDentroDe, volumeTotalDentroDe, rotuloSubtipoPorte, listaCompartimentos, maosDisponiveis, itemPodeEquiparContainer, subtipoPorteExclusivo } from "./regras-inventario.js?v=20270101-concentracao1";
import { ehCarregador, ehAcessorioArma, ehArma, ehArmaDeFogo, ehExplosivo, periciaUsoComoArray, ehFerramentaCriacaoGeral, rotuloTag, rotuloClasseProtecao, rotuloCalibre, rotuloLocalProtecao, arredondarMoeda, TIPOS_DANO, itemOcupaMao, slotsTomada, PERICIAS_FERRAMENTA_CRIACAO } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { tomadaSlotsOcupados, chipEstaAtivo } from "../ficha/regras-modificadores.js?v=20270101-concentracao1";

// Monta o <li> de um item do inventário (usado tanto pros itens de topo
// quanto, recursivamente, pros itens guardados dentro de um recipiente —
// ver criarUlFilhosContainer abaixo). `nivel` é só a profundidade de
// aninhamento (0 = solto na categoria), usada pra indentar visualmente.
// Qual item de dinheiro físico está com a caixinha de "quanto
// depositar" aberta no inventário (só 1 por vez) — mesmo padrão de
// dinheiroCenarioAbertoId, ver renderizarCenarios.
export let itemDinheiroCaixaAbertaId = null;

// Fecha a caixinha de "quanto depositar" de dinheiro físico (se estiver
// aberta) — chamada de ficha.js/depositarDinheiroItem depois que o
// pedido é enviado ao Mestre, já que essa variável de controle agora
// mora só aqui.
export function fecharCaixaDepositarDinheiroItem() {
    itemDinheiroCaixaAbertaId = null;
}

// ---------------------------------------------------------------------
// Popup flutuante de detalhes do item — ao clicar num item da lista,
// abre uma caixinha com tudo que antes ficava escondido no hover (tag,
// peso, volume, calibre etc., descrição, Editar), posicionada perto de
// onde o mouse clicou. Só um item por vez (mesmo padrão de
// itemDinheiroCaixaAbertaId acima); é recriada do zero a cada
// renderizarInventario (nunca fica com dado velho se o Firebase
// atualizar o inventário com o popup aberto — ver o remove() no topo de
// renderizarInventario e o reset no fim dela, ambos mais abaixo).
export let itemPopupAbertoId = null;
export let itemPopupPosicao = null; // { x, y } do clique que abriu o popup
export let itemPopupFoiRenderizadoNesteCiclo = false;
let listenerFecharItemPopupRegistrado = false;
export function marcarPopupNaoRenderizado() { itemPopupFoiRenderizadoNesteCiclo = false; }

export function fecharItemPopup() {
    itemPopupAbertoId = null;
    itemPopupPosicao = null;
    document.getElementById("item-popup-flutuante")?.remove();
}

// Registrado uma única vez (guardado pela flag acima) — fecha o popup
// em qualquer clique que sobre até o document. O clique que ABRE o
// popup (li) e cliques DENTRO do próprio popup chamam e.stopPropagation()
// antes disso, então só clique de fato "fora" chega aqui.
export function registrarFechamentoItemPopupPorCliqueFora() {
    if (listenerFecharItemPopupRegistrado) return;
    listenerFecharItemPopupRegistrado = true;
    document.addEventListener("click", () => {
        if (itemPopupAbertoId !== null) fecharItemPopup();
    });
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && itemPopupAbertoId !== null) fecharItemPopup();
    });
}

// Cria (ou recria) a caixinha flutuante pro item `id`, com o conteúdo já
// pronto (mesmos chips/descrição/botão Editar que antes iam dentro do
// card). Posiciona ACIMA do ponto de clique guardado em itemPopupPosicao,
// e reajusta pra caber na tela (vira embaixo se não tiver espaço em cima,
// e não deixa vazar pelas laterais).
export function abrirItemPopup(id, it, { chipsDetalhesHtml, descricaoHtml, btnEditarHtml }) {
    document.getElementById("item-popup-flutuante")?.remove();
    const popup = document.createElement("div");
    popup.id = "item-popup-flutuante";
    popup.className = "item-popup-flutuante";
    popup.innerHTML = `
        <div class="item-popup-cabecalho">
            <span class="item-popup-titulo">${escapeHtml(it.nome)}</span>
            <button type="button" class="item-popup-fechar" title="Fechar">×</button>
        </div>
        <div class="entity-detalhes-chips">${chipsDetalhesHtml}</div>
        ${descricaoHtml}
        ${btnEditarHtml}
    `;
    popup.addEventListener("click", (e) => e.stopPropagation());
    document.body.appendChild(popup);

    const btnFechar = popup.querySelector(".item-popup-fechar");
    if (btnFechar) btnFechar.addEventListener("click", (e) => {
        e.stopPropagation();
        fecharItemPopup();
    });
    const btnEditarPopup = popup.querySelector(".btn-editar-item-expandido");
    if (btnEditarPopup) btnEditarPopup.addEventListener("click", (e) => {
        e.stopPropagation();
        fecharItemPopup();
        abrirModalEdicao("inventario", id);
    });

    const margem = 8;
    const pos = itemPopupPosicao || { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const rect = popup.getBoundingClientRect();
    let left = pos.x - rect.width / 2;
    left = Math.max(margem, Math.min(left, window.innerWidth - rect.width - margem));
    let top = pos.y - rect.height - 12; // acima do clique, por padrão
    if (top < margem) top = Math.min(pos.y + 12, window.innerHeight - rect.height - margem); // sem espaço em cima -> abre embaixo
    popup.style.left = `${left}px`;
    popup.style.top = `${top}px`;
}

export function criarLiItem(id, it, { categorias, modificadoresPlanos, nivel }) {
    const li = document.createElement("li");
    // Item com modificadores estruturados (ex: colete que dá +Defesa)
    // ganha o mesmo botão de ativo/desativado das vantagens/etc —
    // pra "vestir/tirar" o efeito sem removê-lo do inventário. Droga é
    // exceção: seu campo `modificadores` descreve o efeito de QUANDO
    // CONSUMIDA (botão "Consumir", ver consumirDroga) — não um efeito
    // passivo pra ligar/desligar, então não ganha esse botão.
    const temEfeitoItem = !!(it.modificadores && it.modificadores.length) && it.tag !== "droga";
    const ativoItem = it.ativo !== false;
    if (temEfeitoItem && !ativoItem) li.classList.add("entidade-desativada");
    const kitGeral = ehFerramentaCriacaoGeral(it.tag);
    const periciasUsoItem = periciaUsoComoArray(it.periciaUso);
    const podeUsar = itemPodeUsar(it) && (!!periciasUsoItem.length || kitGeral);
    const ehFogo = ehArma(it.tag) && ehArmaDeFogo(it.periciaUso);
    const semCarregador = ehFogo && !armaUsaCarregador(it);
    const temCamaraExtraItem = ehFogo && !!(it.arma && it.arma.temCamaraExtra);
    const camaraCarregadaItem = temCamaraExtraItem && !!(it.arma && it.arma.camaraCarregada);
    const ehArmaItem = ehArma(it.tag);
    const ehExplosivoItem = ehExplosivo(it.tag);
    const moduloAcopladoItem = ehExplosivoItem ? moduloAcopladoDe(estado.fichaAtual, it) : null;
    const modulosDisponiveisItem = ehExplosivoItem
        ? listaModulosInventario(estado.fichaAtual).filter(m => m.categoria === "levando")
        : [];
    const ehEquipavelItem = itemEhEquipavel(it);
    const equipadaItem = !!it.equipada;
    const podeEquipar = itemPodeEquipar(it);
    const tagLabel = rotuloTag(it.tag) + (it.nivelTag ? ` nível ${it.nivelTag}` : "");
    const periciaLabel = periciasUsoItem.length
        ? ` · Usa: ${escapeHtml(periciasUsoItem.join(", "))}`
        : (kitGeral ? ` · Usa: ${PERICIAS_FERRAMENTA_CRIACAO.join(", ")} (escolhe ao usar)` : "");
    const classeLabel = it.classeProtecao ? ` · Classe de Proteção ${escapeHtml(rotuloClasseProtecao(it.classeProtecao))}` : "";
    const saldoLabel = it.ehSaldo
        ? (it.tag === "eletronico"
            ? ` · Saldo: CN$ ${arredondarMoeda(it.saldoNotas)} em notas + CN$ ${arredondarMoeda(it.saldoMoedas)} em moedas`
            : ` · Saldo: CN$ ${arredondarMoeda(it.saldoValor)}`)
        : "";
    const quantidadeLabel = (it.quantidade && it.quantidade > 1) ? ` (x${it.quantidade})` : "";
    const calibreLabel = it.calibre ? ` · Calibre ${escapeHtml(rotuloCalibre(it.calibre))}` : "";
    const reducaoLabel = (it.reducoesDano && it.reducoesDano.length)
        ? ` · Reduz: ${it.reducoesDano.map(r => `${TIPOS_DANO.find(t => t.key === r.tipo)?.label || r.tipo} -${r.valor}`).join(", ")}`
        : "";
    const localProtegidoLabel = it.localProtegido ? ` · Protege: ${escapeHtml(rotuloLocalProtecao(it.localProtegido))}` : "";
    const carregadorLabel = it.carregador
        ? ` · Munição: ${it.carregador.municaoAtual || 0}/${it.carregador.capacidadeMax || 0}`
        : "";
    const projetilLabel = it.projetil ? ` · Quantidade: ${it.projetil.quantidade || 0}` : "";
    // Acessórios de arma (manual pg. 75) — ver anexarAcessorioArma/
    // desanexarAcessorioArma em ficha.js e comentário em TAGS_ITEM
    // (dados-manual.js) pra como o efeito funciona sem hardcode.
    const acessoriosAnexadosItem = ehArmaItem ? listaAcessoriosAnexados(estado.fichaAtual, it) : [];
    const limiteAcessoriosItem = ehArmaItem ? limiteAcessoriosArma(it) : 0;
    const acessoriosDisponiveisItem = ehArmaItem
        ? listaAcessoriosInventario(estado.fichaAtual).filter(a => a.categoria === "levando")
        : [];
    const acessoriosLabel = ehArmaItem
        ? ` · Acessórios: ${acessoriosAnexadosItem.length}/${limiteAcessoriosItem}`
        : "";
    // Resumo do que o PRÓPRIO acessório faz (ex: "Dificuldade: Acertar
    // +1"), visível direto na lista — sem isso, um item novo com essa
    // tag não mostraria nada além de peso/volume/nível até alguém abrir
    // "Editar item".
    const resumoAcessorioItem = ehAcessorioArma(it.tag) ? resumoModificadores(it) : "";
    const acessorioResumoLabel = resumoAcessorioItem ? ` · Efeito: ${resumoAcessorioItem}` : "";
    const carregadorAnexadoIdItem = (it.arma && it.arma.carregadorId) || null;
    const carregadorAnexadoObjItem = carregadorAnexadoIdItem ? estado.fichaAtual.inventario?.[carregadorAnexadoIdItem] : null;
    const carregadorInternoItem = (it.arma && it.arma.carregadorInterno) || null;
    const armaEstaCarregadaItem = ehFogo && (semCarregador
        ? (Number(carregadorInternoItem?.municaoAtual) || 0) > 0
        : !!carregadorAnexadoObjItem);
    const carregadorAnexadoLabel = (ehFogo && it.arma)
        ? (semCarregador
            ? ` · Munição: ${carregadorInternoItem?.municaoAtual || 0}/${carregadorInternoItem?.capacidadeMax || 0}`
            : (carregadorAnexadoObjItem
                ? ` · Carregador: ${escapeHtml(carregadorAnexadoObjItem.nome)} (${carregadorAnexadoObjItem.carregador?.municaoAtual || 0}/${carregadorAnexadoObjItem.carregador?.capacidadeMax || 0})`
                : " · Sem carregador anexado"))
        : "";
    const camaraLabel = temCamaraExtraItem ? ` · Câmara: ${camaraCarregadaItem ? "carregada (+1)" : "vazia"}` : "";
    // Tooltip do carregador: só aparece ao passar o mouse por cima,
    // listando os projéteis carregados dentro dele.
    const tooltipCarregador = it.carregador
        ? (it.carregador.projeteisCarregados && it.carregador.projeteisCarregados.length
            ? it.carregador.projeteisCarregados.map(p => `${p.nome} x${p.quantidade}`).join("\n")
            : "Carregador vazio.")
        : "";

    // Recipiente (mochila etc.): mostra quantos itens tem guardado
    // dentro e um botão de expandir/recolher — a lista de filhos (se
    // aberto) é montada à parte, em criarUlFilhosContainer, e anexada
    // logo depois deste <li> na lista principal.
    const ehContainerItem = ehContainer(it.tag);
    const filhosContainer = ehContainerItem ? itensDentroDe(estado.fichaAtual, id) : [];
    const containerAberto = estado.containersInventarioAbertos.has(id);
    const containerLabel = ehContainerItem
        ? ` · ${filhosContainer.length ? `${filhosContainer.length} item(ns) guardado(s)` : "Vazio"}`
        : "";
    // Barrinha(s) de ocupação por compartimento (passo 13, seção 5.2 do
    // projeto-slots-porte.txt): antes só entrava depois de expandir o
    // container (▸), num bloco cheio de largura embaixo do card — em
    // container com vários compartimentos isso inflava demais a lista.
    // Agora entra AQUI, no meio da linha principal (entre o nome e os
    // botões — mesma faixa do .entity-badges), sempre visível, pra
    // qualquer container (mochila, cinto, bolsa, roupa...) — e some de
    // vez o antigo painel de baixo (ver mais abaixo, onde só a lista de
    // filhos continua atrás do clique em expandir).
    const painelCompartimentosHtml = ehContainerItem
        ? `<div class="compartimentos-inline">${(() => {
            const compartimentosContainer = listaCompartimentos(it);
            if (!compartimentosContainer.length) {
                return `<span class="volume-bar-texto volume-bar-texto-estourado">⚠️ Sem compartimento cadastrado.</span>`;
            }
            return compartimentosContainer.map(comp => {
                const usado = volumeTotalDentroDe(estado.fichaAtual, id, comp.id);
                const capacidade = Number(comp.capacidadeVolume) || 0;
                const estourado = capacidade > 0 && usado > capacidade;
                const pct = capacidade > 0 ? Math.min(100, Math.round((usado / capacidade) * 100)) : 0;
                return `
                    <div class="compartimento-badge compartimento-badge-inline" title="${escapeHtml(comp.nome || "Compartimento")}: ${usado}${capacidade > 0 ? `/${capacidade}` : " (sem limite definido)"}">
                        <span class="volume-bar-texto${estourado ? " volume-bar-texto-estourado" : ""}">🎒 ${escapeHtml(comp.nome || "Compartimento")}: ${usado}${capacidade > 0 ? `/${capacidade}` : ""}</span>
                        ${capacidade > 0 ? `<div class="volume-bar-track"><div class="volume-bar-fill${estourado ? " volume-bar-estourado" : ""}" style="width:${pct}%;"></div></div>` : ""}
                    </div>
                `;
            }).join("");
        })()}</div>`
        : "";
    // Botão "equipada" do container (passo 14, seção 5.2 do
    // projeto-slots-porte.txt): reaproveita o mesmo campo `equipada` das
    // armas/itens comuns, mas com rótulo de AÇÃO específico por
    // subtipoPorte em vez do genérico "Equipado/Desequipado" — reflete
    // melhor o que "vestir uma calça" ou "carregar uma mochila" significa
    // na hora de decidir. Container só pode ser (des)equipado estando em
    // "levando consigo" (mesma regra de itemPodeEquipar pra itens comuns).
    const podeEquiparContainerItem = ehContainerItem && it.categoria === "levando";
    const ROTULOS_BOTAO_EQUIPAR_CONTAINER = {
        roupa: { ligar: "👕 Vestir", desligar: "👕 Tirar", tituloLigar: "Vestir esta peça de roupa", tituloDesligar: "Vestindo agora — clique pra tirar" },
        cinto: { ligar: "👖 Vestir", desligar: "👖 Tirar", tituloLigar: "Vestir este cinto", tituloDesligar: "Vestindo agora — clique pra tirar" },
        mochila: { ligar: "🎒 Carregar nas costas", desligar: "🎒 Tirar", tituloLigar: "Carregar esta mochila nas costas", tituloDesligar: "Carregando nas costas agora — clique pra tirar" },
        bolsa_mao: { ligar: "✋ Segurar", desligar: "✋ Largar", tituloLigar: "Segurar esta bolsa/maleta (ocupa 1 mão)", tituloDesligar: "Segurando agora — clique pra largar" }
    };
    const rotuloContainerAtual = ehContainerItem ? (ROTULOS_BOTAO_EQUIPAR_CONTAINER[it.subtipoPorte] || ROTULOS_BOTAO_EQUIPAR_CONTAINER.mochila) : null;

    // Passo 15 (seção 5.2 do projeto-slots-porte.txt) — duas travas extras
    // que só importam na hora de LIGAR (equipar); desequipar sempre libera
    // recurso, então nunca é bloqueado por elas:
    //   a) Mão livre: item comum equipável (arma etc.) sempre ocupa mão;
    //      container só ocupa se subtipoPorteOcupaMao(subtipoPorte) — hoje
    //      só bolsa_mao. Ver maosDisponiveis em inventario.js (base 2).
    //   b) Exclusividade: subtipos com exclusivo=true (nenhum, por
    //      enquanto — ver SUBTIPOS_PORTE em dados-manual.js) não deixam
    //      equipar um segundo enquanto já existe outro do mesmo subtipo
    //      equipado — ver itemPodeEquiparContainer. Hoje dá pra vestir
    //      cinto + jaqueta + mochila + colete etc. tudo junto sem trava,
    //      já que a mesa é monitorada pelo Mestre item a item.
    // podeEquipar (inventario.js) já cobre QUALQUER item comum
    // (não-container) — arma, item marcado equipável, ou item comum
    // qualquer — pra poder ir pra mão; container segue seu próprio
    // fluxo de vestir/carregar (podeEquiparContainerItem).
    const podeEquiparCategoria = ehContainerItem ? podeEquiparContainerItem : podeEquipar;
    const ocupaMaoEsteItem = (ehCarregador(it.tag) && carregadorEstaAnexado(estado.fichaAtual, id)) || (ehAcessorioArma(it.tag) && acessorioEstaAnexado(estado.fichaAtual, id)) ? false : itemOcupaMao(it.tag, it.subtipoPorte);
    const maosNecessariasItem = Number(it.maosNecessarias) || 1;
    const maosLivresAtuais = maosDisponiveis(estado.fichaAtual);
    const semMaosLivres = !equipadaItem && ocupaMaoEsteItem && maosLivresAtuais < maosNecessariasItem;
    const conflitoExclusividade = ehContainerItem && !equipadaItem && subtipoPorteExclusivo(it.subtipoPorte) && !itemPodeEquiparContainer(estado.fichaAtual, it, id);
    // Variáveis finais consumidas no template abaixo: container usa seu
    // próprio texto/título por subtipoPorte; item comum/arma mantém o
    // rótulo genérico de sempre (✅ Equipado / ○ Desequipado / 🗡️ Equipada).
    // Todo item "levando" precisa de um lugar físico válido (mão ou
    // vestido/carregado) — então o botão sempre aparece pra qualquer
    // item que não esteja guardado dentro de outra coisa: equipável
    // (arma/marcado), container (vestir/carregar), ou item comum
    // qualquer (segurar/largar da mão — ver itemPodeSerLevadoSolto em
    // inventario.js).
    const mostrarBtnEquipar = true;
    const podeEquiparBtn = podeEquiparCategoria && !semMaosLivres && !conflitoExclusividade;
    const textoBtnEquipar = ehEquipavelItem
        ? (equipadaItem ? (ehArmaItem ? "🗡️ Equipada" : (ehExplosivoItem ? "💣 Equipada" : "✅ Equipado")) : "○ Desequipado")
        : (ehContainerItem
            ? (rotuloContainerAtual ? (equipadaItem ? rotuloContainerAtual.desligar : rotuloContainerAtual.ligar) : "")
            : (equipadaItem ? "🤚 Na mão" : "○ Solto"));
    const tituloBtnEquipar = !podeEquiparCategoria
        ? "Precisa estar em 'Levando consigo' pra equipar"
        : conflitoExclusividade
            ? `Já tem outra peça de "${rotuloSubtipoPorte(it.subtipoPorte)}" equipada — desequipe-a primeiro.`
            : semMaosLivres
                ? `Sem mãos livres (${maosLivresAtuais}/2)`
                : (ehEquipavelItem
                    ? (equipadaItem ? "Equipado agora — clique pra desequipar" : "Desequipado — clique pra equipar e poder usar")
                    : (ehContainerItem
                        ? (rotuloContainerAtual ? (equipadaItem ? rotuloContainerAtual.tituloDesligar : rotuloContainerAtual.tituloLigar) : "")
                        : (equipadaItem ? "Na mão agora — clique pra largar" : "Solto — clique pra segurar na mão")));

    // Chave de veículo (ver plano-veiculos.txt, adendo "chave"): mostra
    // qual carro ela destranca, pra não virar uma "Chave" solta sem
    // contexto na lista de inventário. Veículo pode ter sido excluído
    // depois — nesse caso não mostra nada em vez de quebrar o texto.
    const veiculoDaChave = it.tag === "chave" && it.veiculoId ? estado.fichaAtual.veiculos?.[it.veiculoId] : null;
    const chaveLabel = veiculoDaChave ? ` · Destranca: ${escapeHtml(veiculoDaChave.nome || "(sem nome)")}` : "";

    // Tomada/Chip (manual pg. 84 — ver slotsTomada/efeitoChip em
    // dados-manual.js e chipEstaAtivo/tomadaSlotsOcupados em regras.js):
    // mostra a informação mecânica que só esses dois subtipos de
    // implante têm (slots ocupados da Tomada / status de encaixe do
    // Chip), direto na lista do inventário, sem precisar abrir o item.
    let implanteInfoLabel = "";
    if (it.tag === "biomecanica" && it.implante?.subtipo === "tomada") {
        const ocupados = tomadaSlotsOcupados(estado.fichaAtual.inventario, id);
        const slots = slotsTomada(it.nivelTag);
        implanteInfoLabel = ` · Slots de chip: ${ocupados}/${slots}`;
    } else if (it.tag === "biomecanica" && it.implante?.subtipo === "chip") {
        const tomadaVinculada = it.implante.tomadaId ? estado.fichaAtual.inventario?.[it.implante.tomadaId] : null;
        if (!it.implante.tomadaId) {
            implanteInfoLabel = " · Sem Tomada vinculada";
        } else if (!tomadaVinculada) {
            implanteInfoLabel = " · Tomada vinculada não existe mais";
        } else {
            const ativo = chipEstaAtivo(estado.fichaAtual.inventario, id);
            implanteInfoLabel = ` · Tomada: ${escapeHtml(tomadaVinculada.nome || "(sem nome)")} — ${ativo ? "efeito ativo" : "sem vaga/inativo"}`;
        }
    }

    // Explosivo fora de qualquer cenário ativo (ver
    // plano-explosivos-cenario.txt, Fase 5.2 — nice-to-have): avisa aqui
    // ANTES de clicar "Armar" e esbarrar no toast de bloqueio
    // (abrirModalArmarExplosivo). Vale tanto pro jogador quanto pro
    // Mestre atuando como NPC — o bloqueio em si não distingue os dois.
    const avisoArmarSemCenarioLabel = (ehExplosivoItem && !cenarioAtualDoPersonagem())
        ? ` · ⚠ precisa estar num cenário pra armar`
        : "";

    // Efeitos médicos de "uso direto" (Fase 6 do plano de efeitos de
    // equipamentos médicos): item elegível pro botão "Usar (efeito
    // médico)" quando tag "equipamento_medico" e tiver pelo menos um
    // efeito dos 4 tipos que se aplicam clicando direto no card, sem
    // precisar estar tratando uma ferida específica (restaura_pv /
    // estabiliza_condicao_critica / efeito_temporario_ignora_penalidade_
    // saude / efeito_temporario_modificador — ver usarEquipamentoMedico).
    const temEfeitoMedicoDiretoItem = it.tag === "equipamento_medico" && Array.isArray(it.efeitosMedicos)
        && it.efeitosMedicos.some(ef => ef && ["restaura_pv", "estabiliza_condicao_critica", "efeito_temporario_ignora_penalidade_saude", "efeito_temporario_modificador"].includes(ef.tipo));

    if (nivel > 0) li.classList.add("entity-item-aninhado");

    // Antes, todo detalhe do item (tag, peso, volume, calibre, munição,
    // classe de proteção etc.) virava uma string só, separada por
    // " · " — ao passar o mouse aparecia um bloco de texto corrido,
    // difícil de escanear pra achar o dado específico que se quer.
    // Agora cada pedaço vira um "chip" próprio (fundo, borda, respiro),
    // fácil de ler individualmente — e a descrição do item (antes só
    // visível dentro do modal de editar) ganha seu próprio bloco,
    // destacado da lista de chips.
    const detalhesTexto = `${tagLabel} · ${it.peso || 0} kg · Volume: ${it.volume || 0}${quantidadeLabel} · ${periciaLabel}${saldoLabel}${classeLabel}${calibreLabel}${localProtegidoLabel}${reducaoLabel}${carregadorLabel}${projetilLabel}${carregadorAnexadoLabel}${camaraLabel}${containerLabel}${chaveLabel}${implanteInfoLabel}${avisoArmarSemCenarioLabel}${acessoriosLabel}${acessorioResumoLabel}`;
    const chipsDetalhesHtml = detalhesTexto
        .split(" · ")
        .map(t => t.trim())
        .filter(Boolean)
        .map(t => `<span class="chip-detalhe">${t}</span>`)
        .join("");
    const descricaoHtml = it.descricao
        ? `<p class="entity-descricao-texto">${escapeHtml(it.descricao).replace(/\n/g, "<br>")}</p>`
        : "";
    // "Editar" só aparece pro Mestre — jogador não tem mais como abrir o
    // modal de edição clicando no item (ver mudança no li.addEventListener
    // "click" logo abaixo: clicar agora expande/recolhe o card em vez de
    // abrir o modal direto).
    const btnEditarHtml = estado.isMestre
        ? `<button type="button" class="btn-editar-item-expandido btn-ghost">✏️ Editar item</button>`
        : "";

    // Chips/descrição/Editar não ficam mais dentro do card (era a
    // `.entity-sub` que só aparecia no hover) — agora só existem dentro
    // da caixinha flutuante (ver abrirItemPopup acima), aberta ao
    // clicar no item (ver o addEventListener("click") no fim desta
    // função). Se ESTE item é o que está com o popup aberto agora,
    // recria a caixinha com o conteúdo atual (mesmo que tenha acabado
    // de mudar por causa de uma sincronização do Firebase).
    if (itemPopupAbertoId === id) {
        itemPopupFoiRenderizadoNesteCiclo = true;
        abrirItemPopup(id, it, { chipsDetalhesHtml, descricaoHtml, btnEditarHtml });
    }

    li.innerHTML = `
        ${it.imagem ? `<img class="entity-thumb" src="${escapeHtml(it.imagem)}" alt="">` : ""}
        <div class="entity-main" ${tooltipCarregador ? `title="${escapeHtml(tooltipCarregador)}"` : ""}>
            <span class="entity-nome">${ehContainerItem ? `<button type="button" class="btn-toggle-container" title="${containerAberto ? "Recolher" : "Expandir e ver o que tem guardado dentro"}">${containerAberto ? "▾" : "▸"}</button> 🎒 ` : ""}${escapeHtml(it.nome)}</span>
        </div>
        ${painelCompartimentosHtml}
        <div class="entity-badges">
            ${armaEstaCarregadaItem ? `<span class="mod-pill positivo" title="${semCarregador ? "Tem munição carregada no tambor/câmara" : "Tem um carregador anexado"}">🔵 Carregada</span>` : ""}
            ${camaraCarregadaItem ? `<span class="mod-pill positivo" title="Tem 1 bala na agulha, além do carregador">🔵 +1 na agulha</span>` : ""}
            ${temEfeitoItem ? `<button type="button" class="btn-toggle-ativo ${ativoItem ? "ligado" : "desligado"}" title="${ativoItem ? "Efeito ativo agora — clique pra desativar" : "Efeito desativado agora — clique pra ativar"}">${ativoItem ? "● Ativo" : "○ Inativo"}</button>` : ""}
            ${mostrarBtnEquipar ? `<button type="button" class="btn-toggle-equipada ${equipadaItem ? "ligado" : "desligado"}" ${podeEquiparBtn ? "" : "disabled"} title="${tituloBtnEquipar}">${textoBtnEquipar}</button>` : ""}
            <button type="button" class="btn-usar-item btn-blue" ${podeUsar ? "" : "disabled"} title="${podeUsar ? (kitGeral ? "Escolher qual perícia rolar (Explosivos, Mecânica Automotiva, Armeiro, Ofícios Utilitários ou Eletrônica)" : (periciasUsoItem.length > 1 ? `Escolher qual perícia rolar (${periciasUsoItem.join(", ")})` : `Rolar d20 + ${periciasUsoItem[0]}`)) : (ehEquipavelItem && !equipadaItem ? "Equipe o item pra poder usá-lo" : "Sem perícia vinculada")}">Usar</button>
            ${it.tag === "droga" ? `<button type="button" class="btn-consumir-droga btn-lime" title="Consome 1 unidade: aplica o efeito (modificadores do item) pelo tempo em horas escrito na descrição (ex: 'por 4h') — sem isso, dura até o fim do dia em jogo — e zera a abstinência do vício correspondente, se houver">Consumir</button>` : ""}
            ${temEfeitoMedicoDiretoItem ? `<button type="button" class="btn-usar-equipamento-medico btn-lime" title="Usa o item: aplica os efeitos cadastrados (restaura PV, estabiliza coma/desmaio, ignora penalidade de saúde por um tempo, ou modificador temporário) e desconta 1 uso, se tiver número limitado">Usar (efeito médico)</button>` : ""}
            ${ehFogo ? `<button type="button" class="btn-recarregar-item btn-blue" ${itemPodeUsar(it) ? "" : "disabled"} title="${semCarregador ? "Encher o tambor/câmara com munição solta compatível do inventário" : "Trocar o carregador anexado por um com mais munição"}">Recarregar</button>` : ""}
            ${(ehFogo && !semCarregador) ? `<button type="button" class="btn-retirar-carregador-item btn-ghost" ${(itemPodeUsar(it) && armaEstaCarregadaItem) ? "" : "disabled"} title="Retirar o carregador anexado e devolvê-lo ao inventário">Retirar carregador</button>` : ""}
            ${(ehFogo && temCamaraExtraItem) ? `<button type="button" class="btn-carregar-camara-item btn-ghost" ${(itemPodeUsar(it) && !camaraCarregadaItem) ? "" : "disabled"} title="Carregar 1 projétil direto na câmara, do estoque em 'Levando consigo'">Bala na agulha</button>` : ""}
            ${ehCarregador(it.tag) ? `<button type="button" class="btn-carregar-item btn-blue" ${itemPodeUsar(it) ? "" : "disabled"} title="Carregar projéteis do mesmo calibre que estiverem no inventário">Carregar</button>` : ""}
            ${(!estado.isMestre && it.categoria === "levando") ? `<button type="button" class="btn-dar-item btn-ghost">Dar item</button>` : ""}
            ${(!estado.isMestre && it.tag === "dinheiro" && it.categoria === "levando") ? `<button type="button" class="btn-adicionar-saldo-item btn-lime">Adicionar ao saldo</button>` : ""}
            <select class="select-guardar-dentro"></select>
            <select class="select-transferir"></select>
        </div>
        ${(!estado.isMestre && it.tag === "dinheiro" && itemDinheiroCaixaAbertaId === id) ? `
        <div class="item-dinheiro-caixa" style="display:flex; gap:6px; margin-top:6px; padding:0 10px 8px;">
            <input type="number" class="input-item-depositar-valor" min="1" max="${Number(it.saldoValor) || 0}" step="1" placeholder="Quanto depositar? (máx. ${Number(it.saldoValor) || 0})" style="flex:1;">
            <button type="button" class="btn-lime btn-item-confirmar-depositar">Confirmar</button>
            <button type="button" class="btn-ghost btn-item-cancelar-depositar">Cancelar</button>
        </div>` : ""}
        ${ehArmaItem ? `
        <div class="item-acessorios-arma" style="display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin-top:6px; padding:0 10px 8px;">
            ${acessoriosAnexadosItem.map(a => `
                <span class="chip-detalhe" style="display:inline-flex; align-items:center; gap:4px;" title="${escapeHtml(resumoModificadores(a.item) || "Sem modificadores cadastrados neste acessório")}">
                    🔧 ${escapeHtml(a.item.nome)}${resumoModificadores(a.item) ? ` — ${escapeHtml(resumoModificadores(a.item))}` : ""}
                    <button type="button" class="btn-ghost btn-desanexar-acessorio" data-acessorio-id="${a.id}" title="Desanexar '${escapeHtml(a.item.nome)}' e devolver solto ao inventário" style="padding:0 6px; line-height:1;">×</button>
                </span>
            `).join("")}
            <select class="select-anexar-acessorio" ${(!acessoriosDisponiveisItem.length || acessoriosAnexadosItem.length >= limiteAcessoriosItem) ? "disabled" : ""} title="${acessoriosAnexadosItem.length >= limiteAcessoriosItem ? `Limite de modificações/acessórios atingido (${limiteAcessoriosItem} = nível da arma +1)` : "Anexar um acessório (tag Acessório de arma) que esteja solto em Levando consigo"}">
                <option value="" selected disabled>+ Anexar acessório...</option>
                ${acessoriosDisponiveisItem.map(a => `<option value="${a.id}">${escapeHtml(a.nome)}</option>`).join("")}
            </select>
        </div>` : ""}
        ${ehExplosivoItem ? `
        <div class="item-modulo-explosivo" style="display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin-top:6px; padding:0 10px 8px;">
            ${moduloAcopladoItem ? `
                <span class="chip-detalhe" style="display:inline-flex; align-items:center; gap:4px;" title="${escapeHtml(moduloAcopladoItem.item.descricao || "Módulo de detonação acoplado")}">
                    🔌 Módulo: ${escapeHtml(moduloAcopladoItem.item.nome)}
                    <button type="button" class="btn-ghost btn-desacoplar-modulo" title="Desacoplar '${escapeHtml(moduloAcopladoItem.item.nome)}' e devolver solto ao inventário" style="padding:0 6px; line-height:1;">×</button>
                </span>` : `
            <select class="select-acoplar-modulo" ${(!modulosDisponiveisItem.length || it.categoria !== "levando") ? "disabled" : ""} title="${it.categoria !== "levando" ? "O explosivo precisa estar em Levando consigo" : "Acoplar um módulo de detonação (tag Módulo de Detonação) que esteja solto em Levando consigo — sem teste"}">
                <option value="" selected disabled>+ Acoplar módulo...</option>
                ${modulosDisponiveisItem.map(m => `<option value="${m.id}">${escapeHtml(m.nome)}</option>`).join("")}
            </select>`}
        </div>` : ""}
    `;
    if (temEfeitoItem) {
        li.querySelector(".btn-toggle-ativo").addEventListener("click", (e) => {
            e.stopPropagation();
            alternarAtivoEntidade("inventario", id, !ativoItem);
        });
    }
    if (ehArmaItem) {
        li.querySelectorAll(".btn-desanexar-acessorio").forEach(btn => {
            btn.addEventListener("click", async (e) => {
                e.stopPropagation();
                await desanexarAcessorioArma(id, it, btn.dataset.acessorioId);
            });
        });
        const selectAnexarAcessorio = li.querySelector(".select-anexar-acessorio");
        if (selectAnexarAcessorio) {
            selectAnexarAcessorio.addEventListener("click", (e) => e.stopPropagation());
            selectAnexarAcessorio.addEventListener("change", async (e) => {
                e.stopPropagation();
                const acessorioId = e.target.value;
                if (!acessorioId) return;
                await anexarAcessorioArma(id, it, acessorioId);
                selectAnexarAcessorio.value = "";
            });
        }
    }
    if (ehExplosivoItem) {
        const btnDesacoplarModulo = li.querySelector(".btn-desacoplar-modulo");
        if (btnDesacoplarModulo) {
            btnDesacoplarModulo.addEventListener("click", async (e) => {
                e.stopPropagation();
                await desacoplarModuloExplosivo(id, it);
            });
        }
        const selectAcoplarModulo = li.querySelector(".select-acoplar-modulo");
        if (selectAcoplarModulo) {
            selectAcoplarModulo.addEventListener("click", (e) => e.stopPropagation());
            selectAcoplarModulo.addEventListener("change", async (e) => {
                e.stopPropagation();
                const moduloId = e.target.value;
                if (!moduloId) return;
                await acoplarModuloExplosivo(id, it, moduloId);
                selectAcoplarModulo.value = "";
            });
        }
    }
    ligarBotoesUsoEquipar({ id, it, modificadoresPlanos, li, equipadaItem, containerAberto, podeEquiparBtn });

    // "Guardar dentro de" — mover o item pra dentro de um COMPARTIMENTO
    // específico de um recipiente (ou soltá-lo, se já estiver guardado).
    // Lista achatada por compartimento (ver listaContainersDisponiveis,
    // seção 5.1 do projeto-slots-porte.txt) — o value do <option> carrega
    // "containerId::compartimentoId". Guardar move o item junto pra
    // categoria do recipiente automaticamente (ver salvarItemDoModal).
    ligarGuardarTransferir({ id, it, categorias, li, ehEquipavelItem, equipadaItem, ehContainerItem });

    ligarBotoesArmaSaldo({ id, it, modificadoresPlanos, li, podeUsar, camaraCarregadaItem, armaEstaCarregadaItem });

    ligarCliqueEConteudo({ id, it, categorias, modificadoresPlanos, nivel, li, ehContainerItem, filhosContainer, containerAberto, chipsDetalhesHtml, descricaoHtml, btnEditarHtml });

    return li;
}

export function definir_itemDinheiroCaixaAbertaId(valor) { itemDinheiroCaixaAbertaId = valor; }

export function definir_itemPopupAbertoId(valor) { itemPopupAbertoId = valor; }

export function definir_itemPopupPosicao(valor) { itemPopupPosicao = valor; }

export function definir_itemPopupFoiRenderizadoNesteCiclo(valor) { itemPopupFoiRenderizadoNesteCiclo = valor; }
