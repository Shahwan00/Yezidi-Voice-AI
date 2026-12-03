/*
 * yezidi-kurmanji.js
 * Converts Yezidi-script text (U+10E80–U+10EBF) to Kurmanji in Latin (Hawar)
 * script, shows it live under the text field, and reads it aloud.
 *
 * Letter values follow Table 1 of the Unicode Yezidi proposal (L2/19-051).
 * Spoken pronunciation is APPROXIMATE (see toSpeech) and must be reviewed
 * by a fluent Kurmanji speaker.
 */
(function (global) {
  'use strict';

  // Yezidi code point -> Kurmanji Latin
  const L = {
    0x10E80: 'a',  0x10E81: 'b',  0x10E82: 'p',  0x10E83: 'p’',
    0x10E84: 't’', 0x10E85: 's',  0x10E86: 'c',  0x10E87: 'ç',
    0x10E88: 'ç’', 0x10E89: 'h’', 0x10E8A: 'x',  0x10E8B: 'd',
    0x10E8C: 'ẓ',  0x10E8D: 'r',  0x10E8E: 'r’', 0x10E8F: 'z',
    0x10E90: 'j',  0x10E91: 's',  0x10E92: 'ş',  0x10E93: 'ṣ',
    0x10E94: 'ḍ',  0x10E95: 't',  0x10E96: 'z’', 0x10E97: '‘',
    0x10E98: 'x’', 0x10E99: 'f',  0x10E9A: 'v',  0x10E9B: 'v',
    0x10E9C: 'q',  0x10E9D: 'k',  0x10E9E: 'k’', 0x10E9F: 'g',
    0x10EA0: 'l',  0x10EA1: 'm',  0x10EA2: 'n',  0x10EA3: 'u',
    0x10EA4: 'û',  0x10EA5: 'w',  0x10EA6: 'o',  0x10EA7: 'e',
    0x10EA8: 'h',  /* 0x10EA9 YOT: handled in yot() */
    0x10EAA: 'ê',  0x10EB0: 'l',  0x10EB1: 'ê'
  };
  const YOT = 0x10EA9;
  const MARKS = { 0x10EAC: '’', 0x10EAD: '', 0x10EAE: '' }; // hamza, madda, hyphenation
  const VOWELS = new Set([0x10E80, 0x10EA3, 0x10EA4, 0x10EA6, 0x10EA7, 0x10EAA, 0x10EB1]);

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
      else if (L[cp] !== undefined) out += L[cp];
      else if (MARKS[cp] !== undefined) out += MARKS[cp];
      else out += cps[i];
    }
    return out;
  }

  // Text typed with the OLD converter table (letters shifted by one from "w" on)
  // -> correct Unicode letters. Two UM in a row meant "û" in the old table.
  const LEGACY = {
    0x10E84: 0x10E95, 0x10E9B: 0x10E9A, 0x10EA5: 0x10EA6, 0x10EA6: 0x10EA7,
    0x10EA7: 0x10EA8, 0x10EA8: 0x10EA9, 0x10EA9: 0x10EAA, 0x10E8C: null
  };
