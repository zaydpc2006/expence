import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { createAvaltoStore } from './store.mjs';

const { PGlite } = await import(process.env.PGLITE_MODULE
  ? pathToFileURL(process.env.PGLITE_MODULE).href : '@electric-sql/pglite');
const db = new PGlite();
const owner = '123e4567-e89b-12d3-a456-426614174000';
try {
  await db.exec('create schema auth; create table auth.users(id uuid primary key);');
  await db.query('insert into auth.users(id) values ($1)', [owner]);
  await db.exec(await readFile(new URL('../supabase/migrations/20261218000100_avalto_data.sql', import.meta.url), 'utf8'));
  const store = createAvaltoStore(db);
  const wallet = { id: 'cash', name: 'Cash', type: 'Cash', currency: 'MAD', openingBalance: 100 };
  const create = { operationId: 'op1', entity: 'wallet', entityId: 'cash', action: 'create', payload: { record: wallet }, attempts: 0, state: 'pending' };
  assert.equal((await store.applyOperation(owner, create)).status, 'applied');
  assert.equal((await store.applyOperation(owner, { ...create, attempts: 2, lastError: 'retry' })).status, 'applied');
  const update = { operationId: 'op2', entity: 'wallet', entityId: 'cash', action: 'update', payload: { record: { ...wallet, name: 'Pocket' }, baseSnapshot: wallet } };
  assert.equal((await store.applyOperation(owner, update)).status, 'applied');
  const stale = { ...update, operationId: 'op3', payload: { record: { ...wallet, name: 'Other' }, baseSnapshot: wallet } };
  assert.equal((await store.applyOperation(owner, stale)).status, 'conflict');
  assert.equal((await store.getSnapshot(owner))[0].data.name, 'Pocket');
  const deletion = { operationId: 'op4', entity: 'wallet', entityId: 'cash', action: 'delete', payload: { ...wallet, name: 'Pocket' } };
  assert.equal((await store.applyOperation(owner, deletion)).status, 'applied');
  assert.deepEqual(await store.getSnapshot(owner), []);
  const other = '123e4567-e89b-12d3-a456-426614174001';
  await db.query('insert into auth.users(id) values ($1)', [other]);
  const date = '2026-12-18T12:00:00.000Z';
  const records = [
    { entity: 'wallet', entityId: 'cash', data: wallet },
    { entity: 'transaction', entityId: 'tx', data: { id: 'tx', title: 'Lunch', kind: 'expense', amount: 35, currency: 'MAD', date, category: 'Food', wallet: 'Cash' } },
    { entity: 'budget', entityId: 'b', data: { id: 'b', category: 'Food', limit: 500, currency: 'MAD' } },
    { entity: 'recurring', entityId: 'r', data: { id: 'r', title: 'Rent', category: 'Bills', amount: 100, currency: 'MAD', dueDay: 1, frequency: 'Monthly', active: true } },
    { entity: 'salary-distribution', entityId: 'salary-plan', data: { income: 8000, currency: 'MAD', allocations: [{ id: 'save', label: 'Savings', percentage: 20 }] } },
    { entity: 'salary-distribution', entityId: 'salary-tx', data: { id: 'salary-tx', transactionId: 'salary-tx', income: 8000, currency: 'MAD', date, allocations: [] } },
  ];
  assert.equal(await store.importSnapshot(other, records), 6);
  assert.equal((await store.getSnapshot(other)).length, 6);
  assert.equal((await db.query('select amount from avalto.transactions where owner_id = $1', [other])).rows[0].amount, '35');
  await assert.rejects(() => store.importSnapshot(other, records), /already has records/);
  console.log('SQL migration, sync, retries, conflicts and deletion passed.');
} finally { await db.close(); }
