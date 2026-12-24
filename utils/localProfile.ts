import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';

const key = '@avalto/local-profile-v1';
export async function getLocalProfile() {
  const value = await AsyncStorage.getItem(key);
  return value ? JSON.parse(value) as { email: string } : null;
}
export async function saveLocalProfile(email: string) {
  await AsyncStorage.multiSet([[key, JSON.stringify({ email: email.trim() })], ['@avalto/signed-out', '0']]);
}

export async function signOutLocalProfile() {
  await supabase?.auth.signOut();
  await AsyncStorage.multiSet([[key, ''], ['@avalto/signed-out', '1']]);
}
export async function isLocalSignedOut() {
  return (await AsyncStorage.getItem('@avalto/signed-out')) === '1';
}
