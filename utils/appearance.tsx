import AsyncStorage from '@react-native-async-storage/async-storage';
import { vars } from 'nativewind';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme, View } from 'react-native';
import { StartupScreen } from '../components/StartupScreen';

export const accents = {
  Purple: '#8e60fe', Orange: '#ff7626', Green: '#25df72', Blue: '#348aff', Pink: '#ff50aa',
} as const;
export type Accent = keyof typeof accents;
export type ThemeMode = 'Dark' | 'Light' | 'System';
type Appearance = { mode: ThemeMode; accent: Accent };
const key = '@aznovo/appearance-v1';
const initial: Appearance = { mode: 'Dark', accent: 'Purple' };
const Context = createContext({ ...initial, dark: true, accentColor: accents.Purple as string, update: (_: Partial<Appearance>) => {} });
const rgb = (hex: string) => [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16)).join(' ');

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [appearance, setAppearance] = useState(initial);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    void AsyncStorage.getItem(key).then((stored) => {
      if (!stored) return;
      const value = JSON.parse(stored) as Appearance;
      if (['Dark', 'Light', 'System'].includes(value.mode) && Object.hasOwn(accents, value.accent)) setAppearance(value);
    }).catch(() => {}).finally(() => setLoaded(true));
  }, []);
  const dark = appearance.mode === 'Dark' || (appearance.mode === 'System' && system !== 'light');
  const accentColor = accents[appearance.accent];
  const update = (patch: Partial<Appearance>) => {
    const next = { ...appearance, ...patch };
    setAppearance(next);
    void AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => {});
  };
  const palette = useMemo(() => vars({
    '--color-ink': rgb(dark ? '#000000' : '#f4f3f8'),
    '--color-surface': rgb(dark ? '#191919' : '#ffffff'),
    '--color-raised': rgb(dark ? '#25212f' : '#e8e5f0'),
    '--color-copy': rgb(dark ? '#fbfdfa' : '#191722'),
    '--color-accent': rgb(accentColor),
    '--color-hero': rgb(accentColor),
    '--color-accent-deep': rgb(accentColor),
    '--color-accent-text': rgb(dark ? accentColor : ({ Purple: '#6531cf', Orange: '#a63c00', Green: '#087337', Blue: '#185fc5', Pink: '#ae1764' }[appearance.accent])),
    '--color-on-accent': rgb('#171020'),
  }), [dark, accentColor, appearance.accent]);
  if (!loaded) return <StartupScreen dark />;
  return <Context.Provider value={{ ...appearance, dark, accentColor, update }}><View style={[{ flex: 1, backgroundColor: dark ? '#000000' : '#f4f3f8' }, palette]}>{children}</View></Context.Provider>;
}

export const useAppearance = () => useContext(Context);
