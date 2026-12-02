const formulario = document.getElementById("cadastroForm");
const campoEmpresa = document.getElementById("empresa");
const campoSetor = document.getElementById("setor");
const perfilSelecionado = document.getElementById("perfil");
const divEmpresa = document.getElementById("div-empresa");
const divSetor = document.getElementById("div-setor");

// Função centralizada para buscar e preencher os setores de uma empresa
async function carregarSetoresPorEmpresa(empresaId) {
    if (!campoSetor) return;

    campoSetor.innerHTML = "";

    if (!empresaId) {
        campoSetor.disabled = true;
        campoSetor.add(new Option("Selecione primeiro uma empresa", ""));
        return;
    }

    campoSetor.disabled = true;
    campoSetor.add(new Option("Carregando setores...", ""));

    try {
        const resposta = await fetch(`/empresas/${empresaId}/setores`);
        const dados = await resposta.json();
        campoSetor.innerHTML = "";

        if (!resposta.ok || !dados.sucesso) {
            campoSetor.add(new Option("Erro ao carregar setores", ""));
            return;
        }

        if (dados.setores.length === 0) {
            campoSetor.add(new Option("Esta empresa não possui setores", ""));
            return;
        }

        campoSetor.add(new Option("Selecione um setor", ""));
        dados.setores.forEach((setor) => {
            campoSetor.add(new Option(setor.setor, setor.id));
        });

        // Libera o campo de setor se o perfil for funcionário
        if (perfilSelecionado && perfilSelecionado.value === "funcionario") {
            campoSetor.disabled = false;
        }
    } catch (erro) {
        console.error("Erro ao buscar setores:", erro);
        campoSetor.innerHTML = "";
        campoSetor.add(new Option("Erro ao carregar setores", ""));
    }
}

// Dispara automaticamente ao carregar a página (ideal para o Admin da Empresa)
document.addEventListener("DOMContentLoaded", async () => {
    if (campoEmpresa && campoEmpresa.disabled && campoEmpresa.value) {
        await carregarSetoresPorEmpresa(campoEmpresa.value);
    }
});

// Controle de exibição ao trocar o perfil (usado pelo Admin Geral)
if (perfilSelecionado) {
    perfilSelecionado.addEventListener("change", () => {
        if (perfilSelecionado.value === "administrador") {
            divEmpresa.style.display = "none";
            divSetor.style.display = "none";
            campoEmpresa.disabled = true;
            campoSetor.disabled = true;
            campoEmpresa.value = "";
            campoSetor.value = "";
        } else if (perfilSelecionado.value === "admin_empresa") {
            divEmpresa.style.display = "block";
            divSetor.style.display = "none";
            campoEmpresa.disabled = false;
            campoSetor.disabled = true;
            campoSetor.value = "";
        } else {
            divEmpresa.style.display = "block";
            divSetor.style.display = "block";
            // Só libera o campo de empresa se não estiver travado para admin_empresa
            if (!document.getElementById("empresaHidden")) {
                campoEmpresa.disabled = false;
            }
            if (campoEmpresa.value) {
                campoSetor.disabled = false;
            }
        }
    });
}

// Dispara ao trocar manualmente a empresa (usado pelo Admin Geral)
if (campoEmpresa) {
    campoEmpresa.addEventListener("change", async () => {
        await carregarSetoresPorEmpresa(campoEmpresa.value);
    });
}

function confirmarCadastroUsuario(dadosUsuario) {
    return new Promise((resolve) => {
        const modal = document.getElementById("modalFluxy");
        const titulo = document.getElementById("modalFluxyTitulo");
        const mensagem = document.getElementById("modalFluxyMensagem");
        const icone = document.getElementById("modalFluxyIcone");
        const btnCancelar = document.getElementById("modalFluxyCancelar");
        const btnConfirmar = document.getElementById("modalFluxyConfirmar");

        const empresaTexto = dadosUsuario.empresa || "Não se aplica";
        const setorTexto = dadosUsuario.setor || "Não se aplica";

        titulo.textContent = "Confirmar cadastro?";

        mensagem.textContent =
            `Confira as informações antes de cadastrar:\n\n` +
            `Nome: ${dadosUsuario.nome}\n\n` +
            `Usuário: ${dadosUsuario.usuario}\n\n` +
            `Sigla: ${dadosUsuario.sigla}\n\n` +
            `Perfil: ${dadosUsuario.perfil}\n\n` +
            `Empresa: ${empresaTexto}\n\n` +
            `Setor: ${setorTexto}`;

        icone.innerHTML = '<i class="bi bi-person-check"></i>';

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
}

if (formulario) {
    formulario.addEventListener("submit", async (event) => {
        event.preventDefault();

        const nome = document.getElementById("nome").value.trim();
        const usuario = document.getElementById("usuario").value.trim();
        const senha = document.getElementById("senha").value;
        const empresaHidden = document.getElementById("empresaHidden");
        const empresa = empresaHidden ? empresaHidden.value : campoEmpresa.value;
        const setor = campoSetor.value;
        const sigla = document.getElementById("sigla").value.trim();
        const perfil = perfilSelecionado.value;

        if (!perfil) return alert("Selecione um perfil.");

        if (perfil === "funcionario" && (!empresa || !setor)) {
            return alert("Selecione uma empresa e um setor.");
        }

        if (perfil === "admin_empresa" && !empresa) {
            return alert("Selecione uma empresa.");
        }

        const dadosUsuario = {
            nome,
            usuario,
            sigla,
            perfil: perfilSelecionado.selectedOptions[0].text,
            empresa: perfil !== "administrador"
                ? campoEmpresa.selectedOptions[0].text
                : null,
            setor: perfil === "funcionario"
                ? campoSetor.selectedOptions[0].text
                : null
        };

        const confirmou = await confirmarCadastroUsuario(dadosUsuario);

        if (!confirmou) return;

        try {
            const resposta = await fetch("/cadastro", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    nome,
                    usuario,
                    senha,
                    sigla,
                    empresa,
                    setor,
                    perfil
                })
            });

            const dados = await resposta.json();

            if (!resposta.ok || !dados.sucesso) {
                alert(`Não foi possível cadastrar o usuário: ${dados.mensagem}`);
                return;
            }

            // Recarrega a própria página de cadastro para atualizar a tabela
            window.location.reload();

        } catch (erro) {
            console.error("Erro ao cadastrar usuário:", erro);
            alert("Não foi possível comunicar com o servidor.");
        }
    });
}

// --- EDIÇÃO E EXCLUSÃO DE USUÁRIOS ---

const editPerfil = document.getElementById("editUsuarioPerfil");
const editEmpresa = document.getElementById("editUsuarioEmpresa");
const editSetor = document.getElementById("editUsuarioSetor");
const editDivEmpresa = document.getElementById("editDivEmpresa");
const editDivSetor = document.getElementById("editDivSetor");

function atualizarVisibilidadeEdit() {
    if (!editPerfil) return;
    if (editPerfil.value === "administrador") {
        editDivEmpresa.style.display = "none";
        editDivSetor.style.display = "none";
        editEmpresa.disabled = true;
        editSetor.disabled = true;
    } else if (editPerfil.value === "admin_empresa") {
        editDivEmpresa.style.display = "block";
        editDivSetor.style.display = "none";
        editEmpresa.disabled = false;
        editSetor.disabled = true;
    } else {
        editDivEmpresa.style.display = "block";
        editDivSetor.style.display = "block";
        editEmpresa.disabled = false;
        editSetor.disabled = false;
    }
}

if (editPerfil) {
    editPerfil.addEventListener("change", atualizarVisibilidadeEdit);
}

if (editEmpresa) {
    editEmpresa.addEventListener("change", async () => {
        await carregarSetoresEdit(editEmpresa.value, null);
    });
}

async function carregarSetoresEdit(empresaId, setorSelecionadoId) {
    editSetor.innerHTML = '<option value="">Carregando...</option>';

    if (!empresaId) {
        editSetor.innerHTML = '<option value="">Selecione primeiro uma empresa</option>';
        return;
    }

    try {
        const resp = await fetch(`/empresas/${empresaId}/setores`);
        const dados = await resp.json();

        editSetor.innerHTML = '<option value="">Selecione um setor</option>';

        if (!resp.ok || !dados.sucesso) {
            editSetor.innerHTML = '<option value="">Erro ao carregar setores</option>';
            return;
        }

        dados.setores.forEach(s => {
            const opt = new Option(s.setor, s.id);
            if (setorSelecionadoId && Number(setorSelecionadoId) === s.id) {
                opt.selected = true;
            }
            editSetor.add(opt);
        });
    } catch (e) {
        console.error(e);
        editSetor.innerHTML = '<option value="">Erro ao carregar setores</option>';
    }
}

async function abrirModalEditarUsuario(botao) {
    const id = botao.dataset.id;

    try {
        const resp = await fetch(`/usuarios/${id}/detalhes`);
        const dados = await resp.json();

        if (!resp.ok || !dados.sucesso) {
            return alert(dados.mensagem || "Erro ao carregar usuário.");
        }

        const u = dados.usuario;

        document.getElementById("editUsuarioId").value = u.id;
        document.getElementById("editUsuarioNome").value = u.nome;
        document.getElementById("editUsuarioLogin").value = u.usuario;
        document.getElementById("editUsuarioSenha").value = "";
        document.getElementById("editUsuarioSigla").value = u.sigla;
        editPerfil.value = u.perfil;
        editEmpresa.value = u.empresa_id || "";

        atualizarVisibilidadeEdit();

        if (u.empresa_id) {
            await carregarSetoresEdit(u.empresa_id, u.setor_id);
        } else {
            editSetor.innerHTML = '<option value="">Selecione um setor</option>';
        }

        new bootstrap.Modal(document.getElementById("modalEditarUsuario")).show();
    } catch (e) {
        console.error(e);
        alert("Erro ao carregar dados do usuário.");
    }
}

async function salvarUsuario() {
    const id = document.getElementById("editUsuarioId").value;
    const nome = document.getElementById("editUsuarioNome").value.trim();
    const usuario = document.getElementById("editUsuarioLogin").value.trim();
    const senha = document.getElementById("editUsuarioSenha").value;
    const sigla = document.getElementById("editUsuarioSigla").value.trim();
    const perfil = editPerfil.value;
    const empresa = editEmpresa.value;
    const setor = editSetor.value;

    if (!nome || !usuario || !sigla || !perfil) return alert("Preencha todos os campos obrigatórios.");
    if (perfil === "admin_empresa" && !empresa) return alert("Selecione uma empresa.");
    if (perfil === "funcionario" && (!empresa || !setor)) return alert("Selecione uma empresa e um setor.");

    try {
        const resp = await fetch(`/usuarios/${id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ nome, usuario, senha, sigla, perfil, empresa, setor })
        });
        const dados = await resp.json();

        if (dados.sucesso) {
            location.reload();
        } else {
            alert("Erro: " + dados.mensagem);
        }
    } catch (e) {
        console.error(e);
        alert("Erro ao salvar usuário.");
    }
}

function confirmarExclusaoUsuario(nome) {
    return new Promise((resolve) => {
        const modal = document.getElementById("modalFluxy");
        const titulo = document.getElementById("modalFluxyTitulo");
        const mensagem = document.getElementById("modalFluxyMensagem");
        const icone = document.getElementById("modalFluxyIcone");
        const btnCancelar = document.getElementById("modalFluxyCancelar");
        const btnConfirmar = document.getElementById("modalFluxyConfirmar");

        titulo.textContent = "Excluir usuário?";
        mensagem.textContent =
            `Tem certeza que deseja excluir "${nome}"? ` +
            "Atenção: eventos, publicações e pendências vinculados a ele também serão removidos.";

        icone.innerHTML = '<i class="bi bi-exclamation-triangle"></i>';

        btnCancelar.textContent = "Cancelar";
        btnConfirmar.textContent = "Excluir usuário";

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
}

async function excluirUsuario(botao) {
    const id = botao.dataset.id;
    const nome = botao.dataset.nome;

    const confirmou = await confirmarExclusaoUsuario(nome);

    if (!confirmou) return;

    try {
        const resp = await fetch(`/usuarios/${id}`, {
            method: "DELETE"
        });

        const dados = await resp.json();

        if (dados.sucesso) {
            location.reload();
        } else {
            alert(dados.mensagem || "Erro ao excluir usuário.");
        }
    } catch (e) {
        console.error(e);
        alert("Erro ao excluir usuário.");
    }
}