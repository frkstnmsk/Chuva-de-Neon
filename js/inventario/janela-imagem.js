// CHUVA DE NEON — janela-imagem (recortado do antigo ficha.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { listaSubcategorias } from "./regras-inventario.js?v=20270101-concentracao1";
import { el, toast } from "../base/elementos-tela.js?v=20270101-concentracao1";


// ---------------------------------------------------------------------
// Imagem do item (miniatura opcional mostrada no inventário — ver
// .entity-thumb no CSS e o campo `imagem` gravado junto do item em
// salvarItemDoModal/salvarItemBancoDoModal). Tudo acontece no
// navegador: a foto escolhida é redesenhada num <canvas> já reduzida
// (máx. 96px no lado maior) e reexportada como JPEG comprimido, então
// o que efetivamente vai pro Firebase é só uma string pequena (alguns
// KB) — não precisa de Firebase Storage nem de regra de acesso nova
// pra isso funcionar.
const IMAGEM_ITEM_LADO_MAXIMO = 96;
const IMAGEM_ITEM_QUALIDADE_JPEG = 0.72;

export function limparImagemModal() {
    estado.imagemItemModalAtual = null;
    el.modalImagemArquivo.value = "";
    el.modalImagemPreview.src = "";
    el.modalImagemPreview.style.display = "none";
    el.btnRemoverImagemItem.style.display = "none";
}

export function definirImagemModal(dataUrl) {
    estado.imagemItemModalAtual = dataUrl || null;
    if (estado.imagemItemModalAtual) {
        el.modalImagemPreview.src = estado.imagemItemModalAtual;
        el.modalImagemPreview.style.display = "";
        el.btnRemoverImagemItem.style.display = "";
    } else {
        el.modalImagemPreview.src = "";
        el.modalImagemPreview.style.display = "none";
        el.btnRemoverImagemItem.style.display = "none";
    }
}

// Lê o arquivo escolhido, desenha num canvas já reduzido (mantendo a
// proporção) e devolve o data URL comprimido via callback — feito com
// Image/canvas em vez de alguma lib externa pra não precisar adicionar
// dependência nova só por causa disso.
function redimensionarImagemParaThumbnail(arquivo, aoTerminar) {
    const leitor = new FileReader();
    leitor.onload = (e) => {
        const img = new Image();
        img.onload = () => {
            const escala = Math.min(1, IMAGEM_ITEM_LADO_MAXIMO / Math.max(img.width, img.height));
            const largura = Math.max(1, Math.round(img.width * escala));
            const altura = Math.max(1, Math.round(img.height * escala));
            const canvas = document.createElement("canvas");
            canvas.width = largura;
            canvas.height = altura;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0, largura, altura);
            aoTerminar(canvas.toDataURL("image/jpeg", IMAGEM_ITEM_QUALIDADE_JPEG));
        };
        img.onerror = () => toast("Não consegui ler essa imagem — tente outro arquivo.", "erro");
        img.src = e.target.result;
    };
    leitor.onerror = () => toast("Falha ao carregar o arquivo de imagem.", "erro");
    leitor.readAsDataURL(arquivo);
}

export function configurarImagemItemGenerico() {
    el.btnEscolherImagemItem.addEventListener("click", () => el.modalImagemArquivo.click());
    el.modalImagemArquivo.addEventListener("change", () => {
        const arquivo = el.modalImagemArquivo.files && el.modalImagemArquivo.files[0];
        if (!arquivo) return;
        if (!arquivo.type.startsWith("image/")) {
            toast("Escolha um arquivo de imagem.", "erro");
            el.modalImagemArquivo.value = "";
            return;
        }
        redimensionarImagemParaThumbnail(arquivo, (dataUrl) => definirImagemModal(dataUrl));
    });
    el.btnRemoverImagemItem.addEventListener("click", () => limparImagemModal());
}

// ---------------------------------------------------------------------
// Prévia flutuante da imagem do item ao passar o mouse (ver uso em
// criarLiItem e nos cards da Biblioteca de Itens do Mestre). Um único
// elemento é criado e reaproveitado pra qualquer item da tela, em vez
// de criar um novo a cada renderização da lista — a lista inteira é
// redesenhada com frequência (equipar, mover item, abrir/fechar
// recipiente etc.), então isso evita ficar acumulando elementos soltos
// no <body>.
let previewFlutuanteImagemEl = null;
function obterPreviewFlutuanteImagem() {
    if (!previewFlutuanteImagemEl) {
        previewFlutuanteImagemEl = document.createElement("img");
        previewFlutuanteImagemEl.className = "preview-flutuante-imagem-item";
        document.body.appendChild(previewFlutuanteImagemEl);
    }
    return previewFlutuanteImagemEl;
}

// Só ativa em dispositivos com mouse de verdade (`hover: hover`) — em
// touch, tocar no item já abre o modal de edição antes de qualquer
// "hover" fazer sentido, e a prévia ficaria grudada na tela depois do
// toque sem jeito fácil de "tirar o mouse de cima".
const TEM_MOUSE_DE_VERDADE = window.matchMedia && window.matchMedia("(hover: hover)").matches;

export function ativarPreviewFlutuanteImagem(elemento, src) {
    if (!TEM_MOUSE_DE_VERDADE || !src) return;
    elemento.addEventListener("mouseenter", () => {
        const preview = obterPreviewFlutuanteImagem();
        preview.src = src;
        preview.style.display = "block";
    });
    elemento.addEventListener("mousemove", (e) => {
        const preview = obterPreviewFlutuanteImagem();
        // Desloca um pouco da ponta do cursor e evita vazar pra fora da
        // tela nas bordas direita/inferior.
        const margem = 18;
        const largura = preview.offsetWidth || 220;
        const altura = preview.offsetHeight || 220;
        let x = e.clientX + margem;
        let y = e.clientY + margem;
        if (x + largura > window.innerWidth) x = e.clientX - largura - margem;
        if (y + altura > window.innerHeight) y = e.clientY - altura - margem;
        preview.style.left = `${x}px`;
        preview.style.top = `${y}px`;
    });
    elemento.addEventListener("mouseleave", () => {
        obterPreviewFlutuanteImagem().style.display = "none";
    });
}

// Popula/mostra o campo "Subcategoria" do modal de item a partir da
// categoria escolhida no dropdown logo acima (modalCategoriaItem) — só
// existe fora de "levando" (lá a divisão é fixa/automática: Mãos x
// Equipados, calculada na hora de renderizar — ver renderizarInventario
// em abas/inventario.js). Chamada ao abrir o modal (valorInicial = a
// subcategoria já salva, se estiver editando) e de novo toda vez que o
// dropdown de categoria muda (valorInicial vazio — trocar de categoria
// não carrega subcategoria nenhuma junto, cada categoria tem as suas).
export function atualizarCampoSubcategoriaItem(valorInicial = "") {
    const categoriaSelecionada = el.modalCategoriaItem.value || "levando";
    const mostrar = categoriaSelecionada !== "levando";
    el.modalCampoSubcategoriaItem.style.display = mostrar ? "flex" : "none";
    el.modalSubcategoriaItem.innerHTML = "";
    if (!mostrar) return;

    const optNenhuma = document.createElement("option");
    optNenhuma.value = "";
    optNenhuma.innerText = "Nenhuma";
    el.modalSubcategoriaItem.appendChild(optNenhuma);
    listaSubcategorias(estado.fichaAtual, categoriaSelecionada).forEach(sub => {
        const opt = document.createElement("option");
        opt.value = sub.id;
        opt.innerText = sub.nome;
        el.modalSubcategoriaItem.appendChild(opt);
    });
    el.modalSubcategoriaItem.value = [...el.modalSubcategoriaItem.options].some(o => o.value === valorInicial)
        ? valorInicial
        : "";
}
