# Testes

Pré-requisito: banco local no ar (`npm run db:up`, ver [DEV-ENVIRONMENT.md](DEV-ENVIRONMENT.md)). Os testes **nunca** usam o banco de produção nem chamam provedores de IA reais.

| Comando | O que roda | Banco | Tempo aprox. |
|---|---|---|---|
| `npm run test:unit` | funções puras (`tests/unit`) | nenhum | < 1 s |
| `npm run test:integration` | rotas de API e acesso ao banco (`tests/integration`) | `second_brain_test`, recriado + seed antes da rodada | ~5 s |
| `npm test` | unit + integration | idem | ~6 s |
| `npm run test:e2e` | `next build` + navegação no Chromium (`tests/e2e`), desktop e celular (Pixel 7) | `second_brain_test`, recriado + seed antes da rodada | ~1 min |
| `npm run test:all` | tudo acima | — | ~1,5 min |
| `npm run test:watch` | unit em modo observação | — | — |

Um arquivo só: `npx vitest run tests/unit/chunker.test.ts` · `npx playwright test tests/e2e/navigation.spec.ts --project desktop`.

## Estrutura

```
tests/
├── setup/
│   ├── test-env.ts            # ambiente de teste: força second_brain_test, JWT_SECRET de teste, chaves de IA vazias;
│   │                          #   passa pela trava assertIsolated (recusa qualquer banco não local)
│   ├── integration-global.ts  # recria e popula o banco antes dos testes de integração
│   └── integration-env.ts     # aplica o ambiente e fecha o pool MySQL no fim
├── unit/                      # search, chunker, aiProviders, youtubeTranscript
├── integration/
│   ├── helpers.ts             # req() monta NextRequest; signToken() gera JWT para testar forja/expiração
│   ├── db-knowledge.test.ts   # banco: leitura/escrita/isolamento de fragmentos e conversas
│   ├── api-auth.test.ts       # API: login, proxy (JWT), rotas protegidas e admin
│   └── api-query.test.ts      # API: /api/query com IA simulada
└── e2e/
    ├── global-setup.ts
    └── navigation.spec.ts     # login, abas, recarregar, sair; rolagem horizontal
```

As rotas de API são testadas chamando os handlers diretamente (`POST(req)`), sem subir servidor. O Proxy é testado chamando `proxy(req)` e lendo os cabeçalhos que o Next usaria (`x-middleware-next`, `x-middleware-request-x-user-id`).

## IA simulada

`tests/integration/api-query.test.ts` usa `MockLanguageModelV1` de `ai/test` (do próprio AI SDK, sem dependência nova) com `vi.mock('@/lib/aiProviders')`. O modelo simulado guarda o prompt recebido, então o teste confere o **contexto enviado à IA**, por exemplo que fragmentos de outro usuário nunca entram nele. Embeddings também são simulados (`vi.mock('@/lib/embeddings')`).

## Bugs conhecidos marcados nos testes

Testes de bugs já confirmados ficam marcados como **falha esperada**: `it.fails` no Vitest e `test.fail` no Playwright. A suíte fica verde enquanto o bug existe. **Quando o bug for corrigido, o teste passa a reprovar a suíte**: aí basta remover a marcação, e ele vira um teste de regressão normal.

| Bug | Teste | Correção prevista |
|---|---|---|
| B4 — busca devolve fragmentos com nota 0 | `unit/search.test.ts` (2) | Tarefa 4.4 |
| B5 — `AI_CHAT_PROVIDER` ignorado | `unit/aiProviders.test.ts` | Tarefa 5.5 |
| B10 — chunker gera pedaço de 1501 caracteres | `unit/chunker.test.ts` | Tarefa 4.2 |
| B11 — página mais larga que a tela no celular | `e2e/navigation.spec.ts` (2, só no projeto `mobile`) | Tarefas 2.4 / 12.1 |

PDFs de teste são gerados por `tests/helpers/makePdf.ts` (válidos, com várias páginas ou protegidos por senha), sem arquivo binário no repositório.

Não é permitido apagar nem afrouxar um teste para uma implementação passar (regra 17).

## Convenções

- Dados de teste vêm só do seed sintético (`scripts/dev/db-seed.mjs`, ids `syn-`). Um teste que cria registros usa ids `syn-tmp-…` e os remove ao final, ou depende do reset da próxima rodada.
- As cotas diárias (Tarefa 1.7) ficam desligadas no ambiente de teste (`QUOTA_DAILY_*=0` em `tests/setup/test-env.ts`), porque os testes rodam várias vezes por dia no mesmo banco; `rate-limits.test.ts` define os próprios valores.
- Os arquivos de integração rodam em sequência (`fileParallelism: false`), porque compartilham o mesmo banco.
- O `next build` também faz o typecheck de `tests/`, então erro de tipo num teste quebra o build.
