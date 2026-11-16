//requires
const express = require("express");
const db = require("./config/database");
const bcrypt = require("bcrypt");
const calcularSemaforo = require("./utils/semaforo");
const session = require("express-session");

//fixo
const app = express();

app.set("view engine", "ejs");

app.use(express.static("public"));  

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

app.get("/admin-teste", verificarAdm, (req, res) => {
    res.send("Área administrativa autorizada!");
});

app.get("/cadastro", (req, res) => {

    const sql  = "SELECT * FROM empresas";

    db.query(sql, (erro, empresas) => {
        
        if(erro) {
            console.log("Erro ao buscar empresas:", erro);
            return res.status(500).send("Erro ao carregar empresas.");
        }

        res.render("cadastro", {
            empresas: empresas
        });
    });
});

app.get("/", (req, res) => {
    res.render("login");
});

app.get("/empresas/:id/setores", verificarAdm, (req, res) => {

    console.log("ROTA DE SETORES ACIONADA!");
    console.log("ID da empresa:", req.params.id);
    
    const empresaId = req.params.id;

    const sql = `
        SELECT id, setor
        FROM setores
        WHERE empresa_id = ?
        ORDER BY setor ASC
    `;

    db.query(sql, [empresaId], (erro, resultados) => {
        if(erro) {
            console.error("Erro ao buscar setores:", erro);
            
            return res.status(500).json ({
                sucesso: false,
                mensagem: "Erro ao buscar setores."
            });
        }

        res.json ({
            sucesso: true,
            setores: resultados
        });
    });
});

app.get("/cadastro-setor", verificarAdm, (req, res) => {
    db.query("SELECT id, empresa FROM empresas ORDER BY empresa", (erro, empresas) => {
        if (erro) {
            console.error("Erro ao buscar empresas:", erro);

            return res.status(500).send("Erro ao carregar empresas.");
        }

        res.render("cadastro-setor", { empresas });
    });
});

app.post("/cadastro-setor", verificarAdm, (req, res) => {
    const { empresa_id, setor } = req.body;
    if (!empresa_id || !setor) return res.status(400).json({ sucesso: false, mensagem: "Preencha todos os campos." });
    
    db.query("INSERT INTO setores (setor, empresa_id) VALUES (?, ?)", [setor, empresa_id], (erro) => {
        if (erro) return res.status(500).json({ sucesso: false, mensagem: erro.message });
        res.json({ sucesso: true, mensagem: "Setor cadastrado!" });
    });
});

app.delete("/empresas/:id", verificarAdm, async (req, res) => {
    const empresaId = Number(req.params.id);

    if(!Number.isInteger(empresaId) || empresaId <= 0) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "ID da empresa inválido."
        });
    }

    const consultar = (sql, parametros = []) => {
        return new Promise((resolve, reject) => {
            db.query(sql, parametros, (erro, resultado) => {
                if(erro) return reject(erro);
                resolve(resultado);
            });
        });
    };

    const executar = (sql, parametros = []) => {
        return new Promise((resolve, reject) => {
            db.query(sql, parametros, (erro, resultado) => {
                if(erro) return reject(erro);
                resolve(resultado);
            });
        });
    };

    db.beginTransaction(async (erroTransacao) => {
        if(erroTransacao) {
            console.error("Erro ao iniciar transação:", erroTransacao);

            return res.status(500).json ({
                sucesso: false,
                mensagem: "Não foi possível iniciar exclusão."
            });
        }

        try {
            const empresas = await consultar (
                "SELECT id FROM empresas WHERE id = ?",
                [empresaId]
            )
        

            if(empresas.length === 0) {
                throw Object.assign(
                    new Error("Empresa não encontrada."),
                    {status:404}
                );
            }

            const administradores = await consultar (
                `
                    SELECT id FROM usuarios 
                    WHERE empresa_id = ? 
                    AND perfil = 'administrador'          
                `,
                [empresaId]
            );

            if(administradores.length > 0) {
                throw Object.assign (
                    new Error (
                        "Esta empresa possui uma conta de administrador global associada."
                    ),
                    {status: 409}
                );
            }

            await executar (
                "DELETE FROM eventos WHERE empresa_id = ?",
                [empresaId]
            );

            await executar (
                `DELETE FROM publicacoes
                WHERE usuario_id IN (
                    SELECT id FROM usuarios 
                    WHERE empresa_id = ?    
                )`,
                [empresaId]
            );

            await executar (
                "DELETE FROM usuarios WHERE empresa_id = ?",
                [empresaId]
            );

            await executar (
                "DELETE FROM setores WHERE empresa_id = ?",
                [empresaId]
            );

            await executar (
                "DELETE FROM empresas WHERE id = ?",
                [empresaId]
            );

            db.commit((erroCommit) => {

                if(erroCommit) {
                    return db.rollback(() => {
                        console.error (
                            "Erro ao confirmar exclusão:",
                            erroCommit
                        );

                        res.status(500).json({
                            sucesso: false, 
                            mensagem: "Não foi possível concluir a exclusão."
                        });
                    });
                }

                res.json({
                    sucesso: true,
                    mensagem: "Empresa excluída com sucesso!"
                });
            });
        }

        catch (erro) {
            return db.rollback(() => {
                console.error("Erro ao excluir empresa:", erro);

                res.status(erro.status || 500).json({
                    sucesso: false,
                    mensagem: erro.status
                        ? erro.menssage
                        : "Erro ao excluir empresa e seus registros."
                });
            });
        }

    });

});

app.post("/cadastro", async (req, res) =>{

    const {
        nome, 
        usuario,
        senha, 
        empresa, 
        setor,
        sigla,
        perfil
    } = req.body;

    console.log("DADOS RECEBIDOS NO CADASTRO:");
    console.log("Nome:", nome);
    console.log("Usuário:", usuario);
    console.log("Senha:", senha);
    console.log("Sigla:", sigla);
    console.log("Setor:", setor);
    console.log("Empresa:", empresa);

    if (!nome || !usuario || !senha || !sigla || !perfil) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Preencha todos os campos."
        });
    }

    const perfisValidos = ["administrador", "admin_empresa", "funcionario"];

    if (!perfisValidos.includes(perfil)) {
        return res.status(400).json({
        sucesso: false,
        mensagem: "Perfil inválido."
        });
    }

    try {

        let empresaFinal = null;
        let setorFinal = null;

        if (perfil === "admin_empresa") {
            if (!empresa) {
                return res.status(400).json({ 
                    sucesso: false, 
                    mensagem: "Empresa é obrigatória para este perfil." 
                });
            }
            empresaFinal = empresa;
        } 
        else if (perfil === "funcionario") {
            if (!empresa || !setor) {
                return res.status(400).json({ 
                    sucesso: false, 
                    mensagem: "Empresa e setor são obrigatórios para este perfil." 
                });
            }

            const sqlValidarSetor = `
                SELECT id
                FROM setores
                WHERE id = ? AND empresa_id = ?
            `;

            const setoresValidos = await new Promise((resolve, reject) => {
                db.query(
                    sqlValidarSetor,
                    [setor, empresa],
                    (erro, resultados) => {
                        if (erro) return reject(erro);
                        resolve(resultados);
                    }
                );
            });

            if (setoresValidos.length === 0) {
                return res.status(400).json({
                    sucesso: false,
                    mensagem: "O setor selecionado não pertence à empresa informada."
                });
            }
            empresaFinal = empresa;
            setorFinal = setor;
        }

        //Criptografia Hash
        const senhaHash = await bcrypt.hash(senha, 10);

        const sql = `
            INSERT INTO usuarios 
            (nome, usuario, senha, empresa_id, setor_id, sigla, perfil)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `;

        db.query(
            sql, 
            [nome, usuario, senhaHash, empresaFinal, setorFinal, sigla, perfil],
            (erro, resultado) => {

                if(erro) {
                  console.error("ERRO COMPLETO DO MYSQL:");
                  console.error(erro);

                  return res.status(500).json({
                        sucesso: false,
                        mensagem: erro.message
                    });
                }

                res.json({
                    sucesso: true, 
                    mensagem: "Usuário cadastrado com sucesso!"
                });
            }
        ); 
    } 

    catch (erro) {

        console.error("Erro ao criptografar senha:", erro);

        res.status(500).json({
            sucesso: false,
            mensagem: "Erro interno do servidor."
        });
    }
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
            p.criado_em,
            u.nome AS autor_nome,
            u.sigla,
            u.setor_id,
            s.setor AS setor_nome
        FROM publicacoes p
        INNER JOIN usuarios u ON p.usuario_id = u.id
        INNER JOIN setores s ON u.setor_id = s.id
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

    sql += " ORDER BY p.criado_em DESC";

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
        SET conteudo = ?, tipo = ?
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

app.listen(3000, () => {
    console.log("Servidor Rodando em http://localhost:3000");
});

app.get("/cadastro-empresa", verificarAdm, (req, res) => {
    res.render("cadastro-empresa");
});

app.post("/cadastro-empresa", verificarAdm, async (req, res) => {

    const { empresa, setores } = req.body;

    console.log("POST RECEBIDO!");
    console.log("Empresa:", empresa);
    console.log("Setores:", setores);

    // Validação dos dados
    if (!empresa || !empresa.trim()) {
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

    // Remove espaços e valores vazios
    const listaSetores = (setores || [])
        .map(nome => String(nome).trim())
        .filter(nome => nome !== "");

    // Evita setores repetidos na mesma requisição
    const setoresUnicos = [...new Set(listaSetores)];

    // Função para executar consultas com Promise
    const consultar = (sql, parametros = []) => {
        return new Promise((resolve, reject) => {
            db.query(sql, parametros, (erro, resultado) => {
                if (erro) return reject(erro);
                resolve(resultado);
            });
        });
    };

    // Inicia a transação
    db.beginTransaction(async (erroTransacao) => {

        if (erroTransacao) {
            console.error("Erro ao iniciar transação:", erroTransacao);

            return res.status(500).json({
                sucesso: false,
                mensagem: "Não foi possível iniciar o cadastro."
            });
        }

        try {

            // Cadastra a empresa
            const resultadoEmpresa = await consultar(
                "INSERT INTO empresas (empresa) VALUES (?)",
                [empresa.trim()]
            );

            const empresaId = resultadoEmpresa.insertId;

            console.log("Empresa cadastrada! ID:", empresaId);

            // Cadastra os setores vinculados à empresa
            for (const nomeSetor of setoresUnicos) {

                await consultar(
                    `INSERT INTO setores (setor, empresa_id)
                     VALUES (?, ?)`,
                    [nomeSetor, empresaId]
                );

                console.log("Setor cadastrado:", nomeSetor);
            }

            // Confirma todas as operações
            db.commit((erroCommit) => {

                if (erroCommit) {
                    return db.rollback(() => {
                        console.error("Erro ao confirmar cadastro:", erroCommit);

                        res.status(500).json({
                            sucesso: false,
                            mensagem: "Não foi possível concluir o cadastro."
                        });
                    });
                }

                console.log("Cadastro concluído com sucesso!");

                return res.json({
                    sucesso: true,
                    mensagem: "Empresa e setores cadastrados com sucesso!",
                    empresa_id: empresaId
                });

            });

        } catch (erro) {

            db.rollback(() => {

                console.error("Erro ao cadastrar empresa ou setores:", erro);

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

            });

        }

    });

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

app.get("/calendario", verificarLogin, (req, res) => {
    if (req.session.usuario.perfil === 'administrador') {
        return res.redirect("/admin");
    }
    const usuarioId = req.session.usuario.id;
    const perfil = req.session.usuario.perfil;

    const sqlUsuario = `
        SELECT usuarios.*, empresas.empresa AS empresa, setores.setor AS setor
        FROM usuarios
        LEFT JOIN empresas ON usuarios.empresa_id = empresas.id
        LEFT JOIN setores ON usuarios.setor_id = setores.id
        WHERE usuarios.id = ?
    `;

    db.query(sqlUsuario, [usuarioId], (erro, resultados) => {
        if (erro || resultados.length === 0) return res.redirect("/logout");
        const dadosUsuario = resultados[0];

        let sqlSetores = "SELECT id, setor FROM setores WHERE empresa_id = ?";
        let paramsSetores = [dadosUsuario.empresa_id];

        db.query(sqlSetores, paramsSetores, (erroSetores, setores) => {
            if (erroSetores) {
                console.error("Erro ao buscar setores:", erroSetores);
                return res.status(500).send("Erro ao carregar setores.");
            }
            res.render("calendario", {
                usuario: dadosUsuario,
                setores: setores,
                perfil: perfil
            });
        });
    });
});

app.get("/eventos", verificarLogin, (req, res) => {
    const empresaId = req.session.usuario.empresa_id;
    const setorId = req.session.usuario.setor_id;
    const usuarioId = req.session.usuario.id;
    const perfil = req.session.usuario.perfil;

    let sql;
    let params = [];

    if (perfil === 'admin_empresa') {
        sql = `
            SELECT
                e.id,
                e.titulo AS title,
                REPLACE(e.data_inicio, ' ', 'T') AS start,
                REPLACE(e.data_fim, ' ', 'T') AS end,
                e.descricao,
                e.usuario_id,
                e.concluido,
                (
                    SELECT GROUP_CONCAT(setor_id)
                    FROM eventos_setores
                    WHERE evento_id = e.id
                ) AS setores_ids
            FROM eventos e
            WHERE e.empresa_id = ?
        `;

        params = [empresaId];

    } else {
        sql = `
            SELECT
                e.id,
                e.titulo AS title,
                REPLACE(e.data_inicio, ' ', 'T') AS start,
                REPLACE(e.data_fim, ' ', 'T') AS end,
                e.descricao,
                e.usuario_id,
                e.concluido,
                (
                    SELECT GROUP_CONCAT(setor_id)
                    FROM eventos_setores
                    WHERE evento_id = e.id
                ) AS setores_ids
            FROM eventos e
            WHERE e.empresa_id = ?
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
        `;

        params = [empresaId, usuarioId, setorId];
    }

    db.query(sql, params, (erro, resultados) => {
        if (erro) {
            console.error("Erro ao buscar eventos:", erro);

            return res.status(500).json({
                erro: "Erro ao buscar eventos."
            });
        }

        const eventosFormatados = resultados.map(evento => ({
            id: evento.id,
            title: evento.title,
            start: evento.start,
            end: evento.end,

            extendedProps: {
                descricao: evento.descricao,
                usuario_id: evento.usuario_id,
                concluido: Boolean(evento.concluido),
                setores: evento.setores_ids
                    ? evento.setores_ids.split(',')
                    : []
            }
        }));

        res.json(eventosFormatados);
    });
});

app.post("/eventos", verificarLogin, (req, res) => {
    const { titulo, data_inicio, data_fim, descricao, setores } = req.body;
    const usuarioId = req.session.usuario.id;
    const empresaId = req.session.usuario.empresa_id;
    const setorUsuarioLogado = req.session.usuario.setor_id;
    const perfil = req.session.usuario.perfil;

    if (!titulo || !data_inicio || !data_fim) {
        return res.status(400).json({ sucesso: false, mensagem: "Preencha o título e a data." });
    }

    let setoresEscolhidos = setores || [];
    if (perfil === 'funcionario' && setoresEscolhidos.length === 0) {
        setoresEscolhidos.push(setorUsuarioLogado);
    }

    const sqlEvento = `
        INSERT INTO eventos 
        (usuario_id, empresa_id, titulo, data_inicio, data_fim, descricao) 
        VALUES (?, ?, ?, ?, ?, ?)
    `;

    db.query(sqlEvento, [usuarioId, empresaId, titulo, data_inicio, data_fim, descricao], (erro, resultado) => {
        if (erro) {
            console.error("Erro ao salvar evento:", erro);
            return res.status(500).json({ sucesso: false, mensagem: "Erro ao salvar evento." });
        }

        const eventoId = resultado.insertId;

        if (setoresEscolhidos.length > 0) {
            const sqlSetores = "INSERT INTO eventos_setores (evento_id, setor_id) VALUES ?";
            const valores = setoresEscolhidos.map(setorId => [eventoId, setorId]);

            db.query(sqlSetores, [valores], (erroSetores) => {
                if (erroSetores) {
                    console.error("Erro ao vincular setores ao evento:", erroSetores);
                    return res.status(500).json({ sucesso: false, mensagem: "Evento criado, mas erro ao vincular setores." });
                }
                res.json({ sucesso: true });
            });
        } else {
            res.json({ sucesso: true });
        }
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
    const { titulo, data_inicio, data_fim, descricao, setores } = req.body;
    const usuarioId = req.session.usuario.id;
    const perfil = req.session.usuario.perfil;

    const sqlVerifica = "SELECT usuario_id FROM eventos WHERE id = ?";
    db.query(sqlVerifica, [eventoId], (erro, resultados) => {
        if (erro || resultados.length === 0) return res.status(404).json({ sucesso: false });

        if (perfil !== 'admin_empresa' && resultados[0].usuario_id !== usuarioId) {
            return res.status(403).json({ sucesso: false, mensagem: "Sem permissão para alterar." });
        }

        const sqlUpdate = "UPDATE eventos SET titulo = ?, data_inicio = ?, data_fim = ?, descricao = ? WHERE id = ?";
        db.query(sqlUpdate, [titulo, data_inicio, data_fim, descricao, eventoId], (erroUpdate) => {
            if (erroUpdate) return res.status(500).json({ sucesso: false });

            db.query("DELETE FROM eventos_setores WHERE evento_id = ?", [eventoId], () => {
                if (setores && setores.length > 0) {
                    const valores = setores.map(setorId => [eventoId, setorId]);
                    db.query("INSERT INTO eventos_setores (evento_id, setor_id) VALUES ?", [valores], () => {
                        res.json({ sucesso: true });
                    });
                } else {
                    res.json({ sucesso: true });
                }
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

app.get("/acompanhamentos", verificarLogin, (req, res) => {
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
            return res.status(500).send("Erro ao carregar acompanhamentos.");
        }

        if (resultados.length === 0) {
            return res.redirect("/logout");
        }

        res.render("acompanhamentos", {
            usuario: resultados[0]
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
    if (req.session.usuario.perfil === 'administrador') {
        return res.redirect("/admin");
    }

    const usuarioId = req.session.usuario.id;
    const empresaId = req.session.usuario.empresa_id;

    const sqlUsuario = `
        SELECT 
            usuarios.id,
            usuarios.nome,
            usuarios.usuario,
            usuarios.sigla,
            usuarios.perfil,
            usuarios.setor_id,
            empresas.empresa AS empresa,
            setores.setor AS setor
        FROM usuarios
        LEFT JOIN empresas ON usuarios.empresa_id = empresas.id
        LEFT JOIN setores ON usuarios.setor_id = setores.id
        WHERE usuarios.id = ?
    `;

    db.query(sqlUsuario, [usuarioId], (erro, resultados) => {
        if (erro) {
            console.error("Erro ao buscar dados do usuário:", erro);
            return res.status(500).send("Erro ao carregar pendências.");
        }
        if (resultados.length === 0) {
            return res.redirect("/logout");
        }

        const dadosUsuario = resultados[0];

        const sqlPendencias = `
            SELECT 
                p.id,
                p.titulo,
                p.descricao,
                p.prazo,
                p.impacto,
                p.status,
                p.criado_em,
                u.nome  AS autor_nome,
                u.sigla AS autor_sigla,
                (
                    SELECT COUNT(*)
                    FROM pendencias_bloqueadas pb
                    INNER JOIN pendencias bl ON pb.pendencia_bloqueada_id = bl.id
                    WHERE pb.pendencia_id = p.id
                    AND bl.status = 'pendente'
                ) AS bloqueadas_count,
                (
                    SELECT GROUP_CONCAT(bl.titulo SEPARATOR ', ')
                    FROM pendencias_bloqueadas pb
                    INNER JOIN pendencias bl ON pb.pendencia_bloqueada_id = bl.id
                    WHERE pb.pendencia_id = p.id
                    AND bl.status = 'pendente'
                ) AS bloqueadas_titulos,
                (
                    SELECT COUNT(*)
                    FROM pendencias_bloqueadas pbk
                    INNER JOIN pendencias bloq ON pbk.pendencia_id = bloq.id
                    WHERE pbk.pendencia_bloqueada_id = p.id
                    AND bloq.status = 'pendente'
                ) AS bloqueadores_count,
                (
                    SELECT GROUP_CONCAT(bloq.titulo SEPARATOR ', ')
                    FROM pendencias_bloqueadas pbk
                    INNER JOIN pendencias bloq ON pbk.pendencia_id = bloq.id
                    WHERE pbk.pendencia_bloqueada_id = p.id
                    AND bloq.status = 'pendente'
                ) AS bloqueadores_titulos
            FROM pendencias p
            INNER JOIN usuarios u ON p.usuario_id = u.id
            WHERE p.empresa_id = ?
            AND p.status = 'pendente'
            AND (
                ? = 'admin_empresa'
                OR p.usuario_id = ? 
                OR NOT EXISTS (
                    SELECT 1 
                    FROM pendencias_setores ps
                    WHERE ps.pendencia_id = p.id
                )
                OR EXISTS (
                    SELECT 1 
                    FROM pendencias_setores ps 
                    WHERE ps.pendencia_id = p.id
                    AND ps.setor_id = ? 
                )
            )

            ORDER BY p.prazo ASC
        `;

        db.query(sqlPendencias, [empresaId, dadosUsuario.perfil, usuarioId, dadosUsuario.setor_id], (erroP, pendencias) => {
            if (erroP) {
                console.error("Erro ao buscar pendências:", erroP);
                return res.status(500).send("Erro ao carregar pendências.");
            }

            const lista = pendencias.map(item => ({
                ...item,
                ...calcularSemaforo(item)  
            }));

            const ordem = { vermelho: 0, amarelo: 1, verde: 2 };
            lista.sort((a, b) => {
                const diffCor = ordem[a.cor] - ordem[b.cor];
                if (diffCor !== 0) return diffCor;
                return new Date(a.prazo) - new Date(b.prazo);
            });

            const sqlSetores = `
                SELECT id, setor
                FROM setores
                WHERE empresa_id = ?
                ORDER BY setor ASC
            `;

            db.query(sqlSetores, [empresaId], (erroS, setores) => {
                if (erroS) {
                    console.error("Erro ao buscar setores:", erroS);
                    return res.status(500).send("Erro ao carregar setores.");
                }

            res.render("pendencias", {
                usuario: dadosUsuario,
                pendencias: lista, 
                setores: setores
            });
        });
    });
});
});

app.post("/pendencias", verificarLogin, (req, res) => {
    if (req.session.usuario.perfil === 'administrador') {
        return res.status(403).json({
            sucesso: false,
            mensagem: "Acesso não autorizado."
        });
    }

    const {
        titulo,
        descricao,
        prazo,
        impacto,
        bloqueadas,
        setores
    } = req.body;

    const usuarioId = req.session.usuario.id;
    const empresaId = req.session.usuario.empresa_id;
    const notaImpacto = Number(impacto);

    // Validação dos dados principais
    if (
        typeof titulo !== 'string' || !titulo.trim() ||
        titulo.trim().length > 150 ||
        typeof prazo !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(prazo) ||
        !Number.isFinite(Date.parse(prazo + 'T00:00:00')) ||
        !Number.isInteger(notaImpacto) ||
        notaImpacto < 0 || notaImpacto > 10 ||
        (descricao != null && typeof descricao !== 'string')
    ) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Verifique os dados informados."
        });
    }

    // Validação das pendências bloqueadas
    let listaBloqueadas = [];

    if (bloqueadas != null && bloqueadas !== '') {
        const raw = Array.isArray(bloqueadas)
            ? bloqueadas
            : [bloqueadas];

        listaBloqueadas = [...new Set(raw.map(Number))];

        for (const id of listaBloqueadas) {
            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).json({
                    sucesso: false,
                    mensagem: "IDs de pendências inválidos."
                });
            }
        }
    }

    // Validação dos setores selecionados
    let listaSetores = [];

    if (setores != null && setores !== '') {
        const raw = Array.isArray(setores)
            ? setores
            : [setores];

        listaSetores = [...new Set(raw.map(Number))];

        for (const id of listaSetores) {
            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).json({
                    sucesso: false,
                    mensagem: "IDs de setores inválidos."
                });
            }
        }
    }

    const query = (sql, params = []) =>
        new Promise((resolve, reject) => {
            db.query(sql, params, (erro, resultado) => {
                if (erro) return reject(erro);
                resolve(resultado);
            });
        });

    db.beginTransaction(async (erroTransacao) => {
        if (erroTransacao) {
            console.error("Erro ao iniciar transação:", erroTransacao);

            return res.status(500).json({
                sucesso: false,
                mensagem: "Erro ao cadastrar pendência."
            });
        }

        try {
            // Verifica se as pendências bloqueadas existem
            if (listaBloqueadas.length > 0) {
                const placeholders = listaBloqueadas
                    .map(() => '?')
                    .join(',');

                const existentes = await query(
                    `SELECT id FROM pendencias
                     WHERE id IN (${placeholders})
                       AND empresa_id = ?
                       AND status = 'pendente'`,
                    [...listaBloqueadas, empresaId]
                );

                if (existentes.length !== listaBloqueadas.length) {
                    throw Object.assign(
                        new Error(
                            "Uma ou mais pendências selecionadas não existem ou já foram resolvidas."
                        ),
                        { status: 400 }
                    );
                }
            }

            // Verifica se todos os setores pertencem à empresa
            if (listaSetores.length > 0) {
                const placeholders = listaSetores
                    .map(() => '?')
                    .join(',');

                const existentes = await query(
                    `SELECT id FROM setores
                     WHERE id IN (${placeholders})
                       AND empresa_id = ?`,
                    [...listaSetores, empresaId]
                );

                if (existentes.length !== listaSetores.length) {
                    throw Object.assign(
                        new Error(
                            "Um ou mais setores selecionados são inválidos."
                        ),
                        { status: 400 }
                    );
                }
            }

            // Cadastra a pendência
            const resultado = await query(
                `INSERT INTO pendencias
                    (empresa_id, usuario_id, titulo, descricao, prazo, impacto)
                 VALUES (?, ?, ?, ?, ?, ?)`,
                [
                    empresaId,
                    usuarioId,
                    titulo.trim(),
                    (descricao || '').trim(),
                    prazo,
                    notaImpacto
                ]
            );

            const novaPendenciaId = resultado.insertId;

            // Registra os setores associados
            if (listaSetores.length > 0) {
                const valoresSetores = listaSetores.map(setorId => [
                    novaPendenciaId,
                    setorId
                ]);

                await query(
                    `INSERT INTO pendencias_setores
                        (pendencia_id, setor_id)
                     VALUES ?`,
                    [valoresSetores]
                );
            }

            // Registra os bloqueios
            if (listaBloqueadas.length > 0) {
                const valoresBloqueadas = listaBloqueadas.map(id => [
                    novaPendenciaId,
                    id
                ]);

                await query(
                    `INSERT INTO pendencias_bloqueadas
                        (pendencia_id, pendencia_bloqueada_id)
                     VALUES ?`,
                    [valoresBloqueadas]
                );
            }

            // Confirma a transação
            db.commit((erroCommit) => {
                if (erroCommit) {
                    return db.rollback(() => {
                        console.error(
                            "Erro ao confirmar cadastro:",
                            erroCommit
                        );

                        res.status(500).json({
                            sucesso: false,
                            mensagem: "Erro ao cadastrar pendência."
                        });
                    });
                }

                res.json({
                    sucesso: true,
                    mensagem: "Pendência cadastrada com sucesso!",
                    id: novaPendenciaId
                });
            });

        } catch (erro) {
            db.rollback(() => {
                console.error("Erro ao cadastrar pendência:", erro);

                res.status(erro.status || 500).json({
                    sucesso: false,
                    mensagem: erro.status
                        ? erro.message
                        : "Erro ao cadastrar pendência."
                });
            });
        }
    });
});

app.patch("/pendencias/:id/resolver", verificarLogin, (req, res) => {
    if (req.session.usuario.perfil === 'administrador') {
        return res.status(403).json({ sucesso: false, mensagem: "Acesso não autorizado." });
    }

    const pendenciaId = Number(req.params.id);
    const empresaId   = req.session.usuario.empresa_id;

    if (!Number.isInteger(pendenciaId) || pendenciaId <= 0) {
        return res.status(400).json({ sucesso: false, mensagem: "Pendência inválida." });
    }

    const sqlVerifica = `
        SELECT id FROM pendencias
        WHERE id = ? AND empresa_id = ? AND status = 'pendente'
    `;

    db.query(sqlVerifica, [pendenciaId, empresaId], (erro, resultados) => {
        if (erro) {
            console.error("Erro ao verificar pendência:", erro);
            return res.status(500).json({ sucesso: false, mensagem: "Erro ao resolver pendência." });
        }

        if (resultados.length === 0) {
            return res.status(404).json({
                sucesso: false,
                mensagem: "Pendência não encontrada ou já resolvida."
            });
        }

        const sqlBloqueadores = `
            SELECT p.titulo
            FROM pendencias_bloqueadas pb
            INNER JOIN pendencias p ON pb.pendencia_id = p.id
            WHERE pb.pendencia_bloqueada_id = ?
              AND p.status = 'pendente'
        `;

        db.query(sqlBloqueadores, [pendenciaId], (erroB, bloqueadores) => {
            if (erroB) {
                console.error("Erro ao verificar bloqueadores:", erroB);
                return res.status(500).json({ sucesso: false, mensagem: "Erro ao resolver pendência." });
            }

            if (bloqueadores.length > 0) {
                return res.status(409).json({
                    sucesso: false,
                    mensagem: "Não é possível resolver esta pendência ainda. Resolva primeiro:",
                    bloqueadores: bloqueadores.map(b => b.titulo)
                });
            }

            const sqlUpdate = `
                UPDATE pendencias
                SET status = 'resolvida'
                WHERE id = ? AND empresa_id = ? AND status = 'pendente'
            `;

            db.query(sqlUpdate, [pendenciaId, empresaId], (erroU, resultadoU) => {
                if (erroU) {
                    console.error("Erro ao resolver pendência:", erroU);
                    return res.status(500).json({ sucesso: false, mensagem: "Erro ao resolver pendência." });
                }
                if (resultadoU.affectedRows === 0) {
                    return res.status(404).json({
                        sucesso: false,
                        mensagem: "Pendência não encontrada ou já resolvida."
                    });
                }
                res.json({ sucesso: true, mensagem: "Pendência resolvida!" });
            });
        });
    });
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
            setores.setor AS setor
        FROM usuarios
        LEFT JOIN empresas ON usuarios.empresa_id = empresas.id
        LEFT JOIN setores ON usuarios.setor_id = setores.id
        WHERE usuarios.id = ?
    `;

    db.query(sql, [usuarioId], (erro, resultados) => {
        if (erro) {
            console.error("Erro ao buscar dados do usuário:", erro);
            return res.status(500).send("Erro ao carregar configurações.");
        }

        if (resultados.length === 0) {
            return res.redirect("/logout");
        }

        res.render("configuracoes", {
            usuario: resultados[0]
        });
    });
});

app.get("/logout", (req, res) => {
    req.session.destroy(() => {
        res.redirect("/");
    });
});