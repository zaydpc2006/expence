import { Feather, Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { Pressable, Text, View } from 'react-native';
import { useState } from 'react';

function NavItem({
  label,
  active,
  children,
  onPress,
}: {
  label: string;
  active?: boolean;
  children: React.ReactNode;
  onPress?: () => void;
}) {
  const content = (
    <View className="items-center justify-center">
      {children}
      <Text className={`mt-1 text-[11px] ${active ? 'font-bold' : 'font-medium'} text-copy`}>
        {label}
      </Text>
      {active && <View className="mt-1 h-1 w-7 rounded-full bg-plum" />}
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        onPress={onPress}
        className="flex-1 items-center justify-center"
      >
        {content}
      </Pressable>
    );
  }

  return <View className="flex-1 items-center justify-center">{content}</View>;
}

export function BottomNavBar({ state, navigation, insets }: BottomTabBarProps) {
  const activeTab = state.routes[state.index].name;
  const [menuOpen, setMenuOpen] = useState(false);
  const quickActions = [
    { type: 'expense', label: 'Add expense', icon: 'remove-circle-outline' },
    { type: 'income', label: 'Add income manually', icon: 'add-circle-outline' },
    { type: 'receipt', label: 'Scan receipt', icon: 'receipt-outline' },
    { type: 'bill', label: 'Scan a bill', icon: 'document-text-outline' },
    { type: 'income', label: 'Add income', icon: 'cash-outline' },
  ] as const;

  return (
    <View className="relative w-full bg-ink" style={{ paddingBottom: insets.bottom }}>
      {menuOpen && (
        <View className="absolute bottom-[100px] left-0 right-0 z-50 items-center gap-3">
          {quickActions.map((action) => (
            <Pressable
              key={action.label}
              accessibilityRole="button"
              onPress={() => {
                setMenuOpen(false);
                if (action.type === 'expense' || action.type === 'income') {
                  router.push({ pathname: '/amount', params: { type: action.type } });
                } else {
                  router.push({ pathname: '/camera', params: { type: action.type } });
                }
              }}
              className="flex-row items-center gap-3 rounded-full border border-plum/50 bg-surface px-5 py-3 shadow-xl"
            >
              <Ionicons name={action.icon} size={22} color="#8e60fe" />
              <Text className="text-sm font-semibold text-copy">{action.label}</Text>
            </Pressable>
          ))}
        </View>
      )}
      <View className="h-[92px] w-full flex-row items-center bg-ink">
        <NavItem
          label="Overview"
          active={activeTab === 'home'}
          onPress={() => navigation.navigate('home')}
        >
          <Ionicons name={activeTab === 'home' ? 'home' : 'home-outline'} size={22} color="white" />
        </NavItem>

        <NavItem
          label="Explore"
          active={activeTab === 'transactions'}
          onPress={() => navigation.navigate('transactions')}
        >
          <Feather name="search" size={22} color="white" />
        </NavItem>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={menuOpen ? 'Close quick actions' : 'Add'}
          accessibilityState={{ expanded: menuOpen }}
          onPress={() => setMenuOpen((isOpen) => !isOpen)}
          className="-mt-4 flex-1 items-center justify-center"
        >
          <View className="h-[58px] w-[58px] items-center justify-center rounded-full bg-plum">
            <Feather name={menuOpen ? 'x' : 'plus'} size={30} color="white" />
          </View>
        </Pressable>

        <NavItem label="Wallets" onPress={() => router.push('/pages/wallets')}>
          <Ionicons name="wallet-outline" size={22} color="white" />
        </NavItem>

        <NavItem label="Budgets" onPress={() => router.push('/pages/budgets')}>
          <Ionicons name="pie-chart-outline" size={22} color="white" />
        </NavItem>
      </View>
    </View>
  );
}
