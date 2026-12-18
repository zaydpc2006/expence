import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Text, View } from 'react-native';
import { Image } from 'expo-image';

export default function OpeningScreen() {
  const opacity = useRef(new Animated.Value(0)).current;
  const [logoReady, setLogoReady] = useState(false);

  useEffect(() => {
    if (!logoReady) return;
    const opening = Animated.sequence([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 350,
        useNativeDriver: true,
      }),
      Animated.delay(750),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 350,
        useNativeDriver: true,
      }),
    ]);

    opening.start(({ finished }) => {
      if (finished) router.replace('/pages/home');
    });

    return () => opening.stop();
  }, [opacity, logoReady]);

  return (
    <View className="flex-1 items-center justify-center bg-ink">
      <Animated.View style={{ opacity }}>
        <View className="items-center">
          <Text className="mb-5 text-2xl font-light tracking-wider text-copy">Powered by</Text>
          <Image
            accessibilityLabel="Aznovo"
            source={require('../assets/AZNOVO.png')}
            contentFit="contain"
            style={{ width: 340, height: 110 }}
            onLoad={() => setLogoReady(true)}
          />
        </View>
      </Animated.View>
    </View>
  );
}
