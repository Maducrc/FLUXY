document.addEventListener('DOMContentLoaded', function() {
    const userIdLogado = Number(document.getElementById('userIdLogado').value);
    const perfilLogado = document.getElementById('perfilLogado').value;
    const calendario = document.getElementById('calendario');
    const modalNovo = new bootstrap.Modal(document.getElementById('novoEvento'));
    const modalVisualizar = new bootstrap.Modal(document.getElementById('modalVisualizarEvento'));

    let eventoEditandoId = null;

    function confirmarAcaoCalendario(tituloTexto, mensagemTexto, iconeHtml, textoConfirmar) {
        return new Promise((resolve) => {
            const modal = document.getElementById("modalFluxy");
            const titulo = document.getElementById("modalFluxyTitulo");
            const mensagem = document.getElementById("modalFluxyMensagem");
            const icone = document.getElementById("modalFluxyIcone");
            const btnCancelar = document.getElementById("modalFluxyCancelar");
            const btnConfirmar = document.getElementById("modalFluxyConfirmar");

            titulo.textContent = tituloTexto;
            mensagem.textContent = mensagemTexto;
            icone.innerHTML = iconeHtml;

            btnCancelar.textContent = "Voltar";
            btnConfirmar.textContent = textoConfirmar;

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

    const calendarioVizu = new FullCalendar.Calendar(calendario, {
        initialView: 'dayGridMonth', 
        locale: 'pt-br',             
        headerToolbar: {
            left: 'prev,next today',
            center: 'title',
            right: 'dayGridMonth,timeGridWeek,timeGridDay'
        },
        buttonText: {
            today: 'Hoje',
            month: 'Mês',
            week: 'Semana',
            day: 'Dia'
        },
        
        events: {
            url: '/eventos',
            success: function(eventos) {
                eventos.forEach(evento => {
                    if (evento.extendedProps.concluido) {
                        evento.backgroundColor = '#16A34A';
                        evento.borderColor = '#15803D';
                        evento.textColor = '#FFFFFF';
                    } else {
                        evento.backgroundColor = '#00CED1';
                        evento.borderColor = '#00B8B8';
                        evento.textColor = '#0F172A';
                    }
                });

                return eventos;
            }
        },

        dateClick: function(info) {
            eventoEditandoId = null;

            document.getElementById('formEvento').reset();
            document.querySelectorAll('.setor-checkbox').forEach(cb => cb.checked = false);
            document.getElementById('eventoProjeto').value = ""; // Limpa o select de projeto
            document.querySelector('#novoEvento .modal-title').innerText = "Novo Evento"; 

            const dataInicioFormatada = info.dateStr + 'T09:00'; 
            const dataFimFormatada = info.dateStr + 'T10:00'; 

            document.getElementById('eventoDataInicio').value = dataInicioFormatada;
            document.getElementById('eventoDataFim').value = dataFimFormatada;

            document.getElementById('eventoTitulo').value = '';
            document.getElementById('eventoDescricao').value = '';
            
            modalNovo.show();
        },

        eventClick: function(info) {
            const evento = info.event;
            const projetoVinculado = info.event.extendedProps.projeto_titulo;

            const vizProjetoContainer = document.getElementById("vizProjetoContainer");
            const vizProjeto = document.getElementById("vizProjeto");
            document.getElementById('vizSetores').innerText = evento.extendedProps.setores_nomes || 'Todos os setores';

            const isCriador = evento.extendedProps.usuario_id === userIdLogado;
            const isAdmin = perfilLogado === 'admin_empresa';
            const podeGerenciar = isCriador || isAdmin;

            document.getElementById('btnEditarEvento').style.display = podeGerenciar ? 'inline-block' : 'none';
            document.getElementById('btnExcluirEvento').style.display = podeGerenciar ? 'inline-block' : 'none';

            if (projetoVinculado) {
                vizProjetoContainer.style.display = "block";
                vizProjeto.textContent = projetoVinculado;
            } else {
                vizProjetoContainer.style.display = "none";
            }

            document.getElementById('vizTitulo').innerText = evento.title;
            document.getElementById('vizInicio').innerText = evento.start.toLocaleString('pt-BR');
            document.getElementById('vizFim').innerText = evento.end
                ? evento.end.toLocaleString('pt-BR')
                : 'Não definido';

            document.getElementById('vizDescricao').innerText = evento.extendedProps.descricao || 'Sem descrição.';

            const status = document.getElementById('vizStatus');
            const btnConcluir = document.getElementById('btnConcluirEvento');

            function atualizarStatus(concluido) {
                status.innerText = concluido ? 'Concluído' : 'Pendente';
                status.className = concluido ? 'badge text-bg-success' : 'badge text-bg-warning';
                btnConcluir.innerHTML = concluido
                    ? '<i class="bi bi-arrow-counterclockwise"></i> Desmarcar conclusão'
                    : '<i class="bi bi-check-circle"></i> Marcar como concluído';
            }

            atualizarStatus(evento.extendedProps.concluido);

            btnConcluir.onclick = async () => {
                const novoStatus = !evento.extendedProps.concluido;
                try {
                    const resposta = await fetch(`/eventos/${evento.id}/concluir`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ concluido: novoStatus })
                    });

                    const dados = await resposta.json();
                    if (!resposta.ok || !dados.sucesso) {
                        alert(dados.mensagem || 'Não foi possível atualizar o status.');
                        return;
                    }

                    evento.setExtendedProp('concluido', novoStatus);
                    atualizarStatus(novoStatus);
                    calendarioVizu.refetchEvents();
                } catch (erro) {
                    console.error('Erro ao atualizar conclusão:', erro);
                    alert('Erro ao conectar com o servidor.');
                }
            };

            document.getElementById('btnExcluirEvento').onclick = async () => {
                const confirmou = await confirmarAcaoCalendario(
                    "Excluir evento?",
                    `Tem certeza que deseja excluir o evento "${evento.title}"?\n\nEssa ação não poderá ser desfeita.`,
                    '<i class="bi bi-exclamation-triangle"></i>',
                    "Excluir evento"
                );

                if (!confirmou) return;

                try {
                    const resp = await fetch(`/eventos/${evento.id}`, { method: 'DELETE' });
                    const dados = await resp.json();

                    if (!resp.ok || !dados.sucesso) {
                        alert(dados.mensagem || "Não foi possível excluir o evento.");
                        return;
                    }

                    modalVisualizar.hide();
                    calendarioVizu.refetchEvents();
                } catch (erro) {
                    console.error("Erro ao excluir evento:", erro);
                    alert("Erro ao excluir evento.");
                }
            };

            document.getElementById('btnEditarEvento').onclick = () => {
                eventoEditandoId = evento.id;

                document.querySelector('#novoEvento .modal-title').innerText = 'Editar Evento';

                document.getElementById('eventoTitulo').value = evento.title;
                document.getElementById('eventoDataInicio').value = evento.start.toISOString().slice(0, 16);
                document.getElementById('eventoDataFim').value = evento.end ? evento.end.toISOString().slice(0, 16) : '';
                document.getElementById('eventoDescricao').value = evento.extendedProps.descricao || '';

                document.getElementById('eventoProjeto').value = evento.extendedProps.projeto_id || "";

                document.querySelectorAll('.setor-checkbox').forEach(caixa => {
                    caixa.checked = evento.extendedProps.setores && evento.extendedProps.setores.includes(caixa.value);
                });

                modalVisualizar.hide();
                modalNovo.show();
            };

            modalVisualizar.show();
        }
    });

    calendarioVizu.render();

    document.getElementById('fecharModal').addEventListener('click', function() {
        modalNovo.hide();
    });

    const botaoLimpar = document.getElementById('botaoLimpar');
    botaoLimpar.addEventListener("click", function() {
        document.getElementById('formEvento').reset();
        document.querySelectorAll('.setor-checkbox').forEach(function(checkbox) {
            checkbox.checked = false;
        });
        document.getElementById('eventoProjeto').value = "";
    });

    document.getElementById('botaoSalvarEvento').addEventListener('click', async () => {
        const titulo = document.getElementById('eventoTitulo').value.trim();
        const data_inicio = document.getElementById('eventoDataInicio').value;
        const data_fim = document.getElementById('eventoDataFim').value;
        const descricao = document.getElementById('eventoDescricao').value;

        const projeto_id = document.getElementById('eventoProjeto').value;

        const checkboxesMarcados = document.querySelectorAll('.setor-checkbox:checked');
        const setoresSelecionados = Array.from(checkboxesMarcados).map(checkbox => checkbox.value);

        if (!titulo || !data_inicio || !data_fim) {
            alert("Preencha o título e as datas.");
            return;
        }

        const editando = eventoEditandoId !== null;

        if (editando) {
            const setoresTexto = Array.from(checkboxesMarcados)
                .map(checkbox => {
                    const label = document.querySelector(`label[for="${checkbox.id}"]`);
                    return label ? label.textContent.trim() : checkbox.value;
                })
                .join(", ");

            const projetoTexto = document.getElementById('eventoProjeto').selectedOptions[0]?.text || "Nenhum";

            const mensagemEdicao =
                `Confira as alterações antes de salvar:\n\n` +
                `Título: ${titulo}\n\n` +
                `Início: ${data_inicio.replace("T", " ")}\n\n` +
                `Fim: ${data_fim.replace("T", " ")}\n\n` +
                `Descrição: ${descricao || "Sem descrição"}\n\n` +
                `Setores: ${setoresTexto || "Nenhum setor selecionado"}\n\n` +
                `Projeto: ${projetoTexto}`;

            const confirmou = await confirmarAcaoCalendario(
                "Confirmar edição?",
                mensagemEdicao,
                '<i class="bi bi-calendar-check"></i>',
                "Salvar alterações"
            );

            if (!confirmou) return;
        }

        const url = editando ? `/eventos/${eventoEditandoId}` : '/eventos';
        const metodo = editando ? 'PUT' : 'POST';

        try {
            const resposta = await fetch(url, {
                method: metodo,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    titulo,
                    data_inicio,
                    data_fim,
                    descricao,
                    setores: setoresSelecionados,
                    projeto_id: projeto_id
                })
            });

            const dados = await resposta.json();

            if (!resposta.ok || !dados.sucesso) {
                alert(dados.mensagem || "Não foi possível salvar o evento.");
                return;
            }

            modalNovo.hide();
            calendarioVizu.refetchEvents();

            eventoEditandoId = null;

            document.getElementById('formEvento').reset();
            document.querySelectorAll('.setor-checkbox').forEach(caixa => caixa.checked = false);
            document.getElementById('eventoProjeto').value = "";

        } catch (erro) {
            console.error("Erro ao salvar evento:", erro);
            alert("Erro ao conectar com o servidor.");
        }
    });
});