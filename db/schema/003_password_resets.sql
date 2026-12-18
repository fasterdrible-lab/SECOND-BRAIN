-- Recuperação de senha por e-mail (item 9): só o SHA-256 do token; link de uso único, 30 minutos.
-- O app também cria a tabela sozinho (src/lib/passwordReset.ts) se ela não existir.
CREATE TABLE IF NOT EXISTS sb_password_resets (
  token_hash CHAR(64)    NOT NULL PRIMARY KEY,
  user_id    VARCHAR(36) NOT NULL,
  expires_at DATETIME    NOT NULL,
  used_at    DATETIME    NULL,
  created_at DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
