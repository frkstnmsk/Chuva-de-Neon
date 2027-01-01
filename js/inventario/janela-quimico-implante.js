// CHUVA DE NEON — janela-quimico-implante (recortado do antigo ficha.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { listaAlvosModificador } from "../ficha/regras-atributos.js?v=20270101-concentracao1";
import { tomadaSlotsOcupados } from "../ficha/regras-modificadores.js?v=20270101-concentracao1";
import { PERICIAS_MANUAL, ehArmaOuExplosivo, ehProdutoQuimico, ehProjetil, tagTemNivel, tagPermiteLimiteRolagemPorNivel, tagExigePericiaUso, tagTemPericiaUso, ehTagMultiPericia, tagTemQuantidadeGeral, ehTagQuePodeSerSaldo, tagExigeClasseProtecao, tagUsaCalibreEspecifico, tagExigeCapacidadeCarregador, tagExigeQuantidadeProjetil, tagPodeReduzirDano, tagExigeLocalProtegido, LOCAIS_MIRA, qualidadesDoMaterial, calcularDificuldadeQuimico, EFEITOS_MATERIAL_QUIMICO, resolverNivelMaterial, NOME_MATERIAL_VEICULO_TRANSPORTE, resolverTipoEntregaQuimico, TOMADA_NIVEIS, CHIP_NIVEIS, slotsTomada, efeitoChip } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { ehContainer } from "./regras-inventario.js?v=20270101-concentracao1";
import { adicionarItemCenario } from "../mestre/banco-cenarios.js?v=20270101-concentracao1";
import { salvarItemNoBanco, atualizarItemBanco } from "../dados/itens-globais.js?v=20270101-concentracao1";
import { el, toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { escapeHtml } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { fecharModal, lerCompartimentosDoModal } from "./janela-base.js?v=20270101-concentracao1";
import { lerCamposImproviso, lerReducaoDanoDoModal } from "./janela-item-campos.js?v=20270101-concentracao1";
import { lerModificadoresDoModal, lerEfeitosMedicosDoModal } from "./janela-modificadores.js?v=20270101-concentracao1";
import { lerConfigArmaDoModal } from "./janela-salvar.js?v=20270101-concentracao1";


// Produto Químico (Parte 4 do plano de automação dos materiais
// químicos) — as 9 linhas de material da receita, na mesma ordem de
// EFEITOS_MATERIAL_QUIMICO (dados-manual.js, Parte 3). Cada linha:
// nome fixo do material + pontos investidos (0 = fora da receita) e,
// só quando aquele material tem uma "Eficiência aumentada" de verdade
// automatizável (tabela.eficienciaAumentada.aplicar existe), um
// checkbox "Qualidade Alta"; se o bônus for uma ESCOLHA entre dois
// efeitos (Sedativo/Inflamável — ver dados-manual.js), some junto um
// select com as duas opções, escondido até o checkbox ser marcado.
const NOMES_MATERIAIS_QUIMICO = Object.keys(EFEITOS_MATERIAL_QUIMICO);

// Rótulos das opções de "Eficiência aumentada" por escolha — só existe
// pros materiais com tabela.eficienciaAumentada.tipo === "escolha" e
// aplicar() que de fato usa o parâmetro de escolha (Sedativo e
// Inflamável — Bioquímico tem tipo "automatico" porque aplicar() não
// depende de escolha nenhuma, ver dados-manual.js).
function opcoesEscolhaQuimico(nomeMaterial) {
    if (nomeMaterial === "Sedativo") {
        return [
            { valor: "dificuldade", label: "+2 na dificuldade dos testes" },
            { valor: "turnos", label: "Reduz os turnos do efeito" }
        ];
    }
    if (nomeMaterial === "Inflamável") {
        return [
            { valor: "valor", label: "Dano extra" },
            { valor: "turnos", label: "Duração extra" }
        ];
    }
    return [];
}

// pontosVeiculoSalvo (Parte 9 — Veículo de transporte, automação da
// entrega): "Veículo de transporte" não é um material de efeito — não
// entra em EFEITOS_MATERIAL_QUIMICO/resolverNivelMaterial, então não
// aparece em `efeitosSalvos` (it.quimico.efeitos). Os pontos investidos
// nele são persistidos à parte, em it.quimico.pontosVeiculoTransporte
// (ver lerConfigQuimicoDoModal), e passados aqui só pra restaurar o
// valor do campo ao reabrir um item já salvo pra edição.
export function renderizarLinhasMateriaisQuimico(efeitosSalvos, pontosVeiculoSalvo) {
    const porMaterial = {};
    (efeitosSalvos || []).forEach(e => { if (e && e.material) porMaterial[e.material] = e; });
    if (Number(pontosVeiculoSalvo) > 0) porMaterial[NOME_MATERIAL_VEICULO_TRANSPORTE] = { pontos: Number(pontosVeiculoSalvo) };

    el.modalQuimicoMateriaisLista.innerHTML = "";
    // Veículo de transporte primeiro — é a decisão "estrutural" da
    // receita (seringa/spray/área, ver resolverTipoEntregaQuimico em
    // dados-manual.js), então fica no topo da lista, antes dos materiais
    // de efeito propriamente ditos.
    [NOME_MATERIAL_VEICULO_TRANSPORTE, ...NOMES_MATERIAIS_QUIMICO].forEach(nome => {
        const tabela = EFEITOS_MATERIAL_QUIMICO[nome];
        const salvo = porMaterial[nome];
        const temEficiencia = !!(tabela && tabela.eficienciaAumentada && typeof tabela.eficienciaAumentada.aplicar === "function");
        const opcoesEscolha = temEficiencia && tabela.eficienciaAumentada.tipo === "escolha" ? opcoesEscolhaQuimico(nome) : [];
        const ehEscolha = opcoesEscolha.length > 0;
        const qualidadeAltaSalva = !!(salvo && salvo.qualidadeAlta);

        const linha = document.createElement("div");
        linha.className = "receita-ingrediente-linha quimico-material-linha";
        linha.dataset.material = nome;
        const ehVeiculo = nome === NOME_MATERIAL_VEICULO_TRANSPORTE;
        linha.innerHTML = `
            <span class="quimico-material-nome" style="flex:1;${ehVeiculo ? " font-weight:600;" : ""}">${escapeHtml(nome)}</span>
            <input type="number" class="quimico-material-pontos" min="0" step="1" style="width:64px;" value="${salvo ? Number(salvo.pontos) || 0 : 0}" title="Pontos de ${escapeHtml(nome)}">
            ${temEficiencia ? `
                <label class="quimico-material-qualidade" style="display:flex; align-items:center; gap:4px; white-space:nowrap;">
                    <input type="checkbox" class="quimico-material-qualidade-alta" ${qualidadeAltaSalva ? "checked" : ""}>
                    Qualidade Alta
                </label>
            ` : ""}
            ${ehEscolha ? `
                <select class="quimico-material-escolha" style="${qualidadeAltaSalva ? "" : "display:none;"}">
                    ${opcoesEscolha.map(op => `<option value="${op.valor}" ${salvo && salvo.escolhaEficiencia === op.valor ? "selected" : ""}>${escapeHtml(op.label)}</option>`).join("")}
                </select>
            ` : ""}
        `;
        el.modalQuimicoMateriaisLista.appendChild(linha);

        linha.querySelector(".quimico-material-pontos").addEventListener("input", recalcularQuimicoAutoPreenchido);
        const checkboxQualidade = linha.querySelector(".quimico-material-qualidade-alta");
        if (checkboxQualidade) {
            checkboxQualidade.addEventListener("change", () => {
                const selectEscolha = linha.querySelector(".quimico-material-escolha");
                if (selectEscolha) selectEscolha.style.display = checkboxQualidade.checked ? "" : "none";
                recalcularQuimicoAutoPreenchido();
            });
        }
        const selectEscolha = linha.querySelector(".quimico-material-escolha");
        if (selectEscolha) selectEscolha.addEventListener("change", recalcularQuimicoAutoPreenchido);
    });

    // Dica de entrega (Parte 9 — Veículo de transporte): só informativa,
    // nunca trava a tag escolhida lá em cima no modal (decisão do
    // Mestre: sugestão pré-marcada, criador pode sobrescrever). Vive
    // fora do loop porque não é uma linha de material, é o resultado
    // calculado a partir da linha de Veículo de transporte.
    let hintEntrega = el.modalQuimicoMateriaisLista.parentElement.querySelector("#quimico-hint-entrega");
    if (!hintEntrega) {
        hintEntrega = document.createElement("p");
        hintEntrega.id = "quimico-hint-entrega";
        hintEntrega.className = "hint";
        el.modalQuimicoMateriaisLista.insertAdjacentElement("afterend", hintEntrega);
    }
    atualizarHintEntregaQuimico();
}

// Recalcula e escreve o texto de "Dica de entrega" a partir dos pontos
// atuais na linha de Veículo de transporte — chamado toda vez que os
// materiais mudam (ver recalcularQuimicoAutoPreenchido), pra ficar
// sempre em dia com o que está no formulário.
function atualizarHintEntregaQuimico() {
    const hintEntrega = document.getElementById("quimico-hint-entrega");
    if (!hintEntrega) return;
    const pontosVeiculo = lerPontosVeiculoTransporteDoModal();
    const entrega = resolverTipoEntregaQuimico(pontosVeiculo);
    // Sugestão informativa só — nunca troca a tag/checkbox sozinha
    // (decisão do Mestre: automático só como sugestão pré-marcada, o
    // criador continua podendo sobrescrever). Nota: o pré-marcado real
    // do checkbox "carga química" pra itens já salvos já existe desde
    // antes (ver linha que faz `checked = !!(efeitos && efeitos.length)`
    // ao reabrir o item) — não dava pra fazer o mesmo aqui em tempo real
    // porque o bloco de materiais só fica visível DEPOIS do checkbox
    // marcado (a receita e o checkbox se retroalimentariam).
    const tagAtualSugere = entrega.tipo === "area" ? "produto_quimico" : "arma (com a caixa \"carga química\" marcada)";
    hintEntrega.innerHTML = `💉 Com ${pontosVeiculo} ponto(s) em "${escapeHtml(NOME_MATERIAL_VEICULO_TRANSPORTE)}", esta receita é um(a) <strong>${escapeHtml(entrega.label)}</strong>: ${escapeHtml(entrega.descricao)} <em>(sugestão de tag: ${escapeHtml(tagAtualSugere)} — continua editável à mão.)</em>`;
}

// { pontos investidos SÓ na linha de "Veículo de transporte" } — usada
// tanto pra montar it.quimico.pontosVeiculoTransporte/tipoEntrega
// (lerConfigQuimicoDoModal) quanto pra atualizar a dica em tempo real.
function lerPontosVeiculoTransporteDoModal() {
    const linha = el.modalQuimicoMateriaisLista.querySelector(`.quimico-material-linha[data-material="${CSS.escape(NOME_MATERIAL_VEICULO_TRANSPORTE)}"]`);
    if (!linha) return 0;
    return Number(linha.querySelector(".quimico-material-pontos").value) || 0;
}

// { "Sedativo": 3, "Oxidante": 1, ... } — só materiais com pontos > 0,
// direto das linhas do modal (mesmo formato que calcularDificuldade
// Quimico/resolverNivelMaterial esperam, ver dados-manual.js).
function lerPontosPorMaterialQuimicoDoModal() {
    const pontosPorMaterial = {};
    el.modalQuimicoMateriaisLista.querySelectorAll(".quimico-material-linha").forEach(linha => {
        const pontos = Number(linha.querySelector(".quimico-material-pontos").value) || 0;
        if (pontos > 0) pontosPorMaterial[linha.dataset.material] = pontos;
    });
    return pontosPorMaterial;
}

// Recalcula Dificuldade de uso e Tipo de efeito a partir das linhas de
// material — só SOBRESCREVE cada campo se ele ainda não tiver sido
// editado à mão desde a última vez que os materiais mudaram (ver
// dataset.autoGerado, zerado pelos listeners de "input" desses dois
// campos em atualizarCamposPorTag).
export function recalcularQuimicoAutoPreenchido() {
    const pontosPorMaterial = lerPontosPorMaterialQuimicoDoModal();
    const nomes = Object.keys(pontosPorMaterial);

    if (el.modalQuimicoDificuldadeUsar.dataset.autoGerado !== "0") {
        const dif = calcularDificuldadeQuimico(pontosPorMaterial);
        el.modalQuimicoDificuldadeUsar.value = dif === null ? 0 : dif;
    }
    if (el.modalQuimicoTipoEfeito.dataset.autoGerado !== "0") {
        // Veículo de transporte não é um efeito — some do resumo textual
        // (fica só no rótulo de entrega, ver atualizarHintEntregaQuimico);
        // sem isso, "Sedativo 3 + Tóxico 1" virava "Veículo de transporte
        // 1 + Sedativo 3 + Tóxico 1", confuso pra quem lê o Tipo de Efeito.
        const nomesEfeito = nomes.filter(n => n !== NOME_MATERIAL_VEICULO_TRANSPORTE);
        const entregaResumo = resolverTipoEntregaQuimico(pontosPorMaterial[NOME_MATERIAL_VEICULO_TRANSPORTE] || 0);
        const baseTexto = nomesEfeito.length
            ? nomesEfeito.map(nome => `${nome} ${pontosPorMaterial[nome]}`).join(" + ")
            : "";
        el.modalQuimicoTipoEfeito.value = baseTexto ? `${baseTexto} (${entregaResumo.label})` : "";
    }
    atualizarHintEntregaQuimico();
}

// Produto Químico (ver plano-quimicos-cenario.txt) — monta it.quimico a
// partir dos campos do bloco "Configuração do produto químico", mesmo
// padrão de lerConfigArmaDoModal pra it.arma. `efeitos` (Parte 4) é o
// array de resolverNivelMaterial(...) pra cada material com pontos > 0
// na receita — é isso que os pontos de disparo (Parte 6, ainda não
// fiada) vão ler pra aplicar o efeito de verdade num alvo.
// Sub-bloco de Tomada/Chip (manual pg. 84) dentro da Configuração do
// implante. Só Tomada e Chip têm efeito mecânico 100% determinístico
// no manual (slots por nível / +1,+2,especialização por nível) — os
// outros cinco subtipos (membro, extremidade, olho, endoesqueleto,
// órgão) têm bônus "a critério do narrador" (manual pg. 83) e por isso
// continuam só no editor genérico de Modificadores automáticos, sem
// bloco próprio. `implanteConfigAtual` só é usado pra SEMEAR os campos
// a primeira vez que o modal abre pra um item existente — chamadas de
// re-render vindas dos listeners (troca de subtipo/nível) passam `null`
// e preservam o que já estiver selecionado nos próprios campos.
export function atualizarBlocoSubtipoImplante(implanteConfigAtual) {
    const subtipo = el.modalImplanteSubtipo.value;
    const nivel = Number(el.modalNivelTag.value) || 0;
    const ehTomada = subtipo === "tomada";
    const ehChip = subtipo === "chip";
    // "Membro" (braço/perna) e "Extremidade" (mão/pé) são os dois
    // únicos subtipos com lado esquerdo/direito de verdade no manual —
    // os outros 5 (tomada, chip, olho, endoesqueleto, órgão) não têm
    // essa distinção, então o select de local nem aparece pra eles.
    // Usa as MESMAS 8 chaves de Golpes Mirados (LOCAIS_MIRA), filtradas
    // por localArmadura batendo com o subtipo escolhido.
    const localArmaduraDoSubtipo = (subtipo === "membro" || subtipo === "extremidade") ? subtipo : null;
    el.modalImplanteLocalBloco.style.display = localArmaduraDoSubtipo ? "flex" : "none";
    if (localArmaduraDoSubtipo) {
        const localSelecionadoAntes = el.modalImplanteLocal.value;
        const opcoesLocal = LOCAIS_MIRA.filter(l => l.localArmadura === localArmaduraDoSubtipo);
        el.modalImplanteLocal.innerHTML = `<option value="">Escolha…</option>` +
            opcoesLocal.map(l => `<option value="${l.key}">${escapeHtml(l.label)}</option>`).join("");
        // Prioriza o que já estava selecionado nesta mesma abertura do
        // modal (troca de Nível, por exemplo, não deve apagar o local
        // já escolhido); só cai pro valor salvo no item quando o modal
        // acabou de abrir. Se o subtipo mudou de "membro" pra
        // "extremidade" (ou vice-versa), nenhum dos dois bate mais com
        // as opções novas — fica em branco de propósito, não tenta
        // adivinhar (evita salvar "Braço esquerdo" numa prótese de pé).
        const candidato = opcoesLocal.some(l => l.key === localSelecionadoAntes) ? localSelecionadoAntes
            : (implanteConfigAtual && implanteConfigAtual.local) || "";
        el.modalImplanteLocal.value = opcoesLocal.some(l => l.key === candidato) ? candidato : "";
    }

    // Dificuldade de instalar automática (mesmo padrão de "autoGerado"
    // do bloco Químico): só sobrescreve enquanto a mesa não tiver
    // digitado um valor à mão nesse campo.
    if ((ehTomada || ehChip) && nivel >= 1 && nivel <= 5 && el.modalImplanteDificuldadeInstalar.dataset.autoGerado !== "0") {
        const tabela = ehTomada ? TOMADA_NIVEIS : CHIP_NIVEIS;
        const linha = tabela.find(t => t.nivel === nivel);
        if (linha) el.modalImplanteDificuldadeInstalar.value = linha.dificuldadeInstalar;
    }

    el.modalImplanteTomadaInfo.style.display = ehTomada ? "block" : "none";
    if (ehTomada) {
        const linha = TOMADA_NIVEIS.find(t => t.nivel === nivel);
        el.modalImplanteTomadaInfo.innerText = linha
            ? `Suporta até ${linha.slots} chip(s) encaixado(s) simultaneamente (slots = nível da tomada). Receita: ${linha.receita}. Preço: CN$ ${linha.preco.toLocaleString("pt-BR")}. Dificuldade de criar: ${linha.dificuldadeCriar}.`
            : "Defina o Nível (1 a 5) pra calcular quantos chips essa tomada suporta.";
    }

    el.modalImplanteChipBloco.style.display = ehChip ? "block" : "none";
    if (ehChip) {
        // Select de Tomada de destino: reconstrói toda vez (lista de
        // tomadas do inventário pode mudar entre uma abertura e outra do
        // modal), listando quanto de slot já está ocupado em cada uma
        // (tomadaSlotsOcupados/slotsTomada, regras.js/dados-manual.js).
        const inventarioAtual = (estado.fichaAtual && estado.fichaAtual.inventario) || {};
        const tomadaSelecionadaAntes = el.modalImplanteChipTomada.value;
        const tomadas = Object.entries(inventarioAtual)
            .filter(([, tit]) => tit && tit.tag === "biomecanica" && tit.implante?.subtipo === "tomada")
            .map(([tid, tit]) => ({ id: tid, ...tit }));
        el.modalImplanteChipTomada.innerHTML = `<option value="">Nenhuma (fora do corpo — sem efeito)</option>` +
            tomadas.map(t => {
                const ocupados = tomadaSlotsOcupados(inventarioAtual, t.id);
                const slots = slotsTomada(t.nivelTag);
                const statusInstalacao = t.implante?.instalado ? "" : " — NÃO instalada ainda";
                return `<option value="${t.id}">${escapeHtml(t.nome || "(sem nome)")} — nível ${t.nivelTag || "?"} (${ocupados}/${slots} slots)${statusInstalacao}</option>`;
            }).join("");
        el.modalImplanteChipTomada.value = (implanteConfigAtual && implanteConfigAtual.tomadaId) || tomadaSelecionadaAntes || "";

        const efeito = efeitoChip(nivel);
        const ehModificador = efeito?.tipo === "modificador";
        const ehEspecializacao = efeito?.tipo === "especializacao";

        el.modalImplanteChipBlocoModificador.style.display = ehModificador ? "flex" : "none";
        if (ehModificador) {
            if (!el.modalImplanteChipAlvo.dataset.montado) {
                const pericias = Object.values((estado.fichaAtual && estado.fichaAtual.pericias) || {});
                listaAlvosModificador(pericias).forEach(a => {
                    const opt = document.createElement("option");
                    opt.value = a.value;
                    opt.innerText = a.label;
                    el.modalImplanteChipAlvo.appendChild(opt);
                });
                el.modalImplanteChipAlvo.dataset.montado = "1";
            }
            el.modalImplanteChipAlvo.value = (implanteConfigAtual && implanteConfigAtual.chipAlvo) || el.modalImplanteChipAlvo.value || "";
        }

        el.modalImplanteChipBlocoEspecializacao.style.display = ehEspecializacao ? "flex" : "none";
        if (ehEspecializacao) {
            if (!el.modalImplanteChipEspecializacaoPericia.dataset.montado) {
                PERICIAS_MANUAL.forEach(p => {
                    const opt = document.createElement("option");
                    opt.value = p.nome;
                    opt.innerText = p.nome;
                    el.modalImplanteChipEspecializacaoPericia.appendChild(opt);
                });
                el.modalImplanteChipEspecializacaoPericia.dataset.montado = "1";
            }
            el.modalImplanteChipEspecializacaoPericia.value = (implanteConfigAtual && implanteConfigAtual.especializacaoPericia) || el.modalImplanteChipEspecializacaoPericia.value || "";
        }

        const linhaChip = CHIP_NIVEIS.find(c => c.nivel === nivel);
        if (ehModificador) {
            el.modalImplanteChipEfeitoHint.innerText = `Nível ${nivel}: modificador automático +${efeito.valor} na rolagem escolhida acima, enquanto o chip estiver encaixado numa Tomada instalada com vaga.${linhaChip ? ` Receita: ${linhaChip.receita}. Preço: CN$ ${linhaChip.preco.toLocaleString("pt-BR")}. Dificuldade de criar: ${linhaChip.dificuldadeCriar}.` : ""}`;
        } else if (ehEspecializacao) {
            el.modalImplanteChipEfeitoHint.innerText = `Nível ${nivel}: concede uma Especialização de nível ${efeito.valor} na perícia escolhida acima, enquanto o chip estiver encaixado numa Tomada instalada com vaga (o efeito exato da especialização é escolhido com o Mestre, no catálogo da perícia — cadastre-o em Especializações).${linhaChip ? ` Receita: ${linhaChip.receita}. Preço: CN$ ${linhaChip.preco.toLocaleString("pt-BR")}. Dificuldade de criar: ${linhaChip.dificuldadeCriar}.` : ""}`;
        } else {
            el.modalImplanteChipEfeitoHint.innerText = "Defina o Nível do chip (1 a 5) pra ver o efeito (manual pg. 84).";
        }
    }
}

// Lê a Configuração do implante (tag "biomecanica" — ver
// plano-implantes-biomecanica.txt). `existenteImplante` preserva os
// campos que este modal não edita (instalado, testesAdaptacaoFeitos,
// rejeicaoParcial, historico, quebrado — todos só mudam pela cirurgia,
// nunca por aqui, mesmo padrão de "carregador" preservando
// municaoAtual ao editar só a capacidadeMax). `quebrado` é gravado só
// pela Fase 5 (confirmarAcaoPendente "instalar_implante", mestre.js)
// numa falha crítica de instalação — ver Fase 9 do plano pra exibição.
// tomadaId/chipAlvo/especializacaoPericia (manual pg. 84) só existem de
// verdade pra subtipo "chip" — lidos do sub-bloco Tomada/Chip
// (atualizarBlocoSubtipoImplante); pros demais subtipos, preservam o
// que já estava salvo (mesma régua defensiva do resto da função).
export function lerConfigImplanteDoModal(existenteImplante) {
    const subtipo = el.modalImplanteSubtipo.value || null;
    const ehChip = subtipo === "chip";
    const temLocal = subtipo === "membro" || subtipo === "extremidade";
    return {
        subtipo,
        local: temLocal ? (el.modalImplanteLocal.value || null) : (existenteImplante?.local ?? null),
        dificuldadeInstalar: Number(el.modalImplanteDificuldadeInstalar.value) || 0,
        funcoesEspeciais: el.modalImplanteFuncoesEspeciais.value.trim(),
        instalado: existenteImplante?.instalado ?? false,
        testesAdaptacaoFeitos: existenteImplante?.testesAdaptacaoFeitos ?? 0,
        rejeicaoParcial: existenteImplante?.rejeicaoParcial ?? 0,
        historico: existenteImplante?.historico || [],
        quebrado: existenteImplante?.quebrado ?? false,
        tomadaId: ehChip ? (el.modalImplanteChipTomada.value || null) : (existenteImplante?.tomadaId ?? null),
        chipAlvo: ehChip ? (el.modalImplanteChipAlvo.value || null) : (existenteImplante?.chipAlvo ?? null),
        especializacaoPericia: ehChip ? (el.modalImplanteChipEspecializacaoPericia.value || null) : (existenteImplante?.especializacaoPericia ?? null)
    };
}

export function lerConfigQuimicoDoModal() {
    const efeitos = [];
    el.modalQuimicoMateriaisLista.querySelectorAll(".quimico-material-linha").forEach(linha => {
        const nome = linha.dataset.material;
        const pontos = Number(linha.querySelector(".quimico-material-pontos").value) || 0;
        if (pontos <= 0) return;
        const checkboxQualidade = linha.querySelector(".quimico-material-qualidade-alta");
        const qualidadeAlta = !!(checkboxQualidade && checkboxQualidade.checked);
        const selectEscolha = linha.querySelector(".quimico-material-escolha");
        const escolha = (selectEscolha && qualidadeAlta) ? selectEscolha.value : null;
        const resolvido = resolverNivelMaterial(nome, pontos, qualidadeAlta, escolha);
        if (resolvido) efeitos.push(resolvido);
    });
    // Veículo de transporte (Parte 9): não vira uma entrada de `efeitos`
    // (resolverNivelMaterial retorna null pra ele, sem tabela de efeito),
    // então precisa ser persistido à parte pra: (a) restaurar o campo ao
    // reabrir o item pra edição (ver renderizarLinhasMateriaisQuimico) e
    // (b) decidir o tipo de entrega toda vez que o item for usado (ver
    // resolverAtaque — modificador de dificuldade do spray).
    const pontosVeiculoTransporte = lerPontosVeiculoTransporteDoModal();
    const tipoEntrega = resolverTipoEntregaQuimico(pontosVeiculoTransporte);
    return {
        raio: Number(el.modalQuimicoRaio.value) || 0,
        dificuldadeUsar: Number(el.modalQuimicoDificuldadeUsar.value) || 0,
        tipoEfeito: el.modalQuimicoTipoEfeito.value.trim(),
        efeitos,
        pontosVeiculoTransporte,
        tipoEntrega: tipoEntrega.tipo,
        tipoEntregaLabel: tipoEntrega.label
    };
}

// Lê o(s) valor(es) de perícia vinculada do modal do item — array (só
// as marcadas) pra tags multi-perícia (eletrônico, ver ehTagMultiPericia
// em dados-manual.js), string única (ou null) pras demais. Usada tanto
// na criação/edição de item de ficha quanto no Banco Global de Itens.
export function lerPericiaUsoDoModal(tag) {
    if (!tagTemPericiaUso(tag)) return null;
    if (ehTagMultiPericia(tag)) {
        const marcadas = Array.from(el.modalPericiaUsoCheckboxes.querySelectorAll("input[type=checkbox]:checked")).map(cb => cb.value);
        return marcadas.length ? marcadas : null;
    }
    return el.modalPericiaUso.value || null;
}

// Lê se o item foi marcado como carteira digital e, se sim, o(s)
// saldo(s) atuais — só se aplica a tags que podem ser saldo (eletrônico
// e dinheiro, ver ehTagQuePodeSerSaldo em dados-manual.js). Eletrônico
// grava DOIS campos (saldoNotas/saldoMoedas — saldos separados do mesmo
// item, ver todosOsSaldos); dinheiro físico continua com um só
// (saldoValor). Retorna tudo já pronto pra gravar no item (ehSaldo
// false/undefined não deve deixar nenhum dos campos com lixo de uma
// marcação anterior).
export function lerSaldoDoItemDoModal(tag) {
    if (!ehTagQuePodeSerSaldo(tag) || !el.modalItemEhSaldo.checked) {
        return { ehSaldo: false, saldoValor: null, saldoNotas: null, saldoMoedas: null };
    }
    if (tag === "eletronico") {
        return {
            ehSaldo: true, saldoValor: null,
            saldoNotas: Number(el.modalItemSaldoNotas.value) || 0,
            saldoMoedas: Number(el.modalItemSaldoMoedas.value) || 0
        };
    }
    return { ehSaldo: true, saldoValor: Number(el.modalItemSaldoValor.value) || 0, saldoNotas: null, saldoMoedas: null };
}

// Lê peso, volume e quantidade do modal e devolve tudo pronto pra
// gravar no item: `peso`/`volume` continuam sendo os totais do
// registro (é o que pesoTotalPorCategoria, volumeTotalDentroDe e o
// resto do código já somam/leem direto, sem precisar saber de
// quantidade) — pra tags sem quantidade genérica (projétil/material/
// carregador, ver tagTemQuantidadeGeral em dados-manual.js) eles são
// só os valores digitados, igual sempre foi. Volume usa exatamente a
// mesma quantidade que peso, pra não duplicar o campo no modal.
export function lerPesoVolumeEQuantidadeDoModal(tag) {
    const pesoDigitado = Math.max(0, Number(el.modalPeso.value) || 0);
    const volumeDigitado = Math.max(0, Number(el.modalVolume.value) || 0);

    // Projétil (Fase 4) — caso especial: usa a PRÓPRIA quantidade de
    // projéteis (it.projetil.quantidade, campo aninhado — não o
    // "quantidade" genérico, que fica escondido pra essa tag) pra
    // multiplicar o volume, arredondando pra baixo. O Math.floor
    // reaproveita a mesma fórmula de unitário × quantidade de sempre,
    // sem nenhum if especial: um estoque pequeno de munição (poucas
    // balas × volume unitário baixo) simplesmente arredonda pra 0.
    if (ehProjetil(tag)) {
        const quantidadeProjetil = Math.max(0, Number(el.modalProjetilQuantidade.value) || 0);
        return {
            peso: pesoDigitado,
            pesoUnitario: null,
            volume: Math.floor(volumeDigitado * quantidadeProjetil),
            volumeUnitario: volumeDigitado,
            quantidade: null
        };
    }

    if (!tagTemQuantidadeGeral(tag)) {
        return { peso: pesoDigitado, pesoUnitario: null, volume: volumeDigitado, volumeUnitario: null, quantidade: null };
    }
    const quantidade = Math.max(1, Math.round(Number(el.modalQuantidade.value)) || 1);
    return {
        peso: +(pesoDigitado * quantidade).toFixed(2),
        pesoUnitario: pesoDigitado,
        volume: +(volumeDigitado * quantidade).toFixed(2),
        volumeUnitario: volumeDigitado,
        quantidade
    };
}

// ---------------------------------------------------------------------
// Item do Banco Global — mesmo formulário do item de inventário
// (prepararModalItem com ehBanco=true), mas persiste direto em
// itensGlobais/{id} em vez de fichas/{id}/inventario. Usado pela aba
// "Biblioteca de Itens Salvos" do Painel do Mestre, tanto pra criar um
// item do zero quanto pra editar um já existente.
// ---------------------------------------------------------------------
export async function salvarItemBancoDoModal(id) {
    // Editar um item JÁ EXISTENTE no Banco Global continua exclusivo do
    // Mestre — jogador só chega aqui com id (edição) através do modal de
    // "Inspecionar", que já é somente-leitura (ver somenteLeituraItem) e
    // nem mostra o botão salvar; isso aqui é só a segunda trava, caso
    // alguém force o clique de outra forma. Criar um item NOVO (sem id) é
    // liberado pro jogador também, pra alimentar o fluxo "Solicitar item".
    if (!estado.isMestre && id) { toast("Só o Mestre pode editar um item já existente no Banco Global.", "erro"); return; }
    const nome = el.modalNome.value.trim();
    const tag = el.modalTag.value;
    if (!nome) { toast("Dê um nome ao item.", "erro"); return; }
    if (!tag) { toast("Todo item precisa de uma tag do sistema.", "erro"); return; }

    const exigePericia = tagExigePericiaUso(tag);
    const periciaUso = lerPericiaUsoDoModal(tag);
    const { ehSaldo, saldoValor, saldoNotas, saldoMoedas } = lerSaldoDoItemDoModal(tag);
    const { peso, pesoUnitario, volume, volumeUnitario, quantidade } = lerPesoVolumeEQuantidadeDoModal(tag);
    const tamanho = el.modalTamanho.value || null;
    const maosNecessarias = (el.modalCampoMaosNecessarias.style.display !== "none")
        ? (Number(el.modalMaosNecessarias.value) === 2 ? 2 : 1)
        : 1;
    const subtipoPorte = ehContainer(tag) ? (el.modalSubtipoPorte.value || null) : null;
    if (ehContainer(tag) && !subtipoPorte) { toast("Escolha o tipo de porte deste recipiente.", "erro"); return; }
    let compartimentos = null;
    if (ehContainer(tag)) {
        compartimentos = lerCompartimentosDoModal();
        if (!compartimentos) return; // toast de erro já disparado dentro da função
    }
    if (exigePericia && !periciaUso) { toast("Escolha a perícia vinculada a este item.", "erro"); return; }

    const exigeClasseProtecao = tagExigeClasseProtecao(tag, periciaUso);
    const classeProtecao = exigeClasseProtecao ? el.modalClasseProtecao.value : null;
    if (exigeClasseProtecao && !classeProtecao) { toast("Escolha a classe de proteção deste item.", "erro"); return; }

    const exigeCalibre = tagUsaCalibreEspecifico(tag, periciaUso);
    const calibre = exigeCalibre ? el.modalCalibre.value : null;
    if (exigeCalibre && !calibre) { toast("Escolha o calibre deste item.", "erro"); return; }

    const exigeLocalProtegido = tagExigeLocalProtegido(tag);
    const localProtegido = exigeLocalProtegido ? el.modalLocalProtegido.value : null;
    if (exigeLocalProtegido && !localProtegido) { toast("Escolha o que este item protege.", "erro"); return; }

    if (tag === "biomecanica" && !el.modalImplanteSubtipo.value) { toast("Escolha o subtipo do implante.", "erro"); return; }

    // Molde do Banco Global: carregador/carregadorId nunca guardam estado
    // de munição de uma ficha específica — só a capacidade máxima serve
    // de template; o resto começa zerado/vazio.
    let carregador = null;
    if (tagExigeCapacidadeCarregador(tag)) {
        const capacidadeMax = Number(el.modalCarregadorCapacidade.value) || 0;
        if (capacidadeMax <= 0) { toast("Informe a capacidade do carregador.", "erro"); return; }
        carregador = { capacidadeMax, municaoAtual: 0, projeteisCarregados: [] };
    }
    // Molde do Banco Global — a quantidade agora é editável no mesmo
    // campo do item de ficha; item novo usa o que estiver lá (padrão 1).
    let projetil = null;
    if (tagExigeQuantidadeProjetil(tag)) {
        projetil = { quantidade: Math.max(0, Number(el.modalProjetilQuantidade.value) || 0) };
    }
    const armaConfig = ehArmaOuExplosivo(tag) ? lerConfigArmaDoModal(periciaUso, calibre, null, tag) : null;
    if (armaConfig) { armaConfig.carregadorId = null; armaConfig.camaraCarregada = false; }

    const registro = {
        nome,
        descricao: el.modalDescricao.value.trim(),
        modificadores: lerModificadoresDoModal(),
        // Efeitos de Equipamento Médico (Fase 3 do plano-efeitos-
        // equipamentos-medicos.txt) — molde do Banco Global; item
        // copiado dele pra uma ficha já nasce com os efeitos prontos
        // (ver autopreencherItemDoBanco/configurarAutocompleteItemBanco).
        efeitosMedicos: tag === "equipamento_medico" ? lerEfeitosMedicosDoModal() : [],
        // Miniatura opcional (ver configurarImagemItemGenerico) — copiada
        // automaticamente pra qualquer ficha que puxar este molde do
        // Banco Global (autopreencherItemDoBanco, em itens-globais.js).
        imagem: estado.imagemItemModalAtual || null,
        tag,
        nivelTag: tagTemNivel(tag) ? Number(el.modalNivelTag.value) : null,
        limitarRolagemPorNivel: tagPermiteLimiteRolagemPorNivel(tag) ? !!el.modalLimitarRolagem.checked : false,
        peso,
        pesoUnitario,
        volume,
        volumeUnitario,
        tamanho,
        maosNecessarias,
        ...lerCamposImproviso(),
        subtipoPorte,
        compartimentos,
        quantidade,
        periciaUso,
        ehSaldo,
        saldoValor,
        saldoNotas,
        saldoMoedas,
        classeProtecao,
        calibre,
        reducoesDano: tagPodeReduzirDano(tag) ? lerReducaoDanoDoModal() : [],
        localProtegido,
        arma: armaConfig,
        quimico: (ehProdutoQuimico(tag) || (tag === "arma" && el.modalArmaCargaQuimica.checked)) ? lerConfigQuimicoDoModal() : null,
        // Molde do Banco Global de implante: nunca carrega estado de
        // cirurgia de uma ficha específica (item copiado do banco pra
        // uma ficha nasce sempre instalado:false, sem histórico) — por
        // isso não passa nenhum existenteImplante aqui, diferente de
        // salvarItemDoModal.
        implante: tag === "biomecanica" ? lerConfigImplanteDoModal(null) : null,
        carregador,
        projetil,
        // Equipável — molde do Banco Global; item criado a partir dele
        // já nasce com essa marcação (ver salvarItemDoModal).
        equipavel: (tag !== "arma" && tag !== "explosivo") ? !!el.modalEquipavel.checked : false,
        // Molde do Banco Global de material: guarda tipo/qualidade como
        // referência, mas a quantidade em estoque é zerada — ela é
        // específica de cada ficha, não faz sentido "herdar estoque"
        // de um molde compartilhado entre todas as mesas.
        materialTipo: tag === "material" ? el.modalMaterialTipo.value : null,
        materialQualidade: tag === "material" ? (qualidadesDoMaterial(el.modalMaterialTipo.value) ? el.modalMaterialQualidade.value : null) : null,
        materialQuantidade: null,
        // Categoria do Banco Global (ex.: "Capangas", "Armas de fogo") —
        // texto livre opcional, usada só pra busca/filtro na Biblioteca
        // de Itens. Sem relação com `categoria` (levando/casa), que é
        // exclusivo de item de ficha e nunca existe no molde do Banco.
        categoriaBanco: el.modalCategoriaBanco.value.trim(),
        // Só gravado ao CRIAR (nunca sobrescrito numa edição — update()
        // é parcial, então omitir esses campos aqui preserva o valor
        // original quando o Mestre edita um item já existente) — mesma
        // ideia de criadoPorNome/criadoPorTipo em receitas-globais.js.
        ...(!id ? {
            criadoPorNome: estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || (estado.isMestre ? "Mestre" : "Jogador"),
            criadoPorTipo: estado.isMestre ? "mestre" : "jogador"
        } : {})
    };

    try {
        if (estado.cenarioIdParaCriarItem) {
            // Item novo pro cenário (ver abrirModalNovoItemParaCenario):
            // não passa pela Biblioteca de Itens — grava direto como item
            // solto no cenário. categoriaBanco não faz sentido fora do
            // Banco Global, não é gravada aqui.
            const cenarioAlvo = estado.cenarioIdParaCriarItem;
            estado.cenarioIdParaCriarItem = null;
            const { categoriaBanco, ...registroCenario } = registro;
            await adicionarItemCenario(cenarioAlvo, registroCenario);
            toast(`"${nome}" criado e colocado no cenário.`);
            fecharModal();
            return;
        }
        if (id) {
            await atualizarItemBanco(id, registro);
            toast("Item do Banco Global atualizado.");
            estado.idBancoParaRetomarReceita = id;
        } else {
            estado.idBancoParaRetomarReceita = await salvarItemNoBanco(registro, null);
            toast("Item criado no Banco Global.");
        }
        fecharModal();
    } catch (erro) {
        console.error("Falha ao salvar item no Banco Global:", erro);
        toast(`Falha ao salvar no Banco Global (${erro.message || "erro desconhecido"}).`, "erro");
    }
}
