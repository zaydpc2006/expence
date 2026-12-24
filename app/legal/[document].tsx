import { Feather } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppearance } from '../../utils/appearance';

const privacy = [
  ['Information you enter', 'AVALTO stores the local profile email you choose to enter, wallets, balances, transactions, budgets, recurring payments, salary plans, appearance preferences and assistant conversations on your device. Receipt and voice features use information you choose to capture or dictate.'],
  ['How information is used', 'Your financial records are used to display balances and summaries, distribute salary, produce exports and answer assistant questions or carry out requested actions. The local assistant processes prompts and relevant financial context on the device when its model is installed.'],
  ['Storage and protection', 'This version stores app records using device app storage. The app does not itself encrypt these records. Access to the device or its backups may expose them. Keep your device and backups protected. Deleting the app may remove local records, depending on your device and backup settings.'],
  ['External services', 'Downloading a model contacts Hugging Face. Receipt recognition runs on the device first. If it fails and online recognition is available, an image may be sent to OCR.space. A configured sync endpoint may receive queued financial changes. No provider account sign-in is available in this local version.'],
  ['Exports and control', 'PDF reports and JSON backups may contain financial details. You choose where to save or share them. You can edit or delete individual records in the app. Removing app data in device settings may remove locally stored records and preferences.'],
  ['Your rights', 'Depending on where you live, applicable privacy laws may give you rights concerning personal information. Local records can be managed on your device. This policy should be reviewed for applicable legal requirements before public release.'],
];
const terms = [
  ['Using AVALTO', 'AVALTO helps you track personal finances, organize wallets and budgets, and review your spending. You are responsible for the accuracy of the records you enter and for reviewing assistant actions and financial summaries.'],
  ['Financial information', 'The app and its assistant provide informational tools. They do not provide professional financial, investment, tax or legal advice. Check important decisions with a qualified professional.'],
  ['Your responsibilities', 'Use the app lawfully and only with information you are entitled to manage. Keep copies of records you need and review exported files before sharing them.'],
  ['Services and availability', 'Some features depend on your device, downloaded models, connectivity or external services. Availability and results can vary. Local profiles can be stopped by removing the app or its data. Removing data may be permanent.'],
  ['Termination', 'You may stop using AVALTO at any time. This local version has no hosted account to terminate. If account services are introduced, their terms should be provided before you use them.'],
  ['Liability and applicable law', 'To the extent permitted by applicable law, AVALTO is provided without a guarantee of uninterrupted operation or error-free results. Nothing in these terms limits rights or liabilities that cannot legally be excluded. Mandatory local consumer and privacy protections continue to apply.'],
  ['Review', 'These terms should be reviewed for compliance with the laws applicable to the service before public release.'],
];

export default function LegalPage() {
  const { document } = useLocalSearchParams<{ document: string }>();
  const { dark } = useAppearance();
  const isPrivacy = document === 'privacy';
  const title = isPrivacy ? 'Privacy Policy' : 'Terms of Service';
  return <SafeAreaView className="flex-1 bg-ink">
    <View className="flex-row items-center px-5 pb-3 pt-2">
      <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} className="mr-4 h-11 w-11 items-center justify-center rounded-full bg-surface"><Feather name="arrow-left" size={22} color={dark ? 'white' : '#171722'} /></Pressable>
      <Text className="text-xl font-bold text-copy">{title}</Text>
    </View>
    <ScrollView contentContainerClassName="px-6 pb-10 pt-3">
      <Text className="mb-5 text-sm text-copy/60">AVALTO · AZNOVO</Text>
      {(isPrivacy ? privacy : terms).map(([heading, body]) => <View key={heading} className="mb-5">
        <Text className="mb-2 text-lg font-semibold text-copy">{heading}</Text>
        <Text className="text-base leading-6 text-copy/80">{body}</Text>
      </View>)}
      <Pressable accessibilityRole="link" onPress={() => router.replace(isPrivacy ? '/legal/terms' : '/legal/privacy')} className="self-start py-2">
        <Text className="font-semibold text-accent-text">Read {isPrivacy ? 'Terms of Service' : 'Privacy Policy'}</Text>
      </Pressable>
    </ScrollView>
  </SafeAreaView>;
}
