// CHUVA DE NEON — veiculo-acessorios (recortado do antigo ficha.js)
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, update } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { slotsAcessoriosLivres, podeInstalarAcessorio } from "./regras-veiculos.js?v=20270101-concentracao1";
import { efeitoOleoVeiculo, efeitoCospePregoVeiculo, itensArmaInstaladosEmVeiculo, instalarArmaNoVeiculo } from "./regras-veiculos-uso.js?v=20270101-concentracao1";
import { ehArma, CATALOGO_ACESSORIOS_VEICULO, buscarAcessorioVeiculo } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { aparecerVeiculoNoCenario, removerVeiculoDoCenario } from "../mestre/banco-cenarios.js?v=20270101-concentracao1";
import { toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { caminhoBase } from "../ficha/sincronizacao.js?v=20270101-concentracao1";
import { modificadoresAtuais, escapeHtml, penalidadeTestesAtual, penalidadeEnergiaParaPericia } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { modificadorDePericiaComPenalidade } from "../pericias/rolagem-testes.js?v=20270101-concentracao1";
import { rolarComPossibilidadeDeOcasionais } from "../pericias/ocasiao-especial.js?v=20270101-concentracao1";
import { cenarioAtualDoPersonagem } from "../saude/implantes-cirurgia.js?v=20270101-concentracao1";


// ---------------------------------------------------------------------
// COMBATE
// ---------------------------------------------------------------------
// renderizarCombate e renderizarManobrasCombate (aba "Combate",
// exibição) foram movidos pra abas/combate.js no Passo 22 do plano
// de modularização. Ver docs/estado-compartilhado.md e
// plano-modularizacao-ficha-js.txt.

// Toggle "Aparecer no Cenário" / "Remover do Cenário" (Fase 6 do plano —
// ver plano-veiculos-fase2.txt, seção "FASE 6"): grava/apaga o ponteiro
// em cenarios/{id}/veiculos e o cenarioId/cenarioEntryId espelhado no
// próprio veículo numa transação simples de update duplo (mesmo espírito
// de salvarVeiculoDoModal pra chave) — feito em mestre.js
// (aparecerVeiculoNoCenario/removerVeiculoDoCenario) pra escrever os dois
// nós juntos.
export async function alternarVeiculoNoCenario(veiculoId, acao) {
    if (!estado.fichaAtual || !estado.fichaAtualId || estado.isMestre) return;
    const v = estado.fichaAtual.veiculos && estado.fichaAtual.veiculos[veiculoId];
    if (!v) return;
    if (acao === "remover") {
        if (!v.cenarioId) return;
        await removerVeiculoDoCenario(v.cenarioId, v.cenarioEntryId, estado.fichaAtualId, veiculoId);
        toast(`"${v.nome || "Veículo"}" removido do cenário.`);
        return;
    }
    const cenario = cenarioAtualDoPersonagem();
    if (!cenario) { toast("Você não está em nenhum cenário no momento.", "erro"); return; }
    await aparecerVeiculoNoCenario(cenario.id, estado.fichaAtualId, veiculoId);
    toast(`"${v.nome || "Veículo"}" agora está presente em "${cenario.titulo}".`);
}

// ---------------------------------------------------------------------
// ACESSÓRIOS DE VEÍCULO (manual pg. 37-38) — Fase 5b do plano (ver
// plano-acessorios-veiculo.txt, seção "FASE 5b").
// ---------------------------------------------------------------------

// Modal "+ Instalar Acessório": lista o catálogo inteiro
// (CATALOGO_ACESSORIOS_VEICULO), cinza os que não cabem no slot livre
// atual (podeInstalarAcessorio, regras.js) e os que já estão instalados
// (não dá pra instalar o mesmo acessório duas vezes — cada um do
// catálogo é único no veículo, mesmo espírito de um item físico só
// existir uma vez). Sem custo em CN$ — ver nota da Fase 5a/5b sobre
// preço não publicado no manual; o Mestre cobra manualmente se quiser.
export function abrirModalInstalarAcessorioVeiculo(veiculoId) {
    if (estado.isMestre || !estado.fichaAtual || !estado.fichaAtualId) return;
    const v = estado.fichaAtual.veiculos && estado.fichaAtual.veiculos[veiculoId];
    if (!v) return;

    let modal = document.getElementById("modal-instalar-acessorio-veiculo");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "modal-instalar-acessorio-veiculo";
        modal.className = "panel combate-painel-jogador";
        document.body.appendChild(modal);
    }

    // Fase 5c: armas montadas (item.instaladoEmVeiculoId) também
    // ocupam slot — precisa entrar aqui, senão o modal deixaria
    // instalar um acessório passivo por cima de um slot já tomado por
    // uma Torreta Tática, por exemplo.
    const itensArmaInstalados = itensArmaInstaladosEmVeiculo(estado.fichaAtual.inventario, veiculoId);
    const jaInstaladas = new Set((v.acessoriosInstalados || []).map(a => a.key));
    const linhasHtml = CATALOGO_ACESSORIOS_VEICULO.map(cat => {
        const jaTem = jaInstaladas.has(cat.key);
        const cabe = !jaTem && podeInstalarAcessorio(v, cat, itensArmaInstalados);
        const motivo = jaTem ? "Já instalado neste veículo." : (!cabe ? "Não há slots livres suficientes." : "");
        return `
            <div class="veiculo-acessorio-linha${cabe ? "" : " desabilitada"}" data-acessorio-key="${cat.key}">
                <div class="veiculo-acessorio-linha-topo">
                    <strong>${escapeHtml(cat.nome)}</strong>
                    <span class="hint-inline">${cat.nivel} slot(s)</span>
                </div>
                <p class="hint">${escapeHtml(cat.descricao)}</p>
                <div class="veiculo-acessorio-linha-acoes">
                    <button type="button" class="btn-lime veiculo-acessorio-instalar-confirmar-btn" data-instalar-confirmar ${cabe ? "" : "disabled"} title="${escapeHtml(motivo)}">Instalar</button>
                </div>
            </div>
        `;
    }).join("");

    modal.innerHTML = `
        <div class="combate-painel-topo">
            <span class="eyebrow">Instalar Acessório — ${escapeHtml(v.nome || "veículo")}</span>
            <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
        </div>
        <p class="hint">Slots livres: ${slotsAcessoriosLivres(v, itensArmaInstalados)}. Sem preço publicado no manual pra nenhum destes — combine o custo com o Mestre.</p>
        <div class="veiculo-manobra-lista">${linhasHtml}</div>
    `;
    modal.querySelector(".combate-fechar").addEventListener("click", () => modal.remove());
    modal.querySelectorAll("[data-instalar-confirmar]:not([disabled])").forEach(btn => {
        btn.addEventListener("click", async () => {
            const key = btn.closest("[data-acessorio-key]").dataset.acessorioKey;
            modal.remove();
            await instalarAcessorioVeiculo(veiculoId, key);
        });
    });
    document.body.appendChild(modal);
}

async function instalarAcessorioVeiculo(veiculoId, key) {
    if (!estado.fichaAtual || !estado.fichaAtualId) return;
    const v = estado.fichaAtual.veiculos && estado.fichaAtual.veiculos[veiculoId];
    if (!v) return;
    const cat = buscarAcessorioVeiculo(key);
    if (!cat) return;
    // Fase 5c: mesma correção acima — considera as armas já montadas
    // antes de confirmar que o slot cabe.
    const itensArmaInstalados = itensArmaInstaladosEmVeiculo(estado.fichaAtual.inventario, veiculoId);
    if (!podeInstalarAcessorio(v, cat, itensArmaInstalados)) { toast("Não há slots livres suficientes.", "erro"); return; }
    const atuais = v.acessoriosInstalados || [];
    if (atuais.some(a => a.key === key)) { toast("Este acessório já está instalado.", "erro"); return; }
    const nova = { key, instaladoEm: Date.now(), usadoNestaCena: false };
    await update(ref(db, `${caminhoBase()}/veiculos/${veiculoId}`), { acessoriosInstalados: [...atuais, nova] });
    toast(`"${cat.nome}" instalado em "${v.nome || "veículo"}".`, "ok");
}

// Remove e libera o slot na hora — sem custo/aprovação, mesmo espírito
// livre de Trancar/Destrancar (o item físico só volta a existir "solto"
// narrativamente, não vira item de inventário — mesma régua de upgrade
// de atributo, que também não devolve material ao desfazer).
export async function removerAcessorioVeiculo(veiculoId, key) {
    if (!estado.fichaAtual || !estado.fichaAtualId) return;
    const v = estado.fichaAtual.veiculos && estado.fichaAtual.veiculos[veiculoId];
    if (!v) return;
    const cat = buscarAcessorioVeiculo(key);
    const atuais = v.acessoriosInstalados || [];
    await update(ref(db, `${caminhoBase()}/veiculos/${veiculoId}`), { acessoriosInstalados: atuais.filter(a => a.key !== key) });
    toast(`"${cat ? cat.nome : key}" removido — slot liberado.`, "ok");
}

// "🎲 Testar" (mecanica === "teste_dif_fixa"): rola a perícia do
// próprio acessório (periciaTeste) contra a dificuldade fixa dele
// (dificuldade) — mesmo rolarERegistrar de qualquer outra rolagem de
// perícia solta. Pra Óleo/Cospe Prego, ESTA rolagem representa "você
// mesmo testando" (ex.: fugindo de um perseguidor NPC que o Mestre
// resolve à parte) — quando o alvo é outro personagem jogador, o
// próprio alvo rola Dirigir Veículos na ficha DELE contra esta mesma
// dificuldade (mostrada no botão) e o Mestre aplica
// efeitoOleoVeiculo/efeitoCospePregoVeiculo (regras.js) manualmente
// sobre o veículo de quem perseguiu — ver comentário dessas funções em
// regras.js pro motivo de não automatizar isso daqui.
export async function testarAcessorioVeiculo(veiculoId, key) {
    if (estado.isMestre || !estado.fichaAtual || !estado.fichaAtualId) return;
    const cat = buscarAcessorioVeiculo(key);
    if (!cat || cat.mecanica !== "teste_dif_fixa") return;
    const modificadoresPlanos = modificadoresAtuais();
    const modificador = modificadorDePericiaComPenalidade(cat.periciaTeste, estado.fichaAtual.dados, estado.fichaAtual.pericias, modificadoresPlanos, penalidadeTestesAtual() + penalidadeEnergiaParaPericia(cat.periciaTeste));
    const resultado = await rolarComPossibilidadeDeOcasionais(`${cat.nome} (${cat.periciaTeste})`, `pericia:${cat.periciaTeste}`, modificador, false, cat.dificuldade);
    if (!resultado) return;

    if (key === "oleo") {
        const efeito = efeitoOleoVeiculo(resultado.resultado);
        toast(efeito.sucesso ? "Sucesso — o Óleo não pegou desta vez." : "Falhou — -2 Controle por 1 turno pra quem tentou passar (aplique manualmente no veículo do perseguidor).", efeito.sucesso ? "ok" : "erro");
    } else if (key === "cospe-prego") {
        const efeito = efeitoCospePregoVeiculo(resultado.resultado);
        if (efeito.sucesso) {
            toast("Sucesso — passou pelos pregos sem problema.", "ok");
        } else {
            toast(`Falhou — -3 Controle por 1 turno${efeito.perseguidorDeixadoParaTras ? " e pode ser considerado deixado pra trás" : ""} (aplique manualmente no veículo do perseguidor).`, "erro");
        }
    }
}

// "✅ Usar" (mecanica === "uma_vez_por_cena", ex.: IA de Bordo, Lança
// Fumaça): marca usadoNestaCena — sem rolagem, é só um efeito narrativo
// já descrito no texto do acessório. Mestre reseta ao trocar de cena
// (ver resetarUsosAcessoriosVeiculo abaixo).
export async function usarAcessorioVeiculo(veiculoId, key) {
    if (estado.isMestre || !estado.fichaAtual || !estado.fichaAtualId) return;
    const v = estado.fichaAtual.veiculos && estado.fichaAtual.veiculos[veiculoId];
    if (!v) return;
    const cat = buscarAcessorioVeiculo(key);
    if (!cat) return;
    const atuais = v.acessoriosInstalados || [];
    if (!atuais.some(a => a.key === key)) return;
    const atualizados = atuais.map(a => a.key === key ? { ...a, usadoNestaCena: true } : a);
    await update(ref(db, `${caminhoBase()}/veiculos/${veiculoId}`), { acessoriosInstalados: atualizados });
    toast(`"${cat.nome}" usado — ${cat.descricao}`, "ok");
}

// Mestre reseta todos os usos "uma vez por cena" do veículo de uma vez
// (troca de cena) — mesmo espírito de limparBonusTemporariosVeiculo.
export async function resetarUsosAcessoriosVeiculo(veiculoId) {
    if (!estado.isMestre || !estado.fichaAtual || !estado.fichaAtualId) return;
    const v = estado.fichaAtual.veiculos && estado.fichaAtual.veiculos[veiculoId];
    if (!v) return;
    const atuais = v.acessoriosInstalados || [];
    const atualizados = atuais.map(a => ({ ...a, usadoNestaCena: false }));
    await update(ref(db, `${caminhoBase()}/veiculos/${veiculoId}`), { acessoriosInstalados: atualizados });
    toast(`Usos "por cena" de "${v.nome || "veículo"}" resetados.`);
}

// ---------------------------------------------------------------------
// ACESSÓRIOS-ARMA DE VEÍCULO (Truck Pistol, Metralhadora de Teto,
// Torreta Tática — manual pg. 37-38) — Fase 5c do plano (ver
// plano-acessorios-veiculo.txt, seção "FASE 5c"). Nenhuma mecânica nova
// de disparo aqui — só o ponteiro item→veículo e o controle de slot em
// cima dele; disparar é o mesmo "🎯 Disparar" que chama iniciarUsoItem,
// já wired em renderizarVeiculos.
// ---------------------------------------------------------------------

// Modal "+ Instalar Arma do Inventário": lista as armas (tag "arma") da
// PRÓPRIA ficha que ainda não estão montadas em nenhum veículo, cinza as
// que não cabem no slot livre atual deste veículo (instalarArmaNoVeiculo,
// regras.js — mesma régua de podeInstalarAcessorio que os 9 acessórios
// passivos já usam). Sem preço (nenhum dos três tem tabela publicada no
// manual, igual ao resto do catálogo de Fase 5).
export function abrirModalInstalarArmaVeiculo(veiculoId) {
    if (estado.isMestre || !estado.fichaAtual || !estado.fichaAtualId) return;
    const v = estado.fichaAtual.veiculos && estado.fichaAtual.veiculos[veiculoId];
    if (!v) return;

    const itensArmaInstalados = itensArmaInstaladosEmVeiculo(estado.fichaAtual.inventario, veiculoId);
    const armasDisponiveis = Object.entries(estado.fichaAtual.inventario || {})
        .filter(([, it]) => it && ehArma(it.tag) && !it.instaladoEmVeiculoId);

    let modal = document.getElementById("modal-instalar-arma-veiculo");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "modal-instalar-arma-veiculo";
        modal.className = "panel combate-painel-jogador";
        document.body.appendChild(modal);
    }

    const linhasHtml = armasDisponiveis.length ? armasDisponiveis.map(([id, it]) => {
        const cabe = instalarArmaNoVeiculo(it, v, itensArmaInstalados);
        const motivo = cabe ? "" : "Não há slots livres suficientes.";
        return `
            <div class="veiculo-acessorio-linha${cabe ? "" : " desabilitada"}" data-item-id="${id}">
                <div class="veiculo-acessorio-linha-topo">
                    <strong>🔫 ${escapeHtml(it.nome)}</strong>
                    <span class="hint-inline">${Number(it.nivelTag) || 0} slot(s)</span>
                </div>
                <div class="veiculo-acessorio-linha-acoes">
                    <button type="button" class="btn-lime veiculo-arma-instalar-confirmar-btn" data-instalar-arma-confirmar ${cabe ? "" : "disabled"} title="${escapeHtml(motivo)}">Instalar</button>
                </div>
            </div>
        `;
    }).join("") : `<p class="hint">Nenhuma arma disponível no inventário (fora de qualquer veículo) pra instalar.</p>`;

    modal.innerHTML = `
        <div class="combate-painel-topo">
            <span class="eyebrow">Instalar Arma — ${escapeHtml(v.nome || "veículo")}</span>
            <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
        </div>
        <p class="hint">Slots livres: ${slotsAcessoriosLivres(v, itensArmaInstalados)}. Só armas do seu próprio inventário que ainda não estão montadas em outro veículo aparecem aqui.</p>
        <div class="veiculo-manobra-lista">${linhasHtml}</div>
    `;
    modal.querySelector(".combate-fechar").addEventListener("click", () => modal.remove());
    modal.querySelectorAll("[data-instalar-arma-confirmar]:not([disabled])").forEach(btn => {
        btn.addEventListener("click", async () => {
            const itemId = btn.closest("[data-item-id]").dataset.itemId;
            modal.remove();
            await instalarArmaEmVeiculo(veiculoId, itemId);
        });
    });
    document.body.appendChild(modal);
}

// Grava o ponteiro no item (item.instaladoEmVeiculoId) — mesmo padrão de
// referência cruzada que a chave de veículo já usa (item.veiculoId), não
// uma cópia do item. Monta a arma já EQUIPADA (item.equipada: true): uma
// arma montada no carro está fisicamente pronta pra disparar, mesmo
// espírito de "equipada" que qualquer arma na mão já usa — sem isso,
// itemPodeUsar (inventario.js) bloquearia o botão "🎯 Disparar" por
// achar que a arma está desequipada/guardada.
async function instalarArmaEmVeiculo(veiculoId, itemId) {
    if (estado.isMestre || !estado.fichaAtual || !estado.fichaAtualId) return;
    const v = estado.fichaAtual.veiculos && estado.fichaAtual.veiculos[veiculoId];
    const it = estado.fichaAtual.inventario && estado.fichaAtual.inventario[itemId];
    if (!v || !it || !ehArma(it.tag)) return;
    if (it.instaladoEmVeiculoId) { toast("Esta arma já está montada em outro veículo.", "erro"); return; }
    const itensArmaInstalados = itensArmaInstaladosEmVeiculo(estado.fichaAtual.inventario, veiculoId);
    if (!instalarArmaNoVeiculo(it, v, itensArmaInstalados)) { toast("Não há slots livres suficientes.", "erro"); return; }
    await update(ref(db, `${caminhoBase()}/inventario/${itemId}`), { instaladoEmVeiculoId: veiculoId, equipada: true, categoria: "levando" });
    toast(`"${it.nome}" montada em "${v.nome || "veículo"}".`, "ok");
}

// Remove o ponteiro — a arma continua existindo normalmente no
// inventário (categoria "levando", ainda equipada), só solta do carro e
// devolve o slot na hora. Sem custo/aprovação, mesmo espírito livre de
// removerAcessorioVeiculo (Fase 5b) e de Trancar/Destrancar.
export async function removerArmaDoVeiculo(itemId) {
    if (estado.isMestre || !estado.fichaAtual || !estado.fichaAtualId) return;
    const it = estado.fichaAtual.inventario && estado.fichaAtual.inventario[itemId];
    if (!it || !it.instaladoEmVeiculoId) return;
    await update(ref(db, `${caminhoBase()}/inventario/${itemId}`), { instaladoEmVeiculoId: null, slotVeiculo: null });
    toast(`"${it.nome}" removida do veículo — slot liberado.`, "ok");
}
