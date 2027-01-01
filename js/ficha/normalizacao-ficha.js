// CHUVA DE NEON — normalizacao-ficha (recortado do antigo normalizacao.js)
import { buscarPericiaPorNome } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { deltaModificadoresOverrideNpc } from "../mestre/npc-detalhado.js?v=20270101-concentracao1";
import { normalizarDarknetCredenciais, normalizarDeterminacoes } from "./normalizacao-darknet.js?v=20270101-concentracao1";
import { normalizarVeiculos } from "./normalizacao-veiculos.js?v=20270101-concentracao1";
import { normalizarInventario, normalizarCompartimentos } from "./normalizacao-inventario.js?v=20270101-concentracao1";

// =====================================================================
// CHUVA DE NEON — Normalização / migração de ficha
// =====================================================================
// Toda ficha que vem do Firebase passa por aqui antes de ser usada.
// Fichas antigas (criadas antes dos módulos novos) ganham os campos
// que faltam com valores padrão, sem perder nada que já existia.
// Perícias antigas com nome livre (fora da lista fechada do manual)
// são migradas: o nome é preservado, mas passam a contar como perícia
// "livre legada" — não aparecem mais pra criação de novas, mas o
// registro existente continua editável/visível.

// Saldos fixos padrão de toda ficha nova. `fixo: true` marca os que não
// podem ser renomeados/excluídos pelo jogador — só os customizados
// (criados via "Criar novo saldo") têm fixo: false.
const SALDOS_FIXOS_PADRAO = {
    sujo: { nome: "Dinheiro sujo em casa", valor: 0, fixo: true },
    limpo: { nome: "Dinheiro limpo na conta", valor: 0, fixo: true },
    bolso: { nome: "No bolso", valor: 0, fixo: true }
};

export function normalizarFicha(raw) {
    const dados = raw.dados || {};
    const ficha = {
        config: raw.config || {},
        dados: {
            nome: dados.nome ?? "", vulgo: dados.vulgo ?? "", idade: dados.idade ?? "",
            nacionalidade: dados.nacionalidade ?? "", funcao: dados.funcao ?? "",
            maldade: dados.maldade ?? 0, remorso: dados.remorso ?? 0, status: dados.status ?? 0,
            dm: dados.dm ?? "", void: dados.void ?? "", p2k: dados.p2k ?? "",
            rabbithole: dados.rabbithole ?? "", p2c: dados.p2c ?? "", creators: dados.creators ?? "",
            darkart: dados.darkart ?? "", blackprint: dados.blackprint ?? "",
            nivel: dados.nivel ?? 1, xp: dados.xp ?? 0,
            forca: dados.forca ?? 0, constituicao: dados.constituicao ?? 0, destreza: dados.destreza ?? 0,
            sabedoria: dados.sabedoria ?? 0, inteligencia: dados.inteligencia ?? 0,
            raciocinio: dados.raciocinio ?? 0, carisma: dados.carisma ?? 0, manipulacao: dados.manipulacao ?? 0,
            pvAtual: dados.pvAtual ?? null, energiaAtual: dados.energiaAtual ?? null,
            mortoDeVez: dados.mortoDeVez ?? false,
            pvBonusExtra: dados.pvBonusExtra ?? 0,
            padraoDeVida: dados.padraoDeVida ?? "",
            ganhoFixo: dados.ganhoFixo ?? 0,
            ultimoPagamentoCustoVida: dados.ultimoPagamentoCustoVida ?? 0,
            // Mapa { pendenteId: true } dos avisos de custo de vida (fila
            // de Domingos — ver calendario.js) que ESTA ficha já pagou.
            // Substitui a antiga comparação por timestamp único, que não
            // dava pra saber quantos Domingos em aberto ainda faltavam
            // pagar depois de um Timeskip com mais de um Domingo.
            custoVidaPagos: dados.custoVidaPagos || {},
            criacaoConcluida: dados.criacaoConcluida ?? false,
            // Estes quatro campos ficavam de fora da lista e eram apagados
            // da ficha em memória a cada sincronização em tempo real (e,
            // se alguém clicasse em "Salvar" nesse meio-tempo, apagados do
            // banco também) — quebrando o multiplicador de infecção na
            // Recuperação de PVs e os overrides manuais de PV/Energia
            // máximo do Godmode. Ver renderizarRecuperacaoPV/maximoComOverride
            // em ficha.js.
            recuperacaoPV: dados.recuperacaoPV || null,
            infeccao: dados.infeccao || null,
            // Item 6 do plano (Coma): coma.ativo = flag de entrada
            // (confirmarAcaoPendente "confirmar_coma", mestre.js) e
            // saiuDoComaPendente = flag de saída consumida na PRÓXIMA
            // recuperação de PV (dobra diasNecessarios — ver
            // reverterComaGodmode e confirmarAcaoPendente
            // "iniciar_recuperacao_pv" em mestre.js).
            coma: dados.coma || null,
            saiuDoComaPendente: dados.saiuDoComaPendente ?? false,
            // Item 4 (Desmaio Genérico) — badge/aviso simples, sem efeito
            // mecânico; "acordar" é sempre manual (ver acordarDesmaioGodmode
            // em mestre.js).
            desmaiado: dados.desmaiado ?? false,
            // Fase 6.2 do plano de efeitos de equipamentos médicos —
            // plano-efeitos-equipamentos-medicos.txt: prazo (timestamp
            // contínuo em horas, ver horasTotaisCalendario em regras.js)
            // até quando a penalidade de Machucado/Muito Machucado fica
            // ignorada por causa de um item usado (ex: Morfina, 1h) —
            // gravado por usarEquipamentoMedico (ficha.js), lido em
            // renderizarAtributos junto do sub-toggle de Godmode
            // equivalente (ignorarPenalidadeSaudeAtivo).
            ignorarPenalidadeSaudeAte: dados.ignorarPenalidadeSaudeAte ?? null,
            // Fase 7 do plano de efeitos de equipamentos médicos —
            // plano-efeitos-equipamentos-medicos.txt: fatores de tempo
            // de recuperação de PV gravados por item usado num
            // tratamento de ferida bem-sucedido (ver
            // aplicarFatoresRecuperacaoItens em regras.js) — objeto
            // chaveado por pushKey, cada entrada { origem, fator,
            // criadoEm }, consumido/zerado quando o Mestre aprova o
            // pedido de recuperação de PV (ver "iniciar_recuperacao_pv"
            // em mestre.js).
            fatoresRecuperacaoItens: dados.fatoresRecuperacaoItens || {},
            pvMaximoOverride: dados.pvMaximoOverride ?? null,
            energiaMaximoOverride: dados.energiaMaximoOverride ?? null
        },
        saldos: normalizarSaldos(raw.saldos, dados),
        pericias: normalizarPericias(raw.pericias || {}),
        inventario: normalizarInventario(raw.inventario || {}),
        categoriasInventario: raw.categoriasInventario || {},
        // Ver subcategoriaId acima (normalizarInventario) — mesmo padrão
        // de categoriasInventario, só que chaveado por categoria:
        // { levando: {...} nunca usado, casa: { subId: {nome} }, cat_x: {...} }.
        subcategoriasInventario: raw.subcategoriasInventario || {},
        gastosExtras: raw.gastosExtras || {},
        vantagens: raw.vantagens || {},
        desvantagens: raw.desvantagens || {},
        especializacoes: raw.especializacoes || {},
        fatosUniversais: raw.fatosUniversais || {},
        // Efeitos ativos de drogas consumidas (manual, cap. Drogas):
        // { <substanciaNormalizada>: { nome, diaIndiceConsumido, modificadores } }
        // — gravado por consumirDroga (ficha.js) ao clicar "Consumir" num
        // item de inventário com tag "droga"; dura até o fim do dia em
        // jogo em que foi consumido (ver calcularModificadoresDrogasAtivas
        // em regras.js). O vício em si (Abstinência) não é um campo à
        // parte — é a Desvantagem "Vício", com um campo `substancia` e
        // `diaIndiceUltimoUso` (ver modal-campo-substancia-vicio).
        efeitosDrogas: raw.efeitosDrogas || {},
        // Efeitos temporários de equipamento médico usado (Fase 6.2 do
        // plano de efeitos de equipamentos médicos —
        // plano-efeitos-equipamentos-medicos.txt): mesmo formato de
        // efeitosDrogas acima ({ <chave>: { nome, diaIndiceConsumido,
        // horasExpira, modificadores } }), irmão dele — gravado por
        // usarEquipamentoMedico (ficha.js) quando o item tem o efeito
        // `efeito_temporario_modificador` (ver calcularModificadoresDrogasAtivas
        // em regras.js, que soma os dois juntos).
        efeitosItens: raw.efeitosItens || {},
        // Receitas que este personagem CONHECE (diferente do Banco Global de (diferente do Banco Global de
        // Receitas em si, que é compartilhado entre todas as mesas — ver
        // receitas-globais.js). Cada entrada aqui só guarda a referência
        // (receitaGlobalId) + a perícia/nível daquele slot + a origem:
        // "livre" (a receita gratuita de um nível da perícia, escolhida
        // pelo próprio jogador) ou "mestre" (adicionada pelo Mestre,
        // representando uma receita adquirida durante o jogo). Ver
        // renderizarReceitas em ficha.js.
        receitasConhecidas: raw.receitasConhecidas || {},
        criacao: normalizarCriacao(raw.criacao, dados),
        treinamento: normalizarTreinamento(raw.treinamento),
        levelUpPendente: raw.levelUpPendente || null,
        determinacoes: normalizarDeterminacoes(raw.determinacoes),
        // Índices do array `determinacoes` já validados pelo Mestre —
        // ver renderizarDeterminacoes/liberarDeterminacao em abas/determinacoes.js e
        // confirmarAcaoPendente (tipo "validar_determinacao") em
        // mestre.js. Mesma lógica de normalizarDeterminacoes: aceita só
        // array (o Realtime Database já entrega array quando as chaves
        // são sequenciais a partir do 0 — ver comentário em mestre.js).
        determinacoesValidadas: Array.isArray(raw.determinacoesValidadas) ? raw.determinacoesValidadas : [],
        // Veículos (manual pg. 36-43) — Fase 1 do plano (ver
        // plano-veiculos.txt): só os 5 atributos com escala fixa. Ver
        // normalizarVeiculos abaixo.
        veiculos: normalizarVeiculos(raw.veiculos),
        // Credenciais da Dark Net (cards por site — nome, pontuação e
        // avaliações; ver plano-darknet-credenciais.txt) — ver
        // credenciaisDoSite/renderizarCredenciaisDarknet em ficha.js.
        // Aceita só objeto; qualquer coisa fora do formato vira {}.
        darknetCredenciais: normalizarDarknetCredenciais(raw.darknetCredenciais),
        // Regra do Esteroide (catálogo de drogas, dados-manual.js): flag
        // manual que só o Mestre marca (checkbox na aba Treinamento),
        // liberando treinar Força/Constituição até 8 em vez do limite
        // humano normal (7) — ver limiteTreinoAtributo em regras.js e
        // configurarTreinamento em ficha.js. Não afeta level up.
        usaEsteroides: raw.usaEsteroides ?? false,
        notas: raw.notas || ""
    };
    // Sistema de Slots de Porte (Fase 8): migra containers antigos pro
    // modelo de compartimentos — precisa rodar depois do inventário já
    // montado acima. Ver normalizarCompartimentos.
    normalizarCompartimentos(ficha);
    return ficha;
}

// Migra o antigo par fixo `dados.dinheiroLimpo` / `dados.dinheiroSujo`
// (fichas criadas antes da refatoração financeira) pro novo modelo de
// saldos livres, preservando os valores já jogados. Fichas novas (sem
// `raw.saldos` e sem os campos antigos) recebem os 3 saldos fixos
// zerados. Saldos customizados criados pelos jogadores são preservados
// como estão.
function normalizarSaldos(saldosRaw, dadosAntigos) {
    const out = {};
    for (const [id, padrao] of Object.entries(SALDOS_FIXOS_PADRAO)) {
        out[id] = { ...padrao };
    }
    // Migração de fichas antigas: só roda se ainda não existe um objeto
    // `saldos` salvo (ou seja, a ficha nunca passou por este código).
    if (!saldosRaw) {
        if (dadosAntigos && dadosAntigos.dinheiroLimpo !== undefined) {
            out.limpo.valor = Number(dadosAntigos.dinheiroLimpo) || 0;
        }
        if (dadosAntigos && dadosAntigos.dinheiroSujo !== undefined) {
            out.sujo.valor = Number(dadosAntigos.dinheiroSujo) || 0;
        }
        return out;
    }
    for (const [id, s] of Object.entries(saldosRaw)) {
        const ehFixo = Object.prototype.hasOwnProperty.call(SALDOS_FIXOS_PADRAO, id);
        out[id] = {
            nome: s.nome || (ehFixo ? SALDOS_FIXOS_PADRAO[id].nome : "(sem nome)"),
            valor: Number(s.valor) || 0,
            fixo: ehFixo
        };
    }
    return out;
}

function normalizarCriacao(c, dados) {
    c = c || {};
    return {
        etapa: c.etapa ?? 1,
        funcaoEscolhida: c.funcaoEscolhida ?? "",
        escolhaAtributoFuncao: c.escolhaAtributoFuncao ?? "",
        etapa1JaConfirmadaAntes: c.etapa1JaConfirmadaAntes ?? false,
        pontosAtributosRestantes: c.pontosAtributosRestantes ?? 7,
        pontosPericiasRestantes: c.pontosPericiasRestantes ?? 5,
        pontosFuncaoRestantes: c.pontosFuncaoRestantes ?? 0,
        pontosBonusDesvantagens: c.pontosBonusDesvantagens ?? 0,
        bonusGasto: c.bonusGasto ?? 0,
        bonusGastoDetalhe: c.bonusGastoDetalhe ?? {},
        concluida: c.concluida ?? (dados.criacaoConcluida ?? false)
    };
}

function normalizarTreinamento(t) {
    t = t || {};
    return {
        ativo: t.ativo ?? false,
        periciaFisica: t.periciaFisica ?? null,
        periciaMental: t.periciaMental ?? null,
        atributoFisico: t.atributoFisico ?? null,
        atributoMental: t.atributoMental ?? null,
        // Fila de espera de cada tipo (ver treinamento.js, iniciarTreinoCaracteristica/
        // filaTreino) — sem isso aqui, a sincronização em tempo real apagava
        // a fila da ficha em memória assim que o próprio salvarTreinamento()
        // (ficha.js) confirmava a gravação: enfileirava certinho no banco,
        // mas sumia na hora porque essa função reconstrói o objeto inteiro
        // sem esses 4 campos. Precisa ser array (não objeto) — Object.values
        // cobre tanto array quanto o formato de objeto-com-chaves-numéricas
        // que o Realtime Database às vezes entrega pra arrays esparsos.
        filaPericiaFisica: Array.isArray(t.filaPericiaFisica) ? t.filaPericiaFisica : Object.values(t.filaPericiaFisica || {}),
        filaPericiaMental: Array.isArray(t.filaPericiaMental) ? t.filaPericiaMental : Object.values(t.filaPericiaMental || {}),
        filaAtributoFisico: Array.isArray(t.filaAtributoFisico) ? t.filaAtributoFisico : Object.values(t.filaAtributoFisico || {}),
        filaAtributoMental: Array.isArray(t.filaAtributoMental) ? t.filaAtributoMental : Object.values(t.filaAtributoMental || {})
    };
}

function normalizarListaFirebase(valor) {
    // O Realtime Database pode devolver arrays como objetos quando a
    // estrutura foi gravada com índices esparsos/numéricos. Preserve os
    // registros em ambos os formatos para não perder vínculos do jogador.
    if (Array.isArray(valor)) return valor;
    if (valor && typeof valor === "object") return Object.keys(valor)
        .sort((a, b) => Number(a) - Number(b))
        .map(chave => valor[chave]);
    return [];
}

function normalizarPericias(lista) {
    const out = {};
    for (const id of Object.keys(lista)) {
        const p = lista[id];
        const oficial = buscarPericiaPorNome(p.nome);
        out[id] = {
            nome: p.nome || "",
            nivel: p.nivel ?? 0,
            descricao: p.descricao || "",
            modificadores: p.modificadores || [],
            especializacoes: Array.isArray(p.especializacoes) ? p.especializacoes : [],
            vinculos: normalizarListaFirebase(p.vinculos),
            legado: !oficial // marca perícias fora da lista fechada (criadas antes da migração)
        };
    }
    return out;
}

// =====================================================================
// NPC "modo detalhado" → visão de Ficha completa
// =====================================================================
// Converte um registro `npcs/{id}` (modoDetalhado) pro MESMO formato
// que normalizarFicha() produz, pra que o Mestre possa abrir a tela da
// Ficha "atuando como" esse NPC e usar a interface normal de perícias,
// manobras de combate e itens — em vez de uma tela separada.
//
// Só NPCs modoDetalhado têm atributos primários estruturados (0-99) e,
// portanto, só eles podem virar uma "ficha" completa; NPCs do gerador
// rápido continuam funcionando só pelo Painel do Mestre / Gerenciador
// de Combate, como antes.
//
// Duas listas guardam o mesmo tipo de coisa em nós diferentes por
// compatibilidade com o editor de mini-ficha do Mestre:
//   - periciasNpc: { nome, nivel } — editado pelo mini-editor de NPC
//   - pericias (visão de ficha): mesmo registro + modificadores/
//     especializacoes/descrição, pra reaproveitar a UI de perícia do
//     jogador (que permite anexar modificadores estruturados por
//     perícia). Ao salvar pela tela da Ficha, grava de volta em
//     periciasNpc (ver caminhoListaNpc em ficha.js).
export function normalizarNpcComoFicha(npcId, raw) {
    const npc = raw || {};
    const ap = npc.atributosPrimarios || {};

    const pericias = {};
    for (const [id, p] of Object.entries(npc.periciasNpc || {})) {
        pericias[id] = {
            nome: p.nome || "",
            nivel: p.nivel ?? 0,
            descricao: p.descricao || "",
            modificadores: p.modificadores || [],
            especializacoes: Array.isArray(p.especializacoes) ? p.especializacoes : [],
            vinculos: normalizarListaFirebase(p.vinculos),
            legado: !buscarPericiaPorNome(p.nome)
        };
    }

    // Os overrides manuais (PV/Velocidade/etc digitados à mão no editor
    // de NPC) viram um "pacote de modificadores" com origem própria, pra
    // que os cálculos derivados (calcularDerivados) da tela de Ficha
    // cheguem no mesmo valor que o editor de NPC já mostrava.
    const deltas = deltaModificadoresOverrideNpc(ap, npc.secundariosOverride);

    const fichaNpc = {
        npcId,
        ehNpc: true,
        config: { nomeExibicao: npc.nome || "NPC sem nome" },
        dados: {
            nome: npc.nome ?? "", vulgo: npc.vulgo ?? "", idade: npc.idade ?? "",
            nacionalidade: "", funcao: npc.funcaoNarrativa ?? "",
            maldade: 0, remorso: 0, status: 0,
            dm: "", void: "", p2k: "", rabbithole: "", p2c: "", creators: "",
            darkart: "", blackprint: "",
            nivel: 1, xp: 0,
            forca: ap.forca ?? 0, constituicao: ap.constituicao ?? 0, destreza: ap.destreza ?? 0,
            sabedoria: ap.sabedoria ?? 0, inteligencia: ap.inteligencia ?? 0,
            raciocinio: ap.raciocinio ?? 0, carisma: ap.carisma ?? 0, manipulacao: ap.manipulacao ?? 0,
            pvAtual: npc.pvAtual ?? null, energiaAtual: npc.energiaAtual ?? null,
            mortoDeVez: npc.mortoDeVez ?? false,
            pvBonusExtra: 0,
            padraoDeVida: "", ganhoFixo: 0, ultimoPagamentoCustoVida: 0,
            criacaoConcluida: true,
            recuperacaoPV: npc.recuperacaoPV || null,
            infeccao: npc.infeccao || null,
            pvMaximoOverride: npc.pvMaximoOverride ?? null,
            energiaMaximoOverride: npc.energiaMaximoOverride ?? null
        },
        saldos: {},
        pericias,
        inventario: normalizarInventario(npc.inventario || {}),
        categoriasInventario: npc.categoriasInventario || {},
        subcategoriasInventario: npc.subcategoriasInventario || {},
        // Efeito ativo de droga consumida (ver consumirDroga em ficha.js
        // e calcularModificadoresDrogasAtivas em regras.js) — gravado
        // certinho em npcs/{id}/efeitosDrogas pela mesma consumirDroga
        // (caminhoBase() já é NPC-aware), mas essa leitura aqui estava
        // faltando: sem ela, o dado existe no Firebase mas nunca chega
        // no cálculo de modificadores enquanto atuando como o NPC — a
        // droga era consumida, o item sumia do inventário, só o EFEITO
        // que nunca aparecia. Mesmo bug de "campo esquecido na leitura"
        // que vantagens (comentário abaixo) e desvantagens já tiveram.
        efeitosDrogas: npc.efeitosDrogas || {},
        // Mesmo caso — efeito temporário de equipamento médico
        // ("efeito_temporario_modificador", ver usarEquipamentoMedico em
        // ficha.js), gravado à parte de efeitosDrogas mas lido junto por
        // calcularModificadoresDrogasAtivas (regras.js). Mesmo buraco.
        efeitosItens: npc.efeitosItens || {},
        gastosExtras: {},
        // vantagens: já são gravadas certinho em npcs/{id}/vantagens pelo
        // modal genérico de Vantagem/Desvantagem (ficha.js: caminhoBase()
        // + a lista, sem remapeamento — só `pericias` precisa virar
        // `periciasNpc`, ver caminhoLista). Faltava só ESTA leitura
        // devolver o dado de verdade em vez de {} fixo — sem isso, uma
        // Vantagem cadastrada num NPC nunca entrava em coletarModificadores
        // nem aparecia na aba "Vantagens / Desvantagens" ao atuar como ele.
        vantagens: npc.vantagens || {},
        // Mesmo caso de vantagens acima — estava fixo em {} aqui embaixo
        // (só vantagens tinha sido corrigido). Sem isso, uma Desvantagem
        // de Vício cadastrada no NPC nunca era encontrada por
        // encontrarDesvantagemVicioPara (consumirDroga não zerava a
        // abstinência dele) nem entrava em calcularModificadoresAbstinencia.
        desvantagens: npc.desvantagens || {},
        // Os deltas de override entram como uma "especialização" oculta
        // — é a fonte de modificadores estruturados mais neutra que já
        // existe (coletarModificadores, em regras.js, soma todas elas
        // igual, sem exigir nenhum campo novo no motor de regras).
        especializacoes: {
            ...(npc.especializacoes || {}),
            ...(deltas.length ? { _overrideNpc: { nome: "Ajuste manual do NPC", modificadores: deltas } } : {})
        },
        fatosUniversais: npc.fatosUniversais || {},
        receitasConhecidas: {},
        criacao: {
            etapa: 1, funcaoEscolhida: "", escolhaAtributoFuncao: "", etapa1JaConfirmadaAntes: false,
            pontosAtributosRestantes: 0, pontosPericiasRestantes: 0,
            pontosFuncaoRestantes: 0, pontosBonusDesvantagens: 0,
            bonusGasto: 0, bonusGastoDetalhe: {},
            concluida: true
        },
        treinamento: {
            ativo: false, periciaFisica: null, periciaMental: null, atributoFisico: null, atributoMental: null,
            filaPericiaFisica: [], filaPericiaMental: [], filaAtributoFisico: [], filaAtributoMental: []
        },
        levelUpPendente: null,
        determinacoes: [],
        determinacoesValidadas: [],
        veiculos: {},
        notas: npc.funcaoNarrativa || ""
    };
    // Mesmo inventário/containers da Ficha normal — precisa da mesma
    // migração (ver normalizarCompartimentos acima).
    normalizarCompartimentos(fichaNpc);
    return fichaNpc;
}
