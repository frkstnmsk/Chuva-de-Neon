// CHUVA DE NEON — topo-avisos (recortado do antigo ficha.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { montarPainelAcoesPendentes } from "../mestre/acoes-pendentes.js?v=20270101-concentracao1";
import { todosOsSaldos } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { custoSemanalTotal } from "../mestre/mestre-config.js?v=20270101-concentracao1";
import { el } from "../base/elementos-tela.js?v=20270101-concentracao1";


// montarPainelIniciativaJogador foi movida pra abas/combate.js no
// Passo 23 do plano de modularização. Ver docs/estado-compartilhado.md
// e plano-modularizacao-ficha-js.txt.

// =====================================================================
// SISTEMA DE APROVAÇÃO DO MESTRE (fila de Ações Pendentes)
// =====================================================================

// configurarAcoesPendentes e montarPainelAcoesPendentes foram
// movidas pra mestre/acoes-pendentes.js no Passo 26 do plano de
// modularização de ficha.js — ver import no topo deste arquivo.

// Acha, na fila de pendentes de custo de vida (`avisoCustoVida/pendentes`
// no Firebase), o mais antigo que ESTA ficha ainda não pagou. Um
// Timeskip que atravessa vários Domingos de uma vez gera vários
// pendentes; cada ficha paga um de cada vez, do mais antigo pro mais
// novo — nunca vê mais de um aviso simultâneo.
function proximoPendenteCustoVida() {
    if (!estado.fichaAtual) return null;
    const pagos = (estado.fichaAtual.dados && estado.fichaAtual.dados.custoVidaPagos) || {};
    const pendentesOrdenados = Object.entries(estado.ultimoAvisoCustoVida || {})
        .sort((a, b) => a[1] - b[1]) // mais antigo (Domingo mais atrás) primeiro
        // ficha nova não paga semanas anteriores à criação dela
        .filter(([id, domingo]) => !pagos[id] && domingo >= (Number(estado.fichaAtual.config?.criadoEm) || 0));
    if (!pendentesOrdenados.length) return null;
    const [id] = pendentesOrdenados[0];
    return { id, restantes: pendentesOrdenados.length };
}

export function avaliarAvisoCustoVida() {
    if (estado.isMestre || !estado.fichaAtual) return;
    const pendente = proximoPendenteCustoVida();
    if (!pendente) {
        if (el.modalCustoVida.classList.contains("active")) el.modalCustoVida.classList.remove("active");
        return;
    }
    // Já está mostrando esse mesmo pendente? Não reabre/repisca à toa.
    if (el.modalCustoVida.classList.contains("active") && el.modalCustoVida.dataset.pendenteId === pendente.id) return;
    abrirModalCustoVida(pendente);
}

function abrirModalCustoVida(pendente) {
    const total = custoSemanalTotal(estado.fichaAtual);
    const notaFila = pendente.restantes > 1 ? ` (${pendente.restantes} pagamentos semanais pendentes — este é o mais antigo)` : "";
    el.custoVidaResumo.innerText = (estado.fichaAtual.dados.padraoDeVida
        ? `Gasto semanal total: CN$ ${total}.`
        : `Defina um padrão de vida no Perfil antes de pagar (gasto atual considera só extras: CN$ ${total}).`) + notaFila;

    const saldos = todosOsSaldos(estado.fichaAtual);
    el.custoVidaOrigem.innerHTML = "";
    saldos.forEach((s) => {
        const opt = document.createElement("option");
        opt.value = s.id;
        opt.innerText = s.nome;
        el.custoVidaOrigem.appendChild(opt);
    });

    el.modalCustoVida.dataset.pendenteId = pendente.id;
    el.modalCustoVida.classList.add("active");
}

// configurarAvisoTorniquete foi movido pra abas/combate.js no
// Passo 22 do plano de modularização. Ver docs/estado-compartilhado.md
// e plano-modularizacao-ficha-js.txt.

// =====================================================================
// PAINEL DO MESTRE
// =====================================================================

// configurarPainelMestre foi movida pra mestre/painel-mestre.js no
// Passo 27 do plano de modularização de ficha.js — ver import no
// topo deste arquivo.

// A topbar agora é fixa no topo (pra barra de vida/energia ficar sempre
// visível), mas sua altura varia (quebra linha em telas menores, muda
// conforme itens equipados etc.). Essa função mede a altura real e guarda
// numa CSS var (--topbar-h) que o resto do CSS usa pra empurrar o
// conteúdo abaixo dela e posicionar o painel de info do topo. Roda no
// carregamento, no resize da janela e sempre que a topbar mudar de
// tamanho sozinha (ResizeObserver cobre a quebra de linha dos itens
// equipados sem precisar recalcular manualmente em cada render).
function ajustarEspacoTopbar() {
    if (!el.topbar) return;
    const altura = el.topbar.offsetHeight;
    if (altura > 0) {
        document.documentElement.style.setProperty("--topbar-h", altura + "px");
    }
}

// Botão de menu (☰) na topbar fixa: abre uma janela deslizante encostada
// no topo direito com tudo que não precisa ficar sempre visível — cargo,
// mesa, godmode, seletor de ficha/NPC do Mestre, indicador de sincronia
// e os botões de Painel do Mestre / Gerenciador de Combate. Mesmo padrão
// de "clicar fora fecha" da gaveta de Ações Pendentes.
export function configurarPainelInfoTopo() {
    if (!el.btnAbrirInfoTopo || !el.painelInfoTopo) return;

    const abrir = () => el.painelInfoTopo.classList.add("aberto");
    const fechar = () => el.painelInfoTopo.classList.remove("aberto");

    el.btnAbrirInfoTopo.addEventListener("click", (e) => {
        e.stopPropagation();
        if (el.painelInfoTopo.classList.contains("aberto")) fechar(); else abrir();
    });

    document.addEventListener("click", (e) => {
        if (!el.painelInfoTopo.classList.contains("aberto")) return;
        if (el.painelInfoTopo.contains(e.target) || el.btnAbrirInfoTopo.contains(e.target)) return;
        fechar();
    });

    if (el.topbar && typeof ResizeObserver !== "undefined") {
        new ResizeObserver(() => ajustarEspacoTopbar()).observe(el.topbar);
    }
    window.addEventListener("resize", ajustarEspacoTopbar);
    ajustarEspacoTopbar();
}

// Ícone fixo na lateral esquerda + gaveta flutuante (não é uma tela que
// sobrepõe tudo, como o Painel do Mestre — fica encostada na borda,
// desliza pra dentro/fora, e o resto da tela continua visível e usável
// por trás). Reaproveita montarPainelAcoesPendentes (mesma renderização
// usada na caixa lateral embutida do Gerenciador de Combate).
export function configurarDrawerPendentes() {
    const abrir = () => {
        el.btnPendentesLateral.classList.add("aberto");
        el.drawerPendentes.classList.add("aberto");
        montarPainelAcoesPendentes(el.drawerPendentesCorpo);
    };
    const fechar = () => {
        el.btnPendentesLateral.classList.remove("aberto");
        el.drawerPendentes.classList.remove("aberto");
    };

    el.btnPendentesLateral.addEventListener("click", () => {
        if (el.drawerPendentes.classList.contains("aberto")) fechar(); else abrir();
    });
    el.drawerPendentesFechar.addEventListener("click", fechar);

    // Clicar fora da gaveta (e fora do próprio ícone, que já tem seu
    // próprio handler acima) fecha — sem precisar de um overlay escuro
    // bloqueando o resto da tela.
    document.addEventListener("click", (e) => {
        if (!el.drawerPendentes.classList.contains("aberto")) return;
        // Usa composedPath() em vez de .contains(e.target): ao Confirmar/
        // Rejeitar uma ação, o Firebase re-renderiza a gaveta (recria os
        // cards) ainda durante o bubbling deste mesmo clique — e.target
        // vira um nó órfão, fazendo .contains() achar (errado) que o
        // clique foi "fora" e fechando a gaveta sozinha. composedPath()
        // guarda o caminho de onde o clique realmente aconteceu, no
        // instante em que aconteceu, então continua correto mesmo se o
        // elemento já tiver sido removido do DOM.
        const caminho = e.composedPath();
        if (caminho.includes(el.drawerPendentes) || caminho.includes(el.btnPendentesLateral)) return;
        fechar();
    });
}
