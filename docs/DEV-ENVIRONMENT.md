# Ambiente de desenvolvimento isolado

Desenvolvimento e testes rodam contra um **MySQL local em Docker**, nunca contra a produção.

## Subir do zero

Pré-requisitos: Node 22+, Docker Desktop, Git Bash (Windows).

```bash
npm install
cp .env.example .env.local     # valores de dev já preenchidos; gere um JWT_SECRET (comando no arquivo)
npm run db:up                  # sobe o container sb-dev-mysql (MySQL 8.0, 127.0.0.1:3317)
npm run db:reset               # cria as tabelas sb_* a partir de db/schema/*.sql
npm run db:seed                # carrega dados sintéticos
npm run env:check              # confere o isolamento
npm run dev                    # http://localhost:3000
```

Sem `OPENAI_API_KEY`/`DEEPSEEK_API_KEY`, o app roda: login, memória, histórico, grafo e exportação funcionam. Já o chat responde `503 "DeepSeek nao esta configurado"`, e os fragmentos novos ficam sem embedding/tópicos. Para desenvolver com IA, use chaves **de desenvolvimento**, separadas das de produção.

## Bancos

| Banco | Uso |
|---|---|
| `second_brain_dev` | uso manual / `npm run dev` |
| `second_brain_test` | testes automatizados e teste de restauração |

Os dois ficam no container `sb-dev-mysql`, com o usuário `sb_dev` (só tem acesso a esses dois bancos). As credenciais (`sb_dev_local_only`) são **exclusivamente locais** e estão versionadas de propósito; o `env:check` as reconhece.

Para usar o banco de teste num comando: `MYSQL_DATABASE=second_brain_test npm run db:reset`.

Para apagar tudo: `docker compose -f docker-compose.dev.yml down -v` (o `-v` remove o volume com os dados).

## Esquema

`db/schema/000_baseline.sql` reproduz as tabelas `sb_*` da produção em 2026-12-13. Antes dele **não havia esquema versionado**: `sb_users` e `sb_conversations` eram criadas pelo app em runtime, e `sb_fragments` não era criada por código nenhum. Mudanças de esquema entram como novos arquivos numerados (`001_...sql`), aplicados em ordem pelo `db:reset`. A migração da produção será tratada na Tarefa 4.1.

## Dados sintéticos (`npm run db:seed`)

Todos os registros têm id com prefixo `syn-`; o seed é idempotente e não toca outros registros. Senha de todos os usuários: `Senha-Teste-123`.

| Usuário | Papel / status | Para testar |
|---|---|---|
| `admin.sintetico@example.test` | admin ativo | rotas administrativas |
| `alice.sintetica@example.test` | usuário ativo, 8 fragmentos, 2 conversas | uso normal, busca, contexto |
| `bob.sintetico@example.test` | usuário ativo, 3 fragmentos (um marcado "PRIVADO do Bob") | isolamento entre usuários |
| `pendente.sintetico@example.test` | pendente | bloqueio de login |
| `desativado.sintetico@example.test` | desativado | bloqueio de login / revogação |

Casos de borda que reproduzem a produção: um fragmento sem embedding (`syn-frag-a7`), um sem tópicos (`syn-frag-a8`) e um sem dono (`syn-frag-orfao`).

Os embeddings sintéticos são vetores determinísticos em que fragmentos com tópicos em comum ficam próximos. Eles exercitam o caminho da busca semântica, mas **não representam significado real**.

## Trava de isolamento

`scripts/dev/db-lib.mjs → assertIsolated()` faz `db:reset` e `db:seed` **recusarem** (exit 2) qualquer configuração que:
- use host diferente de `127.0.0.1` / `localhost` / `::1`;
- use um host de produção (`77.42.30.4`, `204.168.180.25`, `seconbrain.com.br`);
- use um banco que não termine em `_dev` ou `_test`;
- use a porta `3307` (a do MySQL de produção).

O `db-restore.sh` aplica a mesma regra de nome. O `npm run env:check` confere o `.env.local`, o `.gitignore` e procura credenciais com cara de reais nos arquivos versionados (staged).

> O `.env.local` desta pasta é um arquivo comum, **separado** de `OneDrive\SECON BRAIN\.secrets\.env.local` (que guarda segredos de produção e não é usado pelo app local).

## Backup e restauração

| Comando | O que faz |
|---|---|
| `npm run db:backup` | backup do `second_brain_dev` em `./backups/` (ignorado pelo git) + `.sha256` |
| `bash scripts/db-backup.sh dev second_brain_test` | idem para o banco de teste |
| `bash scripts/db-backup.sh prod --confirm` | backup da **produção**: `mysqldump --single-transaction` (só leitura, não trava as tabelas), gravado **na VPS** em `/root/sb-db-backups/` (permissão 600). Guarda os 14 mais recentes. Os dados pessoais não são copiados para o PC |
| `npm run db:restore -- <arquivo.sql.gz> [banco]` | restaura no MySQL local (padrão `second_brain_test`). Confere o `.sha256` e o gzip antes; arquivo corrompido ou adulterado é recusado sem tocar no banco |

Só as tabelas `sb_users`, `sb_fragments` e `sb_conversations` entram no backup. As outras 57 tabelas do banco de produção pertencem a outros sistemas.

### Restaurar na produção (rollback de dados) — manual, com autorização

Não existe script para isso, de propósito. Procedimento:

1. Fazer um backup novo da situação atual: `bash scripts/db-backup.sh prod --confirm`.
2. Testar o backup escolhido restaurando-o primeiro num banco local de teste. Ele está na VPS, então copie-o temporariamente e apague depois.
3. Na VPS: `gunzip -c /root/sb-db-backups/<arquivo>.sql.gz | docker exec -i -e MYSQL_PWD=... secondbrain-mysql mysql -u<user> --default-character-set=utf8mb4 second_brain`. O dump contém `DROP TABLE` + `CREATE` + `INSERT` só das 3 tabelas `sb_*`.
4. `pm2 restart second-brain`.

### Rollback de código

Já coberto por `scripts/deploy.sh`: cada deploy guarda a versão anterior em `/root/sb-releases/` (3 últimas) e volta sozinho se o app não responder. Rollback manual: trocar `/srv/second-brain` pela pasta do backup e `pm2 restart second-brain`.
