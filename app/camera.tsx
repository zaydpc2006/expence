import { Feather, Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const purple = '#8e60fe';

export default function CameraPage() {
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraReady, setCameraReady] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const { type } = useLocalSearchParams<{ type?: string }>();

  const title = type === 'bill' ? 'Scan a bill' : type === 'income' ? 'Add income' : 'Scan receipt';

  async function takePicture() {
    if (!cameraReady || !cameraRef.current) return;
    const photo = await cameraRef.current.takePictureAsync({ quality: 0.85 });
    if (photo?.uri) setPhotoUri(photo.uri);
  }

  if (!permission?.granted) {
    return (
      <SafeAreaView edges={['top', 'bottom']} className="flex-1 items-center justify-center bg-ink px-8">
        <Ionicons name="camera-outline" size={44} color={purple} />
        <Text className="mt-5 text-center text-xl font-bold text-copy">Camera access needed</Text>
        <Text className="mt-2 text-center text-sm leading-5 text-copy/70">
          Allow camera access to take a photo for {title.toLowerCase()}.
        </Text>
        <Pressable
          onPress={requestPermission}
          className="mt-6 rounded-full bg-plum px-7 py-4"
        >
          <Text className="text-base font-semibold text-copy">Allow camera</Text>
        </Pressable>
        <Pressable onPress={() => router.back()} className="mt-5 p-3">
          <Text className="text-sm font-medium text-copy/70">Go back</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <View className="flex-1 bg-ink">
      {!photoUri ? (
        <CameraView
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          facing="back"
          mode="picture"
          onCameraReady={() => setCameraReady(true)}
        />
      ) : (
        <Image source={{ uri: photoUri }} resizeMode="cover" style={StyleSheet.absoluteFill} />
      )}

      <SafeAreaView edges={['top', 'bottom']} className="flex-1 justify-between bg-transparent">
        <View className="flex-row items-center px-5 pt-3">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
            className="h-12 w-12 items-center justify-center rounded-full bg-black/55"
          >
            <Feather name="arrow-left" size={24} color="white" />
          </Pressable>
          <Text className="ml-4 text-lg font-semibold text-copy">{title}</Text>
        </View>

        {photoUri ? (
          <View className="flex-row items-center justify-center gap-8 bg-black/65 px-6 py-6">
            <Pressable onPress={() => setPhotoUri(null)} className="rounded-full px-7 py-4">
              <Text className="text-base font-semibold text-copy">Retake</Text>
            </Pressable>
            <Pressable onPress={() => router.back()} className="rounded-full bg-plum px-8 py-4">
              <Text className="text-base font-semibold text-copy">Done</Text>
            </Pressable>
          </View>
        ) : (
          <View className="items-center bg-black/55 px-6 pb-6 pt-5">
            <Text className="mb-5 text-sm font-medium text-copy">Frame it, then tap to take a photo</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Take photo"
              disabled={!cameraReady}
              onPress={takePicture}
              className={`h-[82px] w-[82px] items-center justify-center rounded-full border-[5px] border-white ${cameraReady ? 'bg-plum' : 'bg-plum/50'}`}
            >
              <Ionicons name="camera" size={36} color="white" />
            </Pressable>
          </View>
        )}
      </SafeAreaView>
    </View>
  );
}
