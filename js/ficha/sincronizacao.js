// CHUVA DE NEON — sincronizacao (recortado do antigo ficha.js)
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, onValue, off } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { caminhoMesa } from "../base/mesa.js?v=20270101-concentracao1";
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { configurarSaude } from "../saude/aba-saude.js?v=20270101-concentracao1";
import { normalizarFicha, normalizarNpcComoFicha } from "./normalizacao-ficha.js?v=20270101-concentracao1";
import { ouvirNpcs } from "../mestre/banco-npcs.js?v=20270101-concentracao1";
import { dispararFlashbang, ouvirFlashbang } from "../mestre/passar-dia.js?v=20270101-concentracao1";
import { el, toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { aplicarVisibilidadeAbasNpc } from "./navegacao-abas.js?v=20270101-concentracao1";
import { renderizarTudo } from "./tela-geral.js?v=20270101-concentracao1";
import { configurarXpHistorico } from "../saude/feridas-tratamento.js?v=20270101-concentracao1";
import { avaliarAvisoCustoVida } from "./topo-avisos.js?v=20270101-concentracao1";
import { verificarCriacaoPendente, renderEtapaCriacao } from "./assistente-criacao.js?v=20270101-concentracao1";
import { verificarLevelUpPendente } from "./assistente-levelup.js?v=20270101-concentracao1";


// Roda uma função de setup isoladamente: se ela lançar erro (síncrono ou
// numa Promise), registra no console e segue pro próximo passo, em vez de
// travar o resto da inicialização da página.
export function tentarOuAvisar(nome, fn) {
    try {
        const resultado = fn();
        if (resultado && typeof resultado.catch === "function") {
            resultado.catch(e => console.error(`Falha ao configurar "${nome}":`, e));
        }
    } catch (e) {
        console.error(`Falha ao configurar "${nome}":`, e);
    }
}

export function renderTudoVazio() {
    el.nomeFichaAtiva.innerText = "Selecione uma ficha";
}

// ---------------------------------------------------------------------
// Lista de fichas pro Mestre escolher
// ---------------------------------------------------------------------
export function ouvirListaDeFichas() {
    onValue(ref(db, caminhoMesa("fichas")), (snapshot) => {
        const valorAntigo = el.selectFicha.value;
        el.selectFicha.innerHTML = '<option value="">-- Escolha uma ficha da rede --</option>';
        if (snapshot.exists()) {
            const todas = snapshot.val();
            Object.keys(todas).forEach(id => {
                const nomeExibicao = (todas[id].config && todas[id].config.nomeExibicao) || id;
                const opt = document.createElement("option");
                opt.value = id;
                opt.innerText = nomeExibicao;
                el.selectFicha.appendChild(opt);
            });
            if (valorAntigo && todas[valorAntigo]) {
                el.selectFicha.value = valorAntigo;
            }
        }
    });
}

// Lista de NPCs "modo detalhado" pro Mestre escolher em "Atuar como NPC".
// NPCs do gerador rápido não entram aqui — eles não têm atributos
// primários estruturados o bastante pra virar uma Ficha completa.
export function ouvirListaDeNpcsParaAtuar() {
    if (!el.selectNpcAtuar) {
        console.warn('[Chuva de Neon] #select-npc-atuar não existe no HTML — o ficha.html em uso está desatualizado (não tem o seletor "Atuar como NPC").');
        return;
    }
    ouvirNpcs((lista) => {
        const valorAntigo = el.selectNpcAtuar.value;
        el.selectNpcAtuar.innerHTML = '<option value="">-- Ou atue como um NPC --</option>';
        const detalhados = (lista || []).filter(n => n.modoDetalhado);
        detalhados.forEach(n => {
            const opt = document.createElement("option");
            opt.value = n.id;
            opt.innerText = n.nome || n.id;
            el.selectNpcAtuar.appendChild(opt);
        });
        // Diagnóstico: se existem NPCs mas nenhum é "mini-ficha" (modoDetalhado),
        // deixa isso visível em vez de uma caixa silenciosamente vazia — é a causa
        // mais comum de "não aparece nada nessa caixa".
        if (lista && lista.length && !detalhados.length) {
            const optAviso = document.createElement("option");
            optAviso.value = ""; optAviso.disabled = true;
            optAviso.innerText = `(${lista.length} NPC(s) existem, mas nenhum é mini-ficha completa)`;
            el.selectNpcAtuar.appendChild(optAviso);
        }
        if (valorAntigo && (lista || []).some(n => n.id === valorAntigo)) {
            el.selectNpcAtuar.value = valorAntigo;
        }
    });
}

// Prefixo do caminho no Firebase pra ficha ativa: `fichas/{id}` no modo
// normal, `npcs/{id}` quando o Mestre está "atuando como" um NPC. Toda
// escrita da tela da Ficha passa por aqui, pra funcionar sem duplicar
// lógica pros dois casos.
export function caminhoBase() {
    return caminhoMesa(estado.modoNpc ? `npcs/${estado.npcAtualId}` : `fichas/${estado.fichaAtualId}`);
}

// Id do registro ativo, seja ficha de jogador ou NPC (modo "atuar
// como"). Usado nos vários guards genéricos "!estado.fichaAtualId" que na
// verdade só querem checar "há uma ficha carregada pra editar" — sem
// isso, esses guards ficavam presos ao id da última ficha de JOGADOR
// escolhida (ou vazio, se o Mestre nunca escolheu nenhuma) e bloqueavam
// edições enquanto o Mestre estivesse atuando só como NPC.
export function idAtivo() {
    return estado.modoNpc ? estado.npcAtualId : estado.fichaAtualId;
}

// A lista de perícias do NPC mora em `periciasNpc` (nó também usado pelo
// mini-editor de NPC do Mestre), não em `pericias` como na ficha de
// jogador — todo o resto dos nós (inventario, categoriasInventario,
// vantagens, etc.) tem o mesmo nome nos dois lados.
export function caminhoLista(lista) {
    return (estado.modoNpc && lista === "pericias") ? "periciasNpc" : lista;
}

// ---------------------------------------------------------------------
// Sincronização em tempo real com a ficha ativa
// ---------------------------------------------------------------------
export function ativarSincronizacao() {
    if (estado.listenerAtivo) {
        off(ref(db, caminhoMesa(`${estado.listenerAtivoTipo}/${estado.listenerAtivo}`)));
    }
    if (estado.modoNpc) {
        if (!estado.npcAtualId) return;
        estado.listenerAtivo = estado.npcAtualId;
        estado.listenerAtivoTipo = "npcs";
    } else {
        if (!estado.fichaAtualId) return;
        estado.listenerAtivo = estado.fichaAtualId;
        estado.listenerAtivoTipo = "fichas";
    }

    onValue(ref(db, caminhoBase()), (snapshot) => {
        if (estado._pausarListener > 0) return; // operação composta em andamento, ignorar
        el.carregando.style.display = "none";
        el.app.style.display = "flex";

        if (!snapshot.exists()) {
            toast(estado.modoNpc ? "Esse NPC não existe mais na rede." : "Essa ficha não existe mais na rede.", "erro");
            return;
        }

        if (estado.modoNpc) {
            estado.npcRawAtual = snapshot.val();
            estado.fichaAtual = normalizarNpcComoFicha(estado.npcAtualId, estado.npcRawAtual);
        } else {
            estado.fichaAtual = normalizarFicha(snapshot.val());
        }
        el.nomeFichaAtiva.innerText = ((estado.fichaAtual.config.nomeExibicao || estado.fichaAtualId).toUpperCase()) + (estado.modoNpc ? " (NPC)" : "");

        dispararEfeitoDanoSeCaiu();

        aplicarVisibilidadeAbasNpc();
        configurarSaude();
        configurarXpHistorico();

        verificarCriacaoPendente();
        verificarLevelUpPendente();
        avaliarAvisoCustoVida();

        renderizarTudo();

        // Se o wizard de criação estiver aberto (ex: jogador foi pra aba
        // "Vantagens / Desvantagens" cadastrar uma desvantagem, como o
        // hint da Etapa 5 sugere, e voltou), reconstrói a etapa atual pra
        // refletir o novo total de pontos bônus. Sem isso, o wizard ficava
        // "congelado" com o valor de antes até o jogador navegar manualmente
        // entre as etapas — e, pior, os botões +/- desse congelamento
        // mexiam numa cópia antiga de estado.fichaAtual.criacao que não ia mais
        // pro Firebase quando salva (a causa raiz do dessincronismo).
        if (el.modalCriacao && el.modalCriacao.classList.contains("active")) {
            renderEtapaCriacao();
        }

        marcarSincronizado();
    }, (error) => {
        console.error(error);
        el.syncIndicator.classList.add("offline");
        toast("Falha ao sincronizar com a rede.", "erro");
    });
}

function marcarSincronizado() {
    el.syncIndicator.classList.remove("offline");
    el.saveStatus.innerText = "sincronizado em tempo real";
}

// Compara o PV atual desta sincronização com o da anterior (mesma
// ficha/NPC) e, se caiu, dispara o efeito de tela de "acabou de levar
// dano" (flash vermelho + tremor — ver dispararEfeitoDano). Reseta a
// comparação sempre que troca de ficha/NPC (Mestre atuando por
// outro personagem, por exemplo) pra não disparar o efeito à toa na
// primeira carga.
function dispararEfeitoDanoSeCaiu() {
    const idAtual = estado.modoNpc ? estado.npcAtualId : estado.fichaAtualId;
    if (idAtual !== estado.idUltimaSyncEfeitoDano) {
        estado.idUltimaSyncEfeitoDano = idAtual;
        estado.pvAtualUltimaSync = Number(estado.fichaAtual?.dados?.pvAtual);
        return;
    }
    const pvNovo = Number(estado.fichaAtual?.dados?.pvAtual);
    if (Number.isFinite(estado.pvAtualUltimaSync) && Number.isFinite(pvNovo) && pvNovo < estado.pvAtualUltimaSync) {
        dispararEfeitoDano();
    }
    estado.pvAtualUltimaSync = pvNovo;
}

// Efeito de tela rápido (flash vermelho + tremor) quando o personagem
// leva dano — além do texto que já aparece no Log de Dados/toast.
function dispararEfeitoDano() {
    if (el.efeitoDanoOverlay) {
        el.efeitoDanoOverlay.classList.remove("efeito-dano-ativo");
        void el.efeitoDanoOverlay.offsetWidth; // força reflow pra poder re-disparar a animação em dano seguido
        el.efeitoDanoOverlay.classList.add("efeito-dano-ativo");
    }
    if (el.app) {
        el.app.classList.remove("efeito-dano-tremor");
        void el.app.offsetWidth;
        el.app.classList.add("efeito-dano-tremor");
        setTimeout(() => el.app.classList.remove("efeito-dano-tremor"), 420);
    }
}

// Pausa o listener do onValue durante uma sequência de múltiplos updates
// pro Firebase, evitando que cada update intermediário dispare uma
// re-renderização com estado parcial. Sempre usar em par com retornarSync().
export function pausarSync() { estado._pausarListener++; }
export function retornarSync() { if (estado._pausarListener > 0) estado._pausarListener--; }

// ---------------------------------------------------------------------
// Flashbang: botão do Mestre (canto superior, ao lado de Gerenciador de
// Combate/Cenário) dispara dispararFlashbang() — só grava um timestamp
// no Firebase (mestre.js). Todo mundo logado nessa mesa, jogador ou
// Mestre, está ouvindo esse mesmo valor via ouvirFlashbang() e roda a
// sequência visual sozinho, ao mesmo tempo (cada cliente só depende do
// próprio relógio, não de um "aviso" central): mensagem "FLASHBANG" por
// meio segundo, tela toda branca por 3 segundos, some sozinho. Não tem
// jeito de fechar antes — é pra simular o efeito de verdade.
export function configurarFlashbang() {
    if (el.btnFlashbang) {
        el.btnFlashbang.addEventListener("click", async () => {
            el.btnFlashbang.disabled = true;
            try {
                await dispararFlashbang();
            } catch (err) {
                console.error(err);
                toast("Falha ao disparar o flashbang.", "erro");
            } finally {
                el.btnFlashbang.disabled = false;
            }
        });
    }
    if (!el.flashbangOverlay || !el.flashbangMensagem) return;
    // onValue chama o callback IMEDIATAMENTE com o valor já gravado ao
    // assinar (comportamento do Firebase) — sem essa trava, todo mundo
    // que abrisse/desse reload na ficha veria o flashbang de novo, com
    // o timestamp antigo do último disparo. Só depois da primeira
    // chamada (que só registra, não dispara) é que um timestamp NOVO
    // realmente aciona o efeito.
    let primeiraChamada = true;
    let ultimoTimestampVisto = 0;
    ouvirFlashbang((timestamp) => {
        if (primeiraChamada) {
            primeiraChamada = false;
            ultimoTimestampVisto = timestamp;
            return;
        }
        if (!timestamp || timestamp === ultimoTimestampVisto) return;
        ultimoTimestampVisto = timestamp;

        el.flashbangMensagem.style.display = "flex";
        el.flashbangOverlay.classList.remove("flashbang-tela-branca");
        el.flashbangOverlay.style.display = "flex";
        setTimeout(() => {
            el.flashbangMensagem.style.display = "none";
            el.flashbangOverlay.classList.add("flashbang-tela-branca");
        }, 500);
        setTimeout(() => {
            el.flashbangOverlay.style.display = "none";
            el.flashbangOverlay.classList.remove("flashbang-tela-branca");
        }, 500 + 3000);
    });
}
