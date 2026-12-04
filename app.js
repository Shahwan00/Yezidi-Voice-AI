const YEZIDI_ALPHABET = [
  "𐺀", "𐺁", "𐺃", "𐺂", "𐺄", "𐺕", "𐺉", "𐺊", "𐺆", "𐺇",
  "𐺈", "𐺍", "𐺎", "𐺏", "𐺑", "𐺒", "𐺋", "𐺐", "𐺝", "𐺟",
  "𐺞", "𐺦", "𐺩", "𐺠", "𐺰", "𐺡", "𐺢", "𐺥", "𐺣", "𐺣𐺣",
  "𐺤", "𐺱", "𐺨", "𐺌", "𐺜", "𐺙", "𐺛", "𐺧", "𐺗", "𐺘"
];
const alphabetGrid = document.querySelector("#alphabetGrid");
if (alphabetGrid) {
  YEZIDI_ALPHABET.forEach((letter, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "letter-card";
    button.setAttribute("aria-label", letter);
    const number = document.createElement("span");
    number.className = "letter-number";
    number.textContent = String(index + 1).padStart(2, "0");
    const glyph = document.createElement("span");
    glyph.className = "letter-glyph";
    glyph.textContent = letter;
    button.append(number, glyph);
    button.addEventListener("click", () => {
      const field = document.querySelector("#text");
      if (!field) return;
      const start = field.selectionStart ?? field.value.length;
      const end = field.selectionEnd ?? field.value.length;
      field.setRangeText(letter, start, end, "end");
      field.dispatchEvent(new Event("input", { bubbles: true }));
      field.focus();

    });
    alphabetGrid.append(button);
  });
}

const $ = (selector) => document.querySelector(selector);
const textInput = $("#text");
const state = $("#state");
const preview = $("#audio");
const samplesEl = $("#samples");

let recorder = null;
let stream = null;
let chunks = [];
let currentBlob = null;
let currentUrl = null;
let samples = [];
let recordingStartedAt = 0;
let remoteLetterClips = new Map();
let selectedLetterUrl = null;
let generatedSpeechUrl = null;
const generatedSpeechAudio = new Audio();

const DB_NAME = "yezidi-voice-ai";
const STORE = "samples";
let dbPromise;

function setState(message) {
  state.textContent = message;
}
function updateButtons() {
  $("#save").disabled = !currentBlob || !textInput.value.trim();
  $("#export").disabled = samples.length === 0;
  $("#clear").disabled = samples.length === 0;
}
function openDatabase() {
  if (!("indexedDB" in window)) return Promise.reject(new Error("IndexedDB unavailable"));
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE)) {
        const store = database.createObjectStore(STORE, { keyPath: "id", autoIncrement: true });
        store.createIndex("createdAt", "createdAt");
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Database open failed"));
  });
  return dbPromise;
}
async function loadSamples() {
  try {
    const database = await openDatabase();
    const rows = await new Promise((resolve, reject) => {
      const request = database.transaction(STORE, "readonly").objectStore(STORE).getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
    samples = rows.sort((a, b) => a.createdAt - b.createdAt);
    renderSamples();
    updateButtons();
  } catch (error) {
    setState("𐺢𐺦𐺩𐺢𐺣𐺣𐺞");
  }
}
function renderSamples() {
  samplesEl.replaceChildren();
  samples.forEach((sample, index) => {
    const row = document.createElement("div");
    row.className = "sample";
    const transcript = document.createElement("div");
    transcript.className = "sample-text";
    transcript.dir = "auto";
    transcript.textContent = String(index + 1) + ". " + sample.text;
    const player = document.createElement("audio");
    player.controls = true;
    player.preload = "none";
    const url = URL.createObjectURL(sample.blob);
    player.src = url;
    player.addEventListener("emptied", () => URL.revokeObjectURL(url), { once: true });
    row.append(transcript, player);
    samplesEl.append(row);
  });
}
textInput.addEventListener("input", () => {
  $("#count").textContent = String([...textInput.value].length);
  updateButtons();
});

async function loadRemoteAlphabet() {
  try {
    if (!window.JSZip) throw new Error("ZIP library unavailable");
    const response = await fetch("./yezidi-alphabet-40-audio-clips.zip");
    if (!response.ok) throw new Error("Alphabet audio archive could not be loaded");
    const archive = await JSZip.loadAsync(await response.arrayBuffer());
    const manifestFile = archive.file("letters.json");
    if (!manifestFile) throw new Error("Alphabet manifest missing");
    const manifest = JSON.parse(await manifestFile.async("string"));
    const clips = new Map();
    for (const item of manifest.letters || []) {
      const file = archive.file(item.file);
      if (!file) continue;
      const bytes = await file.async("uint8array");
      clips.set(item.letter, new Blob([bytes], { type: "audio/mpeg" }));
    }
    if (clips.size !== 40) throw new Error("Not all 40 alphabet clips were found");
    remoteLetterClips = clips;
    const player = document.querySelector("#alphabetAudio");
    if (player) player.disabled = false;
    const note = document.querySelector("#alphabetAudioNote");
    if (note) note.textContent = "𐺇𐺦𐺢";
    const speechNote = document.querySelector("#speechNote");
    if (speechNote) speechNote.textContent = "𐺏𐺌𐺡𐺀𐺢";
    setState("𐺇𐺦𐺢");
  } catch (error) {
    const note = document.querySelector("#alphabetAudioNote");
    if (note) note.textContent = "𐺑𐺦𐺍𐺨";
    console.error("Yezidi alphabet audio load failed:", error);
  }
}

// User-supplied Yezidi-script to Kurmanji-Latin reading map.
// Where one glyph was assigned more than once in the supplied table,
// the first explicit Latin assignment is used.
const YEZIDI_TO_KURMANJI = new Map([
  ["𐺀", "a"], ["𐺁", "b"], ["𐺂", "p"], ["𐺃", "p"],
  ["𐺄", "t"], ["𐺆", "c"], ["𐺇", "ç"], ["𐺈", "ç"],
  ["𐺉", "h"], ["𐺊", "x"], ["𐺋", "d"], ["𐺌", "i"],
  ["𐺍", "r"], ["𐺎", "rr"], ["𐺏", "z"], ["𐺐", "j"],
  ["𐺑", "s"], ["𐺒", "ş"], ["𐺓", "s"], ["𐺕", "t"],
  ["𐺗", "ʿ"], ["𐺘", "xw"], ["𐺙", "f"], ["𐺛", "v"],
  ["𐺜", "q"], ["𐺝", "k"], ["𐺞", "g"], ["𐺟", "g"],
  ["𐺠", "l"], ["𐺡", "m"], ["𐺢", "n"], ["𐺣", "w"],
  ["𐺤", "w"], ["𐺥", "o"], ["𐺦", "e"], ["𐺧", "h"],
  ["𐺨", "y"], ["𐺩", "ê"], ["𐺰", "ll"], ["𐺱", "î"],
  ["𐺣𐺣", "w"]
]);

function yezidiToKurmanji(text) {
  const units = [...YEZIDI_TO_KURMANJI.keys()].sort((a, b) => [...b].length - [...a].length);
  const chars = [...String(text || "").normalize("NFC")];
  let output = "";
  for (let i = 0; i < chars.length;) {
    if (/\s/u.test(chars[i])) {
      output += " ";
      i++;
      continue;
    }
    const match = units.find(unit => chars.slice(i, i + [...unit].length).join("") === unit);
    if (!match) return null;
    output += YEZIDI_TO_KURMANJI.get(match);
    i += [...match].length;
  }
  return output.replace(/\s+/gu, " ").trim();
}

function findKurmanjiVoice() {
  if (!("speechSynthesis" in window)) return null;
  return window.speechSynthesis.getVoices().find(voice => /^(ku|kmr)([_-]|$)/i.test(voice.lang)) || null;
}

async function waitForKurmanjiVoice() {
  const existing = findKurmanjiVoice();
  if (existing) return existing;
  return new Promise(resolve => {
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      window.speechSynthesis.removeEventListener("voiceschanged", check);
      resolve(findKurmanjiVoice());
    };
    const check = () => { if (findKurmanjiVoice()) finish(); };
    window.speechSynthesis.addEventListener("voiceschanged", check);
    setTimeout(finish, 1200);
    window.speechSynthesis.getVoices();
  });
}

async function playSavedText() {
  const original = String(textInput.value || "").normalize("NFC").trim();
  if (!original) return;

  // For a single alphabet glyph, play the speaker's uploaded pronunciation clip.
  const recordedLetter = remoteLetterClips.get(original);
  if (recordedLetter) {
    const letterPlayer = document.querySelector("#alphabetAudio");
    if (letterPlayer) {
      if (selectedLetterUrl) URL.revokeObjectURL(selectedLetterUrl);
      selectedLetterUrl = URL.createObjectURL(recordedLetter);
      letterPlayer.src = selectedLetterUrl;
      letterPlayer.disabled = false;
      try {
        await letterPlayer.play();
        setState("𐺏𐺌𐺡𐺀𐺢");
      } catch (error) {
        setState("𐺑𐺦𐺍𐺨");
      }
      return;
    }
  }


  // Play a user-recorded exact phrase/word first; this preserves correct pronunciation
  // and the speaker's voice instead of relying on approximate letter transliteration.
  const normalizedTranscript = value => String(value || "").normalize("NFC").trim().replace(/\\s+/gu, " ");
  const exactSample = [...samples].reverse().find(sample =>
    normalizedTranscript(sample.text) === normalizedTranscript(original)
  );
  if (exactSample?.blob) {
    try {
      if (generatedSpeechUrl) URL.revokeObjectURL(generatedSpeechUrl);
      generatedSpeechUrl = URL.createObjectURL(exactSample.blob);
      generatedSpeechAudio.pause();
      generatedSpeechAudio.src = generatedSpeechUrl;
      generatedSpeechAudio.onended = () => setState("𐺇𐺦𐺢");
      generatedSpeechAudio.onerror = () => setState("𐺑𐺦𐺍𐺨");
      await generatedSpeechAudio.play();
      setState("𐺏𐺌𐺡𐺀𐺢");
      return;
    } catch (error) {
      console.error("Saved pronunciation playback failed:", error);
    }
  }

  const kurmanjiText = yezidiToKurmanji(original);
  if (kurmanjiText === null || !kurmanjiText) {
    setState("𐺑𐺦𐺍𐺨");
    return;
  }

  try {
    window.speechSynthesis?.cancel();
    generatedSpeechAudio.pause();
    const response = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: kurmanjiText })
    });

    if (!response.ok) {
      let detail = {};
      try { detail = await response.json(); } catch (_) {}
      throw new Error(detail.error || "Speech generation failed.");
    }

    const audioBlob = await response.blob();
    if (!audioBlob.size) throw new Error("The speech service returned empty audio.");

    if (generatedSpeechUrl) URL.revokeObjectURL(generatedSpeechUrl);
    generatedSpeechUrl = URL.createObjectURL(audioBlob);
    generatedSpeechAudio.src = generatedSpeechUrl;
    generatedSpeechAudio.onended = () => setState("𐺇𐺦𐺢");
    generatedSpeechAudio.onerror = () => setState("𐺑𐺦𐺍𐺨");
    await generatedSpeechAudio.play();
    setState("𐺏𐺌𐺡𐺀𐺢");
  } catch (error) {
    console.error("Kurmanji TTS playback failed:", error);
    playBrowserFallback(kurmanjiText);
  }
}

function playBrowserFallback(kurmanjiText) {
  if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
    setState("𐺑𐺦𐺍𐺨");
    const note = document.querySelector("#speechNote");
    if (note) note.textContent = "𐺑𐺨𐺢𐺟";
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(kurmanjiText);
  const voices = window.speechSynthesis.getVoices();
  // Never substitute Turkish or English for Kurmanji: that produced visibly
  // incorrect phonetics for the user's transliterated Yezidi text.
  const voice = voices.find(item => /^(ku|kmr)([_-]|$)/i.test(item.lang));
  if (!voice) {
    setState("𐺑𐺦𐺍𐺨");
    const note = document.querySelector("#speechNote");
    if (note) note.textContent = "Kurmanji voice unavailable on this device. Configure the KurdishTTS API on Vercel.";
    return;
  }
  utterance.voice = voice;
  utterance.lang = voice.lang;
  utterance.onstart = () => {
    setState("𐺏𐺌𐺡𐺀𐺢");
    const note = document.querySelector("#speechNote");
    if (note) note.textContent = "𐺑𐺨𐺢𐺟";
  };
  utterance.onend = () => setState("𐺇𐺦𐺢");
  utterance.onerror = () => setState("𐺑𐺦𐺨");
  window.speechSynthesis.speak(utterance);
}
$("#speak").addEventListener("click", playSavedText);

$("#record").addEventListener("click", async () => {
  try {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error("Recording unsupported");
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const preferred = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
    const mimeType = preferred.find(type => MediaRecorder.isTypeSupported(type));
    recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    chunks = [];
    recorder.ondataavailable = event => { if (event.data?.size) chunks.push(event.data); };
    recorder.onerror = () => {
      setState("𐺟𐺣𐺧");
      stopTracks();
      $("#record").disabled = false;
      $("#stop").disabled = true;
    };
    recorder.onstop = () => {
      currentBlob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
      if (currentUrl) URL.revokeObjectURL(currentUrl);
      currentUrl = URL.createObjectURL(currentBlob);
      preview.src = currentUrl;
      preview.hidden = false;
      updateButtons();
      stopTracks();
      setState("𐺋𐺦𐺑𐺄");
    };
    recordingStartedAt = Date.now();
    recorder.start();
    $("#record").disabled = true;
    $("#stop").disabled = false;
    setState("𐺢𐺦𐺢𐺟");
  } catch (error) {
    stopTracks();
    setState("𐺑𐺦𐺍𐺨");
  }
});
function stopTracks() {
  if (stream) stream.getTracks().forEach(track => track.stop());
  stream = null;
}
$("#stop").addEventListener("click", () => {
  if (recorder?.state === "recording") recorder.stop();
  $("#record").disabled = false;
  $("#stop").disabled = true;
});

$("#save").addEventListener("click", async () => {
  const transcript = textInput.value.trim();
  if (!currentBlob || !transcript) return;
  try {
    const database = await openDatabase();
    const record = {
      text: transcript,
      blob: currentBlob,
      mimeType: currentBlob.type,
      durationMs: Math.max(0, Date.now() - recordingStartedAt),
      createdAt: Date.now()
    };
    await new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE, "readwrite");
      transaction.objectStore(STORE).add(record);
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error || new Error("Save aborted"));
    });
    currentBlob = null;
    preview.hidden = true;
    preview.removeAttribute("src");
    if (currentUrl) URL.revokeObjectURL(currentUrl);
    currentUrl = null;
    await loadSamples();
loadRemoteAlphabet();
    setState("𐺈𐺀𐺛");
  } catch (error) {
    setState("𐺙𐺌𐺍𐺢𐺌𐺞");
  }
});

$("#export").addEventListener("click", async () => {
  if (!samples.length) return;
  try {
    const zip = await createExportBundle(samples);
    const url = URL.createObjectURL(zip);
    const link = document.createElement("a");
    link.href = url;
    link.download = "yezidi-voice-dataset.zip";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    setState("𐺡𐺌𐺠");
  } catch (error) {
    setState("𐺙𐺌𐺍𐺢𐺌𐺞");
  }
});

$("#clear").addEventListener("click", async () => {
  if (!window.confirm("𐺆𐺌𐺢𐺀𐺟؟")) return;
  try {
    const database = await openDatabase();
    await new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE, "readwrite");
      transaction.objectStore(STORE).clear();
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
    });
    samples = [];
    renderSamples();
    updateButtons();
    setState("𐺇𐺦𐺢");
  } catch (error) {
    setState("𐺙𐺌𐺍𐺢𐺌𐺞");
  }
});

async function createExportBundle(records) {
  const files = [];
  const encoder = new TextEncoder();
  const manifest = {
    project: "Yezidi Voice AI",
    format: "one transcript per audio file",
    samples: []
  };
  for (let i = 0; i < records.length; i++) {
    const sample = records[i];
    const ext = sample.mimeType.includes("mp4") ? "m4a" :
      sample.mimeType.includes("ogg") ? "ogg" :
      sample.mimeType.includes("wav") ? "wav" : "webm";
    const filename = "audio/sample-" + String(i + 1).padStart(4, "0") + "." + ext;
    const bytes = new Uint8Array(await sample.blob.arrayBuffer());
    files.push({ name: filename, bytes });
    manifest.samples.push({
      id: i + 1,
      file: filename,
      text: sample.text,
      mimeType: sample.mimeType,
      durationMs: sample.durationMs || null,
      createdAt: new Date(sample.createdAt).toISOString()
    });
  }
  files.push({ name: "metadata.json", bytes: encoder.encode(JSON.stringify(manifest, null, 2)) });
  return new Blob([buildZip(files)], { type: "application/zip" });
}

// Minimal ZIP writer using uncompressed (STORE) entries and CRC-32.
const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  return table;
})();
function crc32(data) {
  let crc = 0xFFFFFFFF;
  for (const byte of data) crc = crcTable[(crc ^ byte) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
function buildZip(files) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const file of files) {
    const name = encoder.encode(file.name);
    const data = file.bytes;
    const crc = crc32(data);
    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, name.length, true);
    local.set(name, 30);
    localParts.push(local, data);
    const central = new Uint8Array(46 + name.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    central.set(name, 46);
    centralParts.push(central);
    offset += local.length + data.length;
  }
  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  return new Blob([...localParts, ...centralParts, end]);
}

loadSamples();
loadRemoteAlphabet();
