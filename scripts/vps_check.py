import paramiko, time

c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('204.168.180.25', username='root', password='B7f3j1b7@#', timeout=15)

_, s, _ = c.exec_command('tail -30 /var/log/second-brain-setup.log 2>/dev/null || echo NO_LOG', timeout=10)
print(s.read().decode())

_, s, _ = c.exec_command('ps aux | grep -E "npm|node" | grep -v grep | head -5', timeout=10)
print('Processos ativos:', s.read().decode())

c.close()
