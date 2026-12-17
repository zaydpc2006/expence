import { Image, View } from 'react-native';

const avatarUri =
  'https://images.unsplash.com/photo-1758600434261-91651d3cdbc4?auto=format&fit=crop&crop=faces&w=256&h=256&q=85';

export function ProfileAvatar() {
  return (
    <View className="mr-3 h-[54px] w-[54px] overflow-hidden rounded-full border-2 border-white/40 bg-lavender">
      <Image
        source={{ uri: avatarUri }}
        accessibilityLabel="Esther profile photo"
        className="h-full w-full"
        resizeMode="cover"
      />
    </View>
  );
}
