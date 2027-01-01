// CHUVA DE NEON — cenario-perseguicao (recortado do antigo abas/cenario.js)
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { escapeHtml } from "../ficha/tela-geral.js?v=20270101-concentracao1";
import { pontosPorResultadoTesteFuga } from "../veiculos/regras-veiculos-uso.js?v=20270101-concentracao1";
import { bairroPerseguicao, tabelaPontuacaoFugaCadastrada, listarBairrosPerseguicao, escalaVeiculo, ATRIBUTOS_VEICULO, TIPOS_VEICULO } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { adicionarVeiculoCenario } from "../mestre/banco-cenarios.js?v=20270101-concentracao1";
import { iniciarPerseguicao, encerrarPerseguicao, avancarVoltaManualPerseguicao, registrarPontosPerseguicao, registrarTentativaRotaFugaPerseguicao, removerParticipantePerseguicao } from "../mestre/banco-perseguicao.js?v=20270101-concentracao1";


// Botão "Iniciar Corrida/Perseguição" (só aparece com 2+ veículos no
// cenário, exatamente o gatilho pedido no plano original), OU o status
// da perseguição já em andamento nesse cenário + "Encerrar" — inclui o
// contador de rotas de fuga (Fase 7c), o anúncio do vencedor quando a
// corrida já acabou (Fase 7d) e, por participante, um lançamento manual
// de teste/rota de fuga (Fase 7e) — o único jeito de pontuar por um NPC,
// já que os botões de "Perseguição em andamento" da aba Cenário
// (renderizarCenarios) só existem pro jogador dono da própria ficha. O
// nó só é zerado quando o Mestre clica "Encerrar Perseguição" — a
// corrida acabada não se limpa sozinha.
export function montarSecaoPerseguicaoCenario(detalhe, cenario, veiculos) {
    const secao = document.createElement("div");
    secao.className = "section-header";
    secao.innerText = "Corrida / Perseguição";
    detalhe.appendChild(secao);

    const perseguicaoDesteCenario = estado.perseguicaoAtivaCache.ativo && estado.perseguicaoAtivaCache.cenarioId === cenario.id;

    // Já rolando uma perseguição em OUTRO cenário — nó singleton por
    // mesa (mesmo espírito de combateAtivo), então não dá pra iniciar
    // outra aqui até a primeira ser encerrada.
    if (estado.perseguicaoAtivaCache.ativo && !perseguicaoDesteCenario) {
        const aviso = document.createElement("p");
        aviso.className = "hint";
        aviso.innerText = "Já existe uma perseguição em andamento em outro cenário — encerre-a antes de iniciar uma nova.";
        detalhe.appendChild(aviso);
        return;
    }

    if (perseguicaoDesteCenario) {
        const bairro = bairroPerseguicao(estado.perseguicaoAtivaCache.bairro);
        const card = document.createElement("div");
        card.className = "npc-card";
        card.style.flexDirection = "column";
        card.style.alignItems = "stretch";
        const voltas = estado.perseguicaoAtivaCache.voltasNecessarias;
        const rotasFuga = estado.perseguicaoAtivaCache.rotasFuga || { perseguido: 0, perseguidor: 0 };
        const resultadoFinal = estado.perseguicaoAtivaCache.resultadoFinal;
        const resultadoFinalHtml = resultadoFinal
            ? `<span class="entity-sub" style="color:var(--lime,#a6e22e);"><strong>🏁 Corrida encerrada</strong> — ${resultadoFinal.vencedor === "empate" ? "empate" : `venceu ${resultadoFinal.vencedor === "perseguido" ? "o(s) perseguido(s)" : "o(s) perseguidor(es)"}`} (${resultadoFinal.pontosPerseguido} perseguido x ${resultadoFinal.pontosPerseguidor} perseguidor) — clique "Encerrar Perseguição" quando quiser.</span>`
            : "";
        card.innerHTML = `<strong>🏁 ${escapeHtml(bairro ? bairro.label : estado.perseguicaoAtivaCache.bairro)}</strong>
            <span class="entity-sub">Volta ${estado.perseguicaoAtivaCache.voltaAtual || 1}${voltas ? ` de ${voltas}` : " (nº de voltas ainda não cadastrado pro bairro — ver dados-manual.js)"}</span>
            <span class="entity-sub">Rotas de fuga encontradas (Fase 7c, -2 pontos pro lado adversário cada) — 🏎️ Perseguido: ${Number(rotasFuga.perseguido) || 0} · 🚨 Perseguidor: ${Number(rotasFuga.perseguidor) || 0}</span>
            ${resultadoFinalHtml}`;
        const listaParticipantes = document.createElement("div");
        listaParticipantes.style.marginTop = "8px";
        Object.entries(estado.perseguicaoAtivaCache.participantes || {}).forEach(([pid, p]) => {
            const linhaWrap = document.createElement("div");
            linhaWrap.style.marginTop = "4px";

            const linha = document.createElement("div");
            linha.style.display = "flex";
            linha.style.justifyContent = "space-between";
            linha.style.alignItems = "center";
            linha.innerHTML = `<span>${p.lado === "perseguidor" ? "🚨" : "🏎️"} ${escapeHtml(p.nome)} <span class="entity-sub">(${p.lado} · ${Number(p.pontos) || 0} ponto(s))${p.agiuNestaVolta ? " · ✅ já testou" : " · ⏳ aguardando"}</span></span>`;
            const btnRemover = document.createElement("button");
            btnRemover.className = "btn-red"; btnRemover.type = "button"; btnRemover.innerText = "Remover";
            btnRemover.addEventListener("click", async () => { await removerParticipantePerseguicao(pid); toast("Piloto removido da perseguição."); });
            linha.appendChild(btnRemover);
            linhaWrap.appendChild(linha);

            // Fase 7e: ação manual do Mestre — registra o resultado de um
            // teste (Testar Dirigir Veículos ou Rota de Fuga) EM NOME
            // deste participante. Indispensável pra NPCs (tipo:"npc"),
            // que não têm como usar os botões de "Perseguição em
            // andamento" da aba Cenário (esses só aparecem pro jogador
            // dono da própria ficha, ver renderizarCenarios) — mas
            // funciona pra qualquer participante, inclusive um jogador
            // ausente da mesa naquela rodada. O Mestre digita o
            // resultado já pronto (d20 + modificador, decidido/rolado
            // fora do app ou combinado na mesa) — não recalcula perícia
            // nenhuma, é puramente um "lançamento manual" no mesmo
            // espírito do campo de dano manual de veículo. Só aparece
            // enquanto o participante ainda não agiu nesta volta e a
            // corrida não tiver acabado.
            if (!p.agiuNestaVolta && !resultadoFinal) {
                const acaoManual = document.createElement("div");
                acaoManual.style.display = "flex";
                acaoManual.style.gap = "4px";
                acaoManual.style.flexWrap = "wrap";
                acaoManual.style.marginTop = "2px";
                acaoManual.style.marginBottom = "4px";

                const inputResultado = document.createElement("input");
                inputResultado.type = "number";
                inputResultado.placeholder = "Resultado (d20+mod)";
                inputResultado.style.width = "150px";
                acaoManual.appendChild(inputResultado);

                const btnTestar = document.createElement("button");
                btnTestar.className = "btn-lime"; btnTestar.type = "button";
                btnTestar.innerText = "🎲 Registrar Teste";
                btnTestar.title = "Converte o resultado em pontos da volta (Testar Dirigir Veículos), igual ao botão do jogador.";
                btnTestar.addEventListener("click", async () => {
                    if (!tabelaPontuacaoFugaCadastrada()) { toast("Tabela de pontuação da perseguição ainda não cadastrada.", "erro"); return; }
                    const valor = Number(inputResultado.value);
                    if (!Number.isFinite(valor)) { toast("Digite o resultado do teste (d20 + modificador).", "erro"); return; }
                    const pontos = pontosPorResultadoTesteFuga(valor);
                    if (pontos === null) { toast("Resultado fora de qualquer faixa cadastrada — nenhum ponto aplicado.", "erro"); return; }
                    try {
                        await registrarPontosPerseguicao(pid, pontos, valor, "Mestre");
                        toast(`+${pontos} ponto(s) pra ${p.nome} (resultado ${valor}).`, pontos > 0 ? "ok" : "erro");
                    } catch (err) {
                        console.error(err);
                        toast(err && err.message ? err.message : "Falha ao registrar teste.", "erro");
                    }
                });
                acaoManual.appendChild(btnTestar);

                const btnRotaSucesso = document.createElement("button");
                btnRotaSucesso.className = "btn-ghost"; btnRotaSucesso.type = "button";
                btnRotaSucesso.innerText = "🏃 Rota de fuga: achou";
                btnRotaSucesso.title = "Abre mão da pontuação da volta — soma 1 rota de fuga encontrada pro lado deste piloto (-2 pontos pro lado adversário no total final).";
                btnRotaSucesso.addEventListener("click", async () => {
                    const valor = Number(inputResultado.value) || 0;
                    try {
                        await registrarTentativaRotaFugaPerseguicao(pid, true, valor);
                        toast(`${p.nome} encontrou uma rota de fuga — abriu mão da pontuação da volta.`, "ok");
                    } catch (err) {
                        console.error(err);
                        toast(err && err.message ? err.message : "Falha ao registrar rota de fuga.", "erro");
                    }
                });
                acaoManual.appendChild(btnRotaSucesso);

                const btnRotaFalha = document.createElement("button");
                btnRotaFalha.className = "btn-ghost"; btnRotaFalha.type = "button";
                btnRotaFalha.innerText = "🏃 Rota de fuga: não achou";
                btnRotaFalha.addEventListener("click", async () => {
                    const valor = Number(inputResultado.value) || 0;
                    try {
                        await registrarTentativaRotaFugaPerseguicao(pid, false, valor);
                        toast(`${p.nome} não encontrou uma rota de fuga — abriu mão da pontuação da volta mesmo assim.`, "erro");
                    } catch (err) {
                        console.error(err);
                        toast(err && err.message ? err.message : "Falha ao registrar rota de fuga.", "erro");
                    }
                });
                acaoManual.appendChild(btnRotaFalha);

                linhaWrap.appendChild(acaoManual);
            }

            listaParticipantes.appendChild(linhaWrap);
        });
        card.appendChild(listaParticipantes);

        const linhaBotoes = document.createElement("div");
        linhaBotoes.style.display = "flex";
        linhaBotoes.style.gap = "6px";
        linhaBotoes.style.marginTop = "8px";

        // Override manual — avança a volta mesmo que nem todo mundo
        // tenha testado (ex.: jogador ausente naquela rodada). Some
        // depois que a corrida já acabou (resultadoFinal) — nesse ponto
        // só falta o Mestre encerrar, não faz mais sentido avançar volta.
        if (!resultadoFinal) {
            const btnAvancar = document.createElement("button");
            btnAvancar.className = "btn-ghost"; btnAvancar.type = "button"; btnAvancar.innerText = "Avançar volta manualmente";
            btnAvancar.addEventListener("click", async () => {
                await avancarVoltaManualPerseguicao();
                toast("Volta avançada manualmente.");
            });
            linhaBotoes.appendChild(btnAvancar);
        }

        const btnEncerrar = document.createElement("button");
        btnEncerrar.className = "btn-red"; btnEncerrar.type = "button"; btnEncerrar.innerText = "Encerrar Perseguição";
        btnEncerrar.addEventListener("click", async () => {
            if (!confirm("Encerrar a perseguição? Essa ação não pode ser desfeita.")) return;
            await encerrarPerseguicao();
            toast("Perseguição encerrada.");
        });
        linhaBotoes.appendChild(btnEncerrar);
        card.appendChild(linhaBotoes);
        detalhe.appendChild(card);
        return;
    }

    const veiculosCount = Object.keys(veiculos || {}).length;
    if (veiculosCount < 2) {
        const aviso = document.createElement("p");
        aviso.className = "hint";
        aviso.innerText = "Precisa de pelo menos 2 veículos no cenário pra iniciar uma corrida/perseguição.";
        detalhe.appendChild(aviso);
        return;
    }

    const btnAbrirForm = document.createElement("button");
    btnAbrirForm.className = "btn-lime"; btnAbrirForm.type = "button"; btnAbrirForm.innerText = "🏁 Iniciar Corrida/Perseguição";
    const areaForm = document.createElement("div");
    areaForm.style.display = "none";
    areaForm.style.marginTop = "8px";
    detalhe.append(btnAbrirForm, areaForm);
    btnAbrirForm.addEventListener("click", () => {
        areaForm.style.display = areaForm.style.display === "none" ? "block" : "none";
        if (areaForm.style.display === "block" && !areaForm.hasChildNodes()) {
            montarFormularioIniciarPerseguicao(areaForm, cenario, veiculos);
        }
    });
}

// Mini-formulário: escolher bairro + pra cada veículo presente, quem
// pilota (sugerido a partir de cenario.participantes, ver plano) e de
// que lado (perseguido/perseguidor). "Nenhum piloto" descarta aquele
// veículo da perseguição (ex.: veículo do formato antigo, sem dono,
// parado em cena, que não vai entrar na corrida).
function montarFormularioIniciarPerseguicao(area, cenario, veiculos) {
    const participantesCenario = cenario.participantes || {};

    const selectBairro = document.createElement("select");
    listarBairrosPerseguicao().forEach(b => {
        const opt = document.createElement("option");
        opt.value = b.key; opt.innerText = b.label;
        selectBairro.appendChild(opt);
    });
    const linhaBairro = document.createElement("div");
    linhaBairro.style.display = "flex"; linhaBairro.style.gap = "6px"; linhaBairro.style.alignItems = "center";
    linhaBairro.innerHTML = "<span>Bairro:</span>";
    linhaBairro.appendChild(selectBairro);
    area.appendChild(linhaBairro);

    const linhasPorVeiculo = [];
    Object.entries(veiculos).forEach(([veiculoId, entry], idx) => {
        let nomeVeiculo = entry.nome || "(sem nome)";
        if (entry.origem === "jogador") {
            const fichaDona = estado.todasAsFichasCache[entry.fichaId];
            const vReal = fichaDona && fichaDona.veiculos && fichaDona.veiculos[entry.veiculoId];
            nomeVeiculo = vReal ? (vReal.nome || "(sem nome)") : "(veículo removido pelo dono)";
        }

        const linha = document.createElement("div");
        linha.style.display = "flex"; linha.style.gap = "6px"; linha.style.alignItems = "center"; linha.style.flexWrap = "wrap";
        linha.style.marginTop = "6px";

        const label = document.createElement("span");
        label.innerText = `🚗 ${nomeVeiculo}:`;
        linha.appendChild(label);

        const selectPiloto = document.createElement("select");
        selectPiloto.innerHTML = '<option value="">-- não participa --</option>';
        Object.entries(participantesCenario).forEach(([pid, p]) => {
            const opt = document.createElement("option");
            opt.value = pid; opt.innerText = p.nome;
            selectPiloto.appendChild(opt);
        });
        linha.appendChild(selectPiloto);

        const selectLado = document.createElement("select");
        selectLado.innerHTML = '<option value="perseguido">perseguido</option><option value="perseguidor">perseguidor</option>';
        // Alterna o default entre os dois lados por veículo, só pra dar
        // um ponto de partida razoável (Mestre ajusta à vontade).
        if (idx % 2 === 1) selectLado.value = "perseguidor";
        linha.appendChild(selectLado);

        area.appendChild(linha);
        linhasPorVeiculo.push({ veiculoId, selectPiloto, selectLado });
    });

    const btnConfirmar = document.createElement("button");
    btnConfirmar.className = "btn-lime"; btnConfirmar.type = "button"; btnConfirmar.innerText = "Confirmar e iniciar";
    btnConfirmar.style.marginTop = "10px";
    btnConfirmar.addEventListener("click", async () => {
        const participantesEntrada = linhasPorVeiculo
            .filter(l => l.selectPiloto.value)
            .map(l => {
                const p = participantesCenario[l.selectPiloto.value];
                return { tipo: p.tipo, refId: p.refId, nome: p.nome, veiculoId: l.veiculoId, lado: l.selectLado.value };
            });
        try {
            await iniciarPerseguicao(cenario.id, selectBairro.value, participantesEntrada);
            toast("Perseguição iniciada.");
        } catch (err) {
            console.error(err);
            toast(err && err.message ? err.message : "Falha ao iniciar perseguição.", "erro");
        }
    });
    area.appendChild(btnConfirmar);
}

// Formulário compacto pra criar um veículo direto num cenário — reaproveita
// os mesmos dados de ATRIBUTOS_VEICULO/TIPOS_VEICULO/escalaVeiculo já
// usados no modal de veículo da ficha, só que grava em
// cenarios/{id}/veiculos em vez de fichas/{id}/veiculos (ver
// adicionarVeiculoCenario em mestre.js, que já fixa trancado:true e
// semChave:true na escrita).
export function montarFormularioVeiculoCenario(area, cenarioId) {
    const inputNome = document.createElement("input");
    inputNome.type = "text";
    inputNome.placeholder = "Nome do veículo (ex: Quadra Vermelha)";
    area.appendChild(inputNome);

    const selectTipo = document.createElement("select");
    selectTipo.innerHTML = TIPOS_VEICULO.map(t => `<option value="${t.key}">${escapeHtml(t.label)}</option>`).join("");
    area.appendChild(selectTipo);

    const gridAtributos = document.createElement("div");
    gridAtributos.className = "grid-atributos";
    const selectsAtributo = {};
    ATRIBUTOS_VEICULO.forEach(chave => {
        const escala = escalaVeiculo(chave);
        const campo = document.createElement("div");
        campo.className = "modal-field";
        const label = document.createElement("label");
        label.innerText = escala.label;
        const select = document.createElement("select");
        select.innerHTML = escala.niveis.map((n, i) => `<option value="${i}">${i} — ${escapeHtml(n.efeito || "")}</option>`).join("");
        selectsAtributo[chave] = select;
        campo.append(label, select);
        gridAtributos.appendChild(campo);
    });
    area.appendChild(gridAtributos);

    const btnSalvar = document.createElement("button");
    btnSalvar.className = "btn-lime"; btnSalvar.type = "button"; btnSalvar.innerText = "Salvar veículo";
    btnSalvar.addEventListener("click", async () => {
        if (!inputNome.value.trim()) { toast("Dê um nome ao veículo.", "erro"); return; }
        const atributos = {};
        ATRIBUTOS_VEICULO.forEach(chave => { atributos[chave] = Number(selectsAtributo[chave].value) || 0; });
        await adicionarVeiculoCenario(cenarioId, { nome: inputNome.value.trim(), tipo: selectTipo.value, atributos });
        toast("Veículo adicionado ao cenário.");
    });
    area.appendChild(btnSalvar);
}
