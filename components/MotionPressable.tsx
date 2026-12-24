import { useRef } from 'react';
import { Animated, Pressable, type PressableProps } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

export function MotionPressable({ onPressIn, onPressOut, children, ...props }: PressableProps) {
  const scale = useRef(new Animated.Value(1)).current;
  const reducedMotion = useReducedMotion();
  const animate = (toValue: number) => {
    scale.stopAnimation();
    if (reducedMotion) {
      scale.setValue(1);
      return;
    }
    Animated.spring(scale, { toValue, useNativeDriver: true, speed: 35, bounciness: 2 }).start();
  };
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        {...props}
        onPressIn={(event) => { animate(0.97); onPressIn?.(event); }}
        onPressOut={(event) => { animate(1); onPressOut?.(event); }}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}
