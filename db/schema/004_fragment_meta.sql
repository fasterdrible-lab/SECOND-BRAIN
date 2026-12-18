-- Memória: estado (estudado, testado, validado, hipótese, pendente) e favorito de cada conhecimento.
-- Tabela à parte; sb_fragments não muda. O app também cria a tabela sozinho (src/lib/fragmentMeta.ts).
CREATE TABLE IF NOT EXISTS sb_fragment_meta (
  fragment_id VARCHAR(36) NOT NULL PRIMARY KEY,
  user_id     VARCHAR(36) NOT NULL,
  state       VARCHAR(20) NULL,
  favorite    TINYINT(1)  NOT NULL DEFAULT 0,
  updated_at  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
