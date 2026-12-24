(() => {
  const TN = (globalThis.TN ??= {});

  TN.parseJson3 = (body) => {
    let events;
    try {
      events = JSON.parse(body).events ?? [];
    } catch {
      return [];
    }
    return events
      .filter((e) => e.segs && !e.aAppend)
      .map((e) => ({
        startMs: e.tStartMs ?? 0,
        endMs: (e.tStartMs ?? 0) + (e.dDurationMs ?? 0),
        text: e.segs.map((s) => s.utf8 ?? '').join('').replace(/\s+/g, ' ').trim(),
      }))
      .filter((l) => l.text);
  };
})();
