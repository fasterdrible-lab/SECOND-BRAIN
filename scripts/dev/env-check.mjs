// Confere o isolamento do ambiente de desenvolvimento.
//   npm run env:check
// 1. .env.local aponta para banco local de dev/teste (nunca produção)
// 2. arquivos de ambiente estão ignorados pelo git
// 3. nenhum arquivo versionado (HEAD + mudanças staged) contém credenciais com cara de reais
import { execFileSync } from 'node:child_process'
import { loadEnv, dbConfig, isolationProblems, PROD_HOSTS } from './db-lib.mjs'

let failed = 0
const ok = (msg) => console.log('  OK  ', msg)
const fail = (msg) => { failed++; console.log('  FALHA', msg) }

console.log('[1] Banco configurado no .env.local')
loadEnv()
const cfg = dbConfig()
const problems = isolationProblems(cfg)
if (problems.length) problems.forEach((p) => fail(p))
else ok(`${cfg.user}@${cfg.host}:${cfg.port}/${cfg.database} é local e isolado`)

console.log('[2] Arquivos de ambiente ignorados pelo git')
for (const f of ['.env.local', '.env', '.env.production.local']) {
  try { execFileSync('git', ['check-ignore', '-q', f]); ok(`${f} ignorado`) }
  catch { fail(`${f} NÃO está no .gitignore`) }
}

console.log('[3] Credenciais em arquivos versionados')
const patterns = [
  ['chave OpenAI/DeepSeek', 'sk-(proj-)?[A-Za-z0-9_-]{20,}'],
  ['senha literal em conexão', "password\\s*[=:]\\s*['\"][^'\"$<{]{6,}['\"]"],
  ['PWD literal', "PWD\\s*=\\s*['\"][^'\"$<{][^'\"]{5,}['\"]"],
  ['IP de produção junto de senha', `(${PROD_HOSTS.join('|').replace(/\./g, '\\.')}).*password`],
]
// Credenciais exclusivamente locais e documentadas (container de dev) são permitidas.
const allowed = /sb_dev_local_only|sb_dev_root_local_only|Senha-Teste-123/
for (const [name, re] of patterns) {
  let out = ''
  try { out = execFileSync('git', ['grep', '-n', '-I', '-E', '--cached', re, '--', '.', ':!package-lock.json'], { encoding: 'utf8' }) }
  catch { /* git grep sai com 1 quando não encontra nada */ }
  const hits = out.split('\n').filter((l) => l && !allowed.test(l))
  if (hits.length) { fail(`${name}:`); hits.slice(0, 5).forEach((h) => console.log('        ', h.slice(0, 160))) }
  else ok(`nenhum(a) ${name}`)
}

console.log(failed ? `\nRESULTADO: ${failed} falha(s)` : '\nRESULTADO: ambiente isolado')
process.exit(failed ? 1 : 0)
