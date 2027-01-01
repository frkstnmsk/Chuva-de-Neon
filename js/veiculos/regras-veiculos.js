// CHUVA DE NEON — regras-veiculos (recortado do antigo regras.js)
import { ATRIBUTOS_VEICULO, nivelVeiculo, precoNivelVeiculo } from "../dados/dados-manual.js?v=20270101-concentracao1";

// =====================================================================
// VEÍCULOS (manual pg. 36-43) — Fase 1 do plano (ver plano-veiculos.txt):
// modificadores derivados dos 5 atributos com escala fixa
// (ESCALAS_VEICULO em dados-manual.js) + cálculo de manutenção.
// Acessórios/Armamento fica de fora por enquanto — ver nota em
// dados-manual.js.
// =====================================================================

// ---------------------------------------------------------------------
// Proteção: PVs máximos e redução de dano do veículo, direto da escala
// (manual pg. 37). Não tem fórmula — é tabela pura — mas fica aqui (e
// não só em dados-manual.js) porque é "regra derivada" igual as outras
// funções deste arquivo: quem monta a ficha/UI não deveria precisar
// saber que por baixo é uma lookup em ESCALAS_VEICULO.
// ---------------------------------------------------------------------
export function pvMaxVeiculo(protecao) {
    return nivelVeiculo("protecao", protecao)?.pv ?? 0;
}

export function reducaoDanoVeiculo(protecao) {
    return nivelVeiculo("protecao", protecao)?.reducaoDano ?? 0;
}

// =====================================================================
// VIDA DO VEÍCULO (manual pg. 39) — Fase 2 do plano (ver
// plano-veiculos-fase2.txt): PV atual, dano e deterioração automática.
// =====================================================================

// Nível efetivo de um atributo do veículo, descontando as deteriorações
// acumuladas (ver normalizarVeiculos, normalizacao.js) — o valor
// "base" em atributos.* nunca é alterado por dano, só esse cálculo em
// cima dele na hora de usar. Clampado 0..5 igual ao nível bruto (uma
// pilha grande de deteriorações não deixa o atributo "negativo", só
// achata em 0 — pior caso, o carro fica de fato incapaz naquele
// atributo, não "pior que incapaz").
// `bonusTemporarios` (Fase 4 do plano — ver plano-veiculos-fase2.txt,
// seção "FASE 4"): array de { atributo, valor, motivo, criadoEm } —
// bônus de manobra (ex.: Cavalo de Pau "+1 Eficiência por uma cena")
// somados por cima do valor já descontado das deteriorações. Mesmo
// clamp 0..5 de sempre — sem isso, um bônus poderia empurrar o nível
// pra fora da escala e nivelVeiculo() (dados-manual.js) cairia de
// volta pro nível 0 por não achar a entrada (ela só tem níveis 0..5).
// Parâmetro opcional e com default [] — todo chamador antigo continua
// funcionando exatamente como antes.
export function atributoEfetivoVeiculo(chave, atributos = {}, deterioracoes = [], bonusTemporarios = []) {
    const base = Number(atributos[chave]) || 0;
    const perdas = (deterioracoes || []).reduce(
        (soma, d) => soma + (d && d.atributo === chave ? (Number(d.valor) || 0) : 0), 0
    );
    const bonus = (bonusTemporarios || []).reduce(
        (soma, b) => soma + (b && b.atributo === chave ? (Number(b.valor) || 0) : 0), 0
    );
    return Math.max(0, Math.min(5, base - perdas + bonus));
}

// Aplica dano a um veículo (manual pg. 39): desconta reducaoDanoVeiculo
// do PROTEÇÃO EFETIVO (já com deteriorações anteriores) antes de
// subtrair do PV — mesmo espírito da redução de armadura em
// aplicarDano (mestre.js) — e decide quantos "quintos" do PV máximo
// foram cruzados NESTE golpe, comparando quanto já tinha sido perdido
// antes com quanto passa a estar perdido depois. Cada quinto cruzado
// gera duas deteriorações novas: -1 Proteção (automático) e -1 no
// atributo escolhido por quem causou o dano (`atributoEscolhido`, com
// fallback "Velocidade" se ninguém decidir — manual: "escolhido por
// quem causou o dano ou pelo narrador").
//
// Função PURA — só calcula e devolve o resultado; não lê nem escreve
// Firebase (ver causarDanoVeiculo em mestre.js pra orquestração).
// `veiculo` é o registro já normalizado (atributos + pvAtual +
// deterioracoes, ver normalizarVeiculos).
// `pularReducao` (Fase 4 do plano): dano de manobra malsucedida (ex.:
// Cavalo de Pau/Drift, "1/10 ou 1/3 do total de PV") já é calculado EM
// CIMA do próprio PV máximo do veículo — aplicar a redução de dano da
// Proteção por cima disso contaria a resistência do veículo duas vezes
// (uma vez no próprio total de PV, que já é maior num veículo mais
// protegido, e de novo na redução). Dano externo (tiro, colisão,
// ferramenta manual do Mestre) continua reduzindo normalmente —
// default false preserva o comportamento de sempre pra esses casos.
export function aplicarDanoVeiculo(veiculo, danoBruto, atributoEscolhido, pularReducao = false) {
    const atributos = (veiculo && veiculo.atributos) || {};
    const deterioracoesAtuais = (veiculo && veiculo.deterioracoes) || [];
    const bonusTemporariosAtuais = (veiculo && veiculo.bonusTemporarios) || [];

    const protecaoEfetiva = atributoEfetivoVeiculo("protecao", atributos, deterioracoesAtuais, bonusTemporariosAtuais);
    const pvMaximo = pvMaxVeiculo(protecaoEfetiva);
    const reducao = pularReducao ? 0 : reducaoDanoVeiculo(protecaoEfetiva);

    const pvAtualAntes = (veiculo && veiculo.pvAtual !== null && veiculo.pvAtual !== undefined)
        ? Number(veiculo.pvAtual) : pvMaximo;
    const danoFinal = Math.max(0, (Number(danoBruto) || 0) - reducao);
    const pvAtualDepois = Math.max(0, pvAtualAntes - danoFinal);

    // "a cada um quinto dos PVs máximos perdidos" — usa o PV máximo
    // EFETIVO atual (já refletindo deteriorações anteriores) como a
    // régua de 1/5 em 1/5; não recalcula a régua com o PV máximo "de
    // fábrica" do veículo.
    const quinto = pvMaximo > 0 ? pvMaximo / 5 : 0;
    const perdidoAntes = Math.max(0, pvMaximo - pvAtualAntes);
    const perdidoDepois = Math.max(0, pvMaximo - pvAtualDepois);
    const quintosAntes = quinto > 0 ? Math.min(5, Math.floor(perdidoAntes / quinto)) : 0;
    const quintosDepois = quinto > 0 ? Math.min(5, Math.floor(perdidoDepois / quinto)) : 0;
    const novosQuintosCruzados = Math.max(0, quintosDepois - quintosAntes);

    const atributoOutro = (atributoEscolhido && ATRIBUTOS_VEICULO.includes(atributoEscolhido) && atributoEscolhido !== "protecao")
        ? atributoEscolhido
        : "velocidade";

    const novasDeterioracoes = [];
    for (let i = 0; i < novosQuintosCruzados; i++) {
        novasDeterioracoes.push({ atributo: "protecao", valor: 1 });
        novasDeterioracoes.push({ atributo: atributoOutro, valor: 1 });
    }

    return {
        pvMaximo,
        reducao,
        danoFinal,
        pvAtualAntes,
        pvAtualDepois,
        novosQuintosCruzados,
        atributoDeteriorado: atributoOutro,
        novasDeterioracoes,
        deterioracoesResultantes: [...deterioracoesAtuais, ...novasDeterioracoes]
    };
}

// A cada dois pontos em Proteção, o veículo sofre -1 em Velocidade
// (manual pg. 37). Sempre negativo ou zero.
export function penalidadeVelocidadePorProtecao(protecao) {
    // `|| 0` normaliza o -0 que -Math.floor(0/2) produziria — mesmo
    // valor numérico, mas -0 aparece feio se for exibido direto na UI.
    return (-Math.floor((Number(protecao) || 0) / 2)) || 0;
}

// ---------------------------------------------------------------------
// Velocidade: km/h máximo e ações por turno. O nível EFETIVO de
// Velocidade já desconta a penalidade de Proteção (ver acima) antes de
// consultar a escala de km/h — por isso nunca deve ficar negativo (o
// carro só fica parado, nível 0, não "menos que parado").
//
// Ações por turno: "cada ponto determina o número de ações que podem
// ser realizadas em um turno... limitado pelo atributo Raciocínio do
// piloto" (manual pg. 36) — usa o mesmo nível efetivo (o carro
// detonado pela Proteção baixa também fica mais lento pra agir, não só
// mais lento em km/h).
// ---------------------------------------------------------------------
export function nivelVelocidadeEfetivo(velocidade, protecao) {
    const nivelBase = Number(velocidade) || 0;
    return Math.max(0, Math.min(5, nivelBase + penalidadeVelocidadePorProtecao(protecao)));
}

export function kmhMaxVeiculo(nivelVelocidadeEfetivoValor) {
    return nivelVeiculo("velocidade", nivelVelocidadeEfetivoValor)?.kmhMax ?? 0;
}

export function acoesPorTurnoVeiculo(nivelVelocidadeEfetivoValor, raciocinioPiloto) {
    const limitePiloto = Math.max(0, Math.floor(Number(raciocinioPiloto) || 0));
    return Math.min(Math.max(0, Number(nivelVelocidadeEfetivoValor) || 0), limitePiloto);
}

// ---------------------------------------------------------------------
// Eficiência: turnos até atingir a velocidade máxima — tabela pura
// (manual pg. 36), sem modificador de outro atributo.
// ---------------------------------------------------------------------
export function turnosAteVelocidadeMaximaVeiculo(eficiencia) {
    return nivelVeiculo("eficiencia", eficiencia)?.turnosAteVelMax ?? 8;
}

// ---------------------------------------------------------------------
// Capacidade de Carga: kg máximo + penalidade em Contabilidade a
// partir do nível 3 (manual pg. 37: "cada nível a partir daqui dá -1
// em Contabilidade" — ou seja, nível 3 = -1, nível 4 = -2, nível 5 = -3).
// ---------------------------------------------------------------------
export function kgMaxVeiculo(capacidadeCarga) {
    return nivelVeiculo("capacidadeCarga", capacidadeCarga)?.kgMax ?? 0;
}

export function penalidadeContabilidadeCarga(capacidadeCarga) {
    const nivel = Number(capacidadeCarga) || 0;
    return nivel >= 3 ? -(nivel - 2) : 0;
}

// ---------------------------------------------------------------------
// Controle: bônus/penalidade em drift e em rolagens de fuga/corrida,
// além de duas capacidades binárias (manobrar, drift) — ver escala
// completa em ESCALAS_VEICULO.controle.niveis (manual pg. 37-38):
//   nível 0: -3 em TODAS as rolagens (não só drift/fuga)
//   nível 1: sem bônus, mas incapaz de realizar manobras
//   nível 2: pronto pra drift, ainda sem bônus numérico
//   nível 3-5: +1/+2/+3 em drift e em fuga/corrida
// ---------------------------------------------------------------------
export function modificadoresControleVeiculo(controle) {
    const nivel = Math.max(0, Math.min(5, Number(controle) || 0));
    return {
        nivel,
        penalidadeRolagensGerais: nivel === 0 ? -3 : 0,
        podeRealizarManobras: nivel >= 2,
        bonusDrift: nivel >= 3 ? nivel - 2 : 0,
        bonusFugaCorrida: nivel >= 3 ? nivel - 2 : 0
    };
}

// ---------------------------------------------------------------------
// Pacote único com todos os modificadores derivados dos 5 atributos —
// pensado pra UI da ficha (fase 4) chamar de uma vez só e ter tudo que
// precisa pra desenhar o card do veículo, sem repetir lookups.
// `raciocinioPiloto` é opcional (usa 0 se não vier, zerando ações por
// turno) — normalmente é o Raciocínio (já com modificadores) de quem
// está dirigindo, resolvido pela ficha.js.
//
// `deterioracoes` (Fase 2 do plano — ver plano-veiculos-fase2.txt) é
// opcional (default []): quando informado, TODA a conta abaixo passa a
// usar o nível EFETIVO de cada atributo (atributoEfetivoVeiculo), não o
// bruto — é o ponto único onde essa substituição acontece, pra não
// espalhar "atributos.velocidade - deteriorações" em cada função que
// consome o resultado. `nivel`, em cada bloco do retorno, continua
// sendo o valor BRUTO (o que foi comprado/upado — útil pra UI mostrar
// o "nível oficial" do atributo, mesmo com dano em cima); quem quiser o
// efetivo usa nivelEfetivo (só existe explicitamente em velocidade,
// que já tinha esse campo antes por causa da penalidade de Proteção —
// os outros atributos não precisam expor o efetivo à parte porque ele
// já foi consumido internamente pelas funções de lookup).
// ---------------------------------------------------------------------
// `bonusTemporarios` (Fase 4 do plano — ver plano-veiculos-fase2.txt):
// mesmo formato de atributoEfetivoVeiculo acima, opcional/default [] —
// chamadas antigas continuam idênticas a antes.
export function calcularModificadoresVeiculo(atributos = {}, raciocinioPiloto = 0, deterioracoes = [], bonusTemporarios = []) {
    const velocidadeEfetiva = atributoEfetivoVeiculo("velocidade", atributos, deterioracoes, bonusTemporarios);
    const eficienciaEfetiva = atributoEfetivoVeiculo("eficiencia", atributos, deterioracoes, bonusTemporarios);
    const protecaoEfetiva = atributoEfetivoVeiculo("protecao", atributos, deterioracoes, bonusTemporarios);
    const capacidadeCargaEfetiva = atributoEfetivoVeiculo("capacidadeCarga", atributos, deterioracoes, bonusTemporarios);
    const controleEfetivo = atributoEfetivoVeiculo("controle", atributos, deterioracoes, bonusTemporarios);

    const penalidadeVelocidade = penalidadeVelocidadePorProtecao(protecaoEfetiva);
    const nivelVelEfetivo = nivelVelocidadeEfetivo(velocidadeEfetiva, protecaoEfetiva);

    return {
        velocidade: {
            nivel: Number(atributos.velocidade) || 0,
            nivelEfetivo: nivelVelEfetivo,
            penalidadePorProtecao: penalidadeVelocidade,
            kmhMax: kmhMaxVeiculo(nivelVelEfetivo),
            acoesPorTurno: acoesPorTurnoVeiculo(nivelVelEfetivo, raciocinioPiloto)
        },
        eficiencia: {
            nivel: Number(atributos.eficiencia) || 0,
            turnosAteVelocidadeMaxima: turnosAteVelocidadeMaximaVeiculo(eficienciaEfetiva)
        },
        protecao: {
            nivel: Number(atributos.protecao) || 0,
            pvMaximo: pvMaxVeiculo(protecaoEfetiva),
            reducaoDano: reducaoDanoVeiculo(protecaoEfetiva)
        },
        capacidadeCarga: {
            nivel: Number(atributos.capacidadeCarga) || 0,
            kgMax: kgMaxVeiculo(capacidadeCargaEfetiva),
            penalidadeContabilidade: penalidadeContabilidadeCarga(capacidadeCargaEfetiva)
        },
        controle: { ...modificadoresControleVeiculo(controleEfetivo), nivel: Number(atributos.controle) || 0 },
        // Fase 5a do plano (ver plano-acessorios-veiculo.txt): entra
        // aqui pelo mesmo motivo dos outros cinco — renderizarVeiculos
        // (ficha.js) itera ATRIBUTOS_VEICULO e lê mods[chave] pra cada
        // um, então "acessorios" precisa de uma entrada aqui ou o card
        // quebra. `slotsDisponiveis` já é o nível EFETIVO (descontando
        // deterioração/bônus, via slotsAcessoriosVeiculo) — é esse
        // número que a Fase 5b/5c usam pra saber quantos slots cabem.
        acessorios: {
            nivel: Number(atributos.acessorios) || 0,
            slotsDisponiveis: slotsAcessoriosVeiculo(atributos, deterioracoes, bonusTemporarios)
        }
    };
}

// ---------------------------------------------------------------------
// Manutenção (manual pg. 41): "determinado por 1/20 do valor de cada
// atributo. Cada atributo tem um valor de manutenção; você deve pagar
// todos eles somados." O "valor" de um atributo é o preço de mercado
// do nível atual (ESCALAS_VEICULO); cada fração é arredondada pra
// baixo — mesma regra geral de arredondamento do sistema — antes de
// somar, não depois (senão dois atributos "baratos" que juntos
// fechariam outro vigésimo perderiam esse centavo).
//
// Acessórios/Armamento não entra na soma: não tem tabela de preço fixa
// por nível (cada item tem seu próprio custo) — ver nota em
// dados-manual.js.
// ---------------------------------------------------------------------

export function valorManutencaoVeiculo(atributos = {}) {
    return ATRIBUTOS_VEICULO
        .filter(chave => chave !== "acessorios")
        .reduce((soma, chave) => soma + Math.floor(precoNivelVeiculo(chave, atributos[chave]) / 20), 0);
}

// =====================================================================
// SLOTS DE ACESSÓRIOS/ARMAMENTO (manual pg. 37-38) — Fase 5a do plano
// (ver plano-acessorios-veiculo.txt, seção "FASE 5a"). O nível efetivo
// do atributo "acessorios" (deteriorações + bônus temporários, mesma
// régua de atributoEfetivoVeiculo) É a capacidade total de slots —
// leitura (A) do plano. Funções PURAS, sem Firebase.
// =====================================================================

// Capacidade total de slots do veículo — puro alias de
// atributoEfetivoVeiculo("acessorios", ...) pra deixar explícito na
// leitura do código o que esse número significa neste contexto,
// exatamente como o plano pede (não muda nada na função da Fase 2).
export function slotsAcessoriosVeiculo(atributos = {}, deterioracoes = [], bonusTemporarios = []) {
    return atributoEfetivoVeiculo("acessorios", atributos, deterioracoes, bonusTemporarios);
}

// Soma o nível de cada entrada instalada — cada acessório consome
// slots iguais ao seu próprio nível (consenso do manual, sem
// ambiguidade). `acessoriosInstalados` é o array bruto do veículo
// (ver normalizarVeiculos, normalizacao.js); entradas sem `nivel`
// numérico não contam (defensivo contra dado malformado do Firebase).
//
// `itensArmaInstalados` (Fase 5c do plano — ver
// plano-acessorios-veiculo.txt, seção "FASE 5c"): os 3 acessórios-arma
// NÃO vivem em acessoriosInstalados — são itens de inventário comuns
// com `item.instaladoEmVeiculoId` apontando pro veículo (ver
// itensArmaInstaladosEmVeiculo abaixo). Parâmetro opcional/default []
// pra toda chamada antiga (só acessórios passivos) continuar idêntica
// a antes; quem já sabe quais armas estão montadas neste veículo passa
// o array aqui pra elas também contarem contra o pool de slots. Cada
// item usa `nivelTag` (não `nivel`) como nível — mesmo campo que
// qualquer item de tag "arma" já usa em todo o resto do sistema (ver
// TAGS_ITEM, dados-manual.js).
export function slotsAcessoriosUsados(acessoriosInstalados = [], itensArmaInstalados = []) {
    const somaPassivos = (acessoriosInstalados || []).reduce(
        (soma, a) => soma + (Number(a && a.nivel) || 0), 0
    );
    const somaArmas = (itensArmaInstalados || []).reduce(
        (soma, it) => soma + (Number(it && it.nivelTag) || 0), 0
    );
    return somaPassivos + somaArmas;
}

// Slots livres = capacidade total - usados, nunca negativo (uma
// deterioração reduzindo a capacidade DEPOIS de instalar acessórios
// não "estoura" pra negativo, só zera — o excesso instalado continua
// fisicamente no carro até o Mestre decidir remover algo).
//
// `itensArmaInstalados` (Fase 5c): mesmo parâmetro opcional de
// slotsAcessoriosUsados acima, só repassado.
export function slotsAcessoriosLivres(veiculo, itensArmaInstalados = []) {
    const atributos = (veiculo && veiculo.atributos) || {};
    const deterioracoesAtuais = (veiculo && veiculo.deterioracoes) || [];
    const bonusTemporariosAtuais = (veiculo && veiculo.bonusTemporarios) || [];
    const total = slotsAcessoriosVeiculo(atributos, deterioracoesAtuais, bonusTemporariosAtuais);
    const usados = slotsAcessoriosUsados(veiculo && veiculo.acessoriosInstalados, itensArmaInstalados);
    return Math.max(0, total - usados);
}

// `acessorio` só precisa ter um campo `nivel` numérico — serve tanto
// pra uma entrada do catálogo passivo (Fase 5b) quanto, via
// instalarArmaNoVeiculo abaixo, pra um item-arma (Fase 5c). Compara
// contra os slots livres ATUAIS (já descontando o que já está
// instalado, acessório passivo OU arma — ver itensArmaInstalados).
export function podeInstalarAcessorio(veiculo, acessorio, itensArmaInstalados = []) {
    const nivel = Number(acessorio && acessorio.nivel) || 0;
    if (nivel <= 0) return false;
    return nivel <= slotsAcessoriosLivres(veiculo, itensArmaInstalados);
}
