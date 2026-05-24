# Spec: AI Provider Fallback

## Descricao geral

Criar uma camada backend para rotear chamadas de IA entre multiplos provedores. A aplicacao deve tentar um provedor principal e alternar automaticamente para o proximo quando houver erro temporario, timeout, limite de taxa ou indisponibilidade.

O frontend, Obsidian, MCP ou qualquer cliente externo nao deve acessar chaves diretamente. Toda chamada para OpenAI ou DeepSeek deve passar pelo backend.

## Paginas

### App Next.js - aba Perguntar

Componentes:
- Indicador da API de IA selecionada.
- Botao para alternar entre APIs configuradas.
- Botao de retry quando uma pergunta falha.
- Mensagem de erro sem expor chave, token ou segredo.

Comportamento:
- A pagina consulta `GET /api/ai/providers` para saber quais provedores estao configurados.
- O usuario pode alternar manualmente a API preferida para a proxima pergunta.
- Quando a chamada atual falhar, a tela mostra a acao `Trocar API e tentar novamente`.
- Ao clicar nessa acao, o frontend troca para o proximo provedor configurado e reenviara a ultima pergunta do usuario.
- A escolha do usuario e somente uma preferencia; a rota backend valida se o provedor e permitido e configurado.

Sucesso:
- A pergunta e respondida pelo provedor selecionado.
- A UI informa qual API esta ativa.

Erro:
- Se nao houver provedor alternativo configurado, a UI informa que nao existe API alternativa disponivel.
- Se a API escolhida nao estiver configurada no backend, a rota retorna erro seguro.

## Componentes e endpoints

### Next.js API

#### `GET /api/ai/providers`

Comportamento:
- Retorna os provedores permitidos para a aplicacao web.
- Retorna apenas `id`, `label`, `model`, `configured` e `selectedProvider`.
- Nunca retorna valores de variaveis de ambiente.

Sucesso:
- HTTP 200 com lista de provedores e provider selecionado.

Erro:
- Nao depende de provedores externos.

#### `POST /api/query`

Comportamento:
- Recebe `messages` e uma preferencia opcional `provider`.
- O backend valida se o provedor e conhecido e configurado.
- O frontend nao envia chave nem escolhe modelo diretamente.
- A rota usa o modelo validado para gerar a resposta.

Sucesso:
- Streaming de texto para a conversa.

Erro:
- HTTP 400 para pergunta vazia.
- HTTP 404/422 para base sem contexto suficiente.
- HTTP 503 quando o provedor solicitado nao esta configurado.

### Backend API separada

#### `GET /health`

Comportamento:
- Retorna status do servico.
- Informa quais provedores estao configurados sem expor chaves.
- Informa se a autenticacao do endpoint de IA esta configurada.

Sucesso:
- HTTP 200 com JSON de status.

Erro:
- Nao depende de provedores externos.

#### `POST /api/ai/chat`

Comportamento:
- Recebe mensagens em formato simples.
- Exige autenticacao via header `x-api-password` quando `AUTH_PASSWORD` esta configurado.
- Usa a ordem configurada em `AI_PROVIDER_ORDER`.
- Tenta o primeiro provedor configurado.
- Em erro temporario, tenta o proximo provedor.
- Retorna o texto gerado, o provedor usado e o historico resumido das tentativas.

Sucesso:
- HTTP 200 com `provider`, `model`, `content`, `usage`, `attempts` e `requestId`.

Erros:
- HTTP 401 quando a senha esta incorreta.
- HTTP 503 quando `AUTH_PASSWORD` nao esta configurado para proteger chamadas reais.
- HTTP 400 quando o payload e invalido.
- HTTP 502 quando todos os provedores falham ou nenhum esta configurado.

## Comportamentos do usuario

### Cliente chama a API com uma pergunta

1. Cliente envia `POST /api/ai/chat`.
2. Backend valida autenticacao.
3. Backend valida payload.
4. Backend chama o provedor principal.
5. Se houver falha recuperavel, backend tenta o proximo.
6. Cliente recebe resposta normalizada.

### Provedor principal esta fora

1. Backend registra tentativa falha.
2. Backend identifica erro recuperavel.
3. Backend chama o proximo provedor configurado.
4. Cliente recebe resposta do provedor alternativo.

### Nenhum provedor esta disponivel

1. Backend tenta somente provedores configurados.
2. Backend retorna HTTP 502.
3. A resposta inclui tentativas sem expor chaves ou dados sensiveis.

## Provedores suportados na primeira versao

- OpenAI via `OPENAI_API_KEY`.
- DeepSeek via `DEEPSEEK_API_KEY`.

## Configuracao

Variaveis esperadas:

- `PORT`: porta local da API. Padrao: `3333`.
- `AUTH_PASSWORD`: senha obrigatoria para chamadas reais de IA.
- `AI_PROVIDER_ORDER`: ordem de fallback. Padrao: `deepseek,openai`.
- `AI_PROVIDER_TIMEOUT_MS`: timeout por provedor. Padrao: `30000`.
- `AI_PROVIDER_SLOW_MS`: limite para considerar um provedor lento. Padrao: `10000`.
- `AI_PROVIDER_FAILURE_THRESHOLD`: falhas recuperaveis antes de abrir cooldown. Padrao: `2`.
- `AI_PROVIDER_COOLDOWN_MS`: tempo para pausar um provedor instavel. Padrao: `60000`.
- `OPENAI_API_KEY`: chave OpenAI.
- `OPENAI_MODEL`: modelo OpenAI.
- `DEEPSEEK_API_KEY`: chave DeepSeek.
- `DEEPSEEK_MODEL`: modelo DeepSeek.

Execucao local:

```powershell
cd apps/api
npm.cmd run start:local
```

O script `start:local` carrega `../../.secrets/.env.local` com `node --env-file`.

## Seguranca

- Chaves ficam apenas em variaveis de ambiente.
- O endpoint `POST /api/ai/chat` exige `AUTH_PASSWORD`.
- O endpoint `GET /api/ai/providers` exige `AUTH_PASSWORD` e mostra o estado operacional dos provedores.
- A resposta de erro nunca retorna chave, token, secret ou valor sensivel.
- O `.gitignore` deve ignorar `.env*` e `.secrets/`.

## Fora de escopo desta primeira tarefa

- Interface visual.
- Persistencia em banco.
- Dashboard de custos.
- Rate limit por usuario.
- Autenticacao multiusuario.
- Streaming de resposta.
