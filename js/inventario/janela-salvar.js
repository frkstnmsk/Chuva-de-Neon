// CHUVA DE NEON — janela-salvar (recortado do antigo ficha.js)
import { gerarIdLocal } from "../ficha/criacao.js?v=20270101-concentracao1";
export { gerarIdLocal };
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, update, remove } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { salvarItemDoModal } from "./salvar-item-inventario.js?v=20270101-concentracao1";
import { itensArmaInstaladosEmVeiculo } from "../veiculos/regras-veiculos-uso.js?v=20270101-concentracao1";
import { buscarPericiaPorNome, ehArma, ehArmaDeFogo, atendeRequisitoPericia, ATRIBUTOS_VEICULO } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { itensDentroDe } from "./regras-inventario.js?v=20270101-concentracao1";
import { podeAdicionarDesvantagem, MAX_DESVANTAGENS } from "../ficha/criacao.js?v=20270101-concentracao1";
import { resumoSlotsEspecializacaoAtributo, especializacoesDePericiaPendentes } from "../ficha/levelup.js?v=20270101-concentracao1";
import { criarAcaoPendente } from "../mestre/pedidos-mestre.js?v=20270101-concentracao1";
import { excluirItemBanco } from "../dados/itens-globais.js?v=20270101-concentracao1";
import { TITULOS_MODAL, LISTAS_CARACTERISTICA_NARRATIVA } from "../ficha/constantes-ficha.js?v=20270101-concentracao1";
import { el, toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { caminhoBase, idAtivo, caminhoLista } from "../ficha/sincronizacao.js?v=20270101-concentracao1";
import { podeEditarPericiaAtributo, podeEditarCaracteristica, podeAdicionarCaracteristica } from "../ficha/permissoes-receitas.js?v=20270101-concentracao1";
import { fecharModal } from "./janela-base.js?v=20270101-concentracao1";
import { lerModificadoresDoModal, lerModificacoesArmaDoModal } from "./janela-modificadores.js?v=20270101-concentracao1";
import { salvarItemBancoDoModal } from "./janela-quimico-implante.js?v=20270101-concentracao1";


// ---------------------------------------------------------------------
// Salvar / Excluir entidade do modal
// ---------------------------------------------------------------------

export async function salvarEntidadeAtual() {
    if (!estado.modalContexto) return;
    const { lista, id } = estado.modalContexto;

    // Item do Banco Global: não depende de nenhuma ficha estar aberta.
    if (lista === "itensGlobais") {
        await salvarItemBancoDoModal(id);
        return;
    }

    if (!estado.fichaAtual || !idAtivo()) { toast("Nenhuma ficha selecionada.", "erro"); return; }

    if (lista === "pericias") {
        await salvarPericiaDoModal(id);
        return;
    }
    if (lista === "inventario") {
        await salvarItemDoModal(id);
        return;
    }
    if (lista === "gastosExtras") {
        await salvarGastoDoModal(id);
        return;
    }
    if (lista === "veiculos") {
        await salvarVeiculoDoModal(id);
        return;
    }

    // vantagens, desvantagens, fatosUniversais, especializacoes
    if (LISTAS_CARACTERISTICA_NARRATIVA.includes(lista) && !(id ? podeEditarCaracteristica(lista) : podeAdicionarCaracteristica(lista))) {
        toast("Só o Mestre pode fazer essa alteração.", "erro");
        return;
    }
    // Revalidação no momento de salvar (não só ao abrir o modal): cobre
    // o caso de duas abas abertas ao mesmo tempo tentando cadastrar a
    // 4ª desvantagem em paralelo.
    if (lista === "desvantagens" && !id && !estado.isMestre && !podeAdicionarDesvantagem(estado.fichaAtual)) {
        toast(`Limite de ${MAX_DESVANTAGENS} desvantagens atingido — não é possível adicionar mais.`, "erro");
        fecharModal();
        return;
    }
    const nome = el.modalNome.value.trim();
    if (!nome) { toast("Dê um nome antes de salvar.", "erro"); return; }
    // Especialização de atributo: valida o slot no momento de salvar
    // (nível 3 = 1 slot, nível 6 = 2, nível 9 = 3).
    if (!estado.isMestre && lista === "especializacoes" && el.modalEspecializacaoCategoria.value === "atributo") {
        const r = resumoSlotsEspecializacaoAtributo(estado.fichaAtual, id);
        if (r.usados >= r.total) {
            toast(r.total === 0
                ? "Especialização de atributo só a partir do nível 3."
                : `Sem slot livre de especialização de atributo (${r.usados}/${r.total} em uso, nível ${r.nivel}).`, "erro");
            return;
        }
    }
    // Preserva o estado do botão ativo/desativado ao editar um registro
    // já existente (senão salvar a descrição, por exemplo, reativaria
    // sem querer um efeito que o jogador tinha desligado).
    const existente = (id && estado.fichaAtual[lista] && estado.fichaAtual[lista][id]) || {};
    const modificadoresRegistro = lerModificadoresDoModal();
    // Registro NOVO com modificador estruturado nasce DESLIGADO — precisa
    // do clique no botão "Ativar" pra valer (ver btn-toggle-ativo em
    // renderizarListaSimples). Sem efeito nenhum cadastrado, o campo
    // `ativo` não é usado em lugar nenhum, então mantém true por padrão.
    const registro = {
        nome,
        descricao: el.modalDescricao.value.trim(),
        modificadores: modificadoresRegistro,
        ativo: existente.ativo ?? (modificadoresRegistro.length ? false : true)
    };
    // Desvantagem "Vício": guarda qual substância é o objeto do vício.
    // `diaIndiceUltimoUso` só é setado na primeira vez que uma substância
    // é informada (criação, ou edição que preenche o campo pela primeira
    // vez) — depois disso, quem zera a contagem é o botão "Consumir" do
    // item de droga correspondente (ver consumirDroga), não o modal.
    if (lista === "desvantagens" && el.modalCampoSubstanciaVicio && el.modalCampoSubstanciaVicio.style.display !== "none") {
        const substancia = el.modalSubstanciaVicio.value.trim();
        if (substancia) {
            registro.substancia = substancia;
            registro.diaIndiceUltimoUso = existente.substancia
                ? existente.diaIndiceUltimoUso
                : (estado.calendarioAtual ? estado.calendarioAtual.diaIndice : 0);
        }
    }
    // Especializações: vínculo opcional com uma perícia da ficha (só
    // organizacional/exibição — ver modal-campo-especializacao-pericia).
    if (lista === "especializacoes") {
        const ehAtributo = el.modalEspecializacaoCategoria.value === "atributo";
        registro.categoria = ehAtributo ? "atributo" : "pericia";
        registro.atributoVinculado = ehAtributo ? (el.modalEspecializacaoAtributo.value || null) : null;
        registro.periciaVinculada = ehAtributo ? null : (el.modalEspecializacaoPericia.value || null);
        // Marca qual compra do Level Up este registro está usando.
        if (!ehAtributo) {
            const compra = especializacoesDePericiaPendentes(estado.fichaAtual, id)
                .find(p => p.nome === registro.periciaVinculada);
            const mesmaPericia = existente.periciaVinculada === registro.periciaVinculada;
            const nivelEsp = (mesmaPericia && existente.nivelEspecializacao) || compra?.nivel;
            if (!estado.isMestre && !compra) {
                toast("Você não tem especialização comprada pra essa perícia.", "erro");
                return;
            }
            if (nivelEsp) registro.nivelEspecializacao = nivelEsp;
        }
        if (!estado.isMestre && !confirm("Criar a especialização? Depois de criada, só o Mestre pode editar ou remover.")) return;
    }
    const idFinal = id || gerarIdLocal();
    if (!estado.fichaAtual[lista]) estado.fichaAtual[lista] = {};
    estado.fichaAtual[lista][idFinal] = registro;
    await update(ref(db, `${caminhoBase()}/${lista}`), estado.fichaAtual[lista]);
    toast(`${TITULOS_MODAL[lista]} salvo${id ? "" : " (novo)"}.`);
    fecharModal();
}

async function salvarPericiaDoModal(id) {
    const podeEditar = podeEditarPericiaAtributo();
    if (!podeEditar) {
        toast("Edição de perícias só na Criação ou em Level Up pendente.", "erro");
        return;
    }
    const nome = el.modalPericiaValor.value;
    if (!nome) { toast("Escolha uma perícia da lista (categoria → busca).", "erro"); return; }
    // Impede duplicar a mesma perícia em dois registros.
    const duplicada = Object.entries(estado.fichaAtual.pericias || {}).find(([pid, p]) => p.nome === nome && pid !== id);
    if (duplicada) { toast("Essa perícia já está cadastrada.", "erro"); return; }

    // Requisito de acesso (ex.: Força Bruta — manual pg. 22): só se aplica
    // a quem ainda não tem essa perícia cadastrada (id novo). Godmode do
    // Mestre ignora isso, igual ao resto das travas de edição.
    if (!id && !(estado.isMestre && estado.godmodeAtivo)) {
        const requisito = atendeRequisitoPericia(nome, estado.fichaAtual.dados, estado.fichaAtual.pericias);
        if (!requisito.ok) { toast(requisito.motivo, "erro"); return; }
    }

    const nivel = Math.max(0, Math.min(5, Number(el.modalNivel.value) || 0));
    // As especializações compradas ficam na perícia: editar não pode apagar.
    const anterior = id ? estado.fichaAtual.pericias[id] : null;
    const registro = {
        especializacoes: anterior?.nome === nome ? (anterior.especializacoes || []) : [],
        vinculos: anterior?.nome === nome ? (anterior.vinculos || []) : [],
        nome,
        nivel,
        descricao: el.modalDescricao.value.trim(),
        modificadores: lerModificadoresDoModal(),
        legado: !buscarPericiaPorNome(nome)
    };
    const idFinal = id || gerarIdLocal();
    estado.fichaAtual.pericias[idFinal] = registro;
    await update(ref(db, `${caminhoBase()}/${caminhoLista("pericias")}`), estado.fichaAtual.pericias);
    toast("Perícia salva.");
    fecharModal();
}

// Monta o objeto `arma` a partir do modal — compartilhado entre item de
// inventário e item do Banco Global. Sempre grava danoBase (número) e
// tipoDano; escala só se não for arma de fogo; e as características de
// Arma de Fogo (capacidade, disparos por turno, precisão, dificuldade
// de acerto, alcance, recuo, efeito extra) só quando a perícia vinculada
// for uma perícia de Arma de Fogo. `armaExistente` é o `arma` do item
// antes de editar (ou null pra item novo/Banco Global) — só serve pra
// preservar `camaraCarregada` e `carregadorInterno.municaoAtual`, que são
// estado de jogo (bala já carregada), não campos que o modal deixa o
// jogador escolher direto.
export function lerConfigArmaDoModal(periciaUso, calibre, armaExistente, tag) {
    const ehFogo = ehArmaDeFogo(periciaUso);
    const armaTag = ehArma(tag);
    // "Usa carregador?" é escolha explícita (checkbox) desde que deixou
    // de ser automática por calibre — ver armaUsaCarregador. Sem
    // carregador, nunca grava carregadorId, mesmo que o select escondido
    // ainda tenha um valor antigo.
    const usaCarregador = ehFogo && !!(el.modalArmaUsaCarregador ? el.modalArmaUsaCarregador.checked : true);
    const temCamaraExtra = ehFogo && usaCarregador && !!(el.modalArmaTemCamaraExtra && el.modalArmaTemCamaraExtra.checked);
    // Sem carregador removível (revólver, escopeta...), a "Capacidade"
    // vira a capacidade real do tambor/câmara — a munição mora dentro da
    // própria arma (arma.carregadorInterno), igual ao carregador de uma
    // arma normal, só que sem ser um item separado. Preserva a munição já
    // carregada ao editar (clampada pra nova capacidade, pra não sobrar
    // munição "fantasma" se o jogador reduzir a capacidade depois).
    const capacidadeInterna = ehFogo ? (Number(el.modalArmaCapacidade.value) || 0) : 0;
    const carregadorInternoExistente = (armaExistente && !usaCarregador) ? armaExistente.carregadorInterno : null;
    return {
        danoBase: Number(el.modalArmaDanoBase.value) || 0,
        tipoDano: el.modalArmaTipoDano.value,
        // Tipo de dano extra — só se salva em arma branca (não-fogo) e só
        // se algo de fato foi escolhido (select vazio = "-- nenhum --").
        // Ver escolha na hora de atacar em abrirModalSelecionarAlvo/
        // resolverAtaque e em abrirModalArremessar/resolverArremessar.
        tipoDanoExtra: (!ehFogo && el.modalArmaTipoDanoExtra.value) ? el.modalArmaTipoDanoExtra.value : null,
        escala: ehFogo ? null : (el.modalArmaEscala.value || null),
        // Dilaceração (item 7 do plano de saúde/complicações) — só se
        // aplica a arma de verdade (fogo ou branca), nunca a explosivo
        // (que dilacera automaticamente por dano, sem checkbox).
        dilacera: armaTag ? !!el.modalArmaDilacera.checked : false,
        dilaceraEmGolpeNormal: (armaTag && !ehFogo) ? !!el.modalArmaDilaceraGolpeNormal.checked : false,
        modificacoesArma: lerModificacoesArmaDoModal(),
        capacidade: capacidadeInterna,
        carregadorInterno: (ehFogo && !usaCarregador) ? {
            capacidadeMax: capacidadeInterna,
            municaoAtual: Math.min(capacidadeInterna, (carregadorInternoExistente && Number(carregadorInternoExistente.municaoAtual)) || 0),
            projeteisCarregados: carregadorInternoExistente ? (carregadorInternoExistente.projeteisCarregados || []) : []
        } : null,
        disparosPorTurno: ehFogo ? (Number(el.modalArmaDisparosTurno.value) || 1) : null,
        precisao: ehFogo ? (Number(el.modalArmaPrecisao.value) || 0) : null,
        dificuldadeAcerto: ehFogo ? (Number(el.modalArmaDificuldadeAcerto.value) || 0) : null,
        alcance: ehFogo ? (el.modalArmaAlcance.value || null) : null,
        recuo: ehFogo ? (el.modalArmaRecuo.value || null) : null,
        efeitoExtra: ehFogo ? el.modalArmaEfeitoExtra.value.trim() : "",
        usaCarregador,
        carregadorId: usaCarregador ? (el.modalArmaCarregador.value || null) : null,
        temCamaraExtra,
        camaraCarregada: temCamaraExtra ? !!(armaExistente && armaExistente.camaraCarregada) : false,
        // Explosivo (manual pg. 81-82): dificuldadeArmar é a que fica
        // gravada no ITEM pronto e é rolada de novo toda vez que ele é
        // armado/usado (diferente da dificuldade de CRIAR, que já foi
        // testada uma vez lá na receita). raio e módulo são referência
        // pro Mestre/jogador na hora de narrar o uso — ver
        // abrirModalArmarExplosivo.
        modeloPadrao: tag === "explosivo" ? (el.modalExplosivoModelo.value || null) : null,
        dificuldadeArmar: tag === "explosivo" ? (Number(el.modalExplosivoDificuldadeArmar.value) || 0) : null,
        raio: tag === "explosivo" ? (Number(el.modalExplosivoRaio.value) || 0) : null,
        moduloDetonacao: tag === "explosivo" ? (el.modalExplosivoModulo.value || null) : null,
        // Módulo acoplado como item (ver acoplarModuloExplosivo): o modal não
        // edita isso, só preserva o que já estava gravado.
        moduloItemId: tag === "explosivo" ? ((armaExistente && armaExistente.moduloItemId) || null) : null
    };
}

async function salvarGastoDoModal(id) {
    const nome = el.modalNome.value.trim();
    if (!nome) { toast("Dê um nome ao gasto.", "erro"); return; }
    const registro = {
        nome,
        descricao: el.modalDescricao.value.trim(),
        valor: Number(el.modalNivel.value) || 0
    };
    const idFinal = id || gerarIdLocal();
    if (!estado.fichaAtual.gastosExtras) estado.fichaAtual.gastosExtras = {};
    estado.fichaAtual.gastosExtras[idFinal] = registro;
    await update(ref(db, `${caminhoBase()}/gastosExtras`), estado.fichaAtual.gastosExtras);
    toast("Gasto salvo.");
    fecharModal();
}

// Criar/editar veículo — só o Mestre (ver plano-veiculos.txt, fase 5).
// Cada atributo é lido do select correspondente (data-veiculo-atributo,
// montado em prepararModalVeiculo) e travado em 0-5 por segurança, caso
// o dado salvo no Firebase esteja fora da escala.
//
// Chave (adendo ao plano): todo veículo NOVO nasce trancado e ganha
// junto, no mesmo save, um item tag "chave" no inventário desta mesma
// ficha, apontando pra ele (veiculoId). Só acontece na criação (sem
// `id`) — editar os atributos de um veículo já existente não mexe no
// estado de trancado nem cria chave duplicada.
async function salvarVeiculoDoModal(id) {
    if (!estado.isMestre) { toast("Só o Mestre pode criar ou editar veículos.", "erro"); return; }
    const nome = el.modalNome.value.trim();
    if (!nome) { toast("Dê um nome ao veículo antes de salvar.", "erro"); return; }
    const tipo = el.modalTipoVeiculo.value || "pessoal";
    const atributos = {};
    ATRIBUTOS_VEICULO.forEach(chave => {
        const select = el.modalVeiculoAtributos.querySelector(`[data-veiculo-atributo="${chave}"]`);
        atributos[chave] = Math.max(0, Math.min(5, Number(select?.value) || 0));
    });
    const existente = (id && estado.fichaAtual.veiculos && estado.fichaAtual.veiculos[id]) || {};
    const ehVeiculoNovo = !id;
    const idFinal = id || gerarIdLocal();

    let chaveItemId = existente.chaveItemId || null;
    if (!estado.fichaAtual.inventario) estado.fichaAtual.inventario = {};
    if (ehVeiculoNovo) {
        chaveItemId = gerarIdLocal();
        estado.fichaAtual.inventario[chaveItemId] = {
            nome: `Chave: ${nome}`,
            descricao: "",
            modificadores: [],
            ativo: true,
            tag: "chave",
            nivelTag: null,
            peso: 0.05,
            pesoUnitario: null,
            volume: 0,
            volumeUnitario: null,
            tamanho: "pequeno",
            capacidadeVolume: null,
            tamanhoMaximoAceito: null,
            quantidade: null,
            categoria: "levando",
            dentroDe: null,
            periciaUso: null,
            ehSaldo: false,
            saldoValor: 0,
            classeProtecao: null,
            calibre: null,
            reducoesDano: [],
            localProtegido: null,
            arma: null,
            carregador: null,
            projetil: null,
            equipavel: false,
            equipada: false,
            materialTipo: null,
            materialQualidade: null,
            materialQuantidade: null,
            veiculoId: idFinal
        };
    }

    const checkboxTrancado = document.getElementById("modal-veiculo-trancado");
    const registro = {
        nome,
        tipo,
        atributos,
        // Vida do veículo (Fase 2 — ver plano-veiculos-fase2.txt): salvar
        // via este modal (nome/tipo/atributos/trava) usa `update()` com o
        // caminho inteiro do veículo, que SUBSTITUI o nó — sem preservar
        // esses dois campos aqui, editar qualquer atributo apagaria o
        // dano/deterioração já acumulados. Veículo novo nasce "cheio"
        // (pvAtual null) e sem deteriorações, igual antes da Fase 2.
        pvAtual: ehVeiculoNovo ? null : (existente.pvAtual ?? null),
        deterioracoes: ehVeiculoNovo ? [] : (existente.deterioracoes || []),
        criadoEm: existente.criadoEm || Date.now(),
        trancado: ehVeiculoNovo ? true : (checkboxTrancado ? checkboxTrancado.checked : (existente.trancado ?? false)),
        chaveItemId
    };
    if (!estado.fichaAtual.veiculos) estado.fichaAtual.veiculos = {};
    estado.fichaAtual.veiculos[idFinal] = registro;

    // Grava os dois nós juntos — se a chave for criada mas o veículo
    // falhar (ou vice-versa), pelo menos não fica um órfão referenciando
    // o outro que nunca chegou a existir no Firebase.
    const atualizacoes = {};
    atualizacoes[`${caminhoBase()}/veiculos/${idFinal}`] = registro;
    if (ehVeiculoNovo) atualizacoes[`${caminhoBase()}/inventario/${chaveItemId}`] = estado.fichaAtual.inventario[chaveItemId];
    await update(ref(db), atualizacoes);

    toast(ehVeiculoNovo ? "Veículo criado, com chave no inventário." : "Veículo salvo.");
    fecharModal();
}

export async function excluirEntidadeAtual() {
    if (!estado.modalContexto || !estado.modalContexto.id) return;
    const { lista, id } = estado.modalContexto;

    if (lista === "itensGlobais") {
        if (!estado.isMestre) { toast("Só o Mestre gerencia a Biblioteca de Itens.", "erro"); return; }
        if (!confirm("Excluir este item do Banco Global? Isso não afeta itens já copiados pra fichas.")) return;
        await excluirItemBanco(id);
        toast("Item removido do Banco Global.");
        fecharModal();
        return;
    }

    if (!estado.fichaAtual || !idAtivo()) { toast("Nenhuma ficha selecionada.", "erro"); return; }

    if (lista === "pericias" && !podeEditarPericiaAtributo()) {
        toast("Edição de perícias só na Criação ou em Level Up pendente.", "erro");
        return;
    }

    if (LISTAS_CARACTERISTICA_NARRATIVA.includes(lista) && !podeEditarCaracteristica(lista)) {
        toast("Só o Mestre pode remover isso.", "erro");
        return;
    }

    if (lista === "veiculos" && !estado.isMestre) {
        toast("Só o Mestre pode remover veículos.", "erro");
        return;
    }

    // Item de inventário, pedido por um jogador: não apaga na hora — vira
    // um pedido pendente pro Mestre aprovar (regra 4).
    if (lista === "inventario" && !estado.isMestre) {
        const item = estado.fichaAtual.inventario[id];
        if (!item) return;
        if (!confirm(`Pedir ao Mestre pra remover "${item.nome}" do seu inventário?`)) return;
        const nomeJogador = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || estado.fichaAtualId;
        await criarAcaoPendente({
            tipo: "remover_item",
            fichaId: estado.fichaAtualId,
            nomeJogador,
            detalhe: `${nomeJogador} quer deletar "${item.nome}".`,
            payload: { itemId: id, itemNome: item.nome }
        });
        toast("Pedido de remoção enviado ao Mestre.");
        fecharModal();
        return;
    }

    if (!confirm("Excluir este registro? Essa ação não pode ser desfeita.")) return;

    // Excluir um item-recipiente não pode levar junto (nem "sumir" com)
    // o que estava guardado dentro dele — os itens filhos voltam a
    // aparecer soltos na lista (dentroDe some).
    if (lista === "inventario") {
        await destravarItensDeDentro(id);
    }

    // Excluir um veículo não pode deixar a(s) chave(s) dele órfãs no
    // inventário — apontando pra um veiculoId que não existe mais (ver
    // plano-veiculos.txt, adendo "chave"). Remove TODAS as chaves que
    // apontam pra esse veículo, não só a "oficial" (chaveItemId) — pode
    // ter cópia extra feita por reporChaveVeiculo.
    if (lista === "veiculos" && estado.fichaAtual.inventario) {
        const chavesOrfas = Object.entries(estado.fichaAtual.inventario)
            .filter(([, it]) => it && it.tag === "chave" && it.veiculoId === id)
            .map(([itemId]) => itemId);
        for (const itemId of chavesOrfas) {
            delete estado.fichaAtual.inventario[itemId];
            await remove(ref(db, `${caminhoBase()}/inventario/${itemId}`));
        }

        // Mesmo motivo, pros acessórios-arma montados nele (Fase 5c do
        // plano — ver plano-acessorios-veiculo.txt, seção "FASE 5c"):
        // sem isso, a arma ficava com item.instaladoEmVeiculoId apontando
        // pra um veículo que não existe mais e sem nenhum botão na UI
        // pra desmontar (o "Remover do veículo" só existe dentro do
        // card do próprio veículo, que acabou de sumir). A arma em si
        // NÃO é apagada — só solta de volta pro inventário normal,
        // mesmo comportamento de removerArmaDoVeiculo.
        const armasOrfas = itensArmaInstaladosEmVeiculo(estado.fichaAtual.inventario, id);
        for (const arma of armasOrfas) {
            estado.fichaAtual.inventario[arma.id] = { ...estado.fichaAtual.inventario[arma.id], instaladoEmVeiculoId: null, slotVeiculo: null };
            await update(ref(db, `${caminhoBase()}/inventario/${arma.id}`), { instaladoEmVeiculoId: null, slotVeiculo: null });
        }
    }

    delete estado.fichaAtual[lista][id];
    await remove(ref(db, `${caminhoBase()}/${caminhoLista(lista)}/${id}`));
    toast("Excluído.");
    fecharModal();
}

// Solta (dentroDe = null) todos os itens que estavam guardados dentro
// do recipiente containerId — usado antes de excluir um recipiente
// (direto pelo Mestre) ou ao processar um "remover_item" pendente que
// aponta pra um recipiente (ver mestre.js/confirmarAcaoPendente).
async function destravarItensDeDentro(containerId) {
    const filhos = itensDentroDe(estado.fichaAtual, containerId);
    if (!filhos.length) return;
    const atualizacoes = {};
    filhos.forEach(f => { atualizacoes[f.id] = { ...estado.fichaAtual.inventario[f.id], dentroDe: null }; });
    Object.assign(estado.fichaAtual.inventario, atualizacoes);
    const payload = {};
    filhos.forEach(f => { payload[`${f.id}/dentroDe`] = null; });
    await update(ref(db, `${caminhoBase()}/inventario`), payload);
}
