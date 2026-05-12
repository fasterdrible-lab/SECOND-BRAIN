import mysql.connector

c = mysql.connector.connect(
  host='177.104.186.227', port=3306,
  user='fast5342_AV3D', password='B7f3j1b7@#',
  database='fast5342_AV3D', connection_timeout=10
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
