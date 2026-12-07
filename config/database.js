const mysql = require("mysql2");
let senha = "USHK7tI0valskx9h"

const connection = mysql.createPool({
  host: 'gateway01.ap-northeast-1.prod.aws.tidbcloud.com',
  port: 4000,
  user: 'D8gTTqB7avCuSKz.root',
  password: 'senha', 
  database: 'fluxy',
  ssl: {
    minVersion: 'TLSv1.2',
    rejectUnauthorized: true
  },

  waitForConnections: true,
  connectionLimit: 10, 
  queueLimit: 0,
  enableKeepAlive: true 
});

connection.connect((erro) => {
    
    if(erro) {
        console.error("Erro ao Conectar ao MYSQL:", erro);
        return;
    }

    console.log("MySQL Conectado ao Node.js com Sucesso!");
});

module.exports = connection;