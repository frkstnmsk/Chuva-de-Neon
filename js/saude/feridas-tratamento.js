// CHUVA DE NEON — feridas-tratamento (recortado do antigo ficha.js)
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, update } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { caminhoMesa } from "../base/mesa.js?v=20270101-concentracao1";
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { abrirModalTratarFerida } from "./saude-tratamento.js?v=20270101-concentracao1";
import { rolarD20 } from "../base/regras-rolagem.js?v=20270101-concentracao1";
import { TRATAMENTOS_FERIDA, feridaAceitaSutura, TIPOS_FERIDA } from "./regras-ferimentos.js?v=20270101-concentracao1";
import { labelLocalFerida, subtipoContaComoImplante, ZONAS_SILHUETA } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { registrarRolagem } from "../ficha/calendario.js?v=20270101-concentracao1";
import { ouvirXpHistorico } from "../mestre/mestre-config.js?v=20270101-concentracao1";
import { aplicarDano } from "../mestre/dano-cura.js?v=20270101-concentracao1";
import { criarFerida, removerFerida, aplicarTickSangramento } from "./regras-saude.js?v=20270101-concentracao1";
import { el, toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { caminhoBase } from "../ficha/sincronizacao.js?v=20270101-concentracao1";
import { escapeHtml } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { implantesContagemELimite } from "./implantes-cirurgia.js?v=20270101-concentracao1";
import { buscarConstituicaoAlvo } from "../combate/turnos-travas.js?v=20270101-concentracao1";


// configurarCalendario, configurarTimeskip, mostrarResumoRecuperacaoPV,
// configurarRegistroSessoes, renderizarSessoes, abrirFormSessao,
// fecharFormSessao, configurarLogDados e destacarPalavrasChave foram
// movidos pra mestre/calendario.js no Passo 30 do plano de
// modularização de ficha.js — ver import no topo deste arquivo.

// =====================================================================
// GODMODE
// =====================================================================

// configurarGodmode foi movida pra mestre/painel-mestre.js no Passo
// 27 do plano de modularização de ficha.js — ver import no topo
// deste arquivo.

// configurarCombateAtivo foi movido pra abas/combate.js no Passo
// 22 do plano de modularização (junto com renderizarCombate/
// renderizarManobrasCombate, ver comentário acima). Ver
// docs/estado-compartilhado.md e plano-modularizacao-ficha-js.txt.

// configurarCenarios e configurarPerseguicaoAtiva foram movidos pra
// abas/cenario.js no Passo 20 do plano de modularização (junto com
// renderizarCenarios, ver comentário acima). Ver docs/estado-compartilhado.md
// e plano-modularizacao-ficha-js.txt.

// =====================================================================
// HISTÓRICO DE XP (plano-registro-xp.txt): registros de cada "Dar XP"
// feito pelo Mestre (título + valor + data) da ficha atualmente aberta.
// Mesmo padrão de configurarSaude acima — listener próprio por ficha,
// re-registrado só quando a ficha ativa muda de verdade. Visível pro
// Mestre e pro jogador dono da ficha (renderizarXpHistorico não checa
// estado.isMestre em nenhum momento — é só leitura, sem ação nenhuma pro
// jogador fazer ali). Escopo: só ficha de jogador, igual Saúde — XP de
// NPC não existe hoje (ver darXp, mestre.js).
// =====================================================================
export function configurarXpHistorico() {
    const alvo = !estado.modoNpc && estado.fichaAtualId ? estado.fichaAtualId : null;
    if (alvo === estado.xpHistoricoFichaIdOuvida) return;
    estado.xpHistoricoFichaIdOuvida = alvo;
    if (estado.unsubXpHistorico) { estado.unsubXpHistorico(); estado.unsubXpHistorico = null; }
    if (!alvo) {
        estado.xpHistoricoCache = [];
        renderizarXpHistorico();
        return;
    }
    estado.unsubXpHistorico = ouvirXpHistorico(alvo, (lista) => {
        estado.xpHistoricoCache = lista || [];
        renderizarXpHistorico();
    });
}

function renderizarXpHistorico() {
    if (!el.xpHistoricoLista || !el.xpHistoricoContador) return;
    el.xpHistoricoContador.innerText = estado.xpHistoricoCache.length;
    if (!estado.xpHistoricoCache.length) {
        el.xpHistoricoLista.innerHTML = `<li class="xp-historico-vazio">Nenhum XP registrado ainda.</li>`;
        return;
    }
    el.xpHistoricoLista.innerHTML = estado.xpHistoricoCache.map(r => {
        const data = r.data ? new Date(r.data).toLocaleDateString("pt-BR") : "—";
        const sinal = Number(r.valor) >= 0 ? "+" : "";
        const tituloHtml = r.titulo
            ? `<span class="xp-historico-titulo">${escapeHtml(r.titulo)}</span> — `
            : "";
        return `<li>${tituloHtml}${sinal}${r.valor ?? 0} XP <span class="hint-inline">(${data})</span></li>`;
    }).join("");
}

export function tituloTipoFerida(tipo) {
    return {
        sangramento: "Sangramento", corte: "Corte", projetil: "Projétil alojado",
        fratura: "Fratura", queimadura: "Queimadura"
    }[tipo] || tipo;
}
export function tituloLocalFerida(local) {
    return labelLocalFerida(local);
}
export function tituloEstadoFerida(estado) {
    return {
        aberta: "Aberta", estancada: "Estancada", sem_sangramento: "Projétil removido", tratada: "Tratada"
    }[estado] || estado;
}

// Deriva as ações de tratamento disponíveis pra uma ferida a partir de
// TRATAMENTOS_FERIDA + feridaAceitaSutura (regras.js) — em vez de
// hardcodar a máquina de estados de novo aqui, reaproveita a mesma
// fonte de verdade que tratarFerida() usa pra validar/aplicar. Uma
// ferida "tratada" nunca tem ação disponível.
export function acoesDeTratamentoParaFerida(ferida) {
    if (!ferida || ferida.estado === "tratada") return [];
    return Object.entries(TRATAMENTOS_FERIDA)
        .filter(([acao, config]) => {
            if (!config.tiposFerida.includes(ferida.tipo)) return false;
            if (acao === "suturar_ferimento") return feridaAceitaSutura(ferida);
            return ferida.estado === "aberta";
        })
        .map(([acao]) => acao);
}

// renderizarSaude, renderizarSilhuetaSaude, configurarSilhuetaSaude,
// renderizarPopoverSilhueta e os helpers privados da silhueta (SVG)
// foram movidos pra abas/saude.js no Passo 24 do plano de
// modularização (plano-modularizacao-ficha-js.txt) — parte 1: exibição.
// Os implantes e o tratamento de feridas (renderizarImplantes,
// renderizarImplantesPendentesMestre, abrirModalTratarFerida,
// abrirModalTestarInfeccaoFerida, configurarSaude, configurarAvisoCustoVida)
// foram movidos pra abas/saude.js no Passo 25 — parte 2. O que ficou
// aqui (mestreInstalarImplanteSemTeste, testarAdaptacaoImplante,
// aplicarDanoUsoImplanteGodmode, decrementarItemMedico,
// implantesContagemELimite, avaliarAvisoCustoVida, normalizarTextoBusca)
// só ganhou `export` pra abas/saude.js poder importar — continuam
// usados também por outras partes deste arquivo.

// Aplica 1 tick de sangramento fora do turno automático de combate —
// ver aplicarTickSangramento (saude.js). Só a ficha atualmente aberta
// na tela (estado.fichaAtualId), mesma convenção dos outros botões exclusivos
// do Mestre nesta aba. estado.feridasCache atualiza sozinho via ouvirFeridas
// quando o tick zera e a ferida some.
export async function aplicarTickSangramentoManual(feridaId) {
    if (!estado.isMestre || estado.modoNpc || !estado.fichaAtualId) return;
    try {
        const resultado = await aplicarTickSangramento(estado.fichaAtualId, feridaId, "Mestre");
        toast(resultado.encerrado
            ? `Sangramento encerrado — ${resultado.dano} de dano aplicado no último tick.`
            : `Tick de sangramento aplicado: ${resultado.dano} de dano. Faltam ${resultado.turnosRestantes} tick(s).`);
    } catch (err) {
        console.error(err);
        toast(err.message || "Falha ao aplicar o tick de sangramento.", "erro");
    }
}

// Fase B (plano mestre-tratar-feridas): apaga a ferida por completo
// (removerFerida, saude.js — já existia, nunca era chamada de lugar
// nenhum) — "como se nunca tivesse acontecido", sem passar por
// "tratada" e sem deixar linha de histórico. Só a ficha atualmente
// aberta na tela (estado.fichaAtualId) — mesma convenção dos outros botões
// Godmode desta aba. estado.feridasCache atualiza sozinho via ouvirFeridas.
export async function excluirFeridaGodmode(feridaId) {
    if (!estado.isMestre || !estado.godmodeAtivo || estado.modoNpc || !estado.fichaAtualId) return;
    if (!confirm("Excluir esta ferida por completo? Isso apaga o registro e o histórico dela, sem volta.")) return;
    try {
        await removerFerida(estado.fichaAtualId, feridaId);
        toast("Ferida excluída (Godmode).");
    } catch (err) {
        console.error(err);
        toast("Falha ao excluir a ferida.", "erro");
    }
}

// "Aplicar ferida" (Mestre): cria uma ferida manualmente na ficha
// atualmente aberta na tela, pra qualquer situação narrativa sem golpe/
// ataque automatizado por trás (queda, explosão, acidente de veículo,
// arma branca fora de combate etc.) — reaproveita criarFerida (saude.js),
// a mesma função usada pelos gatilhos automáticos de combate. Não exige
// Godmode (mesmo nível de acesso de "Testar Infecção" — é uma ferramenta
// normal do Mestre, não uma correção de emergência). estado.feridasCache
// atualiza sozinho via ouvirFeridas assim que a ferida é criada.
export function abrirModalMestreAplicarFerida() {
    if (!estado.isMestre || estado.modoNpc || !estado.fichaAtualId) return;

    let modal = document.getElementById("modal-mestre-aplicar-ferida");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "modal-mestre-aplicar-ferida";
        modal.className = "panel combate-painel-jogador";
        document.body.appendChild(modal);
    }

    const nomeFicha = estado.fichaAtual?.config?.nomeExibicao || estado.fichaAtualId;
    const opcoesTipo = TIPOS_FERIDA.map(t => `<option value="${t}">${tituloTipoFerida(t)}</option>`).join("");
    const opcoesLocal = ZONAS_SILHUETA.map(z => `<option value="${z}">${labelLocalFerida(z)}</option>`).join("");

    modal.innerHTML = `
        <div class="combate-painel-topo">
            <span class="eyebrow">Aplicar ferida — ${escapeHtml(nomeFicha)}</span>
            <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
        </div>
        <p class="hint">Cria a ferida direto na aba Saúde desse personagem, no estado "Aberta" — pra qualquer ferimento narrativo sem golpe/ataque automatizado por trás.</p>
        <label style="display:block;margin-top:10px;">Tipo
            <select id="mestre-ferida-tipo" style="width:100%;">${opcoesTipo}</select>
        </label>
        <label style="display:block;margin-top:10px;">Local (opcional)
            <select id="mestre-ferida-local" style="width:100%;">
                <option value="">Sem local específico</option>
                ${opcoesLocal}
            </select>
        </label>
        <label style="display:block;margin-top:10px;">Origem
            <input type="text" id="mestre-ferida-origem" style="width:100%;" placeholder="Ex.: queda de 3 andares, explosão, faca enferrujada...">
        </label>
        <div id="mestre-ferida-campos-sangramento" style="display:none;">
            <label style="display:block;margin-top:10px;">Dano por turno
                <input type="number" id="mestre-ferida-dano-turno" style="width:100%;" value="2" min="0">
            </label>
            <label style="display:block;margin-top:10px;">Nº de turnos (ticks)
                <input type="number" id="mestre-ferida-turnos" style="width:100%;" value="3" min="0">
            </label>
        </div>
        <button type="button" class="btn-lime" id="btn-mestre-confirmar-aplicar-ferida" style="margin-top:14px;width:100%;">Aplicar ferida</button>
    `;
    const fechar = () => modal.remove();
    modal.querySelector(".combate-fechar").addEventListener("click", fechar);

    const selectTipo = modal.querySelector("#mestre-ferida-tipo");
    const camposSangramento = modal.querySelector("#mestre-ferida-campos-sangramento");
    selectTipo.addEventListener("change", () => {
        camposSangramento.style.display = selectTipo.value === "sangramento" ? "" : "none";
    });

    modal.querySelector("#btn-mestre-confirmar-aplicar-ferida").addEventListener("click", async () => {
        const tipo = selectTipo.value;
        const local = modal.querySelector("#mestre-ferida-local").value || null;
        const origem = modal.querySelector("#mestre-ferida-origem").value.trim() || "Aplicada manualmente pelo Mestre";
        const dadosFerida = { tipo, local, origem, estadoInicial: "aberta" };
        if (tipo === "sangramento") {
            const dano = Number(modal.querySelector("#mestre-ferida-dano-turno").value) || 0;
            const turnos = Number(modal.querySelector("#mestre-ferida-turnos").value) || 0;
            if (dano <= 0 || turnos <= 0) { toast("Informe o dano por turno e o número de turnos.", "erro"); return; }
            dadosFerida.danoPorTurno = dano;
            dadosFerida.turnosRestantes = turnos;
        }
        try {
            await criarFerida(estado.fichaAtualId, dadosFerida);
            const detalhe = `Mestre aplicou uma ferida (${tituloTipoFerida(tipo)}${local ? ` — ${labelLocalFerida(local)}` : ""}) em ${nomeFicha}: ${origem}`;
            await registrarRolagem({ quem: "Mestre", modificador: 0, resultado: 0, detalhe });
            toast(`Ferida aplicada em ${nomeFicha}.`);
            fechar();
        } catch (err) {
            console.error(err);
            toast(err.message || "Falha ao aplicar a ferida.", "erro");
        }
    });
}

export async function mestreInstalarImplanteSemTeste(itemId) {
    if (!estado.isMestre || !estado.fichaAtualId || !estado.fichaAtual) return;
    const item = estado.fichaAtual.inventario?.[itemId];
    if (!item || !item.implante || item.implante.instalado) {
        toast("Esse implante não está mais disponível pra instalar.", "erro");
        return;
    }

    const nivel = Number(item.nivelTag) || 0;
    const contaPraLimite = subtipoContaComoImplante(item.implante.subtipo);
    if (contaPraLimite) {
        const { semVaga } = implantesContagemELimite(estado.fichaAtual);
        if (semVaga && !confirm(`${estado.fichaAtual?.config?.nomeExibicao || estado.fichaAtualId} já está no limite de implantes (chips não contam). Instalar "${item.nome}" mesmo assim?`)) {
            return;
        }
    }

    const historicoAtual = Array.isArray(item.implante.historico) ? item.implante.historico : [];
    const linha = { tipo: "instalar", resultado: "instalado_sem_teste_pelo_mestre", por: "Mestre", em: Date.now() };

    // testesAdaptacaoFeitos já sai igual ao nível — feitos >= nivel
    // faz o botão "Testar adaptação" nem aparecer mais pro jogador
    // (ver renderizarImplantes/testarAdaptacaoImplante acima), exatamente
    // como "livrar dos testes de Constituição" pede.
    await update(ref(db, caminhoMesa(`fichas/${estado.fichaAtualId}/inventario/${itemId}/implante`)), {
        instalado: true,
        testesAdaptacaoFeitos: nivel,
        historico: [...historicoAtual, linha]
    });

    toast(`"${item.nome}" instalado direto em ${estado.fichaAtual?.config?.nomeExibicao || estado.fichaAtualId} — sem rolagens, sem testes de adaptação.`, "ok");
}

// Fase 6.2: cada clique rola Constituição (mesmo cálculo estruturado —
// atributo + modificadores — usado em qualquer outro teste de
// Constituição do sistema, via buscarConstituicaoAlvo) contra
// dif 10 + nível (manual, pg. 86 — não 2×nível, esse multiplicador é só
// pro dano de uso com rejeição parcial mais abaixo). NÃO passa por Ação
// Pendente (sem terceiro envolvido — ver cabeçalho da seção acima) —
// grava direto, igual tratarFerida em si mesmo. Cada falha soma +1 em
// rejeicaoParcial; sucesso ou falha, sempre consome uma tentativa
// (testesAdaptacaoFeitos).
export async function testarAdaptacaoImplante(itemId) {
    if (estado.isMestre || estado.modoNpc || !estado.fichaAtualId || !estado.fichaAtual) return;

    const item = estado.fichaAtual.inventario?.[itemId];
    if (!item || !item.implante || !item.implante.instalado) {
        toast("Esse implante não está mais instalado nessa ficha.", "erro");
        return;
    }
    const imp = item.implante;
    if (imp.quebrado) { toast("Este implante está quebrado — não há o que adaptar.", "erro"); return; }

    const nivel = Number(item.nivelTag) || 0;
    const feitos = Number(imp.testesAdaptacaoFeitos) || 0;
    if (feitos >= nivel) { toast("Os testes de adaptação desse implante já acabaram.", "erro"); return; }

    // Mesma correção de fórmula da exibição em renderizarImplantes acima
    // — manual pede dif 10 + nível, não 10 + 2×nível.
    const dificuldade = 10 + nivel;
    const constituicaoMod = await buscarConstituicaoAlvo("ficha", estado.fichaAtualId);
    const bruto = rolarD20();
    const resultado = bruto + constituicaoMod;
    const sucesso = resultado >= dificuldade;
    const rejeicaoAtual = Number(imp.rejeicaoParcial) || 0;
    const novaRejeicao = sucesso ? rejeicaoAtual : rejeicaoAtual + 1;

    const detalhe = `Adaptação — ${item.nome} (dif ${dificuldade}): d20 (${bruto}) ${constituicaoMod >= 0 ? "+" : ""}${constituicaoMod} = ${resultado}`
        + (sucesso ? " — o corpo está aceitando o implante." : " — o corpo rejeitou este teste (+1 rejeição parcial).");

    const historicoAtual = Array.isArray(imp.historico) ? imp.historico : [];
    const quem = estado.fichaAtual?.config?.nomeExibicao || estado.sessao.nome || "Jogador";
    const linha = { tipo: "adaptacao", resultado: sucesso ? "sucesso" : "falha", por: quem, em: Date.now() };

    await update(ref(db, caminhoMesa(`fichas/${estado.fichaAtualId}/inventario/${itemId}/implante`)), {
        testesAdaptacaoFeitos: feitos + 1,
        rejeicaoParcial: novaRejeicao,
        historico: [...historicoAtual, linha]
    });

    await registrarRolagem({ quem, modificador: constituicaoMod, resultado, detalhe, critico: null });
    toast(detalhe, sucesso ? "ok" : "erro");
}

// Fase 6.3: botão manual do Mestre (nunca automático) pra aplicar o
// dano de "toda vez que usar a prótese" enquanto houver rejeição
// parcial (manual: 2×nível). Sem Ação Pendente — o Mestre clicando JÁ É
// a confirmação, mesmo padrão de outros botões Godmode desta aba
// (reverterComaGodmode/acordarDesmaioGodmode, acima). `refId` é sempre
// a ficha que o Mestre está com a tela aberta (estado.fichaAtualId) — este
// botão só aparece dentro do card de implante daquela ficha.
export async function aplicarDanoUsoImplanteGodmode(itemId, nomeImplante, dano) {
    if (!estado.isMestre || estado.modoNpc || !estado.fichaAtualId || !dano) return;
    try {
        await aplicarDano("ficha", estado.fichaAtualId, dano, null);
        toast(`${dano} de dano aplicado por uso de "${nomeImplante}" com rejeição parcial.`);
    } catch (err) {
        console.error(err);
        toast("Falha ao aplicar o dano de uso.", "erro");
    }
}

// ---------------------------------------------------------------------
// Efeitos de equipamento médico aplicados ao tratamento de ferida
// (Fases 4 e 7 do plano de efeitos de equipamentos médicos —
// plano-efeitos-equipamentos-medicos.txt). Olha pros 4 tipos que miram
// um teste de tratamento específico (bonus_teste_tratamento /
// isenta_penalidade_item / reduz_dificuldade_tratamento /
// sucesso_automatico_tratamento) E, se `tipoFerida` for passado, pelo
// `fator_tempo_recuperacao` aplicável ao TIPO daquela ferida (Fase 7 —
// esse aqui não tem `tratamentos[]`, tem `tiposFerida[]`, por isso é
// checado à parte dos outros 4) — os tipos de infecção e de uso direto
// são despachados em outros pontos do código (Fase 5 / abrirModalTestar
// InfeccaoFerida e Fase 6 / usarEquipamentoMedico).
// ---------------------------------------------------------------------

// Decrementa 1 unidade de "usos restantes" (o próprio campo
// `quantidade` já usado por drogas/consumíveis — ver consumirDroga
// acima) do item de equipamento médico usado num tratamento/teste
// (Fase 4.4 / 6.3 do plano). Item com `quantidade: null` é permanente/
// reutilizável (ex.: Tala de Imobilização, Pinça Cirúrgica) e não
// decrementa nada.
export async function decrementarItemMedico(itemId) {
    if (!itemId) return;
    const item = estado.fichaAtual.inventario && estado.fichaAtual.inventario[itemId];
    if (!item) return;
    const quantidadeAtual = Number(item.quantidade);
    if (!Number.isFinite(quantidadeAtual)) return;
    const atualizacoes = {};
    if (quantidadeAtual > 1) {
        item.quantidade = quantidadeAtual - 1;
        atualizacoes[`${caminhoBase()}/inventario/${itemId}/quantidade`] = item.quantidade;
    } else {
        delete estado.fichaAtual.inventario[itemId];
        atualizacoes[`${caminhoBase()}/inventario/${itemId}`] = null;
    }
    try {
        await update(ref(db), atualizacoes);
    } catch (e) {
        toast("O item foi usado, mas não deu pra descontar a quantidade no inventário. Ajuste à mão.", "erro");
    }
}

// Modal "Tratar outro jogador" (Etapa 4 do plano): paciente -> ferida ->
// ação, em cascata. A rolagem em si (item usado, dificuldade, bônus
// extra) reaproveita abrirModalTratarFerida passando `alvo`, pra não
// duplicar aquele formulário — só muda quem é o dono da ferida.
export function abrirModalTratarOutroJogador() {
    const outras = Object.entries(estado.todasAsFichasCache || {}).filter(([id]) => id !== estado.fichaAtualId);
    if (!outras.length) { toast("Não há outras fichas ativas na rede pra tratar.", "erro"); return; }

    let modal = document.getElementById("modal-tratar-outro");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "modal-tratar-outro";
        modal.className = "panel combate-painel-jogador";
        document.body.appendChild(modal);
    }

    const opcoesPaciente = outras
        .sort(([, a], [, b]) => ((a.config && a.config.nomeExibicao) || "").localeCompare((b.config && b.config.nomeExibicao) || ""))
        .map(([id, f]) => `<option value="${id}">${escapeHtml((f.config && f.config.nomeExibicao) || id)}</option>`)
        .join("");

    modal.innerHTML = `
        <div class="combate-painel-topo">
            <span class="eyebrow">Tratar outro jogador</span>
            <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
        </div>
        <label style="display:block;margin-top:10px;">Paciente
            <select id="tratar-outro-paciente" style="width:100%;">
                <option value="">Escolha…</option>
                ${opcoesPaciente}
            </select>
        </label>
        <div id="tratar-outro-corpo"></div>
    `;
    const fechar = () => modal.remove();
    modal.querySelector(".combate-fechar").addEventListener("click", fechar);

    const corpo = modal.querySelector("#tratar-outro-corpo");

    function renderFerida() {
        const pacienteId = modal.querySelector("#tratar-outro-paciente").value;
        if (!pacienteId) { corpo.innerHTML = ""; return; }

        const feridasPaciente = Object.entries((estado.todasAsFichasCache[pacienteId] || {}).feridas || {})
            .map(([id, v]) => ({ id, ...v }))
            .filter(f => acoesDeTratamentoParaFerida(f).length); // só as que têm alguma ação disponível agora

        if (!feridasPaciente.length) {
            corpo.innerHTML = `<p class="hint" style="margin-top:10px;">Esse personagem não tem nenhuma ferida pendente de tratamento no momento.</p>`;
            return;
        }

        const opcoesFerida = feridasPaciente.map(f =>
            `<option value="${f.id}">${tituloTipoFerida(f.tipo)}${f.local ? ` — ${tituloLocalFerida(f.local)}` : ""} (${tituloEstadoFerida(f.estado)})</option>`
        ).join("");

        corpo.innerHTML = `
            <label style="display:block;margin-top:10px;">Ferida
                <select id="tratar-outro-ferida" style="width:100%;">${opcoesFerida}</select>
            </label>
            <div id="tratar-outro-acao"></div>
        `;
        const selectFerida = corpo.querySelector("#tratar-outro-ferida");
        const areaAcao = corpo.querySelector("#tratar-outro-acao");

        function renderAcao() {
            const feridaId = selectFerida.value;
            const ferida = feridasPaciente.find(f => f.id === feridaId);
            const acoes = ferida ? acoesDeTratamentoParaFerida(ferida) : [];
            if (!acoes.length) { areaAcao.innerHTML = ""; return; }

            const opcoesAcao = acoes.map(a => `<option value="${a}">${escapeHtml(TRATAMENTOS_FERIDA[a].label)}</option>`).join("");
            areaAcao.innerHTML = acoes.length > 1
                ? `<label style="display:block;margin-top:10px;">Tratamento
                       <select id="tratar-outro-acao-select" style="width:100%;">${opcoesAcao}</select>
                   </label>
                   <button type="button" class="btn-lime" id="btn-tratar-outro-continuar" style="margin-top:14px;width:100%;">Continuar</button>`
                : `<button type="button" class="btn-lime" id="btn-tratar-outro-continuar" style="margin-top:14px;width:100%;">Continuar — ${escapeHtml(TRATAMENTOS_FERIDA[acoes[0]].label)}</button>`;

            areaAcao.querySelector("#btn-tratar-outro-continuar").addEventListener("click", () => {
                const acaoEscolhida = acoes.length > 1 ? areaAcao.querySelector("#tratar-outro-acao-select").value : acoes[0];
                const nomePaciente = (estado.todasAsFichasCache[pacienteId].config && estado.todasAsFichasCache[pacienteId].config.nomeExibicao) || pacienteId;
                fechar();
                abrirModalTratarFerida(feridaId, acaoEscolhida, { fichaId: pacienteId, nome: nomePaciente });
            });
        }
        selectFerida.addEventListener("change", renderAcao);
        renderAcao();
    }
    modal.querySelector("#tratar-outro-paciente").addEventListener("change", renderFerida);
}
