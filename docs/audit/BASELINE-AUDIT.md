# BASELINE-AUDIT — Second Brain (Tarefa 0.1)

| Campo | Informação |
|---|---|
| ID | FASE 0 — TAREFA 0.1 |
| Data | 2026-12-13 |
| Branch | `feature/second-brain-v2` (criada a partir de `main` @ `70c48c6`) |
| Commit auditado | `70c48c6` — mesmo commit em produção (`/srv/second-brain/REVISION`) |
| Ambiente local | Windows 11, Node v24.15.0, npm 11.12.1 |
| Produção | VPS `77.42.30.4`, Node v22.22.2, PM2 `second-brain`, MySQL 8.0.46 (container `secondbrain-mysql`) |
| Status | **APROVADO como linha de base** (o registro está completo; os problemas encontrados ficam para as próximas tarefas) |

Regras desta auditoria: nenhum arquivo de código foi alterado; nenhuma escrita foi feita no banco de produção; em produção só foram feitas **consultas somente leitura** (estrutura e contagens, sem ler conteúdo pessoal) e duas chamadas de teste às APIs de IA. Cada afirmação abaixo traz o tipo de evidência: **[verificado]** (comando executado, resultado registrado), **[código]** (lido no código-fonte, sem execução) ou **[não verificado]**.

---

## 1. Resumo executivo

Hoje o produto **não cumpre a função principal em produção**:

1. **As duas chaves de IA da produção são inválidas** [verificado]: OpenAI embeddings → `HTTP 401 invalid_api_key`; DeepSeek chat → `HTTP 401 authentication_error`. Consequências:
   - a aba **Perguntar** falha com os dois provedores;
   - todo conhecimento novo é salvo **sem embedding e sem tópicos**, em silêncio. Os 7 fragmentos salvos em 2026-12 estão todos assim, e 50 de 88 de 2026-06 também.
2. **Autenticação forjável em produção** [verificado]: `JWT_SECRET` não está definido na VPS, então os tokens são assinados com o texto fixo `'second-brain-insecure-default'`, que está no código (`src/lib/auth.ts:107`, `src/proxy.ts:8`). Teste no servidor **local**: um token forjado com esse texto, com `role: admin` e um `sub` qualquer, passou pelo Proxy (`GET /api/ai/providers` → 200). Isso **não** foi testado contra a produção.
3. **Upload de PDF quebrado** [verificado]: o `pdf-parse` instalado (2.4.5) não exporta mais a função padrão que `src/app/api/upload/route.ts:30` chama. O resultado é `TypeError: pdfParse is not a function`, mascarado como "Erro ao ler PDF. Certifique-se de que não está criptografado."
4. **Next.js 16.2.6 com 25 avisos de segurança** [verificado, `npm audit`], vários críticos (RCE no otimizador de imagens, entre outros). A correção é a 16.5.1, sem troca de versão principal.
5. **A busca envia fragmentos irrelevantes à IA** [verificado]: sem correspondência, a busca lexical devolve os últimos fragmentos com nota 0, e a resposta "Não encontrei nada relacionado" nunca é usada.

O que funciona [verificado]: build de produção, typecheck, autenticação por cookie nas rotas protegidas (401 sem token), isolamento por `user_id` nas consultas SQL lidas, transcrição do YouTube (166 trechos via proxy Webshare em produção, 2026-12-13) e deploy com rollback (`scripts/deploy.sh`).

---

## 2. Testes obrigatórios da tarefa

| Teste | Comando | Resultado | Status |
|---|---|---|---|
| Instalação de dependências | `npm install --no-audit --no-fund` | exit 0 (3,5 s, já instalado). `npm ls` exit 0, com 5 pacotes `extraneous` (`@emnapi/*`, `@napi-rs/wasm-runtime`, `@tybys/wasm-util`) | APROVADO |
| Auditoria de dependências | `npm audit --json` | **27 vulnerabilidades**: 2 críticas, 13 altas, 11 moderadas, 1 baixa. Detalhes na seção 6 | REPROVADO (achado) |
| Build | `npm run build` | exit 0, "Compiled successfully in 9.3s", 24 páginas, Turbopack, 34 s no total | APROVADO |
| Verificação TypeScript | `npx tsc --noEmit -p .` | exit 0, nenhum erro | APROVADO |
| ESLint | `npx eslint .` | exit 2: `TypeError: Error while loading rule 'react/display-name': contextOrFilename.getFilename is not a function`. O `eslint-plugin-react@7.37.5`, trazido pelo `eslint-config-next@16.2.6`, é incompatível com o ESLint 10.3.0. **O lint não executa** | BLOQUEADO |
| Inicialização local | `next start -p 3199` (sem banco configurado) | Servidor sobe; `/login` 200, `/` → 307 `/login`, `manifest.json` e `sw.js` 200 | APROVADO (com ressalva: sem banco, rotas que usam MySQL dão 500) |
| Inventário das rotas | saída do build + leitura do código | 22 rotas (seção 3) | APROVADO |
| Verificação de erros existentes | sondagem HTTP local + logs PM2 + consultas de leitura | Seções 4 a 7 | APROVADO |

Logs completos desta execução (fora do repo): `C:\Users\phpos\AppData\Local\Temp\claude\s\838756999631\scratchpad\audit\` (`build.log`, `tsc.log`, `eslint.log`, `npm-audit.json`, `start.log`).

**Não executado:** nenhum teste automatizado, porque o projeto **não tem nenhum** (sem Vitest/Jest/Playwright, sem script `test` no `package.json`). Fica para a Tarefa 0.3.

---

## 3. Inventário

### 3.1 Stack real (confrontada com o `package.json` e a produção)

| Camada | Real | Documentação dizia |
|---|---|---|
| Framework | Next.js 16.2.6 (App Router, Turbopack), React 19.2.6 | igual |
| Banco | **MySQL 8.0.46** (Docker `secondbrain-mysql`, `127.0.0.1:3307`) | README/DEVELOPMENT: "MariaDB 10.11" |
| Auth | JWT HS256 próprio (Web Crypto) + tabela `sb_users` + cookie `sb_session` | README/DEVELOPMENT: "Middleware Edge + cookie SHA-256 de `AUTH_SECRET`", senha única `AUTH_PASSWORD` |
| IA chat | DeepSeek `deepseek-v4-flash` / OpenAI `gpt-4o-mini` via `ai@4.3.19` | igual |
| Embeddings | OpenAI `text-embedding-3-small` (1536) | igual |
| Áudio | OpenAI Whisper `whisper-1` (`/api/ingest/audio`) | AGENT.md lista "Suporte a transcrição de áudio" como **próxima tarefa**, mas já existe |
| YouTube | `src/lib/youtubeTranscript.ts` + Webshare | atualizado em 2026-12-13 |
| Testes | **nenhum** | — |

### 3.2 Rotas (22)

| Rota | Métodos | Proteção | Observações [código] |
|---|---|---|---|
| `/` | GET | Proxy (redireciona p/ `/login`) | SPA de 1.034 linhas, 6 abas: aprender, perguntar, histórico, fragmentos, grafo, config |
| `/login`, `/register` | GET | pública | — |
| `/api/auth/login` | POST | pública | sem rate limit; erro 500 devolve `err.message` cru |
| `/api/auth/register` | POST | pública | sem rate limit; **cadastro sempre aberto**; primeiro usuário vira admin (corrida possível) |
| `/api/auth/recover` | POST | pública | **não faz nada**: só responde "Procure um administrador". Com corpo inválido → 500 |
| `/api/auth/me` | GET | verifica JWT por conta própria | — |
| `/api/auth/profile` | PATCH | verifica JWT por conta própria | cookie reemitido **sem** `secure`; troca de senha não invalida outras sessões |
| `/api/auth/logout` | POST | pública | só apaga o cookie; o token continua válido por até 30 dias |
| `/api/admin/users`, `/api/admin/users/[id]` | GET, PATCH, DELETE | Proxy + revalida admin no banco | ok; `requireAdmin` duplicado nos dois arquivos |
| `/api/ai/providers` | GET | Proxy | — |
| `/api/ingest` | POST | Proxy | rate limit 20/min (em memória) |
| `/api/ingest/url` | POST | Proxy | **SSRF**: sem bloqueio de rede privada/loopback/metadados, segue redirects, sem limite de tamanho |
| `/api/ingest/youtube` | POST | Proxy | sem rate limit; salva com `sourceType: 'url'` |
| `/api/ingest/audio` | POST | Proxy | limite 25 MB só pela extensão; sem rate limit |
| `/api/upload` | POST | Proxy | **PDF quebrado**; sem limite de tamanho; sem try/catch externo |
| `/api/query` | POST | Proxy | rate limit 30/min; usa **só a última pergunta**; carrega **todos** os fragmentos com embeddings a cada pergunta |
| `/api/fragments`, `/api/fragments/[id]` | GET, DELETE | Proxy | filtra por `user_id` |
| `/api/history`, `/api/history/[id]` | GET, DELETE | Proxy | filtra por `user_id` |
| `/api/vault/export` | GET | Proxy | JSON/Markdown; só fragmentos (sem histórico) |
| `/api/vault/graph` | GET | Proxy | **pool MySQL próprio**, com padrões hardcoded do servidor antigo (`177.104.186.227`, `fast5342_AV3D`) se faltar env |

Público pelo `matcher` do Proxy: `/_next/static`, **`/_next/image`** (otimizador de imagens, ver seção 6), `/icons`, `manifest.json`, `sw.js`, `logo.png`, `favicon.ico`.

### 3.3 Banco de produção [verificado, somente leitura]

- O banco `second_brain` tem **60 tabelas**, mas só **3** são do Second Brain (`sb_users`, `sb_fragments`, `sb_conversations`). As outras 57 (ex. `meeting_memory`, `sessoes`, `base_conhecimento`, `requirements_matrix`) são de outros sistemas, migradas junto em 2026-06-24. O usuário do app (`sb_user@'%'`) tem `ALL PRIVILEGES` no banco inteiro, inclusive nessas tabelas.
- `sb_fragments`: só a chave primária. **Não há índice em `user_id`** (toda consulta varre a tabela) e não há FK.
- Volume e qualidade:

| Métrica | Valor |
|---|---|
| Usuários | 8 (1 admin ativo, 6 usuários ativos, 1 pendente) |
| Fragmentos | 158 (5 donos distintos) |
| Fragmentos **sem dono** (`user_id IS NULL`, anteriores ao multiusuário) | **35** — invisíveis para todos os usuários |
| Fragmentos **sem embedding** (`'[]'`) | **57 (36%)** — por mês: 2026-05: 0/63 · 2026-06: 50/88 · 2026-12: 7/7 |
| Fragmentos sem tópicos | 102 |
| Tipos de origem | text 123 · file 29 · url 6 (nenhum `voice`; YouTube é salvo como `url`) |
| Tamanho médio de um embedding | 18,4 KB (JSON em `LONGTEXT`) |
| Conversas salvas | 13. **A última é de 2026-06-21**; nenhuma desde então |

---

## 4. Achados de segurança

Severidade: **Crítica** = exploração direta com impacto total · **Alta** · **Média** · **Baixa**.

| # | Sev. | Achado | Evidência |
|---|---|---|---|
| S1 | Crítica | `JWT_SECRET` ausente em produção → tokens assinados com o texto fixo do código; qualquer pessoa com acesso ao código forja sessão de qualquer usuário, inclusive admin. O repo é privado, o que reduz mas não elimina o risco | [verificado] ausente em `/proc/<pid>/environ` e no `.env.local`; token forjado aceito no servidor local |
| S2 | Crítica | Next.js 16.2.6 vulnerável (RCE sem autenticação no otimizador de imagens com SVG/AVIF, RCE em `use cache`, SSRF, cache poisoning…); `/_next/image` fica fora do Proxy. A explorabilidade de cada aviso neste app **não foi verificada** | [verificado] `npm audit`; correção na 16.5.1 |
| S3 | Alta | Senhas e chaves no **histórico do git** (removidas do HEAD em `70c48c6`): senha root da VPS antiga, chaves OpenAI/DeepSeek, senha MySQL (a mesma usada hoje em produção) | [verificado] `git log`; o MySQL só escuta em `127.0.0.1` |
| S4 | Alta | SSRF em `/api/ingest/url`: aceita qualquer host http/https, segue redirects, sem limite de resposta. A VPS é compartilhada com outros serviços internos (`172.20.0.1`, Docker) | [código] `src/app/api/ingest/url/route.ts:30-47` |
| S5 | Alta | Sessão não revogável: o Proxy só valida a assinatura do JWT. Usuário desativado ou rebaixado de admin mantém o acesso pelo token por até 30 dias; logout não invalida o token. As rotas admin revalidam no banco, mas as de conteúdo não | [código] `src/proxy.ts:39-48`, `logout/route.ts` |
| S6 | Alta | Cadastro público sempre aberto, sem rate limit, e primeiro usuário vira admin sem proteção contra corrida | [código] `register/route.ts:23-29` |
| S7 | Média | Sem rate limit em login, registro, URL, YouTube, áudio e upload. O limitador existente é em memória (perde estado no restart) | [código] grep `checkRateLimit`: só `ingest` e `query` |
| S8 | Média | Uploads sem limite de tamanho (`/api/upload`), validação só por extensão, sem checar o conteúdo real | [código] |
| S9 | Média | Nenhum cabeçalho de segurança (CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy); expõe `X-Powered-By: Next.js` | [verificado] `curl -I /login` local. Em produção o Nginx/Cloudflare podem adicionar algo [não verificado] |
| S10 | Média | Mensagens de erro internas devolvidas ao cliente (ex. `"Variáveis de ambiente MySQL ausentes…"`, erro de parse JSON) | [verificado] sondagem local |
| S11 | Média | Prompt injection: fragmentos (sites, PDFs, transcrições) entram no mesmo bloco de texto da pergunta do usuário, sem separação de dados × instruções | [código] `query/route.ts:82-87` |
| S12 | Média | Credenciais do Webshare gravadas em texto puro no log do PM2 pela rota antiga (`/root/.pm2/logs/second-brain-error.log`) | [verificado] logs da VPS |
| S13 | Baixa | `/api/auth/profile` reemite cookie sem `secure` | [código] `profile/route.ts:56-61` |
| S14 | Baixa | Service Worker guarda em cache toda resposta GET 200 fora de `/api/` (inclui `/`), com nome fixo `second-brain-v1` (sem versionamento por deploy); logout não limpa o cache | [código] `public/sw.js` |
| S15 | Baixa | O usuário MySQL do app tem `ALL PRIVILEGES` num banco compartilhado com 57 tabelas de outros sistemas | [verificado] `SHOW GRANTS` |

Pontos positivos [código]: senhas com PBKDF2-SHA256 de 100k iterações e salt aleatório; comparação em tempo constante; todas as consultas SQL lidas usam placeholders `?` (sem concatenação de entrada do usuário); `httpOnly` + `sameSite: strict` no cookie de login; rotas de conteúdo filtram por `user_id` vindo do Proxy (o cliente não consegue sobrescrever `x-user-id` nas rotas protegidas, porque o Proxy o redefine).

---

## 5. Funcionalidades: estado real

| Funcionalidade | Estado | Evidência |
|---|---|---|
| Login / sessão | Operacional, mas forjável (S1) e não revogável (S5) | [verificado] local |
| Cadastro com aprovação de admin | Implementado | [código] |
| Recuperação de senha | **Simulada**: o botão existe e não faz nada além de uma mensagem | [código] `recover/route.ts` |
| Admin de usuários (listar, aprovar, papéis, excluir) | Implementado | [código] |
| Aprender: texto | Salva, mas **sem embedding/tópicos em produção** (chaves inválidas) | [verificado] banco + 401 nas APIs |
| Aprender: voz (Web Speech, só Chrome) | Implementado no navegador (ditado no campo de texto) | [código] `page.tsx:355`. [não verificado] em dispositivo |
| Aprender: áudio (Whisper) | **Quebrado em produção** (chave OpenAI inválida) | [verificado] 401 |
| Aprender: URL | Implementado; SSRF (S4) | [código] |
| Aprender: YouTube | Transcrição operacional | [verificado] em produção, 2026-12-13 |
| Aprender: PDF | **Quebrado** (`pdf-parse` v2) | [verificado] no Node |
| Aprender: TXT/MD | Implementado | [código] |
| Perguntar | **Quebrado em produção** (as duas chaves inválidas); só usa a última mensagem; busca devolve irrelevantes | [verificado] |
| Seleção de provedor | `AI_CHAT_PROVIDER` é **ignorado**: o laço de prioridade roda antes da preferência | [código] `aiProviders.ts:57-75` |
| Histórico | Lista/apaga; **nenhuma conversa salva desde 2026-06-21**, causa não determinada (chaves inválidas são candidatas) | [verificado] banco; causa [não verificado] |
| Memória (fragmentos) | Lista/apaga; 35 fragmentos sem dono ficam invisíveis | [verificado] banco |
| Grafo | Coocorrência de tópicos; 65% dos fragmentos sem tópicos | [verificado] banco |
| Exportação JSON/MD | Implementada; não inclui histórico | [código] |
| PWA | Manifest + SW básico; cores antigas (`#6366f1`) | [código] |

### Bugs funcionais confirmados

| # | Bug | Evidência |
|---|---|---|
| B1 | Chaves OpenAI e DeepSeek inválidas em produção | [verificado] HTTP 401 nas duas |
| B2 | Falha de embedding engolida: `embedTextsOrEmpty` devolve `[]` e o fragmento é salvo assim, e o usuário vê "sucesso" | [código] `embeddings.ts:31-37` + [verificado] 57 fragmentos `'[]'` |
| B3 | Upload de PDF sempre falha, com mensagem enganosa | [verificado] `TypeError: pdfParse is not a function` |
| B4 | Busca lexical devolve fragmentos com nota 0 quando nada corresponde; o 404 "Não encontrei" é inalcançável | [verificado] pergunta sem relação → 2 fragmentos com notas `[0, 0]` |
| B5 | `AI_CHAT_PROVIDER` ignorado | [código] |
| B6 | Conversa sem contexto: só a última pergunta vai para a busca/IA | [código] `query/route.ts:24` |
| B7 | `/api/auth/recover` → 500 com corpo inválido; login → 500 com JSON inválido | [verificado] local |
| B8 | Chunker: suspeita de duplicar o final do texto | [verificado] **não reproduzido** num texto de 2.149 caracteres; segue em aberto |

---

## 6. Dependências

`npm audit` (2026-12-13) — diretas com problema:

| Pacote | Instalado | Severidade | Correção |
|---|---|---|---|
| `next` | 16.2.6 | **crítica** (25 avisos) | 16.5.1 (mesma major) |
| `ai` | 4.3.19 | alta | só na major 7, mas a major 5+ remove o `useChat` usado no app (travado por decisão anterior) |
| `@ai-sdk/openai` | ^1.3.24 | alta | major 4 |
| `mysql2` | ^3.22.3 | moderada (DoS por descompressão) | correção sem major |
| `eslint` | ^10 | moderada | — |

Outras: `cross-spawn` (crítica, só no Windows/dev), `sharp`, `postcss`, `zod`, `nanoid`, `brace-expansion`… (transitivas).

Não usadas no código: `youtube-transcript` (substituído) e `@types/jsdom` (está em `dependencies`, deveria estar em `devDependencies`). Arquivos do template do Next sem uso: `public/file.svg`, `globe.svg`, `next.svg`, `vercel.svg`, `window.svg`.

---

## 7. Qualidade, duplicação e performance [código]

- **Monólito de UI**: `src/app/page.tsx` com 1.034 linhas, estilos inline e todas as abas num componente; não há design system.
- **Duplicação**: verificação de JWT em dois lugares (`auth.ts` e `proxy.ts`, com o mesmo segredo padrão); `requireAdmin` copiado em duas rotas; opções de cookie repetidas em três rotas; pipeline "chunk → embed → tópicos → salvar" repetido em cinco rotas de ingestão; pool MySQL próprio em `vault/graph` (fora de `lib/db.ts`).
- **Migrações implícitas**: `ALTER TABLE ... ADD COLUMN` executados em runtime com `catch {}` vazio (`knowledge.ts:8`, `history.ts:15`), sem versionamento.
- **Performance de busca**: cada pergunta carrega **todos** os fragmentos do usuário com embeddings JSON (~18 KB cada) e calcula cosseno em JS, numa tabela sem índice em `user_id`. Com 158 fragmentos é irrelevante; cresce linearmente.
- **Falhas silenciosas**: `catch {}` em `embeddings.ts`, `tagger.ts`, `knowledge.ts`, `history.ts`, salvamento de conversa (`.catch(() => {})` em `query/route.ts:89`).
- **Lint inoperante** (seção 2): nenhum padrão de código está sendo verificado.

---

## 8. Documentação × código

| Documento diz | Realidade |
|---|---|
| Auth por senha única `AUTH_PASSWORD` / token SHA-256 de `AUTH_SECRET` (README, DEVELOPMENT) | Multiusuário com JWT; `AUTH_PASSWORD`/`AUTH_SECRET` **não são lidos** em lugar nenhum do código |
| MariaDB 10.11 | MySQL 8.0.46 |
| "JWT assina com `JWT_SECRET` (mínimo 32 chars). Nunca usar o default em produção" (AGENT.md) | Produção usa o default (S1) |
| "Suporte a transcrição de áudio" como próxima tarefa (AGENT.md) | Já existe (`/api/ingest/audio`) |
| `.env.example`: `ANTHROPIC_API_KEY`, host MySQL antigo | Anthropic não é usado; faltam `JWT_SECRET`, `DEEPSEEK_API_KEY`, `WEBSHARE_*`, `AI_CHAT_PROVIDER` |
| Preferência de provedor configurável | `AI_CHAT_PROVIDER` ignorado (B5) |
| "Erro retorna array vazio (não quebrar ingestão)" para tópicos | Correto, mas o mesmo vale para embeddings e esconde uma falha total de produção (B2) |

---

## 9. Riscos para a evolução v2

1. **Sem testes automatizados**: qualquer mudança hoje é verificada só manualmente (Tarefa 0.3 é pré-requisito real).
2. **Sem banco de desenvolvimento**: o `.env.local` local não tem MySQL, e o único banco existente é o de produção, compartilhado com outros sistemas (Tarefa 0.2).
3. **Dados pessoais reais**: 158 fragmentos e 8 usuários reais; 35 fragmentos órfãos e 57 sem embedding vão exigir decisão (reprocessar? atribuir dono?) antes de qualquer migração do modelo.
4. **`ai@4.3.19` travado** com vulnerabilidades "altas" cuja correção exige reescrever o chat (major 5+).
5. **VPS compartilhada**: SSRF e privilégios amplos no MySQL afetam outros sistemas além do Second Brain.

---

## 10. Pendências que exigem decisão humana (fora do escopo da 0.1)

| Item | Por quê | Ação sugerida |
|---|---|---|
| Chaves OpenAI e DeepSeek inválidas (B1) | O app está sem IA em produção; corrigir exige chaves novas, que só o proprietário pode gerar | Gerar chaves novas, atualizar o `.env.local` da VPS, `pm2 restart second-brain --update-env`. Depois reprocessar os 57 fragmentos sem embedding |
| `JWT_SECRET` ausente (S1) | Exige mudar a produção (regra 7) e desloga todos os usuários | Definir um segredo aleatório de 64+ caracteres no `.env.local` da VPS e reiniciar |
| Next 16.2.6 (S2) | Atualizar é mudança de código + deploy | Tratar na Fase 1, com testes |
| Senhas no histórico do git (S3) | Só a troca resolve | Trocar a senha root da VPS antiga, as chaves OpenAI/DeepSeek (já inválidas) e a senha MySQL |
| Senha Webshare no log do PM2 (S12) | — | Trocar a senha Webshare e rodar `pm2 flush second-brain` |

---

## 11. Controle da tarefa

| Campo | Informação |
|---|---|
| Arquivos analisados | todos os arquivos versionados em `src/`, `public/sw.js`, `public/manifest.json`, `package.json`, `next.config.ts`, `eslint.config.mjs`, `.env.example`, `.gitignore`, `scripts/`, `README.md`, `AGENT.md`, `DEVELOPMENT.md` |
| Arquivos modificados | nenhum arquivo de código. Criado: `docs/audit/BASELINE-AUDIT.md` |
| Testes executados | seção 2 |
| Testes reprovados / bloqueados | `npm audit` (achado), ESLint (BLOQUEADO) |
| Testes não executados | testes automatizados (não existem); explorabilidade dos avisos do Next; forja de token contra a produção (não executada de propósito) |
| Próxima tarefa | 0.2 — ambiente isolado (banco de testes separado, `.env.example` atualizado, backup/rollback) |
