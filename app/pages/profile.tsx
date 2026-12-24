import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { ProfileAvatar } from '../../components/ProfileAvatar';
import { useAppearance } from '../../utils/appearance';
import { BrandMark, StudioMark } from '../../components/BrandMark';
import { getLocalProfile, signOutLocalProfile } from '../../utils/localProfile';
import { useEffect } from 'react';

const groups = [
  [
    { title: 'Appearance', icon: 'sliders', route: '/pages/appearance' as const },
    { title: 'Assistant settings', icon: 'cpu', route: '/pages/ai-settings' as const },
    { title: 'Export data', icon: 'file-text', route: '/pages/export' as const },
  ],
  [
    { title: 'Wallets', icon: 'credit-card', route: '/pages/wallets' as const },
    { title: 'Budgets', icon: 'activity', route: '/pages/budgets' as const },
    { title: 'Recurring payments', icon: 'calendar', route: '/pages/recurring' as const },
    { title: 'Salary distribution plan', icon: 'pie-chart', route: '/pages/salary' as const },
  ],
  [
    { title: 'Privacy Policy', icon: 'file-text', route: '/legal/privacy' as const },
    { title: 'Terms of Service', icon: 'file-text', route: '/legal/terms' as const },
  ],
] as const;

export default function ProfilePage() {
  const { dark, accentColor } = useAppearance();
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [email, setEmail] = useState('');
  useEffect(() => { void getLocalProfile().then((profile) => setEmail(profile?.email ?? '')).catch(() => {}); }, []);
  const muted = dark ? '#a3a3a3' : '#777777';
  const matches = (title: string) => title.toLowerCase().includes(query.trim().toLowerCase());
  return <SafeAreaView edges={['top', 'bottom']} style={{ backgroundColor: dark ? '#000000' : '#efefef' }} className="flex-1">
    <View className="flex-row items-center justify-between px-5 pb-4 pt-3">
      <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.canGoBack() ? router.back() : router.navigate('/pages/home')} className="h-11 w-11 items-center justify-center rounded-full bg-surface-raised"><Feather name="arrow-left" size={21} color={dark ? 'white' : '#191722'} /></Pressable>
      <Text className="text-lg font-medium text-copy">Profile</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={searchOpen ? 'Close search' : 'Search settings'} onPress={() => { setSearchOpen(!searchOpen); setQuery(''); }} className="h-11 w-11 items-center justify-center rounded-full bg-surface-raised"><Feather name={searchOpen ? 'x' : 'search'} size={21} color={dark ? 'white' : '#191722'} /></Pressable>
    </View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="px-5 pb-8 pt-2">
      {searchOpen && <TextInput autoFocus value={query} onChangeText={setQuery} placeholder="Search settings" placeholderTextColor={muted} className="mb-4 rounded-2xl bg-surface px-4 py-3 text-base text-copy" />}
      {!query && <>
        <Pressable accessibilityRole="button" onPress={() => Alert.alert('Your profile', email || 'Local AVALTO profile')} className="mb-5 min-h-[68px] flex-row items-center rounded-[22px] bg-surface px-4 py-2">
          <ProfileAvatar size={44} /><View className="flex-1"><Text className="text-base font-semibold text-copy">Your profile</Text><Text className="mt-0.5 text-sm text-copy/55">{email || 'Local profile'}</Text></View><Feather name="chevron-right" size={18} color={muted} />
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.push('/pages/assistant')} className="mb-5 overflow-hidden rounded-[24px] px-4 py-5">
          <View pointerEvents="none" className="absolute inset-0"><Svg width="100%" height="100%"><Defs><LinearGradient id="feature" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#171717" /><Stop offset="1" stopColor="#383838" /></LinearGradient></Defs><Rect width="100%" height="100%" fill="url(#feature)" /></Svg></View>
          <View className="flex-row items-center"><MaterialCommunityIcons name="creation" size={37} color={accentColor} /><View className="ml-4 flex-1"><Text className="text-base font-bold text-white">AI assistant</Text><Text className="mt-1 text-xs leading-5 text-white/65">Ask about spending, budgets and balances.</Text></View><View className="ml-3 rounded-full border border-white/30 px-3 py-2"><Text className="text-xs font-medium text-white">Open ›</Text></View></View>
        </Pressable>
      </>}
      {groups.map((group, groupIndex) => {
        const visible = group.filter((item) => matches(item.title));
        if (!visible.length) return null;
        return <View key={groupIndex} className="mb-5 overflow-hidden rounded-[24px] bg-surface px-4">
          {visible.map((item, index) => <Pressable key={item.title} accessibilityRole="button" onPress={() => router.push(item.route)} className={`min-h-[56px] flex-row items-center ${index < visible.length - 1 ? 'border-b border-copy/10' : ''}`}>
            <Feather name={item.icon} size={21} color={muted} /><Text className="ml-3 flex-1 text-base font-medium text-copy">{item.title}</Text><Feather name="chevron-right" size={18} color={muted} />
          </Pressable>)}
        </View>;
      })}
      {!!query && !groups.flat().some((item) => matches(item.title)) && <Text className="py-4 text-center text-copy/60">No matching settings.</Text>}
      {!query && <Pressable accessibilityRole="button" onPress={() => Alert.alert('Log out?', 'Your financial data stays on this device.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Log out', onPress: () => { void signOutLocalProfile().then(() => router.replace('/login')).catch(() => Alert.alert('Could not log out')); } }])} className="mb-3 min-h-[56px] flex-row items-center rounded-[24px] bg-surface px-4"><Feather name="log-out" size={21} color="#dc4545" /><Text className="ml-3 text-base font-medium" style={{ color: '#dc4545' }}>Log out</Text></Pressable>}
      {!query && <View className="items-center pb-3 pt-8 opacity-40"><BrandMark size={38} /><Text className="mb-2 mt-1 text-xs text-copy">Created by AZNOVO</Text><StudioMark dark={dark} width={70} /></View>}
    </ScrollView>
  </SafeAreaView>;
}
