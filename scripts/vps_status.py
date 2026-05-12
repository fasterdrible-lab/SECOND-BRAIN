import paramiko

c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('204.168.180.25', username='root', password='B7f3j1b7@#', timeout=15)

cmds = [
    ('PM2 status', 'pm2 jlist 2>/dev/null | python3 -c "import sys,json; apps=json.load(sys.stdin); [print(a[\'name\'],a[\'pm2_env\'][\'status\'],\'pid\',a[\'pid\']) for a in apps]"'),
    ('App porta 3000', 'curl -s -w "HTTP_%{http_code}" -o /tmp/curl_out http://localhost:3000 --connect-timeout 10 && echo " OK" || echo " FALHOU"'),
    ('Nginx status', 'systemctl is-active nginx'),
    ('Nginx porta 80', 'curl -s -w "HTTP_%{http_code}" -o /dev/null http://204.168.180.25 --connect-timeout 10'),
    ('Logs second-brain', 'pm2 logs second-brain --nostream --lines 10 2>&1 | tail -15'),
]

for label, cmd in cmds:
    _, s, _ = c.exec_command(cmd, timeout=15)
    out = s.read().decode().strip()
    print(f'\n[{label}]')
    print(out or '(sem output)')

c.close()
