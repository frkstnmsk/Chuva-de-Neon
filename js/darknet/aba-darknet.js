// CHUVA DE NEON — aba-darknet (recortado do antigo abas/darknet.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { el, toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { idAtivo } from "../ficha/sincronizacao.js?v=20270101-concentracao1";
import { agendarSalvamento } from "../ficha/salvamento.js?v=20270101-concentracao1";
import { gerarIdLocal } from "../inventario/janela-salvar.js?v=20270101-concentracao1";
import { rolarERegistrar } from "../pericias/rolagem-testes.js?v=20270101-concentracao1";
import { nomeDeFicha } from "../base/componentes-lista.js?v=20270101-concentracao1";
import { renderizarDeterminacoes } from "../ficha/aba-determinacoes.js?v=20270101-concentracao1";
import { renderizarNotas } from "./aba-notas.js?v=20270101-concentracao1";
import { modificadorDarknet, sortearItemPorResultado } from "./regras-darknet.js?v=20270101-concentracao1";
import { registrarRolagem } from "../ficha/calendario.js?v=20270101-concentracao1";
import { ouvirFatorPrecoDarknet, definirFatorPrecoDarknet } from "../mestre/mestre-config.js?v=20270101-concentracao1";
import { credenciaisDoSite, credenciaisDarknetAbertas, renderizarCredenciaisDarknet, atualizarBadgeCredencialDarknet, resumoModificadorDarknet } from "./darknet-credenciais.js?v=20270101-concentracao1";
import { atualizarStatVoid } from "./darknet-conteudo.js?v=20270101-concentracao1";
import { DIFICULDADE_P2K, CONTRATOS_P2K, sortearNivelContrato, textoPagamento, contratoEmAberto, criarContratoP2K, textoPontos, definirPerfilP2K } from "./p2k-contratos.js?v=20270101-concentracao1";

// abas/darknet.js
// ---------------------------------------------------------------------
// Aba Dark Net — grade de sites (Dm, Void, P2K, RabbitHole, P2C,
// Creators, DarkArt, BlackPrint), credenciais por site, avaliações/
// pontuação/status conforme o site, contatos do Dm, itens à venda
// (Creators/BlackPrint/P2C) e o fator de preço de mesa sobre o CN$ do
// sorteio por dificuldade.
//
// Movido do ficha.js como parte do plano de modularização (ver
// docs/estado-compartilhado.md e plano-modularizacao-ficha-js.txt,
// Passo 19). O nome histórico da função principal era
// renderizarDarknetENotas (fazia Dark Net + Notas juntos); a parte de
// Notas já tinha saído no Passo 10 (abas/notas.js) — o que sobrou aqui
// é só Dark Net, mas o nome da função foi mantido como estava (só
// chama renderizarNotas() por fora agora) pra não mudar comportamento
// nem precisar tocar no ponto de chamada em ficha.js.
//
// Vieram junto TODOS os helpers privados desta aba (nenhum é chamado de
// fora): montarGradeDarknetSeNecessario, renderizarCredenciaisDarknet,
// renderizarAvaliacoesDarknet, renderizarContatosDm,
// renderizarItensVendaDarknet + as funções de ação que elas ligam
// (criar/adicionar/remover credencial e item, alternar card, rolar,
// atualizar pontuação/status/stats) + as constantes de dados
// (DARKNET_SITES e as listas derivadas por categoria de mecânica) + o
// estado de módulo (darknetGridMontada, darknetSitesAbertos,
// credenciaisDarknetAbertas) + os 4 listeners de input delegados no
// `document` (edição de status/contato/stats/item de venda).
// ---------------------------------------------------------------------

// Sites da Dark Net previstos no manual — "The Corridor" fica de fora
// de propósito (não representado nesta ficha).
export const DARKNET_SITES = [
    { id: "dm", nome: "Dm", placeholder: "www.dm.dn/..." },
    { id: "void", nome: "Void", placeholder: "www.void.dn/..." },
    { id: "p2k", nome: "P2K" },
    { id: "rabbithole", nome: "RabbitHole" },
    { id: "p2c", nome: "P2C" },
    { id: "creators", nome: "Creators" },
    { id: "darkart", nome: "DarkArt" },
    { id: "blackprint", nome: "BlackPrint" }
];
const CAMPOS_DARKNET_NOTAS = DARKNET_SITES.map(s => s.id);
// Sites com fórmula de modificador definida (ver plano-darknet-credenciais.txt,
// Parte 2/regras.js:modificadorDarknet) — decide o que o card de cada
// credencial mostra/edita: P2K usa pontuação numérica; Creators/
// RabbitHole/BlackPrint usam avaliações em estrelas escritas pelo
// Mestre; P2C usa "status" — número lançado só pelo Mestre, que vira o
// bônus da rolagem 1 pra 1. Os demais sites (Dm, Void, DarkArt) não têm
// fórmula — card fica simples, sem badge de modificador nem botão de
// rolar.
export const DARKNET_SITES_PONTUACAO = ["p2k"];
export const DARKNET_SITES_AVALIACAO = ["creators", "rabbithole", "blackprint"];
// "Status" da credencial em P2C — mesmo espírito de avaliações
// (DARKNET_SITES_AVALIACAO), mas um número solto em vez de lista de
// estrelas, e só o Mestre pode lançar/editar (ver criarCampoStatusDarknet
// — jogador só lê, input fica desabilitado).
export const DARKNET_SITES_STATUS = ["p2c"];
// Sites sem fórmula de modificador, mas com corpo expandido próprio
// (plano-darknet-passo9.txt, Parte 2) — Dm mostra contatos salvos, Void
// mostra stats de seguidores/posts/seguindo. Nenhum dos dois tem badge
// de modificador nem botão de rolar, só o corpo expandido.
export const DARKNET_SITES_CONTATOS = ["dm"];
export const DARKNET_SITES_STATS = ["void"];
// Creators, BlackPrint e P2C usam avaliações/status pro modificador
// (DARKNET_SITES_AVALIACAO/_STATUS acima não mudam) e ganham,
// adicionalmente, cadastro de itens à venda + sorteio por dificuldade.
export const DARKNET_SITES_ITENS = ["creators", "blackprint", "p2c"];

// ---------------------------------------------------------------------
// DARK NET / NOTAS
// ---------------------------------------------------------------------
export function renderizarDarknetENotas() {
    montarGradeDarknetSeNecessario();
    CAMPOS_DARKNET_NOTAS.forEach(campo => {
        const input = document.querySelector(`[data-field="${campo}"]`);
        if (input && document.activeElement !== input) input.value = estado.fichaAtual.dados[campo] || "";
    });
    renderizarCredenciaisDarknet();
    renderizarDeterminacoes();
    renderizarNotas();
}

// Monta a grade de caixas da Dark Net uma única vez (uma caixa por site
// do manual, exceto "The Corridor") — o campo de link/acesso de cada
// site segue o mesmo padrão data-field de sempre; a lista de
// credenciais de cada caixa é preenchida/atualizada por
// renderizarCredenciaisDarknet(). Também popula o <select> do botão
// único "Adicionar credenciais" do topo da aba.
let darknetGridMontada = false;
// Sites com a caixa expandida no momento — só jogador/Mestre local, não
// salvo no Firebase (cada um abre o que quiser sem afetar o outro,
// mesmo padrão de credenciaisDarknetAbertas). Array porque a ORDEM
// importa: os abertos ficam empilhados na ordem em que foram abertos,
// sempre acima do grupo dos minimizados — sem limite de quantos podem
// estar abertos ao mesmo tempo.
const darknetSitesAbertos = [];
function montarGradeDarknetSeNecessario() {
    const grid = document.getElementById("darknet-grid");
    if (!grid || darknetGridMontada) return;

    grid.innerHTML = "";

    // Dois "poços" dentro da grade: os sites expandidos (empilhados,
    // ocupam a largura toda, essa área cresce pra baixo e rola com a
    // página) e os minimizados (só o nome, lado a lado, sem ocupar
    // espaço). Mover a caixa de um poço pro outro ao expandir/minimizar
    // preserva o elemento (e os listeners/estado dos campos dentro).
    const abertos = document.createElement("div");
    abertos.className = "darknet-abertos";
    abertos.id = "darknet-abertos";
    grid.appendChild(abertos);

    const minimizados = document.createElement("div");
    minimizados.className = "darknet-minimizados";
    minimizados.id = "darknet-minimizados";
    grid.appendChild(minimizados);

    DARKNET_SITES.forEach(site => {
        const box = document.createElement("div");
        box.className = "darknet-site darknet-site--minimizado";
        box.dataset.site = site.id;

        const header = document.createElement("button");
        header.type = "button";
        header.className = "darknet-site-header";
        header.textContent = site.nome;
        header.addEventListener("click", () => alternarSiteDarknet(site.id));
        box.appendChild(header);

        const listaLabel = document.createElement("div");
        listaLabel.className = "hint-inline";
        listaLabel.textContent = "Credenciais";
        box.appendChild(listaLabel);

        const lista = document.createElement("div");
        lista.className = "darknet-credenciais-lista";
        lista.dataset.siteCredenciais = site.id;
        box.appendChild(lista);

        const campo = document.createElement("div");
        campo.className = "campo";
        const label = document.createElement("label");
        label.setAttribute("for", `f-${site.id}`);
        label.textContent = "Link / acesso";
        const input = document.createElement("input");
        input.type = "text";
        input.id = `f-${site.id}`;
        input.dataset.field = site.id;
        if (site.placeholder) input.placeholder = site.placeholder;
        campo.appendChild(label);
        campo.appendChild(input);
        box.appendChild(campo);

        minimizados.appendChild(box);
    });
    darknetGridMontada = true;

    const select = document.getElementById("darknet-credencial-site-select");
    if (select) {
        select.innerHTML = DARKNET_SITES.map(s => `<option value="${s.id}">${s.nome}</option>`).join("");
    }
}

// Expande/minimiza a caixa de um site — sem limite de quantos podem
// ficar abertos; os abertos ficam sempre empilhados acima dos
// minimizados, na ordem em que foram clicados (ver reordenarSitesDarknet).
function alternarSiteDarknet(siteId) {
    const idx = darknetSitesAbertos.indexOf(siteId);
    if (idx !== -1) {
        darknetSitesAbertos.splice(idx, 1);
    } else {
        darknetSitesAbertos.push(siteId);
    }
    reordenarSitesDarknet();
}

function expandirSiteDarknet(siteId) {
    if (darknetSitesAbertos.includes(siteId)) return;
    darknetSitesAbertos.push(siteId);
    reordenarSitesDarknet();
}

// Move cada caixa de site pro poço certo (aberto/minimizado) e aplica
// as classes que controlam o CSS — chamada sempre que o conjunto de
// sites abertos muda.
function reordenarSitesDarknet() {
    const abertos = document.getElementById("darknet-abertos");
    const minimizados = document.getElementById("darknet-minimizados");
    if (!abertos || !minimizados) return;

    DARKNET_SITES.forEach(site => {
        const box = document.querySelector(`.darknet-site[data-site="${site.id}"]`);
        if (!box) return;
        const estaAberto = darknetSitesAbertos.includes(site.id);
        box.classList.toggle("darknet-site--minimizado", !estaAberto);
        box.classList.toggle("darknet-site--expandido", estaAberto);
        const header = box.querySelector(".darknet-site-header");
        if (header) header.setAttribute("aria-expanded", estaAberto ? "true" : "false");
    });

    // Reinsere na ordem de abertura (o mais recente por último) dentro
    // do poço de abertos, e na ordem do manual dentro do de minimizados.
    darknetSitesAbertos.forEach(siteId => {
        const box = document.querySelector(`.darknet-site[data-site="${siteId}"]`);
        if (box) abertos.appendChild(box);
    });
    DARKNET_SITES.forEach(site => {
        if (darknetSitesAbertos.includes(site.id)) return;
        const box = document.querySelector(`.darknet-site[data-site="${site.id}"]`);
        if (box) minimizados.appendChild(box);
    });
}

export function alternarCardCredencialDarknet(site, credencial, card) {
    const chave = `${site.id}:${credencial.id}`;
    const corpo = card.querySelector(`[data-darknet-corpo="${chave}"]`);
    if (!corpo) return;
    const abrir = !credenciaisDarknetAbertas.has(chave);
    if (abrir) {
        credenciaisDarknetAbertas.add(chave);
        corpo.classList.add("aberto");
    } else {
        credenciaisDarknetAbertas.delete(chave);
        corpo.classList.remove("aberto");
    }
}

// Rola 1d20 + modificador da credencial e registra no Log de Dados —
// reaproveita 100% o rolarERegistrar já existente (mesmo Log/toast de
// qualquer outra rolagem da ficha). Em Creators/BlackPrint (ver
// DARKNET_SITES_ITENS), a rolagem passa a ter dificuldade base 15 e, em
// caso de sucesso, sorteia um item cadastrado com base no resultado
// (plano-darknet-passo9.txt, Parte 5) — os demais sites continuam sem
// dificuldade, só o número mesmo.
export async function rolarDarknet(site, credencial) {
    // O botão de rolar é criado só uma vez, em criarCardCredencialDarknet,
    // com a "credencial" que existia naquele momento — mas o Firebase
    // troca estado.fichaAtual inteiro a cada sincronização (ver
    // ficha.js:normalizarFicha), então esse objeto capturado no clique vai
    // ficando pra trás sempre que a pontuação/avaliação/status muda sem
    // mudar a QUANTIDADE de credenciais do site (que é o único caso em
    // que o card é recriado do zero — ver renderizarCredenciaisDarknet).
    // O card seguia mostrando o modificador certo (badge/resumo são
    // atualizados à parte, com dado fresco), mas a rolagem em si usava o
    // valor antigo — por isso o dado saía com +0 mesmo com +1 aparecendo
    // na tela. Busca a credencial atual pelo id antes de calcular/rolar,
    // mesmo padrão já usado em removerItemVendaDarknet/adicionarItemVendaDarknet.
    const credencialAtual = credenciaisDoSite(site.id).find(c => c.id === credencial.id) || credencial;
    const mod = modificadorDarknet(site.id, credencialAtual);
    const nomeCred = credencialAtual.nome ? ` — ${credencialAtual.nome}` : "";
    const nomeAlvo = `${site.nome}${nomeCred}`;

    if (site.id === "p2k") {
        await rolarContratoP2K(nomeAlvo, mod, credencialAtual);
        return;
    }

    if (!DARKNET_SITES_ITENS.includes(site.id)) {
        await rolarERegistrar(nomeAlvo, mod, false, null);
        return;
    }

    const resultadoRolagem = await rolarERegistrar(nomeAlvo, mod, false, 15);
    if (!resultadoRolagem) return; // ação bloqueada (ex.: fora do turno em combate)
    if (!resultadoRolagem.sucesso) return; // falhou na dificuldade base, sem sorteio

    const itens = Array.isArray(credencialAtual.itens) ? credencialAtual.itens : [];
    if (itens.length === 0) {
        toast(`${nomeAlvo}: sucesso, mas nenhum item cadastrado pra sortear.`, "erro");
        return;
    }

    const item = sortearItemPorResultado(itens, resultadoRolagem.resultado);

    if (!item) {
        toast(`${nomeAlvo}: sucesso, mas nenhum item disponível nesse resultado.`, "erro");
        return;
    }

    const rotuloTipo = item.tipo === "assinatura" ? "assinatura" : "pagamento único";
    toast(`Item sorteado: ${item.nome} (CN$ ${Number(item.valor) || 0} — ${rotuloTipo})`, "ok");
    await registrarRolagem({
        quem: estado.isMestre ? `Mestre (${estado.modoNpc ? (estado.fichaAtual?.config?.nomeExibicao || estado.npcAtualId) : (nomeDeFicha(estado.fichaAtualId) || "—")})` : (estado.fichaAtual?.config?.nomeExibicao || estado.sessao.nome || "Jogador"),
        modificador: 0,
        resultado: resultadoRolagem.resultado,
        detalhe: `${nomeAlvo}: item sorteado — ${item.nome} (CN$ ${Number(item.valor) || 0} — ${rotuloTipo})`,
        critico: null
    });
}

// P2K: sucesso na rolagem sorteia um contrato entre os níveis aceitos e
// manda pra aprovação do Mestre. NPC só rola, sem contrato.
async function rolarContratoP2K(nomeAlvo, mod, credencial) {
    const fichaId = estado.fichaAtualId;
    const comContrato = !estado.modoNpc && !!fichaId;
    if (comContrato) {
        const aberto = await contratoEmAberto(fichaId, credencial.id);
        if (aberto) {
            toast(`Já existe um contrato nível ${aberto.payload?.nivel} esperando o Mestre.`, "erro");
            return;
        }
    }

    const rolagem = await rolarERegistrar(nomeAlvo, mod, false, DIFICULDADE_P2K);
    if (!rolagem || !rolagem.sucesso) return;

    // Relê a credencial: os níveis aceitos podem ter mudado.
    const atual = credenciaisDoSite("p2k").find(c => c.id === credencial.id) || credencial;
    const nivel = sortearNivelContrato(atual);
    if (!nivel) {
        toast(`${nomeAlvo}: sucesso, mas não há nível de serviço marcado que você possa receber.`, "erro");
        return;
    }
    const resumo = `contrato nível ${nivel} — ${CONTRATOS_P2K[nivel].nome} (${textoPagamento(nivel)}, ${textoPontos(nivel)})`;
    const nomeJogador = estado.fichaAtual?.config?.nomeExibicao || nomeDeFicha(fichaId) || estado.sessao?.nome || "Jogador";

    if (comContrato) {
        // Garante a credencial salva (com o mesmo id) antes do Mestre confirmar.
        agendarSalvamento("darknetCredenciais", estado.fichaAtual.darknetCredenciais);
        await criarContratoP2K({ fichaId, credencialId: credencial.id, nomeJogador, nick: credencial.nome, nivel, resultado: rolagem.resultado });
    }

    toast(`${nomeAlvo}: ${resumo}`, "ok");
    await registrarRolagem({
        quem: estado.isMestre ? `Mestre (${nomeJogador})` : nomeJogador,
        modificador: 0,
        resultado: rolagem.resultado,
        detalhe: `${nomeAlvo}: ${resumo}`,
        critico: null
    });
}

function adicionarCredencialDarknet(siteId) {
    if (!estado.fichaAtual || !idAtivo()) return;
    credenciaisDoSite(siteId).push({
        id: gerarIdLocal(), nome: "", pontuacao: 0, status: 0, avaliacoes: [],
        contatos: [], stats: { seguidores: 0, posts: 0, seguindo: 0 }, itens: []
    });
    agendarSalvamento("darknetCredenciais", estado.fichaAtual.darknetCredenciais);
    expandirSiteDarknet(siteId);
    renderizarCredenciaisDarknet();
    setTimeout(() => {
        const campos = document.querySelectorAll(`input[data-darknet-credencial-nome="${siteId}"]`);
        const ultimo = campos[campos.length - 1];
        if (ultimo) ultimo.focus();
    }, 0);
}

export function removerCredencialDarknet(siteId, credencialId) {
    if (!estado.fichaAtual || !idAtivo()) return;
    const lista = credenciaisDoSite(siteId);
    const idx = lista.findIndex(c => c.id === credencialId);
    if (idx === -1) return;
    lista.splice(idx, 1);
    credenciaisDarknetAbertas.delete(`${siteId}:${credencialId}`);
    agendarSalvamento("darknetCredenciais", estado.fichaAtual.darknetCredenciais);
    renderizarCredenciaisDarknet();
}

document.getElementById("btn-add-credencial-darknet")?.addEventListener("click", () => {
    const select = document.getElementById("darknet-credencial-site-select");
    if (!select || !select.value) return;
    adicionarCredencialDarknet(select.value);
});

// Grava o nome/nick de cada credencial (mesmo padrão "set no array
// inteiro" usado pelas caixas de Determinação). Recalcula o card na
// hora (badge/resumo não dependem do nome, mas mantém tudo consistente
// e reaproveita a mesma função de atualização).
document.addEventListener("input", (e) => {
    const siteCred = e.target.dataset && e.target.dataset.darknetCredencialNome;
    const credId = e.target.dataset && e.target.dataset.darknetCredencialId;
    if (siteCred === undefined || credId === undefined || !idAtivo()) return;
    const lista = credenciaisDoSite(siteCred);
    const credencial = lista.find(c => c.id === credId);
    if (!credencial) return;
    credencial.nome = e.target.value;
    agendarSalvamento("darknetCredenciais", estado.fichaAtual.darknetCredenciais);
});

// Grava a pontuação (só site "p2k") — sempre inteiro >= 0. Atualiza o
// badge e o resumo na hora (sem recriar o card, pra não perder o foco
// de quem tá digitando).
function atualizarPontuacaoDarknet(siteId, credencialId, novoValor) {
    if (!estado.isMestre || !estado.fichaAtual || !idAtivo()) return;
    const lista = credenciaisDoSite(siteId);
    const credencial = lista.find(c => c.id === credencialId);
    if (!credencial) return;
    credencial.pontuacao = Math.max(0, Math.floor(Number(novoValor) || 0));
    if (estado.modoNpc) agendarSalvamento("darknetCredenciais", estado.fichaAtual.darknetCredenciais);
    else definirPerfilP2K(estado.fichaAtualId, credencial, "pontos", credencial.pontuacao).catch(console.error);

    const site = DARKNET_SITES.find(s => s.id === siteId);
    if (site) {
        const badge = document.querySelector(`[data-darknet-badge="${siteId}:${credencialId}"]`);
        atualizarBadgeCredencialDarknet(site, credencial, badge);
        const resumo = document.querySelector(`[data-darknet-resumo="${siteId}:${credencialId}"]`);
        if (resumo) resumo.textContent = resumoModificadorDarknet(siteId, credencial);
    }
}

// "change" (e não "input"): grava e registra só o número final, não cada tecla.
document.addEventListener("change", (e) => {
    const siteId = e.target.dataset && e.target.dataset.darknetCredencialPontuacao;
    const credId = e.target.dataset && e.target.dataset.darknetCredencialId;
    if (siteId === undefined || credId === undefined) return;
    atualizarPontuacaoDarknet(siteId, credId, e.target.value);
});

// Grava o status (só site "p2c") — lançamento exclusivo do Mestre (o
// input já vem desabilitado pro jogador em criarCampoStatusDarknet,
// mas a checagem estado.isMestre aqui também trava a escrita, caso alguém
// force o campo via devtools).
function atualizarStatusDarknet(siteId, credencialId, novoValor) {
    if (!estado.fichaAtual || !idAtivo() || !estado.isMestre) return;
    const lista = credenciaisDoSite(siteId);
    const credencial = lista.find(c => c.id === credencialId);
    if (!credencial) return;
    credencial.status = Math.floor(Number(novoValor) || 0);
    agendarSalvamento("darknetCredenciais", estado.fichaAtual.darknetCredenciais);

    const site = DARKNET_SITES.find(s => s.id === siteId);
    if (site) {
        const badge = document.querySelector(`[data-darknet-badge="${siteId}:${credencialId}"]`);
        atualizarBadgeCredencialDarknet(site, credencial, badge);
        const resumo = document.querySelector(`[data-darknet-resumo="${siteId}:${credencialId}"]`);
        if (resumo) resumo.textContent = resumoModificadorDarknet(siteId, credencial);
    }
}

document.addEventListener("input", (e) => {
    const siteId = e.target.dataset && e.target.dataset.darknetCredencialStatus;
    const credId = e.target.dataset && e.target.dataset.darknetCredencialId;
    if (siteId === undefined || credId === undefined) return;
    atualizarStatusDarknet(siteId, credId, e.target.value);
});

// Edição de contato existente do Dm (número/nome) — mesmo padrão "set
// direto no objeto do array" das outras caixas de texto da ficha.
document.addEventListener("input", (e) => {
    const campo = e.target.dataset && e.target.dataset.darknetContatoCampo;
    const siteId = e.target.dataset && e.target.dataset.darknetContatoSite;
    const credId = e.target.dataset && e.target.dataset.darknetCredencialId;
    const contatoId = e.target.dataset && e.target.dataset.darknetContatoId;
    if (!campo || siteId === undefined || credId === undefined || contatoId === undefined || !idAtivo()) return;
    const lista = credenciaisDoSite(siteId);
    const credencial = lista.find(c => c.id === credId);
    if (!credencial || !Array.isArray(credencial.contatos)) return;
    const contato = credencial.contatos.find(c => c.id === contatoId);
    if (!contato) return;
    contato[campo] = e.target.value;
    agendarSalvamento("darknetCredenciais", estado.fichaAtual.darknetCredenciais);
});

// Edição dos contadores do Void (seguidores/posts/seguindo).
document.addEventListener("input", (e) => {
    const campo = e.target.dataset && e.target.dataset.darknetStat;
    const siteId = e.target.dataset && e.target.dataset.darknetStatSite;
    const credId = e.target.dataset && e.target.dataset.darknetCredencialId;
    if (!campo || siteId === undefined || credId === undefined) return;
    atualizarStatVoid(siteId, credId, campo, e.target.value);
});

// Edição de item de venda já cadastrado (nome/valor) — Creators/BlackPrint.
document.addEventListener("input", (e) => {
    const campo = e.target.dataset && e.target.dataset.darknetItemCampo;
    const siteId = e.target.dataset && e.target.dataset.darknetItemSite;
    const credId = e.target.dataset && e.target.dataset.darknetCredencialId;
    const itemId = e.target.dataset && e.target.dataset.darknetItemId;
    if (!campo || siteId === undefined || credId === undefined || itemId === undefined || !idAtivo()) return;
    const lista = credenciaisDoSite(siteId);
    const credencial = lista.find(c => c.id === credId);
    if (!credencial || !Array.isArray(credencial.itens)) return;
    const item = credencial.itens.find(it => it.id === itemId);
    if (!item) return;
    if (campo === "valor") item.valor = Math.max(0, Number(e.target.value) || 0);
    else if (campo === "tipo") item.tipo = e.target.value === "assinatura" ? "assinatura" : "unico";
    else item[campo] = e.target.value;
    agendarSalvamento("darknetCredenciais", estado.fichaAtual.darknetCredenciais);
});

// =====================================================================
// FATOR DE PREÇO DA DARK NET — CN$ por ponto de dificuldade usado no
// sorteio de itens de Creators/BlackPrint (ver dificuldadeItemDarknet em
// regras.js). Mesmo padrão de configurarFatorPrecoMateriaisVeiculo (agora
// em abas/veiculos.js): listener em tempo real + gravação só no blur/Enter.
// =====================================================================

export function configurarFatorPrecoDarknet() {
    ouvirFatorPrecoDarknet((fator) => {
        estado.fatorPrecoDarknetAtivo = fator;
        if (estado.isMestre && el.inputFatorPrecoDarknet && document.activeElement !== el.inputFatorPrecoDarknet) {
            el.inputFatorPrecoDarknet.value = fator;
        }
    });

    if (el.inputFatorPrecoDarknet) {
        const salvar = async (e) => {
            const valor = Number(e.target.value);
            await definirFatorPrecoDarknet(Number.isFinite(valor) ? valor : 0);
        };
        el.inputFatorPrecoDarknet.addEventListener("blur", salvar);
        el.inputFatorPrecoDarknet.addEventListener("keydown", (e) => {
            if (e.key === "Enter") { e.preventDefault(); e.target.blur(); }
        });
    }
}
