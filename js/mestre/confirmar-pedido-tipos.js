// CHUVA DE NEON — confirmar-pedido-tipos (partes de confirmarAcaoPendente)
import { get, ref, update, remove, push, set } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { caminhoMesa } from "../base/mesa.js?v=20270101-concentracao1";
import { resolverEntradaLevandoConsigo, itemCabeNoContainer } from "../inventario/regras-inventario.js?v=20270101-concentracao1";
import { rejeitarAcaoPendente, debitarSaldoFicha, creditarSaldoFicha } from "./pedidos-mestre.js?v=20270101-concentracao1";
import { ehContainer, arredondarMoeda, ehIdSaldoDeItem, idItemDoSaldo, campoSaldoDoItem } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { transferirItemEntreFichas } from "./transferir-item.js?v=20270101-concentracao1";
import { zerarDeterioracoesDoAtributoVeiculo } from "../veiculos/regras-veiculos-uso.js?v=20270101-concentracao1";
import { aplicarDano } from "./dano-cura.js?v=20270101-concentracao1";
import { consumirAcaoExtraCQC, consumirAcaoCombate, resetarRecuoArma } from "./combate-turnos.js?v=20270101-concentracao1";
import { aplicarFatoresRecuperacaoItens, aplicarReducaoTratamentoHospital } from "../saude/regras-ferimentos.js?v=20270101-concentracao1";
import { registrarRolagem } from "../ficha/calendario.js?v=20270101-concentracao1";
import { buscarItemBancoPorId, autopreencherItemDoBanco } from "../dados/itens-globais.js?v=20270101-concentracao1";

export async function confirmar_remover_item({ fichaId, payload }) {
  const snapFilhos = await get(ref(db, caminhoMesa(`fichas/${fichaId}/inventario`)));
        if (snapFilhos.exists()) {
            const inventarioAtual = snapFilhos.val();
            const atualizacoesFilhos = {};
            Object.entries(inventarioAtual).forEach(([itId, it]) => {
                if (it && it.dentroDe === payload.itemId) atualizacoesFilhos[`${itId}/dentroDe`] = null;
            });
            if (Object.keys(atualizacoesFilhos).length) {
                await update(ref(db, caminhoMesa(`fichas/${fichaId}/inventario`)), atualizacoesFilhos);
            }
        }
        await remove(ref(db, caminhoMesa(`fichas/${fichaId}/inventario/${payload.itemId}`)));
}

export async function confirmar_mover_item({ acao, fichaId, payload }) {
  const snapItemAtualMover = await get(ref(db, caminhoMesa(`fichas/${fichaId}/inventario/${payload.itemId}`)));
        const itemAtualMover = snapItemAtualMover.exists() ? snapItemAtualMover.val() : {};

        const dadosMover = { categoria: payload.categoriaNova };
        // Arma que sai de "Levando consigo" não pode continuar equipada
        // (ver itemPodeUsar/itemPodeEquipar em inventario.js).
        if (payload.categoriaNova !== "levando") dadosMover.equipada = false;
        // Item que muda de categoria não pode continuar "guardado"
        // dentro de um recipiente que ficou pra trás na categoria
        // antiga — mesma regra do fluxo direto do Mestre (ver
        // selectTransferir em ficha.js).
        if (itemAtualMover.dentroDe) {
            dadosMover.dentroDe = null;
            dadosMover.compartimentoId = null;
        }

        // Trava central de "item não fica solto" (ver
        // itemPodeSerLevadoSolto/resolverEntradaLevandoConsigo em
        // inventario.js, passo 12 do projeto-slots-porte.txt): só entra
        // em jogo ao MOVER PRA "levando" — sair de "levando" já é
        // sempre válido (não passa pela regra). Em vez de só travar
        // pedindo que o item JÁ esteja equipado (impossível pro
        // primeiro item — o botão de equipar só existe depois que o
        // item já está em "levando"), resolverEntradaLevandoConsigo
        // tenta automaticamente colocá-lo num lugar físico válido (na
        // mão, vestido, ou carregado nas costas), igual um "equipar"
        // faria, respeitando mãos livres/exclusividade de subtipoPorte.
        // Só cancela o pedido quando nem isso é possível.
        if (payload.categoriaNova === "levando") {
            const itemPosMudancaMover = { ...itemAtualMover, ...dadosMover };
            const snapInventarioMover = await get(ref(db, caminhoMesa(`fichas/${fichaId}/inventario`)));
            const fichaParaChecagem = { inventario: snapInventarioMover.exists() ? snapInventarioMover.val() : {} };
            const resultadoEntrada = resolverEntradaLevandoConsigo(fichaParaChecagem, itemPosMudancaMover, payload.itemId);
            if (!resultadoEntrada.ok) {
                await rejeitarAcaoPendente(acao.id);
                throw new Error(`Pedido cancelado: "${payload.itemNome || "item"}" ${resultadoEntrada.motivo}`);
            }
            if (resultadoEntrada.equipar) dadosMover.equipada = true;
        }

        await update(ref(db, caminhoMesa(`fichas/${fichaId}/inventario/${payload.itemId}`)), dadosMover);

        // Se o item movido é um recipiente (mochila etc.), o que estava
        // guardado dentro dele vai junto — muda de categoria também,
        // mas continua guardado lá dentro (dentroDe não muda).
        if (ehContainer(itemAtualMover.tag)) {
            const snapInventario = await get(ref(db, caminhoMesa(`fichas/${fichaId}/inventario`)));
            if (snapInventario.exists()) {
                const inventarioAtual = snapInventario.val();
                const atualizacoesFilhos = {};
                Object.entries(inventarioAtual).forEach(([itId, it]) => {
                    if (it && it.dentroDe === payload.itemId) atualizacoesFilhos[`${itId}/categoria`] = payload.categoriaNova;
                });
                if (Object.keys(atualizacoesFilhos).length) {
                    await update(ref(db, caminhoMesa(`fichas/${fichaId}/inventario`)), atualizacoesFilhos);
                }
            }
        }
}

export async function confirmar_guardar_item({ acao, fichaId, payload }) {
  if (payload.containerIdNovo) {
            const snapInventario = await get(ref(db, caminhoMesa(`fichas/${fichaId}/inventario`)));
            const inventarioAtual = snapInventario.exists() ? snapInventario.val() : {};
            const itemGuardando = inventarioAtual[payload.itemId] || {};
            const resultado = itemCabeNoContainer({ inventario: inventarioAtual }, payload.containerIdNovo, payload.compartimentoIdNovo, itemGuardando.volume, itemGuardando.tamanho, payload.itemId);
            if (!resultado.cabe) {
                const nomeContainer = inventarioAtual[payload.containerIdNovo]?.nome || payload.containerNomeNovo || "recipiente";
                const motivo = resultado.motivo === "tamanho"
                    ? `"${nomeContainer}" não aceita item desse tamanho.`
                    : resultado.motivo === "compartimento_invalido"
                        ? `Esse compartimento não existe mais em "${nomeContainer}".`
                        : `"${nomeContainer}" não tem mais espaço sobrando (capacidade de volume estourada).`;
                await rejeitarAcaoPendente(acao.id);
                throw new Error(`Pedido cancelado: ${motivo}`);
            }
        }
        const dadosGuardar = { dentroDe: payload.containerIdNovo || null, compartimentoId: payload.containerIdNovo ? (payload.compartimentoIdNovo || null) : null };
        if (payload.containerIdNovo && payload.categoriaNova) dadosGuardar.categoria = payload.categoriaNova;
        // Mesmo motivo do fluxo direto do Mestre em ficha.js: guardar
        // dentro de um recipiente precisa desligar "equipada", ou a flag
        // fica presa no item e volta a ocupar mão sozinha (contando pra
        // maosDisponiveis) se ele for tirado do recipiente depois sem
        // ser reequipado de propósito.
        if (payload.containerIdNovo) dadosGuardar.equipada = false;
        await update(ref(db, caminhoMesa(`fichas/${fichaId}/inventario/${payload.itemId}`)), dadosGuardar);
}

export async function confirmar_gastar_dinheiro({ fichaId, payload }) {
  await debitarSaldoFicha(fichaId, payload.saldoId, Number(payload.valor || 0));
}

export async function confirmar_mover_dinheiro({ fichaId, payload }) {
  const valor = Number(payload.valor || 0);
        await debitarSaldoFicha(fichaId, payload.saldoOrigemId, valor);
        await creditarSaldoFicha(fichaId, payload.saldoDestinoId, valor);
}

export async function confirmar_dar_item({ acao, fichaId, payload }) {
  const resultadoDar = await transferirItemEntreFichas(fichaId, payload.itemId, payload.fichaDestinoId);
        if (!resultadoDar.ok) {
            await rejeitarAcaoPendente(acao.id);
            throw new Error(`Pedido cancelado: ${resultadoDar.motivo}`);
        }
}

export async function confirmar_pegar_item_cenario({ acao, payload }) {
  const snapItemCenario = await get(ref(db, caminhoMesa(`cenarios/${payload.cenarioId}/itens/${payload.itemId}`)));
        if (!snapItemCenario.exists()) {
            await rejeitarAcaoPendente(acao.id);
            throw new Error(`Pedido cancelado: "${payload.itemNome || "item"}" não está mais no cenário (alguém já pegou antes).`);
        }
        const itemCenario = snapItemCenario.val();
        const novaRefItemCenario = push(ref(db, caminhoMesa(`fichas/${payload.fichaDestinoId}/inventario`)));
        // Mesma trava de "item não fica solto" do dar_item acima: em vez
        // de zerar equipada/dentroDe e deixar o item pairando sem lugar
        // físico nenhum, coloca ele na mão de quem pegou (se houver mão
        // livre) — o item do cenário nunca tem dentroDe/mão do
        // personagem que está pegando, então sempre passa por
        // resolverEntradaLevandoConsigo igual um item novo entrando em
        // "levando" pela primeira vez.
        const itemPosPegarCenario = { ...itemCenario, categoria: "levando", dentroDe: null, compartimentoId: null, equipada: false };
        const snapInventarioDestinoCenario = await get(ref(db, caminhoMesa(`fichas/${payload.fichaDestinoId}/inventario`)));
        const fichaDestinoParaChecagemCenario = { inventario: snapInventarioDestinoCenario.exists() ? snapInventarioDestinoCenario.val() : {} };
        const resultadoEntradaCenario = resolverEntradaLevandoConsigo(fichaDestinoParaChecagemCenario, itemPosPegarCenario, null);
        if (!resultadoEntradaCenario.ok) {
            await rejeitarAcaoPendente(acao.id);
            throw new Error(`Pedido cancelado: "${itemCenario.nome || payload.itemNome || "item"}" não pôde ser pego — ${resultadoEntradaCenario.motivo}`);
        }
        await set(novaRefItemCenario, { ...itemPosPegarCenario, equipada: resultadoEntradaCenario.equipar });
        await remove(ref(db, caminhoMesa(`cenarios/${payload.cenarioId}/itens/${payload.itemId}`)));
}

export async function confirmar_melhorar_veiculo_terceiro({ acao, tipo, payload }) {
  const { fichaAlvoId, veiculoId: veiculoAlvoId, atributoKey } = payload;
        const snapVeiculoAlvo = await get(ref(db, caminhoMesa(`fichas/${fichaAlvoId}/veiculos/${veiculoAlvoId}`)));
        if (!snapVeiculoAlvo.exists()) {
            await rejeitarAcaoPendente(acao.id);
            throw new Error(`Pedido cancelado: "${payload.veiculoNome || "o veículo"}" não existe mais.`);
        }
        const veiculoAlvo = snapVeiculoAlvo.val();
        if (tipo === "melhorar_veiculo_terceiro") {
            const nivelAtualBase = Number((veiculoAlvo.atributos || {})[atributoKey]) || 0;
            const novoNivel = Math.min(5, nivelAtualBase + 1);
            await update(ref(db, caminhoMesa(`fichas/${fichaAlvoId}/veiculos/${veiculoAlvoId}/atributos`)), { [atributoKey]: novoNivel });
        } else {
            const deterioracoesRestantes = zerarDeterioracoesDoAtributoVeiculo(veiculoAlvo.deterioracoes || [], atributoKey);
            await update(ref(db, caminhoMesa(`fichas/${fichaAlvoId}/veiculos/${veiculoAlvoId}`)), {
                deterioracoes: deterioracoesRestantes,
                pvAtual: null
            });
        }
}

export async function confirmar_instalar_implante({ acao, fichaId, payload }) {
  const { fichaAlvoId, implanteId, nivel, classificacao } = payload;

        // Trava "nunca em si mesmo" (Fase 10.2, adiantada aqui porque é
        // a mesma checagem — segunda linha de defesa caso o payload
        // chegue adulterado, já que o select do modal, Fase 4.2, já
        // impede isso no caminho normal).
        if (fichaAlvoId === fichaId) {
            await rejeitarAcaoPendente(acao.id);
            throw new Error("Pedido cancelado: instalador e paciente não podem ser a mesma ficha.");
        }

        // Revalida que o implante ainda existe no inventário do
        // paciente — ele pode ter sido removido/vendido/dado enquanto
        // o pedido esperava confirmação do Mestre.
        const snapImplante = await get(ref(db, caminhoMesa(`fichas/${fichaAlvoId}/inventario/${implanteId}`)));
        if (!snapImplante.exists()) {
            await rejeitarAcaoPendente(acao.id);
            throw new Error(`Pedido cancelado: "${payload.implanteNome || "o implante"}" não está mais no inventário do paciente.`);
        }
        const itemImplante = snapImplante.val();
        const historicoAtual = Array.isArray(itemImplante.implante?.historico) ? itemImplante.implante.historico : [];
        const linhaHistorico = { tipo: "instalar", resultado: classificacao, por: acao.nomeJogador || fichaId, em: Date.now() };

        if (classificacao === "sucesso") {
            await update(ref(db, caminhoMesa(`fichas/${fichaAlvoId}/inventario/${implanteId}/implante`)), {
                instalado: true,
                historico: [...historicoAtual, linhaHistorico]
            });
        } else if (classificacao === "falha_leve") {
            // "Falha até 5" (manual do plano, Fase 5.4): tempo perdido,
            // sem efeito mecânico nenhum — só grava o histórico, o
            // resto é narrado pela mesa.
            await update(ref(db, caminhoMesa(`fichas/${fichaAlvoId}/inventario/${implanteId}/implante`)), {
                historico: [...historicoAtual, linhaHistorico]
            });
        } else {
            // falha_grave (6+) ou critica (Fase 5.3): aplica dano ao
            // PACIENTE, proporcional ao nível do implante. O plano não
            // fixa a fórmula pra esta fase (só fixa 20×nível pra
            // Remover, Fase 8.3) — decisão tomada aqui: falha_grave
            // vale metade (10×nível), critica vale o mesmo teto de
            // Remover (20×nível) e ainda quebra o item. Sem redução de
            // armadura (dano interno de cirurgia malsucedida, não um
            // golpe externo) — aplicarDano(..., tipoDanoKey=null) já é
            // o padrão do sistema pra isso (ver causarDanoJogador/
            // causarDanoNpc acima).
            const nivelNum = Number(nivel) || 0;
            const dano = (classificacao === "critica" ? 20 : 10) * nivelNum;
            if (dano > 0) {
                await aplicarDano("ficha", fichaAlvoId, dano, null);
            }
            const atualizacoesImplante = { historico: [...historicoAtual, linhaHistorico] };
            // Item continua instalado:false (a cirurgia não terminou) —
            // crítica soma o sinal de "quebrado/inútil" (5.3), pra
            // Fase 9 (painel Implantes da aba Saúde) mostrar depois.
            if (classificacao === "critica") atualizacoesImplante.quebrado = true;
            await update(ref(db, caminhoMesa(`fichas/${fichaAlvoId}/inventario/${implanteId}/implante`)), atualizacoesImplante);
        }
}

export async function confirmar_remover_implante({ acao, fichaId, payload }) {
  const { fichaAlvoId, implanteId, nivel, classificacao } = payload;

        // Mesma trava "nunca em si mesmo" de instalar_implante acima
        // (Fase 10.2, adiantada aqui pela mesma razão).
        if (fichaAlvoId === fichaId) {
            await rejeitarAcaoPendente(acao.id);
            throw new Error("Pedido cancelado: instalador e paciente não podem ser a mesma ficha.");
        }

        const snapImplanteRemover = await get(ref(db, caminhoMesa(`fichas/${fichaAlvoId}/inventario/${implanteId}`)));
        if (!snapImplanteRemover.exists()) {
            await rejeitarAcaoPendente(acao.id);
            throw new Error(`Pedido cancelado: "${payload.implanteNome || "o implante"}" não está mais no inventário do paciente.`);
        }
        const itemImplanteRemover = snapImplanteRemover.val();
        // Revalida que o implante ainda está instalado — pode ter sido
        // removido por outra cirurgia enquanto este pedido esperava
        // confirmação (ex.: dois pedidos concorrentes pro mesmo item).
        if (!itemImplanteRemover.implante?.instalado) {
            await rejeitarAcaoPendente(acao.id);
            throw new Error(`Pedido cancelado: "${payload.implanteNome || "o implante"}" já não está mais instalado.`);
        }
        const historicoAtualRemover = Array.isArray(itemImplanteRemover.implante?.historico) ? itemImplanteRemover.implante.historico : [];
        const linhaHistoricoRemover = { tipo: "remover", resultado: classificacao, por: acao.nomeJogador || fichaId, em: Date.now() };

        // >>> DECISÃO DE DESIGN (Fase 8.2 deixava em aberto): em vez de
        // apagar o item do inventário, a remoção volta o implante pro
        // estado instalado:false — a prótese continua existindo como
        // objeto físico (pode ser vendida, dada, ou reinstalada depois
        // em outra cirurgia). Os contadores de adaptação/rejeição
        // (Fase 6) são zerados junto, já que passam a valer só enquanto
        // o implante está de fato instalado em alguém.
        const atualizacoesImplanteRemover = {
            historico: [...historicoAtualRemover, linhaHistoricoRemover]
        };

        if (classificacao === "sucesso") {
            atualizacoesImplanteRemover.instalado = false;
            atualizacoesImplanteRemover.testesAdaptacaoFeitos = 0;
            atualizacoesImplanteRemover.rejeicaoParcial = 0;
        } else {
            // Falha ou crítica (Fase 8.3): "remove + dano" — o plano diz
            // que MESMO falhando a cirurgia, o implante sai (extração
            // malfeita), só muda o dano e se o item quebra ou não.
            // 20×nível é o mesmo teto já fixado por instalar_implante
            // pra crítica (ver decisão registrada acima, Fase 5).
            atualizacoesImplanteRemover.instalado = false;
            atualizacoesImplanteRemover.testesAdaptacaoFeitos = 0;
            atualizacoesImplanteRemover.rejeicaoParcial = 0;
            const nivelNum = Number(nivel) || 0;
            const dano = 20 * nivelNum;
            if (dano > 0) {
                await aplicarDano("ficha", fichaAlvoId, dano, null);
            }
            if (classificacao === "critica") atualizacoesImplanteRemover.quebrado = true;
        }

        await update(ref(db, caminhoMesa(`fichas/${fichaAlvoId}/inventario/${implanteId}/implante`)), atualizacoesImplanteRemover);
}

export async function confirmar_pegar_dinheiro_cenario({ acao, extras, payload }) {
  const snapDinheiroCenario = await get(ref(db, caminhoMesa(`cenarios/${payload.cenarioId}/dinheiro/${payload.dinheiroId}`)));
        if (!snapDinheiroCenario.exists()) {
            await rejeitarAcaoPendente(acao.id);
            throw new Error(`Pedido cancelado: "${payload.dinheiroNome || "saldo"}" não está mais no cenário.`);
        }
        const dinheiroCenario = snapDinheiroCenario.val();
        const valorAtualCenario = Number(dinheiroCenario.valor) || 0;
        const valorPedido = Number(payload.valor) || 0;
        if (valorPedido <= 0 || valorPedido > valorAtualCenario) {
            await rejeitarAcaoPendente(acao.id);
            throw new Error(`Pedido cancelado: só sobrou ${valorAtualCenario} em "${dinheiroCenario.nome || "saldo"}" — menos do que os ${valorPedido} pedidos.`);
        }
        const saldoDestinoId = extras.saldoDestinoId;
        if (!saldoDestinoId) {
            throw new Error("Escolha em qual saldo do jogador o dinheiro vai cair antes de confirmar.");
        }
        await update(ref(db, caminhoMesa(`cenarios/${payload.cenarioId}/dinheiro/${payload.dinheiroId}`)), { valor: arredondarMoeda(valorAtualCenario - valorPedido) });
        await creditarSaldoFicha(payload.fichaDestinoId, saldoDestinoId, valorPedido);
}

export async function confirmar_transformar_dinheiro_item({ acao, fichaId, payload }) {
  const saldoId = payload.saldoId;
        const valor = Number(payload.valor) || 0;
        if (valor <= 0) {
            await rejeitarAcaoPendente(acao.id);
            throw new Error("Pedido cancelado: valor inválido.");
        }
        let saldoAtualOrigem;
        if (ehIdSaldoDeItem(saldoId)) {
            const itemId = idItemDoSaldo(saldoId);
            const campo = campoSaldoDoItem(saldoId);
            const snap = await get(ref(db, caminhoMesa(`fichas/${fichaId}/inventario/${itemId}/${campo}`)));
            saldoAtualOrigem = snap.exists() && snap.val() !== null ? Number(snap.val()) : 0;
        } else {
            const snap = await get(ref(db, caminhoMesa(`fichas/${fichaId}/saldos/${saldoId}/valor`)));
            saldoAtualOrigem = snap.exists() && snap.val() !== null ? Number(snap.val()) : 0;
        }
        if (valor > saldoAtualOrigem) {
            await rejeitarAcaoPendente(acao.id);
            throw new Error(`Pedido cancelado: o saldo já não tem mais ${valor} disponível (sobrou ${saldoAtualOrigem}).`);
        }
        await debitarSaldoFicha(fichaId, saldoId, valor);
        const novoItemRef = push(ref(db, caminhoMesa(`fichas/${fichaId}/inventario`)));
        await set(novoItemRef, {
            nome: "Dinheiro", descricao: "Grana física — pode ser dada a outro personagem ou devolvida a um saldo depois.",
            modificadores: [], ativo: true,
            tag: "dinheiro", nivelTag: null, peso: 0.05, pesoUnitario: null, volume: 0, volumeUnitario: null,
            tamanho: "pequeno", capacidadeVolume: null, tamanhoMaximoAceito: null, quantidade: null,
            categoria: "levando", dentroDe: null, periciaUso: null,
            ehSaldo: true, saldoValor: arredondarMoeda(valor),
            classeProtecao: null, calibre: null, reducoesDano: [], localProtegido: null, arma: null,
            carregador: null, projetil: null, equipavel: false, equipada: false,
            materialTipo: null, materialQualidade: null, materialQuantidade: null
        });
}

export async function confirmar_depositar_dinheiro_item({ acao, extras, fichaId, payload }) {
  const snapItem = await get(ref(db, caminhoMesa(`fichas/${fichaId}/inventario/${payload.itemId}`)));
        if (!snapItem.exists()) {
            await rejeitarAcaoPendente(acao.id);
            throw new Error(`Pedido cancelado: "${payload.itemNome || "item"}" não está mais no inventário.`);
        }
        const item = snapItem.val();
        const valorAtualItem = Number(item.saldoValor) || 0;
        const valorPedido = Number(payload.valor) || 0;
        if (valorPedido <= 0 || valorPedido > valorAtualItem) {
            await rejeitarAcaoPendente(acao.id);
            throw new Error(`Pedido cancelado: "${payload.itemNome || "item"}" só tem ${valorAtualItem} — menos do que os ${valorPedido} pedidos.`);
        }
        const saldoDestinoId = extras.saldoDestinoId;
        if (!saldoDestinoId) {
            throw new Error("Escolha em qual saldo do jogador o dinheiro vai cair antes de confirmar.");
        }
        if (valorPedido === valorAtualItem) {
            await remove(ref(db, caminhoMesa(`fichas/${fichaId}/inventario/${payload.itemId}`)));
        } else {
            await update(ref(db, caminhoMesa(`fichas/${fichaId}/inventario/${payload.itemId}`)), { saldoValor: arredondarMoeda(valorAtualItem - valorPedido) });
        }
        await creditarSaldoFicha(fichaId, saldoDestinoId, valorPedido);
}

export async function confirmar_gastar_acao_combate({ payload }) {
  if (payload.extraCQC && payload.participanteId) {
            await consumirAcaoExtraCQC(payload.participanteId);
        } else if (payload.participanteId) {
            await consumirAcaoCombate(payload.participanteId);
        }
        // Se essa ação validada era um disparo de arma de fogo, a ação
        // acaba de ser efetivamente gasta — reseta o Recuo dessa arma
        // (ver resetarRecuoArma acima) pra que o PRÓXIMO disparo (já
        // numa ação nova) comece sem penalidade acumulada.
        if (payload.ehArmaFogo && payload.idDisparo && payload.itemIdDisparo) {
            await resetarRecuoArma(payload.idDisparo, payload.itemIdDisparo);
        }
}

export async function confirmar_validar_determinacao({ fichaId, payload }) {
  const idx = Number(payload.indice);
        const snapValidadas = await get(ref(db, caminhoMesa(`fichas/${fichaId}/determinacoesValidadas`)));
        const validadas = [];
        if (snapValidadas.exists()) {
            const v = snapValidadas.val();
            if (Array.isArray(v)) v.forEach((val, i) => { validadas[i] = !!val; });
            else Object.entries(v).forEach(([k, val]) => { validadas[Number(k)] = !!val; });
        }
        for (let i = 0; i <= idx; i++) if (validadas[i] === undefined) validadas[i] = false;
        validadas[idx] = true;
        await set(ref(db, caminhoMesa(`fichas/${fichaId}/determinacoesValidadas`)), validadas);
}

export async function confirmar_iniciar_recuperacao_pv({ fichaId, payload }) {
  const snapFichaDados = await get(ref(db, caminhoMesa(`fichas/${fichaId}/dados`)));
        const dadosFicha = snapFichaDados.exists() ? snapFichaDados.val() : {};
        const tratamentoEspecializadoNoPedido = !!payload.tratamentoEspecializado;
        const emHospitalNoPedido = !!payload.emHospital;
        const saiuDoComaAtivo = !!dadosFicha.saiuDoComaPendente;
        const fatoresRecuperacaoItens = dadosFicha.fatoresRecuperacaoItens || null;
        const diasBase = Number(payload.diasNecessarios) || 0;
        const diasComComa = saiuDoComaAtivo ? diasBase * 2 : diasBase;
        const diasComFatoresItens = aplicarFatoresRecuperacaoItens(diasComComa, fatoresRecuperacaoItens);
        let diasFinal = diasComFatoresItens;
        if (tratamentoEspecializadoNoPedido) diasFinal = aplicarReducaoTratamentoHospital(diasFinal, true);
        if (emHospitalNoPedido) diasFinal = aplicarReducaoTratamentoHospital(diasFinal, true);
        await set(ref(db, caminhoMesa(`fichas/${fichaId}/dados/recuperacaoPV`)), {
            ativa: true,
            pvPerdidosInicial: Number(payload.pvPerdidos) || 0,
            diasNecessarios: diasFinal,
            diasDecorridos: 0,
            infectadoNoPedido: !!payload.infectado,
            modoNoPedido: payload.modo === "tratamento" ? "tratamento" : "padrao_vida",
            tratamentoEspecializadoNoPedido,
            emHospitalNoPedido,
            fatoresRecuperacaoItensNoPedido: fatoresRecuperacaoItens && Object.keys(fatoresRecuperacaoItens).length ? fatoresRecuperacaoItens : null,
            veioDoComaEm: saiuDoComaAtivo ? Date.now() : null,
            iniciadoEm: Date.now()
        });
        const limpezaFlags = {};
        if (saiuDoComaAtivo) limpezaFlags.saiuDoComaPendente = false;
        if (fatoresRecuperacaoItens && Object.keys(fatoresRecuperacaoItens).length) limpezaFlags.fatoresRecuperacaoItens = null;
        if (Object.keys(limpezaFlags).length) {
            await update(ref(db, caminhoMesa(`fichas/${fichaId}/dados`)), limpezaFlags);
        }
}

export async function confirmar_confirmar_coma({ fichaId }) {
  await set(ref(db, caminhoMesa(`fichas/${fichaId}/dados/coma`)), {
            ativo: true,
            entrouEm: Date.now()
        });
}

export async function confirmar_confirmar_desmaio({ fichaId }) {
  await update(ref(db, caminhoMesa(`fichas/${fichaId}/dados`)), { desmaiado: true });
}

export async function confirmar_confirmar_amputacao({ fichaId, payload }) {
  {
            const rotuloLimite = payload.limiteBatido === "membro" ? "membro" : "dedo ou orelha";
            let notaFerida = "";
            if (payload.local) {
                const snapFeridas = await get(ref(db, caminhoMesa(`fichas/${fichaId}/feridas`)));
                if (snapFeridas.exists()) {
                    const feridasDoLocal = Object.entries(snapFeridas.val())
                        .filter(([, f]) => f && f.local === payload.local)
                        .sort(([, a], [, b]) => (b.criadaEm || 0) - (a.criadaEm || 0));
                    if (feridasDoLocal.length) {
                        const [feridaIdMaisRecente] = feridasDoLocal[0];
                        await update(ref(db, caminhoMesa(`fichas/${fichaId}/feridas/${feridaIdMaisRecente}`)), { amputado: true });
                        notaFerida = " Ferida marcada como amputada na silhueta.";
                    }
                }
            }
            await registrarRolagem({
                quem: "Mestre",
                modificador: 0,
                resultado: "Amputação validada",
                detalhe: `Amputação (${rotuloLimite}) validada pelo Mestre — ${Number(payload.dano) || 0} de dano num golpe só.${notaFerida}`
            });
        }
}

export async function confirmar_guardar_acao_combate({ payload }) {
  const participanteId = payload.participanteId;
        const quantidade = Number(payload.quantidade) || 0;
        if (participanteId && quantidade > 0) {
            const caminhoGuardadas = ref(db, caminhoMesa(`combateAtivo/participantes/${participanteId}/acoesGuardadas`));
            const snapGuardadas = await get(caminhoGuardadas);
            const guardadasAtual = snapGuardadas.exists() ? Number(snapGuardadas.val()) : 0;
            await set(caminhoGuardadas, guardadasAtual + quantidade);
            await set(ref(db, caminhoMesa(`combateAtivo/participantes/${participanteId}/acoes`)), 0);
        }
}

export async function confirmar_solicitar_item({ acao, fichaId, payload }) {
  const itemBanco = await buscarItemBancoPorId(payload.itemGlobalId);
        if (!itemBanco) {
            await rejeitarAcaoPendente(acao.id);
            throw new Error(`Pedido cancelado: "${payload.itemNome || "item"}" não existe mais no Banco Global.`);
        }
        const categoriaDestino = payload.categoriaDestino || "levando";
        const itemPronto = autopreencherItemDoBanco(itemBanco, categoriaDestino);
        // Mesma trava de "item não fica solto" usada em dar_item/mover_item/
        // pegar_item_cenario acima: só entra em jogo quando o destino é
        // "levando" — o item nasce sem dentroDe/mão nenhuma, então sempre
        // passa por resolverEntradaLevandoConsigo igual um item novo
        // entrando em "levando" pela primeira vez.
        if (categoriaDestino === "levando") {
            const snapInventarioSolicitar = await get(ref(db, caminhoMesa(`fichas/${fichaId}/inventario`)));
            const fichaParaChecagemSolicitar = { inventario: snapInventarioSolicitar.exists() ? snapInventarioSolicitar.val() : {} };
            const resultadoEntradaSolicitar = resolverEntradaLevandoConsigo(fichaParaChecagemSolicitar, itemPronto, null);
            if (!resultadoEntradaSolicitar.ok) {
                await rejeitarAcaoPendente(acao.id);
                throw new Error(`Pedido cancelado: "${itemPronto.nome || "item"}" não pôde ser entregue — ${resultadoEntradaSolicitar.motivo}`);
            }
            itemPronto.equipada = resultadoEntradaSolicitar.equipar;
        }
        const novoItemRefSolicitado = push(ref(db, caminhoMesa(`fichas/${fichaId}/inventario`)));
        await set(novoItemRefSolicitado, itemPronto);
}

export async function confirmar_solicitar_dinheiro({ acao, fichaId, payload }) {
  const valorSolicitado = Number(payload.valor) || 0;
        if (valorSolicitado <= 0) {
            await rejeitarAcaoPendente(acao.id);
            throw new Error("Pedido cancelado: valor inválido.");
        }
        await creditarSaldoFicha(fichaId, payload.saldoId, valorSolicitado);
}
