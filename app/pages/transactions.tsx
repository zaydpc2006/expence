import { Feather } from '@expo/vector-icons';
import { useFocusEffect, router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { deleteTransaction, formatAmount, getTransactions, type LedgerTransaction } from '../../utils/ledger';
import { useAppearance } from '../../utils/appearance';
import { useFinanceUpdates } from '../../utils/financeUpdates';

type Filter = 'all' | 'expense' | 'income';

export default function TransactionsPage() {
  const { accentColor } = useAppearance();
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setTransactions(await getTransactions());
    setLoading(false);
  }, []);
  useFinanceUpdates(refresh);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const visibleTransactions = useMemo(
    () => transactions.filter((item) => filter === 'all' || item.kind === filter),
    [transactions, filter],
  );

  async function remove(id: string) {
    const item = transactions.find((transaction) => transaction.id === id);
    if (!item) return;
    Alert.alert('Delete transaction?', `${item.title} · ${formatAmount(item.amount, item.currency)}`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete transaction', style: 'destructive', onPress: () => { void deleteTransaction(id).then(refresh); } },
    ]);
  }

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-hero">
      <ScrollView className="flex-1 bg-ink" contentContainerClassName="pb-8">
        <View className="rounded-b-[30px] bg-hero px-5 pb-6 pt-5">
          <Text className="text-sm font-medium text-white/80">Your money activity</Text>
          <Text className="mt-2 text-3xl font-bold text-white">Transactions</Text>
          <Text className="mt-2 text-sm text-white/80">{transactions.length} saved records</Text>
        </View>

        <View className="mt-5 flex-row gap-2 px-4">
          {(['all', 'expense', 'income'] as const).map((value) => (
            <Pressable
              key={value}
              onPress={() => setFilter(value)}
              className={`rounded-full px-5 py-3 ${filter === value ? 'bg-plum' : 'bg-surface'}`}
            >
              <Text className={`font-semibold capitalize ${filter === value ? 'text-on-accent' : 'text-copy'}`}>
                {value === 'all' ? 'All' : value === 'expense' ? 'Expenses' : 'Income'}
              </Text>
            </Pressable>
          ))}
        </View>

        {loading ? (
          <ActivityIndicator color={accentColor} className="mt-12" />
        ) : visibleTransactions.length === 0 ? (
          <View className="mx-4 mt-10 items-center rounded-[26px] bg-surface px-6 py-10">
            <Feather name="inbox" size={34} color={accentColor} />
            <Text className="mt-4 text-lg font-semibold text-copy">No transactions yet</Text>
            <Text className="mt-2 text-center text-sm leading-5 text-[#9a9a9a]">
              Add an expense or income from the purple plus button.
            </Text>
          </View>
        ) : (
          <View className="mt-4 gap-2 px-3">
            {visibleTransactions.map((item) => (
              <View key={item.id} className="flex-row items-center rounded-[22px] bg-surface px-4 py-4">
                <View className="mr-3 h-11 w-11 items-center justify-center rounded-full bg-surface-raised">
                  <Feather name={item.kind === 'income' ? 'arrow-down-left' : 'arrow-up-right'} size={21} color={accentColor} />
                </View>
                <Pressable
                  onPress={() => router.push({ pathname: '/amount', params: { edit: item.id, type: item.kind } })}
                  className="flex-1"
                >
                  <Text numberOfLines={1} className="text-base font-semibold text-copy">{item.title}</Text>
                  <Text className="mt-1 text-xs text-[#9a9a9a]">
                    {item.category} · {new Date(item.date).toLocaleDateString()}
                  </Text>
                </Pressable>
                <View className="ml-2 items-end">
                  <Text className={`text-base font-bold ${item.kind === 'income' ? 'text-plum-light' : 'text-copy'}`}>
                    {item.kind === 'income' ? '+' : '−'}{formatAmount(item.amount, item.currency)}
                  </Text>
                  <Pressable onPress={() => remove(item.id)} accessibilityLabel={`Delete ${item.title}`} className="mt-2 p-1">
                    <Feather name="trash-2" size={16} color="#9a9a9a" />
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
