// CHUVA DE NEON — janela-item-campos (recortado do antigo ficha.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { atualizarCamposPorTag } from "./campos-por-tag.js?v=20270101-concentracao1";
import { slotsAcessoriosLivres } from "../veiculos/regras-veiculos.js?v=20270101-concentracao1";
import { itensArmaInstaladosEmVeiculo, instalarArmaNoVeiculo } from "../veiculos/regras-veiculos-uso.js?v=20270101-concentracao1";
import { TIPOS_DANO, ESCALAS_ARMA, ehArma, rotuloTag, CLASSES_PROTECAO, ehArmaDeFogo, tagExigeClasseProtecao, calibresPorClasse, calibreSugereDilacera, tagUsaCalibreEspecifico, ehCalibreEscopeta, ALCANCES_ARMA_FOGO, PADROES_RECUO, qualidadesDoMaterial, CATALOGO_DROGAS } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { listaCategorias, listaCarregadoresInventario, ehContainer } from "./regras-inventario.js?v=20270101-concentracao1";
import { buscarItensGlobaisPorNome } from "../dados/itens-globais.js?v=20270101-concentracao1";
import { el, toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { escapeHtml } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { normalizarTextoBusca } from "../saude/drogas-medicamentos.js?v=20270101-concentracao1";
import { popularSelectGuardarDentro, popularSelectTamanho } from "./janela-base.js?v=20270101-concentracao1";
import { limparImagemModal, definirImagemModal, atualizarCampoSubcategoriaItem } from "./janela-imagem.js?v=20270101-concentracao1";
import { montarListaModificadores } from "./janela-modificadores.js?v=20270101-concentracao1";
import { atualizarBlocoSubtipoImplante } from "./janela-quimico-implante.js?v=20270101-concentracao1";
import { categoriasDistintas } from "../base/componentes-lista.js?v=20270101-concentracao1";


export function prepararModalItem(existente, ehBanco) {
    // "chave" (ver plano-veiculos.txt, adendo "chave") só aparece no
    // dropdown se o item que está sendo editado JÁ é uma chave — assim
    // dá pra abrir e editar (nome, descrição) uma chave existente sem
    // perder a tag, mas ninguém consegue escolher "chave" do zero pra
    // um item novo ou pra trocar a tag de outro item já existente.
    const opcaoChave = el.modalTag.querySelector('option[data-chave-veiculo="1"]');
    if (opcaoChave) opcaoChave.style.display = (existente && existente.tag === "chave") ? "" : "none";

    el.modalCampoTag.style.display = "flex";
    el.modalCampoImagem.style.display = "flex";
    el.modalCampoPeso.style.display = "flex";
    el.modalCampoVolume.style.display = "flex";
    el.modalCampoTamanho.style.display = "flex";
    // Item do Banco Global não tem "categoria" (levando/casa) nem
    // "guardar dentro de" — isso só existe quando o item está de fato
    // dentro de uma ficha.
    el.modalCampoCategoriaItem.style.display = ehBanco ? "none" : "flex";
    el.modalCampoGuardarDentro.style.display = ehBanco ? "none" : "flex";
    // Categoria do Banco Global (Capangas, Armas de fogo...) — sem
    // relação nenhuma com a categoria de inventário acima (levando/casa);
    // só existe pro item-molde do Banco, então só aparece com ehBanco.
    el.modalCampoCategoriaBanco.style.display = ehBanco ? "flex" : "none";

    if (!ehBanco) {
        el.modalCategoriaItem.innerHTML = "";
        listaCategorias(estado.fichaAtual).forEach(cat => {
            const opt = document.createElement("option");
            opt.value = cat.id;
            opt.innerText = cat.nome;
            el.modalCategoriaItem.appendChild(opt);
        });
        // Reatribuído toda vez que o modal abre (mesmo padrão de
        // el.modalGuardarDentro.onchange, ver popularSelectGuardarDentro
        // logo abaixo) — troca de categoria dentro do próprio modal
        // repopula a lista de subcategorias pra bater com a nova escolha.
        el.modalCategoriaItem.onchange = () => atualizarCampoSubcategoriaItem("");
    } else {
        el.modalCategoriaBancoDatalist.innerHTML = "";
        categoriasDistintas(estado.itensGlobaisCache, "categoriaBanco").forEach(cat => {
            const opt = document.createElement("option");
            opt.value = cat;
            el.modalCategoriaBancoDatalist.appendChild(opt);
        });
    }

    // Checkbox "Salvar no Banco Global": só faz sentido ao adicionar/editar
    // um item DENTRO de uma ficha (o item do Banco em si já É o registro
    // salvo, marcar a caixa ali seria redundante).
    el.modalCampoSalvarBanco.style.display = (!ehBanco) ? "flex" : "none";
    el.modalSalvarBanco.checked = false;

    // Toda vez que o modal reabre (item novo ou outro item existente), a
    // checkbox de "carga química" volta a refletir o que está salvo no
    // item em vez do que sobrou de uma edição anterior na mesma sessão
    // do modal (ver dataset.tocado em atualizarCamposPorTag).
    delete el.modalArmaCargaQuimica.dataset.tocado;

    if (existente) {
        el.modalNome.value = existente.nome || "";
        el.modalTag.value = existente.tag || "";
        definirImagemModal(existente.imagem || null);
        el.modalPeso.value = existente.pesoUnitario ?? existente.peso ?? 0;
        el.modalVolume.value = existente.volumeUnitario ?? existente.volume ?? 0;
        popularSelectTamanho(el.modalTamanho, existente.tamanho);
        if (!ehBanco) {
            el.modalCategoriaItem.value = existente.categoria || "levando";
            atualizarCampoSubcategoriaItem(existente.subcategoriaId || "");
            popularSelectGuardarDentro(estado.modalContexto ? estado.modalContexto.id : null, existente.dentroDe ? `${existente.dentroDe}::${existente.compartimentoId || "principal"}` : "");
        } else {
            el.modalCategoriaBanco.value = existente.categoriaBanco || "";
        }
        atualizarCamposPorTag(existente.tag, existente.nivelTag, existente.arma, existente.periciaUso, existente.classeProtecao, existente.calibre, existente.reducoesDano, existente.carregador, existente.projetil, existente.localProtegido, { tipo: existente.materialTipo, qualidade: existente.materialQualidade, quantidade: existente.materialQuantidade }, !!existente.ehSaldo, existente.saldoValor, existente.quantidade, { subtipoPorte: existente.subtipoPorte, compartimentos: existente.compartimentos }, existente.maosNecessarias, existente.saldoNotas, existente.saldoMoedas, existente.quimico, existente.limitarRolagemPorNivel, existente.implante, existente.efeitosMedicos);
        preencherCamposImproviso(existente);
        el.modalEquipavel.checked = !!existente.equipavel;
        // Reavalia com o checkbox "equipável" já no valor certo (a
        // chamada acima roda antes dessa linha, então via com o valor
        // antigo/resetado) e reflete se o item já estava equipado.
        atualizarCampoJaEquipar();
        el.modalJaEquipar.checked = el.modalCampoJaEquipar.style.display !== "none" && !existente.dentroDe && !!existente.equipada;
    } else {
        el.modalNome.value = "";
        el.modalTag.value = "";
        limparImagemModal();
        el.modalPeso.value = 0;
        el.modalVolume.value = 0;
        popularSelectTamanho(el.modalTamanho, null);
        if (!ehBanco) {
            el.modalCategoriaItem.value = estado.categoriaInventarioAtiva || "levando";
            atualizarCampoSubcategoriaItem("");
            popularSelectGuardarDentro(null, "");
        } else {
            el.modalCategoriaBanco.value = "";
        }
        atualizarCamposPorTag("", null, null, null, null, null, null, null, null, null, null, false, 0, null, null, null);
        preencherCamposImproviso(null);
        el.modalEquipavel.checked = false;
        el.modalJaEquipar.checked = false;
    }

    // Autocompletar pelo Banco Global — só ao CRIAR um item novo dentro
    // de uma ficha (não faz sentido nem no Banco em si, nem ao editar um
    // item que já existe: nesse caso o jogador está editando o que já
    // tem, não escolhendo um molde pra copiar).
    configurarAutocompleteItemBanco(!ehBanco && !existente);
}

// Liga/desliga o autocompletar de itens do Banco Global no campo Nome.
// Quando ligado, digitar no campo Nome mostra sugestões do banco; ao
// clicar numa sugestão, todos os outros campos do modal são preenchidos
// automaticamente a partir do molde salvo (tag, peso, perícia, arma...).
//
// Também mistura sugestões do Catálogo de Drogas (dados-manual.js,
// referência do manual) quando o texto digitado bate com o nome de uma
// substância conhecida — mas SÓ como ponto de partida: ao clicar, o
// efeito (buffs/debuffs) cai dentro da mesma caixa "Modificadores
// automáticos" (editável) que qualquer outro item usa, e o jogador/Mestre
// pode alterar, remover ou adicionar linhas livremente depois — nada
// fica travado/hardcoded no catálogo. Drogas homebrew que não existem
// no catálogo funcionam do mesmo jeito, só cadastrando os modificadores
// na mão.
function configurarAutocompleteItemBanco(ativo) {
    el.modalItemBancoOpcoes.style.display = "none";
    el.modalItemBancoOpcoes.innerHTML = "";
    el.modalNome.oninput = null;
    el.modalNome.onfocus = null;
    if (!ativo) return;

    const buscarDrogasCatalogo = (texto) => {
        const alvo = normalizarTextoBusca(texto);
        if (!alvo) return [];
        return CATALOGO_DROGAS.filter(d => normalizarTextoBusca(d.nome).includes(alvo)).slice(0, 8);
    };

    const renderSugestoes = () => {
        const encontrados = buscarItensGlobaisPorNome(estado.itensGlobaisCache, el.modalNome.value);
        const drogas = buscarDrogasCatalogo(el.modalNome.value);
        el.modalItemBancoOpcoes.innerHTML = "";
        if (!encontrados.length && !drogas.length) { el.modalItemBancoOpcoes.style.display = "none"; return; }
        encontrados.forEach(it => {
            const div = document.createElement("div");
            div.className = "opcao";
            div.innerText = `${it.nome} — ${rotuloTag(it.tag)}`;
            div.addEventListener("click", () => {
                el.modalNome.value = it.nome;
                el.modalTag.value = it.tag || "";
                el.modalPeso.value = it.pesoUnitario ?? it.peso ?? 0;
                el.modalVolume.value = it.volumeUnitario ?? it.volume ?? 0;
                popularSelectTamanho(el.modalTamanho, it.tamanho);
                el.modalDescricao.value = it.descricao || "";
                montarListaModificadores(it.modificadores || []);
                atualizarCamposPorTag(it.tag, it.nivelTag, it.arma, it.periciaUso, it.classeProtecao, it.calibre, it.reducoesDano, it.carregador, it.projetil, it.localProtegido, { tipo: it.materialTipo, qualidade: it.materialQualidade, quantidade: it.materialQuantidade }, !!it.ehSaldo, it.saldoValor, it.quantidade, { subtipoPorte: it.subtipoPorte, compartimentos: it.compartimentos }, it.maosNecessarias, it.saldoNotas, it.saldoMoedas, it.quimico, it.limitarRolagemPorNivel, it.implante, it.efeitosMedicos);
                preencherCamposImproviso(it);
                el.modalEquipavel.checked = !!it.equipavel;
                atualizarCampoJaEquipar();
                el.modalItemBancoOpcoes.style.display = "none";
                toast(`Preenchido a partir do Banco Global: "${it.nome}".`);
            });
            el.modalItemBancoOpcoes.appendChild(div);
        });
        drogas.forEach(d => {
            const div = document.createElement("div");
            div.className = "opcao";
            div.innerText = `${d.nome} — Catálogo de Drogas (sugestão, editável)`;
            div.addEventListener("click", () => {
                el.modalNome.value = d.nome;
                el.modalTag.value = "droga";
                atualizarCamposPorTag("droga", null, null, null, null, null, null, null, null, null, null, false, 0, null, null, null);
                preencherCamposImproviso(null);
                const notas = [d.efeito, d.testeVicio ? `Vício: ${d.testeVicio}` : "", d.testeOverdose ? `Overdose: ${d.testeOverdose}` : ""].filter(Boolean).join("\n");
                el.modalDescricao.value = notas;
                montarListaModificadores(d.modificadores || []);
                el.modalItemBancoOpcoes.style.display = "none";
                toast(`Sugestão preenchida a partir do Catálogo de Drogas: "${d.nome}" — os modificadores abaixo continuam editáveis.`);
            });
            el.modalItemBancoOpcoes.appendChild(div);
        });
        el.modalItemBancoOpcoes.style.display = "block";
    };

    el.modalNome.oninput = renderSugestoes;
    el.modalNome.onfocus = () => { if (el.modalNome.value.trim()) renderSugestoes(); };
    document.addEventListener("click", (e) => {
        if (!el.modalNome.contains(e.target) && !el.modalItemBancoOpcoes.contains(e.target)) {
            el.modalItemBancoOpcoes.style.display = "none";
        }
    });
}

function popularClassesProtecao(classeAtual) {
    el.modalClasseProtecao.innerHTML = "";
    CLASSES_PROTECAO.forEach(c => {
        const opt = document.createElement("option");
        opt.value = c.key;
        opt.innerText = c.label;
        el.modalClasseProtecao.appendChild(opt);
    });
    el.modalClasseProtecao.value = (classeAtual && CLASSES_PROTECAO.some(c => c.key === classeAtual)) ? classeAtual : CLASSES_PROTECAO[0].key;
}

// Popula o select de Calibre com só os calibres da Classe de Proteção
// atualmente selecionada no campo acima.
function popularCalibres(classeKey, calibreAtual) {
    el.modalCalibre.innerHTML = "";
    const opcoes = calibresPorClasse(classeKey);
    opcoes.forEach(c => {
        const opt = document.createElement("option");
        opt.value = c.key;
        opt.innerText = c.label;
        el.modalCalibre.appendChild(opt);
    });
    el.modalCalibre.value = (calibreAtual && opcoes.some(c => c.key === calibreAtual)) ? calibreAtual : (opcoes[0]?.key || "");
}

// Reavalia se o campo "Classe de Proteção" deve aparecer, olhando o
// estado atual dos outros campos do modal (tag + perícia vinculada
// selecionada). Chamada tanto ao abrir o modal quanto sempre que a tag
// ou a perícia da arma mudam. Colete sempre exige; arma de fogo também
// exige (é o que determina contra qual colete ela é eficaz — dano x
// colete).
export function atualizarVisibilidadeClasseProtecao(classeAtual) {
    const tagKey = el.modalTag.value;
    const periciaAtual = el.modalCampoPericiaUso.style.display !== "none" ? el.modalPericiaUso.value : null;
    const exige = tagExigeClasseProtecao(tagKey, periciaAtual);
    el.modalCampoClasseProtecao.style.display = exige ? "flex" : "none";
    if (exige) popularClassesProtecao(classeAtual);
}

// Reavalia se o campo "Calibre" (abaixo da Classe de Proteção) deve
// aparecer — só pra carregador, projétil e arma de fogo (colete usa só
// a Classe). As opções vêm filtradas pela Classe de Proteção escolhida
// no campo acima; ao trocar a classe, o calibre é repopulado do zero.
export function atualizarVisibilidadeCalibre(calibreAtual) {
    const tagKey = el.modalTag.value;
    const periciaAtual = el.modalCampoPericiaUso.style.display !== "none" ? el.modalPericiaUso.value : null;
    const exige = tagUsaCalibreEspecifico(tagKey, periciaAtual);
    el.modalCampoCalibre.style.display = exige ? "flex" : "none";
    if (exige) popularCalibres(el.modalClasseProtecao.value, calibreAtual);
}

// Reavalia se o bloco "Características de Arma de Fogo" deve aparecer:
// só quando a tag é Arma E a perícia vinculada selecionada é uma das
// perícias de Arma de Fogo (pequeno/médio/grande porte). Chamada ao
// abrir o modal e sempre que a perícia vinculada mudar.
// Dano/escala "de improviso" (ferramenta, eletrônico, arma de fogo usada
// como porrete ou jogada) e "Feita para arremesso". Arma que não é de
// fogo já tem dano próprio, então só mostra a marcação.
const TAGS_SEM_IMPROVISO = ["explosivo", "produto_quimico", "colete", "biomecanica", "dinheiro", "veiculo", "recipiente", "vestimenta"];

export function atualizarCamposImproviso() {
    const campo = document.getElementById("modal-campo-improviso");
    if (!campo) return;
    const tagKey = el.modalTag.value;
    const periciaAtual = el.modalCampoPericiaUso.style.display !== "none" ? el.modalPericiaUso.value : null;
    const mostra = !!tagKey && !TAGS_SEM_IMPROVISO.includes(tagKey);
    campo.style.display = mostra ? "block" : "none";
    const armaBranca = ehArma(tagKey) && !ehArmaDeFogo(periciaAtual);
    document.getElementById("modal-campo-improviso-dano").style.display = (mostra && !armaBranca) ? "block" : "none";
}

export function preencherCamposImproviso(item) {
    const escala = document.getElementById("modal-improviso-escala");
    if (!escala) return;
    escala.innerHTML = `<option value="">Sem escala</option>`
        + ESCALAS_ARMA.map(e => `<option value="${e.key}">${e.label}</option>`).join("");
    escala.value = item?.escalaImproviso || "";
    const tipo = document.getElementById("modal-improviso-tipo");
    tipo.innerHTML = TIPOS_DANO.map(t => `<option value="${t.key}">${t.label}</option>`).join("");
    tipo.value = item?.tipoImproviso || "contusao";
    document.getElementById("modal-improviso-dano").value = item?.danoImproviso ?? "";
    document.getElementById("modal-arremesso").checked = !!item?.arremesso;
    atualizarCamposImproviso();
}

export function lerCamposImproviso() {
    const campo = document.getElementById("modal-campo-improviso");
    const visivel = campo && campo.style.display !== "none";
    const comDano = visivel && document.getElementById("modal-campo-improviso-dano").style.display !== "none";
    const dano = comDano ? document.getElementById("modal-improviso-dano").value.trim() : "";
    return {
        arremesso: visivel ? document.getElementById("modal-arremesso").checked : false,
        danoImproviso: dano === "" ? null : Math.max(0, Number(dano) || 0),
        escalaImproviso: comDano ? (document.getElementById("modal-improviso-escala").value || null) : null,
        tipoImproviso: comDano ? (document.getElementById("modal-improviso-tipo").value || null) : null
    };
}

export function atualizarVisibilidadeArmaFogo(armaConfig) {
    atualizarCamposImproviso();
    const tagKey = el.modalTag.value;
    const periciaAtual = el.modalCampoPericiaUso.style.display !== "none" ? el.modalPericiaUso.value : null;
    const ehFogo = ehArma(tagKey) && ehArmaDeFogo(periciaAtual);
    el.modalConfigArmaFogo.style.display = ehFogo ? "block" : "none";
    // Escala de arma é conceito de combate corpo a corpo — não faz
    // sentido pra arma de fogo, então some quando o bloco de fogo aparece.
    if (ehFogo) el.modalCampoEscala.style.display = "none";
    else if (ehArma(tagKey)) el.modalCampoEscala.style.display = "flex";

    if (ehFogo) {
        const cfg = armaConfig || {};
        el.modalArmaCapacidade.value = cfg.capacidade ?? 0;
        el.modalArmaDisparosTurno.value = cfg.disparosPorTurno ?? 1;
        el.modalArmaPrecisao.value = cfg.precisao ?? 0;
        el.modalArmaDificuldadeAcerto.value = cfg.dificuldadeAcerto ?? 14;
        el.modalArmaAlcance.value = (cfg.alcance && ALCANCES_ARMA_FOGO.some(a => a.key === cfg.alcance)) ? cfg.alcance : ALCANCES_ARMA_FOGO[0].key;
        el.modalArmaRecuo.value = (cfg.recuo && PADROES_RECUO.some(p => p.key === cfg.recuo)) ? cfg.recuo : PADROES_RECUO[0].key;
        el.modalArmaEfeitoExtra.value = cfg.efeitoExtra || "";

        // "Usa carregador?" agora é escolha explícita (checkbox), não mais
        // automática por calibre — ver armaUsaCarregador em ficha.js. Item
        // sem esse campo ainda gravado (criado antes dele existir) cai no
        // fallback de sempre: só escopeta (12 gauge) não usava carregador.
        const calibreArmaAtual = (el.modalCampoCalibre.style.display !== "none") ? el.modalCalibre.value : null;
        if (el.modalArmaUsaCarregador) {
            el.modalArmaUsaCarregador.checked = (typeof cfg.usaCarregador === "boolean") ? cfg.usaCarregador : !ehCalibreEscopeta(calibreArmaAtual);
        }
        if (el.modalArmaTemCamaraExtra) el.modalArmaTemCamaraExtra.checked = !!cfg.temCamaraExtra;
        atualizarVisibilidadeCamposCarregador(cfg.carregadorId);
    }
}

// Mostra/esconde "Capacidade +1" e "Carregador anexado" conforme o
// checkbox "Usa carregador?" — e, se o carregador anexado ficar visível,
// repopula o select com os carregadores compatíveis do calibre atual.
function atualizarVisibilidadeCamposCarregador(carregadorIdAtual) {
    const usaCarregador = el.modalArmaUsaCarregador ? el.modalArmaUsaCarregador.checked : true;
    if (el.modalCampoArmaCamaraExtra) el.modalCampoArmaCamaraExtra.style.display = usaCarregador ? "flex" : "none";
    if (!usaCarregador && el.modalArmaTemCamaraExtra) el.modalArmaTemCamaraExtra.checked = false;
    if (el.modalCampoArmaCarregador) el.modalCampoArmaCarregador.style.display = usaCarregador ? "flex" : "none";
    if (usaCarregador) popularCarregadorAnexado(carregadorIdAtual);
}
document.getElementById("modal-arma-usa-carregador")?.addEventListener("change", () => {
    if (el.modalConfigArmaFogo.style.display === "none") return;
    atualizarVisibilidadeCamposCarregador(null);
});

// Popula o select "Carregador anexado" só com carregadores do inventário
// que casam com o Calibre específico selecionado na arma (campo próprio,
// abaixo da Classe de Proteção). Se o calibre ainda não tiver sido
// escolhido, mostra todos os carregadores do inventário.
function popularCarregadorAnexado(carregadorIdAtual) {
    if (!el.modalArmaCarregador) return;
    const calibreArma = (el.modalCampoCalibre.style.display !== "none") ? el.modalCalibre.value : null;
    const carregadores = listaCarregadoresInventario(estado.fichaAtual, calibreArma);
    el.modalArmaCarregador.innerHTML = "";
    const optNenhum = document.createElement("option");
    optNenhum.value = "";
    optNenhum.innerText = "Nenhum (arma descarregada)";
    el.modalArmaCarregador.appendChild(optNenhum);
    carregadores.forEach(c => {
        const opt = document.createElement("option");
        opt.value = c.id;
        const municao = c.carregador?.municaoAtual ?? 0;
        const capacidade = c.carregador?.capacidadeMax ?? 0;
        opt.innerText = `${c.nome} (${municao}/${capacidade})`;
        el.modalArmaCarregador.appendChild(opt);
    });
    el.modalArmaCarregador.value = (carregadorIdAtual && carregadores.some(c => c.id === carregadorIdAtual)) ? carregadorIdAtual : "";
}

// Trocar a Classe de Proteção repopula as opções de Calibre (o calibre
// escolhido antes pode não pertencer mais à nova classe).
document.getElementById("modal-classe-protecao")?.addEventListener("change", () => {
    atualizarVisibilidadeCalibre(null);
});

// Trocar o Calibre da arma reavalia quais carregadores aparecem como
// compatíveis no select "Carregador anexado" (só repopula se o campo
// estiver visível — depende do checkbox "Usa carregador?").
document.getElementById("modal-calibre")?.addEventListener("change", () => {
    if (el.modalConfigArmaFogo.style.display === "none") return;
    if (el.modalCampoArmaCarregador && el.modalCampoArmaCarregador.style.display !== "none") popularCarregadorAnexado(null);
    // Sugestão de default do checkbox "Dilacera" (item 7 do plano de
    // saúde/complicações) — só reaplica a sugestão quando o calibre
    // muda DE VERDADE nesta sessão do modal; a checkbox continua
    // 100% editável na sequência.
    if (el.modalArmaDilacera && el.modalCampoDilacera.style.display !== "none") {
        el.modalArmaDilacera.checked = calibreSugereDilacera(el.modalCalibre.value);
    }
});

// Monta a lista de checkboxes "Tipos de dano reduzidos" + valor de
// redução por tipo, pré-marcando os que já estavam salvos no item.
export function montarReducaoDanoChecklist(reducoesAtuais) {
    const mapaAtual = {};
    (reducoesAtuais || []).forEach(r => { mapaAtual[r.tipo] = r.valor; });

    el.modalReducaoDanoLista.innerHTML = "";
    TIPOS_DANO.forEach(t => {
        const linha = document.createElement("div");
        linha.className = "reducao-dano-linha";
        const marcado = Object.prototype.hasOwnProperty.call(mapaAtual, t.key);
        linha.innerHTML = `
            <label>
                <input type="checkbox" class="reducao-dano-check" data-tipo="${t.key}" ${marcado ? "checked" : ""}>
                ${escapeHtml(t.label)}
            </label>
            <input type="number" class="reducao-dano-valor" data-tipo="${t.key}" min="0" step="1" value="${marcado ? mapaAtual[t.key] : 0}" ${marcado ? "" : "disabled"}>
        `;
        const chk = linha.querySelector(".reducao-dano-check");
        const valorInput = linha.querySelector(".reducao-dano-valor");
        chk.addEventListener("change", () => { valorInput.disabled = !chk.checked; });
        el.modalReducaoDanoLista.appendChild(linha);
    });
}

// Lê o checklist de redução de dano e monta o array pra salvar no item.
export function lerReducaoDanoDoModal() {
    const linhas = el.modalReducaoDanoLista.querySelectorAll(".reducao-dano-linha");
    const resultado = [];
    linhas.forEach(linha => {
        const chk = linha.querySelector(".reducao-dano-check");
        const valorInput = linha.querySelector(".reducao-dano-valor");
        if (chk.checked) {
            const valor = Number(valorInput.value) || 0;
            if (valor > 0) resultado.push({ tipo: chk.dataset.tipo, valor });
        }
    });
    return resultado;
}

// "Instalar em veículo" (Fase 5c do plano — ver plano-acessorios-veiculo.txt,
// seção "FASE 5c"): campo opcional no modal de item, só pra tag "arma".
// Só faz sentido pra um item que JÁ EXISTE de verdade dentro de uma
// ficha (não no Banco Global — item de banco não pertence a nenhuma
// ficha/veículo ainda; não pra item sendo CRIADO agora — ainda não tem
// id gravado pra virar o ponteiro item.instaladoEmVeiculoId). Um item
// novo continua podendo ser montado depois, tanto reabrindo este modal
// de edição quanto pelo botão "+ Instalar Arma do Inventário" no card
// do veículo (mesmo fluxo, caminho alternativo).
//
// Lista só os veículos que TÊM slot livre suficiente pro nível atual do
// select "Nível da tag" acima (mesma régua de instalarArmaNoVeiculo,
// regras.js) — ou o veículo onde a arma já está montada agora (sempre
// aparece, mesmo sem folga, pra não "sumir" a opção de deixar como
// está). Trocar o Nível da tag reavalia a lista (ver listener em
// modal-nivel-tag, mais abaixo).
export function atualizarCampoInstalarVeiculo() {
    const tagKey = el.modalTag.value;
    const ehBancoAtual = !!(estado.modalContexto && estado.modalContexto.lista === "itensGlobais");
    const itemId = estado.modalContexto ? estado.modalContexto.id : null;
    const mostrar = tagKey === "arma" && !ehBancoAtual && !!itemId && !!estado.fichaAtual;
    el.modalCampoInstalarVeiculo.style.display = mostrar ? "flex" : "none";
    if (!mostrar) {
        el.modalInstalarVeiculo.innerHTML = '<option value="">-- não montada em nenhum veículo --</option>';
        return;
    }

    const itemAtual = estado.fichaAtual.inventario && estado.fichaAtual.inventario[itemId];
    const instaladoAtualId = itemAtual ? itemAtual.instaladoEmVeiculoId : null;
    const nivelSelecionado = Number(el.modalNivelTag.value) || 1;
    const veiculos = estado.fichaAtual.veiculos || {};

    const opcoes = ['<option value="">-- não montada em nenhum veículo --</option>'];
    Object.entries(veiculos).forEach(([veiculoId, v]) => {
        const ehVeiculoAtual = veiculoId === instaladoAtualId;
        // Não conta o próprio item contra si mesmo — senão ele nunca
        // "caberia de volta" no veículo onde já está montado.
        const itensArmaInstalados = itensArmaInstaladosEmVeiculo(estado.fichaAtual.inventario, veiculoId)
            .filter(a => a.id !== itemId);
        const cabe = ehVeiculoAtual || instalarArmaNoVeiculo({ nivelTag: nivelSelecionado }, v, itensArmaInstalados);
        if (!cabe) return;
        const livres = slotsAcessoriosLivres(v, itensArmaInstalados);
        opcoes.push(`<option value="${veiculoId}">${escapeHtml(v.nome || "(sem nome)")} — ${livres} slot(s) livre(s)</option>`);
    });
    el.modalInstalarVeiculo.innerHTML = opcoes.join("");
    el.modalInstalarVeiculo.value = instaladoAtualId || "";
}

// Mostra o campo "Já entra equipado" quando o item sendo montado no
// modal tem algum lugar físico válido pra existir solto em "levando":
// arma/explosivo (sempre equipável), recipiente cujo subtipo de porte
// é vestido/carregado (roupa, cinto, mochila, bolsa de mão — mesma
// lista aceita por itemPodeSerLevadoSolto em inventario.js), ou
// QUALQUER outro item comum — a mão aceita qualquer item solto, marcado
// "equipável" ou não (ver itemPodeEquipar/itemPodeSerLevadoSolto em
// inventario.js: "equipável" hoje só trava se o item PRECISA estar
// equipado pra poder ser usado, não se ele PODE ir pra mão). Desmarca o
// checkbox sempre que o campo some, pra não guardar uma escolha
// "fantasma" de quando ele ainda estava visível.
export function atualizarCampoJaEquipar() {
    const tagKey = el.modalTag.value;
    const elegivel = !tagKey ? false
        : ehContainer(tagKey) ? ["roupa", "cinto", "mochila", "bolsa_mao"].includes(el.modalSubtipoPorte.value)
        : true; // arma/explosivo ou qualquer item comum — todos podem ir pra mão
    el.modalCampoJaEquipar.style.display = elegivel ? "flex" : "none";
    if (!elegivel) el.modalJaEquipar.checked = false;
}

document.getElementById("modal-tag")?.addEventListener("change", (e) => {
    atualizarCamposPorTag(e.target.value, null, null, null, null, null, null, null, null, null, null, false, 0, null, null, null);
});

// "Instalar em veículo" (Fase 5c do plano) reavalia quando o Nível da
// tag muda — o nível é o que decide quantos slots a arma ocupa.
document.getElementById("modal-nivel-tag")?.addEventListener("change", () => {
    if (el.modalTag.value === "arma") atualizarCampoInstalarVeiculo();
    // Tomada/Chip (manual pg. 84): slots da Tomada e efeito do Chip
    // dependem diretamente do Nível — recalcula o sub-bloco (ver
    // atualizarBlocoSubtipoImplante) toda vez que ele muda.
    if (el.modalTag.value === "biomecanica") atualizarBlocoSubtipoImplante(null);
});

document.getElementById("modal-equipavel")?.addEventListener("change", atualizarCampoJaEquipar);
document.getElementById("modal-subtipo-porte")?.addEventListener("change", atualizarCampoJaEquipar);

document.getElementById("modal-item-eh-saldo")?.addEventListener("change", (e) => {
    const saldoEhEletronico = el.modalTag.value === "eletronico";
    document.getElementById("modal-item-saldo-valor-bloco").style.display = (e.target.checked && !saldoEhEletronico) ? "block" : "none";
    document.getElementById("modal-item-saldo-eletronico-bloco").style.display = (e.target.checked && saldoEhEletronico) ? "block" : "none";
});

// Recalcula e mostra o "Peso total" (Peso unitário × Quantidade) ao
// vivo, enquanto o jogador digita — ver tagTemQuantidadeGeral em
// dados-manual.js. Só é chamada quando o campo de quantidade está
// visível (item de uma tag que aceita quantidade genérica).
export function atualizarPesoTotalModal() {
    const unitario = Math.max(0, Number(el.modalPeso.value) || 0);
    const volumeUnitario = Math.max(0, Number(el.modalVolume.value) || 0);
    const quantidade = Math.max(1, Number(el.modalQuantidade.value) || 1);
    el.modalQuantidadePesoTotal.textContent = `Peso total: ${(unitario * quantidade).toFixed(2).replace(/\.?0+$/, "") || "0"} kg`;
    el.modalQuantidadeVolumeTotal.textContent = `Volume total: ${(volumeUnitario * quantidade).toFixed(2).replace(/\.?0+$/, "") || "0"}`;
}
document.getElementById("modal-peso")?.addEventListener("input", () => {
    if (el.modalCampoQuantidade.style.display !== "none") atualizarPesoTotalModal();
});
document.getElementById("modal-volume")?.addEventListener("input", () => {
    if (el.modalCampoQuantidade.style.display !== "none") atualizarPesoTotalModal();
    if (el.modalCampoProjetilQuantidade.style.display !== "none") atualizarVolumeTotalProjetilModal();
});
document.getElementById("modal-quantidade")?.addEventListener("input", () => {
    if (Number(el.modalQuantidade.value) < 1) el.modalQuantidade.value = 1;
    atualizarPesoTotalModal();
});

// Volume total de munição (Fase 4) — mesma fórmula de "unitário ×
// quantidade" de sempre, mas puxando a quantidade do campo aninhado
// próprio de projétil (modal-projetil-quantidade), não do campo de
// quantidade genérico (que fica escondido pra essa tag — ver
// tagTemQuantidadeGeral em dados-manual.js). Math.floor é o que faz o
// "estoque pequeno não ocupa espaço" acontecer sozinho: volumeUnitario
// baixo (ex.: 0.1) vezes poucas balas arredonda pra 0, sem precisar de
// nenhum if especial pra "abaixo de N não conta".
export function atualizarVolumeTotalProjetilModal() {
    const volumeUnitario = Math.max(0, Number(el.modalVolume.value) || 0);
    const quantidadeProjetil = Math.max(0, Number(el.modalProjetilQuantidade.value) || 0);
    el.modalProjetilVolumeTotal.textContent = `Volume total: ${Math.floor(volumeUnitario * quantidadeProjetil)}`;
}
document.getElementById("modal-projetil-quantidade")?.addEventListener("input", () => {
    if (Number(el.modalProjetilQuantidade.value) < 0) el.modalProjetilQuantidade.value = 0;
    atualizarVolumeTotalProjetilModal();
});

// Repopula o select de Qualidade conforme o Tipo de material escolhido
// (alguns materiais não têm variação de qualidade — ver MATERIAIS_CRIACAO
// em dados-manual.js — nesse caso o campo some).
export function atualizarCampoQualidadeMaterial(tipoMaterial, qualidadeAtual) {
    const qualidades = qualidadesDoMaterial(tipoMaterial);
    el.modalCampoMaterialQualidade.style.display = qualidades ? "flex" : "none";
    if (!qualidades) { el.modalMaterialQualidade.innerHTML = ""; return; }
    el.modalMaterialQualidade.innerHTML = "";
    qualidades.forEach(q => {
        const opt = document.createElement("option");
        opt.value = q;
        opt.innerText = q;
        el.modalMaterialQualidade.appendChild(opt);
    });
    el.modalMaterialQualidade.value = qualidades.includes(qualidadeAtual) ? qualidadeAtual : qualidades[0];
}

document.getElementById("modal-material-tipo")?.addEventListener("change", (e) => {
    atualizarCampoQualidadeMaterial(e.target.value, null);
});

// Trocar a perícia vinculada de uma arma (ex: de "CQC" pra "Armas de
// Fogo de Pequeno Porte") pode ligar/desligar a exigência de Classe de
// Proteção, Calibre e o bloco de Arma de Fogo sem precisar trocar a tag
// — reavalia os três na hora.
document.getElementById("modal-pericia-uso")?.addEventListener("change", (e) => {
    atualizarVisibilidadeClasseProtecao(null);
    atualizarVisibilidadeCalibre(null);
    atualizarVisibilidadeArmaFogo(null);
    // Tipo de dano extra só aparece pra arma branca (ver atualizarCamposPorTag).
    const ehArmaBrancaAgora = ehArma(el.modalTag.value) && !ehArmaDeFogo(e.target.value);
    el.modalCampoTipoDanoExtra.style.display = ehArmaBrancaAgora ? "flex" : "none";
    if (!ehArmaBrancaAgora) el.modalArmaTipoDanoExtra.value = "";
    // "Dilacera em golpe normal" segue a mesma regra (só arma branca) —
    // ver atualizarCamposPorTag.
    if (el.modalCampoDilaceraGolpeNormal) {
        el.modalCampoDilaceraGolpeNormal.style.display = ehArmaBrancaAgora ? "flex" : "none";
        if (!ehArmaBrancaAgora) el.modalArmaDilaceraGolpeNormal.checked = false;
    }
});
