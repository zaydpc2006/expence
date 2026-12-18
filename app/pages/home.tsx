import { Feather, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ProfileAvatar } from '../../components/ProfileAvatar';
import { SpendingChart } from '../../components/SpendingChart';
import { formatAmount, getTransactions, type LedgerTransaction } from '../../utils/ledger';
import { getBudgets, getRecurringPayments, getSalaryPlan, getWallets, type Budget, type RecurringPayment, type Wallet } from '../../utils/finance';

const purple = '#8e60fe';
const features = [
  { label: 'Wallets', detail: 'Cash, bank, card', icon: 'wallet-outline', route: '/pages/wallets' as const },
  { label: 'Budgets', detail: 'Category limits', icon: 'pie-chart-outline', route: '/pages/budgets' as const },
  { label: 'Recurring', detail: 'Scheduled bills', icon: 'calendar-outline', route: '/pages/recurring' as const },
  { label: 'Salary plan', detail: 'Allocate income', icon: 'cash-outline', route: '/pages/salary' as const },
];

export default function HomePage() {
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [recurring, setRecurring] = useState<RecurringPayment[]>([]);
  const [salaryIncome, setSalaryIncome] = useState(8000);

  useFocusEffect(useCallback(() => {
    Promise.all([getTransactions(), getBudgets(), getWallets(), getRecurringPayments(), getSalaryPlan()]).then(([items, budgetItems, walletItems, recurringItems, salary]) => {
      setTransactions(items); setBudgets(budgetItems); setWallets(walletItems); setRecurring(recurringItems.filter((item) => item.active)); setSalaryIncome(salary.income);
    });
  }, []));

  const summary = useMemo(() => {
    const now = new Date();
    const monthItems = transactions.filter((item) => {
      const date = new Date(item.date);
      return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && item.currency === 'MAD';
    });
    const income = monthItems.filter((item) => item.kind === 'income').reduce((sum, item) => sum + item.amount, 0);
    const expenses = monthItems.filter((item) => item.kind === 'expense').reduce((sum, item) => sum + item.amount, 0);
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const projected = now.getDate() ? expenses / now.getDate() * daysInMonth : 0;
    const scheduled = recurring.filter((item) => item.currency === 'MAD').reduce((sum, item) => sum + item.amount * (item.frequency === 'Weekly' ? 4.33 : 1), 0);
    const daysLeft = Math.max(1, daysInMonth - now.getDate() + 1);
    const safeDaily = Math.max(0, (Math.max(income, salaryIncome) - expenses - scheduled) / daysLeft);
    const labels: string[] = []; const values: number[] = [];
    for (let dayOffset = 6; dayOffset >= 0; dayOffset -= 1) {
      const day = new Date(now); day.setDate(now.getDate() - dayOffset);
      labels.push(day.toLocaleDateString('en', { weekday: 'short' }));
      values.push(transactions.filter((item) => item.kind === 'expense' && item.currency === 'MAD' && new Date(item.date).toDateString() === day.toDateString()).reduce((sum, item) => sum + item.amount, 0));
    }
    return { income, expenses, balance: income - expenses, projected, scheduled, safeDaily, labels, values };
  }, [transactions, recurring, salaryIncome]);

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-ink">
      <ScrollView className="flex-1 bg-ink" contentContainerClassName="pb-6">
        <View className="rounded-b-[30px] bg-plum px-5 pb-6 pt-3">
          <View className="mb-6 flex-row items-center justify-between">
            <Pressable onPress={() => router.push('/pages/profile')} className="flex-row items-center"><ProfileAvatar /><View><Text className="text-base text-copy/80">Hello 👋</Text><Text className="text-xl font-bold text-copy">Esther</Text></View></Pressable>
            <Pressable onPress={() => router.push('/pages/transactions')} className="h-11 w-11 items-center justify-center rounded-full bg-paper/15"><Ionicons name="notifications" size={24} color="white" /></Pressable>
          </View>
          <Text className="text-base text-copy/80">Monthly overview · MAD</Text>
          <Text className="mb-4 mt-1 text-[42px] font-bold leading-[50px] tracking-tight text-copy">{formatAmount(summary.balance, 'MAD')}</Text>
          <View className="flex-row gap-2">
            <View className="flex-1 rounded-2xl bg-paper/15 p-3"><Text className="text-xs text-copy/70">INCOME</Text><Text className="mt-1 text-lg font-bold text-copy">{formatAmount(summary.income, 'MAD')}</Text></View>
            <View className="flex-1 rounded-2xl bg-paper/15 p-3"><Text className="text-xs text-copy/70">SPENT</Text><Text className="mt-1 text-lg font-bold text-copy">{formatAmount(summary.expenses, 'MAD')}</Text></View>
          </View>
        </View>

        <View className="mx-3 mt-3 rounded-[24px] bg-surface p-4">
          <View className="mb-1 flex-row items-center justify-between"><View><Text className="text-lg font-bold text-copy">Spending this week</Text><Text className="mt-1 text-xs text-copy/50">Daily expenses in MAD</Text></View><MaterialCommunityIcons name="chart-bar" size={24} color={purple} /></View>
          <SpendingChart labels={summary.labels} values={summary.values} />
        </View>

        <View className="mx-3 mt-3 flex-row gap-2">
          <View className="flex-1 rounded-[20px] bg-surface p-4"><Text className="text-sm text-copy/60">Month-end forecast</Text><Text className="mt-2 text-xl font-bold text-copy">{formatAmount(summary.projected, 'MAD')}</Text><Text className="mt-1 text-xs text-copy/45">Based on current pace</Text></View>
          <View className="flex-1 rounded-[20px] bg-plum p-4"><Text className="text-sm text-copy/80">Safe to spend / day</Text><Text className="mt-2 text-xl font-bold text-copy">{formatAmount(summary.safeDaily, 'MAD')}</Text><Text className="mt-1 text-xs text-copy/70">After planned bills</Text></View>
        </View>

        <View className="mx-3 mt-3 rounded-[22px] bg-surface p-4">
          <View className="mb-3 flex-row items-center justify-between"><Text className="text-lg font-bold text-copy">Budgets</Text><Pressable onPress={() => router.push('/pages/budgets')}><Text className="font-semibold text-plum-light">Manage</Text></Pressable></View>
          {budgets.length === 0 ? <Pressable onPress={() => router.push('/pages/budgets')} className="flex-row items-center py-2"><Feather name="plus-circle" size={21} color={purple} /><Text className="ml-2 text-sm text-copy/60">Set a monthly category limit</Text></Pressable> : budgets.slice(0, 3).map((budget) => {
            const spent = transactions.filter((item) => item.kind === 'expense' && item.category === budget.category && item.currency === budget.currency && new Date(item.date).getMonth() === new Date().getMonth()).reduce((sum, item) => sum + item.amount, 0);
            const progress = Math.min(1, budget.limit ? spent / budget.limit : 0);
            return <View key={budget.id} className="mb-3"><View className="mb-1 flex-row justify-between"><Text className="font-medium text-copy">{budget.category}</Text><Text className="text-sm text-copy/60">{formatAmount(spent, budget.currency)} / {formatAmount(budget.limit, budget.currency)}</Text></View><View className="h-2 overflow-hidden rounded-full bg-ink"><View className="h-full rounded-full bg-plum" style={{ width: `${progress * 100}%` }} /></View></View>;
          })}
        </View>

        <View className="mx-3 mt-3 rounded-[22px] bg-surface p-4">
          <View className="mb-3 flex-row items-center justify-between"><Text className="text-lg font-bold text-copy">Wallets</Text><Pressable onPress={() => router.push('/pages/wallets')}><Text className="font-semibold text-plum-light">Manage</Text></Pressable></View>
          {wallets.length === 0 ? <Text className="py-2 text-sm text-copy/50">Add your cash, bank or savings wallets.</Text> : wallets.slice(0, 3).map((wallet) => {
            const txBalance = transactions.filter((item) => item.wallet === wallet.name && item.currency === wallet.currency).reduce((sum, item) => sum + (item.kind === 'income' ? item.amount : -item.amount), 0);
            return <View key={wallet.id} className="mb-2 flex-row items-center rounded-2xl bg-ink px-3 py-3"><View className="mr-3 h-9 w-9 items-center justify-center rounded-full bg-plum/20"><Feather name="credit-card" size={18} color={purple} /></View><View className="flex-1"><Text className="font-semibold text-copy">{wallet.name}</Text><Text className="text-xs text-copy/50">{wallet.type}</Text></View><Text className="font-bold text-copy">{formatAmount(wallet.openingBalance + txBalance, wallet.currency)}</Text></View>;
          })}
        </View>

        <View className="mx-3 mt-3 rounded-[22px] bg-surface p-4">
          <View className="flex-row items-center justify-between"><View><Text className="text-lg font-bold text-copy">Upcoming recurring costs</Text><Text className="mt-1 text-xs text-copy/50">{formatAmount(summary.scheduled, 'MAD')} planned monthly</Text></View><Pressable onPress={() => router.push('/pages/recurring')}><Text className="font-semibold text-plum-light">Manage</Text></Pressable></View>
          {recurring.slice(0, 2).map((item) => <View key={item.id} className="mt-3 flex-row items-center justify-between"><Text className="text-copy">{item.title} · day {item.dueDay}</Text><Text className="font-semibold text-copy">{formatAmount(item.amount, item.currency)}</Text></View>)}
          {recurring.length === 0 && <Pressable onPress={() => router.push('/pages/recurring')} className="mt-3"><Text className="text-sm text-copy/50">Add rent, bills or subscriptions</Text></Pressable>}
        </View>

        <Pressable onPress={() => router.push('/pages/salary')} className="mx-3 mt-3 flex-row items-center rounded-[22px] bg-surface p-4"><View className="mr-3 h-11 w-11 items-center justify-center rounded-full bg-plum/20"><Ionicons name="pie-chart-outline" size={23} color={purple} /></View><View className="flex-1"><Text className="font-bold text-copy">Salary distribution</Text><Text className="mt-1 text-xs text-copy/50">Plan bills, essentials, savings and reserve</Text></View><Feather name="chevron-right" size={20} color="white" /></Pressable>

        <View className="mx-3 mt-3 flex-row flex-wrap gap-2">
          {features.map((item) => <Pressable key={item.label} onPress={() => router.push(item.route)} className="w-[48%] rounded-[20px] bg-surface p-4"><Ionicons name={item.icon as any} size={25} color={purple} /><Text className="mt-3 font-bold text-copy">{item.label}</Text><Text className="mt-1 text-xs text-copy/50">{item.detail}</Text></Pressable>)}
        </View>
        <Pressable onPress={() => router.push('/pages/transactions')} className="mx-3 mt-3 flex-row items-center rounded-[20px] bg-surface p-4"><View className="flex-1"><Text className="font-bold text-copy">Transaction history</Text><Text className="mt-1 text-xs text-copy/50">{transactions.length} saved records</Text></View><Feather name="chevron-right" size={20} color="white" /></Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
