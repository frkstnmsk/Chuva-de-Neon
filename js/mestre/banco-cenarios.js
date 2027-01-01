// CHUVA DE NEON — banco-cenarios (recortado do antigo mestre.js)
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, set, get, update, push, remove, onValue } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { caminhoMesa } from "../base/mesa.js?v=20270101-concentracao1";
import { normalizarTexto } from "./mestre-config.js?v=20270101-concentracao1";
import { criarAcaoPendente } from "./pedidos-mestre.js?v=20270101-concentracao1";


// ---------------------------------------------------------------------
// CENÁRIOS (ver plano-cenario.txt, Fase 1) — nó de mesa que representa
// um lugar/situação "ativa" que o Mestre monta: um título, quem tá
// nela (jogadores e/ou NPCs — mesmo formato de combateAtivo.
// participantes) e o que tem pra achar ali (itens soltos e veículos).
// Pode ter mais de um cenário ativo ao mesmo tempo (chaves irmãs dentro
// de "cenarios"); encerrar um cenário é simplesmente apagar o nó
// inteiro — o que não foi levado pelos jogadores fica pra trás.
//
// Formato de cada cenarios/{cenarioId}:
//   titulo:        string
//   criadoEm:      timestamp (Date.now())
//   participantes: { pid: { tipo: "ficha" | "npc", refId, nome } }
//   itens:         { itemId: { ...mesmo shape do item de inventário... } }  — sem dono
//   veiculos:      { veiculoId: {
//                       ...mesmo shape de veiculos (nome, tipo, atributos)...,
//                       trancado: true,
//                       semChave: true   // nunca ganha item "chave" (ver
//                                        // veiculoTemChaveDisponivel em
//                                        // regras.js) — destrancar,
//                                        // trancar e ligar sempre passam
//                                        // pelo teste de Destrave
//                                        // (Fase 5 do plano)
//                   } }
//
// Jogador só enxerga (aba Cenário, Fase 4) os cenários em que a própria
// ficha aparece em `participantes`; o Mestre enxerga e edita todos (via
// Gerenciador de Cenário, Fase 6). "Pegar item" passa pela fila de
// acoesPendentes (Fase 3), igual toda entrada/saída de item hoje.
// As funções de leitura/escrita desse nó (ouvirCenarios, criarCenario
// etc.) entram na Fase 2.
// ---------------------------------------------------------------------

export function ouvirCenarios(callback) {
    return onValue(ref(db, caminhoMesa("cenarios")), (snap) => {
        if (!snap.exists()) { callback([]); return; }
        const valores = snap.val();
        callback(Object.entries(valores).map(([id, v]) => ({ id, ...v })));
    });
}

// Retorna o id do cenário recém-criado (útil pro Gerenciador de Cenário
// já abrir direto nele depois de criar, sem passo extra — mesmo
// comportamento de criarNpc acima).
export async function criarCenario({ titulo }) {
    const novaRef = push(ref(db, caminhoMesa("cenarios")));
    await set(novaRef, {
        titulo: titulo || "Cenário sem título",
        criadoEm: Date.now(),
        participantes: {},
        itens: {},
        veiculos: {},
        dinheiro: {},
        explosivos: {}
    });
    return novaRef.key;
}

export async function renomearCenario(cenarioId, titulo) {
    await update(ref(db, caminhoMesa(`cenarios/${cenarioId}`)), { titulo: titulo || "Cenário sem título" });
}

// Encerrar cenário: apaga o nó inteiro. O que não foi levado pelos
// jogadores (itens, veículos) se perde junto — não tem "resgate"
// depois, de propósito (ver plano-cenario.txt, Fase 7).
export async function excluirCenario(cenarioId) {
    await remove(ref(db, caminhoMesa(`cenarios/${cenarioId}`)));
}

// ---- Participantes (mesmo formato de adicionarParticipanteCombate /
// removerParticipanteCombate, mais abaixo) ----
export async function adicionarParticipanteCenario(cenarioId, { tipo, refId, nome }) {
    const novaRef = push(ref(db, caminhoMesa(`cenarios/${cenarioId}/participantes`)));
    await set(novaRef, { tipo, refId, nome: nome || refId });
    return novaRef.key;
}

export async function removerParticipanteCenario(cenarioId, participanteId) {
    await remove(ref(db, caminhoMesa(`cenarios/${cenarioId}/participantes/${participanteId}`)));
}

// ---- Itens soltos no cenário (sem dono — ver "pegar_item_cenario" em
// criarAcaoPendente/confirmarAcaoPendente, Fase 3) ----
export async function adicionarItemCenario(cenarioId, itemData) {
    const novaRef = push(ref(db, caminhoMesa(`cenarios/${cenarioId}/itens`)));
    await set(novaRef, itemData);
    return novaRef.key;
}

export async function removerItemCenario(cenarioId, itemId) {
    await remove(ref(db, caminhoMesa(`cenarios/${cenarioId}/itens/${itemId}`)));
}

// ---- Item arremessado (perícia Arremessar): cai no cenário onde o
// personagem está; sem cenário nenhum, cria um. As chaves são
// determinísticas (payload.quando), então processar o mesmo pedido duas
// vezes (duas abas do Mestre) não duplica nada.
export async function colocarItensArremessadosNoCenario({ tipoPersonagem, refId, nomePersonagem, itens, quando }) {
    const snap = await get(ref(db, caminhoMesa("cenarios")));
    let cenarioId = Object.entries(snap.exists() ? snap.val() : {}).find(([, c]) =>
        Object.values(c.participantes || {}).some(p => p.tipo === tipoPersonagem && p.refId === refId))?.[0];
    if (!cenarioId) {
        cenarioId = `arremesso_${quando}`;
        await update(ref(db, caminhoMesa(`cenarios/${cenarioId}`)), {
            titulo: "Cenário",
            descricao: `Criado por conta do item ${itens[0].nome} arremessado pelo personagem ${nomePersonagem}.`,
            criadoEm: quando,
            [`participantes/p_${quando}`]: { tipo: tipoPersonagem, refId, nome: nomePersonagem }
        });
    }
    for (const { id, ...item } of itens) {
        await set(ref(db, caminhoMesa(`cenarios/${cenarioId}/itens/${id}_${quando}`)), item);
    }
}

// ---- Saldos de dinheiro soltos no cenário (sem dono — mesma ideia dos
// itens soltos acima, só que em vez de "pegar tudo de uma vez" o
// jogador escolhe um valor específico, até o limite do saldo. Ver
// "pegar_dinheiro_cenario" em criarAcaoPendente/confirmarAcaoPendente) ----
export async function adicionarDinheiroCenario(cenarioId, { nome, valor }) {
    const novaRef = push(ref(db, caminhoMesa(`cenarios/${cenarioId}/dinheiro`)));
    await set(novaRef, { nome: nome || "Grana", valor: Number(valor) || 0 });
    return novaRef.key;
}

export async function removerDinheiroCenario(cenarioId, dinheiroId) {
    await remove(ref(db, caminhoMesa(`cenarios/${cenarioId}/dinheiro/${dinheiroId}`)));
}

// ---- Veículos do cenário — sempre trancado e semChave (ver Fase 5:
// "Arrombar" é o único jeito de destrancar/trancar/ligar, nunca ganham
// item "chave" de verdade) ----
export async function adicionarVeiculoCenario(cenarioId, veiculoData) {
    const novaRef = push(ref(db, caminhoMesa(`cenarios/${cenarioId}/veiculos`)));
    await set(novaRef, { ...veiculoData, trancado: true, semChave: true });
    return novaRef.key;
}

export async function removerVeiculoCenario(cenarioId, veiculoId) {
    await remove(ref(db, caminhoMesa(`cenarios/${cenarioId}/veiculos/${veiculoId}`)));
}

// Uso geral (editar atributos pelo modal do Mestre, ou alternar
// trancado:false depois de um "Arrombar" bem-sucedido — Fase 5).
export async function editarVeiculoCenario(cenarioId, veiculoId, dados) {
    await update(ref(db, caminhoMesa(`cenarios/${cenarioId}/veiculos/${veiculoId}`)), dados);
}

// ---- Veículo de JOGADOR presente num cenário (Fase 6 do plano — ver
// plano-veiculos-fase2.txt, seção "FASE 6"). Diferente de
// adicionarVeiculoCenario acima (cópia própria, sem dono, sempre
// trancada), aqui a fonte de verdade continua sendo
// fichas/{fichaId}/veiculos/{veiculoId} — a entrada em
// cenarios/{cenarioId}/veiculos é só um PONTEIRO { origem: "jogador",
// fichaId, veiculoId }, pra reparo/melhoria feitos por outro
// personagem refletirem no veículo de verdade, não numa cópia solta. ----
export async function aparecerVeiculoNoCenario(cenarioId, fichaId, veiculoId) {
    const novaRef = push(ref(db, caminhoMesa(`cenarios/${cenarioId}/veiculos`)));
    const atualizacoes = {};
    atualizacoes[caminhoMesa(`cenarios/${cenarioId}/veiculos/${novaRef.key}`)] = { origem: "jogador", fichaId, veiculoId };
    atualizacoes[caminhoMesa(`fichas/${fichaId}/veiculos/${veiculoId}/cenarioId`)] = cenarioId;
    atualizacoes[caminhoMesa(`fichas/${fichaId}/veiculos/${veiculoId}/cenarioEntryId`)] = novaRef.key;
    await update(ref(db), atualizacoes);
    return novaRef.key;
}

// Remove o veículo do cenário (some do cenário — NÃO apaga o veículo
// de verdade, que continua existindo na ficha do dono, só "guardado").
export async function removerVeiculoDoCenario(cenarioId, entryId, fichaId, veiculoId) {
    const atualizacoes = {};
    atualizacoes[caminhoMesa(`cenarios/${cenarioId}/veiculos/${entryId}`)] = null;
    atualizacoes[caminhoMesa(`fichas/${fichaId}/veiculos/${veiculoId}/cenarioId`)] = null;
    atualizacoes[caminhoMesa(`fichas/${fichaId}/veiculos/${veiculoId}/cenarioEntryId`)] = null;
    await update(ref(db), atualizacoes);
}

// Trancar/destrancar um veículo de JOGADOR direto pelo Mestre (Gerenciador
// de Cenário) — mesmo espírito de editarVeiculoCenario, só que escrevendo
// no veículo de verdade (fichas/{fichaId}/veiculos/{veiculoId}) em vez da
// cópia solta do cenário, já que aqui o veículo tem dono. Usado tanto
// pra resolver um "Arrombar" bem-sucedido (roubo — a chave física
// continua sendo do dono original, ver veiculoTemChaveDisponivel em
// regras.js, só a posse física/uso imediato muda) quanto pra o Mestre
// destrancar/trancar manualmente por narrativa.
// destravadoPorNome (Fase 6, item 4 do plano — "quem destrancou por
// último"): só faz sentido/é gravado quando `trancado` está virando
// false (um destrave) — registro de texto simples pra apoiar a
// narração do Mestre num roubo, sem relação com a chave física de
// verdade (que continua sempre com o dono original, ver
// veiculoTemChaveDisponivel em regras.js).
export async function definirTrancaVeiculoJogador(fichaId, veiculoId, trancado, destravadoPorNome) {
    const atualizacoes = { trancado };
    if (!trancado) atualizacoes.ultimoADestrancar = destravadoPorNome || "não registrado";
    await update(ref(db, caminhoMesa(`fichas/${fichaId}/veiculos/${veiculoId}`)), atualizacoes);
}

// ---- Explosivos armados no cenário (ver plano-explosivos-cenario.txt,
// Fase 1). Diferente de itens/veículos, este nó NÃO passa pela fila de
// acoesPendentes ao ser criado — "Armar" (ficha.js, Fase 2) grava aqui
// direto e já remove o item do inventário na hora (decisão 4). O que
// passa pela fila são as pendências "está no raio?" geradas ao detonar
// (Fase 4), uma por participante do cenário.
//
// Formato de cada cenarios/{cenarioId}/explosivos/{explosivoId}:
//   nome:                  string (nome do item)
//   dano:                  number
//   raio:                  number
//   tipoDano:              "explosao" (chave de TIPOS_DANO, dados-manual.js
//                          — não confundir com a TAG do item "explosivo")
//   moduloDetonacaoNome:   string | null
//   moduloDetonacaoEfeito: string | null
//   armadoPorTipo:         "ficha" | "npc"
//   armadoPorId:           string
//   armadoPorNome:         string
//   status:                "armado" | "detonado"
//   criadoEm:              timestamp
export async function adicionarExplosivoCenario(cenarioId, dados) {
    const novaRef = push(ref(db, caminhoMesa(`cenarios/${cenarioId}/explosivos`)));
    await set(novaRef, { ...dados, status: "armado" });
    return novaRef.key;
}

// Remoção definitiva do cenário — sempre manual (decisão 6, botão
// "Remover" no Gerenciador), mesmo depois de detonado. Diferente de
// marcarExplosivoDetonado abaixo, que só muda o status e mantém visível.
export async function removerExplosivoCenario(cenarioId, explosivoId) {
    await remove(ref(db, caminhoMesa(`cenarios/${cenarioId}/explosivos/${explosivoId}`)));
}

export async function marcarExplosivoDetonado(cenarioId, explosivoId) {
    await update(ref(db, caminhoMesa(`cenarios/${cenarioId}/explosivos/${explosivoId}`)), { status: "detonado" });
}

// Detonar: gera uma pendência "está no raio?" (tipo "explosao_raio",
// ver montarPainelAcoesPendentes em ficha.js, Fase 4) por participante
// do cenário — jogadores E NPCs —, e só então marca o explosivo como
// "detonado". Não aplica dano nenhum sozinho: cada pendência, quando
// respondida "Sim", abre o painel "Causar Dano" já existente
// pré-preenchido (abrirAcaoMestre("dano", prefill), Fase 4) — quem
// aplica o dano de fato é sempre esse painel, igual qualquer outro dano.
export async function detonarExplosivoCenario(cenarioId, explosivoId) {
    const snap = await get(ref(db, caminhoMesa(`cenarios/${cenarioId}`)));
    if (!snap.exists()) throw new Error("Cenário não encontrado.");
    const cenario = snap.val();

    const explosivo = cenario.explosivos && cenario.explosivos[explosivoId];
    if (!explosivo) throw new Error("Explosivo não encontrado neste cenário.");
    if (explosivo.status === "detonado") throw new Error("Este explosivo já foi detonado.");

    const participantes = cenario.participantes || {};
    for (const [participanteId, participante] of Object.entries(participantes)) {
        await criarAcaoPendente({
            tipo: "explosao_raio",
            fichaId: null, // não é pedido de UM jogador — o próprio Mestre gera a checklist
            nomeJogador: "Mestre",
            detalhe: `${participante.nome} está no raio de explosão de "${explosivo.nome}" (dano ${explosivo.dano}, raio ${explosivo.raio}m)?`,
            payload: {
                cenarioId,
                explosivoId,
                participanteId, // chave do participante DENTRO do cenário (push key) — referência, não usada hoje pra resolver a pendência (isso usa participanteTipo/participanteRefId, ver montarPainelAcoesPendentes em ficha.js)
                participanteTipo: participante.tipo,
                participanteRefId: participante.refId,
                participanteNome: participante.nome,
                dano: explosivo.dano,
                tipoDano: explosivo.tipoDano,
                nomeExplosivo: explosivo.nome
            }
        });
    }

    await marcarExplosivoDetonado(cenarioId, explosivoId);
}

// ---- Químicos liberados no cenário (ver plano-quimicos-cenario.txt,
// Parte 4). Mesmo shape/funções de explosivos acima, só trocando
// "explosao"/"detonar" por "quimico"/"liberar": item com tag
// "produto_quimico" grava aqui direto ao ser usado (ficha.js) e já
// remove o item do inventário na hora — igual "Armar" de explosivo.
//
// Formato de cada cenarios/{cenarioId}/quimicos/{quimicoId}:
//   nome:              string (nome do item)
//   raio:              number
//   tipoEfeito:        string (informativo)
//   modificadores:     array (copiado de it.modificadores no momento do uso)
//   duracaoHoras:      number | null (extraído da descrição do item)
//   usadoPorTipo:      "ficha" | "npc"
//   usadoPorId:        string
//   usadoPorNome:      string
//   status:            "liberado_pendente" | "resolvido"
//   criadoEm:          timestamp
export async function adicionarQuimicoCenario(cenarioId, dados) {
    const novaRef = push(ref(db, caminhoMesa(`cenarios/${cenarioId}/quimicos`)));
    await set(novaRef, { ...dados, status: "liberado_pendente" });
    return novaRef.key;
}

// Remoção definitiva do cenário — sempre manual (mesma decisão de
// explosivos), mesmo depois de resolvido.
export async function removerQuimicoCenario(cenarioId, quimicoId) {
    await remove(ref(db, caminhoMesa(`cenarios/${cenarioId}/quimicos/${quimicoId}`)));
}

export async function marcarQuimicoResolvido(cenarioId, quimicoId) {
    await update(ref(db, caminhoMesa(`cenarios/${cenarioId}/quimicos/${quimicoId}`)), { status: "resolvido" });
}

// Liberar: gera uma pendência "estava na área?" (tipo "quimico_area") por
// participante do cenário — mesmo padrão de detonarExplosivoCenario. Não
// aplica efeito nenhum sozinho: cada pendência, respondida "Sim", abre o
// painel "Aplicar Efeito Químico" (ficha.js) já pré-preenchido.
export async function liberarQuimicoCenario(cenarioId, quimicoId) {
    const snap = await get(ref(db, caminhoMesa(`cenarios/${cenarioId}`)));
    if (!snap.exists()) throw new Error("Cenário não encontrado.");
    const cenario = snap.val();
    const quimico = cenario.quimicos && cenario.quimicos[quimicoId];
    if (!quimico) throw new Error("Químico não encontrado neste cenário.");
    if (quimico.status === "resolvido") throw new Error("Este químico já foi resolvido.");

    const participantes = cenario.participantes || {};
    for (const [participanteId, participante] of Object.entries(participantes)) {
        await criarAcaoPendente({
            tipo: "quimico_area",
            fichaId: null,
            nomeJogador: "Mestre",
            detalhe: `${participante.nome} estava na área de "${quimico.nome}" (raio ${quimico.raio}m)?`,
            payload: {
                cenarioId, quimicoId, participanteId,
                participanteTipo: participante.tipo,
                participanteRefId: participante.refId,
                participanteNome: participante.nome,
                nomeQuimico: quimico.nome,
                tipoEfeito: quimico.tipoEfeito,
                modificadores: quimico.modificadores,
                // Efeitos mecânicos do item (it.quimico.efeitos), pra
                // chegar até o handler da pendência (ficha.js) e dali
                // pré-preencher o painel "Aplicar Efeito Químico" — Parte
                // 8, item 5.2 do plano-automacao-materiais-quimicos-v3.
                efeitos: quimico.efeitos || [],
                duracaoHoras: quimico.duracaoHoras
            }
        });
    }
    await marcarQuimicoResolvido(cenarioId, quimicoId);
}

// Aplica o efeito temporário de um Produto Químico usado em área na
// ficha/NPC ALVO (ver plano-quimicos-cenario.txt, Parte 5) — MESMO shape
// que consumirDroga (ficha.js) já grava pra autoconsumo em
// `ficha.efeitosDrogas`, só que endereçado a um alvo qualquer em vez de
// "quem usou o item". calcularModificadoresDrogasAtivas (regras.js) já lê
// `efeitosDrogas` de QUALQUER ficha/npc que passar por ele — nenhuma
// mudança necessária lá. Chave normalizada por nome (mesmo padrão de
// consumirDroga: reusar o químico de novo no mesmo alvo sobrescreve o
// efeito anterior em vez de empilhar duas entradas).
export async function aplicarEfeitoQuimicoAlvo(alvoTipo, alvoId, dados) {
    const { nome, diaIndiceConsumido, horasExpira, modificadores } = dados;
    const chave = normalizarTexto(nome);
    const raizAlvo = alvoTipo === "npc" ? `npcs/${alvoId}` : `fichas/${alvoId}`;
    await set(ref(db, caminhoMesa(`${raizAlvo}/efeitosDrogas/${chave}`)), {
        nome, diaIndiceConsumido, horasExpira, modificadores
    });
}
