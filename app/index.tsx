import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { StartupScreen } from '../components/StartupScreen';
import { useAppearance } from '../utils/appearance';
import { getBudgets, getWallets } from '../utils/finance';
import { getTransactions } from '../utils/ledger';
import { getLocalProfile, isLocalSignedOut } from '../utils/localProfile';
import { loadAssistantPreference } from '../utils/localAssistant';

export default function OpeningScreen() {
  const { dark } = useAppearance();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [profile, transactions, budgets, wallets, , signedOut] = await Promise.all([
          getLocalProfile(), getTransactions(), getBudgets(), getWallets(), loadAssistantPreference(), isLocalSignedOut(),
        ]);
        if (active) router.replace(signedOut ? '/login' : profile || transactions.length || budgets.length || wallets.some((wallet) => !wallet.protected) ? '/pages/home' : '/login');
      } catch { if (active) setError(true); }
    })();
    return () => { active = false; };
  }, [attempt]);
  if (error) return <View className="flex-1 items-center justify-center bg-ink px-6">
    <Text className="mb-4 text-center text-copy">Couldn’t load local data. Please try again.</Text>
    <Pressable onPress={() => { setError(false); setAttempt((value) => value + 1); }} className="rounded-full bg-plum px-6 py-3"><Text className="font-semibold text-on-accent">Retry</Text></Pressable>
  </View>;
  return <StartupScreen dark={dark} />;
}
