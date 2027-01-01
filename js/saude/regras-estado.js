// CHUVA DE NEON — regras-estado (recortado do antigo regras.js)
import { buscarPericiaPorNome } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { modificadoresQueAfetam, ALVO_TESTES_POR_CATEGORIA } from "../ficha/regras-modificadores.js?v=20270101-concentracao1";


// Total de rolagem de uma perícia: SOMENTE o nível da perícia + modificadores
// estruturados que apontam pra ela. O manual trata perícia e atributo como
// rolagens distintas — somar o atributo aqui duplicaria o bônus quando o
// jogador já testa "perícia OU atributo" em testes disputados/golpes.
// `penalidadeSaude` é o desconto vindo do estado de saúde atual (ver
// calcularEstadoSaude abaixo): 0 normalmente, -2 se Machucado, -4 se
// Muito Machucado. Parâmetro opcional (default 0) pra não quebrar
// nenhuma chamada existente que ainda não repassa esse valor.
// `limiteNivel` (opcional, ver tagPermiteLimiteRolagemPorNivel em
// dados-manual.js): quando um número >= 0 é passado, capa só o
// componente NÍVEL da perícia nesse teto (min(nivel, limiteNivel)) —
// ex.: perícia Arrombamento 3 usando um Destrave nível 2 com "Limitar
// rolagem" marcado rola só com nível 2. Ajustes (modificadores) e
// penalidade de saúde continuam somando por cima, sem cap — o limite é
// só sobre o quanto a PERÍCIA em si conta, não sobre o resultado final.
// Undefined/null (padrão) não capa nada, comportamento igual a antes.
export function calcularTotalPericia(pericia, dadosPrimarios, modificadoresPlanos, penalidadeSaude = 0, limiteNivel = null) {
    let nivel = Number(pericia.nivel) || 0;
    if (limiteNivel !== null && limiteNivel !== undefined) {
        nivel = Math.min(nivel, Number(limiteNivel) || 0);
    }
    const ajustesPericia = modificadoresQueAfetam(`pericia:${pericia.nome}`, modificadoresPlanos);
    // Perícia "legado" (fora da lista fechada do manual — ver `legado`
    // em normalizacao.js) não tem categoria conhecida, então não recebe
    // bônus genérico de categoria — só o ajuste direto por nome acima.
    const infoPericia = buscarPericiaPorNome(pericia.nome);
    const alvoCategoria = infoPericia ? ALVO_TESTES_POR_CATEGORIA[infoPericia.categoria] : null;
    const ajustesCategoria = alvoCategoria ? modificadoresQueAfetam(alvoCategoria, modificadoresPlanos) : [];
    // "Rolagem de X" (X = atributo dessa perícia, ver PERICIAS_MANUAL em
    // dados-manual.js) — família DIFERENTE de "X" (atributo:X), que só
    // mexe no valor do atributo (ver atributoPrimarioEfetivo). Perícia
    // legado sem infoPericia não recebe (não tem atributo cadastrado).
    const ajustesRolagemAtributo = infoPericia && infoPericia.atributo
        ? modificadoresQueAfetam(`rolagem:${infoPericia.atributo}`, modificadoresPlanos)
        : [];
    const ajustes = [...ajustesPericia, ...ajustesCategoria, ...ajustesRolagemAtributo];
    const somaAjustes = ajustes.reduce((acc, m) => acc + m.valor, 0);
    const penalidade = Number(penalidadeSaude) || 0;
    return {
        nivel,
        ajustes,
        penalidadeSaude: penalidade,
        total: nivel + somaAjustes + penalidade
    };
}

// ---------------------------------------------------------------------
// Capacidade de carga e penalidade de velocidade (manual pg. 16).
// limite = 6 + Constituição x 2. Sem penalidade até 60% do limite.
// ---------------------------------------------------------------------
export function calcularCarga(constituicao, pesoTotal) {
    const limite = 6 + (Number(constituicao) || 0) * 2;
    const pct = limite > 0 ? pesoTotal / limite : 0;
    let penalidadeVelocidade = 0;
    if (pct > 0.9) penalidadeVelocidade = -3;
    else if (pct > 0.75) penalidadeVelocidade = -2;
    else if (pct > 0.6) penalidadeVelocidade = -1;
    return {
        limite,
        pesoTotal,
        percentual: limite > 0 ? (pesoTotal / limite) * 100 : 0,
        semPenalidadeAte: limite * 0.6,
        penalidadeVelocidade
    };
}

// ---------------------------------------------------------------------
// Estado de saúde por PV atual (regra de ferimentos).
//
// "Machucado": ao chegar a 1/2 do PV máximo — Velocidade -2 e -2 em
// todos os testes.
// "Muito Machucado": ao chegar a 1/3 do PV máximo — Velocidade cai pela
// metade e -4 em todos os testes. Os dois estados NÃO se acumulam: ao
// atingir "Muito Machucado" (que por definição também está a 1/2 ou
// menos do PV), só o efeito mais severo vale.
//
// Perícia Tolerância (CON, manual): resistência maior a dor física e
// desconforto. Quando TREINADA (nível >= 1), empurra o limiar de "Muito
// Machucado" de 1/3 pra 1/4 do PV máximo — o personagem aguenta mais
// dano antes de ficar realmente incapacitado. Não muda o limiar de
// "Machucado" (continua 1/2) nem os valores das penalidades.
// ---------------------------------------------------------------------
export const LIMIAR_MACHUCADO = 1 / 2;
export const LIMIAR_MUITO_MACHUCADO_PADRAO = 1 / 3;
export const LIMIAR_MUITO_MACHUCADO_COM_TOLERANCIA = 1 / 4;

// Perícia com nível 0 (ou ausente da ficha) não conta como treinada —
// mesma convenção usada em modificadorDePericiaComPenalidade (ficha.js).
export function temPericiaTreinada(pericias, nomePericia) {
    return Object.values(pericias || {}).some(p => p.nome === nomePericia && (Number(p.nivel) || 0) > 0);
}

// `ignorarPenalidade` (default false): quando o Godmode do Mestre está
// ativo (ver mestre.js/ficha.js), o estado de Machucado/Muito Machucado
// (e a Morte por PV — ver abaixo) deixa de ter qualquer efeito mecânico
// — mesma filosofia de "Godmode ignora tudo" já usada pra trava de
// edição. Devolve o mesmo formato "vazio" do caso de PV máximo 0 (sem
// estado, sem badge, sem penalidade).
export function calcularEstadoSaude(pvAtual, pvMaximo, temTolerancia = false, ignorarPenalidade = false) {
    const max = Number(pvMaximo) || 0;
    const vazio = { estado: null, label: null, penalidadeTestes: 0, penalidadeVelocidade: 0, metadeVelocidade: false, morte: false };
    if (max <= 0) return vazio;
    if (ignorarPenalidade) return vazio;

    // PV atual ainda não definido (ficha nova/NPC recém-criado) conta
    // como PV cheio — não há ferimento registrado ainda.
    const atual = (pvAtual === null || pvAtual === undefined) ? max : (Number(pvAtual) || 0);

    // Em 0 PV (ou menos) o personagem morre — mesma regra de "Morte" já
    // usada pra Energia em calcularEstadoEnergia (ver abaixo). É checado
    // ANTES de Muito Machucado porque 0 sempre está dentro daquele
    // limiar também — só o efeito mais severo (morte) deve valer.
    if (atual <= 0) {
        return {
            estado: "morte",
            label: "Morte",
            penalidadeTestes: 0,
            penalidadeVelocidade: 0,
            metadeVelocidade: false,
            morte: true
        };
    }

    const limiarMuitoMachucado = temTolerancia ? LIMIAR_MUITO_MACHUCADO_COM_TOLERANCIA : LIMIAR_MUITO_MACHUCADO_PADRAO;

    if (atual <= max * limiarMuitoMachucado) {
        return {
            estado: "muito_machucado",
            label: "Muito Machucado",
            penalidadeTestes: -4,
            penalidadeVelocidade: 0,
            metadeVelocidade: true,
            morte: false
        };
    }
    if (atual <= max * LIMIAR_MACHUCADO) {
        return {
            estado: "machucado",
            label: "Machucado",
            penalidadeTestes: -2,
            penalidadeVelocidade: -2,
            metadeVelocidade: false,
            morte: false
        };
    }
    return vazio;
}

// ---------------------------------------------------------------------
// Desmaio Genérico (item 4 do plano de saúde/complicações): gatilho pra
// virar Ação Pendente pro Mestre quando um golpe único é grande E a
// ficha já está machucada DEPOIS de levar esse golpe. Não decide nada
// sozinha — só sinaliza a condição; quem confirma/rejeita é sempre o
// Mestre (ver criarAcaoPendente "confirmar_desmaio" em mestre.js).
export function deveConfirmarDesmaio(danoFinal, novoPv, pvMaximo, temTolerancia = false) {
    const max = Number(pvMaximo) || 0;
    if (max <= 0) return false;
    if ((Number(danoFinal) || 0) < max / 5) return false;
    const estado = calcularEstadoSaude(novoPv, max, temTolerancia, false);
    return estado.estado === "machucado" || estado.estado === "muito_machucado";
}

// ---------------------------------------------------------------------
// Amputação por Limiar de Dano (item 5 do plano de saúde/complicações):
// dois limiares de dano ÚNICO, independentes de golpe mirado (que já
// tem sua própria regra obrigatória — ver notaEfeitoLocal em mestre.js
// — as duas podem coexistir/dobrar no mesmo golpe). Só acha o limiar
// batido; não decide NADA sozinha — quem confirma/valida é sempre o
// Mestre (ver criarAcaoPendente "confirmar_amputacao" em mestre.js), já
// que a ficha não tem hoje um sistema de "membros" pra remover
// automaticamente.
export function limiarAmputacaoPorDano(danoFinal, pvMaximo) {
    const max = Number(pvMaximo) || 0;
    const dano = Number(danoFinal) || 0;
    if (max <= 0 || dano <= 0) return null;
    if (dano >= max / 5) return "membro";
    if (dano >= max / 10) return "dedo_orelha";
    return null;
}

// ---------------------------------------------------------------------
// Dilaceração (item 7 do plano de saúde/complicações): decide se ESSE
// golpe específico dilacera. Três fontes independentes (manual):
//   a) dano de EXPLOSÃO ≥ metade do PV total do alvo — automático por
//      tipo de dano, não depende de checkbox nenhum;
//   b) arma (fogo OU branca) marcada `dilacera: true` + ACERTO
//      CRÍTICO;
//   c) arma BRANCA marcada `dilacera: true` E
//      `dilaceraEmGolpeNormal: true` — dilacera em qualquer acerto,
//      não só crítico.
// ---------------------------------------------------------------------
export function golpeDilacera({ ehExplosao = false, danoFinal = 0, pvMaximo = 0, dilacera = false, dilaceraEmGolpeNormal = false, criticoPositivo = false, ehArmaBranca = false } = {}) {
    if (ehExplosao) {
        const max = Number(pvMaximo) || 0;
        return max > 0 && (Number(danoFinal) || 0) >= max / 2;
    }
    if (!dilacera) return false;
    if (criticoPositivo) return true;
    return ehArmaBranca && dilaceraEmGolpeNormal;
}

// Sangramento Profundo (item 7): só roda se o golpe dilacerou (ver
// golpeDilacera acima) E o dano final bateu 1/3 do PV total do alvo —
// dif e dano ficam a cargo de testarSangramentoProfundo em mestre.js.
export function deveTestarSangramentoProfundo(dilacerou, danoFinal, pvMaximo) {
    const max = Number(pvMaximo) || 0;
    if (!dilacerou || max <= 0) return false;
    return (Number(danoFinal) || 0) >= max / 3;
}

// ---------------------------------------------------------------------
// Recuperação de PVs (manual, seção "Saúde e PVs").
//
// O tempo de recuperação NÃO é fixo por PV perdido — é proporcional à
// porcentagem de PVs perdidos em relação ao total do personagem, numa
// escala de 30 dias pra recuperar 100% do PV:
//
//   Tempo Base (dias) = (PVs Perdidos / PVs Totais) × 30
//
// Exemplo do manual: Victor tem 200 PVs totais e perdeu 150.
//   Tempo Base = (150/200) × 30 = 22,5 dias → arredondado pra baixo: 22 dias.
//
// A recuperação só começa DEPOIS que o Mestre autoriza o pedido na fila
// de Ações Pendentes (ver criarAcaoPendente "iniciar_recuperacao_pv" /
// confirmarAcaoPendente em mestre.js) — o jogador não pode simplesmente
// setar isso sozinho.
//
// Infecção (manual, "Complicações de ferimentos" — ver aplicarInfeccao
// em mestre.js): personagem com infecção ativa tem esse tempo de
// repouso aumentado em 50%. O multiplicador é aplicado ANTES do
// arredondamento final pra baixo, não depois — senão "Tempo Base
// arredondado × 1.5" poderia dar um resultado diferente de "Tempo Base
// × 1.5, arredondado".
// ---------------------------------------------------------------------
export function calcularTempoRecuperacaoPV(pvPerdidos, pvTotal, infectado = false) {
    const perdidos = Number(pvPerdidos) || 0;
    const total = Number(pvTotal) || 0;
    if (total <= 0 || perdidos <= 0) return 0;
    let tempoBase = (perdidos / total) * 30;
    if (infectado) tempoBase *= 1.5;
    return Math.floor(tempoBase);
}

// Avança uma recuperação de PV em andamento pelos dias de um Timeskip
// (ver passarVariosDias em mestre.js — é lá que isso é chamado pra CADA
// ficha com recuperação ativa, uma vez por Timeskip confirmado).
//
// `rec` é o estado salvo em fichas/{id}/dados/recuperacaoPV:
//   { ativa, pvPerdidosInicial, diasNecessarios, diasDecorridos }
// `diasPassados` é a quantidade de dias que o Timeskip avançou.
//
// A recuperação é tratada como linear ao longo dos `diasNecessarios`
// (mesma taxa de PV/dia do início ao fim) — não há como recuperar mais
// dias do que os que ainda faltavam pra completar, então se o Timeskip
// for maior do que o necessário, o excedente "sobra" (diasSobrando) em
// vez de se perder ou de recuperar PV além do que a ficha perdeu.
//
// Retorna null se não havia recuperação ativa pra essa ficha. Caso
// contrário: { pvRecuperadosNestaLeva, diasUsados, diasSobrando,
// novoDiasDecorridos, completo }.
export function avancarRecuperacaoPV(rec, diasPassados) {
    if (!rec || !rec.ativa) return null;
    const diasNecessarios = Number(rec.diasNecessarios) || 0;
    const pvPerdidosInicial = Number(rec.pvPerdidosInicial) || 0;
    if (diasNecessarios <= 0 || pvPerdidosInicial <= 0) return null;

    const diasJa = Number(rec.diasDecorridos) || 0;
    const passados = Math.max(0, Math.trunc(diasPassados) || 0);
    const diasFaltantes = Math.max(0, diasNecessarios - diasJa);
    const diasUsados = Math.min(passados, diasFaltantes);
    const diasSobrando = passados - diasUsados;
    const novoDiasDecorridos = diasJa + diasUsados;
    const completo = novoDiasDecorridos >= diasNecessarios;

    // PV recuperado é a diferença entre o total acumulado "até agora" e
    // o total acumulado "até antes desta leva de dias" — assim, se o
    // Timeskip cruzar vários avanços em sequência (não é o caso hoje,
    // mas evita erro de arredondamento acumulado caso venha a ser
    // chamado mais de uma vez pro mesmo período), a soma das levas nunca
    // ultrapassa pvPerdidosInicial.
    const pvAcumuladoAntes = Math.floor((diasJa / diasNecessarios) * pvPerdidosInicial);
    const pvAcumuladoAgora = completo ? pvPerdidosInicial : Math.floor((novoDiasDecorridos / diasNecessarios) * pvPerdidosInicial);
    const pvRecuperadosNestaLeva = pvAcumuladoAgora - pvAcumuladoAntes;

    return { pvRecuperadosNestaLeva, diasUsados, diasSobrando, novoDiasDecorridos, completo };
}

// Aplica o efeito do estado de saúde em cima de uma Velocidade já
// calculada (base do manual + modificadores estruturados, ex: carga —
// ver calcularCarga acima). Recebe/retorna o mesmo formato de
// `resultado.secundarios.velocidade` de calcularDerivados, com o efeito
// entrando como um "ajuste" a mais (pra aparecer no detalhamento), mesmo
// no caso de Muito Machucado, onde o efeito real é multiplicativo
// (metade) — o ajuste registrado é só o delta equivalente, pra manter o
// tooltip consistente (base + ajustes = total).
export function aplicarEstadoSaudeVelocidade(infoVelocidade, estadoSaude) {
    if (!estadoSaude || !estadoSaude.estado) return infoVelocidade;
    const antes = infoVelocidade.total;
    const depois = estadoSaude.metadeVelocidade ? Math.floor(antes / 2) : antes + estadoSaude.penalidadeVelocidade;
    return {
        ...infoVelocidade,
        ajustes: [...infoVelocidade.ajustes, { valor: depois - antes, origem: `Estado de saúde: ${estadoSaude.label}` }],
        total: depois
    };
}

// ---------------------------------------------------------------------
// Estado de Energia (gasto ao usar poderes/habilidades — manual).
// Energia = 6 + Constituição (ver RECURSOS acima).
//
// Em 1/2 da Energia máxima ou menos: -2 em testes físicos.
// Em 1/3 da Energia máxima ou menos: -3 em testes físicos e -2 em
// testes mentais. Os dois limiares NÃO se acumulam: ao atingir 1/3
// (que por definição também está em 1/2 ou menos), só o efeito mais
// severo vale — mesma filosofia de calcularEstadoSaude acima.
// Em 0 de Energia: Morte.
// ---------------------------------------------------------------------
export const LIMIAR_ENERGIA_BAIXA = 1 / 2;
export const LIMIAR_ENERGIA_CRITICA = 1 / 3;

// `ignorarPenalidade` (default false): mesma lógica de Godmode usada em
// calcularEstadoSaude — quando ativo, o estado de Energia deixa de ter
// qualquer efeito mecânico, inclusive a morte em 0.
export function calcularEstadoEnergia(energiaAtual, energiaMaxima, ignorarPenalidade = false) {
    const max = Number(energiaMaxima) || 0;
    const vazio = { estado: null, label: null, penalidadeFisica: 0, penalidadeMental: 0, morte: false };
    if (max <= 0) return vazio;
    if (ignorarPenalidade) return vazio;

    // Energia atual ainda não definida (ficha nova/NPC recém-criado)
    // conta como Energia cheia — mesma convenção do PV em calcularEstadoSaude.
    const atual = (energiaAtual === null || energiaAtual === undefined) ? max : (Number(energiaAtual) || 0);

    if (atual <= 0) {
        return {
            estado: "morte",
            label: "Morte",
            penalidadeFisica: 0,
            penalidadeMental: 0,
            morte: true
        };
    }
    if (atual <= max * LIMIAR_ENERGIA_CRITICA) {
        return {
            estado: "energia_critica",
            label: "Energia Crítica",
            penalidadeFisica: -3,
            penalidadeMental: -2,
            morte: false
        };
    }
    if (atual <= max * LIMIAR_ENERGIA_BAIXA) {
        return {
            estado: "energia_baixa",
            label: "Energia Baixa",
            penalidadeFisica: -2,
            penalidadeMental: 0,
            morte: false
        };
    }
    return vazio;
}
