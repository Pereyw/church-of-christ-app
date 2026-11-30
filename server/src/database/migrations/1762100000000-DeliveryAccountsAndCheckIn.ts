import { MigrationInterface, QueryRunner } from 'typeorm';

export class DeliveryAccountsAndCheckIn1762100000000 implements MigrationInterface {
  name = 'DeliveryAccountsAndCheckIn1762100000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE broadcast_recipients ADD COLUMN attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0)`);
    await queryRunner.query(`ALTER TABLE broadcast_recipients ADD COLUMN last_attempt_at timestamptz NULL`);

    await queryRunner.query(`CREATE TYPE account_token_purpose_enum AS ENUM ('invitation', 'password_reset')`);
    await queryRunner.query(`
      CREATE TABLE account_tokens (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        purpose account_token_purpose_enum NOT NULL,
        token_hash char(64) NOT NULL UNIQUE,
        expires_at timestamptz NOT NULL,
        consumed_at timestamptz NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        CHECK (expires_at > created_at)
      )
    `);
    await queryRunner.query(`CREATE INDEX ix_account_tokens_user_purpose ON account_tokens (user_id, purpose, expires_at)`);

    await queryRunner.query(`
      CREATE TABLE attendance_services (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        service_date date NOT NULL,
        service_id varchar(20) NOT NULL CHECK (service_id IN ('sunday', 'wednesday', 'friday')),
        created_by_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (service_date, service_id)
      )
    `);
    await queryRunner.query(`
      CREATE TABLE member_guardians (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        member_id uuid NOT NULL REFERENCES members(id) ON DELETE CASCADE,
        guardian_member_id uuid NOT NULL REFERENCES members(id) ON DELETE CASCADE,
        created_by_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        created_at timestamptz NOT NULL DEFAULT now(),
        CHECK (member_id <> guardian_member_id),
        UNIQUE (member_id, guardian_member_id)
      )
    `);
    await queryRunner.query(`CREATE INDEX ix_member_guardians_member ON member_guardians (member_id)`);
    await queryRunner.query(`
      CREATE TABLE attendance_check_ins (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        service_id uuid NOT NULL REFERENCES attendance_services(id) ON DELETE CASCADE,
        member_id uuid NULL REFERENCES members(id) ON DELETE RESTRICT,
        visitor_name varchar(200) NULL,
        checked_in_by_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        checked_in_at timestamptz NOT NULL DEFAULT now(),
        checked_out_by_id uuid NULL REFERENCES users(id) ON DELETE RESTRICT,
        checked_out_at timestamptz NULL,
        picked_up_by_member_id uuid NULL REFERENCES members(id) ON DELETE RESTRICT,
        CHECK ((member_id IS NOT NULL AND visitor_name IS NULL) OR (member_id IS NULL AND visitor_name IS NOT NULL AND length(trim(visitor_name)) > 0)),
        CHECK ((checked_out_at IS NULL) = (checked_out_by_id IS NULL)),
        CHECK (checked_out_at IS NULL OR checked_out_at >= checked_in_at)
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX uq_attendance_checkin_member ON attendance_check_ins (service_id, member_id) WHERE member_id IS NOT NULL`);
    await queryRunner.query(`CREATE INDEX ix_attendance_checkins_service ON attendance_check_ins (service_id, checked_in_at)`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE attendance_check_ins`);
    await queryRunner.query(`DROP TABLE member_guardians`);
    await queryRunner.query(`DROP TABLE attendance_services`);
    await queryRunner.query(`DROP INDEX ix_account_tokens_user_purpose`);
    await queryRunner.query(`DROP TABLE account_tokens`);
    await queryRunner.query(`DROP TYPE account_token_purpose_enum`);
    await queryRunner.query(`ALTER TABLE broadcast_recipients DROP COLUMN last_attempt_at`);
    await queryRunner.query(`ALTER TABLE broadcast_recipients DROP COLUMN attempt_count`);
  }
}
