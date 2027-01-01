// CHUVA DE NEON — transferir-item (recortado do antigo mestre.js)
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, set, get, push, remove, onValue } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { caminhoMesa } from "../base/mesa.js?v=20270101-concentracao1";
import { resolverEntradaLevandoConsigo } from "../inventario/regras-inventario.js?v=20270101-concentracao1";


// ---------------------------------------------------------------------
// Transferência de item entre inventários (usada pela aprovação do Mestre
// em "dar_item" e, quando o Mestre liga "mover itens sem aprovação" na
// mesa dele, direto pelo jogador — ver configurarDarItem em
// abas/inventario.js). Devolve { ok: true } ou { ok: false, motivo }.
// ---------------------------------------------------------------------
export async function transferirItemEntreFichas(fichaOrigemId, itemId, fichaDestinoId) {
    const snapItem = await get(ref(db, caminhoMesa(`fichas/${fichaOrigemId}/inventario/${itemId}`)));
    if (!snapItem.exists()) return { ok: false, motivo: "o item não está mais no inventário." };
        const item = snapItem.val();
        const novaRefItem = push(ref(db, caminhoMesa(`fichas/${fichaDestinoId}/inventario`)));
        // Trava central de "item não fica solto" (ver
        // itemPodeSerLevadoSolto/resolverEntradaLevandoConsigo em
        // inventario.js): equipada e dentroDe são estado físico
        // específico do DONO ANTERIOR (mão dele, container dele).
        // Herdar esses campos ao transferir deixaria o item
        // "equipado" sem o novo dono ter feito nada, ou com dentroDe
        // apontando pra um container que só existe no inventário de
        // origem (item preso a algo fantasma, mas passando na
        // checagem porque dentroDe é truthy). Em vez de deixar
        // "solto" (equipada:false sem dentroDe, um estado que a
        // regra de ouro do inventário não permite existir), o item
        // já chega pro novo dono num lugar físico válido — na mão,
        // se ele tiver uma livre — igual resolverEntradaLevandoConsigo
        // faz pro fluxo normal de mover_item acima. Sem mão livre,
        // cancela o pedido em vez de gravar um estado inválido.
        // Itens ANEXADOS (acessórios da arma, carregador, módulo de
        // detonação do explosivo) são itens separados do inventário,
        // ligados ao dono só pelo id (arma.acessoriosIds /
        // carregadorId / moduloItemId) — e a transferência grava o
        // item principal com id NOVO na ficha de destino. Sem levar
        // os anexos junto, o id gravado aponta pra um item que só
        // existe na origem: o anexo ficava pra trás (e voltava solto
        // pro inventário de quem deu). Então cada anexo é copiado
        // pra ficha de destino com id novo, o id é remapeado no item
        // principal e o original é removido da origem. Anexo que já
        // não existe mais (id órfão) é simplesmente descartado.
        const snapInventarioOrigemDar = await get(ref(db, caminhoMesa(`fichas/${fichaOrigemId}/inventario`)));
        const inventarioOrigemDar = snapInventarioOrigemDar.exists() ? snapInventarioOrigemDar.val() : {};
        const anexosParaLevarDar = []; // { idAntigo, novaRef, dados }
        const remapearAnexoDar = (idAntigo) => {
            if (!idAntigo || idAntigo === itemId) return null;
            const jaMapeado = anexosParaLevarDar.find(a => a.idAntigo === idAntigo);
            if (jaMapeado) return jaMapeado.novaRef.key;
            const anexo = inventarioOrigemDar[idAntigo];
            if (!anexo) return null;
            const novaRefAnexo = push(ref(db, caminhoMesa(`fichas/${fichaDestinoId}/inventario`)));
            anexosParaLevarDar.push({
                idAntigo,
                novaRef: novaRefAnexo,
                dados: { ...anexo, categoria: "levando", dentroDe: null, compartimentoId: null, equipada: false }
            });
            return novaRefAnexo.key;
        };
        let armaRemapeadaDar = null;
        if (item.arma) {
            armaRemapeadaDar = { ...item.arma };
            if (Array.isArray(item.arma.acessoriosIds)) {
                armaRemapeadaDar.acessoriosIds = item.arma.acessoriosIds.map(remapearAnexoDar).filter(Boolean);
            }
            if (item.arma.carregadorId) armaRemapeadaDar.carregadorId = remapearAnexoDar(item.arma.carregadorId);
            if (item.arma.moduloItemId) armaRemapeadaDar.moduloItemId = remapearAnexoDar(item.arma.moduloItemId);
        }
        const itemPosTransferenciaDar = { ...item, ...(armaRemapeadaDar ? { arma: armaRemapeadaDar } : {}), categoria: "levando", dentroDe: null, compartimentoId: null, equipada: false };
        const snapInventarioDestinoDar = await get(ref(db, caminhoMesa(`fichas/${fichaDestinoId}/inventario`)));
        const fichaDestinoParaChecagemDar = { inventario: snapInventarioDestinoDar.exists() ? snapInventarioDestinoDar.val() : {} };
        const resultadoEntradaDar = resolverEntradaLevandoConsigo(fichaDestinoParaChecagemDar, itemPosTransferenciaDar, null);
        if (!resultadoEntradaDar.ok) {
            return { ok: false, motivo: `"${item.nome || "item"}" não pôde ser entregue — quem recebe ${resultadoEntradaDar.motivo}` };
        }
        for (const anexo of anexosParaLevarDar) {
            await set(anexo.novaRef, anexo.dados);
        }
        await set(novaRefItem, { ...itemPosTransferenciaDar, equipada: resultadoEntradaDar.equipar });
        for (const anexo of anexosParaLevarDar) {
            await remove(ref(db, caminhoMesa(`fichas/${fichaOrigemId}/inventario/${anexo.idAntigo}`)));
        }
        await remove(ref(db, caminhoMesa(`fichas/${fichaOrigemId}/inventario/${itemId}`)));
    return { ok: true };
}

// Configuração da mesa: quando ligada, o jogador move itens entre
// inventários sem pedir aprovação (a mudança só fica no Registro).
export function ouvirMoverItemLivre(callback) {
    return onValue(ref(db, caminhoMesa("moverItemLivre")), (snap) => callback(snap.exists() ? snap.val() === true : false));
}

export async function lerMoverItemLivre() {
    const snap = await get(ref(db, caminhoMesa("moverItemLivre")));
    return snap.exists() && snap.val() === true;
}

export async function definirMoverItemLivre(ativo) {
    await set(ref(db, caminhoMesa("moverItemLivre")), !!ativo);
}
