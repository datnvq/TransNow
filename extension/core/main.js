(async () => {
  const { TN } = globalThis;
  const ask = async (message) => {
    const reply = await chrome.runtime.sendMessage(message).catch(() => null);
    if (!reply?.ok) throw new Error(reply?.error ?? 'offline');
    return reply;
  };
  const api = {
    outdated: () => !chrome.runtime?.id, // tiện ích đã tải lại, trang này còn giữ bản cũ
    status: async () => (await ask({ type: 'status' })).status,
    speak: (text, voice) => ask({ type: 'speak', text, voice }),
    translate: (request) => ask({ type: 'translate', request }),
    listen: (pcmBase64) => ask({ type: 'listen', pcmBase64 }),
  };

  const adapter = TN.createAdapter(window);
  const settings = await TN.loadSettings(chrome.storage.local);
  let panel = null;
  const session = TN.createSession({
    adapter,
    api,
    settings,
    output: TN.createOutput({ getVideo: adapter.video, settings }),
    onStatus: (status) => panel?.setStatus(status),
    clock: { now: () => performance.now(), setInterval: (fn, ms) => setInterval(fn, ms), clearInterval: (id) => clearInterval(id) },
  });

  const watcher = TN.createWatcher({
    state: adapter.state,
    canHear: Boolean(adapter.audio),
    visible: () => document.visibilityState === 'visible',
    opened: (event, need) => { ask({ type: 'opened', event, need }).catch(() => {}); }, // chương trình tắt thì thôi
  });

  const place = () => {
    watcher.tick();
    const mount = adapter.mountPoint();
    if (!mount) return;
    panel ??= TN.createPanel({
      settings,
      site: adapter.site,
      defaultStyle: adapter.defaultStyle,
      onToggle: (on) => (on ? session.start() : session.stop()),
      onChange: (patch) => { Object.assign(settings, patch); TN.saveSettings(chrome.storage.local, patch); },
      onOpen: () => {
        watcher.panel();
        api.status().then((s) => panel.setVoices(s.voices), () => {});
      },
    });
    panel.attach(mount);
    panel.host.hidden = adapter.state().videoId === null;
    panel.host.style.display = panel.host.hidden ? 'none' : '';
  };
  // Từ thêm ở thẻ khác: dùng luôn, và không ghi đè mất khi thêm từ ở thẻ này.
  chrome.storage.onChanged.addListener((changes, area) => {
    const terms = TN.cleanTerms(changes.settings?.newValue?.terms);
    if (area !== 'local' || !changes.settings || JSON.stringify(terms) === JSON.stringify(settings.terms)) return;
    settings.terms = terms;
    panel?.showTerms();
  });
  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === 'toggle' && panel && !panel.host.hidden) panel.toggle();
  });
  adapter.onChange(place);
  setInterval(place, 1000);
})();
