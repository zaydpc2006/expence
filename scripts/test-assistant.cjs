const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
const store = new Map();
let failWrites = false;
let modelPlan = null;
const storage = {
  getItem: async (key) => store.get(key) ?? null,
  setItem: async (key, value) => { if (failWrites) throw new Error('Storage unavailable'); store.set(key, value); },
};
const events = { emit() {}, addListener() { return { remove() {} }; } };
const originalLoad = Module._load;
Module._load = function (name, parent, isMain) {
  if (name === '@react-native-async-storage/async-storage') return { __esModule: true, default: storage };
  if (name === 'react-native') return { DeviceEventEmitter: events };
  if (name === './localAssistant') return {
    getModelStatus: () => ({ downloaded: !!modelPlan }),
    planWithModel: async () => modelPlan,
    converseWithModel: async () => 'Conversation reply',
  };
  return originalLoad.call(this, name, parent, isMain);
};
require.extensions['.ts'] = (module, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } });
  module._compile(output.outputText, filename);
};
const { runConversation, confirmConversation } = require('../utils/assistantConversation.ts');
const { getTransactions } = require('../utils/ledger.ts');
const { getWallets, saveWallet, getBudgets, getSalaryDistributions } = require('../utils/finance.ts');
const { enqueueSyncOperation, getSyncQueue, synchronizeQueue } = require('../utils/syncQueue.ts');

async function main() {
  let state = {};
  const say = async (text) => {
    const result = await runConversation(text, state, []);
    state = result.state;
    return result.text;
  };
  assert.match(await say('Create a wallet'), /name/i);
  assert.match(await say('Cash'), /Created Cash/);
  assert((await getWallets()).some((wallet) => wallet.name === 'Cash'));
  const cash = (await getWallets()).find((wallet) => wallet.name === 'Cash');
  await saveWallet({ ...cash, openingBalance: 5000 });
  assert.match(await say('I bought lunch'), /how much/i);
  assert.match(await say('35 MAD'), /which wallet/i);
  assert.match(await say('Cash'), /Recorded expense/);
  assert.equal((await getTransactions())[0].amount, 35);
  assert.match(await say('Actually, make it 30'), /Updated/);
  assert.equal((await getTransactions())[0].amount, 30);
  const count = (await getTransactions()).length;
  assert.match(await say('Can I afford a keyboard for 400 MAD?'), /wallet/i);
  assert.equal((await getTransactions()).length, count);
  assert.match(await say('Create a budget'), /category/i);
  assert.match(await say('Food'), /limit/i);
  assert.match(await say('500 MAD'), /Set Food/);
  assert.equal((await getBudgets())[0].limit, 500);
  assert.match(await say('How much did I spend this week?'), /30.00 MAD/);
  assert.match(await say('Show my biggest expenses'), /lunch/);
  assert.match(await say('Delete yesterday\'s spending'), /Which transaction/);
  assert.equal((await getTransactions()).length, count);
  assert.match(await say('Delete transaction lunch'), /Delete transaction/);
  assert.equal((await getTransactions()).length, count);
  const confirmed = await confirmConversation(state);
  state = confirmed.state;
  assert.match(confirmed.text, /Deleted/);
  assert.equal((await getTransactions()).length, 0);
  assert.match(await say('Delete budget Food'), /Delete the Food budget/);
  state = (await confirmConversation(state)).state;
  assert.equal((await getBudgets()).length, 0);
  assert.match(await say('Create a wallet named Travel with 500 MAD'), /Created Travel with 500/);
  assert.match(await say('Rename wallet Travel to Holiday'), /Renamed/);
  assert.match(await say('Delete wallet Holiday'), /Delete wallet/);
  state = (await confirmConversation(state)).state;
  assert(!(await getWallets()).some((wallet) => wallet.name === 'Holiday'));
  assert.match(await say('I spent $25 on coffee'), /no wallet in that currency/);
  assert.match(await say('Cancel'), /Cancelled/);
  assert.equal((await getTransactions()).length, 0);
  assert.match(await say('I spent 100 MAD on groceries using Cash yesterday'), /Recorded expense/);
  assert.equal((await getTransactions())[0].wallet, 'Cash');
  assert.match(await say('Delete all food transactions'), /subset/);
  assert.equal((await getTransactions()).length, 1);
  assert.match(await say('Actually, make it 1,250.50'), /Updated/);
  assert.equal((await getTransactions())[0].amount, 1250.5);
  assert.match(await say('Clear transaction history'), /delete all/i);
  assert.equal((await getTransactions()).length, 1);
  state = (await confirmConversation(state)).state;
  assert.equal((await getTransactions()).length, 0);
  assert.match(await say('I received my salary of 8000 MAD'), /Recorded salary/);
  assert.equal((await getSalaryDistributions())[0].income, 8000);
  modelPlan = { calls: [{ name: 'create_wallet', arguments: { name: 'Studio' } }], reply: '' };
  assert.match(await say("I'd like a new wallet called Studio"), /Created Studio/);
  modelPlan = { calls: [{ name: 'delete_wallet', arguments: { wallet_id: 'Studio' } }], reply: '' };
  assert.match(await say('How do I delete a wallet?'), /specify the change/);
  assert((await getWallets()).some((wallet) => wallet.name === 'Studio'));
  modelPlan = null;
  const beforeOverdraft = (await getTransactions()).length;
  assert.match(await say('I spent 6000 MAD on coffee using Cash'), /negative balance/);
  assert.equal((await getTransactions()).length, beforeOverdraft);
  const early = await confirmConversation(state);
  assert.match(early.text, /wait/i);
  const realNow = Date.now;
  Date.now = () => realNow() + 6000;
  const approved = await confirmConversation(state);
  Date.now = realNow;
  state = approved.state;
  assert.match(approved.text, /Recorded expense/);
  assert.match(await say('I spent 1 MAD on tea using Cash'), /empty/);
  assert.equal((await getTransactions()).length, beforeOverdraft + 1);
  const originalFetch = global.fetch;
  let started, release;
  const firstRequest = new Promise((resolve) => { started = resolve; });
  const gate = new Promise((resolve) => { release = resolve; });
  let first = true;
  global.fetch = async () => {
    if (first) { first = false; started(); await gate; }
    return { ok: true, status: 200 };
  };
  const syncing = synchronizeQueue('https://example.test/sync');
  await firstRequest;
  await enqueueSyncOperation({ entity: 'budget', action: 'create', entityId: 'new', payload: {} });
  release();
  await syncing;
  assert.equal((await getSyncQueue()).length, 1);
  assert.equal((await getSyncQueue())[0].entityId, 'new');
  global.fetch = originalFetch;
  failWrites = true;
  assert.match((await runConversation('Create a wallet Test', {}, [])).text, /Storage unavailable/);
  console.log('Assistant conversation and finance integration tests passed.');
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
