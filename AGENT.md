# AGENT.md — Second Brain

## O que o projeto faz e domínio de produção

**Second Brain** (`segunda-mente-ia`) é um sistema pessoal de gestão do conhecimento com IA. O usuário ensina via texto, voz, arquivo, URL ou YouTube; o sistema fragmenta, gera embeddings e responde perguntas com síntese em streaming citando as fontes.

| Ambiente | URL |
|---|---|
| VPS Ubuntu 24.04 | http://204.168.180.25:3001 (PM2 porta 3001) |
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
| YouTube | youtube_transcript_api (Python) + Webshare proxy | `>=1.0.0` |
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
├── docs/
│   ├── SPEC-AI-PROVIDER-FALLBACK.md    # Arquitetura multi-provider
│   └── TASKS-AI-PROVIDER-FALLBACK.md  # Tasks do fallback de IA
├── scripts/
│   ├── vps_upload.py      # Deploy principal via SFTP + SSH
│   ├── vps_deploy.py      # ⚠️ Variante com credenciais hardcoded
│   ├── vps_deploy2.py     # ⚠️ Idem
│   ├── vps_deploy3.py     # ⚠️ Idem
│   ├── setup-vps.sh       # Provisionamento inicial do VPS
│   ├── vps_check.py       # Health check
│   ├── vps_status.py      # Status PM2
│   ├── vps_restart.py     # Restart PM2
│   ├── vps_fix_port.py    # Fix de bind de porta
│   ├── mysql_setup.py     # Inicialização do banco
│   ├── deploy.sh          # Build local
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
        ├── knowledge.ts    # Fragment, KnowledgeBase
        └── pdf-parse.d.ts  # Type stub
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
2. Cria JWT HS256 assinado com `JWT_SECRET`, expira em 30 dias.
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

- Não há Dockerfile no projeto; deploy é via PM2 + Nginx no VPS ou Vercel.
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

- JWT assina com `JWT_SECRET` (mínimo 32 chars). Nunca usar o default `'second-brain-insecure-default'` em produção.
- Senhas armazenadas como `salt:hash` com PBKDF2 100k iterações; nunca em texto puro.
- Nunca commitar `.env.local` ou qualquer arquivo com chave de API.
- Usar `vps_upload.py` para deploy; **nunca** os scripts `vps_deploy*.py` com credenciais hardcoded.

### Código

- `readKnowledgeLight()` — não expor embeddings à UI (array de 1536 floats é grande demais).
- Chunking: 1500 chars por chunk, overlap de 200 chars, mínimo de 50 chars.
- Tópicos gerados via DeepSeek no primeiro chunk; erro retorna array vazio (não quebrar ingestão).
- Busca usa dois estágios: semântica (cosine ≥ 0.3) + lexical; top 6 fragmentos enviados ao LLM.

---

## Arquivos de risco

| Arquivo | Nível | Motivo |
|---|---|---|
| `scripts/vps_deploy.py` | Crítico | Contém API keys OpenAI/DeepSeek e senha root VPS hardcoded. Nunca executar nem commitar. |
| `scripts/vps_deploy2.py` | Crítico | Idem. |
| `scripts/vps_deploy3.py` | Crítico | Idem. |
| `scripts/vps_upload.py` | Alto | Contém senha root VPS (`PWD = '...'`). Migrar para SSH key. |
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

### Deploy VPS (via script seguro)

```bash
# A partir da raiz do projeto
python scripts/vps_upload.py
# Requer .secrets/.env.local com as variáveis de ambiente
```

### Verificação do VPS

```bash
python scripts/vps_status.py    # Status PM2
python scripts/vps_check.py     # Health check HTTP
python scripts/vps_restart.py   # Restart PM2
```

### Banco de dados

```bash
python scripts/mysql_setup.py   # Inicializar tabelas (idempotente)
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

## Infraestrutura VPS (204.168.180.25)

**Servidor:** Hetzner · Ubuntu 24.04.4 LTS · 4 GB RAM · 75 GB disco  
**Runtime:** Node.js v20.20.2 · PM2 (process manager)  
**Banco:** MySQL 8.0.46 local (instalado na própria VPS — **não** hosting externo)

### Banco de dados — configuração atual

| Parâmetro | Valor |
|---|---|
| Host | `localhost` |
| Porta | `3306` |
| Database | `second_brain` |
| Usuário app | `sb_user` |
| Plugin auth | `mysql_native_password` (compatível com Node.js mysql2) |
| Tabelas | 60 tabelas migradas de `177.104.186.227` em 2026-06-24 |

> **Atenção senha no .env:** A senha contém `#` — deve ficar entre aspas no `.env.local`:  
> `MYSQL_PASSWORD="B7f3j1b7@#"` — sem aspas o `#` é interpretado como comentário.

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
MYSQL_HOST=localhost
MYSQL_PORT=3306
MYSQL_USER=sb_user
MYSQL_PASSWORD="B7f3j1b7@#"
MYSQL_DATABASE=second_brain
WEBSHARE_USER=<usuario_webshare>
WEBSHARE_PASS=<senha_webshare>
```

---

## Transcrição YouTube — Python + Webshare Proxy

O pacote npm `youtube-transcript` era bloqueado pelo YouTube ao rodar no IP da VPS.  
A solução usa **Python `youtube_transcript_api`** com proxy rotativo da **Webshare**, idêntica à abordagem do projeto EasySub.

### Como funciona

A route handler `src/app/api/ingest/youtube/route.ts` embute um script Python inline e o executa via `execFileAsync("python3", ["-c", PYTHON_SCRIPT, videoId, user, pass])`:

```python
from youtube_transcript_api import YouTubeTranscriptApi
from youtube_transcript_api.proxies import WebshareProxyConfig

ytt = YouTubeTranscriptApi(
    proxy_config=WebshareProxyConfig(proxy_username=username, proxy_password=password)
)
data = ytt.fetch(video_id, languages=["pt", "pt-BR", "pt-PT", "en"])
```

O resultado é JSON `[{text, start, duration}]`; o Node.js parseia e continua o fluxo normal de chunking → embeddings → saveFragments.

### Pré-requisitos no VPS

```bash
pip3 install youtube-transcript-api --break-system-packages
```

> Ubuntu 24.04 impõe PEP 668 — o flag `--break-system-packages` é obrigatório para instalar pacotes globalmente. Alternativa segura: usar um venv em `/srv/venv` e apontar `python3` para ele.

### Variáveis de ambiente necessárias

| Variável | Descrição |
|---|---|
| `WEBSHARE_USER` | Username do proxy Webshare (proxy settings → General) |
| `WEBSHARE_PASS` | Password do proxy Webshare |

### Erros tratados

| Exceção Python | Resposta HTTP | Mensagem |
|---|---|---|
| `NoTranscriptFound` | 422 | Sem legendas em português; lista idiomas disponíveis se existir |
| `TranscriptsDisabled` | 422 | Vídeo sem legendas automáticas |
| `IpBlocked` / `RequestBlocked` / `PoTokenRequired` | 422 | Bloqueio do YouTube |
| `VideoUnavailable` / `CouldNotRetrieveTranscript` | 422 | Vídeo indisponível |
| Sem `WEBSHARE_USER`/`WEBSHARE_PASS` | 503 | Transcrição não configurada |

### Notas de manutenção

- Atualizar `youtube-transcript-api` periodicamente: `pip3 install -U youtube-transcript-api --break-system-packages`
- Credenciais Webshare ficam **somente** no `.env.local` do VPS — nunca commitar.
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

---

## Incidente Fase 11 — "Perguntar não retorna resposta" (2026-07-16)

### Sintoma relatado

Usuário ensinava conteúdo normalmente (aba Aprender, fragmentos apareciam em Memória), mas a aba Perguntar não retornava nenhuma resposta — nem texto, nem mensagem de erro visível. Console/UI ficavam em silêncio.

### Investigação

1. **Hipótese descartada** — fragmentos órfãos com `user_id NULL` de antes da Fase 6 (multi-usuário). Descartada porque o usuário confirmou ter ensinado o conteúdo **no mesmo dia** do teste, e a aba Memória mostrava os 13 fragmentos corretamente vinculados à conta.
2. **Evidência decisiva** — DevTools → Network mostrou a requisição `POST /api/query` retornando **200 OK com apenas 93 B transferidos** (praticamente vazio). Não era 404 (busca não achou nada) nem 422 (base vazia): a busca semântica funcionava, mas a geração de texto não produzia saída nem erro visível.
3. **Causa raiz #1 — erro do provider engolido silenciosamente.** `query/route.ts` usava `result.toTextStreamResponse()`. Pela doc do SDK `ai@4.3.19`: *"Each text delta is encoded as UTF-8 and sent as a separate chunk. Non-text-delta events are ignored."* — ou seja, se a chamada ao DeepSeek falha **depois** que o header 200 já foi enviado (o que é o comportamento padrão de `streamText`, que não aguarda a geração antes de responder), o evento de erro do stream é descartado e o corpo da resposta fica vazio. Não havia `onError` no `streamText()`, então nem o servidor logava a causa.
4. **Causa raiz #2 — pipeline de deploy quebrado há ~3 semanas.** Ao tentar publicar o fix acima, o build do Vercel falhou: `Error: Both middleware file "./src/middleware.ts" and proxy file "./src/proxy.ts" are detected.` O commit `b84bed9` (22/06) renomeou `middleware.ts` → `proxy.ts` para o Next 16, mas o commit `041949f` (25/06, "allow logo.png to bypass auth middleware") recriou `middleware.ts` por engano em vez de editar `proxy.ts`. Resultado: **todo deploy de produção falhou desde 25/06/2026 16:42** — o site em `second-brain-three-navy.vercel.app` ficou congelado nesse build por ~3 semanas, sem receber nenhuma mudança posterior (incluindo o fix de logo, o redesign de login/register, etc.).
5. **Causa raiz #3 (gatilho do incidente específico) — créditos do DeepSeek esgotados.** Confirmado via chamada direta à API (`curl https://api.deepseek.com/chat/completions`) retornando erro antes do usuário recarregar o saldo; após recarregar, a mesma chamada retornou 200 com resposta válida.

### Correções aplicadas

| Commit | O que mudou |
|---|---|
| `576ac16` | `query/route.ts`: adiciona `onError` em `streamText()` (loga no servidor) e troca `toTextStreamResponse()` por `toDataStreamResponse({ getErrorMessage })`. `page.tsx`: remove `streamProtocol: 'text'` do `useChat` (usa o protocolo `data` padrão, compatível com `toDataStreamResponse`). |
| `4d71205` | Remove `src/middleware.ts` duplicado; porta a exceção `/logo.png` (adicionada em `041949f` só em `middleware.ts`) para `src/proxy.ts`. Restaura deploys de produção. |

### Como evitar recorrência

- Ver as duas novas regras em "Regras obrigatórias → Frontend / Next.js" acima (nunca recriar `middleware.ts`; sempre `onError` + `toDataStreamResponse` em rotas de streaming).
- Ao investigar "não retorna resposta" em qualquer rota de streaming, checar **primeiro** o Network tab: status 200 com poucos bytes = erro engolido no stream, não falha de busca/auth.
- Ao investigar "mudanças não aparecem em produção", checar `vercel ls <project>` para confirmar se o último deploy está `Ready` — um build quebrado silenciosamente mantém o site no ar com código antigo, sem avisar ninguém.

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
