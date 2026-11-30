
const { gerarResposta } = require("./config/gemini");

async function testar() {
    try {
        console.log("Testando configuração do Fluxy Intelligence...");

        const resultado = await gerarResposta(
            "Responda somente: Configuração do Fluxy Intelligence funcionando!"
        );

        console.log("\nResposta:", resultado.texto);
        console.log("ID:", resultado.id);

    } catch (erro) {
        console.error("\nErro:", erro.message);
    }
}

testar();
