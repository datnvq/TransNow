// Chạy trong chính trang (MAIN world), trước mọi mã của trang.
// Giữ bản sao phần tiếng mà trình phát đã đưa vào bộ đệm, để nghe trước chỗ đang xem.
// Tiếng chỉ nằm trong bộ nhớ, và mất khi trình phát bỏ nó khỏi bộ đệm.
(() => {
  const POLL_MS = 250;
  const RATE = 16000;
  const BLOCK_MS = 20;
  const JOIN_MS = 100; // hai khối cách nhau ít hơn thế này là liền nhau
  const SETTLE_MS = 5000; // trình phát cần chút thời gian mới ghi nhận khối vừa đưa vào
  const MAX_ELEMENT = 50e6;
  const DECODED = 4;

  const EBML = 0x1a45dfa3;
  const SEGMENT = 0x18538067;
  const CLUSTER = 0x1f43b675;

  const page = window;
  const { createObjectURL } = page.URL;
  const { addSourceBuffer } = page.MediaSource?.prototype ?? {};
  const { appendBuffer, abort } = page.SourceBuffer?.prototype ?? {};
  const Offline = page.OfflineAudioContext;
  if (!addSourceBuffer || !Offline) return;
  const quietly = (fn) => { try { return fn(); } catch { return undefined; } };
  const send = (message, transfer) => page.postMessage({ source: 'transnow', ...message }, '*', transfer);

  const join = (a, b) => {
    const out = new Uint8Array(a.length + b.length);
    out.set(a);
    out.set(b, a.length);
    return out;
  };

  // Một phần tử EBML: mã, độ dài phần thân và phần thân bắt đầu ở đâu. null: chưa đủ dữ liệu.
  const element = (u, at) => {
    const width = (byte) => Math.clz32(byte) - 23;
    if (at >= u.length) return null;
    const idWidth = width(u[at]);
    if (idWidth > 4) throw new Error('không phải WebM');
    const sizeAt = at + idWidth;
    if (sizeAt >= u.length) return null;
    const sizeWidth = width(u[sizeAt]);
    if (sizeWidth > 8) throw new Error('không phải WebM');
    if (sizeAt + sizeWidth > u.length) return null;
    let id = 0;
    for (let i = at; i < sizeAt; i++) id = id * 256 + u[i];
    let size = u[sizeAt] & (0xff >> sizeWidth);
    let open = size === 0xff >> sizeWidth;
    for (let i = 1; i < sizeWidth; i++) {
      size = size * 256 + u[sizeAt + i];
      open &&= u[sizeAt + i] === 0xff;
    }
    return { id, size, open, body: sizeAt + sizeWidth };
  };

  const number = (u, from, size) => u.subarray(from, from + size).reduce((n, byte) => n * 256 + byte, 0);

  const checkScale = (u, info) => {
    for (let at = info.body, e; at < info.body + info.size && (e = element(u, at)); at = e.body + e.size) {
      if (e.id === 0x2ad7b1 && number(u, e.body, e.size) !== 1e6) throw new Error('mốc giờ không phải mili giây');
    }
  };

  const timesOf = (u, cluster) => {
    let base = 0;
    let last = 0;
    for (let at = cluster.body, e; at < cluster.body + cluster.size && (e = element(u, at)); at = e.body + e.size) {
      if (e.id === 0xe7) base = number(u, e.body, e.size);
      const block = e.id === 0xa0 ? element(u, e.body) : e;
      if (block.id !== 0xa3 && block.id !== 0xa1) continue;
      const time = block.body + 1; // sau số hiệu track, luôn một byte
      last = Math.max(last, ((u[time] << 24) >> 16) | u[time + 1]);
    }
    return [base, base + last + BLOCK_MS];
  };

  const reset = (track) => { track.rest = new Uint8Array(0); };

  const cut = (track, bytes) => {
    if (bytes.length >= 4 && number(bytes, 0, 4) === EBML) {
      reset(track);
      track.head = new Uint8Array(0);
      track.bad = false;
    }
    if (track.bad) return;
    track.rest = join(track.rest, bytes);
    for (let e; (e = element(track.rest, 0)); ) {
      const { rest } = track;
      if (e.id === SEGMENT) {
        track.head = join(track.head, rest.subarray(0, e.body));
        track.rest = rest.slice(e.body);
        continue;
      }
      if (e.open || e.size > MAX_ELEMENT) throw new Error('khối không ghi độ dài');
      const end = e.body + e.size;
      if (end > rest.length) return;
      if (e.id === CLUSTER) {
        if (!track.head) throw new Error('thiếu phần đầu');
        const offset = track.buffer.timestampOffset * 1000;
        const [fromMs, toMs] = timesOf(rest, e).map((ms) => Math.round(ms + offset));
        track.pieces = track.pieces.filter((p) => p.fromMs !== fromMs);
        track.pieces.push({ head: track.head, bytes: rest.slice(0, end), fromMs, toMs, at: Date.now() });
      } else {
        if (e.id === 0x1549a966) checkScale(rest, e);
        if (!track.pieces.some((p) => p.head === track.head)) track.head = join(track.head, rest.subarray(0, end));
      }
      track.rest = rest.slice(end);
    }
  };

  const urls = new WeakMap(); // MediaSource -> địa chỉ blob
  const lockedUrls = new Set();
  let tracks = []; // {source, buffer, head, rest, pieces, bad}

  page.URL.createObjectURL = function (object) {
    const url = createObjectURL.apply(this, arguments);
    quietly(() => { if (object instanceof page.MediaSource) urls.set(object, url); });
    return url;
  };

  page.MediaSource.prototype.addSourceBuffer = function (type) {
    const buffer = addSourceBuffer.apply(this, arguments);
    quietly(() => {
      if (!/^audio\//i.test(type)) return;
      const track = { source: this, buffer, head: null, pieces: [], bad: !/^audio\/webm/i.test(type) };
      reset(track);
      tracks = tracks.filter((t) => t.source.readyState !== 'closed');
      tracks.push(track);
    });
    return buffer;
  };

  const trackOf = (buffer) => tracks.find((t) => t.buffer === buffer);

  // Gọi hàm gốc trước: trình phát từ chối (bộ đệm đầy) thì trang sẽ đưa lại đúng khối đó.
  page.SourceBuffer.prototype.appendBuffer = function (data) {
    const result = appendBuffer.apply(this, arguments);
    quietly(() => {
      const track = trackOf(this);
      if (!track || lockedUrls.has(urls.get(track.source))) return;
      const bytes = ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : new Uint8Array(data);
      try {
        cut(track, bytes);
      } catch {
        track.bad = true;
        reset(track);
      }
    });
    return result;
  };

  page.SourceBuffer.prototype.abort = function () {
    quietly(() => { const track = trackOf(this); if (track) reset(track); });
    return abort.apply(this, arguments);
  };

  const lock = (video) => {
    const url = video?.currentSrc || video?.src;
    if (!url || lockedUrls.has(url)) return;
    lockedUrls.add(url);
    tracks = tracks.filter((t) => urls.get(t.source) !== url);
    decoded = [];
  };
  page.document.addEventListener('encrypted', (event) => quietly(() => lock(event.target)), true);

  let selector = null;
  let lastState = '';
  let decoded = []; // [{piece, samples}], vài khối gần nhất

  const look = () => {
    const video = page.document.querySelector(selector);
    if (video?.mediaKeys) lock(video);
    const url = video?.currentSrc || video?.src;
    const track = url ? tracks.findLast((t) => urls.get(t.source) === url) : undefined;
    return { url: url || '', video, track, locked: lockedUrls.has(url) };
  };

  const prune = (track) => {
    const { buffered } = track.buffer; // ném lỗi khi trình phát đã bỏ luồng này
    const kept = Array.from({ length: buffered.length }, (_, i) => [buffered.start(i) * 1000, buffered.end(i) * 1000]);
    track.pieces = track.pieces.filter((p) => Date.now() - p.at < SETTLE_MS || kept.some(([a, b]) => p.fromMs < b && p.toMs > a));
  };

  const rangesOf = (track) => {
    const ranges = [];
    for (const { fromMs, toMs } of [...track.pieces].sort((a, b) => a.fromMs - b.fromMs)) {
      const last = ranges.at(-1);
      if (last && fromMs <= last[1] + JOIN_MS) last[1] = Math.max(last[1], toMs);
      else ranges.push([fromMs, toMs]);
    }
    return ranges;
  };

  const poll = () => {
    tracks = tracks.filter((t) => t.source.readyState !== 'closed');
    for (const t of tracks) quietly(() => prune(t));
    if (selector === null) return;
    const { url, video, track, locked } = look();
    const ranges = track ? rangesOf(track) : [];
    // Tiếng có thể hết sớm hơn hình; đã đưa hết thì chỗ hết tiếng là chỗ cuối.
    const ended = track?.source.readyState === 'ended' && ranges.length;
    const endMs = ended ? ranges.at(-1)[1] : (video?.duration || Infinity) * 1000;
    const state = { type: 'audio:state', key: url, ranges, endMs, locked, supported: !track?.bad };
    const text = JSON.stringify(state);
    if (text !== lastState) { lastState = text; send(state); }
  };

  const samplesOf = async (piece) => {
    const saved = decoded.find((d) => d.piece === piece);
    if (saved) return saved.samples;
    const audio = await new Offline(1, RATE, RATE).decodeAudioData(join(piece.head, piece.bytes).buffer);
    const samples = audio.getChannelData(0);
    decoded = [...decoded, { piece, samples }].slice(-DECODED);
    return samples;
  };

  const read = async (key, fromMs, toMs) => {
    const { url, track, locked } = look();
    if (locked || !track || url !== key) return null;
    const pieces = track.pieces.filter((p) => p.fromMs < toMs && p.toMs > fromMs);
    if (!pieces.length) return null;
    const out = new Int16Array(Math.round((toMs - fromMs) * RATE / 1000));
    for (const piece of pieces) {
      const samples = await samplesOf(piece);
      const at = Math.round((piece.fromMs - fromMs) * RATE / 1000);
      for (let i = Math.max(0, -at); i < samples.length && at + i < out.length; i++) {
        out[at + i] = Math.max(-1, Math.min(1, samples[i])) * 32767;
      }
    }
    return look().locked || look().url !== key ? null : out.buffer;
  };

  page.addEventListener('message', (event) => {
    if (event.source !== page || event.data?.source !== 'transnow') return;
    const { type, token, key, fromMs, toMs } = event.data;
    if (type === 'audio:on') { selector = event.data.selector; lastState = ''; }
    if (type === 'audio:off') { selector = null; decoded = []; }
    if (type === 'audio:want') {
      read(key, fromMs, toMs).catch(() => null).then((pcm) => send({ type: 'audio', token, pcm }, pcm ? [pcm] : []));
    }
  });
  page.setInterval(() => quietly(poll), POLL_MS);
})();
