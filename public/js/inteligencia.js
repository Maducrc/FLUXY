const formIncidente = document.getElementById("formIncidente");

if (formIncidente) {

    const mensagem = document.getElementById("mensagemIncidente");
    const botaoPrincipal = formIncidente.querySelector("button");

    // Cria uma mensagem na conversa
    function adicionarMensagem(conversa, tipo, texto) {

        const mensagemElemento = document.createElement("div");

        mensagemElemento.className = tipo === "ia"
            ? "alert alert-info mb-3"
            : "alert alert-light border mb-3";

        const identificacao = document.createElement("strong");

        identificacao.textContent = tipo === "ia"
            ? "Fluxy Intelligence"
            : "Você";

        const conteudo = document.createElement("p");

        conteudo.className = "mb-0 mt-2";
        conteudo.textContent = texto;

        mensagemElemento.appendChild(identificacao);
        mensagemElemento.appendChild(conteudo);

        conversa.appendChild(mensagemElemento);
    }


    function renderizarRelatorio(relatorio, historico) {

        const linhas = relatorio.split(/\r?\n/);

        const secoes = [];
        let secaoAtual = null;

        linhas.forEach(linha => {

            const texto = linha.trim();

            if (!texto) return;

            const titulo = texto.match(
                /^#{1,6}\s*#?\s*(\d+)\.\s*(.+)$/
            );

            if (titulo) {

                secaoAtual = {
                    numero: Number(titulo[1]),
                    titulo: titulo[2].trim(),
                    conteudo: []
                };

                secoes.push(secaoAtual);

            } else if (secaoAtual) {

                secaoAtual.conteudo.push(texto);

            }

        });

        const painel = document.createElement("section");
        painel.className = "relatorio-painel mt-4";

        
        const cabecalho = document.createElement("div");
        cabecalho.className = "relatorio-cabecalho";

        const subtitulo = document.createElement("span");
        subtitulo.className = "relatorio-etiqueta";
        subtitulo.textContent = "FLUXY INTELLIGENCE · METODOLOGIA 6M";

        const tituloPrincipal = document.createElement("h3");
        tituloPrincipal.textContent = "Relatório de investigação";

        // Botão para baixar o PDF
        const botaoPDF = document.createElement("button");

        botaoPDF.type = "button";
        botaoPDF.className = "btn-baixar-pdf";
        botaoPDF.setAttribute("data-html2canvas-ignore", "true");

        botaoPDF.innerHTML =
            '<i class="bi bi-file-earmark-pdf"></i> Baixar relatório PDF';

        botaoPDF.addEventListener("click", async () => {

            if (typeof html2pdf === "undefined") {
                alert("Não foi possível carregar a biblioteca de PDF.");
                return;
            }

            botaoPDF.disabled = true;
            botaoPDF.innerHTML =
                '<i class="bi bi-hourglass-split"></i> Gerando PDF...';

            const opcoesPDF = {
                margin: [12, 12, 12, 12],

                filename: "relatorio-ishikawa.pdf",

                image: {
                    type: "jpeg",
                    quality: 0.98
                },

                html2canvas: {
                    scale: 2,
                    useCORS: true,
                    backgroundColor: "#F8FAFC",
                    logging: false,
                    scrollX: 0,
                    scrollY: 0
                },

                jsPDF: {
                    unit: "mm",
                    format: "a4",
                    orientation: "portrait"
                },

                pagebreak: {
                    mode: ["legacy"]
                }
            };

            try {

                await html2pdf()
                    .set(opcoesPDF)
                    .from(painel)
                    .save();

            } catch (erro) {

                console.error("Erro ao gerar PDF:", erro);

                alert("Não foi possível gerar o relatório em PDF.");

            } finally {

                botaoPDF.disabled = false;

                botaoPDF.innerHTML =
                    '<i class="bi bi-file-earmark-pdf"></i> Baixar relatório PDF';

            }

        });

        cabecalho.appendChild(subtitulo);
        cabecalho.appendChild(tituloPrincipal);
        cabecalho.appendChild(botaoPDF);

        painel.appendChild(cabecalho);

        function criarCard(secao, destaque = false) {

            const coluna = document.createElement("div");

            coluna.className = destaque
                ? "col-12"
                : "col-12 col-md-6 col-xl-4";

            const card = document.createElement("article");
            card.className = destaque
                ? "relatorio-card relatorio-destaque"
                : "relatorio-card";

            const titulo = document.createElement("h5");
            titulo.className = "relatorio-card-titulo";
            titulo.textContent = secao.titulo;

            const conteudo = document.createElement("div");
            conteudo.className = "relatorio-card-conteudo";

            secao.conteudo.forEach(linha => {

                const texto = linha.replace(/^[*•-]\s*/, "");

                const paragrafo = document.createElement("p");
                paragrafo.className = "relatorio-paragrafo";

                const partes = texto.split(/(\*\*.*?\*\*)/g);

                partes.forEach(parte => {

                    if (parte.startsWith("**") && parte.endsWith("**")) {

                        const destaqueTexto = document.createElement("strong");

                        destaqueTexto.textContent = parte.slice(2, -2);

                        paragrafo.appendChild(destaqueTexto);

                    } else {

                        paragrafo.appendChild(
                            document.createTextNode(parte)
                        );

                    }

                });

                conteudo.appendChild(paragrafo);

            });

            card.appendChild(titulo);
            card.appendChild(conteudo);
            coluna.appendChild(card);

            return coluna;
        }

        const identificacao = secoes.find(s => s.numero === 1);

        if (identificacao) {

            const resumo = document.createElement("div");
            resumo.className = "relatorio-identificacao";

            resumo.appendChild(
                criarCard(identificacao, true)
            );

            painel.appendChild(resumo);

        }

        const tituloMetodologia = document.createElement("h4");
        tituloMetodologia.className = "relatorio-secao-titulo";
        tituloMetodologia.textContent = "Análise das possíveis causas";

        painel.appendChild(tituloMetodologia);

        const grade = document.createElement("div");
        grade.className = "row g-3";

        secoes
            .filter(s => s.numero >= 2 && s.numero <= 7)
            .forEach(secao => {
                grade.appendChild(criarCard(secao));
            });

        painel.appendChild(grade);

        const complementares = secoes.filter(
            s => s.numero >= 8
        );

        const gradeComplementar = document.createElement("div");
        gradeComplementar.className = "row g-3 mt-2";

        complementares.forEach(secao => {

            gradeComplementar.appendChild(
                criarCard(secao, true)
            );

        });

        painel.appendChild(gradeComplementar);

        historico.appendChild(painel);
    }


    // Cria a área de conversa
    function criarConversa(incidenteId, primeiraPergunta) {

        mensagem.replaceChildren();

        const conversa = document.createElement("div");
        conversa.className = "mt-4";

        const titulo = document.createElement("h3");
        titulo.className = "h5 mb-3";
        titulo.textContent = "Investigação em andamento";

        const historico = document.createElement("div");
        historico.className = "mb-4";

        const formularioResposta = document.createElement("form");

        const campoResposta = document.createElement("textarea");
        campoResposta.className = "form-control mb-3";
        campoResposta.placeholder = "Digite sua resposta...";
        campoResposta.rows = 3;
        campoResposta.required = true;

        const botaoResposta = document.createElement("button");
        botaoResposta.type = "submit";
        botaoResposta.className = "btn-iniciar-investigacao";
        botaoResposta.innerHTML = '<i class="bi bi-send"></i> Enviar resposta';

        const status = document.createElement("div");
        status.className = "mt-3";

        formularioResposta.appendChild(campoResposta);
        formularioResposta.appendChild(botaoResposta);

        conversa.appendChild(titulo);
        conversa.appendChild(historico);
        conversa.appendChild(formularioResposta);
        conversa.appendChild(status);

        mensagem.appendChild(conversa);

        // Exibe a primeira pergunta
        adicionarMensagem(historico, "ia", primeiraPergunta);

        // Recebe e envia as respostas
        formularioResposta.addEventListener("submit", async (event) => {

            event.preventDefault();

            const resposta = campoResposta.value.trim();

            if (!resposta) {
                return;
            }

            botaoResposta.disabled = true;
            campoResposta.disabled = true;

            botaoResposta.innerHTML =
                '<i class="bi bi-hourglass-split"></i> Analisando resposta...';

            status.textContent = "";

            adicionarMensagem(historico, "usuario", resposta);

            try {

                const requisicao = await fetch(
                    `/inteligencia/incidentes/${incidenteId}/responder`,
                    {
                        method: "POST",

                        headers: {
                            "Content-Type": "application/json"
                        },

                        body: JSON.stringify({
                            resposta
                        })
                    }
                );

                const dados = await requisicao.json();

                if (!requisicao.ok) {
                    throw new Error(
                        dados.mensagem || "Não foi possível enviar a resposta."
                    );
                }

                
                campoResposta.value = "";

                if (dados.concluido) {

                    adicionarMensagem(
                        historico,
                        "ia",
                        dados.mensagem
                    );

                    // Encerrar o formulário de respostas
                    campoResposta.disabled = true;
                    botaoResposta.disabled = true;
                    formularioResposta.remove();

                    // Aviso de conclusão
                    const avisoConclusao = document.createElement("div");

                    avisoConclusao.className = "alert alert-success mt-3";
                    avisoConclusao.textContent =
                        "Investigação concluída! O relatório Ishikawa foi gerado automaticamente.";

                    status.replaceChildren(avisoConclusao);

                    // Exibir relatório Ishikawa
                    if (dados.relatorio) {

                        renderizarRelatorio(dados.relatorio, historico);

                    } 
                    
                    else {

                        const avisoRelatorio = document.createElement("div");

                        avisoRelatorio.className = "alert alert-warning mt-3";

                        avisoRelatorio.textContent =
                            "A investigação foi concluída, mas o relatório não foi retornado.";

                        status.appendChild(avisoRelatorio);
                    }

} 
                else {

                    adicionarMensagem(
                        historico,
                        "ia",
                        dados.pergunta
                    );

                    status.textContent = "Resposta enviada com sucesso!";

                }


            } catch (erro) {

                status.textContent =
                    erro.message || "Erro ao continuar a investigação.";

                status.className = "alert alert-danger mt-3";

            } finally {

                botaoResposta.disabled = false;
                campoResposta.disabled = false;

                botaoResposta.innerHTML =
                    '<i class="bi bi-send"></i> Enviar resposta';

            }

        });

    }

    // Cadastro e início da investigação
    formIncidente.addEventListener("submit", async (event) => {

        event.preventDefault();

        const titulo = document.getElementById("tituloIncidente").value.trim();
        const descricao = document.getElementById("descricaoIncidente").value.trim();

        botaoPrincipal.disabled = true;

        botaoPrincipal.innerHTML =
            '<i class="bi bi-hourglass-split"></i> Registrando incidente...';

        mensagem.replaceChildren();

        try {

            // ETAPA 1: Registrar incidente
            const respostaCadastro = await fetch("/inteligencia/incidentes", {

                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    titulo,
                    descricao
                })

            });

            const dadosCadastro = await respostaCadastro.json();

            if (!respostaCadastro.ok) {
                throw new Error(dadosCadastro.mensagem);
            }

            // ETAPA 2: Iniciar investigação
            botaoPrincipal.innerHTML =
                '<i class="bi bi-stars"></i> Preparando investigação...';

            const respostaInvestigacao = await fetch(
                `/inteligencia/incidentes/${dadosCadastro.incidenteId}/investigar`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    }
                }
            );

            const dadosInvestigacao = await respostaInvestigacao.json();

            if (!respostaInvestigacao.ok) {
                throw new Error(dadosInvestigacao.mensagem);
            }

            // ETAPA 3: Preparar conversa
            formIncidente.reset();

            criarConversa(
                dadosCadastro.incidenteId,
                dadosInvestigacao.pergunta
            );

            console.log(
                "Investigação iniciada:",
                dadosCadastro.incidenteId
            );

        } catch (erro) {

            mensagem.textContent =
                erro.message || "Erro ao iniciar a investigação.";

            mensagem.className = "alert alert-danger mb-3";

        } finally {

            botaoPrincipal.disabled = false;

            botaoPrincipal.innerHTML =
                '<i class="bi bi-stars"></i> Iniciar investigação';

        }

    });

}
