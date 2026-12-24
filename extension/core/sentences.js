(() => {
  const TN = (globalThis.TN ??= {});
  const PAUSE_MS = 700;
  const MAX_MS = 10000;
  const MAX_CHARS = 600; // server/app.py từ chối câu dài hơn
  const ENDS_SENTENCE = /[.?!…]["”’')\]]*$/;

  TN.cleanText = (raw) => {
    const text = raw
      .replace(/<\/?[a-z][^>]*>/gi, '')
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/[♪♫]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^(?:(?:>>+|[-–—])\s*)+/, '')
      .trim();
    if (/^\([^()]*\)$/.test(text)) return '';
    return /[\p{L}\p{N}]/u.test(text) ? text : '';
  };

  TN.buildSentences = (lines) => {
    const clean = lines
      .map((l) => ({ ...l, text: TN.cleanText(l.text) }))
      .filter((l) => l.text)
      .sort((a, b) => a.startMs - b.startMs);
    const out = [];
    let open = null;
    for (const l of clean) {
      const joins = open
        && l.startMs - open.endMs < PAUSE_MS
        && l.endMs - open.startMs <= MAX_MS
        && open.text.length + 1 + l.text.length <= MAX_CHARS;
      if (joins) {
        open.text += ` ${l.text}`;
        open.endMs = Math.max(open.endMs, l.endMs);
      } else {
        open = { id: out.length, startMs: l.startMs, endMs: l.endMs, text: l.text };
        out.push(open);
      }
      if (ENDS_SENTENCE.test(l.text)) open = null;
    }
    out.forEach((s, i) => { if (out[i + 1]) s.endMs = Math.min(s.endMs, out[i + 1].startMs); });
    return out;
  };
})();
