// CHUVA DE NEON — rolagem-testes (recortado do antigo ficha.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { abrirModalCriarReceita } from "../oficina/janela-criar-receita.js?v=20270101-concentracao1";
import { somaModificadoresPara, ALVO_TESTES_POR_CATEGORIA, calcularDerivados, modificadoresOcasionaisDoAlvo } from "../ficha/regras-modificadores.js?v=20270101-concentracao1";
import { calcularTotalPericia } from "../saude/regras-estado.js?v=20270101-concentracao1";
import { rolarD20 } from "../base/regras-rolagem.js?v=20270101-concentracao1";
import { buscarPericiaPorNome, bonusEsquivaBoxe } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { registrarRolagem } from "../ficha/calendario.js?v=20270101-concentracao1";
import { criarAcaoPendente } from "../mestre/pedidos-mestre.js?v=20270101-concentracao1";
import { adicionarEsquivaExtra } from "../mestre/combate-turnos.js?v=20270101-concentracao1";
import { toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { concederReceitaConhecida } from "../ficha/permissoes-receitas.js?v=20270101-concentracao1";
import { escapeHtml, penalidadeTestesAtual, penalidadeEnergiaPara, penalidadeEnergiaParaPericia } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { abrirModalDeltaOcasionais, rolarComPossibilidadeDeOcasionais } from "./ocasiao-especial.js?v=20270101-concentracao1";
import { checarConsumoDeAcao } from "../combate/turnos-travas.js?v=20270101-concentracao1";
import { nomeDeFicha } from "../base/componentes-lista.js?v=20270101-concentracao1";


// ---------------------------------------------------------------------
// PERÍCIAS
// ---------------------------------------------------------------------
// Engenharia — Parte 10 (continuação de "automação materiais químicos"):
// rolar Engenharia oferece duas ações distintas, ver
// li.querySelector(".btn-rolar") em renderizarPericias logo abaixo:
//   - "Só rolar": comportamento de sempre, d20 + Engenharia no Log.
//   - "Criar receita": abre o mesmo fluxo de sempre de autorar receita
//     (abrirModalCriarReceita) — escolhendo uma já existente no Banco
//     Global pra editar, ou criando uma do zero — sem reinventar nada,
//     só dando um atalho a partir da perícia (ver
//     abrirModalEscolherReceitaParaEngenharia). O requisito de nível
//     (Engenharia + perícia vinculada ≥ nível do item) já é checado
//     dentro de abrirModalCriarReceita na hora de salvar (ver
//     atendeRequisitoCriarReceita, dados-manual.js).
export function abrirModalEscolhaEngenharia(modificadorRolagem) {
    let modal = document.getElementById("modal-escolha-engenharia");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "modal-escolha-engenharia";
        modal.className = "panel combate-painel-jogador";
        document.body.appendChild(modal);
    }
    modal.innerHTML = `
        <div class="combate-painel-topo">
            <span class="eyebrow">Engenharia (${modificadorRolagem >= 0 ? "+" : ""}${modificadorRolagem})</span>
            <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
        </div>
        <div class="modal-btns" style="flex-direction:column;">
            <button type="button" class="btn-lime" id="btn-engenharia-so-rolar">🎲 Só rolar</button>
            <button type="button" class="btn-blue" id="btn-engenharia-criar-receita">📐 Criar receita</button>
        </div>
    `;
    modal.querySelector(".combate-fechar").addEventListener("click", () => modal.remove());
    modal.querySelector("#btn-engenharia-so-rolar").addEventListener("click", async () => {
        modal.remove();
        await rolarComPossibilidadeDeOcasionais("Engenharia", "pericia:Engenharia", modificadorRolagem, false);
    });
    modal.querySelector("#btn-engenharia-criar-receita").addEventListener("click", () => {
        modal.remove();
        abrirModalEscolherReceitaParaEngenharia(modificadorRolagem);
    });
    document.body.appendChild(modal);
}

// Picker de entrada a partir da perícia Engenharia: autorar uma receita
// nova (vai pro Banco Global) OU aprender uma já existente — nos dois
// casos, o personagem só ganha a receita em receitasConhecidas se
// passar no teste de Engenharia (ver resolverTesteAprenderReceita),
// dificuldade 10 + 2×nível do item. Escolher uma receita da lista aqui
// NÃO edita ela (isso é feito só pelo Mestre, na Biblioteca de
// Receitas, ou pelo autor original clicando "Editar" na aba Receitas
// da própria ficha) — é uma tentativa de aprendê-la.
function abrirModalEscolherReceitaParaEngenharia(modificadorEngenharia) {
    let modal = document.getElementById("modal-escolher-receita-engenharia");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "modal-escolher-receita-engenharia";
        modal.className = "panel combate-painel-jogador";
        document.body.appendChild(modal);
    }
    modal.innerHTML = `
        <div class="combate-painel-topo">
            <span class="eyebrow">Criar receita — Engenharia</span>
            <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
        </div>
        <div class="modal-field">
            <button type="button" class="btn-lime" id="btn-engenharia-receita-nova" style="width:100%;">+ Nova receita</button>
        </div>
        <div class="modal-field">
            <label for="engenharia-receita-busca">Ou escolha uma já existente no Banco Global pra tentar aprender</label>
            <span class="hint-inline">Rola Engenharia contra dificuldade 10 + 2×nível do item — se passar, a receita entra nas suas Receitas (na aba de ${escapeHtml("Armeiro/Eletrônica/etc.")} conforme a perícia vinculada).</span>
            <input type="text" id="engenharia-receita-busca" placeholder="Buscar por nome..." autocomplete="off">
            <div class="combate-lista" id="engenharia-receita-lista" style="max-height:260px; overflow-y:auto;"></div>
        </div>
    `;
    const lista = modal.querySelector("#engenharia-receita-lista");
    const busca = modal.querySelector("#engenharia-receita-busca");
    function jaConhece(receitaGlobalId) {
        return Object.values(estado.fichaAtual.receitasConhecidas || {}).some(c => c.receitaGlobalId === receitaGlobalId);
    }
    function renderizarLista() {
        const termo = busca.value.trim().toLowerCase();
        const encontradas = estado.receitasGlobaisCache
            .filter(r => !termo || (r.nome || "").toLowerCase().includes(termo))
            .slice(0, 30);
        lista.innerHTML = "";
        if (!encontradas.length) {
            lista.innerHTML = `<p class="hint">Nenhuma receita encontrada${termo ? " pra essa busca" : " no Banco Global ainda"}.</p>`;
            return;
        }
        encontradas.forEach(r => {
            const conhecida = jaConhece(r.id);
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "btn-ghost";
            btn.style.width = "100%";
            btn.style.marginBottom = "4px";
            btn.disabled = conhecida;
            btn.innerText = `Nível ${Number(r.nivel) || 1} · ${r.nome || "(sem nome)"} — ${r.periciaVinculada || "?"}${conhecida ? " (já conhecida)" : ""}`;
            btn.addEventListener("click", async () => {
                modal.remove();
                await resolverTesteAprenderReceita(r, modificadorEngenharia);
            });
            lista.appendChild(btn);
        });
    }
    busca.addEventListener("input", renderizarLista);
    renderizarLista();

    modal.querySelector(".combate-fechar").addEventListener("click", () => modal.remove());
    modal.querySelector("#btn-engenharia-receita-nova").addEventListener("click", () => {
        modal.remove();
        abrirModalCriarReceita(null, null, null, { modificadorEngenharia });
    });
    document.body.appendChild(modal);
}

// Teste de Engenharia pra aprender uma receita já existente no Banco
// Global (dificuldade 10 + 2×nível do item — ver mensagem do usuário
// nesta conversa). Sucesso: entra em receitasConhecidas (origem
// "engenharia"), categorizada pela perícia vinculada da receita
// (Armeiro, Eletrônica, etc. — mesma perícia usada pra CRIAR o item,
// não uma categoria escolhida à parte). Falha: só fica registrado no
// Log, a receita não é aprendida (mas continua disponível no Banco
// Global pra tentar de novo depois).
export async function resolverTesteAprenderReceita(receita, modificadorEngenharia) {
    if (!estado.fichaAtual) return;
    if (Object.values(estado.fichaAtual.receitasConhecidas || {}).some(c => c.receitaGlobalId === receita.id)) {
        toast("Você já conhece essa receita.", "erro");
        return;
    }
    const nivel = Number(receita.nivel) || 1;
    const dificuldade = 10 + 2 * nivel;
    const resultado = await rolarComPossibilidadeDeOcasionais("Engenharia (aprender receita)", "pericia:Engenharia", modificadorEngenharia, false, dificuldade);
    if (!resultado) return; // cancelado no modal de Ocasião Especial
    if (!resultado.sucesso) {
        toast(`Não deu pra decifrar "${receita.nome}" dessa vez (dificuldade ${dificuldade}) — pode tentar de novo depois.`, "erro");
        return;
    }
    await concederReceitaConhecida(receita.periciaVinculada, nivel, receita.id, "engenharia");
    toast(`Receita "${receita.nome}" aprendida! Já aparece em Receitas → ${receita.periciaVinculada}.`);
}

// Rola 1d20 + modificador e registra no Log de Dados, identificando quem
// rolou pelo nome da ficha ativa (jogador) ou "Mestre".
// ehCQC (default false): se esta rolagem usa especificamente a perícia
// CQC — só importa pro CQC nível 5 (ver checarConsumoDeAcao/extraCQC).
// dificuldade (opcional): quando informada, o log e o toast passam a
// mostrar "✅ Sucesso" ou "❌ Falhou" comparando resultado x dificuldade
// (resultado >= dificuldade = sucesso), além do que já existia (crítico
// positivo/negativo). Chamadas antigas que não passam esse parâmetro
// continuam funcionando exatamente como antes (nenhuma sinalização de
// sucesso/falha). Retorna { resultado, bruto, criticoPositivo,
// criticoNegativo, sucesso } pra quem precisar decidir algo com o
// resultado da rolagem (sucesso é null se dificuldade não foi passada).
export async function rolarERegistrar(nomeAlvo, modificador, ehCQC = false, dificuldade = null) {
    // Trava de ações: com combate com iniciativa ativo, uma rolagem só
    // acontece se for o turno de quem está agindo (jogador OU o NPC que
    // o Mestre estiver controlando) E ainda houver ação sobrando nesse
    // turno. A rolagem em si acontece na hora (o dado é rolado e
    // registrado no Log normalmente); o CONSUMO da ação SEMPRE entra na
    // fila do Sistema de Aprovação, mesmo com o Mestre controlando o NPC
    // que rolou — rolarERegistrar cobre perícia solta/atributo (ex.:
    // Percepção, Constituição) e qualquer rolagem de arma de fogo feita
    // fora do fluxo de ataque completo, e nenhuma dessas gasta ação
    // automaticamente (só golpe corpo a corpo/arma branca em
    // resolverAtaque faz isso — ver checarConsumoDeAcao).
    const consumo = checarConsumoDeAcao(ehCQC, false);
    if (!consumo) return;
    const participanteIdParaGastarAcao = consumo.participanteId;

    const bruto = rolarD20();
    const resultado = bruto + Number(modificador || 0);
    // Acerto Crítico: o RESULTADO FINAL (d20 + modificador) precisa
    // bater ou passar de 20 — d20 natural 20 sozinho NÃO garante crítico
    // se o modificador derrubar o resultado abaixo de 20 (ex.: d20=20,
    // modificador -1, resultado final 19 → não é crítico). Falha Crítica
    // (d20 natural 1 ou resultado final <= 1) — aqui é só sinalização
    // pro Log de Dados e resolução manual do Mestre; não há "dano" pra
    // dobrar numa rolagem genérica de perícia/atributo (isso é exclusivo
    // de resolverAtaque, que também aplica a dobra de dano de verdade).
    const criticoPositivo = resultado >= 20;
    // Falha Crítica: d20 natural 1, OU resultado final <= 1 — este
    // segundo caso só é matematicamente possível com modificador
    // negativo (ex: d20=2, modificador -1, resultado final = 1),
    // já que o d20 sozinho nunca é menor que 1.
    const criticoNegativo = bruto === 1 || resultado <= 1;
    const notaCritico = criticoNegativo
        ? " 🔥 FALHA CRÍTICA — Fogo Amigo/Desastre! Resolução rápida pelo Mestre."
        : (criticoPositivo ? " ⚡ ACERTO CRÍTICO!" : "");
    const temDificuldade = dificuldade !== null && dificuldade !== undefined;
    const sucesso = temDificuldade ? resultado >= Number(dificuldade) : null;
    const notaSucesso = temDificuldade ? (sucesso ? " · ✅ Sucesso" : " · ❌ Falhou") : "";
    const quem = estado.isMestre ? `Mestre (${estado.modoNpc ? (estado.fichaAtual?.config?.nomeExibicao || estado.npcAtualId) : (nomeDeFicha(estado.fichaAtualId) || "—")})` : (estado.fichaAtual?.config?.nomeExibicao || estado.sessao.nome || "Jogador");
    await registrarRolagem({
        quem, modificador, resultado,
        detalhe: `${nomeAlvo}: d20 (${bruto}) ${modificador >= 0 ? "+" : ""}${modificador}${notaCritico}${notaSucesso}`,
        critico: criticoNegativo ? "falha" : (criticoPositivo ? "acerto" : null)
    });
    toast(`${nomeAlvo}: ${resultado} (d20: ${bruto} ${modificador >= 0 ? "+" : ""}${modificador})${notaCritico}${notaSucesso}`, criticoNegativo ? "critico-falha" : (criticoPositivo ? "critico-acerto" : (temDificuldade && !sucesso ? "erro" : "ok")));

    if (participanteIdParaGastarAcao) {
        await criarAcaoPendente({
            tipo: "gastar_acao_combate",
            fichaId: estado.fichaAtualId,
            nomeJogador: quem,
            detalhe: `${quem} rolou "${nomeAlvo}" (resultado ${resultado}) e quer gastar 1 ação${consumo.extraCQC ? " EXTRA de CQC (nível 5)" : ""} do turno.`,
            payload: { participanteId: participanteIdParaGastarAcao, extraCQC: consumo.extraCQC }
        });
        toast("Gasto de ação enviado pro Mestre aprovar.");
    }
    return { resultado, bruto, criticoPositivo, criticoNegativo, sucesso };
}

// Manobra "Esquivar" usada proativamente no PRÓPRIO turno (diferente da
// Esquiva/Bloqueio reativa que já existe pro golpe recebido, guardada
// automaticamente no fim do turno — ver mestre.js). Rola d20 + Agilidade
// (não é perícia treinável) e, se realmente for o turno de quem rolou
// (checarConsumoDeAcao só devolve um participanteId nesse caso), guarda
// mais uma esquiva pro personagem — empilha em cima da guarda
// automática, permitindo anular mais de um golpe recebido na mesma
// rodada. Cada golpe recebido ainda só consome 1 esquiva por vez (ver
// usarEsquivaBloqueio em mestre.js): se a primeira tentativa "falhar"
// (o Mestre/alvo decidir não esquivar daquele golpe específico, ou o
// golpe ser de arma de fogo, que não pode ser esquivado), a esquiva
// guardada não é perdida — ela continua disponível pro próximo golpe.
export async function executarManobraEsquivar(modificadoresPlanos) {
    const consumo = checarConsumoDeAcao();
    if (!consumo) return;
    const participanteIdParaGastarAcao = consumo.participanteId;

    const derivados = calcularDerivados(estado.fichaAtual.dados, modificadoresPlanos);
    const modAgilidadeBase = derivados.secundarios.agilidade.total + penalidadeTestesAtual() + penalidadeEnergiaPara("fisica")
        + somaModificadoresPara("testes_fisicos", modificadoresPlanos);

    // Bônus de Boxe depende do tipo de golpe (+2 desarmado, +1 arma
    // branca) — a ficha não sabe qual é, então pergunta antes de rolar.
    const boxe = Object.values(estado.fichaAtual.pericias || {}).find(p => p.nome === "Boxe");
    const bonusBoxe = boxe ? bonusEsquivaBoxe(boxe.nivel) : null;
    let extraBoxe = 0;
    if (bonusBoxe) {
        const tipoGolpe = await abrirModalGolpeBoxe(bonusBoxe);
        if (!tipoGolpe) return;
        extraBoxe = bonusBoxe[tipoGolpe];
    }

    // Ocasião Especial (ver abrirModalDeltaOcasionais acima): Esquivar
    // rola Agilidade (secundario:agilidade) — se algum modificador
    // situacional mirar esse alvo, abre o mesmo passo de confirmação com
    // checkbox antes de rolar; sem nenhum, segue direto (comportamento
    // antigo). Fica ANTES do d20 pra não gastar o dado se o jogador
    // fechar o modal sem confirmar.
    const ocasionaisEsquivar = [
        ...modificadoresOcasionaisDoAlvo(estado.fichaAtual, "secundario:agilidade"),
        ...modificadoresOcasionaisDoAlvo(estado.fichaAtual, "testes_fisicos")
    ];
    const { confirmado, delta } = await abrirModalDeltaOcasionais("Esquivar (Agilidade)", ocasionaisEsquivar);
    if (!confirmado) return;
    const modAgilidade = modAgilidadeBase + extraBoxe + delta;

    const bruto = rolarD20();
    const resultado = bruto + modAgilidade;
    const quem = estado.isMestre
        ? `Mestre (${estado.modoNpc ? (estado.fichaAtual?.config?.nomeExibicao || estado.npcAtualId) : (nomeDeFicha(estado.fichaAtualId) || "—")})`
        : (estado.fichaAtual?.config?.nomeExibicao || estado.sessao.nome || "Jogador");

    await registrarRolagem({
        quem, modificador: modAgilidade, resultado,
        detalhe: `Esquivar (Agilidade): d20 (${bruto}) ${modAgilidade >= 0 ? "+" : ""}${modAgilidade}`
    });
    toast(`Esquivar (Agilidade): ${resultado} (d20: ${bruto} ${modAgilidade >= 0 ? "+" : ""}${modAgilidade})`);

    if (participanteIdParaGastarAcao) {
        await criarAcaoPendente({
            tipo: "gastar_acao_combate",
            fichaId: estado.fichaAtualId,
            nomeJogador: quem,
            detalhe: `${quem} usou "Esquivar" no próprio turno (resultado ${resultado}) e quer gastar 1 ação do turno.`,
            payload: { participanteId: participanteIdParaGastarAcao }
        });
        toast("Gasto de ação enviado pro Mestre aprovar.");

        // Usada no próprio turno (é isso que participanteIdParaGastarAcao
        // != null garante) — guarda uma esquiva extra pro personagem.
        await adicionarEsquivaExtra(participanteIdParaGastarAcao);
        toast("Esquiva extra guardada — dá pra esquivar de mais de um golpe agora.");
    }
}

function abrirModalGolpeBoxe(bonus) {
    return new Promise((resolve) => {
        document.getElementById("modal-golpe-boxe")?.remove();
        const modal = document.createElement("div");
        modal.id = "modal-golpe-boxe";
        modal.className = "panel combate-painel-jogador";
        modal.innerHTML = `
            <div class="combate-painel-topo">
                <span class="eyebrow">Esquivar (Boxe)</span>
                <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
            </div>
            <p class="hint">Você está esquivando de que tipo de golpe?</p>
            <div class="modal-btns">
                <button type="button" class="btn-lime" data-golpe="desarmado">Desarmado (+${bonus.desarmado})</button>
                <button type="button" class="btn-lime" data-golpe="armaBranca">Arma branca (+${bonus.armaBranca})</button>
            </div>
        `;
        const fechar = (valor) => { modal.remove(); resolve(valor); };
        modal.querySelector(".combate-fechar").addEventListener("click", () => fechar(null));
        modal.querySelectorAll("[data-golpe]").forEach(btn => btn.addEventListener("click", () => fechar(btn.dataset.golpe)));
        document.body.appendChild(modal);
    });
}

// Calcula o modificador de perícia a aplicar numa rolagem de uso/ataque,
// já respeitando a regra global: nível 0 (ou perícia inexistente na
// ficha) vira -1 fixo, em vez do total calculado normalmente.
// `limiteNivel` (opcional) repassa pra calcularTotalPericia — ver
// tagPermiteLimiteRolagemPorNivel/nivelTag do item que gerou a rolagem
// (chamado por rolarComPericiaDoItem etc.). Sem treino (-1 fixo) não
// aplica limite — não faz sentido capar algo que já não usa o nível.
export function modificadorDePericiaComPenalidade(nomePericia, dadosPrimarios, pericias, modificadoresPlanos, penalidadeSaude = 0, limiteNivel = null, estadoEnergia = undefined) {
    const entrada = Object.entries(pericias || {}).find(([, p]) => p.nome === nomePericia);
    const penalidadeTotal = (Number(penalidadeSaude) || 0) + penalidadeEnergiaParaPericia(nomePericia, estadoEnergia);
    if (!entrada || (Number(entrada[1].nivel) || 0) <= 0) {
        // Sem treino: penalidade fixa -1, mas um bônus genérico por
        // categoria (ex.: Vantagem "Instinto Físico Apurado", testes_fisicos)
        // ainda ajuda — só o bônus específico por nome de perícia (que
        // não existe treinada) não entra.
        const infoPericiaDestreinada = buscarPericiaPorNome(nomePericia);
        const alvoCategoriaDestreinada = infoPericiaDestreinada ? ALVO_TESTES_POR_CATEGORIA[infoPericiaDestreinada.categoria] : null;
        const bonusCategoriaDestreinado = alvoCategoriaDestreinada ? somaModificadoresPara(alvoCategoriaDestreinada, modificadoresPlanos) : 0;
        return -1 + penalidadeTotal + bonusCategoriaDestreinado;
    }
    return calcularTotalPericia(entrada[1], dadosPrimarios, modificadoresPlanos, penalidadeTotal, limiteNivel).total;
}
