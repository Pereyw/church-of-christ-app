/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const test = require('node:test');
require('reflect-metadata');

const { MembersService } = require('../dist/members/members.service');
const { Household } = require('../dist/database/entities/household.entity');
const { Member } = require('../dist/database/entities/member.entity');

test('a household with members cannot be deleted', async () => {
  let removed = false;
  const household = { id: 'household-1', name: 'Test household' };
  const manager = {
    getRepository(entity) {
      if (entity === Household) return {
        findOne: async () => household,
        remove: async () => { removed = true; },
      };
      if (entity === Member) return { countBy: async () => 1 };
      throw new Error(`Unexpected repository ${entity.name}`);
    },
  };
  const dataSource = { transaction: async (callback) => callback(manager) };
  const service = new MembersService({}, {}, {}, {}, { record: async () => undefined }, dataSource);

  await assert.rejects(service.removeHousehold('household-1', { id: 'admin-1' }), /Move household members/);
  assert.equal(removed, false);
});
