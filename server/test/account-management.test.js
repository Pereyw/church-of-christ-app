/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const test = require('node:test');
const { AccountService } = require('../dist/auth/account.service');
const { AccountToken } = require('../dist/database/entities/account-token.entity');
const { ExpenseApproval } = require('../dist/database/entities/expense-approval.entity');
const { RefreshSession } = require('../dist/database/entities/refresh-session.entity');
const { User } = require('../dist/database/entities/user.entity');

function createService(user, activeAdminCount, pendingApprovalCount = 0) {
  const sessionUpdates = [];
  const calls = [];
  const approvalRepository = { countBy: async () => pendingApprovalCount };
  const tokenRepository = {
    createQueryBuilder() {
      return {
        update() { return this; },
        set() { return this; },
        where() { return this; },
        execute: async () => ({ affected: 0 }),
      };
    },
  };
  const userRepository = {
    createQueryBuilder() {
      return {
        setLock() { return this; },
        where() { return this; },
        getOne: async () => user,
      };
    },
    countBy: async () => activeAdminCount,
    save: async (value) => value,
  };
  const sessionRepository = {
    createQueryBuilder() {
      return {
        update() { return this; },
        set(value) { sessionUpdates.push(value); return this; },
        where() { return this; },
        execute: async () => ({ affected: 1 }),
      };
    },
  };
  const manager = {
    query: async (...args) => { calls.push(args); },
    getRepository(entity) {
      if (entity === User) return userRepository;
      if (entity === RefreshSession) return sessionRepository;
      if (entity === ExpenseApproval) return approvalRepository;
      if (entity === AccountToken) return tokenRepository;
      throw new Error(`Unexpected repository ${entity.name}`);
    },
  };
  const dataSource = { transaction: async (callback) => callback(manager) };
  const audit = { record: async () => undefined };
  return {
    service: new AccountService({}, {}, {}, {}, {}, {}, dataSource, audit),
    calls,
    sessionUpdates,
  };
}

test('administrator cannot demote their own account', async () => {
  const { service } = createService({ id: 'admin-1', role: 'administrator', isActive: true }, 2);
  await assert.rejects(
    service.updateRole('admin-1', 'elder', { id: 'admin-1' }),
    /cannot change your own role/,
  );
});

test('the last active administrator cannot be demoted', async () => {
  const { service } = createService({ id: 'admin-1', role: 'administrator', isActive: true }, 1);
  await assert.rejects(
    service.updateRole('admin-1', 'elder', { id: 'admin-2' }),
    /last active administrator cannot be demoted/,
  );
});

test('the last active administrator cannot be deactivated', async () => {
  const { service } = createService({ id: 'admin-1', role: 'administrator', isActive: true }, 1);
  await assert.rejects(
    service.updateActive('admin-1', false, { id: 'admin-2' }),
    /last active administrator cannot be deactivated/,
  );
});

test('deactivation revokes active sessions', async () => {
  const { service, sessionUpdates } = createService({ id: 'leader-1', role: 'elder', isActive: true }, 1);
  const result = await service.updateActive('leader-1', false, { id: 'admin-1' });
  assert.equal(result.isActive, false);
  assert.equal(sessionUpdates.length, 1);
  assert.ok(sessionUpdates[0].revokedAt instanceof Date);
});

test('leader role and access cannot be removed while expense approvals are pending', async () => {
  const { service: roleService } = createService({ id: 'leader-1', role: 'elder', isActive: true }, 1, 1);
  await assert.rejects(
    roleService.updateRole('leader-1', 'member', { id: 'admin-1' }),
    /pending expense approvals/,
  );
  const { service: activeService } = createService({ id: 'leader-1', role: 'elder', isActive: true }, 1, 1);
  await assert.rejects(
    activeService.updateActive('leader-1', false, { id: 'admin-1' }),
    /pending expense approvals/,
  );
});
