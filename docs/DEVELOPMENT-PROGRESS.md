# Progresso — Second Brain 2.0

Branch: `feature/second-brain-v2`. Um registro por tarefa, no formato da seção 6 do prompt master.
Status permitidos: PENDENTE · EM ANÁLISE · EM IMPLEMENTAÇÃO · EM TESTE · REPROVADO · BLOQUEADO · NÃO VERIFICADO · APROVADO.

| Tarefa | Status | Commit |
|---|---|---|
| 0.1 Auditoria | APROVADO | `7a59813` |
| 0.2 Ambiente isolado | APROVADO (com 1 item NÃO VERIFICADO, ver abaixo) | `489abf6` |
| 0.3 Infraestrutura de testes | APROVADO | `4764bf7`, `a43d316` |
| 1.1 Corrigir autenticação JWT | APROVADO no código (produção depende do `JWT_SECRET`, ver pendências) | `e340572` |
| Extra A — Chaves de API no admin (pedido do proprietário; antecipa parte da 11.1 e corrige B5) | APROVADO no código (produção depende do `AI_SETTINGS_KEY`, ver abaixo) | `cf6d98a` |
| Extra B — Vetores locais via Ollama (pedido do proprietário; antecipa 4.3, portado do SALEIA) | APROVADO (em produção desde 2026-12-14) | `7e4e75a`, `88ea2bf` |
| Extra C — Groq no admin + transcrição de áudio pela Groq (portado do MeLembraAI) | APROVADO (em produção desde 2026-12-14) | `ef2e40c` |
| 1.2 Sessões revogáveis | APROVADO (em produção desde 2026-12-14; login real a confirmar pelo dono) | `c96a999` |
| 1.3 Administração e cadastro pessoal | APROVADO (em produção desde 2026-12-14) | `0ab0efd` |
| 1.4 Proteção contra SSRF | APROVADO (em produção desde 2026-12-14) | `6111e70` |
| 1.5 Segurança de uploads (corrige B3) | APROVADO (em produção desde 2026-12-15) | `b4c3cd8` |
| 1.6 Isolamento de dados (corrige B9) | APROVADO (em produção desde 2026-12-15) | `a8573a2` |
| 1.7 Proteção de infraestrutura e custos | APROVADO (em produção desde 2026-12-15) | `8fb13a2` |
| Extra D — Limite de 500 fragmentos no plano gratuito (decisão do proprietário) | APROVADO (em produção desde 2026-12-15) | `04f2109` |
| 2.1 Novo logotipo (original em `docs/design/logo-oficial.png`) | APROVADO (em produção desde 2026-12-16, `98a9d05`) | `98a9d05` |
| 2.2 Design system | APROVADO (em produção desde 2026-12-16, `f015ce7`) | `9b28970`, `de351c7`, `f015ce7` |
| 2.3 Nova tela de login | APROVADO (em produção desde 2026-12-16), com 1 pendência (recuperação por e-mail) | `9b28970`, `de351c7`, `f015ce7` |
| 2.4 Estrutura e navegação (corrige B11) | APROVADO (em produção desde 2026-12-16) | `9b28970`, `de351c7` |
| 2.5 Tela Perguntar | APROVADO (em produção desde 2026-12-16); resposta de IA real NÃO VERIFICADA nesta versão | `9b28970`, `de351c7` |
| 12.3 Conversa por voz (antecipada a pedido do proprietário) | APROVADO (em produção desde 2026-12-16, `87ed396`); o proprietário testou de verdade em 2026-12-16: funcionou, mas achou a voz robotizada (ver 12.3b) | `87ed396` |
| 12.3b Voz natural (Aoede, Google) | APROVADO (em produção desde 2026-12-17, `066463c`); voz real do Google NÃO VERIFICADA | `066463c` |

### Pendências de produção que esperam decisão humana (não bloqueiam a Fase 0)

| Item | Origem | Situação |
|---|---|---|
| Chaves OpenAI e DeepSeek inválidas (HTTP 401) | Auditoria B1 | aguardando chaves novas do proprietário; desde o deploy de 2026-12-14 podem ser trocadas pelo admin em Config → "Chaves de API (IA)" (Extra A) |
| `JWT_SECRET` ausente na VPS | Auditoria S1 | **RESOLVIDO em 2026-12-14** (autorizado pelo proprietário): gerado na VPS com `openssl` (61 caracteres, nunca impresso). Verificado em produção: token forjado com o segredo padrão antigo → 401 |
| Primeiro backup de produção | Tarefa 0.2 | **FEITO em 2026-12-14**: `/root/sb-db-backups/sb-prod-20261214-185339.sql.gz` (840 KB), `sha256sum -c` OK, contém as 3 tabelas. A primeira execução falhou por um bug do script (aspas perdidas no `ssh`), corrigido em `c993f40` |

### Deploy de 2026-12-14 (autorizado pelo proprietário)

| Item | Resultado |
|---|---|
| O que foi publicado | branch `feature/second-brain-v2`, HEAD `d232fe8` (Tarefas 0.1–1.1 + Extra A). **A `main` não foi alterada.** A cópia antiga em hospedagem externa foi desativada pelo proprietário em 2026-12-14 |
| Antes | backup do banco (acima); cópia do `.env.local` em `/root/env.local.bak-20261214`; `JWT_SECRET` e `AI_SETTINGS_KEY` criados; `.env.local` passou de 644 para 600 |
| Dry-run | 1ª tentativa: build falhou no typecheck de `tests/` (o deploy enviava os testes, mas não `scripts/dev`, que eles importam) — produção não foi alterada; corrigido em `d232fe8` (testes não vão mais para produção). 2ª: OK |
| Verificação em produção | `REVISION` = `d232fe8`; PM2 online; `/login` 200 (interno e via https); `/api/admin/ai-settings` sem sessão 401; token forjado com o segredo antigo 401; dados idênticos à linha de base (8 usuários, 158 fragmentos, 13 conversas, último fragmento 2026-12-13 21:31:19); usuário do banco tem `ALL` em `second_brain` (cria `sb_settings`) |
| NÃO VERIFICADO | login real e o painel de chaves em produção (exigem a senha do admin, que só o proprietário tem); todas as sessões antigas caíram com o novo `JWT_SECRET` (esperado) |
| Rollback | versão anterior em `/root/sb-releases/20261214-185658` |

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

---

## 1.1 — Corrigir autenticação JWT

| Campo | Informação |
|---|---|
| ID | FASE 1 — TAREFA 1.1 |
| Objetivo | Sessões impossíveis de forjar: sem segredo padrão, validação completa do token, falha fechada sem configuração |
| Situação inicial | Dois códigos de JWT duplicados (`auth.ts` e `proxy.ts`), ambos com o segredo fixo `'second-brain-insecure-default'` quando `JWT_SECRET` falta (S1, e falta em produção); só conferia assinatura e `exp`; aceitava qualquer `alg` no header; payload decodificado com `atob` (nomes com acento corrompidos); `role` ausente virava `user` no Proxy; login devolvia `err.message` cru no 500; cookie do `/api/auth/profile` sem `secure` |
| Arquivos analisados | `src/lib/auth.ts`, `src/proxy.ts`, `src/app/api/auth/{login,register,me,profile}/route.ts`, `scripts/deploy.sh` |
| Arquivos criados | `src/lib/jwt.ts`, `tests/unit/jwt.test.ts` |
| Arquivos modificados | `src/lib/auth.ts` (JWT removido, só reexporta), `src/proxy.ts` (usa `jwt.ts`), `login`/`register` (checam `isJwtConfigured()` antes de tudo; login não vaza mais a mensagem interna), `profile` (cookie `secure` em produção), `scripts/deploy.sh` (passo [0]), `tests/integration/{api-auth.test.ts,helpers.ts}`, `AGENT.md`, `DEVELOPMENT.md`, `.env.example` |
| Implementação | `jwt.ts` sem `mysql2` (usável no Proxy). Segredo < 32 caracteres ou ausente → `signJWT` lança `JwtConfigError`, `verifyJWT` devolve `null` sempre, um aviso no log (sem o valor). Aceita só header `{alg:HS256, typ:JWT}`; exige `sub` não vazio, `email`/`name`/`plan` texto, `role` ∈ {admin,user}, `iat`/`exp` inteiros, `exp` > agora, `iat` ≤ agora + 60 s, `exp` > `iat`. Base64url decodificado como UTF-8 |
| Dependências novas | nenhuma |

### Testes executados (2026-12-14)

| # | Teste obrigatório | Onde | Resultado | Status |
|---|---|---|---|---|
| 1 | Login válido | `api-auth`: login da Alice → cookie → Proxy injeta `x-user-id`/`x-user-role` → `/api/auth/me` 200 com o id dela (nome com acento atravessa o token) | passou | APROVADO |
| 2 | Login inválido | senha errada e e-mail inexistente → 401 com a mesma mensagem; pendente/desativado 403; vazio 400 | passou | APROVADO |
| 3 | Token expirado | unit: válido 1 s antes do `exp`, recusado no `exp`; integração: Proxy 401 | passou | APROVADO |
| 4 | Token adulterado | payload trocado, assinatura alterada, outro segredo, segredo padrão antigo, `alg: none`, `alg: HS512`, 2/4 partes, base64 e JSON inválidos, 10 variações de campos inválidos (unit); payload trocado e HS512 no Proxy (integração) | todos recusados | APROVADO |
| 5 | Token ausente | `verifyJWT(undefined/null/'')` → null; Proxy sem cookie: API 401, página → `/login` | passou | APROVADO |
| 6 | Configuração sem `JWT_SECRET` | ausente, vazio e com 31 caracteres: não assina, não valida (nem token feito com o próprio valor curto); 32 caracteres aceito. Integração: login com senha certa → 500 "Autenticação indisponível…" sem cookie e sem citar JWT/secret; cadastro → 500 **sem criar o usuário**; Proxy recusa tokens do segredo de teste, do padrão antigo e de segredo vazio; `/api/auth/me` 401 | passou | APROVADO |
| 7 | Acesso sem autenticação | Proxy: sem cookie 401/307; `x-user-id` enviado pelo cliente é sobrescrito | passou | APROVADO |
| 8 | Os testes pegam regressão | mutações temporárias em `jwt.ts`: (a) sem checar `alg` → 2 testes falham; (b) volta do segredo padrão → 6 testes falham. Arquivo restaurado depois | confirmado | APROVADO |
| 9 | Pré-checagem do deploy | o trecho `awk` do passo [0] rodado localmente em arquivos de exemplo: sem a linha → vazio (recusa), `JWT_SECRET=` → 0, valor com aspas de 40 → 40, `'abc=def'` → 7, linha comentada ignorada; `bash -n` ok | passou | APROVADO localmente; **NÃO VERIFICADO na VPS** (exigiria rodar o deploy) |
| — | Suíte completa | `npm run test:all` | Vitest 71 passam + 5 falhas esperadas (eram 39); Playwright 10/10 (inclui 2 esperadas B11); exit 0; 78 s | APROVADO |
| — | Regressão | `tsc --noEmit`, `next build` (dentro do `test:e2e`), `env:check` | sem erros | APROVADO |

| Campo | Informação |
|---|---|
| Testes não executados | nenhum dos obrigatórios. O comportamento **em produção** não foi testado: nada foi publicado |
| Riscos | **Ao publicar esta versão na VPS sem `JWT_SECRET`, ninguém entra** — por isso o `deploy.sh` agora bloqueia. Definir o segredo invalida todas as sessões atuais (todos precisam entrar de novo). Logout ainda não revoga o token (Tarefa 1.2) |
| Pendências | autorização para criar o `JWT_SECRET` na VPS antes do próximo deploy |
| Próxima tarefa | 1.2 — Sessões revogáveis |

---

## Extra A — Inserção e configuração de chaves de API pelo admin

Pedido direto do proprietário (2026-12-14), fora da ordem do plano: as chaves de produção da OpenAI e da DeepSeek estão inválidas (auditoria B1) e trocá-las exigia editar o `.env` na VPS. Antecipa a parte "Inteligência artificial" da Tarefa 11.1, só para admin.

| Campo | Informação |
|---|---|
| ID | EXTRA A (relacionada: 11.1, 5.5, achado B5) |
| Objetivo | O admin insere, testa e troca chaves de API, modelos e o provedor principal pela tela Config, sem acesso ao servidor e sem expor as chaves |
| Situação inicial | Chaves só em variáveis de ambiente; `aiProviders.ts`, `embeddings.ts`, `tagger.ts` e `ingest/audio` liam `process.env` direto; a preferência `AI_CHAT_PROVIDER` era ignorada quando os dois provedores tinham chave (B5); `requireAdmin` copiado em duas rotas |
| Arquivos analisados | `src/lib/{aiProviders,embeddings,tagger,auth,db,rateLimit}.ts`, `src/proxy.ts`, `src/app/api/{ai/providers,query,ingest/audio,admin/users,admin/users/[id]}/route.ts`, `src/app/page.tsx`, `tests/**` |
| Arquivos criados | `src/lib/secretBox.ts`, `src/lib/aiSettings.ts`, `src/lib/adminGuard.ts`, `src/app/api/admin/ai-settings/route.ts`, `src/app/api/admin/ai-settings/test/route.ts`, `tests/unit/{secretBox,aiSettings}.test.ts`, `tests/integration/api-admin-ai-settings.test.ts`, `tests/e2e/admin-ai-settings.spec.ts` |
| Arquivos modificados | `src/lib/aiProviders.ts` (chave por parâmetro; B5 corrigido), `src/lib/embeddings.ts`, `src/lib/tagger.ts`, `src/app/api/{ai/providers,query,ingest/audio}/route.ts` (usam a configuração efetiva), `src/app/api/admin/users{,/[id]}/route.ts` (usam `adminGuard`), `src/app/page.tsx` (painel "Chaves de API (IA)"), `tests/unit/aiProviders.test.ts` (B5 deixa de ser falha esperada), `tests/integration/api-query.test.ts` (mock de `aiSettings`), `tests/setup/test-env.ts`, `.env.example` |
| Implementação | Tabela nova `sb_settings` (nome, valor, autor, data), criada com `CREATE TABLE IF NOT EXISTS` como as demais; nada existente é alterado. Chaves cifradas com AES-256-GCM (`AI_SETTINGS_KEY`, mín. 32 caracteres; sem ela não se salva chave: falha fechada). Precedência: admin > env > padrão, com cache de 30 s invalidado ao salvar. A API devolve só `••••` + 4 últimos caracteres e a origem (admin/.env/sem chave), com `cache-control: no-store`. Teste de chave usa a lista de modelos do provedor (não gasta tokens), timeout 10 s, URL fixa por provedor (sem SSRF). Rate limit: 20 gravações e 10 testes por minuto por admin. Rotas revalidam admin ativo no banco a cada chamada |
| Dependências novas | nenhuma (`node:crypto`) |

### Testes executados (2026-12-14)

| # | Teste | Onde | Resultado | Status |
|---|---|---|---|---|
| 1 | Só admin ativo acessa | integração: sem usuário, comum, pendente e desativado → 403 em GET, PUT e teste; nada gravado | passou | APROVADO |
| 2 | Chave guardada só cifrada | integração: valor no banco começa com `v1:` e não contém a chave; `updated_by` = admin | passou | APROVADO |
| 3 | Chave nunca volta inteira | integração: corpo do GET não contém a chave, só `••••a9a8`; e2e: a página não contém a chave e o campo é limpo após salvar | passou | APROVADO |
| 4 | A chave salva vale no app | integração: `/api/ai/providers` passa a mostrar DeepSeek configurado; `getAiEnv()` devolve a chave | passou | APROVADO |
| 5 | Provedor principal e modelo (B5) | unit + integração: escolha do admin respeitada; preferido sem chave é ignorado | passou | APROVADO |
| 6 | Remover chave | integração + e2e: volta a "Sem chave" / ao `.env`; linhas removidas do banco | passou | APROVADO |
| 7 | Entrada inválida | unit (8 casos) + integração: 400, nada gravado, mensagem não repete a chave | passou | APROVADO |
| 8 | Servidor sem `AI_SETTINGS_KEY` | unit: não cifra nem decifra (< 32 caracteres); integração: salvar chave → 503, nada gravado; chave salva ilegível é ignorada e o `.env` continua valendo | passou | APROVADO |
| 9 | Cifra adulterada / chave de cifra trocada | unit: devolve `null`, sem lançar | passou | APROVADO |
| 10 | Teste de chave | unit (fetch simulado): 200, 401, 402, 429, 500, timeout, falha de rede, sem ecoar a chave; integração: chave digitada, chave salva, provedor sem chave (não chama a rede), provedor inválido 400 | passou | APROVADO |
| 11 | Usuário comum não vê o painel | e2e desktop | passou | APROVADO |
| 12 | Os testes pegam regressão | mutações temporárias: (a) devolver a chave inteira no GET → 2 testes falham; (b) `requireAdmin` sem checar papel/status → 3 testes falham. Arquivos restaurados | confirmado | APROVADO |
| — | Suíte completa | `npm run test:all` | Vitest 118 passam + 4 falhas esperadas (eram 71 + 5; B5 deixou de ser falha esperada); Playwright 12 ok, 2 pulados (painel no celular, B11), 2 falhas esperadas B11; exit 0 | APROVADO |
| — | Regressão | `tsc --noEmit`, `next build`, `env:check` | sem erros | APROVADO |

| Campo | Informação |
|---|---|
| Testes não executados | e2e do painel no celular (pulado: B11 impede chegar à aba Config). Teste com chave **real** de provedor: nenhuma chave válida disponível (todas as do `.secrets` deram 401 em 2026-12-14). ESLint: continua BLOQUEADO (auditoria) |
| Riscos | Quem tiver acesso de admin pode trocar as chaves: a segurança depende do login de admin (Tarefas 1.2/1.3). `AI_SETTINGS_KEY` precisa ficar estável: se mudar, as chaves salvas ficam ilegíveis (o painel avisa). O cache de 30 s é por processo (hoje há um só, PM2 fork) |
| Pendências | Criar `AI_SETTINGS_KEY` no `.env.local` da VPS antes do deploy (sem ela o painel abre, mas não salva chaves). Deploy depende também do `JWT_SECRET` (1.1) |
| Commit | `cf6d98a` |
| Status | APROVADO no código; NÃO VERIFICADO em produção |
| Próxima tarefa | 1.2 — Sessões revogáveis |

---

## Extra B — Busca semântica com vetores locais (Ollama)

Pedido do proprietário (2026-12-14): reaproveitar o que o SALEIA já tem maduro. A chave OpenAI de produção está inválida, então a busca semântica não funcionava (só a busca por palavras). Antecipa a Tarefa 4.3.

| Campo | Informação |
|---|---|
| ID | EXTRA B (relacionada: 4.3, 4.4) |
| Objetivo | Gerar os vetores de busca sem OpenAI, com modelo local (`embeddinggemma`), sem perder nem misturar os vetores OpenAI existentes |
| Situação inicial | `embeddings.ts` só OpenAI; 101 de 158 fragmentos de produção com vetor OpenAI (1536 números); `cosineSimilarity` comparava vetores de tamanhos diferentes usando o menor tamanho (resultado sem sentido se os modelos fossem misturados) |
| Origem reaproveitada | SALEIA `services/embeddings/ollama_provider.py` e `docs/EMBEDDINGS_LOCAL.md`: `/api/embed` com `truncate`, retentativa em erro transitório, cache LRU por (modelo, texto) |
| Arquivos criados | `src/app/api/admin/embeddings/route.ts`, `tests/unit/embeddings.test.ts`, `tests/integration/embeddings-index.test.ts` |
| Arquivos modificados | `src/lib/embeddings.ts` (provedor configurável, Ollama, lotes de 16, cache, prefixos do EmbeddingGemma), `src/lib/knowledge.ts` (tabela `sb_fragment_embeddings`, leitura por modelo, indexação, remoção), `src/lib/search.ts` (vetores de tamanhos diferentes valem 0), `src/types/knowledge.ts`, `src/app/api/query/route.ts`, `src/app/api/{ingest,ingest/audio,ingest/url,ingest/youtube,upload}/route.ts` (gravam o modelo do vetor), `src/app/page.tsx` (card "Índice de busca" do admin), `scripts/dev/db-reset.mjs`, `tests/unit/search.test.ts`, `tests/integration/api-query.test.ts`, `tests/e2e/admin-ai-settings.spec.ts`, `.env.example` |
| Implementação | `EMBEDDING_PROVIDER=openai` (padrão, comportamento antigo) ou `ollama`. Tabela **nova** `sb_fragment_embeddings` (fragmento, modelo, dimensão, vetor), criada com `CREATE TABLE IF NOT EXISTS`; `sb_fragments.embedding` (OpenAI) não é alterado — vetor de outro modelo nunca vai para essa coluna. A pergunta só é comparada com vetores do mesmo modelo; fragmentos sem vetor do modelo ativo continuam achados pela busca por palavras. Admin indexa os pendentes em lotes de 32 (botão real, chamado em sequência até zerar). Prefixos do EmbeddingGemma (`task: search result | query:` / `title: none | text:`) |
| Infraestrutura (feita em 2026-12-14, autorizada) | Ollama 0.40.22 na VPS **200.141.20.12** (systemd, só `127.0.0.1:11434`, `MemoryMax=2G`, `CPUQuota=150%`, 1 modelo e 1 requisição por vez, descarrega após 10 min). Produção (77.42.30.4) chega até ele por túnel SSH (`sb-ollama-tunnel.service`, `127.0.0.1:11434` → VPS do Ollama), com usuário `sbtunnel` sem shell e chave restrita a `permitopen="127.0.0.1:11434"` (encaminhar para a porta 22 → "administratively prohibited"). Nenhuma porta nova aberta na internet |
| Dependências novas | nenhuma (`fetch`) |

### Testes executados (2026-12-14)

| # | Teste | Onde | Resultado | Status |
|---|---|---|---|---|
| 1 | Configuração e padrões | unit | passou | APROVADO |
| 2 | Chamada ao Ollama: corpo, retentativa (503 e rede), 404 com instrução, resposta malformada | unit (fetch simulado) | passou | APROVADO |
| 3 | Lotes de 16, cache, prefixos por tipo, falha → `null` / vetores vazios | unit | passou | APROVADO |
| 4 | Vetor local vai só para a tabela nova; coluna legada fica `[]`; leitura por modelo; remoção apaga vetores; outro usuário não apaga | integração | passou | APROVADO |
| 5 | Rota do admin: 403 para não admin; 409 no provedor legado; Ollama fora → 502 sem gravar; indexa até zerar | integração | passou | APROVADO |
| 6 | Card do admin (provedor legado, sem botão) e invisível para usuário comum | e2e desktop | passou | APROVADO |
| 7 | Os testes pegam regressão | mutações: (a) gravar vetor local na coluna legada → 2 falham; (b) tirar a trava de tamanho do cosseno → 1 falha. Restaurados | confirmado | APROVADO |
| 8 | Ollama real | VPS 200.141.20.12: 768 dimensões; 1ª chamada 3 s (carga), seguintes 0,04 s; pela produção via túnel → vetor OK | passou | APROVADO |
| 9 | Qualidade em português (6 trechos, 5 perguntas) | VPS: o trecho certo em 1º lugar nas 4 perguntas com resposta; com prefixos, relevantes 0,38–0,52 e irrelevantes ≤ 0,25 ("capital da mongólia" ≤ 0,08); sem prefixos irrelevantes chegavam a 0,37 | passou | APROVADO |
| — | Suíte completa | Vitest 139 passam + 4 falhas esperadas; Playwright 13 ok, 2 pulados (B11), 2 falhas esperadas B11; `tsc`, `next build`, `env:check` OK | | APROVADO |

| Campo | Informação |
|---|---|
| Testes não executados | Pergunta real pelo chat com login (exige a senha do admin, só o proprietário tem). Avaliação com conjunto rotulado (Recall@K) fica para a 4.4 |
| Riscos | A VPS do Ollama vira dependência da busca semântica: se cair ou o túnel cair, a busca volta para palavras (sem erro para o usuário). Trocar de modelo exige reindexar (o botão do admin faz isso) |
| Pendências | nenhuma |
| Status | APROVADO |
| Próxima tarefa | 1.2 — Sessões revogáveis |

### Deploy do Extra B — 2026-12-14 (autorizado pelo proprietário)

| Item | Resultado |
|---|---|
| Antes | backup do banco `/root/sb-db-backups/sb-prod-20261214-193712.sql.gz` (840 KB); cópia do `.env.local` em `/root/env.local.bak-20261214-extraB`; acrescentados `EMBEDDING_PROVIDER=ollama` e `OLLAMA_BASE_URL=http://127.0.0.1:11434` (arquivo segue 600) |
| Publicação | `deploy.sh --dry-run` OK, depois `deploy.sh`: `REVISION` = `88ea2bf`; PM2 online; `/login` 200 (interno e https); `/api/admin/embeddings` sem sessão 401; logs sem erro |
| Indexação | script avulso no servidor (mesmo modelo, prefixos e tabela da rota do admin; só INSERT em `sb_fragment_embeddings`; apagado depois): 158 de 158 fragmentos, todos com 768 dimensões, em 80 s. `sb_fragments` não foi alterada |
| Busca real nos dados de produção | 12 fragmentos sorteados, pergunta = 12 palavras do próprio fragmento, comparada só com os fragmentos do mesmo usuário: o fragmento de origem ficou entre os 6 enviados ao chat em 11 de 12 (posições 1,1,1,2,2,1,4,1,3,2,1,8). Só posições foram impressas, nenhum conteúdo |
| Rollback | versão anterior em `/root/sb-releases/20261214-194010`; tirar `EMBEDDING_PROVIDER` do `.env.local` volta ao comportamento antigo sem perder nada |

---

## Extra C — Groq: chave no admin e transcrição de áudio

Pedido do proprietário (2026-12-14): "não tem opção da Groq" no painel de chaves. A transcrição de áudio dependia só do Whisper da OpenAI, cuja chave de produção está inválida.

| Campo | Informação |
|---|---|
| ID | EXTRA C (relacionada: 3.3, 5.5, 11.1, 12.3) |
| Objetivo | Admin cadastra e testa a chave da Groq; o áudio passa a ser transcrito pela Groq (`whisper-large-v3-turbo`), com a OpenAI (`whisper-1`) como reserva; a Groq também fica disponível para o chat |
| Origem reaproveitada | MeLembraAI `server/ai_command_server/transcricao.py` (Groq Whisper, idioma pt, temperatura 0, erros 429/HTTP tratados) e `providers.py` (modelos gpt-oss na Groq) |
| Arquivos criados | `src/lib/transcription.ts`, `tests/unit/transcription.test.ts`, `tests/integration/api-ingest-audio.test.ts` |
| Arquivos modificados | `src/lib/aiProviders.ts` (provedor `groq`, compatível com OpenAI; último na ordem automática), `src/app/api/ingest/audio/route.ts` (usa `transcription.ts`; erros claros 503/502/413/429 em vez de 500 com a mensagem crua), `src/app/page.tsx` (texto do "Automático"), `tests/unit/aiProviders.test.ts`, `tests/e2e/admin-ai-settings.spec.ts`, `tests/setup/test-env.ts`, `.env.example` |
| Implementação | O painel de chaves é genérico: a Groq aparece sozinha (salvar cifrado, máscara, teste pela lista de modelos `https://api.groq.com/openai/v1/models`, modelo editável). Transcrição por `fetch` + `FormData` (sem SDK), timeout 110 s |
| Dependências novas | nenhuma. O pacote `openai` deixou de ser usado em `src/` (remoção fica como pendência, para não mexer em `package-lock` nesta tarefa) |

### Testes executados (2026-12-14)

| # | Teste | Onde | Resultado | Status |
|---|---|---|---|---|
| 1 | Escolha do transcritor: Groq > OpenAI > nenhum; modelo configurável | unit | passou | APROVADO |
| 2 | Requisição multipart (modelo, idioma, chave no cabeçalho) e erros 401/413/429/500/rede/JSON inválido, sem expor a chave | unit (fetch simulado) | passou | APROVADO |
| 3 | Groq como provedor de chat: ordem automática, preferido, modelo padrão, URL de teste | unit | passou | APROVADO |
| 4 | Rota de áudio: sem chave → 503 sem chamar a rede; com Groq → transcreve pela Groq e salva como `voice`; chave recusada → 502 e nada salvo | integração | passou | APROVADO |
| 5 | Painel mostra a Groq ("Sem chave") e a opção no provedor principal | e2e desktop | passou | APROVADO |
| 6 | Os testes pegam regressão | mutação: preferir OpenAI à Groq → 2 testes falham. Restaurado | confirmado | APROVADO |
| — | Suíte completa | Vitest 151 passam + 4 falhas esperadas; Playwright 13 ok, 3 pulados (B11), 2 falhas esperadas B11; `tsc` e `next build` OK | | APROVADO |

| Campo | Informação |
|---|---|
| Testes não executados | Chamada real à Groq: não há chave da Groq disponível (o proprietário vai cadastrá-la pelo painel) |
| Riscos | Plano gratuito da Groq tem limite por minuto (429 vira mensagem clara) |
| Status | APROVADO (chamada real à Groq NÃO VERIFICADA: falta a chave) |
| Próxima tarefa | 1.2 — Sessões revogáveis |

### Deploy do Extra C — 2026-12-14 (autorizado pelo proprietário)

| Item | Resultado |
|---|---|
| Antes | backup `/root/sb-db-backups/sb-prod-20261214-195651.sql.gz` (840 KB); `.env.local` não foi alterado |
| Publicação | dry-run OK, depois `deploy.sh`: `REVISION` = `ef2e40c`; PM2 online; `/login` 200 (interno e https); `/api/admin/ai-settings` e `/api/ingest/audio` sem sessão 401; a VPS alcança `api.groq.com` (401 sem chave, esperado); túnel do Ollama ativo; nenhum erro novo no log |
| Rollback | versão anterior em `/root/sb-releases/20261214-195735` |

---

## 1.2 — Sessões revogáveis

| Campo | Informação |
|---|---|
| ID | 1.2 (resolve o achado S5 da auditoria) |
| Objetivo | Sessões controladas pelo servidor: encerrar a atual, encerrar as outras, revogar, invalidar após troca de senha e bloquear na hora usuário desativado |
| Situação inicial | O Proxy só conferia a assinatura do JWT (30 dias). Logout só apagava o cookie: o token copiado continuava valendo. Usuário desativado ou rebaixado mantinha o acesso pelo token. Papel e plano vinham do token. `/api/auth/*` inteiro era público no Proxy (me e profile se autenticavam sozinhos) |
| Arquivos analisados | `src/proxy.ts`, `src/lib/{jwt,auth,adminGuard}.ts`, `src/app/api/auth/*`, `src/app/api/admin/users/**`, `src/app/page.tsx`, `node_modules/next/dist/docs` (Proxy roda em Node.js: pode consultar o banco) |
| Arquivos criados | `src/lib/sessions.ts`, `src/app/api/auth/sessions/route.ts`, `src/app/api/auth/sessions/[id]/route.ts`, `tests/integration/sessions.test.ts`, `tests/integration/sessions-db-down.test.ts`, `tests/e2e/sessions.spec.ts` |
| Arquivos modificados | `src/lib/jwt.ts` (exige `sid`), `src/proxy.ts`, `src/app/api/auth/{login,register,logout,me,profile}/route.ts`, `src/app/api/admin/users/[id]/route.ts`, `src/lib/auth.ts` (excluir usuário apaga sessões e, corrigindo o Extra B, os vetores dos fragmentos dele), `src/app/page.tsx` (card "Sessões ativas", botão "Encerrar sessões" do admin, aviso na troca de senha), `scripts/dev/db-reset.mjs`, `tests/unit/jwt.test.ts`, `tests/integration/{helpers,api-auth}.ts` |
| Implementação | Tabela **nova** `sb_sessions` (id, usuário, criada, último uso, expira, revogada em/motivo, navegador, IP), `CREATE TABLE IF NOT EXISTS`. O login cria a sessão e o token leva o `sid`. O Proxy, a cada requisição, confere assinatura + sessão não revogada e não vencida + usuário `active`, e injeta id, sessão, papel e plano **lidos do banco**. Banco fora do ar → 503 (nunca deixa passar). Públicos no Proxy agora são só login, cadastro, recuperação e logout. Troca de senha pelo usuário: encerra as outras sessões e mantém a atual. Admin: redefinir senha, desativar/pôr em espera ou "Encerrar sessões" → todas as sessões do usuário caem (na própria senha, mantém a atual). Último uso atualizado no máximo a cada 5 min; sessões vencidas há mais de 30 dias são apagadas no login |
| Dependências novas | nenhuma |

### Testes executados (2026-12-14)

| # | Teste obrigatório / extra | Onde | Resultado | Status |
|---|---|---|---|---|
| 1 | Logout efetivo: o mesmo token é recusado depois (Proxy e `/api/auth/me`) | integração + e2e (cookie copiado em outro navegador → 401) | passou | APROVADO |
| 2 | Reutilização de sessão revogada: encerrar uma, encerrar a atual (apaga o cookie), encerrar outras; reutilizar → 401; sessão de outro usuário → 404 e continua valendo | integração + e2e (dois navegadores) | passou | APROVADO |
| 3 | Usuário desativado com token antes válido: bloqueado na hora; reativar não ressuscita a sessão; status mudado direto no banco também bloqueia; papel rebaixado vale na próxima requisição | integração | passou | APROVADO |
| 4 | Alteração de senha: pelo usuário (outras caem, atual fica, senha antiga não entra); senha atual errada não derruba nada; redefinida pelo admin (todas caem); admin na própria senha (mantém a atual) | integração | passou | APROVADO |
| 5 | Expiração: sessão vencida no banco com token em prazo → 401; token vencido com sessão viva → 401 | integração | passou | APROVADO |
| 6 | Token sem `sid` (emitido antes desta versão) ou com `sid` inexistente → 401 | unit + integração | passou | APROVADO |
| 7 | Banco indisponível → 503 na API e na página, sem injetar identidade | integração (banco simulado) | passou | APROVADO |
| 8 | Excluir usuário apaga as sessões dele | integração | passou | APROVADO |
| 9 | Os testes pegam regressão | mutações: (a) não checar revogação → 8 falham; (b) não checar status → 2 falham; (c) troca de senha sem revogar → 1 falha. Restaurados | confirmado | APROVADO |
| — | Suíte completa | Vitest 173 passam + 4 falhas esperadas; Playwright 14 ok, 4 pulados (B11), 2 falhas esperadas B11; `tsc` e `next build` OK | | APROVADO |

| Campo | Informação |
|---|---|
| Testes não executados | e2e das sessões no celular (B11 impede chegar à aba Config) |
| Riscos | **No deploy, todos os tokens atuais (sem `sid`) deixam de valer: todo mundo precisa entrar de novo uma vez.** Uma consulta ao banco por requisição (indexada; aceitável para uso pessoal). Se o banco cair, o app responde 503 em vez de deixar passar |
| Status | APROVADO no código; NÃO VERIFICADO em produção |
| Próxima tarefa | 1.3 — Administração e cadastro pessoal |

---

## 1.3 — Administração e cadastro pessoal

| Campo | Informação |
|---|---|
| ID | 1.3 |
| Objetivo | Preservar os usuários existentes, eliminar a criação automática de administrador em instalação pública e permitir abrir/fechar o cadastro público |
| Situação inicial | O primeiro cadastro de uma instalação vazia virava admin automaticamente (qualquer visitante); contagem e criação sem trava (corrida). Cadastro sempre aberto. Erros do banco iam crus para a tela (`catch` devolvia `err.message`); e-mail repetido respondia "E-mail já cadastrado" (revela quem tem conta) |
| Arquivos analisados | `src/app/api/auth/register/route.ts`, `src/lib/auth.ts`, `src/app/api/admin/users/**`, `src/app/register/page.tsx`, `src/app/page.tsx` |
| Arquivos criados | `src/lib/registration.ts`, `src/app/api/admin/registration/route.ts`, `tests/integration/registration.test.ts`, `tests/e2e/registration.spec.ts` |
| Arquivos modificados | `src/app/api/auth/register/route.ts` (usa `registration.ts`; GET público `{open}`; mensagens genéricas), `src/app/register/page.tsx` (aviso e sem formulário quando fechado), `src/app/page.tsx` (seletor "Cadastro público" no gerenciamento de usuários), `.env.example` |
| Implementação | Com o banco vazio, só o e-mail de `ADMIN_BOOTSTRAP_EMAIL` (env do servidor, sem diferenciar maiúsculas) cria o primeiro admin; sem ele, cadastro → 403. Contagem e criação sob `GET_LOCK` do MySQL. Papel/status/plano sempre decididos no servidor. Modo do cadastro: admin (`sb_settings`, `auth.registration`) > `REGISTRATION_MODE` > `open` (comportamento atual, para não mudar a produção sem decisão do dono). E-mail repetido responde igual a um cadastro novo. **Nenhum usuário existente é alterado** (produção: 1 admin, 6 ativos, 1 pendente) |
| Dependências novas | nenhuma |

### Testes executados (2026-12-14)

| # | Teste obrigatório / extra | Onde | Resultado | Status |
|---|---|---|---|---|
| 1 | Usuário autorizado entra; pendente e desativado → 403 sem cookie | integração | passou | APROVADO |
| 2 | Cadastro aberto cria conta pendente comum, ignorando `role/status/plan` do corpo; não entra até aprovação | integração | passou | APROVADO |
| 3 | E-mail já cadastrado: mesma resposta, nada criado, senha original intacta | integração | passou | APROVADO |
| 4 | Cadastro desativado: 403 sem criar; status público `{open:false}`; env vs. escolha do admin; modo inválido 400 | integração + e2e (admin fecha → `/register` avisa e some o formulário; reabre → volta) | passou | APROVADO |
| 5 | Elevação de privilégios: perfil ignora papel/plano; comum, pendente, desativado e anônimo → 403 nas 10 rotas administrativas; admin não se rebaixa, não se desativa, último admin não é excluído | integração | passou | APROVADO |
| 6 | Banco vazio sem `ADMIN_BOOTSTRAP_EMAIL`: visitante não vira admin; com ele, outro e-mail é recusado | integração (sb_users esvaziada e restaurada no próprio teste) | passou | APROVADO |
| 7 | Tentativas simultâneas do primeiro admin (4 do dono + 4 intrusos): exatamente 1 admin, 1 sessão, nenhum erro 500, intrusos no máximo pendentes | integração | passou | APROVADO |
| 8 | Os testes pegam regressão | mutações: (a) sem a trava → 3 respostas 500 na corrida, teste falha; (b) sem a regra do e-mail de bootstrap → 3 falham. Restaurados. Observação honesta: dois admins já eram impossíveis pela regra do e-mail + e-mail único no banco; a trava elimina os erros da corrida | confirmado | APROVADO |
| — | Suíte completa | Vitest 186 passam + 4 falhas esperadas; Playwright 15 ok, 5 pulados (B11), 2 falhas esperadas B11; `tsc` e `next build` OK | | APROVADO |

| Campo | Informação |
|---|---|
| Testes não executados | e2e do seletor no celular (B11) |
| Riscos | Instalação nova sem `ADMIN_BOOTSTRAP_EMAIL` não aceita cadastro nenhum até configurar (intencional). Produção já tem admin: nada muda lá até o dono fechar o cadastro no painel |
| Status | APROVADO no código; NÃO VERIFICADO em produção |
| Próxima tarefa | 1.4 — Proteção contra SSRF |

### Deploy das Tarefas 1.2 e 1.3 — 2026-12-14 (autorizado pelo proprietário)

| Item | Resultado |
|---|---|
| Antes | backup `/root/sb-db-backups/sb-prod-20261214-223453.sql.gz` (840 KB); `.env.local` não foi alterado |
| Publicação | dry-run OK, depois `deploy.sh`: `REVISION` = `0ab0efd`; PM2 online |
| Verificação | `/login` e `/register` 200; `/` sem sessão → 307 para `/login`; `/api/fragments`, `/api/auth/me`, `/api/auth/sessions`, `/api/admin/registration` sem sessão → 401; `GET /api/auth/register` → `{"open":true}` (cadastro segue aberto, como antes); https 200; dados iguais (1 admin, 6 ativos, 1 pendente; 158 fragmentos; 13 conversas); nenhum erro novo no log |
| Efeito esperado | todos os tokens anteriores (sem `sid`) deixaram de valer: cada usuário entra de novo uma vez |
| NÃO VERIFICADO | login real em produção e o card "Sessões ativas" (exigem a senha do dono) |
| Rollback | versão anterior em `/root/sb-releases/20261214-223546` |

---

## 1.4 — Proteção contra SSRF

| Campo | Informação |
|---|---|
| ID | 1.4 |
| Objetivo | Impedir que a importação de URL seja usada para acessar a rede interna, serviços locais ou metadados da infraestrutura |
| Situação inicial | `ingest/url` fazia `fetch` de qualquer http/https: `localhost`, a rede do Docker (`172.20.0.1`, onde rodam os apps da VPS), `169.254.169.254`, IPs em decimal/hex/octal e redirecionamentos para qualquer lugar; sem limite de tamanho; mensagens de erro internas iam para a tela |
| Arquivos analisados | `src/app/api/ingest/url/route.ts`, `src/lib/youtubeTranscript.ts` (só acessa domínios do YouTube: fora do escopo) |
| Arquivos criados | `src/lib/safeFetch.ts`, `tests/unit/safeFetch.test.ts`, `tests/integration/api-ingest-url.test.ts` |
| Arquivos modificados | `src/app/api/ingest/url/route.ts` |
| Implementação | Só http/https, portas 80/443, sem usuário:senha. DNS resolvido e **todos** os IPs precisam ser públicos (`net.BlockList`: loopback, privadas, CGNAT, link-local/metadados, multicast, reservados, documentação, IPv6 local/ULA/link-local, NAT64, 6to4, IPv4 embutido em IPv6); nomes `localhost`, `*.localhost`, `*.internal`, `*.local` recusados. A conexão usa o IP já validado (`lookup` fixado) — DNS rebinding não escapa. Redirecionamentos seguidos à mão (máx. 5), cada um revalidado. Timeout total 15 s; limite de 5 MB contado **depois** de descomprimir (gzip/deflate/br); só `text/html`, `application/xhtml+xml`, `text/plain`; charset respeitado. Erros com códigos e mensagens prontas (400/413/415/422/502/504), sem detalhe interno. JSDOM segue sem baixar recursos nem executar scripts |
| Restrição de saída de rede | Não aplicada no sistema (a VPS é compartilhada; firewall de saída afetaria os outros apps). A proteção fica na aplicação |
| Dependências novas | nenhuma (`node:http/https/dns/net/zlib`) |

### Testes executados (2026-12-14)

| # | Teste obrigatório / extra | Onde | Resultado | Status |
|---|---|---|---|---|
| 1 | URL pública válida (UTF-8, latin1, gzip, redirecionamento permitido) | unit, servidor HTTP local real | passou | APROVADO |
| 2 | URL inválida: texto, ftp, file, javascript, credenciais, portas 22 e 3306 | unit + integração | passou | APROVADO |
| 3 | Destino privado bloqueado: 15 formas (127.0.0.1, localhost, 10/8, 172.20.0.1, 192.168, 169.254.169.254, metadata.google.internal, [::1], [::ffff:127.0.0.1], 2130706433, 0x7f.1, 0177.0.0.1, 0.0.0.0, *.local), sem nenhuma conexão; nome que resolve para IP interno; nome com IP público + interno | unit + integração (rota responde 400 e nada é salvo) | passou | APROVADO |
| 4 | Redirecionamento proibido: para metadados, para rede privada (o 1º salto acontece, o destino não), para ftp; em excesso | unit | passou | APROVADO |
| 5 | Resposta excessivamente grande: Content-Length, sem Content-Length (corte em streaming), bomba de compressão | unit | passou | APROVADO |
| 6 | Timeout: servidor que não responde → TIMEOUT em < 2 s com limite de 300 ms | unit | passou | APROVADO |
| 7 | Erro de DNS: resolvedor falha; `nao-existe.invalid` real | unit + integração (422) | passou | APROVADO |
| 8 | Extras: conteúdo não-texto (PDF) → 415; 404 → 422; 37 endereços na tabela público/bloqueado | unit | passou | APROVADO |
| 9 | Os testes pegam regressão | mutações: (a) todo IP público → 39 falham; (b) redirecionamento sem revalidar → 1 falha; (c) sem limite no conteúdo → 2 falham. Restaurado | confirmado | APROVADO |
| 10 | Sites reais (manual, fora da suíte) | example.com (http e https) OK; pt.wikipedia.org 200, 401 mil caracteres; `localtest.me` (DNS público que aponta para 127.0.0.1) → recusado | passou | APROVADO |
| — | Suíte completa | Vitest 263 passam + 4 falhas esperadas; Playwright 15 ok, 5 pulados, 2 falhas esperadas B11; `tsc`, `next build`, `env:check` OK | | APROVADO |

| Campo | Informação |
|---|---|
| Testes não executados | Redirecionamento real de um site público para IP interno (o httpbin respondeu 403 antes); coberto pelo servidor local |
| Riscos | Sites em portas fora de 80/443 deixam de ser importáveis (intencional) |
| Status | APROVADO no código; NÃO VERIFICADO em produção |
| Próxima tarefa | 1.5 — Segurança de uploads |

### Deploy da 1.4 — 2026-12-14 (autorizado pelo proprietário)

| Item | Resultado |
|---|---|
| Antes | backup `/root/sb-db-backups/sb-prod-20261214-224949.sql.gz` (840 KB) |
| Publicação | dry-run OK, depois `deploy.sh`: `REVISION` = `6111e70`; PM2 online; `/login` 200; `/api/ingest/url` sem sessão 401 |
| Verificação na própria VPS (Node 22, o mesmo `safeFetch.ts`) | `https://example.com/` → 200; `http://172.20.0.1:3001/login`, `http://127.0.0.1:3333/health`, `http://77.42.30.4:3001/`, `http://api.seconbrain.com.br:3333/` → recusados (porta); `http://169.254.169.254/` → recusado (endereço). Arquivos temporários apagados |
| Rollback | versão anterior em `/root/sb-releases/20261214-225056` |

---

## 1.5 — Segurança de uploads

| Campo | Informação |
|---|---|
| ID | 1.5 |
| Objetivo | Upload de .txt/.md/.pdf com limites, validação do conteúdo real e erros claros, sem derrubar o servidor |
| Situação inicial | **Todo PDF falhava (B3)**: a rota chamava `pdf-parse` como função (API da v1), mas a v2 instalada exporta a classe `PDFParse`. Um stub local `src/types/pdf-parse.d.ts` com os tipos da v1 escondia o erro do compilador, e o `catch` mostrava "certifique-se de que não está criptografado". Sem limite de tamanho, páginas, texto ou fragmentos; extensão decidida só pelo nome; `.txt` binário era aceito; nome do arquivo gravado sem limpeza; erro inesperado virava 500 sem tratamento |
| Arquivos analisados | `src/app/api/upload/route.ts`, `src/lib/chunker.ts`, `src/types/pdf-parse.d.ts`, tipos e exceções do `pdf-parse` 2.4.5, doc `proxyClientMaxBodySize` e `serverExternalPackages` do Next 16, `scripts/deploy.sh` |
| Arquivos criados | `src/lib/uploadExtract.ts`, `tests/helpers/makePdf.ts` (gera PDFs válidos, com várias páginas ou protegidos, sem dependência), `tests/unit/uploadExtract.test.ts`, `tests/integration/api-upload.test.ts`, `tests/e2e/upload.spec.ts` |
| Arquivos modificados | `src/app/api/upload/route.ts`, `next.config.ts`, `.env.example`, `AGENT.md` e `DEVELOPMENT.md` (árvore de pastas) |
| Arquivo removido | `src/types/pdf-parse.d.ts` (tipos errados; agora valem os do próprio pacote) |
| Implementação | Limites por variável de ambiente: `UPLOAD_MAX_BYTES` (8 MB), `UPLOAD_MAX_PAGES` (200), `UPLOAD_MAX_CHARS` (500 mil), `UPLOAD_MAX_FRAGMENTS` (400), `UPLOAD_PDF_TIMEOUT_MS` (30 s). Tamanho conferido pelo `Content-Length` **antes** de ler o corpo e de novo pelo tamanho do arquivo. Extensões: pdf, txt, md, markdown. Conteúdo real: PDF precisa ter `%PDF-` no 1º KB; texto não pode começar com assinatura binária (PDF, ZIP/DOCX, PNG, GIF, JPEG, EXE, ELF, GZIP, RAR, 7z, OLE) nem ter caracteres de controle; UTF-8 estrito, com volta para Windows-1252 (arquivos antigos do Bloco de Notas). PDF: `PDFParse` com `isEvalSupported: false`, lê só até o limite de páginas e recusa se o total passar dele, com tempo máximo e `destroy()` sempre; senha → 422 "protegido por senha"; estrutura inválida → 422 "corrompido"; a causa real vai para o log (tipo e mensagem, sem o conteúdo). Nome: só o nome-base, sem caracteres de controle nem de direção do texto, até 200 caracteres. Status: 413 (limites), 415 (formato ou extensão incompatível), 422 (corrompido, senha, tempo), 400 (vazio, envio inválido); erro inesperado → 500 genérico |
| Arquivos temporários | Nenhum é criado: tudo acontece em memória (`arrayBuffer`), então não há o que limpar |
| `next.config.ts` | `serverExternalPackages: ["pdf-parse"]`. Empacotado pelo Next, o pdf.js não acha o `pdf.worker.mjs` e **todo PDF falha no build de produção**, embora passe nos testes de rota. Achado pelo teste e2e; ver abaixo |
| Por que 8 MB | O proxy do Next guarda no máximo 10 MB do corpo e corta o resto **sem erro** (`proxyClientMaxBodySize`). Acima disso o arquivo chegaria truncado; o limite configurável tem teto de 9,5 MB |
| Dependências novas | nenhuma |

### Testes executados (2026-12-14/15)

| # | Teste obrigatório / extra | Onde | Resultado | Status |
|---|---|---|---|---|
| 1 | PDF válido (2 páginas; texto sem os marcadores "-- N of M --") | unit + integração (salva no banco com o nome do arquivo) + e2e no build de produção | passou | APROVADO |
| 2 | TXT válido (UTF-8 com BOM; Latin-1) | unit + integração | passou | APROVADO |
| 3 | Markdown válido | unit + integração | passou | APROVADO |
| 4 | Arquivo corrompido; PDF protegido por senha | unit + integração (422, nada salvo) + e2e (mensagem na tela) | passou | APROVADO |
| 5 | Acima do limite: pelo tamanho do arquivo; pelo `Content-Length` sem ler o corpo (`formData` nem é chamado); 9 MB e 12 MB no servidor real | unit + integração + e2e (413) | passou | APROVADO |
| 6 | Formato não suportado (.png, .xlsx, .docx, sem extensão, `x.pdf.exe`) | unit + integração (415) | passou | APROVADO |
| 7 | Extensão incompatível com o conteúdo: PDF como .txt, PNG como .md, ZIP/DOCX como .txt, EXE como .txt, binário com bytes nulos, texto como .pdf, PNG como .pdf | unit + integração (415, nada salvo) | passou | APROVADO |
| 8 | Extras: limite de páginas, de texto e de fragmentos; vazio; nome com caminho (`../../etc/segredo.txt` → `segredo.txt`); corpo que não é multipart → 400; mensagens sem detalhe interno | unit + integração | passou | APROVADO |
| 9 | PDF real (gerado pelo Chromium: fontes embutidas, streams comprimidos, acentos) | teste avulso, fora da suíte | 2 páginas, 4.272 caracteres, acentos preservados. O código antigo, com o mesmo PDF: `TypeError: default is not a function` (B3 reproduzido) | APROVADO |
| 10 | Os testes pegam regressão | 10 mutações, todas pegas: sem assinaturas binárias (1 falha), sem checagem de controle (1), sem limite de páginas (2), sem checar `%PDF-` (3), senha tratada como corrompido (2), sem limite de texto (1), de fragmentos (1), de bytes (1), sem checagem do `Content-Length` (1), sem limpar o nome (2). Sem o `serverExternalPackages`, o e2e do PDF falha nos dois aparelhos | confirmado | APROVADO |
| — | Suíte completa | Vitest 309 passam + 4 falhas esperadas; Playwright 18 ok (inclui as 2 falhas esperadas B11), 6 pulados; `tsc`, `next build`, `env:check` OK. ESLint segue BLOQUEADO pelo problema já registrado na auditoria (plugin incompatível com o ESLint 10) | | APROVADO |

### Achados novos

| Achado | Situação |
|---|---|
| O áudio (`/api/ingest/audio`) aceita até 25 MB, mas o proxy entrega no máximo 10 MB: um áudio entre 10 e 25 MB chega truncado e a transcrição falha ou sai incompleta | NÃO corrigido nesta tarefa (fora do escopo). Opções: baixar o limite do áudio para ~9,5 MB ou subir `proxyClientMaxBodySize` (custa memória por requisição). Proposto para a Tarefa 1.7 |
| O stub `src/types/pdf-parse.d.ts` mascarava a quebra do B3 no `tsc` | corrigido (arquivo removido) |

| Campo | Informação |
|---|---|
| Testes não executados | PDF escaneado (só imagem): recusado como "sem texto legível", mas sem OCR; não testado com um arquivo real. Tempo máximo do PDF: o leitor roda na mesma thread, então um PDF que trave a CPU não é interrompido no meio de uma página; o limite de páginas e de bytes reduz esse risco |
| Riscos | Arquivos acima de 8 MB, que antes eram aceitos (e PDFs, que sempre falhavam), agora recebem 413. TXT em codificações que não sejam UTF-8 nem Windows-1252 podem sair com acentos trocados |
| Status | APROVADO (em produção desde 2026-12-15) |
| Próxima tarefa | 1.6 — Isolamento de dados |

### Deploy da 1.5 — 2026-12-15 (autorizado pelo proprietário)

| Item | Resultado |
|---|---|
| Antes | backup `/root/sb-db-backups/sb-prod-20261215-005006.sql.gz` (840 KB) |
| Publicação | dry-run OK, depois `deploy.sh`: `REVISION` = `b4c3cd8`; PM2 online; `https://seconbrain.com.br/login` 200; `/api/upload` sem sessão 401 |
| Verificação na VPS | o build não copiou o `pdf.worker` para os chunks (pdf-parse carregado de `node_modules`); um PDF lido no servidor com o `pdf-parse` instalado → 1 página, texto correto. Arquivo de teste apagado |
| NÃO VERIFICADO | upload real pela tela em produção (exige sessão do proprietário) |
| Rollback | versão anterior em `/root/sb-releases/20261215-005101` |

---

## 1.6 — Isolamento de dados

| Campo | Informação |
|---|---|
| ID | 1.6 |
| Objetivo | Nenhum usuário consulta, altera, exporta ou apaga dados de outro; toda operação usa a identidade validada pelo servidor |
| Situação inicial | As consultas já filtravam por `user_id` e o Proxy sobrescrevia `x-user-id` nas rotas protegidas. Pontos fracos: (1) **B9**: apagar fragmento alheio respondia `{"ok":true}` (não apagava); idem para conversa; (2) as rotas usavam `x-user-id ?? ''`: sem o cabeçalho, consultavam e gravavam como usuário vazio em vez de recusar; (3) nas rotas públicas o Proxy repassava `x-user-id`/`x-user-role` enviados pelo cliente; (4) o upsert de fragmentos (`ON DUPLICATE KEY UPDATE text`) sobrescreveria o texto de um fragmento de outro usuário se o id colidisse, e gravaria o vetor nele; (5) `vault/graph` tinha pool MySQL próprio com host e usuário de outro sistema embutidos como padrão (já na auditoria); (6) a tela mandava `x-user-id` do navegador ao apagar usuário (inofensivo, mas enganoso) |
| Rotas auditadas | `fragments` (GET/DELETE), `fragments/[id]`, `history` (GET/DELETE), `history/[id]`, `vault/export`, `vault/graph`, `query`, `ingest`, `ingest/url`, `ingest/youtube`, `ingest/audio`, `upload`, `auth/me`, `auth/profile`, `auth/sessions`, `auth/sessions/[id]`, `admin/*` (operam sobre outros usuários por definição; exigem admin ativo conferido no banco), `ai/providers` (não lê dados de usuário), `auth/login`/`register`/`recover`/`logout` (públicas) |
| Arquivos criados | `src/lib/requestUser.ts`, `tests/integration/isolation.test.ts` |
| Arquivos modificados | `src/proxy.ts`, `src/lib/knowledge.ts`, `src/lib/history.ts`, as 12 rotas de dados acima, `src/app/page.tsx`, `tests/integration/api-auth.test.ts` (B9 vira teste normal), `tests/integration/api-query.test.ts`, `docs/TESTING.md` |
| Implementação | `requestUserId()` lê a identidade injetada pelo Proxy; sem ela, **401** (nunca usuário vazio). O Proxy descarta `x-user-id`, `x-session-id`, `x-user-role` e `x-user-plan` vindos do cliente em **todas** as rotas, inclusive as públicas. `deleteFragment`/`deleteConversation` devolvem se apagaram; a rota responde **404** para registro alheio, com a mesma mensagem de um inexistente (não revela que existe). Upsert: o texto só muda se o dono for o mesmo, e o vetor só é gravado se o fragmento com aquele id for do usuário. Grafo usa o pool compartilhado (`lib/db`), sem padrões embutidos. Erros 500 das rotas de histórico/fragmentos deixam de devolver a mensagem interna |
| Dados de produção | Nenhuma alteração. Leitura de conferência: 35 fragmentos órfãos com `user_id NULL` (não alcançáveis por `user_id = ''` nem por nenhum usuário), 0 com dono vazio, 0 com dono inexistente, 0 conversas sem dono |
| Dependências novas | nenhuma |

### Testes executados (2026-12-15) — dois usuários sintéticos (Alice e Bob) + um temporário (Carol) para os testes destrutivos

| # | Teste obrigatório | Resultado | Status |
|---|---|---|---|
| 1 | Leitura: cada um lista só os próprios fragmentos; órfãos para ninguém | passou | APROVADO |
| 2 | Criação: o que Bob cria (texto e arquivo) fica com Bob; pelo Proxy, `x-user-id` forjado não muda o dono; em rota pública o cabeçalho forjado (inclusive `x-user-role: admin`) é removido | passou | APROVADO |
| 3 | Atualização: Bob gravando com o id de um fragmento da Alice não altera o texto nem grava vetor nele; perfil com o id da Alice no corpo altera só o Bob | passou | APROVADO |
| 4 | Exclusão: fragmento e conversa da Alice apagados pelo Bob → 404 e continuam; o dono apaga os seus → 200; "apagar tudo" só afeta quem pediu; Bob não encerra sessão da Alice nem a vê na lista | passou | APROVADO |
| 5 | Exportação (JSON e Markdown): só os dados do Bob | passou | APROVADO |
| 6 | Busca: o conjunto pesquisado (coluna legada e vetores por modelo) é só do usuário; pela rota `/api/query` (IA simulada), Bob perguntando sobre conteúdo da Alice não recebe nada dela no contexto | passou | APROVADO |
| 7 | Histórico: só as próprias conversas | passou | APROVADO |
| 8 | Grafo: só os tópicos dos próprios fragmentos; tópico comum aos dois conta só a ocorrência do usuário | passou | APROVADO |
| 9 | Sem identidade: 11 rotas chamadas sem o cabeçalho → 401, nada lido, nada gravado com dono vazio | passou | APROVADO |
| 10 | Os testes pegam regressão | mutações, todas pegas: grafo sem filtro (1 falha), Proxy sem limpar cabeçalhos (1), exclusão de fragmento sempre "ok" (2), de conversa (1), upsert sobrescrevendo (1), vetor gravado sem conferir o dono (1), leitura sem filtro (19), histórico sem filtro (3), "apagar tudo" atingindo outro usuário (17), guarda de 401 desligada (10 de 11; a 11ª rota, sessões, tem guarda própria), busca da rota de consulta sem filtro (1). Uma mutação equivalente (`?? ''`) não muda o comportamento e foi descartada | confirmado | APROVADO |
| — | Suíte completa | Vitest 337 passam + 3 falhas esperadas (B9 saiu da lista: agora é teste normal); Playwright 18 ok, 6 pulados; `tsc`, `next build` OK | | APROVADO |

**Nenhum vazamento entre usuários foi encontrado.** O B9 não vazava dados (o registro alheio nunca foi apagado), mas respondia sucesso.

### Achados novos

| Achado | Situação |
|---|---|
| A tela ignora o status ao apagar fragmento ou conversa: mesmo com erro 500, o item some da lista (volta ao recarregar) | não corrigido (comportamento de interface, Fase 2) |

| Campo | Informação |
|---|---|
| Testes não executados | Isolamento pela tela com dois navegadores (coberto pelas rotas e pelo Proxy; o e2e de sessões já usa dois contextos) |
| Riscos | Chamadas que antes "davam certo" sem apagar (registro alheio ou inexistente) agora recebem 404; a tela já tolera isso |
| Status | APROVADO (em produção desde 2026-12-15) |
| Próxima tarefa | 1.7 — Proteção de infraestrutura e custos |

### Deploy da 1.6 — 2026-12-15 (autorizado pelo proprietário)

| Item | Resultado |
|---|---|
| Antes | backup `/root/sb-db-backups/sb-prod-20261215-122435.sql.gz` (840 KB) |
| Publicação | dry-run OK, depois `deploy.sh`: `REVISION` = `a8573a2`; PM2 online |
| Verificação (https) | `/login` 200; sem sessão → 401 em `fragments`, `history`, `vault/export`, `vault/graph`, `DELETE fragments/[id]`; `x-user-id` e `x-user-role: admin` forjados sem cookie → 401; `register` GET `{"open":true}`; nenhum erro de banco no log (o grafo agora usa o pool comum) |
| Dados | 8 usuários, 158 fragmentos, 35 órfãos (inalterados); 14 conversas (eram 13: uso real entre os deploys) |
| NÃO VERIFICADO | uso logado em produção (exige a sessão do proprietário) |
| Rollback | versão anterior em `/root/sb-releases/20261215-122524` |

---

## Referência visual da Fase 2

Mockup aprovado pelo proprietário em 2026-12-15: [`docs/design/nova-cara-v2.png`](design/nova-cara-v2.png) (11 telas). Funções que aparecem nele e ainda não existem no backend (login Google, Diário, Revisão, Foto/OCR, importar conversas de IA, Captura rápida, notificações, status de estudo, favoritos, conexões, "Meu Assistente SB") só entram quando forem implementadas de verdade, nunca como botão sem função.

---

## 1.7 — Proteção de infraestrutura e custos

| Campo | Informação |
|---|---|
| ID | 1.7 |
| Objetivo | Limitar abuso (força bruta, spam, custo de IA), tratar falhas sem vazar detalhes, logs sem segredos, cabeçalhos de segurança, CSRF, cookies e HTTPS |
| Situação inicial | Só `query` (30/min) e `ingest` (20/min) tinham limite, por usuário, em memória sem limpeza. **Login, cadastro, recuperação e troca de senha sem limite** (força bruta livre). Upload, URL, YouTube e áudio sem limite nem cota (o áudio custa transcrição paga). Nenhum cabeçalho de segurança; `X-Powered-By: Next.js` exposto. Chat e geração de tópicos sem tempo máximo. Login gravava o objeto de erro inteiro no log (erros do mysql2 trazem a consulta com o e-mail); três rotas devolviam a mensagem interna do erro ao navegador; `fragments`, `vault/export` e a leitura do `query` sem tratamento (o Next registraria o erro inteiro). Áudio "até 25 MB", mas o nginx corta em 20 MB e o proxy do Next em 10 MB (achado da 1.5). Login com e-mail inexistente respondia mais rápido que senha errada (dava para descobrir quem tem conta pelo tempo) |
| Infraestrutura verificada (VPS, só leitura) | Visitante → **Cloudflare** → nginx (container `easysub-nginx-1`) → Next em `172.20.0.1:3001` (rede interna do Docker, não exposta); MySQL só em `127.0.0.1:3307`; firewall `ufw` libera só 22/80/443; http → https 301 no nginx; PM2 em **um processo** (fork). Nada foi alterado na VPS |
| Arquivos criados | `src/lib/clientIp.ts`, `src/lib/limits.ts`, `src/lib/safeLog.ts`, `src/lib/usageQuota.ts`; testes `tests/unit/{rateLimit,clientIp,safeLog,tagger}.test.ts`, `tests/integration/{rate-limits,failures}.test.ts`, `tests/e2e/security.spec.ts` |
| Arquivos modificados | `src/lib/rateLimit.ts` (reescrito), `src/proxy.ts`, `next.config.ts`, `src/lib/{db,sessions,auth,tagger,requestUser,uploadExtract,aiSettings,embeddings}.ts`, rotas `auth/{login,register,recover,profile,logout}`, `query`, `ingest`, `ingest/{url,youtube,audio}`, `upload`, `fragments`, `fragments/[id]`, `history`, `history/[id]`, `vault/{export,graph}`, `admin/{ai-settings,embeddings}`; `.env.example`; `scripts/dev/db-reset.mjs`; testes `registration`, `api-query`, `uploadExtract`; `tests/setup/test-env.ts`; `docs/TESTING.md` |
| Dependências novas | nenhuma |

### O que foi implementado

| Item do prompt | Implementação |
|---|---|
| Rate limit de login | Só tentativas **erradas** contam: 10 por e-mail (de qualquer IP; maiúsculas não criam contador novo) e 20 por IP, em 15 min; acertar zera as falhas do e-mail. `Retry-After` exato. E-mail inexistente custa o mesmo tempo que senha errada (hash fictício) |
| Rate limit de cadastro | 5 por hora por IP, antes de qualquer gravação. Recuperação de senha: idem. Troca de senha: 5 senhas atuais erradas por usuário em 15 min |
| Rate limit de consultas | 30/min por usuário (já existia; agora com `Retry-After` real) |
| Rate limit de importações | Texto colado 20/min; arquivo + URL + YouTube somados 20/min; áudio 5 a cada 10 min — por usuário |
| IP real do visitante | `X-Real-IP` (posto pelo nginx, não forjável); `CF-Connecting-IP` só é aceito se a conexão veio de uma faixa oficial do Cloudflare (lista conferida em 2026-12-15). Conexão direta ao servidor com cabeçalho forjado não escapa do limite. As sessões passaram a usar o mesmo critério (antes confiavam em `CF-Connecting-IP` sem conferir) |
| Avaliação de rate limit distribuído | **Não necessário hoje**: um único processo PM2 (fork), então a memória do processo é a fonte única. Registrado no código: se passar a cluster ou a mais de um servidor, os contadores precisam ir para MySQL/Redis. Memória limitada: chaves vencidas são removidas e há teto de 50 mil chaves (sob ataque com chaves novas, corta para 90%; um teste pegou que, sem essa folga, a limpeza rodava a cada requisição e travava o servidor) |
| Controle de consumo de APIs | **Cota diária por usuário no banco** (`sb_usage_daily`, sobrevive a reinícios): 200 perguntas, 150 importações, 20 áudios (configuráveis; 0 = sem limite; administradores sem cota). Incremento atômico (`UPDATE … WHERE count < limite`): pedidos simultâneos não passam da cota. Dia no fuso de Brasília. A pergunta só conta quando a IA vai ser chamada |
| Limites de processamento | Áudio: 19 MB, conferido pelo `Content-Length` antes de ler o corpo; `proxyClientMaxBodySize` = 20 MB (igual ao nginx), então nada chega cortado. Upload: teto configurável passou a 19,5 MB (padrão continua 8 MB) |
| Timeouts | Chat: `QUERY_AI_TIMEOUT_MS` (55 s, dentro do `maxDuration` de 60 s), 1 nova tentativa. Tópicos: `TOPICS_TIMEOUT_MS` (15 s), sem tópicos se estourar. Banco: `connectTimeout` 10 s, fila máxima de 100 (falha rápida em vez de fila infinita). Já existiam: busca de URL 15 s, transcrição 110 s, embeddings 30 s, PDF 30 s |
| Tratamento de erros | Rotas que devolviam a mensagem interna (texto, áudio, YouTube) e as sem tratamento (`fragments`, `vault/export`, `query`) respondem mensagem genérica; JSON inválido → 400 |
| Logs seguros | `logError`/`logWarn`: só tipo, código, status e mensagem, mascarando chaves (OpenAI, Groq, Google), `Bearer`, JWT, `senha=`/`password:`, credenciais em URL de banco e e-mails; nunca o objeto de erro (SQL do mysql2, corpo da requisição do AI SDK). Todas as rotas e libs passaram a usá-lo |
| Cabeçalhos de segurança | CSP (`default-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`, `form-action 'self'`; `'unsafe-inline'` em script exigido pelo Next sem nonce; nada de `'unsafe-eval'` em produção), HSTS 1 ano (sem `includeSubDomains`: os subdomínios são de outros serviços), `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` (microfone só no próprio site, para o ditado), COOP; API com `Cache-Control: no-store`; sem `X-Powered-By` |
| Proteção CSRF | Cookie já era `SameSite=Strict`. Além disso, o Proxy recusa (403) POST/PUT/PATCH/DELETE em `/api` vindos de outra origem (`Origin` diferente do host, `Sec-Fetch-Site` cross-site/same-site, `Origin: null`), inclusive no login e no cadastro |
| Cookies seguros | Já estavam: `HttpOnly`, `Secure` em produção, `SameSite=Strict`, `Path=/`. Agora verificados em teste (rota e navegador) |
| Validação de HTTPS | nginx redireciona http → https (301, verificado); HSTS enviado pelo app. O Next não aceita conexão de fora da rede interna |
| Configuração segura de banco | MySQL só em `127.0.0.1` (verificado); pool com `connectTimeout`, `queueLimit`, `keepAlive` e `multipleStatements: false` explícito. O usuário do banco do app tem `ALL` em `second_brain` (necessário para as migrações automáticas `CREATE TABLE IF NOT EXISTS`); reduzir exigiria migrações separadas — registrado |

### Testes executados (2026-12-15)

| # | Teste obrigatório | Onde | Resultado | Status |
|---|---|---|---|---|
| 1 | Requisições dentro do limite | unit (limitador, janela deslizante, `Retry-After`) + integração (login certo não conta, outro usuário/IP não é afetado, cota dentro do limite) | passou | APROVADO |
| 2 | Excesso de requisições | integração: login por e-mail, por IP, com IP trocado, com maiúsculas, com `CF-Connecting-IP` forjado; cadastro; recuperação; troca de senha; texto; arquivo+URL somados; áudio; cota diária esgotada (nada salvo), simultânea (12 pedidos, cota 3 → exatamente 3), virada do dia | passou | APROVADO |
| 3 | Falha de API | provedor de chat com erro → mensagem no stream; tópicos com HTTP 503 → importa sem tópicos | passou | APROVADO |
| 4 | Falha de banco | 5 rotas com o banco recusando a credencial → 500 genérico; o Proxy com banco fora → 503 (já existia, `sessions-db-down`) | passou | APROVADO |
| 5 | Timeout | provedor de chat que nunca responde → a rota desiste em ~0,3 s (limite reduzido no teste) e avisa; tópicos idem | passou | APROVADO |
| 6 | Ausência de segredos em logs | unit (9 formatos de segredo; erro do mysql2 com SQL; erro do AI SDK com corpo e cabeçalhos) + integração (rotas com falha de banco: nem a resposta nem o log contêm senha, chave, e-mail ou SQL) | passou | APROVADO |
| 7 | Validação dos cabeçalhos de segurança | e2e no build de produção: cabeçalhos em `/login`, `/register`, `/` e na API; uso real do app (todas as abas, grafo, upload) **sem nenhuma violação de CSP**; cookie `HttpOnly`/`Secure`/`Strict` e invisível ao JavaScript; POST de outra origem → 403 | passou | APROVADO |
| 8 | Os testes pegam regressão | 13 mutações, todas pegas: login sem contar falha por e-mail (3 falhas), e-mail sem normalizar (1), confiar em CF forjado (2), CSRF desligado (6), cota sem trava atômica (3), admin com cota (1), cadastro sem limite (1), log sem máscara (17), chat sem timeout (1), tópicos sem timeout (1), `query` sem tratamento (1), áudio sem checar `Content-Length` (1), limitador desligado (9). E2e: CSP sem `'unsafe-inline'` → a violação é detectada | confirmado | APROVADO |
| — | Suíte completa | Vitest 409 passam + 3 falhas esperadas; Playwright 23 ok, 7 pulados; `tsc`, `next build` OK. **Correção (2026-12-15):** o `env:check` registrado como OK rodou antes de `failures.test.ts` ser versionado; depois ele acusava a chave FALSA desse teste. Corrigido no Extra D (chave falsa montada em `tests/helpers/fakeSecrets.ts`) | | APROVADO |

### Achados

| Achado | Situação |
|---|---|
| A tela mostra "X / 500 fragmentos" no plano gratuito, mas nenhuma rota aplica esse limite | Proprietário decidiu **aplicar o limite** (2026-12-15): ver Extra D |
| O limite por e-mail no login permite que alguém bloqueie o login de outra pessoa por 15 min errando a senha dela 10 vezes | aceito (troca comum: protege a senha contra força bruta); o administrador pode redefinir a senha |
| Uma importação que falha depois de consumir a cota (ex.: banco fora) conta na cota do dia | aceito (cota folgada; evita duas idas ao banco por operação) |
| Usuário do banco do app com `ALL` em `second_brain` | registrado; reduzir exige separar as migrações |

| Campo | Informação |
|---|---|
| Testes não executados | Limites por IP no servidor real atrás do Cloudflare (o critério foi testado com cabeçalhos simulados; verificar após o deploy que "Sessões ativas" mostra o IP real) |
| Riscos | A CSP pode bloquear algo não exercitado no e2e (o ditado por voz usa a API de fala do navegador, que a CSP não afeta). Usuários que importam muito podem encostar na cota diária (ajustável por variável) |
| Status | APROVADO (em produção desde 2026-12-15) |
| Próxima tarefa | Fase 2 — 2.1 Novo logotipo (visual aprovado em `docs/design/nova-cara-v2.png`) |

### Deploy da 1.7 — 2026-12-15 (autorizado pelo proprietário)

| Item | Resultado |
|---|---|
| Antes | backup `/root/sb-db-backups/sb-prod-20261215-130955.sql.gz` (840 KB) |
| Publicação | dry-run OK. A 1ª tentativa real falhou no build ao baixar a fonte Inter do Google (rede momentânea); o script abortou sem trocar nada (continuou `a8573a2`). 2ª tentativa OK: `REVISION` = `8fb13a2`; PM2 online |
| Verificação (https) | `/login` 200 com CSP, HSTS (1 ano), `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, COOP; sem `X-Powered-By`; API com `Cache-Control: no-store`; POST de login com `Origin` de outro site → 403; senha errada da mesma origem → 401; `fragments`, `history`, `vault/export`, `vault/graph` sem sessão → 401; `x-user-id` forjado → 401; `register` `{"open":true}` |
| Dados | 8 usuários, 158 fragmentos, 14 conversas (inalterados). `sb_usage_daily` ainda não existe: é criada no primeiro uso da cota |
| Log | nenhum erro novo; só entradas antigas já registradas (`youtube_transcript_api` ausente; "Failed to find Server Action" de requisições externas) |
| NÃO VERIFICADO | IP real em "Sessões ativas" e uso logado (exigem a sessão do proprietário) |
| Rollback | versão anterior em `/root/sb-releases/20261215-131210` |

---

## Extra D — Limite de 500 fragmentos no plano gratuito

| Campo | Informação |
|---|---|
| Origem | Achado da 1.7: a tela de Configurações mostrava "X / 500 fragmentos", mas nenhuma rota aplicava o limite. Decisão do proprietário em 2026-12-15: aplicar |
| Regra | Plano gratuito: até `FREE_PLAN_MAX_FRAGMENTS` (padrão 500; 0 = sem limite). Plano Pro e administradores: sem limite. Plano e papel lidos do banco, nunca do cliente |
| Situação em produção antes | 8 usuários, todos `free`; o maior tem 34 fragmentos. Ninguém é afetado agora. O administrador de produção está no plano `free`, mas é isento pelo papel |

### O que mudou

| Arquivo | Mudança |
|---|---|
| `src/lib/planLimits.ts` (novo) | `fragmentLimitFor`, `checkFragmentRoom` (verificação rápida), `enforceFragmentLimit` (dentro da transação, com `SELECT … FOR UPDATE` na linha do usuário), resposta 403 `code: fragment_limit` com mensagem clara |
| `src/lib/knowledge.ts` | `saveFragments` aplica o limite na mesma transação da gravação: importações simultâneas não furam o teto; conteúdo que não cabe é recusado inteiro (nada salvo pela metade) |
| Rotas `ingest`, `upload`, `ingest/url`, `ingest/youtube`, `ingest/audio` | Verificação antes de gastar IA: texto e arquivo antes da cota e dos embeddings; página, vídeo e áudio recusam **antes de buscar/transcrever** se a memória já está cheia, e de novo com a contagem exata antes dos embeddings |
| `src/app/api/fragments/route.ts` | `GET` devolve `limit` (número, ou `null` sem limite) |
| `src/app/page.tsx` | Configurações usam o limite do servidor: "X / 500 fragmentos" com barra no gratuito; "X fragmentos (ilimitado)" para Pro e administrador. Antes o administrador de produção via "/ 500" sem limite real |
| `.env.example` | `FREE_PLAN_MAX_FRAGMENTS` documentada |
| `tests/helpers/fakeSecrets.ts` (novo) | Chave falsa dos testes de log montada em partes, para o `env:check` voltar a passar (ver correção na 1.7) |

### Testes (`tests/integration/plan-limits.test.ts`, 8 testes)

| # | Cenário | Resultado | Status |
|---|---|---|---|
| 1 | Regra: gratuito 500, Pro e admin sem limite, 0 desliga, valor inválido volta ao padrão, usuário sem cadastro conta como gratuito | passou | APROVADO |
| 2 | Dentro do limite salva; no limite → 403 com mensagem e `code`, nada salvo | passou | APROVADO |
| 3 | Conteúdo maior que o espaço restante → recusado inteiro, mensagem "restam N" | passou | APROVADO |
| 4 | Arquivo, página e YouTube recusados; página e vídeo **sem** chamar a busca | passou | APROVADO |
| 5 | 8 gravações simultâneas com espaço para 3 → exatamente 3 | passou | APROVADO |
| 6 | O limite de um usuário não afeta outro | passou | APROVADO |
| 7 | Administrador no plano gratuito e usuário Pro importam com o limite em 1; voltando ao gratuito, recusa | passou | APROVADO |
| 8 | `GET /api/fragments` informa o limite real (número / `null`) | passou | APROVADO |
| — | Mutações: sem trava na gravação, sem `FOR UPDATE`, admin com limite, texto sem pré-checagem, página sem checagem antes da busca, `<` no lugar de `<=`, tela com limite fixo → **7 de 7 pegas** | confirmado | APROVADO |
| — | Suíte completa: Vitest 417 passam + 3 falhas esperadas; Playwright 23 ok, 7 pulados; `tsc`, `next build`, `env:check` OK | | APROVADO |

| Campo | Informação |
|---|---|
| NÃO VERIFICADO | A aparência da barra nas Configurações (lógica testada pela API; tela não fotografada) e o áudio no limite (mesmo código das outras rotas; o teste não envia áudio) |
| Riscos | Quem chegar a 500 precisa apagar fragmentos ou receber o plano Pro do administrador. Fragmentos antigos sem dono (`user_id NULL`) não contam para ninguém |
| Status | APROVADO (em produção desde 2026-12-15) |
| Próxima tarefa | Fase 2 — 2.1 Novo logotipo |

### Deploy do Extra D — 2026-12-15 (autorizado pelo proprietário)

| Item | Resultado |
|---|---|
| Antes | backup `/root/sb-db-backups/sb-prod-20261215-135628.sql.gz` (840 KB) |
| Publicação | dry-run OK, depois `deploy.sh`: `REVISION` = `04f2109`; PM2 online |
| Verificação (https) | cabeçalhos de segurança presentes; POST de outra origem → 403; rotas de dados sem sessão → 401; identidade forjada → 401 |
| Dados | 8 usuários, 158 fragmentos, 14 conversas (inalterados) |
| NÃO VERIFICADO | tela de Configurações logada em produção (exige a sessão do proprietário) |
| Rollback | versão anterior em `/root/sb-releases/20261215-135711` |

---

## 2.1 — Novo logotipo

| Campo | Informação |
|---|---|
| ID | 2.1 |
| Decisão do proprietário (2026-12-15) | O logotipo oficial é o monograma "SB" no círculo (arquivo `logo second brain.png`), e não o "S" que aparece no mockup das 11 telas |
| Análise | O logotipo antigo (cérebro em moldura quadrada) estava no login, cadastro, cabeçalho, "Sobre", nos 8 ícones do app e no favicon. Em tamanho pequeno o texto do logotipo completo fica ilegível, então as telas usam só o emblema |

### O que mudou

| Arquivo | Mudança |
|---|---|
| `docs/design/logo-oficial.png` (novo) | Original do proprietário, sem alteração: fonte de todos os outros arquivos |
| `public/logo.png` | Emblema 256×256 (101 KB), usado nas 4 telas |
| `public/icons/*` | 8 tamanhos; o emblema ocupa 80% do quadrado para não ser cortado pelas máscaras do Android |
| `src/app/favicon.ico` | 16, 32, 48 e 64 px, em RGBA (o Turbopack recusa ICO com PNG RGB; o primeiro build falhou por isso) |
| `src/app/login`, `register`, `page.tsx` | Emblema em círculo (antes, canto quadrado preto aparecia no login) |
| `public/manifest.json` | Cores da marca (`#080612` / `#D9A441`) no lugar do azul e roxo antigos |
| `public/sw.js` | Cache `v2`, para os ícones antigos saírem dos navegadores |
| `public/vercel.svg` | Removido: sobra do modelo inicial, sem uso (pedido anterior de retirar menções à Vercel) |
| `scripts/dev/gerar-logo.py` (novo) | Recria os arquivos a partir do original. Só desenvolvimento, exige Pillow na máquina; nenhuma dependência nova no projeto |

### Testes

| # | Cenário | Resultado | Status |
|---|---|---|---|
| 1 | Arquivos servidos são os oficiais (hash de `logo.png`, ícones 192 e 512, favicon e do original) | passou (desktop e celular) | APROVADO |
| 2 | Logotipo visível e carregado no login, no cadastro e no app logado | passou (desktop e celular) | APROVADO |
| 3 | Manifesto com as cores da marca; 8 ícones com o tamanho declarado | passou (desktop e celular) | APROVADO |
| 4 | Mutação: logotipo antigo de volta → o teste falha | confirmado | APROVADO |
| 5 | Conferência visual por captura de tela: login e cabeçalho no desktop | conferido | APROVADO |
| — | Suíte completa: Vitest 417 passam + 3 falhas esperadas; Playwright 29 ok, 7 pulados; `tsc` e `next build` OK | | APROVADO |

| Campo | Informação |
|---|---|
| NÃO VERIFICADO | O ícone instalado na tela inicial de um celular real. Quem já instalou o app pode continuar vendo o ícone antigo até reinstalar (depende do sistema) |
| Fora do escopo | O layout novo das telas (menu lateral, login em duas colunas, "SB / Èss Bí") fica para as próximas tarefas da Fase 2 |
| Status | APROVADO no código; deploy aguarda autorização |

---

## 2.2 a 2.5 — Novo visual: design system, login, navegação e tela Perguntar

| Campo | Informação |
|---|---|
| ID | 2.2, 2.3, 2.4, 2.5 (feitas juntas: as telas dependem umas das outras; branch `feature/nova-cara`) |
| Referência | `docs/design/nova-cara-v2.png` e paleta da seção 4 do prompt master |
| Situação inicial | Uma única página de 1.413 linhas com seis abas em estado local: sem endereço por tela, recarregar voltava a "Aprender", cores repetidas em cada elemento, caixas `alert/confirm/prompt` do navegador, celular com abas fora da tela (B11) |

### O que mudou

| Parte | Mudança |
|---|---|
| Design system | Cores, tipografia e animações só em `globals.css` (tokens do Tailwind); componentes em `components/ui.tsx` (botões, campos, cartões, selos, filtros, janela, menu, dica, esqueleto, vazio, erro, confirmação, notificação) e `icons.tsx`. Nenhuma dependência nova |
| Rotas | `/` (Perguntar), `/aprender`, `/memoria`, `/grafo`, `/historico`, `/configuracoes`, no grupo `src/app/(app)`. O layout fica montado: a conversa e o rascunho não se perdem ao navegar. Todas protegidas pelo Proxy |
| Menu | Lateral e recolhível no computador (a escolha fica no aparelho); barra inferior + "Mais" no celular |
| Login | Duas colunas, frase central, erros por campo, volta à tela pedida (`?next=`, só caminhos internos). "Manter conectado": marcado = 30 dias (como antes); desmarcado = cookie que acaba com o navegador e no máximo 24 h no servidor |
| Perguntar | Saudação, frase obrigatória, campo com ditado e anexo, sugestões pelos tópicos reais, contadores e atividade reais, provedor e situação da IA, interromper, tentar de novo, trocar de provedor após falha |
| Memória e Histórico | Busca, filtro por tipo, "mostrar mais" (antes só os 50 primeiros eram alcançáveis). Falha ao carregar aparece como erro, nunca como "vazio" |

### Decisões

| Decisão | Motivo |
|---|---|
| Diário, Revisão, notificações e login do Google não aparecem | Ainda não funcionam (regras 14 e 15) |
| Logo: o "S" dos mockups (decisão do proprietário em 2026-12-16, substitui a da 2.1) | Os mockups têm o S com ~100 px, pequeno demais para recortar sem borrar; foi redesenhado em vetor (`public/logo.svg` com o cérebro, `public/logo-s.svg` só o S) por `scripts/dev/logo-s.py`; `scripts/dev/gerar-logo.py` gera `logo.png`, os ícones do app e o favicon. O monograma SB continua guardado em `docs/design/logo-oficial.png`. O robô SB (mascote) também segue o mockup, em SVG |
| "Esqueci minha senha" orienta a falar com o administrador | O sistema não envia e-mail. O formulário antigo respondia "Solicitação recebida", mas nada era registrado (regra 16) |
| Situação da IA começa como "configurada" e só vira "disponível" depois de uma resposta | Não afirmar o que não foi testado |

### Testes

| # | Cenário | Resultado | Status |
|---|---|---|---|
| 1 | 2.2: contraste AA de 9 cores de texto em 4 fundos; foco visível; Esc e setas; foco da janela em "Cancelar"; console sem erros | passou | APROVADO |
| 2 | 2.3: login válido, senha errada, campos vazios, mostrar senha, 30 dias × sessão do navegador, retorno à tela pedida, outro site recusado, recuperação, cadastro fechado, 360/390/430/768/1280 px | passou | APROVADO |
| 3 | 2.4: todos os módulos, recarregar, rota direta, voltar, menu recolhido e lembrado, rotas sem sessão, rascunho preservado, 6 telas em 360/390/430 e 768/1024/1440 px sem rolagem lateral (**B11 resolvido**; os testes antes pulados no celular agora rodam) | passou | APROVADO |
| 4 | 2.5: envio, streaming, interromper, sem conexão, falha e troca de provedor, memória vazia, contadores iguais aos da API, sugestões, anexo real, sem IA, frase completa, celular | passou, com IA **simulada no navegador** | APROVADO |
| 5 | Trocar o nome não transforma sessão curta em longa | passou (integração) | APROVADO |
| — | Suíte completa: Vitest 486 passam + 3 falhas esperadas (489); Playwright 75 ok + 2 geradores de fotos, 3 pulados (2 só de computador, 1 só de API); `tsc` e `next build` OK | | APROVADO |

Defeitos achados pelos testes e corrigidos: dica escondida alargava a página no celular; a janela de confirmação focava o "X" em vez de "Cancelar"; tópicos cortados na borda do grafo.

| Campo | Informação |
|---|---|
| NÃO VERIFICADO | Resposta de IA real na tela nova (os testes nunca chamam provedor); microfone real; iPhone/Safari; leitor de tela |
| BLOQUEADO | `npm run lint` (ESLint 10 incompatível com eslint-plugin-react; anterior a esta tarefa) |
| Pendência | Recuperação de senha por e-mail: precisa de um serviço de envio (decisão do proprietário) |
| Fotos das telas | `FOTOS=pasta npx playwright test screens` |
| Status | (ver revisão abaixo) |

### Revisão: telas refeitas pelos mockups de `Telas/` (pedido do proprietário, 2026-12-16)

A primeira versão foi apresentada como fiel ao mockup sem comparação lado a lado; não era. Refeita comparando cada foto com `Telas/desktop_*` e `Telas/mobile_*`.

| Tela | O que segue o mockup | O que ficou de fora, e por quê |
|---|---|---|
| Login e cadastro | Ondas douradas, SECOND prata / BRAIN ouro, "Seu Segundo Cérebro", SB "Éss Bí" sobre o formulário, campos com ícone | "Continuar com Google" (não existe). A frase obrigatória fica no lugar de "Sua memória. Seu conhecimento. Seu SB." |
| Menu | Emblema + SECOND BRAIN; lupa e conta no alto; "Início" no celular | Sino de notificações, Diário e Revisão (não existem) |
| Perguntar | Robô SB e "SB / Éss Bí", linhas neurais, saudação em negrito + itálico, frase entre filetes dourados, campo com brilho, sugestões; no celular o emblema SB grande | — |
| Conversa | Avatar SB ao lado da resposta, balão azul da pessoa, horário | Ouvir, avaliar e "ver fontes" (fazem parte da voz, 12.3) |
| Aprender | Grade de cartões (3 colunas no computador, 2 no celular): Texto, Voz, Link/Site, YouTube, Documento, Áudio/Vídeo; o cartão escolhido abre o formulário | Foto/OCR, Conversa (IA), Captura rápida (não funcionam) |
| Memória | Busca com lupa, "+ Novo", cartões com miniatura por tipo, tópicos como selos, data, tipo e conexões reais (outros fragmentos com tópico em comum); exportar e limpar no menu "⋯" | Estrelas e estados Estudado/Testado/Validado (o sistema não guarda isso) |
| Grafo | "Grafo de Conhecimentos", pílulas com brilho, tópico mais frequente como círculo dourado central, ligações douradas, enquadrar e tela cheia | Filtros e compartilhar (não existem) |
| Histórico | "Histórico de Conversas", períodos com contagem à esquerda (chips no celular), busca, linhas com ícone | Favoritas (não existe) |
| Configurações | Lista de categorias com ícone e seta: Perfil e conta, Inteligência artificial*, Memória e busca*, Privacidade e segurança, Usuários*, Aplicativo (*só admin) | "Meu Assistente SB" (nada a personalizar ainda) |

| # | Teste | Resultado | Status |
|---|---|---|---|
| 1 | Conexões: conta cada outro fragmento com tópico em comum uma vez, sem diferenciar maiúsculas | passou (unitário) | APROVADO |
| 2 | Testes de navegador atualizados para os novos caminhos (placeholders "E-mail"/"Senha", "Início", "Limpar tudo" no menu, categorias abertas antes de usar) — mesmos comportamentos verificados, nenhum teste removido | passou | APROVADO |
| — | Suíte: Vitest 487 passam + 3 falhas esperadas (3 execuções seguidas); Playwright 77 ok, 3 pulados; `tsc` e `next build` OK | | APROVADO |

Defeitos achados e corrigidos: a lupa do alto tinha o mesmo nome acessível do campo de busca da Memória; `api-admin-ai-settings.test.ts` falhava às vezes porque outro arquivo de teste, rodando ao mesmo tempo, grava `auth.registration` na mesma tabela (agora conta só as linhas `ai.*`, que é o que o teste verifica).

| Status final | APROVADO; telas aprovadas pelo proprietário e publicadas |

### Deploy de 2026-12-16 — novo visual (autorizado pelo proprietário: "Pode")

| Campo | Informação |
|---|---|
| O que foi publicado | só o site, branch `feature/nova-cara`, HEAD `f015ce7` (2.2–2.5, telas pelos mockups e logo "S"). Banco sem alteração de estrutura; API não mudou |
| Dry-run | OK (build no servidor) |
| Verificação em produção | `REVISION` = `f015ce7`; PM2 `second-brain` online; `/login` 200; `/` sem sessão → 307 para `/login`; `/logo.svg`, `/logo-s.svg`, ícones e manifesto 200; login aberto num navegador real: logos carregados, sem erros de página |
| NÃO VERIFICADO | Entrar com uma conta real em produção (sem credenciais de teste lá) |
| Rollback | versão anterior em `/root/sb-releases/20261216-211335` |

## 12.3 — Conversa por voz (antecipada a pedido do proprietário)

| Campo | Informação |
|---|---|
| Pedido | "falar e ele simplesmente buscar a informação sem precisar digitar nada", com opção de corrigir o que foi entendido, resposta em voz alta e transcrição pela Groq |
| Referência | mockups `Telas/mobile_07_escutando.png` e `mobile_08_processando.png` |

### Como funciona

| Etapa | O que acontece |
|---|---|
| Abrir | Microfone do Perguntar ("Falar com o SB") ou o endereço `/?voz=1` (atalho do futuro aplicativo), que já abre escutando e limpa o endereço |
| Ouvir | Grava pelo microfone (MediaRecorder) e mede o volume: para sozinho após 1,5 s de silêncio depois da fala; desiste se ninguém falar em 8 s; no máximo 45 s; botão "Pronto, terminei" |
| Transcrever | `POST /api/voice/transcribe`: Whisper da Groq (OpenAI de reserva). **Não guarda o áudio nem o texto** e não registra o conteúdo. Limites: 4 MB, 20 falas/min e 150/dia por pessoa (`QUOTA_DAILY_VOICE`; admin sem cota) |
| Conferir | Mostra "Você perguntou: …" e busca sozinho em 3 s; "Corrigir" para a contagem e abre o texto para editar; "Buscar agora" |
| Processar | Etapas reais: transcrevendo → consultando a memória (pergunta enviada) → gerando resposta (texto chegando). "Organizando a resposta", do mockup, não aparece: não é uma etapa separada no sistema |
| Responder | A tela fecha, a resposta aparece na conversa e é lida pela voz do próprio aparelho (Web Speech): o texto não sai do aparelho e não tem custo. Sem Markdown e sem as citações [fonte: …]. Barra "SB está falando… Parar" e botão "Ouvir resposta" em cada resposta |

### Decisões

| Decisão | Motivo |
|---|---|
| Voz do aparelho em vez de voz de um serviço externo | Privacidade (regra 22) e custo zero; a qualidade depende das vozes instaladas. Uma voz melhor pode vir com "Meu Assistente SB" |
| Ditado do navegador continua só no Aprender | No Perguntar o microfone passou a ser a conversa por voz |
| Cota própria de voz | Falas curtas são muitas; a cota de áudio (20/dia) é para arquivos longos |

### Testes

| # | Cenário | Resultado | Status |
|---|---|---|---|
| 1 | Rota: sem sessão 401; transcreve pela Groq e devolve texto limpo; nada salvo na memória; mp4 do Safari vira .m4a; sem chave 503; formato desconhecido/vazio 400; longo 413; silêncio 422; chave recusada 502; cota 429 | 8 passaram (integração, Groq simulada) | APROVADO |
| 2 | Texto para a voz: tira marcação, links, código e citações; divide em trechos curtos | 7 passaram (unitário) | APROVADO |
| 3 | Navegador, computador e celular, com microfone falso do Chromium (WAV sintético: som e silêncio): fala → para no silêncio → envia áudio real → "Você perguntou" → busca sozinha → etapas → resposta → lida sem marcação → "Ouvir resposta" lê de novo | passou (3 rodadas seguidas) | APROVADO |
| 4 | Corrigir para a contagem e envia o texto editado; `/?voz=1` abre escutando; fechar durante a escuta não envia nada; falha da transcrição aparece como erro, sem pergunta vazia; navegador sem gravação explica | passou | APROVADO |
| — | Suíte: Vitest 502 + 3 falhas esperadas; Playwright 89 ok, 3 pulados; `tsc` e `next build` OK | | APROVADO |

| Campo | Informação |
|---|---|
| NÃO VERIFICADO | Microfone de verdade; transcrição real pela Groq (os testes simulam); voz real do aparelho (os testes registram o texto em vez de tocar); iPhone/Safari. No Chrome, a fala automática pode exigir um toque antes; quando a tela é aberta por `/?voz=1` sem toque, o botão "Ouvir resposta" continua disponível |
| Status | APROVADO; em produção |

### Deploy de 2026-12-16 — conversa por voz (autorizado pelo proprietário: "pode")

| Campo | Informação |
|---|---|
| O que foi publicado | só o site, HEAD `87ed396`. Banco: nenhuma estrutura nova (a cota de voz usa a tabela `sb_usage_daily` existente) |
| Antes | conferido que a chave da Groq está cadastrada em produção (nome da configuração, sem ler o valor) |
| Verificação em produção | `REVISION` = `87ed396`; PM2 online; `/login` 200; `/api/voice/transcribe` sem sessão → 401; cabeçalho `Permissions-Policy` libera o microfone só para o próprio site |
| NÃO VERIFICADO | Falar de verdade no celular (depende do proprietário) |
| Rollback | `/root/sb-releases/20261216-220436` |

## 12.3b — Voz natural do SB (Aoede, Google Cloud Text-to-Speech)

| Campo | Informação |
|---|---|
| Motivo | O proprietário achou a voz do aparelho robotizada e pediu a do MeLembraAI: Aoede, `pt-BR-Chirp3-HD-Aoede` |
| Conta | Projeto Google próprio do Second Brain (pedido do proprietário), separado do MeLembraAI |
| Credencial | Chave de API, porque a política do Google bloqueia arquivo de conta de serviço. Orientação: restrita à Cloud Text-to-Speech API e aos IPs do servidor. Cifrada em `sb_settings` (`voice.google_key`); o admin cadastra em Configurações → Inteligência artificial |
| Privacidade | O proprietário autorizou o envio do texto falado ao Google. O servidor não guarda nem registra texto ou áudio. Cada pessoa pode escolher "Voz do aparelho" em Meu assistente SB (vale por aparelho), e aí nada é enviado |
| Custo | Teto mensal somando todos: 100.000 caracteres, editável pelo admin até 1.000.000 (faixa grátis consultada em 2026-12-16). Tabela nova `sb_voice_usage` (mês, caracteres), criada no primeiro uso. 200 trechos/dia por pessoa (`QUOTA_DAILY_SPEAK`) |
| Fala | `POST /api/voice/speak`, um trecho por pedido; o primeiro é curto para começar logo e o próximo é buscado enquanto um toca |
| Reserva | Sem chave, cota esgotada, falha ou som recusado: a voz do aparelho fala só o que falta, e a tela avisa |
| Pronúncia | "SB" se fala "Ess bi". A correção de `216ab86` ("éss bí") FALHOU no som: a Aoede soletrava. Refeita com fonética e pausa curta (opção 2, escolhida de ouvido pelo proprietário); ver `docs/SB-PRONUNCIATION.md` |
| Também corrigido | A divisão do texto cortava números ("1.500" virava "1. 500") e palavras de frases longas |

| # | Teste | Resultado | Status |
|---|---|---|---|
| 1 | Servidor (Google simulado): só admin; chave cifrada e nunca devolvida; 401/400/413/503; teto mensal com pedidos simultâneos; devolução do consumo na recusa; erro do Google explicado só ao admin; cota diária | passou | APROVADO |
| 2 | Navegador, computador e celular (rota simulada com áudio tocado de verdade): ordem dos trechos, reserva no meio, Parar, escolha lembrada sem nada enviado, painel do admin | passou | APROVADO |
| — | Suíte: Vitest 514 + 3 falhas esperadas; Playwright 97 ok, 5 pulados; `tsc` e `next build` OK | | APROVADO |

| Campo | Informação |
|---|---|
| NÃO VERIFICADO | Voz real do Google com a chave do proprietário; restrições da chave; som no iPhone |
| Status | APROVADO; publicado em 2026-12-17 com autorização do proprietário. Versão anterior: `/root/sb-releases/20261217-002509` |

## Aplicativo Android 1.0.0 (Trusted Web Activity)

| Campo | Informação |
|---|---|
| O que é | `apps/android`: abre o site em tela cheia pelo Chrome. Pacote `br.com.seconbrain.app`, 3,8 MB |
| Atalho | "Falar com o SB" (toque longo no ícone) abre `/?voz=1`, já ouvindo. Também no `manifest.json`, para quem instala pelo navegador |
| Site | `public/.well-known/assetlinks.json` (liberado na guarda de login); `/?voz=1` sem login volta ouvindo depois de entrar (antes perdia o `?voz=1`) |
| Chave | `%USERPROFILE%\.second-brain-android`, fora do Git. Precisa de cópia de segurança |

| # | Teste | Resultado | Status |
|---|---|---|---|
| 1 | Galaxy A07 (Android 16): instala, ícone "S", abre o site pelo Chrome | ok; tela cheia confirmada depois da publicação (`b4b9e9b`, 2026-12-17), e o Google valida o `assetlinks.json` | APROVADO |
| 2 | Duas falhas encontradas no aparelho e corrigidas: minificação renomeava classes; faltavam duas declarações exigidas pela biblioteca | app fechava ao abrir; corrigido | APROVADO |
| 3 | Guarda: `/?voz=1` → `/login?next=%2F%3Fvoz%3D1`; `assetlinks.json` sem login; navegador: entrar pelo atalho abre ouvindo | passou | APROVADO |
| — | Vitest 567 + 3 falhas esperadas; Playwright 101 ok, 5 pulados; `next build` ok | | APROVADO |

| Campo | Informação |
|---|---|
| NÃO VERIFICADO | Microfone e voz dentro do app; atalho pelo toque longo (pendente o proprietário entrar na conta no app) |

## Reserva da transcrição pelo navegador

| Campo | Informação |
|---|---|
| Motivo | A Groq atingiu o limite de transcrição (log de produção, 2026-12-17). O DeepSeek não transcreve áudio. Opção escolhida pelo proprietário: reconhecimento do próprio navegador |
| Como funciona | Se `/api/voice/transcribe` responder 429, 502 ou 503, a tela volta a "Ouvindo…" com aviso e o navegador escuta. A pessoa repete a pergunta uma vez, porque o áudio gravado não pode ser entregue ao navegador. Nos 10 minutos seguintes, vai direto pelo navegador |
| Privacidade | Como no ditado da tela Aprender, o áudio passa pelo Google (Chrome) |
| Sem suporte | Navegador sem reconhecimento, como o Safari antigo: aparece o erro do servidor, como antes |
| Corrigido junto | A tela ficava em "Transcrevendo…" enquanto o navegador já ouvia |

| # | Teste | Resultado | Status |
|---|---|---|---|
| 1 | Navegador, computador e celular, com transcrição e reconhecimento SIMULADOS: 429 → escuta pelo navegador → nome normalizado → busca; segunda vez sem chamar o servidor; sem suporte → erro | passou | APROVADO |
| — | Vitest e Playwright completos (ver commit) | | APROVADO |

| Campo | Informação |
|---|---|
| Status | Publicado em 2026-12-17 (`185b581`) com autorização. Versão anterior: `C:/Program Files/Git/root/sb-releases/20261217-133618` |
| NÃO VERIFICADO | Reconhecimento real do Chrome dentro do app Android |


## App Android: login que "sumia" — cookie `SameSite=Lax`

- **Sintoma:** no app, o dono era mandado ao login a cada abertura. No banco, 8 sessões Android válidas (nenhuma revogada ou vencida) em pouco mais de um dia: o login não era apagado, só não era enviado.
- **Causa:** o app abre o site por um intent do Android, e o Chrome trata essa navegação como vinda de outro site. Com `SameSite=Strict`, o cookie de sessão não ia na primeira requisição e o Proxy mandava para `/login`.
- **Correção:** cookie de sessão `SameSite=Lax` (`src/lib/sessions.ts`). A proteção CSRF continua no Proxy, que recusa (403) POST/PUT/PATCH/DELETE em `/api` de outra origem; os GET da API não alteram dados.
- **Testes:** `rate-limits.test.ts` e `security.spec.ts` agora exigem `Lax`. Vitest 567 + 3 falhas esperadas; Playwright 104 passaram, 5 pulados, 1 instável (`voice.spec.ts:280`, mobile) que passou 6/6 ao repetir.
- **NÃO VERIFICADO:** no celular, só depois de publicar.

- **Verificado pelo dono (2026-12-17):** no app Android, o login continua ao reabrir, a seta voltar sai do seletor de arquivos, e o atalho "Falar com o SB" (segurar o ícone) abre o app já escutando.

## Proxy do YouTube (Webshare) no painel do admin

- **Pedido do dono:** cadastrar usuário e senha do Webshare pelo painel, sem editar o `.env` do servidor.
- **Achado antes:** a versão antiga (Python, antes de `0bae97a`) gravava usuário e senha do proxy no log de erro do PM2. Os 6 registros foram apagados do log em 2026-12-18; nenhum log do app contém mais a senha. **Recomendado ao dono: trocar a senha no Webshare.** A importação atual funcionou em produção pelo proxy (166 trechos); sem proxy, o YouTube bloqueia.
- **Como ficou:** `src/lib/youtubeProxy.ts` guarda usuário e senha juntos, cifrados (`secretBox`), em `sb_settings` (`youtube.proxy`). A importação usa o login do painel; sem ele, `WEBSHARE_USER`/`WEBSHARE_PASS` do `.env`. Rota `/api/admin/youtube-proxy` (GET/PUT/POST testar, só admin). O painel (Configurações → Inteligência artificial) mostra a origem (admin ou `.env`) e só os 4 últimos caracteres do usuário; a senha nunca volta. O "-rotate" colado no usuário é retirado. O teste busca a legenda de um vídeo público e explica senha recusada (407) e bloqueio.
- **Testes:** `api-admin-youtube-proxy.test.ts` (8) e `youtube-proxy.spec.ts` (desktop e mobile). Vitest 575 + 3 falhas esperadas; Playwright 109 passaram, 5 pulados. Erro 407 real do Webshare conferido com login falso.
- **NÃO VERIFICADO:** o botão "Testar" com o login real, em produção.

## Diário de Aprendizado (item 8, parte 1)

- **Tela** `/diario` (mockups `desktop_09_diario` e `mobile_13_diario`): Hoje / Semana (7 dias) / Mês (30 dias), no fuso do aparelho. Contagens reais: novos conhecimentos (uma importação com vários fragmentos conta uma vez), vídeos (links do YouTube), documentos, links, áudios e conexões (pares de temas que apareceram juntos no período, as linhas do Grafo). Principais temas, lista do que foi guardado e **Ver resumo**.
- **Diferença do mockup:** "ideias" e "experiência" não existem como tipo de conhecimento; no lugar entram links e áudios. Os temas são só rótulos (sem toque), para não haver botão sem função.
- **Resumo:** `POST /api/diary/summary` lê os fragmentos da pessoa desde o início do período (até 31 dias, no máximo 12 mil caracteres repartidos entre os trechos) e pede o resumo à IA escolhida. Conta na cota de perguntas; nada é guardado. Falha ou resposta vazia viram erro explicado.
- **Menu:** Diário entra no menu lateral e na barra do celular (Início, Aprender, Memória, Diário, Mais), como no mockup; Histórico foi para "Mais" no celular.
- **Testes:** `diary.test.ts` (5), `api-diary-summary.test.ts` (5, IA simulada) e `diary.spec.ts` (desktop e mobile, resumo simulado). Vitest 585 + 3 falhas esperadas; Playwright 113 passaram, 5 pulados.
- **NÃO VERIFICADO:** resumo com a IA real (só depois de publicar).

## Revisão de Conhecimentos (item 8, parte 2)

- **Tela** `/revisao` (mockups `desktop_10_revisao` e `mobile_14_revisao`): cada tema da memória é um assunto. Abas Para revisar / Em estudo / Revisados; cartão "Revisão personalizada" com **Revisar agora** (o tema vencido há mais tempo); **Revisar** em cada tema.
- **Sessão:** a IA escolhida cria 3 perguntas e respostas só com os trechos da pessoa sobre o tema (`POST /api/review/questions`, até 6 mil caracteres, conta na cota de perguntas, nada guardado). A pessoa pensa, toca em **Mostrar resposta** e, no fim, marca **Lembrei** ou **Não lembrei**.
- **Agenda** (`src/lib/review.ts`, tabela `sb_reviews`, também em `db/schema/001_reviews.sql`): "lembrei" leva a 1, 3, 7, 14 e 30 dias; "não lembrei" volta para 1 dia. Nunca revisado ou vencido = para revisar; lembrou duas vezes seguidas = revisado; senão, em estudo. Tema que saiu da memória some da lista. Excluir a conta apaga as revisões.
- **Fora do mockup:** "Agendar revisões" (precisa de notificações, que ainda não existem).
- **Menu:** Revisão no menu lateral e em "Mais" no celular.
- **Testes:** `review.test.ts` (6), `api-review.test.ts` (7, IA simulada) e `review.spec.ts` (desktop e mobile). Vitest 598 + 3 falhas esperadas; Playwright 116 passaram, 5 pulados, 1 instável (`voice.spec.ts:155`) que passou 6/6 ao repetir.
- **NÃO VERIFICADO:** perguntas com a IA real (só depois de publicar).

## Primeiro acesso (item 8, parte 3)

- **Tela** `/bem-vindo` (mockup `desktop_12_primeiro_acesso`): boas-vindas e 3 passos: (1) voz do SB (mesma escolha de Configurações), (2) as formas de ensinar (informativo), (3) guardar o primeiro conhecimento ali mesmo. **Pular configuração** em todos os passos. "Defina seus interesses" ficou de fora, por decisão do dono: não teria uso.
- **Quando aparece** (`src/lib/onboarding.ts`, tabela `sb_onboarding`, também em `db/schema/002_onboarding.sql`): só para conta sem nada na memória e que ainda não concluiu nem pulou. Contas que já usam o app não veem. Concluir ou pular grava e a tela não volta. O atalho de voz (`?voz=1`) não é interrompido. Excluir a conta apaga o registro.
- **Testes:** `api-onboarding.test.ts` (5) e `onboarding.spec.ts` (conta nova aprovada pelo admin, desktop e mobile). Vitest 603 + 3 falhas esperadas; Playwright 121 passaram, 5 pulados; 2 testes de tempo instáveis (`ask.spec.ts:28`, `voice.spec.ts:63`) que passaram ao repetir (11 de 12 e depois 5 de 5).
- **Observação:** o mockup de login mostra "SB / Éss Bí" sob o emblema; a tela segue o mockup. A pronúncia decidida depois é "Ess bi" (inglês). **Decisão do dono (2026-12-18): manter "Éss Bí" como no mockup.**

## Recuperar senha por e-mail (item 9, parte 1)

- **Envio:** Resend (`src/lib/mailer.ts`). Chave cifrada em `sb_settings` (`mail.resend_key`) e remetente (`mail.from`), cadastrados em Configurações → Usuários → **E-mail (Resend)**, com "Enviar e-mail de teste para mim". O remetente precisa ser de domínio verificado no Resend.
- **Fluxo:** "Esqueci minha senha" → e-mail → link `/redefinir-senha?token=…` → nova senha. Link de uso único, 30 minutos; no banco só o SHA-256 (`sb_password_resets`, também em `db/schema/003_password_resets.sql`). Pedir de novo invalida o link anterior. Trocar a senha encerra todas as sessões da conta.
- **Segurança:** a resposta é a mesma exista ou não a conta, e o e-mail sai depois da resposta (o tempo não revela). Conta pendente ou desativada não recebe link. Limites: 5 pedidos por IP e 3 por e-mail por hora; 10 trocas por IP a cada 15 min. Link montado com `APP_URL` (padrão https://seconbrain.com.br), nunca com o Host da requisição.
- **Sem Resend configurado:** a tela continua orientando a falar com o administrador (sem formulário que não leva a nada).
- **Testes:** `api-recover.test.ts` (10, Resend simulado; os envios em segundo plano são esperados dentro de cada teste para nenhum escapar para o Resend real) e `recover.spec.ts` (desktop e mobile). Vitest 613 + 3 falhas esperadas; Playwright 129 passaram, 5 pulados.
- **Durante o desenvolvimento:** uma versão do teste deixou um envio escapar para o Resend real com chave sintética (recusado com 401; nenhum dado pessoal). Corrigido.
- **NÃO VERIFICADO:** envio real (depende do domínio verificado no Resend e da chave cadastrada pelo dono).

- **Verificado pelo dono (2026-12-18):** chave do Resend cadastrada no painel, e-mail de teste recebido e recuperação de senha testada de ponta a ponta em produção.

## Login com Google (item 9, parte 2)

- **Decisão do dono (2026-12-18):** o Google só serve para **entrar em conta que já existe e está ativa**. Não cria conta. O cadastro continua por e-mail e senha, com aprovação do admin.
- **Fluxo** (`src/lib/googleAuth.ts`): "Continuar com Google" → `GET /api/auth/google` (state + PKCE S256 num cookie httpOnly de 10 min, restrito a `/api/auth/google`) → Google (escopo `openid email`) → `/api/auth/google/callback`. O callback troca o código, confere emissor, cliente, validade e **e-mail verificado** e procura a conta pelo e-mail. Se der certo, abre a sessão "manter conectado" e volta para a página pedida (só caminhos internos).
- **Quando não entra:** a volta é para `/login?google=<motivo>` com explicação: cancelado, expirou, sem-conta, pendente, desativada, sem-verificacao, indisponivel, muitas (20 tentativas por IP a cada 15 min) ou erro. Nada é criado.
- **Configuração:** Configurações → Usuários → **Login com Google**. O painel mostra a origem e o URI de redirecionamento para copiar no Google Cloud. ID do cliente em texto (`google.client_id`); chave secreta cifrada (`google.client_secret`). **Desligar** apaga a chave. Sem configuração, o botão não aparece no login.
- **Endereço:** montado com `APP_URL` (padrão https://seconbrain.com.br), nunca com o Host da requisição.
- **Testes:**
  - `api-google-login.test.ts` (8, Google simulado): entrar com conta ativa, cada motivo de recusa, state e PKCE, painel do admin;
  - `google-login.spec.ts` (desktop e mobile): botão só aparece configurado, motivo explicado, desligar. Não segue para o Google real.
  - Vitest 621 + 3 falhas esperadas; Playwright 131 passaram, 5 pulados.
- **NÃO VERIFICADO:** login com o Google real (depende do cliente OAuth criado pelo dono no Google Cloud).
- **Publicado em 2026-12-18** (`cb62813`, backup anterior em `/root/sb-releases/20261218-133626`). **Verificado pelo dono (2026-12-18):** cliente OAuth criado no Google Cloud e cadastrado no painel; entrar com a conta Google testado em produção.

## Verificações do dono (2026-12-18)

Validado pelo dono em produção (antes marcado como NÃO VERIFICADO): pronúncia do "SB" no site; microfone no app Android; resumo do Diário e perguntas da Revisão com a IA real; tela de primeiro acesso numa conta vazia.

## Memória: estados, favoritos e filtros

- **Tela** (mockups `desktop_06_memoria` / `mobile_10_memoria`):
  - botões de estado: Todos, Estudado, Testado, Validado, Hipótese, Pendente;
  - botão de filtros: "Só favoritos" e tipo (texto, arquivo, link, áudio), com contador de filtros ativos;
  - estrela de favorito em cada conhecimento;
  - menu ⋮ com o estado, "Tirar estado" e "Apagar" (a lixeira solta virou item do menu).
- **Estado inicial:** conhecimento novo começa **sem estado**. Nada é marcado sozinho; a pessoa marca quando quiser.
- **Banco:** tabela nova `sb_fragment_meta` (`src/lib/fragmentMeta.ts`, também em `db/schema/004_fragment_meta.sql`). `sb_fragments` não muda.
  - Só grava em fragmento da própria pessoa.
  - Apagar o fragmento, limpar a memória ou excluir a conta apaga a marcação junto.
- **API:** `GET /api/fragments` devolve `state` e `favorite`. `PATCH /api/fragments/[id]` recebe `{state?, favorite?}`; um campo não apaga o outro. Fragmento de outra pessoa ou inexistente → 404.
- **Testes:**
  - `api-fragment-meta.test.ts` (6);
  - `memory-states.spec.ts` (desktop e mobile): marcar, filtrar, recarregar, só favoritos, tirar estado, apagar;
  - `ask.spec.ts` passou a apagar pelo menu ⋮.
  - Vitest 627 + 3 falhas esperadas; Playwright 133 passaram, 5 pulados.
- **Publicado em 2026-12-18** (`c9aed5a`, backup anterior em `/root/sb-releases/20261218-182309`). A tabela `sb_fragment_meta` é criada sozinha no primeiro acesso à Memória.
- **Verificado pelo dono (2026-12-18):** favorito, estado, filtro por estado e "Só favoritos" testados em produção.

## Respostas: fontes, avaliação e compartilhar

- **Tela** (mockup `mobile_06_conversa`): embaixo de cada resposta, **Ver fontes (N)**, ouvir, 👍 **Resposta útil**, 👎 **Resposta não ajudou** e **Compartilhar**.
  - "Ver fontes" abre os trechos da memória que o SB usou: título, tipo, data e até 280 caracteres de cada um.
  - Tocar de novo no 👍 ou 👎 tira a avaliação.
  - Compartilhar abre a folha do sistema (celular). Sem ela, copia a resposta.
- **Servidor** (`src/app/api/query/route.ts`):
  - antes do texto, manda o número da conversa e as fontes (anotação do AI SDK, `createDataStreamResponse`);
  - a conversa é gravada **antes** de o stream fechar (antes era em segundo plano), para a avaliação já funcionar quando a resposta termina.
- **Banco:** tabela nova `sb_answer_meta` (`src/lib/answerMeta.ts`, também em `db/schema/005_answer_meta.sql`) com as fontes e a avaliação. `sb_conversations` não muda.
  - Apagar a conversa, limpar o histórico ou excluir a conta apaga junto.
  - Conversas antigas ficam sem fontes guardadas e sem avaliação.
- **API:**
  - `PATCH /api/history/[id]` com `{rating: 1 | -1 | null}`; conversa de outra pessoa → 404;
  - `GET /api/history` passa a devolver `rating` e `sources`.
- **Honestidade:** resposta sem número de conversa (falha ao gravar) não mostra 👍 / 👎 nem fontes.
- **Testes:**
  - `api-query.test.ts` (+1): fontes só da pessoa, gravadas com a conversa, avaliação, dono, apagar junto;
  - `answer-actions.spec.ts` (desktop e mobile): fontes, avaliação, copiar, e resposta sem número.
  - Vitest 628 + 3 falhas esperadas; Playwright 137 passaram, 5 pulados.
- **NÃO VERIFICADO:** com a IA real em produção (depende de publicar).
- **Publicado em 2026-12-18** (`42b4970`, backup anterior em `/root/sb-releases/20261218-192147`). A tabela `sb_answer_meta` é criada sozinha na primeira pergunta.
- **Verificado pelo dono (2026-12-18):** fontes, avaliação 👍 / 👎 e compartilhar testados em produção com a IA real.

## Divisão de textos longos: palavras cortadas

- **Defeito visto pelo dono (2026-12-18):** na Memória, conhecimento começando em "ogador adversário…" (faltava o "J").
- **Causa** (`src/lib/chunker.ts`): textos longos viram pedaços de até 1500 caracteres. Cada pedaço repetia os últimos 200 do anterior, contados no número exato, e começava no meio de uma palavra. Sem ponto final por perto, o fim do pedaço também podia cortar uma palavra.
- **Correção:**
  - o fim corta em parágrafo, depois em fim de frase, depois entre palavras;
  - a repetição começa no primeiro início de frase dos últimos 200 caracteres ou, se não houver, no primeiro início de palavra;
  - de quebra, corrigido o B10 (pedaço com 1501 caracteres).
- **Testes:** `chunker.test.ts` (+5, e o B10 passou de falha esperada a teste normal). Com o código antigo, 4 dos novos falham. Vitest 634 + 2 falhas esperadas.
- **Produção (leitura, 2026-12-18):** 42 de 76 fragmentos começam no meio de uma palavra (3 contas). Esses dados **não** foram alterados.
- **Publicado em 2026-12-18** (`09753c2`, backup anterior em `/root/sb-releases/20261218-224242`).
- **Conserto dos dados antigos (autorizado pelo dono, 2026-12-18):**
  - 40 fragmentos que começavam no meio de uma palavra ganharam de volta o começo da palavra (1 a 16 letras), tirado do pedaço vizinho do mesmo texto. Nada mais mudou.
  - Os outros 2 da contagem começavam num sinal (vírgula, parêntese), sem letra faltando.
  - Cópia dos textos anteriores: `/root/sb-backups/fragments-palavras-cortadas-2026-12-19T01-45-46-400Z.json` (perm 600). Recontagem depois: 0.
- **Caso da foto ("Dicas EAFC27"):** não era desse defeito. É um texto curto (682 caracteres), nunca dividido, e já foi guardado em 2026-12-14 sem o começo. O servidor e a tela Aprender guardam o texto como recebem. Não há de onde recuperar o trecho; fica como está até o dono decidir.

## Histórico: conversas favoritas

- **Tela** (mockups `desktop_08_historico` / `mobile_12_historico`): estrela em cada conversa e filtro **Favoritas (N)** junto de Todas / Hoje / 7 dias / 30 dias. A lixeira solta virou "Apagar conversa" no menu ⋮. Sem favoritas, a tela explica como marcar.
- **Banco:** coluna `favorite` na `sb_answer_meta` (a mesma das fontes e da avaliação). Em produção a tabela já existia, então o app acrescenta a coluna sozinho (`ALTER TABLE … ADD COLUMN`, só adiciona). `sb_conversations` não muda.
- **API:** `PATCH /api/history/[id]` aceita `{favorite}` e/ou `{rating}`; um campo não apaga o outro. `GET /api/history` devolve `favorite`.
- **Testes:**
  - `api-history-favorite.test.ts` (4), incluindo a tabela antiga sem a coluna, que ganha a coluna sem perder a avaliação;
  - `history-favorites.spec.ts` (desktop e mobile).
  - Vitest 638 + 2 falhas esperadas; Playwright 139 passaram, 5 pulados.
- **Publicado em 2026-12-18** (`6f6f524`, backup anterior em `/root/sb-releases/20261218-235625`). A coluna `favorite` entra sozinha no primeiro acesso ao Histórico ou à primeira pergunta.
- **Verificado pelo dono (2026-12-19):** estrela, filtro Favoritas e desmarcar testados em produção.

## Grafo: filtros e compartilhar

- **Tela** (mockups `desktop_07_grafo` / `mobile_11_grafo`): botões **Compartilhar** e **Filtros** junto de Enquadrar e Tela cheia.
- **Filtros** (com contador de ativos e "Limpar filtros"):
  - **Período:** Tudo, Últimos 30 dias, Últimos 7 dias. O servidor conta só o que foi guardado no período (`/api/vault/graph?period=month|week`).
  - **Só ligações fortes:** pares que aparecem juntos em 2 ou mais fragmentos.
  - **Ver ligações de um tema:** escolhido no menu (8 temas mais presentes) ou tocando no tema e em "Ver ligações deste tema". O tema vira o círculo dourado do centro (como no `mobile_11`), com um selo para sair.
  - Sem nada com os filtros: aviso e "Limpar filtros".
- **Compartilhar:** gera uma imagem PNG do desenho atual, com fundo e "SECOND BRAIN" embaixo. Abre a folha do sistema (celular) ou baixa o arquivo.
- **Enquadrar:** com poucos temas, o enquadramento automático não aproxima a ponto de cortar o desenho. O zoom com os dedos continua livre.
- **Código:** `src/lib/topicGraph.ts`, com a contagem que estava na rota, agora testável. De quebra, um tema repetido no mesmo fragmento não vira mais ligação consigo mesmo.
- **Testes:**
  - `topicGraph.test.ts` (7);
  - `isolation.test.ts` (+1, período e valor inválido);
  - `graph-filters.spec.ts` (desktop e mobile, incluindo a imagem baixada).
  - Vitest 646 + 2 falhas esperadas; Playwright 141 passaram, 5 pulados.
- **Publicado em 2026-12-19** (`1cdc93a`, backup anterior em `/root/sb-releases/20261219-084253`).

## Temas que não eram criados (Grafo vazio)

- **Defeito visto pelo dono (2026-12-19):** o Grafo mostrava "Nenhum tópico ainda" (e, por isso, sem o botão Filtros) numa conta com conhecimentos guardados.
- **Diagnóstico em produção (só leitura e um teste com texto inventado):**
  - 54 de 76 fragmentos estão com a lista de temas vazia; uma das contas, 7 de 7.
  - O modelo `deepseek-v4-flash` "pensa" antes de responder. Com o limite de 100 tokens, o raciocínio gastou os 100 e a resposta veio vazia (`finish_reason: length`). Com 400, a lista veio certa.
  - O código engolia o erro (`catch { return [] }`) sem registrar nada.
- **Correção** (`src/lib/tagger.ts`):
  - limite de 800 tokens;
  - se a IA principal falhar ou responder sem lista, tenta as outras configuradas (hoje DeepSeek → Groq);
  - cada falha vai para o log (mascarado, sem chaves);
  - lista sem repetidos nem vazios.
- **Tela:** com conhecimentos guardados e nenhum tema, o Grafo explica isso, em vez de "quando você ensinar algo".
- **Testes:** `tagger.test.ts` (+4; com o código antigo os 4 falham) e `graph-filters.spec.ts` (+1). Vitest 650 + 2 falhas esperadas; Playwright 143 passaram, 5 pulados.
- **Publicado em 2026-12-19** (`d423ad9`, backup anterior em `/root/sb-releases/20261219-111853`).
- **Temas dos antigos (autorizado pelo dono, 2026-12-19):**
  - os 54 fragmentos sem temas receberam de 4 a 5 temas cada, com o mesmo pedido da importação (até 800 caracteres à DeepSeek; Groq de reserva, não precisou);
  - só o campo `topics` mudou, e só onde estava vazio;
  - lista dos ids alterados em `/root/sb-backups/fragments-temas-vazios-2026-12-19T14-22-36-530Z.json` (perm 600);
  - recontagem: 0 sem temas.
- **Verificado pelo dono (2026-12-19):** Grafo com temas, filtros (tema, ligações fortes, período) e compartilhar testados em produção.

## Documentos: Word, ODT, HTML e CSV (item "Foto/OCR, Word e outros formatos", parte 1)

- **Formatos novos** no envio de documento (Aprender e o clipe do Perguntar):
  - **.docx** (Word) e **.odt** (LibreOffice): parágrafos, acentos, tabulação, quebra de linha e tabelas. O texto apagado com "controlar alterações" não entra.
  - **.html/.htm:** só o texto visível, sem scripts, estilos e menus.
  - **.csv:** lido como texto.
- **Mensagens:**
  - `.doc`, `.rtf` e `.pages` recebem "salve como .docx ou .pdf";
  - documento protegido por senha recebe a explicação de como resolver.
- **Sem dependência nova** (`src/lib/officeExtract.ts`): lê o ZIP pelo diretório central e descompacta só o XML do texto com o zlib do Node.
  - Teto de tamanho descompactado contra "zip bomb", mesmo com tamanho falso no cabeçalho.
  - ZIP cifrado, truncado ou sem o XML → erro claro.
- **Formatos aceitos** num lugar só: `src/lib/uploadFormats.ts` (servidor e o `accept` dos seletores de arquivo).
- **Testes:**
  - arquivos reais gerados pelo Microsoft Word 16 com texto inventado, em `tests/fixtures/` (`sintetico.docx`, `sintetico.odt`, `sintetico-senha.docx`);
  - `officeExtract.test.ts` (11);
  - `api-upload.test.ts` (+2, pela rota com banco);
  - `upload.spec.ts` (+1: .docx até a Memória, e .doc com a mensagem);
  - `uploadExtract.test.ts`: o exemplo de formato não suportado passou de `.docx` para `.xlsx`.
  - Vitest 663 + 2 falhas esperadas; Playwright 144 passaram, 5 pulados.
  - Na rodada completa, 1 falha de tempo em `graph-filters.spec.ts:51` (mobile), com a máquina lenta (10 min). Passou 16 de 16 ao repetir; a espera desse aviso, que depende de duas respostas, subiu de 5 para 15 s.
- **Publicado em 2026-12-19** (`773fc06`, backup anterior em `/root/sb-releases/20261219-124458`). Parte 2 (fotos): aguardando o dono escolher entre Tesseract no servidor, IA com visão (chave nova) ou Ollama.

## Importações longas: erro 504 do nginx

- **Sintoma:** o dono importou um vídeo do YouTube no Aprender e viu "504 Gateway Time-out".
- **Causa:**
  - o nginx público (contêiner `easysub-nginx-1`, compartilhado com outros projetos) desiste após 60 s sem receber nada;
  - os embeddings rodam no Ollama em CPU, em lotes de 16, e esse vídeo gerou 53 trechos, o que levou uns 68 s;
  - a importação terminou e foi salva uns 8 s depois do 504. Por isso o usuário viu erro em algo que deu certo, e repetir a importação duplicaria o conteúdo.
- **Correção** (`src/lib/keepAlive.ts`, sem mexer no nginx compartilhado):
  - se a importação passar de 20 s, a resposta começa a ser enviada e recebe um espaço a cada 10 s. No fim vem o JSON (espaços antes do JSON são válidos);
  - um erro nesse caminho vai no campo `_status` do JSON, e o `api()` do cliente o trata como erro. Uma exceção vira "Erro ao importar. Tente novamente.";
  - vale para as 5 rotas de importação: texto, link, YouTube, áudio e documento.
  - Importações rápidas não mudam.
- **Testes:**
  - `keepAlive.test.ts` (5, incluindo o `api()` com `_status`);
  - `api-ingest-keepalive.test.ts` (1: a resposta começa antes da importação lenta acabar e o JSON final é válido).
  - Pelo HTTP real (`next start` com 50 ms/25 ms): primeiro byte em 0,08 s, total 0,42 s, 13 espaços e depois o JSON.
  - Vitest 669 + 2 falhas esperadas; Playwright 145 passaram, 5 pulados.
- **NÃO VERIFICADO ainda:** o caminho pelo nginx de produção. Verificar depois de publicar.
