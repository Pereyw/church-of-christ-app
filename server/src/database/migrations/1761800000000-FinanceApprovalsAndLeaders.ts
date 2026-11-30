import { MigrationInterface, QueryRunner } from 'typeorm';

export class FinanceApprovalsAndLeaders1761800000000 implements MigrationInterface {
  name = 'FinanceApprovalsAndLeaders1761800000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE users ADD COLUMN full_name varchar(200)`);
    await queryRunner.query(`UPDATE users SET full_name = initcap(replace(split_part(email, '@', 1), '.', ' ')) WHERE full_name IS NULL`);
    await queryRunner.query(`ALTER TABLE users ALTER COLUMN full_name SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE users ALTER COLUMN full_name SET DEFAULT 'Church User'`);
    await queryRunner.query(`ALTER TABLE users ADD COLUMN must_change_password boolean NOT NULL DEFAULT false`);

    await queryRunner.query(`CREATE TYPE expense_request_status_enum AS ENUM ('pending', 'approved', 'rejected', 'paid')`);
    await queryRunner.query(`CREATE TYPE expense_approval_decision_enum AS ENUM ('pending', 'approved', 'rejected', 'not_required')`);
    await queryRunner.query(`
      CREATE TABLE expense_requests (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        category varchar(100) NOT NULL,
        description varchar(200) NOT NULL,
        payee varchar(200) NOT NULL,
        amount numeric(12, 2) NOT NULL CHECK (amount > 0),
        needed_by date NOT NULL,
        status expense_request_status_enum NOT NULL DEFAULT 'pending',
        requested_by_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        payment_method varchar(40) NULL,
        payment_reference varchar(100) NULL,
        paid_at timestamptz NULL,
        paid_by_id uuid NULL REFERENCES users(id) ON DELETE RESTRICT,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CHECK ((status = 'paid') = (paid_at IS NOT NULL AND paid_by_id IS NOT NULL AND payment_method IS NOT NULL))
      )
    `);
    await queryRunner.query(`CREATE INDEX ix_expense_requests_status_created ON expense_requests (status, created_at DESC)`);
    await queryRunner.query(`CREATE INDEX ix_expense_requests_requester ON expense_requests (requested_by_id, created_at DESC)`);
    await queryRunner.query(`
      CREATE TABLE expense_approvals (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        expense_request_id uuid NOT NULL REFERENCES expense_requests(id) ON DELETE RESTRICT,
        leader_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        decision expense_approval_decision_enum NOT NULL DEFAULT 'pending',
        comment varchar(500) NULL,
        decided_at timestamptz NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (expense_request_id, leader_id),
        CHECK ((decision IN ('pending', 'not_required')) = (decided_at IS NULL))
      )
    `);
    await queryRunner.query(`CREATE INDEX ix_expense_approvals_leader_pending ON expense_approvals (leader_id, decision)`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE expense_approvals`);
    await queryRunner.query(`DROP TABLE expense_requests`);
    await queryRunner.query(`DROP TYPE expense_approval_decision_enum`);
    await queryRunner.query(`DROP TYPE expense_request_status_enum`);
    await queryRunner.query(`ALTER TABLE users DROP COLUMN must_change_password`);
    await queryRunner.query(`ALTER TABLE users DROP COLUMN full_name`);
  }
}
