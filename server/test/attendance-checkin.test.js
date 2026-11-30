/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const test = require('node:test');
const { AttendanceService } = require('../dist/attendance/attendance.service');
const { AttendanceCheckIn } = require('../dist/database/entities/attendance-check-in.entity');
const { MemberGuardian } = require('../dist/database/entities/member-guardian.entity');
const { Member } = require('../dist/database/entities/member.entity');

const actor = { id: 'user-1' };

function createCheckOutService(record, guardianRows) {
  const savedRecords = [];
  const checkInRepository = {
    createQueryBuilder() {
      return {
        setLock() { return this; },
        leftJoinAndSelect() { return this; },
        where() { return this; },
        getOne: async () => record,
      };
    },
    save: async (value) => { savedRecords.push(value); return value; },
  };
  const guardianRepository = { find: async () => guardianRows };
  const manager = {
    getRepository(entity) {
      if (entity === AttendanceCheckIn) return checkInRepository;
      if (entity === MemberGuardian) return guardianRepository;
      throw new Error(`Unexpected repository ${entity.name}`);
    },
  };
  const checkIns = { manager: { transaction: async (callback) => callback(manager) } };
  const audit = { record: async () => undefined };
  return {
    service: new AttendanceService({}, checkIns, {}, {}, {}, audit),
    savedRecords,
  };
}

test('a member with authorized guardians cannot be checked out without selecting one', async () => {
  const record = { id: 'check-in-1', memberId: 'child-1', checkedOutAt: null, member: { id: 'child-1' } };
  const { service, savedRecords } = createCheckOutService(record, [
    { guardianMemberId: 'guardian-1', guardian: { id: 'guardian-1', fullName: 'Guardian One' } },
  ]);
  await assert.rejects(service.checkOut(record.id, {}, actor), /Select an authorized guardian/);
  assert.equal(savedRecords.length, 0);
});

test('check-out rejects a person who is not in the authorized guardian list', async () => {
  const record = { id: 'check-in-1', memberId: 'child-1', checkedOutAt: null, member: { id: 'child-1' } };
  const { service, savedRecords } = createCheckOutService(record, [
    { guardianMemberId: 'guardian-1', guardian: { id: 'guardian-1', fullName: 'Guardian One' } },
  ]);
  await assert.rejects(service.checkOut(record.id, { guardianMemberId: 'other-1' }, actor), /not an authorized guardian/);
  assert.equal(savedRecords.length, 0);
});

test('valid authorized guardian is recorded as the pickup contact', async () => {
  const record = { id: 'check-in-1', memberId: 'child-1', checkedOutAt: null, member: { id: 'child-1' } };
  const guardian = { id: 'guardian-1', fullName: 'Guardian One' };
  const { service, savedRecords } = createCheckOutService(record, [
    { guardianMemberId: guardian.id, guardian },
  ]);
  const result = await service.checkOut(record.id, { guardianMemberId: guardian.id }, actor);
  assert.equal(savedRecords[0].pickedUpByMemberId, guardian.id);
  assert.equal(result.pickedUpByName, guardian.fullName);
});

test('members cannot authorize a pickup contact from another household', async () => {
  const memberRepository = {
    findOneBy: async ({ id }) => id === 'child-1'
      ? { id, status: 'active', householdId: 'home-1' }
      : { id, status: 'active', householdId: 'home-2' },
  };
  const manager = { getRepository: (entity) => {
    if (entity === Member) return memberRepository;
    throw new Error(`Unexpected repository ${entity.name}`);
  } };
  const guardians = { manager: { transaction: async (callback) => callback(manager) } };
  const service = new AttendanceService({}, {}, {}, guardians, {}, { record: async () => undefined });
  await assert.rejects(service.addGuardian('child-1', 'guardian-1', actor), /same household/);
});
