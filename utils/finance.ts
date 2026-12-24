import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CurrencyCode, LedgerTransaction } from './ledger';
import { enqueueSyncOperation } from './syncQueue';
import { notifyFinanceChanged } from './financeUpdates';

export type Wallet = { id: string; name: string; type: 'Cash' | 'Bank' | 'Card' | 'Savings'; currency: CurrencyCode; openingBalance: number; protected?: boolean };
export type Budget = { id: string; category: string; limit: number; currency: CurrencyCode };
export type RecurringPayment = { id: string; title: string; category: string; amount: number; currency: CurrencyCode; dueDay: number; frequency: 'Monthly' | 'Weekly'; active: boolean };
export type Allocation = { id: string; label: string; amount: number; walletName?: string };
export type PlanAllocation = { id: string; label: string; percentage: number };
export type SalaryPlan = { income: number; currency: CurrencyCode; allocations: PlanAllocation[] };
export type SalaryDistribution = { id: string; transactionId: string; date: string; income: number; currency: CurrencyCode; allocations: Allocation[] };

const keys = {
  wallets: '@expanssapp/wallets-v1',
  budgets: '@expanssapp/budgets-v1',
  recurring: '@expanssapp/recurring-v1',
  salary: '@expanssapp/salary-plan-v1',
  distributions: '@expanssapp/salary-distributions-v1',
};

async function read<T>(key: string, fallback: T): Promise<T> {
  const value = await AsyncStorage.getItem(key);
  return value ? (JSON.parse(value) as T) : fallback;
}

function id() { return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`; }
async function write<T>(key: string, value: T) { await AsyncStorage.setItem(key, JSON.stringify(value)); notifyFinanceChanged(); }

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
  if (!Number.isFinite(wallet.openingBalance) || wallet.openingBalance < 0) throw new Error('Opening balance must be zero or greater.');
  const list = await getWallets();
  const next = { ...wallet, id: wallet.id ?? id() };
  await write(keys.wallets, wallet.id ? list.map((item) => item.id === wallet.id ? next : item) : [...list, next]);
  await enqueueSyncOperation({ entity: 'wallet', action: wallet.id ? 'update' : 'create', entityId: next.id, payload: { record: next, baseSnapshot: wallet.id ? list.find((item) => item.id === wallet.id) : undefined } });
}
export async function deleteWallet(walletId: string) {
  const wallets = await getWallets();
  if (wallets.find((item) => item.id === walletId)?.protected) return;
  const deleted = wallets.find((item) => item.id === walletId);
  await write(keys.wallets, wallets.filter((item) => item.id !== walletId));
  if (deleted) await enqueueSyncOperation({ entity: 'wallet', action: 'delete', entityId: walletId, payload: deleted });
}

export async function getBudgets() { return read<Budget[]>(keys.budgets, []); }
export async function saveBudget(budget: Omit<Budget, 'id'> & { id?: string }) {
  const list = await getBudgets(); const next = { ...budget, id: budget.id ?? id() };
  await write(keys.budgets, budget.id ? list.map((item) => item.id === budget.id ? next : item) : [...list, next]);
  await enqueueSyncOperation({ entity: 'budget', action: budget.id ? 'update' : 'create', entityId: next.id, payload: { record: next, baseSnapshot: budget.id ? list.find((item) => item.id === budget.id) : undefined } });
}
export async function deleteBudget(budgetId: string) { const list = await getBudgets(); const deleted = list.find((item) => item.id === budgetId); await write(keys.budgets, list.filter((item) => item.id !== budgetId)); if (deleted) await enqueueSyncOperation({ entity: 'budget', action: 'delete', entityId: budgetId, payload: deleted }); }

export async function getRecurringPayments() { return read<RecurringPayment[]>(keys.recurring, []); }
export async function saveRecurringPayment(payment: Omit<RecurringPayment, 'id' | 'active'> & { id?: string; active?: boolean }) {
  const list = await getRecurringPayments(); const next = { ...payment, id: payment.id ?? id(), active: payment.active ?? true };
  await write(keys.recurring, payment.id ? list.map((item) => item.id === payment.id ? next : item) : [...list, next]);
  await enqueueSyncOperation({ entity: 'recurring', action: payment.id ? 'update' : 'create', entityId: next.id, payload: { record: next, baseSnapshot: payment.id ? list.find((item) => item.id === payment.id) : undefined } });
}
export async function deleteRecurringPayment(paymentId: string) { const list = await getRecurringPayments(); const deleted = list.find((item) => item.id === paymentId); await write(keys.recurring, list.filter((item) => item.id !== paymentId)); if (deleted) await enqueueSyncOperation({ entity: 'recurring', action: 'delete', entityId: paymentId, payload: deleted }); }

export async function getSalaryPlan(): Promise<SalaryPlan> {
  const stored = await read<SalaryPlan | { income: number; currency: CurrencyCode; allocations: Allocation[] }>(keys.salary, {
    income: 8000, currency: 'MAD', allocations: [
      { id: 'bills', label: 'Rent & bills', percentage: 31.25 },
      { id: 'essentials', label: 'Food & essentials', percentage: 17.5 },
      { id: 'transport', label: 'Transport', percentage: 7.5 },
      { id: 'savings', label: 'Savings', percentage: 20 },
      { id: 'personal', label: 'Personal spending', percentage: 15 },
      { id: 'reserve', label: 'Emergency reserve', percentage: 8.75 },
    ],
  });
  return { ...stored, allocations: stored.allocations.map((item) => 'percentage' in item
    ? item : { id: item.id, label: item.label, percentage: stored.income > 0 ? item.amount / stored.income * 100 : 0 }) };
}
export async function saveSalaryPlan(plan: SalaryPlan) { const previous = await getSalaryPlan(); await write(keys.salary, plan); await enqueueSyncOperation({ entity: 'salary-distribution', action: 'update', entityId: 'salary-plan', payload: { record: plan, baseSnapshot: previous } }); }

export async function getOrCreateSalaryWallet(currency: CurrencyCode): Promise<Wallet> {
  const wallets = await getWallets();
  const name = currency === 'MAD' ? 'Salary' : `Salary · ${currency}`;
  const existing = wallets.find((wallet) => wallet.name === name && wallet.currency === currency);
  if (existing) return existing;
  const wallet: Wallet = { id: id(), name, type: 'Bank', currency, openingBalance: 0, protected: true };
  await write(keys.wallets, [...wallets, wallet]);
  await enqueueSyncOperation({ entity: 'wallet', action: 'create', entityId: wallet.id, payload: { record: wallet } });
  return wallet;
}

export async function applySalaryDistribution(transaction: { id: string; date: string; amount: number; currency: CurrencyCode }): Promise<SalaryDistribution> {
  await getOrCreateSalaryWallet(transaction.currency);
  const current = await getSalaryDistributions();
  const previous = current.find((item) => item.transactionId === transaction.id);
  if (previous && previous.income === transaction.amount && previous.currency === transaction.currency && previous.date === transaction.date) return previous;
  const plan = await getSalaryPlan();
  const originalPlan = previous && previous.income > 0
    ? previous.allocations.map((item) => ({ id: item.id, label: item.label, percentage: item.amount / previous.income * 100 }))
    : plan.allocations;
  const allocations = originalPlan.filter((item) => item.percentage > 0);
  const basis = allocations.reduce((sum, item) => sum + item.percentage, 0);
  if (basis > 100.00001) throw new Error('Salary percentages exceed 100%.');
  let allocated = 0;
  const split = allocations.map((item, index) => {
    const amount = index === allocations.length - 1 && Math.abs(basis - 100) < 0.00001
      ? Math.max(0, Math.round((transaction.amount - allocated) * 100) / 100)
      : Math.round((transaction.amount * item.percentage / 100) * 100) / 100;
    allocated += amount;
    const name = walletNameForAllocation(item.label);
    return { id: item.id, label: item.label, amount, walletName: transaction.currency === 'MAD' ? name : `${name} · ${transaction.currency}` };
  });
  const wallets = await getWallets();
  const createdWallets: Wallet[] = [];
  const walletNames = new Set(wallets.map((wallet) => wallet.name.toLowerCase()));
  for (const item of split) {
    const name = item.walletName!;
    if (!walletNames.has(name.toLowerCase())) {
      const wallet: Wallet = { id: id(), name, type: item.label.toLowerCase().includes('saving') || item.label.toLowerCase().includes('reserve') ? 'Savings' : 'Bank', currency: transaction.currency, openingBalance: 0, protected: true };
      wallets.push(wallet);
      createdWallets.push(wallet);
      walletNames.add(name.toLowerCase());
    }
  }
  await write(keys.wallets, wallets);
  for (const wallet of createdWallets) {
    await enqueueSyncOperation({ entity: 'wallet', action: 'create', entityId: wallet.id, payload: { record: wallet } });
  }
  const distribution: SalaryDistribution = { id: transaction.id, transactionId: transaction.id, date: transaction.date, income: transaction.amount, currency: transaction.currency, allocations: split };
  await write(keys.distributions, [distribution, ...current.filter((item) => item.transactionId !== transaction.id)]);
  await enqueueSyncOperation({ entity: 'salary-distribution', action: 'create', entityId: distribution.id, payload: distribution });
  return distribution;
}

export async function getSalaryDistributions(): Promise<SalaryDistribution[]> {
  return read<SalaryDistribution[]>(keys.distributions, []);
}

export async function removeSalaryDistribution(transactionId: string) {
  const current = await getSalaryDistributions();
  const next = current.filter((item) => item.transactionId !== transactionId);
  if (next.length === current.length) return;
  await write(keys.distributions, next);
  await enqueueSyncOperation({ entity: 'salary-distribution', action: 'delete', entityId: transactionId, payload: current.find((item) => item.transactionId === transactionId) });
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

export function walletActivity(wallet: Wallet, transactions: LedgerTransaction[], distributions: SalaryDistribution[], month = new Date()) {
  const allocations = distributions.filter((split) => split.currency === wallet.currency).flatMap((split) =>
    split.allocations.filter((allocation) => allocation.walletName === wallet.name).map((allocation) => ({ amount: allocation.amount, date: split.date }))
  );
  const isMonth = (date: string) => {
    const value = new Date(date);
    return value.getFullYear() === month.getFullYear() && value.getMonth() === month.getMonth();
  };
  const entries = transactions.filter((tx) => tx.currency === wallet.currency &&
    !(tx.kind === 'income' && tx.category.toLowerCase() === 'salary') &&
    (tx.wallet || (tx.kind === 'expense' ? walletForExpenseCategory(tx.category) : null)) === wallet.name);
  const sum = (items: { amount: number }[]) => items.reduce((total, item) => total + item.amount, 0);
  const allocated = sum(allocations.filter((item) => isMonth(item.date)));
  const spent = sum(entries.filter((item) => item.kind === 'expense' && isMonth(item.date)));
  const salaryRemainder = (wallet.name === 'Salary' || wallet.name === `Salary · ${wallet.currency}`) ? transactions.filter((tx) => tx.kind === 'income' && tx.category.toLowerCase() === 'salary' && tx.currency === wallet.currency).reduce((total, tx) => {
    const distribution = distributions.find((item) => item.transactionId === tx.id);
    return total + (distribution ? Math.max(0, tx.amount - sum(distribution.allocations)) : 0);
  }, 0) : 0;
  const funded = wallet.openingBalance + salaryRemainder + sum(allocations) + sum(entries.filter((item) => item.kind === 'income'));
  const balance = funded - sum(entries.filter((item) => item.kind === 'expense'));
  return { allocated, spent, balance, funded };
}
