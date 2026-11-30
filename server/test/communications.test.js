/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const test = require('node:test');
require('reflect-metadata');

const { CommunicationsService } = require('../dist/communications/communications.service');
const { Broadcast } = require('../dist/database/entities/broadcast.entity');
const { BroadcastRecipient } = require('../dist/database/entities/broadcast-recipient.entity');
const { Member } = require('../dist/database/entities/member.entity');
const { MemberChannelConsent } = require('../dist/database/entities/member-channel-consent.entity');
const { ServiceUnavailableException } = require('@nestjs/common');

function createService(members, consentEvents) {
  let sequence = 0;
  const repositoryFor = (entity) => {
    if (entity === Member) {
      return {
        createQueryBuilder() {
          return {
            addSelect() { return this; },
            where() { return this; },
            andWhere() { return this; },
            getMany: async () => members,
          };
        },
      };
    }
    if (entity === MemberChannelConsent) return { find: async () => consentEvents };
    if (entity === Broadcast) return {
      create: (record) => record,
      save: async (record) => ({ id: 'broadcast-1', createdAt: new Date(), ...record }),
    };
    if (entity === BroadcastRecipient) return {
      create: (recipient) => recipient,
      save: async (recipients) => recipients.map((recipient) => ({ id: `recipient-${++sequence}`, ...recipient })),
    };
    throw new Error(`Unexpected repository ${entity.name}`);
  };
  const manager = { getRepository: repositoryFor };
  const broadcasts = { manager: { transaction: async (callback) => callback(manager) } };
  const audit = { record: async () => undefined };
  return new CommunicationsService(
    broadcasts,
    {},
    {},
    {},
    audit,
    {},
    {},
  );
}

test('broadcast queue snapshots only members with current channel consent and an address', async () => {
  const members = [
    { id: 'opted-out', status: 'active', phoneCiphertext: Buffer.from('encrypted') },
    { id: 'missing-phone', status: 'active', phoneCiphertext: null },
    { id: 'email-member', status: 'new_here', emailCiphertext: Buffer.from('encrypted') },
  ];
  const consentEvents = [
    { memberId: 'opted-out', channel: 'whatsapp', decision: 'opted_out' },
    { memberId: 'opted-out', channel: 'whatsapp', decision: 'opted_in' },
    { memberId: 'missing-phone', channel: 'sms', decision: 'opted_in' },
    { memberId: 'email-member', channel: 'email', decision: 'opted_in' },
  ];
  const service = createService(members, consentEvents);
  const result = await service.create({
    title: 'Sunday program',
    body: 'Join us this Sunday.',
    kind: 'weekly_program',
    audienceType: 'all',
    channels: ['whatsapp', 'sms', 'email'],
  }, { id: 'admin-1' });

  assert.equal(result.status, 'queued');
  assert.equal(result.recipientCount, 1);
  assert.deepEqual(result.channels, ['email']);
  assert.deepEqual(result.recipientsByChannel, { email: 1 });
});

function createDispatchService(consent, sendEmail) {
  const member = { id: 'member-1', emailCiphertext: Buffer.from('encrypted-email') };
  const broadcast = {
    id: '550e8400-e29b-41d4-a716-446655440000',
    title: 'Sunday program',
    body: 'Join us this Sunday.',
    status: 'queued',
    createdBy: '550e8400-e29b-41d4-a716-446655440001',
  };
  const recipient = {
    id: 'recipient-1',
    broadcastId: broadcast.id,
    memberId: member.id,
    member,
    channel: 'email',
    status: 'queued',
    attemptCount: 0,
    failureReason: null,
    providerMessageId: null,
    sentAt: null,
  };
  const recipientRepository = {
    createQueryBuilder() {
      return {
        leftJoinAndSelect() { return this; },
        addSelect() { return this; },
        where() { return this; },
        orderBy() { return this; },
        getMany: async () => recipient.status === 'queued' ? [recipient] : [],
      };
    },
    save: async (value) => value,
    findBy: async () => [recipient],
  };
  let claimed = false;
  const broadcastRepository = {
    createQueryBuilder() {
      return {
        setLock() { return this; },
        where() { return this; },
        orderBy() { return this; },
        getOne: async () => {
          if (claimed || broadcast.status !== 'queued') return null;
          claimed = true;
          return broadcast;
        },
      };
    },
    save: async (value) => value,
    findOneByOrFail: async () => broadcast,
  };
  const manager = {
    getRepository(entity) {
      if (entity === Broadcast) return broadcastRepository;
      if (entity === BroadcastRecipient) return recipientRepository;
      throw new Error(`Unexpected repository ${entity.name}`);
    },
  };
  const broadcasts = { manager: { transaction: async (callback) => callback(manager) } };
  const consents = { findOne: async () => consent };
  const audit = { record: async () => undefined };
  const notifications = { sendEmail };
  const encryption = { decrypt: () => 'member@example.invalid' };
  return {
    service: new CommunicationsService(broadcasts, recipientRepository, {}, consents, audit, encryption, notifications),
    broadcast,
    recipient,
  };
}

test('dispatcher sends only still-consented recipients and records provider acceptance', async () => {
  let calls = 0;
  const fixture = createDispatchService(
    { decision: 'opted_in' },
    async () => { calls += 1; return 'provider-message-1'; },
  );
  await fixture.service.dispatchDue();
  assert.equal(calls, 1);
  assert.equal(fixture.recipient.status, 'sent');
  assert.equal(fixture.recipient.providerMessageId, 'provider-message-1');
  assert.equal(fixture.recipient.attemptCount, 1);
  assert.equal(fixture.broadcast.status, 'completed');
});

test('dispatcher honors a later opt-out without contacting the provider', async () => {
  let calls = 0;
  const fixture = createDispatchService(
    { decision: 'opted_out' },
    async () => { calls += 1; return 'provider-message-1'; },
  );
  await fixture.service.dispatchDue();
  assert.equal(calls, 0);
  assert.equal(fixture.recipient.status, 'cancelled');
  assert.equal(fixture.broadcast.status, 'completed');
});

test('dispatcher stores provider failures for administrator retry', async () => {
  const fixture = createDispatchService(
    { decision: 'opted_in' },
    async () => { throw new ServiceUnavailableException('provider not configured'); },
  );
  await fixture.service.dispatchDue();
  assert.equal(fixture.recipient.status, 'failed');
  assert.match(fixture.recipient.failureReason, /provider not configured/);
  assert.equal(fixture.broadcast.status, 'failed');
});
