import { router, Tabs, usePathname } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomNavBar } from '../../components/BottomNavBar';
import { AssistantOrb } from '../../components/AssistantOrb';
import { useAppearance } from '../../utils/appearance';

const tabScreenOptions = {
  headerShown: false,
  animationEnabled: false,
  lazy: false,
  detachInactiveScreens: false,
  freezeOnBlur: false,
};

export default function PagesLayout() {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { dark } = useAppearance();
  return (
    <View style={{ flex: 1 }}>
    <Tabs
      screenOptions={{ ...tabScreenOptions, sceneStyle: { backgroundColor: dark ? '#000000' : '#f4f3f8' } }}
      tabBar={(props) => ['profile', 'appearance', 'export', 'ai-settings'].includes(props.state.routes[props.state.index].name) ? null : <BottomNavBar {...props} />}
    >
      <Tabs.Screen name="home" />
      <Tabs.Screen name="transactions" />
      <Tabs.Screen name="wallets" options={{ href: null }} />
      <Tabs.Screen name="budgets" options={{ href: null }} />
      <Tabs.Screen name="recurring" options={{ href: null }} />
      <Tabs.Screen name="salary" options={{ href: null }} />
      <Tabs.Screen name="profile" options={{ href: null }} />
      <Tabs.Screen name="assistant" options={{ href: null }} />
      <Tabs.Screen name="appearance" options={{ href: null }} />
      <Tabs.Screen name="export" options={{ href: null }} />
      <Tabs.Screen name="ai-settings" options={{ href: null }} />
    </Tabs>
    {!['/pages/assistant', '/pages/profile', '/pages/appearance', '/pages/export', '/pages/ai-settings'].includes(pathname) && <AssistantOrb bottom={insets.bottom + 100} onPress={() => router.navigate('/pages/assistant')} />}
    </View>
  );
}
