// CHUVA DE NEON — combate-reacao (recortado do antigo mestre.js)
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, set, get, remove } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { caminhoMesa } from "../base/mesa.js?v=20270101-concentracao1";
import { dificuldadeDesmaio, DIFICULDADE_BASE_DESMAIO } from "../base/regras-rolagem.js?v=20270101-concentracao1";
import { chanceFeridaPorDano } from "../saude/regras-ferimentos.js?v=20270101-concentracao1";
import { golpeDilacera, deveTestarSangramentoProfundo } from "../saude/regras-estado.js?v=20270101-concentracao1";
import { registrarRolagem } from "../ficha/calendario.js?v=20270101-concentracao1";
import { PERICIAS_ARMA_BRANCA, ehDanoPerfurante, ehDanoCortante, ehDanoContundente, sortearLocalDetalhado } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { criarFerida } from "../saude/regras-saude.js?v=20270101-concentracao1";
import { aplicarDano } from "./dano-cura.js?v=20270101-concentracao1";
import { testarSangramento, testarSangramentoProfundo, registrarFeridasDeSangramento } from "./sangramento-status.js?v=20270101-concentracao1";
import { usarEsquivaBloqueio, definirContraAtaquePendente } from "./combate-turnos.js?v=20270101-concentracao1";


// ---------------------------------------------------------------------
// Reação pendente (Esquiva/Bloqueio) — quem escolhe é quem RECEBE o
// golpe, não quem ataca. Como os dois jogadores estão em telas/sessões
// diferentes, a escolha não pode ser um prompt() síncrono na tela de
// quem atacou (aquilo fazia o ATACANTE responder no lugar do alvo).
// Em vez disso: o ataque, ao acertar um alvo com esquivasDisponiveis > 0,
// grava aqui tudo que falta pra fechar o golpe (dano já calculado, sem
// aplicar ainda) — visível em tempo real pra todo mundo via
// ouvirCombateAtivo(). A UI do jogador-alvo (ou do Mestre, se o alvo
// for NPC) mostra um modal com as opções assim que detectar que
// `participanteId` bate com ele, e chama responderReacaoPendente().
// ---------------------------------------------------------------------
export async function abrirReacaoPendente(dados) {
    await set(ref(db, caminhoMesa("combateAtivo/reacaoPendente")), { ...dados, timestamp: Date.now() });
}

// escolha: "esquivar" | "bloquear" | "aparar" | "nenhuma".
// "esquivar" anula o golpe (dano 0). "bloquear" reduz o dano pela
// metade, exceto se o tipo de dano for perfurante (comum ou especial),
// que ignora bloqueio. "aparar" é a única que exige teste: `dadosExtra`
// já vem com o resultado da rolagem (feita no cliente de quem defende,
// que tem acesso aos próprios dados/perícias) — dificuldade = pontuação
// do atacante no teste de ataque (r.resultadoAtaque, manual). Sucesso
// anula o golpe (como Esquivar) E guarda um contra-ataque imediato
// (modificador -1) pro personagem que aparou, contra quem atacou (ver
// definirContraAtaquePendente/consumirContraAtaquePendente). Todas as
// três (exceto "nenhuma") consomem a ação de Esquiva/Bloqueio guardada.
// "nenhuma" (ou a ação já ter sido gasta antes de responder) deixa
// passar o golpe cheio e NÃO consome a ação guardada.
export async function responderReacaoPendente(escolha, dadosExtra = null) {
    const snap = await get(ref(db, caminhoMesa("combateAtivo/reacaoPendente")));
    if (!snap.exists()) return null;
    const r = snap.val();

    // Não dá pra esquivar/aparar de tiro (só de golpes corpo a corpo/
    // arma branca) — a UI já não oferece os botões "Esquivar"/"Aparar"
    // quando o golpe veio de arma de fogo (r.ehArmaFogo), mas
    // revalidamos aqui também pra não dar pra burlar chamando esta
    // função diretamente.
    if ((escolha === "esquivar" || escolha === "aparar") && r.ehArmaFogo) {
        escolha = "nenhuma";
    }
    // Manual: "não é possível aparar ataques de armas brancas estando
    // desarmado" — revalida no servidor (mesma regra já aplicada na UI,
    // que só oferece perícias desarmadas quando o golpe recebido não é
    // de arma branca).
    if (escolha === "aparar" && r.ataqueArmaBranca && dadosExtra && !PERICIAS_ARMA_BRANCA.includes(dadosExtra.periciaEscolhida)) {
        escolha = "nenhuma";
    }

    let consumiu = false;
    if (escolha === "esquivar" || escolha === "bloquear" || escolha === "aparar") {
        consumiu = await usarEsquivaBloqueio(r.participanteId);
    }

    let danoParaAplicar = r.danoTotal;
    let notaEscolha;
    let apararConseguiu = false;
    // true só quando Esquivar/Aparar DEU CERTO (e o golpe foi anulado). Antes isso
    // era deduzido de "dano final = 0", o que também pegava ataque de dano 0.
    let golpeAnulado = false;
    if (escolha === "esquivar" && consumiu && dadosExtra) {
        // Esquivar (manual): teste de Agilidade vs. dificuldade = a
        // pontuação do ataque sofrido (r.resultadoAtaque) — mesmo
        // padrão de "aparar" logo abaixo. dadosExtra já vem calculado
        // do lado do cliente (ver calcularModEsquivarParticipante em
        // ficha.js), com o bônus de Boxe (+2 desarmado/+1 arma branca)
        // já embutido no modDado quando aplicável.
        const { brutoDado, modDado, resultadoDado } = dadosExtra;
        const esquivouConseguiu = resultadoDado >= r.resultadoAtaque;
        const detalheDado = `d20 (${brutoDado}) ${modDado >= 0 ? "+" : ""}${modDado} = ${resultadoDado}`;
        if (esquivouConseguiu) {
            danoParaAplicar = 0;
            golpeAnulado = true;
            notaEscolha = `${r.nomeAlvo} ESQUIVOU (${detalheDado}) vs. ${r.resultadoAtaque} do ataque — ANULOU o golpe.`;
        } else {
            notaEscolha = `${r.nomeAlvo} tentou ESQUIVAR (${detalheDado}) vs. ${r.resultadoAtaque} do ataque — FALHOU. Ação guardada consumida mesmo assim.`;
        }
    } else if (escolha === "bloquear" && consumiu) {
        if (r.tipoDanoKey === "perfuracao_comum" || r.tipoDanoKey === "perfuracao_especial") {
            notaEscolha = `${r.nomeAlvo} tentou BLOQUEAR, mas dano perfurante não é reduzido por bloqueio. Ação guardada consumida mesmo assim.`;
        } else if (r.bloqueioForcaBruta && r.bloqueioForcaBruta.impossivel) {
            // Força Bruta nível 5 (manual pg. 22): "não é possível
            // bloquear golpes" — passa o dano cheio mesmo assim, a ação
            // guardada é consumida do mesmo jeito que uma tentativa
            // fracassada de bloquear dano perfurante logo acima.
            notaEscolha = `${r.nomeAlvo} tentou BLOQUEAR, mas esse golpe veio de Força Bruta nível 5 — impossível bloquear. Ação guardada consumida mesmo assim.`;
        } else if (r.bloqueioForcaBruta && r.bloqueioForcaBruta.fracaoDanoRestante) {
            // Força Bruta nível 4 (manual pg. 22): "bloquear seus golpes
            // diminui apenas em 1/4 o dano" — em vez da metade normal.
            danoParaAplicar = Math.floor(danoParaAplicar * r.bloqueioForcaBruta.fracaoDanoRestante);
            notaEscolha = `${r.nomeAlvo} usou a ação guardada pra BLOQUEAR, mas esse golpe veio de Força Bruta nível 4 — só reduziu 1/4 do dano.`;
        } else {
            danoParaAplicar = Math.floor(danoParaAplicar / 2);
            notaEscolha = `${r.nomeAlvo} usou a ação guardada pra BLOQUEAR e reduziu o dano pela metade.`;
        }
    } else if (escolha === "aparar" && consumiu && dadosExtra) {
        const { periciaEscolhida, brutoDado, modDado, resultadoDado } = dadosExtra;
        apararConseguiu = resultadoDado >= r.resultadoAtaque;
        const detalheDado = `d20 (${brutoDado}) ${modDado >= 0 ? "+" : ""}${modDado} = ${resultadoDado}`;
        if (apararConseguiu) {
            danoParaAplicar = 0;
            golpeAnulado = true;
            notaEscolha = `${r.nomeAlvo} APAROU com ${periciaEscolhida} (${detalheDado}) vs. ${r.resultadoAtaque} do ataque — ANULOU o golpe e pode contra-atacar imediatamente (modificador -1).`;
            if (r.atacanteTipo && r.atacanteRefId && r.atacantePid) {
                await definirContraAtaquePendente(r.participanteId, {
                    contraAlvoPid: r.atacantePid,
                    contraAlvoTipo: r.atacanteTipo,
                    contraAlvoRefId: r.atacanteRefId,
                    contraAlvoNome: r.nomeAtacante,
                    modificador: -1
                });
            }
        } else {
            notaEscolha = `${r.nomeAlvo} tentou APARAR com ${periciaEscolhida} (${detalheDado}) vs. ${r.resultadoAtaque} do ataque — FALHOU. Ação guardada consumida mesmo assim.`;
        }
    } else {
        notaEscolha = `${r.nomeAlvo} não usou Esquiva/Bloqueio/Aparar e recebeu o golpe cheio.`;
    }

    // Carga química (dardo/lâmina envenenada — Parte 6.2 do plano de
    // automação dos materiais químicos): golpe "anulado" só quando
    // Esquivar ou Aparar tiveram sucesso (as únicas duas reações que
    // zeram danoParaAplicar) — Bloquear reduz o dano mas o golpe ainda
    // encosta no alvo, então a substância ainda é considerada aplicada.
    // Repassado no retorno pra quem chamou (ficha.js, responder() da
    // tela de Esquiva/Bloqueio) decidir se dispara it.quimico.efeitos.

    // Golpes Mirados (manual): a redução de armadura do alvo só conta
    // itens de Proteção cujo localProtegido bate com o local mirado
    // (r.localArmaduraAtual — ver LOCAIS_MIRA em dados-manual.js/
    // resolverAtaque em ficha.js). Ausente (reação antiga, de antes
    // dessa mudança) cai em `null`, preservando o comportamento antigo
    // de não filtrar por local.
    // Local detalhado (plano-silhueta-saude.txt, Fase 1/Fase 6; golpes
    // mirados por lado depois disso): resolvido ANTES de aplicarDano,
    // mesmo motivo do ramo direto em ficha.js — repassado como 8º
    // parâmetro pra amputação (se este golpe bater o limiar) apontar
    // pro local certo, e reaproveitado embaixo sem chamar de novo.
    const localFerida = (r.localMiraKey && r.localMiraKey !== "padrao") ? sortearLocalDetalhado(r.localMiraKey) : "torso";
    const resultadoDano = await aplicarDano(r.alvoTipo, r.alvoRefId, danoParaAplicar, r.tipoDanoKey, r.localArmaduraAtual ?? null, r.ignorarArmaduraPontos ?? 0, null, localFerida);

    // Golpes Mirados (manual): Golpe Perfurante testa Sangramento, Golpe
    // Cortante aplica obrigatoriamente a regra de Amputação, e Golpe
    // Contundente na Cabeça agrava o teste de Desmaio — só quando o
    // golpe teve um local mirado de verdade (não "Padrão", que o manual
    // define como "sem efeitos extras") e causou dano de verdade. Tiro
    // de arma de fogo nunca passa por aqui (ver comentário abaixo), só
    // golpes corpo a corpo/arma branca que atravessaram a reação.
    //
    // Teste de Desmaio (regra padrão da mesa, não automatizado — o
    // sistema só anota o aviso pro Mestre resolver): pra ACORDAR de um
    // desmaio, quando não houver outra regra mais específica pro caso
    // (ex.: Desacordado do Jiu Jitsu nível 3, que o manual já diz que
    // NÃO tem teste pra se libertar sozinho — ver definirDesacordado
    // acima), o padrão é um teste de Constituição, dificuldade 15. O
    // agravante de +4 do golpe contundente na Cabeça soma em cima dessa
    // base (dificuldade 19 no total).
    let notaSangramento = "";
    let notaEfeitoLocal = "";
    // Feridas persistentes (ver plano-sistema-saude-ferimentos.txt) — só
    // pra fichas de JOGADOR nesta fase. Tiro nunca passa por este
    // caminho de reação (ver comentário acima), então só existe o
    // branch de sangramento corpo a corpo aqui (sem "projétil alojado",
    // que é exclusivo de tiro — ver o caminho direto em ficha.js).
    // Local detalhado (plano-silhueta-saude.txt, Fase 1 e Fase 6):
    // sortearLocalDetalhado já foi chamado ANTES de aplicarDano (ver
    // comentário lá em cima) — reaproveitado aqui via a mesma variável
    // `localFerida`, sem sortear de novo.
    const criaFeridaHabilitado = danoParaAplicar > 0 && r.alvoTipo === "ficha";
    // Fase C: true assim que o sangramento (comum OU profundo, mais
    // abaixo) já tiver garantido uma ferida de Corte/Perfuração neste
    // mesmo golpe — impede o bloco de "chance de ferida por dano" (mais
    // abaixo) de abrir uma segunda em cima da mesma pancada.
    let feridaCorteJaGarantida = false;
    if (danoParaAplicar > 0 && r.localMiraKey && r.localMiraKey !== "padrao") {
        if (ehDanoPerfurante(r.tipoDanoKey) && r.regraSangramentoLocal) {
            const resultadoSangramento = await testarSangramento(r.participanteId, r.constituicaoAlvo, r.nivelArma, danoParaAplicar, r.regraSangramentoLocal);
            if (resultadoSangramento) notaSangramento = ` ${resultadoSangramento.detalhe}`;
            if (await registrarFeridasDeSangramento(criaFeridaHabilitado, r.participanteId, r.alvoRefId, localFerida, `${r.nomeArma} (${r.nomeAtacante})`, resultadoSangramento)) {
                feridaCorteJaGarantida = true;
            }
        }
        if (ehDanoCortante(r.tipoDanoKey)) {
            notaEfeitoLocal += ` ⚠️ Golpe cortante mirado em ${r.localMiraLabel || "local específico"}: aplica-se a regra de Amputação (resolva com o Mestre).`;
        }
        if (ehDanoContundente(r.tipoDanoKey) && r.localMiraKey === "cabeca") {
            notaEfeitoLocal += ` ⚠️ Golpe contundente na Cabeça: +4 na dificuldade do teste de Desmaio do alvo — teste de Constituição, dificuldade ${dificuldadeDesmaio(4)} (base ${DIFICULDADE_BASE_DESMAIO} +4 da Cabeça), pra acordar (resolva com o Mestre).`;
        }
    }

    // Dilaceração (item 7 do plano de saúde/complicações) — ver
    // golpeDilacera/deveTestarSangramentoProfundo em regras.js. Roda em
    // cima do dano JÁ aplicado (danoParaAplicar), independente de
    // Golpe Mirado (dilaceração não depende de mira nenhuma).
    let notaDilaceracao = "";
    if (danoParaAplicar > 0) {
        const dilacerou = golpeDilacera({
            ehExplosao: r.tipoDanoKey === "explosao",
            danoFinal: danoParaAplicar,
            pvMaximo: resultadoDano.pvMaximo,
            dilacera: !!r.dilacera,
            dilaceraEmGolpeNormal: !!r.dilaceraEmGolpeNormal,
            criticoPositivo: !!r.criticoPositivo,
            ehArmaBranca: !!r.ataqueArmaBranca
        });
        if (dilacerou) {
            notaDilaceracao = " 🩸 DILACEROU!";
            if (deveTestarSangramentoProfundo(dilacerou, danoParaAplicar, resultadoDano.pvMaximo)) {
                const resultadoSangramentoProfundo = await testarSangramentoProfundo(r.participanteId, r.constituicaoAlvo, danoParaAplicar);
                if (resultadoSangramentoProfundo) notaDilaceracao += ` ${resultadoSangramentoProfundo.detalhe}`;
                // Fase C.3: Sangramento Profundo/Dilaceração antes não
                // criava ferida nenhuma (só o status de dano por turno)
                // — agora garante sangramento + corte igual ao
                // Sangramento comum acima, com o mesmo vínculo pra
                // sumir sozinho quando o status expirar (Fase D).
                if (await registrarFeridasDeSangramento(criaFeridaHabilitado, r.participanteId, r.alvoRefId, localFerida, `Dilaceração — ${r.nomeArma} (${r.nomeAtacante})`, resultadoSangramentoProfundo)) {
                    feridaCorteJaGarantida = true;
                }
            }
        }
    }

    // Ferida por dano acima de 1/10 do PV MÁXIMO — regra nova, roda em
    // TODO golpe que causou dano de verdade numa ficha de jogador,
    // mirado ou não (diferente do bloco de Golpe Mirado acima, que
    // continua exclusivo de golpe mirado por regra própria do manual).
    // Corte e Perfuração abrem ferida tipo "corte"; Contusão abre
    // ferida tipo "fratura". Chance base de 20% assim que o dano
    // ultrapassa 1/10 do PV máximo do alvo; a cada 1/10 ADICIONAL de
    // dano além desse mínimo, +20% de chance (limite 100%) — ver
    // chanceFeridaPorDano em regras.js. Fase C.2: quando o sangramento
    // deste mesmo golpe já garantiu uma ferida de Corte/Perfuração
    // (feridaCorteJaGarantida), esse bloco NEM rola a chance pro tipo
    // "corte" — só se aplica de novo se fosse "fratura" (contusão nunca
    // sangra por este caminho, então não tem conflito ali).
    if (criaFeridaHabilitado && (ehDanoPerfurante(r.tipoDanoKey) || ehDanoCortante(r.tipoDanoKey) || ehDanoContundente(r.tipoDanoKey))) {
        const tipoFerida = ehDanoContundente(r.tipoDanoKey) ? "fratura" : "corte";
        if (tipoFerida === "corte" && feridaCorteJaGarantida) {
            notaEfeitoLocal += ` 🩹 O sangramento deste golpe já garantiu uma ferida de Corte/Perfuração — sem chance adicional.`;
        } else {
            const chance = chanceFeridaPorDano(danoParaAplicar, resultadoDano.pvMaximo);
            if (chance > 0) {
                const rotuloFerida = tipoFerida === "fratura" ? "Fratura" : "Corte/Perfuração";
                const sucessoFerida = (Math.random() * 100) < chance;
                notaEfeitoLocal += sucessoFerida
                    ? ` 🩹 Chance de ferida por dano (${chance}%): ABRIU uma ferida de ${rotuloFerida}.`
                    : ` 🩹 Chance de ferida por dano (${chance}%): não abriu ferida dessa vez.`;
                if (sucessoFerida) {
                    await criarFerida(r.alvoRefId, { tipo: tipoFerida, local: localFerida, origem: `${r.nomeArma} (${r.nomeAtacante})` });
                }
            }
        }
    }

    // Nenhum tratamento de Sangramento/Amputação/Desmaio de tiro aqui:
    // disparo de arma de fogo não pode ser esquivado, aparado NEM
    // bloqueado (manual) — por isso resolverAtaque (ficha.js) nunca abre
    // esta reação pendente pra um tiro (r.ehArmaFogo nunca chega true
    // neste ponto). O teste de Sangramento de um tiro na Cabeça
    // acontece direto no caminho sem reação, logo depois de aplicarDano
    // — ver testarSangramento acima.

    // r.danoTotal já chega dobrado do Acerto Crítico (ver resolverAtaque
    // em ficha.js, que dobra ANTES de abrir a reação pendente) — aqui só
    // repetimos a nota textual pro Log e sinalizamos critico:"acerto"
    // pro destaque visual, sem mexer de novo no valor do dano.
    const efeitoTexto = r.efeitoTexto || "";
    const danoDadoTexto = r.danoDadoTexto || "";
    const notaCritico = r.notaCritico || "";
    const notaLocalMira = r.notaLocalMira || "";
    const detalheRolagemTexto = r.detalheRolagem ? `\n${r.detalheRolagem}` : "";
    const detalheDano = resultadoDano.reducao > 0
        ? `${r.nomeAtacante} atacou ${r.nomeAlvo} com ${r.nomeArma}. ACERTO! vs. dificuldade ${r.dificuldade}.${notaLocalMira} ${notaEscolha} Dano${danoDadoTexto}: ${resultadoDano.danoBruto} (${r.tipoDanoLabel}) - ${resultadoDano.reducao} (redução) = ${resultadoDano.danoFinal} de dano aplicado.${notaCritico} PV restante: ${resultadoDano.novoPv}.${efeitoTexto}${notaSangramento}${notaDilaceracao}${notaEfeitoLocal}${detalheRolagemTexto}`
        : `${r.nomeAtacante} atacou ${r.nomeAlvo} com ${r.nomeArma}. ACERTO! vs. dificuldade ${r.dificuldade}.${notaLocalMira} ${notaEscolha} Dano${danoDadoTexto}: ${resultadoDano.danoFinal} (${r.tipoDanoLabel}) aplicado.${notaCritico} PV restante: ${resultadoDano.novoPv}.${efeitoTexto}${notaSangramento}${notaDilaceracao}${notaEfeitoLocal}${detalheRolagemTexto}`;

    // Golpe ANULADO (Esquivar/Aparar com sucesso): não houve dano nenhum, então
    // o Log não pode dizer "dano dobrado" nem destacar como Acerto Crítico — o
    // crítico (inclusive o automático do Karatê Cobra Kai) só vale se o golpe
    // chega a acertar. Os efeitos extras da arma também não se aplicam.
    const detalheFinal = golpeAnulado
        ? `${r.nomeAtacante} atacou ${r.nomeAlvo} com ${r.nomeArma}. ACERTO! vs. dificuldade ${r.dificuldade}.${notaLocalMira} ${notaEscolha} Nenhum dano aplicado.${r.criticoPositivo ? " O acerto crítico não teve efeito: o golpe foi anulado antes de acertar." : ""} PV restante: ${resultadoDano.novoPv}.${detalheRolagemTexto}`
        : detalheDano;
    const criticoParaRegistro = (r.criticoPositivo && !golpeAnulado) ? "acerto" : null;

    await registrarRolagem({ quem: r.nomeAtacante, modificador: r.modAtaque, resultado: resultadoDano.danoFinal, detalhe: detalheFinal, critico: criticoParaRegistro });
    await remove(ref(db, caminhoMesa("combateAtivo/reacaoPendente")));
    return { ...resultadoDano, detalhe: detalheFinal, golpeAnulado };
}
