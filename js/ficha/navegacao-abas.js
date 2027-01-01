// CHUVA DE NEON — navegacao-abas (recortado do antigo ficha.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { ATRIBUTOS_PRIMARIOS, ATRIBUTOS_SECUNDARIOS, RECURSOS } from "./regras-atributos.js?v=20270101-concentracao1";
import { atributoParaRolagemPropria } from "./regras-modificadores.js?v=20270101-concentracao1";
import { CATEGORIAS_PERICIA, TAGS_ITEM, NIVEIS_ARMA, TIPOS_DANO, ESCALAS_ARMA, LOCAIS_PROTECAO, ALCANCES_ARMA_FOGO, PADROES_RECUO, ehChaveVeiculo } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { diasSemana, climas } from "./calendario.js?v=20270101-concentracao1";
import { PADROES_DE_VIDA } from "../mestre/mestre-config.js?v=20270101-concentracao1";
import { CATEGORIAS_ABAS, categoriaDaAba, CHAVE_SPLIT_ATIVO, CHAVE_ABA_POR_CATEGORIA } from "./constantes-ficha.js?v=20270101-concentracao1";
import { el, toast, atualizarIcones } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { modificadoresAtuais, mostrarDetalheSecundario } from "./tela-geral.js?v=20270101-concentracao1";
import { rolarComPossibilidadeDeOcasionais } from "../pericias/ocasiao-especial.js?v=20270101-concentracao1";



// =====================================================================
// MONTAGEM ESTÁTICA (uma vez, no load)
// =====================================================================

// =====================================================================
// NAVEGAÇÃO EM 2 CAMADAS (categoria → sub-aba) + MODO TELA DIVIDIDA
// =====================================================================
// Cada metade da tela ("principal", sempre visível, e "secundaria", só
// quando a Tela Dividida está ligada) tem seu próprio bloco de
// categoria+sub-abas (#nav-principal / #nav-secundaria), mas todos os
// <section class="tab-panel"> continuam existindo em UMA ÚNICA cópia no
// DOM (não são duplicados) — abrirAba() apenas MOVE o node do painel
// pro container do slot que pediu (appendChild), o que implica que a
// MESMA aba nunca pode estar aberta nos dois slots ao mesmo tempo (ver
// abaIndisponivelNoOutroSlot). A escolha (categoria/aba ativa em cada
// slot, e se o split está ligado) é salva por aparelho (localStorage),
// igual já era com o sistema antigo de fixar/arrastar abas.

function lerLS(chave) {
    try { return localStorage.getItem(chave); } catch { return null; }
}
function escreverLS(chave, valor) {
    try { localStorage.setItem(chave, valor); } catch { /* localStorage indisponível (modo privado etc.) */ }
}
function lerAbaPorCategoriaSalva() {
    try {
        const bruto = JSON.parse(lerLS(CHAVE_ABA_POR_CATEGORIA) || "{}");
        return {
            principal: bruto.principal || {},
            secundario: bruto.secundario || {}
        };
    } catch { return { principal: {}, secundario: {} }; }
}
let _abaPorCategoriaCache = lerAbaPorCategoriaSalva();
function lembrarAbaDaCategoria(slot, categoria, dataTab) {
    _abaPorCategoriaCache[slot][categoria] = dataTab;
    escreverLS(CHAVE_ABA_POR_CATEGORIA, JSON.stringify(_abaPorCategoriaCache));
}

// Estado de qual aba está ativa em cada slot agora mesmo (fonte da
// verdade em memória — o DOM/localStorage só refletem isso).
const estadoSlots = { principal: null, secundario: null };

function navDoSlot(slot) {
    return slot === "secundario"
        ? { nav: el.navSecundaria, categorias: el.categoriasNavSecundaria, tabs: el.tabsNavSecundaria, painelContainer: el.tabPanelsSecundario }
        : { nav: el.navPrincipal, categorias: el.categoriasNavPrincipal, tabs: el.tabsNavPrincipal, painelContainer: el.tabPanelsPrincipal };
}
function outroSlot(slot) { return slot === "principal" ? "secundario" : "principal"; }

// Abre `dataTab` no `slot` pedido: move o <section class="tab-panel">
// certo pro container daquele slot, marca a categoria/sub-aba certas
// como .active nos botões daquele slot, e lembra a escolha. Recusa se
// a aba já estiver aberta no OUTRO slot (não dá pra abrir a mesma aba
// duas vezes — é o mesmo elemento do DOM).
export function abrirAba(dataTab, slot = "principal") {
    if (slot === "secundario" && !splitAtivo) return; // slot secundário só existe com split ligado
    if (estadoSlots[outroSlot(slot)] === dataTab) {
        toast("Essa aba já está aberta na outra metade da tela.", "erro");
        return;
    }
    const painel = document.querySelector(`.tab-panel[data-tab="${dataTab}"]`);
    if (!painel) return;
    const { tabs, categorias, painelContainer } = navDoSlot(slot);
    const categoria = categoriaDaAba(dataTab);

    // Painel: tira o .active de qualquer painel que estivesse ativo
    // NESTE slot (pode ser um painel diferente, já que só um fica
    // visível por slot de cada vez) e move o novo pra dentro do container.
    if (painelContainer) {
        [...painelContainer.children].forEach(p => p.classList.remove("active"));
        painelContainer.appendChild(painel);
    }
    painel.classList.add("active");

    // Botões de sub-aba e categoria, só dentro do bloco de nav deste slot.
    if (tabs) {
        tabs.querySelectorAll(".tab-btn").forEach(b => b.classList.toggle("active", b.dataset.tab === dataTab));
    }
    if (categorias) {
        categorias.querySelectorAll(".categoria-btn").forEach(b => b.classList.toggle("active", b.dataset.categoria === categoria));
    }
    if (tabs) {
        tabs.querySelectorAll(".tab-btn[data-categoria]").forEach(b => {
            b.classList.toggle("categoria-oculta", b.dataset.categoria !== categoria);
        });
    }

    estadoSlots[slot] = dataTab;
    lembrarAbaDaCategoria(slot, categoria, dataTab);
    atualizarBotoesIndisponiveis();
}

// Marca (visualmente, com opacidade reduzida e sem clique) a sub-aba
// que está aberta num slot dentro do bloco de nav do OUTRO slot — só
// importa enquanto o split está ligado.
function atualizarBotoesIndisponiveis() {
    ["principal", "secundario"].forEach(slot => {
        const { tabs } = navDoSlot(slot);
        if (!tabs) return;
        const abaDoOutro = estadoSlots[outroSlot(slot)];
        tabs.querySelectorAll(".tab-btn").forEach(b => {
            b.classList.toggle("indisponivel-na-outra-metade", splitAtivo && b.dataset.tab === abaDoOutro);
        });
    });
}

// Abre, dentro de um slot, a categoria pedida — e junto a última aba
// lembrada daquela categoria naquele slot (ou a primeira da lista, se
// nunca foi aberta antes, ou se a lembrada não existe mais).
function abrirCategoria(categoriaChave, slot = "principal") {
    const cat = CATEGORIAS_ABAS.find(c => c.chave === categoriaChave);
    if (!cat) return;
    const lembrada = _abaPorCategoriaCache[slot] && _abaPorCategoriaCache[slot][categoriaChave];
    const dataTab = (lembrada && cat.abas.includes(lembrada)) ? lembrada : cat.abas[0];
    abrirAba(dataTab, slot);
}

let splitAtivo = false;

function alternarTelaDividida(ligar) {
    splitAtivo = ligar;
    escreverLS(CHAVE_SPLIT_ATIVO, ligar ? "1" : "0");
    if (el.paineisArea) el.paineisArea.classList.toggle("split-ativo", ligar);
    if (el.slotSecundario) el.slotSecundario.hidden = !ligar;
    if (el.btnTelaDividida) {
        el.btnTelaDividida.classList.toggle("ativo", ligar);
        el.btnTelaDividida.innerHTML = ligar
            ? '<i data-lucide="rows-2"></i> Desligar tela dividida'
            : '<i data-lucide="rows-2"></i> Tela dividida';
        atualizarIcones();
    }
    if (ligar && !estadoSlots.secundario) {
        // Primeira vez ligando: abre uma categoria/aba diferente da que
        // já está no slot principal, senão a checagem de "já aberta no
        // outro slot" bloquearia a abertura inicial.
        const categoriaPrincipal = categoriaDaAba(estadoSlots.principal);
        const categoriaAlternativa = CATEGORIAS_ABAS.find(c => c.chave !== categoriaPrincipal) || CATEGORIAS_ABAS[0];
        abrirCategoria(categoriaAlternativa.chave, "secundario");
    }
    if (!ligar) {
        // Devolve o painel que estava ativo no secundário pro container
        // principal (sem marcar .active — ele já não é mais o painel em
        // foco de ninguém) e limpa o estado do slot, senão ele continua
        // "reservado" (bloqueando reabrir aquela aba em qualquer lugar)
        // mesmo com a Tela Dividida desligada.
        if (estadoSlots.secundario) {
            const painel = document.querySelector(`.tab-panel[data-tab="${estadoSlots.secundario}"]`);
            if (painel && el.tabPanelsPrincipal) {
                painel.classList.remove("active");
                el.tabPanelsPrincipal.appendChild(painel);
            }
        }
        estadoSlots.secundario = null;
        atualizarBotoesIndisponiveis();
    }
    aplicarVisibilidadeAbasNpc();
}

export function montarNavegacaoAbas() {
    if (!el.navPrincipal) return;

    ["principal", "secundario"].forEach(slot => {
        const { nav, categorias, tabs } = navDoSlot(slot);
        if (!categorias || !tabs) return;
        categorias.querySelectorAll(".categoria-btn").forEach(btn => {
            btn.addEventListener("click", () => abrirCategoria(btn.dataset.categoria, slot));
        });
        tabs.querySelectorAll(".tab-btn[data-tab]").forEach(btn => {
            btn.addEventListener("click", () => abrirAba(btn.dataset.tab, slot));
        });
    });

    if (el.btnTelaDividida) {
        el.btnTelaDividida.addEventListener("click", () => alternarTelaDividida(!splitAtivo));
    }

    // Estado inicial: abre a categoria/aba já marcada como .active no
    // HTML (perfil, no slot principal) e restaura o modo split salvo.
    abrirAba("perfil", "principal");
    if (lerLS(CHAVE_SPLIT_ATIVO) === "1") alternarTelaDividida(true);
}

// NPCs mostram as mesmas 15 abas que uma ficha de jogador enquanto o
// Mestre estiver "atuando como" ele — nenhuma some. (Antes finanças,
// treinamento/estudo, dark net, veículos e saúde ficavam ocultas; a
// lista abaixo continua existindo, vazia, só pra não precisar reescrever
// aplicarVisibilidadeAbasNpc() caso alguma aba precise voltar a ficar
// oculta no futuro.)
const ABAS_OCULTAS_NPC = [];
export function aplicarVisibilidadeAbasNpc() {
    if (!el.navPrincipal) return;
    ["principal", "secundario"].forEach(slot => {
        const { tabs } = navDoSlot(slot);
        if (!tabs) return;
        const abaAtivaOculta = estado.modoNpc && ABAS_OCULTAS_NPC.includes(estadoSlots[slot]);
        ABAS_OCULTAS_NPC.forEach(tab => {
            const btn = tabs.querySelector(`.tab-btn[data-tab="${tab}"]`);
            if (btn) btn.classList.toggle("npc-oculta", estado.modoNpc);
        });
        if (abaAtivaOculta && (slot === "principal" || splitAtivo)) {
            abrirAba("pericias", slot);
        }
    });
}

export function montarGridsEstaticas() {
    // ---- Atributos primários ----
    el.gridAtributosPrimarios.innerHTML = "";
    ATRIBUTOS_PRIMARIOS.forEach(attr => {
        const card = document.createElement("div");
        card.className = "attr-card";
        card.dataset.attr = attr.key;
        card.innerHTML = `
            <label for="attr-${attr.key}">${attr.label}</label>
            <div class="attr-acoes">
                <button type="button" class="btn-rolar btn-blue" data-rolar-attr="${attr.key}" title="Rolar d20 + ${attr.label}">🎲</button>
                <input type="number" id="attr-${attr.key}" min="0" max="7" data-attr-primario="${attr.key}">
            </div>
        `;
        card.querySelector(`[data-rolar-attr="${attr.key}"]`).addEventListener("click", async () => {
            if (!estado.fichaAtual) { toast("Nenhuma ficha carregada ainda.", "erro"); return; }
            // Faltava isto: diferente do secundário (Velocidade etc., logo
            // abaixo) e da perícia (calcularTotalPericia), a rolagem de
            // atributo primário usava só o valor cru da ficha — nenhum
            // modificador "geral" (droga ativa, abstinência, vantagem
            // "atributo:X" ou "rolagem de X" etc.) nunca entrava aqui, só
            // os Ocasionais que o próprio jogador liga na hora (modal logo
            // abaixo, ver rolarComPossibilidadeDeOcasionais). Agora soma os
            // dois — vale pra Constituição também (a exceção dela é só
            // PV/Energia e o teste de Sangramento, ver atributoPrimarioEfetivo
            // em regras.js). atributoParaRolagemPropria já inclui tanto
            // "atributo:X" quanto "rolagem:X" (ver regras.js) — só essa
            // rolagem soma os dois; o resto do sistema (escala, carga,
            // secundários, defesa) usa só atributoPrimarioEfetivo.
            const totalAttr = atributoParaRolagemPropria(estado.fichaAtual.dados, attr.key, modificadoresAtuais());
            await rolarComPossibilidadeDeOcasionais(attr.label, `atributo:${attr.key}`, totalAttr);
        });
        el.gridAtributosPrimarios.appendChild(card);
    });

    // ---- Recursos vitais (PV, Energia...) ----
    el.gridRecursos.innerHTML = "";
    RECURSOS.forEach(rec => {
        const card = document.createElement("div");
        card.className = "attr-card recurso";
        card.dataset.recurso = rec.key;
        card.innerHTML = `
            <label>${rec.label}</label>
            <div class="attr-valor-wrap">
                <input type="number" data-recurso-atual="${rec.key}">
                <span class="max-label">/ <span data-recurso-max="${rec.key}">0</span><input type="number" data-recurso-max-input="${rec.key}" style="display:none;" title="Godmode: sobrescreve o máximo calculado"></span>
            </div>
        `;
        el.gridRecursos.appendChild(card);
    });

    // ---- Atributos secundários (calculados) ----
    el.gridAtributosSecundarios.innerHTML = "";
    ATRIBUTOS_SECUNDARIOS.forEach(attr => {
        const card = document.createElement("div");
        card.className = "attr-card calculado";
        card.dataset.attrSecundario = attr.key;
        card.title = "Clique no valor pra ver o detalhamento";
        card.innerHTML = `
            <label>${attr.label}</label>
            <div class="attr-acoes">
                <button type="button" class="btn-rolar btn-blue" data-rolar-secundario="${attr.key}" title="Rolar d20 + ${attr.label}">🎲</button>
                <span class="attr-valor" data-attr-secundario-valor="${attr.key}">0</span>
            </div>
        `;
        card.querySelector(".attr-valor").addEventListener("click", (e) => { e.stopPropagation(); mostrarDetalheSecundario(attr.key); });
        card.querySelector(`[data-rolar-secundario="${attr.key}"]`).addEventListener("click", async (e) => {
            e.stopPropagation();
            const total = window._ultimosDerivados ? Math.round(window._ultimosDerivados.secundarios[attr.key].total) : 0;
            await rolarComPossibilidadeDeOcasionais(attr.label, `secundario:${attr.key}`, total);
        });
        el.gridAtributosSecundarios.appendChild(card);
    });
}

export function montarSelectsFixos() {
    // ---- Padrão de vida (Perfil) ----
    el.fPadraoVida.innerHTML = '<option value="">-- escolha --</option>';
    PADROES_DE_VIDA.forEach(p => {
        const opt = document.createElement("option");
        opt.value = p.key;
        opt.innerText = `${p.label} (CN$ ${p.custoSemanal}/semana)`;
        el.fPadraoVida.appendChild(opt);
    });

    // ---- Categoria de perícia (modal) ----
    el.modalCategoriaPericia.innerHTML = '<option value="">-- escolha a categoria --</option>';
    CATEGORIAS_PERICIA.forEach(c => {
        const opt = document.createElement("option");
        opt.value = c.key;
        opt.innerText = c.label;
        el.modalCategoriaPericia.appendChild(opt);
    });

    // ---- Tags de item (modal) ----
    // "chave" (ver plano-veiculos.txt, adendo "chave") fica sempre na
    // lista — precisa continuar aqui pra uma chave já existente
    // conseguir mostrar/editar sua própria tag corretamente — mas o
    // option some na hora de CRIAR um item novo (ver prepararModalItem
    // abaixo), porque esse item só faz sentido com um veiculoId
    // apontando pra um veículo existente, e o modal genérico não tem
    // campo pra isso. Chave de verdade nasce em salvarVeiculoDoModal
    // (ao criar o veículo) ou em reporChaveVeiculo (Mestre repondo uma
    // perdida).
    el.modalTag.innerHTML = '<option value="">-- escolha a tag --</option>';
    TAGS_ITEM.forEach(t => {
        const opt = document.createElement("option");
        opt.value = t.key;
        opt.innerText = t.label;
        if (ehChaveVeiculo(t.key)) opt.dataset.chaveVeiculo = "1";
        el.modalTag.appendChild(opt);
    });

    // ---- Local protegido (modal — só pra itens de Proteção) ----
    el.modalLocalProtegido.innerHTML = '<option value="">-- escolha o que este item protege --</option>';
    LOCAIS_PROTECAO.forEach(l => {
        const opt = document.createElement("option");
        opt.value = l.key;
        opt.innerText = l.label;
        el.modalLocalProtegido.appendChild(opt);
    });

    // ---- Nível de tag (modal) ----
    el.modalNivelTag.innerHTML = "";
    NIVEIS_ARMA.forEach(n => {
        const opt = document.createElement("option");
        opt.value = n;
        opt.innerText = `Nível ${n}`;
        el.modalNivelTag.appendChild(opt);
    });

    // ---- Tipo de dano (modal) ----
    el.modalArmaTipoDano.innerHTML = "";
    TIPOS_DANO.forEach(t => {
        const opt = document.createElement("option");
        opt.value = t.key;
        opt.innerText = t.label;
        el.modalArmaTipoDano.appendChild(opt);
    });

    // ---- Tipo de dano EXTRA (modal — arma branca com dois tipos de
    // dano, ex.: machadinha corte+perfurante): "Nenhum" some o campo de
    // escolha na hora de atacar (ver abrirModalSelecionarAlvo).
    el.modalArmaTipoDanoExtra.innerHTML = '<option value="">-- nenhum --</option>';
    TIPOS_DANO.forEach(t => {
        const opt = document.createElement("option");
        opt.value = t.key;
        opt.innerText = t.label;
        el.modalArmaTipoDanoExtra.appendChild(opt);
    });

    // ---- Escala de arma (modal) ----
    el.modalArmaEscala.innerHTML = '<option value="">-- não se aplica --</option>';
    ESCALAS_ARMA.forEach(e => {
        const opt = document.createElement("option");
        opt.value = e.key;
        opt.innerText = e.label;
        el.modalArmaEscala.appendChild(opt);
    });

    // ---- Alcance de arma de fogo (modal) ----
    el.modalArmaAlcance.innerHTML = "";
    ALCANCES_ARMA_FOGO.forEach(a => {
        const opt = document.createElement("option");
        opt.value = a.key;
        opt.innerText = a.label;
        el.modalArmaAlcance.appendChild(opt);
    });

    // ---- Recuo de arma de fogo (modal) ----
    el.modalArmaRecuo.innerHTML = "";
    PADROES_RECUO.forEach(p => {
        const opt = document.createElement("option");
        opt.value = p.key;
        opt.innerText = p.label;
        el.modalArmaRecuo.appendChild(opt);
    });

    // ---- Clima (calendário, edição do Mestre) ----
    el.calEditClima.innerHTML = "";
    climas().forEach(c => {
        const opt = document.createElement("option");
        opt.value = c;
        opt.innerText = c;
        el.calEditClima.appendChild(opt);
    });

    // ---- Dia da semana (calendário, edição do Mestre) ----
    el.calEditDiaSemana.innerHTML = "";
    diasSemana().forEach(d => {
        const opt = document.createElement("option");
        opt.value = d;
        opt.innerText = d;
        el.calEditDiaSemana.appendChild(opt);
    });
}
