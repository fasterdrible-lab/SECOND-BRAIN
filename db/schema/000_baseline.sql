-- Esquema base (versão 0) — reproduz as tabelas sb_* da produção em 2026-12-13
-- (SHOW CREATE TABLE em second_brain, MySQL 8.0.46). Ver docs/audit/BASELINE-AUDIT.md.
--
-- Antes deste arquivo não existia esquema versionado: sb_users e sb_conversations eram
-- criadas pelo próprio app em runtime, e sb_fragments não era criada por código nenhum.
-- Mudanças futuras devem entrar como novos arquivos numerados (001_..., 002_...).

CREATE TABLE IF NOT EXISTS sb_users (
  id            VARCHAR(36)  NOT NULL,
  name          VARCHAR(255) NOT NULL,
  email         VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  plan          VARCHAR(20)  NOT NULL DEFAULT 'free',
  created_at    DATETIME     DEFAULT CURRENT_TIMESTAMP,
  role          VARCHAR(20)  NOT NULL DEFAULT 'user',
  status        VARCHAR(20)  NOT NULL DEFAULT 'active',
  PRIMARY KEY (id),
  UNIQUE KEY email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sb_fragments (
  id          VARCHAR(36) NOT NULL,
  text        LONGTEXT    NOT NULL,
  source      VARCHAR(500) DEFAULT NULL,
  source_type VARCHAR(50)  DEFAULT NULL,
  embedding   LONGTEXT    NOT NULL,
  created_at  DATETIME    DEFAULT CURRENT_TIMESTAMP,
  topics      LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin,
  user_id     VARCHAR(36) DEFAULT NULL,
  PRIMARY KEY (id),
  CONSTRAINT sb_fragments_chk_1 CHECK (json_valid(topics))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sb_conversations (
  id         VARCHAR(36) NOT NULL,
  question   LONGTEXT    NOT NULL,
  answer     LONGTEXT    NOT NULL,
  created_at DATETIME    DEFAULT CURRENT_TIMESTAMP,
  user_id    VARCHAR(36) DEFAULT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
