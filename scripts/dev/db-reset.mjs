// Recria as tabelas sb_* a partir de db/schema/*.sql no banco LOCAL configurado.
//   npm run db:reset                         # usa .env.local (second_brain_dev)
//   MYSQL_DATABASE=second_brain_test npm run db:reset
// Apaga os dados do banco local de dev/teste. Recusa qualquer outro banco.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadEnv, dbConfig, assertIsolated, connect } from './db-lib.mjs'

loadEnv()
const cfg = dbConfig()
assertIsolated(cfg)

const conn = await connect(cfg, { multipleStatements: true })
try {
  await conn.query('DROP TABLE IF EXISTS sb_answer_meta, sb_fragment_meta, sb_password_resets, sb_onboarding, sb_reviews, sb_usage_daily, sb_sessions, sb_fragment_embeddings, sb_conversations, sb_fragments, sb_users')
  const dir = 'db/schema'
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()
  for (const f of files) {
    await conn.query(readFileSync(join(dir, f), 'utf8'))
    console.log('aplicado', f)
  }
  const [rows] = await conn.query("SHOW TABLES LIKE 'sb\\_%'")
  console.log(`OK: ${cfg.database} recriado com ${rows.length} tabelas sb_*`)
} finally {
  await conn.end()
}
