# Second Brain — Guia de Desenvolvimento

## Stack atual

| Camada | Tecnologia |
|---|---|
| Framework | Next.js 16.2.6 (App Router, TypeScript) |
| Embeddings | OpenAI `text-embedding-3-small` (1536 dims) |
| Síntese | DeepSeek `deepseek-v4-flash` via AI SDK 4 |
| Banco de dados | MariaDB 10.11 via `mysql2` pool |
| Auth | Middleware Edge + cookie httpOnly SHA-256 |
| **Produção (VPS)** | `seconbrain.com.br` → VPS `77.42.30.4` (Ubuntu 26.04, PM2, Nginx) — deploy com `bash scripts/deploy.sh` |
| Cópia Vercel (não é produção) | https://second-brain-three-navy.vercel.app — redeploy automático a cada push em `main` |
| PWA | Service Worker manual + Web App Manifest |

> **ATENÇÃO:** não atualizar `ai` para v5+ — a v5 removeu `useChat` de `ai/react`. Fixado em `^4.3.19`.

---

## Instalação local

```bash
git clone https://github.com/fasterdrible-lab/SECOND-BRAIN.git
cd SECOND-BRAIN
npm install
cp .env.example .env.local   # valores de dev; gere o JWT_SECRET
npm run db:up && npm run db:reset && npm run db:seed   # MySQL local em Docker + dados sintéticos
npm run env:check            # confere que nada aponta para produção
npm run dev                  # http://localhost:3000
```

Detalhes (bancos, dados sintéticos, trava de isolamento, backup/restauração): [docs/DEV-ENVIRONMENT.md](docs/DEV-ENVIRONMENT.md).

---

## Variáveis de ambiente

| Variável | Obrigatória | Uso |
|---|---|---|
| `MYSQL_HOST`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE` | Sim | Banco MySQL 8 |
| `MYSQL_PORT` | Não | Porta (padrão 3306; dev local 3317; produção 3307) |
| `JWT_SECRET` | **Sim** | Assina as sessões; mínimo 32 caracteres. Sem ele ninguém consegue entrar (falha fechada) e o `deploy.sh` recusa publicar |
| `OPENAI_API_KEY` | Sim | Embeddings, Whisper e chat OpenAI |
| `DEEPSEEK_API_KEY` | Sim | Chat e geração de tópicos |
| `OPENAI_MODEL`, `DEEPSEEK_MODEL`, `AI_CHAT_PROVIDER` | Não | Modelos e provedor preferido (`AI_CHAT_PROVIDER` hoje é ignorado — bug B5) |
| `WEBSHARE_USER`, `WEBSHARE_PASS` | Em VPS/Vercel | Proxy da transcrição do YouTube |

`AUTH_PASSWORD` e `AUTH_SECRET` aparecem em docs antigos, mas **não são lidos pelo código**. O `.env.local` do projeto é um arquivo comum e ignorado pelo git, separado de `OneDrive\SECON BRAIN\.secrets\.env.local`.

---

## Estrutura de arquivos

```
src/
├── app/
│   ├── page.tsx                     # UI principal — 5 abas
│   ├── login/page.tsx               # Página de login
│   ├── layout.tsx
│   ├── globals.css
│   └── api/
│       ├── ingest/route.ts          # POST — texto → fragmentos + embeddings
│       ├── upload/route.ts          # POST — arquivo (PDF/TXT/MD) → fragmentos
│       ├── query/route.ts           # POST — busca semântica + DeepSeek (streaming)
│       ├── fragments/
│       │   ├── route.ts             # GET (lista leve) / DELETE (limpar tudo)
│       │   └── [id]/route.ts        # DELETE fragmento individual
│       ├── history/
│       │   ├── route.ts             # GET (lista) / DELETE (limpar tudo)
│       │   └── [id]/route.ts        # DELETE conversa individual
│       └── auth/
│           ├── login/route.ts       # POST — verifica senha, seta cookie 30 dias
│           └── logout/route.ts      # POST — limpa cookie de sessão
├── lib/
│   ├── knowledge.ts                 # CRUD de fragmentos no MySQL
│   ├── history.ts                   # CRUD de histórico no MySQL
│   ├── embeddings.ts                # embedText() / embedTexts() via OpenAI
│   └── search.ts                    # cosineSimilarity, rankFragments
├── proxy.ts                          # Auth (Node.js runtime — renomeado de middleware.ts no Next 16)
└── types/
    ├── knowledge.ts                 # Fragment, KnowledgeBase
    └── pdf-parse.d.ts

public/
├── manifest.json                    # PWA
├── sw.js                            # Service Worker
└── icons/

scripts/
├── deploy.sh                        # Deploy para a VPS de produção (build em cópia + rollback)
├── setup-vps.sh                     # Provisionamento de VPS nova (não usar na VPS atual, compartilhada)
├── mysql_setup.py                   # Inicialização do banco (lê MYSQL_* do ambiente)
└── gen-icons.mjs                    # Ícones PWA
```

---

## Banco de dados

### `sb_fragments`
```sql
CREATE TABLE sb_fragments (
  id          VARCHAR(36)  PRIMARY KEY,
  text        LONGTEXT     NOT NULL,
  source      VARCHAR(500),
  source_type VARCHAR(50),
  embedding   LONGTEXT     NOT NULL,  -- JSON array 1536 floats
  created_at  DATETIME     DEFAULT NOW(),
  topics      TEXT                    -- JSON array de strings
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### `sb_conversations` (criada automaticamente por `history.ts`)
```sql
CREATE TABLE sb_conversations (
  id          VARCHAR(36)  PRIMARY KEY,
  question    LONGTEXT     NOT NULL,
  answer      LONGTEXT     NOT NULL,
  created_at  DATETIME     DEFAULT NOW()
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

---

## Autenticação

Fluxo:

1. Proxy (`src/proxy.ts`) roda em Node.js runtime em todas as requisições (Next 16 não suporta Edge em `proxy`)
2. Se `AUTH_PASSWORD` não está definida → acesso aberto
3. Se não tem cookie `sb_session` válido → redireciona para `/login` (páginas) ou retorna 401 (API)
4. Token de sessão = `SHA-256(AUTH_SECRET + ":sb-v1")` como hex
5. Cookie `sb_session` — httpOnly, sameSite strict, validade 30 dias
6. `/api/auth/login` (Node.js runtime) compara senhas com hash SHA-256 byte-a-byte (timing-safe)

---

## Histórico de Q&A

- Cada pergunta respondida em `/api/query` é salva automaticamente via `saveConversation(question, answer)`
- A chamada é assíncrona e não bloqueia o stream: `result.text.then(ans => saveConversation(q, ans)).catch(() => {})`
- Acessível na aba **Histórico** — lista, delete individual, limpar tudo

---

## Deploy VPS

A produção roda na VPS `77.42.30.4`, **compartilhada** com outros apps (AV3D, EasySub, CoachPlay, AutoDirect). A VPS antiga `204.168.180.25` não roda mais o Second Brain.

### Estrutura no servidor
```
/srv/second-brain/              # Código do app (NÃO é um clone git)
/srv/second-brain/.env.local    # Variáveis de produção — o deploy preserva, nunca sobrescreve
/srv/second-brain/REVISION      # Commit publicado (escrito pelo deploy.sh)
/srv/second-brain/ecosystem.config.js  # PM2: next start -p 3001 -H 172.20.0.1
/root/sb-releases/              # Backups das 3 últimas versões
```

### Processo de deploy
```bash
# Na raiz do repo (Git Bash), com SSH por chave para root@77.42.30.4. Publica o HEAD — commit antes.
bash scripts/deploy.sh --dry-run   # build no servidor sem trocar nada
bash scripts/deploy.sh             # publica
```
O script:
1. Envia o HEAD via `git archive` (sem `scripts/` e `docs/`)
2. Copia o app atual para `/srv/second-brain.release` e troca só o código (mantém `.env.local`, `ecosystem.config.js`, `node_modules`)
3. `npm install && npm run build` **na cópia** — se falhar, o app no ar não muda
4. Troca as pastas, reinicia o PM2 e checa HTTP 200; sem 200, volta a versão anterior sozinho

### Nginx (já configurado — não mexer)
`seconbrain.com.br` (Cloudflare) → Nginx do container `easysub-nginx-1`, config em `/opt/easysub/nginx/conf.d/seconbrain.conf` → `http://172.20.0.1:3001`.

### Banco
MySQL 8.0 no container Docker `secondbrain-mysql`, só em `127.0.0.1:3307`.

### PM2
```bash
ssh root@77.42.30.4 "pm2 status second-brain"
ssh root@77.42.30.4 "pm2 logs second-brain --lines 50 --nostream"
ssh root@77.42.30.4 "pm2 restart second-brain --update-env"
ssh root@77.42.30.4 "cat /srv/second-brain/REVISION"
```

---

## Cópia na Vercel (não é a produção)

Push para `main` aciona redeploy automático **só** desta cópia; a produção (VPS) só muda com `scripts/deploy.sh`.

Env vars necessárias no painel Vercel → Settings → Environment Variables:
- `OPENAI_API_KEY`
- `DEEPSEEK_API_KEY`
- `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE`
- `AUTH_PASSWORD`
- `AUTH_SECRET`

---

## Histórico de implementação

### Fase 1 — MVP (inicial)
- Interface com 4 abas: Aprender, Perguntar, Memória, Config
- Armazenamento em `knowledge.json` no OneDrive
- Embeddings OpenAI + busca coseno em memória
- Síntese de respostas via DeepSeek com streaming
- Upload de arquivos (PDF, TXT, MD) com `pdf-parse`
- Reconhecimento de voz (Web Speech API, Chrome)
- Deploy VPS com PM2 + Nginx

### Fase 2 — MySQL
- Substituído `knowledge.json` por MariaDB (`sb_fragments`)
- `src/lib/knowledge.ts` reescrito com pool `mysql2`
- Todas as rotas de API atualizadas para async/await
- Script `vps_upload.py` criado para deploy via SFTP (removido na Fase 12, substituído por `scripts/deploy.sh`)

### Fase 3 — Melhorias de UI
- Botão "Limpar tudo" na aba Aprender (limpa o campo de texto)
- Delete individual de fragmento na aba Memória (`/api/fragments/[id]`)
- Rota `readKnowledgeLight()` — lista fragmentos sem embeddings para a UI

### Fase 4 — PWA
- `public/manifest.json` com ícones e configuração de instalação
- `public/sw.js` — Service Worker com cache de assets
- `next.config.ts` simplificado (removido next-pwa incompatível com Next.js 16)

### Fase 5 — Histórico + Autenticação (atual)
- `src/lib/history.ts` — CRUD de conversas no MySQL com `ensureTable()`
- `src/proxy.ts` — proteção por senha (Node.js runtime)
- `src/app/login/page.tsx` — página de login no tema escuro
- `/api/auth/login` e `/api/auth/logout` — gerenciamento de cookie de sessão
- `/api/history` e `/api/history/[id]` — rotas de histórico
- `page.tsx` — nova aba Histórico, botão de logout no header
- `query/route.ts` — salva Q&A após cada resposta

---

## Próximos passos planejados

- **PostgreSQL + pgvector**: migrar de MariaDB para busca vetorial nativa
  - Substitui busca coseno em memória por `ORDER BY embedding <=> $1`
  - Requer: instalar pgvector no VPS, migrar dados, atualizar `knowledge.ts` e `search.ts`
- **Múltiplos usuários**: cada usuário com sua própria base de fragmentos
- **Importação de URLs**: processar páginas web diretamente


---

## Instalação local

```bash
# 1. Clonar
git clone https://github.com/fasterdrible-lab/SECOND-BRAIN.git
cd SECOND-BRAIN

# 2. Instalar dependências
npm install

# 3. Criar .env.local (NUNCA commitar)
cp .env.example .env.local
# Preencher OPENAI_API_KEY e DEEPSEEK_API_KEY

# 4. Rodar em dev
npm run dev
# Acesse http://localhost:3000
```

---

## Estrutura do projeto

```
C:\second-brain-app\
├── src/
│   ├── app/
│   │   ├── page.tsx              # UI principal (4 abas)
│   │   ├── layout.tsx
│   │   ├── globals.css
│   │   └── api/
│   │       ├── ingest/route.ts   # POST — salva texto como fragmentos
│   │       ├── upload/route.ts   # POST — processa arquivos (.txt .md .pdf)
│   │       ├── query/route.ts    # POST — busca semântica + síntese DeepSeek
│   │       └── fragments/route.ts # GET/DELETE — lista e apaga memória
│   ├── lib/
│   │   ├── embeddings.ts         # OpenAI embed / embedMany
│   │   ├── chunker.ts            # Quebra texto em fragmentos (~1500 chars)
│   │   ├── knowledge.ts          # Leitura/escrita do knowledge.json
│   │   └── search.ts             # Similaridade coseno em memória
│   └── types/
│       ├── knowledge.ts          # Fragment, KnowledgeBase interfaces
│       └── pdf-parse.d.ts        # Type declaration para pdf-parse
├── .env.local       → symlink → OneDrive\.secrets\.env.local
├── .env.example     # Template sem segredos
└── DEVELOPMENT.md   # Este arquivo
```

---

## Arquivos sensíveis (OneDrive)

```
OneDrive\SECON BRAIN\.secrets\
├── .env.local           # Chaves de API
└── data\
    └── knowledge.json   # Base de conhecimento pessoal
```

O `.env.local` no projeto é um **symlink** — o arquivo real fica no OneDrive.
Nunca commitar `.env.local`. O `.gitignore` já o bloqueia.

---

## Variáveis de ambiente

| Variável | Obrigatória | Uso |
|---|---|---|
| `OPENAI_API_KEY` | Sim | Gerar embeddings (`text-embedding-3-small`) |
| `DEEPSEEK_API_KEY` | Sim | Sintetizar respostas (`deepseek-v4-flash`) |
| `KNOWLEDGE_DATA_DIR` | Não | Caminho do `data/` (padrão: OneDrive/.secrets/data) |

---

## Deploy na VPS

### 1. Build de produção

```bash
npm run build
npm start         # ou use PM2
```

### 2. PM2 (recomendado)

```bash
npm install -g pm2
pm2 start npm --name "second-brain" -- start
pm2 save
pm2 startup
```

### 3. Nginx como proxy reverso

```nginx
server {
    listen 80;
    server_name seu-dominio.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

---

## Migração para PostgreSQL + pgvector

### Por que migrar?

| JSON local | PostgreSQL + pgvector |
|---|---|
| Busca O(n) em memória | Busca indexada ivfflat |
| Só na máquina local | Qualquer dispositivo |
| Sem histórico | Histórico persistido |
| Lento com > 5.000 fragmentos | Escala para milhões |

### Tabelas SQL

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE fragments (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  text        TEXT NOT NULL,
  source      TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('text','voice','file','url')),
  embedding   vector(1536),
  topics      TEXT[],
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX ON fragments
  USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);

CREATE TABLE query_history (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question   TEXT NOT NULL,
  answer     TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

### O que muda no código

- `src/lib/knowledge.ts` → substitui por cliente `pg` ou `@supabase/supabase-js`
- `src/lib/search.ts` → substitui por query SQL:

```sql
SELECT *, 1 - (embedding <=> $1) AS similarity
FROM fragments
ORDER BY embedding <=> $1
LIMIT 6;
```

---

## Rodar dev

```bash
cd C:\second-brain-app
npm run dev
# http://localhost:3000 (ou 3001 se 3000 ocupado)
```
