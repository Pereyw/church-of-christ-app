import { MigrationInterface, QueryRunner } from 'typeorm';

export class ChurchInventory1762200000000 implements MigrationInterface {
  name = 'ChurchInventory1762200000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TYPE inventory_item_kind_enum AS ENUM ('asset', 'supply')`);
    await queryRunner.query(`CREATE TYPE inventory_condition_enum AS ENUM ('good', 'fair', 'poor', 'damaged')`);
    await queryRunner.query(`CREATE TYPE inventory_item_status_enum AS ENUM ('active', 'retired')`);
    await queryRunner.query(`CREATE TYPE inventory_audit_status_enum AS ENUM ('open', 'completed')`);
    await queryRunner.query(`CREATE TYPE inventory_disposal_status_enum AS ENUM ('pending', 'approved', 'rejected')`);
    await queryRunner.query(`
      CREATE TABLE inventory_items (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        kind inventory_item_kind_enum NOT NULL,
        name varchar(200) NOT NULL CHECK (length(trim(name)) > 0),
        category varchar(100) NOT NULL CHECK (length(trim(category)) > 0),
        description varchar(1000) NOT NULL DEFAULT '',
        asset_tag varchar(80) NULL UNIQUE CHECK (asset_tag IS NULL OR length(trim(asset_tag)) > 0),
        quantity integer NOT NULL CHECK (quantity >= 0),
        unit varchar(40) NOT NULL CHECK (length(trim(unit)) > 0),
        condition inventory_condition_enum NOT NULL DEFAULT 'good',
        location varchar(200) NOT NULL DEFAULT '',
        custodian varchar(200) NOT NULL DEFAULT '',
        unit_value numeric(12, 2) NULL CHECK (unit_value IS NULL OR unit_value >= 0),
        acquired_at date NULL,
        status inventory_item_status_enum NOT NULL DEFAULT 'active',
        created_by_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        updated_by_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CHECK (kind <> 'asset' OR quantity = 1)
      )
    `);
    await queryRunner.query(`CREATE INDEX ix_inventory_items_kind_status ON inventory_items (kind, status)`);
    await queryRunner.query(`
      CREATE TABLE inventory_audits (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        item_id uuid NOT NULL REFERENCES inventory_items(id) ON DELETE RESTRICT,
        assigned_to_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        created_by_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        expected_quantity integer NOT NULL CHECK (expected_quantity >= 0),
        expected_condition inventory_condition_enum NOT NULL,
        expected_location varchar(200) NOT NULL,
        actual_quantity integer NULL CHECK (actual_quantity IS NULL OR actual_quantity >= 0),
        actual_condition inventory_condition_enum NULL,
        actual_location varchar(200) NULL,
        status inventory_audit_status_enum NOT NULL DEFAULT 'open',
        due_date date NOT NULL,
        notes varchar(2000) NOT NULL DEFAULT '',
        completed_at timestamptz NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CHECK (
          (status = 'completed' AND completed_at IS NOT NULL AND actual_quantity IS NOT NULL)
          OR (status = 'open' AND completed_at IS NULL AND actual_quantity IS NULL)
        )
      )
    `);
    await queryRunner.query(`CREATE INDEX ix_inventory_audits_status_due_date ON inventory_audits (status, due_date)`);
    await queryRunner.query(`CREATE INDEX ix_inventory_audits_assignee_status ON inventory_audits (assigned_to_id, status)`);
    await queryRunner.query(`
      CREATE TABLE inventory_disposal_requests (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        item_id uuid NOT NULL REFERENCES inventory_items(id) ON DELETE RESTRICT,
        reason varchar(1000) NOT NULL CHECK (length(trim(reason)) > 0),
        status inventory_disposal_status_enum NOT NULL DEFAULT 'pending',
        requested_by_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        decided_by_id uuid NULL REFERENCES users(id) ON DELETE RESTRICT,
        decision_comment varchar(1000) NOT NULL DEFAULT '',
        decided_at timestamptz NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CHECK (
          (status = 'pending' AND decided_at IS NULL AND decided_by_id IS NULL)
          OR (status <> 'pending' AND decided_at IS NOT NULL AND decided_by_id IS NOT NULL)
        )
      )
    `);
    await queryRunner.query(`CREATE INDEX ix_inventory_disposal_requests_status_created ON inventory_disposal_requests (status, created_at DESC)`);
    await queryRunner.query(`CREATE UNIQUE INDEX uq_inventory_disposal_requests_pending_item ON inventory_disposal_requests (item_id) WHERE status = 'pending'`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE inventory_disposal_requests`);
    await queryRunner.query(`DROP TABLE inventory_audits`);
    await queryRunner.query(`DROP TABLE inventory_items`);
    await queryRunner.query(`DROP TYPE inventory_disposal_status_enum`);
    await queryRunner.query(`DROP TYPE inventory_audit_status_enum`);
    await queryRunner.query(`DROP TYPE inventory_item_status_enum`);
    await queryRunner.query(`DROP TYPE inventory_condition_enum`);
    await queryRunner.query(`DROP TYPE inventory_item_kind_enum`);
  }
}
