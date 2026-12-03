# Yezidi Voice AI

𐺩𐺏𐺨𐺋𐺨

A browser prototype for entering Yezidi-script text, mapping it to Kurmanji Latin text, and generating Kurmanji speech.

## Current features

- Yezidi Unicode text entry with the Noto Serif Yezidi font.
- Yezidi-to-Kurmanji transliteration using the mapping supplied for this project.
- Real Kurmanji text-to-speech through the KurdishTTS API, using a server-side proxy.
- Browser microphone recording, local IndexedDB storage, per-sample playback, and ZIP export.
- Alphabet audio archive with a manifest mapping the 40 letters to recorded clips.

## Deploying speech generation

GitHub Pages is static hosting and cannot safely store a private TTS API key. The `api/tts.js` serverless function is intended to run on Vercel; the frontend calls the same-origin `/api/tts` endpoint.

1. Import this GitHub repository into a Vercel project and deploy it.
2. Create a free account at KurdishTTS and generate a **TTS API key** in Settings → API.
3. In Vercel → Project → Settings → Environment Variables, add:
   - `KURDISH_TTS_API_KEY`: your private KurdishTTS TTS key.
   - `APP_ORIGIN`: the exact deployed site origin, for example `https://your-project.vercel.app` (no trailing slash).
   - Optional `KURDISH_TTS_SPEAKER_ID`: a Kurmanji speaker available to your API plan. The default is `kurmanji_6` (v3 catalog).
4. Redeploy after adding the variables.

Never put the API key in `app.js`, `index.html`, or any public GitHub file. The free provider tier has usage limits (including a 500-character maximum per request); the provider may require a plan upgrade if its quota or voice entitlement is exceeded.

The GitHub Pages URL does not run the serverless function. Use the Vercel deployment URL for the working TTS button. The GitHub Pages site can remain available as a static preview.

## Privacy and consent

Voice recordings are stored in the user's browser until exported. The speech text sent to KurdishTTS is processed by that external provider to generate audio. Do not send sensitive text. Review the provider's privacy terms before production use. Obtain informed, explicit permission before recording or using anyone else's voice.

## Dataset workflow

1. Enter one utterance in Yezidi script.
2. Record it in a quiet room, at a consistent microphone distance and natural pace.
3. Listen and verify the transcript.
4. Save the pair, then export a ZIP backup.
5. Have a fluent speaker review spelling, dialect consistency, and alignment before using data for model training.

This project does not train a custom Yezidi voice model. It uses a third-party Kurmanji voice to read the mapped Latin text.
