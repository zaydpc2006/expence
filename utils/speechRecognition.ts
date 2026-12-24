import { requireOptionalNativeModule } from 'expo';

type SpeechPackage = typeof import('expo-speech-recognition');

// Older development builds can still open chat while voice input is unavailable.
export const speechRecognition: SpeechPackage | null = (() => {
  try {
    if (!requireOptionalNativeModule('ExpoSpeechRecognition')) return null;
    return require('expo-speech-recognition') as SpeechPackage;
  } catch {
    return null;
  }
})();
