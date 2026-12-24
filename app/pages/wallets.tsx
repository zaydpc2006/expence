import { useAppearance } from '../../utils/appearance';
import { Feather } from '@expo/vector-icons';
import { useCallback, useMemo, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { ChoiceChips, DeleteButton, FeaturePage, FormInput, PrimaryButton } from '../../components/FeaturePage';
import { ProgressBar } from '../../components/ProgressBar';
import { useFinanceUpdates } from '../../utils/financeUpdates';
import { deleteWallet, getSalaryDistributions, getWallets, saveWallet, walletActivity, type SalaryDistribution, type Wallet } from '../../utils/finance';
import { formatAmount, getTransactions, type LedgerTransaction } from '../../utils/ledger';

const types = ['Cash', 'Bank', 'Card', 'Savings'] as const;
const currencies = ['MAD', 'EUR', 'USD'] as const;

export default function WalletsPage() {
  const { accentColor } = useAppearance();
  const [items, setItems] = useState<Wallet[]>([]); const [transactions, setTransactions] = useState<LedgerTransaction[]>([]); const [distributions, setDistributions] = useState<SalaryDistribution[]>([]);
  const [name, setName] = useState(''); const [type, setType] = useState<Wallet['type']>('Bank'); const [currency, setCurrency] = useState<Wallet['currency']>('MAD'); const [balance, setBalance] = useState('0');
  const refresh = useCallback(async () => { const [wallets, tx, salarySplits] = await Promise.all([getWallets(), getTransactions(), getSalaryDistributions()]); setItems(wallets); setTransactions(tx); setDistributions(salarySplits); }, []);
  useFinanceUpdates(refresh);
  useFocusEffect(useCallback(() => { refresh(); }, [refresh]));
  const rows = useMemo(() => items.map((wallet) => {
    const { allocated, spent, balance, funded } = walletActivity(wallet, transactions, distributions);
    return { wallet, allocated, spent, currentBalance: balance, funded };
  }), [items, transactions, distributions]);
  async function add() { const amount = Number(balance); if (!name.trim() || !Number.isFinite(amount) || amount < 0) { Alert.alert('Invalid wallet', 'Enter a name and a non-negative opening balance.'); return; } try { await saveWallet({ name: name.trim(), type, currency, openingBalance: amount }); setName(''); setBalance('0'); await refresh(); } catch (error) { Alert.alert('Couldn’t save wallet', error instanceof Error ? error.message : 'Please try again.'); } }
  async function remove(id: string) {
    const wallet = items.find((item) => item.id === id);
    if (!wallet || wallet.protected) return;
    const linked = transactions.filter((transaction) => transaction.wallet.toLowerCase() === wallet.name.toLowerCase());
    if (linked.length) { Alert.alert('Move transactions first', `${wallet.name} still has ${linked.length} transaction(s). Reassign them before deleting this wallet.`); return; }
    Alert.alert('Delete wallet?', `Delete ${wallet.name}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete wallet', style: 'destructive', onPress: () => { void deleteWallet(id).then(refresh); } },
    ]);
  }
  return <FeaturePage title="Wallets" subtitle="Salary is automatically split into protected wallets using your saved plan.">
    <Text className="mb-3 text-lg font-bold text-copy">Wallet balances & salary progress</Text>
    {rows.map(({ wallet, allocated, spent, currentBalance, funded }) => {
      const envelope = wallet.name !== 'Everyday' && wallet.name !== 'Salary';
      const remaining = funded > 0 ? Math.max(0, Math.min(1, currentBalance / funded)) : 0;
      return <View key={wallet.id} className="mb-3 rounded-2xl bg-surface p-4">
        <View className="flex-row items-center">
          <View className="mr-3 h-10 w-10 items-center justify-center rounded-full bg-plum/20"><Feather name={wallet.protected ? 'lock' : 'credit-card'} size={18} color={accentColor} /></View>
          <View className="flex-1"><Text className="font-bold text-copy">{wallet.name}</Text><Text className="mt-1 text-xs text-copy/50">{wallet.type}{wallet.protected ? ' - protected' : ''}</Text></View>
          <Text className="font-bold text-copy">{formatAmount(currentBalance, wallet.currency)}</Text>
          {!wallet.protected && <DeleteButton onPress={() => remove(wallet.id)} />}
        </View>
        <View className="mt-4"><ProgressBar value={remaining} label={wallet.name + " balance remaining"} /></View>
        <Text className="mt-2 text-xs text-copy/60">{funded > 0 ? Math.round(remaining * 100) + '% remaining' : 'No funds added yet'}</Text>
        {currentBalance <= 0 ? <Text className="mt-1 text-xs font-medium text-[#ef4444]">{currentBalance < 0 ? 'Negative balance · spending paused' : 'Empty · spending paused'}</Text>
          : currentBalance <= Math.max(1, funded * 0.1) ? <Text className="mt-1 text-xs font-medium text-[#d97706]">Low balance</Text> : null}
        {envelope && <Text className="mt-1 text-xs text-copy/50">{'Used ' + formatAmount(spent, wallet.currency) + ' | salary allocation ' + formatAmount(allocated, wallet.currency)}</Text>}
      </View>;
    })}
    <View className="mt-3 rounded-[24px] bg-surface p-4"><Text className="mb-4 text-lg font-bold text-copy">Add another wallet</Text><FormInput label="Wallet name" value={name} onChangeText={setName} placeholder="e.g. Travel card" /><Text className="mb-2 text-sm text-copy/60">Type</Text><ChoiceChips options={types} value={type} onChange={setType} /><Text className="mb-2 text-sm text-copy/60">Currency</Text><ChoiceChips options={currencies} value={currency} onChange={setCurrency} /><FormInput label="Opening balance" value={balance} onChangeText={setBalance} placeholder="0" numeric /><PrimaryButton label="Save wallet" onPress={add} /></View>
  </FeaturePage>;
}
