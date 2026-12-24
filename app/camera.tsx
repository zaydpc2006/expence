import { useAppearance } from '../utils/appearance';
import { Feather, Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImageManipulator from 'expo-image-manipulator';
import NetInfo from '@react-native-community/netinfo';
import TextRecognition from '@react-native-ml-kit/text-recognition';
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { extractAmount, extractTitle, type ScanType } from '../utils/extractAmount';

const OCR_SPACE_API_KEY = process.env.EXPO_PUBLIC_OCR_SPACE_API_KEY;

type OcrSpaceResponse = {
  IsErroredOnProcessing?: boolean;
  ErrorMessage?: string | string[];
  ErrorDetails?: string;
  ParsedResults?: Array<{
    ParsedText?: string;
    ErrorMessage?: string;
    ErrorDetails?: string;
  }>;
};

async function recognizeImage(base64: string) {
  if (!OCR_SPACE_API_KEY) throw new Error('OCR is not configured. Add EXPO_PUBLIC_OCR_SPACE_API_KEY to .env and restart Expo.');
  const network = await NetInfo.fetch();
  if (network.isInternetReachable === false) throw new Error('You are offline. Receipt scanning needs internet; you can still add the transaction manually.');
  const body = new FormData();
  body.append('base64Image', `data:image/jpeg;base64,${base64}`);
  body.append('language', 'eng');
  body.append('OCREngine', '2');
  body.append('isOverlayRequired', 'false');

  const response = await fetch('https://api.ocr.space/parse/image', {
    method: 'POST',
    headers: { apikey: OCR_SPACE_API_KEY },
    body,
  });

  const result = (await response.json()) as OcrSpaceResponse;
  const parseError = result.ParsedResults?.find((page) => page.ErrorMessage || page.ErrorDetails);
  if (!response.ok || result.IsErroredOnProcessing) {
    const reason = Array.isArray(result.ErrorMessage) ? result.ErrorMessage.join(' ') : result.ErrorMessage;
    throw new Error(reason || result.ErrorDetails || 'OCR service could not read this image.');
  }
  if (parseError) {
    throw new Error(parseError.ErrorMessage || parseError.ErrorDetails || 'OCR service could not read this image.');
  }

  return result.ParsedResults?.map((page) => page.ParsedText ?? '').join('\n').trim() ?? '';
}

async function prepareScanImage(uri: string) {
  let prepared = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: 1600 } }],
    { compress: 0.65, format: ImageManipulator.SaveFormat.JPEG, base64: true },
  );

  if ((prepared.base64?.length ?? 0) * 0.75 > 850_000) {
    prepared = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: { width: 1200 } }],
      { compress: 0.45, format: ImageManipulator.SaveFormat.JPEG, base64: true },
    );
  }

  if (!prepared.base64 || prepared.base64.length * 0.75 > 950_000) {
    throw new Error('This photo is still too large for the free OCR service. Move closer and scan again.');
  }

  return prepared.base64;
}

export default function CameraPage() {
  const { accentColor } = useAppearance();
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraReady, setCameraReady] = useState(false);
  const [processing, setProcessing] = useState(false);
  const { type } = useLocalSearchParams<{ type?: string }>();

  const scanType: ScanType = type === 'bill' || type === 'income' ? type : 'receipt';
  const title = scanType === 'bill' ? 'Scan a bill' : scanType === 'income' ? 'Add income' : 'Scan receipt';

  async function takePicture() {
    if (!cameraReady || !cameraRef.current || processing) return;
    setProcessing(true);

    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.85 });
      if (!photo?.uri) throw new Error('Camera did not return an image.');

      let recognizedText = '';
      try {
        const result = await TextRecognition.recognize(photo.uri);
        recognizedText = result.text.trim();
      } catch (localError) {
        const network = await NetInfo.fetch();
        if (network.isInternetReachable === false) throw new Error('On-device OCR could not read this photo, and you are offline. Try brighter light or enter the amount manually.');
        const base64 = await prepareScanImage(photo.uri);
        recognizedText = await recognizeImage(base64);
        if (!recognizedText && localError instanceof Error) throw new Error(`On-device and online OCR could not read this image. ${localError.message}`);
      }
      if (!recognizedText) throw new Error('Could not read text in this photo. Try a closer, well-lit scan or enter the amount manually.');
      const amount = extractAmount(recognizedText, scanType);
      const title = extractTitle(recognizedText);
      router.replace({
        pathname: '/amount',
        params: {
          type: scanType,
          title: title ?? '',
          amount: amount ?? '',
          noText: recognizedText ? '0' : '1',
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'OCR could not process this photo.';
      router.replace({
        pathname: '/amount',
        params: { type: scanType, amount: '', ocrError: 'read', ocrMessage: message.slice(0, 180) },
      });
    } finally {
      setProcessing(false);
    }
  }

  if (!permission?.granted) {
    return (
      <SafeAreaView edges={['top', 'bottom']} className="flex-1 items-center justify-center bg-ink px-8">
        <Ionicons name="camera-outline" size={44} color={accentColor} />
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
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing="back"
        mode="picture"
        onCameraReady={() => setCameraReady(true)}
      />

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

        <View className="items-center bg-black/55 px-6 pb-6 pt-5">
          <Text className="mb-5 text-sm font-medium text-copy">
            {processing ? 'Reading the amount on your document…' : 'Frame it, then tap to scan'}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Take photo and read amount"
            disabled={!cameraReady || processing}
            onPress={takePicture}
            className={`h-[82px] w-[82px] items-center justify-center rounded-full border-[5px] border-white ${cameraReady && !processing ? 'bg-plum' : 'bg-plum/50'}`}
          >
            {processing ? <ActivityIndicator color="white" /> : <Ionicons name="camera" size={36} color="white" />}
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}
