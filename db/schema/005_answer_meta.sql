-- Respostas do SB: trechos da memória usados (fontes) e avaliação 👍 / 👎 da pessoa.
-- Tabela à parte; sb_conversations não muda. O app também cria a tabela sozinho (src/lib/answerMeta.ts).
CREATE TABLE IF NOT EXISTS sb_answer_meta (
  conversation_id VARCHAR(36) NOT NULL PRIMARY KEY,
  user_id         VARCHAR(36) NOT NULL,
  sources         LONGTEXT    NULL,
  rating          TINYINT     NULL,
  favorite        TINYINT(1)  NOT NULL DEFAULT 0,
  updated_at      DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Conversas favoritas (Histórico). Em tabela já criada, o app acrescenta a coluna sozinho.
-- ALTER TABLE sb_answer_meta ADD COLUMN favorite TINYINT(1) NOT NULL DEFAULT 0 AFTER rating;
