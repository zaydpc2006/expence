import { useCallback, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { ChoiceChips, DeleteButton, FeaturePage, FormInput, PrimaryButton } from '../../components/FeaturePage';
import { deleteRecurringPayment, getRecurringPayments, saveRecurringPayment, type RecurringPayment } from '../../utils/finance';
import { formatAmount } from '../../utils/ledger';

const categories = ['Bills', 'Rent', 'Subscriptions', 'Other'] as const;
const currencies = ['MAD', 'EUR', 'USD'] as const;
const frequencies = ['Monthly', 'Weekly'] as const;
export default function RecurringPage() {
  const [items, setItems] = useState<RecurringPayment[]>([]); const [title, setTitle] = useState(''); const [amount, setAmount] = useState(''); const [dueDay, setDueDay] = useState('1'); const [category, setCategory] = useState<RecurringPayment['category']>('Bills'); const [currency, setCurrency] = useState<RecurringPayment['currency']>('MAD'); const [frequency, setFrequency] = useState<RecurringPayment['frequency']>('Monthly');
  const refresh = useCallback(async () => setItems(await getRecurringPayments()), []);
  useFocusEffect(useCallback(() => { refresh(); }, [refresh]));
  async function add() { const value = Number(amount); const day = Math.max(1, Math.min(31, Math.round(Number(dueDay)))); if (!title.trim() || !Number.isFinite(value) || value <= 0) return; await saveRecurringPayment({ title: title.trim(), amount: value, dueDay: Number.isFinite(day) ? day : 1, category, currency, frequency }); setTitle(''); setAmount(''); await refresh(); }
  async function remove(id: string) { const item = items.find((payment) => payment.id === id); if (!item) return; Alert.alert('Delete recurring payment?', `Remove ${item.title} from scheduled payments?`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete payment', style: 'destructive', onPress: () => { void deleteRecurringPayment(id).then(refresh); } }]); }
  return <FeaturePage title="Recurring payments" subtitle="Keep rent, bills and subscriptions visible before they are due.">
    {items.length === 0 && <View className="mb-4 rounded-2xl bg-surface p-4"><Text className="text-copy/60">Your scheduled payments will appear here.</Text></View>}
    {items.map((item) => <View key={item.id} className="mb-2 flex-row items-center rounded-[22px] bg-surface p-4"><View className="mr-3 h-10 w-10 items-center justify-center rounded-full bg-plum/20"><Text className="font-bold text-plum-light">{item.dueDay}</Text></View><View className="flex-1"><Text className="font-bold text-copy">{item.title}</Text><Text className="mt-1 text-xs text-copy/50">{item.category} · due day {item.dueDay} · {item.frequency.toLowerCase()}</Text></View><View className="items-end"><Text className="font-bold text-copy">{formatAmount(item.amount, item.currency)}</Text><DeleteButton onPress={() => remove(item.id)} /></View></View>)}
    <View className="mt-4 rounded-[24px] bg-surface p-4"><Text className="mb-4 text-lg font-bold text-copy">Add scheduled payment</Text><FormInput label="Payment name" value={title} onChangeText={setTitle} placeholder="e.g. Internet bill" /><FormInput label="Amount" value={amount} onChangeText={setAmount} placeholder="0" numeric /><FormInput label="Due day (1–31)" value={dueDay} onChangeText={setDueDay} placeholder="1" numeric /><Text className="mb-2 text-sm text-copy/60">Category</Text><ChoiceChips options={categories} value={category} onChange={setCategory} /><Text className="mb-2 text-sm text-copy/60">Frequency</Text><ChoiceChips options={frequencies} value={frequency} onChange={setFrequency} /><Text className="mb-2 text-sm text-copy/60">Currency</Text><ChoiceChips options={currencies} value={currency} onChange={setCurrency} /><PrimaryButton label="Save payment" onPress={add} /></View>
  </FeaturePage>;
}
