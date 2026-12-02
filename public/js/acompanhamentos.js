
const pagina = document.getElementById("paginaAcompanhamentos");

const setoresGlobais = JSON.parse(pagina.dataset.setores || "[]");

const usuarioSetorId = pagina.dataset.setorUsuario
    ? Number(pagina.dataset.setorUsuario)
    : null;

const formProjeto = document.getElementById("formProjeto");
const btnCriarProjeto = document.getElementById("btnCriarProjeto");
const pesquisaProjeto = document.getElementById("pesquisaProjeto");
const filtroStatus = document.getElementById("filtroStatus");
const listaProjetos = document.getElementById("listaProjetos");


// ==========================================
// MODAL GLOBAL FLUXY
// ==========================================

function abrirModalFluxy(tipo, titulo, mensagem, confirmacao = false) {
    return new Promise((resolve) => {
        const overlay = document.getElementById("modalFluxy");

        const modal = overlay.querySelector(".modal-fluxy");
        const icone = document.getElementById("modalFluxyIcone");
        const tituloModal = document.getElementById("modalFluxyTitulo");
        const mensagemModal = document.getElementById("modalFluxyMensagem");
        const btnCancelar = document.getElementById("modalFluxyCancelar");
        const btnConfirmar = document.getElementById("modalFluxyConfirmar");

        const icones = {
            sucesso: "bi-check-circle",
            erro: "bi-x-circle",
            aviso: "bi-exclamation-triangle",
            confirmacao: "bi-question-circle"
        };

        modal.className = `modal-fluxy ${tipo}`;

        icone.innerHTML = `<i class="bi ${icones[tipo] || icones.aviso}"></i>`;

        tituloModal.textContent = titulo;
        mensagemModal.textContent = mensagem;

        btnCancelar.hidden = !confirmacao;
        btnConfirmar.textContent = confirmacao ? "Confirmar" : "Entendi";

        overlay.hidden = false;

        function finalizar(resultado) {
            overlay.hidden = true;

            btnConfirmar.onclick = null;
            btnCancelar.onclick = null;

            resolve(resultado);
        }

        btnConfirmar.onclick = () => finalizar(true);

        btnCancelar.onclick = () => finalizar(false);
    });
}


function mostrarMensagem(tipo, titulo, mensagem) {
    return abrirModalFluxy(tipo, titulo, mensagem);
}


function confirmarAcao(titulo, mensagem) {
    return abrirModalFluxy("confirmacao", titulo, mensagem, true);
}


// ==========================================
// CADASTRAR PROJETO
// ==========================================

formProjeto.addEventListener("submit", async (e) => {
    e.preventDefault();

    btnCriarProjeto.disabled = true;
    btnCriarProjeto.textContent = "Criando...";

    const formData = new FormData(formProjeto);

    try {
        const resposta = await fetch("/acompanhamentos", {
            method: "POST",
            body: formData
        });

        const dados = await resposta.json();

        if (!resposta.ok || !dados.sucesso) {
            throw new Error(dados.mensagem || "Erro ao criar projeto.");
        }

        await mostrarMensagem(
            "sucesso",
            "Projeto criado!",
            "O projeto foi cadastrado com sucesso."
        );

        location.reload();

    } catch (erro) {
        await mostrarMensagem(
            "erro",
            "Não foi possível criar o projeto",
            erro.message
        );

    } finally {
        btnCriarProjeto.disabled = false;
        btnCriarProjeto.textContent = "Criar Projeto";
    }
});


// ==========================================
// FILTRAR PROJETOS
// ==========================================

function filtrarProjetos() {
    const termo = pesquisaProjeto.value.toLowerCase();
    const statusFiltro = filtroStatus.value;

    const cards = listaProjetos.querySelectorAll(".card-projeto");

    cards.forEach(card => {
        const matchTitulo = card.dataset.titulo.includes(termo);

        const matchStatus =
            statusFiltro === "todos" ||
            card.dataset.status === statusFiltro;

        if (matchTitulo && matchStatus) {
            card.style.display = "block";
        } else {
            card.style.display = "none";
        }
    });
}

pesquisaProjeto.addEventListener("input", filtrarProjetos);
filtroStatus.addEventListener("change", filtrarProjetos);


// ==========================================
// ALTERAR STATUS DO PROJETO
// ==========================================

async function toggleStatus(botao) {
    const id = botao.dataset.id;
    const statusAtual = botao.dataset.status;

    const novoStatus =
        statusAtual === "pendente" ? "concluido" : "pendente";

    try {
        const resp = await fetch(`/acompanhamentos/${id}/concluir`, {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                status: novoStatus
            })
        });

        const dados = await resp.json();

        if (dados.sucesso) {
            location.reload();
        } else {
            await mostrarMensagem(
                "erro",
                "Não foi possível alterar o status",
                dados.mensagem
            );
        }

    } catch (e) {
        console.error(e);

        await mostrarMensagem(
            "erro",
            "Erro ao alterar status",
            "Não foi possível atualizar o status do projeto. Tente novamente."
        );
    }
}


// ==========================================
// EXCLUIR PROJETO
// ==========================================

async function excluirProjeto(botao) {
    const id = botao.dataset.id;

    const confirmado = await confirmarAcao(
        "Excluir projeto?",
        "Tem certeza que deseja excluir este projeto? Os arquivos anexados também serão apagados."
    );

    if (!confirmado) return;

    try {
        const resp = await fetch(`/acompanhamentos/${id}`, {
            method: "DELETE"
        });

        const dados = await resp.json();

        if (dados.sucesso) {
            await mostrarMensagem(
                "sucesso",
                "Projeto excluído!",
                "O projeto e seus arquivos foram excluídos com sucesso."
            );

            location.reload();

        } else {
            await mostrarMensagem(
                "erro",
                "Não foi possível excluir",
                dados.mensagem
            );
        }

    } catch (e) {
        console.error(e);

        await mostrarMensagem(
            "erro",
            "Erro ao excluir projeto",
            "Ocorreu um problema ao excluir o projeto. Tente novamente."
        );
    }
}


// ==========================================
// ABRIR MODAL DE EDIÇÃO
// ==========================================

async function abrirModalEditar(botao) {
    const id = botao.dataset.id;

    const arquivosParaExcluir = document.getElementById(
        "editArquivosParaExcluir"
    );

    arquivosParaExcluir.value = "[]";

    try {
        const resp = await fetch(`/acompanhamentos/${id}/detalhes`);

        const dados = await resp.json();

        if (!dados.sucesso) {
            await mostrarMensagem(
                "erro",
                "Erro ao carregar projeto",
                dados.mensagem
            );

            return;
        }

        document.getElementById("editProjetoId").value =
            dados.projeto.id;

        document.getElementById("editTitulo").value =
            dados.projeto.titulo;

        document.getElementById("editDescricao").value =
            dados.projeto.descricao || "";


        // SETORES

        const containerSetores = document.getElementById(
            "editSetoresContainer"
        );

        containerSetores.innerHTML = "";

        setoresGlobais.forEach(setor => {
            if (usuarioSetorId === null || setor.id !== usuarioSetorId) {

                const isChecked = dados.projeto.setores.includes(setor.id)
                    ? "checked"
                    : "";

                containerSetores.innerHTML += `
                    <div class="form-check text-white">
                        <input
                            class="form-check-input setor-edit"
                            type="checkbox"
                            value="${setor.id}"
                            id="editSetor_${setor.id}"
                            ${isChecked}
                        >

                        <label
                            class="form-check-label"
                            for="editSetor_${setor.id}"
                        >
                            ${setor.setor}
                        </label>
                    </div>
                `;
            }
        });


        // PENDÊNCIAS E EVENTOS VINCULADOS

        const areaVinculados = document.getElementById("areaVinculados");

        const listaPend = document.getElementById(
            "listaPendenciasProjeto"
        );

        const listaEvt = document.getElementById(
            "listaEventosProjeto"
        );

        listaPend.innerHTML = "";
        listaEvt.innerHTML = "";

        if (dados.projeto.pendencias && dados.projeto.pendencias.length > 0) {

            dados.projeto.pendencias.forEach(p => {
                listaPend.innerHTML += `<li>- ${p.titulo}</li>`;
            });

        } else {
            listaPend.innerHTML = `
                <li class="text-muted">Nenhuma pendência.</li>
            `;
        }


        if (dados.projeto.eventos && dados.projeto.eventos.length > 0) {

            dados.projeto.eventos.forEach(e => {
                listaEvt.innerHTML += `<li>- ${e.titulo}</li>`;
            });

        } else {
            listaEvt.innerHTML = `
                <li class="text-muted">Nenhum evento.</li>
            `;
        }

        areaVinculados.style.display = "flex";


        // ARQUIVOS ANEXADOS

        const listaArquivos = document.getElementById("editArquivosList");

        listaArquivos.innerHTML = "";

        if (dados.projeto.arquivos.length === 0) {

            listaArquivos.innerHTML = `
                <li class="text-muted small">
                    Nenhum arquivo anexado.
                </li>
            `;

        } else {

            dados.projeto.arquivos.forEach(arq => {

                listaArquivos.innerHTML += `
                    <li
                        id="li_arq_${arq.id}"
                        class="d-flex justify-content-between align-items-center bg-dark p-2 rounded"
                    >
                        <span class="text-white small">
                            <i class="bi bi-paperclip"></i>
                            ${arq.nome_original}
                        </span>

                        <button
                            type="button"
                            class="btn btn-sm btn-outline-danger"
                            onclick="marcarExclusaoArquivo(${arq.id})"
                        >
                            <i class="bi bi-trash"></i>
                        </button>
                    </li>
                `;
            });
        }


        // EXIBIR MODAL DE EDIÇÃO

        new bootstrap.Modal(
            document.getElementById("modalEditarProjeto")
        ).show();

    } catch (e) {
        console.error(e);

        await mostrarMensagem(
            "erro",
            "Erro ao carregar dados",
            "Não foi possível carregar as informações do projeto."
        );
    }
}


// ==========================================
// MARCAR ARQUIVOS PARA EXCLUSÃO
// ==========================================

function marcarExclusaoArquivo(idArquivo) {
    document.getElementById(`li_arq_${idArquivo}`).style.display = "none";

    const inputExcluir = document.getElementById(
        "editArquivosParaExcluir"
    );

    let lista = JSON.parse(inputExcluir.value);

    lista.push(idArquivo);

    inputExcluir.value = JSON.stringify(lista);
}


// ==========================================
// SALVAR EDIÇÃO DO PROJETO
// ==========================================

async function salvarEdicao() {
    const id = document.getElementById("editProjetoId").value;

    const titulo = document.getElementById("editTitulo").value.trim();

    const descricao = document.getElementById("editDescricao").value.trim();

    const arquivosParaExcluir = document.getElementById(
        "editArquivosParaExcluir"
    ).value;

    const novosArquivos = document.getElementById(
        "editArquivosProjeto"
    ).files;

    const setoresSelecionados = Array.from(
        document.querySelectorAll(".setor-edit:checked")
    ).map(cb => cb.value);


    // VALIDAR TÍTULO

    if (!titulo) {
        await mostrarMensagem(
            "aviso",
            "Campo obrigatório",
            "O título do projeto não pode ficar vazio."
        );

        return;
    }


    // MONTAR FORMULÁRIO

    const formData = new FormData();

    formData.append("titulo", titulo);
    formData.append("descricao", descricao);
    formData.append("arquivosParaExcluir", arquivosParaExcluir);

    setoresSelecionados.forEach(setor => {
        formData.append("setores", setor);
    });

    for (let i = 0; i < novosArquivos.length; i++) {
        formData.append("arquivos", novosArquivos[i]);
    }


    // ENVIAR ALTERAÇÕES

    try {
        const resp = await fetch(`/acompanhamentos/${id}`, {
            method: "PUT",
            body: formData
        });

        const dados = await resp.json();

        if (dados.sucesso) {

            await mostrarMensagem(
                "sucesso",
                "Alterações salvas!",
                "O projeto foi atualizado com sucesso."
            );

            location.reload();

        } else {

            await mostrarMensagem(
                "erro",
                "Não foi possível salvar",
                dados.mensagem
            );
        }

    } catch (e) {
        console.error(e);

        await mostrarMensagem(
            "erro",
            "Erro ao salvar alterações",
            "Ocorreu um problema ao atualizar o projeto. Tente novamente."
        );
    }
}
