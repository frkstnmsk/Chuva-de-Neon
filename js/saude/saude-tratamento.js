// CHUVA DE NEON — saude-tratamento (recortado do antigo abas/saude.js)
import { ref, update } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { caminhoMesa } from "../base/mesa.js?v=20270101-concentracao1";
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { escapeHtml, modificadoresAtuais, alternarModificadorOcasional } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { tituloTipoFerida, tituloLocalFerida, decrementarItemMedico } from "./feridas-tratamento.js?v=20270101-concentracao1";
import { normalizarTextoBusca } from "./drogas-medicamentos.js?v=20270101-concentracao1";
import { TRATAMENTOS_FERIDA } from "./regras-ferimentos.js?v=20270101-concentracao1";
import { DIFICULDADE_INFECCAO_MINIMA, DIFICULDADE_INFECCAO_MAXIMA } from "../base/regras-rolagem.js?v=20270101-concentracao1";
import { somaModificadoresPara, modificadoresOcasionaisDoAlvo, horasTotaisCalendario } from "../ficha/regras-modificadores.js?v=20270101-concentracao1";
import { tratarFerida, testarInfeccaoFerida, isentarInfeccaoFerida } from "./regras-saude.js?v=20270101-concentracao1";
import { registrarRolagem } from "../ficha/calendario.js?v=20270101-concentracao1";


// Resume os efeitos médicos de UM item que se aplicam à ação de
// tratamento `acao` — soma dos bônus, soma das reduções de
// dificuldade, se algum efeito isenta a penalidade de item (isenção
// explícita OU redução de dificuldade, que segundo o catálogo já conta
// como item adequado), se algum efeito dá sucesso automático, e (se
// `tipoFerida` foi passado) o efeito de fator de tempo de recuperação
// aplicável a esse tipo, se houver.
function efeitosMedicosParaTratamento(item, acao, tipoFerida) {
    const efeitosMedicos = Array.isArray(item.efeitosMedicos) ? item.efeitosMedicos : [];
    const lista = efeitosMedicos.filter(ef => ef && Array.isArray(ef.tratamentos) && ef.tratamentos.includes(acao));
    const bonus = lista
        .filter(ef => ef.tipo === "bonus_teste_tratamento")
        .reduce((acc, ef) => acc + (Number(ef.valor) || 0), 0);
    const reducaoDificuldade = lista
        .filter(ef => ef.tipo === "reduz_dificuldade_tratamento")
        .reduce((acc, ef) => acc + (Number(ef.valor) || 0), 0);
    const isentaPenalidade = lista.some(ef => ef.tipo === "isenta_penalidade_item" || ef.tipo === "reduz_dificuldade_tratamento");
    const sucessoAutomatico = lista.some(ef => ef.tipo === "sucesso_automatico_tratamento");
    const fatorRecuperacao = tipoFerida
        ? (efeitosMedicos.find(ef => ef && ef.tipo === "fator_tempo_recuperacao" && Array.isArray(ef.tiposFerida) && ef.tiposFerida.includes(tipoFerida)) || null)
        : null;
    // "Elegível" pro seletor do modal: tem algum dos 4 efeitos de
    // tratamento OU só o fator de recuperação (ex.: Pomada Cicatrizante,
    // que no manual não tem NENHUM bônus/isenção próprio — só acelera a
    // cicatrização de quem já está sendo tratado com ela).
    const elegivel = lista.length > 0 || !!fatorRecuperacao;
    return { lista, bonus, reducaoDificuldade, isentaPenalidade, sucessoAutomatico, fatorRecuperacao, elegivel };
}

// Itens de equipamento médico do inventário de quem está tratando
// (sempre estado.fichaAtual/idAtivo — quem tem a ficha aberta nesta tela,
// mesmo tratando outro jogador, ver comentário abaixo) que têm algum
// efeito aplicável à ação de tratamento corrente (ou ao fator de
// recuperação do tipo da ferida, se `tipoFerida` for passado).
function itensMedicosParaTratamento(acao, tipoFerida) {
    const inventario = estado.fichaAtual.inventario || {};
    return Object.entries(inventario)
        .filter(([, item]) => item && item.tag === "equipamento_medico")
        .map(([id, item]) => ({ id, item, efeitos: efeitosMedicosParaTratamento(item, acao, tipoFerida) }))
        .filter(({ efeitos }) => efeitos.elegivel);
}

// Resume os efeitos médicos de UM item que se aplicam ao Teste de
// Infecção (Fase 5 do plano de efeitos médicos) — reduz_dificuldade_
// infeccao (soma dos valores) e/ou isenta_infeccao (isenta o teste
// inteiro). Diferente de efeitosMedicosParaTratamento, esses dois
// tipos não têm `tratamentos[]` — miram o Teste de Infecção como um
// todo, não uma ação de tratamento específica.
function efeitosMedicosParaInfeccao(item) {
    const lista = (Array.isArray(item.efeitosMedicos) ? item.efeitosMedicos : [])
        .filter(ef => ef && (ef.tipo === "reduz_dificuldade_infeccao" || ef.tipo === "isenta_infeccao"));
    const reducaoDificuldade = lista
        .filter(ef => ef.tipo === "reduz_dificuldade_infeccao")
        .reduce((acc, ef) => acc + (Number(ef.valor) || 0), 0);
    const isentaInfeccao = lista.some(ef => ef.tipo === "isenta_infeccao");
    return { lista, reducaoDificuldade, isentaInfeccao };
}

// Itens de equipamento médico do inventário da ficha aberta na tela
// (essa modal não tem seletor de paciente — ver comentário de
// abrirModalTestarInfeccaoFerida) com algum efeito de infecção.
function itensMedicosParaInfeccao() {
    const inventario = estado.fichaAtual.inventario || {};
    return Object.entries(inventario)
        .filter(([, item]) => item && item.tag === "equipamento_medico")
        .map(([id, item]) => ({ id, item, efeitos: efeitosMedicosParaInfeccao(item) }))
        .filter(({ efeitos }) => efeitos.lista.length > 0);
}

// Modal de tratamento — Etapa 3: só o próprio personagem se tratando,
// então tratadorPericias/tratadorNome sempre vêm de estado.fichaAtual (sem
// seletor de paciente, que é a Etapa 4). Segue o mesmo padrão visual e
// de feedback (toast + registrarRolagem) do modal de Testar Infecção
// por ferida (abrirModalTestarInfeccaoFerida, mais abaixo).
// `alvo` (opcional): { fichaId, nome } do PACIENTE — usado pelo fluxo
// "Tratar outro jogador" (Etapa 4, ver abrirModalTratarOutroJogador).
// Sem isso, assume que é a própria ficha aberta (Etapa 3 — tratar a si
// mesmo). Quem ROLA o teste (perícias em tratadorPericias) é sempre
// estado.fichaAtual — a pessoa com a ficha aberta nesta tela — nunca o
// paciente, mesmo tratando outro jogador. O item de equipamento médico
// usado (Fase 4 do plano de efeitos médicos) segue a mesma regra: vem
// SEMPRE do inventário de estado.fichaAtual, nunca do paciente.
export function abrirModalTratarFerida(feridaId, acao, alvo) {
    const config = TRATAMENTOS_FERIDA[acao];
    if (!config) return;
    const tratandoOutro = !!alvo;
    const fichaAlvoId = tratandoOutro ? alvo.fichaId : estado.fichaAtualId;
    const nomeAlvo = tratandoOutro ? alvo.nome : (estado.fichaAtual?.dados?.nome || estado.fichaAtualId);

    // A própria ficha usa estado.feridasCache (já sincronizado pelo listener
    // dedicado); pra outro jogador, lê direto do snapshot ao vivo de
    // estado.todasAsFichasCache (raw, inclui o nó feridas — normalizarFicha não).
    const ferida = tratandoOutro
        ? Object.entries((estado.todasAsFichasCache[fichaAlvoId] || {}).feridas || {}).map(([id, v]) => ({ id, ...v })).find(f => f.id === feridaId)
        : estado.feridasCache.find(f => f.id === feridaId);
    if (!ferida) { toast("Essa ferida não existe mais.", "erro"); return; }

    let modal = document.getElementById("modal-tratar-ferida");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "modal-tratar-ferida";
        modal.className = "panel combate-painel-jogador";
        document.body.appendChild(modal);
    }

    // Info do plano (seção 6, item 3): mostra quais das perícias aceitas
    // pra ESSA ação você (estado.fichaAtual) tem e em que nível — só informativo,
    // já que tratarFerida() sempre usa a maior entre elas sozinho.
    const periciasComNivel = config.pericias.map(nome => {
        const entrada = Object.values(estado.fichaAtual.pericias || {}).find(p => p.nome === nome);
        return entrada ? `${nome} (nível ${Number(entrada.nivel) || 0})` : null;
    }).filter(Boolean);
    const infoPericias = periciasComNivel.length
        ? `Suas perícias que servem pra isso: ${periciasComNivel.join(", ")}.`
        : `Você não tem nenhuma das perícias aceitas (${config.pericias.join(" / ")}) — a rolagem conta como nível 0 nelas.`;

    // Itens de equipamento médico do SEU inventário (estado.fichaAtual — quem
    // está tratando) com algum efeito aplicável a essa ação — Fase 4 do
    // plano de efeitos médicos — OU um fator de tempo de recuperação
    // aplicável ao TIPO desta ferida — Fase 7. Só monta o seletor se
    // houver algum.
    const itensMedicos = itensMedicosParaTratamento(acao, ferida.tipo);

    modal.innerHTML = `
        <div class="combate-painel-topo">
            <span class="eyebrow">${escapeHtml(config.label)}${tratandoOutro ? ` — ${escapeHtml(nomeAlvo)}` : ""} — ${tituloTipoFerida(ferida.tipo)}${ferida.local ? ` (${tituloLocalFerida(ferida.local)})` : ""}</span>
            <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
        </div>
        <p class="hint">Itens sugeridos pelo manual: ${escapeHtml(config.itensSugeridos)}.</p>
        <p class="hint">${escapeHtml(infoPericias)}</p>
        ${itensMedicos.length ? `
        <label style="display:block;margin-top:10px;">Usar item do inventário
            <select id="ferida-item-medico" style="width:100%;">
                <option value="">— nenhum, preencher à mão —</option>
                ${itensMedicos.map(({ id, item }) => {
                    const usos = Number.isFinite(Number(item.quantidade)) ? ` (${item.quantidade}x)` : "";
                    return `<option value="${id}">${escapeHtml(item.nome)}${usos}</option>`;
                }).join("")}
            </select>
            <span class="hint" style="display:block;">Escolher um item preenche os campos abaixo sozinho (item adequado, dificuldade, bônus) — tudo continua editável à mão depois. Ao confirmar (se o tratamento tiver sucesso), desconta 1 uso do item (se ele tiver número limitado de usos) e aplica o fator de tempo de recuperação dele, se tiver.</span>
        </label>
        ` : ""}
        <label style="display:block;margin-top:10px;">Item usado
            <select id="ferida-situacao-item" style="width:100%;">
                <option value="adequado">Item adequado (sem penalidade)</option>
                <option value="improvisado">Item improvisado (-1)</option>
                <option value="nenhum">Sem item (-2)</option>
            </select>
        </label>
        <label style="display:block;margin-top:10px;">Dificuldade (${config.dificuldadeMin}-${config.dificuldadeMax})
            <input type="number" id="ferida-dificuldade" value="${config.dificuldadeMin}" min="${config.dificuldadeMin}" max="${config.dificuldadeMax}" style="width:100%;">
        </label>
        <label style="display:block;margin-top:10px;">Bônus específico do item (ex: Kit de Sutura nível 3 = +2)
            <input type="number" id="ferida-modificador-extra" value="0" style="width:100%;">
        </label>
        <button type="button" class="btn-lime" id="btn-rolar-tratamento-ferida" style="margin-top:14px;width:100%;">Rolar tratamento</button>
        ${estado.isMestre && estado.godmodeAtivo ? `<button type="button" class="btn-lime" id="btn-tratamento-ferida-godmode" style="margin-top:8px;width:100%;">Tratar automaticamente (Godmode — sem teste nem item)</button>` : ""}
    `;
    const fechar = () => modal.remove();
    modal.querySelector(".combate-fechar").addEventListener("click", fechar);

    // Select de item médico (só existe se itensMedicos.length): ao
    // escolher, preenche sozinho item usado / dificuldade / bônus
    // específico (4.2 do plano) e troca o texto do botão principal
    // quando o item dá sucesso automático (4.3 — nesse caso o clique no
    // botão não rola nada, só aplica o sucesso direto).
    const selectItemMedico = modal.querySelector("#ferida-item-medico");
    const btnRolar = modal.querySelector("#btn-rolar-tratamento-ferida");
    const campoSituacaoItem = modal.querySelector("#ferida-situacao-item");
    const campoDificuldade = modal.querySelector("#ferida-dificuldade");
    const campoModificadorExtra = modal.querySelector("#ferida-modificador-extra");

    function itemMedicoSelecionado() {
        if (!selectItemMedico || !selectItemMedico.value) return null;
        return itensMedicos.find(({ id }) => id === selectItemMedico.value) || null;
    }

    function aplicarItemMedicoNosCampos() {
        const escolhido = itemMedicoSelecionado();
        if (!escolhido) {
            btnRolar.textContent = "Rolar tratamento";
            return;
        }
        const { item, efeitos } = escolhido;
        if (efeitos.isentaPenalidade) campoSituacaoItem.value = "adequado";
        if (efeitos.reducaoDificuldade) {
            const base = Number(campoDificuldade.value) || config.dificuldadeMin;
            campoDificuldade.value = Math.min(config.dificuldadeMax, Math.max(config.dificuldadeMin, base - efeitos.reducaoDificuldade));
        }
        if (efeitos.bonus) campoModificadorExtra.value = Number(campoModificadorExtra.value || 0) + efeitos.bonus;
        btnRolar.textContent = efeitos.sucessoAutomatico
            ? `Usar ${item.nome} (sucesso automático, sem rolar)`
            : "Rolar tratamento";
    }
    if (selectItemMedico) {
        selectItemMedico.addEventListener("change", aplicarItemMedicoNosCampos);
    }

    btnRolar.addEventListener("click", async () => {
        const escolhido = itemMedicoSelecionado();
        const situacaoItem = campoSituacaoItem.value;
        const dificuldadeEscolhida = Number(campoDificuldade.value) || config.dificuldadeMin;
        const modificadorExtra = Number(campoModificadorExtra.value) || 0;
        const nomeTratador = estado.fichaAtual?.dados?.nome || estado.fichaAtualId;
        try {
            const resultado = await tratarFerida(fichaAlvoId, feridaId, {
                acao, tratadorPericias: estado.fichaAtual.pericias, tratadorNome: nomeTratador,
                situacaoItem, dificuldadeEscolhida, modificadorExtra,
                sucessoAutomaticoItem: !!(escolhido && escolhido.efeitos.sucessoAutomatico),
                nomeItemUsado: escolhido ? escolhido.item.nome : ""
            });
            // Sucesso automático por item não passa por rolagem — não
            // tem resultado numérico pra registrar como rolagem no log
            // de dados, só o toast/histórico (mesmo padrão do Godmode).
            if (!resultado.sucessoAutomaticoItem) {
                await registrarRolagem({
                    quem: tratandoOutro ? `${nomeTratador} (tratando ${nomeAlvo})` : nomeTratador,
                    modificador: resultado.nivelPericia + resultado.penalidadeItem + resultado.modificadorExtra,
                    resultado: resultado.resultado, detalhe: resultado.detalhe
                });
            }
            if (escolhido) await decrementarItemMedico(escolhido.id);
            // Fase 7 do plano de efeitos médicos: tratamento bem-sucedido
            // com um item que tem fator de tempo de recuperação aplicável
            // ao tipo desta ferida — grava no PACIENTE (fichaAlvoId, não
            // em quem tratou), pra contar na próxima recuperação de PV
            // dele (ver aplicarFatoresRecuperacaoItens em regras.js).
            // Chave inclui id do item + timestamp pra não sobrescrever um
            // uso anterior do mesmo item (ex.: duas feridas tratadas com
            // a mesma Pomada Cicatrizante).
            let notaFatorRecuperacao = "";
            if (resultado.sucesso && escolhido && escolhido.efeitos.fatorRecuperacao) {
                const fatorEf = escolhido.efeitos.fatorRecuperacao;
                const chaveFator = `${escolhido.id}_${Date.now()}`;
                try {
                    await update(ref(db), {
                        [caminhoMesa(`fichas/${fichaAlvoId}/dados/fatoresRecuperacaoItens/${chaveFator}`)]: {
                            origem: escolhido.item.nome,
                            fator: Number(fatorEf.fator) || 1,
                            criadoEm: Date.now()
                        }
                    });
                    notaFatorRecuperacao = ` (${escolhido.item.nome} vai alterar o tempo da próxima recuperação de PV — fator ${fatorEf.fator})`;
                } catch (e) {
                    console.error(e);
                }
            }
            // Fase 8 do plano de efeitos médicos (Torniquete Tático,
            // limitação registrada como "sem automação" — só um
            // LEMBRETE pro Mestre, nunca dano automático): detecta pelo
            // NOME do item (normalizado, sem acento/maiúscula — não tem
            // efeito de catálogo dedicado pra isso) contendo "torniquete"
            // usado com sucesso em Estancar Sangramento. Grava no
            // PACIENTE (fichaAlvoId) o instante (em horas contínuas de
            // calendário) em que foi aplicado — ver avisoTorniqueteDevido
            // em mestre.js, checado a cada Passar o Dia/Timeskip.
            let notaTorniquete = "";
            if (resultado.sucesso && acao === "estancar_sangramento" && escolhido
                && normalizarTextoBusca(escolhido.item.nome).includes("torniquete")
                && estado.calendarioAtual && estado.calendarioAtual.diaIndice !== undefined && estado.calendarioAtual.diaIndice !== null) {
                const horasAgoraTorniquete = horasTotaisCalendario(estado.calendarioAtual.diaIndice, estado.calendarioAtual.hora);
                try {
                    await update(ref(db), {
                        [caminhoMesa(`fichas/${fichaAlvoId}/dados/torniquete`)]: {
                            ativoDesde: horasAgoraTorniquete, feridaId, avisado: false,
                            itemNome: escolhido.item.nome
                        }
                    });
                    notaTorniquete = ` (torniquete aplicado — o Mestre recebe um lembrete se passar 1h de jogo sem removê-lo)`;
                } catch (e) {
                    console.error(e);
                }
            }
            toast((tratandoOutro ? `${nomeAlvo}: ${resultado.detalhe}` : resultado.detalhe) + notaFatorRecuperacao + notaTorniquete, resultado.sucesso ? undefined : "erro");
            fechar();
        } catch (e) {
            toast(e.message || "Falha ao tratar a ferida.", "erro");
        }
    });
    // Godmode: sucesso automático, sem rolar d20, sem perícia e sem
    // olhar pro item usado — só o Mestre vê esse botão (checado tanto
    // aqui quanto na hora de montar o HTML acima), então tratarFerida()
    // não precisa reconferir a permissão.
    const btnGodmode = modal.querySelector("#btn-tratamento-ferida-godmode");
    if (btnGodmode) {
        btnGodmode.addEventListener("click", async () => {
            const nomeTratador = estado.fichaAtual?.dados?.nome || estado.fichaAtualId;
            try {
                const resultado = await tratarFerida(fichaAlvoId, feridaId, {
                    acao, tratadorNome: `${nomeTratador} (Godmode)`, godmode: true
                });
                toast(tratandoOutro ? `${nomeAlvo}: ${resultado.detalhe}` : resultado.detalhe);
                fechar();
            } catch (e) {
                toast(e.message || "Falha ao tratar a ferida.", "erro");
            }
        });
    }
}

// Modal "Testar Infecção" por ferida (Etapa 5 do plano): substitui o
// antigo abrirModalTestarInfeccao (que rodava sobre um participante de
// combate solto). Só o Mestre abre (ver botaoTestarInfeccao em
// renderizarSaude), sempre sobre a ficha atualmente aberta na tela —
// não tem seletor de paciente porque a aba Saúde já está mostrando a
// ficha de um personagem específico. `testarInfeccaoFerida` (saude.js)
// já aplica a dificuldade final (base - modificador de itens) e marca
// infeccaoAtiva/infeccaoGarantida na ferida em caso de falha.
export function abrirModalTestarInfeccaoFerida(feridaId) {
    const ferida = estado.feridasCache.find(f => f.id === feridaId);
    if (!ferida) { toast("Essa ferida não existe mais.", "erro"); return; }
    const nomeFicha = estado.fichaAtual?.dados?.nome || estado.fichaAtualId;

    // Modificadores estruturados que miram "dificuldade:infeccao" (ver
    // regras.js, listaAlvosModificador): mesma ideia do checkbox de
    // Ocasião Especial já usado nas perícias, só que aplicado a essa
    // dificuldade em vez de somar na rolagem. O que já está permanente
    // (não-ocasional) ou já ligado no cadastro entra automaticamente na
    // conta; os "ocasionais" ganham um checkbox aqui no modal pra ligar/
    // desligar antes de rolar, sem precisar abrir o item/vantagem/
    // especialização de origem.
    const modificadoresPlanos = modificadoresAtuais();
    const somaAtual = somaModificadoresPara("dificuldade:infeccao", modificadoresPlanos);
    const ocasionaisInfeccao = modificadoresOcasionaisDoAlvo(estado.fichaAtual, "dificuldade:infeccao");
    const somaOcasionaisJaLigados = ocasionaisInfeccao.filter(o => o.ativo).reduce((acc, o) => acc + o.valor, 0);
    // Parte permanente = tudo que soma independente do checkbox (itens/
    // vantagens sem "Ocasião especial" marcada) — serve de base pra
    // recalcular ao vivo quando o Mestre mexe nos checkboxes abaixo, sem
    // precisar esperar o round-trip do Firebase.
    const basePermanenteInfeccao = somaAtual - somaOcasionaisJaLigados;

    // Itens de equipamento médico com efeito de infecção (Fase 5 do
    // plano de efeitos médicos) — reduz dificuldade e/ou isenta o teste
    // inteiro (ex.: Soro Fisiológico, Cicatrizador Dérmico).
    const itensMedicosInfeccao = itensMedicosParaInfeccao();

    let modal = document.getElementById("modal-testar-infeccao-ferida");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "modal-testar-infeccao-ferida";
        modal.className = "panel combate-painel-jogador";
        document.body.appendChild(modal);
    }
    const ocasionaisHtml = ocasionaisInfeccao.length ? `
        <div class="pericia-ocasionais" style="margin-top:10px;">
            ${ocasionaisInfeccao.map((o, idx) => {
                const efeito = o.valor >= 0 ? `reduz a dificuldade em ${o.valor}` : `aumenta a dificuldade em ${Math.abs(o.valor)}`;
                return `
                <label class="checkbox-inline pericia-ocasional-item" title="${escapeHtml(o.origem)} — só entra na conta enquanto marcado">
                    <input type="checkbox" class="infeccao-ocasional-check" data-idx="${idx}" ${o.ativo ? "checked" : ""}>
                    ${escapeHtml(o.origem)} (${efeito})
                </label>
            `;
            }).join("")}
        </div>
    ` : "";
    modal.innerHTML = `
        <div class="combate-painel-topo">
            <span class="eyebrow">Infecção — ${escapeHtml(nomeFicha)} — ${tituloTipoFerida(ferida.tipo)}${ferida.local ? ` (${tituloLocalFerida(ferida.local)})` : ""}</span>
            <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
        </div>
        <p class="hint">Manual: dificuldade 18 fixa pra tratamento malfeito/ambiente sujo (não isolar o ferimento, mãos/equipamento não esterilizados); ${DIFICULDADE_INFECCAO_MINIMA} a ${DIFICULDADE_INFECCAO_MAXIMA} pra ferimento profundo/grave, mesmo com tratamento adequado — esse teste se repete uma vez por cena até receber tratamento médico. Itens como Soro Fisiológico reduzem a dificuldade em -2.</p>
        ${itensMedicosInfeccao.length ? `
        <label style="display:block;margin-top:10px;">Usar item do inventário
            <select id="ferida-infeccao-item-medico" style="width:100%;">
                <option value="">— nenhum, preencher à mão —</option>
                ${itensMedicosInfeccao.map(({ id, item }) => {
                    const usos = Number.isFinite(Number(item.quantidade)) ? ` (${item.quantidade}x)` : "";
                    return `<option value="${id}">${escapeHtml(item.nome)}${usos}</option>`;
                }).join("")}
            </select>
            <span class="hint" style="display:block;">Escolher um item soma a redução de dificuldade dele ao modificador abaixo, ou isenta o teste inteiro se o item isentar infecção. Ao confirmar, desconta 1 uso do item (se ele tiver número limitado de usos).</span>
        </label>
        ` : ""}
        <label style="display:block;margin-top:10px;">Dificuldade base (${DIFICULDADE_INFECCAO_MINIMA}-${DIFICULDADE_INFECCAO_MAXIMA})
            <input type="number" id="ferida-infeccao-dificuldade" value="${DIFICULDADE_INFECCAO_MINIMA}" min="1" style="width:100%;">
        </label>
        <label style="display:block;margin-top:10px;">Modificador de itens/tratamento (ex: -2 com Soro Fisiológico)
            <input type="number" id="ferida-infeccao-modificador" value="${basePermanenteInfeccao + somaOcasionaisJaLigados}" style="width:100%;">
            <span class="hint" style="display:block;">Pré-preenchido a partir dos modificadores cadastrados na ficha (vantagens/especializações/itens mirando "Dificuldade: Resistir a Infecção") — ainda editável à mão se precisar ajustar.</span>
        </label>
        ${ocasionaisHtml}
        <label style="display:block;margin-top:10px;">Origem / observação
            <input type="text" id="ferida-infeccao-origem" placeholder="Ex: ferimento de bala no torso, tratado sem esterilizar" style="width:100%;">
        </label>
        <button type="button" class="btn-lime" id="btn-rolar-teste-infeccao-ferida" style="margin-top:14px;width:100%;">Rolar teste de Constituição</button>
    `;
    const fechar = () => modal.remove();
    modal.querySelector(".combate-fechar").addEventListener("click", fechar);

    const campoModificador = modal.querySelector("#ferida-infeccao-modificador");
    modal.querySelectorAll(".infeccao-ocasional-check").forEach(chk => {
        chk.addEventListener("change", () => {
            const o = ocasionaisInfeccao[Number(chk.dataset.idx)];
            o.ativo = chk.checked;
            // Persiste o toggle (mesma função usada pelas perícias — ver
            // alternarModificadorOcasional) e recalcula o campo na hora,
            // sem esperar o listener em tempo real re-renderizar a ficha.
            alternarModificadorOcasional(o, chk.checked);
            const somaOcasionaisAgora = ocasionaisInfeccao.filter(x => x.ativo).reduce((acc, x) => acc + x.valor, 0);
            campoModificador.value = basePermanenteInfeccao + somaOcasionaisAgora;
        });
    });

    // Select de item médico (só existe se itensMedicosInfeccao.length):
    // ao escolher, soma a redução ao campo de modificador já preenchido
    // e troca o texto do botão quando o item isenta o teste inteiro
    // (Fase 5.1 — nesse caso o clique não rola nada, só marca resistido
    // direto).
    const selectItemInfeccao = modal.querySelector("#ferida-infeccao-item-medico");
    const btnRolarInfeccao = modal.querySelector("#btn-rolar-teste-infeccao-ferida");
    const campoDificuldadeInfeccao = modal.querySelector("#ferida-infeccao-dificuldade");

    function itemInfeccaoSelecionado() {
        if (!selectItemInfeccao || !selectItemInfeccao.value) return null;
        return itensMedicosInfeccao.find(({ id }) => id === selectItemInfeccao.value) || null;
    }

    if (selectItemInfeccao) {
        selectItemInfeccao.addEventListener("change", () => {
            const escolhido = itemInfeccaoSelecionado();
            if (!escolhido) {
                btnRolarInfeccao.textContent = "Rolar teste de Constituição";
                return;
            }
            const { item, efeitos } = escolhido;
            if (efeitos.reducaoDificuldade) {
                campoModificador.value = Number(campoModificador.value || 0) + efeitos.reducaoDificuldade;
            }
            btnRolarInfeccao.textContent = efeitos.isentaInfeccao
                ? `Usar ${item.nome} (isenta o teste, sem rolar)`
                : "Rolar teste de Constituição";
        });
    }

    btnRolarInfeccao.addEventListener("click", async () => {
        const escolhido = itemInfeccaoSelecionado();
        const dificuldadeBase = Number(campoDificuldadeInfeccao.value) || DIFICULDADE_INFECCAO_MINIMA;
        const modificadorItens = Number(campoModificador.value) || 0;
        const origem = modal.querySelector("#ferida-infeccao-origem").value.trim() || "Complicação de ferimento";
        try {
            const resultado = (escolhido && escolhido.efeitos.isentaInfeccao)
                ? await isentarInfeccaoFerida(estado.fichaAtualId, feridaId, origem, escolhido.item.nome)
                : await testarInfeccaoFerida(estado.fichaAtualId, feridaId, dificuldadeBase, modificadorItens, origem);
            // Isenção não passa por rolagem — não tem resultado numérico
            // pra registrar como rolagem no log de dados, só o toast/
            // histórico (mesmo padrão do sucesso automático de item em
            // Tratar Ferida).
            if (resultado.bruto !== null) {
                await registrarRolagem({ quem: nomeFicha, modificador: resultado.modConstituicao, resultado: resultado.resultado, detalhe: resultado.detalhe });
            }
            if (escolhido) await decrementarItemMedico(escolhido.id);
            toast(resultado.detalhe, resultado.sucesso ? undefined : "erro");
            fechar();
        } catch (e) {
            toast(e.message || "Falha ao testar infecção.", "erro");
        }
    });
}
