#!/bin/bash
# =============================================================
# Second Brain — Deploy de atualização (pull + build + restart)
# Execute no VPS: bash /srv/second-brain/scripts/deploy.sh
# =============================================================
set -e

APP_DIR="/srv/second-brain"
cd "$APP_DIR"

echo "==> Pull do repositório..."
git pull origin main

echo "==> Instalando novas dependências..."
npm install --omit=dev

echo "==> Build..."
npm run build

echo "==> Reiniciando PM2..."
pm2 restart second-brain

echo "==> Status:"
pm2 status second-brain

echo "==> Deploy concluído!"
