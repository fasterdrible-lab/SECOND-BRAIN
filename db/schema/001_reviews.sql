-- Revisão de conhecimentos (item 8): um registro por pessoa e tema revisado.
-- O app também cria a tabela sozinho (src/lib/review.ts) se ela não existir.
CREATE TABLE IF NOT EXISTS sb_reviews (
  user_id          VARCHAR(36)  NOT NULL,
  topic            VARCHAR(191) NOT NULL,
  step             TINYINT      NOT NULL DEFAULT 0,
  due_at           DATETIME     NOT NULL,
  last_reviewed_at DATETIME     NOT NULL,
  reviews          INT          NOT NULL DEFAULT 0,
  lapses           INT          NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, topic),
  KEY idx_due (user_id, due_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
