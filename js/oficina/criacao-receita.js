// CHUVA DE NEON — criacao-receita (recortado do antigo abas/receitas.js)
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, update } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { escapeHtml } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { caminhoBase } from "../ficha/sincronizacao.js?v=20270101-concentracao1";
import { abrirAba } from "../ficha/navegacao-abas.js?v=20270101-concentracao1";
import { lerDeltaOcasionais, htmlCheckboxesOcasionais } from "../pericias/ocasiao-especial.js?v=20270101-concentracao1";
import { checarConsumoDeAcao } from "../combate/turnos-travas.js?v=20270101-concentracao1";
import { gerarIdLocal } from "../inventario/janela-salvar.js?v=20270101-concentracao1";
import { nomeDeFicha } from "../base/componentes-lista.js?v=20270101-concentracao1";
import { rolarD20 } from "../base/regras-rolagem.js?v=20270101-concentracao1";
import { modificadoresOcasionaisDaPericia } from "../ficha/regras-modificadores.js?v=20270101-concentracao1";
import { qualidadesDoMaterial } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { criarAcaoPendente } from "../mestre/pedidos-mestre.js?v=20270101-concentracao1";
import { registrarRolagem } from "../ficha/calendario.js?v=20270101-concentracao1";
import { buscarItemBancoPorId, autopreencherItemDoBanco } from "../dados/itens-globais.js?v=20270101-concentracao1";

// abas/receitas.js
// ---------------------------------------------------------------------
// Aba Receitas — uma seção por perícia de criação de item, com a lista
// de receitas conhecidas (vindas do Banco Global de Receitas), o modal
// de escolher materiais antes de rolar, a resolução do teste de
// criação, e o modal de cadastrar/editar receita no Banco Global.
//
// Movido do ficha.js como parte do plano de modularização (ver
// docs/estado-compartilhado.md e plano-modularizacao-ficha-js.txt,
// Passo 13). Além das 4 funções listadas no plano (renderizarReceitas,
// abrirModalCriarReceita, resolverCriacaoReceita,
// abrirModalEscolherMateriais), vieram junto os helpers privados só
// usados por elas (formatarIngredientes, indiceQualidade,
// tierMinimoExigidoPeloNivel, materialQualificaParaNivel,
// materiaisDisponiveisNoInventario, materiaisAgregadosPorQualidade,
// planejarConsumoMaterial) e a constante PERICIAS_QUE_EXIGEM_ITEM_VINCULADO.
//
// NOTA — bug pré-existente preservado sem alteração: dentro de
// resolverCriacaoReceita, no desconto parcial de material numa falha
// (fracaoPerdida > 0), o código original referencia uma variável solta
// `fichaAtual` em vez de `estado.fichaAtual` — isso já quebrava (ReferenceError)
// no ficha.js original nesse caminho específico. Mantido idêntico aqui
// pra não mudar comportamento; sinalizado no plano/relatório do Passo 13
// pra decisão futura de correção.
// ---------------------------------------------------------------------

// ---------------------------------------------------------------------
// RECEITAS — uma seção pra cada perícia de criação de item (Ferramenta
// de Criação geral ou química, ver PERICIAS_CRIACAO_ITEM em
// dados-manual.js) que estiver cadastrada na ficha, com a lista de
// receitas daquela perícia — vindas do Banco Global de Receitas
// (receitas-globais.js), compartilhado entre TODAS as mesas, igual o
// Banco Global de Itens. O botão "+ Criar receita" no fim da aba
// funciona tanto pro jogador quanto pro Mestre (ver abrirModalCriarReceita).
// ---------------------------------------------------------------------
// Formata a lista estruturada de ingredientes (r.ingredientes, cada um
// { material, quantidade }) num texto tipo "2x Metal leve, 1x Propelente".
// Fichas antigas podem ter só o campo legado `materiais` (texto livre,
// de antes dessa lista existir) — nesse caso mostra o texto legado.
export function formatarIngredientes(r) {
    if (Array.isArray(r?.ingredientes) && r.ingredientes.length) {
        return r.ingredientes.map(ing => `${ing.quantidade}x ${ing.material}${ing.qualidade ? ` (${ing.qualidade})` : ""}`).join(", ");
    }
    if (r?.materiais) return r.materiais;
    return null;
}

// Índice do tier de qualidade escolhido dentro da lista de qualidades
// daquele material (0 = a mais baixa). -1 se o material não tem
// variação de qualidade, ou se a qualidade não foi informada.
function indiceQualidade(materialNome, qualidade) {
    const qualidades = qualidadesDoMaterial(materialNome);
    if (!qualidades || !qualidade) return -1;
    return qualidades.indexOf(qualidade);
}

// Nível do item → tier mínimo de qualidade de material exigido pelo
// manual: nível 1-2 pede a qualidade mais baixa, 3-4 pede a do meio, 5
// só com a mais alta (ver seção "Criar e modificar itens").
function tierMinimoExigidoPeloNivel(nivelItem) {
    if (nivelItem >= 5) return 2;
    if (nivelItem >= 3) return 1;
    return 0;
}

// Trava dura do manual: materialABAIXO do tier mínimo do nível não pode
// ser usado NESSA receita, ponto (não é só "sem bônus" — é inutilizável).
// Baixa só cria nível 1-2, Média cria 2-4, só Alta cria nível 5. Material
// sem variação de qualidade (Material bélico, Material especial) não tem
// esse conceito de tier — sempre qualifica. Item de material antigo sem
// qualidade marcada (herdado de antes desse campo existir) é tratado como
// a qualidade mais baixa (tier 0) só pra essa checagem — não ganha bônus
// (ver indiceQualidade), mas também não fica travado sem explicação.
function materialQualificaParaNivel(materialNome, qualidade, tierMinimo) {
    const qualidades = qualidadesDoMaterial(materialNome);
    if (!qualidades) return true;
    const idx = qualidade ? qualidades.indexOf(qualidade) : 0;
    return idx >= tierMinimo;
}

// Itens do inventário do personagem que servem como este ingrediente:
// tag "material" e mesmo tipo (materialTipo) — ou, pra itens antigos
// cadastrados antes desse campo existir, mesmo nome do material.
function materiaisDisponiveisNoInventario(materialNome) {
    const alvo = materialNome.trim().toLowerCase();
    return Object.entries(estado.fichaAtual.inventario || {})
        .filter(([, it]) => it.tag === "material" && (it.materialTipo === materialNome || (!it.materialTipo && (it.nome || "").trim().toLowerCase() === alvo)))
        .map(([id, it]) => ({ id, ...it }));
}

// Agrupa os itens de material do inventário por qualidade, somando a
// quantidade em estoque de cada tier (materialQuantidade — itens antigos
// sem esse campo contam como 1 unidade cada, pra não quebrar fichas de
// antes dessa mudança). Cada grupo guarda as entradas de onde descontar
// (id + quantidade), em ordem — é o que abrirModalEscolherMateriais usa
// pra consumir estoque de verdade ao confirmar a criação. Ordenado da
// qualidade mais alta pra mais baixa (material sem variação de qualidade
// vira um grupo único, "qualidade: null").
export function materiaisAgregadosPorQualidade(materialNome) {
    const entradas = materiaisDisponiveisNoInventario(materialNome);
    const grupos = new Map();
    entradas.forEach(it => {
        const qtd = Math.max(0, Number(it.materialQuantidade ?? 1) || 0);
        if (qtd <= 0) return;
        const chave = it.materialQualidade || "";
        if (!grupos.has(chave)) grupos.set(chave, { qualidade: it.materialQualidade || null, disponivel: 0, entradas: [] });
        const grupo = grupos.get(chave);
        grupo.disponivel += qtd;
        grupo.entradas.push({ id: it.id, quantidade: qtd });
    });
    const qualidades = qualidadesDoMaterial(materialNome);
    return Array.from(grupos.values()).sort((a, b) => {
        const ia = qualidades && a.qualidade ? qualidades.indexOf(a.qualidade) : -1;
        const ib = qualidades && b.qualidade ? qualidades.indexOf(b.qualidade) : -1;
        return ib - ia;
    });
}

// Desconta `quantidadeNecessaria` unidades de material a partir dos
// grupos (na ordem em que vierem — normalmente com o grupo escolhido
// pelo jogador primeiro, depois os demais como "troco" se faltar).
// Retorna as atualizações de inventário a aplicar (id -> materialQuantidade
// restante, ou null pra apagar o item quando a quantidade zera) e quanto
// sobrou sem descontar (0 se conseguiu cobrir tudo).
export function planejarConsumoMaterial(grupos, quantidadeNecessaria) {
    let faltando = quantidadeNecessaria;
    const atualizacoes = {};
    for (const grupo of grupos) {
        if (faltando <= 0) break;
        for (const entrada of grupo.entradas) {
            if (faltando <= 0) break;
            const usar = Math.min(entrada.quantidade, faltando);
            const restante = entrada.quantidade - usar;
            atualizacoes[entrada.id] = restante > 0 ? restante : null;
            faltando -= usar;
        }
    }
    return { atualizacoes, faltando };
}

// Modal de "Criar": antes de rolar, escolhe (opcionalmente) qual tier de
// qualidade usar pra cada ingrediente da receita — o desconto do
// inventário é automático e cobre a quantidade exigida puxando de outros
// tiers QUALIFICADOS como troco se o escolhido não tiver o suficiente
// sozinho. O botão "🎲 Rolar" fica travado se não houver material com
// qualidade suficiente (ver materialQualificaParaNivel — nível 1-2 só
// aceita Baixa+, 3-4 só Média+, 5 só Alta) pra algum ingrediente, MESMO
// que haja estoque de qualidade inferior sobrando (esse estoque não
// serve pra essa receita e não conta). Qualidade ACIMA do mínimo exigido
// reduz -1 na dificuldade da receita por tipo de material usado acima do
// mínimo (regra do manual) — aplicado direto na dificuldade dentro de
// resolverCriacaoReceita, não no modificador do teste (ver lá o motivo).
export function abrirModalEscolherMateriais(receita, periciaNome, modificadorBase) {
    let modal = document.getElementById("modal-escolher-materiais");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "modal-escolher-materiais";
        modal.className = "panel combate-painel-jogador";
        document.body.appendChild(modal);
    }
    const ingredientes = Array.isArray(receita.ingredientes) ? receita.ingredientes : [];
    const nivelItem = Number(receita.nivel) || 1;
    const tierMinimo = tierMinimoExigidoPeloNivel(nivelItem);
    // Ocasião Especial da perícia usada na criação (ver
    // htmlCheckboxesOcasionais/lerDeltaOcasionais acima) — mesma checagem
    // de qualquer outra rolagem de perícia.
    const ocasionaisReceita = modificadoresOcasionaisDaPericia(estado.fichaAtual, periciaNome);

    modal.innerHTML = `
        <div class="combate-painel-topo">
            <span class="eyebrow">Criar — ${escapeHtml(receita.nome || "item")}</span>
            <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
        </div>
        ${!ingredientes.length
            ? `<p class="hint">Essa receita não tem materiais cadastrados — pode rolar direto.</p>`
            : `<p class="hint">Materiais são descontados automaticamente do inventário ao confirmar. Material abaixo da qualidade mínima do nível ${nivelItem} não pode ser usado nesta receita; qualidade ACIMA do mínimo reduz -1 na dificuldade por tipo de material usado.</p>
               <div id="materiais-escolha-lista"></div>`
        }
        <div id="materiais-ocasionais-lista">${htmlCheckboxesOcasionais(ocasionaisReceita, periciaNome)}</div>
        <div class="modal-btns">
            <button type="button" class="btn-ghost" id="btn-ir-inventario">Ir pro Inventário</button>
            <button type="button" class="btn-lime" id="btn-confirmar-materiais">🎲 Rolar</button>
        </div>
    `;

    const lista = modal.querySelector("#materiais-escolha-lista");
    const btnConfirmar = modal.querySelector("#btn-confirmar-materiais");

    // Reavalia se dá pra rolar: precisa ter, pra CADA ingrediente, estoque
    // de qualidade QUALIFICADA (>= mínimo do nível) suficiente pra cobrir
    // a quantidade exigida — estoque de qualidade inferior não conta.
    function atualizarEstadoBotao() {
        if (!lista) { btnConfirmar.disabled = false; btnConfirmar.title = ""; return; }
        const linhas = [...lista.querySelectorAll(".material-escolha-linha")];
        const faltando = linhas.filter(linha => linha.dataset.suficiente === "0");
        btnConfirmar.disabled = faltando.length > 0;
        btnConfirmar.title = faltando.length
            ? `Falta material: ${faltando.map(l => l.dataset.material).join(", ")}`
            : "";
    }

    ingredientes.forEach((ing, idx) => {
        const qualidades = qualidadesDoMaterial(ing.material);
        const grupos = materiaisAgregadosPorQualidade(ing.material);
        const gruposQualificados = grupos.filter(g => materialQualificaParaNivel(ing.material, g.qualidade, tierMinimo));
        const gruposInsuficientes = grupos.filter(g => !gruposQualificados.includes(g));
        const totalQualificado = gruposQualificados.reduce((acc, g) => acc + g.disponivel, 0);
        const totalInsuficiente = gruposInsuficientes.reduce((acc, g) => acc + g.disponivel, 0);
        const suficiente = totalQualificado >= ing.quantidade;

        const linha = document.createElement("div");
        linha.className = "receita-ingrediente-linha material-escolha-linha";
        linha.dataset.idx = idx;
        linha.dataset.material = ing.material;
        linha.dataset.suficiente = suficiente ? "1" : "0";

        const avisoQualidadeBaixa = totalInsuficiente > 0
            ? `<span class="entity-sub" style="color:var(--neon-red);">+ ${totalInsuficiente}x de qualidade abaixo do mínimo — não servem pra nível ${nivelItem}</span>`
            : "";
        const statusEstoque = suficiente
            ? `<span class="entity-sub">Em estoque (qualidade suficiente): ${totalQualificado}x</span>`
            : `<span class="entity-sub" style="color:var(--neon-red);">Faltam materiais — em estoque com qualidade suficiente: ${totalQualificado}x, precisa de ${ing.quantidade}x</span>`;

        const cabecalho = document.createElement("div");
        cabecalho.className = "entity-main";
        cabecalho.innerHTML = `
            <span class="entity-nome">${ing.quantidade}x ${escapeHtml(ing.material)}</span>
            ${qualidades ? `<span class="entity-sub">Mínimo pro nível ${nivelItem}: ${qualidades[tierMinimo]}</span>` : ""}
            ${statusEstoque}
            ${avisoQualidadeBaixa}
        `;
        linha.appendChild(cabecalho);

        // Só mostra o select de tier se houver mais de um tier QUALIFICADO
        // com estoque (material abaixo do mínimo nem aparece aqui — não
        // dá pra escolher usar algo que a receita não aceita).
        if (gruposQualificados.length > 1) {
            const selectQualidade = document.createElement("select");
            selectQualidade.className = "material-escolha-tier";
            gruposQualificados.forEach(g => {
                const opt = document.createElement("option");
                opt.value = g.qualidade || "";
                opt.innerText = `${g.qualidade || "Sem qualidade marcada"} — ${g.disponivel}x disponível`;
                selectQualidade.appendChild(opt);
            });
            linha.appendChild(selectQualidade);
        }

        lista.appendChild(linha);
    });

    atualizarEstadoBotao();

    modal.querySelector(".combate-fechar").addEventListener("click", () => modal.remove());
    modal.querySelector("#btn-ir-inventario").addEventListener("click", () => {
        modal.remove();
        abrirAba("inventario", "principal");
    });

    btnConfirmar.addEventListener("click", async () => {
        if (btnConfirmar.disabled) return;
        // Não desconta nada do inventário ainda — só decide QUAL estoque
        // (tier + entradas) cobriria cada ingrediente. O desconto de
        // verdade só acontece depois de rolar, em resolverCriacaoReceita,
        // porque a QUANTIDADE gasta de cada material depende do desfecho
        // do teste (sucesso gasta tudo, falha só uma fração, falha
        // crítica gasta tudo — ver regras do manual em resolverCriacaoReceita).
        let bonusQualidade = 0;
        const escolhas = [];

        if (lista) lista.querySelectorAll(".material-escolha-linha").forEach(linha => {
            const material = linha.dataset.material;
            const ing = ingredientes.find(i => i.material === material);
            if (!ing) return;
            const grupos = materiaisAgregadosPorQualidade(material)
                .filter(g => materialQualificaParaNivel(material, g.qualidade, tierMinimo));
            if (!grupos.length) return;

            const selectTier = linha.querySelector(".material-escolha-tier");
            const qualidadeEscolhida = selectTier ? (selectTier.value || null) : (grupos[0].qualidade || null);

            // Puxa primeiro do tier escolhido; se não tiver o suficiente
            // sozinho, completa com os demais tiers QUALIFICADOS como
            // troco (nunca com material abaixo do mínimo — esse já foi
            // filtrado acima e não entra nem como troco).
            const grupoEscolhido = grupos.find(g => (g.qualidade || null) === qualidadeEscolhida);
            const gruposOrdenados = grupoEscolhido
                ? [grupoEscolhido, ...grupos.filter(g => g !== grupoEscolhido)]
                : grupos;

            const idx = indiceQualidade(material, qualidadeEscolhida);
            if (idx > tierMinimo) bonusQualidade += 1;
            escolhas.push({ material, qualidade: qualidadeEscolhida, quantidade: ing.quantidade, gruposOrdenados });
        });

        // O bônus de qualidade NÃO entra no modificador do teste — ele
        // reduz a DIFICULDADE diretamente (ver resolverCriacaoReceita),
        // exatamente como o manual descreve ("-1 na dificuldade por tipo
        // de material de nível maior usado"). Isso importa porque o
        // modificador do teste de perícia tem um teto (+10) que essa
        // redução não deve competir com nem ficar sujeita.
        const deltaOcasionalReceita = lerDeltaOcasionais(modal.querySelector("#materiais-ocasionais-lista"), ocasionaisReceita);
        modal.remove();
        await resolverCriacaoReceita(receita, escolhas, bonusQualidade, modificadorBase + deltaOcasionalReceita);
    });
}

// Rola o teste de criação da receita e resolve sucesso/falha comparando
// o resultado (d20 + modificador) com a dificuldade cadastrada na
// receita, aplicando as regras do manual:
//   - Sucesso (resultado >= dificuldade): gasta todo o material
//     escolhido e gera o item — direto no inventário, se a receita
//     estiver vinculada a um item do Banco Global (itemGlobalId); senão
//     cria um item básico com o nome da receita.
//   - Falha (resultado < dificuldade, sem ser falha crítica): a cada 3
//     pontos abaixo da dificuldade, perde 1/3 dos materiais escolhidos
//     (arredondando pra cima, então uma falha registra pelo menos 1
//     unidade perdida por ingrediente assim que cruzar o primeiro
//     limiar de 3 pontos) — até no máximo perder tudo (3/3). O que não
//     é perdido continua no inventário, intacto.
//   - Falha Crítica (d20 natural 1, ou resultado final <= 1): perde
//     todo o material escolhido, sem gerar item.
//   - Receita sem dificuldade cadastrada: não dá pra resolver
//     sucesso/falha automaticamente — só registra a rolagem normal e
//     gasta o material integralmente (comportamento antigo), deixando
//     a resolução a critério do Mestre.
export async function resolverCriacaoReceita(receita, escolhas, bonusQualidade, modificadorFinal) {
    const consumo = checarConsumoDeAcao(false, false);
    if (!consumo) return;
    const participanteIdParaGastarAcao = consumo.participanteId;

    const bruto = rolarD20();
    const resultado = bruto + Number(modificadorFinal || 0);
    // Acerto/Falha Crítica olham só pro d20 puro + modificador de
    // perícia — a redução de dificuldade por qualidade NÃO participa
    // disso (ela mexe na dificuldade, não no resultado do teste).
    const criticoPositivo = resultado >= 20;
    const criticoNegativo = bruto === 1 || resultado <= 1;
    const temDificuldade = receita.dificuldade || receita.dificuldade === 0;
    const dificuldadeBase = temDificuldade ? Number(receita.dificuldade) : null;
    // "-1 na dificuldade por tipo de material de nível maior usado" —
    // aplicado aqui em vez de somar no teste, pra não competir com o
    // teto de +10 do modificador de perícia. Não deixa a dificuldade
    // ajustada ficar negativa (sem efeito prático usar mais bônus do
    // que a própria dificuldade já cadastrada).
    const dificuldade = dificuldadeBase !== null ? Math.max(0, dificuldadeBase - bonusQualidade) : null;

    // fracaoPerdida: proporção do material escolhido que é de fato
    // descontada do inventário (0 a 1). Sem dificuldade cadastrada,
    // mantém o comportamento antigo (gasta tudo, sem julgar desfecho).
    let desfecho = "sem-dificuldade";
    let fracaoPerdida = 1;
    if (dificuldade !== null) {
        if (criticoNegativo) {
            desfecho = "falha-critica";
            fracaoPerdida = 1;
        } else if (resultado >= dificuldade) {
            desfecho = "sucesso";
            fracaoPerdida = 1;
        } else {
            desfecho = "falha";
            const deficit = dificuldade - resultado;
            const tercosPerdidos = Math.min(3, Math.floor(deficit / 3));
            fracaoPerdida = tercosPerdidos / 3;
        }
    }

    // Aplica o desconto de material proporcional ao desfecho — só agora
    // que já sabemos quanto de fato se perde de cada ingrediente.
    const usadosTexto = [];
    const atualizacoesInventario = {};
    escolhas.forEach(({ material, qualidade, quantidade, gruposOrdenados }) => {
        // Arredonda pra perto (não pra cima): "1/3 de 4" é ~1,33, então
        // perde 1, não 2 — mas garante ao menos 1 unidade perdida
        // sempre que fracaoPerdida > 0, pra uma falha nunca sair de
        // graça mesmo com ingrediente de quantidade baixa.
        const quantidadeGasta = fracaoPerdida <= 0
            ? 0
            : Math.min(quantidade, Math.max(1, Math.round(quantidade * fracaoPerdida)));
        if (fracaoPerdida > 0 && fracaoPerdida < 1) {
            usadosTexto.push(`${quantidadeGasta}/${quantidade}x ${material}${qualidade ? ` (${qualidade})` : ""}`);
        } else {
            usadosTexto.push(`${quantidade}x ${material}${qualidade ? ` (${qualidade})` : ""}`);
        }
        if (quantidadeGasta <= 0) return;
        const { atualizacoes } = planejarConsumoMaterial(gruposOrdenados, quantidadeGasta);
        Object.entries(atualizacoes).forEach(([id, valor]) => {
            atualizacoesInventario[id] = valor === null ? null : { ...estado.fichaAtual.inventario[id], materialQuantidade: valor };
        });
    });

    if (Object.keys(atualizacoesInventario).length) {
        const payload = {};
        Object.entries(atualizacoesInventario).forEach(([id, valor]) => {
            estado.fichaAtual.inventario[id] = valor;
            if (valor === null) delete estado.fichaAtual.inventario[id];
            payload[id] = valor;
        });
        await update(ref(db, `${caminhoBase()}/inventario`), payload);
    }

    // Sucesso: gera o item de verdade no inventário — reaproveita o
    // molde do Banco Global se a receita estiver vinculada
    // (itemGlobalId); senão cria um item básico só com nome/descrição.
    let itemCriadoNome = null;
    if (desfecho === "sucesso") {
        if (!estado.fichaAtual.inventario) estado.fichaAtual.inventario = {};
        let registroItem = null;
        if (receita.itemGlobalId) {
            try {
                const itemBanco = await buscarItemBancoPorId(receita.itemGlobalId);
                if (itemBanco) {
                    registroItem = autopreencherItemDoBanco(itemBanco, "levando");
                    // Item novo (criado agora, via receita) com modificador
                    // estruturado nasce DESLIGADO, igual a qualquer outro item
                    // novo — exceto droga, que não usa esse botão.
                    if (registroItem.ativo === undefined) {
                        registroItem.ativo = (registroItem.modificadores && registroItem.modificadores.length && registroItem.tag !== "droga") ? false : true;
                    }
                }
            } catch (e) {
                // Se o Banco falhar por qualquer motivo, cai pro item
                // básico abaixo em vez de travar a criação.
            }
        }
        if (!registroItem) {
            registroItem = {
                nome: receita.nome || "Item criado",
                descricao: receita.descricao || `Criado via receita${receita.dificuldade || receita.dificuldade === 0 ? ` (dif. ${receita.dificuldade})` : ""}.`,
                modificadores: [],
                ativo: true,
                tag: null,
                nivelTag: null,
                peso: 0,
                categoria: "levando",
                periciaUso: null,
                classeProtecao: null,
                calibre: null,
                reducoesDano: [],
                localProtegido: null,
                arma: null,
                carregador: null,
                projetil: null,
                materialTipo: null,
                materialQualidade: null,
                materialQuantidade: null
            };
        }
        const idNovoItem = gerarIdLocal();
        estado.fichaAtual.inventario[idNovoItem] = registroItem;
        await update(ref(db, `${caminhoBase()}/inventario/${idNovoItem}`), registroItem);
        itemCriadoNome = registroItem.nome;
    }

    const notaCritico = criticoNegativo
        ? " 🔥 FALHA CRÍTICA — Fogo Amigo/Desastre! Resolução rápida pelo Mestre."
        : (criticoPositivo ? " ⚡ ACERTO CRÍTICO!" : "");

    const notaDesfecho = desfecho === "sucesso"
        ? ` ✅ Sucesso — "${itemCriadoNome}" criado e adicionado ao inventário.`
        : desfecho === "falha-critica"
            ? " 🔥 Falha Crítica — todo o material foi perdido."
            : desfecho === "falha"
                ? (fracaoPerdida > 0 ? ` ❌ Falha — perdeu ${Math.round(fracaoPerdida * 100)}% dos materiais usados.` : " ❌ Falha — nenhum material perdido.")
                : " (receita sem dificuldade cadastrada — resolução manual pelo Mestre.)";

    const listaTexto = usadosTexto.length ? ` — materiais: ${usadosTexto.join(", ")}` : "";
    const notaDificuldade = dificuldade !== null
        ? (bonusQualidade
            ? ` (dif. ${dificuldadeBase} -${bonusQualidade} por qualidade = ${dificuldade})`
            : ` (dif. ${dificuldade})`)
        : "";
    const rotulo = `Criar: ${receita.nome || "item"}${notaDificuldade}`;
    const quem = estado.isMestre ? `Mestre (${estado.modoNpc ? (estado.fichaAtual?.config?.nomeExibicao || estado.npcAtualId) : (nomeDeFicha(estado.fichaAtualId) || "—")})` : (estado.fichaAtual?.config?.nomeExibicao || estado.sessao.nome || "Jogador");

    await registrarRolagem({
        quem, modificador: modificadorFinal, resultado,
        detalhe: `${rotulo}: d20 (${bruto}) ${modificadorFinal >= 0 ? "+" : ""}${modificadorFinal}${notaCritico}${notaDesfecho}${listaTexto}`,
        critico: criticoNegativo ? "falha" : (criticoPositivo ? "acerto" : null)
    });

    const tipoToast = desfecho === "sucesso" ? "critico-acerto" : (desfecho === "falha-critica" || criticoNegativo ? "critico-falha" : "ok");
    toast(`${rotulo}: ${resultado} (d20: ${bruto} ${modificadorFinal >= 0 ? "+" : ""}${modificadorFinal})${notaDesfecho}`, tipoToast);

    if (participanteIdParaGastarAcao) {
        await criarAcaoPendente({
            tipo: "gastar_acao_combate",
            fichaId: estado.fichaAtualId,
            nomeJogador: quem,
            detalhe: `${quem} rolou "${rotulo}" (resultado ${resultado}) e quer gastar 1 ação do turno.`,
            payload: { participanteId: participanteIdParaGastarAcao, extraCQC: false }
        });
        toast("Gasto de ação enviado pro Mestre aprovar.");
    }
}
