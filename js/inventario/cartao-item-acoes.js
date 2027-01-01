// CHUVA DE NEON — cartao-item-acoes (partes de criarLiItem)
import { consumirDroga, usarEquipamentoMedico } from "../saude/drogas-medicamentos.js?v=20270101-concentracao1";
import { itemPodeSerLevadoSolto, listaContainersDisponiveis, nomeCategoria, itemCabeNoContainer, resolverEntradaLevandoConsigo, ehContainer, itensDentroDe } from "./regras-inventario.js?v=20270101-concentracao1";
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { toast, el } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { alternarEquipadaItem } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { renderizarInventario } from "./aba-inventario.js?v=20270101-concentracao1";
import { lerMoverItemLivre } from "../mestre/transferir-item.js?v=20270101-concentracao1";
import { update, ref } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { caminhoBase } from "../ficha/sincronizacao.js?v=20270101-concentracao1";
import { criarAcaoPendente } from "../mestre/pedidos-mestre.js?v=20270101-concentracao1";
import { iniciarUsoItem, abrirModalDarItem } from "./usar-item.js?v=20270101-concentracao1";
import { recarregarArma, retirarCarregadorArma, carregarCamaraArma, carregarCarregador } from "./municao-acessorios.js?v=20270101-concentracao1";
import { depositarDinheiroItem } from "../veiculos/veiculo-cenario.js?v=20270101-concentracao1";
import { ativarPreviewFlutuanteImagem } from "./janela-imagem.js?v=20270101-concentracao1";
import { definir_itemDinheiroCaixaAbertaId, registrarFechamentoItemPopupPorCliqueFora, itemPopupAbertoId, definir_itemPopupAbertoId, fecharItemPopup, definir_itemPopupPosicao, definir_itemPopupFoiRenderizadoNesteCiclo, abrirItemPopup, criarLiItem } from "./cartao-item.js?v=20270101-concentracao1";

export function ligarBotoesUsoEquipar({ id, it, modificadoresPlanos, li, equipadaItem, containerAberto, podeEquiparBtn }) {
  const btnConsumirDroga = li.querySelector(".btn-consumir-droga");
    if (btnConsumirDroga) {
        btnConsumirDroga.addEventListener("click", (e) => {
            e.stopPropagation();
            consumirDroga(id);
        });
    }
    const btnUsarEquipamentoMedico = li.querySelector(".btn-usar-equipamento-medico");
    if (btnUsarEquipamentoMedico) {
        btnUsarEquipamentoMedico.addEventListener("click", (e) => {
            e.stopPropagation();
            usarEquipamentoMedico(id);
        });
    }
    const btnToggleEquipada = li.querySelector(".btn-toggle-equipada");
    if (btnToggleEquipada) {
        btnToggleEquipada.addEventListener("click", (e) => {
            e.stopPropagation();
            const querEquipar = !equipadaItem;
            if (querEquipar) {
                if (!podeEquiparBtn) return;
            } else {
                // Passo 17 (seção 3 do projeto-slots-porte.txt) — tirar
                // (desequipar) um item que está solto em "levando consigo"
                // (sem dentroDe) só é permitido se ele continuar válido
                // depois: mesma trava central do modal (itemPodeSerLevadoSolto,
                // passo 12), aplicada aqui pro botão rápido da lista também,
                // pra não deixar o botão "Tirar/Largar" criar um item sem
                // lugar físico nenhum (nem mão, nem vestido, nem guardado).
                // Cobre tanto container (roupa/cinto/mochila/bolsa_mao)
                // quanto arma/item equipável comum, com a mesma regra.
                // Itens guardados DENTRO do recipiente (dentroDe apontando
                // pra ele) não são afetados — continuam guardados normalmente
                // (ver itensDentroDe/itemPodeSerLevadoSolto, que só olha o
                // próprio item, não filhos) e simplesmente deixam de contar
                // como "levando consigo ativo" enquanto a peça-mãe não
                // estiver equipada nem em "levando".
                if (!itemPodeSerLevadoSolto(estado.fichaAtual, { ...it, equipada: false })) {
                    toast(`Pra tirar "${it.nome}" primeiro guarde-o dentro de outro recipiente ou mova-o pra outra categoria — solto em "Levando consigo" ele precisa continuar numa mão (ou equipado/vestido).`, "erro");
                    return;
                }
            }
            alternarEquipadaItem(id, querEquipar, it.nome);
        });
    }

    const btnToggleContainer = li.querySelector(".btn-toggle-container");
    if (btnToggleContainer) {
        btnToggleContainer.addEventListener("click", (e) => {
            e.stopPropagation();
            if (containerAberto) estado.containersInventarioAbertos.delete(id);
            else estado.containersInventarioAbertos.add(id);
            renderizarInventario(modificadoresPlanos);
        });
    }
}

export function ligarGuardarTransferir({ id, it, categorias, li, ehEquipavelItem, equipadaItem, ehContainerItem }) {
  const selectGuardarDentro = li.querySelector(".select-guardar-dentro");
    const compartimentosDisponiveis = listaContainersDisponiveis(estado.fichaAtual, id);
    if (compartimentosDisponiveis.length || it.dentroDe) {
        const optForaPlaceholder = document.createElement("option");
        optForaPlaceholder.value = "__guardar__";
        optForaPlaceholder.innerText = "Guardar dentro de...";
        optForaPlaceholder.disabled = true;
        selectGuardarDentro.appendChild(optForaPlaceholder);
        if (it.dentroDe) {
            const optFora = document.createElement("option");
            optFora.value = "";
            optFora.innerText = "↩ Tirar do recipiente";
            selectGuardarDentro.appendChild(optFora);
        }
        compartimentosDisponiveis.forEach(comp => {
            const containerItem = estado.fichaAtual.inventario[comp.containerId];
            const opt = document.createElement("option");
            opt.value = `${comp.containerId}::${comp.compartimentoId}`;
            opt.innerText = `🎒 ${comp.containerNome} → ${comp.compartimentoNome} (${nomeCategoria(estado.fichaAtual, containerItem?.categoria)})`;
            selectGuardarDentro.appendChild(opt);
        });
        // Se o item já está guardado em algum lugar, o select precisa
        // MOSTRAR isso (selecionar a opção correspondente) em vez de
        // sempre voltar pro placeholder "Guardar dentro de..." — do
        // jeito que estava, dava pra olhar o item e não ter nenhuma
        // pista de onde ele tinha sido guardado.
        const valorAtual = it.dentroDe ? `${it.dentroDe}::${it.compartimentoId || ""}` : "__guardar__";
        const existeOpcaoAtual = Array.from(selectGuardarDentro.options).some(o => o.value === valorAtual);
        selectGuardarDentro.value = existeOpcaoAtual ? valorAtual : "__guardar__";
    } else {
        selectGuardarDentro.style.display = "none";
    }
    selectGuardarDentro.addEventListener("click", (e) => e.stopPropagation());
    selectGuardarDentro.addEventListener("change", async (e) => {
        e.stopPropagation();
        const valorEscolhido = e.target.value;
        if (valorEscolhido === "__guardar__") return;
        const [novoContainerId, novoCompartimentoId] = valorEscolhido ? valorEscolhido.split("::") : [null, null];
        const containerNovo = novoContainerId ? estado.fichaAtual.inventario[novoContainerId] : null;
        const nomeContainerNovo = containerNovo?.nome || "";
        const compartimentoNovo = (containerNovo?.compartimentos || []).find(c => c.id === novoCompartimentoId);
        const nomeCompartimentoNovo = compartimentoNovo?.nome || "";
        const categoriaNova = containerNovo?.categoria || it.categoria;
        // "Cabe ou não cabe" (Fase 5) — mesma trava do modal, só que no
        // fluxo rápido do dropdown. Só se aplica ao GUARDAR (tirar do
        // recipiente, novoContainerId vazio, nunca é barrado por isso).
        // Vale tanto pro Mestre (aplicaria direto) quanto pro jogador
        // (nem chega a virar pedido pendente se já não couber).
        if (novoContainerId) {
            const resultado = itemCabeNoContainer(estado.fichaAtual, novoContainerId, novoCompartimentoId, it.volume, it.tamanho, id);
            if (!resultado.cabe) {
                const msg = resultado.motivo === "tamanho"
                    ? `"${nomeContainerNovo}" não aceita item desse tamanho.`
                    : resultado.motivo === "compartimento_invalido"
                        ? `Esse compartimento não existe mais em "${nomeContainerNovo}".`
                        : `"${nomeContainerNovo}" não tem espaço sobrando (capacidade de volume estourada).`;
                toast(msg, "erro");
                selectGuardarDentro.value = "__guardar__";
                return;
            }
        }
        // Mestre aplica direto; jogador também, se o Mestre liberou "mover item
        // sem aprovação" nesta mesa (fica só no Registro).
        const aplicarDireto = estado.isMestre || await lerMoverItemLivre().catch(() => false);
        if (aplicarDireto) {
            const dados = { dentroDe: novoContainerId || null, compartimentoId: novoContainerId ? novoCompartimentoId : null };
            // Guardar move o item junto pra categoria do recipiente;
            // tirar mantém a categoria atual dele (fica onde estava).
            if (novoContainerId) dados.categoria = categoriaNova;
            // Guardar dentro de um recipiente desequipa automaticamente —
            // item guardado não pode continuar contando como "na mão"
            // (mesmo princípio já aplicado ao mudar de categoria, logo
            // abaixo). Sem isso, um item que estava equipada:true antes
            // de ser guardado ficava com essa flag PRESA no registro; se
            // depois ele fosse tirado do recipiente (dentroDe: null) sem
            // nunca ter sido reequipado de propósito, voltava a contar
            // como ocupando mão sozinho — ficando "invisível" (não some
            // da lista, mas também não aparece destacado como algo que
            // o jogador conscientemente pegou) e prendendo o indicador
            // de Mãos livres em 1/2 sem nenhum item óbvio pra soltar.
            if (novoContainerId) dados.equipada = false;
            await update(ref(db, `${caminhoBase()}/inventario/${id}`), dados);
            toast(novoContainerId ? `${it.nome} guardado em ${nomeContainerNovo} → ${nomeCompartimentoNovo}.` : `${it.nome} tirado do recipiente.`);
        } else {
            const nomeJogador = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || estado.fichaAtualId;
            const detalhe = novoContainerId
                ? `${nomeJogador} quer guardar "${it.nome}" dentro de "${nomeContainerNovo} → ${nomeCompartimentoNovo}".`
                : `${nomeJogador} quer tirar "${it.nome}" do recipiente em que está guardado.`;
            await criarAcaoPendente({
                tipo: "guardar_item",
                fichaId: estado.fichaAtualId,
                nomeJogador,
                detalhe,
                payload: { itemId: id, itemNome: it.nome, containerIdAtual: it.dentroDe || null, containerIdNovo: novoContainerId || null, compartimentoIdNovo: novoContainerId ? novoCompartimentoId : null, containerNomeNovo: nomeContainerNovo, categoriaNova: novoContainerId ? categoriaNova : null }
            });
            toast("Pedido enviado ao Mestre.");
            selectGuardarDentro.value = "__guardar__";
        }
    });

    const selectTransferir = li.querySelector(".select-transferir");
    categorias.forEach(cat => {
        if (cat.id === it.categoria) return;
        const opt = document.createElement("option");
        opt.value = cat.id;
        opt.innerText = `→ ${cat.nome}`;
        selectTransferir.appendChild(opt);
    });
    const optPlaceholder = document.createElement("option");
    optPlaceholder.value = "";
    optPlaceholder.innerText = "Mover para...";
    optPlaceholder.selected = true;
    optPlaceholder.disabled = true;
    selectTransferir.prepend(optPlaceholder);

    selectTransferir.addEventListener("click", (e) => e.stopPropagation());
    selectTransferir.addEventListener("change", async (e) => {
        e.stopPropagation();
        const novaCategoria = e.target.value;
        if (!novaCategoria) return;
        // Mestre aplica direto; jogador também, se o Mestre liberou "mover item
        // sem aprovação" nesta mesa (fica só no Registro).
        const aplicarDireto = estado.isMestre || await lerMoverItemLivre().catch(() => false);
        if (aplicarDireto) {
            const dados = { categoria: novaCategoria };
            // Sai de "levando consigo" desequipa automaticamente — vale
            // tanto pra item comum/arma quanto pra container (mochila
            // guardada em casa não continua "vestida"/"nas costas").
            if (novaCategoria !== "levando" && (ehEquipavelItem || ehContainerItem) && equipadaItem) dados.equipada = false;
            // Item que muda de categoria não pode continuar "guardado"
            // dentro de um recipiente que ficou pra trás na categoria
            // antiga (mochila que ficou em casa não segura item que foi
            // "levado" sozinho, por exemplo).
            if (it.dentroDe) dados.dentroDe = null;
            // Trava central de "item não fica solto" (ver
            // resolverEntradaLevandoConsigo em inventario.js, passo 12
            // do projeto-slots-porte.txt): só entra em jogo ao mover PRA
            // "levando" — sair de "levando" já é sempre válido (não
            // passa pela regra). Em vez de só exigir que o item JÁ
            // esteja equipado (impossível pro primeiro item — o botão
            // de equipar só existe depois que o item já está em
            // "levando"), tenta automaticamente colocá-lo num lugar
            // físico válido (na mão, vestido, ou carregado nas costas),
            // respeitando mãos livres/exclusividade. Só bloqueia quando
            // nem isso é possível.
            if (novaCategoria === "levando") {
                const itemPosMudanca = { ...it, ...dados };
                const resultadoEntrada = resolverEntradaLevandoConsigo(estado.fichaAtual, itemPosMudanca, id);
                if (!resultadoEntrada.ok) {
                    toast(`"${it.nome}" ${resultadoEntrada.motivo}`, "erro");
                    selectTransferir.value = "";
                    return;
                }
                if (resultadoEntrada.equipar) dados.equipada = true;
            }
            await update(ref(db, `${caminhoBase()}/inventario/${id}`), dados);
            // Se o item movido é um recipiente, o que está guardado
            // dentro dele muda de categoria junto (continua guardado lá).
            if (ehContainer(it.tag)) {
                const filhos = itensDentroDe(estado.fichaAtual, id);
                if (filhos.length) {
                    const payloadFilhos = {};
                    filhos.forEach(f => { payloadFilhos[`${f.id}/categoria`] = novaCategoria; });
                    Object.assign(estado.fichaAtual.inventario, Object.fromEntries(filhos.map(f => [f.id, { ...estado.fichaAtual.inventario[f.id], categoria: novaCategoria }])));
                    await update(ref(db, `${caminhoBase()}/inventario`), payloadFilhos);
                }
            }
            toast(`${it.nome} movido.`);
        } else {
            const nomeJogador = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || estado.fichaAtualId;
            const nomeCatNova = nomeCategoria(estado.fichaAtual, novaCategoria);
            await criarAcaoPendente({
                tipo: "mover_item",
                fichaId: estado.fichaAtualId,
                nomeJogador,
                detalhe: `${nomeJogador} quer mover "${it.nome}" para "${nomeCatNova}".`,
                payload: { itemId: id, itemNome: it.nome, categoriaAtual: it.categoria, categoriaNova: novaCategoria }
            });
            toast("Pedido de movimentação enviado ao Mestre.");
            selectTransferir.value = "";
        }
    });
}

export function ligarBotoesArmaSaldo({ id, it, modificadoresPlanos, li, podeUsar, camaraCarregadaItem, armaEstaCarregadaItem }) {
  li.querySelector(".btn-usar-item").addEventListener("click", async (e) => {
        e.stopPropagation();
        if (!podeUsar) return;
        await iniciarUsoItem({ id, ...it }, modificadoresPlanos);
    });

    const btnRecarregar = li.querySelector(".btn-recarregar-item");
    if (btnRecarregar) {
        btnRecarregar.addEventListener("click", async (e) => {
            e.stopPropagation();
            await recarregarArma(id, it);
        });
    }

    const btnRetirarCarregador = li.querySelector(".btn-retirar-carregador-item");
    if (btnRetirarCarregador) {
        btnRetirarCarregador.addEventListener("click", async (e) => {
            e.stopPropagation();
            if (!armaEstaCarregadaItem) return;
            await retirarCarregadorArma(id, it);
        });
    }

    const btnCarregarCamara = li.querySelector(".btn-carregar-camara-item");
    if (btnCarregarCamara) {
        btnCarregarCamara.addEventListener("click", async (e) => {
            e.stopPropagation();
            if (camaraCarregadaItem) return;
            await carregarCamaraArma(id, it);
        });
    }

    const btnCarregar = li.querySelector(".btn-carregar-item");
    if (btnCarregar) {
        btnCarregar.addEventListener("click", async (e) => {
            e.stopPropagation();
            await carregarCarregador(id, it);
        });
    }

    const btnDarItem = li.querySelector(".btn-dar-item");
    if (btnDarItem) {
        btnDarItem.addEventListener("click", (e) => {
            e.stopPropagation();
            abrirModalDarItem(id, it);
        });
    }

    // "Adicionar ao saldo" — devolve (todo ou parte) do valor de um item
    // de dinheiro físico pra um saldo normal. Abre a mesma caixinha
    // inline usada pra "Pegar" dinheiro do cenário; quem escolhe o
    // saldo de destino é o Mestre, na hora de confirmar o pedido (ver
    // montarPainelAcoesPendentes).
    const btnAdicionarSaldo = li.querySelector(".btn-adicionar-saldo-item");
    if (btnAdicionarSaldo) {
        btnAdicionarSaldo.addEventListener("click", (e) => {
            e.stopPropagation();
            definir_itemDinheiroCaixaAbertaId(id);
            renderizarInventario(modificadoresPlanos);
            const input = el.inventarioListas.querySelector(".input-item-depositar-valor");
            if (input) input.focus();
        });
    }
    const btnCancelarDepositar = li.querySelector(".btn-item-cancelar-depositar");
    if (btnCancelarDepositar) {
        btnCancelarDepositar.addEventListener("click", (e) => {
            e.stopPropagation();
            definir_itemDinheiroCaixaAbertaId(null);
            renderizarInventario(modificadoresPlanos);
        });
    }
    const btnConfirmarDepositar = li.querySelector(".btn-item-confirmar-depositar");
    if (btnConfirmarDepositar) {
        btnConfirmarDepositar.addEventListener("click", async (e) => {
            e.stopPropagation();
            const input = li.querySelector(".input-item-depositar-valor");
            await depositarDinheiroItem(id, it, input ? input.value : "");
        });
    }
}

export function ligarCliqueEConteudo({ id, it, categorias, modificadoresPlanos, nivel, li, ehContainerItem, filhosContainer, containerAberto, chipsDetalhesHtml, descricaoHtml, btnEditarHtml }) {
  li.addEventListener("click", (e) => {
        e.stopPropagation();
        registrarFechamentoItemPopupPorCliqueFora();
        if (itemPopupAbertoId === id) {
            // Clicou de novo no item que já está com o popup aberto — fecha.
            fecharItemPopup();
        } else {
            // Abre o popup direto (sem passar por renderizarInventario) —
            // chipsDetalhesHtml/descricaoHtml/btnEditarHtml já foram
            // calculados aqui em cima nesta mesma criarLiItem, então não
            // precisa reconstruir a lista inteira só pra mostrar a
            // caixinha de um item. Isso também é o que resolve de vez o
            // bug de "a página volta pro topo ao clicar num item": sem
            // recriar a lista, não tem innerHTML="" nenhum, então não
            // tem colapso de altura pra causar o pulo de scroll — em
            // celular esse colapso durante um toque era mais visível e
            // mais difícil de disfarçar só restaurando o scroll depois.
            definir_itemPopupAbertoId(id);
            definir_itemPopupPosicao({ x: e.clientX, y: e.clientY });
            definir_itemPopupFoiRenderizadoNesteCiclo(true);
            abrirItemPopup(id, it, { chipsDetalhesHtml, descricaoHtml, btnEditarHtml });
        }
    });

    // Prévia flutuante da imagem em tamanho maior, seguindo o mouse
    // (ver ativarPreviewFlutuanteImagem) — só faz sentido com mouse de
    // verdade, então em touch (celular/tablet) o hover nem dispara.
    const thumbHover = li.querySelector(".entity-thumb");
    if (thumbHover) ativarPreviewFlutuanteImagem(thumbHover, it.imagem);

    // Se é um recipiente aberto (expandido), a lista de filhos entra
    // dentro do próprio <li> (nested <ul> — válido em HTML e garante que
    // o conteúdo "viaja" junto se o item pai for movido/filtrado). A
    // barrinha de compartimentos acima já aparece sempre; só a lista de
    // itens guardados dentro continua atrás do clique no ▸.
    if (ehContainerItem && containerAberto) {
        const ulFilhos = document.createElement("ul");
        ulFilhos.className = "entity-list entity-list-nested";
        if (!filhosContainer.length) {
            ulFilhos.innerHTML = `<li class="entity-list-empty" style="cursor:default;">Nada guardado aqui ainda.</li>`;
        } else {
            filhosContainer.forEach(filho => {
                const { id: idFilho, ...itFilho } = filho;
                ulFilhos.appendChild(criarLiItem(idFilho, itFilho, { categorias, modificadoresPlanos, nivel: nivel + 1 }));
            });
        }
        li.appendChild(ulFilhos);
    }
}
