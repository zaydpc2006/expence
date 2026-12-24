import { Feather } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { ScanType } from '../utils/extractAmount';
import { createTransaction, getTransactions, updateTransaction, type CurrencyCode, type LedgerTransaction } from '../utils/ledger';
import { getOrCreateSalaryWallet, getWallets, type Wallet } from '../utils/finance';
import { useAppearance } from '../utils/appearance';
import { assessWalletSpending, type SpendingAssessment } from '../utils/walletSpending';
import { WalletOverdraftModal } from '../components/WalletOverdraftModal';

export default function AmountPage() {
  const { accentColor } = useAppearance();
  const params = useLocalSearchParams<{
    type?: string;
    title?: string;
    amount?: string;
    noText?: string;
    ocrError?: string;
    ocrMessage?: string;
    edit?: string;
  }>();
  const scanType: ScanType = params.type === 'bill' || params.type === 'income' ? params.type : 'receipt';
  const [title, setTitle] = useState(params.title ?? '');
  const [amount, setAmount] = useState(params.amount ?? '');
  const [currency, setCurrency] = useState<CurrencyCode>('MAD');
  const [category, setCategory] = useState(params.type === 'income' ? 'Salary' : params.type === 'bill' ? 'Bills' : 'Shopping');
  const [existing, setExisting] = useState<LedgerTransaction | null>(null);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [wallet, setWallet] = useState('Everyday');
  const [saving, setSaving] = useState(false);
  const [warning, setWarning] = useState<SpendingAssessment | null>(null);
  const [overdraft, setOverdraft] = useState<string | null>(null);

  const kind: LedgerTransaction['kind'] = params.type === 'income' ? 'income' : 'expense';
  const isSalary = kind === 'income' && category === 'Salary';
  const pageTitle = existing ? 'Edit transaction' : kind === 'income' ? 'Income amount' : 'Expense amount';
  const hint = params.ocrError === 'read'
    ? params.ocrMessage ?? 'Could not read this photo. Check your internet connection, then try again or enter the amount manually.'
    : params.noText === '1'
      ? 'No text was found. Try another photo or enter the amount.'
      : 'Check the amount we read, then edit it if needed.';

  useEffect(() => {
    getWallets().then((items) => {
      setWallets(items);
      if (!params.edit && items[0]) setWallet(items[0].name);
    });
  }, [params.edit]);

  useEffect(() => {
    if (!params.edit) return;
    getTransactions().then((items) => {
      const item = items.find((transaction) => transaction.id === params.edit);
      if (!item) return;
      setExisting(item);
      setTitle(item.title);
      setAmount(String(item.amount));
      setCurrency(item.currency);
      setCategory(item.category);
      setWallet(item.wallet);
    });
  }, [params.edit]);

  function updateAmount(value: string) {
    const cleaned = value.replace(/,/g, '.').replace(/[^\d.]/g, '');
    const [whole, ...decimalParts] = cleaned.split('.');
    const normalized = decimalParts.length
      ? `${whole}.${decimalParts.join('').slice(0, 2)}`
      : whole;
    setAmount(normalized);
  }

  useEffect(() => {
    let active = true;
    const value = Number(amount);
    if (kind !== 'expense' || !wallet || !Number.isFinite(value) || value <= 0 ||
      (existing && existing.amount === value && existing.wallet === wallet && existing.currency === currency)) { setWarning(null); return; }
    void getTransactions().then((items) => assessWalletSpending({ wallet, currency, amount: value }, items, existing?.id))
      .then((result) => { if (active) setWarning(result.level === 'ok' ? null : result); })
      .catch(() => { if (active) setWarning(null); });
    return () => { active = false; };
  }, [amount, wallet, currency, kind, existing]);

  async function saveTransaction(allowOverdraft = false) {
    const numericAmount = Number(amount);
    if (!title.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0 || saving) return;
    setSaving(true);
    try {
    const salaryWallet = isSalary ? await getOrCreateSalaryWallet(currency) : null;
    const data = {
      title: title.trim(),
      kind,
      amount: numericAmount,
      currency,
      category,
      wallet: salaryWallet?.name ?? wallet,
      ...(existing ? { id: existing.id, date: existing.date } : {}),
    };
    if (kind === 'expense' && (!existing || existing.amount !== numericAmount || existing.wallet !== wallet || existing.currency !== currency)) {
      const assessment = await assessWalletSpending(data, await getTransactions(), existing?.id);
      if (assessment.level === 'empty') { Alert.alert('Wallet is empty', assessment.message); return; }
      if (assessment.level === 'overdraw' && !allowOverdraft) { setOverdraft(assessment.message); return; }
    }

    if (existing) {
      await updateTransaction(data as LedgerTransaction, { allowOverdraft });
    } else {
      await createTransaction(data, { allowOverdraft });
    }
    router.replace('/pages/transactions');
    } catch (error) {
      Alert.alert('Couldn’t save transaction', error instanceof Error ? error.message : 'Please try again.');
    } finally { setSaving(false); }
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} className="flex-1 bg-ink">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }}>
        <View className="flex-1 px-6">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
            className="mt-3 h-12 w-12 items-center justify-center rounded-full bg-surface"
          >
            <Feather name="arrow-left" size={24} color="#999999" />
          </Pressable>

          <View className="mt-12">
            <Text className="text-3xl font-bold text-copy">{pageTitle}</Text>
            <Text className="mt-3 text-base leading-6 text-[#9a9a9a]">{hint}</Text>
          </View>

          <View className="mt-10 rounded-[28px] border border-plum/70 bg-surface p-5">
            <Text className="text-sm font-medium text-[#9a9a9a]">Title</Text>
            <TextInput
              accessibilityLabel="Receipt or document title"
              value={title}
              onChangeText={setTitle}
              keyboardType="default"
              placeholder={scanType === 'income' ? 'Employer or income source' : 'Store or bill name'}
              placeholderTextColor="#777777"
              selectionColor={accentColor}
              className="mt-2 border-b border-copy/20 py-3 text-lg font-semibold text-copy"
              returnKeyType="next"
            />

            <Text className="mt-5 text-sm font-medium text-[#9a9a9a]">Total amount</Text>
            <View className="mt-3 flex-row items-center border-b border-copy/20 pb-3">
              <Text className="mr-3 text-xl font-semibold text-copy">{currency}</Text>
              <TextInput
                accessibilityLabel="Total amount"
                value={amount}
                onChangeText={updateAmount}
                keyboardType="decimal-pad"
                inputMode="decimal"
                placeholder="0.00"
                placeholderTextColor="#777777"
                selectionColor={accentColor}
                className="flex-1 py-2 text-4xl font-bold text-copy"
                returnKeyType="done"
              />
            </View>
            <Text className="mt-3 text-sm text-[#9a9a9a]">Numbers only</Text>
            <Text className="mb-2 mt-5 text-sm font-medium text-[#9a9a9a]">Currency</Text>
            <View className="flex-row gap-2">
              {(['MAD', 'EUR', 'USD'] as const).map((code) => (
                <Pressable
                  key={code}
                  onPress={() => {
                    setCurrency(code);
                    if (!wallets.some((item) => item.name === wallet && item.currency === code)) setWallet(wallets.find((item) => item.currency === code)?.name ?? '');
                  }}
                  className={`rounded-full px-4 py-2 ${currency === code ? 'bg-plum' : 'bg-ink'}`}
                >
                  <Text className={`font-semibold ${currency === code ? "text-on-accent" : "text-copy"}`}>{code}</Text>
                </Pressable>
              ))}
            </View>
            <Text className="mb-2 mt-5 text-sm font-medium text-[#9a9a9a]">Category</Text>
            <View className="flex-row flex-wrap gap-2">
              {(kind === 'income' ? ['Salary', 'Freelance', 'Other income'] : ['Food', 'Bills', 'Transport', 'Shopping', 'Other']).map((item) => (
                <Pressable
                  key={item}
                  onPress={() => setCategory(item)}
                  className={`rounded-full px-4 py-2 ${category === item ? 'bg-plum' : 'bg-ink'}`}
                >
                  <Text className={`font-medium ${category === item ? "text-on-accent" : "text-copy"}`}>{item}</Text>
                </Pressable>
              ))}
            </View>
            {isSalary ? (
              <View className="mt-5 rounded-2xl bg-ink p-4">
                <Text className="text-sm text-[#9a9a9a]">Salary wallet</Text>
                <Text className="mt-1 font-semibold text-copy">Salary · automatic</Text>
                <Text className="mt-1 text-xs leading-5 text-[#9a9a9a]">This income will be split using your saved Salary distribution plan.</Text>
              </View>
            ) : (
              <>
                <Text className="mb-2 mt-5 text-sm font-medium text-[#9a9a9a]">Wallet</Text>
                <View className="flex-row flex-wrap gap-2">
                  {wallets.filter((item) => item.currency === currency).map((item) => (
                    <Pressable key={item.id} onPress={() => setWallet(item.name)} className={`rounded-full px-4 py-2 ${wallet === item.name ? 'bg-plum' : 'bg-ink'}`}>
                      <Text className={`font-medium ${wallet === item.name ? "text-on-accent" : "text-copy"}`}>{item.name}</Text>
                    </Pressable>
                  ))}
                  {wallets.length === 0 && <Text className="text-sm text-[#9a9a9a]">Add a wallet from Overview.</Text>}
                </View>
                {warning && <View className={`mt-3 rounded-xl p-3 ${warning.level === 'low' ? 'bg-[#f59e0b]/15' : 'bg-[#ef4444]/15'}`}>
                  <Text className={warning.level === 'low' ? 'text-sm text-[#d97706]' : 'text-sm text-[#ef4444]'}>{warning.message}</Text>
                </View>}
              </>
            )}
          </View>

          <View className="mt-auto pb-4">
            <Pressable
              accessibilityRole="button"
              onPress={() => void saveTransaction()}
              disabled={!title.trim() || !amount || saving || (kind === 'expense' && warning?.level === 'empty')}
              className="items-center justify-center rounded-full bg-plum py-5"
            >
              <Text className="text-lg font-bold text-on-accent">{saving ? 'Saving…' : existing ? 'Update transaction' : 'Save transaction'}</Text>
            </Pressable>
          </View>
        </View>
        </ScrollView>
      </KeyboardAvoidingView>
      <WalletOverdraftModal message={overdraft} onCancel={() => setOverdraft(null)} onConfirm={() => { setOverdraft(null); void saveTransaction(true); }} />
    </SafeAreaView>
  );
}
