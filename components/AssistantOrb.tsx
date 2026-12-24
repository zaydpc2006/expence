import { useEffect, useRef } from 'react';
import { Animated, Pressable, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { useAppearance } from '../utils/appearance';

export function AssistantOrb({ onPress, bottom }: { onPress: () => void; bottom: number }) {
  const float = useRef(new Animated.Value(0)).current;
  const reducedMotion = useReducedMotion();
  const { accentColor } = useAppearance();
  useEffect(() => {
    if (reducedMotion) { float.setValue(0); return; }
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(float, { toValue: 1, duration: 1800, useNativeDriver: true }),
      Animated.timing(float, { toValue: 0, duration: 1800, useNativeDriver: true }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [float, reducedMotion]);

  return (
    <Animated.View style={{ position: 'absolute', right: 15, bottom, zIndex: 20, elevation: 12, transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }) }] }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Open AI assistant" onPress={onPress} style={({ pressed }) => ({ width: 52, height: 52, opacity: pressed ? 0.82 : 1, alignItems: 'center', justifyContent: 'center' })}>
        <View pointerEvents="none" style={{ position: 'absolute', width: 44, height: 44, borderRadius: 22, backgroundColor: accentColor, shadowColor: accentColor, shadowOpacity: 0.8, shadowRadius: 9, shadowOffset: { width: 0, height: 0 }, elevation: 6 }} />
        <Svg width={48} height={48} viewBox="0 0 48 48">
          <Defs>
            <RadialGradient id="orb" cx="30%" cy="23%" rx="80%" ry="80%" fx="30%" fy="23%">
              <Stop offset="0" stopColor="#ffffff" /><Stop offset="0.18" stopColor={accentColor} /><Stop offset="0.7" stopColor={accentColor} /><Stop offset="1" stopColor="#241638" />
            </RadialGradient>
          </Defs>
          <Circle cx={24} cy={24} r={22} fill="url(#orb)" stroke="#ffffff" strokeOpacity={0.5} />
          <Path d="M23 10c1.5 8 4 11 12 13-8 1.5-10.5 4-12 12-1.5-8-4-10.5-12-12 8-2 10.5-5 12-13Z M35 7l1.5 4.5L41 13l-4.5 1.5L35 19l-1.5-4.5L29 13l4.5-1.5Z" fill="#fff" />
        </Svg>
      </Pressable>
    </Animated.View>
  );
}
