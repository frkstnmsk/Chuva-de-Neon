// CHUVA DE NEON — normalizacao-inventario (recortado do antigo normalizacao.js)
import { ehContainer } from "../dados/dados-manual.js?v=20270101-concentracao1";


export function normalizarInventario(lista) {
    const out = {};
    for (const id of Object.keys(lista)) {
        const it = lista[id];
        out[id] = {
            nome: it.nome || "",
            descricao: it.descricao || "",
            modificadores: it.modificadores || [],
            ativo: it.ativo ?? true,
            // Miniatura opcional do item (ver configurarImagemItemGenerico
            // em ficha.js) — sem essa linha, a normalização apagava o
            // campo toda vez que a ficha recarregava do Firebase.
            imagem: it.imagem || null,
            tag: it.tag || "geral",
            nivelTag: it.nivelTag ?? null,
            // Checkbox "Limitar rolagem" (ver tagPermiteLimiteRolagemPorNivel
            // em dados-manual.js): quando true, a rolagem da perícia
            // vinculada ao usar este item fica travada no nível do
            // próprio item (nivelTag), mesmo que a perícia do
            // personagem seja mais alta. Default false (não muda
            // comportamento de itens antigos).
            limitarRolagemPorNivel: it.limitarRolagemPorNivel ?? false,
            peso: it.peso ?? 0,
            // Quantidade genérica (ver tagTemQuantidadeGeral em
            // dados-manual.js): pesoUnitario só existe pra tags que
            // usam esse esquema — pra elas, peso acima já é o TOTAL
            // (pesoUnitario × quantidade), calculado e gravado no
            // momento de salvar o item.
            pesoUnitario: it.pesoUnitario ?? null,
            // Volume/tamanho (Fase 0/7 do sistema "cabe ou não cabe" —
            // ver dados-manual.js e inventario.js). Item antigo (criado
            // antes desses campos existirem) cai nos defaults mais
            // permissivos possíveis: volume 0 e tamanho "pequeno" (o
            // menor da lista — tamanhoCabe deixa passar em qualquer
            // recipiente) — assim ele não "empurra" a capacidade de
            // ninguém nem trava por tamanho até o jogador/Mestre editar
            // o item e preencher de verdade.
            volume: it.volume ?? 0,
            volumeUnitario: it.volumeUnitario ?? null,
            tamanho: it.tamanho || "pequeno",
            // Recipiente antigo sem capacidadeVolume/tamanhoMaximoAceito
            // definidos fica null (não 0/"pequeno") — null é o valor que
            // itemCabeNoContainer/tamanhoCabe leem como "sem limite",
            // então o recipiente continua aceitando qualquer coisa até o
            // Mestre preencher esses campos de propósito. Isso evita
            // travar de uma vez toda mochila já em uso assim que a
            // funcionalidade entra no ar.
            capacidadeVolume: it.capacidadeVolume ?? null,
            tamanhoMaximoAceito: it.tamanhoMaximoAceito || null,
            quantidade: it.quantidade ?? null,
            categoria: it.categoria || "levando",
            // Subcategoria livre (criada pelo jogador/Mestre — ver
            // criarSubcategoriaCustom em inventario.js), só usada fora de
            // "Levando consigo" (lá a subdivisão é fixa/automática: Mãos x
            // Equipados, calculada na hora de renderizar, sem precisar de
            // campo nenhum — ver renderizarInventario). null = sem
            // subcategoria (cai no filtro "Todos").
            subcategoriaId: it.subcategoriaId || null,
            // Item guardado dentro de um recipiente (mochila etc. — ver
            // ehContainer/itensDentroDe em inventario.js). Estava faltando
            // aqui — mesmo bug de "campo apagado a cada recarga" que
            // materialTipo/ehSaldo já tiveram (ver comentário mais abaixo):
            // sem essa linha, todo item guardado numa mochila "soltava"
            // sozinho assim que a ficha recarregasse.
            dentroDe: it.dentroDe || null,
            // Sistema de Slots de Porte (Fase 8 — ver projeto-slots-porte.txt).
            // subtipoPorte/compartimentos só têm sentido em item com
            // ehContainer(tag) === true, mas ficam gravados soltos aqui
            // igual todo o resto do item (mesma classe de bug que
            // materialTipo/veiculoId já tiveram: se não estiver listado
            // aqui, é apagado a cada recarga da ficha). Container antigo
            // sem compartimentos ainda é migrado por normalizarCompartimentos,
            // logo abaixo, então aqui só preserva o que já existir.
            subtipoPorte: it.subtipoPorte || null,
            compartimentos: Array.isArray(it.compartimentos) ? it.compartimentos : null,
            // PREPARADO PRA FUTURO — quando o sistema de Slots de
            // Equipamento existir (lista de "lugares no corpo" tipo
            // cabeça/torso/pernas/cintura/costas/mão — ver nota grande
            // em SUBTIPOS_PORTE, dados-manual.js), o campo novo
            // `item.slot` entra bem aqui do lado, seguindo o mesmo
            // padrão: `slot: it.slot || null`. Não existe ainda de
            // propósito — sem a lista fechada de slots definida, não
            // tem o que normalizar.
            // Mãos necessárias pra segurar/equipar o item solto (default
            // 1 — arma de duas mãos usa 2). Vale pra qualquer item, não
            // só container.
            maosNecessarias: it.maosNecessarias ?? 1,
            // Dano/escala de improviso (usar como arma ou arremessar) e
            // "Feita para arremesso" — ver atualizarCamposImproviso.
            arremesso: !!it.arremesso,
            danoImproviso: it.danoImproviso ?? null,
            escalaImproviso: it.escalaImproviso ?? null,
            tipoImproviso: it.tipoImproviso ?? null,
            // Qual compartimento específico do container-pai este item
            // ocupa (ex: "c2"). Só importa quando dentroDe também está
            // preenchido.
            compartimentoId: it.compartimentoId || null,
            // Armas precisam estar equipadas (empunhadas) pra serem
            // usadas em combate — ver itemPodeUsar em inventario.js.
            // Itens que já existiam antes dessa trava nascem desequipados
            // (padrão seguro: o jogador precisa equipar explicitamente).
            equipada: it.equipada ?? false,
            // Equipável: além de arma (sempre equipável por natureza —
            // ver ehArma em itemEhEquipavel, inventario.js), qualquer
            // outro item pode ser marcado como tal no modal do item.
            equipavel: it.equipavel ?? false,
            // arma.dilacera/dilaceraEmGolpeNormal (item 7 do plano de
            // saúde/complicações): default false pra itens/armas
            // antigos que ainda não têm esses dois campos.
            arma: it.arma ? { ...it.arma, dilacera: it.arma.dilacera ?? false, dilaceraEmGolpeNormal: it.arma.dilaceraEmGolpeNormal ?? false } : null,
            // Produto Químico (tag "produto_quimico" — ver plano-quimicos-
            // cenario.txt): mesmo padrão de `it.arma`, só relevante pra essa
            // tag. Item com essa tag sem `it.quimico` ainda preenchido
            // (recém-criado ou item antigo) normaliza pro objeto default
            // (raio 0, sem dificuldade, sem tipo) em vez de null, já que pra
            // essa tag o bloco sempre é relevante.
            quimico: it.tag === "produto_quimico"
                ? {
                    raio: Number(it.quimico?.raio) || 0,
                    dificuldadeUsar: it.quimico?.dificuldadeUsar ?? null,
                    tipoEfeito: it.quimico?.tipoEfeito || "",
                    // Efeitos mecânicos do item (it.quimico.efeitos — gerado
                    // pelo modal via lerConfigQuimicoDoModal). Faltava aqui:
                    // toda normalização de ficha jogava esse array fora,
                    // deixando consumirDroga/painel de área sem nada pra
                    // disparar (Parte 8, item 5.1 do plano-automacao-
                    // materiais-quimicos-v3).
                    efeitos: Array.isArray(it.quimico?.efeitos) ? it.quimico.efeitos : [],
                    // Veículo de transporte (continuação da v3 — automação
                    // da entrega): pontosVeiculoTransporte precisa
                    // sobreviver à normalização pra restaurar a linha da
                    // receita ao reabrir o item pra edição (ver
                    // renderizarLinhasMateriaisQuimico em ficha.js); sem
                    // isso, editar um item já salvo zerava esse campo
                    // silenciosamente porque este bloco reconstrói o objeto
                    // do zero em vez de espalhar (...it.quimico).
                    pontosVeiculoTransporte: Number(it.quimico?.pontosVeiculoTransporte) || 0,
                    tipoEntrega: it.quimico?.tipoEntrega || "area",
                    tipoEntregaLabel: it.quimico?.tipoEntregaLabel || "Área"
                  }
                : (it.quimico || null),
            // Efeitos de Equipamento Médico (tag "equipamento_medico" —
            // ver plano-efeitos-equipamentos-medicos.txt, Fase 2). Mesmo
            // padrão de `modificadores` acima (array simples, sem objeto
            // default por tag como `quimico`/`implante` têm, já que aqui
            // não existe nenhum sub-campo obrigatório fora da lista em
            // si). Item sem esse campo ainda gravado (criado antes desse
            // plano, ou de qualquer tag que não seja equipamento médico)
            // normaliza pra array vazio — não quebra nada, só não tem
            // efeito nenhum até alguém cadastrar um.
            efeitosMedicos: Array.isArray(it.efeitosMedicos) ? it.efeitosMedicos : [],
            // Implante de Biomecânica (tag "biomecanica" — ver plano-
            // implantes-biomecanica.txt). Mesmo padrão de `it.quimico`
            // acima: só relevante pra essa tag, mas normaliza pro objeto
            // default em vez de null quando a tag bate, pra sempre ter
            // os campos prontos pro modal/UI ler sem checagem extra.
            // `instalado` é o que diferencia "produto comprado, ainda na
            // mochila" de "já implantado, mora no painel da aba Saúde".
            implante: it.tag === "biomecanica"
                ? {
                    subtipo: it.implante?.subtipo || null,
                    dificuldadeInstalar: it.implante?.dificuldadeInstalar ?? null,
                    funcoesEspeciais: it.implante?.funcoesEspeciais || "",
                    instalado: it.implante?.instalado ?? false,
                    // Testes de adaptação (Constituição, feitos pelo
                    // próprio paciente, sozinho, após a cirurgia — ver
                    // Fase 6 do plano): contagem de quantos já foram
                    // feitos e quantas falhas viraram rejeição parcial.
                    testesAdaptacaoFeitos: it.implante?.testesAdaptacaoFeitos ?? 0,
                    rejeicaoParcial: it.implante?.rejeicaoParcial ?? 0,
                    // Histórico simples da cirurgia (quem instalou/
                    // removeu, resultado, data) — só pra exibição no
                    // card, sem efeito mecânico.
                    historico: Array.isArray(it.implante?.historico) ? it.implante.historico : [],
                    // Marcado pela Fase 5 (confirmarAcaoPendente
                    // "instalar_implante", mestre.js) numa falha
                    // crítica de instalação — item vira sucata inútil,
                    // sem efeito mecânico automático além do aviso na
                    // Fase 9 (painel Implantes da aba Saúde).
                    quebrado: it.implante?.quebrado ?? false
                  }
                : (it.implante || null),
            periciaUso: it.periciaUso || null,
            // Carteira digital (Eletrônico ou Dinheiro físico — ver
            // ehTagQuePodeSerSaldo em dados-manual.js): saldoValor só
            // importa quando ehSaldo é true, mas preserva o valor mesmo
            // assim (evita perder o histórico se o jogador desmarcar e
            // marcar de novo). Eletrônico guarda DOIS saldos separados
            // (notas/moedas — pedido do grupo: mesmo item, saldos
            // independentes, cada um gasto/movido à parte na aba
            // Finanças). Item eletrônico ANTIGO que só tinha saldoValor
            // (de antes dessa separação existir) migra automaticamente
            // pra saldoNotas na primeira carga — sem isso o saldo dele
            // sumiria da tela sem aviso, mesmo continuando gravado.
            ehSaldo: it.ehSaldo ?? false,
            saldoValor: it.saldoValor ?? 0,
            saldoNotas: it.saldoNotas ?? (it.tag === "eletronico" ? (it.saldoValor ?? 0) : 0),
            saldoMoedas: it.saldoMoedas ?? 0,
            classeProtecao: it.classeProtecao || null,
            calibre: it.calibre || null,
            reducoesDano: Array.isArray(it.reducoesDano) ? it.reducoesDano : [],
            localProtegido: it.localProtegido || null,
            carregador: it.carregador || null,
            projetil: it.projetil || null,
            // Materiais de Criação (tag "material") — estavam faltando
            // aqui, então eram apagados a cada recarga da ficha (mesma
            // classe de bug que ehSaldo/saldoValor tinham antes de
            // entrar nessa lista). Ver uso em ficha.js (materialTipo,
            // qualidadesDoMaterial, agruparMateriaisPorTipo etc.).
            materialTipo: it.materialTipo ?? null,
            materialQualidade: it.materialQualidade ?? null,
            materialQuantidade: it.materialQuantidade ?? null,
            // Chave de veículo (tag "chave" — ver plano-veiculos.txt):
            // aponta pro id do veículo que essa chave destranca (mesmo
            // padrão de referência cruzada que dentroDe usa pra
            // recipientes). Mesma classe de bug do materialTipo/ehSaldo
            // se esquecido aqui — teria sido apagado a cada recarga.
            veiculoId: it.veiculoId || null,
            // Acessório-arma montado no veículo (tag "arma" — Fase 5c do
            // plano, ver plano-acessorios-veiculo.txt, seção "FASE 5c"):
            // ponteiro pro veículo onde este item está instalado, mesmo
            // espírito do `veiculoId` da chave acima (referência cruzada,
            // não cópia) — null = "na mão"/guardado, fora de qualquer
            // veículo. Mesma classe de bug do materialTipo/ehSaldo se
            // esquecido aqui.
            instaladoEmVeiculoId: it.instaladoEmVeiculoId || null,
            // Onde no carro a arma fica (texto livre — "traseira",
            // "teto", "torreta" etc.): o manual só dá exemplos, não uma
            // lista fechada de posições, então não vira enum. Só
            // informativo pra UI, sem efeito mecânico.
            slotVeiculo: it.slotVeiculo || null
        };
    }
    return out;
}

// Sistema de Slots de Porte (Fase 8 — ver projeto-slots-porte.txt, seção
// 6). Containers já existentes (criados antes dessa mudança, com
// capacidadeVolume/tamanhoMaximoAceito soltos no item, sem
// subtipoPorte/compartimentos) precisam ser convertidos automaticamente
// ao carregar a ficha — sem exigir nenhuma ação manual do jogador/Mestre.
// Chamada depois de normalizarInventario já ter rodado (precisa dos
// campos novos já presentes no objeto, mesmo que null/vazios).
export function normalizarCompartimentos(fichaAtual) {
    const inventario = (fichaAtual && fichaAtual.inventario) || {};

    for (const item of Object.values(inventario)) {
        if (!item || !ehContainer(item.tag)) continue;

        if (!item.compartimentos || item.compartimentos.length === 0) {
            item.compartimentos = [{
                id: "principal",
                nome: "Principal",
                capacidadeVolume: item.capacidadeVolume ?? 0,
                tamanhoMaximoAceito: item.tamanhoMaximoAceito ?? null
            }];
            // Os campos soltos antigos somem — o dado real agora mora
            // dentro do compartimento "principal" criado acima.
            delete item.capacidadeVolume;
            delete item.tamanhoMaximoAceito;
        }

        // Default seguro pra não quebrar mochilas já vestidas: um
        // container antigo não tem como saber se era roupa/cinto/bolsa
        // de mão, então cai em "mochila" (não exclusivo, não ocupa mão)
        // — o jogador/Mestre corrige depois no modal do item se for
        // outro subtipo.
        item.subtipoPorte = item.subtipoPorte || "mochila";
    }

    // Item filho (dentroDe já existia) sem compartimentoId ainda cai no
    // compartimento "principal" recém-criado (ou já existente) do
    // container-pai — feito num segundo laço pra não depender da ordem
    // de iteração de Object.values entre pai e filho.
    for (const item of Object.values(inventario)) {
        if (item && item.dentroDe && !item.compartimentoId) {
            item.compartimentoId = "principal";
        }
    }

    return fichaAtual;
}
