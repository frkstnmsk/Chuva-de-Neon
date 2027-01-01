// CHUVA DE NEON — janela-base (recortado do antigo ficha.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { abrirModalCriarReceita } from "../oficina/janela-criar-receita.js?v=20270101-concentracao1";
import { prepararModalPericia } from "../pericias/aba-pericias.js?v=20270101-concentracao1";
import { ATRIBUTOS_PRIMARIOS } from "../ficha/regras-atributos.js?v=20270101-concentracao1";
import { nomeCategoria, listaContainersDisponiveis, TAMANHOS_ITEM, SUBTIPOS_PORTE } from "./regras-inventario.js?v=20270101-concentracao1";
import { podeAdicionarDesvantagem, MAX_DESVANTAGENS } from "../ficha/criacao.js?v=20270101-concentracao1";
import { resumoSlotsEspecializacaoAtributo, categoriaEspecializacao, especializacoesDePericiaPendentes } from "../ficha/levelup.js?v=20270101-concentracao1";
import { TITULOS_MODAL, LISTAS_CARACTERISTICA_NARRATIVA } from "../ficha/constantes-ficha.js?v=20270101-concentracao1";
import { el, toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { podeAdicionarCaracteristica, podeEditarCaracteristica } from "../ficha/permissoes-receitas.js?v=20270101-concentracao1";
import { escapeHtml } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { limparImagemModal } from "./janela-imagem.js?v=20270101-concentracao1";
import { prepararModalItem } from "./janela-item-campos.js?v=20270101-concentracao1";
import { prepararModalGasto, prepararModalVeiculo, montarListaModificadores } from "./janela-modificadores.js?v=20270101-concentracao1";
import { gerarIdLocal, salvarEntidadeAtual, excluirEntidadeAtual } from "./janela-salvar.js?v=20270101-concentracao1";


// =====================================================================
// MODAL GENÉRICO DE ENTIDADE
// =====================================================================
// Cobre: pericias, inventario, vantagens, desvantagens, fatosUniversais,
// especializacoes, gastosExtras. `estado.modalContexto` guarda { lista, id } —
// id null/undefined = criando um registro novo.

export function abrirModalNovo(lista) {
    if (lista !== "itensGlobais" && !estado.fichaAtual) {
        toast("Selecione uma ficha (aba \"Fichas ativas\", se você for o Mestre) antes de adicionar isso.", "erro");
        return;
    }
    // itensGlobais: o Mestre gerencia a Biblioteca livremente; o jogador só
    // pode CRIAR um item novo por aqui (abrirModalNovo nunca tem id, então
    // isso nunca vira uma edição de item alheio) — pensado pro fluxo
    // "Solicitar item" (abas/inventario.js), quando o item que ele quer
    // ainda não existe no banco. Editar/excluir um item já existente
    // continua travado só pro Mestre (ver salvarItemBancoDoModal/
    // excluirEntidadeAtual).
    if (LISTAS_CARACTERISTICA_NARRATIVA.includes(lista) && !podeAdicionarCaracteristica(lista)) {
        toast(lista === "especializacoes"
            ? "Compre uma especialização ao subir de nível antes de criar."
            : "Só o Mestre pode adicionar isso agora.", "erro");
        return;
    }
    // Trava de limite de Desvantagens (regra: no máximo 3, mesmo pro
    // Mestre editando durante a criação — a exceção de "sem limite" do
    // Mestre vale só pra edição narrativa fora da criação, não pra
    // burlar o teto de pontos bônus).
    if (lista === "desvantagens" && !estado.isMestre && !podeAdicionarDesvantagem(estado.fichaAtual)) {
        toast(`Limite de ${MAX_DESVANTAGENS} desvantagens atingido — não é possível adicionar mais.`, "erro");
        return;
    }
    if (lista === "veiculos" && !estado.isMestre) {
        toast("Só o Mestre pode adicionar veículos.", "erro");
        return;
    }
    estado.modalContexto = { lista, id: null };
    estado.criarItemApenasNoBanco = false;
    estado.cenarioIdParaCriarItem = null;
    prepararModalParaLista(lista, null);
    el.modal.classList.add("active");
}

// Abre o modal de item completo (mesmos campos do Banco Global: tag,
// peso, perícia, dano etc.) mas com o resultado indo direto pro
// cenário informado em vez da Biblioteca de Itens — ver
// estado.cenarioIdParaCriarItem e o branch correspondente em
// salvarItemBancoDoModal. Só o Mestre chega até aqui (o próprio
// Gerenciador de Cenário já é uma tela exclusiva dele).
export function abrirModalNovoItemParaCenario(cenarioId) {
    if (!estado.isMestre) { toast("Só o Mestre pode criar itens no cenário.", "erro"); return; }
    estado.modalContexto = { lista: "itensGlobais", id: null };
    estado.criarItemApenasNoBanco = false;
    estado.cenarioIdParaCriarItem = cenarioId;
    prepararModalParaLista("itensGlobais", null);
    el.modalTitulo.innerText = "Novo item no cenário";
    el.modal.classList.add("active");
}

export function abrirModalEdicao(lista, id) {
    estado.modalContexto = { lista, id };
    estado.criarItemApenasNoBanco = false;
    estado.cenarioIdParaCriarItem = null;
    const objeto = lista === "itensGlobais"
        ? estado.itensGlobaisCache.find(it => it.id === id)
        : estado.fichaAtual[lista] && estado.fichaAtual[lista][id];
    prepararModalParaLista(lista, objeto);
    el.modal.classList.add("active");
}

export function fecharModal() {
    el.modal.classList.remove("active");
    estado.modalContexto = null;
    estado.cenarioIdParaCriarItem = null;
    // Retoma o modal de receita que ficou pendente (ver comentário na
    // declaração de estado.receitaAguardandoVinculo) — dispara em QUALQUER
    // fechamento do modal de item enquanto há uma receita esperando
    // (salvo com sucesso, cancelado, ou fechado clicando fora).
    if (estado.receitaAguardandoVinculo) {
        const pendente = estado.receitaAguardandoVinculo;
        const idBanco = estado.idBancoParaRetomarReceita;
        estado.receitaAguardandoVinculo = null;
        estado.idBancoParaRetomarReceita = null;
        toast(idBanco
            ? `Item "${pendente.rascunho.nome}" criado no Banco Global — voltando pra receita já vinculada.`
            : `Voltando pra receita (nenhum item novo foi salvo no Banco Global, então ela continua sem vínculo).`);
        abrirModalCriarReceita(pendente.receitaExistente, pendente.opcoesSlot, {
            ...pendente.rascunho,
            itemGlobalId: idBanco || pendente.rascunho.itemGlobalId || null
        });
    }
}

function esconderTodosCamposEspeciais() {
    el.modalItemBancoOpcoes.style.display = "none";
    el.modalCampoSalvarBanco.style.display = "none";
    // Reset do estado especial deixado pelo fluxo "+ Criar item no Banco
    // Global" da receita (ver estado.criarItemApenasNoBanco) — sem isso, o
    // checkbox travado/o aviso ficavam grudados pra qualquer próximo
    // "+ Adicionar item" comum que reusasse este mesmo modal.
    el.modalSalvarBanco.disabled = false;
    const avisoSoBancoAntigo = el.modalCampoSalvarBanco.querySelector(".hint-item-so-banco");
    if (avisoSoBancoAntigo) avisoSoBancoAntigo.remove();
    el.modalCampoCategoriaPericia.style.display = "none";
    el.modalCampoPericiaBusca.style.display = "none";
    el.modalCampoNivel.style.display = "none";
    el.modalCampoTag.style.display = "none";
    el.modalCampoImagem.style.display = "none";
    limparImagemModal();
    el.modalCampoNivelTag.style.display = "none";
    el.modalCampoInstalarVeiculo.style.display = "none";
    el.modalCampoPericiaUso.style.display = "none";
    el.modalCampoEspecializacaoPericia.style.display = "none";
    el.modalCampoEspecializacaoCategoria.style.display = "none";
    el.modalCampoEspecializacaoAtributo.style.display = "none";
    const hintEspecializacoesPericiaExistente = document.getElementById("hint-especializacoes-pericia");
    if (hintEspecializacoesPericiaExistente) hintEspecializacoesPericiaExistente.style.display = "none";
    el.hintFerramentaCriacaoGeral.style.display = "none";
    el.modalCampoClasseProtecao.style.display = "none";
    el.modalCampoLocalProtegido.style.display = "none";
    el.modalCampoPeso.style.display = "none";
    el.modalCampoVolume.style.display = "none";
    el.modalCampoTamanho.style.display = "none";
    el.modalCampoSubtipoPorte.style.display = "none";
    el.modalCampoCompartimentos.style.display = "none";
    el.modalCampoQuantidade.style.display = "none";
    el.modalCampoCategoriaItem.style.display = "none";
    el.modalCampoCategoriaBanco.style.display = "none";
    el.modalCampoGuardarDentro.style.display = "none";
    el.modalCampoMaterialTipo.style.display = "none";
    el.modalCampoMaterialQualidade.style.display = "none";
    el.modalCampoMaterialQuantidade.style.display = "none";
    el.modalConfigArma.style.display = "none";
    el.modalConfigExplosivo.style.display = "none";
    el.modalConfigImplante.style.display = "none";
    el.modalConfigReducaoDano.style.display = "none";
    el.modalCampoEfeitosMedicos.style.display = "none";
    el.modalCampoSubstanciaVicio.style.display = "none";
    el.modalCampoTipoVeiculo.style.display = "none";
    el.modalConfigVeiculo.style.display = "none";
    el.modalCampoCalibre.style.display = "none";
    el.modalCampoMaosNecessarias.style.display = "none";
    el.modalCampoLimitarRolagem.style.display = "none";
    el.modalCampoEquipavel.style.display = "none";
    el.modalCampoItemSaldo.style.display = "none";
    el.modalCampoJaEquipar.style.display = "none";
    el.modalCampoCarregadorCapacidade.style.display = "none";
    el.modalCampoProjetilQuantidade.style.display = "none";
    el.modalSecaoNarrativa.style.display = "";
    el.modalNome.parentElement.style.display = "flex";
    document.querySelector('label[for="modal-nivel"]').innerText = "Nível (0–5)";
    el.modalNivel.min = 0; el.modalNivel.max = 5;
}

function prepararModalParaLista(lista, objetoExistente) {
    esconderTodosCamposEspeciais();
    el.modalExcluir.style.display = objetoExistente ? "inline-block" : "none";
    el.modalTitulo.innerText = (objetoExistente ? "Editar " : "Novo: ") + TITULOS_MODAL[lista];
    el.modalDescricao.value = objetoExistente ? (objetoExistente.descricao || "") : "";
    montarListaModificadores(objetoExistente ? (objetoExistente.modificadores || []) : []);

    if (lista === "pericias") {
        prepararModalPericia(objetoExistente);
    } else if (lista === "inventario" || lista === "itensGlobais") {
        prepararModalItem(objetoExistente, lista === "itensGlobais");
    } else if (lista === "gastosExtras") {
        prepararModalGasto(objetoExistente);
    } else if (lista === "veiculos") {
        prepararModalVeiculo(objetoExistente);
    } else {
        // vantagens, desvantagens, fatosUniversais, especializacoes: nome + descrição + modificadores
        el.modalNome.value = objetoExistente ? (objetoExistente.nome || "") : "";
        if (lista === "desvantagens" && el.modalCampoSubstanciaVicio) {
            const nomeAtual = el.modalNome.value;
            const ehVicio = /vic[ií]o/i.test(nomeAtual);
            el.modalCampoSubstanciaVicio.style.display = ehVicio ? "flex" : "none";
            el.modalSubstanciaVicio.value = objetoExistente ? (objetoExistente.substancia || "") : "";
        } else if (el.modalCampoSubstanciaVicio) {
            el.modalCampoSubstanciaVicio.style.display = "none";
            el.modalSubstanciaVicio.value = "";
        }
        if (lista === "especializacoes") {
            el.modalCampoEspecializacaoCategoria.style.display = "flex";
            // Jogador criando: só pode escolher o que tem direito.
            const restrito = !objetoExistente && !estado.isMestre;
            const idEditando = estado.modalContexto ? estado.modalContexto.id : null;
            const pendentes = especializacoesDePericiaPendentes(estado.fichaAtual, idEditando);
            const slots = resumoSlotsEspecializacaoAtributo(estado.fichaAtual, idEditando);
            Array.from(el.modalEspecializacaoCategoria.options).forEach(o => {
                o.disabled = restrito && (o.value === "atributo" ? slots.livres === 0 : pendentes.length === 0);
            });
            el.modalEspecializacaoCategoria.value = restrito
                ? (pendentes.length ? "pericia" : "atributo")
                : categoriaEspecializacao(objetoExistente);
            el.modalEspecializacaoAtributo.innerHTML = ATRIBUTOS_PRIMARIOS.map(a => `<option value="${a.key}">${escapeHtml(a.label)}</option>`).join("");
            el.modalEspecializacaoAtributo.value = (objetoExistente && objetoExistente.atributoVinculado) || ATRIBUTOS_PRIMARIOS[0].key;
            const atualizarCategoriaEspecializacao = () => {
                const ehAtributo = el.modalEspecializacaoCategoria.value === "atributo";
                el.modalCampoEspecializacaoAtributo.style.display = ehAtributo ? "flex" : "none";
                el.modalCampoEspecializacaoPericia.style.display = ehAtributo ? "none" : "flex";
                el.hintSlotsEspecializacaoAtributo.style.display = ehAtributo ? "block" : "none";
                el.hintSlotsEspecializacaoAtributo.textContent = `Nível ${slots.nivel}: ${slots.usados}/${slots.total} slot(s) de atributo em uso${slots.livres === 0 ? " — nenhum slot livre." : "."}`;
            };
            el.modalEspecializacaoCategoria.onchange = atualizarCategoriaEspecializacao;
            atualizarCategoriaEspecializacao();
            const periciaVinculadaAtual = (objetoExistente && objetoExistente.periciaVinculada) || "";
            const opcao = (valor, texto) => `<option value="${escapeHtml(valor)}">${escapeHtml(texto)}</option>`;
            if (restrito) {
                const nomes = [...new Set(pendentes.map(p => p.nome))];
                el.modalEspecializacaoPericia.innerHTML = nomes.map(n =>
                    opcao(n, `${n} — especialização de nível ${pendentes.find(p => p.nome === n).nivel}`)).join("");
                el.modalEspecializacaoPericia.value = nomes[0] || "";
            } else {
                const nomes = Object.values(estado.fichaAtual.pericias || {}).map(p => p.nome);
                if (periciaVinculadaAtual && !nomes.includes(periciaVinculadaAtual)) nomes.push(periciaVinculadaAtual);
                el.modalEspecializacaoPericia.innerHTML = opcao("", "-- nenhuma --") +
                    nomes.sort((a, b) => a.localeCompare(b)).map(n => opcao(n, n)).join("");
                el.modalEspecializacaoPericia.value = periciaVinculadaAtual;
            }
        }
    }

    // Trava de edição de item (regra 3): jogador só pode VER um item que
    // já está no inventário — características, mods e status ficam
    // travados. Ele ainda pode pedir a remoção (vira um pedido pendente
    // pro Mestre aprovar, regra 4), mas não pode editar/salvar direto.
    // "itensGlobais" entra na mesma trava quando o jogador está só
    // INSPECIONANDO um item que já existe no Banco Global (ver botão
    // "Inspecionar" no fluxo de "Solicitar item", abas/inventario.js, e no
    // card de "Ações Pendentes" do Mestre) — objetoExistente null (criando
    // um item novo pelo próprio jogador) continua totalmente editável.
    const somenteLeituraItem = (lista === "inventario" || lista === "itensGlobais") && !!objetoExistente && !estado.isMestre;
    // Vantagem/Desvantagem/Fato/Especialização já existente: quem não
    // pode editar (ver permissoes-receitas.js) só visualiza.
    const somenteLeituraCaracteristica = !!objetoExistente && LISTAS_CARACTERISTICA_NARRATIVA.includes(lista) && !podeEditarCaracteristica(lista);
    const somenteLeitura = somenteLeituraItem || somenteLeituraCaracteristica;
    aplicarSomenteLeituraModal(somenteLeitura);
    if (somenteLeituraCaracteristica) {
        el.modalTitulo.innerText += " (somente leitura)";
        el.modalExcluir.style.display = "none";
    } else if (somenteLeituraItem) {
        el.modalTitulo.innerText += " (somente leitura)";
        if (lista === "itensGlobais") {
            // Item do Banco Global: jogador só inspeciona, sem opção de
            // pedir remoção (isso não existe pra Biblioteca — quem exclui
            // um item de lá é só o Mestre, direto).
            el.modalExcluir.style.display = "none";
        } else {
            el.modalExcluir.innerText = "Solicitar remoção";
        }
    } else {
        el.modalExcluir.innerText = "Excluir";
    }
}

// Desabilita todos os campos do modal (exceto os botões de rodapé) —
// usado quando um jogador abre um item que já está no inventário, já
// que ele só pode visualizar, não editar.
function aplicarSomenteLeituraModal(somenteLeitura) {
    const modalContent = el.modal.querySelector(".modal-content");
    if (!modalContent) return;
    modalContent.querySelectorAll("input, select, textarea").forEach(campo => { campo.disabled = somenteLeitura; });
    modalContent.querySelectorAll("button").forEach(btn => {
        if (["modal-cancelar", "modal-excluir", "modal-salvar"].includes(btn.id)) return;
        btn.disabled = somenteLeitura;
    });
    el.modalSalvar.style.display = somenteLeitura ? "none" : "inline-block";
}

export function configurarModal() {
    document.getElementById("modal-cancelar").addEventListener("click", fecharModal);
    document.getElementById("modal-excluir").addEventListener("click", excluirEntidadeAtual);
    document.getElementById("modal-salvar").addEventListener("click", salvarEntidadeAtual);
    el.modal.addEventListener("click", (e) => { if (e.target === el.modal) fecharModal(); });
}

// ---------------------------------------------------------------------
// Modal: ITEM DE INVENTÁRIO — tag, nível de tag, peso, categoria, arma
// ---------------------------------------------------------------------
// Preenche o select "Guardar dentro de" com TODOS os itens-recipiente
// (tag "recipiente") da ficha — idItemAtual (o próprio item sendo
// editado, null se for novo) fica de fora das opções, e também
// qualquer recipiente que já esteja guardado dentro dele (pra não
// formar um ciclo). valorSelecionado é o dentroDe atual do item
// (string vazia = nenhum, item solto/fora de qualquer recipiente).
// Guardar dentro de um recipiente move o item pra categoria dele
// automaticamente (ver o listener abaixo e salvarItemDoModal) — por
// isso a lista não é filtrada por categoria.
export function popularSelectGuardarDentro(idItemAtual, valorSelecionado) {
    el.modalGuardarDentro.innerHTML = "";
    const optNenhum = document.createElement("option");
    optNenhum.value = "";
    optNenhum.innerText = "Nenhum (item solto)";
    el.modalGuardarDentro.appendChild(optNenhum);
    // Lista achatada por COMPARTIMENTO (não por container inteiro — ver
    // listaContainersDisponiveis/seção 5.1 do projeto-slots-porte.txt).
    // O value do <option> carrega os dois ids ("containerId::compartimentoId")
    // porque um mesmo container pode ter vários compartimentos.
    const compartimentosDisponiveis = listaContainersDisponiveis(estado.fichaAtual, idItemAtual);
    compartimentosDisponiveis.forEach(comp => {
        const containerItem = estado.fichaAtual.inventario[comp.containerId];
        const opt = document.createElement("option");
        opt.value = `${comp.containerId}::${comp.compartimentoId}`;
        opt.innerText = `${comp.containerNome} → ${comp.compartimentoNome} (${nomeCategoria(estado.fichaAtual, containerItem?.categoria)})`;
        el.modalGuardarDentro.appendChild(opt);
    });
    // Se o compartimento salvo não está mais entre as opções (ex: o
    // container ou o compartimento foi excluído), volta pra "Nenhum".
    el.modalGuardarDentro.value = [...el.modalGuardarDentro.options].some(o => o.value === valorSelecionado)
        ? valorSelecionado
        : "";
    // Escolher um recipiente sincroniza a categoria do item com a dele
    // na hora (só visual — quem garante de verdade é salvarItemDoModal).
    el.modalGuardarDentro.onchange = () => {
        const [contId] = el.modalGuardarDentro.value ? el.modalGuardarDentro.value.split("::") : [""];
        const cont = contId ? estado.fichaAtual.inventario[contId] : null;
        if (cont) el.modalCategoriaItem.value = cont.categoria || "levando";
    };
}

// Popula um <select> de tamanho (usado tanto pro tamanho do próprio
// item quanto pro "maior tamanho aceito" de um recipiente) com as
// categorias de TAMANHOS_ITEM. valorAtual cai pro primeiro da lista
// ("pequeno") se vier vazio/inválido — mantém o select sempre com uma
// opção válida selecionada, sem exigir escolha explícita pra itens
// sem tamanho definido (dado antigo, ver Fase 7).
export function popularSelectTamanho(selectEl, valorAtual) {
    selectEl.innerHTML = "";
    TAMANHOS_ITEM.forEach(t => {
        const opt = document.createElement("option");
        opt.value = t.key;
        opt.innerText = t.label;
        selectEl.appendChild(opt);
    });
    selectEl.value = (valorAtual && TAMANHOS_ITEM.some(t => t.key === valorAtual)) ? valorAtual : TAMANHOS_ITEM[0].key;
}

// Popula o <select> "Tipo de porte" (ver SUBTIPOS_PORTE em dados-manual.js
// e seção 5.1 do projeto-slots-porte.txt) — só aparece pra tag
// "recipiente". valorAtual cai pro primeiro da lista ("mochila") se vier
// vazio/inválido, mesmo default seguro usado por normalizarCompartimentos.
export function popularSelectSubtipoPorte(selectEl, valorAtual) {
    selectEl.innerHTML = "";
    SUBTIPOS_PORTE.forEach(s => {
        const opt = document.createElement("option");
        opt.value = s.key;
        opt.innerText = s.label;
        selectEl.appendChild(opt);
    });
    selectEl.value = (valorAtual && SUBTIPOS_PORTE.some(s => s.key === valorAtual)) ? valorAtual : SUBTIPOS_PORTE[0].key;
}

// ---------------------------------------------------------------------
// Compartimentos de recipiente (linhas dinâmicas: nome + capacidade +
// tamanho máximo aceito — ver seção 5.1 do projeto-slots-porte.txt).
// Mesmo padrão das linhas de modificador (template clonado via JS).
// ---------------------------------------------------------------------
export function montarListaCompartimentos(compartimentos) {
    el.modalListaCompartimentos.innerHTML = "";
    (compartimentos || []).forEach(c => adicionarLinhaCompartimento(c.id, c.nome, c.capacidadeVolume, c.tamanhoMaximoAceito));
}

function adicionarLinhaCompartimento(idExistente, nomeAtual, capacidadeAtual, tamanhoAtual) {
    const fragmento = el.templateCompartimento.content.cloneNode(true);
    const row = fragmento.querySelector(".compartimento-row");
    const nomeInput = row.querySelector(".compartimento-nome");
    const capacidadeInput = row.querySelector(".compartimento-capacidade");
    const tamanhoSelect = row.querySelector(".compartimento-tamanho");
    const btnRemover = row.querySelector(".compartimento-remover");

    // Guarda o id original num dataset — compartimento já existente
    // mantém o mesmo id ao editar (pra não invalidar item.compartimentoId
    // de itens já guardados nele); linha nova só ganha id no momento de
    // salvar (ver lerCompartimentosDoModal/gerarIdLocal).
    row.dataset.compartimentoId = idExistente || "";
    nomeInput.value = nomeAtual || "";
    capacidadeInput.value = capacidadeAtual ?? 0;
    popularSelectTamanho(tamanhoSelect, tamanhoAtual);

    btnRemover.addEventListener("click", () => {
        // Sempre deixa pelo menos 1 linha na lista — remover a última
        // restante seria salvar um container sem nenhum compartimento
        // (proibido, ver lerCompartimentosDoModal). O jogador pode
        // limpar o nome/zerar a capacidade se realmente não quiser
        // aquele compartimento, mas precisa ter algo.
        if (el.modalListaCompartimentos.querySelectorAll(".compartimento-row").length <= 1) {
            toast("O recipiente precisa de pelo menos 1 compartimento.", "erro");
            return;
        }
        // Passo 18 (seção 5.4 do projeto-slots-porte.txt) — bloqueia
        // remover um compartimento que ainda tem item guardado dentro
        // (ficaria com item.compartimentoId apontando pra um compartimento
        // que não existe mais). Só se aplica a compartimento JÁ EXISTENTE
        // (idExistente, guardado no dataset) de um item de INVENTÁRIO já
        // salvo (estado.modalContexto.id) — linha recém-criada no editor (ainda
        // sem id persistido) nunca tem item guardado dentro dela, e item
        // do Banco Global não guarda item de ficha nenhum dentro.
        const idCompartimento = row.dataset.compartimentoId;
        if (idCompartimento && estado.modalContexto && estado.modalContexto.lista === "inventario" && estado.modalContexto.id) {
            const itensDentro = Object.values(estado.fichaAtual.inventario || {})
                .filter(it2 => it2.dentroDe === estado.modalContexto.id && it2.compartimentoId === idCompartimento);
            if (itensDentro.length) {
                const nomes = itensDentro.map(it2 => it2.nome).join(", ");
                toast(`Não dá pra remover esse compartimento com item guardado dentro (${nomes}). Guarde ${itensDentro.length > 1 ? "os itens" : "o item"} em outro lugar primeiro.`, "erro");
                return;
            }
        }
        row.remove();
    });

    el.modalListaCompartimentos.appendChild(row);
}

export function configurarCompartimentosGenerico() {
    document.getElementById("modal-add-compartimento").addEventListener("click", () => adicionarLinhaCompartimento(null, "", 0, null));
}

// Lê as linhas do editor e monta o array pra salvar no item. Retorna
// null (e mostra um toast) se a validação mínima falhar — quem chama
// deve tratar null como "não salvar". Compartimento sem nome preenchido
// ganha "Compartimento N" como nome padrão, pra nunca salvar em branco.
export function lerCompartimentosDoModal() {
    const linhas = [...el.modalListaCompartimentos.querySelectorAll(".compartimento-row")];
    if (linhas.length === 0) {
        toast("Adicione pelo menos 1 compartimento a esse recipiente.", "erro");
        return null;
    }
    return linhas.map((row, i) => {
        const nomeDigitado = row.querySelector(".compartimento-nome").value.trim();
        return {
            id: row.dataset.compartimentoId || gerarIdLocal(),
            nome: nomeDigitado || `Compartimento ${i + 1}`,
            capacidadeVolume: Math.max(0, Number(row.querySelector(".compartimento-capacidade").value) || 0),
            tamanhoMaximoAceito: row.querySelector(".compartimento-tamanho").value || null
        };
    });
}
