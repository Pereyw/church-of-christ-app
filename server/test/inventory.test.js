/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const test = require('node:test');
require('reflect-metadata');

const { InventoryService } = require('../dist/inventory/inventory.service');
const { InventoryAudit } = require('../dist/database/entities/inventory-audit.entity');
const { InventoryDisposalRequest } = require('../dist/database/entities/inventory-disposal-request.entity');
const { InventoryItem } = require('../dist/database/entities/inventory-item.entity');

function makeService({ auditRecord, disposalRequest } = {}) {
  const savedItems = [];
  const auditEntries = [];
  const itemRepository = {
    save: async (item) => {
      savedItems.push(item);
      return item;
    },
  };
  const auditRepository = {
    createQueryBuilder() {
      return {
        leftJoinAndSelect() { return this; },
        setLock() { return this; },
        where() { return this; },
        getOne: async () => auditRecord,
      };
    },
    save: async (record) => record,
  };
  const disposalRepository = {
    createQueryBuilder() {
      return {
        leftJoinAndSelect() { return this; },
        setLock() { return this; },
        where() { return this; },
        getOne: async () => disposalRequest,
      };
    },
    save: async (request) => request,
  };
  const manager = {
    getRepository(entity) {
      if (entity === InventoryItem) return itemRepository;
      if (entity === InventoryAudit) return auditRepository;
      if (entity === InventoryDisposalRequest) return disposalRepository;
      throw new Error(`Unexpected repository ${entity.name}`);
    },
  };
  const transaction = { transaction: async (callback) => callback(manager) };
  const service = new InventoryService(
    { manager: transaction },
    { ...auditRepository, manager: transaction },
    { ...disposalRepository, manager: transaction },
    {},
    { record: async (entry) => auditEntries.push(entry) },
  );
  return { service, savedItems, auditEntries };
}

test('asset records reject quantities other than one', async () => {
  const { service } = makeService();
  await assert.rejects(
    service.createItem({ kind: 'asset', quantity: 2 }, { id: 'admin-1' }),
    /Each asset record represents one physical asset/,
  );
});

test('only the assigned auditor or an administrator can complete an audit', async () => {
  const auditRecord = {
    id: 'audit-1',
    itemId: 'item-1',
    item: { id: 'item-1', kind: 'supply' },
    assignedToId: 'assigned-auditor',
    status: 'open',
  };
  const { service } = makeService({ auditRecord });

  await assert.rejects(
    service.completeAudit('audit-1', { actualQuantity: 4 }, { id: 'other-staff', role: 'elder' }),
    /Only the assigned auditor or an administrator/,
  );
});

test('elder approval retires the asset and non-elders cannot decide write-offs', async () => {
  const disposalRequest = {
    id: 'disposal-1',
    itemId: 'item-1',
    item: { id: 'item-1', kind: 'asset', name: 'Projector', assetTag: 'AV-1', status: 'active' },
    status: 'pending',
    reason: 'Beyond repair',
    requestedBy: { fullName: 'Administrator' },
  };
  const { service, savedItems } = makeService({ disposalRequest });

  await assert.rejects(
    service.decideDisposal('disposal-1', { decision: 'approved' }, { id: 'admin-1', role: 'administrator' }),
    /Only an elder can approve or reject/,
  );
  const result = await service.decideDisposal(
    'disposal-1',
    { decision: 'approved', comment: 'Reviewed and approved' },
    { id: 'elder-1', role: 'elder', name: 'Elder' },
  );

  assert.equal(result.status, 'approved');
  assert.equal(disposalRequest.item.status, 'retired');
  assert.equal(savedItems[0], disposalRequest.item);
});
