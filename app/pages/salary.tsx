import { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { AllocationChart } from '../../components/AllocationChart';
import { ChoiceChips, FeaturePage, FormInput, PrimaryButton } from '../../components/FeaturePage';
import { applySalaryDistribution, getSalaryDistributions, getSalaryPlan, saveSalaryPlan, type PlanAllocation } from '../../utils/finance';
import { getTransactions, type CurrencyCode } from '../../utils/ledger';

const currencies = ['MAD', 'EUR', 'USD'] as const;
type EditableAllocation = Omit<PlanAllocation, 'percentage'> & { percentage: string };
export default function SalaryPage() {
  const [income, setIncome] = useState('8000');
  const [currency, setCurrency] = useState<CurrencyCode>('MAD');
  const [allocations, setAllocations] = useState<EditableAllocation[]>([]);
  const [dirty, setDirty] = useState(false);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState('');
  useFocusEffect(useCallback(() => {
    void getSalaryPlan().then((plan) => {
      setIncome(String(plan.income)); setCurrency(plan.currency);
      setAllocations(plan.allocations.map((item) => ({ ...item, percentage: String(+item.percentage.toFixed(2)) })));
      setDirty(false);
    });
  }, []));
  const total = useMemo(() => allocations.reduce((sum, item) => sum + (Number(item.percentage) || 0), 0), [allocations]);
  function changePercentage(id: string, value: string) {
    const cleaned = value.replace(/,/g, '.').replace(/[^\d.]/g, '');
    if (!/^\d{0,3}(\.\d{0,2})?$/.test(cleaned)) return;
    setAllocations((current) => current.map((item) => item.id === id ? { ...item, percentage: cleaned } : item));
    setDirty(true); setMessage('');
  }
  async function save() {
    const amount = Number(income);
    if (!Number.isFinite(amount) || amount < 0 || total > 100.00001 || !allocations.length) {
      Alert.alert('Check allocation plan', 'Enter a valid salary and keep the total at or below 100%.'); return;
    }
    setWorking(true);
    try {
      await saveSalaryPlan({ income: amount, currency, allocations: allocations.map((item) => ({ ...item, percentage: Number(item.percentage) || 0 })) });
      setDirty(false); setMessage('Plan saved. New salaries will be distributed automatically.');
    } catch { Alert.alert('Could not save plan', 'Please try again.'); }
    finally { setWorking(false); }
  }
  async function distributeMissing() {
    if (dirty) { Alert.alert('Save your plan first', 'Missing salaries use the saved allocation plan.'); return; }
    setWorking(true);
    try {
      const [transactions, distributions] = await Promise.all([getTransactions(), getSalaryDistributions()]);
      const existing = new Set(distributions.map((item) => item.transactionId));
      const missing = transactions.filter((tx) => tx.kind === 'income' && tx.category.toLowerCase() === 'salary' && !existing.has(tx.id));
      for (const tx of missing) await applySalaryDistribution(tx);
      setMessage(missing.length ? `Distributed ${missing.length} previously unallocated salary payment(s).` : 'All salary payments are already distributed.');
    } catch { Alert.alert('Distribution failed', 'Please try again.'); }
    finally { setWorking(false); }
  }
  const chartItems = [...allocations.map((item) => ({ name: item.label, value: Number(item.percentage) || 0 })), ...(total < 100 ? [{ name: 'Unallocated', value: 100 - total }] : [])];
  return <FeaturePage title="Salary distribution" subtitle="Allocate each salary automatically using your saved percentages.">
    <View className="mb-4 rounded-[22px] bg-surface p-4">
      <Text className="text-lg font-bold text-copy">Allocation overview</Text>
      <AllocationChart items={chartItems} />
    </View>
    <FormInput label="Expected monthly salary" value={income} onChangeText={(value) => { setIncome(value); setDirty(true); }} placeholder="8000" numeric />
    <Text className="mb-2 text-sm text-copy/60">Currency</Text><ChoiceChips options={currencies} value={currency} onChange={(value) => { setCurrency(value); setDirty(true); }} />
    <View className="mb-3 flex-row items-center justify-between"><Text className="text-lg font-bold text-copy">Allocation plan</Text><Text className="text-sm text-copy/60">{+total.toFixed(2)}% / 100%</Text></View>
    {allocations.map((item) => <View key={item.id} className="mb-2 flex-row items-center rounded-2xl bg-surface px-4 py-3">
      <Text className="flex-1 font-medium text-copy">{item.label}</Text>
      <TextInput accessibilityLabel={`${item.label} percentage`} value={item.percentage} onChangeText={(value) => changePercentage(item.id, value)} keyboardType="decimal-pad" selectTextOnFocus className="w-20 rounded-xl bg-ink px-3 py-2 text-right font-bold text-copy" />
      <Text className="ml-2 text-copy/60">%</Text>
    </View>)}
    <Text className="mb-4 mt-2 text-sm text-copy/60">{total > 100 ? 'Reduce percentages to 100% or less.' : `${+(100 - total).toFixed(2)}% stays available in the salary account.`}</Text>
    <PrimaryButton label={working ? 'Working…' : 'Save allocation plan'} onPress={() => { if (!working) void save(); }} />
    <Pressable accessibilityRole="button" disabled={working} onPress={() => void distributeMissing()} className="mb-3 min-h-[48px] items-center justify-center rounded-2xl border border-copy/30 px-4 py-3">
      <Text className="font-semibold text-copy">Auto distribute by this plan</Text>
    </Pressable>
    <Text className="mb-3 text-center text-xs text-copy/60">For salary payments missing a distribution.</Text>
    {!!message && <Text className="mb-4 text-sm text-copy/70">{message}</Text>}
  </FeaturePage>;
}
