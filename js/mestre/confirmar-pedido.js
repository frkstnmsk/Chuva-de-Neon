// CHUVA DE NEON — confirmar-pedido (recortado do antigo mestre.js)
import { confirmar_remover_item, confirmar_mover_item, confirmar_guardar_item, confirmar_gastar_dinheiro, confirmar_mover_dinheiro, confirmar_dar_item, confirmar_pegar_item_cenario, confirmar_melhorar_veiculo_terceiro, confirmar_instalar_implante, confirmar_remover_implante, confirmar_pegar_dinheiro_cenario, confirmar_transformar_dinheiro_item, confirmar_depositar_dinheiro_item, confirmar_gastar_acao_combate, confirmar_validar_determinacao, confirmar_iniciar_recuperacao_pv, confirmar_confirmar_coma, confirmar_confirmar_desmaio, confirmar_confirmar_amputacao, confirmar_guardar_acao_combate, confirmar_solicitar_item, confirmar_solicitar_dinheiro } from "./confirmar-pedido-tipos.js?v=20270101-concentracao1";
import { db } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, remove } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import { caminhoMesa } from "../base/mesa.js?v=20270101-concentracao1";
import { confirmarContratoP2K } from "../darknet/p2k-contratos.js?v=20270101-concentracao1";
import { colocarItensArremessadosNoCenario } from "./banco-cenarios.js?v=20270101-concentracao1";

export async function confirmarAcaoPendente(acao, extras = {}) {
    const { tipo, fichaId, payload } = acao;

    if (tipo === "contrato_p2k") {
        // Já tira da fila na mesma gravação que paga e pontua.
        await confirmarContratoP2K(acao, extras);
        return;

    } else if (tipo === "remover_item") {
        // Se o item removido era um recipiente com coisas guardadas
        // dentro, solta os filhos (dentroDe = null) em vez de deixá-los
        // "presos" apontando pra um item que não existe mais.
        {
    await confirmar_remover_item({ fichaId, payload });
  }

    } else if (tipo === "mover_item") {
        // Busca o estado atual do item — necessário pra saber se ele
        // está dentroDe algo e pra montar o item hipotético pós-mudança
        // na validação abaixo (não dá pra confiar só no payload, que
        // pode estar desatualizado desde que o pedido foi criado).
        {
    await confirmar_mover_item({ acao, fichaId, payload });
  }

    } else if (tipo === "guardar_item") {
        // Guarda (ou solta, se containerIdNovo vier vazio) um item dentro
        // de um recipiente — ver select-guardar-dentro em ficha.js.
        // Guardar move o item junto pra categoria do recipiente
        // (payload.categoriaNova já vem calculada de lá); soltar mantém
        // a categoria como está.
        //
        // Revalidação (Fase 6): o jogador já é barrado client-side se o
        // item obviamente não cabe (ver Fase 5), mas entre o pedido ser
        // enviado e o Mestre confirmar, a ficha pode ter mudado — outro
        // item pode ter sido guardado no mesmo recipiente nesse meio-
        // tempo, por exemplo. Por isso, ao GUARDAR (nunca ao soltar),
        // busca o estado mais atual do inventário e roda a mesma checagem
        // de tamanho/capacidade de novo antes de gravar; se não couber
        // mais, cancela a ação pendente (em vez de gravar um estado
        // inconsistente) e avisa o motivo pro Mestre decidir o que fazer.
        {
    await confirmar_guardar_item({ acao, fichaId, payload });
  }

    } else if (tipo === "gastar_dinheiro") {
        // Débito centralizado em debitarSaldoFicha (já arredonda o
        // resultado — ver arredondarMoeda em dados-manual.js — pra
        // nunca deixar resto de ponto flutuante acumulando de gasto em
        // gasto e virando dízima aparente no saldo).
        {
    await confirmar_gastar_dinheiro({ fichaId, payload });
  }

    } else if (tipo === "mover_dinheiro") {
        // Move um valor de um saldo pra outro da MESMA ficha — soma da
        // ficha não muda, só a distribuição entre saldos (ex.: tirar
        // dinheiro da carteira digital e guardar no cofre do
        // esconderijo). Mesma infra de debitarSaldoFicha/
        // creditarSaldoFicha usada em qualquer outro movimento de
        // dinheiro (já arredonda o resultado — ver arredondarMoeda,
        // dados-manual.js); cada lado pode ser um saldo normal
        // (fichaAtual.saldos) ou um dos saldos de item (notas/moedas de
        // eletrônico, ou dinheiro físico — ver
        // ehIdSaldoDeItem/idItemDoSaldo/campoSaldoDoItem).
        {
    await confirmar_mover_dinheiro({ fichaId, payload });
  }

    } else if (tipo === "dar_item") {
        {
    await confirmar_dar_item({ acao, fichaId, payload });
  }

    } else if (tipo === "item_arremessado") {
        await colocarItensArremessadosNoCenario(payload);

    } else if (tipo === "pegar_item_cenario") {
        // Pegar item solto de um cenário (ver plano-cenario.txt, Fase 3):
        // mesmo mecanismo do "dar_item" acima, só que a origem é
        // cenarios/{cenarioId}/itens em vez do inventário de outra
        // ficha. Revalida que o item ainda está lá (outro jogador pode
        // ter pego primeiro enquanto o pedido esperava aprovação) antes
        // de criar/remover — se já sumiu, cancela a pendência e avisa o
        // motivo, sem gravar nada quebrado.
        {
    await confirmar_pegar_item_cenario({ acao, payload });
  }

    } else if (tipo === "melhorar_veiculo_terceiro" || tipo === "reparar_veiculo_terceiro") {
        // Reparo/Melhoria de veículo do OUTRO jogador, feito por quem
        // está no mesmo cenário (Fase 6 do plano — ver
        // plano-veiculos-fase2.txt, seção "FASE 6"). Quem gastou os
        // materiais e rolou a perícia foi a ficha ATUANTE (acao.fichaId
        // — a "mão de obra"), já resolvido no client (ver
        // resolverMecanicoVeiculo/resolverMecanicoVeiculoTerceiro em
        // ficha.js) antes mesmo de criar esta pendência — só chega aqui
        // se o teste já teve SUCESSO. Falta só aplicar o efeito mecânico
        // no veículo do DONO (payload.fichaAlvoId/veiculoId), depois de
        // revalidar que ele ainda existe (o dono pode ter apagado o
        // veículo, ou ele pode ter saído do cenário, enquanto o pedido
        // esperava aprovação).
        {
    await confirmar_melhorar_veiculo_terceiro({ acao, tipo, payload });
  }

    } else if (tipo === "instalar_implante") {
        // Cirurgia de Implante/Prótese (Biomecânica) — Fase 5 do plano
        // (ver plano-implantes-biomecanica.txt). A rolagem já aconteceu
        // no client (Fase 4 — resolverInstalarImplante, ficha.js) e já
        // chega classificada em payload.classificacao ("sucesso" /
        // "falha_leve" = falha até 5 / "falha_grave" = falha 6+ /
        // "critica" = falha crítica da rolagem) — aqui só interpretamos
        // e aplicamos, sem re-rolar nada (mesmo espírito de
        // melhorar_veiculo_terceiro/reparar_veiculo_terceiro acima:
        // quem gastou/rolou foi acao.fichaId, o efeito cai em
        // payload.fichaAlvoId).
        {
    await confirmar_instalar_implante({ acao, fichaId, payload });
  }

    } else if (tipo === "remover_implante") {
        // Cirurgia de Implante/Prótese (Biomecânica) — Fase 8 do plano
        // (ver plano-implantes-biomecanica.txt). A rolagem já aconteceu
        // no client (Fase 7 — resolverRemoverImplante, ficha.js) e já
        // chega classificada em payload.classificacao ("sucesso" /
        // "falha" / "critica" — só 3 níveis aqui, diferente de
        // instalar_implante acima, que usa 4; o plano não pede
        // falha_leve/falha_grave pra Remover) — aqui só interpretamos e
        // aplicamos, sem re-rolar nada.
        {
    await confirmar_remover_implante({ acao, fichaId, payload });
  }

    } else if (tipo === "pegar_dinheiro_cenario") {
        // Pegar um valor específico de um saldo solto no cenário: o
        // jogador escolhe quanto quer (validado no client contra o
        // valor do saldo no momento do clique), mas revalida de novo
        // aqui — o saldo pode ter mudado (outro jogador já tirou uma
        // parte) enquanto o pedido esperava aprovação do Mestre. Se o
        // valor pedido não cabe mais, cancela a pendência sem gravar
        // nada quebrado.
        //
        // O DESTINO não vem mais fixo em "limpo": o Mestre escolhe, na
        // hora de confirmar, em qual saldo da ficha o valor cai (ver
        // caixinha de seleção em montarPainelAcoesPendentes, ficha.js).
        // extras.saldoDestinoId aceita tanto um saldo normal quanto a
        // carteira digital de um item (mesmo esquema de
        // ehIdSaldoDeItem/idItemDoSaldo usado em "mover_dinheiro" acima).
        {
    await confirmar_pegar_dinheiro_cenario({ acao, extras, payload });
  }

    } else if (tipo === "transformar_dinheiro_item") {
        // Transforma um valor de um saldo num item físico de dinheiro no
        // inventário da própria ficha (ver botão "Transformar em item"
        // na aba Finanças, ficha.js). Revalida o saldo de origem — pode
        // ter mudado desde o pedido (outro gasto/movimentação aprovado
        // antes deste, por exemplo).
        {
    await confirmar_transformar_dinheiro_item({ acao, fichaId, payload });
  }

    } else if (tipo === "depositar_dinheiro_item") {
        // Devolve (todo ou parte) o valor de um item de dinheiro físico
        // (ver "transformar_dinheiro_item" acima) pra um saldo normal —
        // o Mestre escolhe QUAL saldo na hora de confirmar (mesma
        // caixinha de seleção do "pegar_dinheiro_cenario", ver
        // montarPainelAcoesPendentes em ficha.js). Revalida que o item
        // ainda existe e ainda tem o valor pedido (pode ter sido gasto,
        // dado a outro personagem ou parcialmente depositado antes
        // desta confirmação).
        {
    await confirmar_depositar_dinheiro_item({ acao, extras, fichaId, payload });
  }

    } else if (tipo === "gastar_acao_combate") {
        // Toda rolagem em combate com iniciativa ativo pede aprovação do
        // Mestre antes de gastar a ação do turno (o dado já foi rolado e
        // registrado no Log na hora — só o CONSUMO da ação espera o
        // Mestre confirmar). Rejeitar a pendência simplesmente não gasta
        // a ação, sem desfazer a rolagem já registrada.
        // CQC nível 5: se a rolagem usou a ação extra (payload.extraCQC,
        // ver checarConsumoDeAcao em ficha.js), o gasto vai pro contador
        // separado acoesExtraCQC, não pro `acoes` normal.
        {
    await confirmar_gastar_acao_combate({ payload });
  }

    } else if (tipo === "validar_determinacao") {
        // Trava a Determinação daquele índice pro jogador (ver
        // renderizarDeterminacoes/liberarDeterminacao em abas/determinacoes.js — só o
        // Mestre volta a liberá-la, clicando em "Liberar" na própria
        // aba de Determinações da ficha).
        //
        // Regrava o array inteiro (em vez de update() só no índice) de
        // propósito: um update() com uma chave numérica isolada criaria
        // um objeto tipo {"3": true} caso ainda não exista nenhuma
        // posição anterior gravada, e o Realtime Database só devolve
        // isso como array de verdade (pro Array.isArray funcionar do
        // lado de ficha.js) quando as chaves são sequenciais a partir do
        // 0 — por isso lemos o estado atual, preenchemos os buracos com
        // `false` e escrevemos o array completo de volta.
        {
    await confirmar_validar_determinacao({ fichaId, payload });
  }

    } else if (tipo === "iniciar_recuperacao_pv") {
        // Autorização do Mestre pro pedido de recuperação de PV do
        // jogador (ver calcularTempoRecuperacaoPV em regras.js e o botão
        // "Solicitar recuperação de PVs" em ficha.js). A partir daqui a
        // recuperação fica "ativa" e passa a avançar sozinha a cada
        // Timeskip (ver passarVariosDias acima), até completar.
        //
        // payload.diasNecessarios chega SEM dobro por saída de coma
        // (item 6), sem fatores de item nem sem os descontos de
        // tratamento especializado/hospital — só com o +50% de infecção
        // já embutido, igual sempre foi. Coma e fatores de item são
        // reaplicados AQUI, em cima do que estiver valendo NESTE momento
        // (podem ter mudado desde o pedido) — mesmo comportamento de
        // sempre. Tratamento especializado/em hospital, por outro lado,
        // vêm do PAYLOAD (payload.tratamentoEspecializado/emHospital):
        // são a escolha do JOGADOR no momento do pedido (feita junto do
        // modo "Tratamento médico" — ver renderizarRecuperacaoPV em
        // ficha.js), não mais uma flag persistente da ficha, então não
        // tem "valendo agora" pra reconferir — é só o que veio marcado.
        // Ordem: dobra por coma primeiro, fatores de item da Fase 7 do
        // plano de efeitos médicos depois (multiplicados entre si — ver
        // aplicarFatoresRecuperacaoItens em regras.js), desconto de
        // tratamento especializado e depois em hospital por último (por
        // cima do valor já reduzido pelos itens, um -1/10 por vez) — coma
        // e fatores de item continuam sendo consumidos (zerados) depois
        // de usados, não empilham entre recuperações.
        {
    await confirmar_iniciar_recuperacao_pv({ fichaId, payload });
  }

    } else if (tipo === "confirmar_coma") {
        // Confirmação do Mestre pra ENTRAR em coma (item 6 do plano de
        // saúde/complicações) — disparado pelo gatilho automático de PV
        // < 1/10 do total (aplicarDano acima) ou pela complicação da
        // Cirurgia de Campo (item 8, ver saude.js). A SAÍDA é sempre
        // manual (reverterComaGodmode abaixo, chamada só pelo Mestre em
        // Godmode).
        {
    await confirmar_confirmar_coma({ fichaId });
  }

    } else if (tipo === "confirmar_desmaio") {
        // Confirmação do Mestre pro Desmaio Genérico (item 4 do plano
        // de saúde/complicações) — só um badge/aviso visual na ficha
        // (ver renderizarDesmaioBadge em ficha.js), sem travar nenhuma
        // ação automaticamente. "Acordar" é sempre manual, resolvido
        // pela mesa (botão do Mestre — ver acordarDesmaioGodmode
        // abaixo), nunca um teste rolado pelo sistema.
        {
    await confirmar_confirmar_desmaio({ fichaId });
  }

    } else if (tipo === "confirmar_amputacao") {
        // Confirmação do Mestre pra Amputação por Limiar de Dano (item
        // 5 do plano de saúde/complicações) — sempre registra no Log de
        // Dados que a amputação foi validada pela mesa (texto livre,
        // qual membro/penalidade exata continua sendo decisão narrativa
        // fora do sistema).
        // Fase 6 (plano-silhueta-saude.txt): quando o golpe que bateu o
        // limiar veio de um Golpe Mirado de verdade, payload.local traz
        // o mesmo local sorteado (Fase 1) pra ferida daquele golpe — a
        // ferida MAIS RECENTE registrada nesse local (fichas/{id}/feridas)
        // é, por construção, a que este mesmo golpe acabou de criar
        // (Corte/Perfuração ou Sangramento+Corte vinculados sempre
        // gravam a ferida "física" por último — ver registrarFeridasDeSangramento
        // em mestre.js), então marcá-la com `amputado:true` é o que faz
        // a silhueta (Fase 4) trocar o ícone pra ✂️. Sem local no
        // payload (dano genérico — queda, arremesso, explosão etc., que
        // não têm golpe mirado) só o log é gravado, como já era antes
        // desta fase.
        {
    await confirmar_confirmar_amputacao({ fichaId, payload });
  }

    } else if (tipo === "guardar_acao_combate") {
        // Confirma o pedido criado em avancarTurnoCombate: converte as
        // ações do turno que sobraram em "ações guardadas"
        // (acoesGuardadas), somando ao que já estiver guardado (dá pra
        // acumular de rodada em rodada se o Mestre for aprovando).
        // Zera `acoes` porque elas já viraram guardadas — sem isso o
        // contador normal do turno passado ficaria contando pra sempre
        // além do que a rodada atual permite.
        {
    await confirmar_guardar_acao_combate({ payload });
  }

    } else if (tipo === "solicitar_item") {
        // "Solicitar item" (ver botão na aba Inventário, abas/inventario.js):
        // o jogador escolhe um item já cadastrado no Banco Global (ou que
        // ele mesmo acabou de cadastrar lá, pra poder pedir) e o Mestre só
        // aprova/rejeita — quem cria de fato o registro no inventário da
        // ficha é aqui, na confirmação. Revalida que o item ainda existe no
        // banco (pode ter sido excluído da Biblioteca enquanto o pedido
        // esperava aprovação) antes de copiar o molde.
        {
    await confirmar_solicitar_item({ acao, fichaId, payload });
  }

    } else if (tipo === "solicitar_dinheiro") {
        // "Solicitar dinheiro" (ver botão na aba Finanças, abas/financas.js):
        // o jogador já escolhe, no momento do pedido, pra qual dos PRÓPRIOS
        // saldos o valor deve cair — o Mestre só aprova ou não o valor
        // pedido (diferente de pegar_dinheiro_cenario/depositar_dinheiro_item
        // acima, onde a origem é ambígua e por isso o Mestre escolhe o
        // destino na hora de confirmar).
        {
    await confirmar_solicitar_dinheiro({ acao, fichaId, payload });
  }
    }

    await remove(ref(db, caminhoMesa(`acoesPendentes/${acao.id}`)));
}
