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

function abrirModalFluxy(tipo, titulo, mensagem, confirmacao = false) {
    return new Promise((resolve) => {
        const modal = document.getElementById("modalFluxy");

        const icone = document.getElementById("modalFluxyIcone");
        const tituloElemento = document.getElementById("modalFluxyTitulo");
        const mensagemElemento = document.getElementById("modalFluxyMensagem");

        const btnCancelar = document.getElementById("modalFluxyCancelar");
        const btnConfirmar = document.getElementById("modalFluxyConfirmar");

        if (!modal) {
            console.error("Modal Fluxy não encontrado no HTML.");
            resolve(false);
            return;
        }

        tituloElemento.textContent = titulo;
        mensagemElemento.textContent = mensagem;

        const icones = {
            sucesso: "bi-check-circle",
            erro: "bi-x-circle",
            aviso: "bi-exclamation-circle"
        };

        icone.innerHTML = `<i class="bi ${icones[tipo] || icones.aviso}"></i>`;

        btnCancelar.hidden = !confirmacao;
        btnConfirmar.textContent = confirmacao ? "Excluir" : "Ok";

        modal.hidden = false;

        function fechar(resultado) {
            modal.hidden = true;

            btnConfirmar.removeEventListener("click", confirmar);
            btnCancelar.removeEventListener("click", cancelar);

            resolve(resultado);
        }

        function confirmar() {
            fechar(true);
        }

        function cancelar() {
            fechar(false);
        }

        btnConfirmar.addEventListener("click", confirmar);
        btnCancelar.addEventListener("click", cancelar);
    });
}

function confirmarAcao(titulo, mensagem) {
    return abrirModalFluxy("aviso", titulo, mensagem, true);
}

function mostrarMensagem(tipo, titulo, mensagem) {
    return abrirModalFluxy(tipo, titulo, mensagem, false);
}

async function excluirPendencia(botao) {
    const id = botao.dataset.id;

    const confirmar = await confirmarAcao(
        "Excluir pendência?",
        "Tem certeza que deseja excluir esta pendência? Os bloqueios vinculados a ela também serão removidos."
    );

    if (!confirmar) return;

    try {
        const resp = await fetch(`/pendencias/${id}`, {
            method: "DELETE"
        });

        const dados = await resp.json();

        if (dados.sucesso) {
            location.reload();
        } else {
            mostrarMensagem(
                "erro",
                "Não foi possível excluir",
                dados.mensagem || "Erro ao excluir pendência."
            );
        }

    } catch (e) {
        console.error(e);

        mostrarMensagem(
            "erro",
            "Erro na operação",
            "Não foi possível excluir a pendência."
        );
    }
}
