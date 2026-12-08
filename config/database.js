const mysql = require("mysql2");
let senha = "USHK7tI0valskx9h"

const connection = mysql.createPool({
  host: 'gateway01.ap-northeast-1.prod.aws.tidbcloud.com',
  port: 4000,
  user: 'D8gTTqB7avCuSKz.root',
  password: senha, 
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

module.exports = connection;