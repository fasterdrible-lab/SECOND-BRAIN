// Utilitários compartilhados pelos scripts de banco LOCAL (reset, seed, check).
// A função assertIsolated() é a trava de segurança: nenhum script daqui roda
// contra um banco que não seja local e de desenvolvimento/teste.
import { existsSync } from 'node:fs'
import mysql from 'mysql2/promise'

export const PROD_HOSTS = ['77.42.30.4', '204.168.180.25', 'seconbrain.com.br']
const LOCAL_HOSTS = ['127.0.0.1', 'localhost', '::1']
const ISOLATED_DB = /_(dev|test)$/

/** Carrega .env.local sem sobrescrever variáveis já definidas no ambiente. */
export function loadEnv() {
  if (existsSync('.env.local')) process.loadEnvFile('.env.local')
}

export function dbConfig(env = process.env) {
  return {
    host: env.MYSQL_HOST ?? '',
    port: Number(env.MYSQL_PORT || 3306),
    user: env.MYSQL_USER ?? '',
    password: env.MYSQL_PASSWORD ?? '',
    database: env.MYSQL_DATABASE ?? '',
  }
}

/** Lista os motivos pelos quais a configuração NÃO é isolada (vazio = isolada). */
export function isolationProblems(cfg) {
  const problems = []
  if (!cfg.host || !cfg.database) problems.push('MYSQL_HOST/MYSQL_DATABASE não definidos')
  if (PROD_HOSTS.includes(cfg.host)) problems.push(`host ${cfg.host} é de produção`)
  if (!LOCAL_HOSTS.includes(cfg.host)) problems.push(`host ${cfg.host} não é local (${LOCAL_HOSTS.join(', ')})`)
  if (!ISOLATED_DB.test(cfg.database)) problems.push(`banco "${cfg.database}" não termina em _dev ou _test`)
  if (cfg.port === 3307) problems.push('porta 3307 é a do MySQL de produção na VPS')
  return problems
}

export function assertIsolated(cfg) {
  const problems = isolationProblems(cfg)
  if (problems.length) {
    console.error('RECUSADO: este script só roda em banco local de desenvolvimento/teste.')
    for (const p of problems) console.error(' -', p)
    process.exit(2)
  }
}

export async function connect(cfg, opts = {}) {
  return mysql.createConnection({ ...cfg, charset: 'utf8mb4', timezone: 'Z', ...opts })
}
