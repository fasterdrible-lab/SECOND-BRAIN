import paramiko
import time
import sys

HOST = '204.168.180.25'
USER = 'root'
PWD  = 'B7f3j1b7@#'

OPENAI_KEY    = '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'
ANTHROPIC_KEY = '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'

SETUP = """#!/bin/bash
set -e
LOG=/var/log/second-brain-setup.log
exec > $LOG 2>&1

echo '[1] Clone repo...'
rm -rf /srv/second-brain
git clone https://github.com/fasterdrible-lab/SECOND-BRAIN.git /srv/second-brain

echo '[2] Configurar .env.local...'
printf 'OPENAI_API_KEY=__OPENAI__\\nANTHROPIC_API_KEY=__ANTHROPIC__\\nKNOWLEDGE_DATA_DIR=/srv/second-brain/data\\n' > /srv/second-brain/.env.local
mkdir -p /srv/second-brain/data
chmod 700 /srv/second-brain/data

echo '[3] npm install...'
cd /srv/second-brain && npm install

echo '[4] npm build...'
npm run build

echo '[5] PM2...'
pm2 delete second-brain 2>/dev/null || true
pm2 start npm --name second-brain -- start
pm2 save
pm2 startup systemd -u root --hp /root 2>/dev/null | tail -1 | bash 2>/dev/null || true

echo '[6] Nginx...'
cat > /etc/nginx/sites-available/second-brain << 'NGINX'
server {
    listen 80;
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
ln -sf /etc/nginx/sites-available/second-brain /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

echo '[DONE] Setup concluido com sucesso!'
"""

SETUP = SETUP.replace('__OPENAI__', OPENAI_KEY).replace('__ANTHROPIC__', ANTHROPIC_KEY)

def connect():
    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect(HOST, username=USER, password=PWD, timeout=20)
    return c

def run(client, cmd, timeout=30):
    _, stdout, stderr = client.exec_command(cmd, timeout=timeout)
    out = stdout.read().decode()
    err = stderr.read().decode()
    return out + err

def tail_log(client):
    out = run(client, 'tail -20 /var/log/second-brain-setup.log 2>/dev/null || echo NO_LOG')
    print(out.strip())

print('Conectando ao VPS...')
client = connect()
print('OK!')

# Enviar script
sftp = client.open_sftp()
with sftp.open('/root/setup.sh', 'w') as f:
    f.write(SETUP)
sftp.chmod('/root/setup.sh', 0o755)
sftp.close()
print('Script enviado.')

# Executar em background
client.exec_command('nohup bash /root/setup.sh > /var/log/second-brain-setup.log 2>&1 &')
print('Setup rodando em background no VPS...')
client.close()

print('\nAguardando 30s para clone + env...')
time.sleep(30)

client = connect()
tail_log(client)
client.close()
