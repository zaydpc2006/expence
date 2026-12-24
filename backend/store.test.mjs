import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAvaltoStore } from './store.mjs';
import { handleAvaltoData } from './handler.mjs';

test('database adapter passes records as parameters', async () => {
  const calls = [];
  const store = createAvaltoStore({ query: async (sql, values) => {
    calls.push({ sql, values });
    return { rows: [{ value: { status: 'applied' } }] };
  } });
  const owner = '123e4567-e89b-12d3-a456-426614174000';
  const operation = { operationId: 'one', entity: 'wallet', action: 'create' };
  assert.deepEqual(await store.applyOperation(owner, operation), { status: 'applied' });
  assert.equal(calls[0].values[0], owner);
  assert.deepEqual(JSON.parse(calls[0].values[1]), operation);
  await assert.rejects(() => store.getSnapshot(''), /owner UUID/);
});

test('sync handler preserves conflicts and uses the supplied owner', async () => {
  let received;
  const store = { applyOperation: async (owner, operation) => {
    received = { owner, operation };
    return { status: 'conflict' };
  } };
  const response = await handleAvaltoData(new Request('https://example.test/sync', {
    method: 'POST', body: JSON.stringify({ entityId: 'a' }),
  }), 'trusted-owner', store);
  assert.equal(response.status, 409);
  assert.deepEqual(received, { owner: 'trusted-owner', operation: { entityId: 'a' } });
});
