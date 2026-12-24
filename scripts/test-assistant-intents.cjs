const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

const filename = path.resolve(__dirname, '../utils/assistantContext.ts');
const source = fs.readFileSync(filename, 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const loaded = new Module(filename, module);
loaded.filename = filename;
loaded.require = (name) => name === './finance' ? {
  getWallets: async () => [
    { name: 'Everyday', type: 'Bank', currency: 'MAD', openingBalance: 250 },
    { name: 'Savings', type: 'Savings', currency: 'MAD', openingBalance: 1000 },
  ],
  getSalaryDistributions: async () => [],
  walletActivity: (wallet) => ({ balance: wallet.openingBalance }),
} : name === './ledger' ? { getTransactions: async () => [] } : require(name);
loaded._compile(compiled, filename);
const { commonAssistantCall, commonAssistantCalls, assistantHelpReply, resolveReadFollowup, isExplicitAssistantAction, getAffordabilityFacts } = loaded.exports;
const wallets = [{ id: 'savings', name: 'Savings', currency: 'MAD', type: 'Savings', openingBalance: 0 }];

test('recognizes balance and spending questions', () => {
  assert.deepEqual(commonAssistantCall("What's in my Savings?", wallets), { name: 'get_balance', arguments: { wallet_name: 'Savings' } });
  assert.deepEqual(commonAssistantCall('How much did I spend on Food last month?', wallets), { name: 'get_spending_summary', arguments: { period: 'last month', category: 'Food' } });
  assert.equal(commonAssistantCall('Show my budgets', wallets).name, 'get_budget');
});

test('recognizes explicit simple actions', () => {
  assert.deepEqual(commonAssistantCall('Create a wallet called Travel with 500 dirhams'), { name: 'create_wallet', arguments: { name: 'Travel', opening_balance: 500, currency: 'MAD' } });
  assert.deepEqual(commonAssistantCall('Log an expense of 25 euros for coffee'), { name: 'add_transaction', arguments: { title: 'coffee', amount: 25, kind: 'expense', category: 'Food', currency: 'EUR' } });
  assert.deepEqual(commonAssistantCall('I spent 50 on a taxi'), { name: 'add_transaction', arguments: { title: 'a taxi', amount: 50, kind: 'expense', category: 'Transport', currency: 'MAD' } });
  assert.deepEqual(commonAssistantCall('Set my Food budget to 500'), { name: 'set_budget', arguments: { category: 'Food', limit: 500, currency: 'MAD' } });
});

test('answers app help and resolves read-only followups', () => {
  assert.match(assistantHelpReply('How do budgets work?'), /monthly spending limit/);
  const history = [{ role: 'user', content: 'How much did I spend this month?' }, { role: 'assistant', content: '50 MAD' }];
  assert.equal(resolveReadFollowup('And last month?', history), 'How much did I spend last month');
  assert.equal(commonAssistantCall('How much did I spend this week?').arguments.period, 'this week');
  assert.deepEqual(commonAssistantCalls('Show my budgets and show my balances', wallets).map((call) => call.name), ['get_budget', 'get_balance']);
  assert.equal(commonAssistantCall('Show my income').arguments.kind, 'income');
});

test('leaves explanations and complex actions to the model', () => {
  assert.equal(commonAssistantCall('How do budgets work?'), null);
  assert.equal(commonAssistantCall('Create a wallet called Travel and then rename Savings'), null);
  assert.equal(commonAssistantCall('Can I afford a trip?'), null);
  assert.equal(isExplicitAssistantAction('Can I afford the TV of 100?'), false);
});

test('calculates affordability without spending savings', async () => {
  const answer = await getAffordabilityFacts('Can I afford the TV of 100?');
  assert.match(answer.fallback, /150.00 MAD left/);
  const expensive = await getAffordabilityFacts('Can I afford a TV for 1,000 MAD?');
  assert.match(expensive.fallback, /750.00 MAD short/);
});
