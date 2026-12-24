import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { accents, useAppearance, type Accent, type ThemeMode } from '../../utils/appearance';

const modes: ThemeMode[] = ['Dark', 'Light', 'System'];
export default function AppearancePage() {
  const { mode, accent, update, accentColor } = useAppearance();
  return <SafeAreaView edges={['top']} className="flex-1 bg-ink"><ScrollView contentContainerClassName="px-5 pb-12 pt-4">
    <Pressable accessibilityLabel="Go back" onPress={() => router.back()} className="mb-5 h-11 w-11 items-center justify-center rounded-full bg-surface"><Feather name="arrow-left" size={22} color="#999" /></Pressable>
    <Text className="text-3xl font-bold text-copy">Appearance</Text><Text className="mb-6 mt-2 text-sm text-copy/60">Personalize the look of AVALTO.</Text>
    <Text className="mb-3 text-lg font-bold text-copy">Theme</Text>
    <View className="mb-6 flex-row gap-2">{modes.map((item) => <Pressable key={item} accessibilityRole="radio" accessibilityState={{ checked: mode === item }} onPress={() => update({ mode: item })} className={`flex-1 items-center rounded-2xl border-2 px-2 py-4 ${mode === item ? 'border-plum bg-plum/15' : 'border-transparent bg-surface'}`}>
      <Feather name={item === 'Dark' ? 'moon' : item === 'Light' ? 'sun' : 'smartphone'} size={22} color={mode === item ? accentColor : '#999'} /><Text className="mt-2 font-semibold text-copy">{item}</Text>
    </Pressable>)}</View>
    <Text className="text-lg font-bold text-copy">Accent color</Text><Text className="mb-3 mt-1 text-sm text-copy/60">Changes highlights, buttons and selected controls.</Text>
    <View className="rounded-2xl bg-surface p-4">{(Object.keys(accents) as Accent[]).map((item) => <Pressable key={item} accessibilityRole="radio" accessibilityState={{ checked: accent === item }} onPress={() => update({ accent: item })} className="min-h-[52px] flex-row items-center">
      <View style={{ backgroundColor: accents[item], width: 30, height: 30, borderRadius: 15 }} /><Text className="ml-3 flex-1 font-medium text-copy">{item}</Text>{accent === item && <Feather name="check-circle" size={22} color={accentColor} />}
    </Pressable>)}</View>
  </ScrollView></SafeAreaView>;
}
