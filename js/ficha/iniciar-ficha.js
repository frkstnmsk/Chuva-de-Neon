// CHUVA DE NEON — iniciar-ficha (recortado do antigo ficha.js)
import "../base/firebase-config.js?v=20270101-concentracao1";
import "https://www.gstatic.com/firebasejs/12.15.0/firebase-auth.js";
import "./log-ficha.js?v=20270101-concentracao1";
import "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import "../base/mesa.js?v=20270101-concentracao1";
import "../base/estado.js?v=20270101-concentracao1";
import "./aba-perfil.js?v=20270101-concentracao1";
import "./aba-financas.js?v=20270101-concentracao1";
import "./aba-vantagens-desvantagens.js?v=20270101-concentracao1";
import "../pericias/aba-especializacoes.js?v=20270101-concentracao1";
import "../pericias/aba-treinamento.js?v=20270101-concentracao1";
import "./aba-atributos.js?v=20270101-concentracao1";
import "../oficina/criacao-receita.js?v=20270101-concentracao1";
import "../oficina/aba-receitas.js?v=20270101-concentracao1";
import "../oficina/janela-criar-receita.js?v=20270101-concentracao1";
import "./aba-determinacoes.js?v=20270101-concentracao1";
import "../pericias/aba-pericias.js?v=20270101-concentracao1";
import "../inventario/aba-inventario.js?v=20270101-concentracao1";
import "../inventario/cartao-item.js?v=20270101-concentracao1";
import "../inventario/ataque-estados.js?v=20270101-concentracao1";
import "../inventario/resolver-ataque.js?v=20270101-concentracao1";
import "../inventario/pedir-dar-item.js?v=20270101-concentracao1";
import "../inventario/campos-por-tag.js?v=20270101-concentracao1";
import "../inventario/salvar-item-inventario.js?v=20270101-concentracao1";
import "../veiculos/aba-veiculos.js?v=20270101-concentracao1";
import "../darknet/aba-darknet.js?v=20270101-concentracao1";
import "../darknet/darknet-credenciais.js?v=20270101-concentracao1";
import "../darknet/darknet-conteudo.js?v=20270101-concentracao1";
import "../cenario/aba-cenario.js?v=20270101-concentracao1";
import "../cenario/gerenciador-cenario.js?v=20270101-concentracao1";
import "../cenario/cenario-perseguicao.js?v=20270101-concentracao1";
import "../inventario/aba-lojas.js?v=20270101-concentracao1";
import "../combate/aba-combate.js?v=20270101-concentracao1";
import "../combate/manobras-aba.js?v=20270101-concentracao1";
import "../combate/iniciativa-jogador.js?v=20270101-concentracao1";
import "../combate/gerenciador-combate.js?v=20270101-concentracao1";
import "../mestre/acoes-pendentes.js?v=20270101-concentracao1";
import "../mestre/painel-mestre.js?v=20270101-concentracao1";
import "../mestre/npcs.js?v=20270101-concentracao1";
import "../mestre/calendario-mestre.js?v=20270101-concentracao1";
import "../saude/aba-saude.js?v=20270101-concentracao1";
import "../saude/saude-silhueta.js?v=20270101-concentracao1";
import "../saude/saude-implantes.js?v=20270101-concentracao1";
import "../saude/saude-tratamento.js?v=20270101-concentracao1";
import "./regras-atributos.js?v=20270101-concentracao1";
import "./regras-modificadores.js?v=20270101-concentracao1";
import "../saude/regras-estado.js?v=20270101-concentracao1";
import "../base/regras-rolagem.js?v=20270101-concentracao1";
import "../darknet/regras-darknet.js?v=20270101-concentracao1";
import "../combate/regras-ataque.js?v=20270101-concentracao1";
import "../veiculos/regras-veiculos.js?v=20270101-concentracao1";
import "../veiculos/regras-veiculos-uso.js?v=20270101-concentracao1";
import "../saude/regras-ferimentos.js?v=20270101-concentracao1";
import "../dados/dados-manual.js?v=20270101-concentracao1";
import "../combate/alvo.js?v=20270101-concentracao1";
import "./normalizacao-ficha.js?v=20270101-concentracao1";
import "./normalizacao-darknet.js?v=20270101-concentracao1";
import "./normalizacao-veiculos.js?v=20270101-concentracao1";
import "./normalizacao-inventario.js?v=20270101-concentracao1";
import "../inventario/regras-inventario.js?v=20270101-concentracao1";
import "./criacao.js?v=20270101-concentracao1";
import "./levelup.js?v=20270101-concentracao1";
import "./calendario.js?v=20270101-concentracao1";
import "../mestre/mestre-config.js?v=20270101-concentracao1";
import "../mestre/dano-cura.js?v=20270101-concentracao1";
import "../mestre/sangramento-status.js?v=20270101-concentracao1";
import "../mestre/banco-npcs.js?v=20270101-concentracao1";
import "../mestre/banco-cenarios.js?v=20270101-concentracao1";
import "../mestre/banco-perseguicao.js?v=20270101-concentracao1";
import "../mestre/combate-iniciativa.js?v=20270101-concentracao1";
import "../mestre/combate-turnos.js?v=20270101-concentracao1";
import "../mestre/combate-condicoes.js?v=20270101-concentracao1";
import "../mestre/combate-reacao.js?v=20270101-concentracao1";
import "../mestre/passar-dia.js?v=20270101-concentracao1";
import "../mestre/pedidos-mestre.js?v=20270101-concentracao1";
import "../mestre/confirmar-pedido.js?v=20270101-concentracao1";
import "../mestre/transferir-item.js?v=20270101-concentracao1";
import "../saude/regras-saude.js?v=20270101-concentracao1";
import "../dados/itens-globais.js?v=20270101-concentracao1";
import "../dados/receitas-globais.js?v=20270101-concentracao1";
import "../mestre/npc-detalhado.js?v=20270101-concentracao1";
import { db, auth } from "../base/firebase-config.js?v=20270101-concentracao1";
import { signOut } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-auth.js";
import { ouvirPerfisP2K, migrarPerfisP2K } from "../darknet/p2k-contratos.js?v=20270101-concentracao1";
import { renderizarCredenciaisDarknet } from "../darknet/darknet-credenciais.js?v=20270101-concentracao1";
import { iniciarObservadorLog } from "./log-ficha.js?v=20270101-concentracao1";
import { ref, get } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { configurarFinancas } from "./aba-financas.js?v=20270101-concentracao1";
import { configurarCampoSubstanciaVicio } from "../pericias/aba-especializacoes.js?v=20270101-concentracao1";
import { configurarPopupTreinamento, configurarCheckboxEsteroides } from "../pericias/aba-treinamento.js?v=20270101-concentracao1";
import { configurarStatusTopoCarrossel, configurarRecuperacaoPV } from "./aba-atributos.js?v=20270101-concentracao1";
import { renderizarReceitas } from "../oficina/aba-receitas.js?v=20270101-concentracao1";
import { configurarRolagemDeterminacoes } from "./aba-determinacoes.js?v=20270101-concentracao1";
import { configurarBuscaPericia, configurarModalSelecionarAlvo } from "../pericias/aba-pericias.js?v=20270101-concentracao1";
import { configurarDarItem, configurarSolicitarItem } from "../inventario/pedir-dar-item.js?v=20270101-concentracao1";
import { configurarFatorPrecoMateriaisVeiculo } from "../veiculos/aba-veiculos.js?v=20270101-concentracao1";
import { configurarFatorPrecoDarknet } from "../darknet/aba-darknet.js?v=20270101-concentracao1";
import { configurarCenarios, configurarPerseguicaoAtiva } from "../cenario/aba-cenario.js?v=20270101-concentracao1";
import { configurarLojas } from "../inventario/aba-lojas.js?v=20270101-concentracao1";
import { configurarCombateAtivo, configurarAvisoTorniquete } from "../combate/iniciativa-jogador.js?v=20270101-concentracao1";
import { configurarAcoesPendentes } from "../mestre/acoes-pendentes.js?v=20270101-concentracao1";
import { configurarPainelMestre, configurarGodmode } from "../mestre/painel-mestre.js?v=20270101-concentracao1";
import { configurarCalendario, configurarRegistroSessoes, configurarLogDados } from "../mestre/calendario-mestre.js?v=20270101-concentracao1";
import { configurarAvisoCustoVida } from "../saude/aba-saude.js?v=20270101-concentracao1";
import { garantirCalendarioInicial } from "./calendario.js?v=20270101-concentracao1";
import { ouvirTodasAsFichas } from "../mestre/mestre-config.js?v=20270101-concentracao1";
import { ouvirNpcs } from "../mestre/banco-npcs.js?v=20270101-concentracao1";
import { ouvirItensGlobais } from "../dados/itens-globais.js?v=20270101-concentracao1";
import { ouvirReceitasGlobais } from "../dados/receitas-globais.js?v=20270101-concentracao1";
import { el } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { tentarOuAvisar, renderTudoVazio, ouvirListaDeFichas, ouvirListaDeNpcsParaAtuar, ativarSincronizacao, configurarFlashbang } from "./sincronizacao.js?v=20270101-concentracao1";
import { montarNavegacaoAbas, montarGridsEstaticas, montarSelectsFixos } from "./navegacao-abas.js?v=20270101-concentracao1";
import { tentarReanimacao, reviverGodmode } from "./tela-geral.js?v=20270101-concentracao1";
import { salvarTudo, configurarBotoesAdicionar } from "./salvamento.js?v=20270101-concentracao1";
import { configurarModal, configurarCompartimentosGenerico } from "../inventario/janela-base.js?v=20270101-concentracao1";
import { configurarImagemItemGenerico } from "../inventario/janela-imagem.js?v=20270101-concentracao1";
import { configurarModificadoresGenerico, configurarModificacoesArma, configurarEfeitosMedicosGenerico } from "../inventario/janela-modificadores.js?v=20270101-concentracao1";
import { abrirModalMestreAplicarFerida, abrirModalTratarOutroJogador } from "../saude/feridas-tratamento.js?v=20270101-concentracao1";
import { configurarPainelInfoTopo, configurarDrawerPendentes } from "./topo-avisos.js?v=20270101-concentracao1";
import "./constantes-ficha.js?v=20270101-concentracao1";
import "../base/elementos-tela.js?v=20270101-concentracao1";
import "./sincronizacao.js?v=20270101-concentracao1";
import "./navegacao-abas.js?v=20270101-concentracao1";
import "./permissoes-receitas.js?v=20270101-concentracao1";
import "./tela-geral.js?v=20270101-concentracao1";
import "../pericias/rolagem-testes.js?v=20270101-concentracao1";
import "../inventario/municao-acessorios.js?v=20270101-concentracao1";
import "../pericias/ocasiao-especial.js?v=20270101-concentracao1";
import "../inventario/usar-item.js?v=20270101-concentracao1";
import "../inventario/explosivos-quimicos.js?v=20270101-concentracao1";
import "../saude/implantes-cirurgia.js?v=20270101-concentracao1";
import "../combate/selecao-alvos.js?v=20270101-concentracao1";
import "../combate/manobras-corpo-a-corpo.js?v=20270101-concentracao1";
import "../combate/manobras-distancia.js?v=20270101-concentracao1";
import "../veiculos/veiculo-acessorios.js?v=20270101-concentracao1";
import "../veiculos/veiculo-cenario.js?v=20270101-concentracao1";
import "../veiculos/veiculo-mecanico-manobras.js?v=20270101-concentracao1";
import "../saude/drogas-medicamentos.js?v=20270101-concentracao1";
import "./salvamento.js?v=20270101-concentracao1";
import "../inventario/janela-base.js?v=20270101-concentracao1";
import "../inventario/janela-imagem.js?v=20270101-concentracao1";
import "../inventario/janela-item-campos.js?v=20270101-concentracao1";
import "../inventario/janela-modificadores.js?v=20270101-concentracao1";
import "../inventario/janela-salvar.js?v=20270101-concentracao1";
import "../inventario/janela-quimico-implante.js?v=20270101-concentracao1";
import "../saude/feridas-tratamento.js?v=20270101-concentracao1";
import "../combate/turnos-travas.js?v=20270101-concentracao1";
import "./topo-avisos.js?v=20270101-concentracao1";
import "../base/componentes-lista.js?v=20270101-concentracao1";
import "./assistente-criacao.js?v=20270101-concentracao1";
import "./assistente-levelup.js?v=20270101-concentracao1";

// =====================================================================
// CHUVA DE NEON — Ficha (orquestração principal)
// =====================================================================

// renderizarNotas (abas/notas.js) não é mais chamada direto daqui — o
// único chamador (renderizarDarknetENotas) mudou pra abas/darknet.js no
// Passo 19, que já importa renderizarNotas por conta própria.

// ---------------------------------------------------------------------
// Sessão
// ---------------------------------------------------------------------
const sessaoRaw = localStorage.getItem("cdn_session");

if (sessaoRaw) {
    try {
        const parsed = JSON.parse(sessaoRaw);
        if (parsed && parsed.role && parsed.mesaId) estado.sessao = parsed;
    } catch (e) {
        estado.sessao = null;
    }
}
if (!estado.sessao) {
    // Também cai aqui pra sessões salvas ANTES da mesa existir (sem
    // mesaId) — precisam logar de novo pra escolher/confirmar a mesa.
    localStorage.removeItem("cdn_session");
    window.location.href = "index.html";
    throw new Error("Sem sessão válida — redirecionando para o login."); // interrompe a execução do módulo
}

// O localStorage é só um cache da tela — quem manda é o login do Firebase.
// Sem login válido (ou de outra pessoa), volta pro login. E, logo abaixo,
// o papel/mesa gravados no servidor (`usuarios/{uid}`) são conferidos: se o
// localStorage foi mexido à mão (ex.: role "mestre" pelo console), a sessão
// é descartada. As Regras do banco barram o acesso de qualquer jeito.
if (!auth.currentUser || (estado.sessao.uid && estado.sessao.uid !== auth.currentUser.uid)) {
    localStorage.removeItem("cdn_session");
    window.location.href = "index.html";
    throw new Error("Sem login válido — redirecionando para o login.");
}
get(ref(db, `usuarios/${auth.currentUser.uid}`)).then((snapUsuario) => {
    const u = snapUsuario.val();
    if (!u || u.role !== estado.sessao.role || u.mesaId !== estado.sessao.mesaId) {
        localStorage.removeItem("cdn_session");
        window.location.href = "index.html";
    }
}).catch((err) => console.warn("Não consegui conferir a sessão no servidor:", err));

estado.isMestre = estado.sessao.role === "mestre";
estado.fichaAtualId = estado.isMestre ? "" : estado.sessao.idLimpo;
// Registro de alterações das fichas (ver log-ficha.js): só o site do
// Mestre observa, e enquanto a página dele estiver aberta.
ouvirPerfisP2K(renderizarCredenciaisDarknet);
if (estado.isMestre) {
    migrarPerfisP2K().catch(err => console.warn("P2K: migração falhou", err));
    try { iniciarObservadorLog(estado.sessao.mesaId); } catch (e) { console.warn("Registro indisponível:", e); }
}

export async function init() {
    el.userRole.innerText = estado.isMestre ? "Mestre" : (estado.sessao.nome || "Jogador").toUpperCase();
    el.userRole.classList.add(estado.isMestre ? "mestre" : "jogador");
    if (el.mesaIndicador) el.mesaIndicador.innerText = `Mesa: ${estado.sessao.mesaId || "?"}`;

    montarGridsEstaticas();
    montarNavegacaoAbas();
    montarSelectsFixos();

    // Regra de ouro financeira/inventário: só o Mestre pode adicionar
    // item novo direto no inventário. O jogador usa "Usar"/"Mover"/"Dar",
    // e remoção/transferência sempre passam pelo Sistema de Aprovação.
    document.getElementById("btn-add-item").style.display = estado.isMestre ? "inline-block" : "none";

    // "Tratar outro jogador" (aba Saúde): só faz sentido pra quem tem
    // uma ficha própria pra rolar o teste (o Mestre não trata ninguém
    // por aqui — ver plano-sistema-saude-ferimentos.txt, seção 6).
    if (el.btnTratarOutroJogador) {
        // Fase A.2 (plano mestre-tratar-feridas): também visível pro
        // Mestre — com uma ficha de NPC aberta (estado.modoNpc), estado.fichaAtual
        // vira os dados do NPC (perícias incluídas), então esse fluxo
        // já cobre "tratador NPC" sem nenhuma tela nova.
        el.btnTratarOutroJogador.style.display = "inline-block";
        el.btnTratarOutroJogador.addEventListener("click", abrirModalTratarOutroJogador);
    }

    // "Aplicar ferida" (aba Saúde): só o Mestre — cria uma ferida
    // manualmente na ficha atualmente aberta, pra qualquer situação
    // narrativa sem golpe/ataque por trás (queda, explosão, acidente de
    // veículo etc. — ver texto do section-header em ficha.html: "fraturas
    // e queimaduras são lançadas manualmente pelo Mestre", que até agora
    // não tinha nenhum jeito de fazer isso de verdade). Escondido em
    // estado.modoNpc igual o resto da aba Saúde (NPCs não entram no sistema de
    // feridas — ver renderizarSaude).
    if (el.btnMestreAplicarFerida) {
        el.btnMestreAplicarFerida.style.display = estado.isMestre ? "inline-block" : "none";
        if (estado.isMestre) el.btnMestreAplicarFerida.addEventListener("click", abrirModalMestreAplicarFerida);
    }

    el.btnLogout.addEventListener("click", async () => {
        localStorage.removeItem("cdn_session");
        try { await signOut(auth); } catch (e) { console.warn(e); }
        window.location.href = "index.html";
    });

    el.btnAbrirMapa.addEventListener("click", () => {
        window.open("mapa.html", "_blank", "noopener");
    });

    el.btnSalvar.addEventListener("click", () => salvarTudo(true));

    el.btnNaoQueroMorrer.addEventListener("click", tentarReanimacao);
    el.btnReviverGodmode.addEventListener("click", reviverGodmode);

    // Easter egg: botão invisível no canto inferior esquerdo. Sem
    // confirmação, sem toast — só mostra o overlay. Não existe handler
    // pra escondê-lo de novo de propósito (ver overlay-easter-egg em
    // ficha.html): a única saída é atualizar a página.
    if (el.btnEasterEgg && el.overlayEasterEgg) {
        el.btnEasterEgg.addEventListener("click", () => {
            el.overlayEasterEgg.style.display = "flex";
        });
    }

    if (estado.isMestre) {
        el.painelMestreSeletor.style.display = "flex";
        el.btnPendentesLateral.style.display = "flex";
        el.btnAbrirCombate.style.display = "inline-block";
        if (el.btnAbrirCenario) el.btnAbrirCenario.style.display = "inline-block";
        if (el.btnFlashbang) el.btnFlashbang.style.display = "inline-block";
        el.calendarioEdicaoMestre.style.display = "block";
        ouvirListaDeFichas();
        ouvirListaDeNpcsParaAtuar();
        el.selectFicha.addEventListener("change", (e) => {
            if (e.target.value) {
                estado.modoNpc = false;
                estado.npcAtualId = null;
                if (el.selectNpcAtuar) el.selectNpcAtuar.value = "";
                estado.fichaAtualId = e.target.value;
                ativarSincronizacao();
            }
        });
        if (el.selectNpcAtuar) {
            el.selectNpcAtuar.addEventListener("change", (e) => {
                if (e.target.value) {
                    estado.modoNpc = true;
                    estado.npcAtualId = e.target.value;
                    // estado.fichaAtualId de uma ficha de jogador escolhida antes
                    // (ou nunca escolhida) precisa ser zerado aqui — senão
                    // ele fica "grudado" na memória e o filtro de auto-alvo
                    // do Gerenciador de Combate (abrirModalSelecionarAlvo)
                    // passa a excluir, por engano, o participante que tem
                    // esse id antigo, mesmo sem ter nada a ver com o NPC
                    // que o Mestre está controlando agora.
                    estado.fichaAtualId = "";
                    el.selectFicha.value = "";
                    ativarSincronizacao();
                }
            });
        }
        el.app.style.display = "flex";
        el.carregando.style.display = "none";
        renderTudoVazio();
        configurarPainelMestre();
        configurarDrawerPendentes();
    } else {
        ativarSincronizacao();
    }
    configurarPainelInfoTopo();

    // Cada chamada abaixo é isolada: se uma falhar (ex: permissão negada
    // num nó do banco), as outras continuam configurando seus listeners
    // normalmente, em vez de travar a inicialização inteira da página.
    await tentarOuAvisar("calendário inicial", () => garantirCalendarioInicial(estado.isMestre));
    tentarOuAvisar("calendário (listener)", configurarCalendario);
    tentarOuAvisar("registro de sessões", configurarRegistroSessoes);
    tentarOuAvisar("log de dados", configurarLogDados);
    tentarOuAvisar("aviso de custo de vida", configurarAvisoCustoVida);
    tentarOuAvisar("popup de treinamento", configurarPopupTreinamento);
    tentarOuAvisar("checkbox esteroide", configurarCheckboxEsteroides);
    tentarOuAvisar("aviso de torniquete", configurarAvisoTorniquete);
    tentarOuAvisar("flashbang", configurarFlashbang);
    tentarOuAvisar("godmode", configurarGodmode);
    tentarOuAvisar("fator de preço de materiais (veículos)", configurarFatorPrecoMateriaisVeiculo);
    tentarOuAvisar("fator de preço da Dark Net", configurarFatorPrecoDarknet);
    tentarOuAvisar("gerenciador de combate", configurarCombateAtivo);
    tentarOuAvisar("cenários", configurarCenarios);
    tentarOuAvisar("lojas", configurarLojas);
    tentarOuAvisar("gerenciador de perseguição", configurarPerseguicaoAtiva);
    tentarOuAvisar("modal de alvo", configurarModalSelecionarAlvo);
    tentarOuAvisar("finanças", configurarFinancas);
    tentarOuAvisar("ações pendentes", configurarAcoesPendentes);
    tentarOuAvisar("recuperação de PV", configurarRecuperacaoPV);
    tentarOuAvisar("rolagem de determinações", configurarRolagemDeterminacoes);
    tentarOuAvisar("dar item", configurarDarItem);
    tentarOuAvisar("solicitar item", configurarSolicitarItem);
    tentarOuAvisar("cache de fichas", () => {
        ouvirTodasAsFichas((todas) => { estado.todasAsFichasCache = todas || {}; });
    });
    // Alimenta só o cache global (autocompletar do modal de item em
    // qualquer ficha, categoriasDistintas etc.) — a "Biblioteca de
    // Itens" do Painel do Mestre, quando aberta, tem seu próprio
    // listener local (ver montarPainelBibliotecaItens) que atualiza a
    // lista em tempo real sem depender deste aqui, pra não perder o que
    // o Mestre digitou na busca/categoria a cada mudança no banco.
    tentarOuAvisar("banco global de itens", () => {
        ouvirItensGlobais((itens) => { estado.itensGlobaisCache = itens || []; });
    });

    // Banco Global de Receitas (receitas-globais.js) — mesma ideia do de
    // itens acima, só que pra receitas de criação. Alimenta a aba
    // "Receitas" da ficha; a "Biblioteca de Receitas" do Mestre tem seu
    // próprio listener local (ver montarPainelBibliotecaReceitas), pelo
    // mesmo motivo.
    tentarOuAvisar("banco global de receitas", () => {
        ouvirReceitasGlobais((receitas) => {
            estado.receitasGlobaisCache = receitas || [];
            if (estado.fichaAtual) renderizarReceitas();
        });
    });

    // Cache dos NPCs da mesa — só pra alimentar a sugestão (datalist) de
    // categoria já usada ao criar/editar um NPC (ver categoriasDistintas
    // acima), tanto de dentro do Painel de NPCs quanto ao reabrir a
    // edição de uma mini-ficha. Não redesenha nenhuma lista sozinho — o
    // Painel de NPCs continua com seu próprio listener local (ouvirNpcs
    // em montarPainelNpcs) pra desenhar a lista de cards em tempo real.
    tentarOuAvisar("cache de npcs", () => {
        ouvirNpcs((npcs) => { estado.npcsCache = npcs || []; });
    });

    tentarOuAvisar("botões de adicionar", configurarBotoesAdicionar);
    tentarOuAvisar("modal genérico", configurarModal);
    tentarOuAvisar("busca de perícia", configurarBuscaPericia);
    tentarOuAvisar("modificações de arma", configurarModificacoesArma);
    tentarOuAvisar("modificadores genéricos", configurarModificadoresGenerico);
    tentarOuAvisar("efeitos de equipamento médico", configurarEfeitosMedicosGenerico);
    tentarOuAvisar("compartimentos de recipiente", configurarCompartimentosGenerico);
    tentarOuAvisar("imagem do item", configurarImagemItemGenerico);
    tentarOuAvisar("campo substância (vício)", configurarCampoSubstanciaVicio);
    tentarOuAvisar("carrossel de status do topo", configurarStatusTopoCarrossel);
}

// ---------------------------------------------------------------------
// Inicialização
// ---------------------------------------------------------------------
// init() é chamado de forma adiada (setTimeout 0) de propósito: várias
// consts usadas logo no começo da função (ex.: CATEGORIAS_ABAS,
// ABAS_OCULTAS_NPC) são declaradas mais abaixo no arquivo. Chamando
// init() direto aqui, ele roda ANTES dessas linhas serem executadas
// (o motor de JS ainda não chegou nelas), o que dá "Cannot access
// before initialization". Adiar pro próximo tick garante que o arquivo
// inteiro já terminou de rodar (todas as consts/functions do topo já
// existem) antes do init() de fato começar.
setTimeout(() => init(), 0);
