// CHUVA DE NEON — resolver-ataque-etapas (partes de resolverAtaque)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { cobraKaiCriticoAutomatico, ignorarArmaduraForcaBruta, penalidadeEsquivarContraForcaBruta, bloqueioContraForcaBruta, bonusCQC1x1, ehFacaOuAdaga, bonusCQCFacaAdaga, modificadorRecuo, baseDificuldadeAtaque, alvoTemArteMarcialTreinada, ESCALAS_ARMA, buscarPericiaPorNome, TIPOS_DANO, PERICIAS_ARMA_BRANCA, ehDanoPerfurante, localMiraPorKey, ehDanoCortante, ehDanoContundente } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { atributoPrimarioEfetivo, somaModificadoresPara, calcularDerivados } from "../ficha/regras-modificadores.js?v=20270101-concentracao1";
import { modificadoresAtuais } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { combateComIniciativaAtivo, pidDaFichaAberta } from "../combate/turnos-travas.js?v=20270101-concentracao1";
import { proximoNumeroDisparo } from "./ataque-estados.js?v=20270101-concentracao1";
import { carregarAlvo } from "../combate/alvo.js?v=20270101-concentracao1";
import { toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { calcularDificuldadeArmaFogo, atributoDefesaPorPericia, calcularDificuldadeDefesaJogador, calcularDanoDesarmado, calcularDanoTotalArma } from "../combate/regras-ataque.js?v=20270101-concentracao1";
import { abrirReacaoPendente } from "../mestre/combate-reacao.js?v=20270101-concentracao1";
import { testarSangramento, registrarFeridasDeSangramento, testarSangramentoProfundo } from "../mestre/sangramento-status.js?v=20270101-concentracao1";
import { criarFerida } from "../saude/regras-saude.js?v=20270101-concentracao1";
import { dificuldadeDesmaio, DIFICULDADE_BASE_DESMAIO } from "../base/regras-rolagem.js?v=20270101-concentracao1";
import { golpeDilacera, deveTestarSangramentoProfundo } from "../saude/regras-estado.js?v=20270101-concentracao1";
import { chanceFeridaPorDano } from "../saude/regras-ferimentos.js?v=20270101-concentracao1";
import { despacharEfeitosQuimicos } from "../saude/drogas-medicamentos.js?v=20270101-concentracao1";

export async function prepararModificadoresAtaque({ it, opcoes, nomePericia, armaConfig, ehFogo }) {
  const situacional = ehFogo ? (opcoes.situacional || {}) : {};
    const MOD_MOVIMENTO = { alvoMovimento: -2, alvoCarro: -3, ambosMovimento: -4 };
    const modMovimentoAtaque = MOD_MOVIMENTO[situacional.movimento] || 0;
    const modEscuroAtaque = situacional.escuro ? -5 : 0;
    const combatentesAdicionais = Math.max(0, Number(situacional.combatentesAdicionais) || 0);
    const difCombatentes = combatentesAdicionais * 1;
    const queimaRoupaAgarrado = !!situacional.queimaRoupa;
    const notasSituacionaisLista = [];
    if (situacional.movimento === "alvoMovimento") notasSituacionaisLista.push(`alvo em movimento (${modMovimentoAtaque})`);
    if (situacional.movimento === "alvoCarro") notasSituacionaisLista.push(`alvo em carro em movimento (${modMovimentoAtaque})`);
    if (situacional.movimento === "ambosMovimento") notasSituacionaisLista.push(`ambos em movimento (${modMovimentoAtaque})`);
    if (situacional.escuro) notasSituacionaisLista.push(`escuro/mira às cegas (${modEscuroAtaque} no ataque)`);
    if (combatentesAdicionais > 0) notasSituacionaisLista.push(`+${difCombatentes} na dificuldade (${combatentesAdicionais} combatente${combatentesAdicionais > 1 ? "s" : ""} indesejado${combatentesAdicionais > 1 ? "s" : ""} na linha de tiro)`);
    if (queimaRoupaAgarrado) notasSituacionaisLista.push("queima-roupa em alvo dominado/agarrado: dano quadruplicado");

    // CQC (manual pg. 20-21): nível da perícia do atacante, usado pros
    // bônus abaixo — independe de qual perícia está sendo rolada NESTE
    // golpe (ver bonusCQCFacaAdaga, que vale mesmo golpeando de Lâminas
    // Curtas). "1x1" = só o atacante e mais um participante cadastrados
    // no Gerenciador de Combate com iniciativa ativa.
    const entradaCQC = Object.entries(estado.fichaAtual.pericias || {}).find(([, p]) => p.nome === "CQC");
    const nivelCQC = entradaCQC ? (Number(entradaCQC[1].nivel) || 0) : 0;
    // Karatê Cobra Kai (manual pg. 22): "No nível 5 todos os ataques
    // desarmados são críticos" — só vale pra golpe desarmado ROLADO COM
    // a perícia Karatê Cobra Kai (mesma leitura usada pro dano máximo
    // sem rolar em calcularEspecificidadeGolpe/danoMaximoSemRolar).
    // Aplicado mais abaixo, assim que o ataque é confirmado como
    // acerto — ver cobraKaiCriticoAutomatico em dados-manual.js.
    const entradaCobraKai = Object.entries(estado.fichaAtual.pericias || {}).find(([, p]) => p.nome === "Karatê Cobra Kai");
    const nivelCobraKai = entradaCobraKai ? (Number(entradaCobraKai[1].nivel) || 0) : 0;
    const cobraKaiCriticoElegivel = armaConfig.desarmado && nomePericia === "Karatê Cobra Kai" && cobraKaiCriticoAutomatico(nivelCobraKai);
    // Força Bruta (manual pg. 22): efeitos defensivos (ignora armadura,
    // bloqueio menos eficaz, penalidade pra esquivar) só valem quando
    // ESTE golpe está sendo rolado com a perícia Força Bruta — mesmo
    // critério já usado pro dano máximo/escala em calcularEspecificidadeGolpe.
    // Repassados pra abrirReacaoPendente pra a reação do alvo (Esquivar/
    // Bloquear) e a redução de armadura em aplicarDano já saírem certos.
    const entradaForcaBruta = Object.entries(estado.fichaAtual.pericias || {}).find(([, p]) => p.nome === "Força Bruta");
    const nivelForcaBrutaAtaque = (armaConfig.desarmado && nomePericia === "Força Bruta" && entradaForcaBruta) ? (Number(entradaForcaBruta[1].nivel) || 0) : 0;
    const forcaAtacanteForcaBruta = atributoPrimarioEfetivo(estado.fichaAtual.dados, "forca", modificadoresAtuais());
    const ignorarArmaduraPontos = ignorarArmaduraForcaBruta(nivelForcaBrutaAtaque, forcaAtacanteForcaBruta);
    const penalidadeEsquivaForcaBruta = penalidadeEsquivarContraForcaBruta(nivelForcaBrutaAtaque);
    const bloqueioForcaBruta = bloqueioContraForcaBruta(nivelForcaBrutaAtaque);
    const numParticipantesCombate = (estado.combateAtivoCache && estado.combateAtivoCache.participantes) ? Object.keys(estado.combateAtivoCache.participantes).length : 0;
    const ehCombate1x1 = combateComIniciativaAtivo() && numParticipantesCombate === 2;
    // Nível 1: +1 EM ROLAGENS DE CQC (só quando a perícia usada pra
    // rolar ESTE golpe é CQC de verdade) contra alvo único 1x1.
    const modCQC1x1 = (nomePericia === "CQC" && ehCombate1x1) ? bonusCQC1x1(nivelCQC) : 0;
    if (modCQC1x1) notasSituacionaisLista.push(`CQC nível ${nivelCQC} — combate 1x1 (+${modCQC1x1})`);
    // Nível 3: faca/adaga golpeia com dificuldade -1 e ganha dano extra
    // de Destreza [escala D] — detectado pelo NOME do item (ver
    // ehFacaOuAdaga), não pela perícia usada pra rolar.
    const bonusCQCFaca = (!armaConfig.desarmado && nomePericia !== "Arremessar" && ehFacaOuAdaga(it.nome)) ? bonusCQCFacaAdaga(nivelCQC) : null;
    if (bonusCQCFaca) notasSituacionaisLista.push(`CQC nível ${nivelCQC} — faca/adaga (dificuldade ${bonusCQCFaca.difAjuste}, dano extra de Destreza)`);

    // Recuo — só disparos de arma de fogo de verdade contam (golpe
    // desarmado nunca é "arma de fogo" mesmo se a perícia usada fosse
    // uma perícia de tiro, o que nem é o caso aqui). idDisparoAtual/chave
    // usam a MESMA convenção de proximoNumeroDisparo, guardados aqui pra
    // dar pra resetar esse contador específico (arma+personagem) assim
    // que o Mestre validar o gasto da ação — ver mais abaixo.
    let modRecuo = 0;
    const idDisparoAtual = estado.modoNpc ? `npc_${estado.npcAtualId}` : estado.fichaAtualId;
    const chaveDisparoAtual = String(it.id || "sem_id");
    if (ehFogo) {
        const numeroDisparo = await proximoNumeroDisparo(it.id);
        modRecuo = modificadorRecuo(armaConfig.recuo, numeroDisparo);
    }
    const modPrecisao = ehFogo ? (Number(armaConfig.precisao) || 0) : 0;
  return { modMovimentoAtaque, modEscuroAtaque, difCombatentes, queimaRoupaAgarrado, notasSituacionaisLista, nivelCQC, cobraKaiCriticoElegivel, ignorarArmaduraPontos, penalidadeEsquivaForcaBruta, bloqueioForcaBruta, modCQC1x1, bonusCQCFaca, modRecuo, idDisparoAtual, chaveDisparoAtual, modPrecisao };
}

export async function calcularDefesaDoAlvo({ it, modificadoresPlanosAtacante, participante, reducaoDificuldadeOcasional, nomePericia, armaConfig, ehFogo, nomeAtacante, difMiraAtual, difCombatentes, notasSituacionaisLista, bonusCQCFaca }) {
  let dificuldade, nomeAlvo, constituicaoAlvo = 0, bonusDefesaAlvo = 0;
    try {
        // Jogador e NPC: mesmo cálculo de defesa (ver alvo.js).
        const alvo = await carregarAlvo(participante.tipo, participante.refId);
        if (!alvo) { toast("Alvo não encontrado (pode ter sido removido).", "erro"); return null; }
        const fichaAlvo = alvo.ficha; // null = NPC "rápido"
        nomeAlvo = (fichaAlvo && fichaAlvo.config && fichaAlvo.config.nomeExibicao) || alvo.raw.nome || participante.nome;
        bonusDefesaAlvo = somaModificadoresPara("dificuldade:defesa", alvo.modificadores);
        // Constituição SEMPRE crua aqui: só alimenta o teste de
        // Sangramento, que nenhum modificador afeta (ver
        // atributoPrimarioEfetivo em regras.js).
        constituicaoAlvo = Number(fichaAlvo ? fichaAlvo.dados.constituicao : alvo.raw.constituicao) || 0;
        if (ehFogo) {
            const percepcaoAtacante = calcularDerivados(estado.fichaAtual.dados, modificadoresPlanosAtacante).secundarios.percepcao.total;
            dificuldade = calcularDificuldadeArmaFogo(armaConfig.dificuldadeAcerto, percepcaoAtacante);
        } else {
            const atributoDefesaChave = atributoDefesaPorPericia(nomePericia);
            const baseDif = baseDificuldadeAtaque(it.nome, nomePericia);
            dificuldade = fichaAlvo
                ? calcularDificuldadeDefesaJogador(fichaAlvo.dados, atributoDefesaChave, alvo.modificadores, baseDif)
                : baseDif + (Number(atributoDefesaChave === "constituicao" ? alvo.raw.constituicao : alvo.raw.agilidade) || 0);
            // Arte marcial vs. Briga de Rua (manual pg. 22).
            if (fichaAlvo && nomePericia === "Briga de Rua" && alvoTemArteMarcialTreinada(fichaAlvo.pericias)) {
                dificuldade += 2;
                notasSituacionaisLista.push(`${nomeAlvo} tem uma arte marcial — Briga de Rua contra arte marcial tem dificuldade +2`);
            }
            // Carga química em Spray (Parte 9): -3 na dificuldade de
            // DEFESA do alvo.
            if (it.quimico && it.quimico.tipoEntrega === "spray") {
                dificuldade -= 3;
                notasSituacionaisLista.push(`Carga em spray de ${it.nome}: -3 na dificuldade de defesa de ${nomeAlvo}`);
            }
        }
    } catch (err) {
        console.error(err);
        toast("Falha ao buscar dados do alvo.", "erro");
        return null;
    }

    // Golpes Mirados: agravante de dificuldade do local escolhido soma
    // em cima da dificuldade normal (de acerto da arma de fogo, ou de
    // defesa do alvo pra corpo a corpo/desarmado).
    dificuldade += difMiraAtual;

    // Modificadores Situacionais Rápidos de Combate à Distância:
    // Combatentes adicionais indesejados na linha de tiro aumentam a
    // dificuldade em 1 por combatente (mais gente no meio = mais difícil
    // acertar só quem se quer). "Escuro"/mira às cegas NÃO mexe mais
    // aqui — virou penalidade direta no ataque (modEscuroAtaque, ver
    // acima, somado em modAtaque) porque é uma dificuldade de QUEM
    // ATIRA enxergar o alvo, não do alvo ser mais fácil de acertar;
    // antes reduzia a dificuldade por engano, o que tinha o efeito
    // contrário do pretendido (favorecia o atacante em vez de
    // penalizar).
    dificuldade += difCombatentes;

    // CQC nível 3: faca/adaga golpeia com dificuldade -1.
    if (bonusCQCFaca) dificuldade += bonusCQCFaca.difAjuste;

    // Derrubar (manual): alvo derrubado tem a dificuldade pra ser
    // acertado diminuída em -3 até se levantar (gastando 1 ação — ver
    // "Levantar" no Gerenciador de Combate).
    const statusDerrubadoAlvo = participante.derrubado;
    if (statusDerrubadoAlvo && statusDerrubadoAlvo.ativo) {
        dificuldade -= 3;
        notasSituacionaisLista.push(`${nomeAlvo} está DERRUBADO (-3 na dificuldade)`);
    }

    // Modificadores de dificuldade (ver regras.js, listaAlvosModificador):
    // reduz a dificuldade pelo lado do ATACANTE (geral "dificuldade:acertar"
    // + o específico da perícia usada nesse golpe, ex.: uma
    // Especialização em Lâminas Curtas cobre ataques de faca) e aumenta
    // pelo lado do ALVO ("dificuldade:defesa" — o quanto ele é difícil
    // de acertar em geral, ex.: uma Vantagem de reflexos).
    const reducaoAcertarAtacante = somaModificadoresPara("dificuldade:acertar", modificadoresPlanosAtacante)
        + somaModificadoresPara(`dificuldade:acertar:pericia:${nomePericia}`, modificadoresPlanosAtacante)
        + reducaoDificuldadeOcasional;
    if (reducaoAcertarAtacante) {
        dificuldade -= reducaoAcertarAtacante;
        notasSituacionaisLista.push(`${reducaoAcertarAtacante > 0 ? "-" : "+"}${Math.abs(reducaoAcertarAtacante)} na dificuldade (modificador de acerto de ${nomeAtacante})`);
    }
    if (bonusDefesaAlvo) {
        dificuldade += bonusDefesaAlvo;
        notasSituacionaisLista.push(`${bonusDefesaAlvo > 0 ? "+" : ""}${bonusDefesaAlvo} na dificuldade (modificador de defesa de ${nomeAlvo})`);
    }
  return { dificuldade, nomeAlvo, constituicaoAlvo };
}

export function calcularDanoDoAtaque({ modificadoresPlanosAtacante, opcoes, nomePericia, statusAgarrado, statusAlcance, verifAlcance, armaConfig, localMira, bonusDanoMiraAtual, queimaRoupaAgarrado, nivelCQC, cobraKaiCriticoElegivel, bonusCQCFaca, brutoAtaque, resultadoAtaque, criticoPositivo, criticoNegativo }) {
  let danoTotal, tipoDanoKey, danoDadoTexto = "";
    if (armaConfig.desarmado) {
        const forcaAtacante = atributoPrimarioEfetivo(estado.fichaAtual.dados, "forca", modificadoresAtuais());
        const danoCalc = calcularDanoDesarmado(forcaAtacante, armaConfig.escalaMult, {
            dadoMultiplicador: armaConfig.dadoMultiplicador,
            danoMaximoSemRolar: armaConfig.danoMaximoSemRolar
        });
        danoTotal = danoCalc.total;
        tipoDanoKey = "contusao";
        danoDadoTexto = danoCalc.dadoMultiplicador > 1
            ? ` [1d${danoCalc.faces}×${danoCalc.dadoMultiplicador}: ${danoCalc.dado}×${danoCalc.dadoMultiplicador}=${danoCalc.dadoTotal} + Força ${danoCalc.bonusEscala}]`
            : ` [1d${danoCalc.faces}: ${danoCalc.dado} + Força ${danoCalc.bonusEscala}]`;
    } else {
        let bonusEscala = 0;
        if (armaConfig.escala) {
            const escalaInfo = ESCALAS_ARMA.find(e => e.key === armaConfig.escala);
            const periciaInfo = buscarPericiaPorNome(nomePericia);
            const valorAtributo = periciaInfo ? atributoPrimarioEfetivo(estado.fichaAtual.dados, periciaInfo.atributo, modificadoresAtuais()) : 0;
            bonusEscala = calcularDanoTotalArma({ danoBase: 0, escalaMult: escalaInfo?.mult }, valorAtributo);
        }
        danoTotal = (Number(armaConfig.danoBase) || 0) + bonusEscala;
        // Dano extra (arma branca — ver montarReducaoDanoChecklist... não,
        // ver campo "Tipo de dano extra" no modal de item): quando o item
        // tem um segundo tipo de dano cadastrado, o jogador escolhe na
        // hora do ataque (select "Tipo de dano" na modal de alvo, ver
        // abrirModalSelecionarAlvo) qual dos dois usar nesse golpe — o
        // valor do dano continua o mesmo, só muda o TIPO (afeta redução
        // de armadura e regras específicas por tipo, ex.: Amputação em
        // corte, Sangramento em perfurante).
        tipoDanoKey = (opcoes.tipoDanoEscolhido === "extra" && armaConfig.tipoDanoExtra)
            ? armaConfig.tipoDanoExtra
            : armaConfig.tipoDano;
    }
    const tipoDanoLabel = TIPOS_DANO.find(t => t.key === tipoDanoKey)?.label || tipoDanoKey || "—";

    // Golpes Mirados (manual): Cabeça a tiro de arma de fogo aumenta o
    // dano em 1/3 — aplicado sobre o dano "base" do golpe, ANTES do
    // Acerto Crítico (que dobra o valor já com esse bônus embutido).
    if (bonusDanoMiraAtual > 0) {
        const bonusMira = Math.floor(danoTotal * bonusDanoMiraAtual);
        danoTotal += bonusMira;
        danoDadoTexto += ` [+${bonusMira} por mirar ${localMira.label}]`;
    }

    // CQC nível 3: golpe com faca/adaga ganha +Destreza [escala D] de
    // dano extra, em cima do dano base da arma.
    if (bonusCQCFaca) {
        const destrezaAtacante = atributoPrimarioEfetivo(estado.fichaAtual.dados, "destreza", modificadoresAtuais());
        const bonusCQCDano = calcularDanoTotalArma({ danoBase: 0, escalaMult: bonusCQCFaca.escalaMultDano }, destrezaAtacante);
        danoTotal += bonusCQCDano;
        danoDadoTexto += ` [+${bonusCQCDano} CQC nível ${nivelCQC} — faca/adaga]`;
    }

    // Modificador Situacional: tiro à queima-roupa contra alvo
    // dominado/agarrado quadruplica o dano do disparo (efeito bruto,
    // aplicado sobre o dano já com bônus de mira embutido, ANTES do
    // Acerto Crítico — se também for crítico, dobra em cima do valor já
    // quadruplicado).
    if (queimaRoupaAgarrado) {
        danoTotal *= 4;
        danoDadoTexto += ` [×4 queima-roupa em alvo dominado/agarrado]`;
    }

    // Alvo genérico "dano" (Vantagem/Item/Especialização — ver
    // listaAlvosModificador em regras.js): bônus/penalidade fixa
    // somada em CIMA de qualquer dano já calculado (desarmado, arma,
    // mira, CQC), ANTES do Acerto Crítico dobrar — igual qualquer
    // outro bônus de dano deste pipeline.
    const bonusDanoGenerico = somaModificadoresPara("dano", modificadoresPlanosAtacante);
    if (bonusDanoGenerico) {
        danoTotal += bonusDanoGenerico;
        danoDadoTexto += ` [${bonusDanoGenerico > 0 ? "+" : ""}${bonusDanoGenerico} dano (Vantagem/Item)]`;
    }

    // Acerto Crítico (manual): dobra o dano do ataque. Aplicado ANTES
    // das reduções de Agarrado/alcance limitado (que também mexem em
    // danoTotal logo abaixo) e ANTES da redução de armadura do alvo
    // (que fica a cargo de aplicarDano) — assim o crítico dobra o dano
    // "bruto" do ataque, e o resto do pipeline de reduções continua
    // valendo normalmente em cima do valor já dobrado.
    let notaCritico = "";
    if (criticoPositivo) {
        danoTotal *= 2;
        notaCritico = cobraKaiCriticoElegivel
            ? " ⚡ ACERTO CRÍTICO (Karatê Cobra Kai nível 5 — todo golpe desarmado acertado é crítico) — dano dobrado!"
            : " ⚡ ACERTO CRÍTICO — dano dobrado!";
    }
    // Falha Crítica (nat 1) que, apesar de tudo, ainda bateu a
    // dificuldade (modificador alto o bastante) — caso raro, mas o
    // manual não isenta o nat 1 de ser sinalizado só porque acertou;
    // fica só como aviso pro Mestre, sem nenhum efeito mecânico aqui
    // (a Falha Crítica não afeta dano/acerto, só pede resolução manual).
    if (criticoNegativo) {
        const motivo = brutoAtaque === 1 ? "d20 natural 1" : `resultado final ${resultadoAtaque}`;
        notaCritico += ` 🔥 (${motivo} — Falha Crítica sinalizada mesmo tendo acertado; resolução a critério do Mestre.)`;
    }

    // Agarrar (manual): dano causado PELA vítima do agarrão é reduzido
    // pela metade enquanto durar — golpes de alcance curto ainda são
    // permitidos (checagem lá em cima), só saem mais fracos. Delimitar
    // alcance: golpe Médio "forçado" pra dentro de outro alcance também
    // sai pela metade (mesma checagem). As duas reduções empilham se as
    // duas condições valerem ao mesmo tempo.
    let notaAgarrado = "";
    if (statusAgarrado && statusAgarrado.ativo) {
        danoTotal = Math.floor(danoTotal / 2);
        notaAgarrado += ` (dano reduzido pela metade — AGARRADO por ${statusAgarrado.porNome})`;
    }
    if (verifAlcance.meioDano) {
        danoTotal = Math.floor(danoTotal / 2);
        notaAgarrado += ` (dano reduzido pela metade — alcance Médio usado "de perto" com alcance limitado a ${statusAlcance.valor})`;
    }
  return { danoTotal, tipoDanoKey, danoDadoTexto, tipoDanoLabel, notaCritico, notaAgarrado };
}

export async function resolverReacaoDoAlvo({ it, participante, nomePericia, armaConfig, ehFogo, nomeAtacante, localMira, notaLocalMira, ignorarArmaduraPontos, penalidadeEsquivaForcaBruta, bloqueioForcaBruta, modAtaque, resultadoAtaque, criticoPositivo, detalheRolagem, dificuldade, nomeAlvo, constituicaoAlvo, notaSituacional, danoTotal, tipoDanoKey, danoDadoTexto, tipoDanoLabel, notaCritico, notaAgarrado }) {
  if (!ehFogo && combateComIniciativaAtivo() && Number(participante.esquivasDisponiveis) > 0) {
        const atacanteTipo = estado.modoNpc ? "npc" : "ficha";
        const atacanteRefId = estado.modoNpc ? estado.npcAtualId : estado.fichaAtualId;
        const atacantePid = pidDaFichaAberta();
        await abrirReacaoPendente({
            participanteId: participante._pid,
            nomeAtacante, nomeAlvo, nomeArma: it.nome,
            danoTotal, tipoDanoKey, tipoDanoLabel, danoDadoTexto,
            criticoPositivo, notaCritico,
            // Dilaceração (item 7 do plano de saúde/complicações) — ver
            // golpeDilacera em regras.js, aplicado em
            // resolverReacaoPendente (mestre.js).
            dilacera: !!armaConfig.dilacera,
            dilaceraEmGolpeNormal: !!armaConfig.dilaceraEmGolpeNormal,
            alvoTipo: participante.tipo, alvoRefId: participante.refId,
            resultadoAtaque, dificuldade, modAtaque,
            // Sempre false neste ponto (golpe de arma de fogo já retornou
            // mais acima) — mantido só por compatibilidade com o que a
            // tela de reação em mestre.js/ficha.js ainda espera receber.
            ehArmaFogo: false,
            // Golpes Mirados (manual): local escolhido, só pra exibir a
            // nota no Log final, e os dados que responderReacaoPendente
            // (mestre.js) precisa pra aplicar a redução de armadura por
            // local e testar Sangramento de golpes perfurantes que
            // atravessaram a reação (esquiva/bloqueio/aparar não anulam
            // o golpe sempre — ver LOCAIS_MIRA em dados-manual.js).
            notaLocalMira,
            localMiraKey: localMira.key,
            localMiraLabel: localMira.label,
            localArmaduraAtual: localMira.localArmadura,
            regraSangramentoLocal: localMira.sangramento,
            constituicaoAlvo,
            nivelArma: it.nivelTag ?? 0,
            // Força Bruta (manual pg. 22): repassa pra responderReacaoPendente
            // (mestre.js) decidir a redução de armadura e o comportamento
            // de Bloquear, e pro botão "Esquivar" aqui em ficha.js aplicar
            // a penalidade no teste de quem está se defendendo.
            ignorarArmaduraPontos,
            penalidadeEsquivaForcaBruta,
            bloqueioForcaBruta,
            // Manual do Aparar: "não é possível aparar ataques de arma
            // branca estando desarmado" — a tela de reação usa isso pra
            // só oferecer perícias de arma branca (não as desarmadas)
            // quando o golpe recebido também veio de uma perícia de
            // arma branca.
            ataqueArmaBranca: PERICIAS_ARMA_BRANCA.includes(nomePericia),
            // Identidade de quem atacou — só usada se o Aparar for bem
            // sucedido, pra saber em quem mirar o contra-ataque imediato
            // (ver definirContraAtaquePendente em mestre.js).
            atacanteTipo, atacanteRefId, atacantePid,
            detalheRolagem, efeitoTexto:
                (armaConfig.efeitoExtra && armaConfig.efeitoExtra.trim()) ? ` Efeito extra: ${armaConfig.efeitoExtra.trim()}.` : "",
            // Carga química (dardo/lâmina envenenada — Parte 6.2 do plano
            // de automação dos materiais químicos): viaja junto na reação
            // pendente pra, se o golpe atravessar (não foi Esquivado/
            // Aparado com sucesso), disparar it.quimico.efeitos no alvo —
            // ver responder() em ficha.js, que lê isso de volta de
            // estado.combateAtivoCache.reacaoPendente depois que
            // responderReacaoPendente (mestre.js) resolver.
            quimicoEfeitos: (it.quimico && Array.isArray(it.quimico.efeitos) && it.quimico.efeitos.length) ? it.quimico.efeitos : null,
            quimicoNomeItem: it.nome
        });
        const detalheAguardando = `${nomeAtacante} atacou ${nomeAlvo} com ${it.nome}. ACERTO! vs. dificuldade ${dificuldade}.${notaLocalMira}${notaSituacional}${notaCritico} Aguardando ${nomeAlvo} decidir entre Esquivar/Bloquear/Aparar/Levar o golpe.${notaAgarrado}\n${detalheRolagem}`;
        toast(detalheAguardando, criticoPositivo ? "critico-acerto" : "ok");
        return null;
    }
  return {  };
}

export async function aplicarEfeitosNoAlvo({ it, participante, nomePericia, armaConfig, ehFogo, nomeAtacante, localMira, criticoPositivo, constituicaoAlvo, danoTotal, tipoDanoKey, resultadoDano, localFerida }) {
  let notaSangramento = "";
    let notaEfeitoLocal = "";
    // Feridas persistentes (ver plano-sistema-saude-ferimentos.txt) — só
    // pra fichas de JOGADOR nesta fase (NPC fica de fora por enquanto).
    // Local salvo na ferida (plano-silhueta-saude.txt, Fase 1; golpes
    // mirados por lado depois disso): "padrao" convertido pra "torso"
    // (mesma convenção já usada pro Sangramento de tiro sem mira, logo
    // abaixo); qualquer outra chave já é o local específico escolhido
    // pelo jogador (braço/perna/mão/pé E ou D) — calculado ANTES de
    // aplicarDano (ver comentário lá em cima, Fase 6), reaproveitado aqui via a
    // mesma variável `localFerida`, sem sortear de novo.
    const criaFeridaHabilitado = danoTotal > 0 && participante.tipo === "ficha";
    // Fase C (plano mestre-tratar-feridas-sangramento): true assim que
    // o sangramento (comum OU profundo, mais abaixo) já garantiu uma
    // ferida de Corte/Perfuração neste golpe — impede o bloco de
    // "chance de ferida por dano" de abrir uma segunda em cima do
    // mesmo golpe.
    let feridaCorteJaGarantida = false;
    if (danoTotal > 0 && (ehFogo || ehDanoPerfurante(tipoDanoKey)) && participante._pid && combateComIniciativaAtivo()) {
        const regraSangramentoAplicavel = ehFogo
            ? (localMira.sangramento || localMiraPorKey("torso").sangramento)
            : (ehDanoPerfurante(tipoDanoKey) && localMira.key !== "padrao" ? localMira.sangramento : null);
        if (regraSangramentoAplicavel) {
            const resultadoSangramento = await testarSangramento(participante._pid, constituicaoAlvo, it.nivelTag, danoTotal, regraSangramentoAplicavel, ehFogo);
            if (resultadoSangramento) notaSangramento = ` ${resultadoSangramento.detalhe}`;
            // Sangrou -> ferida "sangramento" + ferida "corte" garantida
            // (Fase C, via registrarFeridasDeSangramento). Não sangrou E
            // foi tiro -> bala fica alojada (ferida "projetil" —
            // precisa de Remover Projétil antes de poder suturar). Não
            // sangrou e foi corpo a corpo -> resistiu, sem ferida
            // nenhuma.
            if (resultadoSangramento) {
                if (await registrarFeridasDeSangramento(criaFeridaHabilitado, participante._pid, participante.refId, localFerida, `${it.nome} (${nomeAtacante})`, resultadoSangramento)) {
                    feridaCorteJaGarantida = true;
                } else if (criaFeridaHabilitado && ehFogo && !resultadoSangramento.sangramento) {
                    await criarFerida(participante.refId, { tipo: "projetil", local: localFerida, origem: `${it.nome} (${nomeAtacante})` });
                }
            }
        }
    }
    if (danoTotal > 0 && localMira.key !== "padrao") {
        if (ehDanoCortante(tipoDanoKey)) {
            notaEfeitoLocal += ` ⚠️ Golpe cortante mirado em ${localMira.label}: aplica-se a regra de Amputação (resolva com o Mestre).`;
        }
        if (ehDanoContundente(tipoDanoKey) && localMira.key === "cabeca") {
            notaEfeitoLocal += ` ⚠️ Golpe contundente na Cabeça: +4 na dificuldade do teste de Desmaio do alvo — teste de Constituição, dificuldade ${dificuldadeDesmaio(4)} (base ${DIFICULDADE_BASE_DESMAIO} +4 da Cabeça), pra acordar (resolva com o Mestre).`;
        }
    }

    // Dilaceração (item 7 do plano de saúde/complicações) — ver
    // golpeDilacera/deveTestarSangramentoProfundo em regras.js. Roda em
    // cima do dano JÁ aplicado (danoTotal), independente de Golpe
    // Mirado. Sangramento Profundo só entra dentro de combate com
    // iniciativa (é lá que existe "turno" pra decrementar), igual ao
    // Sangramento comum.
    let notaDilaceracao = "";
    if (danoTotal > 0) {
        const dilacerou = golpeDilacera({
            ehExplosao: tipoDanoKey === "explosao",
            danoFinal: danoTotal,
            pvMaximo: resultadoDano.pvMaximo,
            dilacera: !!armaConfig.dilacera,
            dilaceraEmGolpeNormal: !!armaConfig.dilaceraEmGolpeNormal,
            criticoPositivo,
            ehArmaBranca: PERICIAS_ARMA_BRANCA.includes(nomePericia)
        });
        if (dilacerou) {
            notaDilaceracao = " 🩸 DILACEROU!";
            if (participante._pid && combateComIniciativaAtivo() && deveTestarSangramentoProfundo(dilacerou, danoTotal, resultadoDano.pvMaximo)) {
                const resultadoSangramentoProfundo = await testarSangramentoProfundo(participante._pid, constituicaoAlvo, danoTotal);
                if (resultadoSangramentoProfundo) notaDilaceracao += ` ${resultadoSangramentoProfundo.detalhe}`;
                // Fase C.3: Sangramento Profundo/Dilaceração antes não
                // criava ferida nenhuma — agora garante sangramento +
                // corte igual ao Sangramento comum acima, com o mesmo
                // vínculo pra sumir sozinho quando o status expirar
                // (Fase D).
                if (await registrarFeridasDeSangramento(criaFeridaHabilitado, participante._pid, participante.refId, localFerida, `Dilaceração — ${it.nome} (${nomeAtacante})`, resultadoSangramentoProfundo)) {
                    feridaCorteJaGarantida = true;
                }
            }
        }
    }

    // Ferida por dano acima de 1/10 do PV MÁXIMO — regra nova, roda em
    // TODO golpe que causou dano de verdade numa ficha de jogador,
    // mirado ou não (o bloco de Golpe Mirado acima continua exclusivo
    // de golpe mirado, por regra própria do manual). Corte e Perfuração
    // abrem ferida tipo "corte"; Contusão abre ferida tipo "fratura".
    // Chance base de 20% assim que o dano ultrapassa 1/10 do PV máximo
    // do alvo; a cada 1/10 ADICIONAL de dano além desse mínimo, +20% de
    // chance (limite 100%) — ver chanceFeridaPorDano em regras.js. Fase
    // C.2: quando o sangramento deste mesmo golpe já garantiu uma
    // ferida de Corte/Perfuração (feridaCorteJaGarantida), esse bloco
    // NEM rola a chance pro tipo "corte" — só se aplica de novo se
    // fosse "fratura".
    if (criaFeridaHabilitado && (ehFogo || ehDanoPerfurante(tipoDanoKey) || ehDanoCortante(tipoDanoKey) || ehDanoContundente(tipoDanoKey))) {
        const tipoFerida = ehDanoContundente(tipoDanoKey) ? "fratura" : "corte";
        if (tipoFerida === "corte" && feridaCorteJaGarantida) {
            notaEfeitoLocal += ` 🩹 O sangramento deste golpe já garantiu uma ferida de Corte/Perfuração — sem chance adicional.`;
        } else {
            const chance = chanceFeridaPorDano(danoTotal, resultadoDano.pvMaximo);
            if (chance > 0) {
                const rotuloFerida = tipoFerida === "fratura" ? "Fratura" : "Corte/Perfuração";
                const sucessoFerida = (Math.random() * 100) < chance;
                notaEfeitoLocal += sucessoFerida
                    ? ` 🩹 Chance de ferida por dano (${chance}%): ABRIU uma ferida de ${rotuloFerida}.`
                    : ` 🩹 Chance de ferida por dano (${chance}%): não abriu ferida dessa vez.`;
                if (sucessoFerida) {
                    await criarFerida(participante.refId, { tipo: tipoFerida, local: localFerida, origem: `${it.nome} (${nomeAtacante})` });
                }
            }
        }
    }

    // Carga química (dardo/lâmina envenenada — Parte 6.2 do plano de
    // automação dos materiais químicos): golpe atravessou sem passar
    // pela reação pendente (arma de fogo, sem Esquiva/Bloqueio
    // disponível, ou fora de combate com iniciativa) — dispara
    // it.quimico.efeitos DIRETO no alvo que acabou de ser acertado,
    // reaproveitando o mesmo despachante que consumirDroga/área já usam
    // (mesma resolução alvoTipo/alvoId de participante.tipo/refId).
    let notaQuimico = "";
    const efeitosQuimicosArma = (it.quimico && Array.isArray(it.quimico.efeitos)) ? it.quimico.efeitos : [];
    if (efeitosQuimicosArma.length) {
        const resultadoQuimicoArma = await despacharEfeitosQuimicos(participante.tipo, participante.refId, efeitosQuimicosArma, it.nome);
        notaQuimico = ` ☣️ Carga química de ${it.nome}: ${resultadoQuimicoArma.notas.join(" | ")}`;
        if (resultadoQuimicoArma.modificadoresExtras.length) {
            notaQuimico += " (penalidade de duração geral prevista — sem lista de efeitos ativos pra registrar automaticamente num alvo que não é quem atacou; aplique manualmente.)";
        }
    }
  return { notaSangramento, notaEfeitoLocal, notaDilaceracao, notaQuimico };
}
