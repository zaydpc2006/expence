import '../global.css';
import { Stack } from 'expo-router';
import { StatusBar } from 'react-native';

const rootScreenOptions = {
  headerShown: false,
  contentStyle: { backgroundColor: '#000000' },
  animation: 'none' as const,
};

export default function RootLayout() {
  return (
    <>
      <Stack screenOptions={rootScreenOptions} />
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
    </>
  );
}
