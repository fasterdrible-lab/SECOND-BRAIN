import paramiko
import tarfile
import io
import os
import time

HOST = '204.168.180.25'
USER = 'root'
PWD  = 'B7f3j1b7@#'

OPENAI_KEY    = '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'
ANTHROPIC_KEY = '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'
MYSQL_HOST    = '177.104.186.227'
MYSQL_USER    = 'fast5342_AV3D'
MYSQL_PASS    = 'B7f3j1b7@#'
MYSQL_DB      = 'fast5342_AV3D'
AUTH_PASSWORD = 'B7f3j1b7@#'
AUTH_SECRET   = 'sb-secret-2113013490-426042380-973501732'

SRC = r'C:\second-brain-app'

# Pastas/arquivos a excluir do upload
EXCLUDE = {
    'node_modules', '.next', '.git', '__pycache__',
    'scripts',  # scripts de deploy não precisam ir
}

def connect():
    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect(HOST, username=USER, password=PWD, timeout=30)
    return c

def make_tarball(src_dir):
    buf = io.BytesIO()
    print('Criando tarball do projeto...')
    with tarfile.open(fileobj=buf, mode='w:gz') as tar:
        for root, dirs, files in os.walk(src_dir):
            # Excluir dirs indesejados
            dirs[:] = [d for d in dirs if d not in EXCLUDE]
            for file in files:
                full_path = os.path.join(root, file)
                arcname = os.path.relpath(full_path, src_dir)
                tar.add(full_path, arcname=arcname)
    size_mb = buf.tell() / 1024 / 1024
    print(f'Tarball: {size_mb:.1f} MB')
    buf.seek(0)
    return buf

print('Conectando ao VPS...')
client = connect()

# 1. Criar tarball local
tarball = make_tarball(SRC)

# 2. Upload via SFTP
print('Enviando arquivos via SFTP...')
sftp = client.open_sftp()
sftp.putfo(tarball, '/tmp/second-brain.tar.gz')
sftp.close()
print('Upload concluído!')

# 3. Extrair e configurar no VPS
REMOTE_SETUP = f"""
set -e
echo "[1] Extraindo..."
rm -rf /srv/second-brain
mkdir -p /srv/second-brain
tar -xzf /tmp/second-brain.tar.gz -C /srv/second-brain
rm /tmp/second-brain.tar.gz

echo "[2] .env.local..."
cat > /srv/second-brain/.env.local << 'ENV'
OPENAI_API_KEY={OPENAI_KEY}
ANTHROPIC_API_KEY={ANTHROPIC_KEY}
MYSQL_HOST={MYSQL_HOST}
MYSQL_PORT=3306
MYSQL_USER={MYSQL_USER}
MYSQL_PASSWORD={MYSQL_PASS}
MYSQL_DATABASE={MYSQL_DB}
AUTH_PASSWORD={AUTH_PASSWORD}
AUTH_SECRET={AUTH_SECRET}
ENV

echo "[3] npm install..."
cd /srv/second-brain && npm install

echo "[4] npm build..."
npm run build

echo "[5] PM2..."
cat > /srv/second-brain/ecosystem.config.js << 'ECOS'
module.exports = {{
  apps: [{{
    name: 'second-brain',
    cwd: '/srv/second-brain',
    script: 'node_modules/.bin/next',
    args: 'start -p 3001',
    env: {{ NODE_ENV: 'production', PORT: '3001' }}
  }}]
}}
ECOS
pm2 delete second-brain 2>/dev/null || true
pm2 start /srv/second-brain/ecosystem.config.js
pm2 save

echo "[6] Nginx..."
cat > /etc/nginx/sites-available/second-brain << 'NGINX'
server {{
    listen 80 default_server;
    server_name _;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    location / {{
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection upgrade;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        proxy_read_timeout 300s;
    }}
}}
NGINX
ln -sf /etc/nginx/sites-available/second-brain /etc/nginx/sites-enabled/second-brain
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx
echo "[DONE] Deploy concluido!"
"""

# Salvar e rodar setup em background
sftp = client.open_sftp()
with sftp.open('/root/setup_final.sh', 'w') as f:
    f.write(REMOTE_SETUP)
sftp.chmod('/root/setup_final.sh', 0o755)
sftp.close()

client.exec_command('> /var/log/second-brain-setup.log')
client.exec_command('nohup bash /root/setup_final.sh > /var/log/second-brain-setup.log 2>&1 &')
client.close()

print('Setup rodando em background. Aguardando 60s para npm install...')
time.sleep(60)

client = connect()
_, s, _ = client.exec_command('tail -25 /var/log/second-brain-setup.log 2>/dev/null')
print(s.read().decode())
client.close()
