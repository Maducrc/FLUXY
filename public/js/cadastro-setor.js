function confirmarCadastroSetor(dadosSetor) {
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
            `Empresa: ${dadosSetor.empresa}\n\n` +
            `Setor: ${dadosSetor.setor}`;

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

document.getElementById('formSetor').addEventListener('submit', async (e) => {
    e.preventDefault();

    const empresa_id = document.getElementById('selectEmpresa').value;
    const setor = document.getElementById('inputSetor').value.trim();

    const selectEmpresa = document.getElementById('selectEmpresa');

    if (!empresa_id) {
        return alert("Selecione uma empresa.");
    }

    if (!setor) {
        return alert("Informe o nome do setor.");
    }

    const dadosSetor = {
        empresa: selectEmpresa.selectedOptions[0].text,
        setor
    };

    const confirmou = await confirmarCadastroSetor(dadosSetor);

    if (!confirmou) return;

    try {
        const resp = await fetch('/cadastro-setor', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ empresa_id, setor })
        });

        const dados = await resp.json();

        if (!resp.ok || !dados.sucesso) {
            alert("Erro: " + dados.mensagem);
            return;
        }

        location.reload();

    } catch (e) {
        console.error(e);
        alert("Erro ao cadastrar setor.");
    }
});

async function abrirModalEditarSetor(botao) {
    const id = botao.dataset.id;

    try {
        const resp = await fetch(`/setores/${id}/detalhes`);
        const dados = await resp.json();

        if (!resp.ok || !dados.sucesso) {
            return alert(dados.mensagem || "Erro ao carregar setor.");
        }

        document.getElementById("editSetorId").value = dados.id;
        document.getElementById("editSetorNome").value = dados.setor;
        document.getElementById("editSetorEmpresa").value = dados.empresa_id;

        new bootstrap.Modal(document.getElementById("modalEditarSetor")).show();
    } catch (e) {
        console.error(e);
        alert("Erro ao carregar dados do setor.");
    }
};

async function salvarSetor() {
    const id = document.getElementById("editSetorId").value;
    const setor = document.getElementById("editSetorNome").value.trim();
    const empresa_id = document.getElementById("editSetorEmpresa").value;

    if (!setor) return alert("Informe o nome do setor.");

    try {
        const resp = await fetch(`/setores/${id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ setor, empresa_id })
        });
        const dados = await resp.json();

        if (dados.sucesso) {
            location.reload();
        } else {
            alert("Erro: " + dados.mensagem);
        }
    } catch (e) {
        console.error(e);
        alert("Erro ao salvar setor.");
    }
};

function confirmarExclusaoSetor(nome) {
    return new Promise((resolve) => {
        const modal = document.getElementById("modalFluxy");
        const titulo = document.getElementById("modalFluxyTitulo");
        const mensagem = document.getElementById("modalFluxyMensagem");
        const icone = document.getElementById("modalFluxyIcone");
        const btnCancelar = document.getElementById("modalFluxyCancelar");
        const btnConfirmar = document.getElementById("modalFluxyConfirmar");

        titulo.textContent = "Excluir setor?";
        mensagem.textContent =
            `Tem certeza que deseja excluir o setor "${nome}"?`;

        icone.innerHTML = '<i class="bi bi-exclamation-triangle"></i>';

        btnCancelar.textContent = "Cancelar";
        btnConfirmar.textContent = "Excluir setor";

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

async function excluirSetor(botao) {
    const id = botao.dataset.id;
    const nome = botao.dataset.nome;

    const confirmou = await confirmarExclusaoSetor(nome);

    if (!confirmou) return;

    try {
        const resp = await fetch(`/setores/${id}`, {
            method: "DELETE"
        });

        const dados = await resp.json();

        if (dados.sucesso) {
            location.reload();
        } else {
            console.log("Deu erro")
        }

    } catch (e) {
        console.error(e);
        alert("Erro ao excluir setor.");
    }
};