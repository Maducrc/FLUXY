const mysql = require("mysql2");
let senha = "USHK7tI0valskx9h"

const connection = mysql.createConnection({
  host: 'gateway01.ap-northeast-1.prod.aws.tidbcloud.com',
  port: 4000,
  user: 'D8gTTqB7avCuSKz.root',
  password: senha,
  database: 'fluxy',
  ssl: {
    minVersion: 'TLSv1.2',
  },
  connectTimeout: 1500
});

connection.connect((erro) => {
    
    if(erro) {
        console.error("Erro ao Conectar ao MYSQL:", erro);
        return;
    }

    console.log("MySQL Conectado ao Node.js com Sucesso!");
});

module.exports = connection;