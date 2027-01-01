// CHUVA DE NEON — gerenciador-cenario (recortado do antigo abas/cenario.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { el, toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { escapeHtml } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { nomeDeFicha, criarSelectFichas } from "../base/componentes-lista.js?v=20270101-concentracao1";
import { abrirModalNovoItemParaCenario } from "../inventario/janela-base.js?v=20270101-concentracao1";
import { rotuloTag, rotuloTipoVeiculo } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { ouvirNpcs } from "../mestre/banco-npcs.js?v=20270101-concentracao1";
import { criarCenario, renomearCenario, excluirCenario, adicionarParticipanteCenario, removerParticipanteCenario, adicionarItemCenario, removerItemCenario, adicionarDinheiroCenario, removerDinheiroCenario, liberarQuimicoCenario, removerQuimicoCenario, detonarExplosivoCenario, removerExplosivoCenario, editarVeiculoCenario, removerVeiculoCenario, removerVeiculoDoCenario, definirTrancaVeiculoJogador } from "../mestre/banco-cenarios.js?v=20270101-concentracao1";
import { montarSecaoPerseguicaoCenario, montarFormularioVeiculoCenario } from "./cenario-perseguicao.js?v=20270101-concentracao1";


// =====================================================================
// GERENCIADOR DE CENÁRIO (Mestre) — ver plano-cenario.txt, Fase 6.
// Cria/renomeia/encerra cenários, adiciona e remove participantes
// (ficha/NPC), itens soltos e veículos (sempre trancado + semChave).
// =====================================================================
let cenarioAbertoIdNoGerenciador = null; // qual cenário está expandido no momento (só 1 por vez, pra não poluir a tela)

export function montarGerenciadorCenario(corpo) {
    // ---- Criar novo cenário ----
    const secaoNovo = document.createElement("div");
    secaoNovo.className = "section-header";
    secaoNovo.innerText = "Criar cenário";
    corpo.appendChild(secaoNovo);

    const inputTitulo = document.createElement("input");
    inputTitulo.type = "text";
    inputTitulo.placeholder = "Título do cenário (ex: Beco atrás do Neon Rosa)";
    const btnCriar = document.createElement("button");
    btnCriar.className = "btn-lime"; btnCriar.type = "button"; btnCriar.innerText = "+ Criar cenário";
    btnCriar.addEventListener("click", async () => {
        if (!inputTitulo.value.trim()) { toast("Dê um título ao cenário.", "erro"); return; }
        const novoId = await criarCenario({ titulo: inputTitulo.value.trim() });
        inputTitulo.value = "";
        cenarioAbertoIdNoGerenciador = novoId; // já abre expandido pra popular participantes/itens
        toast("Cenário criado.");
        // O próprio listener de configurarCenarios() re-renderiza o
        // Gerenciador quando estado.cenariosCache mudar (push do Firebase).
    });
    corpo.append(inputTitulo, btnCriar);

    // ---- Lista de cenários ativos ----
    const secaoLista = document.createElement("div");
    secaoLista.className = "section-header";
    secaoLista.innerText = `Cenários ativos${estado.cenariosCache.length ? ` (${estado.cenariosCache.length})` : ""}`;
    secaoLista.style.marginTop = "14px";
    corpo.appendChild(secaoLista);

    if (!estado.cenariosCache.length) {
        const vazio = document.createElement("p");
        vazio.className = "hint";
        vazio.innerText = "Nenhum cenário ativo no momento.";
        corpo.appendChild(vazio);
        return;
    }

    estado.cenariosCache.forEach(cenario => {
        const card = document.createElement("div");
        card.className = "npc-card";
        card.style.flexDirection = "column";
        card.style.alignItems = "stretch";
        card.style.marginBottom = "10px";

        const topo = document.createElement("div");
        topo.style.display = "flex";
        topo.style.justifyContent = "space-between";
        topo.style.alignItems = "center";
        topo.style.cursor = "pointer";
        const participantesCount = Object.keys(cenario.participantes || {}).length;
        const itensCount = Object.keys(cenario.itens || {}).length;
        const veiculosCount = Object.keys(cenario.veiculos || {}).length;
        topo.innerHTML = `<span>🎬 <strong>${escapeHtml(cenario.titulo)}</strong> <span class="entity-sub">(${participantesCount} participante(s), ${itensCount} item(ns), ${veiculosCount} veículo(s))</span></span><span>${cenarioAbertoIdNoGerenciador === cenario.id ? "▲" : "▼"}</span>`;
        topo.addEventListener("click", () => {
            cenarioAbertoIdNoGerenciador = cenarioAbertoIdNoGerenciador === cenario.id ? null : cenario.id;
            el.cenarioMestreCorpo.innerHTML = "";
            montarGerenciadorCenario(el.cenarioMestreCorpo);
        });
        card.appendChild(topo);

        if (cenarioAbertoIdNoGerenciador === cenario.id) {
            const detalhe = document.createElement("div");
            detalhe.style.marginTop = "10px";
            detalhe.style.display = "flex";
            detalhe.style.flexDirection = "column";
            detalhe.style.gap = "10px";
            card.appendChild(detalhe);
            montarDetalheCenario(detalhe, cenario);
        }

        corpo.appendChild(card);
    });
}

// Conteúdo expandido de um cenário dentro do Gerenciador: renomear,
// participantes, itens, veículos e encerrar.
function montarDetalheCenario(detalhe, cenario) {
    const atualizar = () => {
        el.cenarioMestreCorpo.innerHTML = "";
        montarGerenciadorCenario(el.cenarioMestreCorpo);
    };

    if (cenario.descricao) {
        const pDescricao = document.createElement("p");
        pDescricao.className = "hint";
        pDescricao.innerText = cenario.descricao;
        detalhe.appendChild(pDescricao);
    }

    // ---- Renomear ----
    const linhaTitulo = document.createElement("div");
    linhaTitulo.style.display = "flex";
    linhaTitulo.style.gap = "6px";
    const inputRenomear = document.createElement("input");
    inputRenomear.type = "text";
    inputRenomear.value = cenario.titulo;
    const btnRenomear = document.createElement("button");
    btnRenomear.className = "btn-ghost"; btnRenomear.type = "button"; btnRenomear.innerText = "Renomear";
    btnRenomear.addEventListener("click", async () => {
        if (!inputRenomear.value.trim()) { toast("Título não pode ficar vazio.", "erro"); return; }
        await renomearCenario(cenario.id, inputRenomear.value.trim());
        toast("Cenário renomeado.");
    });
    linhaTitulo.append(inputRenomear, btnRenomear);
    detalhe.appendChild(linhaTitulo);

    // ---- Encerrar cenário (ver plano-cenario.txt, Fase 7): remove o nó
    // inteiro — itens e veículos não levados pelos jogadores se perdem
    // junto, de propósito (cenário passageiro). ----
    const btnEncerrar = document.createElement("button");
    btnEncerrar.className = "btn-red"; btnEncerrar.type = "button"; btnEncerrar.innerText = "Encerrar cenário";
    btnEncerrar.style.alignSelf = "flex-start";
    btnEncerrar.addEventListener("click", async () => {
        if (!confirm(`Encerrar "${cenario.titulo}"? Itens e veículos não levados pelos jogadores se perdem junto. Essa ação não pode ser desfeita.`)) return;
        cenarioAbertoIdNoGerenciador = null;
        await excluirCenario(cenario.id);
        toast("Cenário encerrado.");
    });
    detalhe.appendChild(btnEncerrar);

    // ---- Participantes ----
    const secaoParticipantes = document.createElement("div");
    secaoParticipantes.className = "section-header";
    secaoParticipantes.innerText = "Participantes";
    detalhe.appendChild(secaoParticipantes);

    const participantes = cenario.participantes || {};
    Object.entries(participantes).forEach(([pid, p]) => {
        const linha = document.createElement("div");
        linha.style.display = "flex";
        linha.style.justifyContent = "space-between";
        linha.style.alignItems = "center";
        linha.innerHTML = `<span>${p.tipo === "ficha" ? "🧑" : "👤"} ${escapeHtml(p.nome)} <span class="entity-sub">(${p.tipo === "ficha" ? "jogador" : "NPC"})</span></span>`;
        const btnRemover = document.createElement("button");
        btnRemover.className = "btn-red"; btnRemover.type = "button"; btnRemover.innerText = "Remover";
        btnRemover.addEventListener("click", async () => { await removerParticipanteCenario(cenario.id, pid); toast("Removido do cenário."); });
        linha.appendChild(btnRemover);
        detalhe.appendChild(linha);
    });

    const selectFichaAdd = criarSelectFichas(false);
    const btnAddFicha = document.createElement("button");
    btnAddFicha.className = "btn-lime"; btnAddFicha.type = "button"; btnAddFicha.innerText = "+ Add ficha";
    btnAddFicha.addEventListener("click", async () => {
        if (!selectFichaAdd.value) { toast("Escolha uma ficha.", "erro"); return; }
        const jaEsta = Object.values(participantes).some(p => p.tipo === "ficha" && p.refId === selectFichaAdd.value);
        if (jaEsta) { toast("Essa ficha já está no cenário.", "erro"); return; }
        await adicionarParticipanteCenario(cenario.id, { tipo: "ficha", refId: selectFichaAdd.value, nome: nomeDeFicha(selectFichaAdd.value) });
        toast("Ficha adicionada ao cenário.");
    });
    const linhaAddFicha = document.createElement("div");
    linhaAddFicha.style.display = "flex"; linhaAddFicha.style.gap = "6px";
    linhaAddFicha.append(selectFichaAdd, btnAddFicha);
    detalhe.appendChild(linhaAddFicha);

    const selectNpcAdd = document.createElement("select");
    selectNpcAdd.innerHTML = '<option value="">-- escolha um NPC --</option>';
    ouvirNpcs((npcs) => {
        const valorAtual = selectNpcAdd.value;
        selectNpcAdd.innerHTML = '<option value="">-- escolha um NPC --</option>';
        npcs.forEach(npc => {
            const opt = document.createElement("option");
            opt.value = npc.id; opt.innerText = npc.nome;
            selectNpcAdd.appendChild(opt);
        });
        selectNpcAdd.value = valorAtual;
    });
    const btnAddNpc = document.createElement("button");
    btnAddNpc.className = "btn-lime"; btnAddNpc.type = "button"; btnAddNpc.innerText = "+ Add NPC";
    btnAddNpc.addEventListener("click", async () => {
        if (!selectNpcAdd.value) { toast("Escolha um NPC.", "erro"); return; }
        const jaEsta = Object.values(participantes).some(p => p.tipo === "npc" && p.refId === selectNpcAdd.value);
        if (jaEsta) { toast("Esse NPC já está no cenário.", "erro"); return; }
        const nomeOpt = selectNpcAdd.options[selectNpcAdd.selectedIndex].innerText;
        await adicionarParticipanteCenario(cenario.id, { tipo: "npc", refId: selectNpcAdd.value, nome: nomeOpt });
        toast("NPC adicionado ao cenário.");
    });
    const linhaAddNpc = document.createElement("div");
    linhaAddNpc.style.display = "flex"; linhaAddNpc.style.gap = "6px";
    linhaAddNpc.append(selectNpcAdd, btnAddNpc);
    detalhe.appendChild(linhaAddNpc);

    // ---- Itens soltos ----
    const secaoItens = document.createElement("div");
    secaoItens.className = "section-header";
    secaoItens.innerText = "Itens no cenário";
    detalhe.appendChild(secaoItens);

    const itens = cenario.itens || {};
    Object.entries(itens).forEach(([itemId, it]) => {
        const linha = document.createElement("div");
        linha.style.display = "flex";
        linha.style.justifyContent = "space-between";
        linha.style.alignItems = "center";
        linha.innerHTML = `<span>📦 ${escapeHtml(it.nome || "(sem nome)")}${it.tag ? ` <span class="entity-sub">(${escapeHtml(rotuloTag(it.tag))}${it.peso ? ` · ${it.peso} kg` : ""})</span>` : ""}</span>`;
        const btnRemover = document.createElement("button");
        btnRemover.className = "btn-red"; btnRemover.type = "button"; btnRemover.innerText = "Remover";
        btnRemover.addEventListener("click", async () => { await removerItemCenario(cenario.id, itemId); toast("Item removido do cenário."); });
        linha.appendChild(btnRemover);
        detalhe.appendChild(linha);
    });

    // Puxar do Banco Global: clona um item já cadastrado na Biblioteca
    // de Itens (com peso/tag/perícia/tudo) direto pro cenário — assim,
    // quando o jogador "Pegar" depois, o item chega completo no
    // inventário em vez de só um nome solto. Campos que só fazem
    // sentido dentro de uma ficha (categoria levando/casa) ou do molde
    // do Banco (categoriaBanco, origemFichaId) não vêm junto.
    const selectPuxarBanco = document.createElement("select");
    const optPuxarVazia = document.createElement("option");
    optPuxarVazia.value = ""; optPuxarVazia.innerText = "Puxar do Banco Global...";
    selectPuxarBanco.appendChild(optPuxarVazia);
    estado.itensGlobaisCache.slice().sort((a, b) => (a.nome || "").localeCompare(b.nome || "")).forEach(it => {
        const opt = document.createElement("option");
        opt.value = it.id;
        opt.innerText = it.nome;
        selectPuxarBanco.appendChild(opt);
    });
    const btnPuxarBanco = document.createElement("button");
    btnPuxarBanco.className = "btn-blue"; btnPuxarBanco.type = "button"; btnPuxarBanco.innerText = "+ Puxar";
    btnPuxarBanco.addEventListener("click", async () => {
        const idEscolhido = selectPuxarBanco.value;
        if (!idEscolhido) { toast("Escolha um item do Banco Global.", "erro"); return; }
        const itemBanco = estado.itensGlobaisCache.find(it => it.id === idEscolhido);
        if (!itemBanco) { toast("Item não encontrado no Banco Global.", "erro"); return; }
        const { id: _id, categoriaBanco: _categoriaBanco, origemFichaId: _origemFichaId, ...itemLimpo } = itemBanco;
        await adicionarItemCenario(cenario.id, itemLimpo);
        selectPuxarBanco.value = "";
        toast(`"${itemBanco.nome}" adicionado ao cenário.`);
    });
    const linhaPuxarBanco = document.createElement("div");
    linhaPuxarBanco.style.display = "flex"; linhaPuxarBanco.style.gap = "6px"; linhaPuxarBanco.style.flexWrap = "wrap";
    linhaPuxarBanco.append(selectPuxarBanco, btnPuxarBanco);
    detalhe.appendChild(linhaPuxarBanco);

    // Criar item novo, com stats completos (tag, peso, perícia etc.) —
    // reaproveita o mesmo modal de item do Banco Global (ver
    // abrirModalNovoItemParaCenario/salvarItemBancoDoModal), mas em vez
    // de salvar na Biblioteca, grava direto no cenário. Não fica
    // guardado no Banco Global depois — se quiser reaproveitar em
    // outra mesa/cena, crie pela Biblioteca de Itens e puxe de lá.
    const btnCriarCompleto = document.createElement("button");
    btnCriarCompleto.className = "btn-lime"; btnCriarCompleto.type = "button"; btnCriarCompleto.innerText = "+ Criar item completo";
    btnCriarCompleto.addEventListener("click", () => abrirModalNovoItemParaCenario(cenario.id));
    detalhe.appendChild(btnCriarCompleto);

    // Item narrativo rápido (só nome + observação, sem stats) — mantido
    // pra loot puramente descritivo que o Mestre não quer detalhar
    // mecanicamente (ex: "Fotos comprometedoras", "Bilhete rasgado").
    const inputNomeItem = document.createElement("input");
    inputNomeItem.type = "text";
    inputNomeItem.placeholder = "Item narrativo rápido, sem stats (ex: Bilhete rasgado)";
    const inputObsItem = document.createElement("input");
    inputObsItem.type = "text";
    inputObsItem.placeholder = "Observação (opcional)";
    const btnAddItem = document.createElement("button");
    btnAddItem.className = "btn-ghost"; btnAddItem.type = "button"; btnAddItem.innerText = "+ Add narrativo";
    btnAddItem.addEventListener("click", async () => {
        if (!inputNomeItem.value.trim()) { toast("Dê um nome ao item.", "erro"); return; }
        await adicionarItemCenario(cenario.id, { nome: inputNomeItem.value.trim(), observacao: inputObsItem.value.trim() || "" });
        inputNomeItem.value = ""; inputObsItem.value = "";
        toast("Item adicionado ao cenário.");
    });
    const linhaAddItem = document.createElement("div");
    linhaAddItem.style.display = "flex"; linhaAddItem.style.gap = "6px"; linhaAddItem.style.flexWrap = "wrap";
    linhaAddItem.append(inputNomeItem, inputObsItem, btnAddItem);
    detalhe.appendChild(linhaAddItem);

    // ---- Explosivos armados (ver plano-explosivos-cenario.txt, Fase 3)
    // — só o Mestre chega aqui. "Detonar" gera uma pendência "está no
    // raio?" por participante do cenário (jogadores E NPCs); o explosivo
    // continua listado depois (status "detonado"), pra não sumir do
    // radar de ninguém no meio da resolução das pendências — remoção
    // definitiva é sempre manual (decisão 6). Não tem formulário de "+
    // Add explosivo" aqui: só chega neste nó pelo "Armar" do jogador
    // (ficha.js, Fase 2). ----
    const secaoExplosivos = document.createElement("div");
    secaoExplosivos.className = "section-header";
    secaoExplosivos.innerText = "Explosivos armados";
    detalhe.appendChild(secaoExplosivos);

    const explosivos = cenario.explosivos || {};
    if (!Object.keys(explosivos).length) {
        const vazio = document.createElement("p");
        vazio.className = "hint";
        vazio.innerText = "Nenhum explosivo armado neste cenário.";
        detalhe.appendChild(vazio);
    }
    Object.entries(explosivos).forEach(([explosivoId, exp]) => {
        const linha = document.createElement("div");
        linha.style.display = "flex";
        linha.style.justifyContent = "space-between";
        linha.style.alignItems = "center";
        linha.innerHTML = `<span>💣 ${escapeHtml(exp.nome || "(sem nome)")} — dano ${exp.dano}, raio ${exp.raio}m
            ${exp.status === "detonado" ? " · <strong>já detonado</strong>" : ""}
            <span class="entity-sub">armado por ${escapeHtml(exp.armadoPorNome || "?")}${exp.moduloDetonacaoNome ? ` · ${escapeHtml(exp.moduloDetonacaoNome)}` : ""}</span></span>`;
        const botoes = document.createElement("span");
        botoes.style.display = "flex"; botoes.style.gap = "6px";
        if (exp.status !== "detonado") {
            const btnDetonar = document.createElement("button");
            btnDetonar.className = "btn-red"; btnDetonar.type = "button"; btnDetonar.innerText = "💥 Detonar";
            btnDetonar.addEventListener("click", async () => {
                if (!confirm(`Detonar "${exp.nome}"? Isso cria uma pendência "está no raio?" pra cada participante do cenário — a aplicação do dano fica pro painel de Ações Pendentes.`)) return;
                try {
                    await detonarExplosivoCenario(cenario.id, explosivoId);
                    toast("Pendências de raio de efeito criadas — resolva na fila de Ações Pendentes.");
                } catch (err) {
                    console.error(err);
                    toast(err && err.message ? err.message : "Falha ao detonar.", "erro");
                }
            });
            botoes.appendChild(btnDetonar);
        }
        const btnRemover = document.createElement("button");
        btnRemover.className = "btn-ghost"; btnRemover.type = "button"; btnRemover.innerText = "Remover";
        btnRemover.addEventListener("click", async () => { await removerExplosivoCenario(cenario.id, explosivoId); toast("Explosivo removido do cenário."); });
        botoes.appendChild(btnRemover);
        linha.appendChild(botoes);
        detalhe.appendChild(linha);
    });

    // ---- Químicos liberados (ver plano-quimicos-cenario.txt) — cópia da
    // seção "Explosivos armados" acima, trocando ícone 💣→💨 e
    // "Detonar"→"Liberar". Só o Mestre chega aqui. "Liberar" gera uma
    // pendência "estava na área?" por participante do cenário (jogadores
    // E NPCs); o químico continua listado depois (status "resolvido"),
    // pra não sumir do radar no meio da resolução das pendências —
    // remoção definitiva é sempre manual (mesma decisão de explosivos).
    // Não tem formulário de "+ Add químico" aqui: só chega neste nó pelo
    // "Usar" do jogador (ficha.js, abrirModalUsarQuimicoArea). ----
    const secaoQuimicos = document.createElement("div");
    secaoQuimicos.className = "section-header";
    secaoQuimicos.innerText = "Químicos liberados";
    detalhe.appendChild(secaoQuimicos);

    const quimicos = cenario.quimicos || {};
    if (!Object.keys(quimicos).length) {
        const vazio = document.createElement("p");
        vazio.className = "hint";
        vazio.innerText = "Nenhum químico usado neste cenário.";
        detalhe.appendChild(vazio);
    }
    Object.entries(quimicos).forEach(([quimicoId, q]) => {
        const linha = document.createElement("div");
        linha.style.display = "flex";
        linha.style.justifyContent = "space-between";
        linha.style.alignItems = "center";
        linha.innerHTML = `<span>💨 ${escapeHtml(q.nome || "(sem nome)")}${q.tipoEfeito ? ` — ${escapeHtml(q.tipoEfeito)}` : ""}${q.raio ? `, raio ${q.raio}m` : ""}
            ${q.status === "resolvido" ? " · <strong>já resolvido</strong>" : ""}
            <span class="entity-sub">usado por ${escapeHtml(q.usadoPorNome || "?")}</span></span>`;
        const botoes = document.createElement("span");
        botoes.style.display = "flex"; botoes.style.gap = "6px";
        if (q.status !== "resolvido") {
            const btnLiberar = document.createElement("button");
            btnLiberar.className = "btn-red"; btnLiberar.type = "button"; btnLiberar.innerText = "💨 Liberar";
            btnLiberar.addEventListener("click", async () => {
                if (!confirm(`Liberar "${q.nome}"? Isso cria uma pendência "estava na área?" pra cada participante do cenário — a aplicação do efeito fica pro painel de Ações Pendentes.`)) return;
                try {
                    await liberarQuimicoCenario(cenario.id, quimicoId);
                    toast("Pendências de área criadas — resolva na fila de Ações Pendentes.");
                } catch (err) {
                    console.error(err);
                    toast(err && err.message ? err.message : "Falha ao liberar.", "erro");
                }
            });
            botoes.appendChild(btnLiberar);
        }
        const btnRemoverQuimico = document.createElement("button");
        btnRemoverQuimico.className = "btn-ghost"; btnRemoverQuimico.type = "button"; btnRemoverQuimico.innerText = "Remover";
        btnRemoverQuimico.addEventListener("click", async () => { await removerQuimicoCenario(cenario.id, quimicoId); toast("Químico removido do cenário."); });
        botoes.appendChild(btnRemoverQuimico);
        linha.appendChild(botoes);
        detalhe.appendChild(linha);
    });

    // ---- Dinheiro solto no cenário (jogador pega um valor específico,
    // até o limite do saldo — ver btn-cenario-pegar-dinheiro em
    // renderizarCenarios e "pegar_dinheiro_cenario" em mestre.js) ----
    const secaoDinheiro = document.createElement("div");
    secaoDinheiro.className = "section-header";
    secaoDinheiro.innerText = "Dinheiro no cenário";
    detalhe.appendChild(secaoDinheiro);

    const dinheiros = cenario.dinheiro || {};
    Object.entries(dinheiros).forEach(([dinheiroId, d]) => {
        const linha = document.createElement("div");
        linha.style.display = "flex";
        linha.style.justifyContent = "space-between";
        linha.style.alignItems = "center";
        linha.innerHTML = `<span>💰 ${escapeHtml(d.nome || "Grana")} <span class="entity-sub">(saldo: ${Number(d.valor) || 0})</span></span>`;
        const btnRemover = document.createElement("button");
        btnRemover.className = "btn-red"; btnRemover.type = "button"; btnRemover.innerText = "Remover";
        btnRemover.addEventListener("click", async () => { await removerDinheiroCenario(cenario.id, dinheiroId); toast("Dinheiro removido do cenário."); });
        linha.appendChild(btnRemover);
        detalhe.appendChild(linha);
    });

    const inputNomeDinheiro = document.createElement("input");
    inputNomeDinheiro.type = "text";
    inputNomeDinheiro.placeholder = "Nome do saldo (ex: Grana do cofre)";
    const inputValorDinheiro = document.createElement("input");
    inputValorDinheiro.type = "number";
    inputValorDinheiro.min = "1";
    inputValorDinheiro.placeholder = "Valor";
    const btnAddDinheiro = document.createElement("button");
    btnAddDinheiro.className = "btn-lime"; btnAddDinheiro.type = "button"; btnAddDinheiro.innerText = "+ Add dinheiro";
    btnAddDinheiro.addEventListener("click", async () => {
        if (!inputNomeDinheiro.value.trim()) { toast("Dê um nome ao saldo.", "erro"); return; }
        const valor = Math.floor(Number(inputValorDinheiro.value));
        if (!inputValorDinheiro.value || isNaN(valor) || valor <= 0) { toast("Digite um valor válido.", "erro"); return; }
        await adicionarDinheiroCenario(cenario.id, { nome: inputNomeDinheiro.value.trim(), valor });
        inputNomeDinheiro.value = ""; inputValorDinheiro.value = "";
        toast("Dinheiro adicionado ao cenário.");
    });
    const linhaAddDinheiro = document.createElement("div");
    linhaAddDinheiro.style.display = "flex"; linhaAddDinheiro.style.gap = "6px"; linhaAddDinheiro.style.flexWrap = "wrap";
    linhaAddDinheiro.append(inputNomeDinheiro, inputValorDinheiro, btnAddDinheiro);
    detalhe.appendChild(linhaAddDinheiro);

    // ---- Veículos (sempre trancado + semChave — ver adicionarVeiculoCenario) ----
    const secaoVeiculos = document.createElement("div");
    secaoVeiculos.className = "section-header";
    secaoVeiculos.innerText = "Veículos no cenário";
    detalhe.appendChild(secaoVeiculos);

    const veiculos = cenario.veiculos || {};
    Object.entries(veiculos).forEach(([veiculoId, entry]) => {
        const linha = document.createElement("div");
        linha.style.display = "flex";
        linha.style.justifyContent = "space-between";
        linha.style.alignItems = "center";

        // Ponteiro pra veículo de JOGADOR (Fase 6 do plano — ver
        // plano-veiculos-fase2.txt, seção "FASE 6"): a fonte de verdade
        // é fichas/{fichaId}/veiculos/{veiculoId} (estado.todasAsFichasCache),
        // não os campos da entry. Trancar/destrancar aqui precisa
        // escrever no veículo de verdade (definirTrancaVeiculoJogador),
        // não em editarVeiculoCenario (que escreveria numa entry que não
        // tem esses campos de verdade). "Remover" aqui só tira o
        // ponteiro do cenário (removerVeiculoDoCenario) — o veículo
        // continua existindo, só "guardado" de volta na ficha do dono.
        if (entry.origem === "jogador") {
            const fichaDona = estado.todasAsFichasCache[entry.fichaId];
            const vReal = fichaDona && fichaDona.veiculos && fichaDona.veiculos[entry.veiculoId];
            const nomeDono = (fichaDona && fichaDona.config && fichaDona.config.nomeExibicao) || entry.fichaId;

            if (!vReal) {
                // Dono apagou o veículo com o ponteiro ainda no cenário —
                // só sobra tirar o ponteiro morto.
                linha.innerHTML = `<span>🚗 <span class="hint">Veículo de ${escapeHtml(nomeDono)} — removido pelo dono.</span></span>`;
                const btnRemoverPointer = document.createElement("button");
                btnRemoverPointer.className = "btn-red"; btnRemoverPointer.type = "button"; btnRemoverPointer.innerText = "Remover ponteiro";
                btnRemoverPointer.addEventListener("click", async () => { await removerVeiculoCenario(cenario.id, veiculoId); toast("Ponteiro removido do cenário."); });
                linha.appendChild(btnRemoverPointer);
                detalhe.appendChild(linha);
                return;
            }

            linha.innerHTML = `<span>🚗 ${escapeHtml(vReal.nome || "(sem nome)")} <span class="entity-sub">(${rotuloTipoVeiculo(vReal.tipo)}, ${vReal.trancado ? "🔒 Trancado" : "🔓 Destrancado"} · de ${escapeHtml(nomeDono)}${!vReal.trancado && vReal.ultimoADestrancar ? ` · último a destrancar: ${escapeHtml(vReal.ultimoADestrancar)}` : ""})</span></span>`;

            const botoes = document.createElement("span");
            botoes.style.display = "flex"; botoes.style.gap = "6px"; botoes.style.alignItems = "center";

            // "Quem destrancou por último" (item 4 do plano): só faz
            // sentido perguntar quando o clique vai DESTRANCAR (a
            // resolução de um Arrombar bem-sucedido = roubo) — trancar
            // de novo não muda esse registro.
            let inputDestravadoPor = null;
            if (vReal.trancado) {
                inputDestravadoPor = document.createElement("input");
                inputDestravadoPor.type = "text";
                inputDestravadoPor.placeholder = "quem destrancou?";
                inputDestravadoPor.style.width = "130px";
                botoes.appendChild(inputDestravadoPor);
            }

            const btnAlternar = document.createElement("button");
            btnAlternar.className = "btn-ghost"; btnAlternar.type = "button";
            btnAlternar.innerText = vReal.trancado ? "Destrancar (sucesso no Arrombar / roubo)" : "Trancar de novo";
            btnAlternar.addEventListener("click", async () => {
                const nomeDestravador = inputDestravadoPor ? inputDestravadoPor.value.trim() : "";
                await definirTrancaVeiculoJogador(entry.fichaId, entry.veiculoId, !vReal.trancado, vReal.trancado ? nomeDestravador : undefined);
                toast(vReal.trancado ? "Veículo destrancado — posse mudou de mãos." : "Veículo trancado de novo.");
            });

            const btnRemoverDoCenario = document.createElement("button");
            btnRemoverDoCenario.className = "btn-red"; btnRemoverDoCenario.type = "button"; btnRemoverDoCenario.innerText = "Remover do cenário";
            btnRemoverDoCenario.addEventListener("click", async () => {
                await removerVeiculoDoCenario(cenario.id, veiculoId, entry.fichaId, entry.veiculoId);
                toast("Veículo removido do cenário (continua guardado na ficha do dono).");
            });

            botoes.append(btnAlternar, btnRemoverDoCenario);
            linha.appendChild(botoes);
            detalhe.appendChild(linha);
            return;
        }

        // Formato antigo (veículo criado direto pelo Mestre no cenário,
        // sem dono) — comportamento inalterado.
        linha.innerHTML = `<span>🚗 ${escapeHtml(entry.nome || "(sem nome)")} <span class="entity-sub">(${rotuloTipoVeiculo(entry.tipo)}, ${entry.trancado ? "🔒 Trancado" : "🔓 Destrancado"})</span></span>`;
        const botoes = document.createElement("span");
        botoes.style.display = "flex"; botoes.style.gap = "6px";
        const btnAlternar = document.createElement("button");
        btnAlternar.className = "btn-ghost"; btnAlternar.type = "button";
        btnAlternar.innerText = entry.trancado ? "Destrancar (sucesso no Arrombar)" : "Trancar de novo";
        btnAlternar.addEventListener("click", async () => { await editarVeiculoCenario(cenario.id, veiculoId, { trancado: !entry.trancado }); toast(entry.trancado ? "Veículo destrancado." : "Veículo trancado."); });
        const btnRemover = document.createElement("button");
        btnRemover.className = "btn-red"; btnRemover.type = "button"; btnRemover.innerText = "Remover";
        btnRemover.addEventListener("click", async () => { await removerVeiculoCenario(cenario.id, veiculoId); toast("Veículo removido do cenário."); });
        botoes.append(btnAlternar, btnRemover);
        linha.appendChild(botoes);
        detalhe.appendChild(linha);
    });

    const btnMostrarFormVeiculo = document.createElement("button");
    btnMostrarFormVeiculo.className = "btn-ghost"; btnMostrarFormVeiculo.type = "button"; btnMostrarFormVeiculo.innerText = "+ Add veículo";
    const areaFormVeiculo = document.createElement("div");
    areaFormVeiculo.style.display = "none";
    areaFormVeiculo.style.marginTop = "6px";
    areaFormVeiculo.style.display = "none";
    detalhe.append(btnMostrarFormVeiculo, areaFormVeiculo);

    btnMostrarFormVeiculo.addEventListener("click", () => {
        areaFormVeiculo.style.display = areaFormVeiculo.style.display === "none" ? "block" : "none";
        if (areaFormVeiculo.style.display === "block" && !areaFormVeiculo.hasChildNodes()) {
            montarFormularioVeiculoCenario(areaFormVeiculo, cenario.id);
        }
    });

    // ---- Corrida/Perseguição (Fase 7a do plano — ver
    // plano-veiculos-fase2.txt, seção "FASE 7") ----
    montarSecaoPerseguicaoCenario(detalhe, cenario, veiculos);
}
