# Second Brain 🧠

> Uma mente artificial pessoal que aprende o que você ensina e lembra tudo quando você perguntar.

**Você ensina. Ela fragmenta. Você pergunta. Ela lembra.**

---

## Stack

| Camada | Tecnologia |
|---|---|
| Framework | Next.js 16.2.6 (App Router, TypeScript) |
| Embeddings | OpenAI `text-embedding-3-small` (1536 dims) |
| Síntese | DeepSeek `deepseek-v4-flash` via AI SDK 4 |
| Banco de dados | MariaDB 10.11 (mysql2 pool) |
| **Produção** | `seconbrain.com.br` — VPS `77.42.30.4` (PM2 / Nginx) |
| PWA | Service Worker manual + Web App Manifest |

---

## Instalação local

```bash
git clone https://github.com/fasterdrible-lab/SECOND-BRAIN.git
cd SECOND-BRAIN
npm install
cp .env.example .env.local
```

Edite `.env.local` com suas chaves e credenciais (veja seção Variáveis de Ambiente abaixo).

```bash
npm run dev   # http://localhost:3000
```

---

## Variáveis de ambiente

```env
# Embeddings semânticos (OpenAI)
OPENAI_API_KEY=sk-...

# Síntese de respostas (DeepSeek)
DEEPSEEK_API_KEY=sk-...

# MySQL / MariaDB — armazenamento de fragmentos e histórico
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_USER=sb_user
MYSQL_PASSWORD=
MYSQL_DATABASE=second_brain

# Proxy Webshare para transcrição do YouTube (obrigatório na VPS)
WEBSHARE_USER=
WEBSHARE_PASS=

# Autenticação — se não definido, acesso aberto
AUTH_PASSWORD=sua-senha-aqui
AUTH_SECRET=uma-string-longa-e-aleatoria-min-32-chars
```

O `.env.local` fica em `OneDrive\SECON BRAIN\.secrets\.env.local` (fora do git, sincronizado pelo OneDrive).

---

## Estrutura do projeto

```
src/
├── app/
│   ├── page.tsx                     # UI principal (5 abas)
│   ├── login/page.tsx               # Página de login
│   ├── api/
│   │   ├── ingest/route.ts          # POST — processa texto/arquivo → fragmentos
│   │   ├── query/route.ts           # POST — busca semântica + DeepSeek (streaming)
│   │   ├── upload/route.ts          # POST — upload de PDF/TXT/MD
│   │   ├── fragments/route.ts       # GET (lista) / DELETE (limpar tudo)
│   │   ├── fragments/[id]/route.ts  # DELETE fragmento individual
│   │   ├── history/route.ts         # GET (lista) / DELETE (limpar tudo)
│   │   ├── history/[id]/route.ts    # DELETE conversa individual
│   │   ├── auth/login/route.ts      # POST — verifica senha, seta cookie
│   │   └── auth/logout/route.ts     # POST — limpa cookie de sessão
│   └── globals.css
├── lib/
│   ├── knowledge.ts                 # CRUD de fragmentos no MySQL
│   ├── history.ts                   # CRUD de histórico no MySQL
│   ├── embeddings.ts                # embedText() / embedTexts() via OpenAI
│   └── search.ts                    # cosineSimilarity, rankFragments
├── proxy.ts                          # Auth proxy (Node.js runtime — renomeado de middleware.ts no Next 16)
└── types/knowledge.ts               # Interfaces Fragment, KnowledgeBase

public/
├── manifest.json                    # PWA manifest
├── sw.js                            # Service Worker (cache offline)
└── icons/                           # Ícones PWA (192x192, 512x512)

scripts/
├── deploy.sh                        # Deploy para a VPS de produção
├── setup-vps.sh                     # Provisionamento de VPS nova
├── mysql_setup.py                   # Inicialização do banco
└── gen-icons.mjs                    # Ícones PWA
```

---

## Banco de dados

Tabelas no MySQL `second_brain` (container `secondbrain-mysql` na VPS):

### `sb_fragments` — base de conhecimento
```sql
CREATE TABLE sb_fragments (
  id          VARCHAR(36)  PRIMARY KEY,
  text        LONGTEXT     NOT NULL,
  source      VARCHAR(500),
  source_type VARCHAR(50),
  embedding   LONGTEXT     NOT NULL,  -- JSON array 1536 floats
  created_at  DATETIME     DEFAULT NOW(),
  topics      TEXT                    -- JSON array de strings
) CHARACTER SET utf8mb4;
```

### `sb_conversations` — histórico de Q&A
```sql
CREATE TABLE sb_conversations (
  id          VARCHAR(36)  PRIMARY KEY,
  question    LONGTEXT     NOT NULL,
  answer      LONGTEXT     NOT NULL,
  created_at  DATETIME     DEFAULT NOW()
) CHARACTER SET utf8mb4;
```

A tabela `sb_conversations` é criada automaticamente em `history.ts` na primeira chamada (`ensureTable()`).

---

## Autenticação

Proteção por senha única via cookie httpOnly:

- **Proxy** (`src/proxy.ts`) — Node.js runtime (Next 16 não suporta Edge em `proxy`), verifica cookie `sb_session` em todas as rotas exceto `/login` e `/api/auth/`
- **Token** = SHA-256(`AUTH_SECRET:sb-v1`) como hex — determinístico, sem estado no banco
- **Login** (`/api/auth/login`) — compara senhas com hash SHA-256, validade 30 dias
- **Logout** (`/api/auth/logout`) — limpa o cookie
- Se `AUTH_PASSWORD` não estiver definida, o acesso é aberto (sem login)

---

## Abas da interface

| Aba | Função |
|---|---|
| 📚 Aprender | Ensinar por texto, voz ou arquivo (PDF/TXT/MD) |
| 🔍 Perguntar | Busca semântica + resposta DeepSeek em streaming |
| 🕓 Histórico | Lista de perguntas e respostas anteriores, com delete individual e limpeza total |
| 🧩 Memória | Lista todos os fragmentos armazenados, com delete individual e limpeza total |
| ⚙️ Config | Manual do usuário e informações da infraestrutura |

---

## API de IA (`apps/api`)

Serviço separado, em Node.js sem dependências, publicado em `https://api.seconbrain.com.br`. Encaminha chamadas de IA para a DeepSeek e, se falhar, para a Groq, a OpenAI e a Anthropic. Não faz parte do build do site.

- Testes: `npm run test:api`
- Rodar localmente: `npm --prefix apps/api run start:local` (lê `.secrets/.env.local` na raiz do repo)
- Deploy: `DEPLOY_HOST=root@77.42.30.4 bash scripts/deploy-api.sh --dry-run` e depois sem `--dry-run`
- Documentação: [docs/api/](docs/api/) (comece por `CURRENT_STATE.md` e `TASKS.md`)

---

## Deploy

### Produção — VPS `77.42.30.4`
```bash
# Na raiz do repo (Git Bash), com SSH por chave. Publica o HEAD — commit antes.
bash scripts/deploy.sh --dry-run   # build no servidor, sem trocar nada
bash scripts/deploy.sh             # publica
```
O script monta uma cópia do app em `/srv/second-brain.release`, troca o código pelo HEAD (mantendo `.env.local` e `node_modules`), faz `npm install && npm run build` na cópia, troca as pastas, reinicia o PM2 e volta a versão anterior sozinho se o app não responder. Detalhes em [DEVELOPMENT.md](DEVELOPMENT.md#deploy-vps).

---

## Perguntas frequentes

**A voz funciona em qualquer navegador?**  
Não — use o Google Chrome. Usa a Web Speech API, disponível apenas no Chrome.

**O que é um fragmento?**  
Pedaço de ≈300–400 palavras gerado ao ensinar. Textos longos são quebrados automaticamente para buscas mais precisas.

**Meus dados saem do meu controle?**  
Texto vai para OpenAI (embeddings) e DeepSeek (respostas). Fragmentos e histórico ficam no MySQL do seu próprio servidor.

**Posso desativar a autenticação?**  
Sim — basta não definir `AUTH_PASSWORD` no `.env.local`.
