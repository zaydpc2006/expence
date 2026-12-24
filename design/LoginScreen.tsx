import { Feather, Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import Svg, { Path } from 'react-native-svg';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { supabase } from '../utils/supabase';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppearance } from '../utils/appearance';
import { saveLocalProfile } from '../utils/localProfile';

WebBrowser.maybeCompleteAuthSession();

export default function LoginScreen() {
  const { dark, accentColor } = useAppearance();
  const [emailMode, setEmailMode] = useState(false);
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [password, setPassword] = useState('');
  const copy = dark ? '#ffffff' : '#171722';
  const muted = dark ? '#b5b5be' : '#64646e';
  async function googleSignIn() {
    if (!supabase) return Alert.alert('Supabase is not configured', 'Add the Supabase URL and publishable key to the app environment.');
    setSaving(true);
    try {
      const redirectTo = Linking.createURL('auth/callback');
      const { data, error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true } });
      if (error) throw error;
      if (!data.url) throw new Error('Supabase did not return a Google sign-in URL.');
      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (result.type !== 'success') return;
      const callback = new URL(result.url);
      const accessToken = callback.searchParams.get('access_token') ?? new URLSearchParams(callback.hash.slice(1)).get('access_token');
      const refreshToken = callback.searchParams.get('refresh_token') ?? new URLSearchParams(callback.hash.slice(1)).get('refresh_token');
      if (!accessToken || !refreshToken) throw new Error('Google sign-in returned no session. Check Supabase redirect URL settings.');
      const { data: session, error: sessionError } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
      if (sessionError) throw sessionError;
      const userEmail = session.user?.email;
      if (userEmail) await saveLocalProfile(userEmail);
      router.replace('/pages/home');
    } catch (error) { Alert.alert('Google sign-in failed', error instanceof Error ? error.message : 'Please try again.'); }
    finally { setSaving(false); }
  }
  async function continueLocally() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { Alert.alert('Enter an email', 'Please enter a valid email address for your local profile.'); return; }
    if (!supabase) return Alert.alert('Supabase is not configured', 'Check the app environment values.');
    setSaving(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      await saveLocalProfile(email);
      router.replace('/pages/home');
    }
    catch (error) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      Alert.alert('Email sign-in failed', message.includes('Invalid login credentials') ? 'No matching account. Create one with Sign up first.' : message);
    }
    finally { setSaving(false); }
  }
  return <SafeAreaView className="flex-1" style={{ backgroundColor: dark ? '#121217' : '#fafafa' }}>
    <View pointerEvents="none" className="absolute inset-0">
      <Image source={require('../assets/background.jpg')} contentFit="cover" style={{ width: '100%', height: '100%', opacity: dark ? 0.35 : 1 }} />
    </View>
    <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24, paddingTop: 12, paddingBottom: 18 }}>
        <View className="flex-row items-center justify-between">
          <View />
          {emailMode && <Pressable accessibilityRole="button" accessibilityLabel="Back to sign in options" onPress={() => setEmailMode(false)} className="h-11 w-11 items-center justify-center rounded-full"><Feather name="arrow-left" size={22} color={copy} /></Pressable>}
        </View>
        <View className="flex-1" />
        <View className="mb-8 items-center">
          <Image accessibilityLabel="AVALTO" source={require('../assets/NOBG-LOGO.png')} contentFit="contain" style={{ width: 260, height: 150 }} />
        </View>
        {emailMode ? <View className="gap-3">
          <Text style={{ color: muted }} className="text-sm">Sign in or create your AVALTO account.</Text>
          <TextInput accessibilityLabel="Email address" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="Email address" placeholderTextColor={muted} style={{ color: copy, borderColor: dark ? '#777783' : '#dedee4' }} className="min-h-12 rounded-full border bg-surface px-5 text-base" />
          <TextInput accessibilityLabel="Password" value={password} onChangeText={setPassword} secureTextEntry placeholder="Password" placeholderTextColor={muted} style={{ color: copy, borderColor: dark ? '#777783' : '#dedee4' }} className="min-h-12 rounded-full border bg-surface px-5 text-base" />
          <Pressable accessibilityRole="button" disabled={saving} onPress={() => void continueLocally()} style={{ backgroundColor: accentColor }} className="min-h-12 items-center justify-center rounded-full"><Text className="font-semibold text-on-accent">Sign in</Text></Pressable>
          <Pressable accessibilityRole="button" disabled={saving} onPress={() => { if (!email.includes('@') || password.length < 8) return Alert.alert('Check your details', 'Enter a valid email and password of at least 8 characters.'); void supabase?.auth.signUp({ email: email.trim(), password }).then(({ error }) => error ? Alert.alert('Sign-up failed', error.message) : Alert.alert('Check your email', 'Confirm your address, then sign in.')); }} className="min-h-12 items-center justify-center rounded-full border border-copy/20"><Text style={{ color: copy }} className="font-semibold">Create account</Text></Pressable>
        </View> : <View className="gap-2">
          {(['Google'] as const).map((provider) => <Pressable key={provider} accessibilityRole="button" disabled={saving} onPress={() => void googleSignIn()} style={{ backgroundColor: accentColor }} className="min-h-[58px] flex-row items-center justify-center rounded-full px-6 py-4 active:opacity-75">
            <Svg width={22} height={22} viewBox="0 0 48 48"><Path fill="#4285F4" d="M43.6 24.5c0-1.5-.1-3-.4-4.5H24v8.5h11c-.5 2.8-2.1 5.1-4.5 6.7v5.6h7.3c4.2-3.9 6.8-9.4 6.8-16.3z" /><Path fill="#34A853" d="M24 44c5.8 0 10.7-1.9 14.3-5.2l-7.3-5.6c-2 1.4-4.5 2.2-7 2.2-5.6 0-10.4-3.8-12.1-9H4.4v5.8C8 39.2 15.4 44 24 44z" /><Path fill="#FBBC05" d="M11.9 26.4a12 12 0 0 1 0-7.2v-5.8H4.4a20 20 0 0 0 0 18.8z" /><Path fill="#EA4335" d="M24 10.6c3.2 0 6 1.1 8.3 3.2l6.2-6.2C34.7 4.1 29.8 2 24 2 15.4 2 8 6.8 4.4 13.4l7.5 5.8c1.7-4.8 6.5-8.6 12.1-8.6z" /></Svg><Text className="ml-3 text-base font-semibold text-on-accent">Continue with {provider}</Text>
          </Pressable>)}
          <Pressable accessibilityRole="button" onPress={() => setEmailMode(true)} style={{ backgroundColor: dark ? '#28282f' : '#eeeeef' }} className="min-h-[58px] flex-row items-center justify-center rounded-full px-6 py-4 active:opacity-75"><Feather name="mail" size={20} color={copy} /><Text style={{ color: copy }} className="ml-3 text-base font-medium">Continue with Email</Text></Pressable>
        </View>}
        <Text style={{ color: muted }} className="mt-5 text-center text-xs">By using AVALTO you agree to our{' '}
          <Text accessibilityRole="link" onPress={() => router.push('/legal/terms')} style={{ textDecorationLine: 'underline', color: copy }}>Terms</Text>{' and '}
          <Text accessibilityRole="link" onPress={() => router.push('/legal/privacy')} style={{ textDecorationLine: 'underline', color: copy }}>Privacy Policy</Text>
        </Text>
        <Text style={{ color: muted }} className="mt-4 text-center text-xs opacity-70">Powered by AZNOVO</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}
