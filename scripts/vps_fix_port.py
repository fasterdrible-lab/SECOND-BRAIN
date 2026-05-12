import paramiko

c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('204.168.180.25', username='root', password='B7f3j1b7@#', timeout=15)

_, s, _ = c.exec_command('ss -tlnp | grep -E ":3000|:3001|:8080"', timeout=10)
print('Portas em uso:\n', s.read().decode())

_, s, _ = c.exec_command('lsof -i :3000 2>/dev/null | head -5', timeout=10)
print('Processo na 3000:\n', s.read().decode())

# Mudar second-brain para porta 3001
_, s, _ = c.exec_command('pm2 delete second-brain 2>/dev/null; pm2 start npm --name second-brain -- start -- -p 3001; pm2 save', timeout=20)
print('Restart na porta 3001:\n', s.read().decode()[-400:])

import time
time.sleep(5)

_, s, _ = c.exec_command('curl -s -w "HTTP_%{http_code}" -o /dev/null http://localhost:3001 --connect-timeout 8', timeout=12)
print('App na 3001:', s.read().decode())

# Atualizar nginx para apontar 3001
nginx_fix = """sed -i 's/proxy_pass http:\\/\\/127.0.0.1:3000/proxy_pass http:\\/\\/127.0.0.1:3001/' /etc/nginx/sites-available/second-brain && nginx -t && systemctl reload nginx"""
_, s, _ = c.exec_command(nginx_fix, timeout=10)
out = s.read().decode()
print('Nginx atualizado:', out or 'OK')

_, s, _ = c.exec_command('curl -s -w "HTTP_%{http_code}" -o /dev/null http://204.168.180.25 --connect-timeout 8', timeout=12)
print('Acesso via nginx:', s.read().decode())

c.close()
