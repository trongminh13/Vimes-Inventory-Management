DO $$ BEGIN CREATE TYPE user_role AS ENUM ('VIEWER','WAREHOUSE_STAFF','MANAGER','ADMIN'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE TABLE IF NOT EXISTS users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), username varchar(80) NOT NULL UNIQUE, display_name varchar(150) NOT NULL,
 password_hash text NOT NULL, role user_role NOT NULL, active boolean NOT NULL DEFAULT true,
 password_changed_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
 id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, refresh_hash text NOT NULL,
 expires_at timestamptz NOT NULL, revoked_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), last_used_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS audit_logs (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor_id uuid REFERENCES users(id), action varchar(80) NOT NULL,
 entity_type varchar(60) NOT NULL, entity_id text, request_id varchar(100), metadata jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE receipts ADD COLUMN IF NOT EXISTS original_document_count integer NOT NULL DEFAULT 0 CHECK(original_document_count >= 0);
ALTER TABLE receipts ADD COLUMN IF NOT EXISTS warehouse_keeper_name varchar(150);
ALTER TABLE receipts ADD COLUMN IF NOT EXISTS chief_accountant_name varchar(150);
ALTER TABLE receipts ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES users(id);
ALTER TABLE receipts ADD COLUMN IF NOT EXISTS completed_by uuid REFERENCES users(id);
ALTER TABLE receipts ADD COLUMN IF NOT EXISTS cancelled_by uuid REFERENCES users(id);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id,expires_at) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity_type,entity_id,created_at DESC);
