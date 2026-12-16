# Voisax — AI Human-Voice Studio

Voisax is an Arabic-first, RTL-native Progressive Web App (PWA) for expressive AI speech generation, **Batch Processing Queue** stitching, and **Duo Voice** two-speaker dialogue synthesis.

## Key Capabilities
- **46 Curated Voice Personas** (`src/data/voices.json`): Balanced female and male personas mapped to Gemini prebuilt voices + custom acting style directives.
- **Studio & Batch Queue**: Single-track TTS with Arabic Tashkeel (diacritics) helper, pitch/speed/intensity/pause controls, plus a multi-script **Batch Queue** that stitches different voices into one continuous WAV/MP3 track.
- **Duo Voice**: Paste a dialogue or describe a scene; Gemini structures speaker turns with emotion tags, lets you edit chat bubbles, mix optional synthetic ambience, and generate a multi-speaker audio track with timeline highlighting.
- **16 Languages & Full RTL**: Arabic default (`dir="rtl"`), full English, and 14 additional languages scaffolded via `src/locales/`.
- **Offline Audio Cache & Firebase Sync**: Google Sign-In via Firebase Auth, Firestore persistence (`users`, `generations`, `drafts`), and IndexedDB offline audio playback.

## Environment Variables
Set the following in your environment or `.env` (never commit secrets):
- `GEMINI_API_KEY` — Server-side Gemini API key used by `server.ts`.
- `APP_URL` — Hosting URL.

> **Production Security Note**: All Gemini API calls run exclusively on the Express backend (`server.ts` `/api/ai/*` routes), wrapped behind `src/services/ai.ts`. In production deployments (Cloud Run / Cloud Functions), always keep `GEMINI_API_KEY` server-side behind authenticated or rate-limited API endpoints rather than exposing it in browser bundles.

## Firebase Setup & Google Sign-In
1. Provisioned project configuration lives in `firebase-applet-config.json`.
2. In the **Firebase Console -> Authentication -> Sign-in method**, ensure **Google** provider is enabled and your deployment domain is added to **Authorized domains**.
3. Deploy security rules from `firestore.rules`:
   ```bash
   npx eslint firestore.rules
   firebase deploy --only firestore:rules
   ```

## Local Development & Deployment
```bash
npm install
npm run dev      # Starts Express + Vite middleware on port 3000
npm run build    # Builds production bundle in dist/
npm start        # Serves production server on port 3000
```
