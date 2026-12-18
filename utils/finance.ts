import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CurrencyCode } from './ledger';

export type Wallet = { id: string; name: string; type: 'Cash' | 'Bank' | 'Card' | 'Savings'; currency: CurrencyCode; openingBalance: number; protected?: boolean };
export type Budget = { id: string; category: string; limit: number; currency: CurrencyCode };
export type RecurringPayment = { id: string; title: string; category: string; amount: number; currency: CurrencyCode; dueDay: number; frequency: 'Monthly' | 'Weekly'; active: boolean };
export type Allocation = { id: string; label: string; amount: number; walletName?: string };
export type SalaryDistribution = { id: string; transactionId: string; date: string; income: number; currency: CurrencyCode; allocations: Allocation[] };

const keys = {
  wallets: '@expanssapp/wallets-v1',
  budgets: '@expanssapp/budgets-v1',
  recurring: '@expanssapp/recurring-v1',
  salary: '@expanssapp/salary-plan-v1',
  distributions: '@expanssapp/salary-distributions-v1',
};

async function read<T>(key: string, fallback: T): Promise<T> {
  try {
    const value = await AsyncStorage.getItem(key);
    return value ? (JSON.parse(value) as T) : fallback;
  } catch {
    return fallback;
  }
}

function id() { return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`; }
async function write<T>(key: string, value: T) { await AsyncStorage.setItem(key, JSON.stringify(value)); }

export async function getWallets(): Promise<Wallet[]> {
  const saved = await read<Wallet[] | null>(keys.wallets, null) ?? [];
  const defaults: Wallet[] = [
    { id: 'everyday', name: 'Everyday', type: 'Bank', currency: 'MAD', openingBalance: 0, protected: true },
    { id: 'salary', name: 'Salary', type: 'Bank', currency: 'MAD', openingBalance: 0, protected: true },
    { id: 'emergency-reserve', name: 'Emergency Reserve', type: 'Savings', currency: 'MAD', openingBalance: 0, protected: true },
    { id: 'savings', name: 'Savings', type: 'Savings', currency: 'MAD', openingBalance: 0, protected: true },
    { id: 'rent-bills', name: 'Rent & Bills', type: 'Bank', currency: 'MAD', openingBalance: 0, protected: true },
    { id: 'personal-spending', name: 'Personal Spending', type: 'Cash', currency: 'MAD', openingBalance: 0, protected: true },
  ];
  const merged = defaults.map((wallet) => {
    const existing = saved.find((item) => item.id === wallet.id || item.name.toLowerCase() === wallet.name.toLowerCase());
    return existing ? { ...wallet, ...existing, protected: true } : wallet;
  })
    .concat(saved.filter((item) => !defaults.some((wallet) => wallet.id === item.id || wallet.name.toLowerCase() === item.name.toLowerCase())));
  if (JSON.stringify(saved) !== JSON.stringify(merged)) await write(keys.wallets, merged);
  return merged;
}
export async function saveWallet(wallet: Omit<Wallet, 'id'> & { id?: string }) {
  const list = await getWallets();
  const next = { ...wallet, id: wallet.id ?? id() };
  await write(keys.wallets, wallet.id ? list.map((item) => item.id === wallet.id ? next : item) : [...list, next]);
}
export async function deleteWallet(walletId: string) {
  const wallets = await getWallets();
  if (wallets.find((item) => item.id === walletId)?.protected) return;
  await write(keys.wallets, wallets.filter((item) => item.id !== walletId));
}

export async function getBudgets() { return read<Budget[]>(keys.budgets, []); }
export async function saveBudget(budget: Omit<Budget, 'id'> & { id?: string }) {
  const list = await getBudgets(); const next = { ...budget, id: budget.id ?? id() };
  await write(keys.budgets, budget.id ? list.map((item) => item.id === budget.id ? next : item) : [...list, next]);
}
export async function deleteBudget(budgetId: string) { await write(keys.budgets, (await getBudgets()).filter((item) => item.id !== budgetId)); }

export async function getRecurringPayments() { return read<RecurringPayment[]>(keys.recurring, []); }
export async function saveRecurringPayment(payment: Omit<RecurringPayment, 'id' | 'active'> & { id?: string; active?: boolean }) {
  const list = await getRecurringPayments(); const next = { ...payment, id: payment.id ?? id(), active: payment.active ?? true };
  await write(keys.recurring, payment.id ? list.map((item) => item.id === payment.id ? next : item) : [...list, next]);
}
export async function deleteRecurringPayment(paymentId: string) { await write(keys.recurring, (await getRecurringPayments()).filter((item) => item.id !== paymentId)); }

export async function getSalaryPlan(): Promise<{ income: number; currency: CurrencyCode; allocations: Allocation[] }> {
  return read(keys.salary, { income: 8000, currency: 'MAD' as CurrencyCode, allocations: [
    { id: 'bills', label: 'Rent & bills', amount: 2500 },
    { id: 'essentials', label: 'Food & essentials', amount: 1400 },
    { id: 'transport', label: 'Transport', amount: 600 },
    { id: 'savings', label: 'Savings', amount: 1600 },
    { id: 'personal', label: 'Personal spending', amount: 1200 },
    { id: 'reserve', label: 'Emergency reserve', amount: 700 },
  ] });
}
export async function saveSalaryPlan(plan: { income: number; currency: CurrencyCode; allocations: Allocation[] }) { await write(keys.salary, plan); }

export async function getOrCreateSalaryWallet(currency: CurrencyCode): Promise<Wallet> {
  const wallets = await getWallets();
  const existing = wallets.find((wallet) => wallet.name === 'Salary');
  if (existing) return existing;
  const wallet: Wallet = { id: id(), name: 'Salary', type: 'Bank', currency, openingBalance: 0 };
  await write(keys.wallets, [...wallets, wallet]);
  return wallet;
}

export async function applySalaryDistribution(transaction: { id: string; date: string; amount: number; currency: CurrencyCode }): Promise<SalaryDistribution> {
  const plan = await getSalaryPlan();
  const allocations = plan.allocations.filter((item) => item.amount > 0);
  const basis = allocations.reduce((sum, item) => sum + item.amount, 0);
  let allocated = 0;
  const split = allocations.map((item, index) => {
    const amount = index === allocations.length - 1
      ? Math.max(0, Math.round((transaction.amount - allocated) * 100) / 100)
      : Math.round((transaction.amount * item.amount / (basis || 1)) * 100) / 100;
    allocated += amount;
    return { ...item, amount, walletName: walletNameForAllocation(item.label) };
  });
  const wallets = await getWallets();
  const walletNames = new Set(wallets.map((wallet) => wallet.name.toLowerCase()));
  for (const item of split) {
    const name = item.walletName!;
    if (!walletNames.has(name.toLowerCase())) {
      wallets.push({ id: id(), name, type: item.label.toLowerCase().includes('saving') || item.label.toLowerCase().includes('reserve') ? 'Savings' : 'Bank', currency: transaction.currency, openingBalance: 0, protected: true });
      walletNames.add(name.toLowerCase());
    }
  }
  await write(keys.wallets, wallets);
  const distribution: SalaryDistribution = { id: transaction.id, transactionId: transaction.id, date: transaction.date, income: transaction.amount, currency: transaction.currency, allocations: split };
  const current = await read<SalaryDistribution[]>(keys.distributions, []);
  await write(keys.distributions, [distribution, ...current.filter((item) => item.transactionId !== transaction.id)]);
  return distribution;
}

export async function getSalaryDistributions(): Promise<SalaryDistribution[]> {
  return read<SalaryDistribution[]>(keys.distributions, []);
}

export function walletNameForAllocation(label: string): string {
  const key = label.trim().toLowerCase();
  if (key.includes('rent') || key.includes('bill')) return 'Rent & Bills';
  if (key.includes('emergency') || key.includes('reserve')) return 'Emergency Reserve';
  if (key.includes('saving')) return 'Savings';
  if (key.includes('personal') || key.includes('discretionary')) return 'Personal Spending';
  if (key.includes('transport')) return 'Transport';
  if (key.includes('food') || key.includes('essential') || key.includes('grocer')) return 'Food & Essentials';
  return label.trim().replace(/\b\w/g, (char) => char.toUpperCase());
}

export function walletForExpenseCategory(category: string): string | null {
  const key = category.toLowerCase();
  if (key.includes('bill') || key.includes('rent') || key.includes('subscription')) return 'Rent & Bills';
  if (key.includes('transport')) return 'Transport';
  if (key.includes('food') || key.includes('grocery') || key.includes('essential')) return 'Food & Essentials';
  if (key.includes('shopping') || key.includes('personal') || key.includes('other')) return 'Personal Spending';
  return null;
}
