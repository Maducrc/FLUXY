document.getElementById('formSetor').addEventListener('submit', async (e) => {
    e.preventDefault();
    const empresa_id = document.getElementById('selectEmpresa').value;
    const setor = document.getElementById('inputSetor').value;

    const resp = await fetch('/cadastro-setor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ empresa_id, setor })
    });
    const dados = await resp.json();

    if (dados.sucesso) {
        alert(dados.mensagem);
        location.reload();
    } else {
        alert("Erro: " + dados.mensagem);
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
}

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
            alert(dados.mensagem);
            location.reload();
        } else {
            alert("Erro: " + dados.mensagem);
        }
    } catch (e) {
        console.error(e);
        alert("Erro ao salvar setor.");
    }
}

async function excluirSetor(botao) {
    const id = botao.dataset.id;
    const nome = botao.dataset.nome;

    if (!confirm(`Tem certeza que deseja excluir o setor "${nome}"?`)) return;

    try {
        const resp = await fetch(`/setores/${id}`, { method: "DELETE" });
        const dados = await resp.json();

        if (dados.sucesso) {
            alert(dados.mensagem);
            location.reload();
        } else {
            alert("Erro: " + dados.mensagem);
        }
    } catch (e) {
        console.error(e);
        alert("Erro ao excluir setor.");
    }
}