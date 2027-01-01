// CHUVA DE NEON — explosivos-quimicos (recortado do antigo ficha.js)
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, update, remove } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { modificadoresOcasionaisDaPericia, extrairDuracaoHorasDaDescricao } from "../ficha/regras-modificadores.js?v=20270101-concentracao1";
import { adicionarExplosivoCenario, adicionarQuimicoCenario } from "../mestre/banco-cenarios.js?v=20270101-concentracao1";
import { toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { caminhoBase } from "../ficha/sincronizacao.js?v=20270101-concentracao1";
import { escapeHtml, penalidadeTestesAtual } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { rolarERegistrar, modificadorDePericiaComPenalidade } from "../pericias/rolagem-testes.js?v=20270101-concentracao1";
import { moduloAcopladoDe, moduloEfetivoDoExplosivo } from "./municao-acessorios.js?v=20270101-concentracao1";
import { htmlCheckboxesOcasionais, lerDeltaOcasionais } from "../pericias/ocasiao-especial.js?v=20270101-concentracao1";
import { cenarioAtualDoPersonagem } from "../saude/implantes-cirurgia.js?v=20270101-concentracao1";
import { despacharEfeitosQuimicos } from "../saude/drogas-medicamentos.js?v=20270101-concentracao1";
import { htmlCheckboxConcentrado } from "../pericias/concentracao.js?v=20270101-concentracao1";


// "Usar" um item Explosivo = ARMAR (manual pg. 81-82): diferente de
// arma, não é um ataque contra um alvo — é um teste de dificuldade FIXA
// (dificuldadeArmar, gravada no item desde a criação — ver
// lerConfigArmaDoModal) contra a perícia vinculada (normalmente
// Explosivos). Sem oposição de defesa, sem seleção de alvo. Ao confirmar,
// rola e registra no Log de Dados (o Mestre compara com a dificuldade
// mostrada aqui e decide o resultado) e narra a ativação do módulo de
// detonação acoplado ao item (se algum foi escolhido na criação — ver
// MODULOS_DETONACAO). Dano e raio ficam só como referência: o sistema
// não simula área/alcance, então aplicar o dano a quem estiver na área
// continua manual (ferramentas de combate normais, uma vítima de cada vez).
export function abrirModalArmarExplosivo(it, modificadoresPlanos) {
    // Armar SEM estar em nenhum cenário ativo é bloqueado (ver
    // plano-explosivos-cenario.txt, decisão 3) — não tem onde gravar o
    // explosivo nem quem fica no raio de efeito depois.
    const cenario = cenarioAtualDoPersonagem();
    if (!cenario) {
        toast(`"${it.nome}" só pode ser armado dentro de um cenário — peça ao Mestre pra te colocar em um antes de usar.`, "erro");
        return;
    }
    let modal = document.getElementById("modal-armar-explosivo");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "modal-armar-explosivo";
        modal.className = "panel combate-painel-jogador";
        document.body.appendChild(modal);
    }
    const cfg = it.arma || {};
    const modulo = moduloEfetivoDoExplosivo(estado.fichaAtual, it);
    const nomePericia = it.periciaUso || "Explosivos";
    const ocasionaisExplosivo = modificadoresOcasionaisDaPericia(estado.fichaAtual, nomePericia);
    modal.innerHTML = `
        <div class="combate-painel-topo">
            <span class="eyebrow">Armar ${escapeHtml(it.nome)}</span>
            <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
        </div>
        <p class="hint">
            ${cfg.danoBase ? `Dano: <strong>${cfg.danoBase}</strong>${cfg.raio ? ` em raio de <strong>${cfg.raio}m</strong>` : ""} — aplique manualmente a quem estiver na área quando detonar.<br>` : ""}
            Dificuldade de armar: <strong>${cfg.dificuldadeArmar || "não definida"}</strong> (perícia ${escapeHtml(nomePericia)}).<br>
            ${modulo
                ? `Módulo de detonação: <strong>${escapeHtml(modulo.nome)}</strong>${modulo.efeito ? ` — ${escapeHtml(modulo.efeito)}` : ""}`
                : "Nenhum módulo de detonação cadastrado neste item — o Mestre decide como ele detona."}
        </p>
        <div id="explosivo-ocasionais-lista">${htmlCheckboxesOcasionais(ocasionaisExplosivo, nomePericia)}${htmlCheckboxConcentrado(nomePericia)}</div>
        <div class="modal-btns">
            <button type="button" class="btn-lime" id="btn-confirmar-armar-explosivo">Armar (rolar ${escapeHtml(nomePericia)})</button>
        </div>
    `;
    modal.querySelector(".combate-fechar").addEventListener("click", () => modal.remove());
    modal.querySelector("#btn-confirmar-armar-explosivo").addEventListener("click", async () => {
        const deltaOcasional = lerDeltaOcasionais(modal.querySelector("#explosivo-ocasionais-lista"), ocasionaisExplosivo);
        modal.remove();
        const modificadorFinal = modificadorDePericiaComPenalidade(nomePericia, estado.fichaAtual.dados, estado.fichaAtual.pericias, modificadoresPlanos, penalidadeTestesAtual()) + deltaOcasional;
        const rotuloDif = cfg.dificuldadeArmar ? ` (dif. armar: ${cfg.dificuldadeArmar})` : "";
        // dificuldadeArmar vai como 4º argumento pra rolarERegistrar
        // sinalizar Sucesso/Falhou no Log de Dados e no toast — não trava
        // nada automaticamente (o explosivo continua sendo gravado no
        // cenário mesmo numa falha, igual antes): quem decide o que
        // acontece numa falha de armar continua sendo o Mestre, só que
        // agora com o resultado já comparado contra a dificuldade em vez
        // de precisar fazer essa conta de cabeça.
        await rolarERegistrar(`${it.nome} — Armar${rotuloDif}`, modificadorFinal, false, cfg.dificuldadeArmar || null);

        // Grava o explosivo no cenário e tira o item do inventário DIRETO
        // — diferente de dar/remover item, "Armar" não passa pela fila de
        // aprovação do Mestre (decisão 4), mesmo sendo o jogador o autor.
        const nomeAtacanteOuNpc = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || (estado.modoNpc ? estado.npcAtualId : estado.fichaAtualId);
        await adicionarExplosivoCenario(cenario.id, {
            nome: it.nome,
            dano: cfg.danoBase || 0,
            raio: cfg.raio || 0,
            // "explosao" é a chave de TIPOS_DANO (dados-manual.js) que o
            // painel "Causar Dano" e aplicarDano esperam — não confundir
            // com a TAG do item "explosivo" (TAGS_ITEM). Bug corrigido:
            // gravar "explosivo" aqui deixava o select de tipo de dano
            // vazio ao pré-preencher o painel na Fase 4, e também não
            // batia com a checagem de Dilaceração por Explosão.
            tipoDano: "explosao",
            moduloDetonacaoNome: modulo ? modulo.nome : null,
            moduloDetonacaoEfeito: modulo ? modulo.efeito : null,
            armadoPorTipo: estado.modoNpc ? "npc" : "ficha",
            armadoPorId: estado.modoNpc ? estado.npcAtualId : estado.fichaAtualId,
            armadoPorNome: nomeAtacanteOuNpc,
            criadoEm: Date.now()
        });
        // O módulo acoplado é consumido junto com o explosivo — sem isso ele
        // voltaria solto pro inventário (o "acoplado" é derivado do explosivo).
        const moduloAcopladoAoArmar = moduloAcopladoDe(estado.fichaAtual, it);
        if (moduloAcopladoAoArmar) {
            delete estado.fichaAtual.inventario[moduloAcopladoAoArmar.id];
            await remove(ref(db, `${caminhoBase()}/inventario/${moduloAcopladoAoArmar.id}`));
        }
        delete estado.fichaAtual.inventario[it.id];
        await remove(ref(db, `${caminhoBase()}/inventario/${it.id}`));

        toast(modulo
            ? `💣 Módulo de detonação ativado: ${modulo.nome} — ${modulo.efeito}. Armado em "${cenario.titulo}".`
            : `💣 ${it.nome} armado em "${cenario.titulo}".`);
    });
    document.body.appendChild(modal);
}

// "Usar" um item Produto Químico = LIBERAR EM ÁREA (manual pág. 91-93,
// ver plano-quimicos-cenario.txt): cópia quase literal de
// abrirModalArmarExplosivo — teste de dificuldade FIXA gravada no item
// (dificuldadeUsar) contra a perícia vinculada (normalmente Química), sem
// oposição de defesa nem seleção de alvo. Diferente de explosivo, o efeito
// não é dano — são os modificadores automáticos do item (mesmo mecanismo
// de efeitosDrogas que já existe pra autoconsumo), aplicados depois em
// quem estiver na área (o Mestre decide quem via pendência "quimico_area",
// ver liberarQuimicoCenario em mestre.js).
export function abrirModalUsarQuimicoArea(it, modificadoresPlanos) {
    // Usar SEM estar em nenhum cenário ativo é bloqueado (mesma decisão
    // de explosivo) — não tem onde gravar o químico nem quem fica na área
    // depois.
    const cenario = cenarioAtualDoPersonagem();
    if (!cenario) {
        toast(`"${it.nome}" só pode ser usado dentro de um cenário — peça ao Mestre pra te colocar em um antes de usar.`, "erro");
        return;
    }
    let modal = document.getElementById("modal-usar-quimico-area");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "modal-usar-quimico-area";
        modal.className = "panel combate-painel-jogador";
        document.body.appendChild(modal);
    }
    const cfg = it.quimico || {};
    const nomePericia = it.periciaUso || "Química";
    const ocasionaisQuimico = modificadoresOcasionaisDaPericia(estado.fichaAtual, nomePericia);
    modal.innerHTML = `
        <div class="combate-painel-topo">
            <span class="eyebrow">Usar em área: ${escapeHtml(it.nome)}</span>
            <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
        </div>
        <p class="hint">
            ${cfg.tipoEfeito ? `Tipo de efeito: <strong>${escapeHtml(cfg.tipoEfeito)}</strong><br>` : ""}
            ${cfg.raio ? `Raio: <strong>${cfg.raio}m</strong> — aplique manualmente a quem estiver na área quando o Mestre liberar.<br>` : ""}
            Dificuldade de uso: <strong>${cfg.dificuldadeUsar || "não definida"}</strong> (perícia ${escapeHtml(nomePericia)}).
        </p>
        <div id="quimico-ocasionais-lista">${htmlCheckboxesOcasionais(ocasionaisQuimico, nomePericia)}${htmlCheckboxConcentrado(nomePericia)}</div>
        <div class="modal-btns">
            <button type="button" class="btn-lime" id="btn-confirmar-usar-quimico">Usar (rolar ${escapeHtml(nomePericia)})</button>
        </div>
    `;
    modal.querySelector(".combate-fechar").addEventListener("click", () => modal.remove());
    modal.querySelector("#btn-confirmar-usar-quimico").addEventListener("click", async () => {
        const deltaOcasional = lerDeltaOcasionais(modal.querySelector("#quimico-ocasionais-lista"), ocasionaisQuimico);
        modal.remove();
        const modificadorFinal = modificadorDePericiaComPenalidade(nomePericia, estado.fichaAtual.dados, estado.fichaAtual.pericias, modificadoresPlanos, penalidadeTestesAtual()) + deltaOcasional;
        const rotuloDif = cfg.dificuldadeUsar ? ` (dif. uso: ${cfg.dificuldadeUsar})` : "";
        // dificuldadeUsar vai como 4º argumento pra rolarERegistrar
        // sinalizar Sucesso/Falhou no Log de Dados e no toast — mesmo
        // padrão de "Armar" explosivo: não trava nada automaticamente, o
        // químico continua sendo gravado no cenário mesmo numa falha; quem
        // decide o que acontece na falha continua sendo o Mestre.
        await rolarERegistrar(`${it.nome} — Usar em área${rotuloDif}`, modificadorFinal, false, cfg.dificuldadeUsar || null);

        // Grava o químico no cenário e tira o item do inventário DIRETO —
        // igual "Armar" de explosivo, "Usar" de um item de área não
        // devolve, então não passa pela fila de aprovação do Mestre.
        const nomeAtacanteOuNpc = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || (estado.modoNpc ? estado.npcAtualId : estado.fichaAtualId);
        const modificadoresDoItem = (it.modificadores || []).filter(m => m && m.alvo && Number(m.valor));
        await adicionarQuimicoCenario(cenario.id, {
            nome: it.nome,
            raio: cfg.raio || 0,
            tipoEfeito: cfg.tipoEfeito || "",
            modificadores: modificadoresDoItem,
            // Efeitos mecânicos do item (it.quimico.efeitos), pra viajar
            // junto até o painel "Aplicar Efeito Químico" do Mestre —
            // Parte 8, item 5.2 do plano-automacao-materiais-quimicos-v3.
            efeitos: cfg.efeitos || [],
            duracaoHoras: extrairDuracaoHorasDaDescricao(it.descricao),
            usadoPorTipo: estado.modoNpc ? "npc" : "ficha",
            usadoPorId: estado.modoNpc ? estado.npcAtualId : estado.fichaAtualId,
            usadoPorNome: nomeAtacanteOuNpc,
            criadoEm: Date.now()
        });
        delete estado.fichaAtual.inventario[it.id];
        await remove(ref(db, `${caminhoBase()}/inventario/${it.id}`));

        toast(`💨 ${it.nome} usado em área — aguardando o Mestre liberar em "${cenario.titulo}".`);
    });
    document.body.appendChild(modal);
}

// "Usar" uma Seringa/Spray (arma com carga química, it.quimico.efeitos)
// FORA de combate (Parte 9 — Veículo de transporte): sem oposição de
// defesa nem teste de acerto — é aplicação direta num alvo consciente
// e/ou não-resistente (ou em si mesmo), igual injetar alguém parado.
// Alvo pode ser o próprio personagem/NPC ou qualquer participante do
// cenário atual (mesma lista que liberarQuimicoCenario usa pro fluxo de
// área — reaproveitada aqui só como fonte de "quem está por perto").
// despacharEfeitosQuimicos (já existe) lida sozinho com o caso de o
// alvo não estar em combate ativo: efeitos imediatos aplicam na hora,
// efeitos por turno ficam como nota "aplique manualmente" pro Mestre.
export function abrirModalUsarQuimicoForaCombate(it, modificadoresPlanos) {
    const cenario = cenarioAtualDoPersonagem();
    const idAtual = estado.modoNpc ? estado.npcAtualId : estado.fichaAtualId;
    const tipoAtual = estado.modoNpc ? "npc" : "ficha";
    const nomeAtual = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || idAtual;
    const outrosParticipantes = cenario
        ? Object.values(cenario.participantes || {}).filter(p => !(p.tipo === tipoAtual && p.refId === idAtual))
        : [];

    let modal = document.getElementById("modal-usar-quimico-fora-combate");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "modal-usar-quimico-fora-combate";
        modal.className = "panel combate-painel-jogador";
        document.body.appendChild(modal);
    }
    const rotuloEntrega = it.quimico?.tipoEntregaLabel || "Carga química";
    modal.innerHTML = `
        <div class="combate-painel-topo">
            <span class="eyebrow">${escapeHtml(rotuloEntrega)}: ${escapeHtml(it.nome)}</span>
            <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
        </div>
        <p class="hint">Fora de combate — sem teste de acerto. Escolha em quem aplicar.</p>
        <div class="combate-lista" id="quimico-fora-combate-alvos"></div>
    `;
    const listaAlvos = modal.querySelector("#quimico-fora-combate-alvos");

    const criarBotaoAlvo = (label, onClick) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn-lime";
        btn.style.width = "100%";
        btn.style.marginBottom = "6px";
        btn.innerText = label;
        btn.addEventListener("click", onClick);
        listaAlvos.appendChild(btn);
    };

    const confirmarAplicacao = async (alvoTipo, alvoId, nomeAlvo) => {
        modal.remove();
        const resultado = await despacharEfeitosQuimicos(alvoTipo, alvoId, it.quimico.efeitos, it.nome);
        // Consome 1 unidade do item, mesmo padrão de consumirDroga.
        const quantidadeAtual = Number(it.quantidade);
        if (Number.isFinite(quantidadeAtual) && quantidadeAtual > 1) {
            estado.fichaAtual.inventario[it.id].quantidade = quantidadeAtual - 1;
            await update(ref(db), { [`${caminhoBase()}/inventario/${it.id}/quantidade`]: quantidadeAtual - 1 });
        } else {
            delete estado.fichaAtual.inventario[it.id];
            await remove(ref(db, `${caminhoBase()}/inventario/${it.id}`));
        }
        toast(`${rotuloEntrega} de ${it.nome} aplicada em ${nomeAlvo}.${resultado.notas.length ? " " + resultado.notas.join(" | ") : ""}`);
    };

    criarBotaoAlvo(`💉 Em mim mesmo (${nomeAtual})`, () => confirmarAplicacao(tipoAtual, idAtual, nomeAtual));
    outrosParticipantes.forEach(p => {
        criarBotaoAlvo(`💉 ${p.nome}`, () => confirmarAplicacao(p.tipo, p.refId, p.nome));
    });
    if (!outrosParticipantes.length) {
        const aviso = document.createElement("p");
        aviso.className = "hint";
        aviso.innerText = cenario
            ? "Nenhum outro participante no cenário atual — só é possível aplicar em si mesmo."
            : "Você não está em nenhum cenário agora — peça ao Mestre pra te colocar em um pra poder aplicar em outra pessoa (em si mesmo continua disponível).";
        listaAlvos.appendChild(aviso);
    }

    modal.querySelector(".combate-fechar").addEventListener("click", () => modal.remove());
    document.body.appendChild(modal);
}
