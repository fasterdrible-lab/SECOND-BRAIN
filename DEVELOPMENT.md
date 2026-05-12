# Second Brain — Manual do Desenvolvedor

## Stack

| Camada | Tecnologia |
|---|---|
| Frontend | Next.js 16 + TypeScript + Tailwind CSS 4 |
| AI Embeddings | OpenAI `text-embedding-3-small` (1536 dim) |
| AI Síntese | Anthropic Claude Sonnet |
| Storage atual | JSON local no OneDrive |
| Storage recomendado | PostgreSQL + pgvector na VPS |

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
# Preencher OPENAI_API_KEY e ANTHROPIC_API_KEY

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
│   │       ├── query/route.ts    # POST — busca semântica + síntese Claude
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
| `ANTHROPIC_API_KEY` | Sim | Sintetizar respostas (`claude-sonnet-4-5`) |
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
