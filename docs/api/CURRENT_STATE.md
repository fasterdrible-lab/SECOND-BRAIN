# CURRENT STATE — Second Brain AI API

**Data:** 2026-12-16
**Versão:** 0.10.0
**Branch:** main

---

## O que este projeto faz

Vault Obsidian pessoal (Second Brain) com uma API backend que roteia chamadas de IA entre múltiplos provedores (DeepSeek, Groq, OpenAI, Anthropic) com fallback automático e circuit breaker.

Nenhum cliente (Obsidian, MCP, scripts) acessa chaves diretamente — tudo passa pela API.

---

## Stack

| Camada | Tecnologia |
|--------|-----------|
| Vault | Obsidian (Markdown) |
| Backend | Node.js >= 20, zero dependências npm |
| HTTP | `node:http` nativo |
| Testes | `node:test` nativo |
| Providers | DeepSeek, Groq, OpenAI, Anthropic via `fetch` nativo |
| Segredos | `.secrets/.env.local` (fora do git) |
| Banco | Não implementado (MySQL mencionado no config, fora de escopo atual) |

---

## Estrutura principal

```
SECON BRAIN/
├── apps/
│   └── api/
│       ├── package.json          — scripts: start, start:local, test
│       ├── src/
│       │   ├── index.js          — entry point
│       │   ├── server.js         — HTTP server, rotas, auth, rate limit, streaming
│       │   ├── providerRouter.js — fallback logic, retry chain, stream
│       │   ├── providerCircuitBreaker.js — estado por provedor, cooldown
│       │   ├── logger.js         — NDJSON file logger (fire-and-forget)
│       │   ├── rateLimiter.js    — fixed window rate limit em memória
│       │   ├── sseParser.js      — parser de linhas data: de ReadableStream
│       │   ├── config.js         — env vars, defaults
│       │   ├── http.js           — isRetryableError
│       │   └── providers/
│       │       ├── anthropicProvider.js  — chat + streamChat
│       │       └── openaiProvider.js     — chat + streamChat
│       ├── logs/                 — gerado em runtime, no git
│       │   └── attempts.ndjson
│       └── test/
│           ├── providerRouter.test.js
│           ├── server.test.js
│           ├── logger.test.js
│           ├── rateLimiter.test.js
│           └── sseParser.test.js
├── docs/
│   ├── SPEC-AI-PROVIDER-FALLBACK.md
│   ├── TASKS-AI-PROVIDER-FALLBACK.md
│   ├── CURRENT_STATE.md          — este arquivo
│   ├── TASKS.md
│   ├── ARCHITECTURE.md
│   └── DEPLOY.md                 — setup do servidor, deploy, rollback
├── scripts/
│   └── deploy-api.sh             — deploy SSH + PM2
├── 00-INBOX/ … 09-DASHBOARDS/    — vault Obsidian
└── START-HERE.md
```

---

## Endpoints implementados

| Método | Rota | Auth | Descrição |
|--------|------|------|-----------|
| GET | `/health` | não | Status do serviço e provedores configurados |
| GET | `/api/ai/providers` | sim | Estado operacional (circuit breaker) dos provedores |
| POST | `/api/ai/chat` | sim | Envia mensagens, recebe resposta normalizada com fallback |
| POST | `/api/ai/chat/stream` | sim | Streaming SSE com fallback antes do primeiro chunk |
| GET | `/api/ai/logs/stats` | sim | Agrega logs de tentativas por provider/model; `?window=1h\|24h\|7d\|30d\|all` |

Auth: header `x-api-password` com valor de `AUTH_PASSWORD`.

---

## Funcionalidades implementadas

- [x] Issue 1 — Backend mínimo de fallback entre providers (OpenAI → Anthropic)
- [x] Issue 2 — Circuit breaker por provider: cooldown após N falhas, penalidade por resposta lenta
- [x] Issue 3 — Logging de tentativas em NDJSON (provider, status, latência, tokens, requestId)
- [x] Issue 4 — Rate limit por cliente: fixed window em memória, 429 + Retry-After + X-RateLimit-*
- [x] Issue 5 — Streaming SSE: `/api/ai/chat/stream`, fallback antes do primeiro chunk
- [x] Issue 6 — Dashboard de custos: `GET /api/ai/logs/stats?window=`, agrega NDJSON por provider/model/janela
- [x] Issue 7 — Autenticação multiusuário: `AUTH_CLIENTS=id:senha,...`, rate limit e logs por identidade de cliente
- [x] Issue 8 — Artefatos de deploy: `scripts/deploy-api.sh` (SSH + PM2, rollback), `ecosystem.config.cjs`, `env.example`, `docs/api/DEPLOY.md`; `HOST` e encerramento gracioso
- [x] Ordem de providers configurável via `AI_PROVIDER_ORDER`
- [x] Override de ordem por request (`body.providerOrder`)
- [x] Auth por senha (`x-api-password`)
- [x] Payload máximo 1MB
- [x] Timeout configurável por provider
- [x] Testes unitários (node:test) para router, server, logger e rate limiter

---

## Funcionalidades pendentes

- [x] Deploy (2026-12-14): VPS 77.42.30.4, `/srv/second-brain-api`, PM2 `second-brain-api`, em `172.20.0.1:3333`
- [x] Acesso externo: `https://api.seconbrain.com.br` (Cloudflare + nginx + Let's Encrypt)
- [x] Senha de produção longa e aleatória (2026-12-16); cópia local em `.secrets/api-producao.env`
- [ ] Frontend / dashboard de visualização (fora de escopo da API atual)

---

## Riscos encontrados

| Risco | Detalhe |
|-------|---------|
| Erro de chave ou saldo não aciona o fallback | Só timeout, 408, 409, 429 e 5xx passam para o próximo provider (`isRetryableError`). Se a DeepSeek responder 401 (chave) ou 402 (saldo), o pedido falha sem tentar a Groq |
| Chaves da OpenAI e da Anthropic inválidas | Respondem 401 em produção (verificado em 2026-12-16); só DeepSeek e Groq atendem. O `/health` mostra `configured: true` porque só checa se a chave existe |
| Chaves da DeepSeek e da Groq duplicadas | Copiadas do painel admin do site: ao trocar lá, troque também no `shared/.env` da API |
| Estado em memória | Circuit breaker perde estado ao reiniciar — sem persistência |
| Sem rate limit | Qualquer cliente com a senha pode saturar os providers |
| Sem logging persistente | Não há rastreabilidade de custo ou erros após restart |
| `client_secret_*.json` no root | Arquivo de credencial Google visível — verificar se está no `.gitignore` |

---

## Variáveis de ambiente esperadas

```
PORT=3333
HOST=127.0.0.1               # opcional; vazio = todas as interfaces
AUTH_PASSWORD=...            # cliente único (retrocompatível)
AUTH_CLIENTS=obs:senha1,mcp:senha2  # multiusuário — substitui AUTH_PASSWORD
AI_PROVIDER_ORDER=deepseek,groq,openai,anthropic
AI_PROVIDER_TIMEOUT_MS=30000
AI_PROVIDER_SLOW_MS=10000
AI_PROVIDER_FAILURE_THRESHOLD=2
AI_PROVIDER_COOLDOWN_MS=60000
DEEPSEEK_API_KEY=...
DEEPSEEK_MODEL=deepseek-flash
GROQ_API_KEY=...
GROQ_MODEL=openai/gpt-oss-120b
OPENAI_API_KEY=...
OPENAI_MODEL=gpt-4o-mini
ANTHROPIC_API_KEY=...
ANTHROPIC_MODEL=claude-3-5-haiku-latest
```

Arquivo local: `.secrets/.env.local`
Rodar: `cd apps/api && npm.cmd run start:local`
