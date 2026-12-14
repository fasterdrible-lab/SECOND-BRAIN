-- Executado só na primeira subida do container local (docker-compose.dev.yml).
-- Credenciais exclusivamente locais; nenhuma relação com a produção.
CREATE DATABASE IF NOT EXISTS second_brain_dev  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS second_brain_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'sb_dev'@'%' IDENTIFIED WITH mysql_native_password BY 'sb_dev_local_only';
GRANT ALL PRIVILEGES ON second_brain_dev.*  TO 'sb_dev'@'%';
GRANT ALL PRIVILEGES ON second_brain_test.* TO 'sb_dev'@'%';
FLUSH PRIVILEGES;
