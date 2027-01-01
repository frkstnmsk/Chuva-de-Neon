// CHUVA DE NEON — janela-modificadores (recortado do antigo ficha.js)
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, update } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { listaAlvosModificador } from "../ficha/regras-atributos.js?v=20270101-concentracao1";
import { MODIFICACOES_ARMA_SUGERIDAS, ATRIBUTOS_VEICULO, TIPOS_VEICULO, escalaVeiculo, CATALOGO_EFEITOS_MEDICOS, efeitoMedicoPorKey, TRATAMENTOS_FERIDA_MEDICO, TIPOS_FERIDA_MEDICO } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { el, toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { caminhoBase } from "../ficha/sincronizacao.js?v=20270101-concentracao1";
import { escapeHtml } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { gerarIdLocal } from "./janela-salvar.js?v=20270101-concentracao1";


// ---------------------------------------------------------------------
// Modal: GASTO EXTRA — nome, descrição, valor (reaproveita "nível" como valor)
// ---------------------------------------------------------------------
export function prepararModalGasto(existente) {
    el.modalCampoNivel.style.display = "flex";
    document.querySelector('label[for="modal-nivel"]').innerText = "Valor (CN$)";
    el.modalNivel.min = 0; el.modalNivel.max = 99999;
    if (existente) {
        el.modalNome.value = existente.nome || "";
        el.modalNivel.value = existente.valor ?? 0;
    } else {
        el.modalNome.value = "";
        el.modalNivel.value = 0;
    }
}

// ---------------------------------------------------------------------
// Modal: VEÍCULO — nome livre + tipo (periodicidade) + os 5 atributos
// com escala fixa (ver plano-veiculos.txt, fase 5). Sem descrição nem
// modificadores estruturados: esses dois campos ficam escondidos (ver
// esconderTodosCamposEspeciais) porque não fazem parte do modelo de
// dados de Veículo — os efeitos derivados vêm de calcularModificadoresVeiculo
// (regras.js), não do sistema genérico de modificadores.
// ---------------------------------------------------------------------
export function prepararModalVeiculo(existente) {
    el.modalCampoTipoVeiculo.style.display = "flex";
    el.modalConfigVeiculo.style.display = "block";
    el.modalSecaoNarrativa.style.display = "none";

    el.modalNome.value = existente ? (existente.nome || "") : "";

    if (!el.modalTipoVeiculo.options.length) {
        el.modalTipoVeiculo.innerHTML = TIPOS_VEICULO.map(t => `<option value="${t.key}">${escapeHtml(t.label)}</option>`).join("");
    }
    el.modalTipoVeiculo.value = existente ? (existente.tipo || "pessoal") : "pessoal";

    const atributosExistentes = existente ? (existente.atributos || {}) : {};
    el.modalVeiculoAtributos.innerHTML = ATRIBUTOS_VEICULO.map(chave => {
        const escala = escalaVeiculo(chave);
        const nivelAtual = Number(atributosExistentes[chave]) || 0;
        const opcoes = escala.niveis.map(n => `<option value="${n.nivel}" ${n.nivel === nivelAtual ? "selected" : ""}>${n.nivel} — ${escapeHtml(n.efeito)}</option>`).join("");
        return `
            <div class="modal-field">
                <label for="modal-veiculo-attr-${chave}">${escapeHtml(escala.label)}</label>
                <select id="modal-veiculo-attr-${chave}" data-veiculo-atributo="${chave}">${opcoes}</select>
            </div>
        `;
    }).join("");

    // Trava (ver plano-veiculos.txt, adendo "chave"): só faz sentido
    // mexer nisso editando um veículo que já existe — veículo novo
    // sempre nasce trancado, com chave nova criada junto (ver
    // salvarVeiculoDoModal), então não tem o que escolher aqui ainda.
    // "Repor chave" cobre o caso de a chave original ter sido perdida
    // (destruída, dada pro NPC errado, etc.) sem precisar apagar e
    // recriar o veículo inteiro.
    // Remove um campo de trava deixado por uma edição anterior (senão
    // abrir o modal pra um segundo veículo empilha um segundo checkbox
    // com o mesmo id, e getElementById só acha o primeiro — bug clássico
    // de innerHTML acumulando em vez de substituir).
    const campoTrancaAnterior = el.modalConfigVeiculo.querySelector("[data-veiculo-campo-tranca]");
    if (campoTrancaAnterior) campoTrancaAnterior.remove();

    if (existente) {
        el.modalConfigVeiculo.insertAdjacentHTML("beforeend", `
            <div class="modal-field" data-veiculo-campo-tranca>
                <label><input type="checkbox" id="modal-veiculo-trancado" ${existente.trancado ? "checked" : ""}> Veículo trancado</label>
                <button type="button" class="btn-ghost" id="btn-repor-chave-veiculo">Repor chave perdida</button>
            </div>
        `);
        document.getElementById("btn-repor-chave-veiculo").addEventListener("click", () => reporChaveVeiculo(estado.modalContexto?.id));
    }
}

// Repor chave perdida (Mestre) — cria um NOVO item "chave" no
// inventário desta ficha apontando pro mesmo veículo. Não mexe no
// item antigo (se ele ainda existir em algum canto, continua também
// funcionando — veiculoTemChaveDisponivel em regras.js não se importa
// com QUANTAS chaves existem, só se existe pelo menos uma).
async function reporChaveVeiculo(veiculoId) {
    if (!estado.isMestre || !veiculoId || !estado.fichaAtual) return;
    const v = estado.fichaAtual.veiculos && estado.fichaAtual.veiculos[veiculoId];
    if (!v) return;
    const novaChaveId = gerarIdLocal();
    const novaChave = {
        nome: `Chave: ${v.nome}`, descricao: "", modificadores: [], ativo: true,
        tag: "chave", nivelTag: null, peso: 0.05, pesoUnitario: null, volume: 0, volumeUnitario: null,
        tamanho: "pequeno", capacidadeVolume: null, tamanhoMaximoAceito: null, quantidade: null,
        categoria: "levando", dentroDe: null, periciaUso: null, ehSaldo: false, saldoValor: 0,
        classeProtecao: null, calibre: null, reducoesDano: [], localProtegido: null, arma: null,
        carregador: null, projetil: null, equipavel: false, equipada: false,
        materialTipo: null, materialQualidade: null, materialQuantidade: null,
        veiculoId
    };
    if (!estado.fichaAtual.inventario) estado.fichaAtual.inventario = {};
    estado.fichaAtual.inventario[novaChaveId] = novaChave;
    await update(ref(db, `${caminhoBase()}/inventario/${novaChaveId}`), novaChave);
    toast("Nova chave criada no inventário.");
}

// ---------------------------------------------------------------------
// Modificadores automáticos (linhas dinâmicas: alvo + valor)
// ---------------------------------------------------------------------
export function montarListaModificadores(mods) {
    el.modalListaModificadores.innerHTML = "";
    mods.forEach(m => adicionarLinhaModificador(m.alvo, m.valor, !!m.ocasional, !!m.ativoOcasional));
}

function adicionarLinhaModificador(alvoSelecionado, valorAtual, ocasionalAtual = false, ativoOcasionalAtual = false) {
    const fragmento = el.templateModificador.content.cloneNode(true);
    const row = fragmento.querySelector(".modificador-row");
    const select = row.querySelector(".mod-alvo");
    const input = row.querySelector(".mod-valor");
    const checkboxOcasional = row.querySelector(".mod-ocasional");
    const btnRemover = row.querySelector(".mod-remover");
    // Guardado só pra devolver sem perda em lerModificadoresDoModal caso
    // o jogador reabra o modal (ex.: pra editar a descrição) e salve de
    // novo sem mexer no checkbox "Ocasião especial" — o estado ligado/
    // desligado do toggle na perícia não deveria resetar por isso.
    row.dataset.ativoOcasional = ativoOcasionalAtual ? "1" : "";

    // estado.fichaAtual pode ser null aqui (Mestre criando item direto no Banco
    // Global sem nenhuma ficha aberta) — sem essa proteção, o acesso a
    // .pericias quebrava a função inteira. Também não é mais a fonte
    // principal das perícias oferecidas no seletor: listaAlvosModificador
    // (regras.js) já usa o catálogo fechado do manual por padrão, isso
    // aqui só cobre o caso raro de a ficha ter algum nome fora do catálogo.
    const pericias = Object.values((estado.fichaAtual && estado.fichaAtual.pericias) || {});
    listaAlvosModificador(pericias).forEach(a => {
        const opt = document.createElement("option");
        opt.value = a.value;
        opt.innerText = a.label;
        select.appendChild(opt);
    });
    if (alvoSelecionado) select.value = alvoSelecionado;
    input.value = valorAtual ?? 0;
    checkboxOcasional.checked = !!ocasionalAtual;
    btnRemover.addEventListener("click", () => row.remove());

    el.modalListaModificadores.appendChild(row);
}

export function configurarModificadoresGenerico() {
    document.getElementById("modal-add-modificador").addEventListener("click", () => adicionarLinhaModificador("", 0));
}

export function lerModificadoresDoModal() {
    const linhas = el.modalListaModificadores.querySelectorAll(".modificador-row");
    const lista = [];
    linhas.forEach(row => {
        const alvo = row.querySelector(".mod-alvo").value;
        const valor = Number(row.querySelector(".mod-valor").value) || 0;
        const ocasional = row.querySelector(".mod-ocasional").checked;
        if (!alvo || valor === 0) return;
        // `ativoOcasional` (se o checkbox da perícia já estava ligado) só
        // é preservado quando o modificador continua marcado como
        // ocasional — largar a marcação "Ocasião especial" no modal deve
        // voltar o bônus a valer sempre, sem sobra de estado escondido.
        lista.push(ocasional ? { alvo, valor, ocasional: true, ativoOcasional: !!row.dataset.ativoOcasional } : { alvo, valor });
    });
    return lista;
}

// ---------------------------------------------------------------------
// Modificações de arma (linhas de texto livre, com sugestões do manual)
// ---------------------------------------------------------------------
export function montarModificacoesArma(lista) {
    el.modalArmaModificacoesLista.innerHTML = "";
    lista.forEach(texto => adicionarLinhaModificacaoArma(texto));
}

function adicionarLinhaModificacaoArma(textoAtual) {
    const fragmento = el.templateModificacaoArma.content.cloneNode(true);
    const row = fragmento.querySelector(".modificacao-arma-row");
    const input = row.querySelector(".modarma-texto");
    const btnRemover = row.querySelector(".modarma-remover");
    input.value = textoAtual || "";
    input.setAttribute("list", "lista-sugestoes-modificacao-arma");
    btnRemover.addEventListener("click", () => row.remove());
    el.modalArmaModificacoesLista.appendChild(row);
}

export function configurarModificacoesArma() {
    // datalist de sugestões (HTML5 nativo, leve)
    if (!document.getElementById("lista-sugestoes-modificacao-arma")) {
        const datalist = document.createElement("datalist");
        datalist.id = "lista-sugestoes-modificacao-arma";
        MODIFICACOES_ARMA_SUGERIDAS.forEach(s => {
            const opt = document.createElement("option");
            opt.value = s;
            datalist.appendChild(opt);
        });
        document.body.appendChild(datalist);
    }
    el.modalArmaAddModificacao.addEventListener("click", () => adicionarLinhaModificacaoArma(""));
}

// ---------------------------------------------------------------------
// Efeitos de Equipamento Médico (Fase 3 — ver plano-efeitos-
// equipamentos-medicos.txt). Cada linha guarda `{ tipo, ...parâmetros }`
// — `tipo` é uma key de CATALOGO_EFEITOS_MEDICOS (dados-manual.js) e os
// parâmetros seguem o schema `campos` daquela entrada do catálogo. Igual
// a "Modificadores automáticos", só que aqui os CAMPOS de cada linha
// mudam dinamicamente conforme o tipo escolhido no select.
// ---------------------------------------------------------------------

// Desenha os campos de uma linha de efeito médico dentro de `container`
// (o .efmed-campos daquela linha), a partir do `campos` do catálogo
// (efeitoDef.campos) e dos valores já salvos (valoresAtuais — objeto
// plano, ex: {tratamentos: [...], valor: 2}). Chamada tanto ao montar
// uma linha existente (valores do item salvo) quanto ao trocar o tipo
// no select (valores em branco, efeito novo).
function renderizarCamposEfeitoMedico(container, efeitoDef, valoresAtuais) {
    container.innerHTML = "";
    if (!efeitoDef) return;
    const valores = valoresAtuais || {};
    efeitoDef.campos.forEach(campo => {
        const wrapper = document.createElement("div");
        wrapper.className = "efmed-campo";
        wrapper.dataset.chave = campo.chave;
        const label = document.createElement("label");
        label.innerText = campo.label;
        wrapper.appendChild(label);

        if (campo.tipo === "multiselect_tratamento" || campo.tipo === "multiselect_tipo_ferida") {
            // Checklist de checkboxes — chaves de TRATAMENTOS_FERIDA_MEDICO
            // ou TIPOS_FERIDA_MEDICO (dados-manual.js), conforme o tipo do
            // campo pedido pelo catálogo.
            const opcoes = campo.tipo === "multiselect_tratamento" ? TRATAMENTOS_FERIDA_MEDICO : TIPOS_FERIDA_MEDICO;
            const marcadas = Array.isArray(valores[campo.chave]) ? valores[campo.chave] : [];
            const checklist = document.createElement("div");
            checklist.className = "efmed-checklist";
            opcoes.forEach(op => {
                const lbl = document.createElement("label");
                const input = document.createElement("input");
                input.type = "checkbox";
                input.className = "efmed-check";
                input.value = op.key;
                input.checked = marcadas.includes(op.key);
                lbl.appendChild(input);
                lbl.appendChild(document.createTextNode(` ${op.label}`));
                checklist.appendChild(lbl);
            });
            wrapper.appendChild(checklist);
        } else if (campo.tipo === "numero") {
            const input = document.createElement("input");
            input.type = "number";
            input.step = "any";
            input.className = "efmed-numero";
            input.value = valores[campo.chave] ?? 0;
            wrapper.appendChild(input);
        } else if (campo.tipo === "lista_modificadores") {
            // Sub-editor de modificadores (mesmo formato {alvo, valor} de
            // item.modificadores) — usado pelo efeito "Modificador
            // temporário". Lista própria, independente da lista de
            // "Modificadores automáticos" do item.
            const lista = document.createElement("div");
            lista.className = "efmed-lista-modificadores";
            const mods = Array.isArray(valores[campo.chave]) ? valores[campo.chave] : [];
            mods.forEach(m => adicionarLinhaEfmedModificador(lista, m.alvo, m.valor));
            const btnAdd = document.createElement("button");
            btnAdd.type = "button";
            btnAdd.className = "btn-blue";
            btnAdd.innerText = "+ Adicionar modificador";
            btnAdd.addEventListener("click", () => adicionarLinhaEfmedModificador(lista, "", 0));
            wrapper.appendChild(lista);
            wrapper.appendChild(btnAdd);
        }
        container.appendChild(wrapper);
    });
}

// Uma linha do sub-editor "modificadores" (campo lista_modificadores) —
// igual a adicionarLinhaModificador, mas sem o checkbox "Ocasião
// especial" (não faz sentido pra um efeito já temporário/condicionado
// ao uso do item) e presa dentro do container da própria linha de
// efeito, não em el.modalListaModificadores.
function adicionarLinhaEfmedModificador(container, alvoSelecionado, valorAtual) {
    const fragmento = el.templateEfmedModificador.content.cloneNode(true);
    const row = fragmento.querySelector(".efmed-mod-row");
    const select = row.querySelector(".efmed-mod-alvo");
    const input = row.querySelector(".efmed-mod-valor");
    const btnRemover = row.querySelector(".efmed-mod-remover");
    const pericias = Object.values((estado.fichaAtual && estado.fichaAtual.pericias) || {});
    listaAlvosModificador(pericias).forEach(a => {
        const opt = document.createElement("option");
        opt.value = a.value;
        opt.innerText = a.label;
        select.appendChild(opt);
    });
    if (alvoSelecionado) select.value = alvoSelecionado;
    input.value = valorAtual ?? 0;
    btnRemover.addEventListener("click", () => row.remove());
    container.appendChild(row);
}

// Uma linha completa de efeito médico: select do tipo + campos
// dinâmicos + botão remover. `efeitoAtual` é o objeto já salvo (ou null
// pra linha nova, que nasce no primeiro tipo do catálogo).
function adicionarLinhaEfeitoMedico(efeitoAtual) {
    const fragmento = el.templateEfeitoMedico.content.cloneNode(true);
    const row = fragmento.querySelector(".efeito-medico-row");
    const select = row.querySelector(".efmed-tipo");
    const descricao = row.querySelector(".efmed-descricao");
    const camposContainer = row.querySelector(".efmed-campos");
    const btnRemover = row.querySelector(".efmed-remover");

    CATALOGO_EFEITOS_MEDICOS.forEach(ef => {
        const opt = document.createElement("option");
        opt.value = ef.key;
        opt.innerText = ef.label;
        select.appendChild(opt);
    });

    const tipoSalvo = efeitoAtual && efeitoAtual.tipo && efeitoMedicoPorKey(efeitoAtual.tipo) ? efeitoAtual.tipo : null;
    select.value = tipoSalvo || CATALOGO_EFEITOS_MEDICOS[0].key;

    const atualizarDescricaoECampos = (valoresAtuais) => {
        const def = efeitoMedicoPorKey(select.value);
        descricao.textContent = def ? def.descricao : "";
        renderizarCamposEfeitoMedico(camposContainer, def, valoresAtuais || {});
    };
    // Primeira montagem: se a linha já veio de um efeito salvo e o tipo
    // não mudou, mantém os parâmetros salvos; senão nasce em branco
    // (troca de tipo no select, ou linha nova).
    atualizarDescricaoECampos(tipoSalvo ? efeitoAtual : {});

    // Trocar o tipo sempre reseta os parâmetros — misturar campos de um
    // tipo com o de outro (ex: "fator" de fator_tempo_recuperacao
    // sobrando depois de trocar pra restaura_pv) não faz sentido.
    select.addEventListener("change", () => atualizarDescricaoECampos({}));
    btnRemover.addEventListener("click", () => row.remove());

    el.modalListaEfeitosMedicos.appendChild(row);
}

export function montarListaEfeitosMedicos(lista) {
    el.modalListaEfeitosMedicos.innerHTML = "";
    (lista || []).forEach(efeito => adicionarLinhaEfeitoMedico(efeito));
}

// Lê todas as linhas do bloco de efeitos médicos e monta o array final
// pra gravar em item.efeitosMedicos — cada entrada `{ tipo, ...campos }`
// conforme o schema de CATALOGO_EFEITOS_MEDICOS daquele tipo.
export function lerEfeitosMedicosDoModal() {
    const linhas = el.modalListaEfeitosMedicos.querySelectorAll(".efeito-medico-row");
    const lista = [];
    linhas.forEach(row => {
        const tipo = row.querySelector(".efmed-tipo").value;
        const def = efeitoMedicoPorKey(tipo);
        if (!def) return;
        const efeito = { tipo };
        def.campos.forEach(campo => {
            const wrapper = row.querySelector(`.efmed-campo[data-chave="${CSS.escape(campo.chave)}"]`);
            if (!wrapper) return;
            if (campo.tipo === "multiselect_tratamento" || campo.tipo === "multiselect_tipo_ferida") {
                efeito[campo.chave] = Array.from(wrapper.querySelectorAll(".efmed-check:checked")).map(cb => cb.value);
            } else if (campo.tipo === "numero") {
                efeito[campo.chave] = Number(wrapper.querySelector(".efmed-numero").value) || 0;
            } else if (campo.tipo === "lista_modificadores") {
                const mods = [];
                wrapper.querySelectorAll(".efmed-mod-row").forEach(modRow => {
                    const alvo = modRow.querySelector(".efmed-mod-alvo").value;
                    const valor = Number(modRow.querySelector(".efmed-mod-valor").value) || 0;
                    if (alvo && valor !== 0) mods.push({ alvo, valor });
                });
                efeito[campo.chave] = mods;
            }
        });
        lista.push(efeito);
    });
    return lista;
}

export function configurarEfeitosMedicosGenerico() {
    el.modalAddEfeitoMedico.addEventListener("click", () => adicionarLinhaEfeitoMedico(null));
}

export function lerModificacoesArmaDoModal() {
    const linhas = el.modalArmaModificacoesLista.querySelectorAll(".modarma-texto");
    return Array.from(linhas).map(i => i.value.trim()).filter(Boolean);
}
