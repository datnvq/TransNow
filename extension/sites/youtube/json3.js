(() => {
  const TN = (globalThis.TN ??= {});

  const eventsOf = (body) => {
    try {
      return (JSON.parse(body).events ?? []).filter((e) => e.segs && !e.aAppend);
    } catch {
      return [];
    }
  };

  // Mốc giờ từng từ, chỉ phụ đề tự động mới có.
  TN.parseJson3Words = (body) => eventsOf(body)
    .flatMap((e) => e.segs.map((s) => ({ startMs: (e.tStartMs ?? 0) + (s.tOffsetMs ?? 0), text: (s.utf8 ?? '').trim() })))
    .filter((w) => w.text);

  TN.parseJson3 = (body) => eventsOf(body)
    .map((e) => ({
      startMs: e.tStartMs ?? 0,
      endMs: (e.tStartMs ?? 0) + (e.dDurationMs ?? 0),
      text: e.segs.map((s) => s.utf8 ?? '').join('').replace(/\s+/g, ' ').trim(),
    }))
    .filter((l) => l.text);
})();
