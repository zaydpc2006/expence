# AZNOVO handoff for the next AI

## Current build status

The arm64 debug development APK built successfully on D: and was copied to `android/app/build/outputs/apk/debug/app-debug.apk` (about 145 MiB). No Android device was connected, so installation and runtime verification remain pending. Start Metro with `npx expo start --dev-client` after installing the APK.

The Android configuration now selects the generic and ARMv8 llama libraries to reduce build size. Wallet calculations are shared between the dashboard and wallet screen, and deleting or reclassifying a salary removes its allocation. Supabase remains deferred and AsyncStorage remains unencrypted.

Read this before changing anything. The user asked to finish the MVP request pasted in the Codex attachment, omit Supabase/backend work until they provide a schema, then specifically asked for a root Markdown handoff because the Android build was taking too long. Continue from the current workspace; do not restart the implementation.

## User constraints

- Keep the existing black and purple app design.
- The Supabase backend is intentionally deferred. No SQL, credentials, or schema were supplied.
- The user authorized installing required NPM/Expo dependencies.
- They want the next AI to complete the remaining work, and asked to be told plainly about blockers.

## Implemented in the working tree

- `utils/syncQueue.ts`: AsyncStorage-backed operation queue, IDs/idempotency key, base values for edits, retained conflict records, change events.
- `components/NetworkSyncStatus.tsx`: NetInfo reachability and local/pending/sync status, retry with backoff. Transport is only a generic placeholder when `EXPO_PUBLIC_SYNC_URL` exists; no real backend exists.
- `utils/ledger.ts` and `utils/finance.ts`: local changes enqueue operations; salary distribution and finance helpers stay local.
- `utils/assistantTools.ts`: restricted local finance tools with validation, confirmation for destructive operations, system wallet protections, and deterministic monthly insights.
- `utils/localAssistant.ts` and `app/pages/assistant.tsx`: on-device `llama.rn` assistant with Qwen2.5 0.5B Instruct Q4_K_M downloaded on demand (about 491 MB); model can be deleted, context released on blur. The small model is not guaranteed to understand every instruction; tool execution is constrained by code.
- `app/camera.tsx`: local bundled ML Kit OCR first, OCR.space fallback only when local OCR cannot read and internet is available. API key remains in `.env`, not source.
- `app/pages/_layout.tsx`: assistant route registered.
- Wallet, budget, recurring, and transaction views have delete confirmations and related guardrails.
- `plugins/withAndroidArchitectures.js`: limits Android native ABI build to `arm64-v8a` to skip unused emulator/32-bit architectures.
- `scripts/download-llama-android.mjs`: checksum-verifies and installs llama.rn Android JNI artifact from its release asset; invoked by the `postinstall` script.
- `metro.config.js`: resolves packages through the real `node_modules` root and adds it to Metro watch/search paths. This was needed because the large dependency tree was moved off the deep OneDrive path.
- `MVP_SETUP.md`: setup, local OCR/model, sync placeholder, storage limitation.
- `README.md`: brief project overview and links to this handoff/setup.

## Verification that passed

- `npx tsc --noEmit --preserveSymlinks` passed. Plain `npx tsc --noEmit` follows the external package junction and reports errors inside React Native Flow-typed `.js` files; preserve symlinks is required in this machine setup.
- `npx expo export --platform android --no-bytecode --output-dir $env:TEMP\aznovo-mvp-android-export-final` passed: 1,699 modules, Android JS bundle about 3.3 MB. Use the environment below because `node_modules` is a junction.
- `npx expo prebuild --platform android --no-install --clean` passed with the junction-aware Node environment.
- No Android APK completion or installation has been verified. No phone/emulator was attached, so camera OCR and assistant runtime have not been exercised on hardware.

## Current Windows build setup and status

- JDK 17: `C:\Users\pcgam\scoop\apps\temurin17-jdk\current`
- Android SDK: `C:\Users\pcgam\scoop\apps\android-clt\current` (platform 36, build-tools 36, NDK 27.1.12297006 installed). Android Studio is not installed or required.
- `node_modules` was moved to `C:\aznovo_node_modules` to avoid the deep OneDrive CMake path, with a project junction at `node_modules`; a nested `C:\aznovo_node_modules\node_modules` junction points back to the package root so sibling dependencies resolve.
- `V:` already maps to `C:\Users\pcgam\OneDrive\Documents\Expanssapp`; use `V:\my-expo-app` as the shorter project path. Do not try to create another `V:` mapping while it exists.
- Set these variables in PowerShell before Expo/Gradle:

```powershell
$env:NODE_PATH = 'C:\aznovo_node_modules'
$env:NODE_OPTIONS = '--preserve-symlinks --preserve-symlinks-main'
$env:JAVA_HOME = 'C:\Users\pcgam\scoop\apps\temurin17-jdk\current'
$env:Path = "$env:JAVA_HOME\bin;$env:Path"
$env:ANDROID_HOME = 'C:\Users\pcgam\scoop\apps\android-clt\current'
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
Set-Location V:\my-expo-app\android
.\gradlew.bat assembleDebug
```

- The first build from the full OneDrive path reached `:app:buildCMakeDebug` but Ninja failed creating React Native gesture-handler generated source paths. The build was restarted from `V:\my-expo-app\android` to shorten the project CMake path.
- At the user’s stop request, the second build was actively compiling. The last observed output showed `expo-modules-core` native build finishing and the build moving into `:app:configureCMakeDebug` / `:react-native-reanimated:buildCMakeDebug` / `:react-native-gesture-handler:configureCMakeDebug`. The user asked for a handoff then. Check whether the Gradle process is still alive; if not, resume with the command above. Do not claim the APK built until `BUILD SUCCESSFUL` and the APK file exists.
- Earlier failed prebuild experiments added temporary Expo Gradle project injection to `plugins/withAndroidArchitectures.js`; these were removed and the generated `android` folder was cleaned and recreated. The plugin file is now only the arm64 Gradle property. Do not re-add the experimental manual project injection unless fresh evidence requires it.

## Remaining work and limitations

1. Resume/finish the local arm64 Android build, then check that the debug APK exists under `android/app/build/outputs/apk/debug/`. Install it only if a device is connected; otherwise report the build artifact path and that runtime testing remains.
2. On-device test core flows: create/edit/delete transaction; salary auto-distribution and wallet balances; offline queue status and retry; camera ML Kit OCR/autofill; assistant model download, read/write tool execution, and destructive confirmations. Report any failing flow and fix it.
3. Supabase auth, database schema, migrations, remote sync endpoint, true conflict resolution UI, and server authorization are not implemented. Keep this deferred until the user supplies the backend/schema.
4. Financial data and pending operations still use unencrypted AsyncStorage. Secure local DB migration/encryption is unfinished; do not imply that offline storage is encrypted.
5. The sync queue is a local foundation and generic transport, not a working production sync backend. The UI should continue to say data is saved on this device until an endpoint exists.
6. Review npm audit findings before release. Prior install output reported 9 vulnerabilities (3 moderate, 6 high). No forced audit fix was run.
7. The local model and OCR have not yet been validated on a real Android device. Qwen 0.5B is small and useful as a constrained intent parser but will not be flawless.

## Expected next user-facing update

After resuming, give a concise status: whether the build produced an APK, its path, whether it was installed/tested on a device, what remains deferred to Supabase, and the unencrypted AsyncStorage limitation. Avoid claiming this is a fully production-ready financial app.
