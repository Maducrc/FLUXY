require("dotenv").config();
console.log("Gemini configurado:", !!process.env.GEMINI_API_KEY);

//requires
const express = require("express");
const db = require("./config/database");
const bcrypt = require("bcrypt");
const calcularSemaforo = require("./utils/semaforo");
const session = require("express-session");
const { gerarResposta } = require("./config/gemini");

const multer = require("multer");
const path = require("path");
const fs = require("fs");

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const dir = "public/uploads/projetos";
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        cb(null, dir);
    },
    filename: (req, file, cb) => {
        const extensao = path.extname(file.originalname);
        cb(null, `${Date.now()}-${Math.round(Math.random() * 1E9)}${extensao}`);
    }
});

const upload = multer({ 
    storage: storage,
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const tipos = ['image/jpeg', 'image/png', 'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
        if (tipos.includes(file.mimetype)) cb(null, true);
        else cb(new Error("Tipo de arquivo não suportado."));
    }
});

//fixo
const app = express();

app.use(express.urlencoded({ extended: true }));    
app.use(express.json());

app.set("view engine", "ejs");

app.use(express.static("public"));  
app.use(express.json());

app.use(session ({
    secret: "fluxy-segredo",
    resave: false, 
    saveUninitialized: false
}));

function verificarLogin(req, res, next) {
    if(!req.session.usuario) {
        return res.redirect("/");
    }

    next()
}

function verificarAdm(req, res, next) {

    if(!req.session.usuario) {
        return res.redirect("/");
    }

    if(req.session.usuario.perfil !== "administrador") {
        return res.status(403).send("Acesso não autorizado.");
    }

    next()
}

function verificarAdminOuAdminEmpresa(req, res, next) {
    if (!req.session.usuario) {
        return res.redirect("/");
    }
    if (req.session.usuario.perfil !== "administrador" && req.session.usuario.perfil !== "admin_empresa") {
        return res.status(403).send("Acesso não autorizado.");
    }
    next();
}

app.get("/", (req, res) => {
    res.render("login");
});

app.post("/login", async (req, res) => {

    const usuario = req.body.usuario;
    const senha = req.body.senha;

    const sql = "SELECT * FROM usuarios WHERE usuario = ?"

    db.query(sql, [usuario], async (erro, resultados) => {
        
        if(erro) {
            console.error(  erro);

            return res.status(500).json({
                sucesso: false, 
                mensagem: "Erro Interno do Servidor"
            });
        }

        if(resultados.length === 0) {

            return res.json({
                sucesso: false,
                mensagem: "Usuário ou Senha Incorretos!"
            });
        }

        const usuarioBanco = resultados[0];

        //aqui ele compara a senha colocada no login com o que está em hash no bd
        const senhaCorreta = await bcrypt.compare (
            senha, 
            usuarioBanco.senha
        );

        if(senhaCorreta) {

            req.session.usuario = {
                id: usuarioBanco.id,
                nome: usuarioBanco.nome,
                usuario: usuarioBanco.usuario,
                sigla: usuarioBanco.sigla,  
                empresa_id: usuarioBanco.empresa_id,
                setor_id: usuarioBanco.setor_id,
                perfil: usuarioBanco.perfil
            };

            return res.json({
                sucesso: true, 
                mensagem: "Login Realizado com Sucesso",
                perfil: usuarioBanco.perfil
            });
        }

        else {

            return res.json({
                sucesso: false, 
                mensagem: "Usuário ou Senha Incorretos!"
            });
        }

    });

});

app.get('/sobre', (req, res) => {
    res.render('sobre');
});

app.get("/usuario-logado", (req, res) => {

    if (!req.session.usuario) {
        return res.json({
            logado: false
        });
    }

    res.json({
        logado: true, 
        usuario: req.session.usuario
    });

});

app.get("/cadastro", verificarAdminOuAdminEmpresa, (req, res) => {
    const usuario = req.session.usuario; 
    const LIMITE = 15;
    const paginaAtual = Math.max(1, parseInt(req.query.page, 10) || 1);
    const busca = (req.query.busca || "").trim();
    const offset = (paginaAtual - 1) * LIMITE;
    const filtro = busca ? `%${busca}%` : null;

    const isEmpresaAdmin = usuario.perfil === "admin_empresa";
    const empresaIdLogada = usuario.empresa_id;

    const sqlEmpresas = isEmpresaAdmin
        ? "SELECT id, empresa FROM empresas WHERE id = ?"
        : "SELECT id, empresa FROM empresas ORDER BY empresa";
    const paramsEmpresas = isEmpresaAdmin ? [empresaIdLogada] : [];

    db.query(sqlEmpresas, paramsEmpresas, (erro, empresas) => {
        if (erro) {
            console.error("Erro ao buscar empresas:", erro);
            return res.status(500).send("Erro ao carregar empresas.");
        }

        let sqlCount, paramsCount, sqlLista, paramsLista;

        if (isEmpresaAdmin) {
            sqlCount = filtro
                ? "SELECT COUNT(*) AS total FROM usuarios WHERE empresa_id = ? AND (nome LIKE ? OR usuario LIKE ? OR sigla LIKE ?)"
                : "SELECT COUNT(*) AS total FROM usuarios WHERE empresa_id = ?";
            paramsCount = filtro ? [empresaIdLogada, filtro, filtro, filtro] : [empresaIdLogada];

            sqlLista = `
                SELECT u.id, u.nome, u.usuario, u.sigla, u.perfil,
                       e.empresa, s.setor
                FROM usuarios u
                LEFT JOIN empresas e ON e.id = u.empresa_id
                LEFT JOIN setores s ON s.id = u.setor_id
                WHERE u.empresa_id = ? ${filtro ? "AND (u.nome LIKE ? OR u.usuario LIKE ? OR u.sigla LIKE ?)" : ""}
                ORDER BY u.nome ASC
                LIMIT ? OFFSET ?
            `;
            paramsLista = filtro ? [empresaIdLogada, filtro, filtro, filtro, LIMITE, offset] : [empresaIdLogada, LIMITE, offset];
        } else {
            sqlCount = filtro
                ? "SELECT COUNT(*) AS total FROM usuarios WHERE nome LIKE ? OR usuario LIKE ? OR sigla LIKE ?"
                : "SELECT COUNT(*) AS total FROM usuarios";
            paramsCount = filtro ? [filtro, filtro, filtro] : [];

            sqlLista = `
                SELECT u.id, u.nome, u.usuario, u.sigla, u.perfil,
                       e.empresa, s.setor
                FROM usuarios u
                LEFT JOIN empresas e ON e.id = u.empresa_id
                LEFT JOIN setores s ON s.id = u.setor_id
                ${filtro ? "WHERE u.nome LIKE ? OR u.usuario LIKE ? OR u.sigla LIKE ?" : ""}
                ORDER BY u.nome ASC
                LIMIT ? OFFSET ?
            `;
            paramsLista = filtro ? [filtro, filtro, filtro, LIMITE, offset] : [LIMITE, offset];
        }

        db.query(sqlCount, paramsCount, (erroCount, resCount) => {
            if (erroCount) return res.status(500).send("Erro ao carregar usuários.");

            const total = resCount[0].total;
            const totalPaginas = Math.max(1, Math.ceil(total / LIMITE));

            db.query(sqlLista, paramsLista, (erroLista, usuarios) => {
                if (erroLista) return res.status(500).send("Erro ao carregar usuários.");

                res.render("cadastro", {
                    usuario,
                    empresas,
                    usuarios,
                    paginaAtual,
                    totalPaginas,
                    total,
                    busca
                });
            });
        });
    });
});


app.post("/cadastro", verificarAdminOuAdminEmpresa, async (req, res) => {
    const usuarioLogado = req.session.usuario;

    let { nome, usuario, senha, empresa, setor, sigla, perfil } = req.body;

    // O administrador da empresa só pode cadastrar funcionários
    // dentro da própria empresa.
    if (usuarioLogado.perfil === "admin_empresa") {
        empresa = usuarioLogado.empresa_id;
        perfil = "funcionario";
    }

    // Validação dos campos obrigatórios
    if (
        !nome?.trim() ||
        !usuario?.trim() ||
        !senha?.trim() ||
        !sigla?.trim() ||
        !perfil
    ) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Preencha todos os campos obrigatórios."
        });
    }

    // Perfis permitidos para cada tipo de administrador
    const perfisValidos = usuarioLogado.perfil === "admin_empresa"
        ? ["funcionario"]
        : ["administrador", "admin_empresa", "funcionario"];

    if (!perfisValidos.includes(perfil)) {
        return res.status(403).json({
            sucesso: false,
            mensagem: "Você não tem permissão para cadastrar este perfil."
        });
    }

    try {
        let empresaFinal = null;
        let setorFinal = null;

        // Cadastro de administrador de empresa
        if (perfil === "admin_empresa") {
            const empresaId = Number(empresa);

            if (!Number.isInteger(empresaId) || empresaId <= 0) {
                return res.status(400).json({
                    sucesso: false,
                    mensagem: "Selecione uma empresa válida."
                });
            }

            const empresas = await db.promise().query(
                "SELECT id FROM empresas WHERE id = ?",
                [empresaId]
            );

            if (empresas[0].length === 0) {
                return res.status(404).json({
                    sucesso: false,
                    mensagem: "Empresa não encontrada."
                });
            }

            empresaFinal = empresaId;
        }

        // Cadastro de funcionário
        else if (perfil === "funcionario") {
            const empresaId = Number(empresa);
            const setorId = Number(setor);

            if (
                !Number.isInteger(empresaId) ||
                empresaId <= 0 ||
                !Number.isInteger(setorId) ||
                setorId <= 0
            ) {
                return res.status(400).json({
                    sucesso: false,
                    mensagem: "Selecione uma empresa e um setor válidos."
                });
            }

            // Confere se o setor pertence à empresa selecionada
            const [setoresValidos] = await db.promise().query(
                "SELECT id FROM setores WHERE id = ? AND empresa_id = ?",
                [setorId, empresaId]
            );

            if (setoresValidos.length === 0) {
                return res.status(400).json({
                    sucesso: false,
                    mensagem: "O setor selecionado não pertence à empresa informada."
                });
            }

            empresaFinal = empresaId;
            setorFinal = setorId;
        }

        // Impede cadastro com nome de usuário já existente
        const [usuariosExistentes] = await db.promise().query(
            "SELECT id FROM usuarios WHERE usuario = ?",
            [usuario.trim()]
        );

        if (usuariosExistentes.length > 0) {
            return res.status(409).json({
                sucesso: false,
                mensagem: "Este nome de usuário já está em uso."
            });
        }

        // Criptografa a senha antes de armazenar
        const senhaHash = await bcrypt.hash(senha, 10);

        const sql = `
            INSERT INTO usuarios
            (nome, usuario, senha, empresa_id, setor_id, sigla, perfil)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `;

        await db.promise().query(sql, [
            nome.trim(),
            usuario.trim(),
            senhaHash,
            empresaFinal,
            setorFinal,
            sigla.trim(),
            perfil
        ]);

        return res.json({
            sucesso: true,
            mensagem: "Usuário cadastrado com sucesso!"
        });

    } catch (erro) {
        console.error("Erro ao cadastrar usuário:", erro);

        if (erro.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                sucesso: false,
                mensagem: "Este nome de usuário já está em uso."
            });
        }

        return res.status(500).json({
            sucesso: false,
            mensagem: "Erro interno ao cadastrar usuário."
        });
    }
});

// Detalhes de um usuário (modal)

// Detalhes de um usuário (modal)
app.get("/usuarios/:id/detalhes", verificarAdminOuAdminEmpresa, (req, res) => {
    const id = Number(req.params.id);
    const usuarioLogado = req.session.usuario;

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "ID do usuário inválido."
        });
    }

    // Administrador da empresa só pode consultar usuários da própria empresa
    let sql = `
        SELECT id, nome, usuario, sigla, perfil, empresa_id, setor_id
        FROM usuarios
        WHERE id = ?
    `;

    const parametros = [id];

    if (usuarioLogado.perfil === "admin_empresa") {
        sql += " AND empresa_id = ?";
        parametros.push(usuarioLogado.empresa_id);
    }

    db.query(sql, parametros, (erro, resultados) => {
        if (erro) {
            console.error("Erro ao buscar usuário:", erro);

            return res.status(500).json({
                sucesso: false,
                mensagem: "Erro ao buscar usuário."
            });
        }

        if (resultados.length === 0) {
            return res.status(404).json({
                sucesso: false,
                mensagem: "Usuário não encontrado ou sem permissão para visualizá-lo."
            });
        }

        return res.json({
            sucesso: true,
            usuario: resultados[0]
        });
    });
});


// Editar usuário

app.put("/usuarios/:id", verificarAdminOuAdminEmpresa, async (req, res) => {
    const id = Number(req.params.id);
    const usuarioLogado = req.session.usuario;

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "ID do usuário inválido."
        });
    }

    let { nome, usuario, senha, sigla, perfil, empresa, setor } = req.body;

    if (
        !nome?.trim() ||
        !usuario?.trim() ||
        !sigla?.trim()
    ) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Preencha todos os campos obrigatórios."
        });
    }

    // O administrador da empresa só pode editar funcionários
    if (usuarioLogado.perfil === "admin_empresa") {
        perfil = "funcionario";
        empresa = usuarioLogado.empresa_id;
    }

    const perfisValidos = ["administrador", "admin_empresa", "funcionario"];

    if (!perfisValidos.includes(perfil)) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Perfil inválido."
        });
    }

    try {
        // Busca o usuário que será editado
        const [usuariosExistentes] = await db.promise().query(
            "SELECT id, empresa_id, perfil FROM usuarios WHERE id = ?",
            [id]
        );

        if (usuariosExistentes.length === 0) {
            return res.status(404).json({
                sucesso: false,
                mensagem: "Usuário não encontrado."
            });
        }

        const usuarioAlvo = usuariosExistentes[0];

        // Verifica se o administrador da empresa pode editar esse usuário
        if (usuarioLogado.perfil === "admin_empresa") {
            if (
                Number(usuarioAlvo.empresa_id) !== Number(usuarioLogado.empresa_id) ||
                usuarioAlvo.perfil !== "funcionario"
            ) {
                return res.status(403).json({
                    sucesso: false,
                    mensagem: "Você não tem permissão para editar este usuário."
                });
            }
        }

        let empresaFinal = null;
        let setorFinal = null;

        // Validação para administrador de empresa
        if (perfil === "admin_empresa") {
            const empresaId = Number(empresa);

            if (!Number.isInteger(empresaId) || empresaId <= 0) {
                return res.status(400).json({
                    sucesso: false,
                    mensagem: "Selecione uma empresa válida."
                });
            }

            const [empresas] = await db.promise().query(
                "SELECT id FROM empresas WHERE id = ?",
                [empresaId]
            );

            if (empresas.length === 0) {
                return res.status(404).json({
                    sucesso: false,
                    mensagem: "Empresa não encontrada."
                });
            }

            empresaFinal = empresaId;
        }

        // Validação para funcionário
        else if (perfil === "funcionario") {
            const empresaId = Number(empresa);
            const setorId = Number(setor);

            if (
                !Number.isInteger(empresaId) ||
                empresaId <= 0 ||
                !Number.isInteger(setorId) ||
                setorId <= 0
            ) {
                return res.status(400).json({
                    sucesso: false,
                    mensagem: "Selecione uma empresa e um setor válidos."
                });
            }

            const [setoresValidos] = await db.promise().query(
                "SELECT id FROM setores WHERE id = ? AND empresa_id = ?",
                [setorId, empresaId]
            );

            if (setoresValidos.length === 0) {
                return res.status(400).json({
                    sucesso: false,
                    mensagem: "O setor não pertence à empresa informada."
                });
            }

            empresaFinal = empresaId;
            setorFinal = setorId;
        }

        // Verifica se o nome de usuário já está sendo utilizado
        const [conflitos] = await db.promise().query(
            "SELECT id FROM usuarios WHERE usuario = ? AND id != ?",
            [usuario.trim(), id]
        );

        if (conflitos.length > 0) {
            return res.status(409).json({
                sucesso: false,
                mensagem: "Este nome de usuário já está em uso."
            });
        }

        // Atualiza a senha somente se um novo valor foi informado
        const senhaLimpa = typeof senha === "string" ? senha.trim() : "";

        let sql;
        let parametros;

        if (senhaLimpa) {
            const senhaHash = await bcrypt.hash(senhaLimpa, 10);

            sql = `
                UPDATE usuarios
                SET nome = ?, usuario = ?, senha = ?, sigla = ?,
                    perfil = ?, empresa_id = ?, setor_id = ?
                WHERE id = ?
            `;

            parametros = [
                nome.trim(),
                usuario.trim(),
                senhaHash,
                sigla.trim(),
                perfil,
                empresaFinal,
                setorFinal,
                id
            ];

        } else {
            sql = `
                UPDATE usuarios
                SET nome = ?, usuario = ?, sigla = ?,
                    perfil = ?, empresa_id = ?, setor_id = ?
                WHERE id = ?
            `;

            parametros = [
                nome.trim(),
                usuario.trim(),
                sigla.trim(),
                perfil,
                empresaFinal,
                setorFinal,
                id
            ];
        }

        await db.promise().query(sql, parametros);

        return res.json({
            sucesso: true,
            mensagem: "Usuário atualizado com sucesso!"
        });

    } catch (erro) {
        console.error("Erro ao editar usuário:", erro);

        if (erro.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                sucesso: false,
                mensagem: "Este nome de usuário já está em uso."
            });
        }

        return res.status(500).json({
            sucesso: false,
            mensagem: "Erro interno ao editar usuário."
        });
    }
});


// Excluir usuário

// Excluir usuário
app.delete("/usuarios/:id", verificarAdminOuAdminEmpresa, async (req, res) => {
    const id = Number(req.params.id);
    const usuarioLogado = req.session.usuario;

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "ID do usuário inválido."
        });
    }

    // Impede que o administrador exclua a própria conta
    if (Number(usuarioLogado.id) === id) {
        return res.status(409).json({
            sucesso: false,
            mensagem: "Você não pode excluir sua própria conta."
        });
    }

    let conexao;

    try {
        // Obtém uma conexão exclusiva para a transação
        conexao = await db.promise().getConnection();

        await conexao.beginTransaction();

        // Busca o usuário que será excluído
        const [usuarios] = await conexao.query(
            "SELECT id, empresa_id, perfil FROM usuarios WHERE id = ?",
            [id]
        );

        if (usuarios.length === 0) {
            throw Object.assign(
                new Error("Usuário não encontrado."),
                { status: 404 }
            );
        }

        const usuarioAlvo = usuarios[0];

        // Admin da empresa só pode excluir funcionários da própria empresa
        if (usuarioLogado.perfil === "admin_empresa") {
            if (
                Number(usuarioAlvo.empresa_id) !== Number(usuarioLogado.empresa_id) ||
                usuarioAlvo.perfil !== "funcionario"
            ) {
                throw Object.assign(
                    new Error("Você não tem permissão para excluir este usuário."),
                    { status: 403 }
                );
            }
        }

        // Exclui as relações dos eventos criados pelo usuário
        await conexao.query(
            `DELETE FROM eventos_setores
             WHERE evento_id IN (
                 SELECT id FROM eventos WHERE usuario_id = ?
             )`,
            [id]
        );

        // Exclui os eventos criados pelo usuário
        await conexao.query(
            "DELETE FROM eventos WHERE usuario_id = ?",
            [id]
        );

        // Exclui as publicações do usuário
        await conexao.query(
            "DELETE FROM publicacoes WHERE usuario_id = ?",
            [id]
        );

        // Exclui as relações entre as pendências e os setores
        await conexao.query(
            `DELETE FROM pendencias_setores
             WHERE pendencia_id IN (
                 SELECT id FROM pendencias WHERE usuario_id = ?
             )`,
            [id]
        );

        // Exclui as relações de bloqueio das pendências do usuário
        await conexao.query(
            `DELETE FROM pendencias_bloqueadas
             WHERE pendencia_id IN (
                 SELECT id FROM pendencias WHERE usuario_id = ?
             )
             OR pendencia_bloqueada_id IN (
                 SELECT id FROM pendencias WHERE usuario_id = ?
             )`,
            [id, id]
        );

        // Exclui as pendências criadas pelo usuário
        await conexao.query(
            "DELETE FROM pendencias WHERE usuario_id = ?",
            [id]
        );

        // Por último, exclui o usuário
        await conexao.query(
            "DELETE FROM usuarios WHERE id = ?",
            [id]
        );

        // Confirma todas as exclusões
        await conexao.commit();

        return res.json({
            sucesso: true,
            mensagem: "Usuário excluído com sucesso!"
        });

    } catch (erro) {
        if (conexao) {
            await conexao.rollback();
        }

        console.error("Erro ao excluir usuário:", erro);

        return res.status(erro.status || 500).json({
            sucesso: false,
            mensagem: erro.status
                ? erro.message
                : "Erro ao excluir usuário e seus registros."
        });

    } finally {
        if (conexao) {
            conexao.release();
        }
    }
});

app.get("/cadastro-empresa", verificarAdm, (req, res) => {
    const LIMITE = 15;
    const paginaAtual = Math.max(1, parseInt(req.query.page, 10) || 1);
    const busca = (req.query.busca || "").trim();
    const offset = (paginaAtual - 1) * LIMITE;
    const filtro = busca ? `%${busca}%` : null;

    const sqlCount = filtro
        ? "SELECT COUNT(*) AS total FROM empresas WHERE empresa LIKE ?"
        : "SELECT COUNT(*) AS total FROM empresas";
    const paramsCount = filtro ? [filtro] : [];

    const sqlLista = `
        SELECT
            e.id,
            e.empresa,
            COUNT(DISTINCT s.id) AS total_setores,
            COUNT(DISTINCT u.id) AS total_usuarios
        FROM empresas e
        LEFT JOIN setores s ON s.empresa_id = e.id
        LEFT JOIN usuarios u ON u.empresa_id = e.id
        ${filtro ? "WHERE e.empresa LIKE ?" : ""}
        GROUP BY e.id, e.empresa
        ORDER BY e.empresa ASC
        LIMIT ? OFFSET ?
    `;
    const paramsLista = filtro ? [filtro, LIMITE, offset] : [LIMITE, offset];

    db.query(sqlCount, paramsCount, (erroCount, resCount) => {
        if (erroCount) {
            console.error("Erro ao contar empresas:", erroCount);
            return res.status(500).send("Erro ao carregar empresas.");
        }

        const total = resCount[0].total;
        const totalPaginas = Math.max(1, Math.ceil(total / LIMITE));

        db.query(sqlLista, paramsLista, (erroLista, empresas) => {
            if (erroLista) {
                console.error("Erro ao listar empresas:", erroLista);
                return res.status(500).send("Erro ao carregar empresas.");
            }

            res.render("cadastro-empresa", {
                empresas,
                paginaAtual,
                totalPaginas,
                total,
                busca
            });
        });
    });
});


app.post("/cadastro-empresa", verificarAdm, async (req, res) => {
    const { empresa, setores } = req.body;

    if (typeof empresa !== "string" || !empresa.trim()) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Informe o nome da empresa."
        });
    }

    if (setores !== undefined && !Array.isArray(setores)) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Os setores enviados são inválidos."
        });
    }

    const setoresUnicos = [...new Set(
        (setores || [])
            .map(nome => String(nome).trim())
            .filter(nome => nome !== "")
    )];

    let conexao;
    let transacaoIniciada = false;

    try {
        conexao = await db.promise().getConnection();

        await conexao.beginTransaction();
        transacaoIniciada = true;

        // Cadastra a empresa
        const [resultadoEmpresa] = await conexao.query(
            "INSERT INTO empresas (empresa) VALUES (?)",
            [empresa.trim()]
        );

        const empresaId = resultadoEmpresa.insertId;

        // Cadastra os setores vinculados à empresa
        for (const nomeSetor of setoresUnicos) {
            await conexao.query(
                `INSERT INTO setores (setor, empresa_id)
                 VALUES (?, ?)`,
                [nomeSetor, empresaId]
            );
        }

        await conexao.commit();
        transacaoIniciada = false;

        return res.status(201).json({
            sucesso: true,
            mensagem: "Empresa e setores cadastrados com sucesso!",
            empresa_id: empresaId
        });

    } catch (erro) {
        if (conexao && transacaoIniciada) {
            await conexao.rollback();
        }

        console.error("Erro ao cadastrar empresa:", erro);

        if (erro.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                sucesso: false,
                mensagem: "A empresa ou um dos setores já está cadastrado."
            });
        }

        return res.status(500).json({
            sucesso: false,
            mensagem: "Erro ao cadastrar empresa e setores."
        });

    } finally {
        if (conexao) {
            conexao.release();
        }
    }
});


app.get("/empresas/:id/detalhes", verificarAdm, (req, res) => {
    const empresaId = Number(req.params.id);

    if (!Number.isInteger(empresaId) || empresaId <= 0) {
        return res.status(400).json({ sucesso: false, mensagem: "ID da empresa inválido." });
    }

    db.query(
        "SELECT id, empresa FROM empresas WHERE id = ?",
        [empresaId],
        (erro, empresas) => {
            if (erro) {
                console.error("Erro ao buscar empresa:", erro);
                return res.status(500).json({ sucesso: false, mensagem: "Erro ao buscar empresa." });
            }

            if (empresas.length === 0) {
                return res.status(404).json({ sucesso: false, mensagem: "Empresa não encontrada." });
            }

            db.query(
                "SELECT id, setor FROM setores WHERE empresa_id = ? ORDER BY setor ASC",
                [empresaId],
                (erroSetores, setores) => {
                    if (erroSetores) {
                        console.error("Erro ao buscar setores:", erroSetores);
                        return res.status(500).json({ sucesso: false, mensagem: "Erro ao buscar setores." });
                    }

                    db.query(
                        "SELECT id, nome, usuario, perfil FROM usuarios WHERE empresa_id = ? ORDER BY nome ASC",
                        [empresaId],
                        (erroUsuarios, usuarios) => {
                            if (erroUsuarios) {
                                console.error("Erro ao buscar usuários:", erroUsuarios);
                                return res.status(500).json({ sucesso: false, mensagem: "Erro ao buscar usuários." });
                            }

                            res.json({
                                sucesso: true,
                                empresa: empresas[0].empresa,
                                setores,
                                usuarios
                            });
                        }
                    );
                }
            );
        }
    );
});


app.put("/empresas/:id", verificarAdm, async (req, res) => {
    const empresaId = Number(req.params.id);
    const { empresa } = req.body;

    if (!Number.isInteger(empresaId) || empresaId <= 0) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "ID da empresa inválido."
        });
    }

    if (typeof empresa !== "string" || !empresa.trim()) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Informe o nome da empresa."
        });
    }

    try {
        // Confirma que a empresa existe
        const [empresas] = await db.promise().query(
            "SELECT id FROM empresas WHERE id = ?",
            [empresaId]
        );

        if (empresas.length === 0) {
            return res.status(404).json({
                sucesso: false,
                mensagem: "Empresa não encontrada."
            });
        }

        // Atualiza o nome
        await db.promise().query(
            "UPDATE empresas SET empresa = ? WHERE id = ?",
            [empresa.trim(), empresaId]
        );

        return res.json({
            sucesso: true,
            mensagem: "Empresa atualizada com sucesso!"
        });

    } catch (erro) {
        console.error("Erro ao atualizar empresa:", erro);

        if (erro.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                sucesso: false,
                mensagem: "Já existe uma empresa com esse nome."
            });
        }

        return res.status(500).json({
            sucesso: false,
            mensagem: "Erro ao atualizar empresa."
        });
    }
});


app.delete("/empresas/:id", verificarAdm, async (req, res) => {
    const empresaId = Number(req.params.id);

    if (!Number.isInteger(empresaId) || empresaId <= 0) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "ID da empresa inválido."
        });
    }

    let conexao;
    let transacaoIniciada = false;

    try {
        conexao = await db.promise().getConnection();

        await conexao.beginTransaction();
        transacaoIniciada = true;

        // Verifica se a empresa existe
        const [empresas] = await conexao.query(
            "SELECT id FROM empresas WHERE id = ? FOR UPDATE",
            [empresaId]
        );

        if (empresas.length === 0) {
            const erro = new Error("Empresa não encontrada.");
            erro.status = 404;
            throw erro;
        }

        // Remove os vínculos entre pendências
        await conexao.query(
            `DELETE FROM pendencias_bloqueadas
             WHERE pendencia_id IN (
                 SELECT id FROM pendencias WHERE empresa_id = ?
             )
             OR pendencia_bloqueada_id IN (
                 SELECT id FROM pendencias WHERE empresa_id = ?
             )`,
            [empresaId, empresaId]
        );

        // Remove os vínculos entre pendências e setores
        await conexao.query(
            `DELETE FROM pendencias_setores
             WHERE pendencia_id IN (
                 SELECT id FROM pendencias WHERE empresa_id = ?
             )`,
            [empresaId]
        );

        // Remove as pendências
        await conexao.query(
            "DELETE FROM pendencias WHERE empresa_id = ?",
            [empresaId]
        );

        // Remove os vínculos entre projetos e setores
        await conexao.query(
            `DELETE FROM projetos_setores
             WHERE projeto_id IN (
                 SELECT id FROM projetos WHERE empresa_id = ?
             )`,
            [empresaId]
        );

        // Remove os arquivos registrados nos projetos
        await conexao.query(
            `DELETE FROM projetos_arquivos
             WHERE projeto_id IN (
                 SELECT id FROM projetos WHERE empresa_id = ?
             )`,
            [empresaId]
        );

        // Remove os projetos
        await conexao.query(
            "DELETE FROM projetos WHERE empresa_id = ?",
            [empresaId]
        );

        // Remove os vínculos entre eventos e setores
        await conexao.query(
            `DELETE FROM eventos_setores
             WHERE evento_id IN (
                 SELECT id FROM eventos WHERE empresa_id = ?
             )`,
            [empresaId]
        );

        // Remove os eventos
        await conexao.query(
            "DELETE FROM eventos WHERE empresa_id = ?",
            [empresaId]
        );

        // Remove as investigações/incidentes
        await conexao.query(
            "DELETE FROM incidentes WHERE empresa_id = ?",
            [empresaId]
        );

        // Remove as publicações da empresa
        await conexao.query(
            `DELETE FROM publicacoes
             WHERE usuario_id IN (
                 SELECT id FROM usuarios WHERE empresa_id = ?
             )`,
            [empresaId]
        );

        // Remove as preferências dos usuários
        await conexao.query(
            `DELETE FROM preferencias_usuario
             WHERE usuario_id IN (
                 SELECT id FROM usuarios WHERE empresa_id = ?
             )`,
            [empresaId]
        );

        // Remove os usuários
        await conexao.query(
            "DELETE FROM usuarios WHERE empresa_id = ?",
            [empresaId]
        );

        // Remove os setores
        await conexao.query(
            "DELETE FROM setores WHERE empresa_id = ?",
            [empresaId]
        );

        // Por último, remove a empresa
        await conexao.query(
            "DELETE FROM empresas WHERE id = ?",
            [empresaId]
        );

        await conexao.commit();
        transacaoIniciada = false;

        return res.json({
            sucesso: true,
            mensagem: "Empresa e seus registros foram excluídos com sucesso!"
        });

    } catch (erro) {
        if (conexao && transacaoIniciada) {
            await conexao.rollback();
        }

        console.error("Erro ao excluir empresa:", erro);

        return res.status(erro.status || 500).json({
            sucesso: false,
            mensagem: erro.status
                ? erro.message
                : "Erro ao excluir empresa e seus registros."
        });

    } finally {
        if (conexao) {
            conexao.release();
        }
    }
});

app.get("/setores-empresa", (req, res) => {
    if (!req.session.usuario) {
        return res.status(401).json({
            sucesso: false,
            mensagem: "Usuário não autenticado."
        });
    }

    const empresaId = req.session.usuario.empresa_id;

    const sql = `
        SELECT id, setor
        FROM setores
        WHERE empresa_id = ?
        ORDER BY setor ASC
    `;

    db.query(sql, [empresaId], (erro, resultados) => {
        if (erro) {
            console.error("Erro ao buscar setores:", erro);

            return res.status(500).json({
                sucesso: false,
                mensagem: "Erro ao carregar setores."
            });
        }

        res.json({
            sucesso: true,
            setores: resultados
        });
    });
});

app.get("/empresas/:id/setores", verificarAdminOuAdminEmpresa, (req, res) => {
    const empresaId = req.params.id;
    const usuario = req.session.usuario;

    // Se for admin da empresa, garante que ele só consulte os setores da própria empresa
    if (usuario.perfil === "admin_empresa" && Number(empresaId) !== Number(usuario.empresa_id)) {
        return res.status(403).json({ sucesso: false, mensagem: "Acesso não autorizado." });
    }

    const sql = `
        SELECT id, setor
        FROM setores
        WHERE empresa_id = ?
        ORDER BY setor ASC
    `;

    db.query(sql, [empresaId], (erro, resultados) => {
        if (erro) {
            console.error("Erro ao buscar setores:", erro);
            return res.status(500).json({ sucesso: false, mensagem: "Erro ao buscar setores." });
        }

        res.json({
            sucesso: true,
            setores: resultados
        });
    });
});

app.get("/cadastro-setor", verificarAdminOuAdminEmpresa, (req, res) => {
    const usuario = req.session.usuario;
    const LIMITE = 15;
    const paginaAtual = Math.max(1, parseInt(req.query.page, 10) || 1);
    const busca = (req.query.busca || "").trim();
    const offset = (paginaAtual - 1) * LIMITE;
    const filtro = busca ? `%${busca}%` : null;

    const isEmpresaAdmin = usuario.perfil === "admin_empresa";
    const empresaIdLogada = usuario.empresa_id;

    const sqlEmpresas = isEmpresaAdmin
        ? "SELECT id, empresa FROM empresas WHERE id = ?"
        : "SELECT id, empresa FROM empresas ORDER BY empresa";
    const paramsEmpresas = isEmpresaAdmin ? [empresaIdLogada] : [];

    db.query(sqlEmpresas, paramsEmpresas, (erro, empresas) => {
        if (erro) {
            console.error("Erro ao buscar empresas:", erro);
            return res.status(500).send("Erro ao carregar empresas.");
        }

        let sqlCount, paramsCount, sqlLista, paramsLista;

        if (isEmpresaAdmin) {
            sqlCount = filtro
                ? "SELECT COUNT(*) AS total FROM setores s INNER JOIN empresas e ON e.id = s.empresa_id WHERE s.empresa_id = ? AND (s.setor LIKE ? OR e.empresa LIKE ?)"
                : "SELECT COUNT(*) AS total FROM setores WHERE empresa_id = ?";
            paramsCount = filtro ? [empresaIdLogada, filtro, filtro] : [empresaIdLogada];

            sqlLista = `
                SELECT s.id, s.setor, s.empresa_id, e.empresa
                FROM setores s
                INNER JOIN empresas e ON e.id = s.empresa_id
                WHERE s.empresa_id = ? ${filtro ? "AND (s.setor LIKE ? OR e.empresa LIKE ?)" : ""}
                ORDER BY e.empresa ASC, s.setor ASC
                LIMIT ? OFFSET ?
            `;
            paramsLista = filtro ? [empresaIdLogada, filtro, filtro, LIMITE, offset] : [empresaIdLogada, LIMITE, offset];
        } else {
            sqlCount = filtro
                ? "SELECT COUNT(*) AS total FROM setores s INNER JOIN empresas e ON e.id = s.empresa_id WHERE s.setor LIKE ? OR e.empresa LIKE ?"
                : "SELECT COUNT(*) AS total FROM setores";
            paramsCount = filtro ? [filtro, filtro] : [];

            sqlLista = `
                SELECT s.id, s.setor, s.empresa_id, e.empresa
                FROM setores s
                INNER JOIN empresas e ON e.id = s.empresa_id
                ${filtro ? "WHERE s.setor LIKE ? OR e.empresa LIKE ?" : ""}
                ORDER BY e.empresa ASC, s.setor ASC
                LIMIT ? OFFSET ?
            `;
            paramsLista = filtro ? [filtro, filtro, LIMITE, offset] : [LIMITE, offset];
        }

        db.query(sqlCount, paramsCount, (erroCount, resCount) => {
            if (erroCount) {
                console.error("Erro ao contar setores:", erroCount);
                return res.status(500).send("Erro ao carregar setores.");
            }

            const total = resCount[0].total;
            const totalPaginas = Math.max(1, Math.ceil(total / LIMITE));

            db.query(sqlLista, paramsLista, (erroLista, setores) => {
                if (erroLista) {
                    console.error("Erro ao listar setores:", erroLista);
                    return res.status(500).send("Erro ao carregar setores.");
                }

                res.render("cadastro-setor", {
                    usuario,
                    empresas,
                    setores,
                    paginaAtual,
                    totalPaginas,
                    total,
                    busca
                });
            });
        });
    });
});


app.post("/cadastro-setor", verificarAdminOuAdminEmpresa, async (req, res) => {
    const usuarioLogado = req.session.usuario;
    let { empresa_id, setor } = req.body;

    // Valida o nome do setor
    if (typeof setor !== "string" || !setor.trim()) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Informe um nome válido para o setor."
        });
    }

    // Admin da empresa só pode cadastrar setores na própria empresa
    if (usuarioLogado.perfil === "admin_empresa") {
        empresa_id = usuarioLogado.empresa_id;
    }

    const empresaId = Number(empresa_id);

    if (!Number.isInteger(empresaId) || empresaId <= 0) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Selecione uma empresa válida."
        });
    }

    try {
        // Verifica se a empresa existe
        const [empresas] = await db.promise().query(
            "SELECT id FROM empresas WHERE id = ?",
            [empresaId]
        );

        if (empresas.length === 0) {
            return res.status(404).json({
                sucesso: false,
                mensagem: "Empresa não encontrada."
            });
        }

        // Cadastra o setor
        await db.promise().query(
            "INSERT INTO setores (setor, empresa_id) VALUES (?, ?)",
            [setor.trim(), empresaId]
        );

        return res.json({
            sucesso: true,
            mensagem: "Setor cadastrado com sucesso!"
        });

    } catch (erro) {
        console.error("Erro ao cadastrar setor:", erro);

        return res.status(500).json({
            sucesso: false,
            mensagem: "Erro interno ao cadastrar setor."
        });
    }
});



// Detalhes de um setor
app.get("/setores/:id/detalhes", verificarAdminOuAdminEmpresa, (req, res) => {
    const id = Number(req.params.id);
    const usuarioLogado = req.session.usuario;

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "ID do setor inválido."
        });
    }

    let sql = `
        SELECT
            s.id,
            s.setor,
            s.empresa_id,
            e.empresa
        FROM setores s
        INNER JOIN empresas e ON e.id = s.empresa_id
        WHERE s.id = ?
    `;

    const parametros = [id];

    // Admin da empresa só pode consultar setores da própria empresa
    if (usuarioLogado.perfil === "admin_empresa") {
        sql += " AND s.empresa_id = ?";
        parametros.push(usuarioLogado.empresa_id);
    }

    db.query(sql, parametros, (erro, resultados) => {
        if (erro) {
            console.error("Erro ao buscar setor:", erro);

            return res.status(500).json({
                sucesso: false,
                mensagem: "Erro ao buscar setor."
            });
        }

        if (resultados.length === 0) {
            return res.status(404).json({
                sucesso: false,
                mensagem: "Setor não encontrado ou sem permissão para visualizá-lo."
            });
        }

        return res.json({
            sucesso: true,
            ...resultados[0]
        });
    });
});


app.put("/setores/:id", verificarAdminOuAdminEmpresa, async (req, res) => {
    const id = Number(req.params.id);
    const usuarioLogado = req.session.usuario;
    let { setor, empresa_id } = req.body;

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "ID do setor inválido."
        });
    }

    if (typeof setor !== "string" || !setor.trim()) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Informe o nome do setor."
        });
    }

    // Admin da empresa só pode alterar setores da própria empresa
    if (usuarioLogado.perfil === "admin_empresa") {
        empresa_id = usuarioLogado.empresa_id;
    }

    const empresaId = Number(empresa_id);

    if (!Number.isInteger(empresaId) || empresaId <= 0) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Empresa inválida."
        });
    }

    try {
        // Verifica se o setor existe e identifica sua empresa atual
        let sqlSetor = `
            SELECT id, empresa_id
            FROM setores
            WHERE id = ?
        `;
        const parametrosSetor = [id];

        if (usuarioLogado.perfil === "admin_empresa") {
            sqlSetor += " AND empresa_id = ?";
            parametrosSetor.push(usuarioLogado.empresa_id);
        }

        const [setores] = await db.promise().query(
            sqlSetor,
            parametrosSetor
        );

        if (setores.length === 0) {
            return res.status(404).json({
                sucesso: false,
                mensagem: "Setor não encontrado ou sem permissão para alterá-lo."
            });
        }

        // Verifica se a empresa de destino existe
        const [empresas] = await db.promise().query(
            "SELECT id FROM empresas WHERE id = ?",
            [empresaId]
        );

        if (empresas.length === 0) {
            return res.status(404).json({
                sucesso: false,
                mensagem: "Empresa não encontrada."
            });
        }

        // Atualiza o setor
        await db.promise().query(
            `UPDATE setores
             SET setor = ?, empresa_id = ?
             WHERE id = ?`,
            [setor.trim(), empresaId, id]
        );

        return res.json({
            sucesso: true,
            mensagem: "Setor atualizado com sucesso!"
        });

    } catch (erro) {
        if (erro.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                sucesso: false,
                mensagem: "Já existe um setor com esse nome nessa empresa."
            });
        }

        console.error("Erro ao atualizar setor:", erro);

        return res.status(500).json({
            sucesso: false,
            mensagem: "Erro ao atualizar setor."
        });
    }
});



app.delete("/setores/:id", verificarAdminOuAdminEmpresa, async (req, res) => {
    const id = Number(req.params.id);
    const usuarioLogado = req.session.usuario;

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "ID do setor inválido."
        });
    }

    let conexao;

    try {
        conexao = await db.promise().getConnection();

        await conexao.beginTransaction();

        // Verifica se o setor existe e se pertence à empresa autorizada
        let sqlSetor = `
            SELECT id, empresa_id
            FROM setores
            WHERE id = ?
        `;

        const parametrosSetor = [id];

        if (usuarioLogado.perfil === "admin_empresa") {
            sqlSetor += " AND empresa_id = ?";
            parametrosSetor.push(usuarioLogado.empresa_id);
        }

        const [setores] = await conexao.query(
            sqlSetor,
            parametrosSetor
        );

        if (setores.length === 0) {
            throw Object.assign(
                new Error("Setor não encontrado ou sem permissão para excluí-lo."),
                { status: 404 }
            );
        }

        // Verifica se existem usuários vinculados ao setor
        const [usuarios] = await conexao.query(
            "SELECT COUNT(*) AS total FROM usuarios WHERE setor_id = ?",
            [id]
        );

        if (usuarios[0].total > 0) {
            throw Object.assign(
                new Error(
                    `Não é possível excluir: há ${usuarios[0].total} usuário(s) vinculado(s) a este setor.`
                ),
                { status: 409 }
            );
        }

        // Remove os vínculos do setor com as pendências
        await conexao.query(
            "DELETE FROM pendencias_setores WHERE setor_id = ?",
            [id]
        );

        // Remove os vínculos do setor com os eventos
        await conexao.query(
            "DELETE FROM eventos_setores WHERE setor_id = ?",
            [id]
        );

        // Remove os vínculos do setor com os projetos
        await conexao.query(
            "DELETE FROM projetos_setores WHERE setor_id = ?",
            [id]
        );

        // Exclui o setor
        const [resultado] = await conexao.query(
            "DELETE FROM setores WHERE id = ? AND empresa_id = ?",
            [id, setores[0].empresa_id]
        );

        if (resultado.affectedRows === 0) {
            throw Object.assign(
                new Error("Não foi possível encontrar o setor para exclusão."),
                { status: 404 }
            );
        }

        await conexao.commit();

        return res.json({
            sucesso: true,
            mensagem: "Setor excluído com sucesso!"
        });

    } catch (erro) {
        if (conexao) {
            await conexao.rollback();
        }

        console.error("Erro ao excluir setor:", erro);

        return res.status(erro.status || 500).json({
            sucesso: false,
            mensagem: erro.status
                ? erro.message
                : "Erro interno ao excluir setor."
        });

    } finally {
        if (conexao) {
            conexao.release();
        }
    }
});

app.get("/admin", verificarAdm, (req, res) => {
   
    const sqlEmpresas = "SELECT COUNT(*) AS total FROM empresas";
    const sqlSetores = "SELECT COUNT(*) AS total FROM setores";

    const sqlListaEmpresas = `
        SELECT
            e.id,
            e.empresa,
            COUNT(DISTINCT s.id) AS total_setores,
            COUNT(DISTINCT u.id) AS total_usuarios
        FROM empresas e
        LEFT JOIN setores s ON s.empresa_id = e.id
        LEFT JOIN usuarios u ON u.empresa_id = e.id
        GROUP BY e.id, e.empresa
        ORDER BY e.empresa ASC
    `;

    db.query(sqlEmpresas, (erroEmpresas, resultadoEmpresas) => {

        if(erroEmpresas) {
            console.error("Erro ao constar empresas:", erroEmpresas);
            return res.status(500).send("Erro ao carregar dados no painel.");
        }

        db.query(sqlSetores, (erroSetores, resultadoSetores) => {

            if(erroSetores) {
                console.error("Erro ao contar setores", erroSetores);
                return res.status(500).send("Erro ao carregadar dados no painel.");
            }

            db.query(sqlListaEmpresas, (erroLista, resultadoLista) => {
                if(erroLista) {
                    console.error("Erro ao listar empresas:", erroLista);
                    return res.status(500).send("Erro ao carregar empresas.");
                }

                res.render("admin", {
                    usuario: req.session.usuario,
                    totalEmpresas: resultadoEmpresas[0].total,
                    totalSetores: resultadoSetores[0].total,
                    empresas: resultadoLista
                });
            });

        });

    });

});

app.get("/dashboard", verificarLogin, (req, res) => {
    if (req.session.usuario.perfil === 'administrador') {
        return res.redirect("/admin");
    }

    const usuarioId = req.session.usuario.id;   

    const sql = `
    SELECT 
        usuarios.id,
        usuarios.nome,
        usuarios.usuario,
        usuarios.sigla,
        usuarios.perfil,
        usuarios.empresa_id,
        usuarios.setor_id,
        empresas.empresa AS empresa,
        setores.setor AS setor
    FROM usuarios
    LEFT JOIN empresas 
        ON usuarios.empresa_id = empresas.id
    LEFT JOIN setores 
        ON usuarios.setor_id = setores.id
    WHERE usuarios.id = ?;
    `;

    db.query(sql, [usuarioId], (erro, resultados) => {

        if(erro) {
            console.error("Erro ao buscar informações no banco de dados!", erro);
            return res.status(500).send("Erro ao carregar dashboard");
        }

        if(resultados.length === 0) {
            return res.status(404).send("Usuário não encontrado.");
        }

        const dadosUsuario = resultados[0];

        const sqlPendencias = `
            SELECT
                p.id,
                p.titulo,
                p.prazo,
                p.impacto,
                p.status,
                GROUP_CONCAT(
                    DISTINCT s.setor
                    ORDER BY s.setor
                    SEPARATOR ', '
                ) AS setores_responsaveis

            FROM pendencias p

            LEFT JOIN pendencias_setores ps
                ON p.id = ps.pendencia_id

            LEFT JOIN setores s
                ON ps.setor_id = s.id

            WHERE p.empresa_id = ?
            AND p.status = 'pendente'

            AND (
                ? = 'admin_empresa'

                OR p.usuario_id = ?

                OR NOT EXISTS (
                    SELECT 1
                    FROM pendencias_setores ps2
                    WHERE ps2.pendencia_id = p.id
                )

                OR EXISTS (
                    SELECT 1
                    FROM pendencias_setores ps3
                    WHERE ps3.pendencia_id = p.id
                    AND ps3.setor_id = ?
                )
            )

            GROUP BY p.id
            ORDER BY p.prazo ASC
            LIMIT 3
        `;

        db.query(
            sqlPendencias,
            [
                dadosUsuario.empresa_id,
                dadosUsuario.perfil,
                dadosUsuario.id,
                dadosUsuario.setor_id
            ],
            (erroP, pendencias) => {

                if (erroP) {
                    console.error("Erro ao buscar próximas pendências:", erroP);
                    return res.status(500).send("Erro ao carregar pendências.");
                }

        res.render("dashboard", {
            usuario: dadosUsuario,
            pendencias: pendencias
        });

    });

    });
});

app.get("/publicacoes", (req, res) => {
    if (!req.session.usuario) {
        return res.status(401).json({
            sucesso: false,
            mensagem: "Usuário não autenticado."
        });
    }

    const empresaId = req.session.usuario.empresa_id;

    const { setorId, tipo } = req.query;

    let sql = `
        SELECT
            p.id,
            p.usuario_id,
            p.conteudo,
            p.tipo,
            p.criada_em,
            p.atualizado_em,
            u.nome AS autor_nome,
            u.sigla,
            u.setor_id,
            s.setor AS setor_nome
        FROM publicacoes p
        INNER JOIN usuarios u ON p.usuario_id = u.id
        LEFT JOIN setores s ON u.setor_id = s.id
        WHERE u.empresa_id = ?
    `;

    const parametros = [empresaId];

    if (setorId && setorId !== "todos") {
        sql += " AND u.setor_id = ?";
        parametros.push(Number(setorId));
    }

    if (tipo && tipo !== "todos") {
        sql += " AND p.tipo = ?";
        parametros.push(tipo);
    }

    sql += " ORDER BY p.criada_em DESC";

    db.query(sql, parametros, (erro, resultados) => {
        if (erro) {
            console.error("Erro ao buscar publicações:", erro);

            return res.status(500).json({
                sucesso: false,
                mensagem: "Erro ao carregar publicações."
            });
        }

        res.json({
            sucesso: true,
            publicacoes: resultados
        });
    });
});

app.post("/publicacoes", (req, res) => {

    const { conteudo, tipo } = req.body;

    const tiposPermitidos = [
        "Aviso",
        "Agendamento",
        "Comunicado",
        "Atualização"
    ];

    if (!conteudo || !conteudo.trim()) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "O conteúdo da publicação é obrigatório."
        });
    }

    if (!tiposPermitidos.includes(tipo)) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Categoria inválida."
        });
    }

    const usuarioId = req.session.usuario.id;

    const sql = `
        INSERT INTO publicacoes
        (usuario_id, conteudo, tipo)
        VALUES (?, ?, ?)
    `;

    db.query(
        sql,
        [usuarioId, conteudo, tipo],
        (erro, resultado) => {

            if (erro) {
                console.error("Erro ao criar publicação:", erro);

                return res.status(500).json({
                    sucesso: false,
                    mensagem: "Erro ao publicar."
                });
            }

            res.json({
                sucesso: true,
                mensagem: "Publicação criada com sucesso!"
            });
        }
    );
});

app.put("/publicacoes/:id", (req, res) => {
    if (!req.session.usuario) {
        return res.status(401).json({
            sucesso: false,
            mensagem: "Faça login para continuar."
        });
    }

    const publicacaoId = Number(req.params.id);
    const usuarioId = req.session.usuario.id;
    const { conteudo, tipo } = req.body;

    const tiposPermitidos = [
        "Aviso",
        "Agendamento",
        "Comunicado",
        "Atualização"
    ];

    if (!Number.isInteger(publicacaoId) || publicacaoId <= 0) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Publicação inválida."
        });
    }

    if (typeof conteudo !== "string" || !conteudo.trim()) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "O conteúdo não pode ficar vazio."
        });
    }

    if (!tiposPermitidos.includes(tipo)) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Categoria inválida."
        });
    }

    const sql = `
        UPDATE publicacoes
        SET conteudo = ?, tipo = ?, atualizado_em = CURRENT_TIMESTAMP
        WHERE id = ? AND usuario_id = ?
    `;

    db.query(
        sql,
        [conteudo.trim(), tipo, publicacaoId, usuarioId],
        (erro, resultado) => {
            if (erro) {
                console.error("Erro ao editar publicação:", erro);

                return res.status(500).json({
                    sucesso: false,
                    mensagem: "Erro ao editar publicação."
                });
            }

            if (resultado.affectedRows === 0) {
                return res.status(404).json({
                    sucesso: false,
                    mensagem: "Publicação não encontrada ou você não tem permissão para editá-la."
                });
            }

            res.json({
                sucesso: true,
                mensagem: "Publicação atualizada com sucesso!"
            });
        }
    );
});

app.delete("/publicacoes/:id", (req, res) => {
    if (!req.session.usuario) {
        return res.status(401).json({
            sucesso: false,
            mensagem: "Faça login para continuar."
        });
    }

    const publicacaoId = Number(req.params.id);
    const usuarioId = req.session.usuario.id;

    if (!Number.isInteger(publicacaoId) || publicacaoId <= 0) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Publicação inválida."
        });
    }

    const sql = `
        DELETE FROM publicacoes
        WHERE id = ? AND usuario_id = ?
    `;

    db.query(
        sql,
        [publicacaoId, usuarioId],
        (erro, resultado) => {
            if (erro) {
                console.error("Erro ao excluir publicação:", erro);

                return res.status(500).json({
                    sucesso: false,
                    mensagem: "Erro ao excluir publicação."
                });
            }

            if (resultado.affectedRows === 0) {
                return res.status(404).json({
                    sucesso: false,
                    mensagem: "Publicação não encontrada ou você não tem permissão para excluí-la."
                });
            }

            res.json({
                sucesso: true,
                mensagem: "Publicação excluída com sucesso!"
            });
        }
    );
});

app.get("/calendario", verificarLogin, (req, res) => {
    if (req.session.usuario.perfil === 'administrador') return res.redirect("/admin");
    const usuarioId = req.session.usuario.id;

    const sqlUsuario = `SELECT usuarios.*, empresas.empresa AS empresa, setores.setor AS setor FROM usuarios LEFT JOIN empresas ON usuarios.empresa_id = empresas.id LEFT JOIN setores ON usuarios.setor_id = setores.id WHERE usuarios.id = ?`;

    db.query(sqlUsuario, [usuarioId], (erro, resultados) => {
        if (erro || resultados.length === 0) return res.redirect("/logout");
        const dadosUsuario = resultados[0];

        db.query("SELECT id, setor FROM setores WHERE empresa_id = ?", [dadosUsuario.empresa_id], (erroS, setores) => {
            if (erroS) return res.status(500).send("Erro ao carregar setores.");

            db.query("SELECT id, titulo FROM projetos WHERE empresa_id = ? ORDER BY titulo", [dadosUsuario.empresa_id], (erroProj, projetos) => {
                if (erroProj) return res.status(500).send("Erro ao carregar projetos.");
                res.render("calendario", { usuario: dadosUsuario, setores: setores, perfil: req.session.usuario.perfil, projetos: projetos || [] });
            });
        });
    });
});

app.get("/eventos", verificarLogin, (req, res) => {
    const empresaId = req.session.usuario.empresa_id;
    const setorId = req.session.usuario.setor_id;
    const usuarioId = req.session.usuario.id;
    const perfil = req.session.usuario.perfil;

    let sql = `
        SELECT e.id, e.titulo AS title, REPLACE(e.data_inicio, ' ', 'T') AS start, REPLACE(e.data_fim, ' ', 'T') AS end,
        e.descricao, e.usuario_id, e.concluido, e.projeto_id, p.titulo AS projeto_titulo,
        (SELECT GROUP_CONCAT(s.setor SEPARATOR ', ') 
         FROM eventos_setores es 
         JOIN setores s ON es.setor_id = s.id 
         WHERE es.evento_id = e.id) AS setores_nomes
        FROM eventos e
        LEFT JOIN projetos p ON e.projeto_id = p.id
        WHERE e.empresa_id = ?
    `;
    let params = [empresaId];

    if (perfil !== 'admin_empresa') {
        sql += ` AND (e.usuario_id = ? OR e.id IN (SELECT evento_id FROM eventos_setores WHERE setor_id = ?) OR e.id NOT IN (SELECT evento_id FROM eventos_setores))`;
        params.push(usuarioId, setorId);
    }

    db.query(sql, params, (erro, resultados) => {
        if (erro) return res.status(500).json({ erro: "Erro ao buscar eventos." });

        const eventosFormatados = resultados.map(evento => ({
            id: evento.id, title: evento.title, start: evento.start, end: evento.end,
            extendedProps: {
                descricao: evento.descricao, usuario_id: evento.usuario_id, concluido: Boolean(evento.concluido),
                projeto_id: evento.projeto_id, projeto_titulo: evento.projeto_titulo,
                setores_nomes: evento.setores_nomes || 'Todos os setores'
            }
        }));
        res.json(eventosFormatados);
    });
});

app.post("/eventos", verificarLogin, (req, res) => {
    const { titulo, data_inicio, data_fim, descricao, setores, projeto_id } = req.body;
    const usuarioId = req.session.usuario.id;
    const empresaId = req.session.usuario.empresa_id;
    const setorUsuarioLogado = req.session.usuario.setor_id;
    const perfil = req.session.usuario.perfil;
    const projId = projeto_id ? Number(projeto_id) : null;

    if (!titulo || !data_inicio || !data_fim) return res.status(400).json({ sucesso: false });

    let setoresEscolhidos = setores || [];
    if (perfil === 'funcionario' && setoresEscolhidos.length === 0) setoresEscolhidos.push(setorUsuarioLogado);

    const sqlEvento = `INSERT INTO eventos (usuario_id, empresa_id, titulo, data_inicio, data_fim, descricao, projeto_id) VALUES (?, ?, ?, ?, ?, ?, ?)`;

    db.query(sqlEvento, [usuarioId, empresaId, titulo, data_inicio, data_fim, descricao, projId], (erro, resultado) => {
        if (erro) return res.status(500).json({ sucesso: false });

        const eventoId = resultado.insertId;
        if (setoresEscolhidos.length > 0) {
            db.query("INSERT INTO eventos_setores (evento_id, setor_id) VALUES ?", [setoresEscolhidos.map(s => [eventoId, s])], (erroS) => {
                if (erroS) return res.status(500).json({ sucesso: false });
                res.json({ sucesso: true });
            });
        } else res.json({ sucesso: true });
    });
});

app.delete("/eventos/:id", verificarLogin, (req, res) => {
    const eventoId = req.params.id;
    const usuarioId = req.session.usuario.id;
    const perfil = req.session.usuario.perfil;

    const sqlVerifica = "SELECT usuario_id FROM eventos WHERE id = ?";
    db.query(sqlVerifica, [eventoId], (erro, resultados) => {
        if (erro || resultados.length === 0) return res.status(404).json({ sucesso: false, mensagem: "Evento não encontrado." });

        if (perfil !== 'admin_empresa' && resultados[0].usuario_id !== usuarioId) {
            return res.status(403).json({ sucesso: false, mensagem: "Você não tem permissão para excluir este evento." });
        }

        const sqlDelete = "DELETE FROM eventos WHERE id = ?";
        db.query(sqlDelete, [eventoId], (erroDelete) => {
            if (erroDelete) return res.status(500).json({ sucesso: false, mensagem: "Erro ao excluir." });
            res.json({ sucesso: true });
        });
    });
});

app.put("/eventos/:id", verificarLogin, (req, res) => {
    const eventoId = req.params.id;
    const { titulo, data_inicio, data_fim, descricao, setores, projeto_id } = req.body;
    const usuarioId = req.session.usuario.id;
    const perfil = req.session.usuario.perfil;
    const projId = projeto_id ? Number(projeto_id) : null;

    db.query("SELECT usuario_id FROM eventos WHERE id = ?", [eventoId], (erro, resultados) => {
        if (erro || resultados.length === 0) return res.status(404).json({ sucesso: false });
        if (perfil !== 'admin_empresa' && resultados[0].usuario_id !== usuarioId) return res.status(403).json({ sucesso: false });

        const sqlUpdate = "UPDATE eventos SET titulo = ?, data_inicio = ?, data_fim = ?, descricao = ?, projeto_id = ? WHERE id = ?";
        db.query(sqlUpdate, [titulo, data_inicio, data_fim, descricao, projId, eventoId], (erroUpdate) => {
            if (erroUpdate) return res.status(500).json({ sucesso: false });

            db.query("DELETE FROM eventos_setores WHERE evento_id = ?", [eventoId], () => {
                if (setores && setores.length > 0) {
                    db.query("INSERT INTO eventos_setores (evento_id, setor_id) VALUES ?", [setores.map(s => [eventoId, s])], () => res.json({ sucesso: true }));
                } else res.json({ sucesso: true });
            });
        });
    });
});

app.patch("/eventos/:id/concluir", verificarLogin, (req, res) => {
    const eventoId = req.params.id;
    const concluido = req.body.concluido;
    const empresaId = req.session.usuario.empresa_id;

    if (typeof concluido !== "boolean") {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Status de conclusão inválido."
        });
    }

    const sql = `
        UPDATE eventos
        SET concluido = ?
        WHERE id = ? AND empresa_id = ?
    `;

    db.query(sql, [concluido, eventoId, empresaId], (erro, resultado) => {
        if (erro) {
            console.error("Erro ao atualizar conclusão:", erro);

            return res.status(500).json({
                sucesso: false,
                mensagem: "Erro ao atualizar o evento."
            });
        }

        if (resultado.affectedRows === 0) {
            return res.status(404).json({
                sucesso: false,
                mensagem: "Evento não encontrado."
            });
        }

        res.json({ sucesso: true });
    });
});

app.get("/agenda-geral", verificarLogin, (req, res) => {
    const empresaId = req.session.usuario.empresa_id;
    const setorId = req.session.usuario.setor_id;
    const usuarioId = req.session.usuario.id;
    const perfil = req.session.usuario.perfil;

    let sql;
    let params = [];

    const campos = `
        SELECT
            e.id,
            e.titulo AS title,
            DATE_FORMAT(e.data_inicio, '%Y-%m-%dT%H:%i:%s') AS start,
            DATE_FORMAT(e.data_fim, '%Y-%m-%dT%H:%i:%s') AS end,
            e.concluido
        FROM eventos e
        WHERE e.empresa_id = ?
        AND e.data_inicio >= NOW()
    `;

    if (perfil === "admin_empresa") {
        sql = `
            ${campos}
            ORDER BY e.data_inicio ASC
            LIMIT 3
        `;

        params = [empresaId];

    } else {
        sql = `
            ${campos}
            AND (
                e.usuario_id = ?
                OR e.id IN (
                    SELECT evento_id
                    FROM eventos_setores
                    WHERE setor_id = ?
                )
                OR e.id NOT IN (
                    SELECT evento_id
                    FROM eventos_setores
                )
            )
            ORDER BY e.data_inicio ASC
            LIMIT 3
        `;

        params = [empresaId, usuarioId, setorId];
    }

    db.query(sql, params, (erro, resultados) => {
        if (erro) {
            console.error("Erro ao buscar agenda geral:", erro);

            return res.status(500).json({
                erro: "Erro ao carregar a agenda geral."
            });
        }

        const eventosFormatados = resultados.map(evento => ({
            ...evento,
            concluido: Boolean(evento.concluido)
        }));

        res.json(eventosFormatados);
    });
});

// Abrir páginas de Modal
app.get("/acompanhamentos", verificarLogin, (req, res) => {
    if (req.session.usuario.perfil === 'administrador') return res.redirect("/admin");

    const usuarioId = req.session.usuario.id;
    const empresaId = req.session.usuario.empresa_id;
    const setorId = req.session.usuario.setor_id;

    const sqlUsuario = `SELECT usuarios.id, usuarios.nome, usuarios.sigla, usuarios.perfil, usuarios.setor_id, empresas.empresa AS empresa, setores.setor AS setor FROM usuarios LEFT JOIN empresas ON usuarios.empresa_id = empresas.id LEFT JOIN setores ON usuarios.setor_id = setores.id WHERE usuarios.id = ?`;

    db.query(sqlUsuario, [usuarioId], (erro, resultados) => {
        if (erro || resultados.length === 0) return res.redirect("/logout");
        const dadosUsuario = resultados[0];

        const sqlProjetos = `
            SELECT DISTINCT p.id, p.titulo, p.descricao, p.criado_em, p.status, u.nome AS criador_nome,
                   (SELECT GROUP_CONCAT(s.setor SEPARATOR ', ') FROM projetos_setores ps JOIN setores s ON ps.setor_id = s.id WHERE ps.projeto_id = p.id) AS setores_participantes,
                   (SELECT COUNT(*) FROM pendencias WHERE projeto_id = p.id) AS pendencias_count,
                   (SELECT COUNT(*) FROM eventos WHERE projeto_id = p.id) AS eventos_count
            FROM projetos p
            INNER JOIN usuarios u ON p.usuario_id = u.id
            LEFT JOIN projetos_setores ps ON p.id = ps.projeto_id
            WHERE p.empresa_id = ? AND (p.usuario_id = ? OR ps.setor_id = ?)
            ORDER BY p.status ASC, p.criado_em DESC
        `;

        db.query(sqlProjetos, [empresaId, usuarioId, setorId], (erroP, projetos) => {
            if (erroP) return res.status(500).send("Erro ao carregar acompanhamentos.");

            db.query("SELECT id, setor FROM setores WHERE empresa_id = ? ORDER BY setor", [empresaId], (erroS, setores) => {
                if (erroS) return res.status(500).send("Erro ao carregar setores.");

                // Busca pendências e eventos disponíveis para vincular (que não estão em outros projetos ou estão neste)
                db.query("SELECT id, titulo FROM pendencias WHERE empresa_id = ? AND status = 'pendente'", [empresaId], (erroPend, pendenciasDisponiveis) => {
                    db.query("SELECT id, titulo FROM eventos WHERE empresa_id = ?", [empresaId], (erroEvt, eventosDisponiveis) => {
                        const projsComArquivos = projetos.map(proj => {
                            return new Promise((resolve) => {
                                db.query("SELECT * FROM projetos_arquivos WHERE projeto_id = ?", [proj.id], (erroA, arquivos) => {
                                    proj.arquivos = arquivos || [];
                                    resolve(proj);
                                });
                            });
                        });

                        Promise.all(projsComArquivos).then(listaFinal => {
                            res.render("acompanhamentos", { 
                                usuario: dadosUsuario, 
                                setores, 
                                projetos: listaFinal,
                                pendenciasDisponiveis: pendenciasDisponiveis || [],
                                eventosDisponiveis: eventosDisponiveis || []
                            });
                        });
                    });
                });
            });
        });
    });
});

// Criar Projeto

app.post("/acompanhamentos", verificarLogin, (req, res) => {
    upload.array("arquivos", 5)(req, res, async (err) => {
        if (err) {
            return res.status(400).json({
                sucesso: false,
                mensagem: err.message || "Erro ao enviar arquivos."
            });
        }

        const { titulo, descricao, setores, pendencias, eventos } = req.body;
        const usuarioId = req.session.usuario.id;
        const empresaId = req.session.usuario.empresa_id;
        const arquivos = req.files || [];

        if (!titulo || !titulo.trim()) {
            return res.status(400).json({
                sucesso: false,
                mensagem: "Título obrigatório."
            });
        }

        const listaSetores = setores
            ? (Array.isArray(setores) ? setores : [setores]).map(Number)
            : [];

        const listaPends = pendencias
            ? (Array.isArray(pendencias) ? pendencias : [pendencias]).map(Number)
            : [];

        const listaEvts = eventos
            ? (Array.isArray(eventos) ? eventos : [eventos]).map(Number)
            : [];

        // Valida os IDs recebidos
        const todasAsListas = [...listaSetores, ...listaPends, ...listaEvts];

        if (todasAsListas.some(id => !Number.isInteger(id) || id <= 0)) {
            return res.status(400).json({
                sucesso: false,
                mensagem: "Um ou mais IDs informados são inválidos."
            });
        }

        let conexao;

        try {
            // Obtém uma conexão exclusiva para a transação
            conexao = await db.promise().getConnection();

            await conexao.beginTransaction();

            // Verifica se todos os setores pertencem à empresa
            if (listaSetores.length > 0) {
                const [setoresValidos] = await conexao.query(
                    `SELECT id FROM setores
                     WHERE empresa_id = ?
                     AND id IN (${listaSetores.map(() => "?").join(",")})`,
                    [empresaId, ...listaSetores]
                );

                if (setoresValidos.length !== new Set(listaSetores).size) {
                    throw new Error("Um ou mais setores não pertencem à sua empresa.");
                }
            }

            // Cria o projeto
            const [resProj] = await conexao.query(
                `INSERT INTO projetos
                (empresa_id, usuario_id, titulo, descricao)
                VALUES (?, ?, ?, ?)`,
                [empresaId, usuarioId, titulo.trim(), descricao || ""]
            );

            const projId = resProj.insertId;

            // Vincula os setores ao projeto
            if (listaSetores.length > 0) {
                await conexao.query(
                    `INSERT INTO projetos_setores
                    (projeto_id, setor_id)
                    VALUES ?`,
                    [listaSetores.map(s => [projId, s])]
                );
            }

            // Registra os arquivos
            if (arquivos.length > 0) {
                await conexao.query(
                    `INSERT INTO projetos_arquivos
                    (projeto_id, nome_original, nome_salvo, tipo)
                    VALUES ?`,
                    [arquivos.map(a => [
                        projId,
                        a.originalname,
                        a.filename,
                        a.mimetype
                    ])]
                );
            }

            // Vincula as pendências ao projeto
            if (listaPends.length > 0) {
                const [resultadoPends] = await conexao.query(
                    `UPDATE pendencias
                     SET projeto_id = ?
                     WHERE id IN (${listaPends.map(() => "?").join(",")})
                     AND empresa_id = ?`,
                    [projId, ...listaPends, empresaId]
                );

                if (resultadoPends.affectedRows !== new Set(listaPends).size) {
                    throw new Error("Uma ou mais pendências não pertencem à sua empresa ou não foram encontradas.");
                }
            }

            // Vincula os eventos ao projeto
            if (listaEvts.length > 0) {
                const [resultadoEvts] = await conexao.query(
                    `UPDATE eventos
                     SET projeto_id = ?
                     WHERE id IN (${listaEvts.map(() => "?").join(",")})
                     AND empresa_id = ?`,
                    [projId, ...listaEvts, empresaId]
                );

                if (resultadoEvts.affectedRows !== new Set(listaEvts).size) {
                    throw new Error("Um ou mais eventos não pertencem à sua empresa ou não foram encontrados.");
                }
            }

            await conexao.commit();

            return res.json({
                sucesso: true,
                mensagem: "Projeto criado!"
            });

        } catch (error) {
            if (conexao) {
                await conexao.rollback();
            }

            console.error("Erro ao criar acompanhamento:", error);

            return res.status(500).json({
                sucesso: false,
                mensagem: error.message || "Erro ao criar acompanhamento."
            });

        } finally {
            if (conexao) {
                conexao.release();
            }
        }
    });
});


// Detalhes para o Modal
app.get("/acompanhamentos/:id/detalhes", verificarLogin, (req, res) => {
    const id = Number(req.params.id);
    const empresaId = req.session.usuario.empresa_id;

    db.query("SELECT * FROM projetos WHERE id = ? AND empresa_id = ?", [id, empresaId], (erro, resultados) => {
        if (erro || resultados.length === 0) return res.status(404).json({ sucesso: false });
        const projeto = resultados[0];
        
        db.query("SELECT setor_id FROM projetos_setores WHERE projeto_id = ?", [id], (erroS, setores) => {
            projeto.setores = setores.map(s => s.setor_id);
            
            db.query("SELECT id, nome_original, nome_salvo FROM projetos_arquivos WHERE projeto_id = ?", [id], (erroA, arquivos) => {
                projeto.arquivos = arquivos || [];
                
                db.query("SELECT id, titulo FROM pendencias WHERE projeto_id = ?", [id], (erroP, pendencias) => {
                    projeto.pendencias = pendencias || [];
                    db.query("SELECT id, titulo FROM eventos WHERE projeto_id = ?", [id], (erroE, eventos) => {
                        projeto.eventos = eventos || [];
                        res.json({ sucesso: true, projeto });
                    });
                });
            });
        });
    });
});

// Editar Projeto
app.put("/acompanhamentos/:id", verificarLogin, (req, res) => {
    upload.array("arquivos", 5)(req, res, async (err) => {
        if (err) return res.status(400).json({ sucesso: false });

        const projId = Number(req.params.id);
        const empresaId = req.session.usuario.empresa_id;
        const { titulo, descricao, setores, arquivosParaExcluir, pendencias, eventos } = req.body;
        const novosArquivos = req.files || [];

        if (!titulo) return res.status(400).json({ sucesso: false });

        let listaSetores = setores ? (Array.isArray(setores) ? setores : [setores]).map(Number) : [];
        let listaExcluir = arquivosParaExcluir ? JSON.parse(arquivosParaExcluir) : [];
        let listaPends = pendencias ? (Array.isArray(pendencias) ? pendencias : [pendencias]).map(Number) : [];
        let listaEvts = eventos ? (Array.isArray(eventos) ? eventos : [eventos]).map(Number) : [];

        const query = (sql, p = []) => new Promise((resolve, reject) => db.query(sql, p, (e, r) => e ? reject(e) : resolve(r)));

        db.beginTransaction(async (erroT) => {
            if (erroT) return res.status(500).json({ sucesso: false });
            try {
                await query("UPDATE projetos SET titulo = ?, descricao = ? WHERE id = ? AND empresa_id = ?", [titulo.trim(), descricao || "", projId, empresaId]);
                await query("DELETE FROM projetos_setores WHERE projeto_id = ?", [projId]);
                if (listaSetores.length > 0) await query("INSERT INTO projetos_setores (projeto_id, setor_id) VALUES ?", [listaSetores.map(s => [projId, s])]);

                // Atualiza vínculos de pendências e eventos
                await query("UPDATE pendencias SET projeto_id = NULL WHERE projeto_id = ?", [projId]);
                await query("UPDATE eventos SET projeto_id = NULL WHERE projeto_id = ?", [projId]);
                if (listaPends.length > 0) await query(`UPDATE pendencias SET projeto_id = ? WHERE id IN (${listaPends.map(() => '?').join(',')})`, [projId, ...listaPends]);
                if (listaEvts.length > 0) await query(`UPDATE eventos SET projeto_id = ? WHERE id IN (${listaEvts.map(() => '?').join(',')})`, [projId, ...listaEvts]);

                // Arquivos
                if (listaExcluir.length > 0) {
                    const placeholders = listaExcluir.map(() => '?').join(',');
                    const arquivosAntigos = await query(`SELECT nome_salvo FROM projetos_arquivos WHERE id IN (${placeholders}) AND projeto_id = ?`, [...listaExcluir, projId]);
                    await query(`DELETE FROM projetos_arquivos WHERE id IN (${placeholders}) AND projeto_id = ?`, [...listaExcluir, projId]);
                    arquivosAntigos.forEach(arq => {
                        const caminho = path.join(__dirname, "public/uploads/projetos", arq.nome_salvo);
                        if (fs.existsSync(caminho)) fs.unlinkSync(caminho);
                    });
                }

                if (novosArquivos.length > 0) {
                    await query("INSERT INTO projetos_arquivos (projeto_id, nome_original, nome_salvo, tipo) VALUES ?", [novosArquivos.map(a => [projId, a.originalname, a.filename, a.mimetype])]);
                }

                db.commit((e) => {
                    if (e) return db.rollback(() => res.status(500).json({ sucesso: false }));
                    res.json({ sucesso: true, mensagem: "Projeto atualizado!" });
                });
            } catch (error) {
                console.error(error);
                db.rollback(() => res.status(500).json({ sucesso: false, mensagem: "Erro ao editar." }));
            }
        });
    });
});

// Concluir / Reabrir Projeto
app.patch("/acompanhamentos/:id/concluir", verificarLogin, (req, res) => {
    const { status } = req.body; 
    const dataConclusao = status === 'concluido' ? 'CURRENT_TIMESTAMP' : 'NULL';
    
    const sql = `UPDATE projetos SET status = ?, concluido_em = ${dataConclusao} WHERE id = ? AND empresa_id = ?`;
    
    db.query(sql, [status, req.params.id, req.session.usuario.empresa_id], (e) => {
        if (e) return res.status(500).json({ sucesso: false });
        res.json({ sucesso: true });
    });
});

// Excluir Projeto
app.delete("/acompanhamentos/:id", verificarLogin, (req, res) => {
    const projId = req.params.id;
    const empresaId = req.session.usuario.empresa_id;
    
    db.query("SELECT nome_salvo FROM projetos_arquivos WHERE projeto_id = ?", [projId], (e, arquivos) => {
        db.query("DELETE FROM projetos WHERE id = ? AND empresa_id = ?", [projId, empresaId], (eD) => {
            if (eD) return res.status(500).json({ sucesso: false });
            if (arquivos) {
                arquivos.forEach(a => {
                    const caminho = path.join(__dirname, "public/uploads/projetos", a.nome_salvo);
                    if (fs.existsSync(caminho)) fs.unlinkSync(caminho);
                });
            }
            res.json({ sucesso: true, mensagem: "Projeto excluído!" });
        });
    });
});

app.get("/setor", verificarLogin, (req, res) => {
    if (req.session.usuario.perfil === 'administrador') {
        return res.redirect("/admin");
    }

    const usuarioId = req.session.usuario.id;

    const sql = `
        SELECT 
            usuarios.id,
            usuarios.nome,
            usuarios.usuario,
            usuarios.sigla,
            usuarios.perfil,
            empresas.empresa AS empresa,
            setores.id AS setor_id,
            setores.setor AS setor
        FROM usuarios
        LEFT JOIN empresas ON usuarios.empresa_id = empresas.id
        LEFT JOIN setores ON usuarios.setor_id = setores.id
        WHERE usuarios.id = ?
    `;

    db.query(sql, [usuarioId], (erro, resultados) => {
        if (erro) {
            console.error("Erro ao buscar dados do setor:", erro);
            return res.status(500).send("Erro ao carregar setor.");
        }

        if (resultados.length === 0) {
            return res.redirect("/logout");
        }

        const dadosUsuario = resultados[0];

        if (!dadosUsuario.setor) {
            return res.status(404).send("Setor não encontrado.");
        }

        res.render("setor", {
            usuario: dadosUsuario,
            setor: {
                id: dadosUsuario.setor_id,
                setor: dadosUsuario.setor
            }
        });
    });
});

app.get("/pendencias", verificarLogin, (req, res) => {
    if (req.session.usuario.perfil === 'administrador') return res.redirect("/admin");

    const usuarioId = req.session.usuario.id;
    const empresaId = req.session.usuario.empresa_id;

    const sqlUsuario = `
        SELECT usuarios.id, usuarios.nome, usuarios.sigla, usuarios.perfil, usuarios.setor_id,
               empresas.empresa AS empresa, setores.setor AS setor
        FROM usuarios
        LEFT JOIN empresas ON usuarios.empresa_id = empresas.id
        LEFT JOIN setores ON usuarios.setor_id = setores.id
        WHERE usuarios.id = ?
    `;

    db.query(sqlUsuario, [usuarioId], (erro, resultados) => {
        if (erro || resultados.length === 0) return res.redirect("/logout");
        const dadosUsuario = resultados[0];

        const sqlPendencias = `
            SELECT 
                p.id, p.titulo, p.descricao, p.prazo, p.impacto, p.status, p.criado_em, p.projeto_id, p.usuario_id,
                proj.titulo AS projeto_titulo,
                u.nome AS autor_nome, u.sigla AS autor_sigla,
                (SELECT COUNT(*) FROM pendencias_bloqueadas pb INNER JOIN pendencias bl ON pb.pendencia_bloqueada_id = bl.id WHERE pb.pendencia_id = p.id AND bl.status = 'pendente') AS bloqueadas_count,
                (SELECT GROUP_CONCAT(bl.titulo SEPARATOR ', ') FROM pendencias_bloqueadas pb INNER JOIN pendencias bl ON pb.pendencia_bloqueada_id = bl.id WHERE pb.pendencia_id = p.id AND bl.status = 'pendente') AS bloqueadas_titulos,
                (SELECT COUNT(*) FROM pendencias_bloqueadas pbk INNER JOIN pendencias bloq ON pbk.pendencia_id = bloq.id WHERE pbk.pendencia_bloqueada_id = p.id AND bloq.status = 'pendente') AS bloqueadores_count,
                (SELECT GROUP_CONCAT(bloq.titulo SEPARATOR ', ') FROM pendencias_bloqueadas pbk INNER JOIN pendencias bloq ON pbk.pendencia_id = bloq.id WHERE pbk.pendencia_bloqueada_id = p.id AND bloq.status = 'pendente') AS bloqueadores_titulos
            FROM pendencias p
            INNER JOIN usuarios u ON p.usuario_id = u.id
            LEFT JOIN projetos proj ON p.projeto_id = proj.id
            WHERE p.empresa_id = ?
            AND (
                ? = 'admin_empresa' OR p.usuario_id = ? 
                OR NOT EXISTS (SELECT 1 FROM pendencias_setores ps WHERE ps.pendencia_id = p.id)
                OR EXISTS (SELECT 1 FROM pendencias_setores ps WHERE ps.pendencia_id = p.id AND ps.setor_id = ?)
            )
            ORDER BY p.prazo ASC
        `;

        db.query(sqlPendencias, [empresaId, dadosUsuario.perfil, usuarioId, dadosUsuario.setor_id], (erroP, pendencias) => {
            if (erroP) return res.status(500).send("Erro ao carregar pendências.");

            const lista = pendencias.map(item => ({ ...item, ...calcularSemaforo(item) }));
            const ordem = { vermelho: 0, amarelo: 1, verde: 2 };
            lista.sort((a, b) => {

                if (a.status !== b.status) return a.status === 'pendente' ? -1 : 1;
                
                const diffCor = ordem[a.cor] - ordem[b.cor];
                if (diffCor !== 0) return diffCor;
                return new Date(a.prazo) - new Date(b.prazo);
            });
            db.query("SELECT id, setor FROM setores WHERE empresa_id = ? ORDER BY setor ASC", [empresaId], (erroS, setores) => {
                if (erroS) return res.status(500).send("Erro ao carregar setores.");

                db.query("SELECT id, titulo FROM projetos WHERE empresa_id = ? ORDER BY titulo", [empresaId], (erroProj, projetos) => {
                    if (erroProj) return res.status(500).send("Erro ao carregar projetos.");

                    res.render("pendencias", { usuario: dadosUsuario, pendencias: lista, setores: setores, projetos: projetos || [] });
                });
            });
        });
    });
});


app.post("/pendencias", verificarLogin, async (req, res) => {
    const usuarioLogado = req.session.usuario;

    const usuarioId = Number(usuarioLogado.id);
    const empresaId = Number(usuarioLogado.empresa_id);
    const perfil = usuarioLogado.perfil;

    const {
        titulo,
        descricao,
        prazo,
        impacto,
        bloqueadas,
        setores,
        projeto_id
    } = req.body;

    // Administrador global não pode cadastrar pendências
    if (perfil === "administrador") {
        return res.status(403).json({
            sucesso: false,
            mensagem: "Acesso não autorizado."
        });
    }

    // Validação dos campos obrigatórios
    const notaImpacto = Number(impacto);

    if (
        typeof titulo !== "string" ||
        !titulo.trim() ||
        !prazo ||
        !Number.isInteger(notaImpacto)
    ) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Título, prazo e impacto são obrigatórios."
        });
    }

    // Converte os setores em uma lista de números
    const valoresSetores = setores == null || setores === ""
        ? []
        : Array.isArray(setores)
            ? setores
            : [setores];

    const listaSetores = [...new Set(valoresSetores.map(Number))];

    // Converte as pendências bloqueadas em uma lista de números
    const valoresBloqueadas = bloqueadas == null || bloqueadas === ""
        ? []
        : Array.isArray(bloqueadas)
            ? bloqueadas
            : [bloqueadas];

    const listaBloqueadas = [...new Set(valoresBloqueadas.map(Number))];

    // Valida os IDs dos setores
    if (listaSetores.some(
        id => !Number.isInteger(id) || id <= 0
    )) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Um ou mais setores informados são inválidos."
        });
    }

    // Valida os IDs das pendências bloqueadas
    if (listaBloqueadas.some(
        id => !Number.isInteger(id) || id <= 0
    )) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Uma ou mais pendências bloqueadas são inválidas."
        });
    }

    // Valida o projeto
    const projetoId = projeto_id ? Number(projeto_id) : null;

    if (
        projetoId !== null &&
        (!Number.isInteger(projetoId) || projetoId <= 0)
    ) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Projeto inválido."
        });
    }

    let conexao;

    try {
        conexao = await db.promise().getConnection();

        await conexao.beginTransaction();

        // Verifica se o projeto pertence à empresa do usuário
        if (projetoId !== null) {
            const [projetos] = await conexao.query(
                `SELECT id
                 FROM projetos
                 WHERE id = ? AND empresa_id = ?`,
                [projetoId, empresaId]
            );

            if (projetos.length === 0) {
                await conexao.rollback();

                return res.status(400).json({
                    sucesso: false,
                    mensagem: "O projeto selecionado não pertence à sua empresa."
                });
            }
        }

        // Verifica se todos os setores pertencem à empresa
        if (listaSetores.length > 0) {
            const placeholders = listaSetores.map(() => "?").join(",");

            const [setoresValidos] = await conexao.query(
                `SELECT id
                 FROM setores
                 WHERE empresa_id = ?
                 AND id IN (${placeholders})`,
                [empresaId, ...listaSetores]
            );

            if (setoresValidos.length !== listaSetores.length) {
                await conexao.rollback();

                return res.status(400).json({
                    sucesso: false,
                    mensagem: "Um ou mais setores não existem ou não pertencem à sua empresa."
                });
            }
        }

        // Verifica se todas as pendências bloqueadas pertencem à empresa
        if (listaBloqueadas.length > 0) {
            const placeholders = listaBloqueadas.map(() => "?").join(",");

            const [pendenciasValidas] = await conexao.query(
                `SELECT id
                 FROM pendencias
                 WHERE empresa_id = ?
                 AND id IN (${placeholders})`,
                [empresaId, ...listaBloqueadas]
            );

            if (pendenciasValidas.length !== listaBloqueadas.length) {
                await conexao.rollback();

                return res.status(400).json({
                    sucesso: false,
                    mensagem: "Uma ou mais pendências bloqueadas não existem ou não pertencem à sua empresa."
                });
            }
        }

        // Cadastra a pendência
        const [resultado] = await conexao.query(
            `INSERT INTO pendencias
             (empresa_id, usuario_id, titulo, descricao, prazo, impacto, projeto_id)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                empresaId,
                usuarioId,
                titulo.trim(),
                (descricao || "").trim(),
                prazo,
                notaImpacto,
                projetoId
            ]
        );

        const novaId = resultado.insertId;

        // Vincula os setores à nova pendência
        if (listaSetores.length > 0) {
            await conexao.query(
                `INSERT INTO pendencias_setores
                 (pendencia_id, setor_id)
                 VALUES ?`,
                [listaSetores.map(setorId => [novaId, setorId])]
            );
        }

        // Registra as dependências entre pendências
        if (listaBloqueadas.length > 0) {
            await conexao.query(
                `INSERT INTO pendencias_bloqueadas
                 (pendencia_id, pendencia_bloqueada_id)
                 VALUES ?`,
                [listaBloqueadas.map(bloqueadaId => [novaId, bloqueadaId])]
            );
        }

        await conexao.commit();

        return res.status(201).json({
            sucesso: true,
            mensagem: "Pendência cadastrada!",
            id: novaId
        });

    } catch (erro) {
        if (conexao) {
            await conexao.rollback();
        }

        console.error("Erro ao cadastrar pendência:", erro);

        return res.status(500).json({
            sucesso: false,
            mensagem: "Erro ao cadastrar pendência."
        });

    } finally {
        if (conexao) {
            conexao.release();
        }
    }
});

app.get("/pendencias/:id/detalhes", verificarLogin, (req, res) => {
    const id = Number(req.params.id);
    const empresaId = req.session.usuario.empresa_id;

    db.query("SELECT * FROM pendencias WHERE id = ? AND empresa_id = ?", [id, empresaId], (e, r) => {
        if (e || r.length === 0) {
            return res.status(404).json({ sucesso: false, mensagem: "Pendência não encontrada." });
        }
        
        const pendencia = r[0];
        db.query("SELECT setor_id FROM pendencias_setores WHERE pendencia_id = ?", [pendencia.id], (eS, setores) => {
            pendencia.setores = setores.map(s => s.setor_id);
            res.json({ sucesso: true, pendencia });
        });
    });
});


app.put("/pendencias/:id", verificarLogin, async (req, res) => {
    const id = Number(req.params.id);

    const {
        titulo,
        descricao,
        prazo,
        impacto,
        projeto_id,
        setores
    } = req.body;

    const usuarioLogado = req.session.usuario;
    const usuarioId = Number(usuarioLogado.id);
    const empresaId = Number(usuarioLogado.empresa_id);
    const perfil = usuarioLogado.perfil;

    // Administrador global não edita pendências por esta rota
    if (perfil === "administrador") {
        return res.status(403).json({
            sucesso: false,
            mensagem: "Acesso não autorizado."
        });
    }

    // Validação do ID
    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "ID da pendência inválido."
        });
    }

    // Validação dos campos obrigatórios
    const notaImpacto = Number(impacto);

    if (
        typeof titulo !== "string" ||
        !titulo.trim() ||
        !prazo ||
        !Number.isInteger(notaImpacto)
    ) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Título, prazo e impacto são obrigatórios."
        });
    }

    // Validação do projeto
    const projetoId = projeto_id ? Number(projeto_id) : null;

    if (
        projetoId !== null &&
        (!Number.isInteger(projetoId) || projetoId <= 0)
    ) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Projeto inválido."
        });
    }

    // Verifica se o campo setores foi enviado
    const atualizarSetores = Object.prototype.hasOwnProperty.call(
        req.body,
        "setores"
    );

    let listaSetores = [];

    if (atualizarSetores) {
        const valoresSetores = setores == null
            ? []
            : Array.isArray(setores)
                ? setores
                : [setores];

        listaSetores = [...new Set(valoresSetores.map(Number))];

        if (listaSetores.some(
            setorId => !Number.isInteger(setorId) || setorId <= 0
        )) {
            return res.status(400).json({
                sucesso: false,
                mensagem: "Um ou mais setores informados são inválidos."
            });
        }
    }

    let conexao;

    try {
        conexao = await db.promise().getConnection();

        await conexao.beginTransaction();

        // Busca a pendência dentro da empresa do usuário
        const [pendencias] = await conexao.query(
            `SELECT id, usuario_id
             FROM pendencias
             WHERE id = ? AND empresa_id = ?
             FOR UPDATE`,
            [id, empresaId]
        );

        if (pendencias.length === 0) {
            await conexao.rollback();

            return res.status(404).json({
                sucesso: false,
                mensagem: "Pendência não encontrada."
            });
        }

        // Funcionário só pode editar a própria pendência
        if (
            perfil !== "admin_empresa" &&
            Number(pendencias[0].usuario_id) !== usuarioId
        ) {
            await conexao.rollback();

            return res.status(403).json({
                sucesso: false,
                mensagem: "Apenas o criador da pendência ou o administrador da empresa pode editá-la."
            });
        }

        // Verifica se o projeto pertence à mesma empresa
        if (projetoId !== null) {
            const [projetos] = await conexao.query(
                `SELECT id
                 FROM projetos
                 WHERE id = ? AND empresa_id = ?`,
                [projetoId, empresaId]
            );

            if (projetos.length === 0) {
                await conexao.rollback();

                return res.status(400).json({
                    sucesso: false,
                    mensagem: "O projeto selecionado não pertence à sua empresa."
                });
            }
        }

        // Verifica se todos os setores pertencem à mesma empresa
        if (atualizarSetores && listaSetores.length > 0) {
            const placeholders = listaSetores.map(() => "?").join(",");

            const [setoresValidos] = await conexao.query(
                `SELECT id
                 FROM setores
                 WHERE empresa_id = ?
                 AND id IN (${placeholders})`,
                [empresaId, ...listaSetores]
            );

            if (setoresValidos.length !== listaSetores.length) {
                await conexao.rollback();

                return res.status(400).json({
                    sucesso: false,
                    mensagem: "Um ou mais setores não existem ou não pertencem à sua empresa."
                });
            }
        }

        // Atualiza os dados principais da pendência
        await conexao.query(
            `UPDATE pendencias
             SET titulo = ?,
                 descricao = ?,
                 prazo = ?,
                 impacto = ?,
                 projeto_id = ?
             WHERE id = ? AND empresa_id = ?`,
            [
                titulo.trim(),
                (descricao || "").trim(),
                prazo,
                notaImpacto,
                projetoId,
                id,
                empresaId
            ]
        );

        // Atualiza os setores somente se o campo foi enviado
        if (atualizarSetores) {
            await conexao.query(
                "DELETE FROM pendencias_setores WHERE pendencia_id = ?",
                [id]
            );

            if (listaSetores.length > 0) {
                await conexao.query(
                    `INSERT INTO pendencias_setores
                     (pendencia_id, setor_id)
                     VALUES ?`,
                    [listaSetores.map(setorId => [id, setorId])]
                );
            }
        }

        await conexao.commit();

        return res.json({
            sucesso: true,
            mensagem: "Pendência atualizada!"
        });

    } catch (erro) {
        if (conexao) {
            await conexao.rollback();
        }

        console.error("Erro ao editar pendência:", erro);

        return res.status(500).json({
            sucesso: false,
            mensagem: "Erro interno ao atualizar a pendência."
        });

    } finally {
        if (conexao) {
            conexao.release();
        }
    }
});

app.patch("/pendencias/:id/resolver", verificarLogin, (req, res) => {
    if (req.session.usuario.perfil === 'administrador') {
        return res.status(403).json({ sucesso: false, mensagem: "Acesso não autorizado." });
    }

    const pendenciaId = Number(req.params.id);
    const empresaId   = req.session.usuario.empresa_id;

    const sqlUpdate = `
        UPDATE pendencias
        SET status = 'resolvida', resolvida_em = CURRENT_TIMESTAMP
        WHERE id = ? AND empresa_id = ? AND status = 'pendente'
    `;

    db.query(sqlUpdate, [pendenciaId, empresaId], (erroU, resultadoU) => {
        if (erroU) {
            console.error("Erro ao resolver pendência:", erroU);
            return res.status(500).json({ sucesso: false, mensagem: "Erro ao resolver." });
        }
        if (resultadoU.affectedRows === 0) {
            return res.status(404).json({ sucesso: false, mensagem: "Pendência não encontrada." });
        }
        res.json({ sucesso: true, mensagem: "Pendência resolvida!" });
    });
});


app.delete("/pendencias/:id", verificarLogin, async (req, res) => {
    const pendenciaId = Number(req.params.id);

    const usuarioLogado = req.session.usuario;
    const usuarioId = Number(usuarioLogado.id);
    const empresaId = Number(usuarioLogado.empresa_id);
    const perfil = usuarioLogado.perfil;

    // Administrador global não pode excluir pendências
    if (perfil === "administrador") {
        return res.status(403).json({
            sucesso: false,
            mensagem: "Acesso não autorizado."
        });
    }

    // Valida o ID
    if (!Number.isInteger(pendenciaId) || pendenciaId <= 0) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "ID da pendência inválido."
        });
    }

    let conexao;

    try {
        conexao = await db.promise().getConnection();

        await conexao.beginTransaction();

        // Busca a pendência dentro da empresa do usuário
        const [pendencias] = await conexao.query(
            `SELECT id, usuario_id
             FROM pendencias
             WHERE id = ? AND empresa_id = ?
             FOR UPDATE`,
            [pendenciaId, empresaId]
        );

        if (pendencias.length === 0) {
            await conexao.rollback();

            return res.status(404).json({
                sucesso: false,
                mensagem: "Pendência não encontrada."
            });
        }

        // Verifica a permissão de exclusão
        const criadorId = Number(pendencias[0].usuario_id);

        if (
            perfil !== "admin_empresa" &&
            criadorId !== usuarioId
        ) {
            await conexao.rollback();

            return res.status(403).json({
                sucesso: false,
                mensagem: "Apenas o criador da pendência ou o administrador da empresa pode excluí-la."
            });
        }

        // Remove os vínculos da pendência com setores
        await conexao.query(
            `DELETE FROM pendencias_setores
             WHERE pendencia_id = ?`,
            [pendenciaId]
        );

        // Remove os vínculos em que ela é a pendência principal
        // ou a pendência bloqueada
        await conexao.query(
            `DELETE FROM pendencias_bloqueadas
             WHERE pendencia_id = ?
             OR pendencia_bloqueada_id = ?`,
            [pendenciaId, pendenciaId]
        );

        // Exclui a pendência
        const [resultado] = await conexao.query(
            `DELETE FROM pendencias
             WHERE id = ? AND empresa_id = ?`,
            [pendenciaId, empresaId]
        );

        if (resultado.affectedRows === 0) {
            await conexao.rollback();

            return res.status(404).json({
                sucesso: false,
                mensagem: "Pendência não encontrada."
            });
        }

        await conexao.commit();

        return res.json({
            sucesso: true,
            mensagem: "Pendência excluída com sucesso!"
        });

    } catch (erro) {
        if (conexao) {
            await conexao.rollback();
        }

        console.error("Erro ao excluir pendência:", erro);

        return res.status(500).json({
            sucesso: false,
            mensagem: "Erro ao excluir pendência."
        });

    } finally {
        if (conexao) {
            conexao.release();
        }
    }
});

app.get("/indicadores", verificarLogin, (req, res) => {
    if (req.session.usuario.perfil === 'administrador') {
        return res.redirect("/admin");
    }

    const usuarioId = req.session.usuario.id;

    const sql = `
        SELECT 
            usuarios.id,
            usuarios.nome,
            usuarios.usuario,
            usuarios.sigla,
            usuarios.perfil,
            empresas.empresa AS empresa,
            setores.setor AS setor
        FROM usuarios
        LEFT JOIN empresas ON usuarios.empresa_id = empresas.id
        LEFT JOIN setores ON usuarios.setor_id = setores.id
        WHERE usuarios.id = ?
    `;

    db.query(sql, [usuarioId], (erro, resultados) => {
        if (erro) {
            console.error("Erro ao buscar dados do usuário:", erro);
            return res.status(500).send("Erro ao carregar indicadores.");
        }

        if (resultados.length === 0) {
            return res.redirect("/logout");
        }

        res.render("indicadores", {
            usuario: resultados[0]
        });
    });
});

app.get("/indicadores/dados", verificarLogin, async (req, res) => {
    const empresaId = req.session.usuario.empresa_id;
    const setorId = req.session.usuario.setor_id;
    const usuarioId = req.session.usuario.id; 
    const perfil = req.session.usuario.perfil;

    const isFuncionario = perfil === 'funcionario';

    let condPendencia = "";
    let paramsPendencia = [empresaId];
    let condEvento = "";
    let paramsEvento = [empresaId];
    let condProjeto = "";
    let paramsProjeto = [empresaId];

    if (isFuncionario) {
        condPendencia = " AND (usuario_id = ? OR id IN (SELECT pendencia_id FROM pendencias_setores WHERE setor_id = ?))";
        paramsPendencia.push(usuarioId, setorId);

        condEvento = " AND (usuario_id = ? OR id IN (SELECT evento_id FROM eventos_setores WHERE setor_id = ?))";
        paramsEvento.push(usuarioId, setorId);

        condProjeto = " AND (usuario_id = ? OR id IN (SELECT projeto_id FROM projetos_setores WHERE setor_id = ?))";
        paramsProjeto.push(usuarioId, setorId);
    }

    const query = (sql, params = []) => new Promise((resolve, reject) => db.query(sql, params, (e, r) => e ? reject(e) : resolve(r)));

    try {
        const pendenciasMes = await query(`
            SELECT DATE_FORMAT(criado_em, '%Y-%m') AS mes, COUNT(*) AS abertas, SUM(CASE WHEN status = 'resolvida' THEN 1 ELSE 0 END) AS resolvidas
            FROM pendencias WHERE empresa_id = ? ${condPendencia}
            GROUP BY mes ORDER BY mes ASC LIMIT 6
        `, paramsPendencia);

        const mttr = await query(`
            SELECT AVG(DATEDIFF(resolvida_em, criado_em)) AS media_dias 
            FROM pendencias WHERE empresa_id = ? AND status = 'resolvida' ${condPendencia}
        `, paramsPendencia);

        const eventosStatus = await query(`
            SELECT concluido, COUNT(*) AS total FROM eventos WHERE empresa_id = ? ${condEvento} GROUP BY concluido
        `, paramsEvento);

        let sqlEventosSetor = `
            SELECT s.setor, COUNT(es.evento_id) AS total 
            FROM setores s
            LEFT JOIN eventos_setores es ON s.id = es.setor_id
            LEFT JOIN eventos e ON es.evento_id = e.id AND e.empresa_id = ?
        `;
        let paramsEventosSetor = [empresaId];
        
        if (isFuncionario) {
            sqlEventosSetor += ` WHERE s.id = ?`;
            paramsEventosSetor.push(setorId);
        }
        
        sqlEventosSetor += ` GROUP BY s.id HAVING total > 0`;
        const eventosSetor = await query(sqlEventosSetor, paramsEventosSetor);

        const eventosDuracao = await query(`
            SELECT AVG(TIMESTAMPDIFF(HOUR, data_inicio, data_fim)) AS media_horas 
            FROM eventos WHERE empresa_id = ? ${condEvento}
        `, paramsEvento);

        const projetosStatus = await query(`
            SELECT status, COUNT(*) AS total FROM projetos WHERE empresa_id = ? ${condProjeto} GROUP BY status
        `, paramsProjeto);

        const projetosLeadTime = await query(`
            SELECT AVG(DATEDIFF(concluido_em, criado_em)) AS media_dias 
            FROM projetos WHERE empresa_id = ? AND status = 'concluido' ${condProjeto}
        `, paramsProjeto);

        res.json({
            sucesso: true,
            pendenciasMes,
            mttr: mttr[0].media_dias ? Number(mttr[0].media_dias).toFixed(1) : 0,
            eventosStatus,
            eventosSetor,
            eventosDuracao: eventosDuracao[0].media_horas ? Number(eventosDuracao[0].media_horas).toFixed(1) : 0,
            projetosStatus,
            projetosLeadTime: projetosLeadTime[0].media_dias ? Number(projetosLeadTime[0].media_dias).toFixed(1) : 0
        });

    } catch (erro) {
        console.error("Erro ao carregar indicadores:", erro);
        res.status(500).json({ sucesso: false, mensagem: "Erro ao buscar dados." });
    }
});

app.get("/configuracoes", verificarLogin, (req, res) => {

    if (req.session.usuario.perfil === "administrador") {
        return res.redirect("/admin");
    }

    const usuarioId = req.session.usuario.id;

    const sql = `
        SELECT
            usuarios.id,
            usuarios.nome,
            usuarios.usuario,
            usuarios.sigla,
            usuarios.perfil,
            empresas.empresa AS empresa,
            setores.setor AS setor,

            COALESCE(p.notificacao_publicacoes, TRUE)
                AS notificacao_publicacoes,

            COALESCE(p.notificacao_eventos, TRUE)
                AS notificacao_eventos,

            COALESCE(p.notificacao_pendencias, TRUE)
                AS notificacao_pendencias

        FROM usuarios

        LEFT JOIN empresas
            ON usuarios.empresa_id = empresas.id

        LEFT JOIN setores
            ON usuarios.setor_id = setores.id

        LEFT JOIN preferencias_usuario p
            ON usuarios.id = p.usuario_id

        WHERE usuarios.id = ?
    `;

    db.query(sql, [usuarioId], (erro, resultados) => {

        if (erro) {
            console.error("Erro ao buscar dados das configurações:", erro);
            return res.status(500).send("Erro ao carregar configurações.");
        }

        if (resultados.length === 0) {
            return res.redirect("/logout");
        }

        const dados = resultados[0];

        res.render("configuracoes", {
            usuario: dados,
            preferencias: {
                notificacao_publicacoes: Boolean(dados.notificacao_publicacoes),
                notificacao_eventos: Boolean(dados.notificacao_eventos),
                notificacao_pendencias: Boolean(dados.notificacao_pendencias)
            }
        });

    });

});

app.post("/configuracoes/perfil", verificarLogin, (req, res) => {

    const usuarioId = req.session.usuario.id;

    const nome = String(req.body.nome || "").trim();
    const usuario = String(req.body.usuario || "").trim();
    const sigla = String(req.body.sigla || "").trim();

    if (!nome || !usuario || !sigla) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Preencha todos os campos."
        });
    }

    if (nome.length > 100 || usuario.length > 50 || sigla.length > 10) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Um ou mais campos ultrapassaram o limite permitido."
        });
    }

    const sql = `
        UPDATE usuarios
        SET nome = ?, usuario = ?, sigla = ?
        WHERE id = ?
    `;

    db.query(sql, [nome, usuario, sigla, usuarioId], (erro) => {

        if (erro) {

            if (erro.code === "ER_DUP_ENTRY") {
                return res.status(409).json({
                    sucesso: false,
                    mensagem: "Esse nome de usuário já está sendo utilizado."
                });
            }

            console.error("Erro ao atualizar perfil:", erro);

            return res.status(500).json({
                sucesso: false,
                mensagem: "Não foi possível atualizar suas informações."
            });
        }

        req.session.usuario.nome = nome;
        req.session.usuario.usuario = usuario;
        req.session.usuario.sigla = sigla;

        res.json({
            sucesso: true,
            mensagem: "Suas informações foram atualizadas com sucesso!"
        });

    });

});

app.post("/configuracoes/senha", verificarLogin, (req, res) => {

    const usuarioId = req.session.usuario.id;

    const senhaAtual = String(req.body.senhaAtual || "");
    const novaSenha = String(req.body.novaSenha || "");
    const confirmarSenha = String(req.body.confirmarSenha || "");

    if (!senhaAtual || !novaSenha || !confirmarSenha) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Preencha todos os campos de senha."
        });
    }

    if (novaSenha.length < 8) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "A nova senha deve possuir pelo menos 8 caracteres."
        });
    }

    if (novaSenha.length > 72) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "A nova senha ultrapassa o limite permitido."
        });
    }

    if (novaSenha !== confirmarSenha) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "A confirmação da nova senha não corresponde."
        });
    }

    if (senhaAtual === novaSenha) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "A nova senha precisa ser diferente da atual."
        });
    }

    const sqlBuscar = `
        SELECT senha
        FROM usuarios
        WHERE id = ?
    `;

    db.query(sqlBuscar, [usuarioId], (erro, resultados) => {

        if (erro) {
            console.error("Erro ao consultar senha:", erro);

            return res.status(500).json({
                sucesso: false,
                mensagem: "Erro ao verificar sua senha."
            });
        }

        if (resultados.length === 0) {
            return res.status(404).json({
                sucesso: false,
                mensagem: "Usuário não encontrado."
            });
        }

        const senhaHash = resultados[0].senha;

        bcrypt.compare(senhaAtual, senhaHash, (erroCompare, corresponde) => {

            if (erroCompare) {
                console.error("Erro ao comparar senha:", erroCompare);

                return res.status(500).json({
                    sucesso: false,
                    mensagem: "Erro ao validar sua senha."
                });
            }

            if (!corresponde) {
                return res.status(400).json({
                    sucesso: false,
                    mensagem: "A senha atual está incorreta."
                });
            }

            bcrypt.hash(novaSenha, 10, (erroHash, novoHash) => {

                if (erroHash) {
                    console.error("Erro ao gerar hash:", erroHash);

                    return res.status(500).json({
                        sucesso: false,
                        mensagem: "Não foi possível atualizar sua senha."
                    });
                }

                const sqlAtualizar = `
                    UPDATE usuarios
                    SET senha = ?
                    WHERE id = ?
                `;

                db.query(sqlAtualizar, [novoHash, usuarioId], (erroUpdate) => {

                    if (erroUpdate) {
                        console.error("Erro ao atualizar senha:", erroUpdate);

                        return res.status(500).json({
                            sucesso: false,
                            mensagem: "Não foi possível salvar sua nova senha."
                        });
                    }

                    res.json({
                        sucesso: true,
                        mensagem: "Sua senha foi alterada com sucesso!"
                    });

                });

            });

        });

    });

});

app.post("/configuracoes/notificacoes", verificarLogin, (req, res) => {

    const usuarioId = req.session.usuario.id;

    const publicacoes = req.body.notificacao_publicacoes === true;
    const eventos = req.body.notificacao_eventos === true;
    const pendencias = req.body.notificacao_pendencias === true;

    const sql = `
        INSERT INTO preferencias_usuario (
            usuario_id,
            notificacao_publicacoes,
            notificacao_eventos,
            notificacao_pendencias
        )

        VALUES (?, ?, ?, ?)

        ON DUPLICATE KEY UPDATE
            notificacao_publicacoes = VALUES(notificacao_publicacoes),
            notificacao_eventos = VALUES(notificacao_eventos),
            notificacao_pendencias = VALUES(notificacao_pendencias)
    `;

    db.query(
        sql,
        [usuarioId, publicacoes, eventos, pendencias],
        (erro) => {

            if (erro) {
                console.error("Erro ao salvar notificações:", erro);

                return res.status(500).json({
                    sucesso: false,
                    mensagem: "Não foi possível salvar suas preferências."
                });
            }

            res.json({
                sucesso: true,
                mensagem: "Suas preferências foram salvas com sucesso!"
            });

        }
    );

});

app.get("/inteligencia", verificarLogin, (req, res) => {

    const usuarioId = req.session.usuario.id;

    const sql = `
        SELECT
            usuarios.id,
            usuarios.nome,
            usuarios.sigla,
            usuarios.empresa_id,
            usuarios.setor_id,
            usuarios.perfil,
            empresas.empresa AS empresa,
            setores.setor AS setor

        FROM usuarios

        LEFT JOIN empresas
            ON usuarios.empresa_id = empresas.id

        LEFT JOIN setores
            ON usuarios.setor_id = setores.id

        WHERE usuarios.id = ?
    `;

    db.query(sql, [usuarioId], (erro, resultados) => {

        if (erro) {
            console.error("Erro ao carregar Fluxy Intelligence:", erro);
            return res.status(500).send("Erro ao carregar a ferramenta.");
        }

        if (resultados.length === 0) {
            return res.status(404).send("Usuário não encontrado.");
        }

        res.render("inteligencia/index", {
            usuario: resultados[0]
        });

    });

});

app.post("/inteligencia/incidentes", verificarLogin, (req, res) => {

    const { titulo, descricao } = req.body;

    const usuario = req.session.usuario;

    if (
        typeof titulo !== "string" ||
        typeof descricao !== "string" ||
        !titulo.trim() ||
        !descricao.trim()
    ) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Preencha o título e a descrição do incidente."
        });
    }

    if (titulo.trim().length > 150) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "O título deve ter no máximo 150 caracteres."
        });
    }

    const sql = `
        INSERT INTO incidentes
        (empresa_id, usuario_id, setor_id, titulo, descricao)
        VALUES (?, ?, ?, ?, ?)
    `;

    const valores = [
        usuario.empresa_id || null,
        usuario.id,
        usuario.setor_id || null,
        titulo.trim(),
        descricao.trim()
    ];

    db.query(sql, valores, (erro, resultado) => {

        if (erro) {
            console.error("Erro ao registrar incidente:", erro);

            return res.status(500).json({
                sucesso: false,
                mensagem: "Não foi possível registrar o incidente."
            });
        }

        return res.status(201).json({
            sucesso: true,
            mensagem: "Incidente registrado com sucesso!",
            incidenteId: resultado.insertId
        });

    });

});

app.post("/inteligencia/incidentes/:id/investigar", verificarLogin, async (req, res) => {

    const incidenteId = Number(req.params.id);
    const usuario = req.session.usuario;

    if (!Number.isInteger(incidenteId) || incidenteId <= 0) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Identificador de incidente inválido."
        });
    }

    const sql = `
        SELECT id, titulo, descricao
        FROM incidentes
        WHERE id = ? AND empresa_id = ?
    `;

    db.query(sql, [incidenteId, usuario.empresa_id], async (erro, resultados) => {

        if (erro) {
            console.error("Erro ao buscar incidente:", erro);

            return res.status(500).json({
                sucesso: false,
                mensagem: "Não foi possível localizar o incidente."
            });
        }

        if (resultados.length === 0) {
            return res.status(404).json({
                sucesso: false,
                mensagem: "Incidente não encontrado."
            });
        }

        const incidente = resultados[0];

        const prompt = `
            Você é o assistente de investigação do Fluxy Intelligence.

            Sua função é ajudar equipes a investigar problemas organizacionais
            utilizando perguntas dinâmicas e, posteriormente, a metodologia
            Diagrama de Ishikawa (6M).

            DADOS DO INCIDENTE:

            Título: ${incidente.titulo}

            Descrição: ${incidente.descricao}

            INSTRUÇÕES:

            1. Analise cuidadosamente as informações fornecidas.
            2. Não invente causas ou informações que não foram apresentadas.
            3. Identifique quais informações ainda precisam ser esclarecidas.
            4. Faça somente UMA pergunta por vez.
            5. A pergunta deve ser clara, objetiva e relacionada ao incidente.
            6. Evite perguntas genéricas ou informações que já foram fornecidas.
            7. Conduza a investigação gradualmente, considerando os 6M:
            Mão de obra, Máquinas, Métodos, Materiais, Medidas e Meio ambiente.

            Neste momento, apresente apenas a primeira pergunta da investigação.

            Não apresente o relatório nem o diagrama ainda.
            Não inclua introduções desnecessárias.
        `;

        try {

            const resultadoIA = await gerarResposta(prompt);

            // Salvar o ID da interação no banco de dados
            db.query(
                `UPDATE incidentes
                SET gemini_interacao_id = ?
                WHERE id = ? AND empresa_id = ?`,
                [resultadoIA.id, incidente.id, usuario.empresa_id],
                (erroAtualizacao) => {

                    if (erroAtualizacao) {
                        console.error("Erro ao salvar interação:", erroAtualizacao);

                        return res.status(500).json({
                            sucesso: false,
                            mensagem: "A investigação foi iniciada, mas não foi possível salvar seu histórico."
                        });
                    }

                    return res.status(200).json({
                        sucesso: true,
                        pergunta: resultadoIA.texto
                    });

            });


        } catch (erroIA) {

            console.error("Erro ao iniciar investigação:", erroIA);

            return res.status(500).json({
                sucesso: false,
                mensagem: "Não foi possível iniciar a investigação com a IA."
            });

        }

    });

});

app.post("/inteligencia/incidentes/:id/responder", verificarLogin, async (req, res) => {

    const incidenteId = Number(req.params.id);
    const usuario = req.session.usuario;
    const respostaColaborador = req.body.resposta;

    if (!Number.isInteger(incidenteId) || incidenteId <= 0) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Identificador de incidente inválido."
        });
    }

    if (
        typeof respostaColaborador !== "string" ||
        !respostaColaborador.trim()
    ) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Digite uma resposta antes de continuar."
        });
    }

    const sql = `
        SELECT
            id,
            titulo,
            descricao,
            status,
            gemini_interacao_id
        FROM incidentes
        WHERE id = ? AND empresa_id = ?
    `;

    db.query(sql, [incidenteId, usuario.empresa_id], async (erro, resultados) => {

        if (erro) {
            console.error("Erro ao buscar investigação:", erro);

            return res.status(500).json({
                sucesso: false,
                mensagem: "Não foi possível consultar a investigação."
            });
        }

        if (resultados.length === 0) {
            return res.status(404).json({
                sucesso: false,
                mensagem: "Investigação não encontrada."
            });
        }

        const incidente = resultados[0];

        if (!incidente.gemini_interacao_id) {
            return res.status(400).json({
                sucesso: false,
                mensagem: "Esta investigação ainda não foi iniciada."
            });
        }

       
    try {

        const resultadoIA = await gerarResposta(
            `
                O colaborador respondeu à sua última pergunta:

                "${respostaColaborador.trim()}"

                Sua tarefa é avaliar o andamento da investigação.

                Analise todo o histórico da conversa e considere os 6M:

                1. Mão de obra
                2. Máquinas
                3. Métodos
                4. Materiais
                5. Medidas
                6. Meio ambiente

                REGRAS PARA A DECISÃO:

                - Se ainda faltarem informações importantes para compreender
                o incidente, faça somente UMA pergunta complementar.
                - Priorize perguntas que ajudem a identificar possíveis causas.
                - Não repita perguntas já realizadas.
                - Não invente informações.
                - Não é obrigatório encontrar causas em todas as categorias dos 6M.
                - Considere as informações já fornecidas antes de solicitar novas respostas.
                - Se já houver informações suficientes para elaborar uma análise
                fundamentada, encerre a investigação.

                FORMATO OBRIGATÓRIO DA RESPOSTA:

                Retorne somente um objeto JSON válido, sem Markdown.

                Se precisar continuar:

                {
                    "status": "continuar",
                    "mensagem": "Escreva aqui somente a próxima pergunta."
                }

                Se a investigação estiver suficientemente esclarecida:

                {
                    "status": "concluido",
                    "mensagem": "Informe brevemente que a investigação foi concluída."
                }

                Não apresente o relatório nem o Diagrama de Ishikawa nesta etapa.
            `,
        incidente.gemini_interacao_id
    );

    // Interpretar a decisão do Gemini
    let decisao;

    try {

        const textoJSON = resultadoIA.texto
            .replace(/```json/gi, "")
            .replace(/```/g, "")
            .trim();

        decisao = JSON.parse(textoJSON);

    } 
    
    catch (erroJSON) {

        throw new Error(
            "A IA retornou uma resposta em formato inválido."
        );

    }

    if (
        !["continuar", "concluido"].includes(decisao.status) ||
        typeof decisao.mensagem !== "string" ||
        !decisao.mensagem.trim()
    ) {
        throw new Error("A decisão retornada pela IA é inválida.");
    }

    
    // Verificar se a investigação foi concluída
    const concluida = decisao.status === "concluido";

    let relatorio = null;
    let idInteracaoFinal = resultadoIA.id;

    // Se concluída, gerar o relatório Ishikawa
    if (concluida) {

        const resultadoRelatorio = await gerarResposta(
            `
                A investigação do incidente foi concluída.

                Elabore agora o relatório final utilizando o histórico
                completo desta conversa e a metodologia Ishikawa (6M).

                ORGANIZE O RELATÓRIO COM:

                1. Identificação e descrição do incidente.
                2. Mão de obra.
                3. Máquinas.
                4. Métodos.
                5. Materiais.
                6. Medidas.
                7. Meio ambiente.
                8. Análise da causa mais provável.
                9. Evidências que sustentam a análise.
                10. Recomendações e possíveis ações de melhoria.

                REGRAS IMPORTANTES:

                - Utilize somente informações fornecidas durante a investigação.
                - Não invente causas, evidências ou informações.
                - Não force o preenchimento das seis categorias.
                - Quando não houver informações suficientes em uma categoria,
                informe isso claramente.
                - Diferencie fatos relatados de hipóteses levantadas.
                - Não apresente uma causa provável como se fosse comprovada.
                - Utilize linguagem profissional, clara e objetiva.
                - Não faça novas perguntas.
                - Retorne o relatório em Markdown, sem cercas de código.
            `,
            resultadoIA.id
        );

        relatorio = resultadoRelatorio.texto.trim();
        idInteracaoFinal = resultadoRelatorio.id;

        if (!relatorio) {
            throw new Error("A IA não conseguiu gerar o relatório.");
        }
    }

        // Atualizar os dados da investigação no MySQL
        const sqlAtualizacao = concluida
            ? `
                UPDATE incidentes
                SET gemini_interacao_id = ?,
                    status = 'concluido',
                    relatorio_ishikawa = ?,
                    atualizado_em = CURRENT_TIMESTAMP
                WHERE id = ? AND empresa_id = ?
            `
            : `
                UPDATE incidentes
                SET gemini_interacao_id = ?,
                    status = 'em_investigacao',
                    atualizado_em = CURRENT_TIMESTAMP
                WHERE id = ? AND empresa_id = ?
            `;

        const parametros = concluida
            ? [
                idInteracaoFinal,
                relatorio,
                incidenteId,
                usuario.empresa_id
            ]
            : [
                idInteracaoFinal,
                incidenteId,
                usuario.empresa_id
            ];

        db.query(sqlAtualizacao, parametros, (erroAtualizacao) => {

            if (erroAtualizacao) {

                console.error(
                    "Erro ao atualizar investigação:",
                    erroAtualizacao
                );

                return res.status(500).json({
                    sucesso: false,
                    mensagem: "Não foi possível salvar os dados da investigação."
                });

            }

            return res.status(200).json({

                sucesso: true,

                concluido: concluida,

                pergunta: concluida
                    ? null
                    : decisao.mensagem,

                mensagem: concluida
                    ? "Investigação concluída! O relatório Ishikawa foi gerado."
                    : decisao.mensagem,

                relatorio

            });

        });

    

    } 

    catch (erroIA) {

        console.error("Erro ao continuar investigação:", erroIA);

        return res.status(500).json({
            sucesso: false,
            mensagem: "Não foi possível continuar a investigação."
    });

}


    });

});

app.get("/logout", (req, res) => {
    req.session.destroy(() => {
        res.redirect("/");
    });
});

app.listen(3000, () => {
    console.log("Servidor Rodando em http://localhost:3000");
});