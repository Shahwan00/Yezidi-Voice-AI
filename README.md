# Yezidi Voice AI

𐺩𐺏𐺨𐺋𐺨

A browser prototype for collecting carefully aligned Yezidi-script transcripts and consented voice recordings.

## Current prototype

- Yezidi Unicode text entry with the Noto Serif Yezidi font.
- Browser microphone recording over HTTPS or localhost.
- Local sample storage in IndexedDB, so samples persist across page reloads on the same browser and device.
- Per-sample playback and ZIP export containing audio files and `metadata.json`.
- Hosted alphabet audio archive with a manifest mapping each of the 40 letters to its recorded clip.
- No Kurmanji transliteration or Kurmanji/Turkish speech fallback is loaded by the main interface.
- The 40 supplied alphabet pronunciations are loaded from `yezidi-alphabet-40-audio-clips.zip` and played directly; typed letters can be spoken by joining their recorded clips.
- A locally saved full-word or full-sentence recording takes priority when its transcript matches exactly.
- This is playback of supplied recordings, not a generative text-to-speech model; words without a matching recording are assembled from letter clips.

## Privacy and consent

Recordings are stored in the user's browser until exported. They are not uploaded to GitHub or any server by this static site. Do not commit personal voice recordings to a public repository. Obtain informed, explicit permission before recording or using anyone else's voice.

## GitHub Pages

In repository Settings → Pages, select deployment from branch, choose `main` and `/(root)`, then save. Microphone access requires HTTPS; GitHub Pages provides HTTPS.

## Dataset workflow

1. Enter one spoken utterance in Yezidi script.
2. Record that utterance in a quiet room, at a consistent microphone distance and natural pace.
3. Listen to the recording and verify that the transcript exactly matches what was spoken.
4. Save the pair, then export a ZIP backup.
5. Have a fluent speaker review spelling, dialect consistency, and alignment before using the data for model training.

A short recording set is not enough to promise a reliable voice model. A later text-to-speech system will require a larger reviewed dataset, selection and fine-tuning of a suitable multilingual TTS architecture, GPU training/inference infrastructure, and a separate backend or inference endpoint. This static GitHub Pages project does not train or host that model.
