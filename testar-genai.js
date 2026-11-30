
require("dotenv").config({ override: true });

async function testarGemini() {
    try {
        console.log("Iniciando teste direto...");

        const resposta = await fetch(
            "https://generativelanguage.googleapis.com/v1beta/interactions",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "x-goog-api-key": process.env.GEMINI_API_KEY
                },
                body: JSON.stringify({
                    model: "gemini-3.5-flash-lite",
                    input: "Responda somente: Fluxy Intelligence conectado com sucesso!"
                }),
                signal: AbortSignal.timeout(30000)
            }
        );

        console.log("HTTP:", resposta.status);

        const dados = await resposta.json();

        console.log("Resultado:", JSON.stringify(dados, null, 2));

        if (!resposta.ok) {
            console.log("A API retornou um erro.");
            return;
        }

        const etapaResposta = dados.steps.find(
            etapa => etapa.type === "model_output"
        );

        const textoResposta = etapaResposta?.content
            ?.filter(item => item.type === "text")
            .map(item => item.text)
            .join("\n");

        console.log("\nTexto:", textoResposta);

    } catch (erro) {
        console.error("\nErro no teste:");

        if (erro.name === "TimeoutError") {
            console.error("A solicitação ultrapassou 30 segundos.");
        } else {
            console.error(erro);
        }
    }
}

testarGemini();
