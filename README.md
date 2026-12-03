# Yezidi Voice AI

A starter website for collecting aligned Yezidi-script text and voice recordings.

## Features
- Yezidi Unicode text entry and Noto Serif Yezidi font.
- Browser microphone recording.
- Pairs each audio sample with its exact transcript.
- Exports audio files and a metadata JSON file.
- No audio is uploaded to a server by this prototype.

## Important
This is not yet an AI text-to-speech model. Browser speech synthesis is only a diagnostic and is not verified for Yezidi pronunciation. To read unseen sentences in the speaker's voice, we must prepare a reviewed dataset, train or fine-tune a suitable multilingual TTS model, and deploy a separate inference service.

## GitHub Pages
Repository Settings → Pages → Deploy from a branch → choose main and /(root) → Save. Microphone recording requires HTTPS; GitHub Pages supports HTTPS.

## Recording advice
Use a quiet room, consistent microphone distance, natural pace, and one short sentence per sample. The transcript must exactly match the spoken text. Ask a fluent Yezidi speaker to review transcripts and pronunciation. Obtain consent before collecting anyone else's voice.