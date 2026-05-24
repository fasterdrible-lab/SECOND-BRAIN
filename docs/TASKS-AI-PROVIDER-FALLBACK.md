# Tasks: AI Provider Fallback

## Issue 1 - Backend minimo de fallback entre APIs

Status: implementada nesta primeira etapa.

Arquivos criados/modificados:
- `docs/SPEC-AI-PROVIDER-FALLBACK.md`
- `docs/TASKS-AI-PROVIDER-FALLBACK.md`
- `apps/api/package.json`
- `apps/api/src/config.js`
- `apps/api/src/http.js`
- `apps/api/src/index.js`
- `apps/api/src/providerCircuitBreaker.js`
- `apps/api/src/providerRouter.js`
- `apps/api/src/providers/deepseekProvider.js`
- `apps/api/src/providers/openaiProvider.js`
- `apps/api/src/providers/openaiProvider.js`
- `apps/api/src/server.js`
- `apps/api/test/providerRouter.test.js`
- `apps/api/test/server.test.js`
- `.gitignore`

Reutilizacao buscada:
- O projeto nao tinha backend, rotas ou `package.json` existente.
- A implementacao usa apenas APIs nativas do Node.js para evitar dependencias desnecessarias.
- As chaves ja existentes em `.env` foram mantidas fora do codigo.

Dependencias externas:
- Nenhuma dependencia npm.
- Requer Node.js com `fetch` nativo.

Banco de dados:
- Nao necessario nesta tarefa.
- MySQL ja aparece em configuracao, mas persistencia de logs/custos fica fora do escopo.

Cenarios de sucesso:
- `GET /health` retorna status e provedores configurados.
- `POST /api/ai/chat` chama o primeiro provedor disponivel.
- Quando o primeiro provedor falha com erro recuperavel, o router usa o proximo.
- `npm.cmd run start:local` carrega `.secrets/.env.local` usando o suporte nativo do Node.

Cenarios de erro:
- Payload invalido retorna erro 400.
- Senha ausente/incorreta retorna 401.
- `AUTH_PASSWORD` ausente em chamada real retorna 503.
- Nenhum provedor configurado retorna 502.

Edge cases:
- Provedor sem chave e ignorado.
- Ordem de provedores desconhecida e ignorada.
- Timeout por provedor gera tentativa no proximo provedor.
- Erro nao recuperavel interrompe a cadeia para evitar mascarar payload invalido.

## Proximas issues recomendadas

### Issue 2 - Gerenciamento inteligente de provedores

Status: implementada nesta etapa.

Arquivos criados/modificados:
- `apps/api/src/config.js`
- `apps/api/src/providerCircuitBreaker.js`
- `apps/api/src/providerRouter.js`
- `apps/api/src/server.js`
- `apps/api/test/providerRouter.test.js`
- `apps/api/test/server.test.js`
- `docs/SPEC-AI-PROVIDER-FALLBACK.md`
- `docs/TASKS-AI-PROVIDER-FALLBACK.md`

Comportamento:
- O router mantem estado por provedor em memoria.
- Falhas recuperaveis incrementam contador de falhas.
- Apos `AI_PROVIDER_FAILURE_THRESHOLD`, o provedor entra em cooldown.
- Provedor em cooldown e pulado automaticamente nas proximas chamadas.
- Resposta lenta acima de `AI_PROVIDER_SLOW_MS` atende o cliente, mas coloca o provedor em cooldown para evitar novas esperas.
- `GET /api/ai/providers` mostra estado operacional sem expor chaves.

Cenarios de sucesso:
- Provedor saudavel atende a chamada.
- Provedor lento ainda responde ao cliente atual, mas fica em cooldown.
- Provedor em cooldown e ignorado e o proximo assume.

Cenarios de erro:
- Todos os provedores em cooldown ou sem chave retornam 502.
- Erro nao recuperavel continua interrompendo o fluxo.

### Issue 3 - Registrar tentativas e custos

Escopo:
- Criar tabela de logs.
- Registrar provider, latencia, status e tokens.
- Nao armazenar prompts sensiveis por padrao.

### Issue 4 - Rate limit e politicas por cliente

Escopo:
- Limitar chamadas por senha/cliente.
- Adicionar janela de uso.
- Retornar 429 quando exceder limite.

### Issue 5 - Streaming

Escopo:
- Criar endpoint separado para streaming.
- Normalizar streaming por provedor.
- Preservar fallback apenas antes do inicio do stream.

### Issue 6 - Botao de troca manual de API no app web com DeepSeek como API principal

Status: implementada nesta etapa.

Arquivos a criar/modificar:
- `src/lib/aiProviders.ts`
- `src/lib/tagger.ts`
- `src/app/api/ai/providers/route.ts`
- `src/app/api/query/route.ts`
- `src/app/page.tsx`
- `docs/SPEC-AI-PROVIDER-FALLBACK.md`
- `docs/TASKS-AI-PROVIDER-FALLBACK.md`

Reutilizacao buscada:
- Reutilizar a rota `/api/query` existente em vez de criar uma segunda experiencia de chat.
- Reutilizar `useChat` e o layout atual da aba Perguntar.
- Centralizar a lista de provedores em `src/lib/aiProviders.ts` para evitar duplicacao entre endpoint de status e rota de query.

Dependencias externas:
- Nenhuma dependencia nova.
- A aplicacao web ja possui `@ai-sdk/openai`, que agora tambem atende DeepSeek por compatibilidade OpenAI.

Banco de dados:
- Nao necessario.
- A preferencia de provedor fica apenas no estado da tela nesta etapa.

Cenarios de sucesso:
- Usuario ve DeepSeek como API ativa na aba Perguntar.
- Usuario alterna para outra API configurada.
- A proxima pergunta usa o provedor preferido validado pelo backend.
- Apos falha, o botao troca para o proximo provedor configurado e reenvia a ultima pergunta.

Cenarios de erro:
- Nenhum provedor configurado retorna erro seguro.
- Provedor solicitado sem chave retorna erro 503.
- Se houver apenas uma API configurada, o botao de retry informa que nao ha alternativa.

Edge cases:
- Provedor desconhecido enviado pelo cliente e ignorado pelo backend.
- Lista de provedores nao carrega: a tela mantem o padrao backend.
- Nao ha ultima pergunta do usuario: retry nao executa nada.
