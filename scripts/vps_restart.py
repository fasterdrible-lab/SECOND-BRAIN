import paramiko
import time

c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('204.168.180.25', username='root', password='B7f3j1b7@#', timeout=15)

# Parar segundo-brain atual
_, s, _ = c.exec_command('pm2 delete second-brain 2>/dev/null; echo OK', timeout=10)
print(s.read().decode().strip())

# Iniciar com PORT=3001 via env
_, s, _ = c.exec_command(
    'cd /srv/second-brain && PORT=3001 pm2 start npm --name second-brain --env production '
    '-- start && pm2 save',
    timeout=20
)
print('PM2 start:', s.read().decode()[-200:].strip())

print('Aguardando 12s para Next.js iniciar...')
time.sleep(12)

_, s, _ = c.exec_command('curl -s -w "HTTP_%{http_code}" -o /dev/null http://localhost:3001 --connect-timeout 8', timeout=12)
code = s.read().decode()
print('App na 3001:', code)

if 'HTTP_200' not in code:
    # Tentar configurar via ecosystem file
    eco = """module.exports = {
  apps: [{
    name: 'second-brain',
    cwd: '/srv/second-brain',
    script: 'node_modules/.bin/next',
    args: 'start -p 3001',
    env: {
      NODE_ENV: 'production',
      PORT: '3001'
    }
  }]
};"""
    sftp = c.open_sftp()
    with sftp.open('/srv/second-brain/ecosystem.config.js', 'w') as f:
        f.write(eco)
    sftp.close()
    
    _, s, _ = c.exec_command('pm2 delete second-brain 2>/dev/null; pm2 start /srv/second-brain/ecosystem.config.js && pm2 save', timeout=20)
    print('Ecosystem start:', s.read().decode()[-200:].strip())
    
    print('Aguardando 15s...')
    time.sleep(15)
    
    _, s, _ = c.exec_command('curl -s -w "HTTP_%{http_code}" -o /dev/null http://localhost:3001 --connect-timeout 8', timeout=12)
    print('App na 3001 (ecosystem):', s.read().decode())

_, s, _ = c.exec_command('pm2 logs second-brain --nostream --lines 8 2>&1 | tail -12', timeout=10)
print('Logs:\n', s.read().decode())

c.close()
