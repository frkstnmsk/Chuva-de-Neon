// CHUVA DE NEON — resolver-ataque (recortado do antigo abas/inventario.js)
import { prepararModificadoresAtaque, calcularDefesaDoAlvo, calcularDanoDoAtaque, resolverReacaoDoAlvo, aplicarEfeitosNoAlvo } from "./resolver-ataque-etapas.js?v=20270101-concentracao1";
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { penalidadeTestesAtual } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { checarConsumoDeAcao } from "../combate/turnos-travas.js?v=20270101-concentracao1";
import { modificadorDePericiaComPenalidade } from "../pericias/rolagem-testes.js?v=20270101-concentracao1";
import { criarAcaoPendente } from "../mestre/pedidos-mestre.js?v=20270101-concentracao1";
import { aplicarDano } from "../mestre/dano-cura.js?v=20270101-concentracao1";
import { ehArmaDeFogo, TIPOS_DANO, bonusDanoFracaoLocalMira, difModLocalMira, localMiraPorKey, sortearLocalDetalhado } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { rolarD20 } from "../base/regras-rolagem.js?v=20270101-concentracao1";
import { registrarRolagem } from "../ficha/calendario.js?v=20270101-concentracao1";
import { formatarDetalheRolagemAtaque, meuStatusAlcanceLimitado, alcanceDoGolpe, verificarAlcanceLimitado, golpeBloqueadoPorAgarrar, meuStatusAgarrado, meuStatusImobilizado, meuStatusDesacordado, meuStatusDesmaioTemporizado, soltarItemArremessado } from "./ataque-estados.js?v=20270101-concentracao1";

// Fluxo completo de ataque automatizado: rola d20 + perícia do
// atacante (+ Precisão e penalidade de Recuo, se for arma de fogo),
// compara com a dificuldade de acerto (Dificuldade de Acerto da arma de
// fogo − Percepção do atacante, ou base da manobra + Agilidade/Constituição
// do alvo pra corpo a corpo/desarmado — base varia por golpe, ver
// baseDificuldadeAtaque em dados-manual.js), e se acertar, resolve o dano (arma ou
// golpe desarmado) descontando a redução de armadura do alvo — tudo
// registrado numa única linha explícita de ACERTO/ERRO no Log de Dados.
export async function resolverAtaque(it, modificadoresPlanosAtacante, participante, opcoes = {}) {
    const modificadorExtra = opcoes.modificadorExtra || 0;
    // Dificuldade: Acertar em Ocasião Especial (checkbox montado em
    // abrirModalSelecionarAlvo/ficha.js, lido em configurarModalSelecionarAlvo/
    // abas/pericias.js): diferente de modificadorExtra acima (que soma na
    // ROLAGEM), este valor desconta da DIFICULDADE do golpe — junta-se a
    // reducaoAcertarAtacante mais abaixo, junto dos modificadores
    // permanentes de "dificuldade:acertar"/"dificuldade:acertar:pericia:X".
    const reducaoDificuldadeOcasional = opcoes.reducaoDificuldadeOcasional || 0;
    const ehContraAtaque = !!opcoes.ehContraAtaque;
    const ehDisparoAvancarCQC = !!opcoes.ehDisparoAvancarCQC;
    const nomePericia = it.periciaUso;
    if (!nomePericia) { toast("Esta arma não tem perícia vinculada.", "erro"); return; }

    // Desacordado (Jiu Jitsu nível 3, manual): inconsciente — bloqueia
    // TUDO igual Imobilizado, mas sem teste pra se libertar sozinho (só
    // o Mestre "Acorda" pelo Gerenciador de Combate). Verifica antes de
    // tudo, igual Imobilizado logo abaixo.
    const statusDesacordado = meuStatusDesacordado();
    if (statusDesacordado && statusDesacordado.ativo) {
        toast(`Você está DESACORDADO por ${statusDesacordado.porNome} — inconsciente, não consegue agir enquanto durar. Só o Mestre pode te acordar.`, "erro");
        return;
    }

    // Desmaio Temporizado (Parte 5.5 do plano de automação dos materiais
    // químicos — Sedativo nível 2/3/4): mesmo bloqueio de Desacordado
    // acima, mas essa variante acorda SOZINHA quando a contagem zera
    // (ver processarStatusInicioTurno/meuStatusDesmaioTemporizado) — sem
    // precisar do Mestre clicar em "Acordar".
    const statusDesmaioTemporizado = meuStatusDesmaioTemporizado();
    if (statusDesmaioTemporizado) {
        toast(`Você está DESMAIADO por ${statusDesmaioTemporizado.origem || statusDesmaioTemporizado.label || "efeito químico"} — inconsciente por mais ${statusDesmaioTemporizado.turnosRestantes} turno(s), não consegue agir.`, "erro");
        return;
    }

    // Imobilizar (CQC nível 4, manual): "impedindo completamente ataques
    // e movimentação" enquanto durar — diferente de Agarrar, bloqueia
    // QUALQUER golpe (não só alcance médio/longo). Verifica antes de tudo,
    // igual Agarrar.
    const statusImobilizado = meuStatusImobilizado();
    if (statusImobilizado && statusImobilizado.ativo) {
        toast(`Você está IMOBILIZADO por ${statusImobilizado.porNome} — não consegue atacar nem se mover enquanto durar. Teste Destreza no seu turno pra se libertar.`, "erro");
        return;
    }

    // Agarrar (manual): quem está agarrado não consegue golpes de
    // alcance médio/longo — só curto — enquanto durar. Verifica ANTES de
    // gastar qualquer ação (o golpe nem chega a acontecer).
    const statusAgarrado = meuStatusAgarrado();
    if (statusAgarrado && statusAgarrado.ativo && golpeBloqueadoPorAgarrar(it.nome, nomePericia)) {
        toast(`Você está AGARRADO por ${statusAgarrado.porNome} — só dá pra atacar com golpes de alcance curto enquanto isso durar.`, "erro");
        return;
    }

    // Delimitar alcance (manual): golpe de alcance diferente do imposto
    // (e não-Médio) fica bloqueado; Médio sempre passa, mas com dano pela
    // metade — ver verificarAlcanceLimitado. Igual ao Agarrar, verifica
    // antes de gastar a ação.
    const statusAlcance = meuStatusAlcanceLimitado();
    const alcanceGolpe = alcanceDoGolpe(it.nome, nomePericia);
    const verifAlcance = verificarAlcanceLimitado(statusAlcance, alcanceGolpe);
    if (verifAlcance.bloqueado) {
        toast(`Seu alcance está limitado a ${statusAlcance.valor} por ${statusAlcance.porNome} — esse golpe (alcance ${alcanceGolpe}) não pode ser usado. Use "Retomar alcance" pra tirar a limitação.`, "erro");
        return;
    }

    const armaConfig = it.arma || {};
    const ehFogo = ehArmaDeFogo(nomePericia) && !armaConfig.desarmado;

    // Contra-ataque do Aparar é imediato (manual: "pode atacar
    // imediatamente com modificador -1") — não espera o próprio turno
    // nem gasta a ação normal do turno, então pula a trava de
    // "é seu turno?/tem ação sobrando?" que vale pro ataque comum.
    // Disparar e Avançar (CQC nível 4) é igual nesse ponto: a ação já foi
    // reservada do 1º turno na hora de rolar a iniciativa (ver
    // iniciarIniciativaCombate em mestre.js), então os 2 disparos daqui
    // também pulam essa trava — resolverDispararAvancar chama isso 2x.
    //
    // Gasto automático (direto, sem passar pelo Mestre) só é permitido
    // pra golpe corpo a corpo/arma branca (ehFogo === false). Disparo de
    // arma de fogo NUNCA gasta a ação na hora, mesmo sendo o Mestre
    // controlando o NPC que atirou — sempre entra na fila de Ações
    // Pendentes pra ele decidir (ver checarConsumoDeAcao).
    let consumo, participanteIdParaGastarAcao;
    if (ehContraAtaque || ehDisparoAvancarCQC) {
        consumo = { participanteId: null, direto: false };
        participanteIdParaGastarAcao = null;
    } else {
        consumo = checarConsumoDeAcao(nomePericia === "CQC");
        if (!consumo) return;
        participanteIdParaGastarAcao = consumo.participanteId;
    }

    const nomeAtacante = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || "Jogador";

    // Golpes Mirados (manual): local do corpo escolhido pra mirar —
    // todo golpe pode ser mirado (a Cabeça muda de dificuldade e ganha
    // bônus de dano só quando o golpe é especificamente um tiro de arma
    // de fogo — ver LOCAIS_MIRA/difModLocalMira/bonusDanoFracaoLocalMira
    // em dados-manual.js).
    let localMira = localMiraPorKey(opcoes.localMira);
    const difMiraAtual = difModLocalMira(localMira, ehFogo);
    const bonusDanoMiraAtual = bonusDanoFracaoLocalMira(localMira, ehFogo);
    const notaLocalMira = localMira.key !== "padrao"
        ? ` Mirando: ${localMira.label} (dificuldade +${difMiraAtual}${bonusDanoMiraAtual ? `, dano +${Math.round(bonusDanoMiraAtual * 100)}%` : ""}).`
        : "";

    // Modificadores Situacionais Rápidos de Combate à Distância — só
    // fazem sentido (e só aparecem no modal) pra disparo de arma de
    // fogo de verdade. "Movimento" e "Escuro" são modificadores diretos
    // no ATAQUE (somam com modPrecisao/modRecuo/modificadorExtra, igual
    // qualquer outra penalidade de pontaria — mira às cegas prejudica
    // QUEM ATIRA, não facilita o teste; antes "Escuro" reduzia a
    // DIFICULDADE por engano, o que tinha o efeito contrário do
    // pretendido — favorecia o atacante em vez de penalizar); só
    // Combatentes adicionais mexe na DIFICULDADE (aplicado mais abaixo,
    // depois que a dificuldade base/do local mirado é calculada) —
    // mais gente na linha de tiro é um problema de MIRA NO ALVO
    // específico, não da pontaria de quem atira. Tiro à queima-roupa em
    // alvo dominado/agarrado quadruplica o dano (aplicado lá embaixo,
    // junto do resto do pipeline de dano). A lista
    // notasSituacionaisLista/notaSituacional é reaproveitada mais abaixo
    // pros bônus de CQC também (nem todo item dela é "de arma de fogo").
    const r_prepararModificadoresAtaque = await prepararModificadoresAtaque({ it, opcoes, nomePericia, armaConfig, ehFogo });
  let { modMovimentoAtaque, modEscuroAtaque, difCombatentes, queimaRoupaAgarrado, notasSituacionaisLista, nivelCQC, cobraKaiCriticoElegivel, ignorarArmaduraPontos, penalidadeEsquivaForcaBruta, bloqueioForcaBruta, modCQC1x1, bonusCQCFaca, modRecuo, idDisparoAtual, chaveDisparoAtual, modPrecisao } = r_prepararModificadoresAtaque;

    // periciaBase = só perícia + ajustes estruturados (ou -1 se
    // destreinada), SEM o estado de saúde embutido — separado assim pra
    // poder discriminar cada modificador na mensagem do ataque (ver
    // formatarDetalheRolagemAtaque). penalidadeSaude entra depois, soma
    // igual, então modPericia/modAtaque abaixo dão exatamente o mesmo
    // resultado de antes.
    const penalidadeSaude = penalidadeTestesAtual();
    const periciaBase = modificadorDePericiaComPenalidade(nomePericia, estado.fichaAtual.dados, estado.fichaAtual.pericias, modificadoresPlanosAtacante, 0);
    const modPericia = periciaBase + penalidadeSaude;
    const modAtaque = modPericia + modPrecisao + modRecuo + modificadorExtra + modMovimentoAtaque + modEscuroAtaque + modCQC1x1;
    const brutoAtaque = rolarD20();
    const resultadoAtaque = brutoAtaque + modAtaque;
    // Acerto Crítico (manual): o RESULTADO FINAL (d20 + modificadores)
    // precisa bater ou passar de 20 — d20 natural 20 sozinho NÃO garante
    // crítico se os modificadores derrubarem o resultado abaixo de 20
    // (ex.: d20=20, modificador -1, resultado final 19 → acerto normal,
    // não crítico). Dobra o dano do ataque (aplicado mais abaixo, sobre
    // danoTotal, antes de reduções de armadura/agarrado/alcance). Falha
    // Crítica: d20 natural 1, OU resultado final <= 1 (possível com
    // modificador negativo, ex: d20=2, modificador -1, resultado final =
    // 1) — sempre sinalizada no Log como "Fogo Amigo/Desastre" pra
    // resolução rápida do Mestre, independente do resultado final ter
    // batido a dificuldade ou não.
    let criticoPositivo = resultadoAtaque >= 20;
    const criticoNegativo = brutoAtaque === 1 || resultadoAtaque <= 1;
    let detalheRolagem = formatarDetalheRolagemAtaque({ brutoAtaque, periciaBase, penalidadeSaude, modRecuo, modPrecisao, resultadoAtaque, modificadorExtra, modMovimento: modMovimentoAtaque, modCQC: modCQC1x1, modEscuro: modEscuroAtaque, criticoPositivo, criticoNegativo });

    // constituicaoAlvo agora é sempre preenchida (usada mais abaixo,
    // depois do dano aplicado, pro teste de Constituição que decide SE
    // o sangramento acontece — golpes mirados perfurantes sangram tanto
    // no tiro quanto no corpo a corpo/arma branca, ver comentário lá
    // embaixo).
    const r_calcularDefesaDoAlvo = await calcularDefesaDoAlvo({ it, modificadoresPlanosAtacante, participante, reducaoDificuldadeOcasional, nomePericia, armaConfig, ehFogo, nomeAtacante, difMiraAtual, difCombatentes, notasSituacionaisLista, bonusCQCFaca });
  if (!r_calcularDefesaDoAlvo) return;
  let { dificuldade, nomeAlvo, constituicaoAlvo } = r_calcularDefesaDoAlvo;

    const notaSituacional = notasSituacionaisLista.length ? ` Situacional: ${notasSituacionaisLista.join("; ")}.` : "";

    const acertou = resultadoAtaque >= dificuldade;

    // Karatê Cobra Kai nível 5 (manual): "todos os ataques desarmados
    // são críticos" — não depende do resultado final ser 20 (ver
    // cobraKaiCriticoElegivel acima), só de ter acertado. Aplicado
    // aqui, ANTES da mensagem de erro/acerto e de qualquer uso de
    // criticoPositivo mais abaixo (dobra de dano, nota no Log, badge de
    // crítico no toast e na tela de Esquiva/Bloqueio/Aparar pendente).
    if (acertou && cobraKaiCriticoElegivel && !criticoPositivo) {
        criticoPositivo = true;
        detalheRolagem = formatarDetalheRolagemAtaque({ brutoAtaque, periciaBase, penalidadeSaude, modRecuo, modPrecisao, resultadoAtaque, modificadorExtra, modMovimento: modMovimentoAtaque, modCQC: modCQC1x1, modEscuro: modEscuroAtaque, criticoPositivo, criticoNegativo });
    }

    // A rolagem do ataque já aconteceu e vai ser registrada de qualquer
    // forma (acerto ou erro) — só o gasto da ação do turno entra na fila
    // do Sistema de Aprovação (jogador) ou é consumido na hora (Mestre
    // agindo por um NPC), igual em qualquer outra rolagem. Em QUALQUER
    // dos dois casos, uma vez que a ação é efetivamente gasta (consumida
    // na hora, ou validada depois pelo Mestre — ver confirmarAcaoPendente
    // em mestre.js), o Recuo dessa arma+personagem é resetado: o próximo
    // disparo começa uma nova sequência de disparos (nova ação), sem a
    // penalidade acumulada da ação anterior.
    if (participanteIdParaGastarAcao) {
        await criarAcaoPendente({
            tipo: "gastar_acao_combate",
            fichaId: estado.fichaAtualId,
            nomeJogador: nomeAtacante,
            detalhe: `${nomeAtacante} atacou ${nomeAlvo} com ${it.nome} e quer gastar 1 ação${consumo.extraCQC ? " EXTRA de CQC (nível 5)" : ""} do turno.\n${detalheRolagem}`,
            payload: {
                participanteId: participanteIdParaGastarAcao,
                extraCQC: consumo.extraCQC,
                ehArmaFogo: ehFogo,
                idDisparo: idDisparoAtual,
                itemIdDisparo: chaveDisparoAtual
            }
        });
        toast("Gasto de ação enviado pro Mestre aprovar.");
    }

    // Arremessou (acertando ou não): o item sai da mão e cai no cenário.
    if (nomePericia === "Arremessar") await soltarItemArremessado(it.id, nomeAtacante);

    if (!acertou) {
        const notaFalhaCritica = criticoNegativo ? " 🔥 FALHA CRÍTICA — Fogo Amigo/Desastre! Resolução rápida pelo Mestre." : "";
        const detalhe = `${nomeAtacante} atacou ${nomeAlvo} com ${it.nome} (${nomePericia}). ERRO — vs. dificuldade ${dificuldade}.${notaLocalMira}${notaSituacional}${notaFalhaCritica}\n${detalheRolagem}`;
        await registrarRolagem({ quem: nomeAtacante, modificador: modAtaque, resultado: resultadoAtaque, detalhe, critico: criticoNegativo ? "falha" : null });
        toast(detalhe, criticoNegativo ? "critico-falha" : "erro");
        return;
    }

    // Resolve dano primeiro. Golpe desarmado usa 1dForça + Força [escala]
    // (manual pg. 49-50); arma cadastrada usa dano base + bônus de escala
    // corpo a corpo (armas de fogo não têm escala, só dano base).
    const r_calcularDanoDoAtaque = calcularDanoDoAtaque({ modificadoresPlanosAtacante, opcoes, nomePericia, statusAgarrado, statusAlcance, verifAlcance, armaConfig, localMira, bonusDanoMiraAtual, queimaRoupaAgarrado, nivelCQC, cobraKaiCriticoElegivel, bonusCQCFaca, brutoAtaque, resultadoAtaque, criticoPositivo, criticoNegativo });
  let { danoTotal, tipoDanoKey, danoDadoTexto, tipoDanoLabel, notaCritico, notaAgarrado } = r_calcularDanoDoAtaque;

    // Esquiva/Bloqueio (manual: só disponível depois que o alvo já teve
    // seu próprio turno na rodada). É UMA ação só, mas quem decide qual
    // manobra fazer com ela é o ALVO (na tela dele, ou o Mestre, se o
    // alvo for NPC) — não quem ataca. Por isso, em vez de resolver o
    // dano na hora, grava uma "reação pendente" no combate ativo (visível
    // em tempo real pra todo mundo) com tudo que falta pra fechar o
    // golpe, e devolve o controle: quem responde é quem recebeu o golpe,
    // via responderReacaoPendente() — ver mestre.js.
    // Disparo de arma de fogo NUNCA passa por aqui (manual: não dá pra
    // esquivar, aparar NEM bloquear tiro — só golpes corpo a corpo/arma
    // branca têm essa reação). Um tiro que acerta sempre vai direto pro
    // caminho de dano logo abaixo.
    const r_resolverReacaoDoAlvo = await resolverReacaoDoAlvo({ it, participante, nomePericia, armaConfig, ehFogo, nomeAtacante, localMira, notaLocalMira, ignorarArmaduraPontos, penalidadeEsquivaForcaBruta, bloqueioForcaBruta, modAtaque, resultadoAtaque, criticoPositivo, detalheRolagem, dificuldade, nomeAlvo, constituicaoAlvo, notaSituacional, danoTotal, tipoDanoKey, danoDadoTexto, tipoDanoLabel, notaCritico, notaAgarrado });
  if (!r_resolverReacaoDoAlvo) return;

    let resultadoDano;
    // Local detalhado (plano-silhueta-saude.txt, Fase 1/Fase 6; golpes
    // mirados por lado depois disso): resolvido ANTES de aplicarDano
    // (não depende do resultado dele) pra poder ser repassado como 8º
    // parâmetro — se este golpe bater o limiar de Amputação (regras.js,
    // dentro de aplicarDano), o Mestre confirma contra ESSE local
    // específico, não um genérico. Reaproveitado embaixo pra toda
    // ferida criada por este mesmo golpe (Sangramento + Corte
    // vinculados, "chance de ferida por dano" etc.) — sortearLocalDetalhado
    // só sorteia de fato no caso de compatibilidade com chave antiga
    // genérica; pra qualquer local específico (o normal agora) ele só
    // devolve a própria chave.
    // Declarada FORA do try (com `let`, não `const`) porque é usada bem
    // depois dele — no teste de Sangramento e na criação de ferida, logo
    // abaixo. Antes estava presa ao escopo do bloco try{} e sumia assim
    // que ele fechava, gerando "ReferenceError: localFerida is not
    // defined" pra todo ataque que não passa pela reação de Esquiva/
    // Bloqueio (isto é, todo tiro de arma de fogo, sempre) — o erro
    // interrompia a função ali mesmo, antes do registrarRolagem no final,
    // por isso o tiro não aparecia no Log nem gerava ferida.
    let localFerida;
    try {
        // Golpes Mirados: a redução de armadura do alvo só conta itens
        // de Proteção cujo localProtegido bate com o local mirado (ver
        // LOCAIS_MIRA em dados-manual.js e aplicarDano em mestre.js).
        // Redução do Dano por Colete x Calibre (manual pg. 53): só faz
        // sentido pra tiro de arma de fogo (it.calibre só existe pra
        // arma de fogo — arma branca/contundente manda null, e
        // aplicarDano já ignora a regra nova quando calibreProjetil é
        // null).
        localFerida = localMira.key === "padrao" ? "torso" : sortearLocalDetalhado(localMira.key);
        resultadoDano = await aplicarDano(participante.tipo, participante.refId, danoTotal, tipoDanoKey, localMira.localArmadura, ignorarArmaduraPontos, it.calibre || null, localFerida);
    } catch (err) {
        console.error(err);
        toast("Ataque acertou, mas falhou ao aplicar o dano no alvo.", "erro");
        return;
    }

    // Golpes Mirados (manual pg. 51): Golpe Perfurante testa Sangramento,
    // Golpe Cortante aplica obrigatoriamente a regra de Amputação, e
    // Golpe Contundente na Cabeça agrava o teste de Desmaio.
    // Corpo a corpo/arma branca: só quando o golpe teve um local mirado
    // de verdade ("Padrão" é "sem efeitos extras", manual) — nenhuma
    // outra circunstância de corpo a corpo sangra. Arma de fogo (manual
    // pg. 57): "todo projétil" pode causar sangramento — TODO tiro que
    // causou dano testa, mirado ou não, cai na mesma regra do Torso
    // (mesmo localArmadura do golpe "Padrão") quando não há um local
    // mirado escolhido, e usa a fórmula própria da pág. 57 (1d[metade
    // do dano], sempre 3 turnos — ver ehProjetil em
    // testarSangramento/mestre.js), diferente da fração fixa por local
    // usada em corpo a corpo. O teste de Sangramento só faz
    // sentido dentro do Gerenciador de Combate com iniciativa (é lá que
    // existe a noção de "turno" pra decrementar — ver
    // processarStatusInicioTurno em mestre.js) — o ferimento só sangra
    // de fato se o teste de Constituição falhar (ver testarSangramento
    // em mestre.js, que já decide isso e só chama aplicarSangramento
    // internamente quando o teste falha).
    const r_aplicarEfeitosNoAlvo = await aplicarEfeitosNoAlvo({ it, participante, nomePericia, armaConfig, ehFogo, nomeAtacante, localMira, criticoPositivo, constituicaoAlvo, danoTotal, tipoDanoKey, resultadoDano, localFerida });
  let { notaSangramento, notaEfeitoLocal, notaDilaceracao, notaQuimico } = r_aplicarEfeitosNoAlvo;

    // Tiro de arma de fogo não pode ser esquivado, aparado NEM bloqueado
    // (manual) — por isso o golpe que acerta vai sempre direto pro dano
    // cheio, sem reação nenhuma do alvo. "🔫 X foi baleado!" deixa isso
    // bem claro no Log/tela pra quem está acompanhando o combate.
    const notaBaleado = ehFogo ? ` 🔫 ${nomeAlvo} foi baleado!` : "";
    // Desvantagem Frágil (manual pg. 18): já aplicada dentro de
    // aplicarDano (mestre.js) sobre o dano bruto, antes da redução de
    // armadura — aqui só sinaliza no Log que o multiplicador entrou.
    const notaFragil = resultadoDano.fragil ? ` 🩹 ${nomeAlvo} é FRÁGIL — dano recebido dobrado!` : "";
    // Recuperação de PV em andamento (manual, "Saúde e PVs"): já
    // aplicada dentro de aplicarDano (mestre.js) sobre o dano bruto,
    // mesmo ponto que Frágil — aqui só sinaliza no Log.
    const notaRecuperacao = resultadoDano.emRecuperacao ? ` ⏳ ${nomeAlvo} está em recuperação de PV — dano recebido aumentado em 50%!` : "";

    const efeitoTexto = (armaConfig.efeitoExtra && armaConfig.efeitoExtra.trim()) ? ` Efeito extra: ${armaConfig.efeitoExtra.trim()}.` : "";
    // Redução do Dano por Colete x Calibre (manual pg. 53): quando o
    // piso de dano mínimo contundente vence a redução normal do
    // colete, aplicarDano (mestre.js) já embutiu isso no danoFinal e
    // devolveu tipoDanoFinalAjustado diferente do tipoDanoKey original
    // — aqui só avisa no Log qual foi o tipo de dano que realmente
    // valeu.
    const notaColete = (resultadoDano.tipoDanoFinalAjustado && resultadoDano.tipoDanoFinalAjustado !== tipoDanoKey)
        ? ` 🦺 O colete freou o tiro, mas o impacto ainda causou dano CONTUNDENTE (${TIPOS_DANO.find(t => t.key === resultadoDano.tipoDanoFinalAjustado)?.label || resultadoDano.tipoDanoFinalAjustado}), ignorando o resto da redução.`
        : "";
    const detalheDano = resultadoDano.reducao > 0
        ? `${nomeAtacante} atacou ${nomeAlvo} com ${it.nome}. ACERTO! vs. dificuldade ${dificuldade}.${notaLocalMira}${notaSituacional}${notaBaleado} Dano${danoDadoTexto}: ${resultadoDano.danoBruto} (${tipoDanoLabel}) - ${resultadoDano.reducao} (redução) = ${resultadoDano.danoFinal} de dano aplicado.${notaCritico}${notaFragil}${notaRecuperacao}${notaAgarrado} PV restante: ${resultadoDano.novoPv}.${efeitoTexto}${notaColete}${notaSangramento}${notaDilaceracao}${notaEfeitoLocal}${notaQuimico}\n${detalheRolagem}`
        : `${nomeAtacante} atacou ${nomeAlvo} com ${it.nome}. ACERTO! vs. dificuldade ${dificuldade}.${notaLocalMira}${notaSituacional}${notaBaleado} Dano${danoDadoTexto}: ${resultadoDano.danoFinal} (${tipoDanoLabel}) aplicado.${notaCritico}${notaFragil}${notaRecuperacao}${notaAgarrado} PV restante: ${resultadoDano.novoPv}.${efeitoTexto}${notaColete}${notaSangramento}${notaDilaceracao}${notaEfeitoLocal}${notaQuimico}\n${detalheRolagem}`;

    await registrarRolagem({ quem: nomeAtacante, modificador: modAtaque, resultado: resultadoDano.danoFinal, detalhe: detalheDano, critico: criticoPositivo ? "acerto" : null });
    toast(detalheDano, criticoPositivo ? "critico-acerto" : "ok");
}
