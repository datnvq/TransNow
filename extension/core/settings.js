(() => {
  const TN = (globalThis.TN ??= {});
  const KEY = 'settings';
  const DEFAULTS = { voice: 'Trúc Ly', voiceRate: 1, voiceVolume: 1, originalLevel: 0.2, showSubtitle: false, styles: {} };
  const STYLES = ['course', 'casual'];
  const within = (low, high) => (v) => typeof v === 'number' && v >= low && v <= high;
  const VALID = {
    voice: (v) => typeof v === 'string' && v !== '',
    voiceRate: within(0.8, 1.5),
    voiceVolume: within(0, 1),
    originalLevel: within(0, 1),
    showSubtitle: (v) => typeof v === 'boolean',
  };

  TN.loadSettings = async (storage) => {
    const saved = (await storage.get(KEY))[KEY] ?? {};
    const plain = Object.entries(DEFAULTS).filter(([k]) => k !== 'styles').map(([k, d]) => [k, VALID[k](saved[k]) ? saved[k] : d]);
    const styles = Object.entries(Object(saved.styles)).filter(([, style]) => STYLES.includes(style));
    return { ...Object.fromEntries(plain), styles: Object.fromEntries(styles) };
  };

  let queue = Promise.resolve(); // ghi lần lượt để hai lần lưu liền nhau không mất dữ liệu
  TN.saveSettings = (storage, patch) => {
    queue = queue.catch(() => {}).then(async () => {
      await storage.set({ [KEY]: { ...(await TN.loadSettings(storage)), ...patch } });
    });
    return queue;
  };
})();
