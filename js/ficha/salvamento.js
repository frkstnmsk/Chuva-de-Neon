// CHUVA DE NEON — salvamento (recortado do antigo ficha.js)
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, set, update } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { estado } from "../base/estado.js?v=20270101-concentracao1";
import { renderizarAtributos } from "./aba-atributos.js?v=20270101-concentracao1";
import { renderizarInventario } from "../inventario/aba-inventario.js?v=20270101-concentracao1";
import { calcularDerivados } from "./regras-modificadores.js?v=20270101-concentracao1";
import { criarCategoriaCustom, criarSubcategoriaCustom } from "../inventario/regras-inventario.js?v=20270101-concentracao1";
import { CAMPOS_SO_MESTRE } from "./constantes-ficha.js?v=20270101-concentracao1";
import { el, toast } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { caminhoBase, idAtivo } from "./sincronizacao.js?v=20270101-concentracao1";
import { podeEditarPericiaAtributo } from "./permissoes-receitas.js?v=20270101-concentracao1";
import { modificadoresAtuais, maximoComOverride } from "./tela-geral.js?v=20270101-concentracao1";
import { abrirModalNovo } from "../inventario/janela-base.js?v=20270101-concentracao1";
import { verificarLevelUpPendente } from "./assistente-levelup.js?v=20270101-concentracao1";


// Determinações — renderizarDeterminacoes/configurarRolagemDeterminacoes
// e helpers privados movidos para abas/determinacoes.js (Passo 14 do
// plano de modularização). Ver import no topo do arquivo.

// =====================================================================
// SALVAMENTO (auto-save com debounce + botão manual)
// =====================================================================

// Alguns campos simples ("dados/pvAtual", "dados/nome"...) pensados pra
// `fichas/{id}` não têm exatamente o mesmo endereço em `npcs/{id}` (lá
// PV/Energia atuais moram na raiz, não dentro de "dados"). Os que têm
// um equivalente direto são traduzidos; o resto (campos que só fazem
// sentido pra ficha de jogador, como padrão de vida) é guardado num
// canto isolado — nunca lido de volta por normalizarNpcComoFicha, mas
// também nunca perdido — pra nunca gravar por cima de algo do NPC.
const CAMPOS_NPC_EQUIVALENTES = {
    "dados/pvAtual": "pvAtual",
    "dados/energiaAtual": "energiaAtual",
    "dados/nome": "nome",
    "dados/vulgo": "vulgo",
    "dados/idade": "idade",
    "dados/funcao": "funcaoNarrativa"
};
function caminhoCampoNpc(caminho) {
    return CAMPOS_NPC_EQUIVALENTES[caminho] || `fichaExtras/${caminho}`;
}

// Variante de agendarSalvamento() pra quando o chamador já monta o
// caminho nativo certo (ex: atributosPrimarios/forca no modo NPC) — sem
// passar pela tradução dados/X → equivalente de NPC.
function agendarSalvamentoBruto(caminho, valor) {
    el.saveStatus.innerText = "salvando...";
    clearTimeout(estado.salvandoDebounce);
    estado.salvandoDebounce = setTimeout(async () => {
        try {
            await set(ref(db, `${caminhoBase()}/${caminho}`), valor);
            el.saveStatus.innerText = "sincronizado em tempo real";
        } catch (e) {
            console.error(e);
            el.saveStatus.innerText = "erro ao salvar";
            toast("Não foi possível salvar agora.", "erro");
        }
    }, 500);
}

export function agendarSalvamento(caminho, valor) {
    el.saveStatus.innerText = "salvando...";
    clearTimeout(estado.salvandoDebounce);
    estado.salvandoDebounce = setTimeout(async () => {
        try {
            // `caminho` aponta pro campo exato (ex: "dados/xp"); usamos set()
            // porque o valor é escalar — update() exige um objeto de pares
            // chave/valor relativos à ref, não serve pra sobrescrever uma
            // folha única da árvore.
            const caminhoFinal = estado.modoNpc ? caminhoCampoNpc(caminho) : caminho;
            await set(ref(db, `${caminhoBase()}/${caminhoFinal}`), valor);
            el.saveStatus.innerText = "sincronizado em tempo real";
        } catch (e) {
            console.error(e);
            el.saveStatus.innerText = "erro ao salvar";
            toast("Não foi possível salvar agora.", "erro");
        }
    }, 500);
}

export async function salvarTudo(manual) {
    if (!estado.fichaAtual || !idAtivo()) return;
    // No modo NPC cada campo já é salvo individualmente (mesmo padrão da
    // ficha normal) — um "set" da estado.fichaAtual inteira aqui sobrescreveria
    // `npcs/{id}` com o formato de FICHA (dados.forca, pericias...) em
    // vez do formato nativo de NPC (atributosPrimarios, periciasNpc...),
    // apagando o registro. Por segurança, o botão "Salvar" manual só
    // confirma que já está tudo sincronizado nesse modo.
    if (estado.modoNpc) {
        if (manual) toast("Alterações do NPC já são salvas automaticamente.");
        return;
    }
    try {
        // update() em vez de set(): o histórico de XP (xpHistorico) vive
        // como um nó separado dentro de fichas/{id}/, gravado por
        // mestre.js, e NUNCA fica dentro de `estado.fichaAtual` (é carregado à
        // parte, em estado.xpHistoricoCache). Um set() na raiz da ficha
        // substitui a árvore inteira pelo que tem em `estado.fichaAtual` — como
        // xpHistorico não está lá, ele era apagado toda vez que alguém
        // clicava em "Salvar". update() faz o mesmo trabalho (substitui
        // cada campo por inteiro) mas preserva qualquer chave-irmã que
        // não esteja no objeto salvo.
        await update(ref(db, `${caminhoBase()}`), estado.fichaAtual);
        if (manual) toast("Ficha salva.");
    } catch (e) {
        console.error(e);
        toast("Erro ao salvar a ficha.", "erro");
    }
}

// Listeners genéricos de campo simples ([data-field]) — dispara update
// pontual em fichas/{id}/dados/{campo} (ou raiz, pra determinacoes/notas).
document.addEventListener("input", (e) => {
    // Caixas de Determinação: cada uma grava sua posição no array
    // estado.fichaAtual.determinacoes, mas o array inteiro é salvo de uma vez
    // (mesmo padrão de "set na folha inteira" usado pelo resto da ficha).
    const detIndice = e.target.dataset && e.target.dataset.determinacaoIndex;
    if (detIndice !== undefined && idAtivo()) {
        const idx = Number(detIndice);
        // Determinação já validada: travada pro jogador (mesmo padrão de
        // CAMPOS_SO_MESTRE) — só edita de novo depois que o Mestre clicar
        // em "Liberar" (ver liberarDeterminacao). O `disabled` do campo já
        // barra isso na prática, mas revalida aqui também.
        const validadas = Array.isArray(estado.fichaAtual.determinacoesValidadas) ? estado.fichaAtual.determinacoesValidadas : [];
        if (validadas[idx] && !estado.isMestre) { e.target.value = estado.fichaAtual.determinacoes?.[idx] || ""; return; }
        if (!Array.isArray(estado.fichaAtual.determinacoes)) estado.fichaAtual.determinacoes = [];
        estado.fichaAtual.determinacoes[idx] = e.target.value;
        agendarSalvamento("determinacoes", estado.fichaAtual.determinacoes);
        return;
    }

    const campo = e.target.dataset && e.target.dataset.field;
    if (!campo || !idAtivo()) return;
    if (CAMPOS_SO_MESTRE.includes(campo) && !estado.isMestre) return;

    if (campo === "notas") {
        estado.fichaAtual[campo] = e.target.value;
        agendarSalvamento(campo, e.target.value);
        return;
    }

    let valor = e.target.value;
    if (e.target.type === "number") valor = valor === "" ? 0 : Number(valor);
    estado.fichaAtual.dados[campo] = valor;
    agendarSalvamento(`dados/${campo}`, valor);

    if (campo === "xp" || campo === "nivel") {
        setTimeout(() => verificarLevelUpPendente(), 600);
    }
});

document.addEventListener("change", (e) => {
    const campo = e.target.dataset && e.target.dataset.field;
    if (!campo || !idAtivo() || e.target.tagName !== "SELECT") return;
    estado.fichaAtual.dados[campo] = e.target.value;
    agendarSalvamento(`dados/${campo}`, e.target.value);
});

// Atributos primários — só funcionam se podeEditarPericiaAtributo() (Mestre+godmode,
// ou Mestre atuando como NPC). No modo NPC grava direto em
// `atributosPrimarios/{attrKey}` (o campo real usado pros cálculos),
// não no equivalente "dados/X" da ficha de jogador.
document.addEventListener("input", (e) => {
    const attrKey = e.target.dataset && e.target.dataset.attrPrimario;
    if (!attrKey || !idAtivo() || !podeEditarPericiaAtributo()) return;
    const valor = Number(e.target.value) || 0;
    estado.fichaAtual.dados[attrKey] = valor;
    if (estado.modoNpc) {
        agendarSalvamentoBruto(`atributosPrimarios/${attrKey}`, valor);
    } else {
        agendarSalvamento(`dados/${attrKey}`, valor);
    }
});

// Recursos atuais (PV/Energia atual): o Mestre pode editar livremente
// (ajuste manual, godmode). Jogadores só podem REGISTRAR DANO (baixar o
// valor) por aqui — nunca aumentar. Cura/recuperação de PV é sempre via
// sistema (Tratar Feridas, Timeskip, ação do Mestre), nunca digitando um
// número maior direto no campo — sem essa trava, dava pra "curar" o
// personagem só digitando um valor mais alto no campo. Nunca pode passar
// do máximo calculado (Constituição/fórmula do manual, ou do override de
// Godmode — ver maximoComOverride) nem ficar negativo. Sem essa trava, o
// campo aceitava qualquer número digitado (inclusive durante a Criação,
// antes de a ficha estar fechada), inflando o PV permanentemente.
//
// Campo vazio (ex: selecionou o valor antigo pra apagar e digitar um novo)
// NÃO grava nada — só quando há um número de verdade no campo. Isso corrige
// um bug sério: antes, apagar o campo salvava `pvAtual: null` (o campo
// virava "" → Number("") tratado como null), e por convenção usada no
// resto do app (calcularEstadoSaude, o próprio render deste input, o
// painel de Recuperação de PVs) `pvAtual === null` significa "PV no
// máximo" — pensado só pra ficha nova/NPC recém-criado, que ainda não tem
// ferimento registrado. Como esse input salva sozinho a cada tecla (ver
// agendarSalvamento, debounce de 500ms), bastava o autosave disparar
// durante o instante em que o campo ficava vazio (ex: a pessoa se
// distraiu logo depois de apagar, antes de digitar o número novo) pra o
// personagem aparecer com PV cheio do nada pra todo mundo em tempo real
// — sem nenhum Timeskip, sem recuperação, sem nada. Se o campo for
// deixado vazio (blur), o handler de "blur" mais abaixo restaura o
// último valor válido.
document.addEventListener("input", (e) => {
    const recursoKey = e.target.dataset && e.target.dataset.recursoKey;
    if (!recursoKey || !idAtivo()) return;
    if (e.target.value === "") return; // ainda digitando — não grava nada
    let valor = Number(e.target.value);
    if (Number.isNaN(valor)) return;

    const modificadoresPlanos = modificadoresAtuais();
    const derivados = calcularDerivados(estado.fichaAtual.dados, modificadoresPlanos);
    const bonusExtra = recursoKey === "pv" ? (Number(estado.fichaAtual.dados.pvBonusExtra) || 0) : 0;
    const totalCalculado = Math.round(derivados.recursos[recursoKey].total) + bonusExtra;
    const max = maximoComOverride(recursoKey, estado.fichaAtual.dados, totalCalculado);
    if (valor > max) valor = max;
    if (valor < 0) valor = 0;

    const campo = recursoKey + "Atual";
    // Jogador (não-Mestre): só pode digitar um valor MENOR ou IGUAL ao
    // atual — nunca se "curar" digitando um número maior aqui.
    if (!estado.isMestre) {
        const atualSalvo = (estado.fichaAtual.dados[campo] === null || estado.fichaAtual.dados[campo] === undefined) ? max : Number(estado.fichaAtual.dados[campo]);
        if (valor > atualSalvo) {
            e.target.value = atualSalvo;
            toast("Você não pode aumentar seu PV/Energia digitando aqui — isso é feito por cura, Tratar Feridas ou pelo Mestre.", "erro");
            return;
        }
    }
    if (Number(e.target.value) !== valor) e.target.value = valor; // reflete o clamp na tela

    estado.fichaAtual.dados[campo] = valor;
    agendarSalvamento(`dados/${campo}`, valor);
});

// Campo de PV/Energia atual deixado vazio ao sair dele (usuário apagou
// tudo e não chegou a digitar um número novo) — restaura o valor válido
// mais recente em vez de deixar "" (que nunca deveria significar "sem PV
// perdido", ver comentário acima). "blur" não faz bubble, por isso o
// listener precisa ser registrado em modo captura (terceiro argumento).
document.addEventListener("blur", (e) => {
    const recursoKey = e.target.dataset && e.target.dataset.recursoKey;
    if (!recursoKey || e.target.value !== "") return;
    renderizarAtributos(modificadoresAtuais());
}, true);

// PV/Energia máximo — só aparece editável em Godmode (ver renderizarAtributos).
// Sobrescreve o valor calculado pela fórmula, guardado em
// dados.{recursoKey}MaximoOverride. Campo vazio remove o override e volta a
// usar o cálculo normal (Constituição/nível). Não reclampa o "Atual" aqui —
// se o novo máximo for menor que o PV atual, o próprio input do "Atual" se
// ajusta sozinho na próxima interação (mesmo comportamento de sempre).
document.addEventListener("input", (e) => {
    const recursoKey = e.target.dataset && e.target.dataset.recursoMaxInput;
    if (!recursoKey || !idAtivo() || !(estado.isMestre && estado.godmodeAtivo)) return;
    const valor = e.target.value === "" ? null : (Number(e.target.value) || 0);
    const campo = recursoKey + "MaximoOverride";
    estado.fichaAtual.dados[campo] = valor;
    agendarSalvamento(`dados/${campo}`, valor);
});

// =====================================================================
// BOTÕES "+ ADICIONAR" — abrem o modal genérico em modo criação
// =====================================================================

export function configurarBotoesAdicionar() {
    document.getElementById("btn-add-pericia").addEventListener("click", () => abrirModalNovo("pericias"));
    document.getElementById("btn-add-item").addEventListener("click", () => abrirModalNovo("inventario"));
    document.getElementById("btn-add-vantagem").addEventListener("click", () => abrirModalNovo("vantagens"));
    document.getElementById("btn-add-desvantagem").addEventListener("click", () => abrirModalNovo("desvantagens"));
    document.getElementById("btn-add-fato").addEventListener("click", () => abrirModalNovo("fatosUniversais"));
    document.getElementById("btn-add-especializacao").addEventListener("click", () => abrirModalNovo("especializacoes"));
    document.getElementById("btn-add-gasto").addEventListener("click", () => abrirModalNovo("gastosExtras"));
    document.getElementById("btn-add-veiculo").addEventListener("click", () => abrirModalNovo("veiculos"));
    document.getElementById("btn-add-categoria").addEventListener("click", async () => {
        const nome = prompt("Nome da nova categoria de inventário:");
        if (!nome) return;
        const id = criarCategoriaCustom(estado.fichaAtual, nome);
        await update(ref(db, `${caminhoBase()}/categoriasInventario`), estado.fichaAtual.categoriasInventario);
        estado.categoriaInventarioAtiva = id;
        toast(`Categoria "${nome}" criada.`);
    });
    // Subcategoria (livre) — só faz sentido dentro de uma categoria que
    // não seja "levando" (lá a divisão é fixa: Mãos/Equipados); o botão
    // já fica escondido nesse caso (ver renderizarInventario), esta
    // checagem é só uma segunda trava de segurança.
    document.getElementById("btn-add-subcategoria").addEventListener("click", async () => {
        if (estado.categoriaInventarioAtiva === "levando") return;
        const nome = prompt("Nome da nova subcategoria:");
        if (!nome) return;
        const categoriaId = estado.categoriaInventarioAtiva;
        const id = criarSubcategoriaCustom(estado.fichaAtual, categoriaId, nome);
        await update(ref(db, `${caminhoBase()}/subcategoriasInventario/${categoriaId}`), estado.fichaAtual.subcategoriasInventario[categoriaId]);
        estado.subcategoriaInventarioAtiva = id;
        toast(`Subcategoria "${nome}" criada.`);
        renderizarInventario(modificadoresAtuais());
    });
}
