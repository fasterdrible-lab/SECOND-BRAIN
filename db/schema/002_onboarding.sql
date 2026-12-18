-- Primeiro acesso (item 8): contas que já concluíram ou pularam as boas-vindas.
-- O app também cria a tabela sozinho (src/lib/onboarding.ts) se ela não existir.
CREATE TABLE IF NOT EXISTS sb_onboarding (
  user_id  VARCHAR(36) NOT NULL PRIMARY KEY,
  done_at  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  skipped  TINYINT(1)  NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
