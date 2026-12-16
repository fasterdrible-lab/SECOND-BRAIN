# AGENT.md — Second Brain

## O que o projeto faz e domínio de produção

**Second Brain** (`segunda-mente-ia`) é um sistema pessoal de gestão do conhecimento com IA. O usuário ensina via texto, voz, arquivo, URL ou YouTube; o sistema fragmenta, gera embeddings e responde perguntas com síntese em streaming citando as fontes.

| Ambiente | URL |
|---|---|
| **Produção — VPS** | `77.42.30.4` (HTTPS via Nginx → Next em `172.20.0.1:3001`, PM2 `second-brain`) |
| Local dev | http://localhost:3000 |
| Repositório | https://github.com/fasterdrible-lab/SECOND-BRAIN |

---

## Stack completa com versões

| Camada | Tecnologia | Versão |
|---|---|---|
| Framework | Next.js (App Router, TypeScript) | `16.2.6` |
| Runtime UI | React | `19.2.6` |
| Runtime DOM | React DOM | `19.2.6` |
| AI SDK (UI hooks) | ai (`useChat`) | `4.3.19` ⚠️ travado |
| AI SDK OpenAI | @ai-sdk/openai | `^1.3.24` |
| OpenAI client | openai | `^6.37.0` |
| Banco de dados | mysql2 (pool) + MariaDB 10.11 | `^3.22.3` |
| PDF | pdf-parse | `^2.4.5` |
| HTML scraping | @mozilla/readability + jsdom | `^0.6.0` / `^29.1.1` |
| YouTube | `src/lib/youtubeTranscript.ts` (InnerTube, sem Python) + proxy Webshare via undici | `undici ^7` |
| Gráfico de tópicos | react-force-graph-2d | `^1.29.1` |
| Markdown | react-markdown + remark-gfm | `^10.1.0` / `^4.0.1` |
| Estilo | TailwindCSS v4 + @tailwindcss/postcss | `^4` |
| TypeScript | typescript | `^6.0.3` |
| Linting | ESLint | `^10` |

> **⚠️ TRAVADO:** `ai` permanece em `4.3.19`. A v5+ remove o hook `useChat`. Não atualizar.

> **⚠️ Next.js 16** tem breaking changes em relação a versões anteriores. Antes de escrever código, leia o guia relevante em `node_modules/next/dist/docs/`.

---

## Estrutura de módulos

```txt
_repo_SECOND-BRAIN/
├── AGENT.md
├── AGENTS.md          # Aviso sobre Next.js 16 (incluso via CLAUDE.md)
├── CLAUDE.md          # @AGENTS.md
├── DEVELOPMENT.md     # Histórico de fases e regras técnicas
├── apps/
│   └── api/               # API de IA (api.seconbrain.com.br): serviço Node separado, fora do build do site
├── docs/
│   ├── api/                            # Documentos da API de IA (estado, tarefas, deploy, changelog)
│   ├── SPEC-AI-PROVIDER-FALLBACK.md    # Arquitetura multi-provider
│   └── TASKS-AI-PROVIDER-FALLBACK.md  # Tasks do fallback de IA
├── scripts/
│   ├── deploy.sh          # Deploy para a VPS de produção (rodar local; ver "Deploy VPS")
│   ├── deploy-api.sh      # Deploy da API de IA (independente do site; ver docs/api/DEPLOY.md)
│   ├── setup-vps.sh       # Provisionamento inicial de uma VPS nova (não rodar na VPS atual: ela é compartilhada)
│   ├── mysql_setup.py     # Inicialização do banco (lê MYSQL_* do ambiente)
│   └── gen-icons.mjs      # Geração de ícones PWA
├── public/
│   ├── manifest.json      # PWA manifest
│   ├── sw.js              # Service Worker (cache offline)
│   └── icons/             # 192x192 e 512x512
└── src/
    ├── proxy.ts            # Node.js runtime — valida JWT em todas as rotas (renomeado de middleware.ts no Next 16; NUNCA recriar middleware.ts, ver Fase 11)
    ├── app/
    │   ├── layout.tsx      # Root layout: PWA meta + registro do SW
    │   ├── globals.css     # TailwindCSS
    │   ├── page.tsx        # UI principal — 6 abas
    │   ├── login/page.tsx
    │   ├── register/page.tsx
    │   ├── components/
    │   │   └── TopicGraph.tsx      # Grafo force-directed (ssr: false)
    │   └── api/
    │       ├── auth/login/route.ts
    │       ├── auth/register/route.ts
    │       ├── auth/logout/route.ts
    │       ├── auth/me/route.ts
    │       ├── auth/profile/route.ts
    │       ├── auth/recover/route.ts   # stub
    │       ├── ingest/route.ts         # texto → chunks → embeddings
    │       ├── ingest/audio/route.ts
    │       ├── ingest/url/route.ts
    │       ├── ingest/youtube/route.ts
    │       ├── upload/route.ts         # PDF/TXT/MD
    │       ├── query/route.ts          # busca semântica + streaming
    │       ├── fragments/route.ts      # GET lista / DELETE limpar tudo
    │       ├── fragments/[id]/route.ts # DELETE unitário
    │       ├── history/route.ts
    │       ├── history/[id]/route.ts
    │       ├── ai/providers/route.ts
    │       ├── admin/users/route.ts
    │       ├── admin/users/[id]/route.ts
    │       ├── vault/export/route.ts
    │       └── vault/graph/route.ts
    ├── lib/
    │   ├── knowledge.ts    # CRUD de fragmentos (MySQL)
    │   ├── history.ts      # CRUD de conversas (MySQL)
    │   ├── auth.ts         # JWT HS256, PBKDF2, gestão de usuários
    │   ├── embeddings.ts   # embed() / embedMany() via OpenAI
    │   ├── search.ts       # cosineSimilarity, semanticSearch, lexicalSearch
    │   ├── chunker.ts      # chunkText() 1500 chars + overlap 200
    │   ├── tagger.ts       # generateTopics() via DeepSeek
    │   └── aiProviders.ts  # Registry e resolução de provider
    └── types/
        └── knowledge.ts    # Fragment, KnowledgeBase
```

---

## Rotas do frontend mapeadas

### Páginas (App Router)

| Rota | Arquivo | Descrição |
|---|---|---|
| `/` | `src/app/page.tsx` | App principal — 6 abas (Aprender, Perguntar, Histórico, Fragmentos, Grafo, Config) |
| `/login` | `src/app/login/page.tsx` | Login com email/senha e link de recuperação |
| `/register` | `src/app/register/page.tsx` | Cadastro público (primeiro usuário → admin/ativo; demais → pendente) |

### API Routes

| Método | Endpoint | Descrição | Auth |
|---|---|---|---|
| POST | `/api/auth/register` | Criar usuário | Pública |
| POST | `/api/auth/login` | Validar credenciais, setar cookie | Pública |
| POST | `/api/auth/logout` | Limpar cookie | Pública |
| GET | `/api/auth/me` | Perfil do usuário atual | JWT |
| POST | `/api/auth/profile` | Atualizar nome | JWT |
| POST | `/api/auth/recover` | Recuperação de senha (stub) | Pública |
| POST | `/api/ingest` | Texto → chunks → embeddings → DB | JWT |
| POST | `/api/ingest/audio` | Áudio → transcrição → fragments | JWT |
| POST | `/api/ingest/url` | URL → readability → chunks | JWT |
| POST | `/api/ingest/youtube` | YouTube URL → transcript → chunks | JWT |
| POST | `/api/upload` | PDF/TXT/MD → chunks → salvar | JWT |
| POST | `/api/query` | Busca semântica + streaming DeepSeek | JWT |
| GET | `/api/fragments` | Listar fragmentos (sem embeddings) | JWT |
| DELETE | `/api/fragments` | Limpar base inteira | JWT |
| DELETE | `/api/fragments/[id]` | Deletar fragmento unitário | JWT |
| GET | `/api/history` | Listar conversas | JWT |
| DELETE | `/api/history` | Limpar histórico | JWT |
| DELETE | `/api/history/[id]` | Deletar conversa unitária | JWT |
| GET | `/api/ai/providers` | Listar providers configurados | JWT |
| GET | `/api/vault/export` | Exportar base como JSON | JWT |
| GET | `/api/vault/graph` | Grafo de tópicos (nodes/edges) | JWT |
| GET | `/api/admin/users` | Listar usuários | JWT + admin |
| PUT | `/api/admin/users/[id]` | Atualizar role/status/plano | JWT + admin |
| DELETE | `/api/admin/users/[id]` | Deletar usuário | JWT + admin |

---

## Roles de usuário e regras de autenticação

### Perfis e status

| Campo | Valores | Regra |
|---|---|---|
| `role` | `admin`, `user` | Primeiro usuário registrado → `admin` automaticamente |
| `status` | `pending`, `active`, `disabled` | Registros públicos entram como `pending`; admin aprova |
| `plan` | `free`, `pro` | Primeiro usuário → `pro`; demais → `free` |

### Fluxo de autenticação

1. `POST /api/auth/login` — valida email/senha (PBKDF2 100k iterações, Web Crypto).
2. Cria JWT HS256 assinado com `JWT_SECRET`, expira em 30 dias. Toda a lógica de token está em `src/lib/jwt.ts` (usado pelo Proxy e pelas rotas; `auth.ts` só reexporta).
3. Armazena em cookie `sb_session` (httpOnly, sameSite=strict).
4. `src/proxy.ts` (Node.js runtime — Next 16 não permite `edge` em `proxy`) valida o JWT em **todas** as requisições.
5. Injeta headers `x-user-id`, `x-user-plan`, `x-user-role` para as route handlers.
6. Status `pending` ou `disabled` bloqueiam o acesso mesmo com JWT válido.

### Rotas públicas (sem JWT)

`/login`, `/register`, `/api/auth/*`, `/_next/*`, `/icons/*`, `/favicon.ico`, `/manifest.json`, `/sw.js`

### Banco — tabelas de usuários

```sql
sb_users (
  id            VARCHAR(36) PK,
  name          VARCHAR(255),
  email         VARCHAR(255) UNIQUE,
  password_hash VARCHAR(255),   -- formato: salt:hash (PBKDF2)
  plan          VARCHAR(20),    -- 'free' | 'pro'
  role          VARCHAR(20),    -- 'user' | 'admin'
  status        VARCHAR(20),    -- 'pending' | 'active' | 'disabled'
  created_at    DATETIME
)
```

---

## Estado atual do desenvolvimento e próxima tarefa

### Fases concluídas

| Fase | O que foi feito |
|---|---|
| 1 — MVP | 4 abas, JSON storage, embeddings OpenAI, síntese DeepSeek, voz, upload |
| 2 — MySQL | Substituiu JSON por MariaDB com pool de conexões |
| 3 — UI | Botões de deletar, leitura leve, limpeza de ações |
| 4 — PWA | Service Worker, manifest, suporte offline |
| 5 — Histórico + Auth | Rastreamento de conversas, auth senha única, login/logout |
| 6 — Multi-usuário | JWT, gestão de usuários, roles, fluxo de cadastro e aprovação |
| 7 — Multi-provider IA | DeepSeek + OpenAI, troca manual, roteamento inteligente |

### Em progresso / próximas tarefas

- Painel admin de gestão de usuários (ver [docs/TASKS-AI-PROVIDER-FALLBACK.md](docs/TASKS-AI-PROVIDER-FALLBACK.md))
- Refinamento de ingestão por URL
- Suporte a transcrição de áudio
- Export e visualização de grafo

### Planejado (longo prazo)

- Migração para PostgreSQL + pgvector (busca vetorial nativa)
- Bases de conhecimento compartilhadas entre usuários
- Dashboard e analytics de uso

---

## Regras obrigatórias

### Banco de dados

- Usar sempre variáveis de ambiente para credenciais MySQL; **nunca hardcodar** host, usuário ou senha.
- Pool de conexões: `connectionLimit: 5` para fragmentos, `3` para histórico.
- Charset: `utf8mb4` obrigatório.
- Migrações são idempotentes (`ALTER TABLE ... ADD COLUMN IF NOT EXISTS`).
- Embeddings salvos como JSON em `LONGTEXT`; não mudar a dimensão (1536) sem migração.

### Docker

- Não há Dockerfile no projeto; produção é PM2 + Nginx na VPS `77.42.30.4` (deploy com `scripts/deploy.sh`).
- Não criar `docker-compose` sem necessidade explícita.

### Frontend / Next.js

- **AI SDK travado em `ai@4.3.19`** — não atualizar; v5+ quebra `useChat`.
- Usar App Router (`src/app/`); não criar `pages/` directory.
- `TopicGraph` e qualquer componente com `window`/`document` devem usar `dynamic(..., { ssr: false })`.
- Rotas de API rodam em **Node.js runtime** (não Edge) — MySQL exige Node. `src/proxy.ts` também roda em Node.js (Next 16 não permite `edge` em `proxy`).
- `maxDuration: 60` nas route handlers de ingest e query (operações longas).
- Antes de escrever código Next.js, consultar `node_modules/next/dist/docs/` para APIs desta versão.
- **Nunca criar `src/middleware.ts`.** Next 16 recusa o build se `middleware.ts` e `proxy.ts` coexistirem ("Both middleware file and proxy file are detected"). Editar sempre `src/proxy.ts`. Isso já quebrou todo deploy de produção por ~3 semanas (Fase 11).
- `streamText()` em rotas de streaming (ex. `query/route.ts`) **deve** ter `onError` (loga a causa real no servidor) e usar `toDataStreamResponse({ getErrorMessage })` — nunca `toTextStreamResponse()`, que descarta silenciosamente qualquer erro do provider e devolve 200 OK vazio ao cliente (Fase 11). O client `useChat` deve usar o protocolo `data` (padrão — não setar `streamProtocol: 'text'`).

### Auth e segurança

- JWT assina com `JWT_SECRET` (mínimo 32 chars). **Não existe segredo padrão**: sem `JWT_SECRET` válido o app falha fechado (login/cadastro respondem 500 genérico, o Proxy recusa todo token). O `deploy.sh` se recusa a publicar se a VPS não tiver o segredo.
- Só tokens com header `alg: HS256` e campos `sub`/`role`/`iat`/`exp` válidos são aceitos.
- Senhas armazenadas como `salt:hash` com PBKDF2 100k iterações; nunca em texto puro.
- Nunca commitar `.env.local` ou qualquer arquivo com chave de API.
- Deploy só com `scripts/deploy.sh` (SSH por chave). Nunca colocar senha, chave de API ou IP+senha em script ou doc versionado — os antigos `vps_*.py` fizeram isso e foram removidos (Fase 12).

### Código

- `readKnowledgeLight()` — não expor embeddings à UI (array de 1536 floats é grande demais).
- Chunking: 1500 chars por chunk, overlap de 200 chars, mínimo de 50 chars.
- Tópicos gerados via DeepSeek no primeiro chunk; erro retorna array vazio (não quebrar ingestão).
- Busca usa dois estágios: semântica (cosine ≥ 0.3) + lexical; top 6 fragmentos enviados ao LLM.

---

## Arquivos de risco

| Arquivo | Nível | Motivo |
|---|---|---|
| `scripts/deploy.sh` | Alto | Troca a versão em produção. Sempre testar antes com `--dry-run`. |
| `.env.local` | Crítico | Chaves de API e segredo JWT; já no `.gitignore`. Nunca commitar. |
| `src/lib/auth.ts` | Crítico | JWT, PBKDF2 e CRUD de usuários; falha aqui expõe toda a base. |
| `src/proxy.ts` | Crítico | Guarda de acesso (Node.js runtime); bypass aqui dá acesso a todas as rotas. Nunca recriar `src/middleware.ts` ao lado dele — quebra o build (Fase 11). |
| `src/lib/knowledge.ts` | Alto | Pool MySQL de fragmentos; credenciais via env — nunca hardcodar. |
| `src/lib/history.ts` | Alto | Pool MySQL de conversas; idem. |
| `src/app/api/admin/users/[id]/route.ts` | Alto | Atualiza role/status/plano; deve validar `x-user-role === 'admin'`. |
| `src/app/api/query/route.ts` | Alto | Envia fragmentos ao LLM e faz streaming; custo e privacidade de dados. |
| `src/lib/embeddings.ts` | Alto | Consome cota da API OpenAI; erro aqui bloqueia toda ingestão. |
| `src/lib/aiProviders.ts` | Médio | Resolução de provider; fallback errado pode vazar dados para provider inesperado. |
| `public/sw.js` | Médio | Service Worker sem cache-busting; pode servir páginas antigas após deploy. |
| `src/app/api/vault/export/route.ts` | Médio | Exporta toda a base de conhecimento como JSON; exige auth válida. |

---

## Comandos úteis

### Desenvolvimento local

```bash
npm run dev        # Servidor local em http://localhost:3000
npm run build      # Build de produção
npm start          # Iniciar servidor de produção
npm run lint       # Rodar ESLint
```

### Deploy VPS

```bash
# Na raiz do repo (Git Bash). Publica o commit atual (HEAD) — commit antes.
bash scripts/deploy.sh --dry-run   # monta e faz o build no servidor, sem trocar nada
bash scripts/deploy.sh             # publica de verdade
```

O script envia o HEAD via `git archive`, monta uma cópia em `/srv/second-brain.release` (mantendo `.env.local`, `ecosystem.config.js` e `node_modules`), roda `npm install` + `npm run build` na cópia e só então troca as pastas e reinicia o PM2. Se o build falhar, nada muda; se o app não responder 200 depois do restart, volta a versão anterior sozinho. Backups das 3 últimas versões ficam em `/root/sb-releases/`. Requer SSH por chave para `root@77.42.30.4`.

> `/srv/second-brain` **não** é um clone git — não usar `git pull` lá. O arquivo `REVISION` na pasta indica o commit publicado.

### Deploy da API de IA (`apps/api`)

```bash
DEPLOY_HOST=root@77.42.30.4 bash scripts/deploy-api.sh --dry-run
DEPLOY_HOST=root@77.42.30.4 bash scripts/deploy-api.sh
```

Independente do site: pasta `/srv/second-brain-api`, processo PM2 `second-brain-api`. Detalhes em `docs/api/DEPLOY.md`.

### Verificação da VPS

```bash
ssh root@77.42.30.4 "pm2 status second-brain"
ssh root@77.42.30.4 "pm2 logs second-brain --lines 50 --nostream"
ssh root@77.42.30.4 "cat /srv/second-brain/REVISION"   # commit em produção
```

### Banco de dados

```bash
# Na VPS (lê MYSQL_* do .env.local):
cd /srv/second-brain && set -a && . ./.env.local && set +a && python3 mysql_setup.py
```

### Geração de ícones PWA

```bash
node scripts/gen-icons.mjs
```

### Testar API localmente

```bash
# Health / login
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"senha"}'

# Listar providers
curl http://localhost:3000/api/ai/providers \
  -H "Cookie: sb_session=<token>"
```

---

## Infraestrutura VPS de produção (77.42.30.4)

> A VPS antiga `204.168.180.25` não roda mais o Second Brain (hoje só hospeda o EGIDE). Não fazer deploy lá.

**Servidor:** Ubuntu 26.04 LTS · ~4 GB RAM · 75 GB disco — **compartilhada** com outros apps (AV3D, EasySub, CoachPlay, AutoDirect)  
**Runtime:** Node.js v22 · PM2, processo `second-brain` (`next start -p 3001 -H 172.20.0.1`, ver `/srv/second-brain/ecosystem.config.js`)  
**Domínio:** `seconbrain.com.br` (Cloudflare) → Nginx do container `easysub-nginx-1` (`/opt/easysub/nginx/conf.d/seconbrain.conf`) → `172.20.0.1:3001`  
**Banco:** MySQL 8.0 no container Docker `secondbrain-mysql`, exposto só em `127.0.0.1:3307`

Como a VPS é compartilhada: não mexer no Nginx do host nem do container EasySub, não usar `default_server`, e não rodar `setup-vps.sh` nela.

### Banco de dados — configuração atual

| Parâmetro | Valor |
|---|---|
| Host | `127.0.0.1` |
| Porta | `3307` (container `secondbrain-mysql`) |
| Database | `second_brain` |
| Usuário app | `sb_user` |
| Plugin auth | `mysql_native_password` (compatível com Node.js mysql2) |

> **Atenção senha no .env:** se a senha tiver `#`, ela deve ficar entre aspas no `.env.local` (`MYSQL_PASSWORD="..."`) — sem aspas o `#` é interpretado como comentário. A senha real fica **só** no `.env.local` da VPS.

> **Plugin obrigatório:** Usar `mysql_native_password` ao criar o usuário. O padrão `caching_sha2_password` do MySQL 8 causa `Access denied` no mysql2 do Node.js.

```sql
-- Recriar usuário corretamente (usar arquivo SQL, não -e inline):
DROP USER IF EXISTS 'sb_user'@'localhost';
CREATE USER 'sb_user'@'localhost' IDENTIFIED WITH mysql_native_password BY 'senha';
GRANT ALL PRIVILEGES ON second_brain.* TO 'sb_user'@'localhost';
FLUSH PRIVILEGES;
```

### Variáveis de ambiente VPS (.env.local em /srv/second-brain/)

```env
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3307
MYSQL_USER=sb_user
MYSQL_PASSWORD="<senha>"
MYSQL_DATABASE=second_brain
WEBSHARE_USER=<usuario_webshare>
WEBSHARE_PASS=<senha_webshare>
# + OPENAI_API_KEY, DEEPSEEK_API_KEY, AUTH_PASSWORD, AUTH_SECRET
```

O `deploy.sh` preserva este arquivo; ele nunca é sobrescrito no deploy.

---

## Transcrição YouTube — TypeScript + Webshare Proxy

O YouTube bloqueia IPs de datacenter (como a VPS). A transcrição passa por proxy residencial rotativo da **Webshare**.

### Como funciona

`src/app/api/ingest/youtube/route.ts` chama `fetchYoutubeTranscript()` de `src/lib/youtubeTranscript.ts`, que faz o mesmo fluxo da lib Python `youtube_transcript_api`, sem Python:

1. Baixa a página `watch?v=` e extrai a `INNERTUBE_API_KEY`.
2. `POST /youtubei/v1/player` com o client `ANDROID` → lista de legendas (`captionTracks`).
3. Escolhe a legenda: para cada idioma em `["pt", "pt-BR", "pt-PT", "en"]`, prefere a manual e depois a automática (`kind: 'asr'`).
4. Baixa o XML da legenda e converte em `[{text, start, duration}]` → chunking → embeddings → saveFragments.

Todas as requisições passam por `http://<user>-rotate:<pass>@p.webshare.io:80` (`undici` `ProxyAgent`; cada requisição sai por um IP novo). Em bloqueio, tenta até 4 vezes. Sem `WEBSHARE_*`, faz a requisição direta (só funciona fora de datacenter, ex. dev local).

> Histórico: a versão anterior chamava `python3` + `youtube_transcript_api`. Ela quebrou ao migrar de VPS porque o pacote Python não foi instalado na VPS nova (Fase 12). A versão atual não depende de nada fora do `npm install`.

### Variáveis de ambiente

| Variável | Descrição |
|---|---|
| `WEBSHARE_USER` | Username do proxy Webshare (proxy settings → General), sem o sufixo `-rotate` |
| `WEBSHARE_PASS` | Password do proxy Webshare |

### Erros tratados (`TranscriptError.code`)

| Código | HTTP | Mensagem ao usuário |
|---|---|---|
| `NO_TRANSCRIPT` | 422 | Sem legendas em pt/en; lista os idiomas disponíveis |
| `DISABLED` | 422 | Vídeo sem legendas |
| `UNAVAILABLE` | 422 | Vídeo privado, removido ou com restrição de idade |
| `BLOCKED` | 503 | YouTube bloqueou (captcha, 429, "not a bot") mesmo após as tentativas |
| `UNKNOWN` | 500 | Erro genérico — a causa real fica no log `[ingest/youtube] UNKNOWN: ...` |

### Notas de manutenção

- Se o YouTube mudar a API e tudo começar a cair em `UNKNOWN`, compare com a implementação atual de `youtube_transcript_api` (`_transcripts.py`): normalmente muda o `clientVersion` do `INNERTUBE_CONTEXT`.
- Testar sem subir o app (na VPS): `cd /srv/second-brain && set -a && . ./.env.local && set +a && node teste.mts`, com um `teste.mts` que importa `fetchYoutubeTranscript` de `src/lib/youtubeTranscript.ts`.
- Credenciais Webshare ficam **somente** no `.env.local` da VPS — nunca commitar.
- Após alterar `.env.local`, reiniciar com `pm2 restart second-brain --update-env`.

---

## Design System — NEX-ALS

O Second Brain segue o padrão visual **NEX-ALS Dark Luxury UI**.

### Paleta de cores

| Token | Valor | Uso |
|---|---|---|
| Background principal | `#050408` | Fundo da página (preto profundo) |
| Background secundário | `#0D0A24` | Superfícies, menus |
| Background card | `rgba(10,8,20,0.96)` | Cards e painéis |
| Cor primária (Gold) | `#D9A441` | CTAs, badges, destaques |
| Gold claro | `#F2C879` | Hover, glow |
| Gold escuro | `#C8922A` | Gradiente início |
| Cor secundária | `#B78DFF` | Acentos roxos |
| Texto principal | `#F8F8FC` | Corpo de texto |
| Texto secundário | `rgba(248,248,252,0.72)` | Labels, subtítulos |
| Bordas | `rgba(217,164,65,0.12–0.18)` | Bordas douradas sutis |

### Estilo visual

- **Dark Luxury UI** — fundo quase preto com glow dourado radial no topo
- **Glassmorphism** — `backdrop-filter: blur(20–28px)` + bordas douradas
- **Glow dourado** — `box-shadow` com `rgba(217,164,65,...)` em elementos de destaque
- **Tab ativa** — gradiente metálico 3-stop `#C8922A → #D9A441 → #F2C879` + glow externo
- **Logo** — `public/logo.png` exibido com glow duplo: `0 0 24px rgba(217,164,65,0.30), 0 0 48px rgba(217,164,65,0.10)`
- **Tagline** — "MEMÓRIA · INTELIGÊNCIA · EVOLUÇÃO" em dourado com `letter-spacing: 0.18em`
- **Max-width** — `1040px` para telas largas

### Regras de implementação

- Todos os estilos são **inline** no `page.tsx` — sem classes Tailwind na UI principal.
- Tailwind é usado apenas para utilitários globais em `globals.css` (reset, scrollbar, animações).
- Gradiente de fundo: `radial-gradient(ellipse 90% 50% at 50% -5%, rgba(217,164,65,0.07) 0%, transparent 65%)` sobre `#050408`.
- Cards: `border: 1px solid rgba(217,164,65,0.12)` + `inset 0 1px 0 rgba(217,164,65,0.06)`.

---

## Histórico de fases (atualizado)

| Fase | O que foi feito |
|---|---|
| 1 — MVP | 4 abas, JSON storage, embeddings OpenAI, síntese DeepSeek, voz, upload |
| 2 — MySQL | Substituiu JSON por MariaDB/MySQL com pool de conexões |
| 3 — UI | Botões de deletar, leitura leve, limpeza de ações |
| 4 — PWA | Service Worker, manifest, suporte offline |
| 5 — Histórico + Auth | Rastreamento de conversas, auth senha única, login/logout |
| 6 — Multi-usuário | JWT, gestão de usuários, roles, fluxo de cadastro e aprovação |
| 7 — Multi-provider IA | DeepSeek + OpenAI, troca manual, roteamento inteligente |
| 8 — Migração VPS | Banco migrado de hosting externo para MySQL 8.0.46 local na VPS |
| 9 — NEX-ALS Design | Logo oficial, Dark Luxury UI, tab bar com glow dourado, paleta NEX-ALS |
| 10 — YouTube Fix | Substituiu `youtube-transcript` npm (bloqueado) por Python `youtube_transcript_api` + proxy Webshare |
| 11 — Fix deploy travado + erros de IA silenciosos | Removeu `src/middleware.ts` duplicado (bloqueava todo build desde 25/06); trocou `toTextStreamResponse()` por `toDataStreamResponse()` em `query/route.ts` para não engolir falhas do provider |
| 12 — YouTube sem Python + deploy da VPS | Transcrição do YouTube reescrita em TypeScript (`src/lib/youtubeTranscript.ts`); removidos os `scripts/vps_*.py` (IP antigo + senha root no código); novo `scripts/deploy.sh` com build em cópia separada e rollback; docs passam a apontar a VPS real `77.42.30.4` |

---

## Incidente Fase 11 — "Perguntar não retorna resposta" (2026-07-16)

### Sintoma relatado

Usuário ensinava conteúdo normalmente (aba Aprender, fragmentos apareciam em Memória), mas a aba Perguntar não retornava nenhuma resposta — nem texto, nem mensagem de erro visível. Console/UI ficavam em silêncio.

### Investigação

1. **Hipótese descartada** — fragmentos órfãos com `user_id NULL` de antes da Fase 6 (multi-usuário). Descartada porque o usuário confirmou ter ensinado o conteúdo **no mesmo dia** do teste, e a aba Memória mostrava os 13 fragmentos corretamente vinculados à conta.
2. **Evidência decisiva** — DevTools → Network mostrou a requisição `POST /api/query` retornando **200 OK com apenas 93 B transferidos** (praticamente vazio). Não era 404 (busca não achou nada) nem 422 (base vazia): a busca semântica funcionava, mas a geração de texto não produzia saída nem erro visível.
3. **Causa raiz #1 — erro do provider engolido silenciosamente.** `query/route.ts` usava `result.toTextStreamResponse()`. Pela doc do SDK `ai@4.3.19`: *"Each text delta is encoded as UTF-8 and sent as a separate chunk. Non-text-delta events are ignored."* — ou seja, se a chamada ao DeepSeek falha **depois** que o header 200 já foi enviado (o que é o comportamento padrão de `streamText`, que não aguarda a geração antes de responder), o evento de erro do stream é descartado e o corpo da resposta fica vazio. Não havia `onError` no `streamText()`, então nem o servidor logava a causa.
4. **Causa raiz #2 — pipeline de deploy quebrado há ~3 semanas.** Ao tentar publicar o fix acima, o build da cópia antiga (hospedagem externa, desativada em 2026-12-14) falhou: `Error: Both middleware file "./src/middleware.ts" and proxy file "./src/proxy.ts" are detected.` O commit `b84bed9` (22/06) renomeou `middleware.ts` → `proxy.ts` para o Next 16, mas o commit `041949f` (25/06, "allow logo.png to bypass auth middleware") recriou `middleware.ts` por engano em vez de editar `proxy.ts`. Resultado: **todo deploy de produção falhou desde 25/06/2026 16:42** — essa cópia ficou congelada nesse build por ~3 semanas, sem receber nenhuma mudança posterior (incluindo o fix de logo, o redesign de login/register, etc.).
5. **Causa raiz #3 (gatilho do incidente específico) — créditos do DeepSeek esgotados.** Confirmado via chamada direta à API (`curl https://api.deepseek.com/chat/completions`) retornando erro antes do usuário recarregar o saldo; após recarregar, a mesma chamada retornou 200 com resposta válida.

### Correções aplicadas

| Commit | O que mudou |
|---|---|
| `576ac16` | `query/route.ts`: adiciona `onError` em `streamText()` (loga no servidor) e troca `toTextStreamResponse()` por `toDataStreamResponse({ getErrorMessage })`. `page.tsx`: remove `streamProtocol: 'text'` do `useChat` (usa o protocolo `data` padrão, compatível com `toDataStreamResponse`). |
| `4d71205` | Remove `src/middleware.ts` duplicado; porta a exceção `/logo.png` (adicionada em `041949f` só em `middleware.ts`) para `src/proxy.ts`. Restaura deploys de produção. |

### Como evitar recorrência

- Ver as duas novas regras em "Regras obrigatórias → Frontend / Next.js" acima (nunca recriar `middleware.ts`; sempre `onError` + `toDataStreamResponse` em rotas de streaming).
- Ao investigar "não retorna resposta" em qualquer rota de streaming, checar **primeiro** o Network tab: status 200 com poucos bytes = erro engolido no stream, não falha de busca/auth.
- Ao investigar "mudanças não aparecem em produção", comparar `cat /srv/second-brain/REVISION` na VPS com `git rev-parse --short HEAD` — a produção é a VPS, e push em `main` **não** a atualiza.

> **Nota (Fase 12):** este incidente foi investigado na cópia antiga (desativada). Os commits `576ac16` e `4d71205` nunca chegaram à VPS de produção — até 2026-12-13 ela ainda rodava `toTextStreamResponse()` e `src/middleware.ts`. Eles só chegam à produção no próximo `scripts/deploy.sh`.

---

## Links para os docs de referência

| Documento | Caminho | Conteúdo |
|---|---|---|
| Aviso Next.js 16 | [AGENTS.md](AGENTS.md) | Breaking changes desta versão — ler antes de escrever código. |
| Regras para agentes | [CLAUDE.md](CLAUDE.md) | Inclui AGENTS.md. |
| Histórico de fases | [DEVELOPMENT.md](DEVELOPMENT.md) | Fases 1-7 concluídas, decisões técnicas e regras de implementação. |
| Spec multi-provider | [docs/SPEC-AI-PROVIDER-FALLBACK.md](docs/SPEC-AI-PROVIDER-FALLBACK.md) | Arquitetura de fallback entre DeepSeek e OpenAI. |
| Tasks multi-provider | [docs/TASKS-AI-PROVIDER-FALLBACK.md](docs/TASKS-AI-PROVIDER-FALLBACK.md) | Fila de tarefas para o sistema de fallback de IA. |
| Docs Next.js local | `node_modules/next/dist/docs/` | Referência oficial desta versão específica do Next.js. |
| Repo GitHub | https://github.com/fasterdrible-lab/SECOND-BRAIN | Código-fonte e histórico de PRs. |
