(() => {
  const TN = (globalThis.TN ??= {});
  const KEY = 'settings';
  const DEFAULTS = { voice: 'Trúc Ly', voiceRate: 1, voiceVolume: 1, originalLevel: 0.2, showSubtitle: false, styles: {}, terms: [] };
  const MAX_TERMS = 200;
  const MAX_TERM = 60; // giới hạn của chương trình trên máy
  const STYLES = ['course', 'casual'];
  const within = (low, high) => (v) => typeof v === 'number' && v >= low && v <= high;
  const VALID = {
    voice: (v) => typeof v === 'string' && v !== '',
    voiceRate: within(0.8, 1.5),
    voiceVolume: within(0, 1),
    originalLevel: within(0, 1),
    showSubtitle: (v) => typeof v === 'boolean',
  };

  const termOk = (t) => typeof t?.from === 'string' && typeof t.to === 'string' && t.from.trim() !== '' && t.from.length <= MAX_TERM && t.to.length <= MAX_TERM;
  TN.cleanTerms = (terms) => (Array.isArray(terms) ? terms.filter(termOk).slice(0, MAX_TERMS).map(({ from, to }) => ({ from, to })) : []);

  // Danh sách mới, hoặc null khi không thêm được. Từ đã có thì thay bằng cách dịch mới.
  TN.addTerm = (terms, from, to) => {
    const plain = (text) => text.trim().replace(/\s+/g, ' ');
    const term = { from: plain(from), to: plain(to) };
    const others = terms.filter((t) => t.from.toLowerCase() !== term.from.toLowerCase());
    return termOk(term) && others.length < MAX_TERMS ? [...others, term] : null;
  };

  TN.loadSettings = async (storage) => {
    const saved = (await storage.get(KEY))[KEY] ?? {};
    const plain = Object.entries(DEFAULTS).filter(([k]) => k in VALID).map(([k, d]) => [k, VALID[k](saved[k]) ? saved[k] : d]);
    const styles = Object.entries(Object(saved.styles)).filter(([, style]) => STYLES.includes(style));
    return { ...Object.fromEntries(plain), styles: Object.fromEntries(styles), terms: TN.cleanTerms(saved.terms) };
  };

  let queue = Promise.resolve(); // ghi lần lượt để hai lần lưu liền nhau không mất dữ liệu
  TN.saveSettings = (storage, patch) => {
    queue = queue.catch(() => {}).then(async () => {
      await storage.set({ [KEY]: { ...(await TN.loadSettings(storage)), ...patch } });
    });
    return queue;
  };
})();
