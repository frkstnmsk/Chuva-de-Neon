// CHUVA DE NEON — aba-inventario (recortado do antigo abas/inventario.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { el, toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { textoDetalhamento, modificadoresAtuais } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { caminhoBase } from "../ficha/sincronizacao.js?v=20270101-concentracao1";
import { moduloEstaAcoplado } from "./municao-acessorios.js?v=20270101-concentracao1";
import { ref, remove } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { listaCategorias, nomeCategoria, pesoTotalPorCategoria, calcularCargaAtual, listaSubcategorias, nomeSubcategoria, pesoComFilhos, carregadorEstaAnexado, acessorioEstaAnexado, maosDisponiveis } from "./regras-inventario.js?v=20270101-concentracao1";
import { ehCarregador, ehAcessorioArma, itemOcupaMao } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { modificadoresQueAfetam } from "../ficha/regras-modificadores.js?v=20270101-concentracao1";
import { itemPopupAbertoId, itemPopupFoiRenderizadoNesteCiclo, marcarPopupNaoRenderizado, fecharItemPopup, criarLiItem } from "./cartao-item.js?v=20270101-concentracao1";

// abas/inventario.js
// ---------------------------------------------------------------------
// Aba Inventário — parte 1 (exibição: renderizarInventario, criarLiItem
// — Passo 16) + parte 2 (uso/dar item: configurarDarItem, resolverAtaque,
// salvarItemDoModal, atualizarCamposPorTag — Passo 17).
//
// Movido do ficha.js como parte do plano de modularização (ver
// docs/estado-compartilhado.md e plano-modularizacao-ficha-js.txt).
//
// Além das 4 funções listadas no plano pro Passo 17, vieram junto os
// helpers privados só usados por elas (todos exclusivos de
// resolverAtaque, nunca chamados de fora): estadoSaudeLabelAtual,
// formatarPenalidadesAtaque, formatarDetalheRolagemAtaque,
// proximoNumeroDisparo, meuStatusAgarrado/Imobilizado/Desacordado/
// DesmaioTemporizado/AlcanceLimitado, golpeBloqueadoPorAgarrar,
// alcanceDoGolpe, verificarAlcanceLimitado (+ a const
// PERICIAS_ALCANCE_CURTO_AGARRADO).
//
// Os helpers genéricos do modal de item (os `lerXDoModal`, `montarListaX`,
// `atualizarVisibilidadeX`/`atualizarCampoX`, `fecharModal`) continuam
// exportados de ficha.js em vez de virem pra cá: são a máquina do modal
// genérico (Fase 1/Passo 4 do plano, "utilitarios/modal.js", ainda não
// feito) — não pertencem só ao Inventário, então ficam onde estão até
// aquele passo acontecer, só exportados pra esta aba poder chamá-los.
// Mesma lógica pras funções de combate largamente compartilhadas
// (combateComIniciativaAtivo, despacharEfeitosQuimicos,
// modificadorDePericiaComPenalidade, checarConsumoDeAcao,
// meuParticipanteIdCombate, npcParticipanteIdCombate, pausarSync/
// retornarSync) — usadas por Perícias/Combate também, não exclusivas
// daqui.
// ---------------------------------------------------------------------

// ---------------------------------------------------------------------
export function renderizarInventario(modificadoresPlanos) {
    // A lista é reconstruída do zero mais abaixo (el.inventarioListas.innerHTML
    // = ""), o que colapsa a altura da página por um instante — o navegador
    // aproveita esse instante pra "travar" o scroll no topo, e o conteúdo
    // não volta a rolar pra posição de antes sozinho depois de reconstruído.
    // Isso é o que causava a página inteira pular pra cima só de clicar num
    // item pra abrir o popup de detalhes. Guarda a posição aqui e restaura
    // no fim da função pra não deixar isso acontecer.
    //
    // O scrollTo sozinho (ver mais abaixo) não bastava na prática: ele só
    // CORRIGE o scroll depois do colapso já ter acontecido, e em telas
    // touch (o colapso acontece bem no meio de um gesto de rolagem) o
    // navegador às vezes ignora essa correção. A trava de altura abaixo
    // ataca a causa em vez do sintoma — impede o colapso de acontecer,
    // então não sobra nada pra "restaurar" depois.
    const scrollXAntes = window.scrollX;
    const scrollYAntes = window.scrollY;
    const alturaListaAntes = el.inventarioListas.getBoundingClientRect().height;
    if (alturaListaAntes > 0) el.inventarioListas.style.minHeight = `${alturaListaAntes}px`;

    // Popup flutuante de item (ver abrirItemPopup/criarLiItem): reseta a
    // marca de "foi recriado neste ciclo" — se o item que estava com o
    // popup aberto não passar de novo por criarLiItem (foi excluído,
    // movido pra outra ficha etc.), o popup fecha sozinho no fim desta
    // função em vez de ficar preso na tela com dado velho.
    marcarPopupNaoRenderizado();

    // "Solicitar item" (ver configurarSolicitarItem abaixo) é só pro
    // jogador — o Mestre já usa "+ Adicionar item" direto, sem precisar
    // de aprovação de ninguém.
    el.btnSolicitarItem.style.display = estado.isMestre ? "none" : "inline-block";

    const carga = calcularCargaAtual(estado.fichaAtual, modificadoresPlanos);
    const pct = Math.round(carga.percentual);
    let avisoPenalidade = "";
    if (carga.penalidadeVelocidade < 0) {
        avisoPenalidade = ` · penalidade de velocidade: ${carga.penalidadeVelocidade}`;
    }
    const detalheBonus = carga.bonusExtra ? ` (base ${carga.limiteBase.toFixed(1)} + ${carga.bonusExtra >= 0 ? "+" : ""}${carga.bonusExtra} de modificadores)` : "";
    el.resumoCarga.innerText = `${carga.pesoTotal.toFixed(1)} kg / ${carga.limite.toFixed(1)} kg carregados (${pct}%)${detalheBonus}${avisoPenalidade}`;
    const ajustesCarga = modificadoresQueAfetam("carga_extra", modificadoresPlanos);
    el.resumoCarga.title = textoDetalhamento("Limite de carga", carga.limiteBase, "Base (Constituição)", ajustesCarga, carga.limite);

    // Indicador fixo de mãos livres (passo 16, seção 5.3 do
    // projeto-slots-porte.txt) — sempre visível no topo da aba de
    // inventário, recalculado a cada render (ver maosDisponiveis em
    // inventario.js: base 2, menos o que estiver "levando consigo",
    // equipado, fora de qualquer recipiente e que ocupe mão).
    const maosBase = 2;
    const maosLivres = maosDisponiveis(estado.fichaAtual);
    const itensOcupandoMao = Object.entries(estado.fichaAtual.inventario || {}).filter(([id2, it2]) => {
        if (it2.categoria !== "levando" || !it2.equipada || it2.dentroDe) return false;
        if (ehCarregador(it2.tag) && carregadorEstaAnexado(estado.fichaAtual, id2)) return false;
        if (ehAcessorioArma(it2.tag) && acessorioEstaAnexado(estado.fichaAtual, id2)) return false;
        return itemOcupaMao(it2.tag, it2.subtipoPorte);
    }).map(([, it2]) => it2);
    el.resumoMaos.innerText = `🖐️ Mãos livres: ${maosLivres}/${maosBase}`;
    el.resumoMaos.title = itensOcupandoMao.length
        ? `Ocupando mão:\n${itensOcupandoMao.map(it2 => `${it2.nome} (${Number(it2.maosNecessarias) || 1})`).join("\n")}`
        : "Nenhum item ocupando as mãos agora.";

    const categorias = listaCategorias(estado.fichaAtual);
    el.inventarioCategoriasNav.innerHTML = "";
    categorias.forEach(cat => {
        const chip = document.createElement("span");
        chip.className = "inventario-categoria-chip";
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "inventario-categoria-btn" + (cat.id === estado.categoriaInventarioAtiva ? " active" : "");
        btn.innerText = cat.nome;
        btn.addEventListener("click", () => {
            estado.categoriaInventarioAtiva = cat.id;
            // Trocar de categoria sempre volta pro "Todos" — cada
            // categoria tem seu próprio conjunto de subcategorias, não
            // faz sentido carregar o filtro de uma pra outra.
            estado.subcategoriaInventarioAtiva = null;
            renderizarInventario(modificadoresPlanos);
        });
        chip.appendChild(btn);
        // Categorias fixas ("Levando consigo", "Em casa") não podem ser
        // excluídas — só as customizadas (criadas pelo "+ Nova categoria").
        if (!cat.fixa) {
            const btnExcluir = document.createElement("button");
            btnExcluir.type = "button";
            btnExcluir.className = "inventario-categoria-excluir";
            btnExcluir.title = `Excluir categoria "${cat.nome}"`;
            btnExcluir.innerText = "×";
            btnExcluir.addEventListener("click", (e) => {
                e.stopPropagation();
                excluirCategoriaInventario(cat.id, cat.nome);
            });
            chip.appendChild(btnExcluir);
        }
        el.inventarioCategoriasNav.appendChild(chip);
    });

    const itens = Object.entries(estado.fichaAtual.inventario || {});
    // Item que está guardado dentro de um recipiente (dentroDe aponta pra
    // um item que ainda existe) não aparece solto na lista principal —
    // ele é renderizado aninhado, abaixo do recipiente (ver
    // renderizarFilhosContainer). Se o recipiente-pai não existe mais
    // (dado órfão), o item volta a aparecer solto normalmente, como
    // rede de segurança. Carregador anexado a uma arma some da lista
    // pela mesma lógica de sempre (virou parte da arma).
    const estaDentroDeAlgo = (it) => !!(it.dentroDe && estado.fichaAtual.inventario && estado.fichaAtual.inventario[it.dentroDe]);

    // Subcategorias (livres) — só existem fora de "levando": lá a
    // divisão já é fixa/automática (Mãos x Equipados, calculada logo
    // abaixo a partir de itemOcupaMao, sem precisar de campo nenhum
    // salvo). O botão "+ Nova subcategoria" (configurarBotoesAdicionar,
    // em ficha.js) some junto com o nav nesse caso.
    const mostraSubcategorias = estado.categoriaInventarioAtiva !== "levando";
    el.inventarioSubcategoriasNav.style.display = mostraSubcategorias ? "flex" : "none";
    el.btnAddSubcategoria.style.display = mostraSubcategorias ? "inline-block" : "none";
    el.inventarioSubcategoriasNav.innerHTML = "";

    if (mostraSubcategorias) {
        const subcategorias = listaSubcategorias(estado.fichaAtual, estado.categoriaInventarioAtiva);
        // Subcategoria ativa não existe mais nesta categoria (excluída,
        // ou sobrou de quando outra categoria estava selecionada) —
        // volta pro "Todos" em vez de filtrar por um id morto.
        if (estado.subcategoriaInventarioAtiva && !subcategorias.some(s => s.id === estado.subcategoriaInventarioAtiva)) {
            estado.subcategoriaInventarioAtiva = null;
        }

        const chipTodos = document.createElement("span");
        chipTodos.className = "inventario-categoria-chip";
        const btnTodos = document.createElement("button");
        btnTodos.type = "button";
        btnTodos.className = "inventario-categoria-btn" + (!estado.subcategoriaInventarioAtiva ? " active" : "");
        btnTodos.innerText = "Todos";
        btnTodos.addEventListener("click", () => {
            estado.subcategoriaInventarioAtiva = null;
            renderizarInventario(modificadoresPlanos);
        });
        chipTodos.appendChild(btnTodos);
        el.inventarioSubcategoriasNav.appendChild(chipTodos);

        subcategorias.forEach(sub => {
            const chip = document.createElement("span");
            chip.className = "inventario-categoria-chip";
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "inventario-categoria-btn" + (sub.id === estado.subcategoriaInventarioAtiva ? " active" : "");
            btn.innerText = sub.nome;
            btn.addEventListener("click", () => {
                estado.subcategoriaInventarioAtiva = sub.id;
                renderizarInventario(modificadoresPlanos);
            });
            chip.appendChild(btn);
            const btnExcluir = document.createElement("button");
            btnExcluir.type = "button";
            btnExcluir.className = "inventario-categoria-excluir";
            btnExcluir.title = `Excluir subcategoria "${sub.nome}"`;
            btnExcluir.innerText = "×";
            btnExcluir.addEventListener("click", (e) => {
                e.stopPropagation();
                excluirSubcategoriaInventario(estado.categoriaInventarioAtiva, sub.id, sub.nome);
            });
            chip.appendChild(btnExcluir);
            el.inventarioSubcategoriasNav.appendChild(chip);
        });
    }

    const itensCategoria = itens.filter(([id, it]) =>
        it.categoria === estado.categoriaInventarioAtiva &&
        (!mostraSubcategorias || !estado.subcategoriaInventarioAtiva || it.subcategoriaId === estado.subcategoriaInventarioAtiva) &&
        !(ehCarregador(it.tag) && carregadorEstaAnexado(estado.fichaAtual, id)) &&
        !(ehAcessorioArma(it.tag) && acessorioEstaAnexado(estado.fichaAtual, id)) &&
        !(it.tag === "modulo_detonacao" && moduloEstaAcoplado(estado.fichaAtual, id)) &&
        !estaDentroDeAlgo(it)
    );

    el.inventarioListas.innerHTML = "";

    const montarBloco = (tituloTexto, pesoBloco, itensBloco, vazioTexto) => {
        const bloco = document.createElement("div");
        bloco.className = "categoria-bloco";
        const titulo = document.createElement("div");
        titulo.className = "categoria-bloco-titulo";
        titulo.innerHTML = `${tituloTexto} <span class="peso-total">${pesoBloco.toFixed(1)} kg</span>`;
        bloco.appendChild(titulo);

        const lista = document.createElement("ul");
        lista.className = "entity-list";
        if (!itensBloco.length) {
            lista.innerHTML = `<li class="entity-list-empty" style="cursor:default;">${vazioTexto}</li>`;
        } else {
            itensBloco.forEach(([id, it]) => {
                lista.appendChild(criarLiItem(id, it, { categorias, modificadoresPlanos, nivel: 0 }));
            });
        }
        bloco.appendChild(lista);
        return bloco;
    };

    if (estado.categoriaInventarioAtiva === "levando") {
        // Subcategorias fixas de "Levando consigo": Mãos (item comum, ou
        // container bolsa_mao — qualquer coisa que ocupe uma mão pra ser
        // carregada solta) e Equipados (container vestido — roupa, cinto,
        // mochila — que não ocupa mão nenhuma). Não é um campo salvo, é
        // só itemOcupaMao calculado na hora (ver dados-manual.js) — então
        // nenhum item precisa ser "migrado" pra passar a aparecer certo.
        const itensMaos = itensCategoria.filter(([, it]) => itemOcupaMao(it.tag, it.subtipoPorte));
        const itensEquipados = itensCategoria.filter(([, it]) => !itemOcupaMao(it.tag, it.subtipoPorte));
        const pesoMaos = itensMaos.reduce((acc, [id]) => acc + pesoComFilhos(estado.fichaAtual, id), 0);
        const pesoEquipados = itensEquipados.reduce((acc, [id]) => acc + pesoComFilhos(estado.fichaAtual, id), 0);

        el.inventarioListas.appendChild(montarBloco("🖐️ Mãos", pesoMaos, itensMaos, "Nenhum item na mão agora."));
        el.inventarioListas.appendChild(montarBloco("🎽 Equipados", pesoEquipados, itensEquipados, "Nada equipado agora."));
    } else {
        const pesoCategoria = pesoTotalPorCategoria(estado.fichaAtual, estado.categoriaInventarioAtiva);
        const tituloTexto = estado.subcategoriaInventarioAtiva
            ? `${nomeCategoria(estado.fichaAtual, estado.categoriaInventarioAtiva)} › ${nomeSubcategoria(estado.fichaAtual, estado.categoriaInventarioAtiva, estado.subcategoriaInventarioAtiva)}`
            : nomeCategoria(estado.fichaAtual, estado.categoriaInventarioAtiva);
        el.inventarioListas.appendChild(montarBloco(tituloTexto, pesoCategoria, itensCategoria, "Nenhum item aqui ainda."));
    }

    // Item que estava com o popup aberto sumiu desta renderização —
    // fecha a caixinha em vez de deixá-la flutuando com informação de
    // um item que não existe mais (ou não está mais visível aqui).
    if (itemPopupAbertoId !== null && !itemPopupFoiRenderizadoNesteCiclo) {
        fecharItemPopup();
    }

    // Libera a trava de altura (ver início da função) — a lista já foi
    // reconstruída com conteúdo de verdade, então remover o mínimo aqui
    // não colapsa nada; é só pra não deixar um mínimo "grudado" caso a
    // categoria mude pra uma com menos itens.
    el.inventarioListas.style.minHeight = "";

    // Restaura a posição de scroll salva no topo da função (ver
    // comentário lá em cima) — sem isso, reconstruir a lista some com o
    // scroll do usuário e a página pula pro topo. Restaura de novo no
    // próximo frame como reforço, caso algum ajuste de layout que rode
    // logo em seguida (ex: recálculo de espaço da topbar) desfaça a
    // restauração síncrona.
    window.scrollTo(scrollXAntes, scrollYAntes);
    requestAnimationFrame(() => window.scrollTo(scrollXAntes, scrollYAntes));
}

// Exclui uma categoria customizada de inventário (as fixas "Levando
// consigo"/"Em casa" nunca chegam aqui — filtradas em renderizarInventario
// pelo cat.fixa). Trava a exclusão se ainda houver item guardado nela,
// pra não fazer item nenhum sumir/ficar órfão sem categoria — pede pra
// mover ou remover os itens primeiro. Disponível pro jogador e pro
// Mestre, mesma permissão de quem pode criar categoria ("+ Nova
// categoria", configurarBotoesAdicionar).
async function excluirCategoriaInventario(categoriaId, categoriaNome) {
    if (!estado.fichaAtual || !estado.fichaAtualId) return;
    const temItens = Object.values(estado.fichaAtual.inventario || {}).some(it => it.categoria === categoriaId);
    if (temItens) {
        toast(`Mova ou remova os itens de "${categoriaNome}" antes de excluir essa categoria.`, "erro");
        return;
    }
    if (!confirm(`Excluir a categoria "${categoriaNome}"? Essa ação não pode ser desfeita.`)) return;
    if (!estado.fichaAtual.categoriasInventario || !estado.fichaAtual.categoriasInventario[categoriaId]) return;
    delete estado.fichaAtual.categoriasInventario[categoriaId];
    await remove(ref(db, `${caminhoBase()}/categoriasInventario/${categoriaId}`));
    // Limpa junto as subcategorias dessa categoria (sem itens, já que a
    // trava acima garante isso) — senão ficam órfãs em
    // subcategoriasInventario, sem categoria nenhuma que as mostre.
    if (estado.fichaAtual.subcategoriasInventario && estado.fichaAtual.subcategoriasInventario[categoriaId]) {
        delete estado.fichaAtual.subcategoriasInventario[categoriaId];
        await remove(ref(db, `${caminhoBase()}/subcategoriasInventario/${categoriaId}`));
    }
    if (estado.categoriaInventarioAtiva === categoriaId) {
        estado.categoriaInventarioAtiva = "levando";
        estado.subcategoriaInventarioAtiva = null;
    }
    toast(`Categoria "${categoriaNome}" excluída.`);
    renderizarInventario(modificadoresAtuais());
}

// Exclui uma subcategoria (livre, dentro de uma categoria que não seja
// "levando" — lá a divisão é fixa, não passa por aqui). Mesma trava de
// excluirCategoriaInventario acima: bloqueia se ainda tiver item
// usando essa subcategoria, pra não deixar item nenhum com
// subcategoriaId apontando pro vazio.
async function excluirSubcategoriaInventario(categoriaId, subcategoriaId, subcategoriaNome) {
    if (!estado.fichaAtual || !estado.fichaAtualId) return;
    const temItens = Object.values(estado.fichaAtual.inventario || {}).some(it =>
        it.categoria === categoriaId && it.subcategoriaId === subcategoriaId
    );
    if (temItens) {
        toast(`Mova ou remova os itens de "${subcategoriaNome}" antes de excluir essa subcategoria.`, "erro");
        return;
    }
    if (!confirm(`Excluir a subcategoria "${subcategoriaNome}"? Essa ação não pode ser desfeita.`)) return;
    if (!estado.fichaAtual.subcategoriasInventario || !estado.fichaAtual.subcategoriasInventario[categoriaId] || !estado.fichaAtual.subcategoriasInventario[categoriaId][subcategoriaId]) return;
    delete estado.fichaAtual.subcategoriasInventario[categoriaId][subcategoriaId];
    await remove(ref(db, `${caminhoBase()}/subcategoriasInventario/${categoriaId}/${subcategoriaId}`));
    if (estado.subcategoriaInventarioAtiva === subcategoriaId) estado.subcategoriaInventarioAtiva = null;
    toast(`Subcategoria "${subcategoriaNome}" excluída.`);
    renderizarInventario(modificadoresAtuais());
}
