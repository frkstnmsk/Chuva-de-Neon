// CHUVA DE NEON — manobras-corpo-a-corpo (recortado do antigo ficha.js)
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, get, update, remove } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { caminhoMesa } from "../base/mesa.js?v=20270101-concentracao1";
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { atributoPrimarioEfetivo, somaModificadoresPara } from "../ficha/regras-modificadores.js?v=20270101-concentracao1";
import { rolarD20 } from "../base/regras-rolagem.js?v=20270101-concentracao1";
import { calcularDificuldadeDefesaJogador, calcularDanoTotalArma } from "./regras-ataque.js?v=20270101-concentracao1";
import { ehArma, PERICIAS_IMOBILIZAR_CQC, danoQuedaJiuJitsu, danoQuebrarOssosJiuJitsu } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { carregarAlvo } from "./alvo.js?v=20270101-concentracao1";
import { normalizarFicha } from "../ficha/normalizacao-ficha.js?v=20270101-concentracao1";
import { registrarRolagem } from "../ficha/calendario.js?v=20270101-concentracao1";
import { aplicarDano } from "../mestre/dano-cura.js?v=20270101-concentracao1";
import { criarAcaoPendente } from "../mestre/pedidos-mestre.js?v=20270101-concentracao1";
import { definirAgarrado, definirDerrubado, levantarDerrubado, definirImobilizado, definirDesacordado, definirOssosQuebrados } from "../mestre/combate-condicoes.js?v=20270101-concentracao1";
import { toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { pausarSync, retornarSync } from "../ficha/sincronizacao.js?v=20270101-concentracao1";
import { modificadoresAtuais } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { lerDeltaOcasionaisDificuldade } from "../pericias/ocasiao-especial.js?v=20270101-concentracao1";
import { modPericiaDoAlvo, calcularMelhorModCorpoACorpoParticipante, combateComIniciativaAtivo, pidDaFichaAberta, checarConsumoDeAcao } from "./turnos-travas.js?v=20270101-concentracao1";


// "Novo turno" pro Recuo: zera a contagem de disparos de todo mundo.
// O sistema de combate atual (combateAtivo) não tem ordem de turno
// automática, então isso fica como um botão manual do Mestre — chame
// sempre que a rodada avançar pro próximo personagem/turno.
export async function resetarDisparosTurno() {
    pausarSync();
    try {
        await remove(ref(db, caminhoMesa("combateAtivo/disparosPorFicha")));
        toast("Recuo resetado — contagem de disparos zerada pra todo mundo.");
    } finally {
        retornarSync();
    }
}

// Agarrar (manual pg. 49-50): teste de Briga de Rua/Jiu Jitsu/Força
// Bruta/CQC vs. "10 + Força do alvo" — sem dano, sem Esquiva/Bloqueio/
// Aparar contra ela (o manual não prevê reação pra isso, diferente de
// golpe que causa dano). Sucesso deixa o alvo Agarrado (ver
// definirAgarrado em mestre.js): golpes de alcance médio/longo da
// vítima ficam bloqueados e o dano dela sai pela metade, até alguém
// soltar o agarrão (botão "Soltar" na lista de combate).
// "Dificuldade: Ser acertado" (dificuldade:defesa) do alvo — vale nas
// manobras igual vale nos ataques com arma e desarmados.
async function bonusDefesaDoAlvo(tipo, refId) {
    const alvo = await carregarAlvo(tipo, refId);
    return alvo ? somaModificadoresPara("dificuldade:defesa", alvo.modificadores) : 0;
}

// "Dificuldade: Acertar" de quem ataca (geral + por perícia), já contando
// as Ocasiões Especiais marcadas em `container`. Os permanentes são
// somados ANTES de ler as checkboxes (ler grava a marcação).
export function reducaoAcertarDaManobra(nomePericia, container = null, ocasionais = []) {
    const mods = modificadoresAtuais();
    const base = somaModificadoresPara("dificuldade:acertar", mods)
        + somaModificadoresPara(`dificuldade:acertar:pericia:${nomePericia}`, mods);
    return base + lerDeltaOcasionaisDificuldade(container, ocasionais);
}

// Quanto a dificuldade de uma manobra muda pra este alvo — mesmas regras
// do ataque com arma/desarmado.
export async function ajusteDificuldadeManobra(participante, nomePericia) {
    const reducao = participante._reducaoAcertar ?? reducaoAcertarDaManobra(nomePericia);
    const derrubado = (participante.derrubado && participante.derrubado.ativo) ? 3 : 0;
    return (await bonusDefesaDoAlvo(participante.tipo, participante.refId)) - reducao - derrubado;
}

export async function resolverAgarrar(nomePericia, modificador, participante) {
    const consumo = checarConsumoDeAcao(nomePericia === "CQC");
    if (!consumo) return;
    const participanteIdParaGastarAcao = consumo.participanteId;

    const nomeAtacante = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || "Jogador";
    const meuPid = pidDaFichaAberta();
    const brutoAtaque = rolarD20();
    const resultadoAtaque = brutoAtaque + modificador;

    let dificuldade, nomeAlvo;
    try {
        const alvo = await carregarAlvo(participante.tipo, participante.refId);
        if (!alvo) { toast("Alvo não encontrado (pode ter sido removido).", "erro"); return; }
        nomeAlvo = (alvo.ficha && alvo.ficha.config && alvo.ficha.config.nomeExibicao) || alvo.raw.nome || participante.nome;
        // NPC "rápido" só tem Constituição cadastrada.
        dificuldade = alvo.ficha
            ? calcularDificuldadeDefesaJogador(alvo.ficha.dados, "forca", alvo.modificadores, 10)
            : 10 + (Number(alvo.raw.constituicao) || 0);
        dificuldade += await ajusteDificuldadeManobra(participante, nomePericia);
    } catch (err) {
        console.error(err);
        toast("Falha ao buscar dados do alvo.", "erro");
        return;
    }

    const detalheRolagem = `rolagem: ${brutoAtaque}\nmodificador de perícia: ${modificador >= 0 ? "+" : ""}${modificador}\nresultado: ${resultadoAtaque}`;
    const conseguiu = resultadoAtaque >= dificuldade;

    if (participanteIdParaGastarAcao) {
        await criarAcaoPendente({
            tipo: "gastar_acao_combate",
            fichaId: estado.fichaAtualId,
            nomeJogador: nomeAtacante,
            detalhe: `${nomeAtacante} tentou Agarrar ${nomeAlvo} e quer gastar 1 ação${consumo.extraCQC ? " EXTRA de CQC (nível 5)" : ""} do turno.\n${detalheRolagem}`,
            payload: { participanteId: participanteIdParaGastarAcao, extraCQC: consumo.extraCQC, ehArmaFogo: false }
        });
        toast("Gasto de ação enviado pro Mestre aprovar.");
    }

    if (!conseguiu) {
        const detalhe = `${nomeAtacante} tentou Agarrar ${nomeAlvo} (${nomePericia}). ERRO — vs. dificuldade ${dificuldade}.\n${detalheRolagem}`;
        await registrarRolagem({ quem: nomeAtacante, modificador, resultado: resultadoAtaque, detalhe });
        toast(detalhe, "erro");
        return;
    }

    if (meuPid) {
        await definirAgarrado(participante._pid, meuPid, nomeAtacante);
    }
    const detalhe = `${nomeAtacante} AGARROU ${nomeAlvo} (${nomePericia}) — vs. dificuldade ${dificuldade}. ${nomeAlvo} não consegue golpes de alcance médio/longo e causa metade do dano enquanto estiver agarrado.\n${detalheRolagem}`;
    await registrarRolagem({ quem: nomeAtacante, modificador, resultado: resultadoAtaque, detalhe });
    toast(detalhe);
}

// Desarmar (manual pg. 49-50): teste vs. "10 + perícia da vítima" (usa
// a MELHOR das perícias corpo a corpo/arma branca do alvo, mesma lógica
// de Delimitar alcance — o manual não especifica QUAL perícia). Sucesso
// retira uma arma EQUIPADA do alvo (ver itemPodeEquipar/itemPodeUsar em
// inventario.js — só arma equipada pode ser usada em combate, e é isso
// que Desarmar de fato tira: desequipa o item, não some com ele). Se o
// alvo não tiver nenhuma arma equipada, o teste ainda pode ser vencido,
// mas não tem o que desarmar — o Log deixa isso claro.
export async function resolverDesarmar(nomePericia, modificador, participante) {
    const consumo = checarConsumoDeAcao(nomePericia === "CQC");
    if (!consumo) return;
    const participanteIdParaGastarAcao = consumo.participanteId;

    const nomeAtacante = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || "Jogador";
    const brutoAtaque = rolarD20();
    const resultadoAtaque = brutoAtaque + modificador;

    let dificuldade, nomeAlvo, caminhoInventarioAlvo;
    try {
        const melhorPericiaAlvo = await calcularMelhorModCorpoACorpoParticipante(participante.tipo, participante.refId);
        dificuldade = 10 + melhorPericiaAlvo;
        if (participante.tipo === "ficha") {
            const snap = await get(ref(db, caminhoMesa(`fichas/${participante.refId}`)));
            if (!snap.exists()) { toast("Ficha do alvo não encontrada (pode ter sido removida).", "erro"); return; }
            nomeAlvo = (snap.val().config && snap.val().config.nomeExibicao) || participante.nome;
            caminhoInventarioAlvo = `fichas/${participante.refId}/inventario`;
        } else {
            const snap = await get(ref(db, caminhoMesa(`npcs/${participante.refId}`)));
            if (!snap.exists()) { toast("NPC alvo não encontrado (pode ter sido removido).", "erro"); return; }
            nomeAlvo = snap.val().nome || participante.nome;
            caminhoInventarioAlvo = `npcs/${participante.refId}/inventario`;
        }
        dificuldade += await ajusteDificuldadeManobra(participante, nomePericia);
    } catch (err) {
        console.error(err);
        toast("Falha ao buscar dados do alvo.", "erro");
        return;
    }

    const detalheRolagem = `rolagem: ${brutoAtaque}\nmodificador de perícia: ${modificador >= 0 ? "+" : ""}${modificador}\nresultado: ${resultadoAtaque}`;
    const conseguiu = resultadoAtaque >= dificuldade;

    if (participanteIdParaGastarAcao) {
        await criarAcaoPendente({
            tipo: "gastar_acao_combate",
            fichaId: estado.fichaAtualId,
            nomeJogador: nomeAtacante,
            detalhe: `${nomeAtacante} tentou Desarmar ${nomeAlvo} e quer gastar 1 ação${consumo.extraCQC ? " EXTRA de CQC (nível 5)" : ""} do turno.\n${detalheRolagem}`,
            payload: { participanteId: participanteIdParaGastarAcao, extraCQC: consumo.extraCQC, ehArmaFogo: false }
        });
        toast("Gasto de ação enviado pro Mestre aprovar.");
    }

    if (!conseguiu) {
        const detalhe = `${nomeAtacante} tentou Desarmar ${nomeAlvo} (${nomePericia}). ERRO — vs. dificuldade ${dificuldade}.\n${detalheRolagem}`;
        await registrarRolagem({ quem: nomeAtacante, modificador, resultado: resultadoAtaque, detalhe });
        toast(detalhe, "erro");
        return;
    }

    // Acerto: procura a PRIMEIRA arma equipada do alvo pra desequipar.
    // Não há critério de "melhor arma" no manual — se o alvo tiver mais
    // de uma equipada (dupla empunhadura, por ex.), pega a primeira
    // encontrada e deixa claro qual foi no Log.
    let nomeArmaDesarmada = null;
    try {
        const snapInv = await get(ref(db, caminhoMesa(caminhoInventarioAlvo)));
        if (snapInv.exists()) {
            const inv = snapInv.val();
            const entradaArma = Object.entries(inv).find(([, it]) => ehArma(it.tag) && it.categoria === "levando" && it.equipada);
            if (entradaArma) {
                const [itemId, item] = entradaArma;
                await update(ref(db, caminhoMesa(`${caminhoInventarioAlvo}/${itemId}`)), { equipada: false });
                nomeArmaDesarmada = item.nome;
            }
        }
    } catch (err) {
        console.error(err);
        toast("Teste de Desarmar venceu, mas falhou ao atualizar o inventário do alvo — resolva manualmente.", "erro");
    }

    const efeitoTexto = nomeArmaDesarmada
        ? ` ${nomeAlvo} ficou desarmado — "${nomeArmaDesarmada}" foi desequipada e precisa ser reequipada (ou pega do chão) antes de voltar a ser usada.`
        : ` ${nomeAlvo} não tinha nenhuma arma equipada pra desarmar — teste vencido sem efeito.`;
    const detalhe = `${nomeAtacante} DESARMOU ${nomeAlvo} (${nomePericia}) — vs. dificuldade ${dificuldade}.${efeitoTexto}\n${detalheRolagem}`;
    await registrarRolagem({ quem: nomeAtacante, modificador, resultado: resultadoAtaque, detalhe });
    toast(detalhe);
}

// Derrubar (manual pg. 49-50): teste vs. "10 + Constituição do alvo".
// Sucesso derruba a vítima — ver definirDerrubado em mestre.js: enquanto
// durar, a dificuldade pra acertá-la cai -3 (aplicado em resolverAtaque
// via participante.derrubado) e ela precisa gastar 1 ação do turno pra
// se levantar (ver tentarLevantarDerrubado, chamado pelo botão
// "Levantar" no Gerenciador de Combate).
//
// CQC nível 2 ("Avançar em direção a oponentes armados e derrubá-los
// tem [...] e derrubar uma vez. Causa dano contundente Destreza D"):
// `usarBonusCQCDano` vem do checkbox da modal de alvo (só aparece pra
// quem TEM o nível — ver abrirModalSelecionarAlvoDerrubar), porque é
// condicional a uma escolha narrativa que o sistema não consegue
// detectar sozinho. O +1 de iniciativa do MESMO nível é oferecido em
// outro momento (ao rolar iniciativa — ver participantesElegiveisCQCIniciativa
// em mestre.js), não aqui; o manual não deixa claro se as duas partes
// do bônus têm que ser usadas juntas na mesma ação, então ficam
// desacopladas — cabe ao Mestre decidir quando cada uma se aplica.
export async function resolverDerrubar(nomePericia, modificador, participante, usarBonusCQCDano = false) {
    const consumo = checarConsumoDeAcao(nomePericia === "CQC");
    if (!consumo) return;
    const participanteIdParaGastarAcao = consumo.participanteId;

    const nomeAtacante = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || "Jogador";
    const meuPid = pidDaFichaAberta();
    const brutoAtaque = rolarD20();
    const resultadoAtaque = brutoAtaque + modificador;

    let dificuldade, nomeAlvo;
    try {
        const alvo = await carregarAlvo(participante.tipo, participante.refId);
        if (!alvo) { toast("Alvo não encontrado (pode ter sido removido).", "erro"); return; }
        nomeAlvo = (alvo.ficha && alvo.ficha.config && alvo.ficha.config.nomeExibicao) || alvo.raw.nome || participante.nome;
        // NPC "rápido" só tem Constituição cadastrada.
        dificuldade = alvo.ficha
            ? calcularDificuldadeDefesaJogador(alvo.ficha.dados, "constituicao", alvo.modificadores, 10)
            : 10 + (Number(alvo.raw.constituicao) || 0);
        dificuldade += await ajusteDificuldadeManobra(participante, nomePericia);
    } catch (err) {
        console.error(err);
        toast("Falha ao buscar dados do alvo.", "erro");
        return;
    }

    const detalheRolagem = `rolagem: ${brutoAtaque}\nmodificador de perícia: ${modificador >= 0 ? "+" : ""}${modificador}\nresultado: ${resultadoAtaque}`;
    const conseguiu = resultadoAtaque >= dificuldade;

    if (participanteIdParaGastarAcao) {
        await criarAcaoPendente({
            tipo: "gastar_acao_combate",
            fichaId: estado.fichaAtualId,
            nomeJogador: nomeAtacante,
            detalhe: `${nomeAtacante} tentou Derrubar ${nomeAlvo} e quer gastar 1 ação${consumo.extraCQC ? " EXTRA de CQC (nível 5)" : ""} do turno.\n${detalheRolagem}`,
            payload: { participanteId: participanteIdParaGastarAcao, extraCQC: consumo.extraCQC, ehArmaFogo: false }
        });
        toast("Gasto de ação enviado pro Mestre aprovar.");
    }

    if (!conseguiu) {
        const detalhe = `${nomeAtacante} tentou Derrubar ${nomeAlvo} (${nomePericia}). ERRO — vs. dificuldade ${dificuldade}.\n${detalheRolagem}`;
        await registrarRolagem({ quem: nomeAtacante, modificador, resultado: resultadoAtaque, detalhe });
        toast(detalhe, "erro");
        return;
    }

    await definirDerrubado(participante._pid, meuPid, nomeAtacante);

    let notaBonusCQC = "";
    if (usarBonusCQCDano) {
        try {
            const destrezaAtacante = atributoPrimarioEfetivo(estado.fichaAtual.dados, "destreza", modificadoresAtuais());
            const danoBonus = calcularDanoTotalArma({ danoBase: 0, escalaMult: 1 }, destrezaAtacante);
            const resultadoDanoBonus = await aplicarDano(participante.tipo, participante.refId, danoBonus, "contusao", null);
            notaBonusCQC = ` CQC nível 2 (avançou pra derrubar): +${danoBonus} de dano contundente extra — ${resultadoDanoBonus.reducao} (redução) = ${resultadoDanoBonus.danoFinal} aplicado, PV restante: ${resultadoDanoBonus.novoPv}.`;
        } catch (err) {
            console.error(err);
            notaBonusCQC = " Bônus de dano do CQC nível 2 marcado, mas falhou ao aplicar — resolva manualmente.";
        }
    }

    // Jiu Jitsu (manual pg. 22): "Ao derrubar alguém que não tenha Jiu
    // Jitsu, cause 1/10 do total de PV da vítima" — bônus automático
    // (não é uma escolha como o de CQC acima), só quando a manobra foi
    // de fato rolada com a perícia Jiu Jitsu e o atacante tem nível >= 1
    // nela. Usa o PV MÁXIMO do participante (já calculado no Gerenciador
    // de Combate, ver p.pvMax) — ver danoQuedaJiuJitsu em dados-manual.js.
    let notaQuedaJJ = "";
    if (nomePericia === "Jiu Jitsu") {
        try {
            const entradaJJ = Object.entries(estado.fichaAtual.pericias || {}).find(([, p]) => p.nome === "Jiu Jitsu");
            const nivelJJAtacante = entradaJJ ? (Number(entradaJJ[1].nivel) || 0) : 0;
            const alvoTemJJ = await alvoTemJiuJitsuTreinado(participante.tipo, participante.refId);
            const danoQueda = danoQuedaJiuJitsu(nivelJJAtacante, alvoTemJJ, participante.pvMax);
            if (danoQueda > 0) {
                const resultadoDanoQueda = await aplicarDano(participante.tipo, participante.refId, danoQueda, null, null);
                notaQuedaJJ = ` Jiu Jitsu (alvo sem a perícia): +${danoQueda} de dano extra (1/10 do PV total do alvo) — ${resultadoDanoQueda.danoFinal} aplicado, PV restante: ${resultadoDanoQueda.novoPv}.`;
            }
        } catch (err) {
            console.error(err);
            notaQuedaJJ = " Bônus de dano do Jiu Jitsu (queda) falhou ao aplicar — resolva manualmente.";
        }
    }

    const detalhe = `${nomeAtacante} DERRUBOU ${nomeAlvo} (${nomePericia}) — vs. dificuldade ${dificuldade}. ${nomeAlvo} está derrubado: dificuldade pra ser acertado cai -3 e precisa gastar 1 ação pra se levantar.${notaBonusCQC}${notaQuedaJJ}\n${detalheRolagem}`;
    await registrarRolagem({ quem: nomeAtacante, modificador, resultado: resultadoAtaque, detalhe });
    toast(detalhe);
}

// "Levantar" (efeito de Derrubar — manual: "gastar uma ação para se
// levantar"). Igual ao resto do sistema de ações: o efeito (remover o
// status Derrubado) acontece na hora — só o CONSUMO da ação em si segue
// o Sistema de Aprovação do Mestre quando quem levanta é um jogador (ver
// checarConsumoDeAcao/criarAcaoPendente). Só faz sentido no PRÓPRIO
// turno de quem está derrubado (não dá pra "gastar a ação de alguém" —
// por isso não usa checarConsumoDeAcao, que sempre resolve pra "eu" —
// aqui o alvo é um participanteId explícito, vindo do botão "Levantar").
export async function tentarLevantarDerrubado(participanteId) {
    if (!combateComIniciativaAtivo()) {
        // Sem sistema de turnos ativo não há como controlar economia de
        // ações — levanta direto.
        await levantarDerrubado(participanteId);
        toast("Levantou.");
        return;
    }
    if (estado.combateAtivoCache.turnoAtual !== participanteId) {
        toast("Só é possível se levantar no próprio turno.", "erro");
        return;
    }
    const p = estado.combateAtivoCache.participantes[participanteId];
    if (p && Number(p.acoes) <= 0) {
        toast("Sem ações restantes neste turno pra se levantar.", "erro");
        return;
    }
    await levantarDerrubado(participanteId);
    {
        const nomeJogador = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || "Jogador";
        await criarAcaoPendente({
            tipo: "gastar_acao_combate",
            fichaId: estado.fichaAtualId,
            nomeJogador,
            detalhe: `${nomeJogador} se levantou e quer gastar 1 ação do turno.`,
            payload: { participanteId, ehArmaFogo: false }
        });
        toast("Levantou — gasto de ação enviado pro Mestre aprovar.");
    }
}

// Imobilizar (CQC nível 4, manual pg. 23 — ver MANOBRA_IMOBILIZAR_CQC em
// dados-manual.js): teste vs. "10 + melhor perícia do alvo entre Jiu
// Jitsu, CQC ou Briga de Rua" (PERICIAS_IMOBILIZAR_CQC), igual em
// espírito ao Desarmar (mesma função calcularMelhorModCorpoACorpoParticipante,
// só que com outra lista de perícias). A modal de alvo já filtra pra só
// mostrar quem está Derrubado (ver abrirModalSelecionarAlvoImobilizar).
// Sucesso trava o alvo (ver definirImobilizado em mestre.js), guardando
// o RESULTADO deste próprio teste como a dificuldade que a vítima vai
// precisar bater num teste de Destreza (no próprio turno dela, ver
// tentarLibertarImobilizado abaixo) pra se libertar — o manual fala em
// "o valor do agente CQC no teste de derrubar", mas como Imobilizar é
// uma ação separada e posterior ao Derrubar, usamos o teste que de fato
// prende o alvo agora.
export async function resolverImobilizar(nomePericia, modificador, participante) {
    const consumo = checarConsumoDeAcao(true); // Imobilizar só rola CQC (MANOBRA_IMOBILIZAR_CQC)
    if (!consumo) return;
    const participanteIdParaGastarAcao = consumo.participanteId;

    const nomeAtacante = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || "Jogador";
    const meuPid = pidDaFichaAberta();
    const brutoAtaque = rolarD20();
    const resultadoAtaque = brutoAtaque + modificador;

    let dificuldade, nomeAlvo;
    try {
        const melhorPericiaAlvo = await calcularMelhorModCorpoACorpoParticipante(participante.tipo, participante.refId, PERICIAS_IMOBILIZAR_CQC);
        dificuldade = 10 + melhorPericiaAlvo;
        if (participante.tipo === "ficha") {
            const snap = await get(ref(db, caminhoMesa(`fichas/${participante.refId}`)));
            if (!snap.exists()) { toast("Ficha do alvo não encontrada (pode ter sido removida).", "erro"); return; }
            nomeAlvo = (snap.val().config && snap.val().config.nomeExibicao) || participante.nome;
        } else {
            const snap = await get(ref(db, caminhoMesa(`npcs/${participante.refId}`)));
            if (!snap.exists()) { toast("NPC alvo não encontrado (pode ter sido removido).", "erro"); return; }
            nomeAlvo = snap.val().nome || participante.nome;
        }
        dificuldade += await ajusteDificuldadeManobra(participante, nomePericia);
    } catch (err) {
        console.error(err);
        toast("Falha ao buscar dados do alvo.", "erro");
        return;
    }

    const detalheRolagem = `rolagem: ${brutoAtaque}\nmodificador de perícia: ${modificador >= 0 ? "+" : ""}${modificador}\nresultado: ${resultadoAtaque}`;
    const conseguiu = resultadoAtaque >= dificuldade;

    if (participanteIdParaGastarAcao) {
        await criarAcaoPendente({
            tipo: "gastar_acao_combate",
            fichaId: estado.fichaAtualId,
            nomeJogador: nomeAtacante,
            detalhe: `${nomeAtacante} tentou Imobilizar ${nomeAlvo} e quer gastar 1 ação${consumo.extraCQC ? " EXTRA de CQC (nível 5)" : ""} do turno.\n${detalheRolagem}`,
            payload: { participanteId: participanteIdParaGastarAcao, extraCQC: consumo.extraCQC, ehArmaFogo: false }
        });
        toast("Gasto de ação enviado pro Mestre aprovar.");
    }

    if (!conseguiu) {
        const detalhe = `${nomeAtacante} tentou Imobilizar ${nomeAlvo} (${nomePericia}). ERRO — vs. dificuldade ${dificuldade}.\n${detalheRolagem}`;
        await registrarRolagem({ quem: nomeAtacante, modificador, resultado: resultadoAtaque, detalhe });
        toast(detalhe, "erro");
        return;
    }

    if (meuPid) {
        await definirImobilizado(participante._pid, meuPid, nomeAtacante, resultadoAtaque);
    }
    const detalhe = `${nomeAtacante} IMOBILIZOU ${nomeAlvo} (${nomePericia}, CQC nível 4) — vs. dificuldade ${dificuldade}. ${nomeAlvo} não consegue atacar nem se mover enquanto durar; pra se libertar, precisa testar Destreza (dificuldade ${resultadoAtaque}) no próprio turno.\n${detalheRolagem}`;
    await registrarRolagem({ quem: nomeAtacante, modificador, resultado: resultadoAtaque, detalhe });
    toast(detalhe);
}

// Melhor entre a Força (atributo) e a perícia Jiu Jitsu (nível) do
// alvo — usado na dificuldade de "Imobilizar (Jiu Jitsu)" (manual:
// "teste disputado de Força ou Jiu Jitsu", ver MANOBRA_IMOBILIZAR_JIUJITSU
// em dados-manual.js). Mesma convenção do resto do sistema pra "teste
// disputado" (10 + o melhor dos dois valores do alvo). NPC "rápido"
// (sem mini-ficha detalhada) não tem Força cadastrada — usa Constituição
// como aproximação, igual resolverAgarrar já faz, e não tem perícia
// Jiu Jitsu pra comparar.
async function calcularMelhorForcaOuJiuJitsuAlvo(alvoTipo, alvoRefId) {
    const alvo = await carregarAlvo(alvoTipo, alvoRefId);
    if (!alvo) return -1;
    if (!alvo.ficha) return Math.max(Number(alvo.raw.constituicao) || 0, -1);
    return Math.max(atributoPrimarioEfetivo(alvo.ficha.dados, "forca", alvo.modificadores), modPericiaDoAlvo(alvo, "Jiu Jitsu"));
}

// Verifica se o alvo já tem a perícia Jiu Jitsu treinada (nível > 0) —
// usado no bônus de dano base da manobra Derrubar (manual: "Ao derrubar
// alguém que NÃO TENHA Jiu Jitsu [...]", ver danoQuedaJiuJitsu em
// dados-manual.js e o hook em resolverDerrubar).
async function alvoTemJiuJitsuTreinado(alvoTipo, alvoRefId) {
    if (alvoTipo === "ficha") {
        const snap = await get(ref(db, caminhoMesa(`fichas/${alvoRefId}`)));
        if (!snap.exists()) return false;
        const fichaAlvo = normalizarFicha(snap.val());
        const entrada = Object.values(fichaAlvo.pericias || {}).find(p => p.nome === "Jiu Jitsu");
        return !!(entrada && Number(entrada.nivel) > 0);
    }
    const snap = await get(ref(db, caminhoMesa(`npcs/${alvoRefId}`)));
    if (!snap.exists()) return false;
    const npc = snap.val();
    if (!npc.modoDetalhado || !npc.periciasNpc) return false;
    const entrada = Object.values(npc.periciasNpc).find(p => p.nome === "Jiu Jitsu");
    return !!(entrada && Number(entrada.nivel) > 0);
}

// "Imobilizar (Jiu Jitsu)" (Jiu Jitsu nível 2, manual pg. 22 — ver
// MANOBRA_IMOBILIZAR_JIUJITSU em dados-manual.js): mesmo espírito do
// resolverImobilizar (CQC) logo acima — reaproveita a MESMA mecânica de
// status (definirImobilizado/soltarImobilizado, badges, bloqueio em
// resolverAtaque) — só muda a rolagem/dificuldade (ver
// calcularMelhorForcaOuJiuJitsuAlvo acima) e, com sucesso e Jiu Jitsu
// nível 3+, a opção de Desacordar o alvo em vez de só imobilizar.
export async function resolverImobilizarJiuJitsu(nomeBase, modificador, nivelJJ, participante, desacordar) {
    const consumo = checarConsumoDeAcao(false);
    if (!consumo) return;
    const participanteIdParaGastarAcao = consumo.participanteId;

    const nomeAtacante = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || "Jogador";
    const meuPid = pidDaFichaAberta();
    const brutoAtaque = rolarD20();
    const resultadoAtaque = brutoAtaque + modificador;

    let dificuldade, nomeAlvo;
    try {
        const melhorDoAlvo = await calcularMelhorForcaOuJiuJitsuAlvo(participante.tipo, participante.refId);
        dificuldade = 10 + melhorDoAlvo;
        if (participante.tipo === "ficha") {
            const snap = await get(ref(db, caminhoMesa(`fichas/${participante.refId}`)));
            if (!snap.exists()) { toast("Ficha do alvo não encontrada (pode ter sido removida).", "erro"); return; }
            nomeAlvo = (snap.val().config && snap.val().config.nomeExibicao) || participante.nome;
        } else {
            const snap = await get(ref(db, caminhoMesa(`npcs/${participante.refId}`)));
            if (!snap.exists()) { toast("NPC alvo não encontrado (pode ter sido removido).", "erro"); return; }
            nomeAlvo = snap.val().nome || participante.nome;
        }
        dificuldade += await ajusteDificuldadeManobra(participante, nomeBase);
    } catch (err) {
        console.error(err);
        toast("Falha ao buscar dados do alvo.", "erro");
        return;
    }

    const detalheRolagem = `rolagem: ${brutoAtaque}\nmodificador (${nomeBase}): ${modificador >= 0 ? "+" : ""}${modificador}\nresultado: ${resultadoAtaque}`;
    const conseguiu = resultadoAtaque >= dificuldade;
    const desacordarValido = desacordar && Number(nivelJJ) >= 3;

    if (participanteIdParaGastarAcao) {
        await criarAcaoPendente({
            tipo: "gastar_acao_combate",
            fichaId: estado.fichaAtualId,
            nomeJogador: nomeAtacante,
            detalhe: `${nomeAtacante} tentou Imobilizar (Jiu Jitsu) ${nomeAlvo} e quer gastar 1 ação do turno.\n${detalheRolagem}`,
            payload: { participanteId: participanteIdParaGastarAcao, ehArmaFogo: false }
        });
        toast("Gasto de ação enviado pro Mestre aprovar.");
    }

    if (!conseguiu) {
        const detalhe = `${nomeAtacante} tentou Imobilizar (Jiu Jitsu) ${nomeAlvo} (${nomeBase}). ERRO — vs. dificuldade ${dificuldade}.\n${detalheRolagem}`;
        await registrarRolagem({ quem: nomeAtacante, modificador, resultado: resultadoAtaque, detalhe });
        toast(detalhe, "erro");
        return;
    }

    if (meuPid && desacordarValido) {
        await definirDesacordado(participante._pid, meuPid, nomeAtacante);
        const detalhe = `${nomeAtacante} venceu o teste disputado e DESACORDOU ${nomeAlvo} (${nomeBase}, Jiu Jitsu nível ${nivelJJ}) — vs. dificuldade ${dificuldade}. ${nomeAlvo} está inconsciente: não age nem se defende, e não tem teste pra se libertar sozinho — só o Mestre pode acordá-lo.\n${detalheRolagem}`;
        await registrarRolagem({ quem: nomeAtacante, modificador, resultado: resultadoAtaque, detalhe });
        toast(detalhe);
        return;
    }

    if (meuPid) {
        await definirImobilizado(participante._pid, meuPid, nomeAtacante, resultadoAtaque);
    }
    const detalhe = `${nomeAtacante} IMOBILIZOU ${nomeAlvo} (${nomeBase}, Jiu Jitsu nível ${nivelJJ}) — vs. dificuldade ${dificuldade}. ${nomeAlvo} não consegue atacar nem se mover enquanto durar; pra se libertar, precisa testar Destreza (dificuldade ${resultadoAtaque}) no próprio turno.\n${detalheRolagem}`;
    await registrarRolagem({ quem: nomeAtacante, modificador, resultado: resultadoAtaque, detalhe });
    toast(detalhe);
}

// "Quebrar ossos" (Jiu Jitsu níveis 4/5, manual pg. 22 — ver
// MANOBRA_QUEBRAR_OSSOS_JIUJITSU/danoQuebrarOssosJiuJitsu em
// dados-manual.js): sem rolagem — é automático contra quem você já
// está Imobilizando (ver abrirModalQuebrarOssosJJ). Aplica o dano
// (Destreza C/B) direto com aplicarDano (mesmo helper do bônus de dano
// do CQC nível 2 em resolverDerrubar) e registra o status ossosQuebrados
// (ver definirOssosQuebrados em mestre.js) só pra exibir a nota da
// penalidade — o Mestre decide como aplicar "-X em qualquer ação
// física" nos testes seguintes da vítima.
export async function resolverQuebrarOssosJiuJitsu(nivelJJ, participante, membroInferior) {
    const consumo = checarConsumoDeAcao(false);
    if (!consumo) return;
    const participanteIdParaGastarAcao = consumo.participanteId;

    const nomeAtacante = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || "Jogador";
    const info = danoQuebrarOssosJiuJitsu(nivelJJ);
    if (!info) { toast("Jiu Jitsu nível 4+ é necessário pra Quebrar ossos.", "erro"); return; }

    const destrezaAtacante = atributoPrimarioEfetivo(estado.fichaAtual.dados, "destreza", modificadoresAtuais());
    const dano = calcularDanoTotalArma({ danoBase: 0, escalaMult: info.escalaMult }, destrezaAtacante);

    let resultadoDano, nomeAlvo;
    try {
        resultadoDano = await aplicarDano(participante.tipo, participante.refId, dano, "contusao", null);
        nomeAlvo = resultadoDano.nomeAlvo;
    } catch (err) {
        console.error(err);
        toast("Falha ao aplicar dano no alvo.", "erro");
        return;
    }

    if (participanteIdParaGastarAcao) {
        await criarAcaoPendente({
            tipo: "gastar_acao_combate",
            fichaId: estado.fichaAtualId,
            nomeJogador: nomeAtacante,
            detalhe: `${nomeAtacante} usou Quebrar ossos em ${nomeAlvo} e quer gastar 1 ação do turno.`,
            payload: { participanteId: participanteIdParaGastarAcao, ehArmaFogo: false }
        });
        toast("Gasto de ação enviado pro Mestre aprovar.");
    }

    await definirOssosQuebrados(participante._pid, {
        pontosPenalidade: info.pontosPenalidade,
        membroInferior: membroInferior && Number(nivelJJ) >= 5,
        porNome: nomeAtacante
    });

    const notaMembro = (membroInferior && Number(nivelJJ) >= 5)
        ? " Atingiu um membro inferior: impossibilita correr (se ambas as pernas forem quebradas, só dá pra se arrastar, testando Tolerância dificuldade 15)."
        : "";
    const detalhe = `${nomeAtacante} QUEBROU OSSOS de ${nomeAlvo} (Jiu Jitsu nível ${nivelJJ}, ${info.label}): +${dano} de dano contundente — ${resultadoDano.reducao} (redução) = ${resultadoDano.danoFinal} aplicado, PV restante: ${resultadoDano.novoPv}. Reduz em ${info.pontosPenalidade} ponto(s) qualquer ação física da vítima enquanto durar (a critério do Mestre).${notaMembro}`;
    await registrarRolagem({ quem: nomeAtacante, modificador: 0, resultado: dano, detalhe });
    toast(detalhe);
}
