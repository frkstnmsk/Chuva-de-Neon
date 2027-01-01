// CHUVA DE NEON — veiculo-cenario (recortado do antigo ficha.js)
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, update } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { materiaisAgregadosPorQualidade, planejarConsumoMaterial } from "../oficina/criacao-receita.js?v=20270101-concentracao1";
import { renderizarInventario } from "../inventario/aba-inventario.js?v=20270101-concentracao1";
import { fecharCaixaDepositarDinheiroItem } from "../inventario/cartao-item.js?v=20270101-concentracao1";
import { renderizarCenarios, fecharCaixaPegarDinheiroCenario } from "../cenario/aba-cenario.js?v=20270101-concentracao1";
import { calcularDerivados } from "../ficha/regras-modificadores.js?v=20270101-concentracao1";
import { aplicarEstadoSaudeVelocidade } from "../saude/regras-estado.js?v=20270101-concentracao1";
import { valorManutencaoVeiculo } from "./regras-veiculos.js?v=20270101-concentracao1";
import { veiculoTemChaveDisponivel, precoVeiculoComFator, veiculoTemKitFerramentasSuficiente, pontosPorResultadoTesteFuga } from "./regras-veiculos-uso.js?v=20270101-concentracao1";
import { todosOsSaldos, qualidadesDoMaterial, rotuloAtributoVeiculo, bairroPerseguicao, tabelaPontuacaoFugaCadastrada, bairroTemDificuldadeRotaFuga } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { causarDanoVeiculo } from "../mestre/dano-cura.js?v=20270101-concentracao1";
import { criarAcaoPendente } from "../mestre/pedidos-mestre.js?v=20270101-concentracao1";
import { registrarPontosPerseguicao, registrarTentativaRotaFugaPerseguicao } from "../mestre/banco-perseguicao.js?v=20270101-concentracao1";
import { el, toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { caminhoBase } from "../ficha/sincronizacao.js?v=20270101-concentracao1";
import { modificadoresAtuais, penalidadeTestesAtual, penalidadeEnergiaPara } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { modificadorDePericiaComPenalidade } from "../pericias/rolagem-testes.js?v=20270101-concentracao1";
import { rolarComPossibilidadeDeOcasionais } from "../pericias/ocasiao-especial.js?v=20270101-concentracao1";


// renderizarCenarios (aba "Cenário", exibição) e o estado de módulo
// dinheiroCenarioAbertoId que a acompanhava foram movidos pra
// abas/cenario.js no Passo 20 do plano de modularização. Ver
// docs/estado-compartilhado.md e plano-modularizacao-ficha-js.txt.

// Rola Dirigir Veículos (sem dificuldade — o RESULTADO bruto é que
// converte em pontos, ver pontosPorResultadoTesteFuga em regras.js) pro
// "Testar Dirigir Veículos" de uma perseguição ativa (Fase 7b do plano
// — ver plano-veiculos-fase2.txt, seção "FASE 7"). Se o bairro tiver
// penalidade pro perseguidor (manual: periferia/industrial dão -1),
// aplica em cima do modificador normal de Dirigir Veículos só quando
// `lado === "perseguidor"`. registrarPontosPerseguicao (mestre.js) já
// cuida de somar os pontos, marcar que este piloto agiu na volta e
// avançar a volta sozinho quando todo mundo já tiver agido.
export async function testarDirigirVeiculosPerseguicao(participanteId, lado) {
    if (estado.isMestre || !estado.fichaAtual || !estado.fichaAtualId) return;
    if (!tabelaPontuacaoFugaCadastrada()) {
        toast("Tabela de pontuação da perseguição ainda não cadastrada.", "erro");
        return;
    }

    const modificadoresPlanos = modificadoresAtuais();
    let modificador = modificadorDePericiaComPenalidade("Dirigir Veículos", estado.fichaAtual.dados, estado.fichaAtual.pericias, modificadoresPlanos, penalidadeTestesAtual());

    const bairro = bairroPerseguicao(estado.perseguicaoAtivaCache.bairro);
    if (bairro && lado === "perseguidor") modificador += Number(bairro.penalidadePerseguidor) || 0;

    const resultado = await rolarComPossibilidadeDeOcasionais(`Perseguição — Testar Dirigir Veículos (volta ${estado.perseguicaoAtivaCache.voltaAtual || 1})`, "pericia:Dirigir Veículos", modificador, false, null);
    if (!resultado) return;

    const pontos = pontosPorResultadoTesteFuga(resultado.resultado);
    if (pontos === null) {
        toast(`Resultado ${resultado.resultado}, mas a tabela de pontuação ainda não tem faixas cadastradas — nenhum ponto aplicado.`, "erro");
        return;
    }

    try {
        await registrarPontosPerseguicao(participanteId, pontos, resultado.resultado);
        toast(`+${pontos} ponto(s) na perseguição (resultado ${resultado.resultado}).`, pontos > 0 ? "ok" : "erro");
    } catch (err) {
        console.error(err);
        toast(err && err.message ? err.message : "Falha ao registrar pontos na perseguição.", "erro");
    }
}

// "Tentar Rota de Fuga" (Fase 7c do plano — ver plano-veiculos-fase2.txt,
// seção "FASE 7"): abre mão da pontuação da volta (diferente de
// testarDirigirVeiculosPerseguicao acima) — testa Velocidade (atributo
// secundário do PERSONAGEM, já com o efeito do estado de saúde aplicado
// via aplicarEstadoSaudeVelocidade, igual ao resto da ficha) contra
// dificuldadeRotaFuga do bairro. Sucesso soma 1 em
// perseguicaoAtiva/rotasFuga/{lado} (registrarTentativaRotaFugaPerseguicao,
// mestre.js), que vencedorPerseguicao (regras.js) usa como -2 pontos pro
// lado adversário ao fim da corrida (Fase 7d, ainda não implementada).
// Não soma penalidadeTestesAtual() aqui — o efeito de saúde em Velocidade
// já é próprio (metade ou -2, ver aplicarEstadoSaudeVelocidade), somar os
// dois seria penalizar em dobro; a penalidade de Energia física continua
// se aplicando (teste físico) igual a executarManobraEsquivar.
export async function tentarRotaFugaPerseguicao(participanteId, lado) {
    if (estado.isMestre || !estado.fichaAtual || !estado.fichaAtualId) return;
    const bairro = bairroPerseguicao(estado.perseguicaoAtivaCache.bairro);
    if (!bairroTemDificuldadeRotaFuga(bairro)) {
        toast("Dificuldade de rota de fuga ainda não cadastrada pra esse bairro.", "erro");
        return;
    }

    const modificadoresPlanos = modificadoresAtuais();
    const derivados = calcularDerivados(estado.fichaAtual.dados, modificadoresPlanos);
    const velocidadeAjustada = aplicarEstadoSaudeVelocidade(derivados.secundarios.velocidade, window._estadoSaudeAtual);
    let modificador = velocidadeAjustada.total + penalidadeEnergiaPara("fisica");
    if (lado === "perseguidor") modificador += Number(bairro.penalidadePerseguidor) || 0;

    const resultado = await rolarComPossibilidadeDeOcasionais(`Perseguição — Tentar Rota de Fuga (volta ${estado.perseguicaoAtivaCache.voltaAtual || 1})`, "secundario:velocidade", modificador, false, bairro.dificuldadeRotaFuga);
    if (!resultado) return;

    try {
        await registrarTentativaRotaFugaPerseguicao(participanteId, resultado.sucesso, resultado.resultado);
        toast(resultado.sucesso
            ? "Rota de fuga encontrada! Abriu mão da pontuação da volta — vale -2 pontos pro lado adversário no total final."
            : "Não encontrou uma rota de fuga desta vez — abriu mão da pontuação da volta mesmo assim.", resultado.sucesso ? "ok" : "erro");
    } catch (err) {
        console.error(err);
        toast(err && err.message ? err.message : "Falha ao registrar tentativa de rota de fuga.", "erro");
    }
}

// Pega um item solto de um cenário — passa pela fila de aprovação do
// Mestre (mesmo mecanismo de "dar_item", ver criarAcaoPendente/
// confirmarAcaoPendente em mestre.js e plano-cenario.txt, Fase 3).
export async function pegarItemCenario(cenarioId, itemId, itemNome) {
    if (!estado.fichaAtualId || estado.isMestre) return;
    const nomeJogador = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || estado.fichaAtualId;
    await criarAcaoPendente({
        tipo: "pegar_item_cenario",
        fichaId: estado.fichaAtualId,
        nomeJogador,
        detalhe: `${nomeJogador} quer pegar "${itemNome}" do cenário.`,
        payload: { cenarioId, itemId, itemNome, fichaDestinoId: estado.fichaAtualId }
    });
    toast("Pedido pra pegar o item enviado ao Mestre.");
}

// Pega um valor específico de um saldo de dinheiro solto no cenário —
// mesma fila de aprovação do Mestre de pegarItemCenario acima, só que
// valida também o valor digitado (inteiro, > 0, <= saldo atual) antes
// de criar o pedido. A revalidação final (saldo pode ter mudado
// enquanto o pedido esperava aprovação) acontece de novo no Mestre, em
// confirmarAcaoPendente/"pegar_dinheiro_cenario".
export async function pegarDinheiroCenario(cenarioId, dinheiroId, dinheiroNome, valorMax, valorDigitado) {
    if (!estado.fichaAtualId || estado.isMestre) return;
    const valor = Math.floor(Number(valorDigitado));
    if (!valorDigitado || isNaN(valor) || valor <= 0) { toast("Digite um valor válido.", "erro"); return; }
    if (valor > valorMax) { toast(`Só tem ${valorMax} nesse saldo.`, "erro"); return; }
    const nomeJogador = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || estado.fichaAtualId;
    await criarAcaoPendente({
        tipo: "pegar_dinheiro_cenario",
        fichaId: estado.fichaAtualId,
        nomeJogador,
        detalhe: `${nomeJogador} quer pegar ${valor} de "${dinheiroNome}" no cenário.`,
        payload: { cenarioId, dinheiroId, dinheiroNome, valor, fichaDestinoId: estado.fichaAtualId }
    });
    fecharCaixaPegarDinheiroCenario();
    renderizarCenarios();
    toast("Pedido pra pegar o dinheiro enviado ao Mestre.");
}

// Devolve um valor específico de um item de "Dinheiro" físico (ver
// transformar_dinheiro_item, mestre.js) pra algum saldo — mesma fila de
// aprovação, com a mesma validação client-side de pegarDinheiroCenario
// acima (inteiro, > 0, <= valor do item). Quem escolhe EM QUAL saldo o
// valor cai é o Mestre, na hora de confirmar (ver
// montarPainelAcoesPendentes), não aqui.
export async function depositarDinheiroItem(itemId, it, valorDigitado) {
    if (!estado.fichaAtualId || estado.isMestre) return;
    const valorMax = Number(it.saldoValor) || 0;
    const valor = Math.floor(Number(valorDigitado));
    if (!valorDigitado || isNaN(valor) || valor <= 0) { toast("Digite um valor válido.", "erro"); return; }
    if (valor > valorMax) { toast(`Esse item só tem ${valorMax}.`, "erro"); return; }
    const nomeJogador = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || estado.fichaAtualId;
    await criarAcaoPendente({
        tipo: "depositar_dinheiro_item",
        fichaId: estado.fichaAtualId,
        nomeJogador,
        detalhe: `${nomeJogador} quer depositar ${valor} de "${it.nome}" num saldo.`,
        payload: { itemId, itemNome: it.nome, valor }
    });
    fecharCaixaDepositarDinheiroItem();
    renderizarInventario(modificadoresAtuais());
    toast("Pedido enviado ao Mestre.");
}
// "chave"): ação direta do jogador, sem passar pelo Mestre — destrancar
// exige ter a chave no inventário desta ficha (revalida aqui, não só
// no disabled do botão, porque o HTML pode estar desatualizado se dois
// dispositivos mexerem na ficha ao mesmo tempo).
export async function alternarTrancaVeiculo(veiculoId, trancar) {
    if (!estado.fichaAtual || !estado.fichaAtualId || estado.isMestre) return;
    const v = estado.fichaAtual.veiculos && estado.fichaAtual.veiculos[veiculoId];
    if (!v) return;
    if (!trancar && !veiculoTemChaveDisponivel(estado.fichaAtual, veiculoId)) {
        toast("Você não tem a chave deste veículo.", "erro");
        return;
    }
    await update(ref(db, `${caminhoBase()}/veiculos/${veiculoId}`), { trancado: trancar });
    toast(trancar ? "Veículo trancado." : "Veículo destrancado.");
}

// Aplicar dano manual num veículo (Mestre) — Fase 2 do plano (ver
// plano-veiculos-fase2.txt): mesmo padrão da ferramenta de "Causar
// dano" do combate, endereçado por fichaId+veiculoId. causarDanoVeiculo
// (mestre.js) já grava pvAtual e deterioracoes no Firebase — o
// listener em tempo real (ativarSincronizacao) cuida de re-renderizar
// o card sozinho, então aqui só falta limpar o input e avisar no toast.
export async function aplicarDanoManualVeiculo(veiculoId, blocoDano) {
    if (!estado.isMestre || !estado.fichaAtual || !estado.fichaAtualId) return;
    const v = estado.fichaAtual.veiculos && estado.fichaAtual.veiculos[veiculoId];
    if (!v) return;
    const inputValor = blocoDano.querySelector("[data-veiculo-dano-valor]");
    const selectAtributo = blocoDano.querySelector("[data-veiculo-dano-atributo]");
    const dano = Number(inputValor?.value) || 0;
    if (dano <= 0) { toast("Informe um valor de dano maior que zero.", "erro"); return; }
    try {
        const resultado = await causarDanoVeiculo(estado.fichaAtualId, veiculoId, dano, selectAtributo?.value || null);
        let nota = "";
        if (resultado.novosQuintosCruzados > 0) {
            const rotuloOutro = rotuloAtributoVeiculo(resultado.atributoDeteriorado);
            nota = ` ⚠️ Cruzou ${resultado.novosQuintosCruzados} quinto(s) do PV máximo — -1 Proteção e -1 ${rotuloOutro} aplicados (${resultado.novosQuintosCruzados}x cada).`;
        }
        toast(`${resultado.nomeVeiculo}: ${resultado.danoFinal} de dano (${dano} bruto, ${resultado.reducao} reduzido) — ${resultado.pvAtualDepois}/${resultado.pvMaximo} PV.${nota}`);
        if (inputValor) inputValor.value = "";
    } catch (e) {
        toast(e.message || "Erro ao aplicar dano no veículo.", "erro");
    }
}

// Pedido de pagamento de manutenção — reaproveita a mesma ação
// pendente "gastar_dinheiro" já tratada em confirmarAcaoPendente
// (mestre.js), sem nenhum código novo do lado do Mestre (ver
// plano-veiculos.txt, item 5/6).
export async function solicitarManutencaoVeiculo(veiculoId) {
    if (!estado.fichaAtual || !estado.fichaAtualId || estado.isMestre) return;
    const v = estado.fichaAtual.veiculos && estado.fichaAtual.veiculos[veiculoId];
    if (!v) return;
    const saldos = todosOsSaldos(estado.fichaAtual);
    if (!saldos.length) { toast("Você não tem nenhum saldo cadastrado pra pagar a manutenção.", "erro"); return; }
    const card = el.veiculosLista.querySelector(`.veiculo-card[data-veiculo-id="${veiculoId}"]`);
    const saldoId = card?.querySelector("[data-veiculo-manutencao-origem]")?.value;
    const saldo = saldos.find(s => s.id === saldoId);
    if (!saldo) { toast("Escolha um saldo válido.", "erro"); return; }
    const valor = valorManutencaoVeiculo(v.atributos || {});
    const nomeJogador = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || estado.fichaAtualId;
    await criarAcaoPendente({
        tipo: "gastar_dinheiro",
        fichaId: estado.fichaAtualId,
        nomeJogador,
        detalhe: `${nomeJogador} quer pagar a manutenção de "${v.nome}" (CN$ ${valor}, ${saldo.nome}).`,
        payload: { valor, saldoId }
    });
    toast("Pedido de pagamento de manutenção enviado ao Mestre.");
}

// =====================================================================
// REPARO E UPGRADE DE ATRIBUTO DO VEÍCULO — "ir ao mecânico" (manual
// pg. 38-39) — Fase 3 do plano (ver plano-veiculos-fase2.txt).
//
// Reaproveita o mesmo modelo de material do sistema de Receitas
// (materiaisAgregadosPorQualidade/planejarConsumoMaterial, ambos mais
// abaixo neste arquivo, na seção de Receitas) — o de veículo só não
// deixa o jogador escolher qual tier de qualidade usar (a tabela do
// manual, quando preenchida — ver CUSTOS_UPGRADE_VEICULO em
// dados-manual.js — só pede uma qualidade MÍNIMA opcional por
// material, não uma escolha manual): consome sempre o tier mais baixo
// que já qualifica primeiro, guardando material bom de troco.
// =====================================================================

// Todos os grupos de material (por qualidade) que QUALIFICAM pra um
// requisito de qualidade mínima — `qualidadeMinima` null/undefined
// aceita qualquer tier. Reaproveita materiaisAgregadosPorQualidade e
// qualidadesDoMaterial (ambas na seção de Receitas, mais abaixo neste
// arquivo — funções top-level, então já estão disponíveis aqui).
function gruposMaterialQualificadosVeiculo(materialNome, qualidadeMinima) {
    const grupos = materiaisAgregadosPorQualidade(materialNome);
    const qualidades = qualidadesDoMaterial(materialNome);
    if (!qualidadeMinima || !qualidades) return grupos;
    const idxMin = qualidades.indexOf(qualidadeMinima);
    return grupos.filter(g => {
        const idx = g.qualidade ? qualidades.indexOf(g.qualidade) : 0;
        return idx >= idxMin;
    });
}

export function materialDisponivelVeiculo(materialNome, qualidadeMinima) {
    return gruposMaterialQualificadosVeiculo(materialNome, qualidadeMinima).reduce((soma, g) => soma + g.disponivel, 0);
}

// Devolve só os ingredientes de `materiais` (ver formato em
// CUSTOS_UPGRADE_VEICULO, dados-manual.js) que estão em falta no
// inventário da ficha atual, cada um com quanto falta.
export function materiaisFaltantesVeiculo(materiais) {
    return (materiais || [])
        .map(m => ({ ...m, disponivel: materialDisponivelVeiculo(m.material, m.qualidade) }))
        .filter(m => m.disponivel < (Number(m.quantidade) || 0));
}

// Desconta de verdade os materiais do inventário (Firebase) — chamado
// só depois de já ter confirmado que nada falta (materiaisFaltantesVeiculo
// vazio). Consome o tier mais baixo que qualifica primeiro (troco de
// tiers melhores fica intacto), mesma mecânica de planejarConsumoMaterial
// já usada pelas Receitas.
export async function consumirMateriaisVeiculo(materiais) {
    const atualizacoesInventario = {};
    (materiais || []).forEach(m => {
        // materiaisAgregadosPorQualidade devolve do tier mais alto pro
        // mais baixo — invertido aqui pra gastar o mais baixo primeiro.
        const grupos = [...gruposMaterialQualificadosVeiculo(m.material, m.qualidade)].reverse();
        const { atualizacoes } = planejarConsumoMaterial(grupos, Number(m.quantidade) || 0);
        Object.entries(atualizacoes).forEach(([id, valor]) => {
            atualizacoesInventario[id] = valor === null ? null : { ...estado.fichaAtual.inventario[id], materialQuantidade: valor };
        });
    });
    if (!Object.keys(atualizacoesInventario).length) return;
    const payload = {};
    Object.entries(atualizacoesInventario).forEach(([id, valor]) => {
        estado.fichaAtual.inventario[id] = valor;
        if (valor === null) delete estado.fichaAtual.inventario[id];
        payload[id] = valor;
    });
    await update(ref(db, `${caminhoBase()}/inventario`), payload);
}

// Monta o texto de tooltip explicando por que o botão "Melhorar"/
// "Reparar" está desabilitado num atributo — usado tanto na renderização
// do card (renderizarVeiculos) quanto, defensivamente, dentro do modal
// de confirmação (o estado pode ter mudado entre abrir o card e clicar
// em confirmar).
export function motivoMecanicoVeiculoIndisponivel(custo, nivelKitNecessario, fichaAtualRef) {
    if (!custo) return "Custo ainda não cadastrado na tabela do manual (fale com o Mestre) — ver CUSTOS_UPGRADE_VEICULO em dados-manual.js.";
    if (!veiculoTemKitFerramentasSuficiente(fichaAtualRef, nivelKitNecessario)) {
        return `Precisa de um Kit de Ferramentas de Criação nível ${nivelKitNecessario}+ no inventário.`;
    }
    const faltando = materiaisFaltantesVeiculo(custo.materiais);
    if (faltando.length) {
        return `Faltam materiais: ${faltando.map(f => `${Math.max(0, (Number(f.quantidade) || 0) - f.disponivel)}x ${f.material}${f.qualidade ? ` (${f.qualidade}+)` : ""}`).join(", ")}.`;
    }
    return null;
}

// Modal de confirmação — mostra atributo, nível atual → alvo (upgrade)
// ou "restaura ao normal" (reparo), custo, materiais, dificuldade, e
// deixa escolher qual perícia rolar (Mecânica Automotiva ou Ofícios
// Utilitários — manual permite as duas, a critério do narrador, ver
// PERICIAS_MECANICO_VEICULO em dados-manual.js).
// Monta o texto de "Custo de referência" dos modais de Melhorar/Reparar
// veículo, aplicando o ajuste de preço da mesa (estado.fatorPrecoMateriaisVeiculoAtivo
// — configurarFatorPrecoMateriaisVeiculo) por cima do preço base do
// manual. Com fator 0 (padrão), mostra só o preço normal, igual sempre
// mostrou; com fator != 0, mostra o preço já ajustado e, entre
// parênteses, o base + percentual, pra ficar claro de onde veio o
// número. `textoMateriais` é a frase final que já existia (varia entre
// "SEU inventário" e sem isso, dependendo de quem tá consertando).
export function textoCustoReferenciaVeiculo(precoBase, textoMateriais) {
    const fator = estado.fatorPrecoMateriaisVeiculoAtivo || 0;
    const precoFinal = precoVeiculoComFator(precoBase, fator);
    const sufixoAjuste = fator !== 0 ? ` (base CN$ ${precoBase} ${fator > 0 ? "+" : ""}${fator}%)` : "";
    return `Custo de referência: CN$ ${precoFinal}${sufixoAjuste} (narrador decide se cobra à parte — ${textoMateriais}).`;
}
