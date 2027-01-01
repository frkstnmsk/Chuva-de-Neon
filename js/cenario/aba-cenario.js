// CHUVA DE NEON — aba-cenario (recortado do antigo abas/cenario.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { el } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { escapeHtml } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { arrombarVeiculoCenario } from "../inventario/usar-item.js?v=20270101-concentracao1";
import { abrirModalMecanicoVeiculoTerceiro, abrirModalManobraVeiculo } from "../veiculos/veiculo-mecanico-manobras.js?v=20270101-concentracao1";
import { pegarItemCenario, pegarDinheiroCenario, testarDirigirVeiculosPerseguicao, tentarRotaFugaPerseguicao } from "../veiculos/veiculo-cenario.js?v=20270101-concentracao1";
import { rotuloTag, rotuloTipoVeiculo, bairroPerseguicao, tabelaPontuacaoFugaCadastrada, bairroTemDificuldadeRotaFuga } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { ouvirCenarios } from "../mestre/banco-cenarios.js?v=20270101-concentracao1";
import { ouvirPerseguicaoAtiva } from "../mestre/banco-perseguicao.js?v=20270101-concentracao1";
import { montarGerenciadorCenario } from "./gerenciador-cenario.js?v=20270101-concentracao1";

// abas/cenario.js
// ---------------------------------------------------------------------
// Aba Cenário (parte 1: exibição) — grade de cenários compartilhados
// (estado.cenariosCache, alimentado por configurarCenarios): jogador só
// vê os cenários onde a própria ficha está em `participantes`, o Mestre
// vê todos. Mostra participantes, itens soltos, veículos presentes,
// explosivos armados, dinheiro solto e a perseguição em andamento (se
// houver), com os botões de ação disponíveis pro jogador (Pegar item/
// dinheiro, Arrombar veículo trancado, Reparar/Melhorar veículo de
// terceiro, e as ações de volta de uma perseguição: Testar Dirigir
// Veículos, Tentar Rota de Fuga, Manobra).
//
// Movido do ficha.js como parte do plano de modularização (ver
// docs/estado-compartilhado.md e plano-modularizacao-ficha-js.txt,
// Passo 20). As 3 funções do plano (renderizarCenarios, configurarCenarios,
// configurarPerseguicaoAtiva) vieram pra cá, junto com o estado de
// módulo dinheiroCenarioAbertoId (qual saldo está com a caixinha de
// "quanto pegar" aberta — só jogador, nunca salvo no Firebase).
//
// As funções de AÇÃO ligadas pelos botões do card (pegarItemCenario,
// pegarDinheiroCenario, arrombarVeiculoCenario,
// abrirModalMecanicoVeiculoTerceiro, testarDirigirVeiculosPerseguicao,
// tentarRotaFugaPerseguicao, abrirModalManobraVeiculo) continuam em
// ficha.js, só exportadas — mesmo critério do Passo 18 (veiculos.js):
// são compartilhadas com outros fluxos (Manobra também é usada pela aba
// Veículos; as de pegar item/dinheiro passam pela fila de Ações
// Pendentes do Mestre) e mexer nelas exigiria destrinchar essa teia sem
// ganho de organização real agora. O Gerenciador de Cenário do Mestre
// (montarGerenciadorCenario e as funções que ele monta) também continua
// em ficha.js — só importado aqui, já que configurarCenarios/
// configurarPerseguicaoAtiva precisam chamá-lo pra atualizar o painel
// do Mestre em tempo real quando ele está aberto; a extração completa do
// Gerenciador é o Passo 21 do plano, ainda não feito.
//
// dinheiroCenarioAbertoId precisou de um cuidado extra: pegarDinheiroCenario
// (que continua em ficha.js) também zera essa variável depois de enviar
// o pedido ao Mestre. Como a variável agora mora só aqui, ficha.js chama
// o novo fecharCaixaPegarDinheiroCenario() exportado abaixo em vez de
// mexer na variável direto — mesmo padrão já usado por
// fecharCaixaDepositarDinheiroItem (abas/inventario.js, Passo 16/17).
//
// Passo 21 (parte 2: gerenciador do mestre) trouxe montarGerenciadorCenario
// e as funções que ele monta (montarDetalheCenario,
// montarSecaoPerseguicaoCenario, montarFormularioIniciarPerseguicao,
// montarFormularioVeiculoCenario — essas 4 continuam só internas deste
// arquivo, não são usadas em nenhum outro lugar) pra cá também, junto
// com o estado de módulo cenarioAbertoIdNoGerenciador. Como
// montarGerenciadorCenario passou a ser chamado também de fora daqui
// (o botão "Cenário" da topbar do Mestre, em ficha.js), a direção do
// import se inverteu nesse caso: agora é ficha.js que importa
// montarGerenciadorCenario DESTE arquivo, não o contrário. Duas funções
// que só o Gerenciador usa (abrirModalNovoItemParaCenario,
// criarSelectFichas) ganharam export em ficha.js e continuam lá, pelo
// mesmo motivo das funções de ação: abrirModalNovoItemParaCenario
// depende de prepararModalParaLista (modal genérico, ainda não
// extraído) e criarSelectFichas também é usada por outras telas do
// Mestre fora do Gerenciador de Cenário.
// ---------------------------------------------------------------------

// ---------------------------------------------------------------------
// CENÁRIO (ver plano-cenario.txt, Fase 4) — mostra os cenários
// compartilhados (estado.cenariosCache, alimentado por configurarCenarios)
// filtrados por ficha: jogador só vê os cenários onde a própria ficha
// está em `participantes`; o Mestre vê todos. A edição do cenário em si
// (criar, adicionar participante/item/veículo) continua só no
// Gerenciador de Cenário (Fase 6), não aqui.
// ---------------------------------------------------------------------

// Qual linha de dinheiro está com a caixinha de "quanto pegar" aberta
// no momento (só 1 por vez, pra não poluir a tela) — guarda o id do
// saldo de dinheiro do cenário (push key, único mesmo entre cenários
// diferentes).
let dinheiroCenarioAbertoId = null;

export function renderizarCenarios() {
    if (!el.cenarioLista || !estado.fichaAtualId) return;

    const cenariosVisiveis = estado.isMestre
        ? estado.cenariosCache
        : estado.cenariosCache.filter(c => Object.values(c.participantes || {}).some(p => p.tipo === "ficha" && p.refId === estado.fichaAtualId));

    if (!cenariosVisiveis.length) {
        el.cenarioLista.innerHTML = `<p class="entity-list-empty" style="cursor:default;">${estado.isMestre ? "Nenhum cenário ativo no momento." : "Você não está em nenhum cenário no momento."}</p>`;
        return;
    }

    el.cenarioLista.innerHTML = cenariosVisiveis.map(cenario => {
        const participantes = Object.values(cenario.participantes || {});
        const itens = Object.entries(cenario.itens || {});
        const veiculos = Object.entries(cenario.veiculos || {});
        const explosivos = Object.entries(cenario.explosivos || {});

        const participantesHtml = participantes.length
            ? participantes.map(p => `<span class="mod-pill">${p.tipo === "ficha" ? "🧑" : "👤"} ${escapeHtml(p.nome)}</span>`).join(" ")
            : `<span class="hint">Ninguém marcado ainda.</span>`;

        const itensHtml = itens.length
            ? itens.map(([itemId, it]) => `
                <div class="cenario-item-linha" data-cenario-item-id="${itemId}">
                    <span>📦 ${escapeHtml(it.nome || "(sem nome)")}${it.tag ? ` <span class="entity-sub">(${escapeHtml(rotuloTag(it.tag))}${it.peso ? ` · ${it.peso} kg` : ""})</span>` : ""}${it.observacao ? ` <span class="entity-sub">— ${escapeHtml(it.observacao)}</span>` : ""}</span>
                    ${estado.isMestre ? "" : `<button type="button" class="btn-lime btn-cenario-pegar-item" data-cenario-id="${cenario.id}" data-item-id="${itemId}" data-item-nome="${escapeHtml(it.nome || "item")}">Pegar</button>`}
                </div>`).join("")
            : `<p class="hint">Nenhum item solto neste cenário.</p>`;

        // Veículos (Fase 6 do plano — ver plano-veiculos-fase2.txt, seção
        // "FASE 6"): entrada pode vir em dois formatos. `origem: "jogador"`
        // é um PONTEIRO { fichaId, veiculoId } — a fonte de verdade fica
        // em fichas/{fichaId}/veiculos/{veiculoId} (estado.todasAsFichasCache),
        // nunca fica desatualizado, então resolve nome/tipo/trancado a
        // partir de lá em vez dos campos gravados na entry. Sem `origem`
        // (ou `origem: "cenario"`) é o formato antigo, criado direto pelo
        // Mestre (adicionarVeiculoCenario) — usa os campos da própria
        // entry como sempre foi.
        const veiculosHtml = veiculos.length
            ? veiculos.map(([veiculoId, entry]) => {
                if (entry.origem === "jogador") {
                    const fichaDona = estado.todasAsFichasCache[entry.fichaId];
                    const vReal = fichaDona && fichaDona.veiculos && fichaDona.veiculos[entry.veiculoId];
                    if (!vReal) {
                        // Dono apagou o veículo enquanto ele estava
                        // marcado presente no cenário — mostra um aviso
                        // mínimo, sem botão nenhum (nada pra fazer com um
                        // ponteiro morto por aqui; o Mestre limpa pelo
                        // Gerenciador de Cenário).
                        return `
                        <div class="cenario-veiculo-linha" data-cenario-veiculo-id="${veiculoId}">
                            <span>🚗 <span class="hint">Veículo removido pelo dono.</span></span>
                        </div>`;
                    }
                    const nomeDono = (fichaDona.config && fichaDona.config.nomeExibicao) || entry.fichaId;
                    const ehMeuVeiculo = !estado.isMestre && !estado.modoNpc && entry.fichaId === estado.fichaAtualId;

                    // Terceiro (não-dono, não-Mestre) ganha Arrombar se
                    // trancado, ou Reparar/Melhorar se destrancado (manual
                    // pg. 39, mesmos fluxos da Fase 3, operando no veículo
                    // do OUTRO jogador — ver abrirModalMecanicoVeiculoTerceiro).
                    // O dono continua vendo só a informação aqui (as ações
                    // dele ficam na própria aba Veículos).
                    let acoesHtml = "";
                    if (!estado.isMestre && !ehMeuVeiculo) {
                        acoesHtml = vReal.trancado
                            ? `<button type="button" class="btn-ghost btn-cenario-arrombar" data-veiculo-nome="${escapeHtml(vReal.nome || "veículo")}">🔨 Arrombar</button>`
                            : `<span style="display:flex; gap:6px;">
                                <button type="button" class="btn-ghost btn-cenario-reparar-terceiro" data-ficha-alvo-id="${entry.fichaId}" data-veiculo-id="${entry.veiculoId}" data-veiculo-nome="${escapeHtml(vReal.nome || "veículo")}">🔧 Reparar</button>
                                <button type="button" class="btn-ghost btn-cenario-melhorar-terceiro" data-ficha-alvo-id="${entry.fichaId}" data-veiculo-id="${entry.veiculoId}" data-veiculo-nome="${escapeHtml(vReal.nome || "veículo")}">⚙️ Melhorar</button>
                               </span>`;
                    }

                    return `
                    <div class="cenario-veiculo-linha" data-cenario-veiculo-id="${veiculoId}">
                        <span>🚗 ${escapeHtml(vReal.nome || "(sem nome)")} <span class="entity-sub">(${rotuloTipoVeiculo(vReal.tipo)}, ${vReal.trancado ? "🔒 Trancado" : "🔓 Destrancado"} · ${ehMeuVeiculo ? "seu" : `de ${escapeHtml(nomeDono)}`})</span></span>
                        ${acoesHtml}
                    </div>`;
                }

                // Formato antigo (veículo criado direto pelo Mestre no
                // cenário) — comportamento inalterado: Arrombar sempre
                // disponível (mesmo destrancado, serve pra "ligar sem
                // chave" também — ver comentário de arrombarVeiculoCenario
                // acima; esses veículos nunca têm chave de verdade).
                return `
                <div class="cenario-veiculo-linha" data-cenario-veiculo-id="${veiculoId}">
                    <span>🚗 ${escapeHtml(entry.nome || "(sem nome)")} <span class="entity-sub">(${rotuloTipoVeiculo(entry.tipo)}, ${entry.trancado ? "🔒 Trancado" : "🔓 Destrancado"})</span></span>
                    ${estado.isMestre ? "" : `<button type="button" class="btn-ghost btn-cenario-arrombar" data-veiculo-nome="${escapeHtml(entry.nome || "veículo")}">🔨 Arrombar</button>`}
                </div>`;
            }).join("")
            : `<p class="hint">Nenhum veículo neste cenário.</p>`;

        // Só informativo pro jogador (decisão 5, plano-explosivos-cenario.txt)
        // — sem botão de Detonar nem Remover aqui, isso é exclusivo do
        // Mestre (montarDetalheCenario, Gerenciador de Cenário).
        const explosivosHtml = explosivos.length
            ? explosivos.map(([explosivoId, exp]) => `
                <div class="cenario-explosivo-linha" data-cenario-explosivo-id="${explosivoId}">
                    <span>💣 ${escapeHtml(exp.nome || "(sem nome)")} — dano ${exp.dano}, raio ${exp.raio}m
                        ${exp.status === "detonado" ? " · <strong>já detonado</strong>" : ""}
                    </span>
                </div>`).join("")
            : `<p class="hint">Nenhum explosivo armado neste cenário.</p>`;

        const dinheiro = Object.entries(cenario.dinheiro || {});
        const dinheiroHtml = dinheiro.length
            ? dinheiro.map(([dinheiroId, d]) => {
                const valorAtual = Number(d.valor) || 0;
                const caixaAberta = dinheiroCenarioAbertoId === dinheiroId;
                return `
                <div class="cenario-dinheiro-linha" data-cenario-dinheiro-id="${dinheiroId}">
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                        <span>💰 ${escapeHtml(d.nome || "Grana")} <span class="entity-sub">(saldo: ${valorAtual})</span></span>
                        ${estado.isMestre || valorAtual <= 0 ? "" : `<button type="button" class="btn-lime btn-cenario-pegar-dinheiro" data-cenario-id="${cenario.id}" data-dinheiro-id="${dinheiroId}" data-dinheiro-nome="${escapeHtml(d.nome || "Grana")}" data-valor-max="${valorAtual}">Pegar</button>`}
                    </div>
                    ${!estado.isMestre && caixaAberta ? `
                    <div class="cenario-dinheiro-caixa" style="display:flex; gap:6px; margin-top:6px;">
                        <input type="number" class="input-cenario-pegar-valor" min="1" max="${valorAtual}" step="1" placeholder="Quanto? (máx. ${valorAtual})" style="flex:1;">
                        <button type="button" class="btn-lime btn-cenario-confirmar-pegar" data-cenario-id="${cenario.id}" data-dinheiro-id="${dinheiroId}" data-dinheiro-nome="${escapeHtml(d.nome || "Grana")}" data-valor-max="${valorAtual}">Confirmar</button>
                        <button type="button" class="btn-ghost btn-cenario-cancelar-pegar">Cancelar</button>
                    </div>` : ""}
                </div>`;
            }).join("")
            : `<p class="hint">Nenhum dinheiro solto neste cenário.</p>`;

        // Perseguição em andamento (Fase 7a/7b/7c do plano — ver
        // plano-veiculos-fase2.txt, seção "FASE 7"): status pra todo
        // mundo + botões "Testar Dirigir Veículos" (Fase 7b) e "Tentar
        // Rota de Fuga" (Fase 7c) SÓ pro participante dono dessa ficha,
        // e só se ele ainda não agiu nesta volta. Falta 7d (Manobra como
        // ação de volta + anunciar vencedor).
        const perseguicaoDesteCenario = estado.perseguicaoAtivaCache.ativo && estado.perseguicaoAtivaCache.cenarioId === cenario.id;
        const perseguicaoHtml = perseguicaoDesteCenario
            ? (() => {
                const bairro = bairroPerseguicao(estado.perseguicaoAtivaCache.bairro);
                const voltas = estado.perseguicaoAtivaCache.voltasNecessarias;
                const rotasFuga = estado.perseguicaoAtivaCache.rotasFuga || { perseguido: 0, perseguidor: 0 };
                const linhas = Object.values(estado.perseguicaoAtivaCache.participantes || {})
                    .map(p => `<span class="mod-pill">${p.lado === "perseguidor" ? "🚨" : "🏎️"} ${escapeHtml(p.nome)} (${Number(p.pontos) || 0} pt)${p.agiuNestaVolta ? " ✅" : ""}</span>`)
                    .join(" ");

                // Meu participante nesta perseguição (se eu for jogador
                // e estiver marcado nela) — Mestre nunca vê estes botões
                // aqui (ele age pelos NPCs no Gerenciador de Cenário).
                let botoesAcaoHtml = "";
                if (!estado.isMestre) {
                    const meuPidPerseguicao = Object.entries(estado.perseguicaoAtivaCache.participantes || {})
                        .find(([, p]) => p.tipo === "ficha" && p.refId === estado.fichaAtualId);
                    if (meuPidPerseguicao) {
                        const [pid, p] = meuPidPerseguicao;
                        if (p.agiuNestaVolta) {
                            botoesAcaoHtml = `<p class="hint" style="margin-top:6px;">Você já testou nesta volta — aguarde os outros pilotos.</p>`;
                        } else {
                            const btnTestarHtml = tabelaPontuacaoFugaCadastrada()
                                ? `<button type="button" class="btn-lime btn-perseguicao-testar" data-participante-id="${pid}" data-lado="${p.lado}">🎲 Testar Dirigir Veículos</button>`
                                : `<button type="button" class="btn-ghost" disabled title="Tabela de pontuação da perseguição ainda não cadastrada (dados-manual.js) — sem número pra converter o resultado em pontos.">🎲 Testar Dirigir Veículos</button>`;
                            const btnRotaFugaHtml = bairroTemDificuldadeRotaFuga(bairro)
                                ? `<button type="button" class="btn-ghost btn-perseguicao-rota-fuga" data-participante-id="${pid}" data-lado="${p.lado}" title="Abre mão da pontuação da volta pra testar Velocidade contra a dificuldade do bairro.">🏃 Tentar Rota de Fuga</button>`
                                : `<button type="button" class="btn-ghost" disabled title="Dificuldade de rota de fuga ainda não cadastrada pra esse bairro (dados-manual.js).">🏃 Tentar Rota de Fuga</button>`;
                            // Manobra como ação da volta (Fase 7d): só
                            // aparece se este piloto tiver, na ficha, o
                            // veículo cadastrado como o veículo dele
                            // nesta perseguição (p.veiculoId).
                            const veiculoDoPiloto = p.veiculoId ? (estado.fichaAtual.veiculos && estado.fichaAtual.veiculos[p.veiculoId]) : null;
                            const btnManobraPerseguicaoHtml = veiculoDoPiloto
                                ? `<button type="button" class="btn-ghost btn-perseguicao-manobra" data-participante-id="${pid}" data-lado="${p.lado}" data-veiculo-id="${p.veiculoId}" title="Rola uma manobra (Fase 4) no lugar de Testar Dirigir Veículos — o resultado também vira pontuação da volta.">🏁 Manobra</button>`
                                : "";
                            botoesAcaoHtml = `<div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:6px;">${btnTestarHtml}${btnRotaFugaHtml}${btnManobraPerseguicaoHtml}</div>`;
                        }
                    }
                }

                // Fim da corrida (Fase 7d): resultadoFinal só existe
                // depois que aplicarAvancoOuFimDeVolta (mestre.js) o
                // grava — a partir daí some o bloco de botões (a volta
                // não avança mais) e mostra o vencedor. O Mestre encerra
                // (zera o nó) no Gerenciador de Cenário quando quiser.
                const resultadoFinal = estado.perseguicaoAtivaCache.resultadoFinal;
                const resultadoFinalHtml = resultadoFinal
                    ? `<div class="hint" style="margin-top:4px;"><strong>🏁 Corrida encerrada</strong> — ${resultadoFinal.vencedor === "empate" ? "empate" : `venceu ${resultadoFinal.vencedor === "perseguido" ? "o(s) perseguido(s)" : "o(s) perseguidor(es)"}`} (${resultadoFinal.pontosPerseguido} perseguido x ${resultadoFinal.pontosPerseguidor} perseguidor). Aguarde o Mestre encerrar.</div>`
                    : "";

                return `
                <div class="section-header" style="margin-top:8px;">🏁 Perseguição em andamento</div>
                <div><strong>${escapeHtml(bairro ? bairro.label : estado.perseguicaoAtivaCache.bairro)}</strong> — volta ${estado.perseguicaoAtivaCache.voltaAtual || 1}${voltas ? ` de ${voltas}` : ""}</div>
                <div style="margin-top:4px;">${linhas}</div>
                <div class="hint" style="margin-top:4px;">Rotas de fuga encontradas — 🏎️ Perseguido: ${Number(rotasFuga.perseguido) || 0} · 🚨 Perseguidor: ${Number(rotasFuga.perseguidor) || 0} (cada uma vale -2 pontos pro lado adversário no total final)</div>
                ${resultadoFinal ? resultadoFinalHtml : botoesAcaoHtml}`;
            })()
            : "";

        return `
            <div class="veiculo-card" data-cenario-id="${cenario.id}">
                <div class="veiculo-header">
                    <span class="veiculo-nome">🎬 ${escapeHtml(cenario.titulo)}</span>
                </div>
                ${cenario.descricao ? `<p class="hint">${escapeHtml(cenario.descricao)}</p>` : ""}
                <div class="cenario-participantes">${participantesHtml}</div>
                <div class="section-header" style="margin-top:8px;">Itens</div>
                ${itensHtml}
                <div class="section-header" style="margin-top:8px;">Veículos</div>
                ${veiculosHtml}
                <div class="section-header" style="margin-top:8px;">Explosivos armados</div>
                ${explosivosHtml}
                <div class="section-header" style="margin-top:8px;">Dinheiro</div>
                ${dinheiroHtml}
                ${perseguicaoHtml}
            </div>`;
    }).join("");

    if (!estado.isMestre) {
        el.cenarioLista.querySelectorAll(".btn-cenario-pegar-item").forEach(btn => {
            btn.addEventListener("click", () => pegarItemCenario(btn.dataset.cenarioId, btn.dataset.itemId, btn.dataset.itemNome));
        });
        el.cenarioLista.querySelectorAll(".btn-cenario-arrombar").forEach(btn => {
            btn.addEventListener("click", () => arrombarVeiculoCenario(btn.dataset.veiculoNome));
        });
        // Reparo/Melhoria de veículo de OUTRO jogador (Fase 6 do plano).
        el.cenarioLista.querySelectorAll(".btn-cenario-reparar-terceiro").forEach(btn => {
            btn.addEventListener("click", () => abrirModalMecanicoVeiculoTerceiro(btn.dataset.fichaAlvoId, btn.dataset.veiculoId, btn.dataset.veiculoNome, "reparo"));
        });
        el.cenarioLista.querySelectorAll(".btn-cenario-melhorar-terceiro").forEach(btn => {
            btn.addEventListener("click", () => abrirModalMecanicoVeiculoTerceiro(btn.dataset.fichaAlvoId, btn.dataset.veiculoId, btn.dataset.veiculoNome, "upgrade"));
        });
        // Abre a caixinha de "quanto pegar" embaixo do botão clicado.
        el.cenarioLista.querySelectorAll(".btn-cenario-pegar-dinheiro").forEach(btn => {
            btn.addEventListener("click", () => {
                dinheiroCenarioAbertoId = btn.dataset.dinheiroId;
                renderizarCenarios();
                // Depois de re-renderizar, já foca o input recém-aberto.
                const input = el.cenarioLista.querySelector(".input-cenario-pegar-valor");
                if (input) input.focus();
            });
        });
        el.cenarioLista.querySelectorAll(".btn-cenario-cancelar-pegar").forEach(btn => {
            btn.addEventListener("click", () => { dinheiroCenarioAbertoId = null; renderizarCenarios(); });
        });
        el.cenarioLista.querySelectorAll(".btn-cenario-confirmar-pegar").forEach(btn => {
            btn.addEventListener("click", () => {
                const caixa = btn.closest(".cenario-dinheiro-caixa");
                const input = caixa ? caixa.querySelector(".input-cenario-pegar-valor") : null;
                pegarDinheiroCenario(btn.dataset.cenarioId, btn.dataset.dinheiroId, btn.dataset.dinheiroNome, Number(btn.dataset.valorMax) || 0, input ? input.value : "");
            });
        });
        // Testar Dirigir Veículos numa perseguição ativa (Fase 7b).
        el.cenarioLista.querySelectorAll(".btn-perseguicao-testar").forEach(btn => {
            btn.addEventListener("click", () => testarDirigirVeiculosPerseguicao(btn.dataset.participanteId, btn.dataset.lado));
        });
        // Tentar Rota de Fuga numa perseguição ativa (Fase 7c).
        el.cenarioLista.querySelectorAll(".btn-perseguicao-rota-fuga").forEach(btn => {
            btn.addEventListener("click", () => tentarRotaFugaPerseguicao(btn.dataset.participanteId, btn.dataset.lado));
        });
        // Manobra como ação da volta numa perseguição ativa (Fase 7d).
        el.cenarioLista.querySelectorAll(".btn-perseguicao-manobra").forEach(btn => {
            btn.addEventListener("click", () => abrirModalManobraVeiculo(btn.dataset.veiculoId, { participanteId: btn.dataset.participanteId, lado: btn.dataset.lado }));
        });
    }
}

// Fecha a caixinha de "quanto pegar" de dinheiro solto no cenário (se
// estiver aberta) — chamada de ficha.js/pegarDinheiroCenario depois que
// o pedido é enviado ao Mestre, já que essa variável de controle agora
// mora só aqui (mesmo padrão de fecharCaixaDepositarDinheiroItem em
// abas/inventario.js).
export function fecharCaixaPegarDinheiroCenario() {
    dinheiroCenarioAbertoId = null;
}

// =====================================================================
// CENÁRIOS (compartilhado — ver plano-cenario.txt, Fase 4/6): Mestre
// monta em montarGerenciadorCenario, jogador consome em
// renderizarCenarios (aba "Cenário" da ficha).
// =====================================================================
export function configurarCenarios() {
    ouvirCenarios((lista) => {
        estado.cenariosCache = lista || [];
        // Se o Gerenciador de Cenário estiver aberto, atualiza em tempo real.
        if (estado.isMestre && el.modalCenarioMestre && el.modalCenarioMestre.classList.contains("active")) {
            el.cenarioMestreCorpo.innerHTML = "";
            montarGerenciadorCenario(el.cenarioMestreCorpo);
        }
        if (typeof renderizarCenarios === "function") renderizarCenarios();
    });
}

// =====================================================================
// GERENCIADOR DE PERSEGUIÇÃO (compartilhado — Fase 7a do plano, ver
// plano-veiculos-fase2.txt, seção "FASE 7"). Mestre monta em
// montarGerenciadorCenario/montarDetalheCenario (botão "Iniciar
// Corrida/Perseguição" quando há 2+ veículos no cenário); jogador
// consome em renderizarCenarios (aba "Cenário"), mesmo padrão de
// configurarCombateAtivo (ficha.js). Fase 7 completa (7a status/iniciar/
// encerrar, 7b/7c ações de volta, 7d Manobra integrada + fim de corrida).
// =====================================================================
export function configurarPerseguicaoAtiva() {
    ouvirPerseguicaoAtiva((estado) => {
        estado.perseguicaoAtivaCache = estado || { ativo: false, participantes: {} };
        if (estado.isMestre && el.modalCenarioMestre && el.modalCenarioMestre.classList.contains("active")) {
            el.cenarioMestreCorpo.innerHTML = "";
            montarGerenciadorCenario(el.cenarioMestreCorpo);
        }
        if (typeof renderizarCenarios === "function") renderizarCenarios();
    });
}
