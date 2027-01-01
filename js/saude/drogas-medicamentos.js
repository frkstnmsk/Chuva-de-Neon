// CHUVA DE NEON — drogas-medicamentos (recortado do antigo ficha.js)
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, update } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { rotuloAlvo } from "../ficha/regras-atributos.js?v=20270101-concentracao1";
import { rolarD20 } from "../base/regras-rolagem.js?v=20270101-concentracao1";
import { extrairDuracaoHorasDaDescricao, horasTotaisCalendario } from "../ficha/regras-modificadores.js?v=20270101-concentracao1";
import { aplicarDano, curarAlvo } from "../mestre/dano-cura.js?v=20270101-concentracao1";
import { reverterComaGodmode, acordarDesmaioGodmode } from "../mestre/pedidos-mestre.js?v=20270101-concentracao1";
import { aplicarDanoContinuoQuimico, aplicarPenalidadeTemporizada, aplicarDesmaioTemporizado, aplicarTesteAtrasado, aplicarPerdaAcaoTemporizada } from "../mestre/sangramento-status.js?v=20270101-concentracao1";
import { toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { caminhoBase, idAtivo } from "../ficha/sincronizacao.js?v=20270101-concentracao1";
import { decrementarItemMedico } from "./feridas-tratamento.js?v=20270101-concentracao1";
import { participanteIdPorAlvo, buscarValorPericiaAlvo } from "../combate/turnos-travas.js?v=20270101-concentracao1";


// ---------------------------------------------------------------------
// VANTAGENS / DESVANTAGENS / FATOS UNIVERSAIS
// ---------------------------------------------------------------------
// Ver abas/vantagens-desvantagens.js.

export function resumoModificadores(entidade) {
    const mods = entidade.modificadores || [];
    if (!mods.length) return "";
    return mods.map(m => `${rotuloAlvo(m.alvo)} ${m.valor >= 0 ? "+" : ""}${m.valor}${m.ocasional ? " (ocasião especial)" : ""}`).join(" · ");
}

// ---------------------------------------------------------------------
// ESPECIALIZAÇÕES
// ---------------------------------------------------------------------
// Ver abas/especializacoes.js.

// ---------------------------------------------------------------------
// VÍCIOS / ABSTINÊNCIA (manual, cap. Drogas)
// ---------------------------------------------------------------------
// Um vício NÃO é mais uma aba própria — é a Desvantagem "Vício" (ver
// campo Substância no modal, mostrado quando o Nome contém "vício";
// configurarCampoSubstanciaVicio mais abaixo) com um campo extra
// `substancia` (qual droga) e `diaIndiceUltimoUso` (contagem de dias do
// calendário da mesa, pra calcular abstinência — ver
// calcularAbstinenciaVicio em regras.js). Achar a desvantagem certa pra
// uma droga usa comparação de texto simples (case-insensitive, ignora
// acento) — é assim que o botão "Consumir" (ver mais abaixo) sabe qual
// vício "curar" quando o personagem usa a droga de novo.
export function normalizarTextoBusca(s) {
    return (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function encontrarDesvantagemVicioPara(substancia) {
    const alvo = normalizarTextoBusca(substancia);
    if (!alvo) return null;
    const desvantagens = estado.fichaAtual.desvantagens || {};
    const idEncontrado = Object.keys(desvantagens).find(id => normalizarTextoBusca(desvantagens[id].substancia) === alvo);
    return idEncontrado || null;
}

// Mostra/esconde o campo "Substância" no modal de Desvantagem, conforme
// o Nome digitado contém "vício"/"vicio" — e preenche o datalist com o
// catálogo do manual, pra sugerir só (não trava em texto livre, porque
// mesa pode ter droga homebrew).
// Ver configurarCampoSubstanciaVicio em abas/especializacoes.js.

// ---------------------------------------------------------------------
// DESPACHANTE DE EFEITOS QUÍMICOS (it.quimico.efeitos) — Parte 8, item 5
// do plano-automacao-materiais-quimicos-v3. Percorre o array gerado por
// resolverNivelMaterial (dados-manual.js, um item por material com
// pontos > 0 na receita, cada um já com sua `mecanica` resolvida — nível
// + pontos extra + eficiência aumentada) e dispara os wrappers do motor
// de status por turno (mestre.js) correspondentes, quando possível.
//
// Chamado por consumirDroga (autoconsumo) e pelo painel "Aplicar Efeito
// Químico" (área/cenário) — sempre ALÉM do que esses dois fluxos já
// fazem com efeitosDrogas/modificadores livres, nunca no lugar.
//
// Retorna { modificadoresExtras, notas }:
// - modificadoresExtras: penalidadeTemporizada com turnos:"duracaoGeral"
//   não tem contagem de turno própria — vira modificador comum
//   ({alvo, valor}), pra somar na MESMA lista que efeitosDrogas já grava
//   (hora-a-hora, resolvida por calcularModificadoresDrogasAtivas).
// - notas: avisos pro Mestre sobre tudo que não dá pra automatizar
//   (alvo fora de combate, escolha humana do Bioquímico, exceções
//   narrativas do manual) — pra mostrar como toast/log.
// ---------------------------------------------------------------------

// penalidadeTemporizada isolada — usada tanto direto (mecanica.
// penalidadeTemporizada) quanto dentro de testeImediato.seFalhar.
async function despacharPenalidadeTemporizada(pt, origemLabel, participanteId, modificadoresExtras, notas) {
    const alvos = Array.isArray(pt.alvos) ? pt.alvos : [pt.alvos];
    if (pt.turnos === "duracaoGeral") {
        alvos.forEach(alvo => modificadoresExtras.push({ alvo, valor: pt.valor }));
        notas.push(`${origemLabel}: penalidade de ${pt.valor} em ${alvos.join(", ")} incorporada ao efeito (duração geral, hora-a-hora).`);
    } else if (participanteId) {
        await aplicarPenalidadeTemporizada(participanteId, alvos, pt.valor, pt.turnos, origemLabel);
        notas.push(`${origemLabel}: penalidade de ${pt.valor} em ${alvos.join(", ")} por ${pt.turnos} turno(s) aplicada.`);
    } else {
        notas.push(`${origemLabel}: penalidade de ${pt.valor} em ${alvos.join(", ")} por ${pt.turnos} turno(s) — alvo fora do combate ativo, aplique manualmente.`);
    }
}

// testeImediato — resolvido NA HORA (d20 + perícia do alvo, sem
// depender de combate). Falha aplica a(s) consequência(s) de seFalhar
// direto pelos wrappers certos, quando participanteId existe;
// desmaioIndefinido/flagNarrativa/depoisFlag são sempre nota manual
// (exceções do manual, Parte 5.2 do plano).
async function despacharTesteImediato(ti, origemLabel, alvoTipo, alvoId, participanteId, modificadoresExtras, notas) {
    const bruto = rolarD20();
    const modAlvo = await buscarValorPericiaAlvo(alvoTipo, alvoId, ti.pericia);
    const resultado = bruto + modAlvo;
    const sucesso = resultado >= ti.dificuldade;
    if (sucesso) {
        notas.push(`${origemLabel}: teste de ${ti.pericia} (dif ${ti.dificuldade}): d20 (${bruto}) ${modAlvo >= 0 ? "+" : ""}${modAlvo} = ${resultado} — RESISTIU.`);
        return;
    }
    notas.push(`${origemLabel}: teste de ${ti.pericia} (dif ${ti.dificuldade}): d20 (${bruto}) ${modAlvo >= 0 ? "+" : ""}${modAlvo} = ${resultado} — FALHOU.`);
    const seFalhar = ti.seFalhar || {};
    for (const [chave, valor] of Object.entries(seFalhar)) {
        if (chave === "desmaioTemporizado") {
            if (participanteId) {
                await aplicarDesmaioTemporizado(participanteId, valor.turnos, origemLabel);
                notas.push(`${origemLabel}: desmaiado por ${valor.turnos} turno(s).`);
            } else {
                notas.push(`${origemLabel}: deveria desmaiar por ${valor.turnos} turno(s) — alvo fora do combate ativo, aplique manualmente.`);
            }
        } else if (chave === "perdeAcaoTemporizado") {
            if (participanteId) {
                await aplicarPerdaAcaoTemporizada(participanteId, valor.turnos, origemLabel);
                notas.push(`${origemLabel}: perde 1 ação por turno durante ${valor.turnos} turno(s).`);
            } else {
                notas.push(`${origemLabel}: deveria perder 1 ação por turno durante ${valor.turnos} turno(s) — alvo fora do combate ativo, aplique manualmente.`);
            }
        } else if (chave === "penalidadeTemporizada") {
            await despacharPenalidadeTemporizada(valor, origemLabel, participanteId, modificadoresExtras, notas);
        } else if (chave === "desmaioIndefinido") {
            notas.push(`${origemLabel}: desmaio INDEFINIDO até tratamento médico especializado — sem timer automático, aplique manualmente.`);
        } else if (chave === "flagNarrativa") {
            notas.push(`${origemLabel}: ${valor} — nota narrativa, sem automação.`);
        } else if (chave === "depoisFlag") {
            const alvosFlag = Array.isArray(valor.alvos) ? valor.alvos.join(", ") : "";
            notas.push(`${origemLabel}: efeito posterior — ${valor.valor} em ${alvosFlag}${valor.ateFimDeCena ? " até o fim da cena" : ""} — nota narrativa/manual.`);
        } else {
            notas.push(`${origemLabel}: consequência "${chave}" não reconhecida pelo despachante — revise manualmente.`);
        }
    }
}

// testeAtrasado — precisa de participanteId (agenda via
// aplicarTesteAtrasado). O motor de mestre.js só aceita UMA
// consequência estrutural encadeável automaticamente (ver
// processarStatusInicioTurno); o resto do seFalhar vira nota registrada
// já no momento do disparo, não quando o teste eventualmente resolver.
async function despacharTesteAtrasado(ta, origemLabel, participanteId, notas) {
    if (!participanteId) {
        notas.push(`${origemLabel}: teste de ${ta.pericia} (dif ${ta.dificuldade}) após ${ta.turnos} turno(s) — alvo fora do combate ativo, sem contagem automática possível, acompanhe manualmente.`);
        return;
    }
    const seFalhar = ta.seFalhar || {};
    let statusEncadeavel = null;
    let chaveUsada = null;
    if (seFalhar.desmaioTemporizado) {
        statusEncadeavel = { tipo: "desmaio_temporizado", label: "Desmaiado", turnosRestantes: seFalhar.desmaioTemporizado.turnos, origem: origemLabel };
        chaveUsada = "desmaioTemporizado";
    } else if (seFalhar.perdeAcaoTemporizado) {
        statusEncadeavel = { tipo: "perde_acao_temporizado", label: "Perda de ação (efeito psicotrópico)", turnosRestantes: seFalhar.perdeAcaoTemporizado.turnos, origem: origemLabel };
        chaveUsada = "perdeAcaoTemporizado";
    } else if (seFalhar.penalidadeTemporizada && seFalhar.penalidadeTemporizada.turnos !== "duracaoGeral") {
        const pt = seFalhar.penalidadeTemporizada;
        statusEncadeavel = { tipo: "penalidade_temporizada", label: origemLabel, turnosRestantes: pt.turnos, alvos: Array.isArray(pt.alvos) ? pt.alvos : [pt.alvos], valor: pt.valor, origem: origemLabel };
        chaveUsada = "penalidadeTemporizada";
    }

    await aplicarTesteAtrasado(participanteId, ta.turnos, ta.pericia, ta.dificuldade, origemLabel, statusEncadeavel, false);
    notas.push(`${origemLabel}: teste atrasado agendado — em ${ta.turnos} turno(s), ${ta.pericia} vs dif ${ta.dificuldade}.${statusEncadeavel ? ` Se falhar: ${statusEncadeavel.label}.` : ""}`);

    Object.entries(seFalhar).forEach(([chave, valor]) => {
        if (chave === chaveUsada) return;
        if (chave === "desmaioIndefinido") {
            notas.push(`${origemLabel}: se o teste atrasado falhar, o manual também prevê desmaio INDEFINIDO — não encadeado automaticamente, ajuste manualmente se necessário.`);
        } else if (chave === "flagNarrativa") {
            notas.push(`${origemLabel}: se o teste atrasado falhar, nota narrativa adicional: ${valor}.`);
        } else if (chave === "depoisFlag") {
            notas.push(`${origemLabel}: se o teste atrasado falhar, efeito posterior adicional (${JSON.stringify(valor)}) — não encadeado automaticamente, ajuste manualmente.`);
        } else if (chave === "penalidadeTemporizada") {
            const alvosPt = Array.isArray(valor.alvos) ? valor.alvos.join(", ") : valor.alvos;
            notas.push(`${origemLabel}: se o teste atrasado falhar, também prevê penalidade de duração geral (${valor.valor} em ${alvosPt}) — não encadeada automaticamente (depende do resultado do teste), ajuste manualmente se falhar.`);
        } else {
            notas.push(`${origemLabel}: se o teste atrasado falhar, consequência adicional "${chave}" não encadeada automaticamente — ajuste manualmente.`);
        }
    });
}

export async function despacharEfeitosQuimicos(alvoTipo, alvoId, efeitos, nomeItem) {
    const modificadoresExtras = [];
    const notas = [];
    if (!Array.isArray(efeitos) || !efeitos.length) return { modificadoresExtras, notas };

    const participanteId = participanteIdPorAlvo(alvoTipo, alvoId);

    for (const entrada of efeitos) {
        // Corrosivo, Catalizador níveis 1-3, Oxidante: sem `mecanica`
        // automatizável (ver EFEITOS_MATERIAL_QUIMICO, dados-manual.js).
        if (!entrada || !entrada.mecanica) continue;
        const mecanica = entrada.mecanica;
        const origemLabel = `${nomeItem} (${entrada.material})`;

        if (mecanica.danoImediato) {
            const resultado = await aplicarDano(alvoTipo, alvoId, mecanica.danoImediato.valor, "especial");
            notas.push(`${origemLabel}: ${mecanica.danoImediato.valor} de dano imediato. PV restante de ${resultado.nomeAlvo}: ${resultado.novoPv}.`);
        }
        // efeitoColateral.danoImediato (Bioquímico) — incondicional,
        // adicionado por resolverNivelMaterial fora da tabela estática.
        if (mecanica.efeitoColateral && mecanica.efeitoColateral.danoImediato) {
            const resultado = await aplicarDano(alvoTipo, alvoId, mecanica.efeitoColateral.danoImediato.valor, "especial");
            notas.push(`${origemLabel} (efeito colateral): ${mecanica.efeitoColateral.danoImediato.valor} de dano imediato. PV restante de ${resultado.nomeAlvo}: ${resultado.novoPv}.`);
        }

        if (mecanica.danoContinuo) {
            const dc = mecanica.danoContinuo;
            if (dc.semTimer) {
                notas.push(`${origemLabel}: dano contínuo de ${dc.valor}/turno enquanto durar a cena — sem contagem de turnos automatizável, acompanhe manualmente.`);
            } else if (participanteId) {
                await aplicarDanoContinuoQuimico(participanteId, dc.valor, dc.turnos, origemLabel, dc.tipoDanoKey || null);
                notas.push(`${origemLabel}: dano contínuo aplicado — ${dc.valor}/turno por ${dc.turnos} turno(s).`);
            } else {
                notas.push(`${origemLabel}: dano contínuo de ${dc.valor}/turno por ${dc.turnos} turno(s) — alvo fora do combate ativo, aplique manualmente.`);
            }
        }

        if (mecanica.penalidadeTemporizada) {
            await despacharPenalidadeTemporizada(mecanica.penalidadeTemporizada, origemLabel, participanteId, modificadoresExtras, notas);
        }

        if (mecanica.testeImediato) {
            await despacharTesteImediato(mecanica.testeImediato, origemLabel, alvoTipo, alvoId, participanteId, modificadoresExtras, notas);
        }

        if (mecanica.testeAtrasado) {
            await despacharTesteAtrasado(mecanica.testeAtrasado, origemLabel, participanteId, notas);
        }

        // curaEscolha (Bioquímico) — escolha humana, nunca automático.
        if (mecanica.curaEscolha) {
            const ce = mecanica.curaEscolha;
            const duracao = ce.duracaoCena ? "até o fim da cena" : `${ce.duracaoTurnos} turno(s)`;
            notas.push(`${origemLabel}: alvo escolhe ${ce.quantidadeEscolhas} efeito(s) (${duracao}) entre: ${(ce.opcoes || []).join(" | ")}. Escolha do jogador — aplique manualmente.`);
        }

        // explosivo / modificaOutroMaterial (Catalizador/Explosivo dentro
        // da receita): fora de escopo, já coberto por outro sistema ou
        // por regra de criação — ignorado silenciosamente.
    }

    return { modificadoresExtras, notas };
}

// ---------------------------------------------------------------------
// CONSUMIR DROGA (item de inventário com tag "droga")
// ---------------------------------------------------------------------
// Consumir um item de droga faz duas coisas:
// 1) Se existir uma Desvantagem "Vício" cadastrada pra essa mesma
//    substância, zera a contagem de abstinência dela (diaIndiceUltimoUso
//    = hoje) — "tomou a dose, a abstinência para por hoje".
// 2) Aplica o efeito da droga (bônus/penalidade) pelo tempo (em horas)
//    escrito na própria descrição do item — ex: "...por 4h." (ver
//    extrairDuracaoHorasDaDescricao em regras.js). Sem nenhum "Xh" no
//    texto, cai no comportamento antigo: dura até acabar o dia em jogo
//    atual. O efeito soma diaIndice*24 + hora do calendário da mesa
//    (ver horasTotaisCalendario) pra saber quando expira de verdade, e
//    some sozinho — sem precisar de nenhuma limpeza manual — assim que
//    o calendário passar desse ponto (ver calcularModificadoresDrogasAtivas).
// IMPORTANTE: o efeito aplicado é sempre `item.modificadores` — o mesmo
// campo "Modificadores automáticos" editável no modal do item (ver
// #modal-lista-modificadores em ficha.html). Não existe mais nenhum
// efeito fixo vindo do CATALOGO_DROGAS (dados-manual.js): aquele
// catálogo agora só serve de SUGESTÃO pra preencher esse campo (e a
// descrição, de onde a duração é lida) na hora de cadastrar o item (ver
// configurarAutocompleteItemBanco), continuando 100% editável depois —
// inclusive pra drogas homebrew que nem estão no catálogo.
// EXCEÇÃO: um modificador com alvo "curar_pv" (opção "Recuperar PV
// (imediato, ao consumir)" na lista de alvos, regras.js) não vira um
// efeito temporário feito os demais — é retirado da lista e curado na
// hora, uma vez só, via curarAlvo (mesma função de qualquer cura na
// mesa). Ver passo 1.6 abaixo.
// Item consumível de verdade: reduz 1 unidade (ou remove, se só tinha 1).
export async function consumirDroga(itemId) {
    if (!idAtivo()) return;
    const item = estado.fichaAtual.inventario && estado.fichaAtual.inventario[itemId];
    if (!item) return;
    if (estado.calendarioAtual === null || estado.calendarioAtual === undefined) {
        toast("Calendário da mesa ainda não carregou — espera um instante e tenta de novo.", "erro");
        return;
    }
    const diaAtual = estado.calendarioAtual.diaIndice;
    let modificadoresDoItem = (item.modificadores || []).filter(m => m && m.alvo && Number(m.valor));
    // "Recuperar PV" (alvo "curar_pv", ver listaAlvosModificador em
    // regras.js) não é um bônus/penalidade que dura um tempo feito o
    // resto — é uma cura instantânea, aplicada uma vez só no momento do
    // consumo (ver passo 1.6 abaixo). Por isso sai da lista ANTES dela
    // virar o efeito temporário gravado em efeitosDrogas no passo 2.
    const modificadoresCura = modificadoresDoItem.filter(m => m.alvo === "curar_pv");
    modificadoresDoItem = modificadoresDoItem.filter(m => m.alvo !== "curar_pv");
    const valorCurarPv = modificadoresCura.reduce((acc, m) => acc + (Number(m.valor) || 0), 0);

    const atualizacoes = {};
    const alvoTipo = estado.modoNpc ? "npc" : "ficha";
    const alvoIdAtual = idAtivo();

    // 1) Cura a abstinência do vício correspondente, se existir.
    const idDesvantagem = encontrarDesvantagemVicioPara(item.nome);
    if (idDesvantagem) {
        estado.fichaAtual.desvantagens[idDesvantagem].diaIndiceUltimoUso = diaAtual;
        atualizacoes[`${caminhoBase()}/desvantagens/${idDesvantagem}/diaIndiceUltimoUso`] = diaAtual;
    }

    // 1.5) Despacha it.quimico.efeitos (autoconsumo — alvo é quem
    // consumiu), se o item carregar algum (normalmente só itens tag
    // "produto_quimico", mas o campo é preservado em qualquer tag pela
    // normalização — ver normalizacao.js). Penalidades de duração geral
    // viram modificador comum, somado à MESMA lista que efeitosDrogas já
    // grava logo abaixo — Parte 8, item 5.3 do plano-automacao-materiais-
    // quimicos-v3.
    let notasQuimico = [];
    const efeitosQuimicosItem = (item.quimico && Array.isArray(item.quimico.efeitos)) ? item.quimico.efeitos : [];
    if (efeitosQuimicosItem.length) {
        const resultadoQuimico = await despacharEfeitosQuimicos(alvoTipo, alvoIdAtual, efeitosQuimicosItem, item.nome);
        if (resultadoQuimico.modificadoresExtras.length) {
            modificadoresDoItem = [...modificadoresDoItem, ...resultadoQuimico.modificadoresExtras];
        }
        notasQuimico = resultadoQuimico.notas;
    }

    // 1.6) Cura instantânea de "Recuperar PV" (ver acima) — mesma
    // função de qualquer outra cura na mesa (curarAlvo, mestre.js),
    // já usada por usarEquipamentoMedico pra "restaura_pv" nos itens
    // de equipamento médico. Falha na cura não impede o resto do
    // consumo (item ainda é gasto, abstinência ainda cura etc.).
    let notaCura = "";
    if (valorCurarPv > 0) {
        try {
            const resultadoCura = await curarAlvo(alvoTipo, alvoIdAtual, valorCurarPv);
            notaCura = `+${resultadoCura.curaAplicada} PV`;
        } catch (e) {
            notaCura = "não foi possível restaurar PV";
        }
    }

    // 2) Registra o efeito ativo — direto dos modificadores editáveis do
    // próprio item; item sem nenhum modificador cadastrado só cura a
    // abstinência, sem bônus/penalidade automática. A duração vem do
    // texto da descrição (ex: "por 4h"); sem padrão reconhecido, dura
    // até o fim do dia em jogo (comportamento antigo).
    let notaDuracao = "";
    if (modificadoresDoItem.length) {
        const horasAgora = horasTotaisCalendario(diaAtual, estado.calendarioAtual.hora);
        const duracaoHoras = extrairDuracaoHorasDaDescricao(item.descricao);
        const horasExpira = (duracaoHoras !== null && horasAgora !== null)
            ? horasAgora + duracaoHoras
            : ((diaAtual + 1) * 24); // fallback: até acabar o dia em jogo (meia-noite)
        notaDuracao = duracaoHoras !== null ? `efeito ativo por ${duracaoHoras}h` : "efeito ativo até o fim do dia";

        if (!estado.fichaAtual.efeitosDrogas) estado.fichaAtual.efeitosDrogas = {};
        const chave = normalizarTextoBusca(item.nome);
        estado.fichaAtual.efeitosDrogas[chave] = {
            nome: item.nome,
            diaIndiceConsumido: diaAtual,
            horasExpira,
            modificadores: modificadoresDoItem
        };
        atualizacoes[`${caminhoBase()}/efeitosDrogas/${chave}`] = estado.fichaAtual.efeitosDrogas[chave];
    }

    // 3) Consome 1 unidade do item.
    const quantidadeAtual = Number(item.quantidade);
    if (Number.isFinite(quantidadeAtual) && quantidadeAtual > 1) {
        item.quantidade = quantidadeAtual - 1;
        atualizacoes[`${caminhoBase()}/inventario/${itemId}/quantidade`] = item.quantidade;
    } else {
        delete estado.fichaAtual.inventario[itemId];
        atualizacoes[`${caminhoBase()}/inventario/${itemId}`] = null;
    }

    try {
        await update(ref(db), atualizacoes);
        const partesAviso = [];
        if (idDesvantagem) partesAviso.push("abstinência zerada");
        if (notaCura) partesAviso.push(notaCura);
        if (notaDuracao) partesAviso.push(notaDuracao);
        toast(`${item.nome} consumido${partesAviso.length ? " — " + partesAviso.join(", ") : ""}.`);
        // Avisos do despachante de efeitos químicos (dano imediato já
        // aplicado, testes já resolvidos, o que precisa de ajuste manual
        // etc.) — mesmo padrão de notasStatus do avanço de turno.
        notasQuimico.forEach(nota => toast(nota, "erro"));
    } catch (e) {
        toast("Não foi possível consumir o item. Tente de novo.", "erro");
    }
}

// ---------------------------------------------------------------------
// USAR EQUIPAMENTO MÉDICO (item de inventário com tag "equipamento_
// medico", efeitos de "uso direto" — Fase 6 do plano de efeitos de
// equipamentos médicos, plano-efeitos-equipamentos-medicos.txt).
// Espelha consumirDroga acima (mesmo padrão de "quantidade = usos
// restantes", ver decrementarItemMedico mais abaixo), só que despachando
// os efeitos de USO DIRETO cadastrados no item em vez do efeito único
// de droga:
//   restaura_pv                              → curarAlvo (mestre.js),
//                                                já existente
//   estabiliza_condicao_critica               → reverterComaGodmode /
//                                                acordarDesmaioGodmode
//                                                (mestre.js) — SEMPRE
//                                                documentadas como
//                                                "exclusivo Godmode" nos
//                                                comentários de origem,
//                                                mas aqui o gatilho é o
//                                                uso do item, não o
//                                                Mestre; só dispara se a
//                                                condição realmente
//                                                estiver ativa
//   efeito_temporario_ignora_penalidade_saude → grava prazo em
//                                                dados.ignorarPenalidadeSaudeAte
//                                                (lido em
//                                                renderizarAtributos,
//                                                junto do sub-toggle de
//                                                Godmode equivalente)
//   efeito_temporario_modificador             → grava em efeitosItens
//                                                (campo irmão de
//                                                efeitosDrogas, mesmo
//                                                motor de expiração —
//                                                ver
//                                                calcularModificadoresDrogasAtivas
//                                                em regras.js)
// Os efeitos de tratamento de ferida (bonus/isenção/redução/sucesso
// automático) e de infecção NÃO passam por aqui — são despachados nos
// modais de Tratar Ferida / Testar Infecção (Fases 4 e 5, ver
// abrirModalTratarFerida/abrirModalTestarInfeccaoFerida mais abaixo).
// `estabiliza_condicao_critica` e a penalidade de saúde só existem pra
// ficha de jogador (não NPC) — em modo NPC esses dois efeitos ficam sem
// gatilho (não crasha, só não fazem nada), o resto funciona igual.
export async function usarEquipamentoMedico(itemId) {
    if (!idAtivo()) return;
    const item = estado.fichaAtual.inventario && estado.fichaAtual.inventario[itemId];
    if (!item) return;
    const efeitosDiretos = (Array.isArray(item.efeitosMedicos) ? item.efeitosMedicos : [])
        .filter(ef => ef && ["restaura_pv", "estabiliza_condicao_critica", "efeito_temporario_ignora_penalidade_saude", "efeito_temporario_modificador"].includes(ef.tipo));
    if (!efeitosDiretos.length) return;

    const atualizacoes = {};
    const avisos = [];
    const alvoTipo = estado.modoNpc ? "npc" : "ficha";
    const alvoId = idAtivo();
    const temCalendario = !!(estado.calendarioAtual && estado.calendarioAtual.diaIndice !== undefined && estado.calendarioAtual.diaIndice !== null);
    const horasAgora = temCalendario ? horasTotaisCalendario(estado.calendarioAtual.diaIndice, estado.calendarioAtual.hora) : null;

    for (const ef of efeitosDiretos) {
        if (ef.tipo === "restaura_pv") {
            const valor = Number(ef.valor) || 0;
            if (valor > 0) {
                try {
                    const resultado = await curarAlvo(alvoTipo, alvoId, valor);
                    avisos.push(`+${resultado.curaAplicada} PV`);
                } catch (e) {
                    avisos.push("não foi possível restaurar PV");
                }
            }
        } else if (ef.tipo === "estabiliza_condicao_critica") {
            if (!estado.modoNpc && estado.fichaAtual.dados?.coma?.ativo) {
                await reverterComaGodmode(alvoId);
                estado.fichaAtual.dados.coma = null;
                avisos.push("saiu do coma");
            }
            if (!estado.modoNpc && estado.fichaAtual.dados?.desmaiado) {
                await acordarDesmaioGodmode(alvoId);
                estado.fichaAtual.dados.desmaiado = false;
                avisos.push("acordou do desmaio");
            }
        } else if (ef.tipo === "efeito_temporario_ignora_penalidade_saude") {
            const horas = Number(ef.horas) || 0;
            if (!estado.modoNpc && horas > 0 && horasAgora !== null) {
                const horasExpira = horasAgora + horas;
                estado.fichaAtual.dados.ignorarPenalidadeSaudeAte = horasExpira;
                atualizacoes[`${caminhoBase()}/dados/ignorarPenalidadeSaudeAte`] = horasExpira;
                avisos.push(`ignora penalidade de saúde por ${horas}h`);
            }
        } else if (ef.tipo === "efeito_temporario_modificador") {
            const modificadoresDoEfeito = (ef.modificadores || []).filter(m => m && m.alvo && Number(m.valor));
            const horas = Number(ef.horas) || 0;
            if (modificadoresDoEfeito.length && temCalendario) {
                const horasExpira = horas > 0 ? horasAgora + horas : ((estado.calendarioAtual.diaIndice + 1) * 24);
                if (!estado.fichaAtual.efeitosItens) estado.fichaAtual.efeitosItens = {};
                // Chave inclui o id do item (não só o nome normalizado,
                // como em efeitosDrogas) pra permitir usar o mesmo item
                // duas vezes em itens DIFERENTES com o mesmo nome sem um
                // sobrescrever o outro — efeitosDrogas não precisa disso
                // porque, na prática, só existe 1 substância de cada por
                // vez fazendo efeito.
                const chave = `${normalizarTextoBusca(item.nome)}_${itemId}`;
                estado.fichaAtual.efeitosItens[chave] = {
                    nome: item.nome,
                    diaIndiceConsumido: estado.calendarioAtual.diaIndice,
                    horasExpira,
                    modificadores: modificadoresDoEfeito
                };
                atualizacoes[`${caminhoBase()}/efeitosItens/${chave}`] = estado.fichaAtual.efeitosItens[chave];
                avisos.push(`modificador ativo${horas ? ` por ${horas}h` : ""}`);
            }
        }
    }

    try {
        if (Object.keys(atualizacoes).length) await update(ref(db), atualizacoes);
        await decrementarItemMedico(itemId);
        toast(`${item.nome} usado${avisos.length ? " — " + avisos.join(", ") : ""}.`);
    } catch (e) {
        toast("Não foi possível usar o item. Tente de novo.", "erro");
    }
}
