(() => {
  const TN = (globalThis.TN ??= {});
  const AHEAD_MS = 60000;
  const LOW_MS = 30000; // còn ít hơn thế này thì dịch tiếp, không đợi đủ lô
  const URGENT_MS = 15000;
  const FULL = 10;
  const QUICK = 3; // lô nhỏ khi sắp hết, để sớm có tiếng
  const BEFORE = 3;
  const MIN_MS = 500; // hai người nói cùng lúc thì hai câu có cùng mốc giờ
  const MAX_TEXT = 600; // giới hạn của chương trình trên máy

  // Lô câu cần dịch kế tiếp, tính từ chỗ đang xem. Mọi khoảng là thời gian xem thật.
  TN.nextBatch = ({ nowMs, rate, sentences, failed, complete = true }) => {
    const pending = sentences.filter((s) => s.text === null && !failed.has(s.id)
      && nowMs - s.startMs <= TN.MAX_LATE_MS * rate
      && s.startMs <= nowMs + AHEAD_MS * rate);
    if (!pending.length) return null;
    const first = pending[0];
    const waitMs = (first.startMs - nowMs) / rate;
    const reachesEnd = complete && pending.at(-1) === sentences.at(-1);
    if (waitMs >= LOW_MS && pending.length < FULL && !reachesEnd) return null;

    const place = sentences.indexOf(first);
    const lengthOf = (s) => (sentences[sentences.indexOf(s) + 1]?.startMs ?? s.endMs) - s.startMs;
    return {
      before: sentences.slice(Math.max(0, place - BEFORE), place).map((s) => s.source.slice(0, MAX_TEXT)),
      sentences: pending.slice(0, waitMs < URGENT_MS ? QUICK : FULL).map((s) => ({
        id: s.id, text: s.source.slice(0, MAX_TEXT), ms: Math.max(MIN_MS, Math.round(lengthOf(s))),
      })),
    };
  };
})();
