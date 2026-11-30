/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const test = require('node:test');
require('reflect-metadata');

const { FinanceService } = require('../dist/finance/finance.service');
const { ExpenseApproval } = require('../dist/database/entities/expense-approval.entity');
const { ExpenseRequest } = require('../dist/database/entities/expense-request.entity');

function createService(request) {
  const approvalUpdate = { update() { return this; }, set() { return this; }, where() { return this; }, execute: async () => ({ affected: 1 }) };
  const manager = {
    getRepository(entity) {
      if (entity === ExpenseRequest) {
        return {
          createQueryBuilder() {
            const builder = {
              leftJoinAndSelect() { return this; },
              setLock() { return this; },
              where() { return this; },
              getOne: async () => request,
            };
            return builder;
          },
          save: async (value) => value,
        };
      }
      if (entity === ExpenseApproval) {
        return {
          save: async (value) => value,
          createQueryBuilder: () => approvalUpdate,
        };
      }
      throw new Error(`Unexpected repository ${entity.name}`);
    },
  };
  const requests = { manager: { transaction: async (callback) => callback(manager) } };
  const audit = { record: async () => undefined };
  return new FinanceService({}, requests, {}, {}, {}, audit, {});
}

function pendingRequest() {
  return {
    id: 'request-1',
    category: 'Utilities',
    description: 'Monthly electricity',
    payee: 'Power provider',
    amount: '100.00',
    neededBy: '2026-12-01',
    status: 'pending',
    requestedById: 'requester-1',
    requestedBy: { id: 'requester-1', fullName: 'Requester', email: 'requester@example.invalid' },
    approvals: [
      { id: 'approval-1', leaderId: 'leader-1', decision: 'pending', leader: { id: 'leader-1', fullName: 'Leader One', email: 'one@example.invalid', role: 'elder' } },
      { id: 'approval-2', leaderId: 'leader-2', decision: 'pending', leader: { id: 'leader-2', fullName: 'Leader Two', email: 'two@example.invalid', role: 'deacon' } },
    ],
  };
}

test('expense requester cannot vote on their own request', async () => {
  const service = createService(pendingRequest());
  await assert.rejects(
    service.decideExpense('request-1', { decision: 'approved' }, { id: 'requester-1' }),
    /cannot approve or reject your own request/,
  );
});

test('one leader approval does not authorize payment until every assigned leader approves', async () => {
  const request = pendingRequest();
  const service = createService(request);
  const result = await service.decideExpense('request-1', { decision: 'approved' }, { id: 'leader-1' });

  assert.equal(result.status, 'pending');
  assert.equal(request.approvals[0].decision, 'approved');
});

test('unanimous leader approval authorizes the request', async () => {
  const request = pendingRequest();
  request.approvals[1].decision = 'approved';
  const service = createService(request);
  const result = await service.decideExpense('request-1', { decision: 'approved' }, { id: 'leader-1' });

  assert.equal(result.status, 'approved');
});

test('a rejection requires a reason and closes the request', async () => {
  const request = pendingRequest();
  const service = createService(request);
  await assert.rejects(
    service.decideExpense('request-1', { decision: 'rejected' }, { id: 'leader-1' }),
    /Add a reason/,
  );

  const result = await service.decideExpense('request-1', { decision: 'rejected', comment: 'Outside the approved budget' }, { id: 'leader-1' });
  assert.equal(result.status, 'rejected');
  assert.equal(result.approvals[0].decision, 'rejected');
});
