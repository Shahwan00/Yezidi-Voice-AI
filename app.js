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
      const clip = remoteLetterClips.get(letter);
      const player = document.querySelector("#alphabetAudio");
      if (clip && player) {
        if (selectedLetterUrl) URL.revokeObjectURL(selectedLetterUrl);
        selectedLetterUrl = URL.createObjectURL(clip);
        player.src = selectedLetterUrl;
        player.disabled = false;
        player.play().catch(() => {});
      }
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

let playbackToken = 0;
function normalizeSpokenText(value) {
  return String(value || "").normalize("NFC").trim().replace(/\\s+/gu, " ");
}
function findSavedAudio(value) {
  const target = normalizeSpokenText(value);
  return [...samples].reverse().find(sample => normalizeSpokenText(sample.text) === target);
}
function tokenizeAlphabet(value) {
  const letters = [...YEZIDI_ALPHABET].sort((a, b) => [...b].length - [...a].length);
  const chars = [...value.normalize("NFC")];
  const tokens = [];
  for (let i = 0; i < chars.length;) {
    if (/\\s/u.test(chars[i])) {
      tokens.push(" ");
      i++;
      continue;
    }
    const match = letters.find(letter => chars.slice(i, i + [...letter].length).join("") === letter);
    if (!match) return null;
    tokens.push(match);
    i += [...match].length;
  }
  return tokens;
}
async function playSavedText() {
  const value = normalizeSpokenText(textInput.value);
  if (!value) return;
  const token = ++playbackToken;
  const exact = findSavedAudio(value);
  if (exact) {
    const url = URL.createObjectURL(exact.blob);
    const player = new Audio(url);
    setState("𐺏𐺌𐺡𐺀𐺢");
    try {
      await player.play();
      await new Promise(resolve => {
        player.onended = resolve;
        player.onerror = resolve;
      });
    } catch (error) {
      setState("𐺙𐺌𐺍𐺢𐺌𐺞");
    } finally {
      URL.revokeObjectURL(url);
      if (token === playbackToken) setState("𐺇𐺦𐺢");
    }
    return;
  }

  const tokens = tokenizeAlphabet(value);
  if (!tokens) {
    setState("𐺑𐺦𐺍𐺨");
    return;
  }
  const clips = tokens.map(part => {
    if (part === " ") return null;
    const saved = findSavedAudio(part);
    return saved ? saved.blob : remoteLetterClips.get(part) || null;
  });
  const missing = tokens.filter((part, index) => part !== " " && !clips[index]);
  if (missing.length) {
    setState("𐺑𐺦𐺍𐺨");
    return;
  }

  setState("𐺏𐺌𐺡𐺀𐺢");
  for (let i = 0; i < tokens.length; i++) {
    if (token !== playbackToken) return;
    if (tokens[i] === " ") {
      await new Promise(resolve => setTimeout(resolve, 130));
      continue;
    }
    const url = URL.createObjectURL(clips[i]);
    const player = new Audio(url);
    try {
      await player.play();
      await new Promise(resolve => {
        player.onended = resolve;
        player.onerror = resolve;
      });
    } catch (error) {
      URL.revokeObjectURL(url);
      if (token === playbackToken) setState("𐺙𐺌𐺍𐺢𐺌𐺞");
      return;
    }
    URL.revokeObjectURL(url);
  }
  if (token === playbackToken) setState("𐺇𐺦𐺢");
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
