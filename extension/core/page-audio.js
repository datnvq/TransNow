(() => {
  const TN = (globalThis.TN ??= {});
  const WAIT_MS = 5000;
  const NOTHING = { key: '', ranges: [], endMs: Infinity, locked: false, supported: true };

  // Hỏi phần tiếng mà page/listen.js đang giữ trong trang.
  TN.createPageAudio = (win, selector) => {
    let state = NOTHING;
    let token = 0;
    const waiting = new Map(); // số lượt -> hàm nhận kết quả
    const send = (message) => win.postMessage({ source: 'transnow', ...message }, '*');

    win.addEventListener('message', (event) => {
      if (event.source !== win || event.data?.source !== 'transnow') return;
      const { type } = event.data;
      if (type === 'audio:state') {
        const { key, ranges, endMs, locked, supported } = event.data;
        state = { key, ranges, endMs, locked, supported };
      }
      if (type === 'audio') waiting.get(event.data.token)?.(event.data.pcm);
    });

    return {
      state: () => state,
      start: () => send({ type: 'audio:on', selector }),
      stop() {
        send({ type: 'audio:off' });
        state = NOTHING;
        for (const finish of [...waiting.values()]) finish(null);
      },
      read: (fromMs, toMs, key) => new Promise((resolve, reject) => {
        const turn = ++token;
        const finish = (pcm) => {
          win.clearTimeout(timer);
          waiting.delete(turn);
          if (pcm) resolve(TN.toBase64(new Uint8Array(pcm)));
          else reject(new Error('no-audio'));
        };
        const timer = win.setTimeout(() => finish(null), WAIT_MS);
        waiting.set(turn, finish);
        send({ type: 'audio:want', token: turn, key, fromMs, toMs });
      }),
    };
  };

  TN.toBase64 = (bytes) => {
    let text = '';
    for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(text);
  };
})();
