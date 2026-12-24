import { Feather, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { ProfileAvatar } from '../../components/ProfileAvatar';
import { MotionPressable } from '../../components/MotionPressable';
import { useAppearance } from '../../utils/appearance';
import { useFinanceUpdates } from '../../utils/financeUpdates';
import { SpendingChart } from '../../components/SpendingChart';
import { AllocationChart } from '../../components/AllocationChart';
import { ProgressBar } from '../../components/ProgressBar';
import { NetworkIndicator, SyncIndicator } from '../../components/NetworkSyncStatus';
import { formatAmount, getTransactions, type LedgerTransaction } from '../../utils/ledger';
import { getBudgets, getRecurringPayments, getSalaryDistributions, getWallets, walletActivity, type Budget, type RecurringPayment, type SalaryDistribution, type Wallet } from '../../utils/finance';

export default function HomePage() {
  const { accentColor: purple } = useAppearance();
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [recurring, setRecurring] = useState<RecurringPayment[]>([]);
  const [salarySplits, setSalarySplits] = useState<SalaryDistribution[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState(false);

  const loadDashboard = useCallback(async () => {
    try {
      const [items, budgetItems, walletItems, recurringItems, splits] = await Promise.all([getTransactions(), getBudgets(), getWallets(), getRecurringPayments(), getSalaryDistributions()]);
      setTransactions(items); setBudgets(budgetItems); setWallets(walletItems); setRecurring(recurringItems.filter((item) => item.active)); setSalarySplits(splits); setRefreshError(false);
    } catch { setRefreshError(true); }
  }, []);
  useFinanceUpdates(loadDashboard);
  useFocusEffect(useCallback(() => {
    void loadDashboard();
  }, [loadDashboard]));
  const refresh = useCallback(async () => {
    setRefreshing(true);
    try { await loadDashboard(); } finally { setRefreshing(false); }
  }, [loadDashboard]);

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
    const balance = wallets.filter((wallet) => wallet.currency === 'MAD' && (wallet.name === 'Everyday' || wallet.name === 'Salary'))
      .reduce((sum, wallet) => sum + walletActivity(wallet, transactions, salarySplits).balance, 0);
    const allocated = salarySplits.filter((split) => split.currency === 'MAD' && monthItems.some((tx) => tx.id === split.transactionId))
      .reduce((sum, split) => sum + split.allocations.reduce((total, item) => total + item.amount, 0), 0);
    const safeDaily = Math.max(0, balance / daysLeft);
    return { income, expenses, balance, allocated, projected, scheduled, safeDaily };
  }, [transactions, recurring, wallets, salarySplits]);

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-ink">
      <ScrollView className="flex-1 bg-ink" contentContainerClassName="pb-6" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={purple} colors={[purple]} />}>
        {refreshError && <Pressable onPress={() => void refresh()} className="mx-4 mt-3 rounded-xl bg-surface p-3"><Text className="text-sm text-copy">Couldn’t refresh the dashboard. Tap to retry.</Text></Pressable>}
        <View className="flex-row items-center justify-between px-4 pb-4 pt-3">
            <View><Text className="text-2xl font-bold text-copy">Overview</Text><View className="mt-1 flex-row items-center"><NetworkIndicator /><Text className="ml-1 text-xs text-copy/60">Your finances</Text></View></View>
            <View className="flex-row items-center"><SyncIndicator /><Pressable accessibilityRole="button" accessibilityLabel="Open profile" onPress={() => router.push('/pages/profile')} className="ml-2 h-11 w-11 items-center justify-center rounded-full"><ProfileAvatar size={42} spaced={false} /></Pressable></View>
        </View>
        <View className="mx-4 overflow-hidden rounded-[28px] bg-hero px-4 pb-6 pt-5">
          <View pointerEvents="none" className="absolute inset-0"><Svg width="100%" height="100%"><Defs><LinearGradient id="balance-shine" x1="0%" y1="0%" x2="100%" y2="100%"><Stop offset="0%" stopColor="#ffffff" stopOpacity={0.14} /><Stop offset="100%" stopColor="#000000" stopOpacity={0.08} /></LinearGradient></Defs><Rect width="100%" height="100%" fill="url(#balance-shine)" /></Svg></View>
          <Text className="text-base text-white/80">Monthly overview · MAD</Text>
          <Text className="mb-4 mt-1 text-[42px] font-bold leading-[50px] tracking-tight text-white">{formatAmount(summary.income - summary.expenses, 'MAD')}</Text>
          <View className="flex-row gap-2">
            <View className="flex-1 rounded-2xl bg-paper/15 p-3"><Text className="text-xs text-white/80">SALARY ALLOCATED</Text><Text className="mt-1 text-lg font-bold text-white">{formatAmount(summary.allocated, 'MAD')}</Text></View>
            <View className="flex-1 rounded-2xl bg-paper/15 p-3"><Text className="text-xs text-white/80">SPENT</Text><Text className="mt-1 text-lg font-bold text-white">{formatAmount(summary.expenses, 'MAD')}</Text></View>
          </View>
          <MotionPressable accessibilityRole="button" onPress={() => router.push({ pathname: '/amount', params: { type: 'expense' } })} className="mt-4 min-h-[48px] flex-row items-center justify-center rounded-2xl bg-paper px-4 py-3"><Feather name="plus" size={20} color="#29184b" /><Text className="ml-2 font-bold text-[#29184b]">Add expense</Text></MotionPressable>
        </View>

        <View className="mx-4 mt-8 rounded-[20px] bg-surface p-4">
          <View className="mb-1 flex-row items-center justify-between"><View><Text className="text-lg font-bold text-copy">Income & spending</Text><Text className="mt-1 text-xs text-copy/50">{new Date().toLocaleDateString('en', { month: 'long', year: 'numeric' })} · MAD</Text></View><MaterialCommunityIcons name="chart-bar" size={24} color={purple} /></View>
          <SpendingChart transactions={transactions} month={new Date()} />
        </View>

        <View className="mx-4 mt-8 flex-row gap-2">
          <View className="flex-1 rounded-[20px] bg-surface p-4"><Text className="text-sm text-copy/60">Month-end forecast</Text><Text className="mt-2 text-xl font-bold text-copy">{formatAmount(summary.projected, 'MAD')}</Text><Text className="mt-1 text-xs text-copy/45">Based on current pace</Text></View>
          <View className="flex-1 rounded-[20px] bg-plum p-4"><Text className="text-sm text-on-accent/80">Safe to spend / day</Text><Text className="mt-2 text-xl font-bold text-on-accent">{formatAmount(summary.safeDaily, 'MAD')}</Text><Text className="mt-1 text-xs text-on-accent/80">From available balance</Text></View>
        </View>

        <View className="mx-4 mt-8 rounded-[20px] bg-surface p-4">
          <View className="mb-3 flex-row items-center justify-between"><Text className="text-lg font-bold text-copy">Budgets</Text><Pressable onPress={() => router.push('/pages/budgets')}><Text className="font-semibold text-plum-light">Manage</Text></Pressable></View>
          {budgets.length === 0 ? <Pressable onPress={() => router.push('/pages/budgets')} className="flex-row items-center py-2"><Feather name="plus-circle" size={21} color={purple} /><Text className="ml-2 text-sm text-copy/60">Set a monthly category limit</Text></Pressable> : budgets.slice(0, 3).map((budget) => {
            const now = new Date();
            const spent = transactions.filter((item) => {
              const date = new Date(item.date);
              return item.kind === 'expense' && item.category === budget.category && item.currency === budget.currency && date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
            }).reduce((sum, item) => sum + item.amount, 0);
            const progress = Math.min(1, budget.limit ? spent / budget.limit : 0);
            return <View key={budget.id} className="mb-3"><View className="mb-1 flex-row justify-between"><Text className="font-medium text-copy">{budget.category}</Text><Text className="text-sm text-copy/60">{formatAmount(spent, budget.currency)} / {formatAmount(budget.limit, budget.currency)}</Text></View><ProgressBar value={progress} label={budget.category + " budget used"} warning={spent >= budget.limit && budget.limit > 0} /></View>;
          })}
        </View>

        <View className="mx-4 mt-8 rounded-[20px] bg-surface p-4">
          <View className="mb-3 flex-row items-center justify-between"><Text className="text-lg font-bold text-copy">Wallets</Text><Pressable onPress={() => router.push('/pages/wallets')}><Text className="font-semibold text-plum-light">Manage</Text></Pressable></View>
          <AllocationChart height={145} items={wallets.filter((wallet) => wallet.currency === 'MAD' && wallet.name !== 'Salary' && wallet.name !== 'Everyday').map((wallet) => ({ name: wallet.name, value: walletActivity(wallet, transactions, salarySplits).balance }))} />
          {wallets.length === 0 ? <Text className="py-2 text-sm text-copy/50">Add your cash, bank or savings wallets.</Text> : wallets.filter((wallet) => wallet.name !== 'Everyday' && wallet.name !== 'Salary').map((wallet) => {
            const { allocated, spent, balance, funded } = walletActivity(wallet, transactions, salarySplits);
            return <View key={wallet.id} className="mb-2 rounded-2xl bg-ink px-3 py-3"><View className="flex-row items-center"><View className="mr-3 h-9 w-9 items-center justify-center rounded-full bg-plum/20"><Feather name="credit-card" size={18} color={purple} /></View><View className="flex-1"><Text className="font-semibold text-copy">{wallet.name}</Text><Text className="text-xs text-copy/50">{wallet.type}</Text></View><Text className="font-bold text-copy">{formatAmount(balance, wallet.currency)}</Text></View><View className="mt-3"><ProgressBar value={funded > 0 ? balance / funded : 0} label={wallet.name + " balance remaining"} /></View><Text className="mt-1 text-[10px] text-copy/50">Salary allocation {formatAmount(allocated, wallet.currency)} · spent {formatAmount(spent, wallet.currency)}</Text></View>;
          })}
        </View>

        <View className="mx-4 mt-8 rounded-[20px] bg-surface p-4">
          <View className="flex-row items-center justify-between"><View><Text className="text-lg font-bold text-copy">Upcoming recurring costs</Text><Text className="mt-1 text-xs text-copy/50">{formatAmount(summary.scheduled, 'MAD')} planned monthly</Text></View><Pressable onPress={() => router.push('/pages/recurring')}><Text className="font-semibold text-plum-light">Manage</Text></Pressable></View>
          {recurring.slice(0, 2).map((item) => <View key={item.id} className="mt-3 flex-row items-center justify-between"><Text className="text-copy">{item.title} · day {item.dueDay}</Text><Text className="font-semibold text-copy">{formatAmount(item.amount, item.currency)}</Text></View>)}
          {recurring.length === 0 && <Pressable onPress={() => router.push('/pages/recurring')} className="mt-3"><Text className="text-sm text-copy/50">Add rent, bills or subscriptions</Text></Pressable>}
        </View>

        <Pressable onPress={() => router.push('/pages/salary')} className="mx-4 mt-8 flex-row items-center rounded-[20px] bg-surface p-4"><View className="mr-3 h-11 w-11 items-center justify-center rounded-full bg-plum/20"><Ionicons name="pie-chart-outline" size={23} color={purple} /></View><View className="flex-1"><Text className="font-bold text-copy">Salary distribution</Text><Text className="mt-1 text-xs text-copy/50">Plan bills, essentials, savings and reserve</Text></View><Feather name="chevron-right" size={20} color="#999" /></Pressable>

        <Pressable onPress={() => router.push('/pages/transactions')} className="mx-4 mt-8 flex-row items-center rounded-[20px] bg-surface p-4"><View className="flex-1"><Text className="font-bold text-copy">Transaction history</Text><Text className="mt-1 text-xs text-copy/50">{transactions.length} saved records</Text></View><Feather name="chevron-right" size={20} color="#999" /></Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
