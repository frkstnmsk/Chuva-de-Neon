// CHUVA DE NEON — dados do manual: itens
import { PERICIAS_ARMA_FOGO } from "./dados-criacao.js?v=20270101-concentracao1";

// ---------------------------------------------------------------------
// Tags de item — categorias fechadas usadas no Inventário.
// Tags de arma têm nível (1 a 5), correspondendo à letalidade/preço do
// manual. Outras tags são qualitativas, sem nível.
// ---------------------------------------------------------------------
export const NIVEIS_ARMA = [1, 2, 3, 4, 5];

export const TAGS_ITEM = [
    { key: "arma", label: "Arma", temNivel: true },
    { key: "carregador", label: "Carregador", temNivel: false },
    // Acessório de arma (manual pg. 75: coldre, silenciador, empunhadura,
    // miras/lunetas etc.) — de propósito SEM item hardcoded nenhum: é um
    // item comum com esta tag, cujo efeito mecânico é só o editor
    // genérico de "Modificadores automáticos" que TODO item já tem (ver
    // listaAlvosModificador em regras.js) — pra criar "Mira Holográfica",
    // "Silenciador" etc. o Mestre monta os modificadores que quiser, sem
    // precisar de código novo por acessório. Só conta efeito de verdade
    // enquanto ANEXADO numa arma equipada (ver arma.acessoriosIds,
    // ehAcessorioArma/acessorioEstaAnexado/limiteAcessoriosArma em
    // inventario.js, e o filtro em coletarModificadores, regras.js).
    { key: "acessorio_arma", label: "Acessório de arma", temNivel: true },
    { key: "projetil", label: "Projétil / munição", temNivel: false },
    { key: "colete", label: "Proteção", temNivel: true },
    { key: "destrave", label: "Destrave", temNivel: true },
    { key: "ferramenta_criacao", label: "Ferramenta de criação (geral)", temNivel: true },
    { key: "ferramenta_criacao_quimica", label: "Ferramenta de criação química", temNivel: true },
    { key: "ferramenta_criacao_biomecanica", label: "Ferramenta de criação biomecânica", temNivel: true },
    { key: "eletronico", label: "Eletrônico", temNivel: true },
    { key: "dinheiro", label: "Dinheiro", temNivel: false },
    { key: "drone", label: "Drone", temNivel: false },
    { key: "veiculo", label: "Veículo", temNivel: true },
    { key: "biomecanica", label: "Biomecânica / prótese", temNivel: true },
    { key: "mecanito", label: "Mecânito", temNivel: false },
    { key: "droga", label: "Droga", temNivel: false },
    { key: "produto_quimico", label: "Produto Químico", temNivel: false },
    { key: "equipamento_medico", label: "Equipamento médico", temNivel: false },
    { key: "explosivo", label: "Explosivo", temNivel: true },
    { key: "modulo_detonacao", label: "Módulo de Detonação", temNivel: true },
    { key: "material", label: "Material de criação", temNivel: false },
    { key: "recipiente", label: "Recipiente (guarda outros itens)", temNivel: false },
    { key: "vestimenta", label: "Vestimenta (roupa que também guarda outros itens)", temNivel: false },
    { key: "chave", label: "Chave de veículo", temNivel: false },
    { key: "geral", label: "Geral / diverso", temNivel: false }
];

// Chave de veículo (ver plano-veiculos.txt, adendo "chave"): item
// criado automaticamente junto com o veículo, referenciando-o por
// `veiculoId` (ver normalizarInventario em normalizacao.js). Só serve
// pra destrancar o veículo correspondente — não tem perícia vinculada,
// não tem nível, não é arma. Função própria (em vez de comparar
// `tagKey === "chave"` espalhado pelo código) pro caso de essa
// classificação crescer depois (ex.: chave mestra, cópia de chave).
export function ehChaveVeiculo(tagKey) {
    return tagKey === "chave";
}

// ---------------------------------------------------------------------
// Implantes de Biomecânica (manual pg. 84-88 — Tomada, Chips, Membros
// superiores e inferiores, Extremidades periféricas, Olhos, Endo
// esqueleto, Órgãos). Todos vivem sob a tag "biomecanica"; este campo
// extra por item (subtipoImplante) é que diferencia qual dos sete é.
// Mecânitos/Colateral ficam de fora por enquanto (ver plano-implantes-
// biomecanica.txt) — são uma mecânica de ativação temporária bem
// diferente de prótese permanente, tratada à parte depois.
// ---------------------------------------------------------------------
export const SUBTIPOS_IMPLANTE = [
    { key: "tomada", label: "Tomada" },
    { key: "chip", label: "Chip" },
    { key: "membro", label: "Membro superior/inferior" },
    { key: "extremidade", label: "Extremidade periférica (mão/pé)" },
    { key: "olho", label: "Olho" },
    { key: "endoesqueleto", label: "Endoesqueleto" },
    { key: "orgao", label: "Órgão" }
];

export function rotuloSubtipoImplante(subtipo) {
    const s = SUBTIPOS_IMPLANTE.find(s => s.key === subtipo);
    return s ? s.label : subtipo;
}

// Chip não ocupa vaga do limite de implantes (manual: "Chips não
// contam como implantes, somente o implante 'tomada'.") — todo o
// resto conta. Usado pra contar o limite (Fase 9/10 do plano) e pra
// decidir se o item precisa de uma Tomada instalada com vaga livre
// antes de poder ser "inserido" (ver Fase de UI de Chips, mais adiante
// no plano — ainda não implementada nesta etapa).
export function subtipoContaComoImplante(subtipo) {
    return subtipo !== "chip";
}

// ---------------------------------------------------------------------
// Tomada e Chips (manual pg. 84) — os dois únicos subtipos de implante
// com valores MECÂNICOS fixos e determinísticos no texto do manual
// (diferente de Membro/Extremidade/Olho/Endoesqueleto/Órgão, cujos
// "diversos bônus possíveis" ficam "a cargo do narrador quantos desses
// bônus a prótese terá no jogo" — manual pg. 83). Por isso só esses
// dois ganham automação de efeito aqui; os demais continuam resolvidos
// pelo editor genérico de "Modificadores automáticos" do item (mesma
// mesa decide o que aplicar).
//
// Tomada: implante atrás da orelha que acopla Chips. Sua única função
// mecânica é oferecer um número de vagas (slots) igual ao próprio
// nível — daí `slots: nivel` em toda a tabela.
export const TOMADA_NIVEIS = [
    { nivel: 1, slots: 1, receita: "3 metais leves, 3 eletrônicos, 2 eletrônicos avançados, 1 material especial", preco: 6050, dificuldadeCriar: 15, dificuldadeInstalar: 18 },
    { nivel: 2, slots: 2, receita: "3 metais leves, 3 eletrônicos, 3 eletrônicos avançados, 2 materiais especiais", preco: 11150, dificuldadeCriar: 16, dificuldadeInstalar: 19 },
    { nivel: 3, slots: 3, receita: "sem receita definida no manual", preco: 19700, dificuldadeCriar: 17, dificuldadeInstalar: 20 },
    { nivel: 4, slots: 4, receita: "4 metais leves, 5 eletrônicos, 5 eletrônicos avançados, 4 materiais especiais", preco: 24700, dificuldadeCriar: 18, dificuldadeInstalar: 21 },
    { nivel: 5, slots: 5, receita: "5 metais leves, 6 eletrônicos, 6 eletrônicos avançados, 5 materiais especiais", preco: 36100, dificuldadeCriar: 19, dificuldadeInstalar: 22 }
];

// Chip: drive inserido numa Tomada. Nível 1-2 dá um modificador
// numérico fixo (+1 / +2) numa rolagem à escolha; nível 3-5 concede
// uma Especialização (nível igual ao do chip) numa perícia à escolha —
// o EFEITO exato dessa especialização vem do catálogo de
// especializações da perícia (fora do escopo desta tabela), então só o
// "slot" da especialização é automático aqui, igual prótese comum.
export const CHIP_NIVEIS = [
    { nivel: 1, tipoEfeito: "modificador", valorEfeito: 1, receita: "2 eletrônicos, 1 eletrônico avançado", preco: 1800, dificuldadeCriar: 13, dificuldadeInstalar: 14 },
    { nivel: 2, tipoEfeito: "modificador", valorEfeito: 2, receita: "3 eletrônicos, 2 eletrônicos avançados", preco: 3500, dificuldadeCriar: 15, dificuldadeInstalar: 16 },
    { nivel: 3, tipoEfeito: "especializacao", valorEfeito: 3, receita: "3 eletrônicos, 2 eletrônicos avançados, 1 material especial", preco: 7000, dificuldadeCriar: 17, dificuldadeInstalar: 18 },
    { nivel: 4, tipoEfeito: "especializacao", valorEfeito: 4, receita: "4 eletrônicos, 3 eletrônicos avançados, 2 materiais especiais", preco: 13000, dificuldadeCriar: 19, dificuldadeInstalar: 20 },
    { nivel: 5, tipoEfeito: "especializacao", valorEfeito: 5, receita: "4 eletrônicos, 4 eletrônicos avançados, 3 materiais especiais", preco: 22000, dificuldadeCriar: 21, dificuldadeInstalar: 22 }
];

// Slots de chip que uma Tomada de dado nível suporta. Cai pra 0 fora da
// faixa 1-5 (nível inválido/não definido ainda) em vez de estourar.
export function slotsTomada(nivel) {
    const linha = TOMADA_NIVEIS.find(t => t.nivel === Number(nivel));
    return linha ? linha.slots : 0;
}

// Efeito mecânico do Chip por nível — null fora da faixa 1-5.
export function efeitoChip(nivel) {
    const linha = CHIP_NIVEIS.find(c => c.nivel === Number(nivel));
    return linha ? { tipo: linha.tipoEfeito, valor: linha.valorEfeito } : null;
}

export function rotuloTag(tagKey) {
    const t = TAGS_ITEM.find(t => t.key === tagKey);
    return t ? t.label : tagKey;
}

export function tagTemNivel(tagKey) {
    const t = TAGS_ITEM.find(t => t.key === tagKey);
    return t ? t.temNivel : false;
}

// Tags cujo item pode, opcionalmente, LIMITAR a rolagem da perícia
// vinculada ao nível do próprio item (checkbox "Limitar rolagem" no
// modal — ver el.modalLimitarRolagem em ficha.js). Regra do manual:
// Arrombamento/Destrave, Hacking/Eletrônico e as perícias de criação
// (Ofícios Utilitários, Armeiro, Mecânica Automotiva, Explosivos,
// Eletrônica, Química, Biomecânica) usando Ferramentas de Criação —
// ex.: perícia Arrombamento 3 mas notebook nível 2 só rola com +2.
// Feito como flag opcional por item (em vez de hard-code da regra
// sempre-ativa) porque nem toda mesa/item quer essa restrição — ex.
// um Destrave "mestre" que o Narrador queira liberar sem cap. Só as
// tags abaixo mostram o checkbox; Arma e Explosivo, mesmo tendo
// nível, NÃO entram aqui (não é regra do manual pra combate).
export function tagPermiteLimiteRolagemPorNivel(tagKey) {
    return tagKey === "destrave" || tagKey === "eletronico" ||
        tagKey === "ferramenta_criacao" || tagKey === "ferramenta_criacao_quimica" ||
        tagKey === "ferramenta_criacao_biomecanica";
}

export function ehArma(tagKey) {
    return tagKey === "arma";
}

// Explosivo é tratado como uma categoria de dano PRÓPRIA, separada de
// "Arma" — uma bomba/granada não é uma arma disfarçada, é o item que a
// tag já promete (ver TAGS_ITEM acima). Fora isso, ela reaproveita a
// MESMA infraestrutura de dano de uma arma (dano base, tipo de dano,
// modificações — ver "Configuração da arma" no modal de item e
// atualizarCamposPorTag/lerConfigArmaDoModal em ficha.js), só que sem
// escala (o dano de uma explosão não escala com o atributo de quem
// arremessa, ao contrário de uma arma branca) e sem os campos
// exclusivos de arma de fogo. ehArmaOuExplosivo é o helper que os
// pontos do sistema que só precisam saber "isso causa dano de verdade,
// como uma arma" (ex.: liberar o botão de atacar em combate, mostrar a
// seção de dano no modal de item) devem usar; ehArma sozinho continua
// servindo pra tudo que É específico de arma (carregador, arma de
// fogo, escala corpo a corpo, checkbox "equipável" implícito etc.).
export function ehExplosivo(tagKey) {
    return tagKey === "explosivo";
}

export function ehArmaOuExplosivo(tagKey) {
    return ehArma(tagKey) || ehExplosivo(tagKey);
}

export function ehProdutoQuimico(tagKey) {
    return tagKey === "produto_quimico";
}

// ---------------------------------------------------------------------
// Explosivos (manual pg. 82) — os 5 modelos padrão de bomba da perícia
// Explosivos. Cada um tem DUAS dificuldades (teste e dif "criar e
// armar"): a primeira é rolada na hora de CRIAR o item (perícia
// Explosivos, resolverCriacaoReceita em ficha.js); a segunda é a que
// fica gravada no item pronto e é rolada de novo toda vez que ele for
// ARMADO/usado (ver dificuldadeArmar no item, e "Usar" em combate —
// abrirModalArmarExplosivo). Raio e dano são só referência informativa
// pro Mestre aplicar manualmente (o sistema não simula área/alcance).
// Dados da perícia Química (bombas por pontos de material) ficam de
// fora por enquanto — não implementados.
// ---------------------------------------------------------------------
export const EXPLOSIVOS_PADRAO = [
    { nome: "Granular / Pequeno Porte", nivel: 1, dano: 50, raio: 2, dificuldadeCriar: 12, dificuldadeArmar: 8, receita: "1 metal leve, 1 CEB", preco: 2650, descricao: "Pequena carga para portas comuns ou equipamentos." },
    { nome: "Carga de Ruptura", nivel: 2, dano: 100, raio: 3, dificuldadeCriar: 14, dificuldadeArmar: 10, receita: "1 metal leve, 2 CEB", preco: 5200, descricao: "Dano a veículos leves e cofres pequenos." },
    { nome: "Dispositivo de Sabotagem", nivel: 3, dano: 200, raio: 4, dificuldadeCriar: 16, dificuldadeArmar: 12, receita: "1 metal leve, 3 CEB, 1 eletrônico", preco: 30700, descricao: "Destrói veículos blindados e derruba pequenos edifícios." },
    { nome: "Demolição Estrutural", nivel: 4, dano: 300, raio: 6, dificuldadeCriar: 18, dificuldadeArmar: 14, receita: "2 metais leves, 4 CEB, 1 eletrônico", preco: 41300, descricao: "Derruba prédios." },
    { nome: "Termobárica / Arrasa Quarteirão", nivel: 5, dano: 600, raio: 10, dificuldadeCriar: 22, dificuldadeArmar: 18, receita: "2 metais leves, 5 CEB, 2 eletrônicos", preco: 130100, descricao: "Aniquilação total no alcance e efeitos colaterais até 50m. Consome oxigênio: qualquer ser vivo no raio faz teste de Constituição (dif 20) ou desmaia por 1d4 turnos." }
];

// Módulos de detonação (manual pg. 81) — item À PARTE, acoplado ao
// explosivo na criação, sem teste pra juntar os dois (só a criação do
// módulo em si tem teste, com a perícia/dificuldade daqui). Determinam
// COMO o explosivo arma/detona (fusível, sensor, controle remoto...).
export const MODULOS_DETONACAO = [
    { nome: "Fusível Simples", nivel: 1, efeito: "Queima por até três turnos antes de explodir. Pode ser cortado. Pode ser usado como pino de granada — não precisa de teste pra armar e não dá pra interromper a detonação.", receita: "1 metal leve, 1 eletrônico", preco: 350, periciaCriacao: "Ofícios Utilitários", dificuldadeCriar: 8 },
    { nome: "Fio de Trava", nivel: 1, efeito: "Ativa se o fio for rompido. Usado como booby trap.", receita: "1 metal leve, 1 eletrônico", preco: 350, periciaCriacao: "Ofícios Utilitários", dificuldadeCriar: 9 },
    { nome: "Temporizador Digital", nivel: 2, efeito: "Programável de um segundo a vinte e quatro horas.", receita: "2 eletrônicos, 1 eletrônico avançado", preco: 1000, periciaCriacao: "Eletrônica", dificuldadeCriar: 10 },
    { nome: "Sensor de Pressão", nivel: 2, efeito: "Ativa ao ser pisado por dois quilos ou mais.", receita: "1 metal leve, 2 eletrônicos, 1 eletrônico avançado", preco: 1150, periciaCriacao: "Eletrônica", dificuldadeCriar: 12 },
    { nome: "Controle Remoto (Celular)", nivel: 2, efeito: "Alcance global (com sinal de rede). Pode ser rastreado.", receita: "2 eletrônicos, 1 eletrônico avançado", preco: 1000, periciaCriacao: "Eletrônica", dificuldadeCriar: 12 },
    { nome: "Controle Remoto (Rádio)", nivel: 2, efeito: "Alcance cem metros. Sinal pode ser interceptado (Hacking dif 14).", receita: "2 eletrônicos, 2 eletrônicos avançados", preco: 1600, periciaCriacao: "Eletrônica", dificuldadeCriar: 12 },
    { nome: "Sensor de Movimento", nivel: 3, efeito: "Ativa ao detectar calor ou vibração num raio de dois metros.", receita: "2 eletrônicos, 2 eletrônicos avançados", preco: 3200, periciaCriacao: "Eletrônica", dificuldadeCriar: 13 },
    { nome: "Frequência de Rádio Codificada", nivel: 3, efeito: "Sinal criptografado (Hacking dif 18). Alcance quinhentos metros.", receita: "2 eletrônicos, 2 eletrônicos avançados", preco: 3200, periciaCriacao: "Eletrônica", dificuldadeCriar: 14 }
];

export function ehCarregador(tagKey) {
    return tagKey === "carregador";
}

// Ver comentário na entrada "acessorio_arma" de TAGS_ITEM acima.
export function ehAcessorioArma(tagKey) {
    return tagKey === "acessorio_arma";
}

export function ehProjetil(tagKey) {
    return tagKey === "projetil";
}

// Item container (ex.: mochila, bolsa, malote — tag "recipiente"; ou
// uma peça de roupa que também guarda itens — tag "vestimenta", ex.:
// jaqueta com bolsos internos) — outros itens do inventário podem ser
// guardados dentro dele (ver item.dentroDe e as funções de container
// em inventario.js). As duas tags funcionam de forma IDÊNTICA daqui
// pra frente (volume, tamanho, compartimentos, subtipoPorte etc.) —
// a diferença é só de categorização/exibição pro jogador escolher a
// tag que melhor descreve o item (uma calça é "vestimenta", uma
// mochila é "recipiente"). subtipoPorte (roupa/cinto/mochila/
// bolsa_mao — ver SUBTIPOS_PORTE) continua sendo quem decide o
// comportamento de fato (ocupa mão, exclusividade), não a tag.
export function ehContainer(tagKey) {
    return tagKey === "recipiente" || tagKey === "vestimenta";
}

// ---------------------------------------------------------------------
// Volume — Fase 0/1 do sistema de "cabe ou não cabe" (ver conversa de
// design: peso já limita quanto dá pra carregar, volume limita quanto
// dá pra GUARDAR num recipiente específico). Dois eixos, cada um
// resolvendo um problema diferente:
//
//   - volume (número, soma) — igual peso: quanto espaço o item ocupa.
//     Empilhável (peso × quantidade) via mesma lógica de
//     pesoUnitario/quantidade — ver lerPesoVolumeEQuantidadeDoModal em
//     ficha.js (Fase 3).
//   - tamanho (categoria, TAMANHOS_ITEM abaixo) — trava binária,
//     independente da soma: um item "Comprido" (katana, fuzil) não
//     cabe num recipiente que só aceita até "Médio", nem que sobre
//     volume numérico. Resolve o problema que volume puro não resolve
//     sozinho (comprimento ≠ volume).
//
// Campos novos no item (fichaAtual.inventario[id]), gravados pelo
// modal (Fase 3) e lidos por itemCabeNoContainer (Fase 2, inventario.js):
//   item.volume            — total (como peso)
//   item.volumeUnitario    — só pra reexibir no modal em item empilhável
//   item.tamanho           — key de TAMANHOS_ITEM
//
// Campos novos SÓ em item com ehContainer(tag) === true:
//   item.capacidadeVolume     — soma máxima de volume que cabe dentro
//   item.tamanhoMaximoAceito  — key de TAMANHOS_ITEM, o maior que entra
// ---------------------------------------------------------------------

// Ordem importa: cada key é estritamente maior que a anterior — é o
// que permite comparar "cabe ou não" (ver tamanhoCabe abaixo) sem
// precisar de uma tabela de comparação à parte.
export const TAMANHOS_ITEM = [
    { key: "pequeno", label: "Pequeno (cabe no bolso/mão — faca, celular, carregador de pistola)" },
    { key: "medio", label: "Médio (cabe numa mochila — pistola, notebook, colete)" },
    { key: "grande", label: "Grande (precisa de mochila/mala grande — fuzil desmontado, escudo)" },
    { key: "comprido", label: "Comprido (não dobra — katana, fuzil montado, lança; só cabe em recipiente feito pra isso)" }
];

export function rotuloTamanho(tamanhoKey) {
    const t = TAMANHOS_ITEM.find(t => t.key === tamanhoKey);
    return t ? t.label : tamanhoKey;
}

// true se um item desse tamanho cabe num recipiente cujo maior
// tamanho aceito é tamanhoMaximoAceito. Sem tamanho definido em
// nenhum dos dois lados (dado antigo/recipiente ainda não configurado
// — ver Fase 7, migração), não trava: deixa passar, quem trava de
// verdade é a capacidade em volume.
export function tamanhoCabe(tamanhoItem, tamanhoMaximoAceito) {
    if (!tamanhoItem || !tamanhoMaximoAceito) return true;
    const idxItem = TAMANHOS_ITEM.findIndex(t => t.key === tamanhoItem);
    const idxMax = TAMANHOS_ITEM.findIndex(t => t.key === tamanhoMaximoAceito);
    if (idxItem === -1 || idxMax === -1) return true;
    return idxItem <= idxMax;
}

// Carregador, quando criado, define quantos projéteis cabem nele.
export function tagExigeCapacidadeCarregador(tagKey) {
    return ehCarregador(tagKey);
}

// ---------------------------------------------------------------------
// Sistema de Slots de Porte (Fase 8 — ver projeto-slots-porte.txt).
// Só existem 2 slots totalmente livres: as MÃOS. Roupa/cinto/mochila
// são a exceção porque são recipientes (ehContainer) — não ocupam mão,
// mas precisam estar "equipadas" (vestidas/carregadas) pra contarem
// como levadas soltas em "levando consigo". Cada subtipo define:
//   - ocupaMao: se estar "equipada" desse subtipo consome mão (só
//     bolsa_mao consome; roupa/cinto/mochila não)
//   - exclusivo: se só pode existir 1 desse subtipo equipada por vez
//     (não dá pra vestir 2 calças ao mesmo tempo)
// ---------------------------------------------------------------------
export const SUBTIPOS_PORTE = [
    { key: "mochila",   label: "Mochila (vai nas costas)",        ocupaMao: false, exclusivo: false },
    { key: "roupa",     label: "Peça de roupa (veste no corpo)",  ocupaMao: false, exclusivo: false },
    { key: "cinto",     label: "Cinto (veste na cintura)",        ocupaMao: false, exclusivo: false },
    { key: "bolsa_mao", label: "Bolsa/maleta de mão",             ocupaMao: true,  exclusivo: false }
];
// exclusivo = true: só pode ter 1 desse subtipo "equipada" (ativa) ao
// mesmo tempo (impediria vestir 2 calças, por ex). Por enquanto NENHUM
// subtipo é exclusivo — o jogo é monitorado pelo Mestre item a item,
// então dá pra vestir cinto + jaqueta + mochila + colete (etc.) tudo
// ao mesmo tempo sem trava nenhuma de "só 1 roupa" ou "só 1 cinto". Se
// no futuro a mesa quiser reintroduzir esse limite (ex.: só 1 peça de
// roupa "de baixo" por vez), basta virar `exclusivo: true` de volta no
// subtipo desejado aqui — o resto do sistema (itemPodeEquiparContainer,
// o botão "equipada" na lista) já reage a essa flag automaticamente,
// sem precisar mexer em mais nada.
//
// PREPARADO PRA FUTURO — Slots de Equipamento (ainda sem spec, ver
// pedido do jogador): a ideia é ter uma lista fechada de "lugares no
// corpo" (ex.: cabeça, torso, pernas, cintura, costas, mão) e cada
// item equipável apontar pra um `slot` específico, em vez de só um
// `subtipoPorte` genérico. Hoje NÃO existe essa lista — de propósito,
// pra não inventar um molde que não bata com o que a mesa definir
// depois. Quando a lista vier, os pontos de entrada são:
//   1. Uma nova constante aqui do lado de SUBTIPOS_PORTE, tipo
//      `export const SLOTS_EQUIPAMENTO = [{ key, label }, ...]`
//      (mesmo formato de TAMANHOS_ITEM/SUBTIPOS_PORTE).
//   2. Campo novo no item — `item.slot` (key de SLOTS_EQUIPAMENTO) —
//      normalizado em normalizarInventario (normalizacao.js), do lado
//      de subtipoPorte/compartimentos, com default null/não migrado
//      pra não quebrar item antigo.
//   3. itemPodeEquiparContainer (inventario.js) troca a exclusividade
//      de "por subtipoPorte" pra "por slot": só 1 item com
//      `equipada=true` por `item.slot` ao mesmo tempo — a função já
//      tem esse formato de checagem pronto, só troca o campo comparado
//      (`it.subtipoPorte === item.subtipoPorte` vira
//      `it.slot === item.slot`).
//   4. Campo "Slot" no modal (ficha.html/ficha.js), do lado do campo
//      "Tipo de porte" (`#modal-campo-subtipo-porte`) — mesmo padrão
//      de <select> populado a partir da constante nova.
// Enquanto isso não existir, o sistema continua funcionando do jeito
// atual (subtipoPorte + exclusivo, sem exclusividade nenhuma ligada).

export function rotuloSubtipoPorte(subtipoKey) {
    const s = SUBTIPOS_PORTE.find(s => s.key === subtipoKey);
    return s ? s.label : subtipoKey;
}

export function subtipoPorteOcupaMao(subtipoKey) {
    const s = SUBTIPOS_PORTE.find(s => s.key === subtipoKey);
    return s ? s.ocupaMao : false;
}

// Decide se um item "levando consigo" e equipado ocupa uma mão do
// personagem (ver maosDisponiveis em inventario.js). Container (roupa/
// recipiente) segue seu subtipoPorte (só bolsa_mao ocupa mão hoje).
// Qualquer item comum equipável — arma, carregador solto (fora da
// arma), item marcado equipável, ou item comum qualquer segurado solto
// — sempre ocupa mão: é o que fica "na mão" em vez de guardado (ver
// item.dentroDe) ou vestido.
export function itemOcupaMao(tagKey, subtipoPorte) {
    if (ehContainer(tagKey)) return subtipoPorteOcupaMao(subtipoPorte);
    return true;
}

export function subtipoPorteExclusivo(subtipoKey) {
    const s = SUBTIPOS_PORTE.find(s => s.key === subtipoKey);
    return s ? s.exclusivo : false;
}

// Projétil é um item "de estoque": guarda quantos projéteis daquele
// calibre esse item representa (o que entra no carregador ao carregar).
export function tagExigeQuantidadeProjetil(tagKey) {
    return ehProjetil(tagKey);
}

// Quantidade genérica ("tenho 3 desse item") — igual a como munição já
// funciona (Peso total = Peso unitário × Quantidade), só que pra
// qualquer item, não só projétil. Fica de fora das tags que já têm o
// próprio jeito de contar "quanto tem": Projétil (rounds — reload é
// item por item, cada carregador puxa dali) e Material de criação
// (estoque com qualidade, ver materialQuantidade). Carregador também
// fica de fora: cada um guarda seu próprio estado de munição atual
// (municaoAtual), então "empilhar" vários no mesmo registro quebraria
// esse controle por unidade.
export function tagTemQuantidadeGeral(tagKey) {
    return !ehProjetil(tagKey) && tagKey !== "material" && !ehCarregador(tagKey);
}

// ---------------------------------------------------------------------
// Classes de Proteção Balística (manual pg. 53) — indicam até qual
// calibre um colete aguenta com eficácia, e (aqui) também o calibre de
// uma arma de fogo, pra confronto direto arma x colete na hora do dano.
// ---------------------------------------------------------------------
export const CLASSES_PROTECAO = [
    { key: "I", label: "Classe I — .22 LR, .380 ACP, .38 Special (baixo poder)" },
    { key: "II", label: "Classe II — 9mm, .40 S&W, .45 ACP, 10mm Auto" },
    { key: "III", label: "Classe III — .357 SIG, .41 Magnum, .44 Magnum" },
    { key: "IIIA", label: "Classe IIIA — 5.56x45mm, 5.45x39mm, 7.62x39mm (fuzis leves)" },
    { key: "IV", label: "Classe IV — 7.62x51mm (.308), 6.5 Creedmoor, 7.62x54mmR" },
    { key: "V", label: "Classe V — .338 Lapua, .50 BMG, 14.5x114mm (pesado)" }
];

export function rotuloClasseProtecao(classeKey) {
    const c = CLASSES_PROTECAO.find(c => c.key === classeKey);
    return c ? c.label : classeKey;
}

// Só armas de fogo (não brancas) usam classe de proteção — é o calibre
// delas que determina contra qual colete elas são eficazes.
export function ehArmaDeFogo(periciaUso) {
    return PERICIAS_ARMA_FOGO.includes(periciaUso);
}

export function tagExigeClasseProtecao(tagKey, periciaUso) {
    // Armas de fogo pararam de usar Classe de Proteção pra confronto de
    // combate (agora usam Dificuldade de Acerto própria, pg. 95-97), mas
    // o mesmo select de CLASSES_PROTECAO virou o campo de CALIBRE:
    // colete pergunta até que calibre ele aguenta; carregador e projétil
    // perguntam de que calibre eles são; e arma de fogo pergunta que
    // calibre ela dispara — é isso que casa arma, carregador e projétil.
    if (tagKey === "colete") return true;
    if (ehCarregador(tagKey) || ehProjetil(tagKey)) return true;
    if (ehArma(tagKey) && ehArmaDeFogo(periciaUso)) return true;
    return false;
}
