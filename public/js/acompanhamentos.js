const pagina = document.getElementById("paginaAcompanhamentos");
const setoresGlobais = JSON.parse(pagina.dataset.setores || "[]");
const usuarioSetorId = pagina.dataset.setorUsuario ? 
Number(pagina.dataset.setorUsuario) : null;

const formProjeto = document.getElementById("formProjeto");
const btnCriarProjeto = document.getElementById("btnCriarProjeto");
const pesquisaProjeto = document.getElementById("pesquisaProjeto");
const filtroStatus = document.getElementById("filtroStatus");
const listaProjetos = document.getElementById("listaProjetos");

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
        
        alert("Projeto criado com sucesso!");
        location.reload();
    } catch (erro) {
        alert(erro.message);
    } finally {
        btnCriarProjeto.disabled = false;
        btnCriarProjeto.textContent = "Criar Projeto";
    }
});

function filtrarProjetos() {
    const termo = pesquisaProjeto.value.toLowerCase();
    const statusFiltro = filtroStatus.value;
    const cards = listaProjetos.querySelectorAll(".card-projeto");

    cards.forEach(card => {
        const matchTitulo = card.dataset.titulo.includes(termo);
        const matchStatus = statusFiltro === "todos" || card.dataset.status === statusFiltro;

        if (matchTitulo && matchStatus) {
            card.style.display = "block";
        } else {
            card.style.display = "none";
        }
    });
};

pesquisaProjeto.addEventListener("input", filtrarProjetos);
filtroStatus.addEventListener("change", filtrarProjetos);

async function toggleStatus(botao) {
    const id = botao.dataset.id;
    const statusAtual = botao.dataset.status;
    const novoStatus = statusAtual === "pendente" ? "concluido" : "pendente";
    
    try {
        const resp = await fetch(`/acompanhamentos/${id}/concluir`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: novoStatus })
        });
        const dados = await resp.json();

        if (dados.sucesso) {
            location.reload(); 
        } else {
            alert(dados.mensagem);
        }
    } catch (e) {
        console.error(e); 
        alert("Erro ao alterar status.");
    }
};

async function excluirProjeto(botao) {
    const id = botao.dataset.id;
    
    if (!confirm("Tem certeza que deseja excluir este projeto? Os arquivos anexados também serão apagados.")) return;

    try {
        const resp = await fetch(`/acompanhamentos/${id}`, { method: "DELETE" });
        const dados = await resp.json();

        if (dados.sucesso) {
            location.reload();
        } else {
            alert(dados.mensagem);
        }
    } catch (e) {
        console.error(e); 
        alert("Erro ao excluir.");
    }
};

async function abrirModalEditar(botao) {
    const id = botao.dataset.id;
    const arquivosParaExcluir = document.getElementById("editArquivosParaExcluir");
    arquivosParaExcluir.value = "[]";
    
    try {
        const resp = await fetch(`/acompanhamentos/${id}/detalhes`);
        const dados = await resp.json();

        if (!dados.sucesso) return alert(dados.mensagem);

        document.getElementById("editProjetoId").value = dados.projeto.id;
        document.getElementById("editTitulo").value = dados.projeto.titulo;
        document.getElementById("editDescricao").value = dados.projeto.descricao || "";

        const containerSetores = document.getElementById("editSetoresContainer");
        containerSetores.innerHTML = "";
        
        setoresGlobais.forEach(setor => {
            if (usuarioSetorId === null || setor.id !== usuarioSetorId) { 
                const isChecked = dados.projeto.setores.includes(setor.id) ? "checked" : "";
                containerSetores.innerHTML += `
                    <div class="form-check text-white">
                        <input class="form-check-input setor-edit" type="checkbox" value="${setor.id}" id="editSetor_${setor.id}" ${isChecked}>
                        <label class="form-check-label" for="editSetor_${setor.id}">${setor.setor}</label>
                    </div>
                `;
            }
        });

        const areaVinculados = document.getElementById("areaVinculados");
        const listaPend = document.getElementById("listaPendenciasProjeto");
        const listaEvt = document.getElementById("listaEventosProjeto");

        listaPend.innerHTML = "";
        listaEvt.innerHTML = "";

        if (dados.projeto.pendencias && dados.projeto.pendencias.length > 0) {
            dados.projeto.pendencias.forEach(p => {
                listaPend.innerHTML += `<li>- ${p.titulo}</li>`;
            });
        } else {
            listaPend.innerHTML = `<li class="text-muted">Nenhuma pendência.</li>`;
        }

        if (dados.projeto.eventos && dados.projeto.eventos.length > 0) {
            dados.projeto.eventos.forEach(e => {
                const dataFormatada = new Date(e.data_inicio).toLocaleDateString('pt-BR');
                listaEvt.innerHTML += `<li>- ${e.titulo}</li>`;
            });
        } else {
            listaEvt.innerHTML = `<li class="text-muted">Nenhum evento.</li>`;
        }

        areaVinculados.style.display = "flex";

        const listaArquivos = document.getElementById("editArquivosList");
        listaArquivos.innerHTML = "";
        
        if (dados.projeto.arquivos.length === 0) {
            listaArquivos.innerHTML = `<li class="text-muted small">Nenhum arquivo anexado.</li>`;
        } else {
            dados.projeto.arquivos.forEach(arq => {
                listaArquivos.innerHTML += `
                    <li id="li_arq_${arq.id}" class="d-flex justify-content-between align-items-center bg-dark p-2 rounded">
                        <span class="text-white small"><i class="bi bi-paperclip"></i> ${arq.nome_original}</span>
                        <button type="button" class="btn btn-sm btn-outline-danger" onclick="marcarExclusaoArquivo(${arq.id})">
                            <i class="bi bi-trash"></i>
                        </button>
                    </li>
                `;
            });
        }

        new bootstrap.Modal(document.getElementById("modalEditarProjeto")).show();
    } catch (e) {
        console.error(e); 
        alert("Erro ao carregar dados.");
    }
};

function marcarExclusaoArquivo(idArquivo) {
    document.getElementById(`li_arq_${idArquivo}`).style.display = "none";
    const inputExcluir = document.getElementById("editArquivosParaExcluir");
    let lista = JSON.parse(inputExcluir.value);
    lista.push(idArquivo);
    inputExcluir.value = JSON.stringify(lista);
};

async function salvarEdicao() {
    const id = document.getElementById("editProjetoId").value;
    const titulo = document.getElementById("editTitulo").value.trim();
    const descricao = document.getElementById("editDescricao").value.trim();
    const arquivosParaExcluir = document.getElementById("editArquivosParaExcluir").value;
    const novosArquivos = document.getElementById("editArquivosProjeto").files;
    
    const setoresSelecionados = Array.from(document.querySelectorAll(".setor-edit:checked")).map(cb => cb.value);

    if (!titulo) return alert("O título não pode ficar vazio.");

    const formData = new FormData();
    formData.append("titulo", titulo);
    formData.append("descricao", descricao);
    formData.append("arquivosParaExcluir", arquivosParaExcluir);
    
    setoresSelecionados.forEach(setor => formData.append("setores", setor));
    
    for (let i = 0; i < novosArquivos.length; i++) {
        formData.append("arquivos", novosArquivos[i]);
    }

    try {
        const resp = await fetch(`/acompanhamentos/${id}`, {
            method: "PUT",
            body: formData 
        });
        const dados = await resp.json();
        
        if (dados.sucesso) {
            location.reload();
        } else {
            alert(dados.mensagem);
        }
    } catch (e) {
        console.error(e); 
        alert("Erro ao salvar.");
    }
};