// CHUVA DE NEON — darknet-conteudo (recortado do antigo abas/darknet.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { idAtivo } from "../ficha/sincronizacao.js?v=20270101-concentracao1";
import { agendarSalvamento } from "../ficha/salvamento.js?v=20270101-concentracao1";
import { gerarIdLocal } from "../inventario/janela-salvar.js?v=20270101-concentracao1";
import { DARKNET_SITES } from "./aba-darknet.js?v=20270101-concentracao1";
import { credenciaisDoSite, renderizarCredenciaisDarknet } from "./darknet-credenciais.js?v=20270101-concentracao1";


// Lista de avaliações já registradas (somente-leitura pro jogador; o
// Mestre também vê um botão "✕" em cada uma pra corrigir lançamento
// errado) + formulário de nova avaliação, só visível/habilitado pro
// Mestre (mesmo padrão de outras travas estado.isMestre já existentes no
// arquivo — jogador só lê, não lança avaliação).
export function renderizarAvaliacoesDarknet(site, credencial, container) {
    container.innerHTML = "";
    const avaliacoes = Array.isArray(credencial.avaliacoes) ? credencial.avaliacoes : [];

    if (avaliacoes.length === 0) {
        const vazio = document.createElement("div");
        vazio.className = "darknet-avaliacoes-vazio hint-inline";
        vazio.textContent = "Nenhuma avaliação registrada ainda.";
        container.appendChild(vazio);
    } else {
        avaliacoes.forEach(av => container.appendChild(criarItemAvaliacaoDarknet(site, credencial, av)));
    }

    if (estado.isMestre) {
        container.appendChild(criarFormAvaliacaoDarknet(site, credencial));
    }
}

function criarItemAvaliacaoDarknet(site, credencial, avaliacao) {
    const item = document.createElement("div");
    item.className = "darknet-avaliacao-item";

    const linha = document.createElement("div");
    linha.className = "darknet-avaliacao-linha";

    const estrelas = document.createElement("div");
    estrelas.className = "darknet-avaliacao-estrelas";
    const n = Math.min(5, Math.max(1, Number(avaliacao?.estrelas) || 1));
    estrelas.textContent = "★".repeat(n) + "☆".repeat(5 - n);
    estrelas.classList.toggle("positiva", n >= 4);
    estrelas.classList.toggle("negativa", n < 4);
    linha.appendChild(estrelas);

    if (estado.isMestre) {
        const remover = document.createElement("button");
        remover.type = "button";
        remover.className = "btn-ghost darknet-avaliacao-remover";
        remover.title = "Remover avaliação";
        remover.textContent = "✕";
        remover.addEventListener("click", () => removerAvaliacaoDarknet(site.id, credencial.id, avaliacao.id));
        linha.appendChild(remover);
    }

    item.appendChild(linha);

    if (avaliacao?.texto) {
        const texto = document.createElement("div");
        texto.className = "darknet-avaliacao-texto";
        texto.textContent = avaliacao.texto;
        item.appendChild(texto);
    }

    const rodape = document.createElement("div");
    rodape.className = "darknet-avaliacao-rodape hint-inline";
    const dataFormatada = avaliacao?.data ? new Date(avaliacao.data).toLocaleDateString("pt-BR") : "—";
    rodape.textContent = `${avaliacao?.autor || "Mestre"} · ${dataFormatada}`;
    item.appendChild(rodape);

    return item;
}

// Formulário "Nova avaliação" — só criado quando estado.isMestre (o jogador
// nem vê o formulário, não é só desabilitado). Select 1-5 estrelas +
// textarea + botão de lançar, que chama adicionarAvaliacaoDarknet e
// limpa os campos em seguida.
function criarFormAvaliacaoDarknet(site, credencial) {
    const form = document.createElement("div");
    form.className = "darknet-form-avaliacao";

    const linhaEstrelas = document.createElement("div");
    linhaEstrelas.className = "darknet-form-avaliacao-linha";

    const labelEstrelas = document.createElement("span");
    labelEstrelas.textContent = "Nova avaliação:";
    linhaEstrelas.appendChild(labelEstrelas);

    const select = document.createElement("select");
    [5, 4, 3, 2, 1].forEach(n => {
        const opt = document.createElement("option");
        opt.value = String(n);
        opt.textContent = "★".repeat(n) + "☆".repeat(5 - n);
        select.appendChild(opt);
    });
    linhaEstrelas.appendChild(select);
    form.appendChild(linhaEstrelas);

    const textarea = document.createElement("textarea");
    textarea.placeholder = "Comentário do Mestre sobre o trabalho...";
    textarea.rows = 2;
    form.appendChild(textarea);

    const btnLancar = document.createElement("button");
    btnLancar.type = "button";
    btnLancar.className = "btn-ghost";
    btnLancar.textContent = "Lançar avaliação";
    btnLancar.addEventListener("click", () => {
        adicionarAvaliacaoDarknet(site.id, credencial.id, Number(select.value), textarea.value.trim());
        textarea.value = "";
        select.value = "5";
    });
    form.appendChild(btnLancar);

    return form;
}

// Só o Mestre lança avaliação — autor = nome de quem tá logado como
// Mestre (estado.sessao.nome), data = ISO string (formatada na exibição via
// toLocaleDateString). Mesmo padrão "set no array inteiro" usado no
// resto de darknetCredenciais.
function adicionarAvaliacaoDarknet(siteId, credencialId, estrelas, texto) {
    if (!estado.isMestre || !estado.fichaAtual || !idAtivo()) return;
    const lista = credenciaisDoSite(siteId);
    const credencial = lista.find(c => c.id === credencialId);
    if (!credencial) return;
    if (!Array.isArray(credencial.avaliacoes)) credencial.avaliacoes = [];

    credencial.avaliacoes.push({
        id: gerarIdLocal(),
        estrelas: Math.min(5, Math.max(1, Math.floor(Number(estrelas) || 1))),
        texto: texto || "",
        autor: estado.sessao.nome || "Mestre",
        data: new Date().toISOString()
    });

    agendarSalvamento("darknetCredenciais", estado.fichaAtual.darknetCredenciais);
    renderizarCredenciaisDarknet();
}

// Idem, só Mestre — corrige avaliação lançada errada.
function removerAvaliacaoDarknet(siteId, credencialId, avaliacaoId) {
    if (!estado.isMestre || !estado.fichaAtual || !idAtivo()) return;
    const lista = credenciaisDoSite(siteId);
    const credencial = lista.find(c => c.id === credencialId);
    if (!credencial || !Array.isArray(credencial.avaliacoes)) return;
    const idx = credencial.avaliacoes.findIndex(a => a.id === avaliacaoId);
    if (idx === -1) return;
    credencial.avaliacoes.splice(idx, 1);

    agendarSalvamento("darknetCredenciais", estado.fichaAtual.darknetCredenciais);
    renderizarCredenciaisDarknet();
}

// Corpo expandido do site Dm (plano-darknet-passo9.txt, Parte 3): lista
// de contatos salvos (número + nome, ambos editáveis por qualquer um com
// acesso à ficha — mesmo padrão do nome da credencial em si, sem trava de
// estado.isMestre, já que não é um "lançamento" do Mestre como as avaliações) +
// formulário pra adicionar um contato novo + botão de remover por linha.
export function criarListaContatosDm(site, credencial, container) {
    const lista = document.createElement("div");
    lista.className = "darknet-contatos-lista";
    lista.dataset.darknetContatosLista = `${site.id}:${credencial.id}`;
    renderizarContatosDm(site, credencial, lista);
    container.appendChild(lista);
}

export function renderizarContatosDm(site, credencial, container) {
    container.innerHTML = "";
    const contatos = Array.isArray(credencial.contatos) ? credencial.contatos : [];

    if (contatos.length === 0) {
        const vazio = document.createElement("div");
        vazio.className = "darknet-contatos-vazio hint-inline";
        vazio.textContent = "Nenhum contato salvo ainda.";
        container.appendChild(vazio);
    } else {
        contatos.forEach(contato => container.appendChild(criarItemContatoDm(site, credencial, contato)));
    }

    container.appendChild(criarFormNovoContatoDm(site, credencial));
}

function criarItemContatoDm(site, credencial, contato) {
    const item = document.createElement("div");
    item.className = "darknet-contato-item";

    const inputNome = document.createElement("input");
    inputNome.type = "text";
    inputNome.className = "darknet-contato-nome";
    inputNome.placeholder = "Nome do contato";
    inputNome.value = contato.nome || "";
    inputNome.dataset.darknetContatoCampo = "nome";
    inputNome.dataset.darknetContatoSite = site.id;
    inputNome.dataset.darknetCredencialId = credencial.id;
    inputNome.dataset.darknetContatoId = contato.id;
    item.appendChild(inputNome);

    const inputNumero = document.createElement("input");
    inputNumero.type = "text";
    inputNumero.className = "darknet-contato-numero";
    inputNumero.placeholder = "Número";
    inputNumero.value = contato.numero || "";
    inputNumero.dataset.darknetContatoCampo = "numero";
    inputNumero.dataset.darknetContatoSite = site.id;
    inputNumero.dataset.darknetCredencialId = credencial.id;
    inputNumero.dataset.darknetContatoId = contato.id;
    item.appendChild(inputNumero);

    const remover = document.createElement("button");
    remover.type = "button";
    remover.className = "btn-ghost darknet-contato-remover";
    remover.title = "Remover contato";
    remover.textContent = "✕";
    remover.addEventListener("click", () => removerContatoDm(site.id, credencial.id, contato.id));
    item.appendChild(remover);

    return item;
}

function criarFormNovoContatoDm(site, credencial) {
    const form = document.createElement("div");
    form.className = "darknet-form-contato";

    const inputNome = document.createElement("input");
    inputNome.type = "text";
    inputNome.placeholder = "Nome do contato...";
    form.appendChild(inputNome);

    const inputNumero = document.createElement("input");
    inputNumero.type = "text";
    inputNumero.placeholder = "Número...";
    form.appendChild(inputNumero);

    const btnAdd = document.createElement("button");
    btnAdd.type = "button";
    btnAdd.className = "btn-ghost";
    btnAdd.textContent = "Adicionar contato";
    btnAdd.addEventListener("click", () => {
        adicionarContatoDm(site.id, credencial.id, inputNumero.value.trim(), inputNome.value.trim());
        inputNumero.value = "";
        inputNome.value = "";
        inputNumero.focus();
    });
    form.appendChild(btnAdd);

    return form;
}

// Ignora clique em "Adicionar contato" com os dois campos vazios — evita
// lançar uma linha totalmente em branco por engano.
function adicionarContatoDm(siteId, credencialId, numero, nome) {
    if (!estado.fichaAtual || !idAtivo()) return;
    if (!numero && !nome) return;
    const lista = credenciaisDoSite(siteId);
    const credencial = lista.find(c => c.id === credencialId);
    if (!credencial) return;
    if (!Array.isArray(credencial.contatos)) credencial.contatos = [];
    credencial.contatos.push({ id: gerarIdLocal(), numero, nome });

    agendarSalvamento("darknetCredenciais", estado.fichaAtual.darknetCredenciais);
    const container = document.querySelector(`[data-darknet-contatos-lista="${siteId}:${credencialId}"]`);
    const site = DARKNET_SITES.find(s => s.id === siteId);
    if (container && site) renderizarContatosDm(site, credencial, container);
}

function removerContatoDm(siteId, credencialId, contatoId) {
    if (!estado.fichaAtual || !idAtivo()) return;
    const lista = credenciaisDoSite(siteId);
    const credencial = lista.find(c => c.id === credencialId);
    if (!credencial || !Array.isArray(credencial.contatos)) return;
    const idx = credencial.contatos.findIndex(c => c.id === contatoId);
    if (idx === -1) return;
    credencial.contatos.splice(idx, 1);

    agendarSalvamento("darknetCredenciais", estado.fichaAtual.darknetCredenciais);
    const container = document.querySelector(`[data-darknet-contatos-lista="${siteId}:${credencialId}"]`);
    const site = DARKNET_SITES.find(s => s.id === siteId);
    if (container && site) renderizarContatosDm(site, credencial, container);
}

// Corpo expandido do site Void (plano-darknet-passo9.txt, Parte 3): 3
// contadores numéricos lado a lado, sem badge de modificador e sem botão
// de rolar (Void não tem fórmula, ver DARKNET_SITES_AVALIACAO/_PONTUACAO).
export function criarPainelStatsVoid(site, credencial, container) {
    const grid = document.createElement("div");
    grid.className = "darknet-stats-grid";
    grid.dataset.darknetStatsGrid = `${site.id}:${credencial.id}`;

    [
        { chave: "seguidores", rotulo: "Seguidores" },
        { chave: "posts", rotulo: "Posts" },
        { chave: "seguindo", rotulo: "Seguindo" }
    ].forEach(({ chave, rotulo }) => {
        const campo = document.createElement("label");
        campo.className = "darknet-stat-campo";

        const texto = document.createElement("span");
        texto.textContent = rotulo;
        campo.appendChild(texto);

        const input = document.createElement("input");
        input.type = "number";
        input.min = "0";
        input.step = "1";
        input.dataset.darknetStat = chave;
        input.dataset.darknetStatSite = site.id;
        input.dataset.darknetCredencialId = credencial.id;
        input.value = Number(credencial.stats?.[chave]) || 0;
        campo.appendChild(input);

        grid.appendChild(campo);
    });

    container.appendChild(grid);
}

export function atualizarStatVoid(siteId, credencialId, campo, novoValor) {
    if (!estado.fichaAtual || !idAtivo()) return;
    const lista = credenciaisDoSite(siteId);
    const credencial = lista.find(c => c.id === credencialId);
    if (!credencial) return;
    if (!credencial.stats || typeof credencial.stats !== "object") {
        credencial.stats = { seguidores: 0, posts: 0, seguindo: 0 };
    }
    credencial.stats[campo] = Math.max(0, Math.floor(Number(novoValor) || 0));
    agendarSalvamento("darknetCredenciais", estado.fichaAtual.darknetCredenciais);
}

// Corpo expandido de Creators/BlackPrint/P2C (plano-darknet-passo9.txt,
// Parte 3 e 5): lista de itens à venda cadastrados (nome + valor em
// CN$ — só em P2C também vem com um tipo de preço: único ou assinatura,
// ver TIPOS_PRECO_ITEM_DARKNET), editável por qualquer um com acesso à
// ficha (mesmo espírito sem trava de estado.isMestre dos contatos do Dm —
// cadastrar item não é um "lançamento" do Mestre) + form pra adicionar
// item novo + remover por item. Fica dentro do mesmo corpo expandido do
// card, ao lado do bloco de avaliações/status já existente
// (renderizarAvaliacoesDarknet/criarCampoStatusDarknet).
const TIPOS_PRECO_ITEM_DARKNET = [
    { valor: "unico", rotulo: "Preço único" },
    { valor: "assinatura", rotulo: "Assinatura" }
];
export function renderizarItensVendaDarknet(site, credencial, container) {
    container.innerHTML = "";
    const itens = Array.isArray(credencial.itens) ? credencial.itens : [];

    const titulo = document.createElement("div");
    titulo.className = "darknet-itens-titulo hint-inline";
    titulo.textContent = "Itens à venda:";
    container.appendChild(titulo);

    if (itens.length === 0) {
        const vazio = document.createElement("div");
        vazio.className = "darknet-itens-vazio hint-inline";
        vazio.textContent = "Nenhum item cadastrado ainda.";
        container.appendChild(vazio);
    } else {
        itens.forEach(item => container.appendChild(criarItemVendaDarknet(site, credencial, item)));
    }

    container.appendChild(criarFormNovoItemVenda(site, credencial));
}

function criarItemVendaDarknet(site, credencial, item) {
    const linha = document.createElement("div");
    linha.className = "darknet-item-venda";

    const inputNome = document.createElement("input");
    inputNome.type = "text";
    inputNome.className = "darknet-item-venda-nome";
    inputNome.placeholder = "Nome do item";
    inputNome.value = item.nome || "";
    inputNome.dataset.darknetItemCampo = "nome";
    inputNome.dataset.darknetItemSite = site.id;
    inputNome.dataset.darknetCredencialId = credencial.id;
    inputNome.dataset.darknetItemId = item.id;
    linha.appendChild(inputNome);

    const inputValor = document.createElement("input");
    inputValor.type = "number";
    inputValor.min = "0";
    inputValor.step = "1";
    inputValor.className = "darknet-item-venda-valor";
    inputValor.placeholder = "CN$";
    inputValor.value = Number(item.valor) || 0;
    inputValor.dataset.darknetItemCampo = "valor";
    inputValor.dataset.darknetItemSite = site.id;
    inputValor.dataset.darknetCredencialId = credencial.id;
    inputValor.dataset.darknetItemId = item.id;
    linha.appendChild(inputValor);

    const selectTipo = document.createElement("select");
    selectTipo.className = "darknet-item-venda-tipo";
    selectTipo.dataset.darknetItemCampo = "tipo";
    selectTipo.dataset.darknetItemSite = site.id;
    selectTipo.dataset.darknetCredencialId = credencial.id;
    selectTipo.dataset.darknetItemId = item.id;
    selectTipo.innerHTML = TIPOS_PRECO_ITEM_DARKNET.map(t => `<option value="${t.valor}">${t.rotulo}</option>`).join("");
    selectTipo.value = item.tipo === "assinatura" ? "assinatura" : "unico";
    // Único/Assinatura é coisa de P2C (mercado de serviços/dados) — os
    // demais sites com itens à venda (Creators, BlackPrint) vendem
    // objeto físico, não têm esse conceito de cobrança recorrente.
    if (site.id === "p2c") linha.appendChild(selectTipo);

    const remover = document.createElement("button");
    remover.type = "button";
    remover.className = "btn-ghost darknet-item-venda-remover";
    remover.title = "Remover item";
    remover.textContent = "✕";
    remover.addEventListener("click", () => removerItemVendaDarknet(site.id, credencial.id, item.id));
    linha.appendChild(remover);

    return linha;
}

function criarFormNovoItemVenda(site, credencial) {
    const form = document.createElement("div");
    form.className = "darknet-form-item-venda";

    const inputNome = document.createElement("input");
    inputNome.type = "text";
    inputNome.placeholder = "Nome do item...";
    form.appendChild(inputNome);

    const inputValor = document.createElement("input");
    inputValor.type = "number";
    inputValor.min = "0";
    inputValor.step = "1";
    inputValor.placeholder = "CN$";
    form.appendChild(inputValor);

    const selectTipo = document.createElement("select");
    selectTipo.innerHTML = TIPOS_PRECO_ITEM_DARKNET.map(t => `<option value="${t.valor}">${t.rotulo}</option>`).join("");
    if (site.id === "p2c") form.appendChild(selectTipo);

    const btnAdd = document.createElement("button");
    btnAdd.type = "button";
    btnAdd.className = "btn-ghost";
    btnAdd.textContent = "Adicionar item";
    btnAdd.addEventListener("click", () => {
        adicionarItemVendaDarknet(site.id, credencial.id, inputNome.value.trim(), inputValor.value, selectTipo.value);
        inputNome.value = "";
        inputValor.value = "";
        selectTipo.value = "unico";
        inputNome.focus();
    });
    form.appendChild(btnAdd);

    return form;
}

// Ignora clique com nome vazio — evita item sem identificação nenhuma
// (valor 0 é aceitável, ex. item de graça/promoção). tipo: "unico"
// (preço pago uma vez) ou "assinatura" (cobrança recorrente) — só
// existe de fato pra P2C (ver criarItemVendaDarknet/criarFormNovoItemVenda,
// o select nem aparece pros outros sites); em Creators/BlackPrint o
// campo é sempre gravado como "unico".
function adicionarItemVendaDarknet(siteId, credencialId, nome, valor, tipo) {
    if (!estado.fichaAtual || !idAtivo()) return;
    if (!nome) return;
    const lista = credenciaisDoSite(siteId);
    const credencial = lista.find(c => c.id === credencialId);
    if (!credencial) return;
    if (!Array.isArray(credencial.itens)) credencial.itens = [];
    credencial.itens.push({
        id: gerarIdLocal(), nome, valor: Math.max(0, Number(valor) || 0),
        tipo: (siteId === "p2c" && tipo === "assinatura") ? "assinatura" : "unico"
    });

    agendarSalvamento("darknetCredenciais", estado.fichaAtual.darknetCredenciais);
    const container = document.querySelector(`[data-darknet-itens-lista="${siteId}:${credencialId}"]`);
    const site = DARKNET_SITES.find(s => s.id === siteId);
    if (container && site) renderizarItensVendaDarknet(site, credencial, container);
}

function removerItemVendaDarknet(siteId, credencialId, itemId) {
    if (!estado.fichaAtual || !idAtivo()) return;
    const lista = credenciaisDoSite(siteId);
    const credencial = lista.find(c => c.id === credencialId);
    if (!credencial || !Array.isArray(credencial.itens)) return;
    const idx = credencial.itens.findIndex(it => it.id === itemId);
    if (idx === -1) return;
    credencial.itens.splice(idx, 1);

    agendarSalvamento("darknetCredenciais", estado.fichaAtual.darknetCredenciais);
    const container = document.querySelector(`[data-darknet-itens-lista="${siteId}:${credencialId}"]`);
    const site = DARKNET_SITES.find(s => s.id === siteId);
    if (container && site) renderizarItensVendaDarknet(site, credencial, container);
}
