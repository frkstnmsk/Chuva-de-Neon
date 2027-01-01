// CHUVA DE NEON — usar-item (recortado do antigo ficha.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { resolverAtaque } from "./resolver-ataque.js?v=20270101-concentracao1";
import { ehArma, ehExplosivo, ehProdutoQuimico, periciaUsoComoArray } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { consumirContraAtaquePendente } from "../mestre/combate-turnos.js?v=20270101-concentracao1";
import { el, toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { modificadoresAtuais, escapeHtml } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { ehArmaComCarregador, consumirMunicaoSeArmaDeFogo } from "./municao-acessorios.js?v=20270101-concentracao1";
import { ocasionaisDificuldadeAcertarDoGolpe, rolarComPericiaDoItem, abrirModalDeltaOcasionaisDificuldade, rolarUsoItem } from "../pericias/ocasiao-especial.js?v=20270101-concentracao1";
import { abrirModalArmarExplosivo, abrirModalUsarQuimicoArea, abrirModalUsarQuimicoForaCombate } from "./explosivos-quimicos.js?v=20270101-concentracao1";
import { abrirModalCirurgiaImplante } from "../saude/implantes-cirurgia.js?v=20270101-concentracao1";
import { abrirModalSelecionarAlvo } from "../combate/selecao-alvos.js?v=20270101-concentracao1";
import { combateTemParticipantes, pidDaFichaAberta } from "../combate/turnos-travas.js?v=20270101-concentracao1";


// ---------------------------------------------------------------------
// "Arrombar" veículo de cenário (ver plano-cenario.txt, Fase 5): reusa
// o mesmo mecanismo de "Usar item" acima, restrito a itens tag
// "destrave" — sem chave nunca gerada pra esses veículos (ver
// adicionarVeiculoCenario em mestre.js), trancar/destrancar/ligar
// sempre passam por este teste. A resolução de sucesso/falha fica a
// critério do Mestre, olhando o resultado no Log de Dados e alternando
// o cadeado pelo Gerenciador de Cenário (editarVeiculoCenario) — não
// tem dificuldade automática cadastrada por enquanto.
// ---------------------------------------------------------------------
export async function arrombarVeiculoCenario(veiculoNome) {
    if (!estado.fichaAtual || estado.isMestre) return;
    const itensDestrave = Object.entries(estado.fichaAtual.inventario || {})
        .filter(([, it]) => it && it.tag === "destrave")
        .map(([id, it]) => ({ id, ...it }));
    if (!itensDestrave.length) {
        toast("Você precisa de um item Destrave pra arrombar esse veículo.", "erro");
        return;
    }
    if (itensDestrave.length === 1) {
        await executarArrombamentoVeiculo(itensDestrave[0], veiculoNome);
        return;
    }
    abrirModalEscolherItemDestrave(itensDestrave, veiculoNome);
}

async function executarArrombamentoVeiculo(itemDestrave, veiculoNome) {
    const nomePericia = periciaUsoComoArray(itemDestrave.periciaUso)[0];
    if (!nomePericia) { toast("Esse item Destrave não tem perícia vinculada.", "erro"); return; }
    await rolarComPericiaDoItem(itemDestrave, nomePericia, modificadoresAtuais());
    toast(`Tentativa em "${veiculoNome}" registrada no Log de Dados — o Mestre decide o resultado.`);
}

// Escolha de qual item Destrave usar, quando o jogador tem mais de um
// (cada Destrave já nasce travado numa perícia só — Mão Leve ou
// Arrombamento — escolhida na criação do item, então aqui é só "qual
// item", não "qual perícia").
function abrirModalEscolherItemDestrave(itensDestrave, veiculoNome) {
    let modal = document.getElementById("modal-escolher-destrave");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "modal-escolher-destrave";
        modal.className = "panel combate-painel-jogador";
        document.body.appendChild(modal);
    }
    modal.innerHTML = `
        <div class="combate-painel-topo">
            <span class="eyebrow">Arrombar "${escapeHtml(veiculoNome)}"</span>
            <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
        </div>
        <h4>Escolha o Destrave</h4>
        <p class="hint">Você tem mais de um item Destrave. Escolha qual usar.</p>
        <div class="combate-lista" id="destrave-opcoes"></div>
    `;
    const opcoesDiv = modal.querySelector("#destrave-opcoes");
    itensDestrave.forEach(it => {
        const nomePericia = periciaUsoComoArray(it.periciaUso)[0] || "?";
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn-lime";
        btn.style.width = "100%";
        btn.style.marginBottom = "6px";
        btn.innerText = `${it.nome} (${nomePericia})`;
        btn.addEventListener("click", async () => {
            modal.remove();
            await executarArrombamentoVeiculo(it, veiculoNome);
        });
        opcoesDiv.appendChild(btn);
    });
    modal.querySelector(".combate-fechar").addEventListener("click", () => modal.remove());
}

// Ponto de entrada único do botão "Usar" em armas: se houver combate
// ativo no Gerenciador do Mestre, abre o seletor de alvo e resolve o
// ataque automaticamente (acerto x defesa, dano x redução de armadura).
// Sem combate ativo (ou fora de uma arma), cai no comportamento simples
// de sempre: só rola a perícia, sem alvo. Arma de fogo de verdade exige
// carregador anexado com munição — puxar o gatilho gasta 1 projétil na
// hora, acerte ou erre.
// Contra-ataque imediato do Aparar (manual: "pode atacar imediatamente com
// modificador -1"). Vale pra QUALQUER golpe do personagem que aparou — arma
// do inventário OU golpe da aba de Combate (Soco, Chute, Joelhada...) — e
// mira sozinho em quem atacou. O contra-ataque guardado só é consumido
// depois de confirmar (cancelar não perde ele). Devolve true quando tratou o
// golpe (não deve seguir pro ataque normal).
export async function tentarContraAtaqueDoAparar(it, modificadoresPlanos) {
    const meuPid = pidDaFichaAberta();
    if (!meuPid) return false;
    const guardados = estado.combateAtivoCache && estado.combateAtivoCache.contraAtaquePendente;
    const contraAtaque = guardados ? guardados[meuPid] : null;
    if (!contraAtaque) return false;
    const participanteAlvo = (estado.combateAtivoCache.participantes || {})[contraAtaque.contraAlvoPid];
    if (!participanteAlvo) {
        // Quem foi aparado já saiu do combate: descarta e segue o fluxo normal.
        await consumirContraAtaquePendente(meuPid);
        return false;
    }
    // Dificuldade: Acertar em Ocasião Especial (mesmo checkbox do ataque normal).
    const ocasionaisDificuldadeContra = ocasionaisDificuldadeAcertarDoGolpe(it.periciaUso);
    const { confirmado, delta } = await abrirModalDeltaOcasionaisDificuldade(`Contra-ataque: ${it.nome}`, ocasionaisDificuldadeContra, it.periciaUso);
    if (!confirmado) return true;
    await consumirContraAtaquePendente(meuPid);
    toast(`Contra-ataque do Aparar: atacando ${contraAtaque.contraAlvoNome} com modificador ${contraAtaque.modificador}.`);
    await resolverAtaque(it, modificadoresPlanos, { ...participanteAlvo, _pid: contraAtaque.contraAlvoPid }, { modificadorExtra: contraAtaque.modificador, ehContraAtaque: true, reducaoDificuldadeOcasional: delta });
    return true;
}

export async function iniciarUsoItem(it, modificadoresPlanos) {
    if (ehArmaComCarregador(it)) {
        const podeDisparar = await consumirMunicaoSeArmaDeFogo(it);
        if (!podeDisparar) return;
    }
    // Explosivo (manual pg. 81-82): "Usar" = ARMAR — teste de dificuldade
    // FIXA gravada no próprio item (dificuldadeArmar), sem seleção de
    // alvo nem oposição de defesa (bem diferente de arma). Não depende
    // de combate ativo — dá pra armar/plantar uma bomba fora de combate
    // também. Ver abrirModalArmarExplosivo.
    if (ehExplosivo(it.tag)) {
        abrirModalArmarExplosivo(it, modificadoresPlanos);
        return;
    }
    // Produto Químico (ver plano-quimicos-cenario.txt): "Usar" = LIBERAR
    // EM ÁREA — mesma lógica de "Armar" explosivo (teste de dificuldade
    // fixa gravada no item, sem seleção de alvo), mas afeta quem estiver
    // na área quando o Mestre liberar, não quem usou. ehDroga(it.tag) não
    // precisa de tratamento aqui — continua caindo no fluxo normal de
    // sempre (botão "Consumir", ver consumirDroga), sem nenhuma mudança.
    if (ehProdutoQuimico(it.tag)) {
        abrirModalUsarQuimicoArea(it, modificadoresPlanos);
        return;
    }
    // Ferramenta de Criação Biomecânica (ver plano-implantes-biomecanica.txt,
    // Fase 4): "Usar" não é um teste solto de perícia — é o ponto de
    // entrada da cirurgia (Instalar/Remover implante em OUTRO personagem
    // do mesmo cenário). Mesmo padrão de entrada especial já usado por
    // Explosivo (Armar) e Produto Químico (Usar em área) acima.
    if (it.tag === "ferramenta_criacao_biomecanica") {
        abrirModalCirurgiaImplante(it, modificadoresPlanos);
        return;
    }
    if (ehArma(it.tag) && combateTemParticipantes()) {
        // Contra-ataque imediato do Aparar (manual: "pode atacar
        // imediatamente com modificador -1") — se este personagem tem um
        // guardado, o próximo "Usar" de uma arma/manobra já mira
        // automaticamente em quem atacou, sem passar pela seleção manual
        // de alvo, e some sozinho depois de usado (é de 1 uso só).
        if (await tentarContraAtaqueDoAparar(it, modificadoresPlanos)) return;
        abrirModalSelecionarAlvo(it, modificadoresPlanos);
    } else if (ehArma(it.tag) && it.quimico && Array.isArray(it.quimico.efeitos) && it.quimico.efeitos.length) {
        // Seringa/Spray (Parte 9 — Veículo de transporte) fora de
        // combate: sem oposição de defesa, aplicação direta em qualquer
        // alvo escolhido (inclusive em si mesmo) — ver
        // abrirModalUsarQuimicoForaCombate. Só entra aqui quando NÃO há
        // combate ativo (o `if` de cima já cobriu o caso "combate ativo"
        // com seleção de alvo + teste de acerto normal).
        abrirModalUsarQuimicoForaCombate(it, modificadoresPlanos);
    } else {
        await rolarUsoItem(it, modificadoresPlanos);
    }
}

// "Dar Item" — só disponível pro jogador, e só pra itens que estão em
// "Levando consigo". A transferência de verdade só acontece depois que
// o Mestre confirma o pedido (Sistema de Aprovação, regra 4/5).
// Item que está esperando o jogador escolher pra quem dar (modal
// #modal-dar-item). Exportado como objeto (em vez de variável solta)
// pra configurarDarItem poder ser movida pra abas/inventario.js
// (Passo 17) e continuar lendo/zerando esse valor daqui.
export const contextoDarItem = { atual: null };

export function abrirModalDarItem(itemId, item) {
    const outras = Object.entries(estado.todasAsFichasCache || {}).filter(([id]) => id !== estado.fichaAtualId);
    if (!outras.length) { toast("Não há outras fichas ativas na rede pra receber o item.", "erro"); return; }

    contextoDarItem.atual = { itemId, item };
    el.darItemTitulo.innerText = `Dar "${item.nome}"`;
    el.darItemSelect.innerHTML = "";
    outras.forEach(([id, f]) => {
        const opt = document.createElement("option");
        opt.value = id;
        opt.innerText = (f.config && f.config.nomeExibicao) || id;
        el.darItemSelect.appendChild(opt);
    });
    el.modalDarItem.classList.add("active");
}
