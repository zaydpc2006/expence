import { getBudgets, getRecurringPayments, getSalaryPlan, getWallets, walletActivity, getSalaryDistributions, type Wallet } from './finance';
import { getTransactions } from './ledger';
import type { FinanceToolCall } from './assistantTools';

export const assistantCapabilities = `Tools (arguments):
get_wallets {}, get_balance {wallet_name?,currency?}
get_transactions/get_expenses {period?,category?}, get_spending_summary {period?,category?}, get_financial_insights {}
get_salary_plan {}, get_recurring {}
get_budget {category?}, set_budget {category,limit,currency?}
create_wallet {name,opening_balance?,currency?,type?}, rename_wallet {wallet_id,new_name}, delete_wallet {wallet_id}
add_transaction {title,amount,kind,category?,currency?,wallet?}
edit_transaction {transaction_title,title?,amount?,category?,currency?}, categorize_transaction {transaction_title,category}, delete_transaction {transaction_title}
Period: today, yesterday, this week, last week, this month, last month, this year, last year. Kind: income or expense. Currency: MAD, EUR, USD. Default MAD. Salary uses kind income and category Salary.`;

export async function getAssistantContext(message = ''): Promise<string> {
  const [wallets, transactions, budgets, recurring, plan, splits] = await Promise.all([
    getWallets(), getTransactions(), getBudgets(), getRecurringPayments(), getSalaryPlan(), getSalaryDistributions(),
  ]);
  const now = new Date();
  const monthly = transactions.filter((item) => {
    const date = new Date(item.date);
    return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
  });
  const totals = new Map<string, { income: number; expense: number }>();
  for (const item of monthly) {
    const total = totals.get(item.currency) ?? { income: 0, expense: 0 };
    total[item.kind] += item.amount;
    totals.set(item.currency, total);
  }
  const wantsHistory = /transaction|expense|spent|spending|income|purchase|edit|delete|categor/i.test(message);
  const wantsPlan = /salary|recurr|bill|subscription|plan/i.test(message);
  return JSON.stringify({
    today: now.toISOString().slice(0, 10),
    wallets: wallets.slice(0, 20).map((wallet) => {
      const activity = walletActivity(wallet, transactions, splits);
      const balance = Math.round(activity.balance * 100) / 100;
      return { name: wallet.name, currency: wallet.currency, balance, warning: balance <= 0 ? 'empty' : balance <= Math.max(1, activity.funded * 0.1) ? 'low' : 'none' };
    }),
    thisMonth: Object.fromEntries(totals),
    ...(/budget|limit|spend|saving/i.test(message) ? { budgets: budgets.slice(0, 15).map(({ category, limit, currency }) => ({ category, limit, currency })) } : {}),
    ...(wantsPlan ? {
      recurring: recurring.filter((item) => item.active).slice(0, 10).map(({ title, amount, currency, frequency }) => ({ title, amount, currency, frequency })),
      salaryPlan: plan,
    } : {}),
    ...(wantsHistory ? { recentTransactions: transactions.slice(0, 5).map(({ title, amount, currency, kind, category, date }) => ({ title, amount, currency, kind, category, date: date.slice(0, 10) })) } : {}),
  });
}

export function assistantHelpReply(message: string): string | null {
  const text = message.trim().toLowerCase().replace(/[.!?]+$/, '');
  if (/^(hi|hello|hey|good morning|salam|salut)$/.test(text)) return 'Hi! Ask me about your balances, spending, budgets or transactions.';
  if (/^(help|what can you do|what can i ask|how can you help)(?: me)?$/.test(text)) return 'I can show wallet balances, summarize spending, list budgets and transactions, and record expenses or create wallets. You can also ask me to set a budget.';
  if (/^(?:how (?:do|does)|explain|what (?:is|are)) (?:my |the )?budgets?(?: work)?$/.test(text)) return 'A budget is a monthly spending limit for a category. AVALTO compares your recorded expenses with that limit and shows how much remains.';
  if (/^(?:how (?:do|does)|explain|what (?:is|are)) (?:my |the )?wallets?(?: work)?$/.test(text)) return 'Wallets track balances for places your money is held. Transactions and salary allocations contribute to each wallet balance.';
  if (/^(?:how (?:do|does)|explain|what (?:is|are)) (?:my |the )?salary(?: plan| distribution)?(?: work)?$/.test(text)) return 'Your salary plan divides recorded salary income into allocations such as bills, savings and personal spending. You can edit the plan from Salary plan on the overview screen.';
  return null;
}

export function isExplicitAssistantAction(message: string): boolean {
  return /^(?:(?:please|can you|could you|would you)\s+)*(?:create|make|add|log|record|set|update|edit|rename|delete|remove|categorize)\b/i.test(message.trim());
}

export async function getAffordabilityFacts(message: string): Promise<{ facts: string; fallback: string } | null> {
  if (!/\b(can i afford|could i afford|can i buy|could i buy|do i have enough|would i have enough)\b/i.test(message)) return null;
  const prices = message.match(/\d+(?:[.,]\d+)*/g);
  if (!prices?.length) return { facts: 'The purchase price was not specified.', fallback: 'What is the price and currency of the purchase?' };
  const rawPrice = prices[prices.length - 1];
  const separator = Math.max(rawPrice.lastIndexOf('.'), rawPrice.lastIndexOf(','));
  const decimal = separator >= 0 && rawPrice.length - separator - 1 <= 2;
  const amount = Number(decimal ? rawPrice.slice(0, separator).replace(/[.,]/g, '') + '.' + rawPrice.slice(separator + 1) : rawPrice.replace(/[.,]/g, ''));
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const currency = /\b(eur|euros?)\b|€/i.test(message) ? 'EUR' : /\b(usd|dollars?)\b|\$/i.test(message) ? 'USD' : 'MAD';
  const [wallets, transactions, splits, budgets, recurring] = await Promise.all([getWallets(), getTransactions(), getSalaryDistributions(), getBudgets(), getRecurringPayments()]);
  const matching = wallets.filter((wallet) => wallet.currency === currency && wallet.name !== 'Salary');
  if (!matching.length) return { facts: `There are no saved ${currency} wallets to compare with the purchase.`, fallback: `I don’t have a ${currency} wallet balance to compare against that price. Which currency and wallet would you use?` };
  const balance = matching.filter((wallet) => wallet.type !== 'Savings').reduce((sum, wallet) => sum + walletActivity(wallet, transactions, splits).balance, 0);
  const savings = matching.filter((wallet) => wallet.type === 'Savings').reduce((sum, wallet) => sum + walletActivity(wallet, transactions, splits).balance, 0);
  const remaining = Math.round((balance - amount) * 100) / 100;
  const fmt = (value: number) => `${value.toFixed(2)} ${currency}`;
  const now = new Date();
  const limits = budgets.filter((budget) => budget.currency === currency).map((budget) => {
    const spent = transactions.filter((tx) => {
      const date = new Date(tx.date);
      return tx.kind === 'expense' && tx.currency === currency && tx.category.toLowerCase() === budget.category.toLowerCase() && date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
    }).reduce((sum, tx) => sum + tx.amount, 0);
    return { category: budget.category, remaining: budget.limit - spent };
  });
  const relevant = limits.filter((item) => message.toLowerCase().includes(item.category.toLowerCase()));
  const shown = relevant.length ? relevant : limits;
  const budgetNote = shown.length ? ` Monthly budget remaining: ${shown.slice(0, 5).map((item) => `${item.category} ${fmt(item.remaining)}`).join(', ')}.` : '';
  const recurringNote = recurring.some((item) => item.active && item.currency === currency) ? ' Scheduled payments may reduce what you can safely spend.' : '';
  const fallback = remaining >= 0
    ? `Your non-savings wallets total ${fmt(balance)}. After spending ${fmt(amount)}, you’d have ${fmt(remaining)} left before bills and other commitments. Your savings total ${fmt(savings)}.`
    : `Your non-savings wallets total ${fmt(balance)}, which is ${fmt(-remaining)} short of the ${fmt(amount)} purchase. Your savings total ${fmt(savings)}.`;
  return { facts: `Purchase price: ${fmt(amount)}. Non-savings wallet total: ${fmt(balance)}. Savings: ${fmt(savings)}. Non-savings balance after purchase: ${fmt(remaining)}. Bills and commitments are not deducted. Currency defaults to MAD when unspecified.`, fallback: fallback + budgetNote + recurringNote };
}

export function resolveReadFollowup(message: string, history: { role: 'user' | 'assistant'; content: string }[]): string {
  const match = message.trim().match(/^(?:and\s+|what about\s+|how about\s+)?(this month|last month)[?!.]*$/i);
  if (!match) return message;
  const previous = [...history].reverse().find((item) => item.role === 'user' && /\b(spending|spent|expenses?|transactions?|income|spend)\b/i.test(item.content) && /\b(show|what|how|list|check|my|did i)\b/i.test(item.content));
  if (!previous || /\b(add|create|record|set|delete|edit|rename|bought|paid)\b/i.test(previous.content)) return message;
  return `${previous.content.replace(/\b(this month|last month|monthly)\b/gi, '').replace(/[?!.]+$/, '').trim()} ${match[1]}`;
}

export function commonAssistantCalls(message: string, wallets: Wallet[] = []): FinanceToolCall[] | null {
  const parts = message.split(/\s+(?:and then|then|and)\s+(?=(?:show|list|check|create|make|add|log|record|set|update|what|how much)\b)/i);
  if (parts.length > 4) return null;
  const calls = parts.map((part) => commonAssistantCall(part, wallets));
  return calls.every((call): call is FinanceToolCall => call !== null) ? calls : null;
}

// Recognize clear everyday questions without waiting for model inference.
export function commonAssistantCall(message: string, wallets: Wallet[] = []): FinanceToolCall | null {
  const actionText = message.trim().replace(/^(?:please\s+|can you\s+|could you\s+)/i, '').replace(/[.!?]+$/, '');
  const currencyFor = (value: string) => /\b(eur|euros?)\b/i.test(value) ? 'EUR' : /\b(usd|dollars?)\b/i.test(value) ? 'USD' : 'MAD';
  const categoryFor = (value: string) => /\b(coffee|food|lunch|dinner|breakfast|groceries|groceries|restaurant|tea)\b/i.test(value) ? 'Food'
    : /\b(bus|taxi|fuel|transport|train|uber|petrol)\b/i.test(value) ? 'Transport'
      : /\b(rent|bill|bills|internet|electricity|subscription)\b/i.test(value) ? 'Bills'
        : /\b(shopping|clothes|shoes)\b/i.test(value) ? 'Shopping' : 'Other';
  const spent = actionText.match(/^(?:i\s+)?(?:spent|paid)\s+([\d.,]+)\s*(?:mad|eur|usd|dirhams?|euros?|dollars?)?\s+(?:on|for|at)\s+(.+)$/i);
  const bought = actionText.match(/^(?:i\s+)?bought\s+(.+?)\s+for\s+([\d.,]+)\s*(?:mad|eur|usd|dirhams?|euros?|dollars?)?$/i);
  if ((spent || bought) && !/\b(and|then|but)\b/i.test(actionText)) {
    const title = (spent ? spent[2] : bought![1]).trim();
    const amount = Number((spent ? spent[1] : bought![2]).replace(',', '.'));
    if (amount > 0 && Number.isFinite(amount)) return { name: 'add_transaction', arguments: { title, amount, kind: 'expense', category: categoryFor(title), currency: currencyFor(actionText) } };
  }
  const walletRequest = actionText.match(/^(?:create|make|add)\s+(?:a\s+|an\s+)?(?:new\s+)?wallet\s+(?:(?:called|named)\s+)?(.+?)(?:\s+(?:with|starting (?:at|with)|opening balance(?: of)?)\s+([\d.,]+)\s*(?:mad|eur|usd|dirhams?|euros?|dollars?)?)?$/i);
  if (walletRequest && !/\b(and|then|but)\b/i.test(actionText)) {
    const name = walletRequest[1].trim().replace(/^["']|["']$/g, '');
    const openingBalance = walletRequest[2] ? Number(walletRequest[2].replace(',', '.')) : 0;
    if (name && Number.isFinite(openingBalance)) return { name: 'create_wallet', arguments: { name, opening_balance: openingBalance, currency: currencyFor(actionText) } };
  }
  const expenseRequest = actionText.match(/^(?:record|log|add)\s+(?:an?\s+)?(?:expense|purchase)\s+(?:of\s+)?([\d.,]+)\s*(?:mad|eur|usd|dirhams?|euros?|dollars?)?\s+(?:for|on)\s+(.+)$/i);
  if (expenseRequest && !/\b(and|then|but)\b/i.test(actionText)) {
    const amount = Number(expenseRequest[1].replace(',', '.'));
    if (amount > 0 && Number.isFinite(amount)) return { name: 'add_transaction', arguments: { title: expenseRequest[2].trim(), amount, kind: 'expense', category: categoryFor(expenseRequest[2]), currency: currencyFor(actionText) } };
  }
  const budget = actionText.match(/^(?:set|make|update)\s+(?:my\s+|a\s+|the\s+)?(.+?)\s+budget\s+(?:to|at|of|for)\s+([\d.,]+)\s*(?:mad|eur|usd|dirhams?|euros?|dollars?)?$/i);
  if (budget && !/\b(and|then|but)\b/i.test(actionText)) {
    const limit = Number(budget[2].replace(',', '.'));
    if (limit > 0 && Number.isFinite(limit)) return { name: 'set_budget', arguments: { category: budget[1].trim().replace(/^monthly\s+/i, ''), limit, currency: currencyFor(actionText) } };
  }
  const text = message.trim().toLowerCase();
  if (/\b(delete|remove|rename|edit|change|create|add|record|set|move|transfer|afford|can i|should i|how do|how does|why|explain|tell me about)\b/.test(text)) return null;
  const asksForData = /\b(show|list|what|how much|how many|tell me|check|my|i spent|did i spend|balance|balances)\b/.test(text);
  if (!asksForData) return null;
  const period = text.match(/\b(today|yesterday|this week|last week|this month|last month|this year|last year)\b/)?.[1]
    ?? (/\bmonthly\b/.test(text) ? 'this month' : undefined);
  if (/\b(insight|insights|analyse|analyze|analysis|spending habits|financial summary)\b/.test(text)) return { name: 'get_financial_insights', arguments: {} };
  if (/\b(salary plan|salary allocation|salary distribution)\b/.test(text)) return { name: 'get_salary_plan', arguments: {} };
  if (/\b(recurring|scheduled payments|upcoming bills|subscriptions)\b/.test(text)) return { name: 'get_recurring', arguments: {} };
  if (/\b(budgets?|budget limits?)\b/.test(text)) {
    const category = ['Food', 'Bills', 'Transport', 'Shopping', 'Other'].find((item) => new RegExp(`\\b${item.toLowerCase()}\\b`).test(text));
    return { name: 'get_budget', arguments: category ? { category } : {} };
  }
  if (/\b(expenses?|spent|spending|spend)\b/.test(text)) {
    const category = ['Food', 'Bills', 'Transport', 'Shopping', 'Other'].find((item) => new RegExp(`\\b${item.toLowerCase()}\\b`).test(text));
    return { name: 'get_spending_summary', arguments: { period: period ?? 'this month', ...(category ? { category } : {}) } };
  }
  if (/\b(transactions?|transaction history|activity|income)\b/.test(text)) return { name: 'get_transactions', arguments: { ...(period ? { period } : {}), ...(/\bincome\b/.test(text) ? { kind: 'income' } : {}) } };
  if (/\b(balance|balances|how much money|how much do i have|wallets?|how much is in|what is in|what's in)\b/.test(text)) {
    const currency = text.match(/\b(mad|eur|usd)\b/)?.[1].toUpperCase();
    const wallet = [...wallets].sort((a, b) => b.name.length - a.name.length).find((item) => text.includes(item.name.toLowerCase()));
    return { name: /\bwallets\b/.test(text) && !wallet ? 'get_wallets' : 'get_balance', arguments: { ...(currency ? { currency } : {}), ...(wallet ? { wallet_name: wallet.name } : {}) } };
  }
  return null;
}
