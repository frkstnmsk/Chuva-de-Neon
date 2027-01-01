// CHUVA DE NEON — permissoes-receitas (recortado do antigo ficha.js)
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, update, remove } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { caminhoBase } from "./sincronizacao.js?v=20270101-concentracao1";
import { gerarIdLocal } from "../inventario/janela-salvar.js?v=20270101-concentracao1";
import { especializacoesDePericiaPendentes, resumoSlotsEspecializacaoAtributo } from "./levelup.js?v=20270101-concentracao1";


// =====================================================================
// RENDERIZAÇÃO — chamada a cada snapshot novo do Firebase
// =====================================================================

export function podeEditarPericiaAtributo() {
    if (!estado.fichaAtual) return false;
    // O Mestre pode sempre editar a ficha de um NPC que ele controla —
    // não é uma trapaça, é o dono legítimo daquele registro.
    if (estado.isMestre && estado.modoNpc) return true;
    // Godmode do mestre ignora tudo
    if (estado.isMestre && estado.godmodeAtivo) return true;
    // "Regra de ouro" — os 2 momentos legítimos de edição livre:
    // 1. Criação de personagem em andamento
    if (!estado.fichaAtual.criacao.concluida) return true;
    // 2. Level Up pendente
    if (estado.fichaAtual.levelUpPendente && estado.fichaAtual.levelUpPendente.ativo) return true;
    // Treinamento NÃO libera edição da ficha. O ganho da perícia/atributo
    // treinado é aplicado automaticamente pelo próprio sistema de
    // Treinamento (ver treinamento.js → aplicarAumentoCaracteristica,
    // chamada quando avancarDiasTreinamento bate o total de dias). Deixar
    // treinamento.ativo liberar esta função era um exploit: enquanto
    // qualquer característica estivesse em treino, o jogador podia editar
    // QUALQUER atributo/perícia da ficha livremente, não só a treinada.
    return false;
}

// Quem mexe em Vantagens, Desvantagens, Fatos Universais e
// Especializações. O Mestre pode tudo, a qualquer momento. Jogador:
//   Desvantagens e Fatos Universais: só durante a Criação.
//   Vantagens: nunca.
//   Especializações: cria só o que comprou ao subir de nível (ver
//   podeAdicionarCaracteristica) e, depois de criada, não edita mais.
function criacaoEmAndamento() {
    // Os dois campos marcam "criação concluída" (fichas antigas podem
    // ter só um deles).
    return !estado.fichaAtual.criacao.concluida && !estado.fichaAtual.dados.criacaoConcluida;
}

// Editar ou remover um registro já existente.
export function podeEditarCaracteristica(lista) {
    if (!estado.fichaAtual) return false;
    if (estado.isMestre) return true;
    if (lista === "desvantagens" || lista === "fatosUniversais") return criacaoEmAndamento();
    return false;
}

export function podeAdicionarCaracteristica(lista) {
    if (!estado.fichaAtual) return false;
    if (lista !== "especializacoes" || estado.isMestre) return podeEditarCaracteristica(lista);
    return especializacoesDePericiaPendentes(estado.fichaAtual).length > 0
        || resumoSlotsEspecializacaoAtributo(estado.fichaAtual).livres > 0;
}

// ---------------------------------------------------------------------
// Receitas CONHECIDAS pelo personagem (diferente do Banco Global de
// Receitas em si — ver receitas-globais.js): cada perícia de criação de
// item dá direito a exatamente 1 receita GRÁTIS por nível, do nível 1
// até o nível atual da perícia (perícia nível 3 → 1 receita nível 1, 1
// nível 2, 1 nível 3). O jogador escolhe livremente entre as receitas já
// cadastradas no Banco Global pra aquele nível — mas, uma vez escolhida,
// o slot fica travado: nem o próprio jogador pode trocar ou remover essa
// escolha depois (só o Mestre). Qualquer receita ALÉM dessas gratuitas
// só entra na ficha se o Mestre adicionar (representando algo achado,
// comprado ou ensinado durante o jogo) — ver renderizarReceitas.
export function receitaLivreDoSlot(periciaNome, nivel, tipoSlot = "bomba") {
    const entrada = Object.entries(estado.fichaAtual.receitasConhecidas || {})
        .find(([, c]) => c.periciaVinculada === periciaNome && Number(c.nivel) === nivel && c.origem === "livre" && (c.tipoSlot || "bomba") === tipoSlot);
    return entrada ? { id: entrada[0], ...entrada[1] } : null;
}

// Manual pg. 81: "Para cada ponto na perícia Explosivo, escolha uma
// receita de módulo de detonação" — slot GRÁTIS À PARTE do slot normal
// de bomba (mesmo nível 1..nivelPericia), só que a receita escolhida
// não é de Explosivos — é de Ofícios Utilitários ou Eletrônica (quem
// cria módulo de detonação, ver MODULOS_DETONACAO em dados-manual.js),
// filtrada aqui pelo item vinculado (itemGlobalId) ter a tag
// "modulo_detonacao". Ver renderizarReceitas (bloco "Explosivos") e o
// tipoSlot="modulo" em receitaLivreDoSlot/concederReceitaConhecida.
export function receitasModuloDetonacaoDisponiveis(nivel) {
    return estado.receitasGlobaisCache.filter(r => {
        if ((Number(r.nivel) || 1) !== nivel) return false;
        if (!r.itemGlobalId) return false;
        const item = estado.itensGlobaisCache.find(it => it.id === r.itemGlobalId);
        return !!item && item.tag === "modulo_detonacao";
    });
}

export function receitasExtrasDaPericia(periciaNome) {
    return Object.entries(estado.fichaAtual.receitasConhecidas || {})
        .filter(([, c]) => c.periciaVinculada === periciaNome && (c.origem === "mestre" || c.origem === "engenharia"))
        .map(([id, c]) => ({ id, ...c }))
        .sort((a, b) => (Number(a.nivel) || 0) - (Number(b.nivel) || 0));
}

// Concede uma receita já existente no Banco Global ao personagem atual.
// origem "livre" só deve ser chamado quando o slot daquele nível ainda
// estiver vazio (ver renderizarReceitas, que só mostra o controle de
// escolha nesse caso) — mas revalida aqui também, pra não dar pra burlar
// clicando duas vezes rápido ou com duas abas abertas.
export async function concederReceitaConhecida(periciaNome, nivel, receitaGlobalId, origem, tipoSlot = "bomba") {
    if (!estado.fichaAtual.receitasConhecidas) estado.fichaAtual.receitasConhecidas = {};
    if (origem === "livre" && receitaLivreDoSlot(periciaNome, nivel, tipoSlot)) {
        toast(`Esse personagem já tem a receita gratuita de nível ${nivel}${tipoSlot === "modulo" ? " (módulo de detonação)" : ""} dessa perícia.`, "erro");
        return;
    }
    const nomeAutor = estado.fichaAtual?.config?.nomeExibicao || estado.sessao?.nome || (estado.isMestre ? "Mestre" : "Jogador");
    const id = gerarIdLocal();
    estado.fichaAtual.receitasConhecidas[id] = {
        receitaGlobalId,
        periciaVinculada: periciaNome,
        nivel,
        origem,
        tipoSlot,
        adicionadoPorNome: nomeAutor,
        adicionadoEm: Date.now()
    };
    await update(ref(db, `${caminhoBase()}/receitasConhecidas`), estado.fichaAtual.receitasConhecidas);
    toast(origem === "livre" ? "Receita gratuita adicionada à ficha." : "Receita adicionada à ficha pelo Mestre.");
}

// Remover uma receita conhecida (gratuita ou extra) — travado pro
// jogador: depois de escolhida, só o Mestre pode desfazer.
export async function removerReceitaConhecida(id) {
    if (!estado.isMestre) { toast("Só o Mestre pode remover uma receita já adquirida.", "erro"); return; }
    if (!confirm("Remover essa receita da ficha do personagem?")) return;
    delete estado.fichaAtual.receitasConhecidas[id];
    await remove(ref(db, `${caminhoBase()}/receitasConhecidas/${id}`));
    toast("Receita removida da ficha.");
}
