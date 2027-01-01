// CHUVA DE NEON — manobras-distancia (recortado do antigo ficha.js)
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, get } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { caminhoMesa } from "../base/mesa.js?v=20270101-concentracao1";
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { atributoPrimarioEfetivo, modificadoresOcasionaisDoAlvo } from "../ficha/regras-modificadores.js?v=20270101-concentracao1";
import { rolarD20 } from "../base/regras-rolagem.js?v=20270101-concentracao1";
import { calcularDificuldadeDefesaJogador, calcularDanoTotalArma } from "./regras-ataque.js?v=20270101-concentracao1";
import { carregarAlvo } from "./alvo.js?v=20270101-concentracao1";
import { registrarRolagem } from "../ficha/calendario.js?v=20270101-concentracao1";
import { aplicarDano } from "../mestre/dano-cura.js?v=20270101-concentracao1";
import { criarAcaoPendente } from "../mestre/pedidos-mestre.js?v=20270101-concentracao1";
import { definirDerrubado, soltarImobilizado, definirAlcanceLimitado, soltarAlcanceLimitado } from "../mestre/combate-condicoes.js?v=20270101-concentracao1";
import { toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { modificadoresAtuais, penalidadeTestesAtual } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { abrirModalDeltaOcasionais } from "../pericias/ocasiao-especial.js?v=20270101-concentracao1";
import { ajusteDificuldadeManobra } from "./manobras-corpo-a-corpo.js?v=20270101-concentracao1";
import { calcularMelhorModCorpoACorpoParticipante, combateComIniciativaAtivo, pidDaFichaAberta, checarConsumoDeAcao } from "./turnos-travas.js?v=20270101-concentracao1";


// Destreza, dif igual ao valor do agente CQC no teste de [Imobilizar]").
// Mesma lógica de ação do "Levantar" (tentarLevantarDerrubado): só no
// próprio turno de quem está imobilizado, gasta 1 ação. Diferente de
// Levantar, aqui tem uma rolagem de verdade (Destreza, o ATRIBUTO
// puro — o manual não pede uma perícia) contra a dificuldade guardada
// em definirImobilizado.
export async function tentarLibertarImobilizado(participanteId) {
    if (!combateComIniciativaAtivo()) {
        await soltarImobilizado(participanteId);
        toast("Livrou-se do Imobilizado.");
        return;
    }
    if (estado.combateAtivoCache.turnoAtual !== participanteId) {
        toast("Só é possível tentar se libertar no próprio turno.", "erro");
        return;
    }
    const p = estado.combateAtivoCache.participantes[participanteId];
    const statusImobilizado = p && p.imobilizado;
    if (!statusImobilizado || !statusImobilizado.ativo) return;
    if (Number(p.acoes) <= 0) {
        toast("Sem ações restantes neste turno pra tentar se libertar.", "erro");
        return;
    }

    const dificuldade = Number(statusImobilizado.dificuldadeEscape) || 10;
    const modDestreza = Number(estado.fichaAtual?.dados?.destreza) || 0;
    const penalidade = penalidadeTestesAtual();
    // Ocasião Especial (ver abrirModalDeltaOcasionais acima): teste de
    // Destreza (atributo:destreza) pra se libertar — mesma checagem de
    // qualquer outra rolagem, antes de gastar o d20.
    const ocasionaisLibertar = modificadoresOcasionaisDoAlvo(estado.fichaAtual, "atributo:destreza");
    const { confirmado, delta: deltaOcasionalLibertar } = await abrirModalDeltaOcasionais("Destreza — Libertar-se do Imobilizado", ocasionaisLibertar);
    if (!confirmado) return;
    const bruto = rolarD20();
    const modTotal = modDestreza + penalidade + deltaOcasionalLibertar;
    const resultado = bruto + modTotal;
    const detalheRolagem = `rolagem: ${bruto}\nDestreza: ${modDestreza >= 0 ? "+" : ""}${modDestreza}${penalidade ? ` ${penalidade >= 0 ? "+" : ""}${penalidade} (penalidade de saúde/energia)` : ""}\nresultado: ${resultado}`;
    const conseguiu = resultado >= dificuldade;

    const nomeJogador = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || "Jogador";
    await criarAcaoPendente({
        tipo: "gastar_acao_combate",
        fichaId: estado.fichaAtualId,
        nomeJogador,
        detalhe: `${nomeJogador} testou Destreza pra se libertar do Imobilizado e quer gastar 1 ação do turno.\n${detalheRolagem}`,
        payload: { participanteId, ehArmaFogo: false }
    });

    if (conseguiu) {
        await soltarImobilizado(participanteId);
        const detalhe = `${nomeJogador} testou Destreza vs. dificuldade ${dificuldade} e se LIBERTOU do Imobilizado.\n${detalheRolagem}`;
        await registrarRolagem({ quem: nomeJogador, modificador: modTotal, resultado, detalhe });
        toast(detalhe);
    } else {
        const detalhe = `${nomeJogador} testou Destreza vs. dificuldade ${dificuldade} e continua Imobilizado.\n${detalheRolagem}`;
        await registrarRolagem({ quem: nomeJogador, modificador: modTotal, resultado, detalhe });
        toast(detalhe, "erro");
    }
}

// Arremessar (CQC nível 3+, manual pg. 23, dentro de "Esfaquear e
// Arremessar"): arremessa o alvo escolhido (não uma arma) — SEMPRE um
// único alvo recebe dano/teste de Derrubar. "Para cada inimigo a mais
// até um máximo de 3, você recebe modificador +1 para arremessá-los ou
// derrubá-los" — interpretado como bônus por combatentes adicionais na
// cena (até +2, pra um total de "até 3" contando o próprio alvo),
// aplicado ao teste contra o único alvo, não como múltiplos alvos
// atingidos simultaneamente. Reaproveita a dificuldade -1 do nível 3
// (já embutida no "9 +" abaixo em vez de "10 +"). Dano escala com
// FORÇA [escala C] (manual: "Arremessar causa Força C") e é tratado
// como contusão, igual qualquer golpe desarmado — não há arma nem tipo
// de dano extra envolvido. O acerto ainda testa Derrubar contra o
// alvo, com dificuldade +2 (mais difícil que o Derrubar corpo a corpo
// comum), usando a mesma infraestrutura de definirDerrubado/
// resolverDerrubar.
export async function resolverArremessar(nomePericia, modificadorBase, alvoId, bonusPorAlvoExtra, reducaoAcertar) {
    const consumo = checarConsumoDeAcao(true); // Arremessar só rola CQC (MANOBRA_ARREMESSAR_CQC)
    if (!consumo) return;
    const participanteIdParaGastarAcao = consumo.participanteId;

    const nomeAtacante = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || "Jogador";
    const meuPid = pidDaFichaAberta();
    const modificadorAtaque = modificadorBase + bonusPorAlvoExtra;
    const forcaAtacante = atributoPrimarioEfetivo(estado.fichaAtual.dados, "forca", modificadoresAtuais());
    const danoArremesso = calcularDanoTotalArma({ danoBase: 0, escalaMult: 2 }, forcaAtacante); // escala C = 2x Força
    const tipoDanoKey = "contusao"; // arremessa o alvo, não uma arma — dano de impacto

    if (participanteIdParaGastarAcao) {
        await criarAcaoPendente({
            tipo: "gastar_acao_combate",
            fichaId: estado.fichaAtualId,
            nomeJogador: nomeAtacante,
            detalhe: `${nomeAtacante} arremessou um alvo e quer gastar 1 ação${consumo.extraCQC ? " EXTRA de CQC (nível 5)" : ""} do turno.`,
            payload: { participanteId: participanteIdParaGastarAcao, extraCQC: consumo.extraCQC, ehArmaFogo: false }
        });
        toast("Gasto de ação enviado pro Mestre aprovar.");
    }

    const participante = estado.combateAtivoCache.participantes && estado.combateAtivoCache.participantes[alvoId];
    if (!participante) { toast("Alvo inválido — pode ter saído do combate.", "erro"); return; }

    let dificuldade, nomeAlvo, constituicaoAlvo = 0, ajusteExtra = 0;
    try {
        const alvo = await carregarAlvo(participante.tipo, participante.refId);
        if (!alvo) { toast(`${participante.nome}: alvo não encontrado.`, "erro"); return; }
        nomeAlvo = (alvo.ficha && alvo.ficha.config && alvo.ficha.config.nomeExibicao) || alvo.raw.nome || participante.nome;
        if (alvo.ficha) {
            dificuldade = 9 + calcularDificuldadeDefesaJogador(alvo.ficha.dados, "agilidade", alvo.modificadores, 0); // 10 base -1 (CQC nível 3)
            constituicaoAlvo = calcularDificuldadeDefesaJogador(alvo.ficha.dados, "constituicao", alvo.modificadores, 0);
        } else {
            dificuldade = 9 + (Number(alvo.raw.agilidade) || 0);
            constituicaoAlvo = Number(alvo.raw.constituicao) || 0;
        }
        const ajuste = await ajusteDificuldadeManobra({ ...participante, _reducaoAcertar: reducaoAcertar }, nomePericia);
        dificuldade += ajuste;
        ajusteExtra = ajuste;
    } catch (err) {
        console.error(err);
        toast(`${participante.nome}: falha ao buscar dados do alvo.`, "erro");
        return;
    }

    const brutoAtaque = rolarD20();
    const resultadoAtaque = brutoAtaque + modificadorAtaque;
    const notaBonus = bonusPorAlvoExtra ? ` (base ${modificadorBase >= 0 ? "+" : ""}${modificadorBase} +${bonusPorAlvoExtra} por combatente adicional)` : "";
    if (resultadoAtaque < dificuldade) {
        const detalhe = `${nomeAtacante} ARREMESSOU (CQC nível 3+) ${nomeAlvo} — ERRO (${brutoAtaque}+${modificadorAtaque}=${resultadoAtaque} vs. dificuldade ${dificuldade})${notaBonus}.`;
        await registrarRolagem({ quem: nomeAtacante, modificador: modificadorAtaque, resultado: "erro", detalhe });
        toast(detalhe, "erro");
        return;
    }

    let resultadoDano;
    try {
        resultadoDano = await aplicarDano(participante.tipo, participante.refId, danoArremesso, tipoDanoKey, null);
    } catch (err) {
        console.error(err);
        toast(`${nomeAlvo}: ACERTO (${resultadoAtaque} vs. ${dificuldade}), mas falhou ao aplicar o dano — resolva manualmente.`, "erro");
        return;
    }

    // Teste de Derrubar embutido (dificuldade +2) — só se o arremesso acertou.
    const dificuldadeDerrubar = 10 + constituicaoAlvo + 2 + ajusteExtra;
    const brutoDerrubar = rolarD20();
    const resultadoDerrubar = brutoDerrubar + modificadorAtaque;
    let notaDerrubar;
    if (resultadoDerrubar >= dificuldadeDerrubar) {
        await definirDerrubado(alvoId, meuPid, nomeAtacante);
        notaDerrubar = ` DERRUBADO (${brutoDerrubar}+${modificadorAtaque}=${resultadoDerrubar} vs. ${dificuldadeDerrubar}).`;
    } else {
        notaDerrubar = ` não derrubou (${brutoDerrubar}+${modificadorAtaque}=${resultadoDerrubar} vs. ${dificuldadeDerrubar}).`;
    }

    const detalhe = `${nomeAtacante} ARREMESSOU (CQC nível 3+) ${nomeAlvo} — ACERTO (${resultadoAtaque} vs. ${dificuldade})${notaBonus} — dano ${danoArremesso}, ${resultadoDano.reducao} de redução = ${resultadoDano.danoFinal} aplicado, PV restante ${resultadoDano.novoPv}.${notaDerrubar}`;
    await registrarRolagem({ quem: nomeAtacante, modificador: modificadorAtaque, resultado: resultadoAtaque, detalhe });
    toast(detalhe);
}

// Delimitar alcance (manual): teste vs. "11 + perícia corpo a corpo do
// alvo" (usa a MELHOR das perícias corpo a corpo/arma branca do alvo —
// ver calcularMelhorModCorpoACorpoParticipante). Sucesso trava a vítima
// num único alcance (ver verificarAlcanceLimitado em resolverAtaque).
export async function resolverDelimitarAlcance(nomePericia, modificador, alcanceEscolhido, participante) {
    const consumo = checarConsumoDeAcao(nomePericia === "CQC");
    if (!consumo) return;
    const participanteIdParaGastarAcao = consumo.participanteId;

    const nomeAtacante = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || "Jogador";
    const meuPid = pidDaFichaAberta();
    const brutoAtaque = rolarD20();
    const resultadoAtaque = brutoAtaque + modificador;

    let dificuldade, nomeAlvo;
    try {
        const melhorPericiaAlvo = await calcularMelhorModCorpoACorpoParticipante(participante.tipo, participante.refId);
        dificuldade = 11 + melhorPericiaAlvo;
        if (participante.tipo === "ficha") {
            const snap = await get(ref(db, caminhoMesa(`fichas/${participante.refId}`)));
            nomeAlvo = (snap.exists() && snap.val().config && snap.val().config.nomeExibicao) || participante.nome;
        } else {
            const snap = await get(ref(db, caminhoMesa(`npcs/${participante.refId}`)));
            nomeAlvo = (snap.exists() && snap.val().nome) || participante.nome;
        }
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
            detalhe: `${nomeAtacante} tentou Delimitar o alcance (${alcanceEscolhido}) de ${nomeAlvo} e quer gastar 1 ação${consumo.extraCQC ? " EXTRA de CQC (nível 5)" : ""} do turno.\n${detalheRolagem}`,
            payload: { participanteId: participanteIdParaGastarAcao, extraCQC: consumo.extraCQC, ehArmaFogo: false }
        });
        toast("Gasto de ação enviado pro Mestre aprovar.");
    }

    if (!conseguiu) {
        const detalhe = `${nomeAtacante} tentou Delimitar o alcance de ${nomeAlvo} (${nomePericia}). ERRO — vs. dificuldade ${dificuldade}.\n${detalheRolagem}`;
        await registrarRolagem({ quem: nomeAtacante, modificador, resultado: resultadoAtaque, detalhe });
        toast(detalhe, "erro");
        return;
    }

    await definirAlcanceLimitado(participante._pid, { valor: alcanceEscolhido, pontuacao: resultadoAtaque, porPid: meuPid, porNome: nomeAtacante });
    const detalhe = `${nomeAtacante} DELIMITOU o alcance de ${nomeAlvo} pra ${alcanceEscolhido} (${nomePericia}) — vs. dificuldade ${dificuldade}. ${nomeAlvo} só consegue usar golpes de alcance ${alcanceEscolhido} (Médio sempre passa, com metade do dano, se não for o escolhido).\n${detalheRolagem}`;
    await registrarRolagem({ quem: nomeAtacante, modificador, resultado: resultadoAtaque, detalhe });
    toast(detalhe);
}

// Retomar alcance (manual): dificuldade fixa = pontuação do teste de
// Delimitar alcance que travou a vítima (já guardada em
// participante.alcanceLimitado.pontuacao — sem precisar buscar nada,
// vem direto do combateAtivo).
export async function resolverRetomarAlcance(nomePericia, modificador, participante) {
    if (!participante.alcanceLimitado || !participante.alcanceLimitado.ativo) {
        toast(`${participante.nome} não está com o alcance limitado.`, "erro");
        return;
    }
    const consumo = checarConsumoDeAcao(nomePericia === "CQC");
    if (!consumo) return;
    const participanteIdParaGastarAcao = consumo.participanteId;

    const nomeAtacante = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || "Jogador";
    const nomeAlvo = participante.nome;
    const brutoAtaque = rolarD20();
    const resultadoAtaque = brutoAtaque + modificador;
    const dificuldade = Number(participante.alcanceLimitado.pontuacao) || 0;
    const detalheRolagem = `rolagem: ${brutoAtaque}\nmodificador de perícia: ${modificador >= 0 ? "+" : ""}${modificador}\nresultado: ${resultadoAtaque}`;
    const conseguiu = resultadoAtaque >= dificuldade;

    if (participanteIdParaGastarAcao) {
        await criarAcaoPendente({
            tipo: "gastar_acao_combate",
            fichaId: estado.fichaAtualId,
            nomeJogador: nomeAtacante,
            detalhe: `${nomeAtacante} tentou Retomar o alcance de ${nomeAlvo} e quer gastar 1 ação${consumo.extraCQC ? " EXTRA de CQC (nível 5)" : ""} do turno.\n${detalheRolagem}`,
            payload: { participanteId: participanteIdParaGastarAcao, extraCQC: consumo.extraCQC, ehArmaFogo: false }
        });
        toast("Gasto de ação enviado pro Mestre aprovar.");
    }

    if (!conseguiu) {
        const detalhe = `${nomeAtacante} tentou Retomar o alcance de ${nomeAlvo} (${nomePericia}). ERRO — vs. dificuldade ${dificuldade}.\n${detalheRolagem}`;
        await registrarRolagem({ quem: nomeAtacante, modificador, resultado: resultadoAtaque, detalhe });
        toast(detalhe, "erro");
        return;
    }

    await soltarAlcanceLimitado(participante._pid);
    const detalhe = `${nomeAtacante} RETOMOU o alcance de ${nomeAlvo} (${nomePericia}) — vs. dificuldade ${dificuldade}. Limitação de alcance removida.\n${detalheRolagem}`;
    await registrarRolagem({ quem: nomeAtacante, modificador, resultado: resultadoAtaque, detalhe });
    toast(detalhe);
}
