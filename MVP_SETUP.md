# AZNOVO MVP setup

## Android development build

The app now uses native modules for on-device OCR and local language-model inference, so it must run in an Expo development build; Expo Go is not sufficient. The generated Android build targets `arm64-v8a` (physical Android phones), so it avoids spending time compiling unused 32-bit and emulator architectures.

On Windows, the lightweight local build setup is Temurin JDK 17 plus Android SDK platform 36, build tools 36, platform tools, NDK 27.1.12297006, and CMake 3.22.1. Android Studio and an emulator are not required. With an Android phone connected and USB debugging enabled, run:

```powershell
npx expo run:android
npx expo start --dev-client
```

The first Gradle build downloads and compiles native dependencies; later builds use the Gradle cache. You can build without a connected phone with `cd android; .\gradlew.bat assembleDebug`.

### Current development APK

The arm64 debug APK built successfully and is available at `android/app/build/outputs/apk/debug/app-debug.apk` (about 159 MiB). It is a development client. Install it on an arm64 Android phone, then start Metro from the project root with `npx expo start --dev-client`.

The build includes the generic, ARMv8 and ARM dot-product AI libraries. Compatible phones can use the dot-product library. The optional model download adds about 491 MB on the phone.

On this Windows machine, the APK was compiled from a copy on D: because native build intermediates exhausted C:. The APK was copied back to the path above. No Android device was connected during the build.

## Offline assistant

The assistant uses conversational replies for questions and local calculations for affordability. Explicit requests can change records. The microphone transcribes into the message field for review before sending. It requires an on-device speech recognizer and an installed language on the phone.

The assistant receives a description of available actions and a fresh local summary for each model request. Common balance, spending and budget questions and simple wallet or expense requests can run without the model. More open-ended requests use the downloaded model and may still need clarification.

The model warms when the chat opens and stays loaded for up to two minutes after leaving it. Common questions, simple actions, app help and supported follow-up questions use local handlers immediately. Model speed depends on the phone and has not been measured on-device.

Run the local intent tests with `node scripts/test-assistant-intents.cjs`. These tests cover the deterministic request handling, and model inference still needs testing on a phone.

- `llama.rn` runs llama.cpp locally on Android. Its verified JNI libraries are downloaded during `npm install` by `scripts/download-llama-android.mjs`.
- The assistant downloads Qwen2.5 0.5B Instruct, Q4_K_M (about 491 MB) to app-private storage only after the user chooses **Download model**. It can be removed from the assistant screen.
- The model interprets instructions only. Finance tools validate and execute all reads and writes locally; destructive actions require confirmation. Do not treat small-model answers as financial advice or assume the model understands every phrasing.

## Receipt OCR

- Android ML Kit text recognition is bundled in the development build and is the first, on-device OCR path. It does not depend on the assistant model or internet.
- OCR.space remains a cloud fallback. It requires `EXPO_PUBLIC_OCR_SPACE_API_KEY` in `.env`; never commit the key. A user photo is uploaded only if on-device OCR fails and internet is reachable.

## Connectivity and Supabase data layer

NetInfo reports actual internet reachability. Financial changes are saved locally and placed in a persistent operation queue. The SQL migration and database worker are documented in [backend/README.md](backend/README.md). Live sync still requires a hosted endpoint and identity integration. Until configured, changes remain on this device and queue entries stay pending.

## Current storage limitation

The existing finance records and pending queue still use AsyncStorage. They persist offline but are not encrypted at rest. Supabase authentication, remote sync, conflict resolution UI, and protected local database migration remain unfinished; avoid storing credentials or bank access tokens in the local store.
