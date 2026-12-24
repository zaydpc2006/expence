# AZNOVO

AZNOVO is an Expo Router expense tracker focused on offline-first personal finance, receipt capture, and a local assistant.

## Current setup

- Expo SDK 56 / React Native 0.85.
- Android development build required for camera OCR and the local model; Expo Go is insufficient.
- The assistant uses llama.cpp through `llama.rn`; the Qwen2.5 0.5B Q4 model is downloaded on demand (about 491 MB).
- Receipt scanning runs bundled ML Kit OCR first. OCR.space is an optional cloud fallback configured by `.env`.
- Transactions and queue data currently persist in AsyncStorage. They are not encrypted at rest.
- A Supabase migration and database worker are available in [backend/README.md](backend/README.md). Hosted identity and live mobile sync still require integration.

## Setup and handoff

See [MVP_SETUP.md](./MVP_SETUP.md) for development setup and limitations. See [NEXT_AI_HANDOFF.md](./NEXT_AI_HANDOFF.md) for the exact current implementation state, verification results, local Windows build workaround, and remaining tasks.
