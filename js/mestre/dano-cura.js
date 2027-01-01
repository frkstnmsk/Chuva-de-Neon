// CHUVA DE NEON — dano-cura (recortado do antigo mestre.js)
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, set, get, update, push } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { caminhoMesa } from "../base/mesa.js?v=20270101-concentracao1";
import { calcularDerivados, coletarModificadores, somaModificadoresPara } from "../ficha/regras-modificadores.js?v=20270101-concentracao1";
import { temPericiaTreinada, deveConfirmarDesmaio, limiarAmputacaoPorDano } from "../saude/regras-estado.js?v=20270101-concentracao1";
import { calcularPvMaximo } from "../ficha/regras-atributos.js?v=20270101-concentracao1";
import { multiplicadorReducaoPorClasse, aplicarPisoDanoContundenteColete } from "../saude/regras-ferimentos.js?v=20270101-concentracao1";
import { aplicarDanoVeiculo } from "../veiculos/regras-veiculos.js?v=20270101-concentracao1";
import { carregarAlvo } from "../combate/alvo.js?v=20270101-concentracao1";
import { normalizarFicha } from "../ficha/normalizacao-ficha.js?v=20270101-concentracao1";
import { diferencaClasseCalibreVsColete } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { MULTIPLICADOR_DANO_FRAGIL, MULTIPLICADOR_DANO_RECUPERACAO, temDesvantagemFragil, sincronizarParticipantesCombateDoAlvo } from "./mestre-config.js?v=20270101-concentracao1";
import { criarAcaoPendente } from "./pedidos-mestre.js?v=20270101-concentracao1";

export async function aplicarDano(alvoTipo, alvoId, danoBruto, tipoDanoKey, localArmadura = null, ignorarArmaduraPontos = 0, calibreProjetil = null, localFerida = null) {
    const brutoNum = Number(danoBruto) || 0;
    const ignorarArmadura = Math.max(0, Number(ignorarArmaduraPontos) || 0);

    if (alvoTipo === "ficha") {
        const snap = await get(ref(db, caminhoMesa(`fichas/${alvoId}`)));
        if (!snap.exists()) throw new Error("Ficha do alvo não encontrada.");
        const raw = snap.val();
        const nomeAlvo = (raw.config && raw.config.nomeExibicao) || alvoId;
        // Quando pvAtual ainda não foi definido (ficha nova/em criação,
        // ainda sem dano registrado), o padrão tem que ser o PV MÁXIMO
        // calculado — nunca 0. Usar 0 aqui fazia qualquer dano aplicado
        // a um personagem ainda em criação "matar" ele na hora, mesmo
        // sem nunca ter perdido PV de verdade (a mesma convenção de
        // "sem dano registrado = PV cheio" já usada em toda parte,
        // ex: calcularEstadoSaude em regras.js).
        const dadosRaw = raw.dados || {};
        // Precisamos dos modificadores estruturados da ficha do alvo em
        // qualquer caso agora (não só quando pvAtual está indefinido):
        // o alvo "defesa" (Vantagem/Item/Especialização — ver
        // listaAlvosModificador em regras.js) é uma redução de dano
        // GENÉRICA (não filtrada por tipo de dano nem por local
        // mirado, ao contrário da armadura), então precisa entrar em
        // toda aplicação de dano.
        const fichaNormalizada = normalizarFicha(raw);
        const modificadoresAlvo = (await carregarAlvo("ficha", alvoId)).modificadores;
        const bonusDefesaGenerica = Math.max(0, somaModificadoresPara("defesa", modificadoresAlvo));
        let pvMaximoRaw = 0;
        if (dadosRaw.pvAtual === null || dadosRaw.pvAtual === undefined) {
            const derivadosRaw = calcularDerivados(fichaNormalizada.dados, modificadoresAlvo);
            const bonusExtraRaw = Number(dadosRaw.pvBonusExtra) || 0;
            const totalCalculadoRaw = Math.round(derivadosRaw.recursos.pv.total) + bonusExtraRaw;
            const overrideRaw = dadosRaw.pvMaximoOverride;
            pvMaximoRaw = (overrideRaw !== null && overrideRaw !== undefined && overrideRaw !== "") ? (Number(overrideRaw) || 0) : totalCalculadoRaw;
        }
        const pvAtual = (dadosRaw.pvAtual !== null && dadosRaw.pvAtual !== undefined) ? Number(dadosRaw.pvAtual) : pvMaximoRaw;
        // PV máximo "de verdade" (não só o fallback pvMaximoRaw calculado
        // acima só pro caso de pvAtual indefinido) — precisamos dele
        // sempre agora, pra decidir a CHANCE de ferida por dano (ver
        // chanceFeridaPorDano abaixo): usa a mesma fórmula centralizada
        // de calcularPvMaximo (regras.js), reaproveitando fichaNormalizada
        // que já foi montada acima.
        const pvMaximoFicha = calcularPvMaximo(fichaNormalizada);
        const inventario = raw.inventario || {};
        // Desvantagem Frágil (manual pg. 18): dobra o dano recebido de
        // qualquer tipo de ataque. Aplicada sobre o dano BRUTO do golpe
        // (mesmo ponto do pipeline em que o Acerto Crítico dobra o dano
        // em ficha.js, ANTES da redução de armadura), pra empilhar de
        // forma consistente com qualquer outro multiplicador de dano já
        // embutido em danoBruto (crítico, queima-roupa, etc.).
        const ehFragil = temDesvantagemFragil(raw.desvantagens);
        const brutoComFragil = ehFragil ? brutoNum * MULTIPLICADOR_DANO_FRAGIL : brutoNum;
        // Recuperação de PV em andamento (manual, "Saúde e PVs"): "Danos
        // recebidos quando em recuperação são aumentados em 50%".
        // Mesmo ponto do pipeline que Frágil (multiplica o bruto, ANTES
        // da redução de armadura) — os dois efeitos empilham em
        // sequência caso o personagem esteja Frágil E em recuperação ao
        // mesmo tempo.
        const emRecuperacao = !!(dadosRaw.recuperacaoPV && dadosRaw.recuperacaoPV.ativa);
        const brutoComRecuperacao = emRecuperacao ? brutoComFragil * MULTIPLICADOR_DANO_RECUPERACAO : brutoComFragil;
        let algumColeteFreouOTiro = false;
        const reducaoBruta = tipoDanoKey ? Object.values(inventario)
            .filter(it => it.categoria === "levando" && it.ativo !== false && Array.isArray(it.reducoesDano)
                && (localArmadura == null || it.localProtegido === localArmadura))
            .reduce((acc, it) => {
                const entrada = it.reducoesDano.find(r => r.tipo === tipoDanoKey);
                if (!entrada) return acc;
                const valorBase = Number(entrada.valor) || 0;
                // Redução do Dano por Colete x Calibre (manual pg. 53) —
                // só entra em jogo quando SABEMOS o calibre do tiro
                // (calibreProjetil informado) E esse item tem uma
                // classeProtecao cadastrada (colete de verdade, não
                // placa genérica/upgrade sem calibre associado). Sem
                // isso, mantém o comportamento de sempre (multiplicador
                // 1, redução cheia) — ver multiplicadorReducaoPorClasse
                // em regras.js.
                if (calibreProjetil && it.classeProtecao) {
                    const diferenca = diferencaClasseCalibreVsColete(calibreProjetil, it.classeProtecao);
                    const multiplicador = multiplicadorReducaoPorClasse(diferenca);
                    if (multiplicador > 0) algumColeteFreouOTiro = true;
                    return acc + Math.floor(valorBase * multiplicador);
                }
                return acc + valorBase;
            }, 0) : 0;
        // Força Bruta nível 2/4 (manual pg. 22): "golpes ignoram armadura
        // em pontos igual [ao dobro de] sua Força" — subtrai da redução
        // de armadura do alvo ANTES de aplicar no dano (nunca deixa a
        // redução negativa).
        const reducao = Math.max(0, reducaoBruta - ignorarArmadura) + bonusDefesaGenerica;
        const brutoComFragilArredondado = Math.round(brutoComRecuperacao);
        let danoFinal = Math.max(0, brutoComFragilArredondado - reducao);
        // Piso de dano mínimo contundente (manual pg. 53): só entra
        // quando sabemos o calibre do tiro E pelo menos um colete no
        // local acertado efetivamente freou o impacto (nem que seja em
        // parte — ver algumColeteFreouOTiro acima). Ignora a redução
        // (compara com o danoFinal já reduzido) e, se vencer, troca o
        // tipo de dano final pra contundente — devolvido em
        // tipoDanoFinalAjustado pra quem chamou usar no log e nas
        // regras que dependem de tipo de dano (ex.: contundente na
        // cabeça = aviso de Desmaio).
        let tipoDanoFinalAjustado = tipoDanoKey;
        if (calibreProjetil) {
            const resultadoPiso = aplicarPisoDanoContundenteColete({
                danoOriginal: brutoComFragilArredondado,
                danoAposReducao: danoFinal,
                coleteFreouAlgumaParte: algumColeteFreouOTiro
            });
            danoFinal = resultadoPiso.danoFinal;
            if (resultadoPiso.pisoAplicado) tipoDanoFinalAjustado = "contusao";
        }
        const novoPv = pvAtual - danoFinal;
        await update(ref(db, caminhoMesa(`fichas/${alvoId}/dados`)), { pvAtual: novoPv });
        await sincronizarParticipantesCombateDoAlvo("ficha", alvoId);
        // Coma (item 6 do plano de saúde/complicações): gatilho
        // automático quando o PV cai abaixo de 1/10 do total. Não cria
        // Ação Pendente de novo se a ficha já estiver em coma (evita
        // spam a cada novo golpe recebido enquanto ela seguir lá
        // embaixo) — o Mestre confirma/rejeita como qualquer outra
        // pendência (ver confirmarAcaoPendente "confirmar_coma" abaixo).
        const jaEmComa = !!(dadosRaw.coma && dadosRaw.coma.ativo);
        if (pvMaximoFicha > 0 && novoPv < pvMaximoFicha / 10 && !jaEmComa) {
            await criarAcaoPendente({
                tipo: "confirmar_coma",
                fichaId: alvoId,
                nomeJogador: nomeAlvo,
                detalhe: `${nomeAlvo} caiu pra ${novoPv}/${pvMaximoFicha} PV (menos de 1/10 do total) — risco de coma.`,
                payload: { fichaId: alvoId, origem: "pv_abaixo_de_um_decimo" }
            });
        }
        // Desmaio Genérico (item 4 do plano de saúde/complicações):
        // dano ÚNICO ≥ 1/5 do PV total, estando a ficha já "Machucado"
        // ou "Muito Machucado" DEPOIS de levar o golpe (ver
        // deveConfirmarDesmaio em regras.js). Vira Ação Pendente de
        // verdade — mesmo padrão de "iniciar_recuperacao_pv" — não uma
        // nota automática de log.
        const temToleranciaAlvo = temPericiaTreinada(fichaNormalizada.pericias, "Tolerância");
        if (deveConfirmarDesmaio(danoFinal, novoPv, pvMaximoFicha, temToleranciaAlvo)) {
            await criarAcaoPendente({
                tipo: "confirmar_desmaio",
                fichaId: alvoId,
                nomeJogador: nomeAlvo,
                detalhe: `${nomeAlvo} levou ${danoFinal} de dano num golpe só (≥ 1/5 do PV total) e está em ${novoPv}/${pvMaximoFicha} PV — teste de Constituição dif 18 contra desmaio.`,
                payload: { fichaId: alvoId, dano: danoFinal, pvAtual: novoPv, pvMaximo: pvMaximoFicha }
            });
        }
        // Amputação por Limiar de Dano (item 5 do plano de saúde/
        // complicações): dois limiares de dano ÚNICO (ver
        // limiarAmputacaoPorDano em regras.js) — não empilha estado
        // nenhum (diferente de coma/desmaio), é por golpe: cada hit que
        // bater o limiar vira uma nova Ação Pendente pro Mestre validar.
        // `localFerida` (plano-silhueta-saude.txt, Fase 6) — presente só
        // quando o golpe veio de um Golpe Mirado de verdade (ver os dois
        // pontos que chamam aplicarDano com esse 8º parâmetro); ausente
        // pra dano genérico (queda, arremesso, explosão etc., que não
        // têm um "local" pra apontar) — confirmarAcaoPendente só grava
        // ferida.amputado quando esse campo veio preenchido.
        const limiteAmputacao = limiarAmputacaoPorDano(danoFinal, pvMaximoFicha);
        if (limiteAmputacao) {
            const rotuloLimite = limiteAmputacao === "membro" ? "membro (≥ 1/5 do PV total)" : "dedo ou orelha (≥ 1/10 do PV total)";
            await criarAcaoPendente({
                tipo: "confirmar_amputacao",
                fichaId: alvoId,
                nomeJogador: nomeAlvo,
                detalhe: `${nomeAlvo} levou ${danoFinal} de dano num golpe só — bateu o limiar de amputação de ${rotuloLimite}.`,
                payload: { fichaId: alvoId, dano: danoFinal, limiteBatido: limiteAmputacao, local: localFerida || null }
            });
        }
        // danoBruto exibido já inclui o +50% de Frágil e/ou o +50% de
        // recuperação (quando aplicáveis), pra bater com a conta
        // "bruto - redução = final" mostrada no Log.
        return { nomeAlvo, danoBruto: brutoComFragilArredondado, fragil: ehFragil, emRecuperacao, reducao, danoFinal, novoPv, pvMaximo: pvMaximoFicha, tipoDanoFinalAjustado };
    }

    const snap = await get(ref(db, caminhoMesa(`npcs/${alvoId}`)));
    if (!snap.exists()) throw new Error("NPC alvo não encontrado.");
    const npc = snap.val();
    const nomeAlvo = npc.nome || "NPC";
    // Mesma correção do ramo de ficha logo acima: sem pvAtual definido,
    // o padrão é o PV máximo do NPC (npc.pvs), não 0.
    const pvAtual = (npc.pvAtual !== null && npc.pvAtual !== undefined) ? Number(npc.pvAtual) : (Number(npc.pvs) || 0);
    // NPCs não têm armadura detalhada por parte do corpo — reducoesDano
    // deles continua valendo pra qualquer local mirado (simplificação;
    // só a ficha de jogador tem localProtegido por item). Pelo mesmo
    // motivo, a Redução do Dano por Colete x Calibre (manual pg. 53)
    // também não se aplica aqui — reducoesDano de NPC não tem
    // classeProtecao por entrada, então calibreProjetil é ignorado
    // nesse ramo (tipoDanoFinalAjustado sempre igual a tipoDanoKey).
    const reducoesNpc = (npc.reducoesDano && npc.reducoesDano.length)
        ? npc.reducoesDano
        : (npc.protecaoTipo ? [{ tipo: npc.protecaoTipo, valor: npc.protecaoValor || 0 }] : []);
    const reducaoBrutaNpc = tipoDanoKey
        ? reducoesNpc.reduce((acc, r) => acc + (r.tipo === tipoDanoKey ? (Number(r.valor) || 0) : 0), 0)
        : 0;
    // Vantagem "defesa" (redução de dano genérica, ver aplicarDano pro
    // ramo de ficha acima) também vale pra NPC — mesmo alvo, mesma regra.
    const bonusDefesaGenericaNpc = Math.max(0, somaModificadoresPara("defesa", (await carregarAlvo("npc", alvoId)).modificadores));
    const reducao = Math.max(0, reducaoBrutaNpc - ignorarArmadura) + bonusDefesaGenericaNpc;
    // Frágil e recuperação de PV valem pra NPC igual valem pra jogador
    // (mesmo ponto do pipeline: multiplicam o bruto, antes da redução).
    const ehFragil = temDesvantagemFragil(npc.desvantagens);
    const emRecuperacao = !!(npc.recuperacaoPV && npc.recuperacaoPV.ativa);
    const brutoNpc = Math.round(brutoNum
        * (ehFragil ? MULTIPLICADOR_DANO_FRAGIL : 1)
        * (emRecuperacao ? MULTIPLICADOR_DANO_RECUPERACAO : 1));
    const danoFinal = Math.max(0, brutoNpc - reducao);
    const novoPv = pvAtual - danoFinal;
    await update(ref(db, caminhoMesa(`npcs/${alvoId}`)), { pvAtual: novoPv });
    await sincronizarParticipantesCombateDoAlvo("npc", alvoId);
    return { nomeAlvo, danoBruto: brutoNpc, fragil: ehFragil, emRecuperacao, reducao, danoFinal, novoPv, tipoDanoFinalAjustado: tipoDanoKey };
}

// Cura imediata (Parte 5.6 — Bioquímico "Restaure N PVs"). Espelha
// aplicarDano acima (mesma resolução de alvoTipo "ficha"/"npc"), só
// que somando em vez de subtrair, e sem nenhuma das complicações de
// dano (armadura, Frágil, coma, desmaio, amputação não fazem sentido
// pra cura). Trava em pvMaximo — cura nunca deixa o alvo "acima do
// teto" (mesmo pvMaximo calculado por calcularPvMaximo pro caso de
// ficha; npc.pvs pro caso de NPC).
export async function curarAlvo(alvoTipo, alvoId, valorCura) {
    const curaNum = Math.max(0, Number(valorCura) || 0);

    if (alvoTipo === "ficha") {
        const snap = await get(ref(db, caminhoMesa(`fichas/${alvoId}`)));
        if (!snap.exists()) throw new Error("Ficha do alvo não encontrada.");
        const raw = snap.val();
        const nomeAlvo = (raw.config && raw.config.nomeExibicao) || alvoId;
        const dadosRaw = raw.dados || {};
        const fichaNormalizada = normalizarFicha(raw);
        const pvMaximoFicha = calcularPvMaximo(fichaNormalizada);
        // Mesmo fallback de "sem pvAtual definido = PV máximo" já usado
        // em aplicarDano, pra ficha ainda em criação/sem dano registrado.
        let pvMaximoRaw = 0;
        if (dadosRaw.pvAtual === null || dadosRaw.pvAtual === undefined) {
            const modificadoresAlvo = coletarModificadores(fichaNormalizada);
            const derivadosRaw = calcularDerivados(fichaNormalizada.dados, modificadoresAlvo);
            const bonusExtraRaw = Number(dadosRaw.pvBonusExtra) || 0;
            const totalCalculadoRaw = Math.round(derivadosRaw.recursos.pv.total) + bonusExtraRaw;
            const overrideRaw = dadosRaw.pvMaximoOverride;
            pvMaximoRaw = (overrideRaw !== null && overrideRaw !== undefined && overrideRaw !== "") ? (Number(overrideRaw) || 0) : totalCalculadoRaw;
        }
        const pvAtual = (dadosRaw.pvAtual !== null && dadosRaw.pvAtual !== undefined) ? Number(dadosRaw.pvAtual) : pvMaximoRaw;
        const novoPv = pvMaximoFicha > 0 ? Math.min(pvMaximoFicha, pvAtual + curaNum) : pvAtual + curaNum;
        await update(ref(db, caminhoMesa(`fichas/${alvoId}/dados`)), { pvAtual: novoPv });
        await sincronizarParticipantesCombateDoAlvo("ficha", alvoId);
        return { nomeAlvo, curaAplicada: novoPv - pvAtual, pvAtual: novoPv, pvMaximo: pvMaximoFicha };
    }

    const snap = await get(ref(db, caminhoMesa(`npcs/${alvoId}`)));
    if (!snap.exists()) throw new Error("NPC alvo não encontrado.");
    const npc = snap.val();
    const nomeAlvo = npc.nome || "NPC";
    // NPC detalhado: o teto da cura é o mesmo PV máximo que o combate
    // mostra (com bônus/penalidades de PV), não só o npc.pvs digitado.
    const alvoNpc = await carregarAlvo("npc", alvoId);
    const pvMaximoNpc = (alvoNpc && alvoNpc.ficha) ? calcularPvMaximo(alvoNpc.ficha) : (Number(npc.pvs) || 0);
    const pvAtual = (npc.pvAtual !== null && npc.pvAtual !== undefined) ? Number(npc.pvAtual) : pvMaximoNpc;
    const novoPv = pvMaximoNpc > 0 ? Math.min(pvMaximoNpc, pvAtual + curaNum) : pvAtual + curaNum;
    await update(ref(db, caminhoMesa(`npcs/${alvoId}`)), { pvAtual: novoPv });
    await sincronizarParticipantesCombateDoAlvo("npc", alvoId);
    return { nomeAlvo, curaAplicada: novoPv - pvAtual, pvAtual: novoPv, pvMaximo: pvMaximoNpc };
}

// ---------------------------------------------------------------------
// Causar dano a um VEÍCULO (manual pg. 36-43, Fase 2 do plano — ver
// plano-veiculos-fase2.txt). Veículo ainda não é participante do
// Gerenciador de Combate (isso é Fase 9, fora de escopo), então este é
// o único jeito de aplicar dano nele por enquanto: endereçado por
// fichaId+veiculoId em vez de participanteId, disparado manualmente
// pelo Mestre (ver botão "Aplicar dano" no card do veículo, ficha.js).
// A conta em si (redução por Proteção, PV, quantos "quintos" de PV
// máximo foram cruzados, quais deteriorações aplicar) é toda pura em
// aplicarDanoVeiculo (regras.js) — esta função só lê o veículo atual do
// Firebase, chama a regra, e grava o resultado de volta.
// ---------------------------------------------------------------------
export async function causarDanoVeiculo(fichaId, veiculoId, danoBruto, atributoEscolhido) {
    const snap = await get(ref(db, caminhoMesa(`fichas/${fichaId}/veiculos/${veiculoId}`)));
    if (!snap.exists()) throw new Error("Veículo não encontrado.");
    const veiculo = snap.val();
    const resultado = aplicarDanoVeiculo(veiculo, danoBruto, atributoEscolhido);
    await update(ref(db, caminhoMesa(`fichas/${fichaId}/veiculos/${veiculoId}`)), {
        pvAtual: resultado.pvAtualDepois,
        deterioracoes: resultado.deterioracoesResultantes
    });
    return { ...resultado, nomeVeiculo: veiculo.nome || "Veículo" };
}

// ---------------------------------------------------------------------
// Status por turno (Tick System) — efeitos que ficam "grudados" num
// participante do Gerenciador de Combate e se resolvem sozinhos a cada
// troca de turno, com contagem regressiva própria. Guardados em
// combateAtivo/participantes/{id}/statusAtivos/{chave} — cada chave é
// um efeito independente (dá pra ter mais de um ativo ao mesmo tempo).
// Processados em processarStatusInicioTurno(), chamada de dentro de
// avancarTurnoCombate() logo abaixo.
// ---------------------------------------------------------------------

// Motor genérico de "status por turno" — grava qualquer efeito com
// contagem regressiva própria em
// combateAtivo/participantes/{id}/statusAtivos/{chave nova}. Cada
// chamador monta o objeto `dadosStatus` já no formato final (precisa
// ter pelo menos `tipo`, `label` e `turnosRestantes` — processarStatus
// InicioTurno abaixo é quem decide o que fazer com cada `tipo`).
// Extraído do antigo aplicarSangramento (que fazia isso inline, só pra
// sangramento) pra virar a base compartilhada de todos os efeitos de
// status por turno, incluindo os dos materiais químicos.
export async function aplicarStatusPorTurno(participanteId, dadosStatus) {
    if (!participanteId) return null;
    const novaRef = push(ref(db, caminhoMesa(`combateAtivo/participantes/${participanteId}/statusAtivos`)));
    await set(novaRef, dadosStatus);
    return { id: novaRef.key, ...dadosStatus };
}
