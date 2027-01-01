// CHUVA DE NEON — janela-criar-receita (recortado do antigo abas/receitas.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { el, toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { escapeHtml } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { concederReceitaConhecida } from "../ficha/permissoes-receitas.js?v=20270101-concentracao1";
import { categoriasDistintas } from "../base/componentes-lista.js?v=20270101-concentracao1";
import { abrirModalNovo } from "../inventario/janela-base.js?v=20270101-concentracao1";
import { resolverTesteAprenderReceita } from "../pericias/rolagem-testes.js?v=20270101-concentracao1";
import { PERICIAS_CRIACAO_ITEM, qualidadesDoMaterial, MATERIAIS_CRIACAO, atendeRequisitoCriarReceita, rotuloTag } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { salvarReceitaNoBanco, atualizarReceitaBanco } from "../dados/receitas-globais.js?v=20270101-concentracao1";


// Modal própria (fora do sistema genérico modal-item, que já é
// complexo demais pra emprestar campos de receita sem confundir tudo)
// pra cadastrar uma nova receita no Banco Global — usável tanto pelo
// jogador (de dentro da ficha) quanto pelo Mestre (de dentro de
// qualquer ficha ou da "Biblioteca de Receitas" no Painel do Mestre,
// ver montarPainelBibliotecaReceitas). "O item a ser criado" é
// representado pelo nome + (opcional) vínculo com um item já existente
// no Banco Global de Itens, via autocompletar — se não achar nada,
// segue como texto livre mesmo (a receita não depende de o item já
// estar cadastrado lá).
// opcoesSlot (opcional): { periciaVinculada, nivel, origem } — quando a
// modal é aberta a partir de um slot vazio na aba Receitas (nenhuma
// receita daquele nível cadastrada ainda no Banco Global), pra já
// pré-preencher e travar perícia/nível, e, ao salvar, conceder
// automaticamente essa receita recém-criada ao personagem que estava
// com o slot aberto (ver concederReceitaConhecida).
// Perícias de criação cujo resultado PRECISA sair funcional (a receita
// tem que estar vinculada a um item de verdade do Banco Global de
// Itens) — senão o item nasce só decorativo (tag null, sem dano,
// bônus, efeito, cura, trava aberta, nada), o que trava o jogador na
// hora de tentar usar. Fora dessa lista (Mecânica Automotiva,
// Biomecânica) o item básico sem vínculo ainda é uma opção legítima
// hoje, então o vínculo continua opcional — mas se algum dia isso virar
// problema também, é só adicionar aqui.
const PERICIAS_QUE_EXIGEM_ITEM_VINCULADO = ["Armeiro", "Explosivos", "Eletrônica", "Ofícios Utilitários", "Química"];

export function abrirModalCriarReceita(receitaExistente, opcoesSlot, valoresIniciais, contextoEngenharia) {
    let modal = document.getElementById("modal-criar-receita");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "modal-criar-receita";
        modal.className = "panel combate-painel-jogador";
        document.body.appendChild(modal);
    }
    // valoresIniciais tem prioridade — é o rascunho recém-vindo do
    // fluxo "+ Criar item no Banco Global" (ver retomarReceitaAoFecharModal
    // dentro de fecharModal), com tudo que já tinha sido digitado antes
    // de ir criar o item, mais o itemGlobalId recém-vinculado.
    const r = { ...(receitaExistente || {}), ...(valoresIniciais || {}) };
    modal.innerHTML = `
        <div class="combate-painel-topo">
            <span class="eyebrow">${receitaExistente ? "Editar receita" : "Nova receita"} — Banco Global</span>
            <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
        </div>
        <div class="modal-field">
            <label for="receita-nome">Nome do item a ser criado</label>
            <input type="text" id="receita-nome" value="${escapeHtml(r.nome || "")}" autocomplete="off">
            <div id="receita-item-opcoes" class="searchable-options" style="display:none;"></div>
            <span class="hint-inline" id="receita-item-vinculo-hint"></span>
            <button type="button" class="btn-ghost" id="btn-receita-criar-item" style="margin-top:6px;">+ Criar item no Banco Global</button>
        </div>
        <div class="modal-field">
            <label for="receita-pericia">Perícia de criação vinculada</label>
            <select id="receita-pericia"></select>
        </div>
        <div class="modal-field">
            <label for="receita-nivel">Nível do item (nível mínimo da perícia pra criar)</label>
            <select id="receita-nivel"></select>
            <p class="hint" id="receita-hint-requisito-engenharia"></p>
        </div>
        <div class="modal-field">
            <label for="receita-dificuldade">Dificuldade (opcional)</label>
            <input type="number" id="receita-dificuldade" min="0" step="1" value="${r.dificuldade ?? ""}">
        </div>
        <div class="modal-field">
            <label for="receita-dificuldade-armar">Dificuldade de armar (opcional — manual: só Explosivos tem teste separado de criar e armar, pg. 81)</label>
            <input type="number" id="receita-dificuldade-armar" min="0" step="1" value="${r.dificuldadeArmar ?? ""}">
        </div>
        <div class="modal-field">
            <label for="receita-tempo">Tempo de criação (opcional)</label>
            <input type="text" id="receita-tempo" placeholder="ex.: 2 horas, 1 dia..." value="${escapeHtml(r.tempoCriacao || "")}">
        </div>
        <div class="modal-field">
            <label>Materiais necessários (ingredientes)</label>
            <span class="hint-inline">Só materiais válidos do Manual — escolha o tipo e a quantidade.</span>
            <div id="receita-ingredientes-lista"></div>
            <button type="button" class="btn-ghost" id="btn-add-ingrediente" style="margin-top:6px;">+ Adicionar material</button>
        </div>
        <div class="modal-field">
            <label for="receita-custo">Custo em CN$ (opcional)</label>
            <input type="number" id="receita-custo" min="0" step="1" value="${r.custo ?? ""}">
        </div>
        <div class="modal-field">
            <label for="receita-categoria">Categoria (opcional)</label>
            <input type="text" id="receita-categoria" list="receita-categoria-datalist" placeholder="Ex.: Armas improvisadas, Químicos..." value="${escapeHtml(r.categoria || "")}">
            <datalist id="receita-categoria-datalist"></datalist>
            <p class="hint">Usada pra filtrar a Biblioteca de Receitas depois.</p>
        </div>
        <div class="modal-field">
            <label for="receita-descricao">Descrição / efeito (opcional)</label>
            <textarea id="receita-descricao" rows="3">${escapeHtml(r.descricao || "")}</textarea>
        </div>
        <div class="modal-btns">
            <button type="button" class="btn-lime" id="btn-confirmar-receita">${receitaExistente ? "Salvar alterações" : "Criar receita"}</button>
        </div>
    `;

    const selectPericia = modal.querySelector("#receita-pericia");
    PERICIAS_CRIACAO_ITEM.forEach(nome => {
        const opt = document.createElement("option");
        opt.value = nome;
        opt.innerText = nome;
        selectPericia.appendChild(opt);
    });
    selectPericia.value = opcoesSlot?.periciaVinculada
        ? opcoesSlot.periciaVinculada
        : (PERICIAS_CRIACAO_ITEM.includes(r.periciaVinculada) ? r.periciaVinculada : PERICIAS_CRIACAO_ITEM[0]);
    selectPericia.disabled = !!opcoesSlot?.periciaVinculada;

    // Nível do item = nível mínimo que a perícia de criação precisa ter
    // pra essa receita poder ser usada (perícia vai de 0 a 5, mas nível
    // 0 não cria nada — por isso a receita começa em 1). É esse campo
    // que permite a aba "Receitas" da ficha organizar/filtrar as
    // receitas de cada perícia por nível (ver renderizarReceitas).
    const selectNivel = modal.querySelector("#receita-nivel");
    for (let n = 1; n <= 5; n++) {
        const opt = document.createElement("option");
        opt.value = String(n);
        opt.innerText = `Nível ${n}`;
        selectNivel.appendChild(opt);
    }
    selectNivel.value = String(opcoesSlot?.nivel || (r.nivel && r.nivel >= 1 && r.nivel <= 5 ? r.nivel : 1));
    selectNivel.disabled = !!opcoesSlot?.nivel;

    // Sugestão (datalist) de categoria já usada noutras receitas —
    // mesmo padrão do modal de item/NPC (plano-busca-categorias.txt,
    // Fase A).
    const datalistCategoriaReceita = modal.querySelector("#receita-categoria-datalist");
    categoriasDistintas(estado.receitasGlobaisCache).forEach(cat => {
        const opt = document.createElement("option");
        opt.value = cat;
        datalistCategoriaReceita.appendChild(opt);
    });

    // Autocompletar pelo nome, contra o Banco Global de Itens já
    // carregado (estado.itensGlobaisCache) — mesmo padrão usado no modal de
    // item (configurarAutocompleteItemBanco), simplificado pra só
    // guardar o vínculo (itemGlobalId), sem preencher outros campos.
    let itemGlobalIdVinculado = r.itemGlobalId || null;
    const inputNome = modal.querySelector("#receita-nome");
    const opcoesDiv = modal.querySelector("#receita-item-opcoes");
    const vinculoHint = modal.querySelector("#receita-item-vinculo-hint");

    // Deixa claro, ANTES de tentar salvar, quando a receita vai gerar
    // um item sem função nenhuma (sem vínculo, numa perícia que precisa
    // de dano/efeito real — ver PERICIAS_QUE_EXIGEM_ITEM_VINCULADO).
    function atualizarAvisoVinculo() {
        const exige = PERICIAS_QUE_EXIGEM_ITEM_VINCULADO.includes(selectPericia.value);
        if (itemGlobalIdVinculado) {
            vinculoHint.innerText = "✅ Vinculada a um item do Banco Global de Itens — o item criado sai pronto pra usar (com dano/efeito reais).";
            vinculoHint.classList.remove("hint-alerta");
        } else if (exige) {
            vinculoHint.innerText = `⚠️ ${selectPericia.value} precisa de um item vinculado — sem isso, o item criado sai só decorativo (sem tag, sem bônus, sem efeito nenhum — não funciona de verdade). Digite o nome pra buscar um item já cadastrado no Banco Global; se ele ainda não existir, cadastre-o primeiro (ex.: pelo botão "+ Adicionar item" com a opção "Salvar no Banco Global" marcada) e volte aqui pra vincular.`;
            vinculoHint.classList.add("hint-alerta");
        } else {
            vinculoHint.innerText = "Digite pra buscar um item já cadastrado no Banco Global de Itens (opcional).";
            vinculoHint.classList.remove("hint-alerta");
        }
    }

    inputNome.addEventListener("input", () => {
        itemGlobalIdVinculado = null;
        atualizarAvisoVinculo();
        const texto = inputNome.value.trim().toLowerCase();
        if (!texto) { opcoesDiv.style.display = "none"; return; }
        const encontrados = estado.itensGlobaisCache.filter(it => (it.nome || "").toLowerCase().includes(texto)).slice(0, 8);
        if (!encontrados.length) { opcoesDiv.style.display = "none"; return; }
        opcoesDiv.innerHTML = "";
        encontrados.forEach(it => {
            const div = document.createElement("div");
            div.className = "opcao";
            div.innerText = `${it.nome} — ${rotuloTag(it.tag)}`;
            div.addEventListener("click", () => {
                inputNome.value = it.nome;
                itemGlobalIdVinculado = it.id;
                atualizarAvisoVinculo();
                opcoesDiv.style.display = "none";
            });
            opcoesDiv.appendChild(div);
        });
        opcoesDiv.style.display = "block";
    });
    selectPericia.addEventListener("change", atualizarAvisoVinculo);
    atualizarAvisoVinculo();

    // Aviso ao vivo do requisito de Engenharia (ver atendeRequisitoCriarReceita,
    // dados-manual.js) — só faz sentido pra receita NOVA com uma ficha
    // de personagem de verdade no contexto (mesmas condições checadas
    // de novo, pra valer, no clique de "Criar receita" mais abaixo).
    const hintRequisito = modal.querySelector("#receita-hint-requisito-engenharia");
    function atualizarAvisoRequisitoEngenharia() {
        if (!hintRequisito) return;
        if (receitaExistente || !estado.fichaAtual || estado.isMestre || opcoesSlot?.origem === "livre") { hintRequisito.innerText = ""; return; }
        const requisito = atendeRequisitoCriarReceita(estado.fichaAtual.pericias, Number(selectNivel.value) || 1, selectPericia.value);
        hintRequisito.innerText = requisito.ok ? "" : `⚠️ ${requisito.motivo}`;
        hintRequisito.classList.toggle("hint-alerta", !requisito.ok);
    }
    selectNivel.addEventListener("change", atualizarAvisoRequisitoEngenharia);
    selectPericia.addEventListener("change", atualizarAvisoRequisitoEngenharia);
    atualizarAvisoRequisitoEngenharia();

    // Ingredientes: cada linha é { material, quantidade }, com o material
    // restrito à lista fechada MATERIAIS_CRIACAO (seção "Materiais" do
    // Manual) — nada de texto livre, pra manter a receita sempre
    // referenciando um tipo de material que existe de verdade no jogo.
    const listaIngredientes = modal.querySelector("#receita-ingredientes-lista");
    const nomesMateriais = MATERIAIS_CRIACAO.map(m => m.nome);
    function adicionarLinhaIngrediente(materialSelecionado, qualidadeSelecionada, quantidade) {
        const linha = document.createElement("div");
        linha.className = "receita-ingrediente-linha";
        const selectMaterial = document.createElement("select");
        nomesMateriais.forEach(nome => {
            const opt = document.createElement("option");
            opt.value = nome;
            opt.innerText = nome;
            selectMaterial.appendChild(opt);
        });
        selectMaterial.value = nomesMateriais.includes(materialSelecionado) ? materialSelecionado : nomesMateriais[0];

        // Qualidade só aparece pros materiais que realmente têm essa
        // variação no manual (a maioria — Material bélico e Materiais
        // especiais não têm tiers de qualidade, então ficam sem esse
        // select), e usa os nomes exatos daquele material (a maioria é
        // Baixa/Média/Boa, mas alguns variam — ver qualidadesDoMaterial).
        const selectQualidade = document.createElement("select");
        function atualizarOpcoesQualidade() {
            selectQualidade.innerHTML = "";
            const qualidades = qualidadesDoMaterial(selectMaterial.value);
            if (qualidades) {
                qualidades.forEach(q => {
                    const opt = document.createElement("option");
                    opt.value = q;
                    opt.innerText = q;
                    selectQualidade.appendChild(opt);
                });
                selectQualidade.value = qualidades.includes(qualidadeSelecionada) ? qualidadeSelecionada : qualidades[0];
                selectQualidade.style.display = "";
            } else {
                selectQualidade.style.display = "none";
            }
        }
        atualizarOpcoesQualidade();
        selectMaterial.addEventListener("change", atualizarOpcoesQualidade);

        const inputQtd = document.createElement("input");
        inputQtd.type = "number";
        inputQtd.min = "1";
        inputQtd.step = "1";
        inputQtd.value = quantidade || 1;
        const btnRemover = document.createElement("button");
        btnRemover.type = "button";
        btnRemover.className = "btn-red";
        btnRemover.innerText = "×";
        btnRemover.title = "Remover este material";
        btnRemover.addEventListener("click", () => linha.remove());
        linha.append(selectMaterial, selectQualidade, inputQtd, btnRemover);
        listaIngredientes.appendChild(linha);
    }
    if (Array.isArray(r.ingredientes) && r.ingredientes.length) {
        r.ingredientes.forEach(ing => adicionarLinhaIngrediente(ing.material, ing.qualidade, ing.quantidade));
    } else {
        adicionarLinhaIngrediente();
    }
    modal.querySelector("#btn-add-ingrediente").addEventListener("click", () => adicionarLinhaIngrediente());

    // "+ Criar item no Banco Global" — pra quando o item de verdade
    // ainda não existe no Banco (ver aviso de PERICIAS_QUE_EXIGEM_ITEM_
    // VINCULADO acima): sai pro modal de item de verdade (Biblioteca de
    // Itens, se Mestre; item de ficha com "Salvar no Banco Global" já
    // marcado, se jogador — só o Mestre mexe direto na Biblioteca) já
    // com o nome preenchido, e guarda tudo que já tinha sido digitado
    // aqui pra restaurar sozinho ao voltar (ver estado.receitaAguardandoVinculo
    // e fecharModal).
    modal.querySelector("#btn-receita-criar-item").addEventListener("click", () => {
        const nomeRascunho = inputNome.value.trim();
        if (!nomeRascunho) { toast("Dê um nome ao item antes de criar — ele preenche o nome do item novo no Banco Global.", "erro"); return; }
        estado.receitaAguardandoVinculo = {
            receitaExistente,
            opcoesSlot,
            rascunho: {
                nome: nomeRascunho,
                periciaVinculada: selectPericia.value,
                nivel: Number(selectNivel.value) || 1,
                dificuldade: modal.querySelector("#receita-dificuldade").value !== "" ? Number(modal.querySelector("#receita-dificuldade").value) || 0 : null,
                dificuldadeArmar: modal.querySelector("#receita-dificuldade-armar").value !== "" ? Number(modal.querySelector("#receita-dificuldade-armar").value) || 0 : null,
                tempoCriacao: modal.querySelector("#receita-tempo").value.trim(),
                ingredientes: Array.from(listaIngredientes.querySelectorAll(".receita-ingrediente-linha")).map(linha => {
                    const selects = linha.querySelectorAll("select");
                    const materialNome = selects[0].value;
                    return {
                        material: materialNome,
                        qualidade: qualidadesDoMaterial(materialNome) ? selects[1].value : null,
                        quantidade: Number(linha.querySelector("input").value) || 1
                    };
                }),
                custo: modal.querySelector("#receita-custo").value !== "" ? Number(modal.querySelector("#receita-custo").value) || 0 : null,
                categoria: modal.querySelector("#receita-categoria").value.trim(),
                descricao: modal.querySelector("#receita-descricao").value.trim(),
                itemGlobalId: itemGlobalIdVinculado
            }
        };
        modal.remove();
        if (estado.isMestre) {
            abrirModalNovo("itensGlobais");
        } else {
            abrirModalNovo("inventario");
            // Ver declaração de estado.criarItemApenasNoBanco: setado DEPOIS de
            // abrirModalNovo porque ele reseta a flag pra false no início
            // (proteção padrão contra vazar pra próxima abertura do
            // modal) — aqui é exatamente o fluxo que precisa dela true.
            estado.criarItemApenasNoBanco = true;
        }
        // Pré-preenche depois que o modal de item já montou os campos
        // (abrirModalNovo/prepararModalParaLista rodam de forma síncrona
        // — este setTimeout(0) só garante que roda DEPOIS disso).
        setTimeout(() => {
            if (el.modalNome) el.modalNome.value = nomeRascunho;
            if (!estado.isMestre && el.modalCampoSalvarBanco && el.modalCampoSalvarBanco.style.display !== "none") {
                el.modalSalvarBanco.checked = true;
                // Travado marcado: neste fluxo o ponto INTEIRO é ir pro
                // Banco Global (catálogo) — desmarcar não faria sentido
                // (o item não teria pra onde ir).
                el.modalSalvarBanco.disabled = true;
                if (el.modalCampoSalvarBanco) {
                    let avisoSoBanco = el.modalCampoSalvarBanco.querySelector(".hint-item-so-banco");
                    if (!avisoSoBanco) {
                        avisoSoBanco = document.createElement("p");
                        avisoSoBanco.className = "hint hint-item-so-banco";
                        el.modalCampoSalvarBanco.appendChild(avisoSoBanco);
                    }
                    avisoSoBanco.innerText = "Este item é só o protótipo da receita, pro Banco Global (catálogo) — não entra no seu inventário.";
                }
            }
        }, 0);
    });

    modal.querySelector(".combate-fechar").addEventListener("click", () => modal.remove());
    modal.querySelector("#btn-confirmar-receita").addEventListener("click", async () => {
        const nome = inputNome.value.trim();
        if (!nome) { toast("Dê um nome ao item a ser criado.", "erro"); return; }
        if (!itemGlobalIdVinculado && PERICIAS_QUE_EXIGEM_ITEM_VINCULADO.includes(selectPericia.value)) {
            toast(`Vincule essa receita a um item real do Banco Global antes de salvar — sem isso, o item criado por ela não vai ter tag, bônus nem efeito nenhum. Cadastre o item primeiro (pelo "+ Adicionar item" com "Salvar no Banco Global" marcado) e depois vincule pelo nome aqui.`, "erro");
            return;
        }
        // Requisito de Engenharia (só pra AUTORAR receita nova — editar
        // uma já existente é só corrigir texto, não re-desenhar o
        // esquema do zero; e só quando há uma ficha de personagem de
        // verdade no contexto E é o próprio jogador fazendo isso —
        // Mestre NUNCA é travado por essa exigência, nem precisa de
        // Godmode ligado: ele pode adicionar à ficha do jogador uma
        // receita comprada pronta (ex.: no Dark Net/BlackPrint) mesmo
        // que a Engenharia ou a perícia vinculada do personagem ainda
        // não cheguem no nível exigido pra "desenhar o esquema" do
        // zero — ver pedido do usuário 2026-08-19).
        //
        // Slot GRÁTIS (opcoesSlot?.origem === "livre", ver
        // receitasConhecidas/renderizarReceitas): 1 receita de graça por
        // nível, do 1 até o nível atual da perícia vinculada — não exige
        // Engenharia nenhuma, só a própria perícia vinculada no nível da
        // receita (já garantido pela UI só oferecer o slot até
        // nivelPericia, mas revalida aqui também). Engenharia só entra
        // quando o jogador quer uma receita ADICIONAL além da gratuita
        // desse nível (fluxo sem opcoesSlot, vindo do botão "Rolar
        // Engenharia" → "Criar receita").
        if (!receitaExistente && estado.fichaAtual && !estado.isMestre) {
            if (opcoesSlot?.origem === "livre") {
                const nivelPericiaVinculadaSlot = Number(Object.values(estado.fichaAtual.pericias || {}).find(p => p.nome === selectPericia.value)?.nivel) || 0;
                if (nivelPericiaVinculadaSlot < (Number(selectNivel.value) || 1)) {
                    toast(`Sua ${selectPericia.value} ainda não chegou no nível ${selectNivel.value} pra ter essa receita gratuita.`, "erro");
                    return;
                }
            } else {
                const requisito = atendeRequisitoCriarReceita(estado.fichaAtual.pericias, Number(selectNivel.value) || 1, selectPericia.value);
                if (!requisito.ok) { toast(requisito.motivo, "erro"); return; }
            }
        }
        const nomeCriador = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || (estado.isMestre ? "Mestre" : "Jogador");
        const receita = {
            nome,
            periciaVinculada: selectPericia.value,
            nivel: Number(selectNivel.value) || 1,
            dificuldade: modal.querySelector("#receita-dificuldade").value !== "" ? Number(modal.querySelector("#receita-dificuldade").value) || 0 : null,
            dificuldadeArmar: modal.querySelector("#receita-dificuldade-armar").value !== "" ? Number(modal.querySelector("#receita-dificuldade-armar").value) || 0 : null,
            tempoCriacao: modal.querySelector("#receita-tempo").value.trim(),
            ingredientes: Array.from(listaIngredientes.querySelectorAll(".receita-ingrediente-linha")).map(linha => {
                const selects = linha.querySelectorAll("select");
                const materialNome = selects[0].value;
                return {
                    material: materialNome,
                    qualidade: qualidadesDoMaterial(materialNome) ? selects[1].value : null,
                    quantidade: Number(linha.querySelector("input").value) || 1
                };
            }),
            custo: modal.querySelector("#receita-custo").value !== "" ? Number(modal.querySelector("#receita-custo").value) || 0 : null,
            categoria: modal.querySelector("#receita-categoria").value.trim(),
            descricao: modal.querySelector("#receita-descricao").value.trim(),
            itemGlobalId: itemGlobalIdVinculado,
            criadoPorNome: nomeCriador,
            criadoPorTipo: estado.isMestre ? "mestre" : "jogador"
        };
        try {
            if (receitaExistente) {
                await atualizarReceitaBanco(receitaExistente.id, receita);
                toast(`Receita "${nome}" atualizada no Banco Global.`);
            } else {
                const novoId = await salvarReceitaNoBanco(receita);
                toast(`Receita "${nome}" criada no Banco Global.`);
                if (opcoesSlot?.periciaVinculada && estado.fichaAtual) {
                    await concederReceitaConhecida(receita.periciaVinculada, receita.nivel, novoId, opcoesSlot.origem || "livre");
                } else if (contextoEngenharia && estado.fichaAtual) {
                    // Autorar não garante aprender: ainda precisa passar no
                    // teste de Engenharia (dif. 10 + 2×nível do item) pra
                    // essa receita entrar nas Receitas do personagem — ver
                    // resolverTesteAprenderReceita, mesma trava aplicada
                    // pra quando escolhe uma receita já existente.
                    modal.remove();
                    await resolverTesteAprenderReceita({ ...receita, id: novoId }, contextoEngenharia.modificadorEngenharia);
                    return;
                }
            }
            modal.remove();
        } catch (err) {
            console.error(err);
            toast("Falha ao salvar a receita.", "erro");
        }
    });

    document.body.appendChild(modal);
}
