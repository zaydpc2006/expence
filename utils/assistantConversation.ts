import { commonAssistantCalls, getAffordabilityFacts, resolveReadFollowup } from './assistantContext';
import { parseAssistantToolCalls, runFinanceTool, type FinanceToolCall } from './assistantTools';
import { converseWithModel, getModelStatus, planWithModel } from './localAssistant';
import { getWallets } from './finance';
import { getTransactions, type CurrencyCode, type LedgerTransaction } from './ledger';

type History = { role: 'user' | 'assistant'; content: string }[];
type Slot = 'wallet' | 'name' | 'title' | 'amount' | 'category' | 'limit' | 'transaction' | 'kind';
export type ConversationState = {
  pending?: { call: FinanceToolCall; slot: Slot; candidates?: string[] };
  confirmation?: FinanceToolCall;
  confirmAfter?: number;
  recentTransactionId?: string;
};
export type ConversationResult = { text: string; state: ConversationState };
const call = (name: string, args: Record<string, unknown> = {}): FinanceToolCall => ({ name, arguments: args });
const amountOf = (text: string) => {
  if (/[-−]\s*[$€]?\s*\d/.test(text)) return undefined;
  const raw = text.match(/\d+(?:[.,]\d+)*/)?.[0];
  if (!raw) return undefined;
  const parts = raw.split(/[.,]/);
  const last = parts.at(-1)!;
  let normalized: string;
  if (parts.length === 1) normalized = raw;
  else if (last.length <= 2 && parts.slice(1, -1).every((part) => part.length === 3)) {
    normalized = parts.slice(0, -1).join('') + '.' + last;
  } else if (parts.slice(1).every((part) => part.length === 3)) normalized = parts.join('');
  else return undefined;
  const value = Number(normalized);
  return Number.isFinite(value) && value > 0 ? value : undefined;
};
const currencyOf = (text: string): CurrencyCode | undefined => /\$|\b(?:usd|dollars?)\b/i.test(text) ? 'USD' : /€|\b(?:eur|euros?)\b/i.test(text) ? 'EUR' : /\b(?:mad|dirhams?)\b/i.test(text) ? 'MAD' : undefined;
const categoryOf = (text: string) => /\b(food|lunch|dinner|breakfast|groceries|coffee|restaurant|tea)\b/i.test(text) ? 'Food'
  : /\b(transport|taxi|uber|fuel|train|bus|petrol)\b/i.test(text) ? 'Transport'
    : /\b(rent|bills?|electricity|internet|subscription)\b/i.test(text) ? 'Bills'
      : /\b(shopping|clothes|shoes)\b/i.test(text) ? 'Shopping' : 'Other';
const hasNewRequest = (text: string) => /^(?:please\s+|can you\s+|could you\s+)?(?:create|add|record|log|delete|remove|edit|update|rename|set|show|list|what|how|can i|could i|do i|i (?:spent|bought|paid|received|earned|got))\b/i.test(text);
const entireHistory = (text: string) => /^(?:please\s+|can you\s+|could you\s+)?(?:clear|erase|delete|remove)\s+(?:(?:all\s+(?:of\s+)?(?:my\s+|the\s+)?|my\s+|the\s+)?(?:transactions|transaction history|history)|(?:my\s+|the\s+)?(?:entire|whole)\s+(?:transaction history|history))[.!]?$/i.test(text.trim());
const label = (item: LedgerTransaction) => `${item.title} · ${item.amount} ${item.currency} · ${new Date(item.date).toLocaleDateString()}`;

async function execute(action: FinanceToolCall, state: ConversationState): Promise<ConversationResult> {
  const args = { ...action.arguments };
  const wallets = await getWallets();
  const ask = (slot: Slot, text: string, candidates?: string[]): ConversationResult => ({
    text, state: { ...state, confirmation: undefined, pending: { call: { ...action, arguments: args }, slot, candidates } },
  });
  if (action.name === 'create_wallet' && !args.name) return ask('name', 'What would you like to name the wallet?');
  if (action.name === 'set_budget') {
    if (!args.category) return ask('category', 'Which category is the budget for?');
    if (!args.limit) return ask('limit', `What monthly limit should I set for ${args.category}?`);
  }
  if (action.name === 'add_transaction') {
    if (args.kind !== 'income' && args.kind !== 'expense') return ask('kind', 'Was this income or an expense?');
    if (!args.title) return ask('title', 'What was the transaction for?');
    if (!args.amount) return ask('amount', `How much was ${args.title}?`);
    if (!args.category) args.category = args.kind === 'income' ? 'Other income' : categoryOf(String(args.title));
    if (args.kind === 'income' && /\bsalary\b/i.test(String(args.title))) args.category = 'Salary';
    if (args.kind === 'income' && String(args.category).toLowerCase() === 'salary') {
      args.wallet = 'Salary';
    } else {
      const available = wallets.filter((wallet) => !/^Salary(?: · (?:MAD|EUR|USD))?$/.test(wallet.name) && (!args.currency || wallet.currency === args.currency));
      const wallet = available.find((item) => item.name.toLowerCase() === String(args.wallet ?? '').toLowerCase());
      if (!wallet) return ask('wallet', available.length ? `Which wallet should I use? ${available.map((item) => item.name).join(', ')}.` : 'There is no wallet in that currency. Create one first or choose a different currency.');
      args.wallet = wallet.name;
      args.currency = wallet.currency;
    }
  }
  const result = await runFinanceTool({ ...action, arguments: args });
  const next: ConversationState = { ...state, pending: undefined, confirmation: undefined };
  if (!result.ok && result.needsConfirmation && result.pendingAction) {
    next.confirmation = result.pendingAction;
    if (['add_transaction', 'edit_transaction', 'categorize_transaction'].includes(action.name)) next.confirmAfter = Date.now() + 5000;
  }
  if (result.ok && (action.name === 'add_transaction' || action.name === 'edit_transaction') && result.data && typeof result.data === 'object' && 'id' in result.data) {
    next.recentTransactionId = String(result.data.id);
  }
  return { text: result.message, state: next };
}

export async function runConversation(message: string, state: ConversationState, history: History, onText?: (text: string) => void): Promise<ConversationResult> {
  const input = message.trim();
  if (!input) return { text: 'What would you like to do?', state };
  if (state.confirmation && /^(?:yes|confirm|delete it|yes,? delete)[.!]?$/i.test(input)) return confirmConversation(state);
  if (/^(?:no|cancel|never mind|nevermind|stop)[.!]?$/i.test(input)) return { text: 'Cancelled.', state: { recentTransactionId: state.recentTransactionId } };
  if (state.pending && !hasNewRequest(input)) {
    const { call: pending, slot, candidates } = state.pending;
    const args = { ...pending.arguments };
    if (slot === 'transaction' && candidates) {
      const index = /^\d+$/.test(input) ? Number(input) - 1 : -1;
      if (index < 0 || !candidates[index]) return { text: 'Reply with the number of the transaction to select it.', state };
      args.transaction_id = candidates[index];
    } else if (slot === 'amount' || slot === 'limit') {
      const amount = amountOf(input);
      if (!amount) return { text: 'Please enter a positive amount.', state };
      args[slot] = amount;
      if (currencyOf(input)) args.currency = currencyOf(input);
    } else if (slot === 'kind') {
      if (!/^(?:income|expense|spending)$/i.test(input)) return { text: 'Please choose income or expense.', state };
      args.kind = /^income$/i.test(input) ? 'income' : 'expense';
    } else if (slot === 'wallet') {
      const wallets = await getWallets();
      const wallet = wallets.find((item) => item.name.toLowerCase() === input.toLowerCase());
      if (!wallet) return { text: 'That wallet was not found. Please use an existing wallet name.', state };
      if (args.currency && args.currency !== wallet.currency) return { text: `That wallet uses ${wallet.currency}. Choose a wallet in ${args.currency}.`, state };
      args.wallet = wallet.name;
    } else if (slot !== 'transaction') args[slot] = input;
    return execute({ ...pending, arguments: args }, { ...state, pending: undefined, confirmation: undefined });
  }
  const fresh: ConversationState = { recentTransactionId: state.recentTransactionId };
  if (/\b(?:biggest|largest|highest|top)\b.*\b(?:expenses?|spendings?|purchases?)\b/i.test(input)) {
    const period = input.match(/\b(today|yesterday|this week|last week|this month|last month|this year|last year)\b/i)?.[1].toLowerCase();
    return { text: (await runFinanceTool(call('get_biggest_expenses', { period }))).message, state: fresh };
  }
  if (/\b(?:sav(?:e|ed|ings)|financial summary|dashboard|net income)\b/i.test(input) && /\b(?:how much|show|summary|stats|statistics|my)\b/i.test(input) && !/\b(?:create|add|edit|delete|set|plan|distribution)\b/i.test(input)) {
    return { text: (await runFinanceTool(call('get_dashboard'))).message, state: fresh };
  }
  if (/^how much (?:can|could) i afford(?: to spend)?[?!.]?$/i.test(input)) {
    const [balance, budgets] = await Promise.all([runFinanceTool(call('get_balance')), runFinanceTool(call('get_budget'))]);
    return { text: `Wallet balances\n${balance.message}\n\nMonthly budgets\n${budgets.message}\nBills and other commitments can reduce what is safe to spend.`, state: fresh };
  }
  if (/\b(?:where (?:is|did) my money (?:go|going)|am i overspending)\b/i.test(input)) {
    const [insights, budgets] = await Promise.all([runFinanceTool(call('get_financial_insights')), runFinanceTool(call('get_budget'))]);
    return { text: `${insights.message}\n\n${budgets.message}`, state: fresh };
  }
  if (/^i have\s+[$€]?\s*\d.*\b(?:left|remaining)\b[.!]?$/i.test(input)) {
    return { text: `Your recorded wallet balances are\n${(await runFinanceTool(call('get_balance'))).message}\nI haven’t recorded a transaction.`, state: fresh };
  }
  if (/\b(?:transfer|move|send)\b.*\b(?:wallet|money|mad|usd|eur)\b/i.test(input)) {
    return { text: 'Wallet transfers are not supported by the current ledger. No transaction was recorded.', state: fresh };
  }
  const affordability = await getAffordabilityFacts(input);
  if (affordability) return { text: affordability.fallback, state: fresh };
  if (/^(?:actually[, ]+)?(?:make it|change it|update it|it was)\s+[$€]?\s*\d/i.test(input) && state.recentTransactionId && amountOf(input)) {
    return execute(call('edit_transaction', { transaction_id: state.recentTransactionId, amount: amountOf(input) }), fresh);
  }
  if (/^(?:please\s+|can you\s+)?(?:clear|erase|delete|remove)\b.*\b(?:all|entire|history)\b/i.test(input) && /\b(?:transactions?|history|expenses?)\b/i.test(input)) {
    if (!entireHistory(input)) return { text: 'That request may refer to a subset. Specify individual transactions, or ask to clear the entire history.', state: fresh };
    if (/\bexpenses?\b/i.test(input) && !/\b(?:transactions?|history)\b/i.test(input)) return { text: 'To clear all transactions, say “clear transaction history”. To delete expenses only, select each expense individually.', state: fresh };
    return execute(call('clear_transactions'), fresh);
  }
  if (/^(?:please\s+|can you\s+)?(?:delete|remove)\b/i.test(input) && /\b(?:spending|expense|transaction|purchase)\b/i.test(input)) {
    const tx = await getTransactions();
    const day = /\byesterday\b/i.test(input) ? 1 : /\btoday\b/i.test(input) ? 0 : undefined;
    const date = new Date();
    if (day !== undefined) date.setDate(date.getDate() - day);
    const matches = tx.filter((item) => (day === undefined || new Date(item.date).toDateString() === date.toDateString()) && (!/\b(?:spending|expense|purchase)\b/i.test(input) || item.kind === 'expense'));
    const named = matches.filter((item) => input.toLowerCase().includes(item.title.toLowerCase()));
    const selected = named.length ? named : day !== undefined ? matches : [];
    if (!selected.length) return { text: 'Which transaction should I delete? Give its title or date.', state: fresh };
    if (selected.length > 1) return {
      text: `Which transaction do you mean?\n${selected.map((item, i) => `${i + 1}. ${label(item)}`).join('\n')}`,
      state: { ...fresh, pending: { call: call('delete_transaction'), slot: 'transaction', candidates: selected.map((item) => item.id) } },
    };
    return execute(call('delete_transaction', { transaction_id: selected[0].id }), fresh);
  }
  const cleaned = input.replace(/^(?:please\s+|can you\s+|could you\s+)/i, '').replace(/[.!?]+$/, '');
  const rename = cleaned.match(/^(?:rename|change)\s+(?:the\s+)?wallet\s+(.+?)\s+to\s+(.+)$/i);
  if (rename) return execute(call('rename_wallet', { wallet_id: rename[1].trim(), new_name: rename[2].trim() }), fresh);
  const removeWallet = cleaned.match(/^(?:delete|remove)\s+(?:the\s+)?wallet\s+(.+)$/i);
  if (removeWallet) return execute(call('delete_wallet', { wallet_id: removeWallet[1].trim() }), fresh);
  const removeBudget = cleaned.match(/^(?:delete|remove)\s+(?:the\s+)?budget\s+(?:for\s+)?(.+)$/i);
  if (removeBudget) return execute(call('delete_budget', { category: removeBudget[1].trim(), ...(currencyOf(input) ? { currency: currencyOf(input) } : {}) }), fresh);
  const edit = cleaned.match(/^(?:edit|update|change)\s+(?:the\s+)?(?:expense|transaction|spending|purchase)\s+(.+?)\s+to\s+[$€]?\s*([\d.,]+)\s*(?:mad|usd|eur)?$/i);
  if (edit) {
    const matches = (await getTransactions()).filter((item) => item.title.toLowerCase() === edit[1].trim().toLowerCase());
    if (!matches.length) return { text: 'I couldn’t find a transaction with that exact title.', state: fresh };
    const action = call('edit_transaction', { amount: amountOf(edit[2]) });
    if (matches.length > 1) return {
      text: `Which transaction do you mean?\n${matches.map((item, index) => `${index + 1}. ${label(item)}`).join('\n')}`,
      state: { ...fresh, pending: { call: action, slot: 'transaction', candidates: matches.map((item) => item.id) } },
    };
    return execute({ ...action, arguments: { ...action.arguments, transaction_id: matches[0].id } }, fresh);
  }
  const wallet = cleaned.match(/^(?:create|make|add)\s+(?:a\s+|an\s+)?(?:new\s+)?wallet(?:\s+(?:(?:called|named)\s+)?(.+?))?(?:\s+with\s+([\d.,]+)\s*(?:mad|usd|eur)?)?$/i);
  if (wallet) return execute(call('create_wallet', { ...(wallet[1] ? { name: wallet[1].trim() } : {}), ...(wallet[2] ? { opening_balance: amountOf(wallet[2]) } : {}), ...(currencyOf(input) ? { currency: currencyOf(input) } : {}) }), fresh);
  const budget = cleaned.match(/^(?:create|make|add|set|update)\s+(?:a\s+|an\s+|my\s+)?(?:new\s+)?(?:budget(?:\s+for\s+([a-z ]+?))?|([a-z ]+?)\s+budget)(?:\s+(?:to|of|at|for)\s+([\d.,]+)\s*(?:mad|usd|eur)?)?$/i);
  if (budget) return execute(call('set_budget', { ...(budget[1] || budget[2] ? { category: (budget[1] || budget[2]).trim() } : {}), ...(budget[3] ? { limit: amountOf(budget[3]) } : {}), ...(currencyOf(input) ? { currency: currencyOf(input) } : {}) }), fresh);
  const dated = /\byesterday\b/i.test(cleaned) ? 1 : /\btoday\b/i.test(cleaned) ? 0 : undefined;
  const transactionText = cleaned.replace(/\s+(?:yesterday|today)$/i, '');
  const spending = transactionText.match(/^(?:i\s+)?(?:spent|paid)\s+[$€]?\s*([\d.,]+)\s*(?:mad|usd|eur|dirhams?|dollars?|euros?)?(?:\s+(?:on|for|at)\s+(.+))?$/i)
    ?? transactionText.match(/^(?:add|record|log)\s+(?:an?\s+)?(?:spending|expense|purchase)\s+(?:of\s+)?[$€]?\s*([\d.,]+)\s*(?:mad|usd|eur)?(?:\s+(?:for|on)\s+(.+))?$/i);
  const bought = transactionText.match(/^(?:i\s+)?bought\s+(.+?)(?:\s+for\s+[$€]?\s*([\d.,]+)\s*(?:mad|usd|eur|dirhams?|dollars?|euros?)?)?$/i);
  const income = transactionText.match(/^(?:i\s+)?(?:received|earned|got|was paid)\s+[$€]?\s*([\d.,]+)\s*(?:mad|usd|eur|dirhams?|dollars?|euros?)?(?:\s+(?:for|as|from)\s+(.+))?$/i)
    ?? transactionText.match(/^(?:add|record|log)\s+(?:an?\s+)?income\s+(?:of\s+)?[$€]?\s*([\d.,]+)\s*(?:mad|usd|eur)?(?:\s+(?:for|from)\s+(.+))?$/i)
    ?? (() => {
      const match = transactionText.match(/^(?:i\s+)?(?:received|earned|got)\s+(?:my\s+)?(salary|bonus|income)\s+(?:of|for)\s+[$€]?\s*([\d.,]+)\s*(?:mad|usd|eur)?$/i);
      return match ? [match[0], match[2], match[1]] as RegExpMatchArray : null;
    })();
  if (spending || bought || income) {
    const kind = income ? 'income' : 'expense';
    const amount = bought ? (bought[2] ? amountOf(bought[2]) : undefined) : amountOf((spending ?? income)![1]);
    let title = bought ? bought[1] : (spending ?? income)![2] ?? '';
    const wallets = await getWallets();
    const wallet = wallets.find((item) => title.toLowerCase().endsWith(` from ${item.name.toLowerCase()}`) || title.toLowerCase().endsWith(` with ${item.name.toLowerCase()}`) || title.toLowerCase().endsWith(` using ${item.name.toLowerCase()}`));
    if (wallet) {
      const suffix = [' from ', ' with ', ' using '].find((part) => title.toLowerCase().endsWith(part + wallet.name.toLowerCase()));
      if (suffix) title = title.slice(0, -(suffix.length + wallet.name.length)).trim();
    }
    const currency = currencyOf(input);
    const date = dated === undefined ? undefined : new Date();
    if (date && dated) date.setDate(date.getDate() - dated);
    return execute(call('add_transaction', { kind, ...(amount ? { amount } : {}), ...(title ? { title, category: kind === 'income' && /salary/i.test(title) ? 'Salary' : categoryOf(title) } : {}), ...(currency ? { currency } : {}), ...(wallet ? { wallet: wallet.name } : {}), ...(date ? { date: date.toISOString() } : {}) }), fresh);
  }
  const resolved = resolveReadFollowup(input, history);
  const reads = commonAssistantCalls(resolved, await getWallets());
  if (reads?.every((item) => item.name.startsWith('get_'))) {
    const results = [];
    for (const item of reads) { const result = await runFinanceTool(item); results.push(result.message); if (!result.ok) break; }
    return { text: results.join('\n'), state: fresh };
  }
  if (!getModelStatus().downloaded) return { text: 'Download the offline model for open-ended requests. I can also help with wallets, budgets and transactions.', state: fresh };
  const plan = await planWithModel(resolved, history);
  const calls = plan?.calls.length ? parseAssistantToolCalls(JSON.stringify(plan.calls)) : null;
  if (calls) {
    const readOnly = calls.every((item) => item.name.startsWith('get_'));
    const intent = /^(?:please\s+|can you\s+|could you\s+)?(?:create|add|record|log|track|delete|remove|edit|update|rename|set|categorize|put|i want|i(?:'d| would) like|i need|i (?:just )?(?:spent|paid|bought|received|earned))\b/i.test(input);
    if (!readOnly && (!intent || calls.length !== 1 || /\b(?:if|hypothetically|don.t|do not|should i|going to|want to buy|would i)\b/i.test(input))) {
      return { text: 'Please specify the change you want and the record to change.', state: fresh };
    }
    const action = calls[0];
    if (!readOnly && !matchesIntent(action.name, input)) return { text: 'Which financial record would you like to change?', state: fresh };
    if (!readOnly) {
      const lower = input.toLowerCase();
      const mentioned = (value: unknown) => typeof value === 'string' && value.length > 0 && lower.includes(value.toLowerCase());
      if (action.name === 'create_wallet') {
        if (!mentioned(action.arguments.name)) delete action.arguments.name;
        if (action.arguments.opening_balance !== undefined && Number(action.arguments.opening_balance) !== amountOf(input)) delete action.arguments.opening_balance;
      }
      if (action.name === 'set_budget') {
        if (!mentioned(action.arguments.category)) delete action.arguments.category;
        if (Number(action.arguments.limit) !== amountOf(input)) delete action.arguments.limit;
      }
      if (['rename_wallet', 'edit_wallet', 'delete_wallet'].includes(action.name)) {
        const wallets = await getWallets();
        const wallet = wallets.find((item) => (item.id === action.arguments.wallet_id || item.name.toLowerCase() === String(action.arguments.wallet_id).toLowerCase()) && mentioned(item.name));
        if (!wallet) return { text: 'Which existing wallet should I change?', state: fresh };
        action.arguments.wallet_id = wallet.id;
        if (action.name === 'rename_wallet' && !mentioned(action.arguments.new_name)) return { text: 'What should the new wallet name be?', state: fresh };
      }
      if (action.name === 'delete_budget' && !mentioned(action.arguments.category)) return { text: 'Which budget should I delete?', state: fresh };
      if (['edit_transaction', 'categorize_transaction', 'delete_transaction'].includes(action.name) && !mentioned(action.arguments.transaction_title)) {
        return { text: 'Please specify the exact transaction title or date.', state: fresh };
      }
      if (['edit_transaction', 'categorize_transaction', 'delete_transaction'].includes(action.name)) delete action.arguments.transaction_id;
      if (action.name === 'clear_transactions' && !entireHistory(input)) {
        return { text: 'Specify the entire history or the individual transactions to delete.', state: fresh };
      }
      if (action.name === 'edit_wallet') {
        if (action.arguments.type && !mentioned(action.arguments.type)) delete action.arguments.type;
        if (action.arguments.opening_balance !== undefined && Number(action.arguments.opening_balance) !== amountOf(input)) delete action.arguments.opening_balance;
      }
      if (currencyOf(input)) action.arguments.currency = currencyOf(input);
      else delete action.arguments.currency;
    }
    if (!readOnly && action.name === 'add_transaction') {
      if ((input.match(/\d+(?:[.,]\d+)?/g) ?? []).length > 1) return { text: 'Which amount should I record? Please give one amount and the transaction details.', state: fresh };
      const income = /\b(?:income|received|earned|salary|bonus)\b/i.test(input);
      const expense = /\b(?:expense|spending|spent|paid|bought|purchase)\b/i.test(input);
      if (income === expense) delete action.arguments.kind;
      else action.arguments.kind = income ? 'income' : 'expense';
      if (amountOf(input)) action.arguments.amount = amountOf(input);
      else delete action.arguments.amount;
      if (action.arguments.wallet && !(await getWallets()).some((item) => item.name.toLowerCase() === String(action.arguments.wallet).toLowerCase() && input.toLowerCase().includes(item.name.toLowerCase()))) delete action.arguments.wallet;
      if (!action.arguments.title || !input.toLowerCase().includes(String(action.arguments.title).toLowerCase())) delete action.arguments.title;
    }
    if (readOnly) {
      const results = await Promise.all(calls.map((item) => runFinanceTool(item)));
      return { text: results.map((item) => item.message).join('\n'), state: fresh };
    }
    return execute(action, fresh);
  }
  if (plan?.reply && !hasNewRequest(input)) return { text: plan.reply, state: fresh };
  return { text: await converseWithModel(input, history, onText), state: fresh };
}

function matchesIntent(name: string, input: string) {
  if (name === 'create_wallet') return /\bwallet\b/i.test(input) && /\b(create|add|make|new|set up)\b/i.test(input);
  if (name === 'rename_wallet' || name === 'edit_wallet') return /\bwallet\b/i.test(input) && /\b(rename|edit|update)\b/i.test(input);
  if (name === 'delete_wallet') return /\bwallet\b/i.test(input) && /\b(delete|remove)\b/i.test(input);
  if (name === 'set_budget') return /\bbudget\b/i.test(input) && /\b(create|add|make|set|update|edit|new)\b/i.test(input);
  if (name === 'delete_budget') return /\bbudget\b/i.test(input) && /\b(delete|remove)\b/i.test(input);
  if (name === 'clear_transactions') return /\b(clear|delete|remove)\b.*\b(history|all)\b/i.test(input);
  if (name === 'delete_transaction') return /\b(delete|remove)\b/i.test(input);
  if (name === 'edit_transaction' || name === 'categorize_transaction') return /\b(edit|update|categorize)\b/i.test(input);
  return name === 'add_transaction' && /\b(add|record|log|track|put|spent|paid|bought|received|earned)\b/i.test(input);
}

export async function confirmConversation(state: ConversationState): Promise<ConversationResult> {
  if (!state.confirmation) return { text: 'There is no pending deletion.', state };
  if (state.confirmAfter && Date.now() < state.confirmAfter) return { text: 'Please wait for the balance warning countdown before confirming.', state };
  const result = await runFinanceTool(state.confirmation, true);
  const recentTransactionId = result.ok && result.data && typeof result.data === 'object' && 'id' in result.data
    ? String(result.data.id) : state.recentTransactionId;
  return { text: result.message, state: { ...state, recentTransactionId, confirmation: undefined, confirmAfter: undefined, pending: undefined } };
}
