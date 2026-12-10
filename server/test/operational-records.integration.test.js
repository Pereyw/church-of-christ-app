/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const test = require('node:test');
const { Pool } = require('pg');
require('dotenv').config();

test('graceflowTest migrations support durable operational records and payment safeguards', {
  skip: process.env.GRACEFLOW_TEST_DATABASE !== 'true',
}, async () => {
  assert.match(new URL(process.env.DATABASE_URL).pathname.toLowerCase(), /graceflowtest$/);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const client = await pool.connect();
  const savepoint = async (name, action) => {
    await client.query(`SAVEPOINT ${name}`);
    try {
      await action();
    } finally {
      await client.query(`ROLLBACK TO SAVEPOINT ${name}`);
      await client.query(`RELEASE SAVEPOINT ${name}`);
    }
  };

  try {
    await client.query('BEGIN');
    const migrations = await client.query(
      `SELECT name FROM migrations WHERE name = ANY($1::varchar[])`,
      [['FinanceApprovalsAndLeaders1761800000000', 'OperationalRecords1761900000000', 'AttendanceBreakdowns1762000000000', 'DeliveryAccountsAndCheckIn1762100000000', 'ChurchInventory1762200000000']],
    );
    assert.equal(migrations.rowCount, 5, 'approval, operational-record, attendance, account/check-in, and inventory migrations must be applied');

    const { rows: [user] } = await client.query(
      `INSERT INTO users (email, full_name, password_hash, role)
       VALUES ($1, 'Integration Test User', 'test-hash', 'administrator')
       RETURNING id`,
      [`integration-${randomUUID()}@example.invalid`],
    );

    const attendance = await client.query(
      `INSERT INTO attendance_records (service_id, service_date, count, recorded_by_id)
       VALUES ('sunday', '2026-11-01', 120, $1)
       RETURNING id`,
      [user.id],
    );
    await client.query(
      `INSERT INTO attendance_records (service_id, service_date, count, recorded_by_id)
       VALUES ('sunday', '2026-11-01', 123, $1)
       ON CONFLICT (service_id, service_date) DO UPDATE SET count = EXCLUDED.count`,
      [user.id],
    );
    const updatedAttendance = await client.query(
      `SELECT count FROM attendance_records WHERE id = $1`,
      [attendance.rows[0].id],
    );
    assert.equal(updatedAttendance.rows[0].count, 123, 'service/date re-entry must update one record');

    const service = await client.query(
      `INSERT INTO attendance_services (service_date, service_id, created_by_id)
       VALUES ('2026-11-01', 'sunday', $1) RETURNING id`,
      [user.id],
    );
    await client.query(
      `INSERT INTO attendance_check_ins (service_id, visitor_name, checked_in_by_id)
       VALUES ($1, 'Integration Visitor', $2)`,
      [service.rows[0].id, user.id],
    );
    await savepoint('invalid_visitor_checkin', async () => {
      await assert.rejects(client.query(
        `INSERT INTO attendance_check_ins (service_id, checked_in_by_id)
         VALUES ($1, $2)`,
        [service.rows[0].id, user.id],
      ));
    });

    await savepoint('invalid_attendance', async () => {
      await assert.rejects(client.query(
        `INSERT INTO attendance_records (service_id, service_date, count, recorded_by_id)
         VALUES ('wednesday', '2026-11-04', 10001, $1)`,
        [user.id],
      ));
    });

    await client.query(
      `INSERT INTO giving_records (fund, amount, received_date, payment_method, reference, recorded_by_id)
       VALUES ('Integration Test Fund', 12.50, '2026-11-03', 'cash', 'integration-check', $1)`,
      [user.id],
    );
    await client.query(
      `INSERT INTO financial_report_details (period_key, opening_balance, closing_cash, closing_bank, notes, reviewed_by_id)
       VALUES ('2099-01', 100, 25, 80, 'integration-check', $1)
       ON CONFLICT (period_key) DO UPDATE
         SET opening_balance = EXCLUDED.opening_balance,
             closing_cash = EXCLUDED.closing_cash,
             closing_bank = EXCLUDED.closing_bank,
             notes = EXCLUDED.notes,
             reviewed_by_id = EXCLUDED.reviewed_by_id`,
      [user.id],
    );

    const request = await client.query(
      `INSERT INTO expense_requests (category, description, payee, amount, needed_by, requested_by_id)
       VALUES ('Integration', 'Integration payment gate', 'Test payee', 1, '2099-01-01', $1)
       RETURNING id`,
      [user.id],
    );
    await savepoint('unapproved_payment', async () => {
      await assert.rejects(client.query(
        `UPDATE expense_requests SET status = 'paid' WHERE id = $1`,
        [request.rows[0].id],
      ));
    });
  } finally {
    await client.query('ROLLBACK').catch(() => undefined);
    client.release();
    await pool.end();
  }
});
