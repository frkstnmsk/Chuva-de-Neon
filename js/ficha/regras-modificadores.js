// CHUVA DE NEON — regras-modificadores (recortado do antigo regras.js)
import { ehArma, ehAcessorioArma, slotsTomada, efeitoChip } from "../dados/dados-manual.js?v=20270101-concentracao1";
import { ATRIBUTOS_PRIMARIOS, ATRIBUTOS_SECUNDARIOS, RECURSOS } from "./regras-atributos.js?v=20270101-concentracao1";


// Nomes das listas da ficha que carregam entidades com `modificadores`
// estruturados — reaproveitado por coletarModificadores (abaixo) e por
// modificadoresOcasionaisDaPericia. Ficou como constante porque as duas
// funções precisam varrer exatamente as mesmas fontes, na mesma ordem
// (senão o "origem" mostrado no toggle da perícia poderia não bater com
// o que aparece no detalhamento da rolagem).
const FONTES_MODIFICADOR = [
    { lista: "inventario", tipo: "Item" },
    { lista: "vantagens", tipo: "Vantagem" },
    { lista: "desvantagens", tipo: "Desvantagem" },
    { lista: "especializacoes", tipo: "Especialização" },
    { lista: "fatosUniversais", tipo: "Fato universal" }
];

function fontesDaFichaComConcentracao(ficha) {
    const fontes = FONTES_MODIFICADOR.map(f => ({ lista: (ficha && ficha[f.lista]) || {}, tipo: f.tipo }));
    const concentracoes = [];
    for (const [periciaId, pericia] of Object.entries((ficha && ficha.pericias) || {})) {
        const vinculos = Array.isArray(pericia?.vinculos)
            ? pericia.vinculos.map((v, i) => ({ vinculo: v, vinculoIndex: i }))
            : Object.entries(pericia?.vinculos || {}).map(([i, v]) => ({ vinculo: v, vinculoIndex: Number(i) }));
        vinculos.sort((a, b) => Number(a.vinculo?.ponto) - Number(b.vinculo?.ponto));
        const alvosBonusJaIncluidos = new Set();
        vinculos.forEach(({ vinculo, vinculoIndex }) => {
            const ponto = Number(vinculo?.ponto);
            if (!vinculo || ponto < 1 || ponto > 5) return;

            let modificadores = Array.isArray(vinculo.modificadores) ? vinculo.modificadores : [];
            if (ponto <= 2) {
                const alvo = `pericia:${vinculo.pericia}`;
                // Níveis 1 e 2 concedem um único +1 por perícia, não +1
                // cumulativo por ponto. Se ambos apontarem para a mesma,
                // só o vínculo de menor nível gera o checkbox.
                if (alvosBonusJaIncluidos.has(alvo)) return;
                alvosBonusJaIncluidos.add(alvo);
                // Fichas antigas não têm o modificador salvo; sintetizamos
                // o +1 e o primeiro toggle o persiste no caminho normal.
                const existeBonus = modificadores.some(m => m && m.alvo === alvo && Number(m.valor) === 1 && m.ocasional);
                if (!existeBonus) {
                    modificadores = [...modificadores, { alvo, valor: 1, ocasional: true, ativoOcasional: false, _concentracaoPadrao: true }];
                }
            }
            concentracoes.push({ id: periciaId, vinculo: { ...vinculo, modificadores }, vinculoIndex });
        });
    }
    fontes.push({ lista: null, tipo: "Especialização de Concentração", concentracoes });
    return fontes;
}

// ---------------------------------------------------------------------
// Tomada e Chips (manual pg. 84 — ver dados-manual.js, slotsTomada/
// efeitoChip). Diferente dos demais subtipos de implante (bônus "a
// cargo do narrador"), esses dois têm uma trava mecânica extra: o chip
// só funciona enquanto encaixado numa Tomada que exista de verdade no
// MESMO inventário, esteja instalada (cirurgia já feita) e ainda tenha
// vaga — cada Tomada só aceita um número de chips igual ao próprio
// nível (slotsTomada). Chips que excedem a vaga (ordem de cadastro no
// inventário, os mais antigos entram primeiro) ficam "plugados" pra
// fins de ficha, mas inertes — sem efeito mecânico — até sobrar espaço
// (ex.: removendo outro chip da mesma Tomada).
// ---------------------------------------------------------------------

// Ids (chaves do inventário) de todos os chips instalados e apontando
// pra essa Tomada, na ordem em que entraram no inventário (chave do
// Firebase é cronológica) — usado tanto pra achar o índice de UM chip
// (chipEstaAtivo) quanto pra mostrar "X/N slots" na UI (ficha.js).
export function chipsInstaladosNaTomada(inventario, tomadaId) {
    const inv = inventario || {};
    if (!tomadaId) return [];
    return Object.keys(inv).filter(id => {
        const it = inv[id];
        return it && it.tag === "biomecanica" && it.implante?.subtipo === "chip" &&
            it.implante?.instalado && !it.implante?.quebrado &&
            it.implante?.tomadaId === tomadaId;
    });
}

export function tomadaSlotsOcupados(inventario, tomadaId) {
    return chipsInstaladosNaTomada(inventario, tomadaId).length;
}

// Um chip só está "ativo" (contribuindo efeito mecânico) quando: (a)
// ele próprio já passou pela cirurgia de instalação e não está
// quebrado; (b) aponta pra uma Tomada que existe, também está
// instalada e não quebrada; (c) ele cabe dentro do limite de slots
// dessa Tomada (slotsTomada do nível dela).
export function chipEstaAtivo(inventario, chipId) {
    const inv = inventario || {};
    const chip = inv[chipId];
    if (!chip || chip.tag !== "biomecanica" || chip.implante?.subtipo !== "chip") return false;
    const imp = chip.implante;
    if (!imp || !imp.instalado || imp.quebrado) return false;
    const tomadaId = imp.tomadaId;
    if (!tomadaId) return false;
    const tomada = inv[tomadaId];
    if (!tomada || tomada.tag !== "biomecanica" || tomada.implante?.subtipo !== "tomada") return false;
    if (!tomada.implante.instalado || tomada.implante.quebrado) return false;
    const slots = slotsTomada(tomada.nivelTag);
    const instalados = chipsInstaladosNaTomada(inv, tomadaId);
    const idx = instalados.indexOf(chipId);
    return idx !== -1 && idx < slots;
}

export function coletarModificadores(ficha, diaIndiceAtual, horaAtualTexto) {
    // Item com tag "droga" NUNCA contribui com seus modificadores só por
    // estar na mochila — esse é o mesmo campo "Modificadores automáticos"
    // editável do item (ver modal), mas pra uma droga ele descreve o
    // efeito de QUANDO CONSUMIDA (ver consumirDroga em ficha.js), não um
    // bônus passivo por carregar o item. O efeito de verdade entra pela
    // fonte de baixo (calcularModificadoresDrogasAtivas), só enquanto
    // durar o efeito ativo.
    const inventarioSemDrogas = {};
    for (const [id, it] of Object.entries(ficha.inventario || {})) {
        if (it && it.tag === "droga") continue;
        inventarioSemDrogas[id] = it;
    }
    const listasPorNome = { ...ficha, inventario: inventarioSemDrogas };
    const fontes = fontesDaFichaComConcentracao(listasPorNome);
    const todos = [];
    for (const fonte of fontes) {
        const entidades = fonte.concentracoes
            ? fonte.concentracoes.map(c => ({ id: c.id, entidade: { ...c.vinculo, nome: c.vinculo.nome, modificadores: c.vinculo.modificadores } }))
            : Object.keys(fonte.lista || {}).map(id => ({ id, entidade: fonte.lista[id] }));
        for (const { id, entidade } of entidades) {
            // Entidade desligada (botão ativo/desativado) não contribui com
            // nenhum modificador — mas continua cadastrada normalmente.
            // `ativo` ausente (fichas antigas, antes desse campo existir)
            // conta como ativo, pra não desligar tudo retroativamente.
            if (entidade.ativo === false) continue;
            // Acessório de arma (manual pg. 75) só conta enquanto de fato
            // ANEXADO numa arma que o personagem está carregando E com
            // ela equipada em mãos — solto na mochila, ou anexado numa
            // arma deixada "Em casa", não faz nada. Acha O HOSPEDEIRO
            // (a arma que lista este id em arma.acessoriosIds) — ver
            // acessorioEstaAnexado em inventario.js pro lado inverso
            // (usado só pra sumir da lista/contagem de mãos).
            if (ehAcessorioArma(entidade.tag)) {
                const hospedeira = Object.values(inventarioSemDrogas).find(
                    w => w && ehArma(w.tag) && w.arma && Array.isArray(w.arma.acessoriosIds) && w.arma.acessoriosIds.includes(id)
                );
                if (!hospedeira || hospedeira.categoria !== "levando" || !hospedeira.equipada) continue;
            }
            // Implante de Biomecânica (ver dados-manual.js, SUBTIPOS_IMPLANTE):
            // só conta bônus passivo enquanto DE FATO instalado no corpo —
            // um implante ainda não operado (comprado/criado, esperando
            // cirurgia) ou quebrado (falha crítica de instalação/remoção)
            // não deveria dar nenhum benefício mecânico. Faltava essa trava
            // aqui: o item podia estar parado no inventário, nunca ter
            // passado pela cirurgia (ou ter quebrado numa), e mesmo assim
            // contribuir modificadores só por existir na ficha.
            if (entidade.implante && (!entidade.implante.instalado || entidade.implante.quebrado)) continue;
            // Chip (manual pg. 84): trava extra além de "instalado" —
            // precisa estar de fato encaixado numa Tomada instalada e
            // dentro do limite de slots dela (ver chipEstaAtivo acima).
            if (entidade.implante?.subtipo === "chip" && !chipEstaAtivo(inventarioSemDrogas, id)) continue;
            const mods = entidade.modificadores || [];
            for (const m of mods) {
                if (!m.alvo || !m.valor) continue;
                // Modificadores da perícia vinculada aos pontos 3–5 de
                // Concentração são acionados pelo checkbox específico da
                // rolagem, não como bônus passivo. Pontos 1–2 passam pelo
                // mecanismo normal de Ocasião Especial.
                if (fonte.concentracoes && Number(entidade.ponto) >= 3 && m.alvo === `pericia:${entidade.pericia}`) continue;
                // Modificador de Ocasião Especial (m.ocasional): representa
                // um bônus/penalidade que só vale numa situação pontual
                // descrita na especialização/vantagem (ex.: "a menos de 10
                // metros", "enquanto concentrado") — não é permanente feito
                // os demais. Só entra na conta quando o jogador liga o
                // checkbox correspondente na própria linha da perícia (ver
                // modificadoresOcasionaisDaPericia mais abaixo e
                // renderizarPericias em ficha.js), gravado em
                // `m.ativoOcasional`. Sem isso ligado, fica de fora — mas
                // continua cadastrado normalmente na especialização.
                if (m.ocasional && !m.ativoOcasional) continue;
                todos.push({
                    alvo: m.alvo,
                    valor: Number(m.valor) || 0,
                    origem: `${fonte.tipo}: ${entidade.nome || "(sem nome)"}`
                });
            }
            // Efeito automático de Chip nível 1/2 (manual pg. 84: "Fornece
            // modificador +1/+2 em uma rolagem") — não depende do editor
            // genérico de modificadores acima, é sempre igual ao nível do
            // chip na rolagem escolhida em `implante.chipAlvo` (ver modal
            // de item, ficha.js). Nível 3-5 concede uma Especialização
            // (sem valor numérico fixo aqui — ver efeitoChip/CHIP_NIVEIS em
            // dados-manual.js), por isso só o tipo "modificador" empurra
            // algo pra `todos` diretamente.
            if (entidade.implante?.subtipo === "chip" && entidade.implante.chipAlvo) {
                const efeito = efeitoChip(entidade.nivelTag);
                if (efeito && efeito.tipo === "modificador") {
                    todos.push({
                        alvo: entidade.implante.chipAlvo,
                        valor: efeito.valor,
                        origem: `Chip: ${entidade.nome || "(sem nome)"}`
                    });
                }
            }
        }
    }
    // Abstinência (manual, cap. Drogas) + efeito ativo de droga consumida:
    // diferente das fontes acima, o valor não fica gravado direto no
    // `modificadores` da entidade — é calculado na hora. Só entra na
    // conta se quem chamou souber o dia atual (`diaIndiceAtual`); chamadas
    // antigas que não passam esse parâmetro continuam funcionando exatamente
    // como antes, sem quebrar nada.
    if (diaIndiceAtual !== undefined && diaIndiceAtual !== null) {
        todos.push(...calcularModificadoresAbstinencia(ficha, diaIndiceAtual));
        todos.push(...calcularModificadoresDrogasAtivas(ficha, diaIndiceAtual, horaAtualTexto));
    }
    return todos;
}

// ---------------------------------------------------------------------
// Modificadores de Ocasião Especial de UM alvo qualquer — varre as
// mesmas fontes de coletarModificadores procurando modificadores com
// `ocasional: true` mirando exatamente esse `alvo` (ex: "pericia:Furtividade",
// "dificuldade:infeccao"). Diferente de coletarModificadores (que só soma
// o que já está ligado), devolve TODOS os candidatos daquele alvo
// (ligados ou não) com o suficiente pra montar um checkbox por item
// (ficha.js) e togglear cada um individualmente sem abrir o cadastro da
// especialização/vantagem/item de origem: `lista` (nome do nó no
// Firebase), `entidadeId` e `modIndex` (posição dentro do array
// `modificadores` daquela entidade).
// ---------------------------------------------------------------------
export function modificadoresOcasionaisDoAlvo(ficha, alvo) {
    const resultado = [];
    const inventario = (ficha && ficha.inventario) || {};
    for (const fonte of fontesDaFichaComConcentracao(ficha)) {
        const entidades = fonte.concentracoes
            ? fonte.concentracoes.map(c => ({ entidadeId: c.id, entidade: c.vinculo, vinculoIndex: c.vinculoIndex }))
            : Object.keys(fonte.lista || {}).map(entidadeId => ({ entidadeId, entidade: fonte.lista[entidadeId], vinculoIndex: null }));
        for (const { entidadeId, entidade, vinculoIndex } of entidades) {
            // Especialização/vantagem desligada (Ativo/Inativo) não deve
            // nem oferecer o checkbox — mesma regra de coletarModificadores.
            if (!entidade || entidade.ativo === false) continue;
            // Mesma trava de implante não instalado/quebrado de
            // coletarModificadores acima: sem ela, o checkbox de Ocasião
            // Especial aparecia oferecendo ligar um bônus que nunca
            // contaria de verdade (coletarModificadores já barraria na
            // hora de somar) — só confundia o jogador.
            if (entidade.implante && (!entidade.implante.instalado || entidade.implante.quebrado)) continue;
            // Chip: mesma trava extra de encaixe/vaga na Tomada (ver
            // chipEstaAtivo acima e coletarModificadores).
            if (entidade.implante?.subtipo === "chip" && !chipEstaAtivo(inventario, entidadeId)) continue;
            const mods = entidade.modificadores || [];
            mods.forEach((m, modIndex) => {
                // Pontos 3–5 de Concentração mantêm seus checkboxes
                // específicos. Pontos 1–2 usam o checkbox comum de
                // Ocasião Especial e, por isso, não são filtrados aqui.
                if (fonte.concentracoes && Number(entidade.ponto) >= 3 && m?.alvo === `pericia:${entidade.pericia}`) return;
                if (!m || !m.ocasional || m.alvo !== alvo) return;
                resultado.push({
                    lista: vinculoIndex === null ? fonte.lista : "pericias",
                    entidadeId,
                    vinculoIndex,
                    modIndex,
                    valor: Number(m.valor) || 0,
                    alvo: m.alvo,
                    ativo: !!m.ativoOcasional,
                    concentracaoPadrao: !!m._concentracaoPadrao,
                    origem: fonte.concentracoes ? `Concentração (ponto ${entidade.ponto})` : (entidade.nome || `(${fonte.tipo} sem nome)`)
                });
            });
        }
    }
    return resultado;
}

// Perícia específica (alvo = "pericia:<nomePericia>") — mantida como
// função própria porque é de longe o uso mais comum (renderizarPericias
// e toda a cadeia de rolarERegistrar em ficha.js chamam por nome de
// perícia, não pelo alvo cru), mas por baixo dos panos é só
// modificadoresOcasionaisDoAlvo com o alvo já montado.
export function modificadoresOcasionaisDaPericia(ficha, nomePericia) {
    return modificadoresOcasionaisDoAlvo(ficha, `pericia:${nomePericia}`);
}

// ---------------------------------------------------------------------
// Abstinência (manual, cap. Drogas, pág. 58).
//
// "Após três dias sem contato com o objeto de dependência, o personagem
// começa a sofrer de abstinência. -1 em todos os testes para cada semana
// em abstinência e ao alcançar -3 o efeito negativo também afeta os PVs;
// -4 PVs máximos para cada semana em abstinência."
//
// Leitura adotada aqui (a mais direta do texto): a partir do 3º dia sem
// uso já conta como "semana 1" de abstinência (-1 em testes); a cada 7
// dias completos depois disso, mais uma semana (-2, -3...). Quando a
// contagem chega na semana 3 (malus -3), o corpo também começa a perder
// PV máximo: -4 por semana, contados a partir dessa 3ª semana em diante.
// `diaIndiceAtual`/`vicio.diaIndiceUltimoUso` usam o contador de dias
// corridos do calendário da mesa (ver calendario.js, campo `diaIndice`),
// não uma data em texto — assim não precisa parsear "DD/MM/AAAA".
//
// A ORIGEM do vício não é mais um nó próprio da ficha — é a Desvantagem
// "Vício" (qualquer desvantagem com um campo `substancia` preenchido, ver
// modal-campo-substancia-vicio em ficha.js), e quem zera a contagem é o
// botão "Consumir" de um item de inventário com a tag "droga" (ver
// consumirDroga em ficha.js).
// ---------------------------------------------------------------------
export function calcularAbstinenciaVicio(vicio, diaIndiceAtual) {
    const vazio = { diasDesdeUltimoUso: 0, semanas: 0, malusTestes: 0, malusPV: 0 };
    if (!vicio || vicio.ativo === false || !vicio.substancia) return vazio;
    if (diaIndiceAtual === undefined || diaIndiceAtual === null) return vazio;

    const diaUso = Number(vicio.diaIndiceUltimoUso);
    if (!Number.isFinite(diaUso)) return vazio;

    const dias = Math.max(0, Number(diaIndiceAtual) - diaUso);
    if (dias < 3) return { ...vazio, diasDesdeUltimoUso: dias };

    const semanas = Math.floor((dias - 3) / 7) + 1;
    const malusTestes = -semanas;
    const malusPV = semanas >= 3 ? -4 * (semanas - 2) : 0;
    return { diasDesdeUltimoUso: dias, semanas, malusTestes, malusPV };
}

// Modificadores estruturados (mesmo formato de coletarModificadores)
// gerados pelas Desvantagens "Vício" ativas de uma ficha, prontos pra
// plugar em testes_fisicos/mentais/sociais (geral) e recurso:pv (máximo).
export function calcularModificadoresAbstinencia(ficha, diaIndiceAtual) {
    const desvantagens = ficha.desvantagens || {};
    const todos = [];
    for (const id of Object.keys(desvantagens)) {
        const vicio = desvantagens[id];
        if (!vicio || !vicio.substancia) continue;
        const { semanas, malusTestes, malusPV } = calcularAbstinenciaVicio(vicio, diaIndiceAtual);
        if (semanas <= 0) continue;
        const origem = `Abstinência: ${vicio.substancia}`;
        todos.push({ alvo: "testes_fisicos", valor: malusTestes, origem });
        todos.push({ alvo: "testes_mentais", valor: malusTestes, origem });
        todos.push({ alvo: "testes_sociais", valor: malusTestes, origem });
        if (malusPV) todos.push({ alvo: "recurso:pv", valor: malusPV, origem });
    }
    return todos;
}

// ---------------------------------------------------------------------
// Duração em horas de um efeito, lida do texto livre da descrição do
// item (campo "Descrição / efeito narrativo" do modal — ver
// configurarAutocompleteItemBanco em ficha.js, que já sugere esse texto
// a partir do Catálogo de Drogas, mas continua 100% editável). Procura
// o primeiro padrão "<número>h" ou "<número> hora(s)" no texto — ex:
// "por 4h", "dura 2 horas", "duração: 6h" — e devolve o número de horas.
// `null` quando não encontra nenhum padrão (item sem duração explícita
// na descrição).
// ---------------------------------------------------------------------
export function extrairDuracaoHorasDaDescricao(texto) {
    if (!texto) return null;
    const m = String(texto).match(/(\d+(?:[.,]\d+)?)\s*h(?:oras?)?\b/i);
    if (!m) return null;
    const valor = Number(m[1].replace(",", "."));
    return Number.isFinite(valor) && valor > 0 ? valor : null;
}

// Converte o texto livre de "hora" do calendário (ex: "08:00", "23:30")
// pra um número decimal de horas (8, 23.5). Texto ausente/mal formatado
// (o Mestre edita isso à mão, ver configurarCalendario em ficha.js) cai
// pra 0, sem quebrar a conta de quem chamou.
export function horaParaDecimal(horaTexto) {
    const m = String(horaTexto || "").match(/(\d{1,2}):(\d{2})/);
    if (!m) return 0;
    const h = Number(m[1]) || 0;
    const min = Number(m[2]) || 0;
    return h + (min / 60);
}

// "Timestamp" contínuo em horas desde o início da campanha (diaIndice
// vira horas cheias + a hora do dia, já decimal) — usado só pra saber
// se um efeito de droga (com duração em horas) já expirou ou não, sem
// precisar de nenhum campo novo de data/hora combinada no banco.
export function horasTotaisCalendario(diaIndiceAtual, horaTexto) {
    const dia = Number(diaIndiceAtual);
    if (!Number.isFinite(dia)) return null;
    return dia * 24 + horaParaDecimal(horaTexto);
}

// ---------------------------------------------------------------------
// Efeito ativo de droga consumida OU de equipamento médico usado
// (`efeito_temporario_modificador`, Fase 6.2 do plano de efeitos de
// equipamentos médicos — plano-efeitos-equipamentos-medicos.txt).
// Gravado em `ficha.efeitosDrogas` por consumirDroga (ficha.js) ao
// clicar "Consumir" num item com tag "droga", ou em `ficha.efeitosItens`
// por usarEquipamentoMedico (ficha.js) ao clicar "Usar" num item com
// tag "equipamento_medico" — mesmo formato, mesmo motor de expiração
// (as duas listas são somadas juntas aqui). A duração usada é a que
// estiver escrita na descrição do próprio item de droga (ver
// extrairDuracaoHorasDaDescricao acima), ou o campo `horas` do efeito
// médico escolhido no cadastro; sem nenhuma duração reconhecida, cai no
// comportamento antigo de "até acabar o dia em jogo em que foi
// consumido/usado". O efeito guarda `horasExpira` (timestamp contínuo
// em horas — ver horasTotaisCalendario) calculado na hora do consumo;
// a partir daí só compara com a hora atual, sem precisar de nenhuma
// limpeza/expiração ativa no banco.
// ---------------------------------------------------------------------
function modificadoresDeMapaTemporario(mapa, diaIndiceAtual, horasAtuais) {
    const todos = [];
    for (const chave of Object.keys(mapa || {})) {
        const efeito = mapa[chave];
        if (!efeito) continue;
        // Fichas/efeitos gravados antes da duração em horas existir só
        // tinham `diaIndiceConsumido` — continuam valendo "até acabar o
        // dia" (compatibilidade retroativa), sem precisar re-consumir.
        const aindaAtivo = (efeito.horasExpira !== undefined && efeito.horasExpira !== null && horasAtuais !== null)
            ? horasAtuais < efeito.horasExpira
            : efeito.diaIndiceConsumido === diaIndiceAtual;
        if (!aindaAtivo) continue;
        const origem = `Sob efeito: ${efeito.nome || "(item)"}`;
        for (const m of (efeito.modificadores || [])) {
            if (!m.alvo || !m.valor) continue;
            todos.push({ alvo: m.alvo, valor: Number(m.valor) || 0, origem });
        }
    }
    return todos;
}

export function calcularModificadoresDrogasAtivas(ficha, diaIndiceAtual, horaAtualTexto) {
    const horasAtuais = horasTotaisCalendario(diaIndiceAtual, horaAtualTexto);
    return [
        ...modificadoresDeMapaTemporario(ficha.efeitosDrogas, diaIndiceAtual, horasAtuais),
        ...modificadoresDeMapaTemporario(ficha.efeitosItens, diaIndiceAtual, horasAtuais)
    ];
}

export function somaModificadoresPara(alvo, modificadoresPlanos) {
    return modificadoresPlanos
        .filter(m => m.alvo === alvo)
        .reduce((acc, m) => acc + m.valor, 0);
}

export function modificadoresQueAfetam(alvo, modificadoresPlanos) {
    return modificadoresPlanos.filter(m => m.alvo === alvo);
}

// Valor EFETIVO de um atributo primário: o valor cadastrado na ficha +
// todos os modificadores estruturados que miram `atributo:X` (vantagem,
// item, droga, abstinência...). Um modificador em um atributo primário
// vale pro atributo inteiro — rolagem, escala de dano, dificuldade de
// defesa, carga e os secundários/recursos que a fórmula do manual
// calcula a partir dele —, então tudo que precisa "do valor do
// atributo" deve passar por aqui em vez de ler dados[chave] cru.
// Valor EFETIVO de um atributo primário: o valor cadastrado na ficha +
// todos os modificadores estruturados que miram `atributo:X` (vantagem,
// item, droga, abstinência...). Um modificador em um atributo primário
// vale pro atributo inteiro — rolagem, escala de dano, dificuldade de
// defesa, carga e os secundários/recursos que a fórmula do manual
// calcula a partir dele —, então tudo que precisa "do valor do
// atributo" deve passar por aqui em vez de ler dados[chave] cru.
//
// Exceção: PV e Energia usam a Constituição sempre CRUA (ver o `dPv`
// separado logo abaixo, em calcularDerivados) — assim como o teste de
// Sangramento (mestre.js: testarSangramento/testarSangramentoProfundo,
// sempre chamado com a Constituição bruta do alvo). Fora esses dois
// casos (PV/Energia e o teste de Sangramento), um debuff em Constituição
// afeta normalmente: Velocidade, Massa Corpórea, Força de Vontade,
// carga, dificuldade de defesa (Derrubar, Arremessar) e qualquer outro
// teste que use o atributo.
export function atributoPrimarioEfetivo(dadosPrimarios, atributoChave, modificadoresPlanos) {
    const base = Number(dadosPrimarios && dadosPrimarios[atributoChave]) || 0;
    return base + somaModificadoresPara(`atributo:${atributoChave}`, modificadoresPlanos || []);
}

// Valor usado SÓ na hora de rolar o d20 do próprio atributo primário
// (botão de rolagem na aba Atributos): soma o atributo efetivo
// (atributo:X — o mesmo valor usado em escala/carga/defesa/secundários)
// COM o bônus de "Rolagem de X" (rolagem:X — que não entra em nenhum
// desses outros cálculos, só na rolagem em si e nas perícias baseadas
// nesse atributo, ver calcularTotalPericia acima).
export function atributoParaRolagemPropria(dadosPrimarios, atributoChave, modificadoresPlanos) {
    return atributoPrimarioEfetivo(dadosPrimarios, atributoChave, modificadoresPlanos)
        + somaModificadoresPara(`rolagem:${atributoChave}`, modificadoresPlanos || []);
}

// ---------------------------------------------------------------------
// Calcula o pacote completo de derivados (secundários + recursos),
// já considerando todos os modificadores. Retorna também o "breakdown"
// (base + lista de ajustes) pra exibir no tooltip/expansível.
// ---------------------------------------------------------------------
export function calcularDerivados(dadosPrimarios, modificadoresPlanos) {
    // Atributos primários JÁ com os modificadores `atributo:X` — as
    // fórmulas de secundários (Velocidade, Agilidade, Percepção, Massa
    // Corpórea, Força de Vontade) partem do valor efetivo, não do
    // cadastrado.
    const d = {};
    for (const a of ATRIBUTOS_PRIMARIOS) d[a.key] = atributoPrimarioEfetivo(dadosPrimarios, a.key, modificadoresPlanos);

    // PV/Energia são a exceção: usam Constituição sempre CRUA (ver
    // comentário em atributoPrimarioEfetivo acima) — só essa chave
    // difere de `d`, porque as duas fórmulas de RECURSOS só usam
    // Constituição mesmo.
    const dPv = { ...d, constituicao: Number(dadosPrimarios.constituicao) || 0 };

    const resultado = { secundarios: {}, recursos: {} };

    for (const sec of ATRIBUTOS_SECUNDARIOS) {
        // Fórmulas como Velocidade/Agilidade/Percepção somam dois
        // atributos primários e dividem por 2 — com soma ímpar isso dá
        // fração (ex.: Inteligência 2 + Sabedoria 1 = 3 / 2 = 1.5).
        // Manual: arredonda pra baixo, não pro inteiro mais próximo.
        // Math.floor não afeta as fórmulas que já somam sem dividir
        // (Massa Corpórea, Força de Vontade), então é seguro aplicar
        // pra todas aqui de uma vez.
        const base = Math.floor(sec.formula(d));
        const ajustes = modificadoresQueAfetam(`secundario:${sec.key}`, modificadoresPlanos);
        const somaAjustes = ajustes.reduce((acc, m) => acc + m.valor, 0);
        resultado.secundarios[sec.key] = {
            base,
            ajustes,
            total: base + somaAjustes
        };
    }

    for (const rec of RECURSOS) {
        const base = rec.formula(dPv);
        const ajustes = modificadoresQueAfetam(`recurso:${rec.key}`, modificadoresPlanos);
        const somaAjustes = ajustes.reduce((acc, m) => acc + m.valor, 0);
        resultado.recursos[rec.key] = {
            base,
            ajustes,
            total: base + somaAjustes
        };
    }

    return resultado;
}

// Mapa categoria de perícia (dados-manual.js) -> alvo de modificador
// "genérico por categoria" (ver listaAlvosModificador acima). Existia
// no seletor do modal de Vantagem/Desvantagem/Item desde sempre, mas
// não estava ligado em lugar nenhum — uma Vantagem tipo "Instinto
// Animal" (+2 em testes físicos) não fazia nada de verdade. Corrigido
// aqui, no único lugar por onde toda rolagem de perícia passa.
export const ALVO_TESTES_POR_CATEGORIA = { fisica: "testes_fisicos", mental: "testes_mentais", social: "testes_sociais" };

