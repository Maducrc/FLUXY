document.addEventListener("DOMContentLoaded", async () => {
    try {
        const resp = await fetch("/indicadores/dados");
        const dados = await resp.json();

        if (!dados.sucesso) throw new Error("Erro ao buscar dados");

        document.getElementById("cardMttr").innerText = dados.mttr;
        document.getElementById("cardDuracaoEvento").innerText = dados.eventosDuracao;
        document.getElementById("cardLeadTime").innerText = dados.projetosLeadTime;

        const corCiano = "#00CED1";
        const corTurquesa = "#67E8F9";
        const corVerde = "#34D399";
        const corVermelho = "#F87171";
        const corAmarelo = "#FBBF24";
        const corTexto = "#A8B7C9";
        const corGrade = "rgba(103, 232, 249, 0.16)"; 

        Chart.defaults.color = corTexto;
        Chart.defaults.borderColor = corGrade;
        Chart.defaults.font.family = "'Arial', sans-serif";

        const labelsPendencias = dados.pendenciasMes.map(d => d.mes);
        const abertas = dados.pendenciasMes.map(d => d.abertas);
        const resolvidas = dados.pendenciasMes.map(d => d.resolvidas);

        new Chart(document.getElementById("chartPendencias"), {
            type: 'line',
            data: {
                labels: labelsPendencias,
                datasets: [
                    { label: 'Abertas', data: abertas, borderColor: corVermelho, backgroundColor: corVermelho, tension: 0.3, borderWidth: 3 },
                    { label: 'Resolvidas', data: resolvidas, borderColor: corVerde, backgroundColor: corVerde, tension: 0.3, borderWidth: 3 }
                ]
            },
            options: {
                responsive: true,
                plugins: { 
                    legend: { labels: { color: corTurquesa, font: { weight: 'bold' } } } 
                },
                scales: {
                    x: { ticks: { color: corTexto }, grid: { color: corGrade } },
                    y: { ticks: { color: corTexto }, grid: { color: corGrade }, beginAtZero: true }
                }
            }
        });

        let evtConcluidos = 0;
        let evtPendentes = 0;
        dados.eventosStatus.forEach(e => {
            if (e.concluido) evtConcluidos = e.total;
            else evtPendentes = e.total;
        });

        new Chart(document.getElementById("chartEventosStatus"), {
            type: 'doughnut',
            data: {
                labels: ['Concluídos', 'Pendentes'],
                datasets: [{ data: [evtConcluidos, evtPendentes], backgroundColor: [corVerde, corAmarelo], borderWidth: 0 }]
            },
            options: {
                responsive: true,
                cutout: '75%',
                plugins: { 
                    legend: { position: 'bottom', labels: { color: corTexto, padding: 20, font: { weight: 'bold' } } } 
                }
            }
        });

        const labelsSetores = dados.eventosSetor.map(s => s.setor);
        const valoresSetores = dados.eventosSetor.map(s => s.total);

        new Chart(document.getElementById("chartEventosSetor"), {
            type: 'bar',
            data: {
                labels: labelsSetores,
                datasets: [{ label: 'Eventos', data: valoresSetores, backgroundColor: corCiano, borderRadius: 6 }]
            },
            options: {
                indexAxis: 'y',
                responsive: true,
                plugins: { legend: { display: false } },
                scales: {
                    x: { ticks: { color: corTexto }, grid: { color: corGrade } },
                    y: { ticks: { color: corTurquesa, font: { weight: 'bold' } }, grid: { display: false } }
                }
            }
        });

        let projConcluidos = 0;
        let projPendentes = 0;
        dados.projetosStatus.forEach(p => {
            if (p.status === 'concluido') projConcluidos = p.total;
            else projPendentes = p.total;
        });

        new Chart(document.getElementById("chartProjetosStatus"), {
            type: 'doughnut',
            data: {
                labels: ['Concluídos', 'Em Andamento'],
                datasets: [{ data: [projConcluidos, projPendentes], backgroundColor: [corCiano, corAmarelo], borderWidth: 0 }]
            },
            options: {
                responsive: true,
                cutout: '75%',
                plugins: { 
                    legend: { position: 'bottom', labels: { color: corTexto, padding: 20, font: { weight: 'bold' } } } 
                }
            }
        });

    } catch (erro) {
        console.error("Erro ao renderizar gráficos:", erro);
        alert("Não foi possível carregar os indicadores.");
    }
});