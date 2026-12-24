import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderFinancialReport } from './report.mjs';

test('React PDF renders a financial report', async () => {
  const pdf = await renderFinancialReport([{ id: '1', title: 'Lunch', kind: 'expense', amount: 35, currency: 'MAD', date: '2026-12-18T12:00:00Z', category: 'Food', wallet: 'Cash' }], []);
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
});
