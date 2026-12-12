# ⚡ FLUXY — Cultura de Colaboração e Tecnologia

<p align="center">
  <img src="public/img/logo.png" alt="Fluxy Logo" width="220">
</p>

<h3 align="center">Conectando pessoas, organizando ideias e transformando a comunicação em colaboração.</h3>

<p align="center">
  <img src="https://img.shields.io/badge/Status-Concluído-00CED1?style=for-the-badge">
  <img src="https://img.shields.io/badge/Node.js-24-339933?style=for-the-badge&logo=nodedotjs&logoColor=white">
  <img src="https://img.shields.io/badge/MySQL-Database-4479A1?style=for-the-badge&logo=mysql&logoColor=white">
  <img src="https://img.shields.io/badge/Projeto-TCC-67E8F9?style=for-the-badge">
</p>

---

## 💡 Sobre o projeto

O **Fluxy** é uma plataforma web desenvolvida com o objetivo de melhorar a comunicação interna e fortalecer a colaboração entre equipes no ambiente corporativo.

O projeto surgiu a partir da identificação de um problema recorrente nas organizações: a falta de comunicação eficiente entre setores, que pode ocasionar informações desencontradas, atrasos, retrabalho e dificuldades na execução de atividades.

Pensando nisso, o Fluxy centraliza informações, organiza demandas e facilita o acompanhamento de projetos em um único ambiente digital.

Mais do que uma ferramenta de comunicação, a plataforma busca incentivar uma cultura organizacional baseada na transparência, integração e trabalho em equipe.

## 🎯 Objetivo

Desenvolver uma solução tecnológica que contribua para a melhoria da comunicação organizacional, utilizando recursos de gestão colaborativa e métodos ágeis para otimizar os fluxos de informação e a organização do trabalho.

## ✨ Funcionalidades

### 📢 Comunicação geral
- Publicações de avisos, comunicados, atualizações e agendamentos.
- Compartilhamento centralizado de informações.
- Edição e exclusão das próprias publicações.

### 📅 Calendário organizacional
- Visualização de compromissos e eventos.
- Organização de agendamentos.
- Centralização de datas importantes para a equipe.

### 📌 Gestão de pendências
- Cadastro e acompanhamento de demandas.
- Definição de prazos e níveis de impacto.
- Identificação de setores envolvidos e possíveis bloqueios.
- Monitoramento da resolução das atividades.

### 🚀 Acompanhamento de projetos
- Cadastro e organização de projetos.
- Compartilhamento de arquivos.
- Acompanhamento do andamento das atividades.
- Centralização das informações relacionadas aos projetos.

### 📊 Indicadores de desempenho
- Visualização de métricas organizacionais.
- Acompanhamento do tempo médio de resolução de demandas.
- Análise da duração de eventos.
- Monitoramento do tempo de execução dos projetos.

### 🤖 Fluxy Intelligence
Um dos diferenciais da plataforma é a integração com inteligência artificial para auxiliar na organização e investigação de incidentes.

A funcionalidade utiliza o **Diagrama de Ishikawa (6M)** como metodologia de análise, auxiliando na identificação e organização de possíveis causas de problemas.

Entre seus recursos estão:
- Investigação guiada por inteligência artificial.
- Organização das informações coletadas.
- Análise de possíveis causas utilizando os 6M.
- Geração de relatório estruturado.
- Exportação do relatório em PDF.

### ⚙️ Administração
- Gerenciamento de empresas.
- Cadastro e organização de setores.
- Gerenciamento de usuários.
- Controle de perfis e permissões de acesso.

## 🛠️ Tecnologias utilizadas

O Fluxy foi desenvolvido utilizando tecnologias voltadas ao desenvolvimento web, gerenciamento de dados e integração com inteligência artificial.

| Tecnologia | Aplicação |
|---|---|
| HTML5 | Estruturação das páginas |
| CSS3 | Estilização e identidade visual |
| JavaScript | Interatividade e funcionalidades |
| Bootstrap 5.3.8 | Componentes e responsividade |
| Node.js | Ambiente de execução |
| Express.js | Estruturação do servidor e rotas |
| EJS | Renderização dinâmica das páginas |
| MySQL | Banco de dados relacional |
| mysql2 | Conexão com o banco de dados |
| Chart.js | Visualização de indicadores |
| FullCalendar | Gerenciamento do calendário |
| Google Gemini API | Integração com inteligência artificial |
| bcrypt | Criptografia de senhas |
| express-session | Gerenciamento de sessões |
| dotenv | Gerenciamento de variáveis de ambiente |

## 🏗️ Estrutura do projeto

O sistema utiliza uma arquitetura baseada em Node.js e Express, com páginas dinâmicas renderizadas por EJS e persistência de informações em banco de dados MySQL.

Sua organização contempla módulos de comunicação, gerenciamento de projetos, acompanhamento de demandas, indicadores e administração.

## 🚀 Como executar o projeto

### 1. Pré-requisitos

Antes de começar, você precisará ter instalado:

- [Node.js](https://nodejs.org/)
- [MySQL](https://www.mysql.com/)
- [Git](https://git-scm.com/)

### 2. Clone o repositório

```bash
git clone https://github.com/Maducrc/FLUXY.git
```

### 3. Acesse a pasta

```bash
cd FLUXY
```

### 4. Instale as dependências

```bash
npm install
```

### 5. Configure as variáveis de ambiente

Crie um arquivo `.env` na raiz do projeto e configure as credenciais necessárias para conexão com o banco de dados e integração com os serviços utilizados.

A integração com inteligência artificial requer uma chave de API do Google Gemini.

**Importante:** não compartilhe suas credenciais ou disponibilize o arquivo `.env` publicamente.

### 6. Configure o banco de dados

Crie o banco de dados MySQL e execute os scripts SQL disponibilizados no projeto, caso existam, para estruturar as tabelas necessárias.

### 7. Inicie a aplicação

Execute o comando de inicialização configurado no `package.json`.

Após iniciar o servidor, acesse o endereço local indicado no terminal.

## 🔬 Metodologia e fundamentação

O desenvolvimento do Fluxy está fundamentado no conceito de **Cultura de Colaboração e Tecnologia**, explorando como ferramentas digitais e métodos ágeis podem contribuir para a comunicação e organização empresarial.

Entre as metodologias e ferramentas relacionadas ao projeto, destacam-se:

- **Kanban:** organização e visualização do fluxo de trabalho.
- **Scrum:** princípios de organização e colaboração em equipe.
- **5W2H:** planejamento e estruturação de ações.
- **Diagrama de Ishikawa:** identificação e análise de possíveis causas de problemas.

## 🎓 Contexto acadêmico

O Fluxy foi desenvolvido como Trabalho de Conclusão de Curso (TCC), no curso Técnico em Informática para Internet da **Escola Técnica Estadual Bartolomeu Bueno da Silva**.

O projeto integra conhecimentos de desenvolvimento web, banco de dados, design de interfaces, gestão de projetos e inteligência artificial, buscando apresentar uma aplicação prática da tecnologia na resolução de problemas organizacionais.

## 👩‍💻 Desenvolvimento

Projeto desenvolvido por:

- **Maria Eduarda Chella**
- **Emilly Vitoria**
- **Julia Matos**

Orientação: [Adicionar nome do(a) orientador(a)]

## 💙 Nossa proposta

Acreditamos que uma boa comunicação é o ponto de partida para equipes mais organizadas, integradas e produtivas.

O Fluxy nasceu para transformar a maneira como as informações circulam dentro das organizações, aproximando pessoas e facilitando o trabalho em equipe.

**Menos ruídos. Mais conexão. Mais colaboração.**

---

<p align="center">
  Desenvolvido com dedicação 💙
  <br>
  <strong>FLUXY — O fluxo da colaboração.</strong>
</p>
