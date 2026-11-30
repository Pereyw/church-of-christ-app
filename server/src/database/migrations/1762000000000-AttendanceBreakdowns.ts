import { MigrationInterface, QueryRunner } from 'typeorm';

export class AttendanceBreakdowns1762000000000 implements MigrationInterface {
  name = 'AttendanceBreakdowns1762000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE attendance_records ADD COLUMN in_person jsonb NULL`);
    await queryRunner.query(`ALTER TABLE attendance_records ADD COLUMN zoom jsonb NULL`);
    await queryRunner.query(`
      ALTER TABLE attendance_records
      ADD CONSTRAINT ck_attendance_breakdown_counts
      CHECK (
        (in_person IS NULL AND zoom IS NULL)
        OR (
          in_person IS NOT NULL AND zoom IS NOT NULL
          AND jsonb_typeof(in_person) = 'object'
          AND jsonb_typeof(zoom) = 'object'
          AND COALESCE((in_person->>'men')::integer, -1) BETWEEN 0 AND 10000
          AND COALESCE((in_person->>'women')::integer, -1) BETWEEN 0 AND 10000
          AND COALESCE((in_person->>'children')::integer, -1) BETWEEN 0 AND 10000
          AND COALESCE((in_person->>'visitors')::integer, -1) BETWEEN 0 AND 10000
          AND COALESCE((zoom->>'men')::integer, -1) BETWEEN 0 AND 10000
          AND COALESCE((zoom->>'women')::integer, -1) BETWEEN 0 AND 10000
          AND COALESCE((zoom->>'children')::integer, -1) BETWEEN 0 AND 10000
          AND COALESCE((zoom->>'visitors')::integer, -1) BETWEEN 0 AND 10000
          AND (in_person->>'visitors')::integer <= (in_person->>'men')::integer + (in_person->>'women')::integer + (in_person->>'children')::integer
          AND (zoom->>'visitors')::integer <= (zoom->>'men')::integer + (zoom->>'women')::integer + (zoom->>'children')::integer
          AND count = (in_person->>'men')::integer + (in_person->>'women')::integer + (in_person->>'children')::integer
            + (zoom->>'men')::integer + (zoom->>'women')::integer + (zoom->>'children')::integer
        )
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE attendance_records DROP CONSTRAINT ck_attendance_breakdown_counts`);
    await queryRunner.query(`ALTER TABLE attendance_records DROP COLUMN zoom`);
    await queryRunner.query(`ALTER TABLE attendance_records DROP COLUMN in_person`);
  }
}
