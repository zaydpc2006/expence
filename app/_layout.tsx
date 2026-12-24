import '../global.css';
import { Stack } from 'expo-router';
import { StatusBar } from 'react-native';
import { SyncCoordinator } from '../components/NetworkSyncStatus';
import { AppearanceProvider, useAppearance } from '../utils/appearance';

const rootScreenOptions = {
  headerShown: false,
  animation: 'none' as const,
};

export default function RootLayout() {
  return <AppearanceProvider><RootContent /></AppearanceProvider>;
}

function RootContent() {
  const { dark } = useAppearance();
  return (
    <>
      <Stack screenOptions={rootScreenOptions} />
      <SyncCoordinator />
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} backgroundColor="transparent" translucent />
    </>
  );
}
