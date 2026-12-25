(() => {
  const TN = (globalThis.TN ??= {});
  const ORDER = [['vi', 'manual'], ['en', 'manual'], ['en', 'auto']];
  const OTHERS = ['ko', 'zh', 'ja'];

  TN.isLang = (track, lang) => TN.langOf(track) === lang;

  TN.langOf = (track) => track.lang.toLowerCase().split('-')[0];

  TN.pickTrack = (tracks) => {
    // Phụ đề tự động cho biết video nói tiếng gì: bản tiếng gốc tốt hơn bản đã dịch.
    const spoken = tracks.filter((t) => t.kind === 'auto').map(TN.langOf).filter((l) => OTHERS.includes(l));
    const others = [...new Set([...spoken, ...OTHERS])];
    const order = [...ORDER, ...others.map((l) => [l, 'manual']), ...others.map((l) => [l, 'auto'])];
    for (const [lang, kind] of order) {
      const found = tracks.find((t) => t.kind === kind && TN.isLang(t, lang));
      if (found) return found;
    }
    return null;
  };
})();
