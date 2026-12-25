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

  // Video sắp cần gì để chương trình nạp trước; null khi chưa biết.
  TN.needOf = (tracks, canHear) => {
    if (!tracks) return null;
    const track = TN.pickTrack(tracks);
    if (track) return TN.isLang(track, 'vi') ? 'none' : 'translate';
    return canHear && !tracks.some((t) => t.kind === 'auto') ? 'listen' : 'none';
  };

  TN.createWatcher = ({ state, canHear, visible, opened }) => {
    let told = null;
    const tell = (event) => {
      const { videoId, tracks } = state();
      const need = videoId ? TN.needOf(tracks, canHear) : null;
      if (need && need !== 'none') opened(event, need);
      return need !== null;
    };
    return {
      tick: () => { if (state().videoId !== told && visible() && tell('video')) told = state().videoId; },
      panel: () => { tell('panel'); },
    };
  };
})();
