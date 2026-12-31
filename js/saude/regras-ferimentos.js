// CHUVA DE NEON — regras-ferimentos (recortado do antigo regras.js)


// =====================================================================
// SAÚDE — Ferimentos (ver plano-sistema-saude-ferimentos.txt)
// =====================================================================
// Regras puras (dificuldades, perícias aceitas, penalidade de item) do
// sistema de feridas persistentes. A orquestração de leitura/escrita no
// Firebase (criar ferida, aplicar tratamento, sincronizar a flag
// agregada de infecção) fica em saude.js — aqui só ficam os números e
// tabelas que vêm direto do manual, igual ao resto deste arquivo.
//
// Cada ação de tratamento tem uma FAIXA de dificuldade no manual (ex:
// Suturar Ferimento: 14 corte simples a 18 corte profundo/área de
// movimento) — quem está tratando escolhe o valor dentro da faixa
// conforme a gravidade narrativa do ferimento, igual já acontece hoje
// no modal de Testar Infecção (dificuldadeInfeccao acima).
// ---------------------------------------------------------------------

// Tipos de ferida possíveis (criados automaticamente pelo golpe, ou
// lançados manualmente pelo Mestre no caso de fratura/queimadura — o
// manual não dá uma fórmula de "dano X vira fratura/queimadura").
export const TIPOS_FERIDA = ["sangramento", "corte", "projetil", "fratura", "queimadura"];

// Ações de tratamento disponíveis, cada uma associada ao(s) tipo(s) de
// ferida em que se aplica, à(s) perícia(s) que servem pra rolar o
// teste, e à faixa de dificuldade do manual.
export const TRATAMENTOS_FERIDA = {
    estancar_sangramento: {
        label: "Estancar Sangramento (Estabilização)",
        tiposFerida: ["sangramento"],
        pericias: ["Primeiros Socorros", "Medicina"],
        dificuldadeMin: 12,
        dificuldadeMax: 18,
        itensSugeridos: "Atadura, pano limpo, ou Kit de Primeiros Socorros",
        efeitoSucesso: "estancada"
    },
    remover_projetil: {
        label: "Remover Projétil",
        tiposFerida: ["projetil"],
        pericias: ["Medicina", "Cirurgia"],
        dificuldadeMin: 15,
        dificuldadeMax: 20,
        itensSugeridos: "Pinça esterilizada, bisturi, ou Kit Cirúrgico (nível 3+)",
        // NÃO usado como estado final no sucesso — sucesso em Remover
        // Projétil é caso especial em tratarFerida (saude.js): o projétil
        // sai e a ferida MUDA DE TIPO pra "corte" (estado "aberta"), já
        // que o que sobra é o ferimento que ele fez, não mais um
        // "projétil alojado". Este campo só documenta a ideia original
        // (mantido por compatibilidade de leitura, não é lido nesse
        // caminho).
        efeitoSucesso: "sem_sangramento"
    },
    suturar_ferimento: {
        label: "Suturar Ferimento (Fechar)",
        // Corte fecha direto; sangramento pode suturar de "aberta" ou
        // já "estancada"; projétil só depois de "sem_sangramento"
        // (projétil já removido) — ver feridaAceitaSutura abaixo.
        tiposFerida: ["corte", "sangramento", "projetil"],
        pericias: ["Primeiros Socorros", "Medicina"],
        dificuldadeMin: 14,
        dificuldadeMax: 18,
        itensSugeridos: "Agulha cirúrgica, fio cirúrgico, ou Kit de Sutura",
        efeitoSucesso: "tratada"
    },
    tratar_fratura: {
        label: "Tratar Fratura",
        tiposFerida: ["fratura"],
        pericias: ["Medicina"],
        dificuldadeMin: 16,
        dificuldadeMax: 22,
        itensSugeridos: "Talas, ataduras, gesso, ou Kit de Imobilização",
        efeitoSucesso: "tratada"
    },
    tratar_queimadura: {
        label: "Tratar Queimadura",
        tiposFerida: ["queimadura"],
        pericias: ["Primeiros Socorros"],
        dificuldadeMin: 12,
        dificuldadeMax: 20,
        itensSugeridos: "Soro fisiológico, pomada (queimadura), gaze não aderente",
        efeitoSucesso: "tratada"
    },
    // Cirurgia de Campo (Emergência) — item 8 do plano de saúde/
    // complicações: diferente das outras 5 ações, o SUCESSO não tem um
    // efeito fixo predefinido pro estado da ferida (efeitoSucesso: null
    // — tratado como caso especial em saude.js, que NÃO sobrescreve
    // atualizacoesFerida.estado sozinho). O Mestre lê o histórico e, se
    // fizer sentido na cena, aplica manualmente em Godmode (reverter
    // coma, estabilizar, etc.). Disponível pra qualquer tipo de ferida
    // ainda "aberta" (é uma medida de emergência, não amarrada a um
    // tipo específico de ferimento).
    cirurgia_de_campo: {
        label: "Cirurgia de Campo (Emergência)",
        tiposFerida: ["sangramento", "corte", "projetil", "fratura", "queimadura"],
        pericias: ["Cirurgia"],
        dificuldadeMin: 20,
        dificuldadeMax: 25,
        itensSugeridos: "Kit Cirúrgico completo, ambiente estéril improvisado",
        efeitoSucesso: null
    }
};

// Suturar é permitido em: ferida "corte" direto ("aberta") — inclui a
// ferida que Remover Projétil bem-sucedido vira (tipo passa a "corte",
// estado "aberta", ver tratarFerida em saude.js); ferida "sangramento"
// tanto "aberta" quanto já "estancada" (plano, seção 3 — os dois
// caminhos levam a "tratada"); ou "projetil" ainda com estado
// "sem_sangramento" — só existe em fichas com ferida antiga, de antes
// dessa mudança (registro já gravado no banco com tipo "projetil");
// Remover Projétil não deixa mais nenhuma ferida nova nesse estado.
export function feridaAceitaSutura(ferida) {
    if (!ferida) return false;
    if (ferida.tipo === "corte") return ferida.estado === "aberta";
    if (ferida.tipo === "sangramento") return ferida.estado === "aberta" || ferida.estado === "estancada";
    if (ferida.tipo === "projetil") return ferida.estado === "sem_sangramento";
    return false;
}

// Situação do item usado no tratamento (decisão da mesa, ver plano):
// item adequado (o que o manual pede) não penaliza e ainda pode ganhar
// bônus específico do item (preenchido à mão pelo tratador, igual ao
// campo de modificador livre já usado em Testar Infecção); item
// improvisado (serve, mas não é o ideal) penaliza -1; sem item nenhum
// penaliza -2.
export const PENALIDADE_ITEM_TRATAMENTO = {
    adequado: 0,
    improvisado: -1,
    nenhum: -2
};

export function modificadorPorSituacaoItem(situacao) {
    return PENALIDADE_ITEM_TRATAMENTO[situacao] ?? 0;
}

// ---------------------------------------------------------------------
// Desconto de -1/10 no tempo de recuperação de PV da FICHA INTEIRA
// (diasNecessarios), não só o risco de infecção da ferida tratada.
//
// A partir do plano "recuperação com tratamento médico" (modo
// "tratamento" no painel de Recursos Vitais — ver renderizarRecuperacaoPV
// em ficha.js e o tipo "iniciar_recuperacao_pv" em mestre.js), essa
// função passou a ser chamada UMA VEZ PARA CADA checkbox marcada no
// pedido ("Tratamento especializado" e/ou "Em hospital", cada uma -1/10),
// então pode ser aplicada 0, 1 ou 2 vezes em sequência sobre o mesmo
// valor — não empilha sozinha, quem empilha é o chamador ao invocar de
// novo. Aplicado DEPOIS do arredondamento de calcularTempoRecuperacaoPV
// (é um desconto "em cima" do valor já calculado, não parte da fórmula
// base como o +50% de infecção). Não tem mais nenhuma flag persistente
// na ficha por trás — os dois booleans vêm direto do pedido do jogador.
// ---------------------------------------------------------------------
export function aplicarReducaoTratamentoHospital(diasNecessarios, aplicarDesconto) {
    const dias = Number(diasNecessarios) || 0;
    if (!aplicarDesconto || dias <= 0) return dias;
    return Math.max(0, Math.floor(dias - dias / 10));
}

// ---------------------------------------------------------------------
// Fatores de tempo de recuperação de item médico (Fase 7 do plano de
// efeitos de equipamentos médicos — plano-efeitos-equipamentos-
// medicos.txt, efeito `fator_tempo_recuperacao`: Pomada Cicatrizante,
// Grampeador Cirúrgico, Bio-fita, Regenerador Ósseo). Gravado em
// `fichaAtual.dados.fatoresRecuperacaoItens` (objeto chaveado por
// pushKey — mesmo padrão de efeitosDrogas/efeitosItens — cada entrada
// `{ origem, fator, criadoEm }`) quando um tratamento de ferida bem-
// sucedido (Fase 4, tratarFerida em saude.js) usa um item com esse
// efeito aplicável ao TIPO daquela ferida (`tiposFerida[]`). Encadeado
// com `aplicarReducaoTratamentoHospital` acima no momento de
// calcular/recalcular `recuperacaoPV` (ver renderizarRecuperacaoPV em
// ficha.js e o tipo "iniciar_recuperacao_pv" em mestre.js) — os
// fatores são MULTIPLICADOS entre si (fatorTotal = f1 × f2 × ...)
// antes de multiplicar pelos dias, então vários efeitos simultâneos se
// compõem em vez de só o último valer.
//
// Limitação conhecida (7.3 do plano): calcularTempoRecuperacaoPV
// calcula em cima do PV TOTAL perdido pela ficha, não por ferida
// individual — não existe (ainda) um timer de recuperação por ferida.
// Um fator pensado pro manual pra UMA fratura específica (ex.:
// Regenerador Ósseo) acaba valendo como modificador GERAL da próxima
// recuperação de PV da ficha inteira, não algo isolado só daquela
// fratura. Fica registrado aqui como pendência, não resolvido nesta
// fase.
// ---------------------------------------------------------------------
export function aplicarFatoresRecuperacaoItens(diasNecessarios, fatoresRecuperacaoItens) {
    const dias = Number(diasNecessarios) || 0;
    if (dias <= 0) return dias;
    const lista = fatoresRecuperacaoItens && typeof fatoresRecuperacaoItens === "object"
        ? Object.values(fatoresRecuperacaoItens)
        : [];
    if (!lista.length) return dias;
    const fatorTotal = lista.reduce((acc, f) => acc * ((f && Number(f.fator)) || 1), 1);
    return Math.max(0, Math.floor(dias * fatorTotal));
}

// ---------------------------------------------------------------------
// Dano por margem de falha em teste de tratamento (manual, "Regras
// gerais de tratamento"): em QUALQUER falha (não só falha com
// complicação), o paciente perde 5 PVs para cada ponto que o
// resultado ficou abaixo da dificuldade. É a perda BASE de toda falha
// — a falha com complicação (d20 bruto 1-3, ver o teste `bruto <= 3`
// em tratarFerida, saude.js) soma efeitos adicionais específicos da
// ação EM CIMA desse valor, não substitui.
// Exemplo: dificuldade 18, resultado 15 -> 3 pontos abaixo -> 15 PVs.
// Sucesso (resultado >= dificuldade) não perde nada (retorna 0).
// ---------------------------------------------------------------------
export function danoPorMargemFalha(resultado, dificuldade) {
    const margem = (Number(dificuldade) || 0) - (Number(resultado) || 0);
    if (margem <= 0) return 0;
    return margem * 5;
}

// Uma ferida só é considerada FECHADA (não bloqueia mais recuperação de
// PV) quando seu estado chega em "tratada" — ver bloqueio no painel de
// Recuperação de PVs (ficha.js).
export function feridaEstaFechada(ferida) {
    return !!ferida && ferida.estado === "tratada";
}

// ---------------------------------------------------------------------
// Ferida por dano (regra de mesa, independente de Golpe Mirado): todo
// golpe que causa MAIS QUE 1/10 do PV MÁXIMO do alvo tem uma chance de
// abrir uma ferida persistente (corte/perfuração vira ferida "corte",
// contusão vira ferida "fratura" — quem decide o tipo é quem chama
// essa função, com base no tipo de dano; ver uso em mestre.js/ficha.js).
// Chance BASE de 20% assim que o dano ultrapassa esse mínimo de 1/10;
// pra cada 1/10 ADICIONAL de dano além do mínimo requerido, a chance
// sobe mais 20% (sempre limitada a 100%). Exemplos com PV máximo 100
// (mínimo = 10):
//   dano 11-19  -> 0 "décimos extras"  -> 20% de chance
//   dano 20-29  -> 1 "décimo extra"    -> 40% de chance
//   dano 30-39  -> 2 "décimos extras"  -> 60% de chance
//   dano >= 50  -> 4+ "décimos extras" -> 100% de chance (limite)
// Dano igual ou menor que o mínimo não tem chance nenhuma (retorna 0).
// ---------------------------------------------------------------------
export function chanceFeridaPorDano(danoFinal, pvMaximo) {
    const minimo = (Number(pvMaximo) || 0) / 10;
    const dano = Number(danoFinal) || 0;
    if (minimo <= 0 || dano <= minimo) return 0;
    const decimosExtras = Math.floor(dano / minimo) - 1;
    return Math.min(100, 20 + Math.max(0, decimosExtras) * 20);
}

// ---------------------------------------------------------------------
// Redução do Dano por Colete x Calibre (manual pg. 53, "Proteção
// Balística" > "Redução do dano") — passo 2 do plano
// (plano-reducao-dano-colete.txt). Duas funções pequenas, porque o
// multiplicador entra POR ITEM (cada peça de armadura pode ter sua
// própria classeProtecao, dentro do loop que soma reducoesDano em
// mestre.js) e o piso de dano mínimo entra UMA VEZ só, em cima do
// total já somado — ver Passo 3 (mestre.js/aplicarDano).
//
// 1) Multiplicador da redução DE UM ITEM, pela diferença de classe
//    (ver diferencaClasseCalibreVsColete em dados-manual.js):
//      diferencaClasse == null -> 1  (sem classe pra comparar; mantém
//                                      o comportamento de sempre, sem
//                                      essa regra nova)
//      diferencaClasse <= 0    -> 1  (calibre igual/inferior à classe)
//      diferencaClasse == 1    -> 0.5 (calibre uma classe acima)
//      diferencaClasse >= 2    -> 0  (duas classes acima ou mais —
//                                      o tiro atravessa liso)
// ---------------------------------------------------------------------
export function multiplicadorReducaoPorClasse(diferencaClasse) {
    if (diferencaClasse === null || diferencaClasse === undefined) return 1;
    if (diferencaClasse <= 0) return 1;
    if (diferencaClasse === 1) return 0.5;
    return 0;
}

// 2) Piso de dano mínimo contundente, aplicado UMA VEZ sobre o total
//    já reduzido (soma de todos os itens de armadura que cobrem o
//    local, cada um já com seu próprio multiplicador aplicado — ver
//    função acima). Só existe quando ALGUM item efetivamente freou o
//    tiro, nem que seja em parte (coleteFreouAlgumaParte = alguma
//    peça teve multiplicador > 0 nesse acerto — ver Passo 3). Se
//    nenhuma peça freou nada (ou não havia colete no local, ou todas
//    tiveram multiplicador 0), o dano segue 100% Perfuração Especial,
//    sem piso — não existe "impacto" pra virar contundente.
export function aplicarPisoDanoContundenteColete({ danoOriginal, danoAposReducao, coleteFreouAlgumaParte }) {
    const original = Number(danoOriginal) || 0;
    const reduzido = Math.max(0, Number(danoAposReducao) || 0);
    // Sem colete balístico freando, não há piso — mas as reduções já
    // calculadas (armadura sem classe, bônus genérico de "defesa")
    // continuam valendo: devolve o dano JÁ reduzido, não o original.
    if (!coleteFreouAlgumaParte) {
        return { danoFinal: reduzido, tipoDanoFinal: "perfuracao_especial", pisoAplicado: false };
    }
    const pisoContundente = Math.floor(original / 4);
    if (pisoContundente > reduzido) {
        return { danoFinal: pisoContundente, tipoDanoFinal: "contusao", pisoAplicado: true };
    }
    return { danoFinal: reduzido, tipoDanoFinal: "perfuracao_especial", pisoAplicado: false };
}
