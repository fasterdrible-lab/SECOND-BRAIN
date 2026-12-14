# Progresso — Second Brain 2.0

Branch: `feature/second-brain-v2`. Um registro por tarefa, no formato da seção 6 do prompt master.
Status permitidos: PENDENTE · EM ANÁLISE · EM IMPLEMENTAÇÃO · EM TESTE · REPROVADO · BLOQUEADO · NÃO VERIFICADO · APROVADO.

| Tarefa | Status | Commit |
|---|---|---|
| 0.1 Auditoria | APROVADO | `7a59813` |
| 0.2 Ambiente isolado | APROVADO (com 1 item NÃO VERIFICADO, ver abaixo) | `489abf6` |
| 0.3 Infraestrutura de testes | APROVADO | ver registro |
| 1.1 Corrigir autenticação JWT | PENDENTE | — |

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

---

## 0.3 — Infraestrutura de testes

| Campo | Informação |
|---|---|
| ID | FASE 0 — TAREFA 0.3 |
| Objetivo | Testes unitários, de API, de banco e de navegação, executáveis isoladamente e em conjunto, com IA simulada |
| Situação inicial | Nenhum teste, nenhum framework, nenhum script `test` |
| Dependências novas (dev) | `vitest@^5.1.2`: unit + integração, roda TypeScript e o alias `@/` sem build. `@playwright/test@^1.66.0`: navegação real no Chromium, desktop e celular. Mock de IA via `ai/test`, que já vem com o pacote `ai` (sem dependência nova). Navegador Chromium baixado com `npx playwright install chromium` (fora do repo) |
| Arquivos criados | `vitest.config.mts`, `playwright.config.ts`, `tests/setup/{test-env,integration-global,integration-env}.ts`, `tests/unit/{search,chunker,aiProviders,youtubeTranscript}.test.ts`, `tests/integration/{helpers.ts,db-knowledge,api-auth,api-query}.test.ts`, `tests/e2e/{global-setup.ts,navigation.spec.ts}`, `docs/TESTING.md` |
| Arquivos modificados | `package.json` (scripts `test*`, devDependencies), `package-lock.json`, `.gitignore` (`/test-results/`, `/playwright-report/`), `docs/DEVELOPMENT-PROGRESS.md` |
| **Código da aplicação alterado** | **nenhum** (`src/` intocado) |

### Testes executados (2026-12-14)

| # | Teste obrigatório | Comando | Resultado | Status |
|---|---|---|---|---|
| 1 | Teste unitário | `npm run test:unit` | 4 arquivos; 15 passam + 4 falhas esperadas (B4×2, B5, B10) | APROVADO |
| 2 | Teste de API | `npm run test:integration` (`api-auth`, `api-query`) | login 200/401/403/400; proxy: sem cookie 401/307, token válido injeta `x-user-id`, token adulterado 401, expirado 401, **forjado com o segredo padrão 401 quando `JWT_SECRET` existe**, `x-user-id` do cliente é sobrescrito; admin 403/200; `/api/query` com IA simulada: streaming, conversa gravada, contexto sem fragmentos de outro usuário, 400, 422, erro do provedor vira mensagem no stream | APROVADO |
| 3 | Teste de banco | `npm run test:integration` (`db-knowledge`) | conectado a `second_brain_test`; isolamento por usuário; órfão invisível; embeddings só no `readKnowledge`; gravar/contar/apagar com acentos; apagar fragmento alheio não apaga; histórico isolado | APROVADO |
| 4 | Teste de navegação | `npm run test:e2e` | desktop 5/5; celular 3/3 + 2 falhas esperadas (B11) | APROVADO |
| 5 | Falhas reprovam a suíte | teste quebrado de propósito em cada camada | unit exit 1 · integração exit 1 · e2e exit 1; removidos depois: exit 0 | APROVADO |
| — | Suíte completa | `npm run test:all` | 39 passam + 5 falhas esperadas (Vitest); 10/10 (Playwright, incluindo as 2 esperadas); exit 0; 1 min 29 s | APROVADO |
| — | Regressão | `tsc --noEmit`, `next build`, `env:check` | sem erros; build ok; ambiente isolado | APROVADO |

### Falhas encontradas durante a tarefa e corrigidas (nos testes, não no app)

- `api-query`: o teste não lia o corpo da resposta, e o `streamText` só chama a IA quando o stream é consumido.
- `e2e`: seletor ambíguo (a tela de login tem dois botões "Entrar").
- `vitest.config.ts` gerava um aviso de ESM; foi renomeado para `.mts`.
- `test-env.ts`: uma diretiva `@ts-expect-error` desnecessária quebrava o `next build`, que faz o typecheck de `tests/`.

### Achados novos no app

| # | Achado | Evidência | Para |
|---|---|---|---|
| B10 | O chunker gera pedaço de 1501 caracteres quando o ponto final cai na posição 1500 | `unit/chunker.test.ts` | Tarefa 4.2 |
| B11 | No celular (viewport 412 px) a página principal tem 637 px de largura; as abas Grafo/Config ficam fora da tela e não recebem o toque | `e2e/navigation.spec.ts`, projeto `mobile` | Tarefas 2.4 / 12.1 |

| Campo | Informação |
|---|---|
| Testes não executados | nenhum dos obrigatórios. O ESLint continua bloqueado (auditoria) — fora do escopo da 0.3 |
| Riscos | Os testes e2e dependem do Docker local e de um `next build` (~40 s). O rate limit em memória do app é compartilhado entre testes do mesmo processo (hoje não atrapalha) |
| Próxima tarefa | 1.1 — Corrigir autenticação JWT |
