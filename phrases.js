(async function loadRecordedPhrases() {
  const list = document.querySelector("#phraseList");
  const status = document.querySelector("#phraseStatus");
  if (!list || !window.JSZip) return;

  try {
    const response = await fetch("./yezidi-28-phrases-audio.zip");
    if (!response.ok) throw new Error("Phrase audio archive is not available yet.");
    const archive = await JSZip.loadAsync(await response.arrayBuffer());
    const manifestFile = archive.file("phrases.json");
    if (!manifestFile) throw new Error("Phrase manifest is missing.");
    const manifest = JSON.parse(await manifestFile.async("string"));

    for (const phrase of manifest.phrases || []) {
      const file = archive.file(phrase.audio);
      if (!file) continue;
      const bytes = await file.async("uint8array");
      const audioUrl = URL.createObjectURL(new Blob([bytes], { type: "audio/mpeg" }));
      const row = document.createElement("article");
      row.className = "phrase-row";

      const number = document.createElement("span");
      number.className = "phrase-number";
      number.textContent = String(phrase.id).padStart(2, "0");

      const words = document.createElement("span");
      words.className = "phrase-text";
      words.dir = "rtl";
      words.textContent = phrase.text;

      const player = document.createElement("audio");
      player.controls = true;
      player.preload = "none";
      player.src = audioUrl;
      player.setAttribute("aria-label", "تشغيل العبارة " + phrase.id);
      player.addEventListener("emptied", () => URL.revokeObjectURL(audioUrl), { once: true });

      row.append(number, words, player);
      list.append(row);
    }
    if (status) status.textContent = "تم تحميل " + list.children.length + " عبارة مسجلة.";
  } catch (error) {
    console.error("Recorded phrase library:", error);
    if (status) status.textContent = "أضف ملف yezidi-28-phrases-audio.zip إلى جذر المستودع لعرض العبارات.";
  }
})();
