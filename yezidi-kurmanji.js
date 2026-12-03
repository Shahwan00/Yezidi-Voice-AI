/*
 * yezidi-kurmanji.js
 * Converts Yezidi-script text (U+10E80–U+10EBF) to Kurmanji in Latin (Hawar)
 * script, shows it live under the text field, and reads it aloud.
 *
 * Code points follow the FINAL Unicode chart (UM=10EA3, WAW=10EA4, OW=10EA5,
 * EW=10EA6, HAY=10EA7, YOT=10EA8, ET=10EA9) and the Akademiya Ezidi table.
 * Spoken pronunciation is APPROXIMATE (see toSpeech): review with a fluent speaker.
 */
(function (global) {
  'use strict';

  // Yezidi code point -> Kurmanji Latin
  const L = {
    0x10E80: 'a',  0x10E81: 'b',  0x10E82: 'p',  0x10E83: 'p’',
    0x10E84: 't',  0x10E85: 's',  0x10E86: 'c',  0x10E87: 'ç',
    0x10E88: 'ç’', 0x10E89: 'h’', 0x10E8A: 'x',  0x10E8B: 'd',
    0x10E8C: 'i',  0x10E8D: 'r',  0x10E8E: 'rr', 0x10E8F: 'z',
    0x10E90: 'j',  0x10E91: 's',  0x10E92: 'ş',  0x10E93: 'ṣ',
    0x10E94: 'ḍ',  0x10E95: 't',  0x10E96: 'z’', 0x10E97: '‘',
    0x10E98: 'x’', 0x10E99: 'f',  0x10E9A: 'v',  0x10E9B: 'v',
    0x10E9C: 'q',  0x10E9D: 'k',  0x10E9E: 'k’', 0x10E9F: 'g',
    0x10EA0: 'l',  0x10EA1: 'm',  0x10EA2: 'n',  0x10EA3: 'u',
    0x10EA4: 'w',  0x10EA5: 'o',  0x10EA6: 'e',  0x10EA7: 'h',
    /* 0x10EA8 YOT: handled in yot() */
    0x10EA9: 'ê',  0x10EB0: 'll', 0x10EB1: 'î'
  };
  const YOT = 0x10EA8;
  const UM = 0x10EA3;
  const MARKS = { 0x10EAB: '’', 0x10EAC: '', 0x10EAD: '' }; // hamza, madda, hyphenation
  const VOWELS = new Set([0x10E80, 0x10E8C, UM, 0x10EA5, 0x10EA6, 0x10EA9, 0x10EB1]);

  const isLetter = (cp) => cp !== undefined && (cp === YOT || L[cp] !== undefined);
  const cpAt = (arr, i) => (arr[i] ? arr[i].codePointAt(0) : undefined);

  // YOT is the consonant "y" or the vowel "î" depending on its neighbours.
  function yot(cps, i) {
    const prev = cpAt(cps, i - 1);
    const next = cpAt(cps, i + 1);
    if (prev === 0x10E80) return 'î';                       // after elif
    if (!isLetter(prev)) {                                  // word start
      return isLetter(next) && !VOWELS.has(next) ? 'î' : 'y';
    }
    if (VOWELS.has(prev)) return 'y';                       // after a vowel
    return isLetter(next) && VOWELS.has(next) ? 'y' : 'î';  // after a consonant
  }

  function toLatin(text) {
    const cps = Array.from(text || '');
    let out = '';
    for (let i = 0; i < cps.length; i++) {
      const cp = cps[i].codePointAt(0);
      if (cp === YOT) out += yot(cps, i);
      else if (cp === UM && cpAt(cps, i + 1) === UM) { out += 'û'; i++; } // two UM = û
      else if (L[cp] !== undefined) out += L[cp];
      else if (MARKS[cp] !== undefined) out += MARKS[cp];
      else out += cps[i];
    }
    return out;
  }

  // Approximate text for a Turkish voice (closest widely available voice).
  function toSpeech(latin) {
    return latin
      .replace(/ç’/g, 'ç').replace(/rr/g, 'rr').replace(/ll/g, 'l')
      .replace(/[ptkhz]’/g, (m) => m[0]).replace(/x’/g, 'g')
      .replace(/[’‘]/g, '')
      .replace(/ṣ/g, 's').replace(/ḍ/g, 'd')
      .replace(/î/g, 'i').replace(/ê/g, 'e').replace(/û/g, 'u')
      .replace(/x/g, 'h').replace(/q/g, 'k').replace(/w/g, 'v');
  }

  let voices = [];
  function loadVoices() {
    if ('speechSynthesis' in global) voices = global.speechSynthesis.getVoices();
  }
  if ('speechSynthesis' in global) {
    loadVoices();
    global.speechSynthesis.addEventListener('voiceschanged', loadVoices);
  }

  function speak(yezidiText) {
    if (!('speechSynthesis' in global)) return false;
    const latin = toLatin(yezidiText).trim();
    if (!latin) return false;
    const ku = voices.find((v) => /^ku/i.test(v.lang));
    const tr = voices.find((v) => /^tr/i.test(v.lang));
    const voice = ku || tr || null;
    const u = new SpeechSynthesisUtterance(ku ? latin : toSpeech(latin));
    if (voice) { u.voice = voice; u.lang = voice.lang; } else { u.lang = 'tr-TR'; }
    u.rate = 0.85;
    global.speechSynthesis.cancel();
    global.speechSynthesis.speak(u);
    return true;
  }

  // Adds a live Latin preview and a "read" button under the Yezidi text field,
  // and makes the existing #speak button read Kurmanji.
  function attach(opts) {
    opts = opts || {};
    const input = document.querySelector(
      opts.input || '[data-yezidi-input], textarea, input[type="text"]'
    );
    if (!input) { console.warn('yezidi-kurmanji: no text field found'); return; }

    const box = document.createElement('div');
    box.style.cssText = 'margin-top:8px;font-family:system-ui,sans-serif';
    const out = document.createElement('div');
    out.dir = 'ltr';
    out.lang = 'ku-Latn';
    out.style.cssText = 'padding:8px;border:1px solid #8884;border-radius:8px;min-height:1.6em;font-size:1.1em';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = '🔊 اقرأ بالكرمانجي';
    btn.style.cssText = 'margin-top:6px;padding:8px 12px;border-radius:8px';
    const note = document.createElement('small');
    note.style.cssText = 'display:block;margin-top:4px;opacity:.7';
    note.textContent = 'النطق تقريبي وغير موثّق، يلزم مراجعته من متحدث كرمانجي.';
    box.append(out, btn, note);
    input.insertAdjacentElement('afterend', box);

    const update = () => { out.textContent = toLatin(input.value); };
    input.addEventListener('input', update);
    const fail = () => { note.textContent = 'لا يوجد نص للقراءة أو المتصفح لا يدعم النطق.'; };

    const old = document.getElementById('speak');
    if (old && opts.takeOverSpeakButton !== false) {
      old.addEventListener('click', (e) => {
        e.stopImmediatePropagation();
        if (!speak(input.value)) fail();
      }, true);
    }
    btn.addEventListener('click', () => { if (!speak(input.value)) fail(); });
    update();
  }

  global.YezidiKurmanji = { toLatin, toSpeech, speak, attach };

  if (!global.YEZIDI_KURMANJI_MANUAL) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => attach());
    } else {
      attach();
    }
  }
})(window);
