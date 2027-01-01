// CHUVA DE NEON — manobras-aba (recortado do antigo abas/combate.js)
import { estado } from "../base/estado.js?v=20270101-aparar1";
import { el, toast } from "../base/elementos-tela.js?v=20270101-aparar1";
import { escapeHtml, modificadoresAtuais, penalidadeEnergiaParaPericia, penalidadeTestesAtual, penalidadeEnergiaPara } from "../ficha/tela-geral.js?v=20270101-aparar1";
import { tentarContraAtaqueDoAparar } from "../inventario/usar-item.js?v=20270101-aparar1";
import { rolarComPossibilidadeDeOcasionais } from "../pericias/ocasiao-especial.js?v=20270101-aparar1";
import { abrirModalArremessar, abrirModalQuebrarOssosJJ, abrirModalSelecionarAlvo, abrirModalSelecionarAlvoAgarrar, abrirModalSelecionarAlvoDelimitar, abrirModalSelecionarAlvoDerrubar, abrirModalSelecionarAlvoDesarmar, abrirModalSelecionarAlvoImobilizar, abrirModalSelecionarAlvoImobilizarJJ, abrirModalSelecionarAlvoRetomar } from "./selecao-alvos.js?v=20270101-aparar1";
import { avaliarReacaoPendente, combateTemParticipantes, pidDaFichaAberta } from "./turnos-travas.js?v=20270101-aparar1";
import { executarManobraEsquivar } from "../pericias/rolagem-testes.js?v=20270101-aparar1";
import { atributoPrimarioEfetivo, somaModificadoresPara } from "../ficha/regras-modificadores.js?v=20270101-aparar1";
import { calcularDanoDesarmado } from "./regras-ataque.js?v=20270101-aparar1";
import { calcularTotalPericia } from "../saude/regras-estado.js?v=20270101-aparar1";
import { MANOBRAS_COMBATE, MANOBRA_ARREMESSAR_CQC, MANOBRA_IMOBILIZAR_CQC, MANOBRA_IMOBILIZAR_JIUJITSU, MANOBRA_QUEBRAR_OSSOS_JIUJITSU, bonusCQCDesarmar, bonusEsquivaBoxe, calcularEspecificidadeGolpe, ehGolpeDesarmadoComDano } from "../dados/dados-manual.js?v=20270101-aparar1";


// Manobras de combate (lista fixa do manual). Cada perícia listada na
// manobra que o jogador de fato possui na ficha vira um botão — clicar
// nela rola d20 + o total daquela perícia e registra no Log de Dados.
// Perícias que o jogador não tem ficam só como texto (não clicáveis).
export function renderizarManobrasCombate() {
    if (!el.listaManobrasCombate) return;
    const modificadoresPlanos = modificadoresAtuais();
    el.listaManobrasCombate.innerHTML = "";

    // "Arremessar" (CQC nível 3+) e "Imobilizar" (CQC nível 4+) não são
    // manobras "de qualquer perícia" do manual — são exclusivas de quem
    // tem o nível, por isso só entram na lista quando o personagem
    // atende o requisito (ver MANOBRA_ARREMESSAR_CQC/MANOBRA_IMOBILIZAR_CQC
    // em dados-manual.js).
    const entradaCQCLista = Object.entries(estado.fichaAtual.pericias || {}).find(([, p]) => p.nome === "CQC");
    const nivelCQCLista = entradaCQCLista ? (Number(entradaCQCLista[1].nivel) || 0) : 0;
    // Mesma ideia acima, pra Jiu Jitsu (manual pg. 22 — ver
    // MANOBRA_IMOBILIZAR_JIUJITSU/MANOBRA_QUEBRAR_OSSOS_JIUJITSU em
    // dados-manual.js): "Imobilizar (Jiu Jitsu)" nível 2+, "Quebrar
    // ossos" nível 4+.
    const entradaJJLista = Object.entries(estado.fichaAtual.pericias || {}).find(([, p]) => p.nome === "Jiu Jitsu");
    const nivelJJLista = entradaJJLista ? (Number(entradaJJLista[1].nivel) || 0) : 0;
    const manobrasParaExibir = [...MANOBRAS_COMBATE];
    if (nivelCQCLista >= 3) manobrasParaExibir.push(MANOBRA_ARREMESSAR_CQC);
    if (nivelCQCLista >= 4) manobrasParaExibir.push(MANOBRA_IMOBILIZAR_CQC);
    if (nivelJJLista >= 2) manobrasParaExibir.push(MANOBRA_IMOBILIZAR_JIUJITSU);
    if (nivelJJLista >= 4) manobrasParaExibir.push(MANOBRA_QUEBRAR_OSSOS_JIUJITSU);

    manobrasParaExibir.forEach(m => {
        const li = document.createElement("li");

        // "Esquivar" não usa uma perícia treinável — é Agilidade (o
        // atributo secundário) contra a pontuação do ataque sofrido.
        // Por isso tem um botão fixo próprio em vez de percorrer
        // m.pericias (que ficaria em branco/"Sem Perícia", já que
        // "Agilidade" nunca bate com o nome de nenhuma perícia
        // cadastrada) e sem o fallback "Sem Perícia" (não existe
        // "Agilidade destreinada" — todo personagem tem o atributo).
        const ehEsquivar = m.nome === "Esquivar";
        // "Arremessar" também não tem fallback "Sem Perícia" — é
        // exclusiva de CQC nível 3+, não existe "versão destreinada".
        const ehArremessar = m.nome === "Arremessar";
        // "Imobilizar" também não tem fallback "Sem Perícia" — é
        // exclusiva de CQC nível 4+, não existe "versão destreinada".
        const ehImobilizar = m.nome === "Imobilizar";
        // "Imobilizar (Jiu Jitsu)" — exclusiva de Jiu Jitsu nível 2+
        // (manual: "usuário pode escolher entre usar a perícia Jiu
        // Jitsu, Força ou Destreza"), por isso 3 botões em vez de 1.
        const ehImobilizarJJ = m.nome === "Imobilizar (Jiu Jitsu)";
        // "Quebrar ossos" — exclusiva de Jiu Jitsu nível 4+, sem
        // rolagem (automática contra quem já está Imobilizado por você).
        const ehQuebrarOssosJJ = m.nome === "Quebrar ossos";
        const periciasHtml = ehEsquivar
            ? `<button type="button" class="btn-pericia-golpe" data-pericia-golpe="Agilidade" data-quick-key="manobra:${escapeHtml(m.nome)}:Agilidade" title="Rolar d20 + Agilidade">Agilidade 🎲</button>`
            : (ehArremessar || ehImobilizar)
            ? `<button type="button" class="btn-pericia-golpe" data-pericia-golpe="CQC" data-quick-key="manobra:${escapeHtml(m.nome)}:CQC" title="Rolar d20 + CQC">CQC 🎲</button>`
            : ehImobilizarJJ
            ? `<button type="button" class="btn-pericia-golpe" data-pericia-golpe="Jiu Jitsu" data-quick-key="manobra:${escapeHtml(m.nome)}:Jiu Jitsu" title="Rolar d20 + Jiu Jitsu">Jiu Jitsu 🎲</button>
               <button type="button" class="btn-pericia-golpe" data-pericia-golpe="Força" data-quick-key="manobra:${escapeHtml(m.nome)}:Força" title="Rolar d20 + Força">Força 🎲</button>
               <button type="button" class="btn-pericia-golpe" data-pericia-golpe="Destreza" data-quick-key="manobra:${escapeHtml(m.nome)}:Destreza" title="Rolar d20 + Destreza">Destreza 🎲</button>`
            : ehQuebrarOssosJJ
            ? `<button type="button" class="btn-pericia-golpe" data-pericia-golpe="Quebrar Ossos" data-quick-key="manobra:${escapeHtml(m.nome)}:Quebrar Ossos" title="Aplicar dano automático de Quebrar ossos">Quebrar ossos 🦴</button>`
            : m.pericias.map(nomePericia => {
                const entrada = Object.entries(estado.fichaAtual.pericias || {}).find(([, p]) => p.nome === nomePericia);
                if (!entrada) return `<span class="manobra-pericia-texto">${escapeHtml(nomePericia)}</span>`;
                return `<button type="button" class="btn-pericia-golpe" data-pericia-golpe="${escapeHtml(nomePericia)}" data-quick-key="manobra:${escapeHtml(m.nome)}:${escapeHtml(nomePericia)}" title="Rolar d20 + ${nomePericia}">${escapeHtml(nomePericia)} 🎲</button>`;
            }).join(", ") + ` <button type="button" class="btn-pericia-golpe btn-ghost" data-pericia-golpe="Sem Perícia" data-quick-key="manobra:${escapeHtml(m.nome)}:Sem Perícia" title="Rolar sem perícia treinada (-1 fixo)">Sem Perícia 🎲</button>`;

        // Boxe dá bônus passivo pra esquivar desarmado (+2) e contra
        // armas brancas (+1) — manual pg. 22. Aqui é o texto informativo;
        // a soma na rolagem é feita em executarManobraEsquivar (ficha.js).
        let efeitoTexto = m.efeito;
        if (m.nome === "Esquivar") {
            const entradaBoxe = Object.entries(estado.fichaAtual.pericias || {}).find(([, p]) => p.nome === "Boxe");
            const bonus = entradaBoxe ? bonusEsquivaBoxe(entradaBoxe[1].nivel) : null;
            if (bonus) {
                efeitoTexto += ` · Bônus de Boxe: +${bonus.desarmado} vs. golpe desarmado, +${bonus.armaBranca} vs. arma branca`;
            }
        }
        if (m.nome === "Desarmar") {
            const entradaCQC = Object.entries(estado.fichaAtual.pericias || {}).find(([, p]) => p.nome === "CQC");
            const nivelCQC = entradaCQC ? (Number(entradaCQC[1].nivel) || 0) : 0;
            const bonusCQC = bonusCQCDesarmar(nivelCQC);
            if (bonusCQC) {
                efeitoTexto += ` · CQC nível ${nivelCQC}: +${bonusCQC} rolando com CQC`;
            }
        }

        li.innerHTML = `
            <div class="entity-main">
                <span class="entity-nome">${escapeHtml(m.nome)}</span>
                <span class="entity-sub manobra-pericias-linha">${periciasHtml} · dif.: ${escapeHtml(m.dificuldade)}</span>
                <span class="entity-sub">${escapeHtml(efeitoTexto)}</span>
            </div>
            <span class="manobra-alcance">${escapeHtml(m.alcance)}</span>
        `;

        li.querySelectorAll("[data-pericia-golpe]").forEach(btn => {
            btn.addEventListener("click", async (e) => {
                e.stopPropagation();

                // Com um golpe esperando resposta, "Aparar"/"Esquivar" da
                // lista NÃO podem rolar dado solto (não valeria pro golpe):
                // reabre a janela de reação, que é onde a rolagem conta.
                const reacao = estado.combateAtivoCache?.reacaoPendente;
                if ((m.nome === "Aparar" || ehEsquivar) && reacao && reacao.participanteId === pidDaFichaAberta()) {
                    estado.reacaoModalDispensada = null;
                    avaliarReacaoPendente();
                    toast(`Você está sendo atacado: role o ${m.nome} pela janela do golpe.`, "erro");
                    return;
                }

                if (ehEsquivar) {
                    await executarManobraEsquivar(modificadoresPlanos);
                    return;
                }

                // Imobilizar (Jiu Jitsu) — nível 2+ (manual: "usuário
                // pode escolher entre usar a perícia Jiu Jitsu, Força ou
                // Destreza"). Força/Destreza são ATRIBUTOS puros, não
                // batem com nenhuma entrada de estado.fichaAtual.pericias, por
                // isso trata antes do lookup/early-return padrão logo
                // abaixo (que mataria o clique nesses dois botões).
                if (ehImobilizarJJ) {
                    if (!combateTemParticipantes()) {
                        toast("Imobilizar (Jiu Jitsu) precisa de um combate com participantes cadastrado.", "erro");
                        return;
                    }
                    const nomeBase = btn.dataset.periciaGolpe;
                    let modificador;
                    if (nomeBase === "Jiu Jitsu") {
                        const entradaJJ = Object.entries(estado.fichaAtual.pericias || {}).find(([, p]) => p.nome === "Jiu Jitsu");
                        if (!entradaJJ) return;
                        modificador = calcularTotalPericia(entradaJJ[1], estado.fichaAtual.dados, modificadoresPlanos, penalidadeTestesAtual() + penalidadeEnergiaParaPericia("Jiu Jitsu")).total;
                    } else {
                        const atributo = nomeBase === "Força" ? "forca" : "destreza";
                        // Mesmo buraco do botão 🎲 de atributo primário (ver
                        // montarGridsEstaticas em ficha.js): Força/Destreza
                        // aqui são o atributo cru, então precisam do ajuste
                        // geral "atributo:X" também — sem isso, droga ativa
                        // ou vantagem que mexe em Força/Destreza não
                        // influenciava esse Imobilizar de jeito nenhum.
                        const ajusteAtributo = somaModificadoresPara(`atributo:${atributo}`, modificadoresPlanos);
                        modificador = (Number(estado.fichaAtual.dados[atributo]) || 0) + ajusteAtributo + penalidadeTestesAtual() + penalidadeEnergiaPara("fisica");
                    }
                    abrirModalSelecionarAlvoImobilizarJJ(nomeBase, modificador, nivelJJLista);
                    return;
                }

                // Quebrar ossos (Jiu Jitsu nível 4+) — sem rolagem, só
                // precisa de um alvo já Imobilizado por você (ver
                // abrirModalQuebrarOssosJJ).
                if (ehQuebrarOssosJJ) {
                    abrirModalQuebrarOssosJJ(null, nivelJJLista);
                    return;
                }

                const nomePericia = btn.dataset.periciaGolpe;
                const semPericia = nomePericia === "Sem Perícia";
                const entrada = semPericia ? null : Object.entries(estado.fichaAtual.pericias || {}).find(([, p]) => p.nome === nomePericia);
                if (!semPericia && !entrada) return;

                // Agarrar (manual): teste vs. "10 + Força do alvo", sem
                // dano — resolve num fluxo próprio (resolverAgarrar), não
                // no de dano/Esquiva-Bloqueio-Aparar que vale pro resto
                // das manobras.
                if (m.nome === "Agarrar") {
                    if (!combateTemParticipantes()) {
                        toast("Agarrar precisa de um combate com participantes cadastrado.", "erro");
                        return;
                    }
                    const modificador = semPericia ? (-1 + penalidadeTestesAtual() + penalidadeEnergiaPara("fisica")) : calcularTotalPericia(entrada[1], estado.fichaAtual.dados, modificadoresPlanos, penalidadeTestesAtual() + penalidadeEnergiaParaPericia(nomePericia)).total;
                    abrirModalSelecionarAlvoAgarrar(nomePericia, modificador);
                    return;
                }

                // Desarmar (manual): mesma ideia do Agarrar — resolve num
                // fluxo próprio (resolverDesarmar), sem dano direto.
                // CQC nível 1 dá +1 quando a perícia rolada é CQC de
                // verdade (ver bonusCQCDesarmar em dados-manual.js).
                if (m.nome === "Desarmar") {
                    if (!combateTemParticipantes()) {
                        toast("Desarmar precisa de um combate com participantes cadastrado.", "erro");
                        return;
                    }
                    let modificador = semPericia ? (-1 + penalidadeTestesAtual() + penalidadeEnergiaPara("fisica")) : calcularTotalPericia(entrada[1], estado.fichaAtual.dados, modificadoresPlanos, penalidadeTestesAtual() + penalidadeEnergiaParaPericia(nomePericia)).total;
                    if (nomePericia === "CQC") {
                        const entradaCQC = Object.entries(estado.fichaAtual.pericias || {}).find(([, p]) => p.nome === "CQC");
                        const nivelCQC = entradaCQC ? (Number(entradaCQC[1].nivel) || 0) : 0;
                        modificador += bonusCQCDesarmar(nivelCQC);
                    }
                    abrirModalSelecionarAlvoDesarmar(nomePericia, modificador);
                    return;
                }

                // Derrubar (manual): mesma ideia do Agarrar/Desarmar —
                // resolve num fluxo próprio (resolverDerrubar), sem dano
                // direto (a menos que o Mestre confirme o bônus de CQC
                // nível 2, marcado como checkbox na modal de alvo — ver
                // abrirModalSelecionarAlvoDerrubar). O +1 de iniciativa
                // do mesmo nível é oferecido em outro momento (ao rolar
                // iniciativa — ver abrirModalBonusIniciativaCQC), não aqui.
                if (m.nome === "Derrubar") {
                    if (!combateTemParticipantes()) {
                        toast("Derrubar precisa de um combate com participantes cadastrado.", "erro");
                        return;
                    }
                    const modificador = semPericia ? (-1 + penalidadeTestesAtual() + penalidadeEnergiaPara("fisica")) : calcularTotalPericia(entrada[1], estado.fichaAtual.dados, modificadoresPlanos, penalidadeTestesAtual() + penalidadeEnergiaParaPericia(nomePericia)).total;
                    const entradaCQCDerrubar = Object.entries(estado.fichaAtual.pericias || {}).find(([, p]) => p.nome === "CQC");
                    const nivelCQCDerrubar = entradaCQCDerrubar ? (Number(entradaCQCDerrubar[1].nivel) || 0) : 0;
                    abrirModalSelecionarAlvoDerrubar(nomePericia, modificador, nivelCQCDerrubar);
                    return;
                }

                // Arremessar (CQC nível 3+, exclusiva — ver
                // MANOBRA_ARREMESSAR_CQC em dados-manual.js): manobra
                // DESARMADA, arremessa o(s) PRÓPRIO ALVO (não uma arma —
                // manual pg. 23 não menciona faca/adaga aqui, isso é o
                // "Esfaquear" do mesmo nível, uma manobra separada) e
                // escolhe até 3 alvos numa modal própria (resolve tudo em
                // resolverArremessar).
                if (m.nome === "Arremessar") {
                    if (!combateTemParticipantes()) {
                        toast("Arremessar precisa de um combate com participantes cadastrado.", "erro");
                        return;
                    }
                    const modificador = calcularTotalPericia(entrada[1], estado.fichaAtual.dados, modificadoresPlanos, penalidadeTestesAtual() + penalidadeEnergiaParaPericia(nomePericia)).total;
                    abrirModalArremessar(nomePericia, modificador);
                    return;
                }

                // Imobilizar (CQC nível 4, manual — ver
                // MANOBRA_IMOBILIZAR_CQC em dados-manual.js): igual
                // Agarrar/Desarmar, resolve num fluxo próprio
                // (resolverImobilizar), sem dano direto. A modal de
                // alvo (abrirModalSelecionarAlvoImobilizar) já filtra
                // pra só mostrar quem está Derrubado.
                if (m.nome === "Imobilizar") {
                    if (!combateTemParticipantes()) {
                        toast("Imobilizar precisa de um combate com participantes cadastrado.", "erro");
                        return;
                    }
                    const modificador = calcularTotalPericia(entrada[1], estado.fichaAtual.dados, modificadoresPlanos, penalidadeTestesAtual() + penalidadeEnergiaParaPericia(nomePericia)).total;
                    abrirModalSelecionarAlvoImobilizar(nomePericia, modificador);
                    return;
                }

                // Delimitar alcance / Retomar alcance (manual): mesma
                // ideia do Agarrar — resolvem num fluxo próprio, sem
                // dano direto. Delimitar ainda pede pra escolher QUAL
                // alcance impor (campo extra no modal de alvo).
                if (m.nome === "Delimitar alcance") {
                    if (!combateTemParticipantes()) {
                        toast("Delimitar alcance precisa de um combate com participantes cadastrado.", "erro");
                        return;
                    }
                    const modificador = semPericia ? (-1 + penalidadeTestesAtual() + penalidadeEnergiaPara("fisica")) : calcularTotalPericia(entrada[1], estado.fichaAtual.dados, modificadoresPlanos, penalidadeTestesAtual() + penalidadeEnergiaParaPericia(nomePericia)).total;
                    abrirModalSelecionarAlvoDelimitar(nomePericia, modificador);
                    return;
                }
                if (m.nome === "Retomar alcance") {
                    if (!combateTemParticipantes()) {
                        toast("Retomar alcance precisa de um combate com participantes cadastrado.", "erro");
                        return;
                    }
                    const modificador = semPericia ? (-1 + penalidadeTestesAtual() + penalidadeEnergiaPara("fisica")) : calcularTotalPericia(entrada[1], estado.fichaAtual.dados, modificadoresPlanos, penalidadeTestesAtual() + penalidadeEnergiaParaPericia(nomePericia)).total;
                    abrirModalSelecionarAlvoRetomar(nomePericia, modificador);
                    return;
                }

                // Soco/Chute/Joelhada/Cotovelada têm dano automatizável
                // (1dForça + Força [escala], manual pg. 49-50) sem precisar
                // de item no inventário. Com combate ativo, resolve o
                // ataque completo (acerto x defesa + dano no alvo); sem
                // combate ativo, só mostra o dano potencial junto da
                // rolagem de perícia, pra referência.
                if (ehGolpeDesarmadoComDano(m.nome)) {
                    // Especificidades de perícia (manual pg. 22): Muay Thai
                    // aumenta a escala de Chute/Joelhada em níveis mais
                    // altos, Boxe multiplica o dado do Soco, Karatê Cobra
                    // Kai e Força Bruta dispensam a rolagem (dano máximo).
                    // "Sem Perícia" (golpe sem treinamento) usa a escala
                    // padrão do golpe, sem nenhuma especificidade — e o d20
                    // rola com -1 fixo, igual a qualquer perícia ausente.
                    const nivelPericia = semPericia ? 0 : (Number(entrada[1].nivel) || 0);
                    const especificidade = calcularEspecificidadeGolpe(m.nome, nomePericia, nivelPericia);
                    const itemDesarmado = {
                        nome: m.nome,
                        periciaUso: nomePericia,
                        arma: {
                            danoBase: 0, escala: null, tipoDano: "contusao", desarmado: true,
                            escalaMult: especificidade.escalaMult,
                            dadoMultiplicador: especificidade.dadoMultiplicador,
                            danoMaximoSemRolar: especificidade.danoMaximoSemRolar
                        }
                    };
                    if (combateTemParticipantes()) {
                        // Se o personagem acabou de Aparar, o golpe vira o
                        // contra-ataque imediato (-1, já mirando em quem atacou).
                        if (await tentarContraAtaqueDoAparar(itemDesarmado, modificadoresPlanos)) return;
                        abrirModalSelecionarAlvo(itemDesarmado, modificadoresPlanos);
                    } else {
                        const modificador = semPericia ? (-1 + penalidadeTestesAtual() + penalidadeEnergiaPara("fisica")) : calcularTotalPericia(entrada[1], estado.fichaAtual.dados, modificadoresPlanos, penalidadeTestesAtual() + penalidadeEnergiaParaPericia(nomePericia)).total;
                        const forcaAtual = atributoPrimarioEfetivo(estado.fichaAtual.dados, "forca", modificadoresPlanos);
                        const danoCalc = calcularDanoDesarmado(forcaAtual, especificidade.escalaMult, especificidade);
                        const dadoTexto = danoCalc.dadoMultiplicador > 1
                            ? `1d${danoCalc.faces}×${danoCalc.dadoMultiplicador}: ${danoCalc.dado}×${danoCalc.dadoMultiplicador}=${danoCalc.dadoTotal}`
                            : `1d${danoCalc.faces}: ${danoCalc.dado}`;
                        await rolarComPossibilidadeDeOcasionais(`${m.nome} (${nomePericia}) · dano potencial ${danoCalc.total} (${dadoTexto} + ${danoCalc.bonusEscala})`, `pericia:${nomePericia}`, modificador, nomePericia === "CQC");
                    }
                    return;
                }

                const modificador = semPericia ? (-1 + penalidadeTestesAtual() + penalidadeEnergiaPara("fisica")) : calcularTotalPericia(entrada[1], estado.fichaAtual.dados, modificadoresPlanos, penalidadeTestesAtual() + penalidadeEnergiaParaPericia(nomePericia)).total;
                await rolarComPossibilidadeDeOcasionais(`${m.nome} (${nomePericia})`, `pericia:${nomePericia}`, modificador, nomePericia === "CQC");
            });
        });

        el.listaManobrasCombate.appendChild(li);
    });
}
