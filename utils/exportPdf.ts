import { Platform, Share } from 'react-native';
import { getRecurringPayments } from './finance';
import { getTransactions, type LedgerTransaction } from './ledger';
import type { RecurringPayment } from './finance';

const escapeText = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
export function financialReportHtml(transactions: LedgerTransaction[], recurring: RecurringPayment[], accent: string) {
  const color = /^#[0-9a-f]{6}$/i.test(accent) ? accent : '#8e60fe';
  const money = (amount: number, currency: string) => `${currency} ${amount.toFixed(2)}`;
  const date = (value: string) => new Date(value).toLocaleDateString('en-GB');
  const totals = [...new Set(transactions.map((item) => item.currency))].map((currency) => {
    const rows = transactions.filter((item) => item.currency === currency);
    const income = rows.filter((item) => item.kind === 'income').reduce((sum, item) => sum + item.amount, 0);
    const expenses = rows.filter((item) => item.kind === 'expense').reduce((sum, item) => sum + item.amount, 0);
    return `<div class="summary"><b>${currency}</b> · Income ${money(income, currency)} · Expenses ${money(expenses, currency)} · Net ${money(income - expenses, currency)}</div>`;
  }).join('');
  const rows = [...transactions].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).map((item) =>
    `<tr><td>${escapeText(date(item.date))}</td><td>${escapeText(item.title)}<small>${escapeText(item.category)} · ${escapeText(item.wallet)}</small></td><td class="${item.kind}">${item.kind === 'income' ? '+' : '−'}${escapeText(money(item.amount, item.currency))}</td></tr>`).join('');
  const scheduled = recurring.map((item) => `<tr><td>Day ${item.dueDay}</td><td>${escapeText(item.title)}<small>${escapeText(item.frequency)} · ${item.active ? 'Active' : 'Paused'}</small></td><td>${escapeText(money(item.amount, item.currency))}</td></tr>`).join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    @page { size: A4; margin: 18mm 14mm; } * { box-sizing: border-box; }
    body { font-family: -apple-system, Roboto, Arial, sans-serif; color: #22212b; font-size: 11pt; }
    header { border-top: 5px solid ${color}; padding-top: 12px; } .brand { color: ${color}; font-weight: 700; letter-spacing: 3px; }
    h1 { font-size: 26pt; margin: 8px 0 2px; } h2 { font-size: 15pt; margin: 22px 0 8px; }
    p, small { color: #625f70; } small { display: block; margin-top: 3px; }
    .summary { background: #f4f2f8; padding: 10px; margin: 5px 0; border-radius: 6px; }
    table { width: 100%; border-collapse: collapse; } tr { break-inside: avoid; page-break-inside: avoid; }
    td, th { text-align: left; padding: 8px 5px; border-bottom: 1px solid #dddbe4; vertical-align: top; }
    td:last-child, th:last-child { text-align: right; white-space: nowrap; } th { color: #625f70; font-size: 9pt; }
    .income { color: #087743; } .expense { color: #b42337; }
    </style></head><body><header><div class="brand">AVALTO</div><h1>Financial history</h1><p>Generated ${escapeText(new Date().toLocaleDateString('en-GB'))}</p></header>
    <h2>Balance summary</h2>${totals || '<p>No recorded transactions.</p>'}
    <h2>Transactions (${transactions.length})</h2><table><thead><tr><th>Date</th><th>Details</th><th>Amount</th></tr></thead><tbody>${rows || '<tr><td colspan="3">No transactions.</td></tr>'}</tbody></table>
    <h2>Scheduled payments (${recurring.length})</h2><table><tbody>${scheduled || '<tr><td>No scheduled payments.</td></tr>'}</tbody></table>
    </body></html>`;
}

export async function exportHistoryPdf(accent: string): Promise<'saved' | 'shared' | 'cancelled'> {
  const [transactions, recurring] = await Promise.all([getTransactions(), getRecurringPayments()]);
  const html = financialReportHtml(transactions, recurring, accent);
  const name = `AVALTO-history-${new Date().toISOString().slice(0, 10)}`;
  const reportUrl = process.env.EXPO_PUBLIC_REPORT_URL;
  let uri: string;
  if (reportUrl) {
    const response = await fetch(reportUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ transactions, recurring, accent }) });
    if (!response.ok || !response.headers.get('content-type')?.includes('application/pdf')) throw new Error('The report service could not create the PDF.');
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (Platform.OS === 'web') {
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      const link = document.createElement('a'); link.href = url; link.download = `${name}.pdf`; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return 'saved';
    }
    const { File, Paths } = await import('expo-file-system');
    const file = new File(Paths.cache, `${name}.pdf`);
    file.create({ overwrite: true }); file.write(bytes); uri = file.uri;
  } else {
  if (Platform.OS === 'web') {
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
    document.body.appendChild(frame);
    const target = frame.contentWindow;
    if (!target) { frame.remove(); throw new Error('The print window could not be opened.'); }
    target.document.open(); target.document.write(html); target.document.close();
    target.focus(); target.print();
    setTimeout(() => frame.remove(), 60_000);
    return 'shared';
  }
  const Print = await import('expo-print');
  uri = (await Print.printToFileAsync({ html, width: 595, height: 842 })).uri;
  }
  if (!uri) throw new Error('The PDF could not be created.');
  if (Platform.OS === 'android') {
    const files = await import('expo-file-system/legacy');
    const permission = await files.StorageAccessFramework.requestDirectoryPermissionsAsync();
    if (!permission.granted) return 'cancelled';
    const destination = await files.StorageAccessFramework.createFileAsync(permission.directoryUri, name, 'application/pdf');
    const base64 = await files.readAsStringAsync(uri, { encoding: files.EncodingType.Base64 });
    await files.writeAsStringAsync(destination, base64, { encoding: files.EncodingType.Base64 });
    return 'saved';
  }
  const result = await Share.share({ url: uri, title: 'AVALTO financial history' });
  return result.action === Share.dismissedAction ? 'cancelled' : 'shared';
}
