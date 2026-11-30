import { MigrationInterface, QueryRunner } from 'typeorm';

export class AuthSessionsAndAudit1761700000000 implements MigrationInterface {
  name = 'AuthSessionsAndAudit1761700000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TYPE user_role_enum AS ENUM ('administrator', 'elder', 'deacon', 'ministry_leader', 'member')`);

    await queryRunner.query(`
      CREATE TABLE users (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        email varchar(254) NOT NULL,
        password_hash varchar(255) NOT NULL,
        role user_role_enum NOT NULL,
        is_active boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX uq_users_email_normalized ON users (lower(email))`);

    await queryRunner.query(`
      CREATE TABLE refresh_sessions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        refresh_token_hash char(64) NOT NULL UNIQUE,
        expires_at timestamptz NOT NULL,
        revoked_at timestamptz NULL,
        last_used_at timestamptz NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        CHECK (expires_at > created_at)
      )
    `);
    await queryRunner.query(`CREATE INDEX ix_refresh_sessions_user_active ON refresh_sessions (user_id, expires_at) WHERE revoked_at IS NULL`);

    await queryRunner.query(`
      CREATE TABLE audit_logs (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        actor_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        action varchar(100) NOT NULL,
        entity_type varchar(60) NOT NULL,
        entity_id uuid NULL,
        details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details) = 'object'),
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX ix_audit_logs_entity ON audit_logs (entity_type, entity_id, created_at DESC)`);
    await queryRunner.query(`CREATE INDEX ix_audit_logs_actor ON audit_logs (actor_user_id, created_at DESC)`);
    await queryRunner.query(`
      CREATE FUNCTION reject_audit_log_mutation() RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'Audit logs are append-only.';
      END;
      $$ LANGUAGE plpgsql
    `);
    await queryRunner.query(`
      CREATE TRIGGER trg_audit_logs_append_only
      BEFORE UPDATE OR DELETE ON audit_logs
      FOR EACH ROW EXECUTE FUNCTION reject_audit_log_mutation()
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TRIGGER trg_audit_logs_append_only ON audit_logs`);
    await queryRunner.query(`DROP FUNCTION reject_audit_log_mutation()`);
    await queryRunner.query(`DROP TABLE audit_logs`);
    await queryRunner.query(`DROP TABLE refresh_sessions`);
    await queryRunner.query(`DROP TABLE users`);
    await queryRunner.query(`DROP TYPE user_role_enum`);
  }
}