// BẢN THỬ (việc 2)
(() => {
  const log = [];
  const add = (x) => { log.push(x); document.documentElement.dataset.tnProbe = JSON.stringify(log); if (box) box.textContent = log.map((y) => JSON.stringify(y)).join('\n'); };
  let box = null;
  window.addEventListener('message', (e) => { if (e.data?.source === 'transnow') add(e.data); });
  function tone(sec) {
    const n = 48000 * sec, b = new DataView(new ArrayBuffer(44 + n * 2));
    const s = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
    s(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); s(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
    b.setUint32(24, 48000, true); b.setUint32(28, 96000, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); s(36, 'data'); b.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, 6000 * Math.sin(i * 440 * 2 * Math.PI / 48000), true);
    return new Blob([b], { type: 'audio/wav' });
  }
  async function run() {
    const t = performance.now();
    add({ status: await chrome.runtime.sendMessage({ type: 'status' }), ms: Math.round(performance.now() - t) });
    const a = new Audio(URL.createObjectURL(tone(1.5)));
    a.preservesPitch = true; a.playbackRate = 1.5;
    const s = performance.now();
    a.onended = () => add({ audio: 'ended', ms: Math.round(performance.now() - s), pitch: a.preservesPitch });
    a.onerror = () => add({ audio: 'error', message: a.error?.message });
    a.play().then(() => add({ audio: 'playing' }), (e) => add({ audio: 'blocked', message: String(e) }));
  }
  setInterval(() => {
    const p = document.getElementById('movie_player');
    if (!p || p.querySelector('#tn-probe')) return;
    const b = document.createElement('button');
    b.id = 'tn-probe'; b.textContent = 'TransNow thử'; b.style.cssText = 'position:absolute;top:12px;right:12px;z-index:9999;padding:8px';
    b.onclick = (e) => { e.stopPropagation(); add({ click: true, fullscreen: !!document.fullscreenElement }); run(); };
    box = document.createElement('pre'); box.style.cssText = 'position:absolute;top:50px;right:12px;z-index:9999;background:#000c;color:#fff;font-size:11px;max-width:60%;white-space:pre-wrap;pointer-events:none';
    p.append(b, box);
  }, 500);
})();
