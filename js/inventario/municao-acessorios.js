// CHUVA DE NEON — municao-acessorios (recortado do antigo ficha.js)
import { db } from "../base/firebase-config.js?v=20270101-aparar1";
import { ref, update } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { estado } from "../base/estado.js?v=20270101-aparar1";
import { ehArma, ehAcessorioArma, ehExplosivo, MODULOS_DETONACAO, ehArmaDeFogo, rotuloCalibre, ehCalibreEscopeta } from "../dados/dados-manual.js?v=20270101-aparar1";
import { itemPodeUsar, listaCarregadoresInventario, listaProjeteisInventario, limiteAcessoriosArma } from "./regras-inventario.js?v=20270101-aparar1";
import { toast } from "../base/elementos-tela.js?v=20270101-aparar1";
import { caminhoBase } from "../ficha/sincronizacao.js?v=20270101-aparar1";


// Só armas de fogo de verdade (não golpe desarmado nem arma branca) tem
// carregador — precisam de um carregador anexado com munição pra disparar.
export function ehArmaComCarregador(it) {
    return ehArma(it.tag) && ehArmaDeFogo(it.periciaUso) && !(it.arma && it.arma.desarmado);
}

// Se a arma usa carregador (magazine) removível ou dispara direto do
// estoque de munição no inventário (ex.: revólver, escopeta 12 gauge) —
// escolha explícita feita no modal (checkbox "Usa carregador?"), não mais
// automática só por calibre. Itens salvos antes dessa opção existir não
// têm `usaCarregador` gravado, então caem no fallback de sempre: só
// escopeta (12 gauge) não usava carregador.
export function armaUsaCarregador(it) {
    if (!it || !it.arma) return true;
    if (typeof it.arma.usaCarregador === "boolean") return it.arma.usaCarregador;
    return !ehCalibreEscopeta(it.calibre);
}

// Desconta 1 projétil do carregador (usado a cada disparo bem-sucedido de
// "Usar"). Some primeiro do grupo de projéteis carregados que ainda tiver
// saldo, só pra manter a lista de "o que tá dentro" (tooltip) coerente —
// o valor que manda mesmo é municaoAtual.
function descontarUmProjetil(carregadorCfg) {
    const lista = (carregadorCfg.projeteisCarregados || []).map(p => ({ ...p }));
    for (const grupo of lista) {
        if (grupo.quantidade > 0) { grupo.quantidade -= 1; break; }
    }
    return {
        ...carregadorCfg,
        municaoAtual: Math.max(0, (Number(carregadorCfg.municaoAtual) || 0) - 1),
        projeteisCarregados: lista.filter(g => g.quantidade > 0)
    };
}

// Desconta 1 projétil direto do estoque no inventário (sem carregador) —
// usado por armas marcadas como "não usa carregador" (revólver, escopeta
// 12 gauge...) e pra carregar a câmara de armas com Capacidade +1. Pega
// o primeiro item de projétil compatível com o calibre (ex.: buckshot ou
// slug pra 12 gauge) que estiver em "Levando consigo"; apaga o item se a
// quantidade zerar.
async function descontarProjetilDiretoDoEstoque(calibreArma) {
    const candidatos = listaProjeteisInventario(estado.fichaAtual, calibreArma)
        .filter(p => p.categoria === "levando" && (Number(p.projetil?.quantidade) || 0) > 0);
    if (!candidatos.length) return false;

    const proj = candidatos[0];
    const restante = (Number(proj.projetil.quantidade) || 0) - 1;
    if (restante > 0) {
        const atualizado = { ...proj.projetil, quantidade: restante };
        // volume precisa acompanhar a quantidade que sobrou (mesma fórmula
        // de sempre — Math.floor(volumeUnitario × quantidade), ver Fase 4);
        // senão o item fica com o volume "congelado" no valor de antes do
        // disparo, superestimando o quanto ele ocupa (ex.: num recipiente).
        const volumeAtualizado = Math.floor((Number(proj.volumeUnitario) || 0) * restante);
        estado.fichaAtual.inventario[proj.id] = { ...estado.fichaAtual.inventario[proj.id], projetil: atualizado, volume: volumeAtualizado };
        await update(ref(db, `${caminhoBase()}/inventario/${proj.id}`), { projetil: atualizado, volume: volumeAtualizado });
    } else {
        // update() só apaga uma chave se ela vier explicitamente como null
        // no payload (mesmo motivo documentado em carregarCarregador).
        delete estado.fichaAtual.inventario[proj.id];
        await update(ref(db, `${caminhoBase()}/inventario`), { [proj.id]: null });
    }
    return true;
}

// Antes de disparar: exige carregador anexado e com munição — exceto pra
// arma marcada como "não usa carregador" (revólver, escopeta 12 gauge...),
// que dispara direto do estoque de projéteis no inventário. Se a arma tem
// Capacidade +1 (bala na agulha) e o carregador anexado está vazio, ainda
// dispara consumindo o round que estava só na câmara antes de bloquear.
export async function consumirMunicaoSeArmaDeFogo(it) {
    if (!ehArmaComCarregador(it)) return true;

    if (!armaUsaCarregador(it)) {
        // Antes disparava direto do estoque solto no inventário, sem
        // limite de "quanto cabe na arma" — um revólver de tambor 6
        // disparava o 10º projétil do bolso igual ao 1º. Agora a munição
        // mora dentro da própria arma (arma.carregadorInterno, preenchido
        // via "Recarregar" — ver recarregarArmaSemCarregador), do mesmo
        // jeito que um carregador removível: dispara consome daqui, não
        // mais do inventário solto.
        const cfg = it.arma && it.arma.carregadorInterno;
        const municaoAtual = Number(cfg?.municaoAtual) || 0;
        if (municaoAtual <= 0) {
            toast(`${it.nome} está sem munição carregada. Use "Recarregar" pra encher o tambor/câmara com ${rotuloCalibre(it.calibre) || "munição compatível"} do inventário.`, "erro");
            return false;
        }
        const cfgAtualizado = descontarUmProjetil(cfg);
        const armaAtualizada = { ...it, arma: { ...it.arma, carregadorInterno: cfgAtualizado } };
        estado.fichaAtual.inventario[it.id] = armaAtualizada;
        await update(ref(db, `${caminhoBase()}/inventario/${it.id}/arma/carregadorInterno`), cfgAtualizado);
        return true;
    }

    const carregadorId = it.arma && it.arma.carregadorId;
    const carregador = carregadorId ? estado.fichaAtual.inventario?.[carregadorId] : null;
    const municaoCarregador = (carregador && carregador.carregador) ? (Number(carregador.carregador.municaoAtual) || 0) : 0;
    const temCamaraExtra = !!(it.arma && it.arma.temCamaraExtra);
    const camaraCarregada = temCamaraExtra && !!(it.arma && it.arma.camaraCarregada);

    if (municaoCarregador > 0) {
        const carregadorAtualizado = descontarUmProjetil(carregador.carregador);
        estado.fichaAtual.inventario[carregadorId] = { ...carregador, carregador: carregadorAtualizado };
        await update(ref(db, `${caminhoBase()}/inventario/${carregadorId}/carregador`), carregadorAtualizado);
        return true;
    }

    if (camaraCarregada) {
        // Carregador vazio (ou nem anexado), mas ainda tem a bala que
        // tava só na agulha — dispara ela e esvazia a câmara. Persiste
        // no próprio item da arma (não no carregador), então sobrevive
        // à troca de carregador (ver recarregarArma/retirarCarregadorArma).
        const armaAtualizada = { ...it, arma: { ...it.arma, camaraCarregada: false } };
        estado.fichaAtual.inventario[it.id] = armaAtualizada;
        await update(ref(db, `${caminhoBase()}/inventario/${it.id}/arma`), armaAtualizada.arma);
        toast("Disparou a bala que estava na agulha — câmara vazia agora.");
        return true;
    }

    if (!carregadorId || !carregador || !carregador.carregador) {
        toast("Esta arma está sem carregador anexado. Anexe um carregador (editando a arma) antes de atirar.", "erro");
        return false;
    }
    toast(`Carregador vazio. Use "Recarregar" pra trocar por um carregador com munição${temCamaraExtra ? ", ou carregue a câmara" : ""}.`, "erro");
    return false;
}

// ---------------------------------------------------------------------
// "Carregar" um carregador: pega projéteis do mesmo calibre que estiverem
// no inventário (categoria "levando") e enche o carregador até a
// capacidade máxima, descontando (ou apagando) os itens "projétil" que
// forem usados. Uma vez dentro do carregador, o projétil some da lista
// principal do inventário — só aparece na dica (hover) do carregador.
// ---------------------------------------------------------------------
export async function carregarCarregador(carregadorId, carregadorItem) {
    if (!itemPodeUsar(carregadorItem)) { toast("O carregador precisa estar em \"Levando consigo\".", "erro"); return; }
    const cfg = carregadorItem.carregador;
    if (!cfg) return;
    let espacoLivre = Math.max(0, (cfg.capacidadeMax || 0) - (cfg.municaoAtual || 0));
    if (espacoLivre <= 0) { toast("Este carregador já está cheio.", "erro"); return; }

    const candidatos = listaProjeteisInventario(estado.fichaAtual, carregadorItem.calibre)
        .filter(p => p.categoria === "levando");
    if (!candidatos.length) { toast("Não há projéteis desse calibre no inventário.", "erro"); return; }

    const projeteisCarregados = (cfg.projeteisCarregados || []).map(p => ({ ...p }));
    const inventarioAtualizado = { ...estado.fichaAtual.inventario };
    let carregouAlgo = false;

    for (const proj of candidatos) {
        if (espacoLivre <= 0) break;
        const disponivel = Number(proj.projetil?.quantidade) || 0;
        if (disponivel <= 0) continue;
        const movido = Math.min(disponivel, espacoLivre);
        espacoLivre -= movido;
        carregouAlgo = true;

        const restante = disponivel - movido;
        if (restante > 0) {
            // volume precisa acompanhar a quantidade que sobrou no estoque
            // (mesma fórmula de Math.floor(volumeUnitario × quantidade) da
            // Fase 4) — senão o item fica mostrando o volume de antes de
            // carregar o carregador, superestimando o espaço ocupado.
            const volumeAtualizado = Math.floor((Number(proj.volumeUnitario) || 0) * restante);
            inventarioAtualizado[proj.id] = { ...proj, projetil: { ...proj.projetil, quantidade: restante }, volume: volumeAtualizado };
        } else {
            // update() só apaga uma chave se ela vier explicitamente como
            // null no payload — remover a chave do objeto local (delete)
            // não é suficiente, porque update() simplesmente ignora
            // qualquer chave ausente e deixa o valor antigo intacto no
            // Firebase (e o listener em tempo real trazia o item de volta
            // com a quantidade não descontada).
            inventarioAtualizado[proj.id] = null;
        }

        const grupoExistente = projeteisCarregados.find(g => g.nome === proj.nome);
        if (grupoExistente) grupoExistente.quantidade += movido;
        else projeteisCarregados.push({ nome: proj.nome, quantidade: movido });
    }

    if (!carregouAlgo) { toast("Não havia projéteis disponíveis pra carregar.", "erro"); return; }

    const capacidadeMax = cfg.capacidadeMax || 0;
    const carregadorAtualizado = {
        ...cfg,
        municaoAtual: capacidadeMax - espacoLivre,
        projeteisCarregados
    };
    inventarioAtualizado[carregadorId] = { ...carregadorItem, carregador: carregadorAtualizado };

    // O payload que vai pro Firebase mantém os `null` (é o que apaga a
    // chave de fato); o estado local só deve refletir itens que ainda
    // existem, senão qualquer código que iterar o inventário local ia
    // encontrar um item `null` no meio da lista.
    const inventarioLocal = {};
    for (const [itId, itVal] of Object.entries(inventarioAtualizado)) {
        if (itVal !== null) inventarioLocal[itId] = itVal;
    }
    estado.fichaAtual.inventario = inventarioLocal;
    await update(ref(db, `${caminhoBase()}/inventario`), inventarioAtualizado);
    toast(`${carregadorItem.nome} carregado (${carregadorAtualizado.municaoAtual}/${capacidadeMax}).`);
}

// ---------------------------------------------------------------------
// "Recarregar" uma arma SEM carregador removível (revólver, escopeta
// 12 gauge...): pega projéteis do mesmo calibre que estiverem soltos no
// inventário (categoria "levando") e enche o carregadorInterno da própria
// arma até a capacidade máxima (arma.capacidade) — mesma lógica de
// carregarCarregador, só que o "recipiente" é a arma em vez de um item
// separado. Ex.: revólver de tambor 6, 10 projéteis soltos no bolso →
// recarregar move 6 pra dentro da arma, sobram 4 soltos no inventário.
// ---------------------------------------------------------------------
async function recarregarArmaSemCarregador(armaId, armaItem) {
    if (!itemPodeUsar(armaItem)) { toast("A arma precisa estar em \"Levando consigo\".", "erro"); return; }
    const cfg = armaItem.arma && armaItem.arma.carregadorInterno;
    if (!cfg) {
        toast(`${armaItem.nome} ainda não tem uma Capacidade definida — edite a arma e preencha o campo "Capacidade" (ex: 6 pra um revólver) antes de recarregar.`, "erro");
        return;
    }
    let espacoLivre = Math.max(0, (cfg.capacidadeMax || 0) - (cfg.municaoAtual || 0));
    if (espacoLivre <= 0) { toast(`${armaItem.nome} já está com o tambor/câmara cheio.`, "erro"); return; }

    const candidatos = listaProjeteisInventario(estado.fichaAtual, armaItem.calibre)
        .filter(p => p.categoria === "levando");
    if (!candidatos.length) { toast("Não há projéteis desse calibre soltos no inventário.", "erro"); return; }

    const projeteisCarregados = (cfg.projeteisCarregados || []).map(p => ({ ...p }));
    const inventarioAtualizado = { ...estado.fichaAtual.inventario };
    let carregouAlgo = false;

    for (const proj of candidatos) {
        if (espacoLivre <= 0) break;
        const disponivel = Number(proj.projetil?.quantidade) || 0;
        if (disponivel <= 0) continue;
        const movido = Math.min(disponivel, espacoLivre);
        espacoLivre -= movido;
        carregouAlgo = true;

        const restante = disponivel - movido;
        if (restante > 0) {
            const volumeAtualizado = Math.floor((Number(proj.volumeUnitario) || 0) * restante);
            inventarioAtualizado[proj.id] = { ...proj, projetil: { ...proj.projetil, quantidade: restante }, volume: volumeAtualizado };
        } else {
            inventarioAtualizado[proj.id] = null;
        }

        const grupoExistente = projeteisCarregados.find(g => g.nome === proj.nome);
        if (grupoExistente) grupoExistente.quantidade += movido;
        else projeteisCarregados.push({ nome: proj.nome, quantidade: movido });
    }

    if (!carregouAlgo) { toast("Não havia projéteis disponíveis pra carregar.", "erro"); return; }

    const capacidadeMax = cfg.capacidadeMax || 0;
    const cfgAtualizado = {
        ...cfg,
        municaoAtual: capacidadeMax - espacoLivre,
        projeteisCarregados
    };
    inventarioAtualizado[armaId] = { ...armaItem, arma: { ...armaItem.arma, carregadorInterno: cfgAtualizado } };

    const inventarioLocal = {};
    for (const [itId, itVal] of Object.entries(inventarioAtualizado)) {
        if (itVal !== null) inventarioLocal[itId] = itVal;
    }
    estado.fichaAtual.inventario = inventarioLocal;
    await update(ref(db, `${caminhoBase()}/inventario`), inventarioAtualizado);
    toast(`${armaItem.nome} recarregada (${cfgAtualizado.municaoAtual}/${capacidadeMax}).`);
}

// ---------------------------------------------------------------------
// "Recarregar" uma arma: troca o carregador anexado por outro carregador
// do mesmo calibre, no inventário, que tenha mais munição do que o atual.
// Escolhe o de maior munição entre os candidatos. Pra arma sem carregador
// removível, delega pra recarregarArmaSemCarregador (mesmo botão "Recarregar"
// na UI, comportamento certo pra cada tipo de arma).
// ---------------------------------------------------------------------
export async function recarregarArma(armaId, armaItem) {
    if (!itemPodeUsar(armaItem)) { toast("A arma precisa estar em \"Levando consigo\".", "erro"); return; }
    if (!armaUsaCarregador(armaItem)) {
        return recarregarArmaSemCarregador(armaId, armaItem);
    }
    const calibre = armaItem.calibre;
    const carregadorAtualId = armaItem.arma && armaItem.arma.carregadorId;
    const municaoAtualAnexada = (carregadorAtualId && estado.fichaAtual.inventario?.[carregadorAtualId]?.carregador?.municaoAtual) || 0;

    const candidatos = listaCarregadoresInventario(estado.fichaAtual, calibre)
        .filter(c => c.categoria === "levando" && c.id !== carregadorAtualId)
        .filter(c => (Number(c.carregador?.municaoAtual) || 0) > municaoAtualAnexada)
        .sort((a, b) => (b.carregador?.municaoAtual || 0) - (a.carregador?.municaoAtual || 0));

    if (!candidatos.length) {
        // Diz o motivo real: a mensagem genérica escondia carregador
        // vazio, guardado ou fora de "Levando consigo".
        const outros = listaCarregadoresInventario(estado.fichaAtual, calibre).filter(c => c.id !== carregadorAtualId);
        const disponiveis = outros.filter(c => c.categoria === "levando");
        let motivo = "Não achei outro carregador desse calibre fora de recipientes.";
        if (outros.length && !disponiveis.length) {
            motivo = `${outros[0].nome} precisa estar em "Levando consigo".`;
        } else if (disponiveis.length) {
            const melhor = Math.max(...disponiveis.map(c => Number(c.carregador?.municaoAtual) || 0));
            motivo = melhor <= 0
                ? "O carregador desse calibre está vazio. Carregue os projéteis nele primeiro."
                : `A arma já tem um carregador com ${municaoAtualAnexada} munições; o outro tem ${melhor}.`;
        }
        toast(motivo, "erro");
        return;
    }

    const novoCarregador = candidatos[0];
    const armaAtualizada = { ...armaItem, arma: { ...armaItem.arma, carregadorId: novoCarregador.id } };
    estado.fichaAtual.inventario[armaId] = armaAtualizada;
    await update(ref(db, `${caminhoBase()}/inventario/${armaId}/arma`), armaAtualizada.arma);
    toast(`${armaItem.nome} recarregada com ${novoCarregador.nome} (${novoCarregador.carregador.municaoAtual}/${novoCarregador.carregador.capacidadeMax}).`);
}

// ---------------------------------------------------------------------
// "Retirar carregador" de uma arma: apenas desanexa o carregador atual
// (arma.carregadorId volta pra null) sem trocar por outro. O carregador
// em si nunca deixou de existir no inventário — ele só ficava escondido
// da lista principal enquanto estava anexado (ver carregadorEstaAnexado
// em inventario.js); ao desanexar, ele volta a aparecer normalmente,
// já com a munição que tinha dentro dele.
// ---------------------------------------------------------------------
export async function retirarCarregadorArma(armaId, armaItem) {
    if (!itemPodeUsar(armaItem)) { toast("A arma precisa estar em \"Levando consigo\".", "erro"); return; }
    if (!armaUsaCarregador(armaItem)) {
        toast("Esta arma não usa carregador — ela dispara direto do estoque de munição.", "erro");
        return;
    }
    const carregadorId = armaItem.arma && armaItem.arma.carregadorId;
    const carregador = carregadorId ? estado.fichaAtual.inventario?.[carregadorId] : null;
    if (!carregadorId || !carregador) {
        toast("Esta arma já está sem carregador anexado.", "erro");
        return;
    }

    const armaAtualizada = { ...armaItem, arma: { ...armaItem.arma, carregadorId: null } };
    estado.fichaAtual.inventario[armaId] = armaAtualizada;
    await update(ref(db, `${caminhoBase()}/inventario/${armaId}/arma`), armaAtualizada.arma);

    const municao = carregador.carregador?.municaoAtual ?? 0;
    const capacidade = carregador.carregador?.capacidadeMax ?? 0;
    toast(`${carregador.nome} retirado de ${armaItem.nome} e devolvido ao inventário (${municao}/${capacidade}).`);
}

// ---------------------------------------------------------------------
// Acessórios de arma (manual pg. 75) — anexar/desanexar um item com tag
// "acessorio_arma" numa arma (arma.arma.acessoriosIds, array de ids —
// suporta vários acessórios ao mesmo tempo, ao contrário do carregador
// que é um só). De propósito SEM nenhum acessório hardcoded: o efeito
// mecânico de cada um é só o editor genérico de "Modificadores
// automáticos" que todo item já tem (montarListaModificadores/
// lerModificadoresDoModal, mais abaixo) — criar "Mira Holográfica",
// "Silenciador", "Empunhadura Vertical" etc. é só criar um item comum
// com essa tag e montar os modificadores que fizerem sentido pra ele,
// sem precisar de código novo por acessório (ver listaAlvosModificador
// em regras.js pra quais alvos já existem). O efeito só entra na conta
// de verdade enquanto o acessório estiver anexado E a arma equipada em
// mãos (ver o filtro em coletarModificadores, regras.js).
//
// Igual recarregarArma/retirarCarregadorArma acima, anexar/desanexar
// não passa por aprovação do Mestre (ação de baixo risco, sem gasto de
// recurso — mesmo padrão do carregador).
// ---------------------------------------------------------------------
export async function anexarAcessorioArma(armaId, armaItem, acessorioId) {
    if (!itemPodeUsar(armaItem)) { toast("A arma precisa estar em \"Levando consigo\".", "erro"); return; }
    const acessorio = estado.fichaAtual.inventario?.[acessorioId];
    if (!acessorio || !ehAcessorioArma(acessorio.tag)) { toast("Item inválido pra anexar como acessório.", "erro"); return; }
    const idsAtuais = (armaItem.arma && armaItem.arma.acessoriosIds) || [];
    if (idsAtuais.includes(acessorioId)) return;
    const limite = limiteAcessoriosArma(armaItem);
    if (idsAtuais.length >= limite) {
        toast(`"${armaItem.nome}" já está no limite de modificações/acessórios (${limite} = nível da arma +1).`, "erro");
        return;
    }
    const armaAtualizada = { ...armaItem, arma: { ...armaItem.arma, acessoriosIds: [...idsAtuais, acessorioId] } };
    estado.fichaAtual.inventario[armaId] = armaAtualizada;
    await update(ref(db, `${caminhoBase()}/inventario/${armaId}/arma`), armaAtualizada.arma);
    toast(`${acessorio.nome} anexado em ${armaItem.nome}.`);
}

export async function desanexarAcessorioArma(armaId, armaItem, acessorioId) {
    const idsAtuais = (armaItem.arma && armaItem.arma.acessoriosIds) || [];
    if (!idsAtuais.includes(acessorioId)) return;
    const armaAtualizada = { ...armaItem, arma: { ...armaItem.arma, acessoriosIds: idsAtuais.filter(x => x !== acessorioId) } };
    estado.fichaAtual.inventario[armaId] = armaAtualizada;
    await update(ref(db, `${caminhoBase()}/inventario/${armaId}/arma`), armaAtualizada.arma);
    const acessorio = estado.fichaAtual.inventario?.[acessorioId];
    toast(`${acessorio ? acessorio.nome : "Acessório"} desanexado de ${armaItem.nome}.`);
}

// ---------------------------------------------------------------------
// Módulo de detonação acoplado ao explosivo (manual pg. 80: "são acoplados
// ao item explosivo ... Não é necessário nenhum teste para juntar os
// itens"). Mesmo padrão dos acessórios de arma acima: o módulo é um item
// com tag "modulo_detonacao" e o explosivo guarda só o id dele em
// arma.moduloItemId. Enquanto estiver acoplado, o módulo some da lista do
// inventário (ver moduloEstaAcoplado); desacoplar devolve ele solto.
// Sem aprovação do Mestre e sem teste (regra do manual). Um módulo por
// explosivo. Ao ARMAR o explosivo, o módulo vai junto (é consumido com
// ele — ver abrirModalArmarExplosivo).
// ---------------------------------------------------------------------
function normalizarNomeModulo(txt) {
    return String(txt || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

export function moduloEstaAcoplado(fichaAtual, moduloId) {
    if (!moduloId) return false;
    return Object.values(fichaAtual.inventario || {})
        .some(it => ehExplosivo(it.tag) && it.arma && it.arma.moduloItemId === moduloId);
}

// Módulos soltos no inventário (ainda não acoplados em nenhum explosivo).
export function listaModulosInventario(fichaAtual) {
    return Object.entries(fichaAtual.inventario || {})
        .filter(([id, it]) => it.tag === "modulo_detonacao" && !it.dentroDe && !moduloEstaAcoplado(fichaAtual, id))
        .map(([id, it]) => ({ id, ...it }));
}

// Módulo acoplado num explosivo específico ({ id, item }) ou null.
// Ignora id órfão (item apagado depois de acoplado).
export function moduloAcopladoDe(fichaAtual, explosivoItem) {
    const id = explosivoItem && explosivoItem.arma && explosivoItem.arma.moduloItemId;
    if (!id) return null;
    const item = fichaAtual.inventario?.[id];
    return item ? { id, item } : null;
}

// Módulo que vale na hora de armar: primeiro o item acoplado; se não
// houver, cai no campo antigo "Módulo de detonação" da edição do item.
// Se o item acoplado não bater com nenhum módulo do manual pelo nome, usa
// a descrição do próprio item como efeito.
export function moduloEfetivoDoExplosivo(fichaAtual, explosivoItem) {
    const acoplado = moduloAcopladoDe(fichaAtual, explosivoItem);
    if (acoplado) {
        const nomeNorm = normalizarNomeModulo(acoplado.item.nome);
        const doManual = MODULOS_DETONACAO.find(m => normalizarNomeModulo(m.nome) === nomeNorm);
        return {
            nome: acoplado.item.nome,
            efeito: doManual ? doManual.efeito : (acoplado.item.descricao || "")
        };
    }
    const nomeLegado = explosivoItem && explosivoItem.arma && explosivoItem.arma.moduloDetonacao;
    return MODULOS_DETONACAO.find(m => m.nome === nomeLegado) || null;
}

export async function acoplarModuloExplosivo(explosivoId, explosivoItem, moduloId) {
    if (!ehExplosivo(explosivoItem.tag)) { toast("Só dá pra acoplar módulo em explosivo.", "erro"); return; }
    if (explosivoItem.categoria !== "levando") { toast("O explosivo precisa estar em \"Levando consigo\".", "erro"); return; }
    const modulo = estado.fichaAtual.inventario?.[moduloId];
    if (!modulo || modulo.tag !== "modulo_detonacao") { toast("Item inválido pra acoplar como módulo.", "erro"); return; }
    if (moduloEstaAcoplado(estado.fichaAtual, moduloId)) { toast("Este módulo já está acoplado em outro explosivo.", "erro"); return; }
    if (moduloAcopladoDe(estado.fichaAtual, explosivoItem)) {
        toast(`"${explosivoItem.nome}" já tem um módulo acoplado — desacople antes de trocar.`, "erro");
        return;
    }
    const armaAtualizada = { ...(explosivoItem.arma || {}), moduloItemId: moduloId };
    estado.fichaAtual.inventario[explosivoId] = { ...explosivoItem, arma: armaAtualizada };
    await update(ref(db, `${caminhoBase()}/inventario/${explosivoId}/arma`), armaAtualizada);
    toast(`${modulo.nome} acoplado em ${explosivoItem.nome}.`);
}

export async function desacoplarModuloExplosivo(explosivoId, explosivoItem) {
    const acoplado = moduloAcopladoDe(estado.fichaAtual, explosivoItem);
    const armaAtualizada = { ...(explosivoItem.arma || {}), moduloItemId: null };
    estado.fichaAtual.inventario[explosivoId] = { ...explosivoItem, arma: armaAtualizada };
    await update(ref(db, `${caminhoBase()}/inventario/${explosivoId}/arma`), armaAtualizada);
    toast(`${acoplado ? acoplado.item.nome : "Módulo"} desacoplado de ${explosivoItem.nome} e devolvido ao inventário.`);
}

// ---------------------------------------------------------------------
// "Colocar bala na agulha": carrega 1 projétil direto na câmara de uma
// arma com Capacidade +1, gastando 1 unidade do estoque de munição
// compatível em "Levando consigo" (mesma fonte que descontarProjetilDireto-
// DoEstoque usa pra disparar sem carregador). Fica marcado em arma.
// camaraCarregada — persiste trocando de carregador (ver recarregarArma/
// retirarCarregadorArma, que só mexem em carregadorId) e só é gasto
// quando o carregador anexado esvaziar (ver consumirMunicaoSeArmaDeFogo).
// ---------------------------------------------------------------------
export async function carregarCamaraArma(armaId, armaItem) {
    if (!itemPodeUsar(armaItem)) { toast("A arma precisa estar em \"Levando consigo\".", "erro"); return; }
    if (!armaItem.arma || !armaItem.arma.temCamaraExtra) {
        toast("Esta arma não tem Capacidade +1 (bala na agulha).", "erro");
        return;
    }
    if (armaItem.arma.camaraCarregada) {
        toast("A câmara já está carregada.", "erro");
        return;
    }
    const descontou = await descontarProjetilDiretoDoEstoque(armaItem.calibre);
    if (!descontou) {
        toast(`Sem munição ${rotuloCalibre(armaItem.calibre) || "compatível"} em "Levando consigo" pra carregar a câmara.`, "erro");
        return;
    }
    const armaAtualizada = { ...armaItem, arma: { ...armaItem.arma, camaraCarregada: true } };
    estado.fichaAtual.inventario[armaId] = armaAtualizada;
    await update(ref(db, `${caminhoBase()}/inventario/${armaId}/arma`), armaAtualizada.arma);
    toast(`${armaItem.nome}: bala colocada na agulha.`);
}
