// CHUVA DE NEON — regras-veiculos-uso (recortado do antigo regras.js)
import { custoUpgradeVeiculoTabela, ehFerramentaCriacaoGeral, TABELA_PONTUACAO_FUGA, ehArma } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { atributoEfetivoVeiculo, podeInstalarAcessorio } from "./regras-veiculos.js?v=20270101-concentracao1";

// =====================================================================
// ACESSÓRIOS-ARMA (Truck Pistol, Metralhadora de Teto, Torreta Tática —
// manual pg. 37-38) — Fase 5c do plano (ver plano-acessorios-veiculo.txt,
// seção "FASE 5c"). Nenhuma tabela nova de dano/dificuldade: os três SÃO
// armas de verdade e vivem como item comum de inventário (tag "arma",
// TAGS_ITEM em dados-manual.js) — a única peça nova é o ponteiro
// item→veículo (`item.instaladoEmVeiculoId`, ver normalizarInventario em
// normalizacao.js) e o controle de slot em cima dele, que reaproveita
// 100% de podeInstalarAcessorio acima. Disparo em si (dano, dificuldade,
// perícia) continua vivendo inteiro no item, sem nenhuma função nova
// aqui — quem dispara usa o mesmo fluxo de "Usar" que qualquer outra
// arma do inventário já usa (iniciarUsoItem, ficha.js).
// =====================================================================

// Devolve, do inventário de UMA ficha, os itens-arma montados neste
// veículo específico — usado tanto pra somar contra o pool de slots
// (slotsAcessoriosUsados/Livres acima) quanto pra desenhar a lista de
// "armas instaladas" no card do veículo (ficha.js). `inventario` é o
// objeto bruto `fichaAtual.inventario` (chave = itemId); devolve um
// array de `{ id, ...item }` pra quem consumir já ter o id à mão.
export function itensArmaInstaladosEmVeiculo(inventario, veiculoId) {
    if (!veiculoId) return [];
    return Object.entries(inventario || {})
        .filter(([, it]) => it && ehArma(it.tag) && it.instaladoEmVeiculoId === veiculoId)
        .map(([id, it]) => ({ id, ...it }));
}

// Só valida se a arma cabe no pool de slots livres do veículo — não
// grava nada (quem chama, ficha.js, grava item.instaladoEmVeiculoId
// depois de confirmar `true` aqui). `item` é o item de inventário (usa
// `item.nivelTag`, o mesmo campo que já vale como "nível" pra qualquer
// tag com `temNivel: true` — ver TAGS_ITEM). `itensArmaInstalados` é o
// resultado de itensArmaInstaladosEmVeiculo acima, já sem contar o
// próprio item sendo instalado (quem chama filtra isso, se for o caso
// de reinstalar/trocar de veículo).
export function instalarArmaNoVeiculo(item, veiculo, itensArmaInstalados = []) {
    return podeInstalarAcessorio(veiculo, { nivel: item && item.nivelTag }, itensArmaInstalados);
}

// Penalidade situacional (manual pg. 37-38): "piloto atira com -2 por
// estar dirigindo" — só a Truck Pistol permite disparo por quem está no
// volante; Metralhadora de Teto e Torreta Tática exigem
// passageiro/copiloto (quem pilota não pode disparar essas duas). Não
// existe, ainda, um registro formal de "quem está pilotando agora"
// nesta ficha de veículo (isso só passa a existir de verdade na Fase 9,
// veículo como participante de combate) — por isso esta função só
// devolve o número da penalidade em si; a decisão de SE ela se aplica
// (quem está atirando é quem está no volante neste turno?) fica manual,
// a critério do Mestre/jogador na hora de rolar (mesmo espírito de
// efeitoOleoVeiculo/efeitoCospePregoVeiculo acima, que também só
// calculam a consequência sem arbitrar sozinhos o contexto da mesa).
export const PENALIDADE_ARMA_VEICULO_PILOTANDO = -2;

// =====================================================================
// EFEITOS DOS ACESSÓRIOS PASSIVOS (manual pg. 37-38) — Fase 5b do plano
// (ver plano-acessorios-veiculo.txt, seção "FASE 5b"). Só os dois
// acessórios que têm efeito mecânico reaproveitável em cima de uma peça
// que já existe (bonusTemporario) ganham função própria — os outros 7
// (Pneu para Neve, Compartimento Secreto, Para-choque Mad Max,
// Dispositivo — passivos; No Network — só um teste de Eletrônica pra
// operar, sem efeito mecânico pra calcular; IA de Bordo, Lança Fumaça —
// só "usadoNestaCena", também sem fórmula) não precisam de nada aqui, o
// texto do catálogo já é o efeito inteiro. Funções PURAS, sem Firebase.
// =====================================================================

// Óleo (manual pg. 37): quem estiver perseguindo precisa passar em
// Dirigir Veículos dif. 14 — falhando, sofre -2 em ações de direção por
// 1 turno. `resultadoTeste` é o total (d20+mod) de QUEM PERSEGUIU,
// rolado onde quer que essa rolagem aconteça (perseguição ativa, Fase
// 7, ou fora dela) — esta função só decide a consequência, não rola
// nada. Devolve um objeto pronto pra virar uma entrada de
// bonusTemporarios negativa (ver comentário de bonusTemporarios,
// atributoEfetivoVeiculo acima) com `expiraEm: "1 turno"` — campo
// textual/informativo pro Mestre saber quando limpar (o veículo ainda
// não é participante de combate — Fase 9 — então não há um contador de
// turno automático pra expirar sozinho; até lá, o Mestre limpa na mão,
// mesmo botão "Limpar" que já existe pros bônus de manobra).
export function efeitoOleoVeiculo(resultadoTeste) {
    const sucesso = Number(resultadoTeste) >= 14;
    if (sucesso) return { sucesso: true, bonusTemporario: null };
    return {
        sucesso: false,
        bonusTemporario: { atributo: "controle", valor: -2, motivo: "Óleo (perseguidor)", expiraEm: "1 turno" }
    };
}

// Cospe Prego (manual pg. 37): quem estiver perseguindo precisa passar
// em Dirigir Veículos dif. 18 — falhando, sofre -3 Controle; se o
// resultado ficar abaixo de 13 (falha feia, não só "não bateu 18"), o
// perseguidor é deixado pra trás. Mesmo espírito de efeitoOleoVeiculo
// acima: só calcula, não rola nada. `perseguidorDeixadoParaTras: true`
// é o sinal pra quem chamar (dentro de uma Perseguição ativa, Fase 7)
// decidir se chama removerParticipantePerseguicao ou, se só sobrar um
// lado, vencedorPerseguicao antecipado (mestre.js/regras.js) — testado
// fora de perseguição, esse sinal é só narrativo (o Mestre decide o que
// significa "deixado pra trás" na cena).
export function efeitoCospePregoVeiculo(resultadoTeste) {
    const resultado = Number(resultadoTeste) || 0;
    const sucesso = resultado >= 18;
    if (sucesso) return { sucesso: true, bonusTemporario: null, perseguidorDeixadoParaTras: false };
    return {
        sucesso: false,
        bonusTemporario: { atributo: "controle", valor: -3, motivo: "Cospe Prego (perseguidor)", expiraEm: "1 turno" },
        perseguidorDeixadoParaTras: resultado < 13
    };
}

// ---------------------------------------------------------------------
// Chave física do veículo (ver plano-veiculos.txt, adendo "chave"):
// todo veículo criado pelo Mestre nasce trancado (ver `trancado` em
// normalizarVeiculos, normalizacao.js) e vem com um item-chave criado
// junto no inventário da MESMA ficha (ver salvarVeiculoDoModal em
// ficha.js). Só dá pra destrancar se a ficha tiver, no inventário, um
// item tag "chave" cujo veiculoId aponte pra esse veículo — não
// importa qual item exatamente (cópia perdida e recriada pelo Mestre
// também serve), por isso é uma busca e não uma comparação direta de
// id. Fora do escopo por enquanto: chave "sumir" da ficha de quem
// destrancou pra ficha de quem furtou o carro (isso já existe como
// mecanismo genérico de troca de item entre fichas — "dar_item" — só
// não tem nenhuma trava especial de veículo em cima disso ainda).
// ---------------------------------------------------------------------
export function veiculoTemChaveDisponivel(fichaAtual, veiculoId) {
    const inventario = (fichaAtual && fichaAtual.inventario) || {};
    return Object.values(inventario).some(it => it && it.tag === "chave" && it.veiculoId === veiculoId);
}

// Periodicidade (manual pg. 41): corrida = semanal, carga = quinzenal,
// pessoal = mensal. Convertido pra dias só como apoio a uma eventual
// integração futura com o calendário (fila automática, nos moldes do
// Custo de Vida semanal já existente) — por enquanto o pagamento é
// manual, sob demanda do jogador (ver plano-veiculos.txt, item 5).

// =====================================================================
// REPARO E UPGRADE DE ATRIBUTO — "ir ao mecânico" (manual pg. 38-39) —
// Fase 3 do plano (ver plano-veiculos-fase2.txt). Funções PURAS (só
// cálculo, sem Firebase) — a orquestração de consumir material/gravar
// o novo nível/limpar deterioração fica em ficha.js, igual ao resto
// desta seção do arquivo.
// =====================================================================

// "11 + nível do atributo" (manual pg. 38). No upgrade, `nivel` é o
// NÍVEL-ALVO que está sendo comprado (subir de 2 pra 3 = dificuldade
// 11+3=14). No reparo, `nivel` é o nível ATUAL do atributo que está
// sendo devolvido ao normal (não existe "nível-alvo" num reparo — ver
// custoReparoVeiculo abaixo) — mesma fórmula nos dois casos.
export function dificuldadeUpgradeVeiculo(nivel) {
    return 11 + (Number(nivel) || 0);
}

// Custo (preço + materiais) de subir o atributo `atributoKey` para o
// nível `nivelAlvo` (1 a 5) — puro lookup em CUSTOS_UPGRADE_VEICULO
// (dados-manual.js). Devolve null se o atributo/nível não existir OU
// se aquela linha da tabela ainda não tiver sido preenchida (ver
// comentário no topo da tabela) — quem chama trata null como "sem
// dado, upgrade indisponível por enquanto", nunca como "grátis".
export function custoUpgradeVeiculo(atributoKey, nivelAlvo) {
    return custoUpgradeVeiculoTabela(atributoKey, nivelAlvo);
}

// Aplica o ajuste de preço da mesa (mestre.js — ouvirFatorPrecoMateriaisVeiculo/
// definirFatorPrecoMateriaisVeiculo, guardado em CN$ fatorPercentual %) por
// cima de um preço base do manual. Puro — não sabe de banco nem de mesa,
// só faz a conta; quem chama já traz o fator já lido/cacheado. `precoBase`
// null/undefined devolve null (sem dado, nada pra ajustar). Arredonda pra
// CN$ inteiro — preço fracionado não faz sentido na moeda do jogo.
export function precoVeiculoComFator(precoBase, fatorPercentual) {
    if (precoBase === null || precoBase === undefined) return null;
    const fator = Number(fatorPercentual) || 0;
    return Math.round((Number(precoBase) || 0) * (1 + fator / 100));
}

// Reparo (manual pg. 39: "matérias-primas iguais ao nível do atributo
// do veículo") não tem tabela própria — reaproveita a receita de subir
// "1 nível" (índice do nível-alvo 1 dentro de CUSTOS_UPGRADE_VEICULO) e
// multiplica a quantidade de cada material, e o preço, pelo nível ATUAL
// do atributo (mínimo 1, pra sempre exigir algum material mesmo com o
// atributo zerado/destruído). Devolve null se a receita-base (nível 1)
// ainda não estiver preenchida na tabela.
export function custoReparoVeiculo(atributoKey, nivelAtual) {
    const base = custoUpgradeVeiculoTabela(atributoKey, 1);
    if (!base) return null;
    const multiplicador = Math.max(1, Number(nivelAtual) || 0);
    return {
        preco: (Number(base.preco) || 0) * multiplicador,
        materiais: (base.materiais || []).map(m => ({
            ...m,
            quantidade: (Number(m.quantidade) || 0) * multiplicador
        }))
    };
}

// Kit de Ferramentas de Criação (geral, manual pg. 71 — mesmo item que
// já serve pra Explosivos/Armeiro/Ofícios Utilitários/Eletrônica, ver
// ehFerramentaCriacaoGeral em dados-manual.js) precisa ter nível >= o
// nível envolvido na ação: o nível-ALVO no upgrade, o nível ATUAL no
// reparo. Não é um valor fixo (por isso não é uma constante, é uma
// checagem parametrizada) — devolve true se ALGUM item do inventário
// da ficha atende.
export function veiculoTemKitFerramentasSuficiente(fichaAtual, nivelNecessario) {
    const inventario = (fichaAtual && fichaAtual.inventario) || {};
    const necessario = Number(nivelNecessario) || 0;
    return Object.values(inventario).some(it =>
        it && ehFerramentaCriacaoGeral(it.tag) && (Number(it.nivelTag) || 0) >= necessario
    );
}

// Remove só as deteriorações de UM atributo específico (usado quando
// esse atributo é reparado com sucesso — manual pg. 39, "some quando o
// veículo é consertado"). Deteriorações de OUTROS atributos continuam
// intactas — cada uma é reparada separadamente, uma de cada vez.
export function zerarDeterioracoesDoAtributoVeiculo(deterioracoes, atributoKey) {
    return (deterioracoes || []).filter(d => !(d && d.atributo === atributoKey));
}

// =====================================================================
// MANOBRAS DE VEÍCULO (manual pg. 41) — Fase 4 do plano (ver
// plano-veiculos-fase2.txt, seção "FASE 4"). Catálogo de dados em
// MANOBRAS_VEICULO (dados-manual.js) — aqui só a lógica em cima dele.
// =====================================================================

// Confere os requisitos NUMÉRICOS de uma manobra (manobra.requisitos)
// contra o nível EFETIVO de cada atributo do veículo (já descontando
// deteriorações e somando bônus temporários — mesma régua usada em
// todo o resto do sistema, ver atributoEfetivoVeiculo acima). Não
// confere manobra.requisitoExtra (Totozinho: "Velocidade igual à do
// outro veículo") — isso não tem como automatizar sem o outro veículo
// em cena, fica só como aviso textual na UI.
// Devolve { atende, faltando: [{ atributo, necessario, atual }] }.
export function veiculoAtendeRequisitosManobra(atributos, deterioracoes, bonusTemporarios, manobra) {
    const faltando = [];
    Object.entries((manobra && manobra.requisitos) || {}).forEach(([chave, minimo]) => {
        const necessario = Number(minimo) || 0;
        const atual = atributoEfetivoVeiculo(chave, atributos, deterioracoes, bonusTemporarios);
        if (atual < necessario) faltando.push({ atributo: chave, necessario, atual });
    });
    return { atende: faltando.length === 0, faltando };
}

// Decide o efeito MECÂNICO automático (dano numérico ou bônus de
// atributo) de uma manobra a partir do resultado do teste de Dirigir
// Veículos — só as manobras com `efeitoMecanico` preenchido
// (dados-manual.js: hoje, Cavalo de Pau e Drift) têm algo pra aplicar
// aqui; as demais (Grau, Corredor, Arranque(Comum), Totozinho, Retorno)
// devolvem { tipo: "nenhum" } — o efeito delas é só texto/narrativo ou
// depende de outra rolagem/entidade fora do que dá pra automatizar.
// `resultadoTeste` é o retorno de rolarERegistrar (precisa ter
// `sucesso` e `criticoNegativo`).
export function resolverEfeitoManobra(manobra, resultadoTeste) {
    const efeito = manobra && manobra.efeitoMecanico;
    if (!efeito) return { tipo: "nenhum" };
    const { sucesso, criticoNegativo } = resultadoTeste || {};
    let entrada = null;
    if (criticoNegativo && efeito.falhaCritica) entrada = efeito.falhaCritica;
    else if (!sucesso && efeito.falha) entrada = efeito.falha;
    else if (sucesso && efeito.sucesso) entrada = efeito.sucesso;
    return entrada ? { ...entrada } : { tipo: "nenhum" };
}

// =====================================================================
// CORRIDA E PERSEGUIÇÃO (manual pg. 42) — Fase 7a do plano (ver
// plano-veiculos-fase2.txt, seção "FASE 7"). Só a lógica que NÃO
// depende dos números ainda não preenchidos em TABELA_PONTUACAO_FUGA
// (dados-manual.js) fica 100% funcional agora; a que depende (pontos
// por resultado) devolve null enquanto a tabela estiver vazia, mesmo
// padrão de custoUpgradeVeiculoTabela.
// =====================================================================

// Resultado (total da rolagem de Dirigir Veículos contra a dificuldade
// combinada na mesa) → pontos ganhos na volta, por faixa de
// TABELA_PONTUACAO_FUGA, mais o bônus "+1 ponto extra por +2 acima de
// 20" do manual, aplicado por cima da faixa encontrada. Devolve null
// se a tabela ainda não tiver nenhuma faixa cadastrada (placeholder) —
// a UI (ficha.js) trata null como "dados ainda não cadastrados" e não
// deixa a rolagem virar pontuação sozinha.
export function pontosPorResultadoTesteFuga(resultado) {
    if (!TABELA_PONTUACAO_FUGA.length) return null;
    const valor = Number(resultado) || 0;
    const faixa = TABELA_PONTUACAO_FUGA.find(f => valor >= f.min && (f.max === null || valor <= f.max));
    if (!faixa || faixa.pontos === null || faixa.pontos === undefined) return null;
    const bonusAcimaDe20 = valor > 20 ? Math.floor((valor - 20) / 2) : 0;
    return faixa.pontos + bonusAcimaDe20;
}

// Compara a soma de pontos de cada lado ao fim das voltas necessárias,
// descontando -2 por cada rota de fuga encontrada (manual pg. 42) do
// TOTAL DO LADO ADVERSÁRIO — achar uma rota de fuga representa uma
// vantagem contra quem está perseguindo/sendo perseguido (ex.: o
// perseguido que escapa por uma rota alternativa atrapalha o avanço do
// perseguidor). Mesma regra descrita em toda a UI (ficha.js, "cada uma
// vale -2 pontos pro lado adversário no total final") e no comentário
// de perseguicaoAtiva/rotasFuga em mestre.js — CORRIGIDO aqui: a
// versão anterior descontava do próprio lado que encontrou a rota, o
// oposto do que o resto do sistema já documentava e mostrava na tela.
// Devolve { vencedor: "perseguido" | "perseguidor" | "empate",
// pontosPerseguido, pontosPerseguidor }. `rotasFugaEncontradasPorLado`
// é opcional — { perseguido: number, perseguidor: number } — default 0
// pros dois lados. Fase 7c grava esse contador em
// perseguicaoAtiva/rotasFuga (mestre.js,
// registrarTentativaRotaFugaPerseguicao); Fase 7d passa
// `perseguicaoAtiva.rotasFuga` direto aqui ao fim da corrida.
export function vencedorPerseguicao(perseguicaoAtiva, rotasFugaEncontradasPorLado = {}) {
    const participantes = Object.values((perseguicaoAtiva && perseguicaoAtiva.participantes) || {});
    const somaLado = (lado) => participantes.filter(p => p.lado === lado).reduce((soma, p) => soma + (Number(p.pontos) || 0), 0);
    const penalidadeRotaFuga = (lado) => 2 * (Number(rotasFugaEncontradasPorLado[lado]) || 0);

    // A penalidade de UM lado sai do total do lado OPOSTO.
    const pontosPerseguido = somaLado("perseguido") - penalidadeRotaFuga("perseguidor");
    const pontosPerseguidor = somaLado("perseguidor") - penalidadeRotaFuga("perseguido");

    let vencedor = "empate";
    if (pontosPerseguido > pontosPerseguidor) vencedor = "perseguido";
    else if (pontosPerseguidor > pontosPerseguido) vencedor = "perseguidor";

    return { vencedor, pontosPerseguido, pontosPerseguidor };
}
