import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { BrandMark, StudioMark } from './BrandMark';

const startupStarted = Date.now();

export function StartupScreen({ dark }: { dark: boolean }) {
  const [showLoading, setShowLoading] = useState(Date.now() - startupStarted >= 2000);
  useEffect(() => {
    const timer = setTimeout(() => setShowLoading(true), Math.max(0, 2000 - (Date.now() - startupStarted)));
    return () => clearTimeout(timer);
  }, []);
  return <View className="flex-1 items-center justify-center" style={{ backgroundColor: dark ? '#000000' : '#f4f3f8' }}>
    <View className="items-center">
      <BrandMark size={132} />
      <Text style={{ color: dark ? '#ffffff' : '#171722' }} className="mt-3 text-3xl font-bold tracking-widest">AVALTO</Text>
      <Text style={{ color: dark ? '#a3a3a3' : '#666675' }} className="mb-1 mt-7 text-sm">Powered by</Text>
      <StudioMark dark={dark} width={120} />
      {showLoading && <ActivityIndicator accessibilityLabel="Loading resources" size="small" color="#8e60fe" style={{ marginTop: 24 }} />}
    </View>
    {showLoading && <Text accessibilityLiveRegion="polite" className="absolute bottom-12 text-sm" style={{ color: dark ? '#a3a3a3' : '#666675' }}>Loading resources...</Text>}
  </View>;
}
