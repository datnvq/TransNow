(() => {
  const TN = (globalThis.TN ??= {});
  const ORDER = [['vi', 'manual'], ['en', 'manual'], ['en', 'auto']];

  TN.isLang = (track, lang) => track.lang.toLowerCase().split('-')[0] === lang;

  TN.pickTrack = (tracks) => {
    for (const [lang, kind] of ORDER) {
      const found = tracks.find((t) => t.kind === kind && TN.isLang(t, lang));
      if (found) return found;
    }
    return null;
  };
})();
