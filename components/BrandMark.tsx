import { Image } from 'expo-image';
import { View } from 'react-native';

export function BrandMark({ size = 48 }: { size?: number }) {
  return <Image accessibilityLabel="AVALTO" source={require('../assets/NOBG-LOGO.png')} contentFit="contain" style={{ width: size, height: size }} />;
}

export function StudioMark({ dark, width = 130 }: { dark: boolean; width?: number }) {
  return <View><Image accessibilityLabel="AZNOVO" source={require('../assets/AZNOVO.png')} contentFit="contain" tintColor={dark ? '#ffffff' : '#171722'} style={{ width, height: width * 386 / 1311 }} /></View>;
}
