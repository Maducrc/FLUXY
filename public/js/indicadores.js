
document.addEventListener("DOMContentLoaded", async () => {

    try {
        const resp = await fetch("/indicadores/dados");
        const dados = await resp.json();

        if (!resp.ok || !dados.sucesso) {
            throw new Error("Erro ao buscar indicadores.");
        }

        // ==========================================
        // CARDS DE INDICADORES
        // ==========================================

        document.getElementById("cardMttr").innerText = dados.mttr ?? 0;
        document.getElementById("cardDuracaoEvento").innerText = dados.eventosDuracao ?? 0;
        document.getElementById("cardLeadTime").innerText = dados.projetosLeadTime ?? 0;

        // ==========================================
        // IDENTIDADE VISUAL FLUXY
        // ==========================================

        const cores = {
            ciano: "#00CED1",
            turquesa: "#67E8F9",
            verde: "#34D399",
            vermelho: "#FB7185",
            amarelo: "#FBBF24",
            texto: "#A1A1AA",
            textoClaro: "#F8FAFC",
            fundo: "#191B1F",
            grade: "rgba(148, 163, 184, 0.09)"
        };

        Chart.defaults.color = cores.texto;
        Chart.defaults.font.family = "'Inter', 'Arial', sans-serif";
        Chart.defaults.font.size = 11;

        // ==========================================
        // LEGENDA
        // ==========================================

        const opcoesLegenda = {
            position: "bottom",

            labels: {
                color: cores.texto,
                padding: 22,
                usePointStyle: true,
                pointStyle: "circle",
                boxWidth: 8,
                boxHeight: 8,

                font: {
                    size: 11,
                    weight: "600"
                }
            },

            onHover: (event) => {
                event.native.target.style.cursor = "pointer";
            },

            onLeave: (event) => {
                event.native.target.style.cursor = "default";
            }
        };

        // ==========================================
        // TOOLTIP PERSONALIZADO
        // ==========================================

        const opcoesTooltip = {
            enabled: true,

            backgroundColor: "#191B1F",

            titleColor: cores.turquesa,
            bodyColor: cores.textoClaro,

            borderColor: "rgba(103, 232, 249, 0.35)",
            borderWidth: 1,

            padding: 14,
            cornerRadius: 12,

            displayColors: true,
            boxPadding: 5,

            caretSize: 6,
            caretPadding: 8,

            titleFont: {
                family: "'Inter', 'Arial', sans-serif",
                size: 12,
                weight: "700"
            },

            bodyFont: {
                family: "'Inter', 'Arial', sans-serif",
                size: 12,
                weight: "500"
            },

            footerFont: {
                size: 10,
                weight: "600"
            },

            animation: {
                duration: 180,
                easing: "easeOutQuart"
            },

            callbacks: {
                label: function(context) {
                    const valor = context.parsed.y ?? context.parsed;

                    return ` ${context.dataset.label || context.label}: ${valor}`;
                }
            }
        };

        // ==========================================
        // EIXOS DOS GRÁFICOS
        // ==========================================

        const opcoesEixos = {
            x: {
                grid: {
                    color: cores.grade,
                    drawTicks: false
                },

                ticks: {
                    color: cores.texto,
                    padding: 10
                },

                border: {
                    display: false
                }
            },

            y: {
                beginAtZero: true,

                grid: {
                    color: cores.grade,
                    drawTicks: false
                },

                ticks: {
                    color: cores.texto,
                    padding: 10,
                    precision: 0
                },

                border: {
                    display: false
                }
            }
        };

        // ==========================================
        // GRÁFICO 1 — PENDÊNCIAS
        // ==========================================

        const labelsPendencias = dados.pendenciasMes.map(d => d.mes);
        const abertas = dados.pendenciasMes.map(d => Number(d.abertas) || 0);
        const resolvidas = dados.pendenciasMes.map(d => Number(d.resolvidas) || 0);

        new Chart(document.getElementById("chartPendencias"), {

            type: "line",

            data: {
                labels: labelsPendencias,

                datasets: [
                    {
                        label: "Abertas",
                        data: abertas,

                        borderColor: cores.vermelho,
                        backgroundColor: "rgba(251, 113, 133, 0.08)",

                        borderWidth: 2.5,
                        tension: 0.4,
                        fill: true,

                        pointRadius: 3,
                        pointHoverRadius: 7,

                        pointBackgroundColor: cores.vermelho,
                        pointBorderColor: cores.fundo,
                        pointBorderWidth: 2,

                        pointHoverBackgroundColor: cores.vermelho,
                        pointHoverBorderColor: "#F8FAFC",
                        pointHoverBorderWidth: 2,

                        hitRadius: 10
                    },

                    {
                        label: "Resolvidas",
                        data: resolvidas,

                        borderColor: cores.verde,
                        backgroundColor: "rgba(52, 211, 153, 0.07)",

                        borderWidth: 2.5,
                        tension: 0.4,
                        fill: true,

                        pointRadius: 3,
                        pointHoverRadius: 7,

                        pointBackgroundColor: cores.verde,
                        pointBorderColor: cores.fundo,
                        pointBorderWidth: 2,

                        pointHoverBackgroundColor: cores.verde,
                        pointHoverBorderColor: "#F8FAFC",
                        pointHoverBorderWidth: 2,

                        hitRadius: 10
                    }
                ]
            },

            options: {
                responsive: true,
                maintainAspectRatio: false,

                interaction: {
                    intersect: false,
                    mode: "index"
                },

                animation: {
                    duration: 900,
                    easing: "easeOutQuart"
                },

                hover: {
                    mode: "nearest",
                    intersect: false
                },

                plugins: {
                    legend: opcoesLegenda,
                    tooltip: opcoesTooltip
                },

                scales: opcoesEixos
            }
        });

        // ==========================================
        // GRÁFICO 2 — STATUS DOS EVENTOS
        // ==========================================

        let evtConcluidos = 0;
        let evtPendentes = 0;

        dados.eventosStatus.forEach(e => {

            const total = Number(e.total) || 0;

            if (e.concluido) {
                evtConcluidos += total;
            } else {
                evtPendentes += total;
            }

        });

        new Chart(document.getElementById("chartEventosStatus"), {

            type: "doughnut",

            data: {
                labels: ["Concluídos", "Pendentes"],

                datasets: [{
                    data: [evtConcluidos, evtPendentes],

                    backgroundColor: [
                        cores.verde,
                        cores.amarelo
                    ],

                    hoverBackgroundColor: [
                        "#6EE7B7",
                        "#FCD34D"
                    ],

                    borderColor: cores.fundo,
                    borderWidth: 3,

                    hoverBorderColor: "#F8FAFC",
                    hoverBorderWidth: 2,

                    hoverOffset: 10,
                    spacing: 3,
                    borderRadius: 5
                }]
            },

            options: {
                responsive: true,
                maintainAspectRatio: false,

                cutout: "73%",

                animation: {
                    animateRotate: true,
                    animateScale: true,
                    duration: 900,
                    easing: "easeOutQuart"
                },

                plugins: {
                    legend: opcoesLegenda,
                    tooltip: opcoesTooltip
                },

                interaction: {
                    intersect: true,
                    mode: "nearest"
                }
            }
        });

        // ==========================================
        // GRÁFICO 3 — EVENTOS POR SETOR
        // ==========================================

        const labelsSetores = dados.eventosSetor.map(s => s.setor);
        const valoresSetores = dados.eventosSetor.map(s => Number(s.total) || 0);

        new Chart(document.getElementById("chartEventosSetor"), {

            type: "bar",

            data: {
                labels: labelsSetores,

                datasets: [{
                    label: "Eventos",
                    data: valoresSetores,

                    backgroundColor: cores.ciano,
                    hoverBackgroundColor: cores.turquesa,

                    borderColor: cores.ciano,
                    hoverBorderColor: "#F8FAFC",

                    borderWidth: 0,
                    hoverBorderWidth: 1,

                    borderRadius: 8,
                    borderSkipped: false,

                    barThickness: 17,
                    maxBarThickness: 23,

                    hoverBorderRadius: 10
                }]
            },

            options: {
                indexAxis: "y",

                responsive: true,
                maintainAspectRatio: false,

                animation: {
                    duration: 900,
                    easing: "easeOutQuart"
                },

                interaction: {
                    intersect: false,
                    mode: "nearest"
                },

                plugins: {
                    legend: {
                        display: false
                    },

                    tooltip: opcoesTooltip
                },

                scales: {
                    x: {
                        beginAtZero: true,

                        grid: {
                            color: cores.grade,
                            drawTicks: false
                        },

                        ticks: {
                            color: cores.texto,
                            precision: 0,
                            padding: 10
                        },

                        border: {
                            display: false
                        }
                    },

                    y: {
                        grid: {
                            display: false
                        },

                        ticks: {
                            color: cores.turquesa,

                            font: {
                                weight: "600"
                            },

                            padding: 8
                        },

                        border: {
                            display: false
                        }
                    }
                }
            }
        });

        // ==========================================
        // GRÁFICO 4 — STATUS DOS PROJETOS
        // ==========================================

        let projConcluidos = 0;
        let projPendentes = 0;

        dados.projetosStatus.forEach(p => {

            const total = Number(p.total) || 0;

            if (p.status === "concluido") {
                projConcluidos += total;
            } else {
                projPendentes += total;
            }

        });

        new Chart(document.getElementById("chartProjetosStatus"), {

            type: "doughnut",

            data: {
                labels: ["Concluídos", "Em andamento"],

                datasets: [{
                    data: [projConcluidos, projPendentes],

                    backgroundColor: [
                        cores.ciano,
                        cores.turquesa
                    ],

                    hoverBackgroundColor: [
                        "#67E8F9",
                        "#A5F3FC"
                    ],

                    borderColor: cores.fundo,
                    borderWidth: 3,

                    hoverBorderColor: "#F8FAFC",
                    hoverBorderWidth: 2,

                    hoverOffset: 10,
                    spacing: 3,
                    borderRadius: 5
                }]
            },

            options: {
                responsive: true,
                maintainAspectRatio: false,

                cutout: "73%",

                animation: {
                    animateRotate: true,
                    animateScale: true,
                    duration: 900,
                    easing: "easeOutQuart"
                },

                plugins: {
                    legend: opcoesLegenda,
                    tooltip: opcoesTooltip
                },

                interaction: {
                    intersect: true,
                    mode: "nearest"
                }
            }
        });

    } catch (erro) {

        console.error("Erro ao renderizar gráficos:", erro);

        alert("Não foi possível carregar os indicadores.");

    }

});
