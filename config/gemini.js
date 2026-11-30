
require("dotenv").config();

const URL_GEMINI =
    "https://generativelanguage.googleapis.com/v1beta/interactions";

const MODELO_GEMINI = "gemini-3.5-flash-lite";

async function gerarResposta(input, previousInteractionId = null) {

    if (!process.env.GEMINI_API_KEY) {
        throw new Error("Chave da API Gemini não encontrada.");
    }

    if (typeof input !== "string" || !input.trim()) {
        throw new Error("O conteúdo enviado à IA está vazio.");
    }

    const corpo = {
        model: MODELO_GEMINI,
        input: input.trim()
    };

    if (previousInteractionId) {
        corpo.previous_interaction_id = previousInteractionId;
    }

    const resposta = await fetch(URL_GEMINI, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": process.env.GEMINI_API_KEY
        },
        body: JSON.stringify(corpo),
        signal: AbortSignal.timeout(30000)
    });

    const dados = await resposta.json();

    if (!resposta.ok) {
        console.error("Status da API Gemini:", resposta.status);
        console.error("Resposta da API Gemini:", dados);

        throw new Error(
            dados.error?.message || "Erro ao consultar o Gemini."
        );
    }

    const etapaResposta = dados.steps?.find(
        etapa => etapa.type === "model_output"
    );

    const texto = etapaResposta?.content
        ?.filter(item => item.type === "text")
        .map(item => item.text)
        .join("\n");

    if (!texto) {
        throw new Error("O Gemini não retornou uma resposta textual.");
    }

    return {
        texto,
        id: dados.id,
        uso: dados.usage
    };
}

module.exports = {
    gerarResposta
};
