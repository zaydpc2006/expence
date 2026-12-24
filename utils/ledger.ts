import AsyncStorage from '@react-native-async-storage/async-storage';
import { enqueueSyncOperation } from './syncQueue';
import { applySalaryDistribution, removeSalaryDistribution } from './finance';
import { notifyFinanceChanged } from './financeUpdates';
import { enforceWalletSpending } from './walletSpending';

const STORAGE_KEY = '@expanssapp/transactions-v1';

export type CurrencyCode = 'MAD' | 'EUR' | 'USD';
export type TransactionKind = 'expense' | 'income';

export type LedgerTransaction = {
  id: string;
  title: string;
  kind: TransactionKind;
  amount: number;
  currency: CurrencyCode;
  date: string;
  category: string;
  wallet: string;
};

export type NewTransaction = Omit<LedgerTransaction, 'id' | 'date'> & { date?: string };

export async function getTransactions(): Promise<LedgerTransaction[]> {
  const stored = await AsyncStorage.getItem(STORAGE_KEY);
  if (!stored) return [];

  const value = JSON.parse(stored) as LedgerTransaction[];
  if (!Array.isArray(value)) throw new Error('Transaction history could not be read.');
  return value;
}

async function writeTransactions(transactions: LedgerTransaction[]) {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
  notifyFinanceChanged();
}

export async function createTransaction(input: NewTransaction, options?: { allowOverdraft?: boolean }): Promise<LedgerTransaction> {
  const current = await getTransactions();
  await enforceWalletSpending(input, current, undefined, options?.allowOverdraft);
  const transaction: LedgerTransaction = {
    ...input,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    date: input.date ?? new Date().toISOString(),
  };
  await writeTransactions([transaction, ...current]);
  await enqueueSyncOperation({ entity: 'transaction', action: 'create', entityId: transaction.id, payload: transaction });
  if (transaction.kind === 'income' && transaction.category.toLowerCase() === 'salary') await applySalaryDistribution(transaction);
  return transaction;
}

export async function updateTransaction(updated: LedgerTransaction, options?: { allowOverdraft?: boolean }): Promise<void> {
  const current = await getTransactions();
  const previous = current.find((item) => item.id === updated.id);
  if (!previous) throw new Error('Transaction not found.');
  if (previous.kind !== updated.kind || previous.amount !== updated.amount || previous.wallet !== updated.wallet || previous.currency !== updated.currency) {
    await enforceWalletSpending(updated, current, updated.id, options?.allowOverdraft);
  }
  await writeTransactions(current.map((item) => (item.id === updated.id ? updated : item)));
  await enqueueSyncOperation({ entity: 'transaction', action: 'update', entityId: updated.id, payload: { record: updated, baseSnapshot: current.find((item) => item.id === updated.id) } });
  if (updated.kind === 'income' && updated.category.toLowerCase() === 'salary') await applySalaryDistribution(updated);
  else if (current.some((item) => item.id === updated.id && item.kind === 'income' && item.category.toLowerCase() === 'salary')) await removeSalaryDistribution(updated.id);
}

export async function deleteTransaction(id: string): Promise<void> {
  const current = await getTransactions();
  const deleted = current.find((item) => item.id === id);
  await writeTransactions(current.filter((item) => item.id !== id));
  if (deleted?.kind === 'income' && deleted.category.toLowerCase() === 'salary') await removeSalaryDistribution(id);
  if (deleted) await enqueueSyncOperation({ entity: 'transaction', action: 'delete', entityId: id, payload: deleted });
}

export function formatAmount(amount: number, currency: CurrencyCode): string {
  return new Intl.NumberFormat('en', { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount);
}
