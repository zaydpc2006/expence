import { Feather, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { useRef, useState } from 'react';
import { Animated, Modal, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useAppearance } from '../utils/appearance';

export function BottomNavBar({ state, navigation, insets }: BottomTabBarProps) {
  const { accentColor } = useAppearance();
  const { width } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const active = state.routes[state.index].name;
  const [menuOpen, setMenuOpen] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const foreground = '#fbfdfa';
  const actions = [
    { type: 'expense', label: 'Add expense', icon: 'remove-circle-outline' },
    { type: 'receipt', label: 'Scan receipt', icon: 'receipt-outline' },
    { type: 'calculator', label: 'Calculator', icon: 'calculator-outline' },
    { type: 'bill', label: 'Scan a bill', icon: 'document-text-outline' },
    { type: 'income', label: 'Add income', icon: 'cash-outline' },
  ] as const;
  const tabs = [
    { label: 'Overview', route: 'home', icon: 'home-outline' },
    { label: 'History', route: 'transactions', icon: 'time-outline' },
    { label: 'Wallets', route: 'wallets', icon: 'wallet-outline' },
    { label: 'Budgets', route: 'budgets', icon: 'pie-chart-outline' },
  ] as const;
  function navigate(route: typeof tabs[number]['route']) {
    if (route === 'home' || route === 'transactions') navigation.navigate(route);
    else router.push(route === 'wallets' ? '/pages/wallets' : '/pages/budgets');
  }
  function quickAction(type: typeof actions[number]['type']) {
    if (type === 'expense' || type === 'income') router.push({ pathname: '/amount', params: { type } });
    else if (type === 'calculator') router.push('/calculator');
    else router.push({ pathname: '/camera', params: { type } });
  }
  function animateMenu(toValue: number, done?: () => void) {
    progress.stopAnimation();
    if (reducedMotion) { progress.setValue(toValue); done?.(); return; }
    Animated.timing(progress, { toValue, duration: toValue ? 340 : 220, useNativeDriver: true }).start(({ finished }) => { if (finished) done?.(); });
  }
  function openMenu() { setMenuOpen(true); animateMenu(1); }
  function closeMenu(done?: () => void) { animateMenu(0, () => { setMenuOpen(false); done?.(); }); }
  const rotation = progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] });
  const radius = Math.min(132, (width - 74) / 2);
  const tab = (index: number) => {
    const item = tabs[index];
    const selected = active === item.route;
    return <Pressable key={item.route} accessibilityRole="tab" accessibilityState={{ selected }} onPress={() => navigate(item.route)} className="flex-1 items-center justify-center">
      {item.route === 'transactions' ? <MaterialCommunityIcons name="history" size={24} color={selected ? accentColor : foreground} /> : <Ionicons name={item.icon} size={23} color={selected ? accentColor : foreground} />}
      <Text className={`mt-1 text-[11px] ${selected ? 'font-bold text-plum-light' : 'font-medium text-white/70'}`}>{item.label}</Text>
    </Pressable>;
  };
  return <View style={{ height: 92 + insets.bottom, backgroundColor: '#000000' }}>
    <View className="flex-row items-center" style={{ height: 92 }}>
      {tab(0)}{tab(1)}
      <View className="-mt-4 flex-1 items-center justify-center">
        <Pressable accessibilityRole="button" accessibilityLabel="Open quick actions" accessibilityState={{ expanded: menuOpen }} onPress={openMenu} className="h-[58px] w-[58px] items-center justify-center rounded-full bg-plum">
          <Animated.View style={{ transform: [{ rotate: rotation }] }}><Feather name="plus" size={30} color="#171020" /></Animated.View>
        </Pressable>
      </View>
      {tab(2)}{tab(3)}
    </View>
    <Modal visible={menuOpen} transparent animationType="none" onRequestClose={() => closeMenu()}>
      <View className="flex-1">
        <Animated.View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: '#00000088', opacity: progress }} />
        <Pressable accessibilityLabel="Close quick actions" onPress={() => closeMenu()} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} />
        <View pointerEvents="box-none" style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: insets.bottom + 230 }}>
          {actions.map((action, index) => {
            const angle = [165, 130, 90, 50, 15][index] * Math.PI / 180;
            const start = 0.06 + index * 0.09, end = 0.6 + index * 0.08;
            const fade = progress.interpolate({ inputRange: [0, start, end, 1], outputRange: [0, 0, 1, 1], extrapolate: 'clamp' });
            const rise = progress.interpolate({ inputRange: [0, start, end, 1], outputRange: [22, 22, 0, 0], extrapolate: 'clamp' });
            return <Animated.View key={action.type} style={{ position: 'absolute', width: 82, alignItems: 'center', left: width / 2 + Math.cos(angle) * radius - 41, bottom: insets.bottom + 54 + Math.sin(angle) * radius - 46, opacity: fade, transform: [{ translateY: rise }] }}>
              <Pressable accessibilityRole="button" accessibilityLabel={action.label} onPress={() => closeMenu(() => quickAction(action.type))} style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: '#191919', borderColor: '#383838', borderWidth: 1, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={action.icon} size={25} color={accentColor} />
              </Pressable>
              <Text numberOfLines={1} style={{ color: '#ffffff', fontSize: 10, marginTop: 4 }}>{action.label}</Text>
            </Animated.View>;
          })}
          <Pressable accessibilityRole="button" accessibilityLabel="Close quick actions" onPress={() => closeMenu()} style={{ position: 'absolute', bottom: insets.bottom + 25, alignSelf: 'center', width: 58, height: 58, borderRadius: 29, backgroundColor: accentColor, alignItems: 'center', justifyContent: 'center' }}>
            <Animated.View style={{ transform: [{ rotate: rotation }] }}><Feather name="plus" size={30} color="#171020" /></Animated.View>
          </Pressable>
        </View>
      </View>
    </Modal>
  </View>;
}
