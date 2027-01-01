// CHUVA DE NEON — salvar-item-inventario (recortado do antigo abas/inventario.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { el, toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { fecharModal, lerCompartimentosDoModal } from "./janela-base.js?v=20270101-concentracao1";
import { caminhoBase } from "../ficha/sincronizacao.js?v=20270101-concentracao1";
import { gerarIdLocal, lerConfigArmaDoModal } from "./janela-salvar.js?v=20270101-concentracao1";
import { lerConfigImplanteDoModal, lerConfigQuimicoDoModal, lerPericiaUsoDoModal, lerPesoVolumeEQuantidadeDoModal, lerSaldoDoItemDoModal } from "./janela-quimico-implante.js?v=20270101-concentracao1";
import { lerReducaoDanoDoModal, lerCamposImproviso } from "./janela-item-campos.js?v=20270101-concentracao1";
import { lerEfeitosMedicosDoModal, lerModificadoresDoModal } from "./janela-modificadores.js?v=20270101-concentracao1";
import { ref, update } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { carregadorEstaAnexado, acessorioEstaAnexado, ehContainer, itemDescendeDe, itemCabeNoContainer, rotuloSubtipoPorte, itemPodeSerLevadoSolto, maosDisponiveis, itemPodeEquiparContainer, subtipoPorteExclusivo } from "./regras-inventario.js?v=20270101-concentracao1";
import { ehCarregador, ehAcessorioArma, ehArmaOuExplosivo, ehProdutoQuimico, itemOcupaMao, qualidadesDoMaterial, tagExigeCapacidadeCarregador, tagExigeClasseProtecao, tagExigeLocalProtegido, tagExigePericiaUso, tagExigeQuantidadeProjetil, tagPermiteLimiteRolagemPorNivel, tagPodeReduzirDano, tagTemNivel, tagUsaCalibreEspecifico } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { salvarItemNoBanco } from "../dados/itens-globais.js?v=20270101-concentracao1";


export async function salvarItemDoModal(id) {
    const nome = el.modalNome.value.trim();
    const tag = el.modalTag.value;
    if (!nome) { toast("Dê um nome ao item.", "erro"); return; }
    if (!tag) { toast("Toda item precisa de uma tag do sistema.", "erro"); return; }

    const exigePericia = tagExigePericiaUso(tag);
    const periciaUso = lerPericiaUsoDoModal(tag);
    const { ehSaldo, saldoValor, saldoNotas, saldoMoedas } = lerSaldoDoItemDoModal(tag);
    const { peso, pesoUnitario, volume, volumeUnitario, quantidade } = lerPesoVolumeEQuantidadeDoModal(tag);
    if (exigePericia && !periciaUso) { toast("Escolha a perícia vinculada a este item.", "erro"); return; }

    const exigeClasseProtecao = tagExigeClasseProtecao(tag, periciaUso);
    const classeProtecao = exigeClasseProtecao ? el.modalClasseProtecao.value : null;
    if (exigeClasseProtecao && !classeProtecao) { toast("Escolha a classe de proteção deste item.", "erro"); return; }

    const exigeCalibre = tagUsaCalibreEspecifico(tag, periciaUso);
    const calibre = exigeCalibre ? el.modalCalibre.value : null;
    if (exigeCalibre && !calibre) { toast("Escolha o calibre deste item.", "erro"); return; }

    const exigeLocalProtegido = tagExigeLocalProtegido(tag);
    const localProtegido = exigeLocalProtegido ? el.modalLocalProtegido.value : null;
    if (exigeLocalProtegido && !localProtegido) { toast("Escolha o que este item protege.", "erro"); return; }

    if (tag === "biomecanica" && !el.modalImplanteSubtipo.value) { toast("Escolha o subtipo do implante.", "erro"); return; }

    const tamanho = el.modalTamanho.value || null;

    // Mãos necessárias (ver item.maosNecessarias, seção 2.2 do
    // projeto-slots-porte.txt) — só grava número diferente de 1 quando o
    // campo está visível (item potencialmente equipável/segurável);
    // senão fica no default 1 (irrelevante pra item que nunca é
    // equipado/segurado solto).
    const maosNecessarias = (el.modalCampoMaosNecessarias.style.display !== "none")
        ? (Number(el.modalMaosNecessarias.value) === 2 ? 2 : 1)
        : 1;

    // Recipiente (mochila, bolsa...) — tipo de porte (obrigatório, ver
    // SUBTIPOS_PORTE em dados-manual.js) e compartimentos (obrigatório
    // pelo menos 1, cada um com sua própria capacidade/tamanho — ver
    // editor dinâmico), só gravados quando a tag é "recipiente" (ver
    // ehContainer em dados-manual.js).
    const subtipoPorte = ehContainer(tag) ? (el.modalSubtipoPorte.value || null) : null;
    if (ehContainer(tag) && !subtipoPorte) { toast("Escolha o tipo de porte deste recipiente.", "erro"); return; }
    let compartimentos = null;
    if (ehContainer(tag)) {
        compartimentos = lerCompartimentosDoModal();
        if (!compartimentos) return; // toast de erro já disparado dentro da função
    }

    // "Guardar dentro de" (item-recipiente) — só existe pra item de
    // ficha (não pro Banco Global). Revalida contra ciclo aqui também
    // (defesa extra: o select já vem filtrado por popularSelectGuardarDentro,
    // mas o item pode ter virado recipiente-de-si-mesmo por edição feita
    // noutra aba/dispositivo entre a abertura do modal e o salvar).
    // Guardar dentro de um recipiente SEMPRE move o item pra categoria
    // dele — não faz sentido um item estar "guardado numa mochila que
    // está em casa" e ao mesmo tempo listado como "levando consigo".
    let dentroDe = null;
    let compartimentoId = null;
    let categoriaFinal = el.modalCategoriaItem.value || "levando";
    if (el.modalCampoGuardarDentro.style.display !== "none") {
        // Valor do select agora é composto ("containerId::compartimentoId"
        // — ver popularSelectGuardarDentro/listaContainersDisponiveis,
        // passo 11 do projeto-slots-porte.txt), já que um mesmo container
        // pode ter mais de um compartimento.
        const valorSelecionado = el.modalGuardarDentro.value || "";
        const [containerIdSelecionado, compartimentoIdSelecionado] = valorSelecionado ? valorSelecionado.split("::") : [null, null];
        if (containerIdSelecionado && id && itemDescendeDe(estado.fichaAtual, containerIdSelecionado, id)) {
            toast("Não dá pra guardar um item dentro dele mesmo (ou de algo já guardado dentro dele).", "erro");
            return;
        }
        // "Cabe ou não cabe" (Fase 2/3, agora por compartimento): tamanho
        // e capacidade do compartimento escolhido, contra o volume/tamanho
        // deste item. idExcluir = id (quando editando) evita contar o
        // volume do próprio item duas vezes, caso ele já estivesse
        // guardado ali.
        if (containerIdSelecionado) {
            const resultado = itemCabeNoContainer(estado.fichaAtual, containerIdSelecionado, compartimentoIdSelecionado, volume, tamanho, id || null);
            if (!resultado.cabe) {
                const nomeContainer = estado.fichaAtual.inventario[containerIdSelecionado]?.nome || "recipiente";
                const msg = resultado.motivo === "tamanho"
                    ? `"${nomeContainer}" não aceita item desse tamanho.`
                    : resultado.motivo === "compartimento_invalido"
                        ? `O compartimento escolhido em "${nomeContainer}" não existe mais — escolha outro.`
                        : `"${nomeContainer}" não tem espaço sobrando (capacidade de volume estourada).`;
                toast(msg, "erro");
                return;
            }
        }
        dentroDe = containerIdSelecionado || null;
        compartimentoId = dentroDe ? compartimentoIdSelecionado : null;
        if (dentroDe && estado.fichaAtual.inventario[dentroDe]) {
            categoriaFinal = estado.fichaAtual.inventario[dentroDe].categoria || categoriaFinal;
        }
    }

    // Preserva o estado do item existente ANTES de mexer em
    // categoria/equipada — usado tanto pelo atalho "Já equipado" logo
    // abaixo (pra saber se o item já contava mão antes) quanto pelo
    // resto da função mais adiante (registro, ativo/desativado etc.).
    const existenteItem = (id && estado.fichaAtual.inventario && estado.fichaAtual.inventario[id]) || {};

    // "Já equipado" (atalho de criação — item nasce direto em "Levando
    // consigo" e equipado, sem precisar do fluxo casa → mover pra
    // "levando" → equipar em passos separados). Só entra em jogo se o
    // campo estava visível (item elegível — ver atualizarCampoJaEquipar)
    // e o item não está sendo guardado dentro de outra coisa (dentroDe):
    // guardado e equipado ao mesmo tempo não faz sentido.
    let equipadaFinal = existenteItem.equipada ?? false;
    if (!dentroDe && el.modalCampoJaEquipar.style.display !== "none" && el.modalJaEquipar.checked) {
        if (ehContainer(tag) && subtipoPorteExclusivo(subtipoPorte) && !itemPodeEquiparContainer(estado.fichaAtual, { tag, subtipoPorte }, id || null)) {
            toast(`Já tem outra peça de "${rotuloSubtipoPorte(subtipoPorte)}" equipada — desequipe-a primeiro.`, "erro");
            return;
        }
        const ocupaMaoEsteItem = (ehCarregador(tag) && carregadorEstaAnexado(estado.fichaAtual, id)) || (ehAcessorioArma(tag) && acessorioEstaAnexado(estado.fichaAtual, id)) ? false : itemOcupaMao(tag, subtipoPorte);
        if (ocupaMaoEsteItem) {
            // Se o item já estava equipado (edição) e já contava como mão
            // ocupada, devolve essa mão antes de checar — senão ele
            // "brigaria" contra a própria mão que já era dele.
            const jaOcupavaMao = existenteItem.equipada && existenteItem.categoria === "levando" && !existenteItem.dentroDe
                && ocupaMaoEsteItem;
            const maosLivres = maosDisponiveis(estado.fichaAtual) + (jaOcupavaMao ? (Number(existenteItem.maosNecessarias) || 1) : 0);
            if (maosLivres < maosNecessarias) {
                toast(`Sem mãos livres pra equipar (${maosLivres} livre${maosLivres === 1 ? "" : "s"} — precisa de ${maosNecessarias}).`, "erro");
                return;
            }
        }
        categoriaFinal = "levando";
        equipadaFinal = true;
    }

    // Instalar em veículo pelo modal de item (Fase 5c — ver
    // plano-acessorios-veiculo.txt, seção "FASE 5c"): mesmo efeito
    // colateral que instalarArmaEmVeiculo já aplica quando a montagem
    // acontece pelo card do veículo — uma arma montada no carro está
    // fisicamente pronta pra disparar, então força "levando"/equipada
    // aqui também. Sem isso, escolher um veículo neste dropdown sem
    // MARCAR "Já equipado" deixava o item com instaladoEmVeiculoId
    // gravado mas ainda desequipado — o botão "🎯 Disparar" no card do
    // veículo nascia desabilitado sem nenhuma pista do motivo.
    if (tag === "arma" && el.modalCampoInstalarVeiculo.style.display !== "none" && el.modalInstalarVeiculo.value) {
        categoriaFinal = "levando";
        equipadaFinal = true;
    }

    // Carregador — preserva a munição já carregada (se estiver editando um
    // carregador existente); só a capacidade máxima é editável aqui.
    let carregador = null;
    if (tagExigeCapacidadeCarregador(tag)) {
        const capacidadeMax = Number(el.modalCarregadorCapacidade.value) || 0;
        if (capacidadeMax <= 0) { toast("Informe a capacidade do carregador.", "erro"); return; }
        const existenteCarregador = (id && estado.fichaAtual.inventario && estado.fichaAtual.inventario[id] && estado.fichaAtual.inventario[id].carregador) || null;
        const municaoAtual = Math.min(existenteCarregador?.municaoAtual || 0, capacidadeMax);
        carregador = {
            capacidadeMax,
            municaoAtual,
            projeteisCarregados: existenteCarregador?.projeteisCarregados || []
        };
    }

    // Projétil — quantidade de rounds que esse item representa, editável
    // direto no modal (campo "Quantidade de projéteis"). Item novo usa o
    // que estiver no campo (padrão 1); editando um existente, começa
    // pré-preenchido com a quantidade já salva, então só muda se o
    // jogador realmente mexer no número.
    let projetil = null;
    if (tagExigeQuantidadeProjetil(tag)) {
        projetil = { quantidade: Math.max(0, Number(el.modalProjetilQuantidade.value) || 0) };
    }

    // Preserva o estado do botão ativo/desativado ao editar um item já
    // existente (senão editar peso/descrição, por exemplo, reativaria
    // sem querer um item que o jogador tinha desligado).
    const modificadoresItem = lerModificadoresDoModal();
    // Efeitos de Equipamento Médico (Fase 3-4 do plano-efeitos-
    // equipamentos-medicos.txt) — só populado quando a tag é
    // "equipamento_medico"; qualquer outra tag grava array vazio (item
    // sem efeito mecânico próprio continua salvando normalmente).
    const efeitosMedicosItem = tag === "equipamento_medico" ? lerEfeitosMedicosDoModal() : [];
    // Item NOVO com modificador estruturado nasce DESLIGADO (precisa do
    // botão "Ativar" — ver criarLiItem) — exceto droga, que não usa esse
    // botão (o efeito dela só entra ao ser consumida, ver consumirDroga;
    // `ativo` simplesmente não é lido pra itens com tag "droga").
    const registro = {
        nome,
        descricao: el.modalDescricao.value.trim(),
        modificadores: modificadoresItem,
        efeitosMedicos: efeitosMedicosItem,
        ativo: existenteItem.ativo ?? (modificadoresItem.length && tag !== "droga" ? false : true),
        // Miniatura opcional (ver configurarImagemItemGenerico) — já
        // chega aqui como data URL pequeno, redimensionado no navegador.
        imagem: estado.imagemItemModalAtual || null,
        tag,
        nivelTag: tagTemNivel(tag) ? Number(el.modalNivelTag.value) : null,
        limitarRolagemPorNivel: tagPermiteLimiteRolagemPorNivel(tag) ? !!el.modalLimitarRolagem.checked : false,
        peso,
        pesoUnitario,
        volume,
        volumeUnitario,
        tamanho,
        maosNecessarias,
        ...lerCamposImproviso(),
        subtipoPorte,
        // Vem do editor dinâmico (lerCompartimentosDoModal) quando é
        // container; senão fica null (item comum não tem compartimento).
        compartimentos,
        quantidade,
        categoria: categoriaFinal,
        // Subcategoria livre (só existe fora de "levando" — lá o campo
        // do modal fica escondido, ver atualizarCampoSubcategoriaItem em
        // ficha.js, e el.modalSubcategoriaItem.value não é usado).
        subcategoriaId: categoriaFinal !== "levando" ? (el.modalSubcategoriaItem.value || null) : null,
        dentroDe,
        compartimentoId,
        periciaUso,
        ehSaldo,
        saldoValor,
        saldoNotas,
        saldoMoedas,
        classeProtecao,
        calibre,
        reducoesDano: tagPodeReduzirDano(tag) ? lerReducaoDanoDoModal() : [],
        localProtegido,
        arma: ehArmaOuExplosivo(tag) ? lerConfigArmaDoModal(periciaUso, calibre, existenteItem.arma, tag) : null,
        quimico: (ehProdutoQuimico(tag) || (tag === "arma" && el.modalArmaCargaQuimica.checked)) ? lerConfigQuimicoDoModal() : null,
        // Implante de Biomecânica (ver plano-implantes-biomecanica.txt).
        // `instalado`/testes/rejeição/histórico nunca mudam por este
        // modal — só pela cirurgia (Fase 4-8 do plano, ainda não
        // implementada) — lerConfigImplanteDoModal preserva o que já
        // existia em existenteItem.implante.
        implante: tag === "biomecanica" ? lerConfigImplanteDoModal(existenteItem.implante) : null,
        carregador,
        projetil,
        // Equipável (checkbox independente da tag — ver atualizarCamposPorTag):
        // arma já é sempre equipável por natureza, então o checkbox some e
        // fica implicitamente false aqui (itemEhEquipavel ainda cobre arma
        // via ehArma, ver inventario.js). "equipada" preserva o estado atual
        // — ou vira true de cara se o atalho "Já equipado" foi marcado
        // acima (ver equipadaFinal, logo depois do bloco "Guardar dentro
        // de") — senão editar qualquer outro campo do item desequiparia
        // sem querer.
        equipavel: (tag !== "arma" && tag !== "explosivo") ? !!el.modalEquipavel.checked : false,
        equipada: equipadaFinal,
        // Material de criação: tipo/qualidade/quantidade em estoque —
        // ver atualizarCamposPorTag. Itens antigos que só tinham a
        // marcação implícita (feita de leve em abrirModalEscolherMateriais,
        // antes desse campo existir no modal) continuam preservados aqui
        // se o item não for tag "material" nesta edição.
        materialTipo: tag === "material" ? el.modalMaterialTipo.value : (existenteItem.materialTipo ?? null),
        materialQualidade: tag === "material" ? (qualidadesDoMaterial(el.modalMaterialTipo.value) ? el.modalMaterialQualidade.value : null) : (existenteItem.materialQualidade ?? null),
        materialQuantidade: tag === "material" ? Math.max(0, Number(el.modalMaterialQuantidade.value) || 0) : (existenteItem.materialQuantidade ?? null),
        // Chave de veículo (tag "chave" — ver plano-veiculos.txt): estava
        // faltando aqui — mesma classe de bug que materialTipo/ehSaldo já
        // tiveram antes de entrar nesta lista (campo apagado a cada
        // edição do item pelo modal, mesmo sem o jogador mexer nele).
        // Simplesmente preserva o valor já salvo; não é editável por
        // este modal (a chave nasce vinculada junto com o veículo, ver
        // salvarVeiculoDoModal).
        veiculoId: existenteItem.veiculoId ?? null,
        // Acessório-arma montado em veículo (tag "arma" — Fase 5c do
        // plano, ver plano-acessorios-veiculo.txt, seção "FASE 5c"): só
        // editável aqui quando o campo "Instalar em veículo" está
        // visível (tag === "arma" e item já existe — ver
        // atualizarCampoInstalarVeiculo); fora disso, preserva o valor
        // já salvo (mesma régua defensiva do veiculoId acima — trocar a
        // tag de um item de volta pra "arma" não deve inventar um
        // ponteiro do nada, mas também não deve apagar um que já
        // existia se a tag nem mudou).
        instaladoEmVeiculoId: tag === "arma" && el.modalCampoInstalarVeiculo.style.display !== "none"
            ? (el.modalInstalarVeiculo.value || null)
            : (existenteItem.instaladoEmVeiculoId ?? null),
        slotVeiculo: existenteItem.slotVeiculo ?? null
    };

    // Trava central de "todo item solto precisa de um lugar físico" (seção
    // 3 e 5.4 do projeto-slots-porte.txt, passo 12): um item em "levando
    // consigo" e sem estar guardado dentro de nada só pode existir se
    // estiver numa mão, vestido, ou carregado (roupa/cinto/mochila/
    // bolsa_mao equipados) — ver itemPodeSerLevadoSolto em inventario.js.
    // Roda com o `registro` já montado (não com o item antigo) porque a
    // edição pode ter mudado categoria/dentroDe/equipada/subtipoPorte
    // nesta mesma submissão.
    // Não se aplica ao protótipo de receita (estado.criarItemApenasNoBanco):
    // ele nunca chega a existir fisicamente na ficha, então "cabe na
    // mão"/"guardado em algo" não faz sentido pra ele.
    if (!estado.criarItemApenasNoBanco && !itemPodeSerLevadoSolto(estado.fichaAtual, registro)) {
        toast(`"${nome}" precisa estar numa mão, vestido/carregado, ou guardado dentro de um compartimento pra ficar em "levando consigo".`, "erro");
        return;
    }

    const idFinal = id || gerarIdLocal();
    // Fluxo "+ Criar item no Banco Global" da receita (ver
    // estado.criarItemApenasNoBanco): este item é só o protótipo/catálogo pra
    // vincular a receita — NÃO deve virar um item físico na mão do
    // personagem. Pula a gravação em estado.fichaAtual.inventario e vai direto
    // pro Banco Global.
    if (estado.criarItemApenasNoBanco) {
        estado.criarItemApenasNoBanco = false;
        const nomeJogador = estado.fichaAtual?.config?.nomeExibicao || estado.fichaAtualId;
        try {
            estado.idBancoParaRetomarReceita = await salvarItemNoBanco(registro, nomeJogador);
            toast(`Item "${nome}" salvo no Banco Global (não entrou no seu inventário).`);
        } catch (erro) {
            console.error("Falha ao salvar item no Banco Global:", erro);
            toast(`Falha ao salvar "${nome}" no Banco Global (${erro.message || "erro desconhecido"}).`, "erro");
            return; // não fecha o modal — deixa tentar de novo.
        }
        fecharModal();
        return;
    }

    if (!estado.fichaAtual.inventario) estado.fichaAtual.inventario = {};
    estado.fichaAtual.inventario[idFinal] = registro;
    await update(ref(db, `${caminhoBase()}/inventario`), estado.fichaAtual.inventario);

    // "Save & Reuse": se o checkbox estiver marcado, o mesmo item também
    // vai pro Banco Global (sem o campo "categoria", que é específico de
    // onde ele está guardado nesta ficha). Isso é feito num try/catch
    // separado do resto: se o item já foi salvo na ficha (linha acima)
    // mas o envio pro Banco falhar (ex: permissão do Firebase), o
    // jogador precisa VER o erro — antes essa falha ficava muda (uma
    // promise rejeitada sem .catch), então o item ficava salvo só na
    // ficha e nunca aparecia na Biblioteca, sem nenhum aviso.
    if (el.modalCampoSalvarBanco.style.display !== "none" && el.modalSalvarBanco.checked) {
        const nomeJogador = estado.fichaAtual?.config?.nomeExibicao || estado.fichaAtualId;
        try {
            estado.idBancoParaRetomarReceita = await salvarItemNoBanco(registro, nomeJogador);
            toast(`Item salvo na ficha e no Banco Global.`);
        } catch (erro) {
            console.error("Falha ao salvar item no Banco Global:", erro);
            toast(`Item salvo na ficha, mas FALHOU ao salvar no Banco Global (${erro.message || "erro desconhecido"}).`, "erro");
        }
    } else {
        toast("Item salvo.");
    }
    fecharModal();
}
