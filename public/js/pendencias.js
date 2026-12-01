document.addEventListener('DOMContentLoaded', () => {

    const form = document.getElementById('formPendencia');

    if (form) {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();

            const botao = form.querySelector('button[type="submit"]');
            const textoOriginal = botao.innerHTML;
            botao.disabled = true;
            botao.innerHTML = 'Cadastrando...';

            try {
                const bloqueadas = Array.from(form.querySelectorAll('input[name="bloqueadas"]:checked')).map(cb => Number(cb.value));
                const setores = Array.from(form.querySelectorAll('input[name="setores"]:checked')).map(cb => Number(cb.value));

                const dados = {
                    titulo: form.titulo.value.trim(),
                    descricao: form.descricao.value.trim(),
                    prazo: form.prazo.value,
                    impacto: Number(form.impacto.value),
                    bloqueadas: bloqueadas,
                    setores: setores,
                    projeto_id: document.getElementById('projeto_id').value
                };

                const resposta = await fetch('/pendencias', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(dados)
                });

                const resultado = await resposta.json();

                if (!resposta.ok || !resultado.sucesso) {
                    throw new Error(resultado.mensagem || 'Erro ao cadastrar pendência.');
                }

                window.location.reload();
            } catch (erro) {
                alert(erro.message);
                botao.disabled = false;
                botao.innerHTML = textoOriginal;
            }
        });
    }

    document.querySelectorAll('.btn-resolver').forEach((botao) => {
        botao.addEventListener('click', async () => {
            if (botao.disabled) return;

            const id = botao.dataset.id;
            if (!confirm('Marcar esta pendência como resolvida?')) return;

            botao.disabled = true;

            try {
                const resposta = await fetch(`/pendencias/${id}/resolver`, { method: 'PATCH' });
                const resultado = await resposta.json();

                if (!resposta.ok || !resultado.sucesso) {
                    if (resposta.status === 409 && resultado.bloqueadores && resultado.bloqueadores.length > 0) {
                        const lista = resultado.bloqueadores.map(t => `• ${t}`).join('\n');
                        alert(`⚠️ ${resultado.mensagem}\n\n${lista}`);
                    } else {
                        alert(resultado.mensagem || 'Erro ao resolver pendência.');
                    }
                    botao.disabled = false;
                    return;
                }

                window.location.reload();
            } catch (erro) {
                alert(erro.message);
                botao.disabled = false;
            }
        });
    });
});

async function abrirModalEditarPendencia(botao) {
    const id = botao.dataset.id;
    try {
        const resp = await fetch(`/pendencias/${id}/detalhes`);
        const dados = await resp.json();
        
        if (!dados.sucesso) return alert(dados.mensagem || "Erro ao carregar dados");

        document.getElementById("editPendId").value = dados.pendencia.id;
        document.getElementById("editPendTitulo").value = dados.pendencia.titulo;
        document.getElementById("editPendDescricao").value = dados.pendencia.descricao || "";
        document.getElementById("editPendPrazo").value = dados.pendencia.prazo ? String(dados.pendencia.prazo).slice(0, 10) : "";
        document.getElementById("editPendImpacto").value = dados.pendencia.impacto || 5;
        document.getElementById("editPendProjeto").value = dados.pendencia.projeto_id || "";

        new bootstrap.Modal(document.getElementById("modalEditarPendencia")).show();
    } catch (e) {
        console.error(e);
        alert("Erro ao carregar pendência.");
    }
};

async function salvarEdicaoPendencia() {
    const id = document.getElementById("editPendId").value;
    const titulo = document.getElementById("editPendTitulo").value.trim();
    const descricao = document.getElementById("editPendDescricao").value.trim();
    const prazo = document.getElementById("editPendPrazo").value;
    const impacto = Number(document.getElementById("editPendImpacto").value);
    const projeto_id = document.getElementById("editPendProjeto").value;

    if (!titulo || !prazo || !impacto) {
        return alert("O título, prazo e impacto são obrigatórios.");
    }

    try {
        const resp = await fetch(`/pendencias/${id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ titulo, descricao, prazo, impacto, projeto_id })
        });
        const dados = await resp.json();
        
        if (dados.sucesso) {
            location.reload();
        } else {
            alert(dados.mensagem || "Erro ao editar");
        }
    } catch (e) {
        console.error(e);
        alert("Erro ao salvar.");
    }
}

async function excluirPendencia(botao) {
    const id = botao.dataset.id; 

    if (!confirm("Tem certeza que deseja excluir esta pendência? Os bloqueios vinculados a ela também serão removidos.")) return;

    try {
        const resp = await fetch(`/pendencias/${id}`, { method: "DELETE" });
        const dados = await resp.json();
        
        if (dados.sucesso) {
            location.reload();
        } else {
            alert(dados.mensagem || "Erro ao excluir.");
        }
    } catch (e) {
        console.error(e);
        alert("Erro ao excluir pendência.");
    }
}