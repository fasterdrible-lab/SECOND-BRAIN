import os
import mysql.connector

# Lê a conexão das variáveis de ambiente (as mesmas do .env.local do app).
# Ex. na VPS:  cd /srv/second-brain && set -a && . ./.env.local && set +a && python3 mysql_setup.py
missing = [k for k in ('MYSQL_HOST', 'MYSQL_USER', 'MYSQL_PASSWORD', 'MYSQL_DATABASE') if not os.environ.get(k)]
if missing:
  raise SystemExit(f'Faltam variáveis de ambiente: {", ".join(missing)}')

c = mysql.connector.connect(
  host=os.environ['MYSQL_HOST'], port=int(os.environ.get('MYSQL_PORT', '3306')),
  user=os.environ['MYSQL_USER'], password=os.environ['MYSQL_PASSWORD'].strip('"'),
  database=os.environ['MYSQL_DATABASE'], connection_timeout=10
)
print('MySQL OK - versao:', c.get_server_info())
cur = c.cursor()
cur.execute('SHOW TABLES')
tables = cur.fetchall()
print('Tabelas existentes:', [t[0] for t in tables])

# Criar tabela fragments
cur.execute('''
CREATE TABLE IF NOT EXISTS sb_fragments (
  id          VARCHAR(36)   PRIMARY KEY,
  text        LONGTEXT      NOT NULL,
  source      VARCHAR(500)  DEFAULT NULL,
  source_type VARCHAR(50)   DEFAULT NULL,
  embedding   LONGTEXT      NOT NULL,
  created_at  DATETIME      DEFAULT NOW(),
  topics      JSON          DEFAULT NULL
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
''')
c.commit()
print('Tabela sb_fragments criada/verificada OK')

cur.execute('DESCRIBE sb_fragments')
for row in cur.fetchall():
    print(' ', row[0], row[1])

c.close()
