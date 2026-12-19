ALTER TABLE users
  ADD COLUMN IF NOT EXISTS timezone TEXT NOT NULL DEFAULT 'America/Sao_Paulo';

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- Redundante: a restricao UNIQUE em users(email) ja cria um indice B-tree unico (users_email_key)
DROP INDEX IF EXISTS idx_users_email;

-- No PostgreSQL 16 (desde o 13), gen_random_uuid() e funcao nativa do core; pgcrypto nao e usada
DROP EXTENSION IF EXISTS pgcrypto;
