import AsyncStorage from '@react-native-async-storage/async-storage';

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

  try {
    const value = JSON.parse(stored) as LedgerTransaction[];
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

async function writeTransactions(transactions: LedgerTransaction[]) {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
}

export async function createTransaction(input: NewTransaction): Promise<LedgerTransaction> {
  const transaction: LedgerTransaction = {
    ...input,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    date: input.date ?? new Date().toISOString(),
  };
  await writeTransactions([transaction, ...(await getTransactions())]);
  return transaction;
}

export async function updateTransaction(updated: LedgerTransaction): Promise<void> {
  const current = await getTransactions();
  await writeTransactions(current.map((item) => (item.id === updated.id ? updated : item)));
}

export async function deleteTransaction(id: string): Promise<void> {
  await writeTransactions((await getTransactions()).filter((item) => item.id !== id));
}

export function formatAmount(amount: number, currency: CurrencyCode): string {
  return new Intl.NumberFormat('en', { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount);
}
