import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppearance } from '../../utils/appearance';
import { exportHistoryPdf } from '../../utils/exportPdf';
import { exportFinancialSnapshot } from '../../utils/financialSnapshot';

export default function ExportPage() {
  const { accentColor } = useAppearance();
  const [busy, setBusy] = useState(false);
  async function exportPdf() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await exportHistoryPdf(accentColor);
      if (result === 'saved') Alert.alert('PDF saved', 'Your financial history report was saved successfully.');
    }
    catch (error) { Alert.alert('PDF export failed', error instanceof Error ? error.message : 'Please try again.'); }
    finally { setBusy(false); }
  }
  async function exportBackup() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await exportFinancialSnapshot();
      if (result === 'saved') Alert.alert('Backup saved', 'Your financial data backup was saved.');
    } catch (error) { Alert.alert('Backup failed', error instanceof Error ? error.message : 'Please try again.'); }
    finally { setBusy(false); }
  }
  return <SafeAreaView edges={['top']} className="flex-1 bg-ink"><ScrollView contentContainerClassName="px-5 pb-12 pt-4">
    <Pressable accessibilityLabel="Go back" onPress={() => router.back()} className="mb-5 h-11 w-11 items-center justify-center rounded-full bg-surface"><Feather name="arrow-left" size={22} color="#999" /></Pressable>
    <Text className="text-3xl font-bold text-copy">Export</Text><Text className="mb-6 mt-2 text-sm text-copy/60">Create a report or export your financial records.</Text>
    <View className="mb-5 rounded-[24px] bg-surface p-5"><View className="mb-4 h-12 w-12 items-center justify-center rounded-2xl bg-plum/20"><Feather name="file-text" size={25} color={accentColor} /></View>
      <Text className="text-xl font-bold text-copy">Financial history report</Text><Text className="mt-2 text-sm leading-5 text-copy/60">Includes all recorded income and expenses, totals by currency, and scheduled payments. The report uses your selected accent color.</Text>
    </View>
    <Pressable accessibilityRole="button" disabled={busy} onPress={() => void exportPdf()} className="min-h-[48px] flex-row items-center justify-center rounded-2xl bg-plum px-4 py-3">
      {busy ? <ActivityIndicator color="#171020" /> : <><Feather name="download" size={20} color="#171020" /><Text className="ml-2 font-bold text-on-accent">Save / export PDF</Text></>}
    </Pressable>
    <View className="mt-5 rounded-[24px] bg-surface p-5">
      <Text className="text-xl font-bold text-copy">Database backup</Text>
      <Text className="mb-4 mt-2 text-sm leading-5 text-copy/60">Export wallets, transactions, budgets, recurring payments and salary data as JSON. This file contains personal financial information.</Text>
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => Alert.alert('Export financial backup?', 'Choose where to save this file. It contains your financial records.', [
        { text: 'Cancel', style: 'cancel' }, { text: 'Export', onPress: () => void exportBackup() },
      ])} className="min-h-[48px] items-center justify-center rounded-2xl border border-copy/20 px-4 py-3">
        <Text className="font-semibold text-copy">Export JSON backup</Text>
      </Pressable>
    </View>
  </ScrollView></SafeAreaView>;
}
