// CHUVA DE NEON — constantes-ficha (recortado do antigo ficha.js)


// Campos que só o Mestre pode editar diretamente na ficha de um jogador.
// Saldos (dinheiro) não entram mais aqui — viraram uma lista dinâmica
// em estado.fichaAtual.saldos, com a própria trava aplicada em renderizarSaldos().
export const CAMPOS_SO_MESTRE = ["nivel", "xp"];

// ---------------------------------------------------------------------
// Estado em memória
// ---------------------------------------------------------------------

// Guarda o PV atual da última sincronização (e de qual ficha/NPC era)
// só pra detectar queda de PV entre um snapshot e outro e disparar o
// efeito de tela (flash + tremor) de "acabou de levar dano" — ver
// dispararEfeitoDanoSeCaiu() logo abaixo de ativarSincronizacao().

// "Atuar como NPC" (só Mestre): quando ativo, a tela inteira da Ficha
// passa a ler/escrever em `npcs/{estado.npcAtualId}` em vez de `fichas/{id}`
// — ver caminhoBase() e ativarSincronizacao(). Permite ao Mestre usar a
// MESMA interface de perícias/manobras de combate/itens do jogador pra
// agir por um NPC (modoDetalhado) durante o combate.

// Ponte entre o modal de receita e o modal de item: quando o Mestre/
// jogador clica em "+ Criar item no Banco Global" dentro do modal de
// receita, guardamos aqui o rascunho da receita (tudo que já tinha sido
// preenchido) e saímos pro modal de item. fecharModal() (chamado tanto
// ao salvar quanto ao cancelar o modal de item) reabre a receita sozinho
// — com o vínculo (itemGlobalId) se um item novo realmente foi criado
// no Banco, ou sem vínculo (mas com o rascunho intacto) se a pessoa
// cancelou. Ver retomarReceitaAoFecharModal.

// Fluxo "+ Criar item no Banco Global" de dentro do modal de receita
// (ver abrirModalCriarReceita): pro JOGADOR, esse item é só um
// PROTÓTIPO/catálogo pra vincular a receita — item da receita ≠ item
// físico na mão do personagem. Antes disso, salvar aqui reusava o modal
// normal de "+ Adicionar item" (lista "inventario"), que sempre grava
// uma cópia no inventário da ficha além de mandar pro Banco Global —
// então o protótipo da receita aparecia (errado) no inventário do
// jogador. Esta flag, setada só nesse fluxo específico, faz
// salvarItemDoModal pular a gravação em estado.fichaAtual.inventario e salvar
// SÓ no Banco Global — ver estado.criarItemApenasNoBanco mais abaixo.

// Quando setado (ver abrirModalNovoItemParaCenario), o próximo save do
// modal de item "itensGlobais" não grava no Banco Global — grava direto
// como item solto no cenário com este id (salvarItemBancoDoModal decide
// o destino olhando essa variável). Sempre resetado depois de usado, e
// também ao abrir/fechar o modal por qualquer outro caminho, pra nunca
// vazar pra uma criação de item comum.

// Sub-opção do Godmode: só some a penalidade de Machucado/Muito
// Machucado quando ESSA também estiver marcada (ver configurarGodmode).

// Ajuste de preço (%) que a mesa aplica sobre os valores de referência
// do mecânico de veículos (CN$ de Melhorar/Reparar — Fase 3). 0 = preço
// padrão do manual. Cacheado aqui via listener em tempo real (mesmo
// padrão do estado.godmodeAtivo acima), pra qualquer modal já montar com o
// valor certo sem precisar de leitura extra no banco. Ver
// configurarFatorPrecoMateriaisVeiculo.

// CN$ por ponto de dificuldade no sorteio de itens da Dark Net
// (Creators/BlackPrint — ver dificuldadeItemDarknet em regras.js,
// plano-darknet-passo9.txt Parte 4). Mesmo padrão de cache local do
// fator de veículos acima. Padrão 50 até o primeiro valor chegar do
// Firebase (ver ouvirFatorPrecoDarknet).

// Guarda { pvPerdidos, diasNecessarios } calculados no último render dos
// Recursos Vitais, pra o clique em "Solicitar recuperação de PVs" (ver
// configurarRecuperacaoPV) montar o pedido sem precisar recalcular tudo
// de novo — null quando não há PV perdido ou já existe recuperação ativa.

// Último { d, pvMaximoTotal } passado pra renderizarRecuperacaoPV (Etapa
// 6 do plano de saúde) — guardado pra poder re-renderizar o painel de
// recuperação de PV quando as FERIDAS mudam (listener separado de
// ouvirFeridas, ver configurarSaude), sem precisar duplicar aqui todo o
// cálculo de pvMaximoTotal que já acontece em renderizarAtributos.

// Cache local do Banco Global de Itens — carregado pra todo mundo (jogador
// e Mestre), já que o autocompletar do modal de item precisa dele em
// qualquer ficha, não só na Biblioteca do Painel do Mestre.

// Cache local dos NPCs da mesa (Painel de NPCs) — mesmo espírito dos
// dois acima. Alimentado por um listener próprio (ver "cache de npcs"
// no init), separado do listener local que montarPainelNpcs já usa pra
// desenhar a lista em tempo real; existe só pra dar acesso rápido à
// lista de categorias já usadas ao abrir o formulário de criar/editar
// NPC (inclusive fora do Painel de NPCs, ver abrirEdicaoNpcDetalhado).

// IDs de itens-recipiente atualmente "abertos" (expandidos) na lista do
// Inventário — só existe em memória local, não é salvo na ficha; some
// ao recarregar a página. Ver renderizarInventario.

// Imagem em edição no modal de item (data URL da miniatura já
// redimensionada, ou null se o item não tem/não vai ter imagem) — vive
// só em memória enquanto o modal está aberto; ver limparImagemModal,
// definirImagemModalAPartirDeArquivo e o campo `imagem` gravado junto
// do resto do item em salvarItemDoModal/salvarItemBancoDoModal.

// Feridas da ficha atualmente aberta (ver saude.js / aba "Saúde").
// Diferente de estado.cenariosCache, não é compartilhado entre todo mundo — é
// específico da estado.fichaAtualId, e por isso precisa de um listener próprio
// que é re-registrado sempre que a ficha ativa muda (ver configurarSaude).
// Escopo desta fase: só fichas de jogador (estado.modoNpc fica de fora).

// Histórico de XP da ficha atualmente aberta (plano-registro-xp.txt) —
// mesmo padrão de estado.feridasCache/estado.unsubFeridas acima: listener próprio,
// re-registrado só quando a ficha ativa muda de verdade.

// Limpeza do listener local "ao vivo" de qualquer painel do Mestre que
// tenha um (Painel de NPCs, Biblioteca de Itens, Biblioteca de Receitas
// — ver plano-busca-categorias.txt, Fase B): cada um desses painéis
// assina seu próprio onValue pra atualizar a lista sem perder o que o
// Mestre digitou na busca/categoria (mesmo espírito de estado.unsubFeridas
// acima). Como o corpo do Painel do Mestre é reaproveitado por várias
// telas diferentes (abrirAcaoMestre, fecharAcaoMestre e a navegação
// direta de abrirEdicaoNpcDetalhado), guardamos aqui só a função de
// desinscrição do painel ATUALMENTE montado — chamar
// definirLimpezaPainelMestre desliga a anterior antes de guardar a
// nova, então nunca ficam dois listeners do mesmo tipo de painel vivos
// ao mesmo tempo.

// Semáforo: quando > 0, o listener onValue de ativarSincronizacao ignora
// os snapshots recebidos, pra evitar que o Firebase re-entregue um estado
// parcialmente escrito durante uma sequência de múltiplos updates.
// Incrementar antes de qualquer update composto, decrementar ao final.

// Constantes usadas dentro de funções de renderização chamadas a partir
// de init() (via callback do Firebase) — ficam aqui no topo, antes de
// qualquer chamada, pra evitar erro de "acesso antes da inicialização"
// (temporal dead zone) caso o SDK do Firebase entregue algum snapshot
// de forma síncrona (cache local) em vez de assíncrona.
export const TITULOS_MODAL = {
    pericias: "Perícia", inventario: "Item de inventário", vantagens: "Vantagem",
    desvantagens: "Desvantagem", fatosUniversais: "Fato universal",
    especializacoes: "Especialização", gastosExtras: "Gasto semanal extra",
    itensGlobais: "Item do Banco Global", veiculos: "Veículo"
};
// Vantagens, Desvantagens e Fatos Universais só podem ser adicionados,
// editados ou removidos livremente pelo jogador durante a Criação de
// Personagem — depois disso, só o Mestre mexe (correção de exploit).
export const LISTAS_CARACTERISTICA_NARRATIVA = ["vantagens", "desvantagens", "fatosUniversais"];

// Categorias fixas da navegação em 2 camadas (categoria → sub-aba) e
// chaves de localStorage do layout — ver montarNavegacaoAbas() mais
// abaixo. Precisam ficar definidas antes do init() ser chamado, senão
// dá erro de "Cannot access before initialization" (a const ainda não
// existe no momento em que montarNavegacaoAbas() é executada).
export const CATEGORIAS_ABAS = [
    { chave: "personagem", abas: ["perfil", "atributos", "pericias", "vant-desv", "especializacoes"] },
    { chave: "recursos", abas: ["inventario", "financas", "receitas", "darknet"] },
    { chave: "jogo", abas: ["combate", "saude", "veiculos", "cenario", "lojas"] },
    { chave: "progresso", abas: ["treinamento", "notas"] },
];
export function categoriaDaAba(dataTab) {
    const cat = CATEGORIAS_ABAS.find(c => c.abas.includes(dataTab));
    return cat ? cat.chave : CATEGORIAS_ABAS[0].chave;
}
export const CHAVE_SPLIT_ATIVO = "cdn_split_ativo";
export const CHAVE_ABA_POR_CATEGORIA = "cdn_aba_por_categoria"; // { principal: {personagem:"perfil",...}, secundario: {...} }
