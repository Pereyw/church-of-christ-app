import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialChurchCommunicationSchema1761600000000 implements MigrationInterface {
  name = 'InitialChurchCommunicationSchema1761600000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TYPE member_status_enum AS ENUM ('active', 'new_here', 'inactive', 'needs_visit')`);
    await queryRunner.query(`CREATE TYPE communication_channel_enum AS ENUM ('whatsapp', 'sms', 'email')`);
    await queryRunner.query(`CREATE TYPE consent_decision_enum AS ENUM ('opted_in', 'opted_out')`);
    await queryRunner.query(`CREATE TYPE broadcast_kind_enum AS ENUM ('weekly_program', 'announcement')`);
    await queryRunner.query(`CREATE TYPE broadcast_status_enum AS ENUM ('draft', 'scheduled', 'queued', 'sending', 'completed', 'cancelled', 'failed')`);
    await queryRunner.query(`CREATE TYPE recipient_delivery_status_enum AS ENUM ('queued', 'sending', 'sent', 'delivered', 'failed', 'undelivered', 'cancelled')`);

    await queryRunner.query(`
      CREATE TABLE households (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name varchar(160) NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE TABLE members (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        full_name varchar(200) NOT NULL,
        ministry_group varchar(120) NOT NULL DEFAULT 'Not assigned',
        role varchar(80) NOT NULL DEFAULT 'Member',
        status member_status_enum NOT NULL DEFAULT 'active',
        household_id uuid NULL REFERENCES households(id) ON DELETE SET NULL,
        phone_ciphertext bytea NULL,
        email_ciphertext bytea NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX ix_members_ministry_group ON members (ministry_group)`);
    await queryRunner.query(`CREATE INDEX ix_members_status ON members (status)`);

    await queryRunner.query(`
      CREATE TABLE member_channel_consents (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        member_id uuid NOT NULL REFERENCES members(id) ON DELETE RESTRICT,
        channel communication_channel_enum NOT NULL,
        decision consent_decision_enum NOT NULL,
        source varchar(80) NOT NULL CHECK (length(trim(source)) > 0),
        evidence text NULL,
        recorded_by varchar(120) NULL,
        recorded_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX ix_member_consents_latest ON member_channel_consents (member_id, channel, recorded_at DESC)`);
    await queryRunner.query(`
      CREATE FUNCTION reject_consent_history_mutation() RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'Consent history is append-only; record a new decision instead.';
      END;
      $$ LANGUAGE plpgsql
    `);
    await queryRunner.query(`
      CREATE TRIGGER trg_member_channel_consents_append_only
      BEFORE UPDATE OR DELETE ON member_channel_consents
      FOR EACH ROW EXECUTE FUNCTION reject_consent_history_mutation()
    `);

    await queryRunner.query(`
      CREATE TABLE broadcasts (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        title varchar(100) NOT NULL,
        body text NOT NULL,
        kind broadcast_kind_enum NOT NULL,
        audience_type varchar(40) NOT NULL CHECK (audience_type IN ('all', 'ministry_group', 'member_tag')),
        audience_value varchar(120) NULL,
        status broadcast_status_enum NOT NULL DEFAULT 'draft',
        scheduled_at timestamptz NULL,
        created_by varchar(120) NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CHECK ((audience_type = 'all' AND audience_value IS NULL) OR audience_type <> 'all')
      )
    `);
    await queryRunner.query(`CREATE INDEX ix_broadcasts_status_schedule ON broadcasts (status, scheduled_at)`);

    await queryRunner.query(`
      CREATE TABLE broadcast_recipients (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        broadcast_id uuid NOT NULL REFERENCES broadcasts(id) ON DELETE RESTRICT,
        member_id uuid NOT NULL REFERENCES members(id) ON DELETE RESTRICT,
        channel communication_channel_enum NOT NULL,
        status recipient_delivery_status_enum NOT NULL DEFAULT 'queued',
        provider_message_id varchar(160) NULL,
        failure_reason text NULL,
        sent_at timestamptz NULL,
        delivered_at timestamptz NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_broadcast_recipient_channel UNIQUE (broadcast_id, member_id, channel)
      )
    `);
    await queryRunner.query(`CREATE INDEX ix_broadcast_recipients_status ON broadcast_recipients (status, created_at)`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE broadcast_recipients`);
    await queryRunner.query(`DROP TABLE broadcasts`);
    await queryRunner.query(`DROP TRIGGER trg_member_channel_consents_append_only ON member_channel_consents`);
    await queryRunner.query(`DROP FUNCTION reject_consent_history_mutation()`);
    await queryRunner.query(`DROP TABLE member_channel_consents`);
    await queryRunner.query(`DROP TABLE members`);
    await queryRunner.query(`DROP TABLE households`);
    await queryRunner.query(`DROP TYPE recipient_delivery_status_enum`);
    await queryRunner.query(`DROP TYPE broadcast_status_enum`);
    await queryRunner.query(`DROP TYPE broadcast_kind_enum`);
    await queryRunner.query(`DROP TYPE consent_decision_enum`);
    await queryRunner.query(`DROP TYPE communication_channel_enum`);
    await queryRunner.query(`DROP TYPE member_status_enum`);
  }
}