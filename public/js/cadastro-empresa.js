function confirmarCadastroEmpresa(nomeEmpresa) {
    return new Promise((resolve) => {
        const modal = document.getElementById("modalFluxy");
        const titulo = document.getElementById("modalFluxyTitulo");
        const mensagem = document.getElementById("modalFluxyMensagem");
        const icone = document.getElementById("modalFluxyIcone");
        const btnCancelar = document.getElementById("modalFluxyCancelar");
        const btnConfirmar = document.getElementById("modalFluxyConfirmar");

        titulo.textContent = "Confirmar cadastro?";

        mensagem.textContent =
            `Confira as informações antes de cadastrar:\n\n` +
            `Empresa: ${nomeEmpresa}`;

        icone.innerHTML = '<i class="bi bi-building-check"></i>';

        btnCancelar.textContent = "Voltar e corrigir";
        btnConfirmar.textContent = "Confirmar cadastro";

        btnCancelar.hidden = false;
        modal.hidden = false;

        btnCancelar.onclick = () => {
            modal.hidden = true;
            resolve(false);
        };

        btnConfirmar.onclick = () => {
            modal.hidden = true;
            resolve(true);
        };
    });
};

const formulario = document.getElementById("cadastroEmpresaForm");

formulario.addEventListener("submit", async (event) => {
    event.preventDefault();

    const nomeEmpresa = document.getElementById("empresa").value.trim();

    if (!nomeEmpresa) {
        return alert("Informe o nome da empresa.");
    }

    const confirmou = await confirmarCadastroEmpresa(nomeEmpresa);

    if (!confirmou) return;

    try {
        const resposta = await fetch("/cadastro-empresa", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                empresa: nomeEmpresa
            })
        });

        const dados = await resposta.json();

        if (!resposta.ok || !dados.sucesso) {
            alert(`Não foi possível cadastrar a empresa: ${dados.mensagem}`);
            return;
        }

        window.location.href = "/admin";

    } catch (erro) {
        console.error("Erro no cadastro da empresa:", erro);
        alert("Não foi possível comunicar com o servidor.");
    }
});