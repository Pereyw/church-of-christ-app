/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const test = require('node:test');
const { AccountService } = require('../dist/auth/account.service');
const { AccountToken } = require('../dist/database/entities/account-token.entity');
const { User } = require('../dist/database/entities/user.entity');

function createInvitationService(rawToken) {
  const token = {
    id: 'token-1',
    userId: 'user-1',
    purpose: 'invitation',
    tokenHash: createHash('sha256').update(rawToken).digest('hex'),
    expiresAt: new Date(Date.now() + 60_000),
    consumedAt: null,
  };
  const user = { id: 'user-1', isActive: false, mustChangePassword: true };
  const tokenRepository = {
    createQueryBuilder() {
      return {
        addSelect() { return this; },
        setLock() { return this; },
        where(_condition, params) { this.hash = params.hash; this.purpose = params.purpose; return this; },
        getOne: async function () {
          return token.consumedAt || token.tokenHash !== this.hash || token.purpose !== this.purpose || token.expiresAt <= new Date()
            ? null
            : token;
        },
      };
    },
    save: async (value) => value,
  };
  const userRepository = {
    createQueryBuilder() {
      return {
        setLock() { return this; },
        where() { return this; },
        getOne: async () => user,
      };
    },
    save: async (value) => value,
  };
  const manager = {
    getRepository(entity) {
      if (entity === AccountToken) return tokenRepository;
      if (entity === User) return userRepository;
      throw new Error(`Unexpected repository ${entity.name}`);
    },
  };
  const dataSource = { transaction: async (callback) => callback(manager) };
  const service = new AccountService({}, {}, {}, { hash: async () => 'new-password-hash' }, {}, {}, dataSource, { record: async () => undefined });
  return { service, token, user };
}

test('invitation tokens are stored as hashes and accepted once', async () => {
  const rawToken = 'single-use-invitation-token-which-is-never-stored';
  const { service, token, user } = createInvitationService(rawToken);
  assert.notEqual(token.tokenHash, rawToken);
  await service.acceptInvitation(rawToken, 'ValidPassword123');
  assert.ok(token.consumedAt instanceof Date);
  assert.equal(user.isActive, true);
  assert.equal(user.mustChangePassword, false);
  await assert.rejects(service.acceptInvitation(rawToken, 'ValidPassword123'), /invalid or expired/);
});

test('expired invitation tokens cannot be consumed', async () => {
  const { service, token } = createInvitationService('expired-invitation-token');
  token.expiresAt = new Date(Date.now() - 1);
  await assert.rejects(service.acceptInvitation('expired-invitation-token', 'ValidPassword123'), /invalid or expired/);
});

test('password recovery returns the same response for an unknown account', async () => {
  const service = new AccountService(
    { findOneBy: async () => null },
    {},
    {},
    {},
    {},
    {},
    {},
    {},
  );
  assert.deepEqual(await service.requestPasswordReset('unknown@example.invalid'), { success: true });
});

test('administrator invitations create inactive users and email a hashed single-use token', async () => {
  const { randomUUID } = require('node:crypto');
  let savedUser;
  let savedToken;
  let sentEmail;
  const users = {
    exist: async () => false,
  };
  const tokenRows = {
    create: (value) => value,
    save: async (value) => {
      savedToken = { ...value, id: randomUUID() };
      return savedToken;
    },
  };
  const userRows = {
    create: (value) => value,
    save: async (value) => {
      savedUser = { ...value, id: randomUUID(), createdAt: new Date() };
      return savedUser;
    },
  };
  const manager = {
    getRepository(entity) {
      if (entity === AccountToken) return tokenRows;
      if (entity === User) return userRows;
      throw new Error(`Unexpected repository ${entity.name}`);
    },
  };
  const service = new AccountService(
    users,
    {},
    {},
    { hash: async () => 'random-password-hash' },
    { sendEmail: async (message) => { sentEmail = message; return 'email-1'; } },
    { get: () => 'https://graceflow.example' },
    { transaction: async (callback) => callback(manager) },
    { record: async () => undefined },
  );
  const result = await service.invite({
    email: ' New.User@example.invalid ',
    fullName: 'New User',
    role: 'member',
  }, { id: '550e8400-e29b-41d4-a716-446655440001' });

  assert.equal(result.email, 'new.user@example.invalid');
  assert.equal(savedUser.isActive, false);
  assert.equal(savedUser.mustChangePassword, true);
  assert.equal(savedToken.purpose, 'invitation');
  const link = new URL(sentEmail.text.match(/https:\/\/\S+/)[0]);
  const rawToken = link.searchParams.get('token');
  assert.ok(rawToken);
  assert.equal(savedToken.tokenHash, createHash('sha256').update(rawToken).digest('hex'));
  assert.equal(sentEmail.idempotencyKey, `account-${savedToken.id}`);
});
