# TASKS — Second Brain AI API

**Atualizado:** 2026-12-16 (sétima atualização)

---

## Concluído

### Issue 1 — Backend mínimo de fallback
- Endpoints `/health`, `/api/ai/chat`, `/api/ai/providers`
- Fallback chain entre providers configuráveis
- Auth por senha via header `x-api-password`
- Sem dependências npm

### Issue 2 — Circuit breaker por provider
- Estado em memória por provider (failureCount, cooldown, slowResponses)
- Cooldown automático após `AI_PROVIDER_FAILURE_THRESHOLD` falhas
- Penalidade por resposta lenta (`AI_PROVIDER_SLOW_MS`)
- `GET /api/ai/providers` expõe estado operacional
- Testes unitários com node:test

### Issue 3 — Logging de tentativas e custos
- NDJSON file logger em `apps/api/logs/attempts.ndjson` (zero deps)
- Registra cada tentativa do router: provider, status, latencyMs, tokens, model, requestId
- Prompts não armazenados
- Diretório criado automaticamente na primeira escrita
- Escrita fire-and-forget (não bloqueia requisições)
- Testes unitários com node:test

### Issue 4 — Rate limit por cliente
- Fixed window em memória, isolado por senha/cliente
- `RATE_LIMIT_MAX_REQUESTS` (padrão: 60) e `RATE_LIMIT_WINDOW_MS` (padrão: 60000 ms)
- Retorna 429 com `Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`
- Aplicado em todos os endpoints autenticados (`/api/ai/chat`, `/api/ai/providers`)
- Testes unitários e de integração com node:test

---

### Issue 5 — Streaming de resposta
- Endpoint `POST /api/ai/chat/stream` com SSE (`text/event-stream`)
- `sseParser.js` — parser genérico de linhas `data:` de ReadableStream
- `streamChat()` adicionado a todos os providers (OpenAI, Anthropic, Gemini)
- Fallback entre providers apenas antes do primeiro chunk ser enviado
- Eventos normalizados: `{type:"delta",content}`, `{type:"done",...}`, `{type:"error",...}`
- Timeout mantido ativo durante o stream; limpo no finally do generator
- Testes unitários (SSE parser) e de integração HTTP com node:test

### Issue 6 — Dashboard de custos
- `apps/api/src/logReader.js` — lê NDJSON via readline, agrega por provider/model/janela
- `GET /api/ai/logs/stats?window=1h|24h|7d|30d|all` com auth + rate limit
- 8 testes unitários com node:test

---

### Issue 7 — Autenticação multiusuário
- `config.js` — `parseClients(env)`: `AUTH_CLIENTS=id:senha,...` → `Map<password, clientId>`; fallback para `AUTH_PASSWORD` (retrocompatível)
- `server.js` — `requireAuth` usa Map; rate limit isolado por `clientId`; `clientId` propagado ao router
- `providerRouter.js` — `clientId` incluído em todos os `logAttempt`
- 7 testes unitários de config + 3 testes de integração HTTP

### Issue 8 — Deploy (artefatos)
- `scripts/deploy-api.sh` — SSH + PM2, releases versionadas, health check, rollback automático e manual, `--dry-run`
- `apps/api/ecosystem.config.cjs`, `apps/api/env.example`, `docs/api/DEPLOY.md`
- `HOST` configurável e encerramento gracioso (`SIGINT`/`SIGTERM`) em `index.js`
- 2 testes novos (47 no total, todos passando)
- **Primeiro deploy em 2026-12-14**: VPS 77.42.30.4, `/srv/second-brain-api`, PM2 `second-brain-api`, release `d5dd21e`
- **Acesso externo em 2026-12-14**: `https://api.seconbrain.com.br` (Cloudflare → nginx `seconbrain-api.conf` → `172.20.0.1:3333`), certificado Let's Encrypt
- **Senha de produção trocada em 2026-12-16**: 64 caracteres hex aleatórios; cópia local em `.secrets/api-producao.env` (fora do git)

### Remoção do Gemini (0.8.0, 2026-12-16)
- Provider, configuração e variáveis do Gemini removidos; fallback passa a ser OpenAI → Anthropic
- Publicado em produção em 2026-12-16, release `bd0dcb2`

### DeepSeek como provider principal (0.9.0, 2026-12-16)
- Provider `deepseek` (chat e streaming); ordem padrão `deepseek,openai,anthropic`
- Publicado em produção, release `ed8b135`; chat e streaming testados com chamadas reais em `https://api.seconbrain.com.br`
- 0.9.1: contagem de tokens corrigida no chat e no streaming; log grava em ordem

### Groq como segunda opção (0.10.0, 2026-12-16)
- Provider `groq` (chat e streaming); ordem padrão `deepseek,groq,openai,anthropic`
- `GEMINI_API_KEY` removida do `shared/.env` de produção
- 0.10.1: erro de chave, saldo ou permissão (401, 402, 403) também aciona o próximo provider

### Remoção da OpenAI e da Anthropic (0.11.0, 2026-12-16)
- A API usa só DeepSeek → Groq; chaves recusadas removidas do `shared/.env` de produção

---

## Pendente

## Próxima tarefa recomendada

Nenhuma. Ver o backlog abaixo.

---

## Backlog / fora de escopo atual

- Frontend / dashboard de custos
- Deploy automatizado (CI/CD disparado por push)
- Integração MCP direta
