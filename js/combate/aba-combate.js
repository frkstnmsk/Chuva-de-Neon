// CHUVA DE NEON — aba-combate (recortado do antigo abas/combate.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { el, toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { escapeHtml, alternarEquipadaItem, modificadoresAtuais } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { abrirModalEdicao } from "../inventario/janela-base.js?v=20270101-concentracao1";
import { armaUsaCarregador, carregarCamaraArma, recarregarArma, retirarCarregadorArma } from "../inventario/municao-acessorios.js?v=20270101-concentracao1";
import { iniciarUsoItem } from "../inventario/usar-item.js?v=20270101-concentracao1";
import { abrirModalSelecionarAlvo } from "./selecao-alvos.js?v=20270101-concentracao1";
import { combateTemParticipantes } from "./turnos-travas.js?v=20270101-concentracao1";
import { TIPOS_DANO, ESCALAS_ARMA, ehArma, ehArmaDeFogo, rotuloAlcanceArmaFogo, rotuloCalibre, rotuloClasseProtecao, rotuloPadraoRecuo } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { itemPodeEquipar, itemPodeSerLevadoSolto, itemPodeUsar, listaArmasInventario, listaItensNasMaos, maosDisponiveis } from "../inventario/regras-inventario.js?v=20270101-concentracao1";
import { renderizarManobrasCombate } from "./manobras-aba.js?v=20270101-concentracao1";

// abas/combate.js
// ---------------------------------------------------------------------
// Aba Combate (parte 1: exibição) — lista de armas do inventário
// prontas pra usar em combate (renderizarCombate) e as Manobras de
// combate do manual (renderizarManobrasCombate: Esquivar, Agarrar,
// Desarmar, Derrubar, Arremessar, Imobilizar (CQC/Jiu Jitsu), Quebrar
// ossos, Delimitar/Retomar alcance e os golpes desarmados com dano
// automatizável — Soco/Chute/Joelhada/Cotovelada). configurarCombateAtivo
// ouve o combate ativo (estado.combateAtivoCache) e mantém a tela do
// jogador sincronizada (alerta de iniciativa, trava de ações fora do
// turno, status do carrossel do topo); configurarAvisoTorniquete cuida
// da fila de avisos do Mestre sobre torniquetes aplicados há muito
// tempo (Fase 8 do plano de efeitos de equipamentos médicos).
//
// Movido do ficha.js como parte do plano de modularização (ver
// docs/estado-compartilhado.md e plano-modularizacao-ficha-js.txt,
// Passo 22). Preservei de propósito um detalhe do código original em
// configurarCombateAtivo: o parâmetro do callback de ouvirCombateAtivo
// se chama `estado`, sombreando o `estado` do módulo — já existia assim
// antes da extração, não é coisa nova daqui.
//
// Passo 23 (parte 2: gerenciador do mestre) trouxe pra cá
// renderizarAlertaIniciativaCombate, montarPainelIniciativaJogador
// (jogador) e montarGerenciadorCombate (Mestre — adicionar/remover
// participante, iniciar/avançar/encerrar iniciativa, criar NPC direto
// pra dentro do combate). travarAcoesForaDoTurno e avaliarReacaoPendente
// ficaram de fora de propósito (não estão na lista do Passo 23) e
// continuam em ficha.js, só exportadas — mesmo critério dos passos
// anteriores. O sistema de resolução de combate em si (todas as
// funções "abrirModalSelecionarAlvoX", "executarManobraEsquivar",
// "combateTemParticipantes", "penalidadeEnergiaPara", a fila de Ações
// Pendentes — montarPainelAcoesPendentes — e o formulário de NPC
// detalhado — montarFormularioNpcDetalhado, usado também pelo Painel de
// NPCs, Passo 28) ainda não foi modularizado — continuam em ficha.js,
// só com `export` adicionado onde faltava pra este arquivo importar.
// ---------------------------------------------------------------------

// ---------------------------------------------------------------------
// COMBATE
// ---------------------------------------------------------------------
export function renderizarCombate() {
    const modificadoresPlanos = modificadoresAtuais();
    const armas = listaArmasInventario(estado.fichaAtual);
    el.listaArmasCombate.innerHTML = "";
    if (!armas.length) {
        el.listaArmasCombate.innerHTML = `<li class="entity-list-empty" style="cursor:default;">Nenhuma arma no inventário ainda.</li>`;
    } else {
        armas.forEach(arma => {
            const li = document.createElement("li");
            const cfg = arma.arma || {};
            const tipoDano = TIPOS_DANO.find(t => t.key === cfg.tipoDano);
            const tipoDanoExtraInfo = cfg.tipoDanoExtra ? TIPOS_DANO.find(t => t.key === cfg.tipoDanoExtra) : null;
            const escala = ESCALAS_ARMA.find(e => e.key === cfg.escala);
            const mods = (cfg.modificacoesArma || []).join(", ");
            const podeUsar = itemPodeUsar(arma) && !!arma.periciaUso;
            const equipadaArma = !!arma.equipada;
            // Sistema de Slots de Porte (Fase 8) — este botão é um segundo
            // caminho pra equipar/desequipar a mesma arma (fora da lista
            // principal do Inventário), então precisa respeitar a mesma
            // trava de mãos livres que o botão de lá já respeita (ver
            // criarLiItem/semMaosLivres) — senão dava pra empunhar uma
            // arma de 2 mãos aqui mesmo sem mão livre sobrando.
            const maosNecessariasArma = Number(arma.maosNecessarias) || 1;
            const maosLivresCombate = maosDisponiveis(estado.fichaAtual);
            const semMaosLivresArma = !equipadaArma && maosLivresCombate < maosNecessariasArma;
            const podeEquiparArma = itemPodeEquipar(arma) && !semMaosLivresArma;
            const periciaLabel = arma.periciaUso ? ` · Perícia: ${escapeHtml(arma.periciaUso)}` : " · Sem perícia vinculada";
            const classeLabel = arma.classeProtecao ? ` · Classe de Proteção ${escapeHtml(rotuloClasseProtecao(arma.classeProtecao))}` : "";
            const calibreLabel = arma.calibre ? ` · Calibre ${escapeHtml(rotuloCalibre(arma.calibre))}` : "";
            const ehFogo = ehArmaDeFogo(arma.periciaUso);
            const semCarregador = ehFogo && !armaUsaCarregador(arma);
            const carregadorAnexado = (ehFogo && cfg.carregadorId) ? estado.fichaAtual.inventario?.[cfg.carregadorId] : null;
            const temCamaraExtraArma = ehFogo && !!cfg.temCamaraExtra;
            const camaraCarregadaArma = temCamaraExtraArma && !!cfg.camaraCarregada;
            const municaoLabel = ehFogo
                ? (semCarregador
                    ? ` · Munição: ${cfg.carregadorInterno?.municaoAtual || 0}/${cfg.carregadorInterno?.capacidadeMax || 0}`
                    : (carregadorAnexado
                        ? ` · Munição: ${carregadorAnexado.carregador?.municaoAtual || 0}/${carregadorAnexado.carregador?.capacidadeMax || 0}`
                        : " · Sem carregador anexado"))
                : "";
            const camaraLabelCombate = temCamaraExtraArma ? ` · Câmara: ${camaraCarregadaArma ? "carregada (+1)" : "vazia"}` : "";
            const fogoLabel = ehFogo
                ? ` · Dif. acerto ${cfg.dificuldadeAcerto ?? "—"} · Alcance ${rotuloAlcanceArmaFogo(cfg.alcance)} · Recuo: ${rotuloPadraoRecuo(cfg.recuo)}${cfg.precisao ? ` · Precisão ${cfg.precisao >= 0 ? "+" : ""}${cfg.precisao}` : ""}${municaoLabel}${camaraLabelCombate}`
                : "";
            li.innerHTML = `
                <div class="entity-main">
                    <span class="entity-nome">${escapeHtml(arma.nome)} <span class="mod-pill tag">nível ${arma.nivelTag || "?"}</span></span>
                    <span class="entity-sub">Dano base: ${cfg.danoBase ?? 0}${tipoDano ? " · " + tipoDano.label : ""}${escala ? " · " + escala.label : ""}${tipoDanoExtraInfo ? ` · ou ${tipoDanoExtraInfo.label} (escolhido no ataque)` : ""}${periciaLabel}${classeLabel}${calibreLabel}${fogoLabel}</span>
                    ${mods ? `<span class="entity-sub">Modificações: ${escapeHtml(mods)}</span>` : ""}
                    ${cfg.efeitoExtra ? `<span class="entity-sub">Efeito extra: ${escapeHtml(cfg.efeitoExtra)}</span>` : ""}
                </div>
                <div class="entity-badges">
                    ${(ehFogo && (semCarregador ? (Number(cfg.carregadorInterno?.municaoAtual) || 0) > 0 : !!carregadorAnexado)) ? `<span class="mod-pill positivo" title="${semCarregador ? "Tem munição carregada no tambor/câmara" : "Tem um carregador anexado"}">🔵 Carregada</span>` : ""}
                    ${camaraCarregadaArma ? `<span class="mod-pill positivo" title="Tem 1 bala na agulha, além do carregador">🔵 +1 na agulha</span>` : ""}
                    <button type="button" class="btn-toggle-equipada ${equipadaArma ? "ligado" : "desligado"}" ${podeEquiparArma ? "" : "disabled"} title="${!itemPodeEquipar(arma) ? "Precisa estar em 'Levando consigo' pra equipar" : (semMaosLivresArma ? `Sem mãos livres (${maosLivresCombate}/2)` : (equipadaArma ? "Empunhada agora — clique pra desequipar" : "Desequipada — clique pra empunhar e poder usar em combate"))}">${equipadaArma ? "🗡️ Equipada" : "○ Desequipada"}</button>
                    <button type="button" class="btn-usar-item btn-blue" data-quick-key="arma:${escapeHtml(arma.id)}" ${podeUsar ? "" : "disabled"} title="${podeUsar ? `Rolar d20 + ${arma.periciaUso}` : (equipadaArma ? "Precisa estar em 'Levando consigo' e ter perícia vinculada" : "Equipe a arma pra poder usá-la em combate")}">Usar</button>
                    ${ehFogo ? `<button type="button" class="btn-recarregar-item btn-blue" ${podeUsar ? "" : "disabled"} title="${semCarregador ? "Encher o tambor/câmara com munição solta compatível do inventário" : "Trocar o carregador anexado por um com mais munição"}">Recarregar</button>` : ""}
                    ${(ehFogo && !semCarregador) ? `<button type="button" class="btn-retirar-carregador-item btn-ghost" ${(podeUsar && carregadorAnexado) ? "" : "disabled"} title="Retirar o carregador anexado e devolvê-lo ao inventário">Retirar carregador</button>` : ""}
                    ${(ehFogo && temCamaraExtraArma) ? `<button type="button" class="btn-carregar-camara-item btn-ghost" ${(podeUsar && !camaraCarregadaArma) ? "" : "disabled"} title="Carregar 1 projétil direto na câmara, do estoque em 'Levando consigo'">Bala na agulha</button>` : ""}
                </div>
            `;
            li.querySelector(".btn-toggle-equipada").addEventListener("click", (e) => {
                e.stopPropagation();
                const querEquiparArma = !equipadaArma;
                if (querEquiparArma) {
                    if (!podeEquiparArma) return;
                } else if (!itemPodeSerLevadoSolto(estado.fichaAtual, { ...arma, equipada: false })) {
                    // Mesma trava do passo 17 (ver criarLiItem) — desequipar
                    // aqui é o mesmo botão do Painel de Combate pra essa arma.
                    toast(`Pra guardar "${arma.nome}" primeiro coloque-a dentro de outro recipiente ou mova-a pra outra categoria — solta em "Levando consigo" ela precisa continuar equipada.`, "erro");
                    return;
                }
                alternarEquipadaItem(arma.id, querEquiparArma, arma.nome);
            });
            li.querySelector(".btn-usar-item").addEventListener("click", async (e) => {
                e.stopPropagation();
                if (!podeUsar) return;
                await iniciarUsoItem(arma, modificadoresPlanos);
            });
            const btnRecarregarCombate = li.querySelector(".btn-recarregar-item");
            if (btnRecarregarCombate) {
                btnRecarregarCombate.addEventListener("click", async (e) => {
                    e.stopPropagation();
                    await recarregarArma(arma.id, arma);
                });
            }
            const btnRetirarCarregadorCombate = li.querySelector(".btn-retirar-carregador-item");
            if (btnRetirarCarregadorCombate) {
                btnRetirarCarregadorCombate.addEventListener("click", async (e) => {
                    e.stopPropagation();
                    if (!carregadorAnexado) return;
                    await retirarCarregadorArma(arma.id, arma);
                });
            }
            const btnCarregarCamaraCombate = li.querySelector(".btn-carregar-camara-item");
            if (btnCarregarCamaraCombate) {
                btnCarregarCamaraCombate.addEventListener("click", async (e) => {
                    e.stopPropagation();
                    if (camaraCarregadaArma) return;
                    await carregarCamaraArma(arma.id, arma);
                });
            }
            li.addEventListener("click", () => abrirModalEdicao("inventario", arma.id));
            el.listaArmasCombate.appendChild(li);
        });
    }

    renderizarItensArremessaveis(modificadoresPlanos);
    renderizarManobrasCombate();
}

// Itens nas mãos: arremessar (quem tem a perícia Arremessar) e atacar com
// o objeto (quando tem dano/escala de improviso preenchido).
const PERICIAS_ATAQUE_IMPROVISADO = ["Briga de Rua", "Contundentes Curtas", "Contundentes Longas", "Lâminas Curtas", "Lâminas Longas", "Armas Brancas Exóticas"];

function renderizarItensArremessaveis(modificadoresPlanos) {
    const periciasFicha = Object.values(estado.fichaAtual.pericias || {}).map(p => p.nome);
    const temArremessar = periciasFicha.includes("Arremessar");
    const periciasAtaque = PERICIAS_ATAQUE_IMPROVISADO.filter(n => periciasFicha.includes(n));

    listaItensNasMaos(estado.fichaAtual).forEach(it => {
        // Arma que não é de fogo usa o dano próprio; o resto (inclusive
        // arma de fogo, cujo dano cadastrado é o do tiro) usa o de improviso.
        const armaBranca = ehArma(it.tag) && !!it.arma && !ehArmaDeFogo(it.periciaUso);
        const danoBase = Number(armaBranca ? it.arma.danoBase : it.danoImproviso) || 0;
        const escala = (armaBranca ? it.arma.escala : it.escalaImproviso) || null;
        const tipoDano = armaBranca ? it.arma.tipoDano : (it.tipoImproviso || "contusao");
        const extra = armaBranca && it.arma.tipoDanoExtra ? { tipoDanoExtra: it.arma.tipoDanoExtra } : {};

        const podeArremessar = temArremessar && it.periciaUso !== "Arremessar";
        const podeAtacar = !armaBranca && (danoBase > 0 || !!escala) && periciasAtaque.length > 0;
        if (!podeArremessar && !podeAtacar) return;

        const rotuloEscala = k => ESCALAS_ARMA.find(e => e.key === k)?.label;
        const textoDano = (comEscala) => `${danoBase}${comEscala && escala ? " + " + rotuloEscala(escala) : ""}`;
        const rotuloTipo = TIPOS_DANO.find(t => t.key === tipoDano)?.label;
        const resumo = [
            podeAtacar ? `Como arma: ${textoDano(true)}` : "",
            podeArremessar ? `Arremessado: ${textoDano(!!it.arremesso)}` : "",
            rotuloTipo || ""
        ].filter(Boolean).join(" · ");

        const li = document.createElement("li");
        li.innerHTML = `
            <div class="entity-main">
                <span class="entity-nome">${escapeHtml(it.nome)} <span class="mod-pill tag">na mão</span></span>
                <span class="entity-sub">${escapeHtml(resumo)}</span>
            </div>
            <div class="entity-badges">
                ${podeAtacar ? `
                    <select class="select-pericia-improviso" aria-label="Perícia do ataque">${periciasAtaque.map(n => `<option>${escapeHtml(n)}</option>`).join("")}</select>
                    <button type="button" class="btn-atacar-item btn-blue">Atacar 🎲</button>` : ""}
                ${podeArremessar ? `<button type="button" class="btn-arremessar-item btn-blue" title="Rolar d20 + Arremessar">Arremessar 🎲</button>` : ""}
            </div>
        `;
        const atacarCom = (periciaUso, comEscala) => {
            if (!combateTemParticipantes()) {
                toast("Precisa de um combate com participantes cadastrado.", "erro");
                return;
            }
            const arma = { danoBase, tipoDano, ...extra, ...(comEscala && escala ? { escala } : {}) };
            abrirModalSelecionarAlvo({ ...it, periciaUso, arma, limitarRolagemPorNivel: false }, modificadoresPlanos);
        };
        const select = li.querySelector(".select-pericia-improviso");
        select?.addEventListener("click", e => e.stopPropagation());
        li.querySelector(".btn-atacar-item")?.addEventListener("click", (e) => {
            e.stopPropagation();
            atacarCom(select.value, true);
        });
        li.querySelector(".btn-arremessar-item")?.addEventListener("click", (e) => {
            e.stopPropagation();
            atacarCom("Arremessar", !!it.arremesso);
        });
        li.addEventListener("click", () => abrirModalEdicao("inventario", it.id));
        el.listaArmasCombate.querySelector(".entity-list-empty")?.remove();
        el.listaArmasCombate.appendChild(li);
    });
}
