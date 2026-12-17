import { Feather, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { ProfileAvatar } from '../components/ProfileAvatar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Animated, PanResponder, ScrollView, Text, View, Pressable } from 'react-native';
import { useRef, useState } from 'react';

const purple = '#8e60fe';

function Bell() {
  return (
    <Pressable className="h-11 w-11 items-center justify-center rounded-full bg-paper/15">
      <Ionicons name="notifications" size={25} color="white" />
      <View className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#ff6e9e]" />
    </Pressable>
  );
}

function SwipeToStart() {
  const [trackWidth, setTrackWidth] = useState(0);
  const [completed, setCompleted] = useState(false);
  const trackWidthRef = useRef(0);
  const dragX = useRef(new Animated.Value(0)).current;
  const maxSlide = () => Math.max(trackWidthRef.current - 56, 0);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) > 3,
      onPanResponderMove: (_, gesture) => {
        dragX.setValue(Math.max(0, Math.min(maxSlide(), gesture.dx)));
      },
      onPanResponderRelease: (_, gesture) => {
        if (gesture.dx >= maxSlide() * 0.65) {
          setCompleted(true);
          Animated.spring(dragX, { toValue: maxSlide(), useNativeDriver: true, bounciness: 3 }).start();
        } else {
          Animated.spring(dragX, { toValue: 0, useNativeDriver: true, bounciness: 5 }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(dragX, { toValue: 0, useNativeDriver: true }).start();
      },
    }),
  ).current;

  return (
    <View
      className="h-16 flex-row items-center overflow-hidden rounded-full bg-paper px-1.5"
      onLayout={(event) => {
        const width = event.nativeEvent.layout.width;
        trackWidthRef.current = width;
        setTrackWidth(width);
      }}
    >
      <Text className="absolute inset-x-0 text-center text-base font-semibold text-ink">
        {completed ? 'You’re all set!' : 'Get Set Up'}
      </Text>
      <Animated.View
        {...panResponder.panHandlers}
        className="z-10 h-12 w-12 items-center justify-center rounded-full bg-ink"
        style={{ transform: [{ translateX: dragX }] }}
      >
        <Feather name="chevron-right" size={30} color="white" />
      </Animated.View>
      {!completed && trackWidth > 0 && (
        <MaterialCommunityIcons
          name="chevron-double-right"
          size={28}
          color="#616161"
          style={{ position: 'absolute', right: 10 }}
        />
      )}
    </View>
  );
}

export default function HomePage() {
  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-plum">
      <ScrollView className="flex-1 bg-ink" contentContainerClassName="pb-4">
        <View className="rounded-b-[30px] bg-plum px-5 pb-6 pt-3">
          <View className="mb-6 flex-row items-center justify-between">
            <View className="flex-row items-center">
              <ProfileAvatar />
              <View>
          <Text className="text-base text-copy/80">Hello 👋</Text>
                <Text className="text-xl font-bold text-copy">Esther</Text>
              </View>
            </View>
            <Bell />
          </View>

          <Text className="text-base text-copy/80">Your EcoFin Value</Text>
          <View className="mb-5 mt-1 flex-row items-center">
            <Text className="mr-3 text-[46px] font-bold leading-[54px] tracking-tight text-copy">$142.83</Text>
            <View className="rounded-full bg-paper/15 px-3 py-2">
              <Text className="text-sm text-copy/90">⌃ $23.91 past week</Text>
            </View>
          </View>

          <View className="rounded-[34px] bg-plum-deep p-5">
            <View className="mb-4 flex-row items-start justify-between">
              <Text className="max-w-[245px] text-sm leading-6 text-copy">
                Get Set Up (2 of 5 complete) is a crucial phase in the onboarding process
              </Text>
              <View className="h-6 w-6 items-center justify-center rounded-full bg-paper">
                <Feather name="x" size={17} color="#8057e4" />
              </View>
            </View>
            <SwipeToStart />
          </View>
        </View>

        <View className="mt-2 flex-row gap-2 px-2">
          <View className="h-[154px] flex-1 justify-between rounded-[24px] bg-paper p-4">
            <View className="flex-row items-center gap-2">
              <Ionicons name="flame" size={26} color="#000000" />
              <Text className="text-lg font-bold text-ink">Brain</Text>
            </View>
            <View>
              <Text className="text-[30px] font-bold leading-10 text-ink">$142.83</Text>
              <Text className="mt-1 text-sm text-muted">Since All Time</Text>
            </View>
          </View>
          <View className="h-[154px] flex-1 rounded-[24px] bg-surface p-4">
            <Text className="text-base font-semibold text-copy">Weekly Activity</Text>
            <Text className="mt-1 text-xs text-copy/50">+$15.43 Daily Cash</Text>
            <View className="mt-auto h-14 flex-row items-end justify-between px-1">
              {['h-[22px]', 'h-[30px]', 'h-[39px]', 'h-[48px]', 'h-[34px]', 'h-[43px]', 'h-[36px]'].map((height, index) => (
                <View key={index} className={`w-[11px] rounded-full ${index === 3 ? 'bg-plum' : 'bg-paper'} ${height}`} />
              ))}
            </View>
          </View>
        </View>

        <View className="mx-2 mt-2 flex-row items-center rounded-[12px] bg-surface px-4 py-4">
          <View className="mr-3 h-10 w-10 items-center justify-center rounded-full bg-surface-raised">
            <MaterialCommunityIcons name="star-four-points" size={24} color={purple} />
          </View>
          <View className="flex-1">
            <Text className="text-lg font-semibold text-copy">Automatic</Text>
            <Text className="mt-1 text-sm text-copy/50">First Active saving rule</Text>
          </View>
          <View className="items-end">
            <Text className="text-lg font-bold text-copy">$150.87</Text>
            <Text className="mt-1 text-sm text-copy/50">Since All Time</Text>
          </View>
        </View>

        <Pressable className="mx-2 mt-2 flex-row items-center rounded-[12px] bg-surface px-4 py-4">
          <View className="mr-3 h-10 w-10 items-center justify-center rounded-full bg-surface-raised">
            <MaterialCommunityIcons name="medal-outline" size={25} color={purple} />
          </View>
          <View className="flex-1">
            <Text className="text-lg font-semibold text-copy">1P Challenge</Text>
            <Text className="mt-1 text-sm text-copy/50">Set aside $667 in a year</Text>
          </View>
          <Feather name="chevron-right" size={22} color="white" />
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
