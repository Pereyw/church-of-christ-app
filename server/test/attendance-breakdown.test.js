/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const test = require('node:test');
const { AttendanceService } = require('../dist/attendance/attendance.service');

const actor = { id: 'user-1' };
const baseAttendance = {
  serviceId: 'sunday',
  date: '2026-11-22',
  count: 11,
  inPerson: { men: 4, women: 2, children: 3, visitors: 1 },
  zoom: { men: 2, women: 0, children: 0, visitors: 0 },
};

function createService() {
  let saved;
  const repository = {
    findOneBy: async () => null,
    upsert: async (record) => { saved = record; },
    findOneByOrFail: async () => ({
      id: 'attendance-1',
      createdAt: new Date('2026-11-22T12:00:00Z'),
      updatedAt: new Date('2026-11-22T12:00:00Z'),
      ...saved,
    }),
  };
  const records = {
    manager: { transaction: async (callback) => callback({ getRepository: () => repository }) },
  };
  const audit = { record: async () => undefined };
  return new AttendanceService(records, {}, {}, {}, {}, audit);
}

test('attendance breakdown excludes visitors from the total and persists service channels', async () => {
  const result = await createService().record(baseAttendance, actor);
  assert.equal(result.count, 11);
  assert.deepEqual(result.inPerson, baseAttendance.inPerson);
  assert.deepEqual(result.zoom, baseAttendance.zoom);
});

test('attendance breakdown rejects visitors outside the group counts', async () => {
  await assert.rejects(
    createService().record({
      ...baseAttendance,
      inPerson: { ...baseAttendance.inPerson, visitors: 10 },
    }, actor),
    /Visitors must be included/,
  );
});

test('attendance breakdown rejects a total that does not match the channel counts', async () => {
  await assert.rejects(
    createService().record({ ...baseAttendance, count: 12 }, actor),
    /Total attendance must equal/,
  );
});
