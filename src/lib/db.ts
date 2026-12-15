import mysql from 'mysql2/promise'

declare global {
  // eslint-disable-next-line no-var
  var _sbPool: mysql.Pool | undefined
}

function createPool(): mysql.Pool {
  const host     = process.env.MYSQL_HOST
  const user     = process.env.MYSQL_USER
  const password = process.env.MYSQL_PASSWORD
  const database = process.env.MYSQL_DATABASE

  if (!host || !user || !password || !database) {
    throw new Error(
      'Variáveis de ambiente MySQL ausentes: MYSQL_HOST, MYSQL_USER, MYSQL_PASSWORD, MYSQL_DATABASE são obrigatórias.'
    )
  }

  return mysql.createPool({
    host,
    port:               Number(process.env.MYSQL_PORT || 3306),
    user,
    password,
    database,
    waitForConnections: true,
    connectionLimit:    10,
    // Falha rápido em vez de enfileirar sem fim quando o banco não responde (Tarefa 1.7).
    connectTimeout:     10_000,
    queueLimit:         100,
    enableKeepAlive:    true,
    multipleStatements: false,
    charset:            'utf8mb4',
    timezone:           'Z',
  })
}

export function db(): mysql.Pool {
  if (!global._sbPool) global._sbPool = createPool()
  return global._sbPool
}
