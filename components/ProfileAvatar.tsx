import { Image, View } from 'react-native';

const avatarUri =
  'https://images.unsplash.com/photo-1758600434261-91651d3cdbc4?auto=format&fit=crop&crop=faces&w=256&h=256&q=85';

export function ProfileAvatar({ size = 54, spaced = true }: { size?: number; spaced?: boolean }) {
  return (
    <View style={{ width: size, height: size }} className={`${spaced ? 'mr-3' : ''} overflow-hidden rounded-full border-2 border-white/40 bg-lavender`}>
      <Image
        source={{ uri: avatarUri }}
        accessibilityLabel="Esther profile photo"
        className="h-full w-full"
        resizeMode="cover"
      />
    </View>
  );
}
