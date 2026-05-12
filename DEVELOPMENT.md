# Second Brain App — Manual de Desenvolvimento

> Guia completo para continuar o desenvolvimento da aplicação.  
> Stack: **Next.js 16 · TypeScript · Tailwind CSS · Vercel AI SDK v4 · Obsidian Vault**

---

## 1. Estrutura do Projeto

```
second-brain-app/
├── src/
│   ├── app/
│   │   ├── page.tsx                 # Interface de chat (UI principal)
│   │   ├── layout.tsx               # Layout raiz
│   │   ├── globals.css              # Estilos globais (Tailwind)
│   │   └── api/
│   │       ├── chat/route.ts        # POST /api/chat — streaming multi-LLM
│   │       └── vault/route.ts       # GET  /api/vault — lista arquivos do vault
│   └── lib/
│       ├── providers.ts             # Definição de providers e modelos disponíveis
│       └── vault.ts                 # Leitura e busca de notas do Obsidian
├── .env.local                       # Chaves de API (não commitar)
├── DEVELOPMENT.md                   # Este arquivo
├── next.config.ts
├── tsconfig.json
└── package.json
```

---

## 2. Configuração Inicial

### 2.1 Pré-requisitos
- Node.js v18+ (instalado: v24.15.0)
- Vault Obsidian em `C:\Users\phpos\Documents\Second-Brain`

### 2.2 Instalar dependências
```powershell
cd "C:\Users\phpos\Documents\second-brain-app"
npm install
```

### 2.3 Configurar variáveis de ambiente
Edite `.env.local` e preencha as chaves que for usar:

```env
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...
GOOGLE_GENERATIVE_AI_API_KEY=AIza...

VAULT_PATH=C:\Users\phpos\Documents\Second-Brain
```

> Só é necessário preencher as chaves dos providers que você quiser usar.  
> Deixar vazia faz o provider retornar erro `401` ao ser selecionado — comportamento esperado.

### 2.4 Rodar em desenvolvimento
```powershell
npm --prefix "C:\Users\phpos\Documents\second-brain-app" run dev
```
Acesse: **http://localhost:3000** (ou 3001 se a porta estiver ocupada)

---

## 3. Como Funciona

### Fluxo de uma mensagem
```
Usuário digita → page.tsx (useChat hook)
  → POST /api/chat
    → lê vault se "useVault=true" (vault.ts)
    → monta system prompt com contexto
    → chama streamText() com o modelo selecionado
    → retorna stream de tokens
  → useChat recebe stream e atualiza UI em tempo real
```

### Busca no vault (`src/lib/vault.ts`)
- Percorre todos os `.md` do vault recursivamente
- Filtra notas cujo conteúdo contém palavras da query (>3 chars)
- Retorna até 6 notas mais relevantes, limitado a 8.000 chars
- O contexto é injetado no `system prompt` antes de chamar a IA

---

## 4. Dependências Principais

| Pacote | Versão | Uso |
|---|---|---|
| `next` | 16.2.6 | Framework full-stack |
| `ai` | ^4.3.19 | Vercel AI SDK — `useChat`, `streamText` |
| `@ai-sdk/anthropic` | ^1.2.12 | Provider Claude |
| `@ai-sdk/openai` | ^1.3.24 | Provider GPT |
| `@ai-sdk/google` | ^1.2.22 | Provider Gemini |
| `gray-matter` | ^4.0.3 | Parsear frontmatter YAML das notas |
| `react-markdown` | ^10.1.0 | Renderizar markdown nas respostas |
| `remark-gfm` | ^4.0.1 | Extensão GFM para tabelas, checklists |
| `@modelcontextprotocol/sdk` | ^1.29.0 | Instalado para uso futuro com MCP |

> **Atenção**: a `ai` está fixada em v4. Não atualize para v5/v6 — a API `ai/react` foi removida nessas versões.

---

## 5. Adicionando Novos Modelos

Edite `src/lib/providers.ts`:

```ts
{
  id: "anthropic",
  name: "Claude (Anthropic)",
  models: [
    { id: "claude-opus-4-5", name: "Claude Opus 4.5" },
    // adicione aqui novos model IDs conforme lançados
  ],
},
```

IDs de modelos válidos:
- **Anthropic**: `claude-3-5-haiku-20241022`, `claude-sonnet-4-5`, `claude-opus-4-5`
- **OpenAI**: `gpt-4o`, `gpt-4o-mini`, `o1`, `o3-mini`
- **Google**: `gemini-2.0-flash`, `gemini-1.5-pro`, `gemini-2.5-pro`

---

## 6. Adicionando um Novo Provider

### Passo 1 — Instalar o SDK
```powershell
npm install @ai-sdk/mistral   # exemplo com Mistral
```

### Passo 2 — Registrar em `providers.ts`
```ts
{
  id: "mistral",
  name: "Mistral AI",
  models: [
    { id: "mistral-large-latest", name: "Mistral Large" },
  ],
},
```

### Passo 3 — Adicionar o case em `api/chat/route.ts`
```ts
import { createMistral } from "@ai-sdk/mistral";

// dentro de getModel():
case "mistral":
  return createMistral({ apiKey: process.env.MISTRAL_API_KEY })(modelId);
```

### Passo 4 — Adicionar a chave em `.env.local`
```env
MISTRAL_API_KEY=...
```

---

## 7. Melhorias Sugeridas (Próximas Features)

### 7.1 Histórico de conversas (localStorage)
Persistir sessões de chat no browser entre reloads:
```ts
// em page.tsx, após useChat()
useEffect(() => {
  localStorage.setItem("chat-history", JSON.stringify(messages));
}, [messages]);
```

### 7.2 Seletor de nota específica do vault
Em vez de busca automática, permitir ao usuário escolher um arquivo:
- `GET /api/vault` já retorna a lista completa
- Adicionar um `<select>` de notas em `page.tsx`
- Passar o `filePath` selecionado para a rota de chat

### 7.3 Busca semântica com embeddings
Substituir a busca por keywords de `vault.ts` por embeddings reais:
```ts
// usando @ai-sdk/openai embeddings
import { embed } from "ai";
import { openai } from "@ai-sdk/openai";

const { embedding } = await embed({
  model: openai.embedding("text-embedding-3-small"),
  value: query,
});
```

### 7.4 Salvar respostas de volta no vault
Endpoint `POST /api/vault/save` que cria uma nota `.md` no Obsidian com a resposta da IA.

### 7.5 Autenticação básica
Adicionar um middleware `src/middleware.ts` com verificação de senha via `Authorization` header ou cookie, para expor o app na rede local com segurança.

### 7.6 Modo "Agent" com ferramentas MCP
O SDK `@modelcontextprotocol/sdk` já está instalado.  
Criar um MCP client que conecta ao servidor filesystem do vault e permite que a IA crie/edite notas.

---

## 8. Troubleshooting

### `Module not found: ai/react`
A versão instalada da `ai` foi atualizada para v5+.  
Solução: `npm install ai@^4`

### `401 Unauthorized` ao enviar mensagem
A chave de API do provider selecionado não foi preenchida em `.env.local`.

### `ENOENT: no such file or directory` no vault
O `VAULT_PATH` em `.env.local` está errado ou o vault foi movido.  
Verifique: `Test-Path "C:\Users\phpos\Documents\Second-Brain"`

### `Port 3000 is in use`
Outro processo está usando a porta. Next.js usa automaticamente 3001. Ou encerre o processo:  
```powershell
Get-Process -Id (Get-NetTCPConnection -LocalPort 3000).OwningProcess | Stop-Process
```

### `npm run dev` falha com `ENOENT package.json`
O terminal não está no diretório correto. Use:  
```powershell
npm --prefix "C:\Users\phpos\Documents\second-brain-app" run dev
```

---

## 9. Scripts Disponíveis

```powershell
# Desenvolvimento (hot reload)
npm --prefix "C:\Users\phpos\Documents\second-brain-app" run dev

# Build de produção
npm --prefix "C:\Users\phpos\Documents\second-brain-app" run build

# Rodar build de produção
npm --prefix "C:\Users\phpos\Documents\second-brain-app" run start

# Verificar erros de tipo
npm --prefix "C:\Users\phpos\Documents\second-brain-app" run lint
```

---

## 10. Arquitetura das APIs

### `POST /api/chat`
```ts
// Request body
{
  messages: Message[],   // histórico do useChat
  provider: string,      // "anthropic" | "openai" | "google"
  modelId: string,       // ex: "claude-sonnet-4-5"
  useVault: boolean,     // injetar contexto do vault?
  vaultQuery: string,    // texto para busca no vault
}

// Response: text/event-stream (streaming)
```

### `GET /api/vault`
```ts
// Response
{
  files: [
    { name: string, path: string }
  ]
}
```

---

## 11. Integrações Externas

### Claude Desktop (MCP)
Config em: `C:\Users\phpos\AppData\Roaming\Claude\claude_desktop_config.json`  
MCP server: `@modelcontextprotocol/server-filesystem` apontando para o vault.  
Permite que o Claude Desktop leia/escreva notas diretamente via conversa.

### Obsidian Vault
Caminho: `C:\Users\phpos\Documents\Second-Brain`  
Plugins ativos: Dataview, Templater, QuickAdd, Git, Excalidraw, Kanban  
Templates em: `07-TEMPLATES/`  
Dashboard em: `09-DASHBOARDS/HOME.md`
