import { Feather } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { ScanType } from '../utils/extractAmount';
import { createTransaction, getTransactions, updateTransaction, type CurrencyCode, type LedgerTransaction } from '../utils/ledger';
import { applySalaryDistribution, getOrCreateSalaryWallet, getWallets, type Wallet } from '../utils/finance';

export default function AmountPage() {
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

  async function saveTransaction() {
    const numericAmount = Number(amount);
    if (!title.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0 || saving) return;
    setSaving(true);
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

    let saved: LedgerTransaction;
    if (existing) {
      saved = data as LedgerTransaction;
      await updateTransaction(saved);
    } else {
      saved = await createTransaction(data);
    }
    if (isSalary) await applySalaryDistribution({ id: saved.id, date: saved.date, amount: numericAmount, currency });
    setSaving(false);
    router.replace('/pages/transactions');
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} className="flex-1 bg-ink">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View className="flex-1 px-6">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
            className="mt-3 h-12 w-12 items-center justify-center rounded-full bg-surface"
          >
            <Feather name="arrow-left" size={24} color="white" />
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
              selectionColor="#8e60fe"
              className="mt-2 border-b border-white/20 py-3 text-lg font-semibold text-copy"
              returnKeyType="next"
            />

            <Text className="mt-5 text-sm font-medium text-[#9a9a9a]">Total amount</Text>
            <View className="mt-3 flex-row items-center border-b border-white/20 pb-3">
              <Text className="mr-3 text-3xl font-semibold text-copy">$</Text>
              <TextInput
                accessibilityLabel="Total amount"
                value={amount}
                onChangeText={updateAmount}
                keyboardType="decimal-pad"
                inputMode="decimal"
                placeholder="0.00"
                placeholderTextColor="#777777"
                selectionColor="#8e60fe"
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
                  onPress={() => setCurrency(code)}
                  className={`rounded-full px-4 py-2 ${currency === code ? 'bg-plum' : 'bg-ink'}`}
                >
                  <Text className="font-semibold text-copy">{code}</Text>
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
                  <Text className="font-medium text-copy">{item}</Text>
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
                  {wallets.map((item) => (
                    <Pressable key={item.id} onPress={() => setWallet(item.name)} className={`rounded-full px-4 py-2 ${wallet === item.name ? 'bg-plum' : 'bg-ink'}`}>
                      <Text className="font-medium text-copy">{item.name}</Text>
                    </Pressable>
                  ))}
                  {wallets.length === 0 && <Text className="text-sm text-[#9a9a9a]">Add a wallet from Overview.</Text>}
                </View>
              </>
            )}
          </View>

          <View className="mt-auto pb-4">
            <Pressable
              accessibilityRole="button"
              onPress={saveTransaction}
              disabled={!title.trim() || !amount || saving}
              className="items-center justify-center rounded-full bg-plum py-5"
            >
              <Text className="text-lg font-bold text-copy">{saving ? 'Saving…' : existing ? 'Update transaction' : 'Save transaction'}</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
