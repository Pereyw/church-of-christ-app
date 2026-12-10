/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const test = require('node:test');
const { resetAdminPassword } = require('../dist/scripts/reset-admin-password');
const { AccountToken } = require('../dist/database/entities/account-token.entity');
const { AuditLog } = require('../dist/database/entities/audit-log.entity');
const { RefreshSession } = require('../dist/database/entities/refresh-session.entity');
const { User } = require('../dist/database/entities/user.entity');

function createHarness(user) {
  const writes = { user: null, sessions: [], tokens: [], audit: null };
  const queryBuilder = (updates) => ({
    update() { return this; },
    set(value) { updates.push(value); return this; },
    where() { return this; },
    execute: async () => ({ affected: 1 }),
  });
  const repositories = new Map([
    [User, {
      createQueryBuilder() {
        const builder = {
          setLock() { return builder; },
          where() { return builder; },
          andWhere() { return builder; },
          getOne: async () => user,
        };
        return builder;
      },
      save: async (value) => { writes.user = value; return value; },
    }],
    [RefreshSession, { createQueryBuilder: () => queryBuilder(writes.sessions) }],
    [AccountToken, { createQueryBuilder: () => queryBuilder(writes.tokens) }],
    [AuditLog, { save: async (value) => { writes.audit = value; return value; } }],
  ]);
  const manager = {
    query: async () => undefined,
    getRepository: (entity) => repositories.get(entity),
  };
  const dataSource = { transaction: async (callback) => callback(manager) };
  return { dataSource, writes };
}

test('resets an active administrator password and revokes existing credentials', async () => {
  const user = { id: 'admin-1', passwordHash: 'old-hash', mustChangePassword: true };
  const { dataSource, writes } = createHarness(user);

  await resetAdminPassword(dataSource, ' ADMIN@example.com ', 'a-new-secret-password', {
    hash: async (password) => `hashed:${password}`,
  });

  assert.equal(writes.user.passwordHash, 'hashed:a-new-secret-password');
  assert.equal(writes.user.mustChangePassword, false);
  assert.ok(writes.sessions[0].revokedAt instanceof Date);
  assert.ok(writes.tokens[0].consumedAt instanceof Date);
  assert.equal(writes.audit.action, 'auth.password.reset.local_cli');
});

test('rejects invalid email and short passwords before opening a transaction', async () => {
  let transactionStarted = false;
  const dataSource = { transaction: async () => { transactionStarted = true; } };
  const hasher = { hash: async () => 'unused' };

  await assert.rejects(resetAdminPassword(dataSource, 'not-an-email', 'a-long-enough-password', hasher), /valid administrator email/);
  await assert.rejects(resetAdminPassword(dataSource, 'admin@example.com', 'short', hasher), /between 16 and 256 characters/);
  assert.equal(transactionStarted, false);
});

test('does not reset an account when no matching active administrator exists', async () => {
  const { dataSource, writes } = createHarness(null);

  await assert.rejects(
    resetAdminPassword(dataSource, 'admin@example.com', 'a-new-secret-password', {
      hash: async () => 'should-not-be-used',
    }),
    /No active administrator matches that email/,
  );
  assert.equal(writes.user, null);
});
