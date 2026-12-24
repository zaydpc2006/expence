import { getSalaryDistributions, getWallets, walletActivity } from './finance';
import type { CurrencyCode, LedgerTransaction } from './ledger';

export type SpendingAssessment = {
  level: 'ok' | 'low' | 'empty' | 'overdraw';
  balance: number;
  remaining: number;
  currency: CurrencyCode;
  wallet: string;
  message: string;
};
const cents = (value: number) => Math.round(value * 100) / 100;

export async function assessWalletSpending(
  input: Pick<LedgerTransaction, 'wallet' | 'currency' | 'amount'>,
  transactions: LedgerTransaction[],
  editingId?: string,
): Promise<SpendingAssessment> {
  const [wallets, splits] = await Promise.all([getWallets(), getSalaryDistributions()]);
  const wallet = wallets.find((item) => item.name === input.wallet && item.currency === input.currency);
  if (!wallet) throw new Error('Choose an existing wallet in the selected currency.');
  if (!Number.isFinite(input.amount) || input.amount <= 0 || Math.abs(input.amount * 100 - Math.round(input.amount * 100)) > 0.000001) {
    throw new Error('Enter a positive amount with at most two decimal places.');
  }
  const activity = walletActivity(wallet, transactions.filter((item) => item.id !== editingId), splits);
  const balance = cents(activity.balance);
  const remaining = cents(balance - input.amount);
  const format = (value: number) => `${value.toFixed(2)} ${wallet.currency}`;
  const level = balance <= 0 ? 'empty' : remaining < 0 ? 'overdraw' : remaining <= Math.max(1, activity.funded * 0.1) ? 'low' : 'ok';
  const message = level === 'empty' ? `${wallet.name} is empty. Choose another wallet or add income.`
    : level === 'overdraw' ? `This exceeds ${wallet.name}’s balance of ${format(balance)}. Its balance will become ${format(remaining)}.`
    : level === 'low' ? `Only ${format(remaining)} will remain in ${wallet.name} after this spending.` : '';
  return { level, balance, remaining, currency: wallet.currency, wallet: wallet.name, message };
}

export async function enforceWalletSpending(
  input: Pick<LedgerTransaction, 'kind' | 'wallet' | 'currency' | 'amount'>,
  transactions: LedgerTransaction[],
  editingId?: string,
  allowOverdraft = false,
) {
  if (input.kind !== 'expense') return;
  const assessment = await assessWalletSpending(input, transactions, editingId);
  if (assessment.level === 'empty' || (assessment.level === 'overdraw' && !allowOverdraft)) throw new Error(assessment.message);
}
