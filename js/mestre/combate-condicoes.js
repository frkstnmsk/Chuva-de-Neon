// CHUVA DE NEON — combate-condicoes (recortado do antigo mestre.js)
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, set, get, remove } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { caminhoMesa } from "../base/mesa.js?v=20270101-concentracao1";

// ---------------------------------------------------------------------
// Agarrar (manual: "impossibilita golpes de alcance médio e longo e
// reduz pela metade os danos da vítima"). Fica guardado no próprio
// participante agarrado — ficha.js consulta isso pra bloquear golpes de
// alcance médio/longo da vítima e pra cortar o dano dela pela metade
// enquanto durar. Sem mecânica de "quebrar o agarrão" definida no
// manual além disso, então é solto manualmente (Mestre ou a própria
// vítima) — ver soltarAgarrado.
// ---------------------------------------------------------------------
export async function definirAgarrado(participanteId, porPid, porNome) {
    await set(ref(db, caminhoMesa(`combateAtivo/participantes/${participanteId}/agarrado`)), { ativo: true, porPid, porNome });
}

export async function soltarAgarrado(participanteId) {
    await remove(ref(db, caminhoMesa(`combateAtivo/participantes/${participanteId}/agarrado`)));
}

// ---------------------------------------------------------------------
// Derrubar (manual: "derruba; dificuldade pra ser acertado diminuída em
// -3 e tem de gastar uma ação para se levantar"). Fica guardado no
// próprio participante derrubado — resolverAtaque desconta -3 da
// dificuldade de quem tenta acertá-lo enquanto durar, e "Levantar" (ver
// consumirAcaoCombate em ficha.js) gasta 1 ação do turno da vítima pra
// remover o status. `porPid`/`porNome` só ficam registrados pra
// referência no Log/badge, igual Agarrar.
// ---------------------------------------------------------------------
export async function definirDerrubado(participanteId, porPid, porNome) {
    await set(ref(db, caminhoMesa(`combateAtivo/participantes/${participanteId}/derrubado`)), { ativo: true, porPid, porNome });
}

export async function levantarDerrubado(participanteId) {
    await remove(ref(db, caminhoMesa(`combateAtivo/participantes/${participanteId}/derrubado`)));
}

// ---------------------------------------------------------------------
// Imobilizar (CQC nível 4, manual pg. 23: "Após derrubar pode imobilizar
// o alvo, impedindo completamente ataques e movimentação [...] Para o
// alvo se livrar, teste Destreza, dif igual ao valor do agente CQC no
// teste de derrubar"). Usamos o resultado do próprio teste de Imobilizar
// (não o de Derrubar de antes, que o manual não deixa claro se ainda
// está disponível pra referência) como essa dificuldade de escape —
// guardado em `dificuldadeEscape` na hora de imobilizar (ver
// resolverImobilizar em ficha.js). Igual a Agarrar/Derrubar: fica
// guardado no próprio participante, sem mecânica de "quebrar"
// automática além do teste de Destreza no próprio turno da vítima (ver
// tentarLibertarImobilizado em ficha.js). Diferente de Agarrar, o
// bloqueio é TOTAL — resolverAtaque nega QUALQUER golpe de quem estiver
// imobilizado, não só alcance médio/longo.
// ---------------------------------------------------------------------
export async function definirImobilizado(participanteId, porPid, porNome, dificuldadeEscape) {
    await set(ref(db, caminhoMesa(`combateAtivo/participantes/${participanteId}/imobilizado`)), { ativo: true, porPid, porNome, dificuldadeEscape });
}

export async function soltarImobilizado(participanteId) {
    await remove(ref(db, caminhoMesa(`combateAtivo/participantes/${participanteId}/imobilizado`)));
}

// ---------------------------------------------------------------------
// Desacordado (Jiu Jitsu nível 3, manual pg. 22: "Ao vencer no teste
// disputado [de Imobilizar], a vítima é desacordada se for da vontade
// do usuário"). Diferente de Imobilizado, é inconsciência de verdade:
// bloqueia tudo igual (ver checagem em resolverAtaque, mesmo padrão de
// meuStatusImobilizado), mas o manual não dá à vítima nenhum teste pra
// se libertar sozinha — por isso não guarda `dificuldadeEscape` nem tem
// um "tentarLibertar" equivalente; só volta com soltarDesacordado, de
// dentro do Gerenciador de Combate do Mestre (botão "Acordar").
// ---------------------------------------------------------------------
export async function definirDesacordado(participanteId, porPid, porNome) {
    await set(ref(db, caminhoMesa(`combateAtivo/participantes/${participanteId}/desacordado`)), { ativo: true, porPid, porNome });
}

export async function soltarDesacordado(participanteId) {
    await remove(ref(db, caminhoMesa(`combateAtivo/participantes/${participanteId}/desacordado`)));
}

// ---------------------------------------------------------------------
// Ossos quebrados (Jiu Jitsu níveis 4/5, manual pg. 22: "Com o alvo
// imobilizado, [...] reduz em um/dois pontos qualquer ação física e
// caso seja em um membro inferior, impossibilita correr. Caso ambas
// pernas sejam quebradas, apenas pode se arrastar, testando Tolerância,
// dificuldade 15"). O dano em si é aplicado direto via aplicarDano (ver
// resolverQuebrarOssosJiuJitsu em ficha.js) — isso aqui só guarda o
// status textual/contador pra exibir como badge (🦴) no Gerenciador de
// Combate; a penalidade de "-X em qualquer ação física" e o "só se
// arrasta" ficam com o Mestre aplicar manualmente (o sistema não tem
// uma trava genérica de penalidade por participante pra testes físicos
// de terceiros — só o dono da ficha calcula o próprio estado de saúde/
// energia), igual a outras notas só-narrativas do CQC nível 4.
// ---------------------------------------------------------------------
export async function definirOssosQuebrados(participanteId, { pontosPenalidade, membroInferior, porNome }) {
    const caminho = caminhoMesa(`combateAtivo/participantes/${participanteId}/ossosQuebrados`);
    const snap = await get(ref(db, caminho));
    const atual = snap.exists() ? snap.val() : { pernasQuebradas: 0 };
    const pernasQuebradas = Math.min(2, (Number(atual.pernasQuebradas) || 0) + (membroInferior ? 1 : 0));
    await set(ref(db, caminho), {
        ativo: true,
        pontosPenalidade: Math.max(Number(atual.pontosPenalidade) || 0, Number(pontosPenalidade) || 0),
        pernasQuebradas,
        arrastaSomente: pernasQuebradas >= 2,
        porNome
    });
}

export async function curarOssosQuebrados(participanteId) {
    await remove(ref(db, caminhoMesa(`combateAtivo/participantes/${participanteId}/ossosQuebrados`)));
}

// ---------------------------------------------------------------------
// Infecção — Complicações de ferimentos (manual, "Saúde e PVs" /
// "Complicações"; dificuldade em dificuldadeInfeccao, regras.js).
//
// Diferente do Sangramento (dano automático, por turno, com contagem
// regressiva — Tick System acima), a Infecção não causa dano sozinha: o
// manual diz que ela AUMENTA EM 50% o tempo de repouso necessário pra
// recuperação (ver calcularTempoRecuperacaoPV em regras.js, chamado na
// hora do pedido de Recuperação de PVs — ver ficha.js). Por isso a flag
// não pode viver só dentro de `combateAtivo/participantes/{id}` — esse
// nó inteiro é apagado quando o combate termina (ver encerrarCombate
// acima), e a infecção precisa continuar valendo bem depois do combate
// acabar, até o personagem receber tratamento médico de verdade.
// Por isso, além de marcar o participante (pro badge aparecer durante O
// combate em andamento), espelhamos a mesma flag no registro
// PERSISTENTE do personagem (`fichas/{id}/dados/infeccao` pra jogador,
// `npcs/{id}/infeccao` pra NPC) — é essa cópia persistente que
// calcularTempoRecuperacaoPV/renderizarRecuperacaoPV realmente leem.
//
// `garantida` (default false) marca o caso do manual em que NÃO se rola
// teste nenhum: falha em Remover Projétil com complicação deixa o
// projétil alojado e a infecção é automática.
// ---------------------------------------------------------------------
async function caminhoPersistenteDoParticipante(participanteId) {
    const snap = await get(ref(db, caminhoMesa(`combateAtivo/participantes/${participanteId}`)));
    if (!snap.exists()) return null;
    const p = snap.val();
    if (p.tipo === "ficha") return `fichas/${p.refId}/dados/infeccao`;
    if (p.tipo === "npc") return `npcs/${p.refId}/infeccao`;
    return null;
}

export async function aplicarInfeccao(participanteId, origem, garantida = false) {
    if (!participanteId) return;
    const dadosInfeccao = { ativo: true, origem: origem || "", garantida: !!garantida };
    await set(ref(db, caminhoMesa(`combateAtivo/participantes/${participanteId}/infeccao`)), dadosInfeccao);
    const caminhoPersistente = await caminhoPersistenteDoParticipante(participanteId);
    if (caminhoPersistente) await set(ref(db, caminhoMesa(caminhoPersistente)), dadosInfeccao);
}

export async function curarInfeccaoPersistente(tipo, refId) {
    if (!refId) return;
    const caminho = tipo === "npc" ? `npcs/${refId}/infeccao` : `fichas/${refId}/dados/infeccao`;
    await remove(ref(db, caminhoMesa(caminho)));
}

export async function curarInfeccao(participanteId) {
    const caminhoPersistente = await caminhoPersistenteDoParticipante(participanteId);
    await remove(ref(db, caminhoMesa(`combateAtivo/participantes/${participanteId}/infeccao`)));
    if (caminhoPersistente) await remove(ref(db, caminhoMesa(caminhoPersistente)));
}

// ---------------------------------------------------------------------
// Delimitar alcance / Retomar alcance (manual): a vítima só pode usar
// golpes do alcance escolhido pelo atacante (exceto Médio, que sempre
// pode ser usado "de perto", a metade do dano — ver checagem em
// ficha.js). `pontuacao` é o resultado do teste de Delimitar alcance
// que valeu — é a dificuldade que Retomar alcance precisa bater pra
// remover a limitação (manual: "dificuldade igual à pontuação da
// delimitação de alcance colocada pelo adversário").
// ---------------------------------------------------------------------
export async function definirAlcanceLimitado(participanteId, dados) {
    await set(ref(db, caminhoMesa(`combateAtivo/participantes/${participanteId}/alcanceLimitado`)), { ativo: true, ...dados });
}

export async function soltarAlcanceLimitado(participanteId) {
    await remove(ref(db, caminhoMesa(`combateAtivo/participantes/${participanteId}/alcanceLimitado`)));
}
