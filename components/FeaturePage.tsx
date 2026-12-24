import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MotionPressable } from './MotionPressable';
import { useAppearance } from '../utils/appearance';

export function FeaturePage({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return <SafeAreaView edges={['top']} className="flex-1 bg-ink"><ScrollView className="flex-1 bg-ink" contentContainerClassName="pb-10"><View className="rounded-b-[28px] bg-hero px-5 pb-6 pt-3"><Pressable onPress={() => router.back()} className="mb-5 h-11 w-11 items-center justify-center rounded-full bg-paper/15"><Feather name="arrow-left" size={23} color="white" /></Pressable><Text className="text-3xl font-bold text-white">{title}</Text><Text className="mt-2 text-sm text-white/80">{subtitle}</Text></View><View className="px-4 pt-4">{children}</View></ScrollView></SafeAreaView>;
}

export function FormInput({ label, value, onChangeText, placeholder, numeric = false }: { label: string; value: string; onChangeText: (value: string) => void; placeholder: string; numeric?: boolean }) {
  const { accentColor } = useAppearance();
  return <View className="mb-4"><Text className="mb-2 text-sm font-medium text-copy/60">{label}</Text><TextInput value={value} onChangeText={onChangeText} keyboardType={numeric ? 'decimal-pad' : 'default'} placeholder={placeholder} placeholderTextColor="#777" selectionColor={accentColor} className="rounded-2xl bg-surface px-4 py-4 text-base text-copy" /></View>;
}

export function ChoiceChips<T extends string>({ options, value, onChange }: { options: readonly T[]; value: T; onChange: (value: T) => void }) {
  return <View className="mb-4 flex-row flex-wrap gap-2">{options.map((option) => <Pressable key={option} onPress={() => onChange(option)} className={`rounded-full px-4 py-2.5 ${value === option ? 'bg-plum' : 'bg-surface'}`}><Text className={`font-medium ${value === option ? 'text-on-accent' : 'text-copy'}`}>{option}</Text></Pressable>)}</View>;
}

export function PrimaryButton({ label, onPress }: { label: string; onPress: () => void }) {
  return <MotionPressable accessibilityRole="button" onPress={onPress} className="mb-4 min-h-[48px] items-center justify-center rounded-2xl bg-plum px-4 py-3"><Text className="font-bold text-on-accent">{label}</Text></MotionPressable>;
}

export function DeleteButton({ onPress }: { onPress: () => void }) {
  return <Pressable accessibilityLabel="Delete" onPress={onPress} className="ml-3 p-2"><Feather name="trash-2" size={18} color="#aaa" /></Pressable>;
}
