(() => {
  const TN = (globalThis.TN ??= {});
  const PAUSE_MS = 700;
  const MAX_MS = 10000;
  const MAX_CHARS = 600; // server/app.py từ chối câu dài hơn
  const SHORT_MS = 5000; // Hàn, Trung, Nhật không có dấu câu: mỗi dòng thường đã là một câu
  const NO_SPACE = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/; // chữ Trung, Nhật và dấu toàn khổ viết liền nhau
  TN.ENDS_SENTENCE = /[.?!…。！？｡]["”’')\]」』）】]*$/;
  TN.joinText = (a, b) => (NO_SPACE.test(a.at(-1) ?? '') || NO_SPACE.test(b[0] ?? '') ? a + b : `${a} ${b}`);

  TN.cleanText = (raw) => {
    const text = raw
      .replace(/<\/?[a-z][^>]*>/gi, '')
      .replace(/\[[^\]]*\]|【[^】]*】|^\s*（[^（）]*）/g, ' ')
      .replace(/[♪♫]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^(?:(?:>>+|[-–—])\s*)+/, '')
      .trim();
    if (/^\([^()]*\)$/.test(text)) return '';
    return /[\p{L}\p{N}]/u.test(text) ? text : '';
  };

  TN.buildSentences = (lines, lang = 'en') => {
    const maxMs = /^(ko|zh|ja)/i.test(lang) && TN.looksUnpunctuated(lines) ? SHORT_MS : MAX_MS;
    const clean = lines
      .map((l) => ({ ...l, text: TN.cleanText(l.text) }))
      .filter((l) => l.text)
      .sort((a, b) => a.startMs - b.startMs);
    const out = [];
    let open = null;
    for (const l of clean) {
      const joins = open
        && l.startMs - open.endMs < PAUSE_MS
        && l.endMs - open.startMs <= maxMs
        && open.text.length + 1 + l.text.length <= MAX_CHARS;
      if (joins) {
        open.text = TN.joinText(open.text, l.text);
        open.endMs = Math.max(open.endMs, l.endMs);
      } else {
        open = { id: out.length, startMs: l.startMs, endMs: l.endMs, text: l.text };
        out.push(open);
      }
      if (TN.ENDS_SENTENCE.test(l.text)) open = null;
    }
    out.forEach((s, i) => { if (out[i + 1]) s.endMs = Math.min(s.endMs, out[i + 1].startMs); });
    return out;
  };

  TN.looksUnpunctuated = (lines) => lines.length >= 30
    && lines.filter((l) => TN.ENDS_SENTENCE.test(l.text)).length < lines.length * 0.05;
})();
