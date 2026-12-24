(() => {
  const TN = (globalThis.TN ??= {});
  const PAUSE_MS = 1200;
  const MAX_MS = 10000;
  const EARLIEST_CUT_MS = 4000;
  const LAST_WORD_MS = 1000;
  const MAX_NOTE_WORDS = 6; // "[" không có "]" gần đó thì không phải chú thích
  const ENDS_SENTENCE = /[.?!…]["”’')\]]*$/;

  const dropNotes = (words) => {
    const out = [];
    for (let i = 0; i < words.length; i++) {
      if (words[i].text.startsWith('[')) {
        const close = words.slice(i, i + MAX_NOTE_WORDS).findIndex((w) => w.text.endsWith(']'));
        if (close >= 0) { i += close; continue; }
      }
      if (TN.cleanText(words[i].text)) out.push(words[i]);
    }
    return out;
  };

  // Phụ đề tự động chỉ cho biết lúc bắt đầu từng từ, nên khoảng nghỉ đo từ đầu từ này tới đầu từ kia.
  TN.buildSentencesFromWords = (raw) => {
    const words = dropNotes([...raw].sort((a, b) => a.startMs - b.startMs));
    const gap = (i) => words[i].startMs - words[i - 1].startMs;
    const endOf = (i) => Math.min(words[i].startMs + LAST_WORD_MS, words[i + 1]?.startMs ?? Infinity);
    const groups = []; // [đầu, cuối)
    let from = 0;
    for (let i = 1; i <= words.length; i++) {
      if (i < words.length && gap(i) < PAUSE_MS && !ENDS_SENTENCE.test(words[i - 1].text)) {
        if (endOf(i) - words[from].startMs <= MAX_MS) continue;
        let cut = i;
        for (let k = i; k > from; k--) {
          if (words[k].startMs - words[from].startMs < EARLIEST_CUT_MS) break;
          if (gap(k) > gap(cut)) cut = k;
        }
        groups.push([from, cut]);
        from = cut;
        i = cut;
        continue;
      }
      groups.push([from, i]);
      from = i;
    }

    const merged = [];
    for (const [a, b] of groups) {
      const before = merged.at(-1);
      const alone = b - a === 1 && before && !ENDS_SENTENCE.test(words[before[1] - 1].text);
      if (alone && endOf(b - 1) - words[before[0]].startMs <= MAX_MS) before[1] = b;
      else if (b > a) merged.push([a, b]);
    }
    return merged.map(([a, b], id) => ({
      id, startMs: words[a].startMs, endMs: endOf(b - 1), text: words.slice(a, b).map((w) => w.text).join(' '),
    }));
  };

  TN.looksUnpunctuated = (lines) => lines.length >= 30
    && lines.filter((l) => ENDS_SENTENCE.test(l.text)).length < lines.length * 0.05;
})();
