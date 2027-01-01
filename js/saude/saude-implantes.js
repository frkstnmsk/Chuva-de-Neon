// CHUVA DE NEON — saude-implantes (recortado do antigo abas/saude.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { el } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { escapeHtml } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { testarAdaptacaoImplante, mestreInstalarImplanteSemTeste, aplicarDanoUsoImplanteGodmode } from "./feridas-tratamento.js?v=20270101-concentracao1";
import { resumoModificadores } from "./drogas-medicamentos.js?v=20270101-concentracao1";
import { implantesContagemELimite } from "./implantes-cirurgia.js?v=20270101-concentracao1";
import { rotuloAlvo } from "../ficha/regras-atributos.js?v=20270101-concentracao1";
import { chipEstaAtivo, tomadaSlotsOcupados } from "../ficha/regras-modificadores.js?v=20270101-concentracao1";
import { subtipoContaComoImplante, slotsTomada, efeitoChip, rotuloSubtipoImplante, localMiraPorKey } from "../dados/dados-manual.js?v=20270101-concentracao1";


// =====================================================================
// Implantes/Próteses (Biomecânica) — Fases 6 e 9 do plano (ver
// plano-implantes-biomecanica.txt): painel na aba Saúde com os testes
// de adaptação pós-cirurgia (Fase 6) e, agora, o contador de limite +
// modificadores formatados (Fase 9.2/9.3). Diferente da cirurgia em si
// (Fases 4/5/7/8), essa parte NÃO precisa de um segundo personagem nem
// de confirmação do Mestre — é o próprio paciente rolando Constituição
// sozinho, direto na própria ficha, então escreve direto em
// fichas/{estado.fichaAtualId}/inventario/{itemId}/implante sem passar por
// Ação Pendente (mesmo espírito de tratarFerida em si mesmo, saude.js
// Etapa 3 — a diferença é que aqui nem precisa de listener próprio, já
// que implante mora no inventário e reaproveita o mesmo snapshot de
// estado.fichaAtual que o resto da tela usa).
// =====================================================================

// Lê os implantes já INSTALADOS (instalado:true) do inventário da
// própria estado.fichaAtual — diferente de implantesDoPacienteParaCirurgia
// (Fase 3), que lê de estado.todasAsFichasCache pra achar implantes de OUTRO
// personagem (candidato à cirurgia). Aqui é sempre a ficha aberta na
// tela (jogador vendo a própria, ou Mestre vendo a de alguém).
function implantesInstaladosDaFichaAtual() {
    const inventario = (estado.fichaAtual && estado.fichaAtual.inventario) || {};
    return Object.entries(inventario)
        .filter(([, it]) => it && it.tag === "biomecanica" && it.implante && it.implante.instalado)
        .map(([id, it]) => ({ id, ...it }));
}

// Implantes AINDA NÃO instalados da estado.fichaAtual — mesmo espírito da
// função acima, só que o inverso. Usado só pelo atalho do Mestre
// abaixo (instalar sem rolar nada): normalmente um implante
// não-instalado é só um item comum no Inventário, sem ação própria —
// a única forma de instalar é via kit de cirurgia + cenário + outro
// personagem (abrirModalCirurgiaImplante). Esse atalho existe
// EXATAMENTE pra pular tudo isso quando o Mestre quer só narrar "a
// cirurgia deu certo" sem rolar Biomecânica nem exigir cenário/kit —
// mas o fluxo normal (com as rolagens) continua existindo do mesmo
// jeito, sem nenhuma mudança.
function implantesPendentesDaFichaAtual() {
    const inventario = (estado.fichaAtual && estado.fichaAtual.inventario) || {};
    return Object.entries(inventario)
        .filter(([, it]) => it && it.tag === "biomecanica" && it.implante && !it.implante.instalado)
        .map(([id, it]) => ({ id, ...it }));
}

export function renderizarImplantes() {
    if (!el.implantesLista) return;

    if (estado.modoNpc) {
        if (el.implantesContador) el.implantesContador.innerText = "";
        el.implantesLista.innerHTML = `<p class="entity-list-empty" style="cursor:default;">NPCs ainda não entram no sistema de implantes.</p>`;
        if (el.implantesPendentesMestre) el.implantesPendentesMestre.innerHTML = "";
        return;
    }

    const implantes = implantesInstaladosDaFichaAtual();

    // Fase 9.3: contador "Implantes: X / nível do personagem" — chips
    // não entram na conta (subtipoContaComoImplante, Fase 1.4: tudo
    // menos "chip" ocupa vaga do limite).
    if (el.implantesContador) {
        const nivelPersonagem = Number(estado.fichaAtual?.dados?.nivel) || 0;
        const contam = implantes.filter(it => subtipoContaComoImplante(it.implante?.subtipo)).length;
        const acimaDoLimite = contam > nivelPersonagem;
        el.implantesContador.innerHTML = `Implantes: <strong${acimaDoLimite ? ' style="color: var(--neon-red);"' : ""}>${contam} / ${nivelPersonagem}</strong>${implantes.length !== contam ? ` <span class="hint-inline">(chips não contam)</span>` : ""}`;
    }

    if (!implantes.length) {
        el.implantesLista.innerHTML = `<p class="entity-list-empty" style="cursor:default;">Nenhum implante instalado.</p>`;
        renderizarImplantesPendentesMestre();
        return;
    }

    el.implantesLista.innerHTML = implantes.map(it => {
        const imp = it.implante;
        const nivel = Number(it.nivelTag) || 0;
        const feitos = Number(imp.testesAdaptacaoFeitos) || 0;
        const restantes = Math.max(0, nivel - feitos);
        const rejeicao = Number(imp.rejeicaoParcial) || 0;
        // Manual (pág. Biomecânica/Próteses): "irá fazer um número de
        // testes de Constituição igual ao nível da prótese, dif 10 +
        // nível da prótese". O 2× é só pro dano por uso com rejeição
        // parcial (danoUso abaixo) — não pra dificuldade do teste. Era
        // 10 + 2×nível aqui por engano, deixando a adaptação bem mais
        // difícil do que deveria.
        const dificuldadeAdaptacao = 10 + nivel;
        const danoUso = 2 * nivel;

        // Local implantado (braço/perna/mão/pé esquerdo ou direito — só
        // existe pra subtipo "membro"/"extremidade", ver
        // atualizarBlocoSubtipoImplante no modal do item) — mostrado
        // junto do badge de rejeição, que é quando a mesa mais precisa
        // saber ONDE está a prótese rejeitando (pra narrar/aplicar
        // efeito local). Implante sem local salvo (subtipo sem lado, ou
        // cadastrado antes desse campo existir) só mostra a rejeição
        // mesmo, sem o pino de local.
        const localLabel = imp.local ? localMiraPorKey(imp.local).label : null;
        const badgeRejeicao = rejeicao > 0
            ? `<span class="mod-pill negativo">⚠️ Rejeição parcial: ${rejeicao}${localLabel ? ` — 📍 ${escapeHtml(localLabel)}` : ""}</span>` : "";
        const badgeQuebrado = imp.quebrado
            ? `<span class="mod-pill negativo">💥 Quebrado</span>` : "";

        // Tomada/Chip (manual pg. 84 — ver atualizarBlocoSubtipoImplante
        // no modal de item, onde esses dois campos são preenchidos):
        // mesma informação de slots/vínculo que já aparece na lista do
        // Inventário, só que aqui, junto dos testes de adaptação, pra
        // quem só olha a aba Saúde também enxergar se o chip está de
        // fato surtindo efeito.
        let implanteTomadaChipHtml = "";
        if (imp.subtipo === "tomada") {
            const ocupados = tomadaSlotsOcupados(estado.fichaAtual.inventario, it.id);
            const slots = slotsTomada(nivel);
            implanteTomadaChipHtml = `<div class="hint">Slots de chip: ${ocupados}/${slots} ocupado(s).</div>`;
        } else if (imp.subtipo === "chip") {
            const tomadaVinculada = imp.tomadaId ? estado.fichaAtual.inventario?.[imp.tomadaId] : null;
            const ativo = chipEstaAtivo(estado.fichaAtual.inventario, it.id);
            if (!imp.tomadaId) {
                implanteTomadaChipHtml = `<div class="hint">Sem Tomada vinculada — sem efeito. Edite o item pra escolher uma.</div>`;
            } else if (!tomadaVinculada) {
                implanteTomadaChipHtml = `<div class="hint">⚠️ Tomada vinculada não existe mais no inventário.</div>`;
            } else {
                implanteTomadaChipHtml = `<div class="hint">Tomada: ${escapeHtml(tomadaVinculada.nome || "(sem nome)")} — ${ativo ? "efeito ativo ✅" : "sem vaga/inativo ⚠️"}</div>`;
            }
            // Efeito automático (manual pg. 84 — ver efeitoChip em
            // dados-manual.js): pro modificador de nível 1/2, mostra aqui
            // o valor de verdade que está entrando na conta (não fica
            // gravado em it.modificadores, é calculado na hora em
            // coletarModificadores — resumoModificadores acima não pega).
            // Pra especialização nível 3-5, só reforça que o efeito
            // exato mora no cadastro em Especializações.
            const efeitoAuto = efeitoChip(nivel);
            if (ativo && efeitoAuto?.tipo === "modificador" && imp.chipAlvo) {
                implanteTomadaChipHtml += `<div class="hint">Efeito automático: ${rotuloAlvo(imp.chipAlvo)} +${efeitoAuto.valor}.</div>`;
            } else if (efeitoAuto?.tipo === "especializacao" && imp.especializacaoPericia) {
                implanteTomadaChipHtml += `<div class="hint">Concede Especialização de nível ${efeitoAuto.valor} em ${escapeHtml(imp.especializacaoPericia)}${ativo ? "" : " (só quando o chip estiver ativo)"} — efeito exato cadastrado em Especializações.</div>`;
            }
        }

        // Fase 9.2: modificadores estruturados do item formatados igual
        // ao resto da ficha (resumoModificadores, mesma função que
        // vantagens/desvantagens/item de inventário usam).
        const resumoMods = resumoModificadores(it);
        const modificadoresHtml = resumoMods
            ? `<div class="hint">Modificadores: ${resumoMods}</div>` : "";

        // 6.1: botão "Testar adaptação" só visível pro DONO da ficha
        // (nunca pro Mestre) e só enquanto restarem tentativas.
        const botaoTestar = (!estado.isMestre && !imp.quebrado && restantes > 0)
            ? `<button type="button" class="btn-lime btn-testar-adaptacao-implante" data-implante-id="${it.id}" title="Teste de Constituição vs. dif ${dificuldadeAdaptacao} — adaptação ao implante">🧬 Testar adaptação (${feitos}/${nivel}, dif ${dificuldadeAdaptacao})</button>`
            : "";
        const avisoSemTestes = (!estado.isMestre && !imp.quebrado && restantes === 0)
            ? `<span class="hint">Testes de adaptação concluídos.</span>` : "";

        // 6.3: dano "toda vez que usar a prótese" com rejeição parcial —
        // fica como botão MANUAL do Mestre (sem gatilho automático, não
        // dá pra saber sozinho quando o jogador "usou" a prótese numa
        // ação). Direto na cena, sem Ação Pendente (o Mestre já É a
        // confirmação).
        const botaoDanoUso = (estado.isMestre && rejeicao > 0)
            ? `<button type="button" class="btn-ghost btn-dano-uso-implante" data-implante-id="${it.id}" data-implante-nome="${escapeHtml(it.nome)}" data-dano="${danoUso}" title="Dano manual de uso com rejeição parcial — aplique toda vez que o jogador usar esta prótese na cena">⚡ Aplicar dano de uso (${danoUso})</button>`
            : "";

        const historico = [...(imp.historico || [])].sort((a, b) => (a.em || 0) - (b.em || 0));
        const historicoHtml = historico.length
            ? `<details class="ferida-historico">
                <summary>Histórico (${historico.length})</summary>
                <ul>${historico.map(h => `<li>${escapeHtml(h.tipo || "")}${h.por ? ` — ${escapeHtml(h.por)}` : ""}: ${escapeHtml(h.resultado || "")}</li>`).join("")}</ul>
               </details>`
            : "";

        return `
        <div class="ferida-card implante-card" data-implante-id="${it.id}">
            <div class="ferida-topo">
                <span class="ferida-tipo">${escapeHtml(it.nome)}${imp.subtipo ? ` — ${escapeHtml(rotuloSubtipoImplante(imp.subtipo))}` : ""}</span>
                <span class="mod-pill tag">Nível ${nivel}</span>
                ${badgeRejeicao}${badgeQuebrado}
            </div>
            <div class="hint">Testes de adaptação: ${feitos}/${nivel} feito(s)${restantes > 0 ? ` — ${restantes} restante(s)` : ""}.</div>
            ${implanteTomadaChipHtml}
            ${modificadoresHtml}
            ${imp.funcoesEspeciais ? `<div class="hint">Funções especiais: ${escapeHtml(imp.funcoesEspeciais)}</div>` : ""}
            <div class="ferida-acoes">${botaoTestar}${avisoSemTestes}${botaoDanoUso}</div>
            ${historicoHtml}
        </div>`;
    }).join("");

    if (!estado.isMestre) {
        el.implantesLista.querySelectorAll(".btn-testar-adaptacao-implante").forEach(btn => {
            btn.addEventListener("click", () => testarAdaptacaoImplante(btn.dataset.implanteId));
        });
    } else {
        el.implantesLista.querySelectorAll(".btn-dano-uso-implante").forEach(btn => {
            btn.addEventListener("click", () => aplicarDanoUsoImplanteGodmode(btn.dataset.implanteId, btn.dataset.implanteNome, Number(btn.dataset.dano) || 0));
        });
    }

    renderizarImplantesPendentesMestre();
}

// Atalho do Mestre: instala um implante que ainda está no inventário
// sem instalado:true, SEM passar pela rolagem de Biomecânica do
// instalador nem pelos testes de adaptação (Constituição) do paciente
// — os dois ficam marcados como já resolvidos direto (mesmo espírito
// do botão de dano de uso: "Direto na cena, sem Ação Pendente, o
// Mestre já É a confirmação"). O fluxo normal com kit de
// cirurgia+cenário+rolagens (abrirModalCirurgiaImplante,
// resolverInstalarImplante/testarAdaptacaoImplante) continua existindo
// sem nenhuma mudança — isso aqui é só uma porta extra pro Mestre
// narrar "a cirurgia deu certo" sem rolar nada. Só visível/disponível
// pro Mestre (o painel de Implantes inteiro só existe fora do modo
// NPC — ver renderizarImplantes).
function renderizarImplantesPendentesMestre() {
    if (!el.implantesPendentesMestre) return;
    if (!estado.isMestre) { el.implantesPendentesMestre.innerHTML = ""; return; }

    const pendentes = implantesPendentesDaFichaAtual();
    if (!pendentes.length) { el.implantesPendentesMestre.innerHTML = ""; return; }

    const { contam, nivel } = implantesContagemELimite(estado.fichaAtual);

    el.implantesPendentesMestre.innerHTML = `
        <div class="eyebrow" style="margin-top:10px;">Implantes aguardando cirurgia (${pendentes.length})</div>
        ${pendentes.map(it => {
            const nivelImp = Number(it.nivelTag) || 0;
            const contaPraLimite = subtipoContaComoImplante(it.implante?.subtipo);
            const semVaga = contaPraLimite && (contam >= nivel);
            return `
            <div class="ferida-card implante-card" data-implante-pendente-id="${it.id}">
                <div class="ferida-topo">
                    <span class="ferida-tipo">${escapeHtml(it.nome)}${it.implante?.subtipo ? ` — ${escapeHtml(rotuloSubtipoImplante(it.implante.subtipo))}` : ""}</span>
                    <span class="mod-pill tag">Nível ${nivelImp}</span>
                </div>
                <div class="hint">Ainda não instalado.${semVaga ? " ⚠️ Personagem já está no limite de implantes." : ""}</div>
                <div class="ferida-acoes">
                    <button type="button" class="btn-lime btn-instalar-sem-teste-mestre" data-implante-id="${it.id}" title="Instala direto — sem rolar Biomecânica nem exigir testes de Constituição do paciente">⚡ Instalar sem testes (Mestre)</button>
                </div>
            </div>`;
        }).join("")}
    `;

    el.implantesPendentesMestre.querySelectorAll(".btn-instalar-sem-teste-mestre").forEach(btn => {
        btn.addEventListener("click", () => mestreInstalarImplanteSemTeste(btn.dataset.implanteId));
    });
}
