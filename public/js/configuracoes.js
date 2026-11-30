document.addEventListener("DOMContentLoaded", () => {

    const modal = document.getElementById("modalFluxy");
    const modalIcone = document.getElementById("modalFluxyIcone");
    const modalTitulo = document.getElementById("modalFluxyTitulo");
    const modalMensagem = document.getElementById("modalFluxyMensagem");
    const modalConfirmar = document.getElementById("modalFluxyConfirmar");

    function mostrarModal(titulo, mensagem, sucesso = true) {

        modalTitulo.textContent = titulo;
        modalMensagem.textContent = mensagem;

        modalIcone.innerHTML = sucesso
            ? '<i class="bi bi-check-circle"></i>'
            : '<i class="bi bi-exclamation-circle"></i>';

        modal.hidden = false;
    }

    modalConfirmar.addEventListener("click", () => {
        modal.hidden = true;
    });


    // =====================================
    // FUNÇÃO PARA ENVIAR REQUISIÇÕES
    // =====================================

    async function enviarDados(url, dados) {

        const resposta = await fetch(url, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(dados)
        });

        const resultado = await resposta.json();

        if (!resposta.ok || !resultado.sucesso) {
            throw new Error(resultado.mensagem || "Ocorreu um erro.");
        }

        return resultado;
    }


    // =====================================
    // ATUALIZAR PERFIL
    // =====================================

    const formPerfil = document.getElementById("formPerfil");

    formPerfil.addEventListener("submit", async (event) => {

        event.preventDefault();

        const dados = {
            nome: document.getElementById("nome").value.trim(),
            usuario: document.getElementById("usuario").value.trim(),
            sigla: document.getElementById("sigla").value.trim()
        };

        try {

            const resultado = await enviarDados(
                "/configuracoes/perfil",
                dados
            );

            document.querySelector(".perfil-resumo h3").textContent = dados.nome;

            document.querySelector(".perfil-avatar span").textContent = dados.sigla;

            mostrarModal("Tudo certo!", resultado.mensagem, true);

        } catch (erro) {

            mostrarModal("Não foi possível atualizar", erro.message, false);

        }

    });


    // =====================================
    // ALTERAR SENHA
    // =====================================

    const formSenha = document.getElementById("formSenha");

    formSenha.addEventListener("submit", async (event) => {

        event.preventDefault();

        const senhaAtual = document.getElementById("senhaAtual").value;
        const novaSenha = document.getElementById("novaSenha").value;
        const confirmarSenha = document.getElementById("confirmarSenha").value;

        if (novaSenha !== confirmarSenha) {

            mostrarModal(
                "Senhas diferentes",
                "A nova senha e a confirmação precisam ser iguais.",
                false
            );

            return;
        }

        try {

            const resultado = await enviarDados(
                "/configuracoes/senha",
                {
                    senhaAtual,
                    novaSenha,
                    confirmarSenha
                }
            );

            formSenha.reset();

            mostrarModal("Senha atualizada!", resultado.mensagem, true);

        } catch (erro) {

            mostrarModal("Não foi possível alterar a senha", erro.message, false);

        }

    });


    // =====================================
    // SALVAR NOTIFICAÇÕES
    // =====================================

    const btnNotificacoes = document.getElementById("salvarNotificacoes");

    btnNotificacoes.addEventListener("click", async () => {

        const preferencias = {
            notificacao_publicacoes: document.getElementById("notificacaoPublicacoes").checked,

            notificacao_eventos: document.getElementById("notificacaoEventos").checked,

            notificacao_pendencias: document.getElementById("notificacaoPendencias").checked
        };

        try {

            const resultado = await enviarDados(
                "/configuracoes/notificacoes",
                preferencias
            );

            mostrarModal("Preferências salvas!", resultado.mensagem, true);

        } catch (erro) {

            mostrarModal("Erro ao salvar", erro.message, false);

        }

    });

});
