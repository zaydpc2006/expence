import React from 'react';
import { Document, Page, Text, View, StyleSheet, Font, renderToBuffer } from '@react-pdf/renderer';
import { fileURLToPath } from 'node:url';

Font.register({ family: 'DejaVu', src: fileURLToPath(new URL('../assets/fonts/DejaVuSans.ttf', import.meta.url)) });
const h = React.createElement;
const styles = StyleSheet.create({
  page: { padding: 38, paddingBottom: 48, fontFamily: 'DejaVu', fontSize: 10, color: '#22212b' },
  brand: { fontSize: 12, marginBottom: 9 },
  title: { fontSize: 24, marginBottom: 7 },
  section: { fontSize: 14, marginTop: 18, marginBottom: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#e2e0e8', paddingVertical: 7 },
  detail: { color: '#625f70', fontSize: 8, marginTop: 3 },
  footer: { position: 'absolute', bottom: 20, left: 38, right: 38, color: '#625f70', fontSize: 8, textAlign: 'right' },
});
const money = (amount, currency) => `${currency} ${Number(amount).toFixed(2)}`;

export async function renderFinancialReport(transactions, recurring, accent = '#8e60fe') {
  if (!Array.isArray(transactions) || !Array.isArray(recurring)) throw new Error('Invalid report data.');
  const color = /^#[0-9a-f]{6}$/i.test(accent) ? accent : '#8e60fe';
  const row = (key, title, detail, amount, positive) => h(View, { key, style: styles.row, wrap: false },
    h(View, { style: { flex: 1, paddingRight: 10 } }, h(Text, null, title), h(Text, { style: styles.detail }, detail)),
    h(Text, { style: { color: positive ? '#087743' : '#b42337' } }, amount));
  const totals = [...new Set(transactions.map((item) => item.currency))].map((currency) => {
    const items = transactions.filter((item) => item.currency === currency);
    const income = items.filter((item) => item.kind === 'income').reduce((sum, item) => sum + item.amount, 0);
    const expense = items.filter((item) => item.kind === 'expense').reduce((sum, item) => sum + item.amount, 0);
    return h(Text, { key: currency }, `${currency} · Income ${money(income, currency)} · Expenses ${money(expense, currency)} · Net ${money(income - expense, currency)}`);
  });
  const doc = h(Document, { title: 'AVALTO financial history' }, h(Page, { size: 'A4', style: styles.page, wrap: true },
    h(Text, { style: [styles.brand, { color }] }, 'AVALTO'),
    h(Text, { style: styles.title }, 'Financial history'),
    h(Text, { style: styles.detail }, new Date().toLocaleDateString('en-GB')),
    h(Text, { style: styles.section }, 'Balance summary'), ...totals,
    h(Text, { style: styles.section }, `Transactions (${transactions.length})`),
    ...[...transactions].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).map((item) =>
      row(item.id, item.title, `${new Date(item.date).toLocaleDateString('en-GB')} · ${item.category} · ${item.wallet}`, money(item.amount, item.currency), item.kind === 'income')),
    h(Text, { style: styles.section }, `Scheduled payments (${recurring.length})`),
    ...recurring.map((item) => row(item.id, item.title, `${item.frequency} · Day ${item.dueDay}`, money(item.amount, item.currency), false)),
    h(Text, { fixed: true, style: styles.footer, render: ({ pageNumber, totalPages }) => `AVALTO · ${pageNumber} / ${totalPages}` }),
  ));
  return renderToBuffer(doc);
}
