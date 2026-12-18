import { useCallback, useMemo, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { ChoiceChips, FeaturePage, FormInput, PrimaryButton } from '../../components/FeaturePage';
import { getSalaryPlan, saveSalaryPlan, type Allocation } from '../../utils/finance';
import { formatAmount, type CurrencyCode } from '../../utils/ledger';

const currencies = ['MAD', 'EUR', 'USD'] as const;
export default function SalaryPage() {
  const [income, setIncome] = useState('8000'); const [currency, setCurrency] = useState<CurrencyCode>('MAD'); const [allocations, setAllocations] = useState<Allocation[]>([]); const [saved, setSaved] = useState(false);
  useFocusEffect(useCallback(() => { getSalaryPlan().then((plan) => { setIncome(String(plan.income)); setCurrency(plan.currency); setAllocations(plan.allocations); }); }, []));
  const total = useMemo(() => allocations.reduce((sum, item) => sum + item.amount, 0), [allocations]);
  const incomeValue = Number(income) || 0;
  function changeAllocation(id: string, value: string) { const amount = Number(value.replace(/[^\d.]/g, '')) || 0; setAllocations((current) => current.map((item) => item.id === id ? { ...item, amount } : item)); setSaved(false); }
  function distribute() {
    const oldTotal = total || 1;
    let allocated = 0;
    const next = allocations.map((item, index) => {
      const amount = index === allocations.length - 1 ? Math.max(0, incomeValue - allocated) : Math.round(incomeValue * item.amount / oldTotal);
      allocated += amount; return { ...item, amount };
    });
    setAllocations(next); setSaved(false);
  }
  async function save() { const safe = Number(income); if (!Number.isFinite(safe) || safe < 0) return; await saveSalaryPlan({ income: safe, currency, allocations }); setSaved(true); }
  return <FeaturePage title="Salary distribution" subtitle="A suggested plan for incoming salary. Change every amount before saving.">
    <View className="mb-4 rounded-[22px] bg-plum p-4"><Text className="text-sm text-copy/75">PLANNED MONTHLY INCOME</Text><Text className="mt-1 text-3xl font-bold text-copy">{formatAmount(incomeValue, currency)}</Text><Text className="mt-2 text-xs leading-5 text-copy/70">This is only a proposed allocation. It does not move or transfer money.</Text></View>
    <FormInput label="Monthly salary or expected income" value={income} onChangeText={(value) => { setIncome(value); setSaved(false); }} placeholder="8000" numeric />
    <Text className="mb-2 text-sm text-copy/60">Currency</Text><ChoiceChips options={currencies} value={currency} onChange={(value) => { setCurrency(value); setSaved(false); }} />
    <View className="mb-3 flex-row items-center justify-between"><Text className="text-lg font-bold text-copy">Allocation plan</Text><Text className="text-sm text-copy/50">{formatAmount(total, currency)}</Text></View>
    {allocations.map((item) => <View key={item.id} className="mb-2 flex-row items-center rounded-2xl bg-surface px-4 py-3"><Text className="flex-1 font-medium text-copy">{item.label}</Text><TextInput value={String(item.amount)} onChangeText={(value) => changeAllocation(item.id, value)} keyboardType="decimal-pad" selectTextOnFocus className="w-28 rounded-xl bg-ink px-3 py-2 text-right font-bold text-copy" /></View>)}
    <View className="mb-4 rounded-2xl bg-surface p-4"><Text className="font-semibold text-copy">{total <= incomeValue ? `${formatAmount(incomeValue - total, currency)} left unallocated` : `${formatAmount(total - incomeValue, currency)} over income`}</Text><Text className="mt-1 text-xs leading-5 text-copy/50">Upcoming bills, current spending and savings goals can be factored into future suggestions.</Text></View>
    <PrimaryButton label="Auto distribute by this plan" onPress={distribute} />
    <PrimaryButton label={saved ? 'Plan saved' : 'Save allocation plan'} onPress={save} />
  </FeaturePage>;
}
