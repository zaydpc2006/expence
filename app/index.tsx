import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, Text, View } from 'react-native';

export default function OpeningScreen() {
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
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
  }, [opacity]);

  return (
    <View className="flex-1 items-center justify-center bg-ink">
      <Animated.View style={{ opacity }}>
        <Text className="text-base font-semibold tracking-wide text-copy">Powered by Asnovo</Text>
      </Animated.View>
    </View>
  );
}
