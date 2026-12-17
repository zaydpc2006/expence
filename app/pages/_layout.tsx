import { Tabs } from 'expo-router';
import { BottomNavBar } from '../components/BottomNavBar';

const tabScreenOptions = {
  headerShown: false,
  animationEnabled: false,
  lazy: false,
  detachInactiveScreens: false,
  freezeOnBlur: false,
  sceneStyle: { backgroundColor: '#000000' },
};

export default function PagesLayout() {
  return (
    <Tabs
      screenOptions={tabScreenOptions}
      tabBar={(props) => <BottomNavBar {...props} />}
    >
      <Tabs.Screen name="home" />
      <Tabs.Screen name="transactions" />
    </Tabs>
  );
}
