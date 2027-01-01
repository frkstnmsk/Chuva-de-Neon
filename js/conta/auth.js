// =====================================================================
// CHUVA DE NEON — Autenticação (login / registro / sessão)
// =====================================================================
// Como funciona (Firebase Authentication):
// - Todo mundo (Mestre ou jogador) entra com login + senha. O login vira
//   um e-mail "de mentira" (ver emailDoLogin em firebase-config.js) e quem
//   guarda e confere a senha é o Firebase — NENHUMA senha fica no código
//   nem no banco de dados.
// - Quem é Mestre de qual mesa (e quem é jogador de qual mesa) fica em
//   `usuarios/{uid}` no banco. Só o Gerenciador de Mesas (admin.html)
//   consegue criar um Mestre; o jogador só consegue criar a si mesmo como
//   "jogador". As Regras do banco (database.rules.json) exigem isso — por
//   isso mexer no localStorage pelo console não dá acesso de Mestre.
// - As mesas são criadas/apagadas pelo Gerenciador de Mesas (admin.html)
//   e a lista pública delas (só o nome) fica em `mesasPublicas`, que é o
//   que preenche o seletor de mesa na hora de registrar uma ficha.
// - A sessão (localStorage "cdn_session") é só um cache da tela: a ficha
//   confere com o servidor ao abrir (ver ficha.js).

import { db, auth, emailDoLogin, prepararSenha } from "../base/firebase-config.js?v=20270101-concentracao1";
import { ref, set, get } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js";
import {
    signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut
} from "https://www.gstatic.com/firebasejs/12.15.0/firebase-auth.js";

let modoAtual = "entrar";

const tabEntrar = document.getElementById("tab-entrar");
const tabCriar = document.getElementById("tab-criar");
const btnAcao = document.getElementById("btn-acao");
const statusMsg = document.getElementById("login-status-msg");
const spinner = document.getElementById("login-spinner");
const campoNomeExibicao = document.getElementById("campo-nome-exibicao");
const campoMesa = document.getElementById("campo-mesa");
const selectMesa = document.getElementById("login-mesa");
const inputUser = document.getElementById("login-user");
const inputPass = document.getElementById("login-pass");
const inputNomeExibicao = document.getElementById("login-nome-exibicao");

popularSelectMesas();
redirecionarSeJaLogado();

// Se o Firebase já lembra do login, monta a sessão a partir do SERVIDOR
// (não do localStorage) e manda direto pra ficha.
async function redirecionarSeJaLogado() {
    if (!auth.currentUser) {
        localStorage.removeItem("cdn_session");
        return;
    }
    travarBotao(true);
    try {
        const sessao = await montarSessaoDoServidor(auth.currentUser);
        if (sessao) {
            definirSessao(sessao);
            return;
        }
    } catch (err) {
        console.error(err);
    }
    travarBotao(false);
}

// Lê `usuarios/{uid}` (role e mesa verdadeiros, definidos no servidor).
async function montarSessaoDoServidor(user) {
    const snapUsuario = await get(ref(db, `usuarios/${user.uid}`));
    if (!snapUsuario.exists()) return null;
    const u = snapUsuario.val();
    if (!u.role || !u.mesaId) return null;
    let nome = u.nome || "Mestre";
    let idLimpo = "";
    if (u.role === "jogador") {
        idLimpo = u.login;
        try {
            const snapNome = await get(ref(db, `mesas/${u.mesaId}/fichas/${u.login}/config/nomeExibicao`));
            if (snapNome.exists()) nome = snapNome.val();
        } catch (e) { /* sem o nome bonito, usa o do cadastro */ }
    }
    return { role: u.role, nome, idLimpo, mesaId: u.mesaId, uid: user.uid };
}

async function popularSelectMesas() {
    if (!selectMesa) return;
    selectMesa.innerHTML = "";
    try {
        const snap = await get(ref(db, "mesasPublicas"));
        const mesas = snap.exists() ? snap.val() : {};
        const ids = Object.keys(mesas);
        if (!ids.length) {
            const opt = document.createElement("option");
            opt.value = "";
            opt.innerText = "Nenhuma mesa criada ainda";
            selectMesa.appendChild(opt);
            return;
        }
        ids.forEach(id => {
            const opt = document.createElement("option");
            opt.value = id;
            opt.innerText = (mesas[id] && mesas[id].nome) || id;
            selectMesa.appendChild(opt);
        });
    } catch (err) {
        console.error(err);
        const opt = document.createElement("option");
        opt.value = "";
        opt.innerText = "Não consegui carregar as mesas";
        selectMesa.appendChild(opt);
    }
}

tabEntrar.addEventListener("click", () => {
    modoAtual = "entrar";
    tabEntrar.classList.add("active");
    tabCriar.classList.remove("active");
    btnAcao.innerText = "Inicializar Link";
    campoNomeExibicao.style.display = "none";
    if (campoMesa) campoMesa.style.display = "none";
    inputPass.autocomplete = "current-password";
    ocultarErro();
});

tabCriar.addEventListener("click", () => {
    modoAtual = "criar";
    tabCriar.classList.add("active");
    tabEntrar.classList.remove("active");
    btnAcao.innerText = "Registrar Nova Ficha";
    campoNomeExibicao.style.display = "flex";
    if (campoMesa) campoMesa.style.display = "flex";
    inputPass.autocomplete = "new-password";
    ocultarErro();
});

btnAcao.addEventListener("click", executarAcao);
[inputUser, inputPass, inputNomeExibicao].forEach(el => {
    el.addEventListener("keydown", (e) => {
        if (e.key === "Enter") executarAcao();
    });
});

function mensagemDeErroAuth(err) {
    const codigo = (err && err.code) || "";
    if (codigo === "auth/email-already-in-use") return "ERRO: esse login já está em uso. Escolha outro ou entre com a senha dele.";
    if (codigo === "auth/too-many-requests") return "ACESSO BLOQUEADO TEMPORARIAMENTE: muitas tentativas. Espere alguns minutos e tente de novo.";
    if (codigo === "auth/network-request-failed") return "FALHA DE CONEXÃO COM A REDE. Tente novamente em alguns segundos.";
    if (codigo === "auth/weak-password") return "SENHA FRACA DEMAIS: use pelo menos 6 caracteres.";
    if (codigo === "auth/invalid-credential" || codigo === "auth/user-not-found" || codigo === "auth/wrong-password" || codigo === "auth/invalid-email") {
        return "CORTA-FOGO: login ou senha incorretos. (Ficha antiga que ainda não foi migrada? Fale com o Mestre.)";
    }
    return "FALHA DE CONEXÃO COM A REDE. Tente novamente em alguns segundos.";
}

async function executarAcao() {
    const rawUser = inputUser.value.trim();
    const pass = inputPass.value;
    const nomeExibicao = inputNomeExibicao.value.trim();
    const mesaEscolhida = selectMesa ? selectMesa.value : "";

    if (rawUser === "" || pass === "") {
        mostrarErro("SINAL INCOMPLETO: preencha login e senha.");
        return;
    }
    if (modoAtual === "criar" && nomeExibicao === "") {
        mostrarErro("SINAL INCOMPLETO: dê um nome pra sua ficha.");
        return;
    }
    if (modoAtual === "criar" && !mesaEscolhida) {
        mostrarErro("SINAL INCOMPLETO: escolha em qual mesa você vai jogar.");
        return;
    }
    if (modoAtual === "criar" && pass.length < 6) {
        mostrarErro("SENHA FRACA DEMAIS: use pelo menos 6 caracteres.");
        return;
    }

    const userClean = rawUser.toLowerCase().replace(/[^a-z0-9]/g, "-");
    if (userClean === "") {
        mostrarErro("LOGIN INVÁLIDO: use letras, números ou hífen.");
        return;
    }

    ocultarErro();
    travarBotao(true);
    try {
        const email = emailDoLogin(userClean);
        if (modoAtual === "criar") {
            await criarContaJogador(userClean, email, pass, nomeExibicao, mesaEscolhida);
        } else {
            await signInWithEmailAndPassword(auth, email, prepararSenha(pass));
        }
        const sessao = await montarSessaoDoServidor(auth.currentUser);
        if (!sessao) {
            await signOut(auth);
            mostrarErro("ERRO: esse login existe, mas não está ligado a nenhuma mesa. Fale com o Mestre.");
            return;
        }
        definirSessao(sessao);
    } catch (err) {
        console.error(err);
        mostrarErro(mensagemDeErroAuth(err));
    } finally {
        travarBotao(false);
    }
}

// Cria a conta no Firebase, o registro em `usuarios/{uid}` (sempre como
// "jogador" — as Regras recusam qualquer outro papel) e a ficha vazia.
// Se algo falhar no meio, apaga a conta recém-criada pra não sobrar login
// "órfão" travando esse nome.
async function criarContaJogador(idLimpo, email, senha, nomeExibicao, mesaId) {
    const cred = await createUserWithEmailAndPassword(auth, email, prepararSenha(senha));
    try {
        await set(ref(db, `usuarios/${cred.user.uid}`), {
            role: "jogador",
            login: idLimpo,
            mesaId,
            nome: nomeExibicao
        });
        await set(ref(db, `mesas/${mesaId}/fichas/${idLimpo}`), montarFichaVazia(idLimpo, nomeExibicao, mesaId));
    } catch (err) {
        try { await cred.user.delete(); } catch (e) { /* melhor esforço */ }
        throw err;
    }
}

function montarFichaVazia(idLimpo, nomeExibicao, mesaId) {
    const fichaVazia = {
        config: {
            nomeExibicao,
            mesaId,
            criadoEm: Date.now()
        },
        dados: {
            nome: nomeExibicao, vulgo: "", idade: "", nacionalidade: "", funcao: "",
            maldade: 0, remorso: 0, status: 0,
            dm: "", void: "", p2k: "", rabbithole: "", p2c: "", creators: "",
            darkart: "", blackprint: "",
            nivel: 1, xp: 0,
            forca: 0, constituicao: 0, destreza: 0, sabedoria: 0,
            inteligencia: 0, raciocinio: 0, carisma: 0, manipulacao: 0,
            pvAtual: null, energiaAtual: null,
            padraoDeVida: "",
            ganhoFixo: 0,
            ultimoPagamentoCustoVida: 0,
            custoVidaPagos: {},
            criacaoConcluida: false
        },
        saldos: {
            sujo: { nome: "Dinheiro sujo em casa", valor: 0, fixo: true },
            limpo: { nome: "Dinheiro limpo na conta", valor: 0, fixo: true },
            bolso: { nome: "No bolso", valor: 0, fixo: true }
        },
        pericias: {},
        inventario: {},
        categoriasInventario: {},
        gastosExtras: {},
        vantagens: {},
        desvantagens: {},
        especializacoes: {},
        fatosUniversais: {},
        criacao: {
            etapa: 1,
            funcaoEscolhida: "",
            escolhaAtributoFuncao: "",
            etapa1JaConfirmadaAntes: false,
            pontosAtributosRestantes: 7,
            pontosPericiasRestantes: 5,
            pontosFuncaoRestantes: 0,
            pontosBonusDesvantagens: 0,
            bonusGasto: 0,
            bonusGastoDetalhe: {},
            concluida: false
        },
        treinamento: {
            ativo: false,
            periciaFisica: null,
            periciaMental: null,
            atributoFisico: null,
            atributoMental: null
        },
        levelUpPendente: null,
        determinacoes: [],
        notas: ""
    };
    return fichaVazia;
}

function definirSessao(sessao) {
    localStorage.setItem("cdn_session", JSON.stringify(sessao));
    window.location.href = "ficha.html";
}

function mostrarErro(txt) {
    statusMsg.innerText = txt;
    statusMsg.style.display = "block";
}
function ocultarErro() {
    statusMsg.style.display = "none";
}
function travarBotao(travado) {
    btnAcao.disabled = travado;
    spinner.style.display = travado ? "block" : "none";
}
