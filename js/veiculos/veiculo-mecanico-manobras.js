// CHUVA DE NEON — veiculo-mecanico-manobras (recortado do antigo ficha.js)
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, update } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { dificuldadeUpgradeVeiculo, custoUpgradeVeiculo, custoReparoVeiculo, zerarDeterioracoesDoAtributoVeiculo, veiculoAtendeRequisitosManobra, resolverEfeitoManobra, pontosPorResultadoTesteFuga } from "./regras-veiculos-uso.js?v=20270101-concentracao1";
import { atributoEfetivoVeiculo, aplicarDanoVeiculo, pvMaxVeiculo } from "./regras-veiculos.js?v=20270101-concentracao1";
import { rotuloAtributoVeiculo, ATRIBUTOS_VEICULO, PERICIAS_MECANICO_VEICULO, MANOBRAS_VEICULO, buscarManobraVeiculo, bairroPerseguicao, tabelaPontuacaoFugaCadastrada } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { criarAcaoPendente } from "../mestre/pedidos-mestre.js?v=20270101-concentracao1";
import { registrarPontosPerseguicao } from "../mestre/banco-perseguicao.js?v=20270101-concentracao1";
import { toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { caminhoBase } from "../ficha/sincronizacao.js?v=20270101-concentracao1";
import { modificadoresAtuais, escapeHtml, penalidadeTestesAtual } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { modificadorDePericiaComPenalidade } from "../pericias/rolagem-testes.js?v=20270101-concentracao1";
import { rolarComPossibilidadeDeOcasionais } from "../pericias/ocasiao-especial.js?v=20270101-concentracao1";
import { materialDisponivelVeiculo, materiaisFaltantesVeiculo, consumirMateriaisVeiculo, motivoMecanicoVeiculoIndisponivel, textoCustoReferenciaVeiculo } from "./veiculo-cenario.js?v=20270101-concentracao1";
import { checarConsumoDeAcao } from "../combate/turnos-travas.js?v=20270101-concentracao1";


export function abrirModalMecanicoVeiculo(veiculoId, atributoKey, modo) {
    const v = estado.fichaAtual.veiculos && estado.fichaAtual.veiculos[veiculoId];
    if (!v) return;
    const atributos = v.atributos || {};
    const nivelAtual = Number(atributos[atributoKey]) || 0;
    const nivelAlvo = modo === "upgrade" ? Math.min(5, nivelAtual + 1) : nivelAtual;

    const custo = modo === "upgrade" ? custoUpgradeVeiculo(atributoKey, nivelAlvo) : custoReparoVeiculo(atributoKey, nivelAtual);
    const nivelKitNecessario = Math.max(1, nivelAlvo);
    const dificuldade = dificuldadeUpgradeVeiculo(nivelAlvo);
    const motivoBloqueado = motivoMecanicoVeiculoIndisponivel(custo, nivelKitNecessario, estado.fichaAtual);

    let modal = document.getElementById("modal-mecanico-veiculo");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "modal-mecanico-veiculo";
        modal.className = "panel combate-painel-jogador";
        document.body.appendChild(modal);
    }

    const materiaisHtml = (custo?.materiais || []).map(m => {
        const disponivel = materialDisponivelVeiculo(m.material, m.qualidade);
        const falta = disponivel < m.quantidade;
        return `<div class="receita-ingrediente-linha${falta ? " material-falta" : ""}">${m.quantidade}x ${escapeHtml(m.material)}${m.qualidade ? ` (${escapeHtml(m.qualidade)}+)` : ""} <span class="hint-inline">(tem ${disponivel})</span></div>`;
    }).join("") || (custo ? `<p class="hint">Essa entrada não pede materiais.</p>` : "");

    const periciasOpcoes = PERICIAS_MECANICO_VEICULO.map(p => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join("");

    modal.innerHTML = `
        <div class="combate-painel-topo">
            <span class="eyebrow">${modo === "upgrade" ? "Melhorar" : "Reparar"} — ${escapeHtml(v.nome || "veículo")}</span>
            <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
        </div>
        <h4>${escapeHtml(rotuloAtributoVeiculo(atributoKey))}${modo === "upgrade" ? ` — nível ${nivelAtual} → ${nivelAlvo}` : " — reparo (remove dano acumulado deste atributo)"}</h4>
        <p class="hint">Dificuldade do teste: ${dificuldade}. Kit de Ferramentas de Criação exigido: nível ${nivelKitNecessario}+.</p>
        ${custo ? `<p class="hint">${textoCustoReferenciaVeiculo(custo.preco, "os materiais abaixo são o que de fato é consumido")}</p>` : ""}
        <div id="mecanico-veiculo-materiais">${materiaisHtml}</div>
        ${motivoBloqueado ? `<p class="hint" style="color:var(--vermelho,#e05656);">${escapeHtml(motivoBloqueado)}</p>` : ""}
        <div class="modal-campo" style="margin-top:8px;">
            <label>Perícia a rolar</label>
            <select id="mecanico-veiculo-pericia">${periciasOpcoes}</select>
        </div>
        <div class="modal-btns">
            <button type="button" class="btn-lime" id="btn-confirmar-mecanico-veiculo" ${motivoBloqueado ? "disabled" : ""}>🎲 Rolar e ${modo === "upgrade" ? "Melhorar" : "Reparar"}</button>
        </div>
    `;
    modal.querySelector(".combate-fechar").addEventListener("click", () => modal.remove());
    const btnConfirmar = modal.querySelector("#btn-confirmar-mecanico-veiculo");
    if (btnConfirmar && !motivoBloqueado) {
        btnConfirmar.addEventListener("click", async () => {
            const nomePericia = modal.querySelector("#mecanico-veiculo-pericia")?.value || PERICIAS_MECANICO_VEICULO[0];
            modal.remove();
            await resolverMecanicoVeiculo(veiculoId, atributoKey, modo, custo, dificuldade, nomePericia);
        });
    }
    document.body.appendChild(modal);
}

// Confirma o teste: gasta os materiais (sucesso ou falha — mesma regra
// padrão de craft já usada no resto do sistema, ver resolverCriacaoReceita),
// rola d20 + perícia contra a dificuldade (rolarERegistrar já cuida do
// Log de Dados, toast e trava de turno/ação de combate) e só em caso de
// SUCESSO aplica o efeito mecânico: sobe o nível do atributo (upgrade)
// ou zera as deteriorações daquele atributo + restaura o PV ao máximo
// (reparo — manual pg. 39: "some quando o veículo é consertado").
async function resolverMecanicoVeiculo(veiculoId, atributoKey, modo, custo, dificuldade, nomePericia) {
    if (!estado.fichaAtual || !estado.fichaAtualId || !custo) return;
    const v = estado.fichaAtual.veiculos && estado.fichaAtual.veiculos[veiculoId];
    if (!v) return;

    // Guarda de turno/ação ANTES de gastar qualquer material — se a
    // ação estiver bloqueada (fora do turno em combate com iniciativa,
    // por exemplo), não faz sentido já ter torrado o material. A mesma
    // checagem roda de novo dentro de rolarERegistrar (nada muda entre
    // as duas chamadas, então o resultado é sempre o mesmo).
    if (!checarConsumoDeAcao(false, false)) return;

    // Reconfere no exato momento de confirmar — o card pode ter mudado
    // desde que o modal abriu (outro consumo em paralelo, por exemplo).
    const faltando = materiaisFaltantesVeiculo(custo.materiais);
    if (faltando.length) {
        toast(`Faltam materiais: ${faltando.map(f => `${Math.max(0, (Number(f.quantidade) || 0) - f.disponivel)}x ${f.material}`).join(", ")}`, "erro");
        return;
    }

    const modificadoresPlanos = modificadoresAtuais();
    const modificador = modificadorDePericiaComPenalidade(nomePericia, estado.fichaAtual.dados, estado.fichaAtual.pericias, modificadoresPlanos, penalidadeTestesAtual());

    // Materiais são gastos ao confirmar, sucesso ou falha — mesma regra
    // padrão de craft do sistema (ver resolverCriacaoReceita).
    await consumirMateriaisVeiculo(custo.materiais);

    const rotuloAtributo = rotuloAtributoVeiculo(atributoKey);
    const nivelAtualBase = Number((v.atributos || {})[atributoKey]) || 0;
    const rotuloAcao = modo === "upgrade"
        ? `Melhorar veículo: ${rotuloAtributo} (nível ${Math.min(5, nivelAtualBase + 1)})`
        : `Reparar veículo: ${rotuloAtributo}`;

    const resultado = await rolarComPossibilidadeDeOcasionais(`${rotuloAcao} (${nomePericia})`, `pericia:${nomePericia}`, modificador, false, dificuldade);
    if (!resultado) return;

    if (!resultado.sucesso) {
        toast(`Falhou — os materiais já foram gastos, mas ${modo === "upgrade" ? "o atributo não subiu de nível." : "o veículo continua danificado."}`, "erro");
        return;
    }

    if (modo === "upgrade") {
        const novoNivel = Math.min(5, nivelAtualBase + 1);
        await update(ref(db, `${caminhoBase()}/veiculos/${veiculoId}/atributos`), { [atributoKey]: novoNivel });
        toast(`✅ ${rotuloAtributo} subiu para o nível ${novoNivel}!`, "critico-acerto");
    } else {
        const deterioracoesRestantes = zerarDeterioracoesDoAtributoVeiculo(v.deterioracoes || [], atributoKey);
        await update(ref(db, `${caminhoBase()}/veiculos/${veiculoId}`), {
            deterioracoes: deterioracoesRestantes,
            pvAtual: null
        });
        toast(`✅ ${rotuloAtributo} reparado — dano acumulado removido.`, "critico-acerto");
    }
}

// ---------------------------------------------------------------------
// Reparo/Melhoria de veículo de OUTRO jogador (Fase 6 do plano — ver
// plano-veiculos-fase2.txt, seção "FASE 6"): variante de
// abrirModalMecanicoVeiculo/resolverMecanicoVeiculo (Fase 3) acima.
// Diferenças:
//   - o veículo de outro dono não aparece com o grid de atributos na
//     aba Cenário, então o próprio modal ganha um seletor de atributo
//     (Reparar: só os deteriorados; Melhorar: os 5, mostrando o nível
//     atual de cada um);
//   - quem gasta material e rola a perícia é sempre a ficha ATUANTE
//     (estado.fichaAtual, "mão de obra") — os helpers reaproveitados
//     (materiaisFaltantesVeiculo, consumirMateriaisVeiculo,
//     motivoMecanicoVeiculoIndisponivel...) já operam sobre estado.fichaAtual
//     por baixo, então funcionam sem alteração nenhuma aqui;
//   - em caso de SUCESSO não grava direto (o veículo não é seu): cria
//     uma acaoPendente ("melhorar_veiculo_terceiro" /
//     "reparar_veiculo_terceiro") pro Mestre confirmar — ver
//     criarAcaoPendente/confirmarAcaoPendente em mestre.js, que já sabe
//     tratar os dois tipos;
//   - falha: mesmo comportamento de sempre (material já foi gasto,
//     nada mais acontece, sem pendência).
// ---------------------------------------------------------------------
export function abrirModalMecanicoVeiculoTerceiro(fichaAlvoId, veiculoId, veiculoNomeFallback, modo) {
    if (estado.isMestre || !estado.fichaAtual || !estado.fichaAtualId) return;
    const fichaAlvo = estado.todasAsFichasCache[fichaAlvoId];
    const vAlvo = fichaAlvo && fichaAlvo.veiculos && fichaAlvo.veiculos[veiculoId];
    if (!vAlvo) { toast("Esse veículo não existe mais.", "erro"); return; }

    const atributosAlvo = vAlvo.atributos || {};
    const deterioracoesAlvo = vAlvo.deterioracoes || [];
    const atributosDeteriorados = new Set((deterioracoesAlvo || []).filter(d => d && d.valor > 0).map(d => d.atributo));
    const nomeVeiculo = vAlvo.nome || veiculoNomeFallback || "veículo";

    // Reparar sem nada deteriorado não faz sentido — nem abre o modal.
    const opcoesAtributo = modo === "upgrade" ? ATRIBUTOS_VEICULO : ATRIBUTOS_VEICULO.filter(chave => atributosDeteriorados.has(chave));
    if (!opcoesAtributo.length) {
        toast(`"${nomeVeiculo}" não tem dano acumulado pra reparar.`, "erro");
        return;
    }

    let modal = document.getElementById("modal-mecanico-veiculo-terceiro");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "modal-mecanico-veiculo-terceiro";
        modal.className = "panel combate-painel-jogador";
        document.body.appendChild(modal);
    }

    // Redesenha o conteúdo do modal quando o atributo escolhido no
    // seletor muda (custo/dificuldade/materiais são por atributo).
    const renderizarConteudo = (atributoKey) => {
        const nivelAtual = Number(atributosAlvo[atributoKey]) || 0;
        const nivelAlvo = modo === "upgrade" ? Math.min(5, nivelAtual + 1) : nivelAtual;
        const custo = modo === "upgrade" ? custoUpgradeVeiculo(atributoKey, nivelAlvo) : custoReparoVeiculo(atributoKey, nivelAtual);
        const nivelKitNecessario = Math.max(1, nivelAlvo);
        const dificuldade = dificuldadeUpgradeVeiculo(nivelAlvo);
        const motivoBloqueado = motivoMecanicoVeiculoIndisponivel(custo, nivelKitNecessario, estado.fichaAtual);

        const materiaisHtml = (custo?.materiais || []).map(m => {
            const disponivel = materialDisponivelVeiculo(m.material, m.qualidade);
            const falta = disponivel < m.quantidade;
            return `<div class="receita-ingrediente-linha${falta ? " material-falta" : ""}">${m.quantidade}x ${escapeHtml(m.material)}${m.qualidade ? ` (${escapeHtml(m.qualidade)}+)` : ""} <span class="hint-inline">(tem ${disponivel})</span></div>`;
        }).join("") || (custo ? `<p class="hint">Essa entrada não pede materiais.</p>` : "");

        const periciasOpcoes = PERICIAS_MECANICO_VEICULO.map(p => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join("");
        const atributoOpcoes = opcoesAtributo.map(chave => `<option value="${chave}" ${chave === atributoKey ? "selected" : ""}>${escapeHtml(rotuloAtributoVeiculo(chave))}${modo === "upgrade" ? ` (nível ${Number(atributosAlvo[chave]) || 0})` : ""}</option>`).join("");

        modal.innerHTML = `
            <div class="combate-painel-topo">
                <span class="eyebrow">${modo === "upgrade" ? "Melhorar" : "Reparar"} — ${escapeHtml(nomeVeiculo)} <span class="hint-inline">(veículo de terceiro)</span></span>
                <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
            </div>
            <div class="modal-campo">
                <label>Atributo</label>
                <select id="mecanico-veiculo-terceiro-atributo">${atributoOpcoes}</select>
            </div>
            <h4>${escapeHtml(rotuloAtributoVeiculo(atributoKey))}${modo === "upgrade" ? ` — nível ${nivelAtual} → ${nivelAlvo}` : " — reparo (remove dano acumulado deste atributo)"}</h4>
            <p class="hint">Dificuldade do teste: ${dificuldade}. Kit de Ferramentas de Criação exigido: nível ${nivelKitNecessario}+.</p>
            ${custo ? `<p class="hint">${textoCustoReferenciaVeiculo(custo.preco, "os materiais abaixo são o que de fato é consumido do SEU inventário")}</p>` : ""}
            <div id="mecanico-veiculo-terceiro-materiais">${materiaisHtml}</div>
            ${motivoBloqueado ? `<p class="hint" style="color:var(--vermelho,#e05656);">${escapeHtml(motivoBloqueado)}</p>` : ""}
            <div class="modal-campo" style="margin-top:8px;">
                <label>Perícia a rolar</label>
                <select id="mecanico-veiculo-terceiro-pericia">${periciasOpcoes}</select>
            </div>
            <p class="hint">O veículo não é seu — em caso de sucesso, o efeito vira um pedido pro Mestre confirmar antes de valer.</p>
            <div class="modal-btns">
                <button type="button" class="btn-lime" id="btn-confirmar-mecanico-veiculo-terceiro" ${motivoBloqueado ? "disabled" : ""}>🎲 Rolar e ${modo === "upgrade" ? "Melhorar" : "Reparar"}</button>
            </div>
        `;
        modal.querySelector(".combate-fechar").addEventListener("click", () => modal.remove());
        modal.querySelector("#mecanico-veiculo-terceiro-atributo").addEventListener("change", (e) => renderizarConteudo(e.target.value));
        const btnConfirmar = modal.querySelector("#btn-confirmar-mecanico-veiculo-terceiro");
        if (btnConfirmar && !motivoBloqueado) {
            btnConfirmar.addEventListener("click", async () => {
                const nomePericia = modal.querySelector("#mecanico-veiculo-terceiro-pericia")?.value || PERICIAS_MECANICO_VEICULO[0];
                modal.remove();
                await resolverMecanicoVeiculoTerceiro(fichaAlvoId, veiculoId, nomeVeiculo, atributoKey, modo, custo, dificuldade, nomePericia);
            });
        }
    };

    renderizarConteudo(opcoesAtributo[0]);
    document.body.appendChild(modal);
}

// Confirma o teste: mesma regra padrão de craft do sistema (material
// gasto sempre, sucesso ou falha) e mesma rolagem d20 + perícia contra
// a dificuldade de resolverMecanicoVeiculo (Fase 3) — a diferença toda
// está em NÃO aplicar o efeito direto no sucesso, e sim empurrar pra
// fila do Mestre (ver comentário da seção acima).
async function resolverMecanicoVeiculoTerceiro(fichaAlvoId, veiculoId, veiculoNome, atributoKey, modo, custo, dificuldade, nomePericia) {
    if (!estado.fichaAtual || !estado.fichaAtualId || !custo) return;

    if (!checarConsumoDeAcao(false, false)) return;

    const faltando = materiaisFaltantesVeiculo(custo.materiais);
    if (faltando.length) {
        toast(`Faltam materiais: ${faltando.map(f => `${Math.max(0, (Number(f.quantidade) || 0) - f.disponivel)}x ${f.material}`).join(", ")}`, "erro");
        return;
    }

    const modificadoresPlanos = modificadoresAtuais();
    const modificador = modificadorDePericiaComPenalidade(nomePericia, estado.fichaAtual.dados, estado.fichaAtual.pericias, modificadoresPlanos, penalidadeTestesAtual());

    // Materiais são gastos do inventário de quem está atuando
    // (estado.fichaAtual), sucesso ou falha — mesma regra padrão de craft.
    await consumirMateriaisVeiculo(custo.materiais);

    const rotuloAtributo = rotuloAtributoVeiculo(atributoKey);
    const rotuloAcao = modo === "upgrade"
        ? `Melhorar veículo de terceiro: "${veiculoNome}" — ${rotuloAtributo}`
        : `Reparar veículo de terceiro: "${veiculoNome}" — ${rotuloAtributo}`;

    const resultado = await rolarComPossibilidadeDeOcasionais(`${rotuloAcao} (${nomePericia})`, `pericia:${nomePericia}`, modificador, false, dificuldade);
    if (!resultado) return;

    if (!resultado.sucesso) {
        toast(`Falhou — os materiais já foram gastos, mas "${veiculoNome}" continua como estava.`, "erro");
        return;
    }

    const nomeJogador = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || estado.fichaAtualId;
    await criarAcaoPendente({
        tipo: modo === "upgrade" ? "melhorar_veiculo_terceiro" : "reparar_veiculo_terceiro",
        fichaId: estado.fichaAtualId,
        nomeJogador,
        detalhe: `${nomeJogador} ${modo === "upgrade" ? "melhorou" : "reparou"} "${veiculoNome}" (${rotuloAtributo}) com sucesso — aguardando confirmação do Mestre.`,
        payload: { fichaAlvoId, veiculoId, atributoKey, veiculoNome }
    });
    toast(`✅ Sucesso! Pedido enviado ao Mestre pra aplicar em "${veiculoNome}".`, "critico-acerto");
}

// =====================================================================
// MANOBRAS DE VEÍCULO (manual pg. 41) — Fase 4 do plano (ver
// plano-veiculos-fase2.txt, seção "FASE 4"). Catálogo em
// MANOBRAS_VEICULO (dados-manual.js); requisitos/efeito automático em
// veiculoAtendeRequisitosManobra/resolverEfeitoManobra (regras.js).
// =====================================================================

// Mestre limpa os bônus temporários de manobra ("por uma cena") do
// veículo — sem cron job, mesmo espírito simples de outros bônus "por
// uma cena" do sistema (ver comentário em bonusBadgeHtml acima).
export async function limparBonusTemporariosVeiculo(veiculoId) {
    if (!estado.isMestre || !estado.fichaAtual || !estado.fichaAtualId) return;
    const v = estado.fichaAtual.veiculos && estado.fichaAtual.veiculos[veiculoId];
    if (!v) return;
    await update(ref(db, `${caminhoBase()}/veiculos/${veiculoId}`), { bonusTemporarios: [] });
    toast(`Bônus temporários de "${v.nome || "veículo"}" limpos.`);
}

// Abre o modal com o catálogo das 8 manobras (MANOBRAS_VEICULO),
// mostrando pra cada uma requisitos/dificuldade e se o veículo atende
// (cinza + tooltip com o que falta, senão). Manobras com `dificuldade`
// null (Cavalo de Pau, Drift, Retorno — o manual não fixa um valor)
// ganham um campo numérico pra digitar a dificuldade combinada na mesa
// antes de liberar o botão de rolar.
// `perseguicaoContext` ({ participanteId, lado }), quando informado
// (Fase 7d — ver botão "🏁 Manobra" dentro do bloco "Perseguição em
// andamento" em renderizarCenarios), sinaliza que esta rolagem de
// Manobra está substituindo o "Testar Dirigir Veículos" da volta atual
// — o resultado vira pontuação da perseguição (registrarPontosPerseguicao)
// além do efeito mecânico normal da manobra, ver resolverManobraVeiculo.
export function abrirModalManobraVeiculo(veiculoId, perseguicaoContext = null) {
    if (estado.isMestre || !estado.fichaAtual || !estado.fichaAtualId) return;
    const v = estado.fichaAtual.veiculos && estado.fichaAtual.veiculos[veiculoId];
    if (!v) return;
    const atributos = v.atributos || {};
    const deterioracoes = v.deterioracoes || [];
    const bonusTemporarios = v.bonusTemporarios || [];

    let modal = document.getElementById("modal-manobra-veiculo");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "modal-manobra-veiculo";
        modal.className = "panel combate-painel-jogador";
        document.body.appendChild(modal);
    }

    const linhasHtml = MANOBRAS_VEICULO.map(m => {
        const check = veiculoAtendeRequisitosManobra(atributos, deterioracoes, bonusTemporarios, m);
        const requisitosTexto = Object.entries(m.requisitos || {})
            .map(([chave, minimo]) => `${rotuloAtributoVeiculo(chave)} ${minimo}`)
            .join(", ");
        const faltandoTexto = check.faltando
            .map(f => `${rotuloAtributoVeiculo(f.atributo)} ${f.atual}/${f.necessario}`)
            .join(", ");
        const dificuldadeCampoHtml = m.dificuldade === null
            ? `<input type="number" class="veiculo-manobra-dificuldade-input" data-manobra-dificuldade min="1" step="1" placeholder="Dificuldade (combine com o Mestre)">`
            : `<span class="hint-inline">Dificuldade ${m.dificuldade}</span>`;
        return `
            <div class="veiculo-manobra-linha${check.atende ? "" : " desabilitada"}" data-manobra-chave="${m.chave}">
                <div class="veiculo-manobra-linha-topo">
                    <strong>${escapeHtml(m.nome)}</strong>
                    <span class="hint-inline">Turnos: ${escapeHtml(m.turnos)}</span>
                </div>
                <p class="hint">${escapeHtml(m.descricao)}</p>
                <p class="hint-inline">Requisitos: ${escapeHtml(requisitosTexto)}${m.requisitoExtra ? ` · ⚠️ ${escapeHtml(m.requisitoExtra)}` : ""}</p>
                ${!check.atende ? `<p class="hint" style="color:var(--vermelho,#e05656);">Faltando: ${escapeHtml(faltandoTexto)}</p>` : ""}
                <div class="veiculo-manobra-linha-acoes">
                    ${dificuldadeCampoHtml}
                    <button type="button" class="btn-lime veiculo-manobra-rolar-btn" data-manobra-rolar ${check.atende ? "" : "disabled"}>🎲 Rolar Dirigir Veículos</button>
                </div>
            </div>
        `;
    }).join("");

    modal.innerHTML = `
        <div class="combate-painel-topo">
            <span class="eyebrow">Manobra — ${escapeHtml(v.nome || "veículo")}</span>
            <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
        </div>
        <p class="hint">${perseguicaoContext
            ? "Escolha uma manobra e role Dirigir Veículos contra a dificuldade indicada. Esta rolagem está substituindo o \"Testar Dirigir Veículos\" da volta atual — além do efeito mecânico da manobra, o resultado também vira pontuação na Corrida/Perseguição."
            : "Escolha uma manobra e role Dirigir Veículos contra a dificuldade indicada. Sem uma Corrida/Perseguição formal em andamento, é uma rolagem livre — o efeito mecânico ainda se aplica, mas não conta pontuação."}</p>
        <div class="veiculo-manobra-lista">${linhasHtml}</div>
    `;
    modal.querySelector(".combate-fechar").addEventListener("click", () => modal.remove());
    modal.querySelectorAll("[data-manobra-rolar]:not([disabled])").forEach(btn => {
        btn.addEventListener("click", async () => {
            const linha = btn.closest("[data-manobra-chave]");
            const chave = linha.dataset.manobraChave;
            const manobra = buscarManobraVeiculo(chave);
            let dificuldade = manobra.dificuldade;
            if (dificuldade === null) {
                const input = linha.querySelector("[data-manobra-dificuldade]");
                dificuldade = Number(input?.value);
                if (!Number.isFinite(dificuldade) || dificuldade <= 0) {
                    toast("Digite a dificuldade combinada com o Mestre antes de rolar.", "erro");
                    return;
                }
            }
            modal.remove();
            await resolverManobraVeiculo(veiculoId, chave, dificuldade, perseguicaoContext);
        });
    });
    document.body.appendChild(modal);
}

// Rola Dirigir Veículos contra a dificuldade da manobra (rolarERegistrar
// já cuida do Log de Dados, toast de sucesso/falha e trava de turno/
// ação de combate) e aplica o efeito mecânico automático, se a manobra
// tiver um (resolverEfeitoManobra, regras.js — hoje só Cavalo de Pau e
// Drift): dano vai direto pro veículo do PRÓPRIO piloto (mesma regra
// "1/10 ou 1/3 do total de PV", sem redução de Proteção por cima — ver
// comentário de aplicarDanoVeiculo/pularReducao), bônus vira uma nova
// entrada em bonusTemporarios. As demais manobras só mostram o texto
// do efeito (Grau, Corredor, Arranque(Comum), Totozinho, Retorno) —
// ver comentário de MANOBRAS_VEICULO (dados-manual.js) sobre por que
// elas não têm efeito automatizável.
//
// `perseguicaoContext` ({ participanteId, lado }) — Fase 7d: quando
// informado (manobra rolada de dentro do bloco "Perseguição em
// andamento"), soma a penalidadePerseguidor do bairro no modificador
// (mesma regra de testarDirigirVeiculosPerseguicao) e, depois de
// aplicar o efeito mecânico normal, também converte o resultado bruto
// em pontos (pontosPorResultadoTesteFuga, igual ao teste padrão) e
// registra via registrarPontosPerseguicao — a manobra passa a VALER
// como a ação da volta, no lugar de "Testar Dirigir Veículos".
async function resolverManobraVeiculo(veiculoId, manobraChave, dificuldade, perseguicaoContext = null) {
    if (!estado.fichaAtual || !estado.fichaAtualId) return;
    const v = estado.fichaAtual.veiculos && estado.fichaAtual.veiculos[veiculoId];
    if (!v) return;
    const manobra = buscarManobraVeiculo(manobraChave);
    if (!manobra) return;

    const modificadoresPlanos = modificadoresAtuais();
    let modificador = modificadorDePericiaComPenalidade("Dirigir Veículos", estado.fichaAtual.dados, estado.fichaAtual.pericias, modificadoresPlanos, penalidadeTestesAtual());

    let bairroPerseguicaoAtual = null;
    if (perseguicaoContext) {
        bairroPerseguicaoAtual = bairroPerseguicao(estado.perseguicaoAtivaCache.bairro);
        if (bairroPerseguicaoAtual && perseguicaoContext.lado === "perseguidor") {
            modificador += Number(bairroPerseguicaoAtual.penalidadePerseguidor) || 0;
        }
    }

    const resultado = await rolarComPossibilidadeDeOcasionais(`Manobra: ${manobra.nome} (Dirigir Veículos)${perseguicaoContext ? ` — Perseguição, volta ${estado.perseguicaoAtivaCache.voltaAtual || 1}` : ""}`, "pericia:Dirigir Veículos", modificador, false, dificuldade);
    if (!resultado) return;

    const textoEfeito = resultado.criticoNegativo && manobra.efeitoFalhaCritica
        ? manobra.efeitoFalhaCritica
        : (resultado.sucesso ? manobra.efeitoSucesso : (manobra.efeitoFalha || manobra.efeitoFalhaCritica || ""));

    const efeito = resolverEfeitoManobra(manobra, resultado);
    if (efeito.tipo === "dano") {
        const atributosAtuais = v.atributos || {};
        const deterioracoesAtuais = v.deterioracoes || [];
        const bonusAtuais = v.bonusTemporarios || [];
        const protecaoEfetiva = atributoEfetivoVeiculo("protecao", atributosAtuais, deterioracoesAtuais, bonusAtuais);
        const pvMaximo = pvMaxVeiculo(protecaoEfetiva);
        const danoValor = Math.floor((Number(efeito.fracaoDano) || 0) * pvMaximo);
        const resultadoDano = aplicarDanoVeiculo(v, danoValor, null, true);
        await update(ref(db, `${caminhoBase()}/veiculos/${veiculoId}`), {
            pvAtual: resultadoDano.pvAtualDepois,
            deterioracoes: resultadoDano.deterioracoesResultantes
        });
        let notaDeterioracao = "";
        if (resultadoDano.novosQuintosCruzados > 0) {
            notaDeterioracao = ` ⚠️ Cruzou ${resultadoDano.novosQuintosCruzados} quinto(s) do PV máximo — -1 Proteção e -1 ${rotuloAtributoVeiculo(resultadoDano.atributoDeteriorado)} aplicados.`;
        }
        toast(`${textoEfeito} (${danoValor} de dano — ${resultadoDano.pvAtualDepois}/${resultadoDano.pvMaximo} PV).${notaDeterioracao}`, resultado.sucesso ? "ok" : "erro");
    } else if (efeito.tipo === "bonusTemporario") {
        const novoBonus = { atributo: efeito.atributo, valor: Number(efeito.valor) || 0, motivo: manobra.nome, criadoEm: Date.now() };
        const bonusAtuais = v.bonusTemporarios || [];
        await update(ref(db, `${caminhoBase()}/veiculos/${veiculoId}`), { bonusTemporarios: [...bonusAtuais, novoBonus] });
        toast(`${textoEfeito}`, "critico-acerto");
    } else {
        toast(textoEfeito || `Manobra "${manobra.nome}" resolvida.`, resultado.sucesso ? "ok" : "erro");
    }

    // Fase 7d: além do efeito mecânico acima, converte o resultado em
    // pontuação da volta quando a manobra foi rolada dentro de uma
    // perseguição ativa.
    if (perseguicaoContext) {
        if (!tabelaPontuacaoFugaCadastrada()) {
            toast("Manobra resolvida, mas a tabela de pontuação da perseguição ainda não está cadastrada — nenhum ponto de corrida aplicado.", "erro");
            return;
        }
        const pontos = pontosPorResultadoTesteFuga(resultado.resultado);
        if (pontos === null) {
            toast(`Manobra resolvida (resultado ${resultado.resultado}), mas a tabela de pontuação ainda não tem faixas cadastradas — nenhum ponto de corrida aplicado.`, "erro");
            return;
        }
        try {
            await registrarPontosPerseguicao(perseguicaoContext.participanteId, pontos, resultado.resultado, `Manobra: ${manobra.nome}`);
            toast(`+${pontos} ponto(s) na perseguição (Manobra: ${manobra.nome}, resultado ${resultado.resultado}).`, pontos > 0 ? "ok" : "erro");
        } catch (err) {
            console.error(err);
            toast(err && err.message ? err.message : "Falha ao registrar pontos da manobra na perseguição.", "erro");
        }
    }
}
