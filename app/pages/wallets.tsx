import { Feather } from '@expo/vector-icons';
import { useCallback, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { ChoiceChips, DeleteButton, FeaturePage, FormInput, PrimaryButton } from '../../components/FeaturePage';
import { deleteWallet, getSalaryDistributions, getWallets, saveWallet, walletForExpenseCategory, type SalaryDistribution, type Wallet } from '../../utils/finance';
import { formatAmount, getTransactions, type LedgerTransaction } from '../../utils/ledger';

const types = ['Cash', 'Bank', 'Card', 'Savings'] as const;
const currencies = ['MAD', 'EUR', 'USD'] as const;

export default function WalletsPage() {
  const [items, setItems] = useState<Wallet[]>([]); const [transactions, setTransactions] = useState<LedgerTransaction[]>([]); const [distributions, setDistributions] = useState<SalaryDistribution[]>([]);
  const [name, setName] = useState(''); const [type, setType] = useState<Wallet['type']>('Bank'); const [currency, setCurrency] = useState<Wallet['currency']>('MAD'); const [balance, setBalance] = useState('0');
  const refresh = useCallback(async () => { const [wallets, tx, salarySplits] = await Promise.all([getWallets(), getTransactions(), getSalaryDistributions()]); setItems(wallets); setTransactions(tx); setDistributions(salarySplits); }, []);
  useFocusEffect(useCallback(() => { refresh(); }, [refresh]));
  const rows = useMemo(() => items.map((wallet) => {
    const now = new Date();
    const monthSplits = distributions.filter((split) => split.currency === wallet.currency && new Date(split.date).getFullYear() === now.getFullYear() && new Date(split.date).getMonth() === now.getMonth()).flatMap((split) => split.allocations).filter((allocation) => allocation.walletName === wallet.name);
    const allocated = monthSplits.reduce((sum, allocation) => sum + allocation.amount, 0);
    const splitTotal = distributions.flatMap((split) => split.allocations).filter((allocation) => allocation.walletName === wallet.name).reduce((sum, allocation) => sum + allocation.amount, 0);
    const spent = transactions.filter((tx) => { const date = new Date(tx.date); return tx.kind === 'expense' && tx.currency === wallet.currency && (walletForExpenseCategory(tx.category) === wallet.name || tx.wallet === wallet.name) && date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth(); }).reduce((sum, tx) => sum + tx.amount, 0);
    const nonSalaryTxBalance = transactions.filter((tx) => tx.wallet === wallet.name && tx.currency === wallet.currency && !(tx.kind === 'income' && tx.category === 'Salary') && !(tx.kind === 'expense' && walletForExpenseCategory(tx.category) === wallet.name)).reduce((sum, tx) => sum + (tx.kind === 'income' ? tx.amount : -tx.amount), 0);
    const currentBalance = wallet.name === 'Salary' ? 0 : wallet.openingBalance + splitTotal + nonSalaryTxBalance - (walletForExpenseCategory('') === wallet.name ? 0 : transactions.filter((tx) => tx.kind === 'expense' && tx.currency === wallet.currency && walletForExpenseCategory(tx.category) === wallet.name).reduce((sum, tx) => sum + tx.amount, 0));
    return { wallet, allocated, spent, currentBalance: Math.max(0, currentBalance) };
  }), [items, transactions, distributions]);
  async function add() { const amount = Number(balance); if (!name.trim() || !Number.isFinite(amount)) return; await saveWallet({ name: name.trim(), type, currency, openingBalance: amount }); setName(''); setBalance('0'); await refresh(); }
  async function remove(id: string) { await deleteWallet(id); await refresh(); }
  return <FeaturePage title="Wallets" subtitle="Salary is automatically split into protected wallets using your saved plan.">
    <Text className="mb-3 text-lg font-bold text-copy">Wallet balances & salary progress</Text>
    {rows.map(({ wallet, allocated, spent, currentBalance }) => { const envelope = wallet.name !== 'Everyday' && wallet.name !== 'Salary'; const progress = allocated > 0 ? Math.min(1, spent / allocated) : 0; return <View key={wallet.id} className="mb-3 rounded-2xl bg-surface p-4"><View className="flex-row items-center"><View className="mr-3 h-10 w-10 items-center justify-center rounded-full bg-plum/20"><Feather name={wallet.protected ? 'lock' : 'credit-card'} size={18} color="#8e60fe" /></View><View className="flex-1"><Text className="font-bold text-copy">{wallet.name}</Text><Text className="mt-1 text-xs text-copy/50">{wallet.type}{wallet.protected ? ' · protected' : ''}</Text></View><Text className="font-bold text-copy">{formatAmount(currentBalance, wallet.currency)}</Text>{!wallet.protected && <DeleteButton onPress={() => remove(wallet.id)} />}</View>{envelope && <><View className="mt-4 h-2 overflow-hidden rounded-full bg-ink"><View className="h-full rounded-full bg-plum" style={{ width: `${progress * 100}%` }} /></View><View className="mt-2 flex-row justify-between"><Text className="text-xs text-copy/50">Used {formatAmount(spent, wallet.currency)}</Text><Text className="text-xs text-copy/50">Salary allocation {formatAmount(allocated, wallet.currency)}</Text></View></>}</View>; })}
    <View className="mt-3 rounded-[24px] bg-surface p-4"><Text className="mb-4 text-lg font-bold text-copy">Add another wallet</Text><FormInput label="Wallet name" value={name} onChangeText={setName} placeholder="e.g. Travel card" /><Text className="mb-2 text-sm text-copy/60">Type</Text><ChoiceChips options={types} value={type} onChange={setType} /><Text className="mb-2 text-sm text-copy/60">Currency</Text><ChoiceChips options={currencies} value={currency} onChange={setCurrency} /><FormInput label="Opening balance" value={balance} onChangeText={setBalance} placeholder="0" numeric /><PrimaryButton label="Save wallet" onPress={add} /></View>
  </FeaturePage>;
}
