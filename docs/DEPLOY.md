# DEPLOY — Second Brain AI API

**Atualizado:** 2026-12-14

Deploy manual via SSH + PM2, com `scripts/deploy-api.sh`. O script envia o **HEAD commitado** de `apps/api` (via `git archive`), não a árvore de trabalho.

> **Produção:** `DEPLOY_HOST=root@77.42.30.4` (padrões de `DEPLOY_PATH` e `PM2_APP_NAME`).
> A VPS é compartilhada com `second-brain` (Next.js, `/srv/second-brain`) e `av3d-*`. Não altere esses apps nem o nginx (container `easysub-nginx-1`).

---

## Layout no servidor

```
<DEPLOY_PATH>/                 (padrão: /srv/second-brain-api)
├── releases/<UTC>-<sha>/      uma cópia de apps/api por deploy (mantém as 5 últimas)
│   ├── REVISION               commit publicado
│   └── logs -> ../../shared/logs
├── current -> releases/...    symlink para a release no ar
└── shared/
    ├── .env                   segredos (chmod 600, nunca no git)
    └── logs/attempts.ndjson   preservado entre releases
```

PM2: processo `second-brain-api` (fork, 1 instância), usando `apps/api/ecosystem.config.cjs` com `node --env-file=shared/.env`.

---

## Setup inicial (uma vez, no servidor)

```bash
# Requisitos: Node >= 20 e PM2
node -v
npm install -g pm2

mkdir -p /srv/second-brain-api/shared/logs
# Copie apps/api/env.example para o servidor e preencha:
#   /srv/second-brain-api/shared/.env
chmod 600 /srv/second-brain-api/shared/.env

# Para o PM2 voltar após reboot (uma vez por servidor):
pm2 startup
```

Recomendado: `HOST=127.0.0.1` no `.env` e expor a API só por um proxy reverso com HTTPS. A configuração do proxy fica fora deste script.

---

## Deploy (da máquina local, Git Bash)

```bash
# 1. Checa testes, Node, PM2 e .env no servidor; não altera nada
DEPLOY_HOST=user@servidor bash scripts/deploy-api.sh --dry-run

# 2. Publica
DEPLOY_HOST=user@servidor bash scripts/deploy-api.sh
```

O que o script faz:

1. Avisa se `apps/api` tem alterações não commitadas (elas **não** vão).
2. Roda `node --test` localmente (pule com `--skip-tests`).
3. Checa o servidor: Node >= 20, `pm2` e `shared/.env`.
4. Envia `HEAD:apps/api` para `releases/<id>`, linka `logs` e grava `REVISION`.
5. Troca `current` atomicamente e roda `pm2 startOrReload`.
6. Health check em `http://127.0.0.1:<PORT>/health` (até 15 s).
   - Se falhar: volta `current` para a release anterior, recarrega e apaga a release nova.
7. `pm2 save` e remove releases antigas (mantém `KEEP_RELEASES`, padrão 5).

Variáveis opcionais: `DEPLOY_PATH`, `PM2_APP_NAME`, `KEEP_RELEASES`.

---

## Rollback manual

```bash
DEPLOY_HOST=user@servidor bash scripts/deploy-api.sh --rollback --dry-run   # mostra o alvo
DEPLOY_HOST=user@servidor bash scripts/deploy-api.sh --rollback
```

Volta para a release mais nova anterior à atual.

---

## Verificar o que está no ar

```bash
ssh user@servidor 'cat /srv/second-brain-api/current/REVISION; pm2 status second-brain-api'
ssh user@servidor 'pm2 logs second-brain-api --lines 50'
```

---

## Limitações conhecidas

- Estado do circuit breaker e do rate limit é em memória: zera a cada deploy/restart.
- Uma única instância PM2 (rate limit em memória não é compartilhado entre instâncias).
- Primeiro deploy real em 2026-12-14 (release `d5dd21e`). O rollback automático e o `--rollback` ainda não foram exercitados em produção.
