import paramiko
import time

HOST = '204.168.180.25'
USER = 'root'
PWD  = 'B7f3j1b7@#'

OPENAI_KEY    = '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'
ANTHROPIC_KEY = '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'

SETUP = r"""#!/bin/bash
set -e
LOG=/var/log/second-brain-setup.log
exec >> $LOG 2>&1

echo "[1] Baixando repositorio como ZIP..."
rm -rf /srv/second-brain /tmp/sb.zip /tmp/sb-extract
curl -fsSL -o /tmp/sb.zip \
  "https://github.com/fasterdrible-lab/SECOND-BRAIN/archive/refs/heads/main.zip"

echo "[2] Extraindo..."
mkdir -p /tmp/sb-extract
unzip -q /tmp/sb.zip -d /tmp/sb-extract
mv /tmp/sb-extract/SECOND-BRAIN-main /srv/second-brain
rm -rf /tmp/sb.zip /tmp/sb-extract

echo "[3] Configurar .env.local..."
printf 'OPENAI_API_KEY=__OPENAI__\nANTHROPIC_API_KEY=__ANTHROPIC__\nKNOWLEDGE_DATA_DIR=/srv/second-brain/data\n' > /srv/second-brain/.env.local
mkdir -p /srv/second-brain/data
chmod 700 /srv/second-brain/data

echo "[4] npm install..."
cd /srv/second-brain
npm install

echo "[5] npm build..."
npm run build

echo "[6] PM2 start..."
pm2 delete second-brain 2>/dev/null || true
pm2 start npm --name second-brain -- start
pm2 save
pm2 startup systemd -u root --hp /root 2>/dev/null | grep "systemctl enable" | bash 2>/dev/null || true

echo "[7] Nginx config..."
cat > /etc/nginx/sites-available/second-brain << 'NGINX'
server {
    listen 80 default_server;
    server_name _;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection upgrade;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        proxy_read_timeout 300s;
    }
}
NGINX
ln -sf /etc/nginx/sites-available/second-brain /etc/nginx/sites-enabled/second-brain
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

echo "[DONE] Deploy finalizado com sucesso!"
"""

SETUP = SETUP.replace('__OPENAI__', OPENAI_KEY).replace('__ANTHROPIC__', ANTHROPIC_KEY)

def connect():
    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect(HOST, username=USER, password=PWD, timeout=20)
    return c

print('Conectando...')
client = connect()

# Limpar log
client.exec_command('> /var/log/second-brain-setup.log')
time.sleep(1)

# Verificar se curl e unzip estão disponíveis
_, s, _ = client.exec_command('which curl unzip 2>&1')
print('Tools:', s.read().decode().strip())

# Verificar conectividade com GitHub
_, s, _ = client.exec_command('curl -s -o /dev/null -w "%{http_code}" https://github.com --connect-timeout 10')
code = s.read().decode().strip()
print(f'GitHub HTTP status: {code}')

# Enviar script via SFTP
sftp = client.open_sftp()
with sftp.open('/root/setup3.sh', 'w') as f:
    f.write(SETUP)
sftp.chmod('/root/setup3.sh', 0o755)
sftp.close()

# Executar em background
client.exec_command('nohup bash /root/setup3.sh &')
client.close()

print('Script disparado. Aguardando 30s...')
time.sleep(30)

client = connect()
_, s, _ = client.exec_command('tail -20 /var/log/second-brain-setup.log')
print(s.read().decode())
client.close()
