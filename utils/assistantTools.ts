import {
  deleteBudget, deleteWallet, getBudgets, getOrCreateSalaryWallet, getRecurringPayments, getSalaryDistributions, getSalaryPlan, getWallets,
  saveBudget, saveWallet, walletActivity, type Wallet,
} from './finance';
import {
  createTransaction, deleteTransaction, getTransactions, updateTransaction,
  type CurrencyCode, type LedgerTransaction, type NewTransaction,
} from './ledger';
import { assessWalletSpending } from './walletSpending';

type Args = Record<string, unknown>;
export type FinanceToolCall = { name: string; arguments: Args };
export type ToolResult = { ok: true; message: string; data?: unknown } | { ok: false; message: string; needsConfirmation?: boolean; pendingAction?: FinanceToolCall };

const currencies: CurrencyCode[] = ['MAD', 'EUR', 'USD'];
const textArg = (args: Args, name: string) => typeof args[name] === 'string' ? (args[name] as string).trim() : '';
const numberArg = (args: Args, name: string) => Number(args[name]);
function validateCurrency(value: unknown): CurrencyCode | null { return typeof value === 'string' && currencies.includes(value as CurrencyCode) ? value as CurrencyCode : null; }
function periodRange(period: string) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() - (period === 'last month' ? 1 : 0), 1);
  let end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
  if (period === 'today' || period === 'yesterday') {
    start.setTime(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (period === 'yesterday' ? 1 : 0)).getTime());
    end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
  } else if (period === 'this week' || period === 'last week') {
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7) - (period === 'last week' ? 7 : 0));
    start.setTime(monday.getTime());
    end = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7);
  } else if (period === 'this year' || period === 'last year') {
    const year = now.getFullYear() - (period === 'last year' ? 1 : 0);
    start.setTime(new Date(year, 0, 1).getTime());
    end = new Date(year + 1, 0, 1);
  }
  return { start, end };
}
function resolveTransaction(transactions: LedgerTransaction[], args: Args, isEdit = false) {
  const id = textArg(args, 'transaction_id');
  if (id) return { transaction: transactions.find((item) => item.id === id), ambiguous: false };
  const title = textArg(args, 'transaction_title') || (!isEdit ? textArg(args, 'title') : '');
  if (!title) return { transaction: undefined, ambiguous: false };
  const matches = transactions.filter((item) => item.title.toLowerCase() === title.toLowerCase());
  return { transaction: matches.length === 1 ? matches[0] : undefined, ambiguous: matches.length > 1 };
}

function walletBalance(wallet: Wallet, transactions: LedgerTransaction[], distributions: Awaited<ReturnType<typeof getSalaryDistributions>>) {
  return walletActivity(wallet, transactions, distributions).balance;
}

export async function runFinanceTool(call: FinanceToolCall, confirmed = false): Promise<ToolResult> {
  const { name, arguments: args } = call;
  try {
    if (name === 'create_wallet') {
      const walletName = textArg(args, 'name'); const currency = validateCurrency(args.currency ?? 'MAD'); const openingBalance = Number(args.opening_balance ?? 0);
      if (!walletName || !currency || !Number.isFinite(openingBalance) || openingBalance < 0) return { ok: false, message: 'Wallet needs a name, supported currency (MAD/EUR/USD), and non-negative opening balance.' };
      const all = await getWallets();
      if (all.some((wallet) => wallet.name.toLowerCase() === walletName.toLowerCase())) return { ok: false, message: `A wallet named “${walletName}” already exists.` };
      await saveWallet({ name: walletName, type: (['Cash', 'Bank', 'Card', 'Savings'].includes(String(args.type)) ? args.type : 'Cash') as Wallet['type'], currency, openingBalance });
      return { ok: true, message: `Created ${walletName} with ${openingBalance} ${currency} opening balance.`, data: { name: walletName, openingBalance, currency } };
    }
    if (name === 'rename_wallet') {
      const walletId = textArg(args, 'wallet_id'); const nextName = textArg(args, 'new_name'); const wallets = await getWallets(); const wallet = wallets.find((item) => item.id === walletId || item.name.toLowerCase() === walletId.toLowerCase());
      if (!wallet || !nextName) return { ok: false, message: 'Choose an existing wallet and provide a new name.' };
      if (wallet.protected) return { ok: false, message: 'System wallets used by salary distribution cannot be renamed.' };
      if (wallets.some((item) => item.id !== wallet.id && item.name.toLowerCase() === nextName.toLowerCase())) return { ok: false, message: 'That wallet name is already in use.' };
      await saveWallet({ ...wallet, name: nextName });
      const linkedTransactions = (await getTransactions()).filter((item) => item.wallet.toLowerCase() === wallet.name.toLowerCase());
      for (const transaction of linkedTransactions) await updateTransaction({ ...transaction, wallet: nextName });
      return { ok: true, message: `Renamed wallet to ${nextName}${linkedTransactions.length ? ` and updated ${linkedTransactions.length} linked transaction(s)` : ''}.` };
    }
    if (name === 'edit_wallet') {
      const ref = textArg(args, 'wallet_id');
      const wallet = (await getWallets()).find((item) => item.id === ref || item.name.toLowerCase() === ref.toLowerCase());
      if (!wallet || wallet.protected) return { ok: false, message: 'Choose an existing, editable wallet.' };
      const type = args.type ?? wallet.type;
      const openingBalance = args.opening_balance === undefined ? wallet.openingBalance : numberArg(args, 'opening_balance');
      if (!['Cash', 'Bank', 'Card', 'Savings'].includes(String(type)) || !Number.isFinite(openingBalance) || openingBalance < 0) return { ok: false, message: 'Choose a valid wallet type and non-negative opening balance.' };
      if (openingBalance < wallet.openingBalance) {
        const [transactions, splits] = await Promise.all([getTransactions(), getSalaryDistributions()]);
        if (walletActivity({ ...wallet, openingBalance }, transactions, splits).balance < 0) return { ok: false, message: 'That opening balance would make the wallet negative.' };
      }
      await saveWallet({ ...wallet, type: type as Wallet['type'], openingBalance });
      return { ok: true, message: `Updated ${wallet.name}.`, data: wallet };
    }
    if (name === 'delete_wallet') {
      const walletId = textArg(args, 'wallet_id'); const wallet = (await getWallets()).find((item) => item.id === walletId || item.name.toLowerCase() === walletId.toLowerCase());
      if (!wallet) return { ok: false, message: 'Wallet not found.' };
      if (wallet.protected) return { ok: false, message: `${wallet.name} is a protected system wallet and cannot be deleted.` };
      const linkedTransactions = (await getTransactions()).filter((item) => item.wallet.toLowerCase() === wallet.name.toLowerCase());
      if (linkedTransactions.length) return { ok: false, message: `${wallet.name} has ${linkedTransactions.length} transaction(s). Move or reassign those transactions before deleting this wallet.` };
      if (!confirmed) return { ok: false, message: `Delete wallet “${wallet.name}”?`, needsConfirmation: true, pendingAction: call };
      await deleteWallet(wallet.id); return { ok: true, message: `Deleted wallet ${wallet.name}.` };
    }
    if (name === 'get_wallets') {
      const [wallets, transactions, splits] = await Promise.all([getWallets(), getTransactions(), getSalaryDistributions()]);
      const data = wallets.map((wallet) => {
        const activity = walletActivity(wallet, transactions, splits);
        const warning = activity.balance <= 0 ? 'empty' : activity.balance <= Math.max(1, activity.funded * 0.1) ? 'low' : '';
        return { ...wallet, balance: activity.balance, warning };
      });
      return { ok: true, message: data.map((item) => `${item.name}: ${item.balance.toFixed(2)} ${item.currency}${item.warning ? ` · ${item.warning} balance` : ''}`).join('\n') || 'No wallets are set up.', data };
    }
    if (name === 'get_balance') {
      const currency = validateCurrency(args.currency); const [wallets, transactions, splits] = await Promise.all([getWallets(), getTransactions(), getSalaryDistributions()]);
      const matching = wallets.filter((wallet) => (!currency || wallet.currency === currency) && !/^Salary(?: · (?:MAD|EUR|USD))?$/.test(wallet.name));
      if (textArg(args, 'wallet_name')) {
        const wallet = matching.find((item) => item.name.toLowerCase() === textArg(args, 'wallet_name').toLowerCase());
        if (!wallet) return { ok: false, message: 'I could not find that wallet.' };
        const { balance, funded } = walletActivity(wallet, transactions, splits);
        const warning = balance <= 0 ? ' This wallet is empty or negative, so spending is paused.' : balance <= Math.max(1, funded * 0.1) ? ' This wallet is running low.' : '';
        return { ok: true, message: `${wallet.name} has ${balance.toFixed(2)} ${wallet.currency}.` + warning, data: { balance, currency: wallet.currency, warning } };
      }
      const totals = Object.fromEntries(currencies.map((code) => [code, matching.filter((wallet) => wallet.currency === code).reduce((sum, wallet) => sum + walletBalance(wallet, transactions, splits), 0)]));
      return { ok: true, message: Object.entries(totals).filter(([, amount]) => amount !== 0).map(([code, amount]) => `${Number(amount).toFixed(2)} ${code}`).join(' · ') || 'Wallet balances are zero.', data: totals };
    }
    if (name === 'add_transaction') {
      const title = textArg(args, 'title'); const amount = numberArg(args, 'amount'); const currency = validateCurrency(args.currency ?? 'MAD'); const kind = args.kind === 'income' ? 'income' : args.kind === 'expense' ? 'expense' : null;
      const category = textArg(args, 'category') || (kind === 'income' ? 'Other income' : 'Other');
      const isSalary = kind === 'income' && category.toLowerCase() === 'salary';
      if (!title || !Number.isFinite(amount) || amount <= 0 || !currency || !kind) return { ok: false, message: 'Transaction needs a title, positive amount, kind and supported currency.' };
      const walletName = isSalary ? (await getOrCreateSalaryWallet(currency)).name : textArg(args, 'wallet') || 'Everyday';
      const wallet = (await getWallets()).find((item) => item.name.toLowerCase() === walletName.toLowerCase());
      if (!wallet || wallet.currency !== currency) return { ok: false, message: 'Choose an existing wallet in the transaction currency.' };
      const date = textArg(args, 'date');
      if (date && !Number.isFinite(new Date(date).getTime())) return { ok: false, message: 'Enter a valid transaction date.' };
      const record: NewTransaction = { title, amount, currency, kind, category, wallet: walletName, ...(date ? { date } : {}) };
      const warning = kind === 'expense' ? await assessWalletSpending(record, await getTransactions()) : undefined;
      if (warning?.level === 'empty') return { ok: false, message: warning.message };
      if (warning?.level === 'overdraw' && !confirmed) return { ok: false, message: warning.message + ' Confirm this negative balance to continue.', needsConfirmation: true, pendingAction: call };
      const created = await createTransaction(record, { allowOverdraft: confirmed });
      const note = warning && warning.level !== 'ok' ? ` Warning: ${warning.message}` : '';
      return { ok: true, message: (isSalary ? `Recorded salary “${title}” for ${amount} ${currency} and allocated it using your saved salary plan.` : `Recorded ${kind} “${title}” for ${amount} ${currency} in ${record.wallet}.`) + note, data: created };
    }
    if (name === 'edit_transaction' || name === 'categorize_transaction') {
      const transactions = await getTransactions(); const resolved = resolveTransaction(transactions, args, true); const previous = resolved.transaction;
      if (resolved.ambiguous) return { ok: false, message: `More than one transaction is titled “${textArg(args, 'transaction_title')}”. Include the date or exact transaction ID so I change the right one.` };
      if (!previous) return { ok: false, message: 'Transaction not found. Provide its exact current title or transaction ID.' };
      const updated: LedgerTransaction = { ...previous,
        ...(textArg(args, 'title') ? { title: textArg(args, 'title') } : {}),
        ...(args.amount !== undefined ? { amount: numberArg(args, 'amount') } : {}),
        ...(validateCurrency(args.currency) ? { currency: validateCurrency(args.currency)! } : {}),
        ...(textArg(args, 'category') ? { category: textArg(args, 'category') } : {}),
      };
      if (!updated.title || !Number.isFinite(updated.amount) || updated.amount <= 0) return { ok: false, message: 'Updated title and amount must be valid.' };
      if ((previous.kind === 'income' && previous.category.toLowerCase() === 'salary') !== (updated.kind === 'income' && updated.category.toLowerCase() === 'salary')) return { ok: false, message: 'Use the salary income flow to change whether an income is salary, so its wallet allocation stays correct.' };
      const changesSpending = updated.amount !== previous.amount || updated.currency !== previous.currency;
      const warning = updated.kind === 'expense' && changesSpending ? await assessWalletSpending(updated, transactions, updated.id) : undefined;
      if (warning?.level === 'empty') return { ok: false, message: warning.message };
      if (warning?.level === 'overdraw' && !confirmed) return { ok: false, message: warning.message + ' Confirm this negative balance to continue.', needsConfirmation: true, pendingAction: call };
      await updateTransaction(updated, { allowOverdraft: confirmed });
      return { ok: true, message: (name === 'categorize_transaction' ? `Categorized “${updated.title}” as ${updated.category}.` : `Updated “${updated.title}”.`) + (warning && warning.level !== 'ok' ? ` Warning: ${warning.message}` : ''), data: updated };
    }
    if (name === 'delete_transaction') {
      const transactions = await getTransactions(); const resolved = resolveTransaction(transactions, args); const transaction = resolved.transaction;
      if (resolved.ambiguous) return { ok: false, message: `More than one transaction is titled “${textArg(args, 'title') || textArg(args, 'transaction_title')}”. Specify which date or exact transaction ID.` };
      if (!transaction) return { ok: false, message: 'Transaction not found. Provide its exact title or transaction ID.' };
      if (!confirmed) return { ok: false, message: `Delete transaction “${transaction.title}” (${transaction.amount} ${transaction.currency})?`, needsConfirmation: true, pendingAction: call };
      await deleteTransaction(transaction.id); return { ok: true, message: `Deleted transaction “${transaction.title}”.` };
    }
    if (name === 'clear_transactions') {
      const transactions = await getTransactions();
      if (!transactions.length) return { ok: true, message: 'Transaction history is already empty.' };
      if (!confirmed) return { ok: false, message: `Permanently delete all ${transactions.length} transactions and their salary allocations?`, needsConfirmation: true, pendingAction: call };
      for (const item of transactions) await deleteTransaction(item.id);
      return { ok: true, message: `Deleted ${transactions.length} transactions.` };
    }
    if (name === 'delete_budget') {
      const ref = textArg(args, 'category');
      const matches = (await getBudgets()).filter((item) => item.id === ref || item.category.toLowerCase() === ref.toLowerCase()).filter((item) => !args.currency || item.currency === validateCurrency(args.currency));
      if (matches.length !== 1) return { ok: false, message: 'Specify one existing budget and its currency if needed.' };
      const budget = matches[0];
      if (!confirmed) return { ok: false, message: `Delete the ${budget.category} budget (${budget.limit} ${budget.currency})? Existing transactions will remain.`, needsConfirmation: true, pendingAction: call };
      await deleteBudget(budget.id);
      return { ok: true, message: `Deleted the ${budget.category} budget.` };
    }
    if (name === 'get_dashboard') {
      const [wallets, transactions, splits, budgets] = await Promise.all([getWallets(), getTransactions(), getSalaryDistributions(), getBudgets()]);
      const now = new Date();
      const month = transactions.filter((item) => { const date = new Date(item.date); return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth(); });
      const totals = currencies.map((currency) => {
        const income = month.filter((item) => item.currency === currency && item.kind === 'income').reduce((sum, item) => sum + item.amount, 0);
        const expense = month.filter((item) => item.currency === currency && item.kind === 'expense').reduce((sum, item) => sum + item.amount, 0);
        const balance = wallets.filter((item) => item.currency === currency).reduce((sum, item) => sum + walletBalance(item, transactions, splits), 0);
        return { currency, income, expense, balance };
      }).filter((item) => item.income || item.expense || item.balance);
      return { ok: true, message: totals.length ? totals.map((item) => `This month: ${item.income} ${item.currency} income, ${item.expense} spent, net ${(item.income - item.expense).toFixed(2)} ${item.currency}. Wallet balance: ${item.balance.toFixed(2)} ${item.currency}.`).join('\n') : 'No financial activity recorded yet.', data: { totals, budgets } };
    }
    if (name === 'get_biggest_expenses') {
      const { start, end } = periodRange(textArg(args, 'period') || 'this month');
      const expenses = (await getTransactions()).filter((item) => item.kind === 'expense' && new Date(item.date) >= start && new Date(item.date) < end);
      const groups = currencies.map((currency) => ({ currency, items: expenses.filter((item) => item.currency === currency).sort((a, b) => b.amount - a.amount).slice(0, 5) })).filter((group) => group.items.length);
      return { ok: true, message: groups.length ? groups.map((group) => group.items.map((item) => `${item.title}: ${item.amount} ${item.currency} · ${new Date(item.date).toLocaleDateString()}`).join('\n')).join('\n\n') : 'No expenses for that period.', data: groups };
    }
    if (name === 'get_salary_plan') {
      const plan = await getSalaryPlan();
      return { ok: true, message: `Salary plan: ${plan.income} ${plan.currency}.\n${plan.allocations.map((item) => `${item.label}: ${item.percentage}%`).join('\n')}`, data: plan };
    }
    if (name === 'get_recurring') {
      const payments = (await getRecurringPayments()).filter((item) => item.active);
      return { ok: true, message: payments.length ? payments.map((item) => `${item.title}: ${item.amount} ${item.currency} · ${item.frequency.toLowerCase()} · day ${item.dueDay}`).join('\n') : 'No active recurring payments are saved.', data: payments };
    }
    if (name === 'get_spending_summary') {
      const period = textArg(args, 'period').toLowerCase();
      const { start, end } = periodRange(period);
      const category = textArg(args, 'category').toLowerCase();
      const totals = new Map<CurrencyCode, number>();
      for (const item of await getTransactions()) {
        const date = new Date(item.date);
        if (item.kind !== 'expense' || date < start || date >= end || (category && item.category.toLowerCase() !== category)) continue;
        totals.set(item.currency, (totals.get(item.currency) ?? 0) + item.amount);
      }
      const label = category ? `${textArg(args, 'category')} spending` : 'Spending';
      const labelPeriod = ['today', 'yesterday', 'this week', 'last week', 'this month', 'last month', 'this year', 'last year'].includes(period) ? period : 'this month';
      return { ok: true, message: totals.size ? `${label} ${labelPeriod}: ${[...totals].map(([currency, amount]) => `${amount.toFixed(2)} ${currency}`).join(' · ')}.` : `No matching expenses ${labelPeriod}.`, data: Object.fromEntries(totals) };
    }
    if (name === 'get_transactions' || name === 'get_expenses') {
      const period = textArg(args, 'period').toLowerCase();
      const { start, end } = periodRange(period);
      const kind = textArg(args, 'kind');
      const tx = (await getTransactions()).filter((item) => (name !== 'get_expenses' || item.kind === 'expense') && (!kind || item.kind === kind) && (!args.category || item.category.toLowerCase() === textArg(args, 'category').toLowerCase()) && (!period || (new Date(item.date) >= start && new Date(item.date) < end)));
      return { ok: true, message: tx.length ? tx.slice(0, 25).map((item) => `${item.title}: ${item.amount} ${item.currency} · ${item.category} · ${new Date(item.date).toLocaleDateString()} · id ${item.id}`).join('\n') : 'No matching transactions found.', data: tx };
    }
    if (name === 'set_budget') {
      const category = textArg(args, 'category'); const limit = numberArg(args, 'limit'); const currency = validateCurrency(args.currency ?? 'MAD');
      if (!category || !Number.isFinite(limit) || limit <= 0 || !currency) return { ok: false, message: 'Budget needs a category, positive limit, and supported currency.' };
      const all = await getBudgets(); const existing = all.find((item) => item.category.toLowerCase() === category.toLowerCase() && item.currency === currency);
      const saved = { ...(existing ? { id: existing.id } : {}), category, limit, currency }; await saveBudget(saved);
      return { ok: true, message: `${existing ? 'Updated' : 'Set'} ${category} monthly budget to ${limit} ${currency}.`, data: saved };
    }
    if (name === 'get_budget') {
      const budgets = await getBudgets(); const filtered = budgets.filter((item) => !args.category || item.category.toLowerCase() === textArg(args, 'category').toLowerCase());
      const now = new Date();
      const transactions = await getTransactions();
      const rows = filtered.map((item) => {
        const spent = transactions.filter((tx) => {
          const date = new Date(tx.date);
          return tx.kind === 'expense' && tx.currency === item.currency && tx.category.toLowerCase() === item.category.toLowerCase() && date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
        }).reduce((sum, tx) => sum + tx.amount, 0);
        return { ...item, spent, remaining: item.limit - spent };
      });
      return { ok: true, message: rows.length ? rows.map((item) => `${item.category}: ${item.remaining.toFixed(2)} ${item.currency} left (${item.spent.toFixed(2)} of ${item.limit} spent this month)`).join('\n') : 'No matching budgets have been set.', data: rows };
    }
    if (name === 'get_financial_insights') {
      const transactions = await getTransactions(); const now = new Date(); const expenses = transactions.filter((item) => item.kind === 'expense' && new Date(item.date).getFullYear() === now.getFullYear() && new Date(item.date).getMonth() === now.getMonth());
      if (!expenses.length) return { ok: true, message: 'There is not enough expense history this month to calculate insights.' };
      const byCurrency = new Map<CurrencyCode, { total: number; categories: Map<string, number> }>();
      expenses.forEach((item) => { const group = byCurrency.get(item.currency) ?? { total: 0, categories: new Map<string, number>() }; group.total += item.amount; group.categories.set(item.category, (group.categories.get(item.category) ?? 0) + item.amount); byCurrency.set(item.currency, group); });
      const budgets = await getBudgets(); const insights = [...byCurrency.entries()].map(([currency, group]) => {
        const top = [...group.categories.entries()].sort((a, b) => b[1] - a[1])[0];
        const exceeded = budgets.filter((budget) => budget.currency === currency && (group.categories.get(budget.category) ?? 0) > budget.limit).map((budget) => ({ category: budget.category, spent: group.categories.get(budget.category) ?? 0, limit: budget.limit }));
        return { currency, spent: group.total, topCategory: top ? { category: top[0], amount: top[1] } : null, overBudget: exceeded };
      });
      return { ok: true, message: insights.map((item) => `This month: ${item.spent.toFixed(2)} ${item.currency}. Highest: ${item.topCategory?.category} (${item.topCategory?.amount.toFixed(2)} ${item.currency}).${item.overBudget.length ? ` Over budget: ${item.overBudget.map((budget) => budget.category).join(', ')}.` : ' No budgets exceeded.'}`).join('\n'), data: insights };
    }
    return { ok: false, message: `Unknown action “${name}”.` };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : 'The action could not be completed.' };
  }
}

export const financeToolNames = ['create_wallet','rename_wallet','edit_wallet','delete_wallet','get_wallets','get_balance','add_transaction','edit_transaction','delete_transaction','clear_transactions','get_transactions','categorize_transaction','set_budget','delete_budget','get_budget','get_expenses','get_biggest_expenses','get_financial_insights','get_spending_summary','get_dashboard','get_salary_plan','get_recurring'] as const;

export function parseAssistantToolCalls(output: string): FinanceToolCall[] | null {
  try {
    const parsed = JSON.parse(output) as { calls?: unknown } | unknown[];
    const calls = Array.isArray(parsed) ? parsed : (parsed as { calls?: unknown }).calls;
    if (!Array.isArray(calls) || calls.length === 0 || calls.length > 5) return null;
    if (!calls.every((call) => !!call && typeof call === 'object' && financeToolNames.includes((call as FinanceToolCall).name as (typeof financeToolNames)[number]) && !!(call as FinanceToolCall).arguments && typeof (call as FinanceToolCall).arguments === 'object')) return null;
    return calls as FinanceToolCall[];
  } catch { return null; }
}
