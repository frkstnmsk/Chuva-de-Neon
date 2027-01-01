// CHUVA DE NEON — campos-por-tag (recortado do antigo abas/inventario.js)
import { el } from "../base/elementos-tela.js?v=20270101-concentracao1";
import { montarListaCompartimentos, popularSelectSubtipoPorte } from "./janela-base.js?v=20270101-concentracao1";
import { atualizarBlocoSubtipoImplante, recalcularQuimicoAutoPreenchido, renderizarLinhasMateriaisQuimico } from "./janela-quimico-implante.js?v=20270101-concentracao1";
import { atualizarCampoInstalarVeiculo, atualizarCampoJaEquipar, atualizarCampoQualidadeMaterial, atualizarPesoTotalModal, atualizarVisibilidadeArmaFogo, atualizarVisibilidadeCalibre, atualizarVisibilidadeClasseProtecao, atualizarVolumeTotalProjetilModal, montarReducaoDanoChecklist, atualizarCamposImproviso } from "./janela-item-campos.js?v=20270101-concentracao1";
import { montarListaEfeitosMedicos, montarModificacoesArma } from "./janela-modificadores.js?v=20270101-concentracao1";
import { ehContainer } from "./regras-inventario.js?v=20270101-concentracao1";
import { ehArma, ehArmaDeFogo, ehArmaOuExplosivo, ehExplosivo, ehProjetil, ehProdutoQuimico, ehTagMultiPericia, ehTagQuePodeSerSaldo, periciaUsoComoArray, periciasVinculaveisPorTag, ehFerramentaCriacaoGeral, TIPOS_DANO, calibreSugereDilacera, tagExigeCapacidadeCarregador, tagExigeLocalProtegido, tagExigePericiaUso, tagExigeQuantidadeProjetil, tagPermiteLimiteRolagemPorNivel, tagPodeReduzirDano, tagTemNivel, tagTemPericiaUso, tagTemQuantidadeGeral, EXPLOSIVOS_PADRAO, MODULOS_DETONACAO, MATERIAIS_CRIACAO, SUBTIPOS_IMPLANTE } from "../dados/dados-manual.js?v=20270101-concentracao1";


export function atualizarCamposPorTag(tagKey, nivelTag, armaConfig, periciaUsoAtual, classeProtecaoAtual, calibreAtual, reducoesDanoAtuais, carregadorConfigAtual, projetilConfigAtual, localProtegidoAtual, materialConfigAtual, ehSaldoAtual, saldoValorAtual, quantidadeAtual, recipienteConfigAtual, maosNecessariasAtual, saldoNotasAtual, saldoMoedasAtual, quimicoConfigAtual, limitarRolagemAtual, implanteConfigAtual, efeitosMedicosAtual) {
    // Equipável — checkbox independente da tag (qualquer item pode ser
    // marcado como equipável, não só armas). Some pra tag "Arma" e
    // "Explosivo": as duas já são sempre equipáveis por natureza (ver
    // ehArmaOuExplosivo em itemEhEquipavel, inventario.js), então o
    // checkbox ali seria redundante/confuso. Some também sem tag
    // nenhuma escolhida ainda.
    const podeMarcarEquipavel = !!tagKey && tagKey !== "arma" && tagKey !== "explosivo";
    el.modalCampoEquipavel.style.display = podeMarcarEquipavel ? "flex" : "none";
    if (!podeMarcarEquipavel) el.modalEquipavel.checked = false;

    // Mãos necessárias (ver item.maosNecessarias, seção 2.2 do
    // projeto-slots-porte.txt) — aparece pra qualquer item que possa vir
    // a ser segurado/equipado solto na mão: arma (sempre equipável),
    // qualquer outro item com o checkbox "equipável" disponível acima, ou
    // recipiente (a mochila em si não ocupa mão, mas "bolsa_mao" consome
    // — o campo fica aqui, genérico, e quem decide se conta ou não é
    // maosDisponiveis/itemPodeSerLevadoSolto em inventario.js). Some só
    // sem tag nenhuma escolhida ainda.
    const podeTerMaosNecessarias = tagKey === "arma" || tagKey === "explosivo" || podeMarcarEquipavel;
    el.modalCampoMaosNecessarias.style.display = podeTerMaosNecessarias ? "flex" : "none";
    if (podeTerMaosNecessarias) {
        const valor = Number(maosNecessariasAtual) === 2 ? "2" : "1";
        el.modalMaosNecessarias.value = valor;
    }

    const temNivel = tagTemNivel(tagKey);
    el.modalCampoNivelTag.style.display = temNivel ? "flex" : "none";
    if (temNivel) el.modalNivelTag.value = nivelTag || 1;

    // Checkbox "Limitar rolagem" — só pra tags do manual onde o nível do
    // item de fato limita a rolagem da perícia (ver
    // tagPermiteLimiteRolagemPorNivel em dados-manual.js).
    const permiteLimiteRolagem = temNivel && tagPermiteLimiteRolagemPorNivel(tagKey);
    el.modalCampoLimitarRolagem.style.display = permiteLimiteRolagem ? "flex" : "none";
    if (permiteLimiteRolagem) el.modalLimitarRolagem.checked = !!limitarRolagemAtual;
    else el.modalLimitarRolagem.checked = false;

    // Carregador — capacidade máxima é definida na criação do item.
    const exigeCapacidade = tagExigeCapacidadeCarregador(tagKey);
    el.modalCampoCarregadorCapacidade.style.display = exigeCapacidade ? "flex" : "none";
    if (exigeCapacidade) el.modalCarregadorCapacidade.value = (carregadorConfigAtual && carregadorConfigAtual.capacidadeMax) || 10;

    // Recipiente (ex.: mochila) — tipo de porte + compartimentos (cada um
    // com sua própria capacidade em volume e maior tamanho aceito, ver
    // tamanhoCabe em dados-manual.js). Só aparecem pra tag "recipiente".
    const container = ehContainer(tagKey);
    el.modalCampoSubtipoPorte.style.display = container ? "flex" : "none";
    el.modalCampoCompartimentos.style.display = container ? "flex" : "none";
    if (container) {
        popularSelectSubtipoPorte(el.modalSubtipoPorte, recipienteConfigAtual && recipienteConfigAtual.subtipoPorte);
        // Item novo (ou container sem compartimentos ainda, ex: dado
        // legado que por algum motivo não passou pela migração) começa
        // com 1 linha em branco pra não deixar salvar sem nenhuma —
        // ver validação mínima em lerCompartimentosDoModal.
        const compartimentosAtuais = (recipienteConfigAtual && recipienteConfigAtual.compartimentos && recipienteConfigAtual.compartimentos.length)
            ? recipienteConfigAtual.compartimentos
            : [{ nome: "", capacidadeVolume: 0, tamanhoMaximoAceito: null }];
        montarListaCompartimentos(compartimentosAtuais);
    }

    // Projétil/munição — quantidade de rounds que ESTE item representa.
    // Editável direto no modal: assim dá pra ter um único item "9mm"
    // com 60 unidades, por exemplo, em vez de precisar criar/duplicar
    // vários itens do mesmo calibre só pra empilhar munição.
    const exigeQuantidadeProjetil = tagExigeQuantidadeProjetil(tagKey);
    el.modalCampoProjetilQuantidade.style.display = exigeQuantidadeProjetil ? "flex" : "none";
    if (exigeQuantidadeProjetil) {
        el.modalProjetilQuantidade.value = (projetilConfigAtual && projetilConfigAtual.quantidade) ?? 1;
        atualizarVolumeTotalProjetilModal();
    }

    // Material de criação — tipo (obrigatório, lista fechada do manual),
    // qualidade (se aquele tipo tiver variação) e quantidade em estoque
    // (unidades). É isso que abrirModalEscolherMateriais usa pra saber
    // exatamente quanto tem de cada material na hora de criar um item.
    const ehMaterial = tagKey === "material";
    el.modalCampoMaterialTipo.style.display = ehMaterial ? "flex" : "none";
    el.modalCampoMaterialQuantidade.style.display = ehMaterial ? "flex" : "none";
    if (ehMaterial) {
        el.modalMaterialTipo.innerHTML = "";
        MATERIAIS_CRIACAO.forEach(m => {
            const opt = document.createElement("option");
            opt.value = m.nome;
            opt.innerText = m.nome;
            el.modalMaterialTipo.appendChild(opt);
        });
        const tipoAtual = (materialConfigAtual && materialConfigAtual.tipo && MATERIAIS_CRIACAO.some(m => m.nome === materialConfigAtual.tipo))
            ? materialConfigAtual.tipo
            : MATERIAIS_CRIACAO[0].nome;
        el.modalMaterialTipo.value = tipoAtual;
        atualizarCampoQualidadeMaterial(tipoAtual, materialConfigAtual && materialConfigAtual.qualidade);
        el.modalMaterialQuantidade.value = (materialConfigAtual && materialConfigAtual.quantidade) ?? 1;
    }

    // Perícia vinculada — o campo aparece em armas, eletrônicos,
    // ferramentas de criação (química e biomecânica) e destraves (é ela
    // que o botão "Usar" do inventário rola), mas só é OBRIGATÓRIA em
    // armas, ferramentas de criação química/biomecânica e destraves.
    // Eletrônico fica de fora da obrigatoriedade: nem todo item
    // eletrônico serve pra Hackear (uma lanterna, um carregador...) —
    // por isso ganha a opção "Nenhuma", deixando o item sem o botão
    // "Usar" com rolagem automática (ver tagExigePericiaUso em
    // dados-manual.js).
    const mostraPericia = tagTemPericiaUso(tagKey);
    const exigePericia = tagExigePericiaUso(tagKey);
    const multiPericia = ehTagMultiPericia(tagKey);
    el.modalCampoPericiaUso.style.display = mostraPericia ? "flex" : "none";
    if (mostraPericia) {
        if (el.modalLabelPericiaUso) el.modalLabelPericiaUso.textContent = exigePericia ? "Perícia vinculada (obrigatória)" : "Perícia vinculada (opcional)";
        const opcoes = periciasVinculaveisPorTag(tagKey);
        el.modalPericiaUso.style.display = multiPericia ? "none" : "";
        el.modalPericiaUsoCheckboxes.style.display = multiPericia ? "flex" : "none";
        el.hintPericiaUsoMultipla.style.display = multiPericia ? "block" : "none";
        if (multiPericia) {
            // Eletrônico: um item pode servir pra mais de uma perícia ao
            // mesmo tempo (ex.: Hacking e Programação juntos) — por isso
            // vira checkbox em vez de select de escolha única (ver
            // ehTagMultiPericia em dados-manual.js).
            const marcadasAtuais = periciaUsoComoArray(periciaUsoAtual);
            el.modalPericiaUsoCheckboxes.innerHTML = "";
            opcoes.forEach(nome => {
                const id = `modal-pericia-uso-cb-${nome.replace(/\s+/g, "-")}`;
                const label = document.createElement("label");
                label.className = "checkbox-inline";
                label.style.display = "block";
                const input = document.createElement("input");
                input.type = "checkbox";
                input.id = id;
                input.value = nome;
                input.checked = marcadasAtuais.includes(nome);
                label.appendChild(input);
                label.appendChild(document.createTextNode(` ${nome}`));
                el.modalPericiaUsoCheckboxes.appendChild(label);
            });
        } else {
            el.modalPericiaUso.innerHTML = "";
            if (!exigePericia) {
                const optNenhuma = document.createElement("option");
                optNenhuma.value = "";
                optNenhuma.innerText = "Nenhuma (sem rolagem automática de \"Usar\")";
                el.modalPericiaUso.appendChild(optNenhuma);
            }
            opcoes.forEach(nome => {
                const opt = document.createElement("option");
                opt.value = nome;
                opt.innerText = nome;
                el.modalPericiaUso.appendChild(opt);
            });
            el.modalPericiaUso.value = (periciaUsoAtual && opcoes.includes(periciaUsoAtual))
                ? periciaUsoAtual
                : (exigePericia ? opcoes[0] : "");
        }
    }

    // Carteira digital — só faz sentido em Eletrônico (um pendrive com
    // cripto, um celular com app de banco...) ou Dinheiro físico (maço
    // de cash). Independente da perícia vinculada acima: um item pode
    // guardar dinheiro sem servir pra Hackear/Programar, e vice-versa.
    // Ver ehTagQuePodeSerSaldo e todosOsSaldos em dados-manual.js.
    // Eletrônico guarda DOIS saldos separados do mesmo item (notas e
    // moedas digitais — cada um gasto/movido à parte na aba Finanças);
    // Dinheiro físico continua com um valor só.
    const podeSerSaldo = ehTagQuePodeSerSaldo(tagKey);
    const saldoEhEletronico = tagKey === "eletronico";
    el.modalCampoItemSaldo.style.display = podeSerSaldo ? "flex" : "none";
    if (podeSerSaldo) {
        el.modalItemEhSaldo.checked = !!ehSaldoAtual;
        el.modalItemSaldoValor.value = saldoValorAtual ?? 0;
        el.modalItemSaldoNotas.value = saldoNotasAtual ?? 0;
        el.modalItemSaldoMoedas.value = saldoMoedasAtual ?? 0;
        el.modalItemSaldoValorBloco.style.display = (ehSaldoAtual && !saldoEhEletronico) ? "block" : "none";
        el.modalItemSaldoEletronicoBloco.style.display = (ehSaldoAtual && saldoEhEletronico) ? "block" : "none";
    }

    // Quantidade genérica ("tenho N desse item") — mesmo esquema que
    // munição já usa (Peso total = Peso unitário × Quantidade), agora
    // pra qualquer item (ver tagTemQuantidadeGeral em dados-manual.js).
    // Quando ativa, o campo "Peso" vira "Peso unitário" e o total é
    // recalculado ao vivo (ver listener de modal-peso/modal-quantidade
    // logo abaixo da função).
    const temQuantidade = tagKey && tagTemQuantidadeGeral(tagKey);
    el.modalCampoQuantidade.style.display = temQuantidade ? "flex" : "none";
    if (el.modalLabelPeso) el.modalLabelPeso.textContent = temQuantidade ? "Peso unitário (kg)" : "Peso (kg)";
    if (el.modalLabelVolume) {
        el.modalLabelVolume.textContent = ehProjetil(tagKey)
            ? "Volume unitário (por projétil)"
            : (temQuantidade ? "Volume unitário" : "Volume");
    }
    if (temQuantidade) {
        el.modalQuantidade.value = Math.max(1, Number(quantidadeAtual) || 1);
        atualizarPesoTotalModal();
    }

    // Ferramenta de Criação (geral) — ver ehFerramentaCriacaoGeral em
    // dados-manual.js: não tem select de perícia (não fica travada numa
    // só), só um aviso explicando que a escolha é feita ao usar o item.
    el.hintFerramentaCriacaoGeral.style.display = ehFerramentaCriacaoGeral(tagKey) ? "block" : "none";

    const armaOuExplosivo = ehArmaOuExplosivo(tagKey);
    const explosivoItem = ehExplosivo(tagKey);
    const arma = ehArma(tagKey);
    // Arma branca (não-fogo) — condição repetida aqui (igual a
    // `ehArmaBranca` mais abaixo, que só é calculada DEPOIS do bloco
    // químico) porque a checkbox de "carga química" precisa saber se
    // mostra ANTES de chegar lá. Perícia vinculada já está populada no
    // select nesse ponto (ver bloco de perícia vinculada, logo acima).
    const ehArmaBrancaQuimico = arma && exigePericia && !ehArmaDeFogo(el.modalPericiaUso.value);
    el.modalCampoCargaQuimica.style.display = ehArmaBrancaQuimico ? "flex" : "none";
    if (ehArmaBrancaQuimico) {
        // Só reseta o checkbox a partir do que já está salvo quando o
        // modal está sendo (re)aberto para este item — dataset.tocado
        // marca que a pessoa já mexeu manualmente nele nesta sessão do
        // modal, pra não desmarcar sem querer ao trocar outro campo que
        // também chama atualizarCamposPorTag.
        if (!el.modalArmaCargaQuimica.dataset.tocado) {
            el.modalArmaCargaQuimica.checked = !!(quimicoConfigAtual && Array.isArray(quimicoConfigAtual.efeitos) && quimicoConfigAtual.efeitos.length);
        }
        if (!el.modalArmaCargaQuimica.dataset.listener) {
            el.modalArmaCargaQuimica.addEventListener("change", () => {
                el.modalArmaCargaQuimica.dataset.tocado = "1";
                const mostrar = el.modalArmaCargaQuimica.checked;
                el.modalConfigQuimico.style.display = mostrar ? "block" : "none";
                if (mostrar && !el.modalQuimicoMateriaisLista.children.length) {
                    renderizarLinhasMateriaisQuimico(null);
                    recalcularQuimicoAutoPreenchido();
                }
            });
            el.modalArmaCargaQuimica.dataset.listener = "1";
        }
    } else {
        el.modalArmaCargaQuimica.checked = false;
        delete el.modalArmaCargaQuimica.dataset.tocado;
    }
    el.modalConfigArma.style.display = armaOuExplosivo ? "block" : "none";
    if (armaOuExplosivo) {
        el.modalArmaDanoBase.value = (armaConfig && armaConfig.danoBase) ?? 0;
        // Explosivo já entra com "Explosão" pré-selecionado (é o tipo de
        // dano correto pra bomba/granada na imensa maioria dos casos) —
        // ainda dá pra trocar manualmente se a receita pedir outro tipo
        // (ex.: uma bomba de fósforo branco = Fogo).
        el.modalArmaTipoDano.value = (armaConfig && armaConfig.tipoDano) || (explosivoItem ? "explosao" : TIPOS_DANO[0].key);
        // Escala (multiplicador sobre atributo) é conceito de arma branca
        // corpo a corpo — o dano de uma explosão não escala com quem a
        // arremessa, então o campo (escondido pra Explosivo pela mesma
        // regra de arma de fogo, ver atualizarVisibilidadeArmaFogo) nunca
        // é preenchido/lido pra essa tag.
        el.modalArmaEscala.value = (armaConfig && armaConfig.escala) || "";
        montarModificacoesArma((armaConfig && armaConfig.modificacoesArma) || []);
    }

    // Configuração do explosivo (manual pg. 81-82) — só pra tag
    // "explosivo". Popula os selects de "modelo padrão" (autopreenchimento)
    // e "módulo de detonação" só a primeira vez (não recriar toda hora
    // perde o listener); os VALORES atuais (dificuldade de armar, raio,
    // módulo escolhido) são sempre re-sincronizados com o item.
    el.modalConfigExplosivo.style.display = explosivoItem ? "block" : "none";
    if (explosivoItem) {
        if (!el.modalExplosivoModelo.dataset.montado) {
            EXPLOSIVOS_PADRAO.forEach(modelo => {
                const opt = document.createElement("option");
                opt.value = modelo.nome;
                opt.innerText = `${modelo.nome} (Nível ${modelo.nivel} — ${modelo.dano} dano, raio ${modelo.raio}m)`;
                el.modalExplosivoModelo.appendChild(opt);
            });
            el.modalExplosivoModelo.dataset.montado = "1";
            el.modalExplosivoModelo.addEventListener("change", () => {
                const modelo = EXPLOSIVOS_PADRAO.find(m => m.nome === el.modalExplosivoModelo.value);
                if (!modelo) return;
                el.modalArmaDanoBase.value = modelo.dano;
                el.modalExplosivoDificuldadeArmar.value = modelo.dificuldadeArmar;
                el.modalExplosivoRaio.value = modelo.raio;
                if (el.modalNivelTag) el.modalNivelTag.value = String(modelo.nivel);
                if (!el.modalDescricao.value.trim()) el.modalDescricao.value = modelo.descricao;
            });
        }
        if (!el.modalExplosivoModulo.dataset.montado) {
            MODULOS_DETONACAO.forEach(mod => {
                const opt = document.createElement("option");
                opt.value = mod.nome;
                opt.innerText = `${mod.nome} (Nível ${mod.nivel})`;
                el.modalExplosivoModulo.appendChild(opt);
            });
            el.modalExplosivoModulo.dataset.montado = "1";
        }
        el.modalExplosivoModelo.value = (armaConfig && armaConfig.modeloPadrao) || "";
        el.modalExplosivoDificuldadeArmar.value = (armaConfig && armaConfig.dificuldadeArmar) ?? 0;
        el.modalExplosivoRaio.value = (armaConfig && armaConfig.raio) ?? 0;
        el.modalExplosivoModulo.value = (armaConfig && armaConfig.moduloDetonacao) || "";
    }

    // Configuração do implante (manual pg. 84-88 — ver plano-implantes-
    // biomecanica.txt) — só pra tag "biomecanica". Select de subtipo
    // popula uma vez só (mesmo padrão do select de módulo de detonação
    // acima); dificuldade de instalar e funções especiais são sempre
    // re-sincronizados com o item.
    const implanteItem = tagKey === "biomecanica";
    el.modalConfigImplante.style.display = implanteItem ? "block" : "none";
    if (implanteItem) {
        if (!el.modalImplanteSubtipo.dataset.montado) {
            SUBTIPOS_IMPLANTE.forEach(s => {
                const opt = document.createElement("option");
                opt.value = s.key;
                opt.innerText = s.label;
                el.modalImplanteSubtipo.appendChild(opt);
            });
            el.modalImplanteSubtipo.dataset.montado = "1";
            // Tomada/Chip (manual pg. 84): trocar o subtipo (ou o Nível,
            // ver listener de modal-nivel-tag mais abaixo) muda qual
            // sub-bloco aparece e recalcula a dificuldade de instalar
            // automática — reagem em tempo real, sem precisar reabrir o
            // modal.
            el.modalImplanteSubtipo.addEventListener("change", () => atualizarBlocoSubtipoImplante(null));
            el.modalImplanteDificuldadeInstalar.addEventListener("input", () => {
                el.modalImplanteDificuldadeInstalar.dataset.autoGerado = "0";
            });
        }
        el.modalImplanteSubtipo.value = (implanteConfigAtual && implanteConfigAtual.subtipo) || "";
        el.modalImplanteDificuldadeInstalar.value = (implanteConfigAtual && implanteConfigAtual.dificuldadeInstalar) ?? 0;
        // Item novo (sem dificuldade salva ainda) começa "automático" —
        // Tomada/Chip preenchem esse campo sozinhos a partir do Nível
        // (ver atualizarBlocoSubtipoImplante); item já existente com
        // dificuldade salva é tratado como valor escolhido à mão, pra
        // reabrir pra edição não sobrescrever o que a mesa já ajustou.
        el.modalImplanteDificuldadeInstalar.dataset.autoGerado = (implanteConfigAtual && implanteConfigAtual.dificuldadeInstalar) ? "0" : "1";
        el.modalImplanteFuncoesEspeciais.value = (implanteConfigAtual && implanteConfigAtual.funcoesEspeciais) || "";
        atualizarBlocoSubtipoImplante(implanteConfigAtual);
    }

    // Configuração do Produto Químico (Parte 4 do plano de automação dos
    // materiais químicos — ver plano-automacao-materiais-quimicos-v3.md):
    // Raio continua campo próprio simples; Dificuldade de uso e Tipo de
    // efeito agora são CALCULADOS a partir da receita por pontos de
    // material (renderizarLinhasMateriaisQuimico/recalcularQuimicoAuto
    // Preenchido logo abaixo), mas continuam editáveis à mão — dataset.
    // autoGerado controla se o próximo recálculo pode sobrescrever o
    // campo (ver listeners de "input" logo abaixo, que zeram a flag
    // assim que a pessoa mexe direto no campo em vez de nos materiais).
    // ehProdutoQuimico(tagKey) cobre o item "de área" de sempre;
    // ehArmaBrancaQuimico && checkbox marcado cobre o dardo/lâmina
    // envenenada novo (Parte 6.2). Os dois casos reaproveitam o mesmo
    // bloco de UI e o mesmo campo it.quimico — só muda ONDE os efeitos
    // são disparados depois (área via Mestre vs. direto no alvo ao
    // acertar, ver resolverAtaque).
    const produtoQuimico = ehProdutoQuimico(tagKey);
    const armaComCargaQuimica = ehArmaBrancaQuimico && el.modalArmaCargaQuimica.checked;
    el.modalConfigQuimico.style.display = (produtoQuimico || armaComCargaQuimica) ? "block" : "none";
    if (produtoQuimico || armaComCargaQuimica) {
        el.modalQuimicoRaio.value = (quimicoConfigAtual && quimicoConfigAtual.raio) ?? 0;
        renderizarLinhasMateriaisQuimico(quimicoConfigAtual && quimicoConfigAtual.efeitos, quimicoConfigAtual && quimicoConfigAtual.pontosVeiculoTransporte);
        el.modalQuimicoDificuldadeUsar.dataset.autoGerado = "1";
        el.modalQuimicoTipoEfeito.dataset.autoGerado = "1";
        if (quimicoConfigAtual && quimicoConfigAtual.efeitos && quimicoConfigAtual.efeitos.length) {
            // Item existente com receita já salva: mostra os valores que
            // já estavam gravados (podem ter sido ajustados à mão) em vez
            // de recalcular por cima — só passa a recalcular a partir da
            // primeira mudança nos materiais (autoGerado continua "1").
            el.modalQuimicoDificuldadeUsar.value = Number(quimicoConfigAtual.dificuldadeUsar) || 0;
            el.modalQuimicoTipoEfeito.value = quimicoConfigAtual.tipoEfeito || "";
        } else {
            recalcularQuimicoAutoPreenchido();
        }
        if (!el.modalQuimicoDificuldadeUsar.dataset.listenerAuto) {
            el.modalQuimicoDificuldadeUsar.addEventListener("input", () => { el.modalQuimicoDificuldadeUsar.dataset.autoGerado = "0"; });
            el.modalQuimicoDificuldadeUsar.dataset.listenerAuto = "1";
        }
        if (!el.modalQuimicoTipoEfeito.dataset.listenerAuto) {
            el.modalQuimicoTipoEfeito.addEventListener("input", () => { el.modalQuimicoTipoEfeito.dataset.autoGerado = "0"; });
            el.modalQuimicoTipoEfeito.dataset.listenerAuto = "1";
        }
    }
    // Tipo de dano extra — só faz sentido em arma branca (corpo a corpo,
    // não-fogo); arma de fogo dispara sempre o mesmo tipo de projétil.
    // Usa o valor JÁ POPULADO do select de perícia (acima) em vez do
    // parâmetro cru — assim fica certo mesmo quando a tag acabou de
    // mudar e a perícia caiu no primeiro item da lista por padrão.
    const ehArmaBranca = arma && exigePericia && !ehArmaDeFogo(el.modalPericiaUso.value);
    el.modalCampoTipoDanoExtra.style.display = ehArmaBranca ? "flex" : "none";
    if (ehArmaBranca) el.modalArmaTipoDanoExtra.value = (armaConfig && armaConfig.tipoDanoExtra) || "";

    // Dilaceração (item 7 do plano de saúde/complicações) — só faz
    // sentido em arma de verdade (fogo ou branca); explosão dilacera
    // automaticamente por tipo de dano, sem checkbox (ver mestre.js).
    // Checkbox sempre editável — só nasce PRÉ-marcada (sugestão, não
    // trava nada) quando o item ainda não tem esse campo salvo E o
    // calibre escolhido for Classe V. "Dilacera em golpe normal" só
    // aparece em arma branca.
    el.modalCampoDilacera.style.display = arma ? "flex" : "none";
    if (arma) {
        const dilaceraSalvo = armaConfig ? armaConfig.dilacera : undefined;
        el.modalArmaDilacera.checked = (dilaceraSalvo !== undefined && dilaceraSalvo !== null)
            ? !!dilaceraSalvo
            : calibreSugereDilacera(calibreAtual);
    }
    el.modalCampoDilaceraGolpeNormal.style.display = ehArmaBranca ? "flex" : "none";
    if (ehArmaBranca) el.modalArmaDilaceraGolpeNormal.checked = !!(armaConfig && armaConfig.dilaceraEmGolpeNormal);

    // Redução de dano — só pra tags do tipo "colete/placa".
    const reduzDano = tagPodeReduzirDano(tagKey);
    el.modalConfigReducaoDano.style.display = reduzDano ? "block" : "none";
    if (reduzDano) montarReducaoDanoChecklist(reducoesDanoAtuais);

    // Parte do corpo protegida — obrigatória em itens de Proteção.
    const exigeLocalProtegido = tagExigeLocalProtegido(tagKey);
    el.modalCampoLocalProtegido.style.display = exigeLocalProtegido ? "flex" : "none";
    if (exigeLocalProtegido) el.modalLocalProtegido.value = localProtegidoAtual || "";

    // Classe de Proteção (colete e arma de fogo) e, abaixo dela, o
    // Calibre específico (carregador/projétil/arma de fogo — é o que
    // casa os três entre si).
    atualizarVisibilidadeClasseProtecao(classeProtecaoAtual);
    atualizarVisibilidadeCalibre(calibreAtual);
    // Características de Arma de Fogo — dependem da perícia vinculada
    // selecionada acima, então são avaliadas depois dela estar montada.
    atualizarVisibilidadeArmaFogo(armaConfig);

    // Efeitos de Equipamento Médico (tag "equipamento_medico" — Fase 3
    // do plano-efeitos-equipamentos-medicos.txt). Bloco só aparece pra
    // essa tag; monta a lista de linhas a partir do que já está salvo
    // no item (ou vazio, pra item novo/outra tag).
    const ehEquipamentoMedico = tagKey === "equipamento_medico";
    el.modalCampoEfeitosMedicos.style.display = ehEquipamentoMedico ? "block" : "none";
    if (ehEquipamentoMedico) montarListaEfeitosMedicos(efeitosMedicosAtual || []);

    // "Já equipado" (atalho de criação) — some/aparece junto com tudo
    // acima porque depende do mesmo estado (tag, checkbox "equipável",
    // subtipo de porte do recipiente). Ver atualizarCampoJaEquipar.
    atualizarCampoJaEquipar();
    // "Instalar em veículo" (Fase 5c do plano) — só aparece pra tag
    // "arma"; depende do mesmo tagKey acima. Ver atualizarCampoInstalarVeiculo.
    atualizarCampoInstalarVeiculo();

    atualizarCamposImproviso();
}
