#!/bin/bash
# =============================================================
# Second Brain — Setup inicial no VPS (Ubuntu 22.04)
# Execute UMA VEZ como root: bash setup-vps.sh SEU_DOMINIO.com
# =============================================================
set -e

DOMAIN="${1:-204.168.180.25}"
APP_DIR="/srv/second-brain"
APP_PORT=3000

echo "==> [1/7] Atualizando sistema..."
apt-get update -qq && apt-get upgrade -y -qq

echo "==> [2/7] Instalando Node.js 20..."
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt-get install -y nodejs

echo "==> [3/7] Instalando PM2, Nginx, Certbot..."
npm install -g pm2
apt-get install -y nginx certbot python3-certbot-nginx ufw

echo "==> [4/7] Clonando repositório..."
git clone https://github.com/fasterdrible-lab/SECOND-BRAIN.git "$APP_DIR"
cd "$APP_DIR"

echo "==> [5/7] Criando .env.local — preencha as chaves depois!"
cat > "$APP_DIR/.env.local" << 'ENV'
OPENAI_API_KEY=COLE_SUA_CHAVE_AQUI
ANTHROPIC_API_KEY=COLE_SUA_CHAVE_AQUI
KNOWLEDGE_DATA_DIR=/srv/second-brain/data
ENV

mkdir -p "$APP_DIR/data"
chmod 700 "$APP_DIR/data"

echo "==> [6/7] Instalando dependências e buildando..."
npm install
npm run build

echo "==> [7/7] Configurando PM2..."
pm2 start npm --name "second-brain" -- start -- -p $APP_PORT
pm2 save
pm2 startup systemd -u root --hp /root | tail -1 | bash

echo "==> Configurando Nginx..."
cat > /etc/nginx/sites-available/second-brain << NGINX
server {
    listen 80;
    server_name $DOMAIN;

    # Segurança básica
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "no-referrer-when-downgrade" always;

    location / {
        proxy_pass http://127.0.0.1:$APP_PORT;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;
        proxy_read_timeout 300s;
    }
}
NGINX

ln -sf /etc/nginx/sites-available/second-brain /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

echo "==> Configurando firewall..."
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw --force enable

# HTTPS só se for domínio (não IP)
if [[ "$DOMAIN" != *"."*"."*"."* ]]; then
  echo "==> Habilitando HTTPS com Let's Encrypt para $DOMAIN..."
  certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos -m "admin@$DOMAIN"
fi

echo ""
echo "============================================="
echo " Second Brain rodando!"
echo " URL: http://$DOMAIN"
echo ""
echo " ATENÇÃO: edite o arquivo de chaves:"
echo "   nano $APP_DIR/.env.local"
echo " Depois reinicie: pm2 restart second-brain"
echo "============================================="
