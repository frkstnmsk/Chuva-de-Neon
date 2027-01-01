// CHUVA DE NEON — implantes-cirurgia (recortado do antigo ficha.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { rotuloSubtipoImplante, subtipoContaComoImplante, PERICIAS_FERRAMENTA_CRIACAO_BIOMECANICA } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { criarAcaoPendente } from "../mestre/pedidos-mestre.js?v=20270101-concentracao1";
import { toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { escapeHtml, penalidadeTestesAtual } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { modificadorDePericiaComPenalidade } from "../pericias/rolagem-testes.js?v=20270101-concentracao1";
import { limiteRolagemDoItem, rolarComPossibilidadeDeOcasionais } from "../pericias/ocasiao-especial.js?v=20270101-concentracao1";


// =====================================================================
// Cirurgia de Implante/Prótese (Biomecânica) — Fase 4 do plano (ver
// plano-implantes-biomecanica.txt): ponto de entrada é "Usar" na
// Ferramenta de Criação Biomecânica (ver iniciarUsoItem acima).
// Regra-chave: ninguém opera a si mesmo — sempre um segundo
// personagem no MESMO cenário (candidatosCirurgiaImplante/
// implantesDoPacienteParaCirurgia, Fase 3, já existem). "Instalar"
// (Fase 4.2-4.4: rola Biomecânica contra a dificuldadeInstalar do
// item) e "Remover" (Fase 7.1-7.3: rola Biomecânica contra dificuldade
// fixa 8+nível do implante) seguem o mesmo padrão — nenhum dos dois
// aplica nada direto, os dois só entram na fila do Mestre confirmar
// (Fases 5/8, mestre.js).
// =====================================================================
export function abrirModalCirurgiaImplante(it, modificadoresPlanos) {
    const cenario = cenarioAtualDoPersonagem();
    if (!cenario) {
        toast(`"${it.nome}" só pode ser usado dentro de um cenário — peça ao Mestre pra te colocar em um antes de operar alguém.`, "erro");
        return;
    }
    const candidatos = candidatosCirurgiaImplante();
    if (!candidatos.length) {
        toast("Nenhum outro personagem no cenário atual — a cirurgia sempre precisa de um segundo personagem (nunca em si mesmo).", "erro");
        return;
    }

    let modal = document.getElementById("modal-cirurgia-implante");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "modal-cirurgia-implante";
        modal.className = "panel combate-painel-jogador";
        document.body.appendChild(modal);
    }
    modal.innerHTML = `
        <div class="combate-painel-topo">
            <span class="eyebrow">${escapeHtml(it.nome)}</span>
            <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
        </div>
        <h4>Cirurgia de Implante</h4>
        <p class="hint">Escolha instalar ou remover um implante em outro personagem do cenário. O resultado só vale depois que o Mestre confirmar na fila de Ações Pendentes.</p>
        <div class="modal-btns" style="flex-direction:column; gap:6px;">
            <button type="button" class="btn-lime" id="btn-cirurgia-instalar" style="width:100%;">🔧 Instalar implante</button>
            <button type="button" class="btn-lime" id="btn-cirurgia-remover" style="width:100%;">🩹 Remover implante</button>
        </div>
    `;
    modal.querySelector(".combate-fechar").addEventListener("click", () => modal.remove());
    modal.querySelector("#btn-cirurgia-instalar").addEventListener("click", () => {
        modal.remove();
        abrirModalInstalarImplanteEscolherPaciente(it, modificadoresPlanos, candidatos);
    });
    modal.querySelector("#btn-cirurgia-remover").addEventListener("click", () => {
        modal.remove();
        abrirModalRemoverImplanteEscolherPaciente(it, modificadoresPlanos, candidatos);
    });
    document.body.appendChild(modal);
}

// Fase 4.2: seleção de paciente (só quem tem ao menos um implante
// instalado:false esperando cirurgia — evita um select que sempre
// termina em "esse personagem não tem nada pra instalar") e, a partir
// dele, seleção de qual implante — mostra a dificuldadeInstalar
// gravada no próprio item. Redesenha o conteúdo quando o paciente
// muda, mesmo padrão de abrirModalMecanicoVeiculoTerceiro.
function abrirModalInstalarImplanteEscolherPaciente(it, modificadoresPlanos, candidatos) {
    const pacientesComImplante = candidatos
        .map(p => ({ ...p, paraInstalar: implantesDoPacienteParaCirurgia(p.refId).paraInstalar }))
        .filter(p => p.paraInstalar.length > 0);

    if (!pacientesComImplante.length) {
        toast("Nenhum personagem no cenário atual tem um implante não instalado esperando cirurgia.", "erro");
        return;
    }

    // Fase 10.1: tira do select quem já bateu o limite de implantes
    // (Fase 9.3) — checagem aqui no modal, antes mesmo de rolar.
    const pacientesDisponiveis = pacientesComImplante.filter(p => !implantesContagemELimite(estado.todasAsFichasCache[p.refId]).semVaga);
    const bloqueadosPorLimite = pacientesComImplante.length - pacientesDisponiveis.length;

    if (!pacientesDisponiveis.length) {
        toast("Todos os personagens candidatos já bateram o limite de implantes (chips não contam).", "erro");
        return;
    }

    let modal = document.getElementById("modal-instalar-implante");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "modal-instalar-implante";
        modal.className = "panel combate-painel-jogador";
        document.body.appendChild(modal);
    }

    const renderizarConteudo = (fichaAlvoId) => {
        const paciente = pacientesDisponiveis.find(p => p.refId === fichaAlvoId) || pacientesDisponiveis[0];
        const opcoesPaciente = pacientesDisponiveis
            .map(p => `<option value="${p.refId}" ${p.refId === paciente.refId ? "selected" : ""}>${escapeHtml(p.nome)}</option>`)
            .join("");
        const opcoesImplante = paciente.paraInstalar
            .map(imp => `<option value="${imp.id}">${escapeHtml(imp.nome)}${imp.implante?.subtipo ? ` (${escapeHtml(rotuloSubtipoImplante(imp.implante.subtipo))})` : ""}</option>`)
            .join("");

        modal.innerHTML = `
            <div class="combate-painel-topo">
                <span class="eyebrow">Instalar implante — ${escapeHtml(it.nome)}</span>
                <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
            </div>
            <div class="modal-campo">
                <label>Paciente</label>
                <select id="instalar-implante-paciente">${opcoesPaciente}</select>
            </div>
            <div class="modal-campo">
                <label>Implante</label>
                <select id="instalar-implante-item">${opcoesImplante}</select>
            </div>
            <p class="hint" id="instalar-implante-dificuldade"></p>
            <p class="hint">Você (instalador) rola Biomecânica contra essa dificuldade. O paciente não rola nada agora — os testes de adaptação dele acontecem depois, sozinho (aba Saúde).</p>
            ${bloqueadosPorLimite > 0 ? `<p class="hint" style="color: var(--neon-red);">${bloqueadosPorLimite} candidato(s) fora da lista por já estar(em) no limite de implantes.</p>` : ""}
            <div class="modal-btns">
                <button type="button" class="btn-lime" id="btn-confirmar-instalar-implante">🎲 Rolar e instalar</button>
            </div>
        `;

        const hintDificuldade = modal.querySelector("#instalar-implante-dificuldade");
        const selectImplante = modal.querySelector("#instalar-implante-item");
        const atualizarHintDificuldade = () => {
            const imp = paciente.paraInstalar.find(x => x.id === selectImplante.value) || paciente.paraInstalar[0];
            hintDificuldade.innerHTML = `Dificuldade de instalar: <strong>${imp?.implante?.dificuldadeInstalar ?? "não definida"}</strong> (perícia Biomecânica).`;
        };
        atualizarHintDificuldade();

        modal.querySelector(".combate-fechar").addEventListener("click", () => modal.remove());
        modal.querySelector("#instalar-implante-paciente").addEventListener("change", (e) => renderizarConteudo(e.target.value));
        selectImplante.addEventListener("change", atualizarHintDificuldade);
        modal.querySelector("#btn-confirmar-instalar-implante").addEventListener("click", async () => {
            const imp = paciente.paraInstalar.find(x => x.id === selectImplante.value);
            if (!imp) { toast("Escolha um implante.", "erro"); return; }
            modal.remove();
            await resolverInstalarImplante(it, modificadoresPlanos, paciente.refId, paciente.nome, imp);
        });
    };

    renderizarConteudo(pacientesDisponiveis[0].refId);
    document.body.appendChild(modal);
}

// Fase 4.3/4.4: o INSTALADOR (estado.fichaAtual) rola Biomecânica contra a
// dificuldadeInstalar do item (reusa rolarComPossibilidadeDeOcasionais,
// mesmo caminho de qualquer outra rolagem de perícia — cuida sozinho
// de Ocasiões Especiais quando existirem). A rolagem NÃO aplica nada
// na ficha do paciente ainda: monta um payload já classificado
// (sucesso / falha_leve = "falha até 5" / falha_grave = "falha 6+" /
// critica = falha crítica da rolagem) e entra na fila do Mestre — quem
// de fato aplica o resultado é confirmarAcaoPendente (Fase 5, ainda
// não implementada em mestre.js).
async function resolverInstalarImplante(it, modificadoresPlanos, fichaAlvoId, nomePaciente, implanteItem) {
    if (!estado.fichaAtual || !estado.fichaAtualId) return;

    const nomePericia = PERICIAS_FERRAMENTA_CRIACAO_BIOMECANICA[0]; // "Biomecânica"
    const dificuldade = Number(implanteItem.implante?.dificuldadeInstalar) || 0;
    const modificador = modificadorDePericiaComPenalidade(nomePericia, estado.fichaAtual.dados, estado.fichaAtual.pericias, modificadoresPlanos, penalidadeTestesAtual(), limiteRolagemDoItem(it));
    const rotuloAcao = `Instalar implante em ${nomePaciente}: "${implanteItem.nome}"`;

    const resultado = await rolarComPossibilidadeDeOcasionais(`${rotuloAcao} (${nomePericia})`, `pericia:${nomePericia}`, modificador, false, dificuldade);
    if (!resultado) return;

    // Classificação exigida pela Fase 5: "crítica" aqui é a FALHA
    // crítica da rolagem (d20 natural 1, ou resultado final <= 1 — ver
    // criticoNegativo em rolarERegistrar), não o acerto crítico
    // (resultado >= 20), que já está coberto por "sucesso". Falha sem
    // crítico se divide em leve (margem até 5) e grave (6+), conforme
    // o texto do plano ("falha até 5 / falha 6+").
    let classificacao;
    if (resultado.criticoNegativo) {
        classificacao = "critica";
    } else if (resultado.sucesso) {
        classificacao = "sucesso";
    } else {
        const margem = dificuldade - resultado.resultado;
        classificacao = margem <= 5 ? "falha_leve" : "falha_grave";
    }

    const nomeJogador = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || estado.fichaAtualId;
    await criarAcaoPendente({
        tipo: "instalar_implante",
        fichaId: estado.fichaAtualId,
        nomeJogador,
        detalhe: `${nomeJogador} tentou instalar "${implanteItem.nome}" em ${nomePaciente} — resultado ${resultado.resultado} (dif. ${dificuldade}) — aguardando confirmação do Mestre.`,
        payload: {
            fichaAlvoId,
            nomePaciente,
            implanteId: implanteItem.id,
            implanteNome: implanteItem.nome,
            nivel: Number(implanteItem.nivelTag) || 0,
            dificuldadeInstalar: dificuldade,
            resultado: resultado.resultado,
            classificacao,
            instaladorNome: nomeJogador
        }
    });
    toast(`Cirurgia registrada — resultado ${resultado.resultado} (dif. ${dificuldade}). Aguardando confirmação do Mestre.`, resultado.sucesso ? "critico-acerto" : "erro");
}

// Fase 7.1: mesmo padrão de abrirModalInstalarImplanteEscolherPaciente
// (Fase 4.2), só troca a fonte da lista (paraRemover em vez de
// paraInstalar — implantesDoPacienteParaCirurgia, Fase 3, já separa os
// dois) e mostra a dificuldade FIXA de remover (8+nível, calculada na
// hora — não é campo do item, diferente de dificuldadeInstalar).
function abrirModalRemoverImplanteEscolherPaciente(it, modificadoresPlanos, candidatos) {
    const pacientesComImplante = candidatos
        .map(p => ({ ...p, paraRemover: implantesDoPacienteParaCirurgia(p.refId).paraRemover }))
        .filter(p => p.paraRemover.length > 0);

    if (!pacientesComImplante.length) {
        toast("Nenhum personagem no cenário atual tem um implante instalado pra remover.", "erro");
        return;
    }

    let modal = document.getElementById("modal-remover-implante");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "modal-remover-implante";
        modal.className = "panel combate-painel-jogador";
        document.body.appendChild(modal);
    }

    const renderizarConteudo = (fichaAlvoId) => {
        const paciente = pacientesComImplante.find(p => p.refId === fichaAlvoId) || pacientesComImplante[0];
        const opcoesPaciente = pacientesComImplante
            .map(p => `<option value="${p.refId}" ${p.refId === paciente.refId ? "selected" : ""}>${escapeHtml(p.nome)}</option>`)
            .join("");
        const opcoesImplante = paciente.paraRemover
            .map(imp => `<option value="${imp.id}">${escapeHtml(imp.nome)}${imp.implante?.subtipo ? ` (${escapeHtml(rotuloSubtipoImplante(imp.implante.subtipo))})` : ""}</option>`)
            .join("");

        modal.innerHTML = `
            <div class="combate-painel-topo">
                <span class="eyebrow">Remover implante — ${escapeHtml(it.nome)}</span>
                <button type="button" class="combate-fechar" aria-label="Fechar">×</button>
            </div>
            <div class="modal-campo">
                <label>Paciente</label>
                <select id="remover-implante-paciente">${opcoesPaciente}</select>
            </div>
            <div class="modal-campo">
                <label>Implante</label>
                <select id="remover-implante-item">${opcoesImplante}</select>
            </div>
            <p class="hint" id="remover-implante-dificuldade"></p>
            <p class="hint">Você (instalador) rola Biomecânica contra essa dificuldade. O resultado só vale depois que o Mestre confirmar na fila de Ações Pendentes.</p>
            <div class="modal-btns">
                <button type="button" class="btn-lime" id="btn-confirmar-remover-implante">🎲 Rolar e remover</button>
            </div>
        `;

        const hintDificuldade = modal.querySelector("#remover-implante-dificuldade");
        const selectImplante = modal.querySelector("#remover-implante-item");
        const atualizarHintDificuldade = () => {
            const imp = paciente.paraRemover.find(x => x.id === selectImplante.value) || paciente.paraRemover[0];
            const nivel = Number(imp?.nivelTag) || 0;
            hintDificuldade.innerHTML = `Dificuldade de remover: <strong>${8 + nivel}</strong> (8 + nível ${nivel}, perícia Biomecânica).`;
        };
        atualizarHintDificuldade();

        modal.querySelector(".combate-fechar").addEventListener("click", () => modal.remove());
        modal.querySelector("#remover-implante-paciente").addEventListener("change", (e) => renderizarConteudo(e.target.value));
        selectImplante.addEventListener("change", atualizarHintDificuldade);
        modal.querySelector("#btn-confirmar-remover-implante").addEventListener("click", async () => {
            const imp = paciente.paraRemover.find(x => x.id === selectImplante.value);
            if (!imp) { toast("Escolha um implante.", "erro"); return; }
            modal.remove();
            await resolverRemoverImplante(it, modificadoresPlanos, paciente.refId, paciente.nome, imp);
        });
    };

    renderizarConteudo(pacientesComImplante[0].refId);
    document.body.appendChild(modal);
}

// Fase 7.2/7.3: mesmo padrão de resolverInstalarImplante (Fase 4.3/4.4)
// — o INSTALADOR (estado.fichaAtual) rola Biomecânica, classifica o resultado
// e manda pro Mestre confirmar (nunca aplica direto, nem em sucesso —
// ver 7.3 do plano). Única diferença de verdade: a dificuldade não vem
// do item (dificuldadeInstalar), é fixa 8+nível, calculada aqui mesmo.
async function resolverRemoverImplante(it, modificadoresPlanos, fichaAlvoId, nomePaciente, implanteItem) {
    if (!estado.fichaAtual || !estado.fichaAtualId) return;

    const nomePericia = PERICIAS_FERRAMENTA_CRIACAO_BIOMECANICA[0]; // "Biomecânica"
    const nivel = Number(implanteItem.nivelTag) || 0;
    const dificuldade = 8 + nivel;
    const modificador = modificadorDePericiaComPenalidade(nomePericia, estado.fichaAtual.dados, estado.fichaAtual.pericias, modificadoresPlanos, penalidadeTestesAtual(), limiteRolagemDoItem(it));
    const rotuloAcao = `Remover implante de ${nomePaciente}: "${implanteItem.nome}"`;

    const resultado = await rolarComPossibilidadeDeOcasionais(`${rotuloAcao} (${nomePericia})`, `pericia:${nomePericia}`, modificador, false, dificuldade);
    if (!resultado) return;

    // Classificação de 3 níveis (diferente de resolverInstalarImplante,
    // que usa 4 — sucesso/falha_leve/falha_grave/crítica, exigido pela
    // Fase 4.4). O plano só fala em sucesso/falha/crítica pra Remover
    // (Fase 7.3/8.3: "Falha: remove + dano 20×nível. Crítica: remove +
    // quebra o item + dano.") — sem distinguir margem de falha aqui.
    const classificacao = resultado.criticoNegativo ? "critica" : (resultado.sucesso ? "sucesso" : "falha");

    const nomeJogador = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || estado.fichaAtualId;
    await criarAcaoPendente({
        tipo: "remover_implante",
        fichaId: estado.fichaAtualId,
        nomeJogador,
        detalhe: `${nomeJogador} tentou remover "${implanteItem.nome}" de ${nomePaciente} — resultado ${resultado.resultado} (dif. ${dificuldade}) — aguardando confirmação do Mestre.`,
        payload: {
            fichaAlvoId,
            nomePaciente,
            implanteId: implanteItem.id,
            implanteNome: implanteItem.nome,
            nivel,
            dificuldadeRemover: dificuldade,
            resultado: resultado.resultado,
            classificacao,
            instaladorNome: nomeJogador
        }
    });
    toast(`Remoção registrada — resultado ${resultado.resultado} (dif. ${dificuldade}). Aguardando confirmação do Mestre.`, resultado.sucesso ? "critico-acerto" : "erro");
}

// ---------------------------------------------------------------------
// CENÁRIO (ver plano-cenario.txt, Fase 4) — mostra os cenários
// compartilhados (estado.cenariosCache, alimentado por configurarCenarios)
// filtrados por ficha: jogador só vê os cenários onde a própria ficha
// está em `participantes`; o Mestre vê todos. Só leitura por enquanto —
// os botões "Pegar" (item) e "Arrombar" (veículo) entram nas próximas
// fases do plano (Fase 3 e Fase 5). A edição do cenário em si (criar,
// adicionar participante/item/veículo) continua só no Gerenciador de
// Cenário (Fase 6), não aqui.
// ---------------------------------------------------------------------

// Em qual cenário o personagem/NPC atualmente carregado na tela está
// participando agora (ficha OU NPC, conforme estado.modoNpc) — usado pelo
// "Armar" de explosivo (ver plano-explosivos-cenario.txt, Fase 2) pra
// bloquear armar fora de cenário, e pra saber em qual nó
// cenarios/{id}/explosivos gravar. Mesmo critério de filtro usado em
// renderizarCenarios logo abaixo, só que sem depender de estado.isMestre —
// funciona tanto pro jogador quanto pro Mestre atuando como NPC.
export function cenarioAtualDoPersonagem() {
    const idAtual = estado.modoNpc ? estado.npcAtualId : estado.fichaAtualId;
    const tipoAtual = estado.modoNpc ? "npc" : "ficha";
    if (!idAtual) return null;
    return estado.cenariosCache.find(c =>
        Object.values(c.participantes || {}).some(p => p.tipo === tipoAtual && p.refId === idAtual)
    ) || null;
}

// ---------------------------------------------------------------------
// Implantes/Próteses (Biomecânica) — Fase 3 do plano (ver
// plano-implantes-biomecanica.txt): achar quem pode ser alvo da
// cirurgia (instalar OU remover). Regra de ouro: ninguém opera a si
// mesmo — sempre precisa de um segundo personagem no MESMO cenário do
// instalador. Reusa cenarioAtualDoPersonagem() (acima) pra achar o
// cenário de quem vai USAR a Ferramenta de Criação Biomecânica; a
// partir daí, filtra os participantes tipo "ficha" (Mecânitos/NPC não
// têm implante — fora de escopo, ver plano) e, pra cada candidato,
// separa os implantes do inventário dele entre "pra instalar"
// (instalado:false) e "pra remover" (instalado:true). Só monta os
// dados — a UI que consome isso (modal Instalar/Remover) é a Fase 4,
// ainda não implementada.
// ---------------------------------------------------------------------

// Lista de candidatos a paciente: participantes tipo "ficha" do
// cenário atual do instalador, excluindo o próprio instalador (nunca
// em si mesmo — regra-chave do plano). Devolve [] se o instalador não
// está em nenhum cenário — a Fase 4 trata esse caso com um aviso,
// mesmo padrão já usado por Armar Explosivo/Usar Químico em área.
function candidatosCirurgiaImplante() {
    const cenario = cenarioAtualDoPersonagem();
    if (!cenario) return [];
    const idAtual = estado.modoNpc ? estado.npcAtualId : estado.fichaAtualId;
    const tipoAtual = estado.modoNpc ? "npc" : "ficha";
    return Object.values(cenario.participantes || {})
        .filter(p => p.tipo === "ficha" && !(tipoAtual === "ficha" && p.refId === idAtual));
}

// Implantes do paciente (fichaAlvoId), lidos via estado.todasAsFichasCache —
// não depende do paciente estar com a própria ficha aberta na tela.
// Separa em "paraInstalar" (instalado:false — candidatos ao gatilho de
// Instalar, Fase 4) e "paraRemover" (instalado:true — candidatos ao
// gatilho de Remover, Fase 7). Cada item sai com o `id` do inventário
// anexado (necessário pra Fase 4/7 gravarem qual implante a cirurgia
// afeta no payload da Ação Pendente).
function implantesDoPacienteParaCirurgia(fichaAlvoId) {
    const fichaAlvo = estado.todasAsFichasCache[fichaAlvoId];
    const inventario = (fichaAlvo && fichaAlvo.inventario) || {};
    const implantes = Object.entries(inventario)
        .filter(([, it]) => it && it.tag === "biomecanica" && it.implante)
        .map(([id, it]) => ({ id, ...it }));
    return {
        paraInstalar: implantes.filter(it => !it.implante.instalado),
        paraRemover: implantes.filter(it => it.implante.instalado)
    };
}

// Fase 10.1: contagem de implantes instalados vs. limite (nível do
// personagem) de UMA ficha qualquer (própria ou de outro personagem,
// lida via estado.todasAsFichasCache) — mesma conta da Fase 9.3
// (subtipoContaComoImplante: chip não ocupa vaga), só que reaproveitável
// pra checar o LIMITE de um paciente antes mesmo de abrir o select de
// implante no modal de Instalar (evita rolar Biomecânica pra descobrir
// só depois que não cabia). acimaDoLimite aqui é "sem vaga sobrando"
// (contam >= nivel), diferente do aviso vermelho da Fase 9.3 no próprio
// painel (que só acende quando já ultrapassou de fato, contam > nivel).
export function implantesContagemELimite(fichaObj) {
    const inventario = (fichaObj && fichaObj.inventario) || {};
    const contam = Object.values(inventario)
        .filter(it => it && it.tag === "biomecanica" && it.implante?.instalado && subtipoContaComoImplante(it.implante.subtipo))
        .length;
    const nivel = Number(fichaObj?.dados?.nivel) || 0;
    return { contam, nivel, semVaga: contam >= nivel };
}
