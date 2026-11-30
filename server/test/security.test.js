/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const test = require('node:test');
require('reflect-metadata');

const { ConfigService } = require('@nestjs/config');
const { ContactEncryptionService } = require('../dist/security/contact-encryption.service');
const { PasswordHasher } = require('../dist/auth/password-hasher');

test('contact encryption round-trips and does not store plaintext', () => {
  const service = new ContactEncryptionService(new ConfigService({
    CONTACT_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
  }));
  const ciphertext = service.encrypt('+233240000000');

  assert.ok(ciphertext);
  assert.notEqual(ciphertext.toString('utf8'), '+233240000000');
  assert.equal(service.decrypt(ciphertext), '+233240000000');
  assert.equal(service.encrypt('  '), null);
});

test('contact encryption rejects tampered ciphertext', () => {
  const service = new ContactEncryptionService(new ConfigService({
    CONTACT_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
  }));
  const ciphertext = service.encrypt('member@example.org');
  ciphertext[ciphertext.length - 1] ^= 1;

  assert.throws(() => service.decrypt(ciphertext));
});

test('password hasher verifies the right password and rejects wrong passwords', async () => {
  const service = new PasswordHasher();
  const hash = await service.hash('A sufficiently long test password!');

  assert.notEqual(hash, 'A sufficiently long test password!');
  assert.equal(await service.verify('A sufficiently long test password!', hash), true);
  assert.equal(await service.verify('wrong password', hash), false);
  assert.equal(await service.verify('anything', 'invalid'), false);
});