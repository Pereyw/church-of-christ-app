import { MigrationInterface, QueryRunner } from 'typeorm';

export class OperationalRecords1761900000000 implements MigrationInterface {
  name = 'OperationalRecords1761900000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TYPE service_session_enum AS ENUM ('wednesday', 'friday', 'sunday')`);
    await queryRunner.query(`
      CREATE TABLE attendance_records (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        service_id service_session_enum NOT NULL,
        service_date date NOT NULL,
        count integer NOT NULL CHECK (count BETWEEN 0 AND 10000),
        recorded_by_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_attendance_service_date UNIQUE (service_id, service_date)
      )
    `);
    await queryRunner.query(`CREATE INDEX ix_attendance_service_date ON attendance_records (service_id, service_date)`);

    await queryRunner.query(`
      CREATE TABLE giving_records (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        fund varchar(120) NOT NULL CHECK (length(trim(fund)) > 0),
        amount numeric(12, 2) NOT NULL CHECK (amount > 0),
        received_date date NOT NULL,
        payment_method varchar(40) NULL,
        reference varchar(100) NULL,
        recorded_by_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX ix_giving_records_received_date ON giving_records (received_date)`);
    await queryRunner.query(`CREATE INDEX ix_giving_records_fund_date ON giving_records (fund, received_date)`);

    await queryRunner.query(`
      CREATE TABLE financial_report_details (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        period_key varchar(12) NOT NULL UNIQUE,
        opening_balance numeric(12, 2) NOT NULL CHECK (opening_balance >= 0),
        closing_cash numeric(12, 2) NOT NULL CHECK (closing_cash >= 0),
        closing_bank numeric(12, 2) NOT NULL CHECK (closing_bank >= 0),
        notes varchar(2000) NOT NULL DEFAULT '',
        reviewed_by_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE financial_report_details`);
    await queryRunner.query(`DROP TABLE giving_records`);
    await queryRunner.query(`DROP TABLE attendance_records`);
    await queryRunner.query(`DROP TYPE service_session_enum`);
  }
}
