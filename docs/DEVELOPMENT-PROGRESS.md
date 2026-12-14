# Progresso — Second Brain 2.0

Branch: `feature/second-brain-v2`. Um registro por tarefa, no formato da seção 6 do prompt master.
Status permitidos: PENDENTE · EM ANÁLISE · EM IMPLEMENTAÇÃO · EM TESTE · REPROVADO · BLOQUEADO · NÃO VERIFICADO · APROVADO.

| Tarefa | Status | Commit |
|---|---|---|
| 0.1 Auditoria | APROVADO | `7a59813` |
| 0.2 Ambiente isolado | APROVADO (com 1 item NÃO VERIFICADO, ver abaixo) | ver registro |
| 0.3 Infraestrutura de testes | PENDENTE | — |

### Pendências de produção que esperam decisão humana (não bloqueiam a Fase 0)

| Item | Origem | Situação |
|---|---|---|
| Chaves OpenAI e DeepSeek inválidas (HTTP 401) | Auditoria B1 | aguardando chaves novas do proprietário |
| `JWT_SECRET` ausente na VPS | Auditoria S1 | aguardando autorização (desloga todos os usuários) |
| Primeiro backup de produção | Tarefa 0.2 | script pronto; não executado sem autorização |

---

## 0.1 — Auditoria completa do projeto existente

Relatório completo: [audit/BASELINE-AUDIT.md](audit/BASELINE-AUDIT.md). Status **APROVADO** (linha de base registrada), commit `7a59813`.

---

## 0.2 — Ambiente isolado de desenvolvimento

| Campo | Informação |
|---|---|
| ID | FASE 0 — TAREFA 0.2 |
| Objetivo | Desenvolver e testar sem nenhum contato com a produção; ter backup e rollback testados |
| Situação inicial | Sem banco de dev (o `.env.local` local só tinha `VERCEL_OIDC_TOKEN`); sem esquema versionado (`sb_fragments` não era criada por código); `.env.example` com host de produção antigo e variáveis erradas; sem procedimento de backup do banco |
| Arquivos analisados | `src/lib/db.ts`, `src/lib/auth.ts`, `src/lib/knowledge.ts`, `src/lib/history.ts`, `.env.example`, `.gitignore`, `.env.local` (só nomes de variáveis), `DEVELOPMENT.md`, estrutura do banco de produção (`SHOW CREATE TABLE`) |
| Arquivos criados | `docker-compose.dev.yml`, `db/dev-init/001_databases.sql`, `db/schema/000_baseline.sql`, `scripts/dev/db-lib.mjs`, `scripts/dev/db-reset.mjs`, `scripts/dev/db-seed.mjs`, `scripts/dev/env-check.mjs`, `scripts/db-backup.sh`, `scripts/db-restore.sh`, `docs/DEV-ENVIRONMENT.md`, `docs/DEVELOPMENT-PROGRESS.md` |
| Arquivos modificados | `package.json` (scripts `db:*`, `env:check`), `.gitignore` (`/backups/`), `.env.example` (reescrito para dev), `DEVELOPMENT.md` (instalação e variáveis). Fora do git: `.env.local` local recebeu as variáveis do banco de dev e um `JWT_SECRET` de dev (cópia anterior salva no scratchpad da sessão) |
| Implementação | MySQL 8.0 local em Docker (`127.0.0.1:3317`, bancos `second_brain_dev` e `second_brain_test`, usuário restrito a eles); esquema base versionado; seed sintético idempotente (5 usuários, 12 fragmentos, 3 conversas, com casos de borda da produção); trava `assertIsolated`; checagem `env:check`; backup/restauração com SHA-256 |
| **Código da aplicação alterado** | **nenhum** (`src/` intocado) |

### Testes executados (2026-12-13/14)

| # | Teste obrigatório | Como | Resultado | Status |
|---|---|---|---|---|
| 1 | Isolamento dev × produção | `db:reset`/`db:seed` com host `77.42.30.4:3307`, banco `second_brain`, host `10.0.0.5`; `db-restore.sh` em `second_brain`; `db-backup.sh prod` sem `--confirm` | 5/5 **recusados** com exit 2 e motivo | APROVADO |
| 1b | Isolamento — config real | `npm run env:check` | `sb_dev@127.0.0.1:3317/second_brain_dev é local e isolado` | APROVADO |
| 2 | Credenciais de produção fora do Git | `env:check` sobre o índice (HEAD + arquivos novos staged): chaves `sk-`, senha literal, `PWD` literal, IP de produção + senha | nenhuma ocorrência. Controle negativo: um `sk-proj-…` plantado e um `PWD = '…'` plantado **foram detectados** (exit 1). Primeira execução teve um falso positivo (`MYSQL_PWD="$MYSQL_PASSWORD"`), corrigido no padrão | APROVADO para o HEAD. **O histórico do git ainda contém segredos antigos** (auditoria S3) — só a troca das senhas resolve |
| 3 | Inicialização local | `next start` com `.env.local` de dev | login Alice/Bob 200; senha errada 401; pendente 403; desativado 403 | APROVADO |
| 3b | Isolamento entre usuários no app | requisições autenticadas como Alice e Bob | Alice vê 8 fragmentos (a1–a8), Bob 3 (b1–b3), o órfão ninguém vê; a exportação JSON da Alice não contém o texto do Bob; histórico 2 × 1; grafo da Alice só com os tópicos dela; Alice em `/api/admin/users` → 403; Bob apagando um fragmento da Alice **não apaga** | APROVADO (com achado B9 abaixo) |
| 4 | Recuperação de backup de teste | `db:backup` (dev) → restaurar em `second_brain_test` vazio → `CHECKSUM TABLE` | as 3 tabelas com checksum **idêntico** dev × test; acentuação preservada (`HEX` = `C3A9`, lida pelo `mysql2` como "Alice Sintética") | APROVADO |
| 4b | Backup corrompido / adulterado | gzip truncado; arquivo com 1 byte a mais e `.sha256` original | ambos **recusados** (exit 3) sem tocar o banco (test manteve 12 fragmentos) | APROVADO |
| 5 | Nenhuma informação existente alterada | consulta somente leitura na produção, comparada com a auditoria | usuários 8, fragmentos 158, sem embedding 57, sem dono 35, conversas 13, último fragmento 2026-12-13 21:31:19, 60 tabelas, `REVISION` 70c48c6 — **idêntico** à linha de base; `.secrets/.env.local` não modificado (data 2026-06-25) | APROVADO |

### Não verificado

| Item | Motivo |
|---|---|
| `bash scripts/db-backup.sh prod --confirm` | Grava um arquivo na VPS de produção. O script foi testado no caminho local e nas recusas, mas **nunca rodou contra a produção**. Aguarda autorização |

### Achados novos

| # | Achado | Para |
|---|---|---|
| B9 | `DELETE /api/fragments/:id` (e `/api/history/:id`) respondem `{"ok":true}` mesmo quando o registro não pertence ao usuário ou não existe — sucesso falso (regra 16) | Tarefa 1.6 |
| D1 | `DEVELOPMENT.md` dizia que o `.env.local` era link para `.secrets/.env.local`; são arquivos separados (corrigido) | — |

| Campo | Informação |
|---|---|
| Riscos | As credenciais do container de dev estão versionadas de propósito (só valem para `127.0.0.1:3317`). O banco de dev guarda os dados num volume Docker (`sb-dev-mysql-data`) |
| Pendências | primeiro backup de produção (autorização) |
| Próxima tarefa | 0.3 — Infraestrutura de testes |
