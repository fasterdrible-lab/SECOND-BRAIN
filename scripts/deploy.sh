#!/usr/bin/env bash
# =============================================================
# Second Brain — deploy para a VPS de produção
#
# Rode na sua máquina (Git Bash no Windows), na raiz do repo:
#   bash scripts/deploy.sh            # publica o commit atual (HEAD)
#   bash scripts/deploy.sh --dry-run  # só monta e faz o build no servidor, sem trocar nada
#
# Requisitos: acesso SSH por chave (sem senha) a root@$VPS_HOST.
#
# Como funciona (sem derrubar o app se algo falhar):
#   1. Envia o HEAD (git archive, só arquivos versionados) para a VPS.
#   2. Monta uma cópia do app atual em $APP_DIR.release, substitui o código
#      por esse HEAD e mantém .env.local, ecosystem.config.js e node_modules.
#   3. npm install + npm run build NA CÓPIA. Se falhar, o app no ar não muda.
#   4. Troca as pastas (o app atual vira backup) e reinicia o PM2.
#      Se o app não responder depois do restart, volta o backup sozinho.
#
# Rollback manual: ver a pasta /root/sb-releases/ (últimos 3 backups).
# =============================================================
set -euo pipefail

VPS_HOST="${VPS_HOST:-77.42.30.4}"
APP_DIR="/srv/second-brain"
PM2_NAME="second-brain"
HEALTH_URL="http://172.20.0.1:3001/login"   # Next escuta só nessa interface (ver ecosystem.config.js)
DRY_RUN=0
[ "${1:-}" = "--dry-run" ] && DRY_RUN=1

cd "$(git rev-parse --show-toplevel)"

if [ -n "$(git status --porcelain)" ]; then
  echo "Aviso: há mudanças não commitadas — elas NÃO vão para o servidor (só o HEAD vai)."
fi
REV="$(git rev-parse --short HEAD)"
TS="$(date +%Y%m%d-%H%M%S)"
echo "==> Deploy de $REV para $VPS_HOST (dry-run=$DRY_RUN)"

echo "==> Enviando código..."
# Testes e suas configurações não vão para produção: importam scripts/dev (não enviado)
# e o `next build` faria o typecheck deles. apps/ (API de IA) tem deploy próprio: deploy-api.sh.
git archive --format=tar.gz HEAD -- . ':!apps' ':!scripts' ':!docs' ':!tests' ':!playwright.config.ts' ':!vitest.config.mts' \
  | ssh -o BatchMode=yes "root@$VPS_HOST" "cat > /tmp/sb-$REV.tar.gz"

ssh -o BatchMode=yes "root@$VPS_HOST" \
  APP_DIR="$APP_DIR" PM2_NAME="$PM2_NAME" HEALTH_URL="$HEALTH_URL" \
  REV="$REV" TS="$TS" DRY_RUN="$DRY_RUN" bash -s <<'REMOTE'
set -euo pipefail
REL="$APP_DIR.release"
BACKUPS=/root/sb-releases
mkdir -p "$BACKUPS"

# [0] Pré-checagem: desde a v2 o app NÃO tem segredo padrão; sem JWT_SECRET (>= 32
# caracteres) ninguém consegue entrar. Mede só o tamanho — o valor nunca é impresso.
echo "==> [0] Verificando JWT_SECRET em $APP_DIR/.env.local..."
JWT_LEN="$(awk -F= '/^[[:space:]]*JWT_SECRET[[:space:]]*=/ { v = substr($0, index($0, "=") + 1); gsub(/^[[:space:]"'"'"']+|[[:space:]"'"'"']+$/, "", v); print length(v) }' "$APP_DIR/.env.local" 2>/dev/null | tail -1)"
if [ "${JWT_LEN:-0}" -lt 32 ]; then
  echo "!!! JWT_SECRET ausente ou com menos de 32 caracteres em $APP_DIR/.env.local (tamanho: ${JWT_LEN:-0})."
  echo "    Esta versão exige o segredo: sem ele, login e todas as rotas ficam bloqueados."
  echo "    Gere com: openssl rand -base64 48 — e adicione JWT_SECRET=... ao .env.local da VPS."
  echo "    (Trocar/definir o segredo desconecta todas as sessões abertas.) Nada foi alterado."
  rm -f "/tmp/sb-$REV.tar.gz"
  exit 1
fi

echo "==> [1] Montando cópia em $REL..."
rm -rf "$REL"
cp -a "$APP_DIR" "$REL"
# Remove o código antigo para que arquivos apagados no git sumam também.
rm -rf "$REL/src" "$REL/public" "$REL/.next" "$REL/tests" "$REL/playwright.config.ts" "$REL/vitest.config.mts"
tar -xzf "/tmp/sb-$REV.tar.gz" -C "$REL"
rm -f "/tmp/sb-$REV.tar.gz"
echo "$REV" > "$REL/REVISION"

echo "==> [2] npm install..."
cd "$REL"
npm install --no-audit --no-fund 2>&1 | tail -2

echo "==> [3] Build..."
if ! npm run build > /tmp/sb-build.log 2>&1; then
  tail -40 /tmp/sb-build.log
  echo "!!! Build falhou. O app no ar NÃO foi alterado. Cópia mantida em $REL para análise."
  exit 1
fi
tail -4 /tmp/sb-build.log

if [ "$DRY_RUN" = "1" ]; then
  rm -rf "$REL"
  echo "==> Dry-run OK: build passou no servidor. Nada foi trocado."
  exit 0
fi

echo "==> [4] Trocando versão e reiniciando..."
PREV="$BACKUPS/$TS"
mv "$APP_DIR" "$PREV"
mv "$REL" "$APP_DIR"
pm2 restart "$PM2_NAME" --update-env > /dev/null

ok=0
for _ in $(seq 1 15); do
  sleep 2
  code="$(curl -s -o /dev/null -w '%{http_code}' "$HEALTH_URL" || true)"
  if [ "$code" = "200" ]; then ok=1; break; fi
done

if [ "$ok" != "1" ]; then
  echo "!!! App não respondeu 200 em $HEALTH_URL. Voltando a versão anterior..."
  mv "$APP_DIR" "$APP_DIR.failed-$TS"
  mv "$PREV" "$APP_DIR"
  pm2 restart "$PM2_NAME" --update-env > /dev/null
  echo "Versão anterior restaurada. Versão com falha em $APP_DIR.failed-$TS"
  exit 1
fi

# Mantém só os 3 backups mais recentes.
ls -1dt "$BACKUPS"/* 2>/dev/null | tail -n +4 | xargs -r rm -rf
pm2 save > /dev/null
echo "==> Deploy de $REV concluído. Backup da versão anterior: $PREV"
REMOTE
