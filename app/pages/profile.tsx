import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ProfileAvatar } from '../../components/ProfileAvatar';

const links = [
  { title: 'Salary distribution plan', subtitle: 'Set how salary income is automatically allocated', icon: 'pie-chart', route: '/pages/salary' as const },
  { title: 'Wallets', subtitle: 'Manage cash, bank and savings wallets', icon: 'credit-card', route: '/pages/wallets' as const },
  { title: 'Budgets', subtitle: 'Edit monthly category limits', icon: 'activity', route: '/pages/budgets' as const },
  { title: 'Recurring payments', subtitle: 'Manage scheduled bills and subscriptions', icon: 'calendar', route: '/pages/recurring' as const },
];

export default function ProfilePage() {
  return <SafeAreaView edges={['top']} className="flex-1 bg-ink"><View className="px-5 pt-4"><Pressable onPress={() => router.back()} className="mb-7 h-11 w-11 items-center justify-center rounded-full bg-surface"><Feather name="arrow-left" size={22} color="white" /></Pressable><View className="mb-8 flex-row items-center"><ProfileAvatar /><View><Text className="text-xs text-copy/50">YOUR ACCOUNT</Text><Text className="mt-1 text-2xl font-bold text-copy">Esther</Text></View></View><Text className="mb-3 text-lg font-bold text-copy">Settings</Text>{links.map((link) => <Pressable key={link.title} onPress={() => router.push(link.route)} className="mb-2 flex-row items-center rounded-2xl bg-surface p-4"><Feather name={link.icon as any} size={22} color="#8e60fe" /><View className="ml-3 flex-1"><Text className="font-semibold text-copy">{link.title}</Text><Text className="mt-1 text-xs text-copy/50">{link.subtitle}</Text></View><Feather name="chevron-right" size={19} color="#999" /></Pressable>)}</View></SafeAreaView>;
}
