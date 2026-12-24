import { useCallback, useMemo, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { ChoiceChips, DeleteButton, FeaturePage, FormInput, PrimaryButton } from '../../components/FeaturePage';
import { ProgressBar } from '../../components/ProgressBar';
import { useFinanceUpdates } from '../../utils/financeUpdates';
import { deleteBudget, getBudgets, saveBudget, type Budget } from '../../utils/finance';
import { formatAmount, getTransactions, type LedgerTransaction } from '../../utils/ledger';

const categories = ['Food', 'Bills', 'Transport', 'Shopping', 'Other'] as const;
const currencies = ['MAD', 'EUR', 'USD'] as const;
export default function BudgetsPage() {
  const [items, setItems] = useState<Budget[]>([]); const [transactions, setTransactions] = useState<LedgerTransaction[]>([]); const [category, setCategory] = useState<string>('Food'); const [currency, setCurrency] = useState<Budget['currency']>('MAD'); const [limit, setLimit] = useState('');
  const refresh = useCallback(async () => { const [b, t] = await Promise.all([getBudgets(), getTransactions()]); setItems(b); setTransactions(t); }, []);
  useFinanceUpdates(refresh);
  useFocusEffect(useCallback(() => { refresh(); }, [refresh]));
  const spentFor = useMemo(() => (budget: Budget) => { const now = new Date(); return transactions.filter((tx) => { const date = new Date(tx.date); return tx.kind === 'expense' && tx.category === budget.category && tx.currency === budget.currency && date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth(); }).reduce((sum, tx) => sum + tx.amount, 0); }, [transactions]);
  async function add() { const amount = Number(limit); if (!Number.isFinite(amount) || amount <= 0) return; const existing = items.find((item) => item.category.toLowerCase() === category.toLowerCase() && item.currency === currency); await saveBudget({ ...(existing ? { id: existing.id } : {}), category, currency, limit: amount }); setLimit(''); await refresh(); }
  async function remove(id: string) { const item = items.find((budget) => budget.id === id); if (!item) return; Alert.alert('Delete budget?', `Remove the ${item.category} monthly limit?`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete budget', style: 'destructive', onPress: () => { void deleteBudget(id).then(refresh); } }]); }
  return <FeaturePage title="Budgets" subtitle="Monthly category limits with a clear amount left to spend.">
    {items.length === 0 && <View className="mb-4 rounded-2xl bg-surface p-4"><Text className="text-copy/60">Create a budget to see spending progress here.</Text></View>}
    {items.map((item) => { const spent = spentFor(item); const ratio = Math.min(1, item.limit ? spent / item.limit : 0); return <View key={item.id} className="mb-3 rounded-[22px] bg-surface p-4"><View className="flex-row items-center"><View className="flex-1"><Text className="text-lg font-bold text-copy">{item.category}</Text><Text className="mt-1 text-sm text-copy/50">{formatAmount(Math.max(0, item.limit - spent), item.currency)} remaining</Text></View><DeleteButton onPress={() => remove(item.id)} /></View><View className="mt-4 h-2 overflow-hidden rounded-full bg-ink"><View className="h-full rounded-full bg-plum" style={{ width: `${ratio * 100}%` }} /></View><Text className="mt-2 text-xs text-copy/50">{formatAmount(spent, item.currency)} of {formatAmount(item.limit, item.currency)} this month</Text></View>; })}
    <View className="mt-3 rounded-[24px] bg-surface p-4"><Text className="mb-4 text-lg font-bold text-copy">New monthly budget</Text><Text className="mb-2 text-sm text-copy/60">Category</Text><ChoiceChips options={categories} value={category as (typeof categories)[number]} onChange={setCategory} /><Text className="mb-2 text-sm text-copy/60">Currency</Text><ChoiceChips options={currencies} value={currency} onChange={setCurrency} /><FormInput label="Monthly limit" value={limit} onChangeText={setLimit} placeholder="0" numeric /><PrimaryButton label="Save budget" onPress={add} /></View>
  </FeaturePage>;
}
