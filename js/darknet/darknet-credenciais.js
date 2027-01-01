// CHUVA DE NEON — darknet-credenciais (recortado do antigo abas/darknet.js)
import { agendarSalvamento } from "../ficha/salvamento.js?v=20270101-concentracao1";
import { CONTRATOS_P2K, textoPontos, textoPagamento, aplicarPerfisP2K, definirPerfilP2K } from "./p2k-contratos.js?v=20270101-concentracao1";
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { modificadorDarknet } from "./regras-darknet.js?v=20270101-concentracao1";
import { DARKNET_SITES, DARKNET_SITES_PONTUACAO, DARKNET_SITES_AVALIACAO, DARKNET_SITES_STATUS, DARKNET_SITES_CONTATOS, DARKNET_SITES_STATS, DARKNET_SITES_ITENS, alternarCardCredencialDarknet, rolarDarknet, removerCredencialDarknet } from "./aba-darknet.js?v=20270101-concentracao1";
import { renderizarAvaliacoesDarknet, criarListaContatosDm, renderizarContatosDm, criarPainelStatsVoid, renderizarItensVendaDarknet } from "./darknet-conteudo.js?v=20270101-concentracao1";


// Credenciais da Dark Net: cada site guarda uma lista de CARDS — objetos
// { id, nome, pontuacao, avaliacoes[] } (ver plano-darknet-credenciais.txt
// e normalizarDarknetCredenciais em normalizacao.js, que já garante essa
// forma pra qualquer ficha, antiga ou nova, ao carregar). Fica em
// estado.fichaAtual.darknetCredenciais = { [siteId]: [...] }, salvo inteiro a
// cada alteração (mesmo padrão de estado.fichaAtual.determinacoes).
export function credenciaisDoSite(siteId) {
    if (!estado.fichaAtual.darknetCredenciais) estado.fichaAtual.darknetCredenciais = {};
    if (!Array.isArray(estado.fichaAtual.darknetCredenciais[siteId])) estado.fichaAtual.darknetCredenciais[siteId] = [];
    const lista = estado.fichaAtual.darknetCredenciais[siteId];
    if (siteId === "p2k" && !estado.modoNpc) aplicarPerfisP2K(estado.fichaAtualId, lista);
    return lista;
}

// Conjunto (em memória, não salvo no Firebase — cada jogador/Mestre abre
// o que quiser sem afetar o outro) de cards expandidos, guardando
// `${siteId}:${credencialId}`. Mesmo padrão de
// estado.containersInventarioAbertos (inventário) — ver criarLiItem.
export const credenciaisDarknetAbertas = new Set();

const darknetCredenciaisContagemRenderizada = {};
export function renderizarCredenciaisDarknet() {
    if (!estado.fichaAtual) return;
    DARKNET_SITES.forEach(site => {
        const lista = document.querySelector(`[data-site-credenciais="${site.id}"]`);
        if (!lista) return;
        const valores = credenciaisDoSite(site.id);

        if (darknetCredenciaisContagemRenderizada[site.id] !== valores.length) {
            lista.innerHTML = "";
            if (valores.length === 0) {
                const vazio = document.createElement("div");
                vazio.className = "darknet-credenciais-vazio hint-inline";
                vazio.textContent = "Nenhuma credencial cadastrada.";
                lista.appendChild(vazio);
            } else {
                valores.forEach(credencial => lista.appendChild(criarCardCredencialDarknet(site, credencial)));
            }
            darknetCredenciaisContagemRenderizada[site.id] = valores.length;
        } else {
            // Contagem não mudou — atualiza os cards existentes no lugar
            // (nome se não estiver focado, badge de modificador e resumo
            // do corpo expandido, que dependem de pontuação/avaliações
            // que podem ter mudado sem alterar a quantidade de cards).
            valores.forEach(credencial => atualizarCardCredencialDarknet(site, credencial));
        }
    });
}

// Card fechado: nome/nick editável direto + badge de modificador (só
// pra sites com fórmula — ver DARKNET_SITES_PONTUACAO/_AVALIACAO) +
// botão de expandir (mostra um resumo somente-leitura do cálculo do
// modificador — edição de pontuação/avaliação vem numa próxima etapa)
// + botão de rolar (1d20 + modificador, só sites com fórmula) + botão
// de remover.
function criarCardCredencialDarknet(site, credencial) {
    const card = document.createElement("div");
    card.className = "darknet-credencial-card";
    card.dataset.darknetCard = `${site.id}:${credencial.id}`;

    const temFormula = DARKNET_SITES_PONTUACAO.includes(site.id) || DARKNET_SITES_AVALIACAO.includes(site.id) || DARKNET_SITES_STATUS.includes(site.id);
    // Corpo expandido também existe pra sites sem fórmula que têm
    // informação própria (Dm: contatos; Void: stats) e pros que ganham
    // itens à venda (Creators/BlackPrint) — só não têm badge/botão de
    // rolar vindos de temFormula (Dm/Void), ver plano-darknet-passo9.txt.
    const temCorpo = temFormula
        || DARKNET_SITES_CONTATOS.includes(site.id)
        || DARKNET_SITES_STATS.includes(site.id)
        || DARKNET_SITES_ITENS.includes(site.id);

    const header = document.createElement("div");
    header.className = "darknet-credencial-card-header";

    const input = document.createElement("input");
    input.type = "text";
    input.dataset.darknetCredencialNome = site.id;
    input.dataset.darknetCredencialId = credencial.id;
    input.placeholder = "nick/usuário...";
    input.value = credencial.nome || "";
    header.appendChild(input);

    if (temFormula) {
        const badge = document.createElement("span");
        badge.className = "mod-pill darknet-credencial-badge-mod";
        badge.dataset.darknetBadge = `${site.id}:${credencial.id}`;
        header.appendChild(badge);
    }

    const btnExpandir = document.createElement("button");
    btnExpandir.type = "button";
    btnExpandir.className = "btn-ghost darknet-credencial-btn";
    btnExpandir.title = "Expandir";
    btnExpandir.textContent = "▼";
    btnExpandir.addEventListener("click", () => alternarCardCredencialDarknet(site, credencial, card));
    header.appendChild(btnExpandir);

    if (temFormula) {
        const btnRolar = document.createElement("button");
        btnRolar.type = "button";
        btnRolar.className = "btn-ghost darknet-credencial-btn";
        btnRolar.title = "Rolar d20 + modificador";
        btnRolar.textContent = "🎲";
        btnRolar.addEventListener("click", () => rolarDarknet(site, credencial));
        header.appendChild(btnRolar);
    }

    const remover = document.createElement("button");
    remover.type = "button";
    remover.className = "btn-ghost darknet-credencial-remover darknet-credencial-btn";
    remover.title = "Remover credencial";
    remover.textContent = "✕";
    remover.addEventListener("click", () => removerCredencialDarknet(site.id, credencial.id));
    header.appendChild(remover);

    card.appendChild(header);

    if (temCorpo) {
        const corpo = document.createElement("div");
        corpo.className = "darknet-credencial-corpo";
        corpo.dataset.darknetCorpo = `${site.id}:${credencial.id}`;
        if (credenciaisDarknetAbertas.has(`${site.id}:${credencial.id}`)) corpo.classList.add("aberto");

        if (temFormula) {
            const resumo = document.createElement("div");
            resumo.className = "darknet-credencial-resumo";
            resumo.dataset.darknetResumo = `${site.id}:${credencial.id}`;
            resumo.textContent = resumoModificadorDarknet(site.id, credencial);
            corpo.appendChild(resumo);
        }

        if (DARKNET_SITES_PONTUACAO.includes(site.id)) {
            corpo.appendChild(criarCampoPontuacaoDarknet(site, credencial));
            const niveis = document.createElement("div");
            niveis.dataset.p2kNiveis = credencial.id;
            renderizarNiveisP2K(credencial.id, niveis);
            corpo.appendChild(niveis);
        }

        if (DARKNET_SITES_AVALIACAO.includes(site.id)) {
            const lista = document.createElement("div");
            lista.className = "darknet-avaliacoes-lista";
            lista.dataset.darknetAvaliacoesLista = `${site.id}:${credencial.id}`;
            renderizarAvaliacoesDarknet(site, credencial, lista);
            corpo.appendChild(lista);
        }

        if (DARKNET_SITES_STATUS.includes(site.id)) {
            corpo.appendChild(criarCampoStatusDarknet(site, credencial));
        }

        if (DARKNET_SITES_CONTATOS.includes(site.id)) {
            criarListaContatosDm(site, credencial, corpo);
        }

        if (DARKNET_SITES_STATS.includes(site.id)) {
            criarPainelStatsVoid(site, credencial, corpo);
        }

        if (DARKNET_SITES_ITENS.includes(site.id)) {
            const listaItens = document.createElement("div");
            listaItens.className = "darknet-itens-lista";
            listaItens.dataset.darknetItensLista = `${site.id}:${credencial.id}`;
            renderizarItensVendaDarknet(site, credencial, listaItens);
            corpo.appendChild(listaItens);
        }

        card.appendChild(corpo);
    }

    atualizarBadgeCredencialDarknet(site, credencial, header.querySelector("[data-darknet-badge]"));
    return card;
}

// Atualiza SÓ o que pode ter mudado sem alterar a contagem de cards
// (nome se não estiver focado, badge e resumo) — evita recriar o DOM
// inteiro (perderia o foco de quem tá digitando).
function atualizarCardCredencialDarknet(site, credencial) {
    const input = document.querySelector(`input[data-darknet-credencial-nome="${site.id}"][data-darknet-credencial-id="${credencial.id}"]`);
    if (input && document.activeElement !== input) input.value = credencial.nome || "";

    const badge = document.querySelector(`[data-darknet-badge="${site.id}:${credencial.id}"]`);
    atualizarBadgeCredencialDarknet(site, credencial, badge);

    const resumo = document.querySelector(`[data-darknet-resumo="${site.id}:${credencial.id}"]`);
    if (resumo) resumo.textContent = resumoModificadorDarknet(site.id, credencial);

    if (DARKNET_SITES_PONTUACAO.includes(site.id)) {
        const inputPontuacao = document.querySelector(`input[data-darknet-credencial-pontuacao="${site.id}"][data-darknet-credencial-id="${credencial.id}"]`);
        if (inputPontuacao && document.activeElement !== inputPontuacao) {
            inputPontuacao.value = Number(credencial.pontuacao) || 0;
        }
        const niveis = document.querySelector(`[data-p2k-niveis="${credencial.id}"]`);
        if (niveis) renderizarNiveisP2K(credencial.id, niveis);
    }

    if (DARKNET_SITES_AVALIACAO.includes(site.id)) {
        const lista = document.querySelector(`[data-darknet-avaliacoes-lista="${site.id}:${credencial.id}"]`);
        if (lista) renderizarAvaliacoesDarknet(site, credencial, lista);
    }

    if (DARKNET_SITES_STATUS.includes(site.id)) {
        const inputStatus = document.querySelector(`input[data-darknet-credencial-status="${site.id}"][data-darknet-credencial-id="${credencial.id}"]`);
        if (inputStatus && document.activeElement !== inputStatus) {
            inputStatus.value = Number(credencial.status) || 0;
        }
    }

    if (DARKNET_SITES_CONTATOS.includes(site.id)) {
        const listaContatos = document.querySelector(`[data-darknet-contatos-lista="${site.id}:${credencial.id}"]`);
        if (listaContatos) renderizarContatosDm(site, credencial, listaContatos);
    }

    if (DARKNET_SITES_STATS.includes(site.id)) {
        ["seguidores", "posts", "seguindo"].forEach(campo => {
            const inputStat = document.querySelector(`input[data-darknet-stat="${campo}"][data-darknet-stat-site="${site.id}"][data-darknet-credencial-id="${credencial.id}"]`);
            if (inputStat && document.activeElement !== inputStat) {
                inputStat.value = Number(credencial.stats?.[campo]) || 0;
            }
        });
    }

    if (DARKNET_SITES_ITENS.includes(site.id)) {
        const listaItens = document.querySelector(`[data-darknet-itens-lista="${site.id}:${credencial.id}"]`);
        if (listaItens) renderizarItensVendaDarknet(site, credencial, listaItens);
    }
}

export function atualizarBadgeCredencialDarknet(site, credencial, badgeEl) {
    if (!badgeEl) return;
    const mod = modificadorDarknet(site.id, credencial);
    badgeEl.textContent = `🎲 ${mod >= 0 ? "+" : ""}${mod}`;
    badgeEl.classList.toggle("positivo", mod > 0);
    badgeEl.classList.remove("negativo");
}

// Texto explicando o cálculo por trás do modificador atual — mesmo
// texto tanto no resumo expandido quanto reaproveitável se precisar em
// outro lugar (ex. tooltip futuro).
export function resumoModificadorDarknet(siteId, credencial) {
    const mod = modificadorDarknet(siteId, credencial);
    if (siteId === "p2k") {
        const pontuacao = Number(credencial.pontuacao) || 0;
        return `Pontuação: ${pontuacao} → ${mod >= 0 ? "+" : ""}${mod} na rolagem (a cada 15 pontos)`;
    }
    if (DARKNET_SITES_AVALIACAO.includes(siteId)) {
        const avaliacoes = Array.isArray(credencial.avaliacoes) ? credencial.avaliacoes : [];
        const positivas = avaliacoes.filter(a => (Number(a?.estrelas) || 0) >= 4).length;
        const negativas = avaliacoes.filter(a => {
            const e = Number(a?.estrelas) || 0;
            return e >= 1 && e <= 3;
        }).length;
        return `${avaliacoes.length} avaliação(ões): ${positivas} positiva(s), ${negativas} negativa(s) → ${mod >= 0 ? "+" : ""}${mod} na rolagem`;
    }
    if (siteId === "p2c") {
        const status = Number(credencial.status) || 0;
        return `Status: ${status} → ${mod >= 0 ? "+" : ""}${mod} na rolagem (lançado só pelo Mestre)`;
    }
    return "";
}

// Input numérico editável de status (só site "p2c" — ver
// DARKNET_SITES_STATUS). Ao contrário da pontuação de P2K (editável
// por jogador e Mestre), esse aqui é lançamento exclusivo do Mestre —
// jogador só lê (input desabilitado, mesmo padrão do input de saldo em
// renderizarSaldos).
function criarCampoStatusDarknet(site, credencial) {
    const linha = document.createElement("label");
    linha.className = "darknet-credencial-pontuacao-linha";

    const texto = document.createElement("span");
    texto.textContent = "Status:";
    linha.appendChild(texto);

    const input = document.createElement("input");
    input.type = "number";
    input.step = "1";
    input.className = "darknet-credencial-pontuacao-input";
    input.dataset.darknetCredencialStatus = site.id;
    input.dataset.darknetCredencialId = credencial.id;
    input.value = Number(credencial.status) || 0;
    input.disabled = !estado.isMestre;
    if (!estado.isMestre) input.title = "Só o Mestre pode alterar o status.";
    linha.appendChild(input);

    return linha;
}

// Input numérico editável de pontuação (só site "p2k" — ver
// DARKNET_SITES_PONTUACAO). Editável tanto pelo jogador dono da ficha
// quanto pelo Mestre, já que ainda não há automação que calcule isso
// sozinha (mesmo padrão de outros contadores soltos da ficha).
function criarCampoPontuacaoDarknet(site, credencial) {
    const linha = document.createElement("label");
    linha.className = "darknet-credencial-pontuacao-linha";

    const texto = document.createElement("span");
    texto.textContent = "Pontuação:";
    linha.appendChild(texto);

    const input = document.createElement("input");
    input.type = "number";
    input.min = "0";
    input.step = "1";
    input.className = "darknet-credencial-pontuacao-input";
    input.dataset.darknetCredencialPontuacao = site.id;
    input.dataset.darknetCredencialId = credencial.id;
    input.value = Number(credencial.pontuacao) || 0;
    input.disabled = !estado.isMestre;
    if (!estado.isMestre) input.title = "Só o Mestre pode alterar a pontuação.";
    linha.appendChild(input);

    return linha;
}

// Níveis de serviço que o assassino aceita (guarda só os recusados, assim
// credencial antiga aceita todos) e o selo de perfil verificado (só Mestre).
function renderizarNiveisP2K(credencialId, caixa) {
    const buscar = () => credenciaisDoSite("p2k").find(c => c.id === credencialId);
    const credencial = buscar();
    if (!credencial) return;
    caixa.innerHTML = "";
    const marcar = (texto, marcado, travado, aoMudar) => {
        const linha = document.createElement("label");
        linha.style.cssText = "display:flex;gap:6px;align-items:center;margin:4px 0";
        const box = document.createElement("input");
        box.type = "checkbox";
        box.style.width = "auto";
        box.checked = marcado;
        box.disabled = travado;
        box.addEventListener("change", () => {
            const atual = buscar();
            if (!atual) return;
            aoMudar(atual, box.checked);
            agendarSalvamento("darknetCredenciais", estado.fichaAtual.darknetCredenciais);
            renderizarNiveisP2K(credencialId, caixa);
        });
        linha.append(box, document.createTextNode(texto));
        caixa.appendChild(linha);
    };
    marcar("Perfil verificado pela administração", !!credencial.verificado, !estado.isMestre,
        (c, v) => {
            c.verificado = v;
            if (!estado.modoNpc) definirPerfilP2K(estado.fichaAtualId, c, "verificado", v).catch(console.error);
        });
    caixa.append("Serviços que aceito receber:");
    for (const [chave, contrato] of Object.entries(CONTRATOS_P2K)) {
        const n = Number(chave);
        const semSelo = n >= 4 && !credencial.verificado;
        marcar(`Nível ${n} — ${contrato.nome} (${textoPagamento(n)}, ${textoPontos(n)})${semSelo ? " · exige perfil verificado" : ""}`,
            !semSelo && !(credencial.niveisRecusados || []).includes(n), semSelo,
            (c, v) => { c.niveisRecusados = [...(c.niveisRecusados || []).filter(x => x !== n), ...(v ? [] : [n])]; });
    }
}
