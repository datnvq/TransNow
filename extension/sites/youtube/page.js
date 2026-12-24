// Chạy trong chính trang YouTube (MAIN world), trước mọi mã của trang.
// Địa chỉ phụ đề đòi token chỉ trình phát mới có, nên ta đọc lại phản hồi mà trình phát nhận.
(() => {
  const POLL_MS = 250;
  const RETRY_MS = 3000;

  const send = (message) => window.postMessage({ source: 'transnow', ...message }, '*');
  const isCaption = (url) => String(url).includes('/api/timedtext');
  const quietly = (fn) => { try { return fn(); } catch { return undefined; } };

  const keyOf = (url) => {
    const q = new window.URL(url, window.location.href).searchParams;
    if (q.get('tlang')) return null;
    return ['v', 'lang', 'kind', 'name'].map((k) => q.get(k) ?? '').join('|');
  };

  const captured = new Map();
  const keep = (url, text) => {
    const key = keyOf(url);
    if (key && text) captured.set(key, text);
  };

  const originalFetch = window.fetch;
  window.fetch = async function (...args) {
    const response = await originalFetch.apply(this, args);
    quietly(() => {
      const url = args[0]?.url ?? String(args[0]);
      if (isCaption(url)) response.clone().text().then((text) => keep(url, text)).catch(() => {});
    });
    return response;
  };

  const textOf = (xhr) => {
    if (xhr.responseType === '' || xhr.responseType === 'text') return xhr.responseText;
    if (xhr.responseType === 'json') return JSON.stringify(xhr.response);
    if (xhr.responseType === 'arraybuffer') return new TextDecoder().decode(xhr.response);
    return '';
  };
  const originalOpen = window.XMLHttpRequest.prototype.open;
  window.XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    quietly(() => {
      if (isCaption(url)) this.addEventListener('load', () => quietly(() => keep(String(url), textOf(this))));
    });
    return originalOpen.call(this, method, url, ...rest);
  };

  const player = () => window.document.getElementById('movie_player');
  const ccButton = () => window.document.querySelector('.ytp-subtitles-button');
  const ccIsOn = () => ccButton()?.getAttribute('aria-pressed') === 'true';

  // Mã video lấy từ địa chỉ trang: lúc quảng cáo, trình phát có thể trả mã của quảng cáo.
  const currentVideo = () => (window.location.pathname === '/watch'
    ? new window.URLSearchParams(window.location.search).get('v') : null);

  let tracks = null; // null: chưa biết. []: chắc chắn không có.
  const readTracks = (videoId) => {
    const response = player()?.getPlayerResponse?.();
    if (!videoId || response?.videoDetails?.videoId !== videoId) return null;
    const list = response.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
    return list.map((t) => ({
      id: t.vssId, lang: t.languageCode, kind: t.kind === 'asr' ? 'auto' : 'manual', key: keyOf(t.baseUrl),
    }));
  };

  let wanted = null; // {videoId, trackId, triedAt}
  let before = null; // CC của người xem trước khi ta đụng vào

  const chooseTrack = (track) => {
    const p = player();
    const list = p.getOption('captions', 'tracklist');
    if (!list?.length) {
      p.loadModule('captions');
      return false;
    }
    before ??= { on: ccIsOn(), track: p.getOption('captions', 'track') };
    const same = (t) => t.languageCode === track.lang && (t.kind === 'asr') === (track.kind === 'auto');
    // Track đang được chọn sẵn thì trình phát không tải lại, nên bỏ chọn trước.
    if (same(p.getOption('captions', 'track') ?? {})) p.setOption('captions', 'track', {});
    p.setOption('captions', 'track', list.find(same) ?? { languageCode: track.lang });
    return true;
  };

  const restore = () => {
    wanted = null;
    if (!before) return;
    const { on, track } = before;
    before = null;
    if (on && track?.languageCode) player()?.setOption('captions', 'track', track);
    else if (!on && ccIsOn()) ccButton().click();
  };

  const serveWanted = (videoId, ad) => {
    if (!wanted) return;
    if (wanted.videoId !== videoId) { wanted = null; return; }
    const track = tracks?.find((t) => t.id === wanted.trackId);
    if (!track) return;
    const text = captured.get(track.key);
    if (text) {
      send({ type: 'caption', videoId, trackId: track.id, body: text });
      wanted = null;
      return;
    }
    wanted.waited += POLL_MS;
    if (ad || wanted.waited < RETRY_MS) return;
    if (chooseTrack(track)) wanted.waited = 0;
  };

  let lastState = '';
  let lastVideo = null;
  const poll = () => {
    const videoId = currentVideo();
    if (videoId !== lastVideo) {
      lastVideo = videoId;
      for (const key of captured.keys()) if (!key.startsWith(`${videoId}|`)) captured.delete(key);
    }
    const ad = Boolean(player()?.classList.contains('ad-showing'));
    tracks = readTracks(videoId);
    const state = { type: 'state', videoId, ad, tracks: tracks?.map(({ id, lang, kind }) => ({ id, lang, kind })) ?? null };
    const text = JSON.stringify(state);
    if (text !== lastState) { lastState = text; send(state); }
    serveWanted(videoId, ad);
  };

  window.addEventListener('message', (event) => {
    if (event.source !== window || event.data?.source !== 'transnow') return;
    const { type, videoId, trackId } = event.data;
    if (type === 'hello') lastState = '';
    if (type === 'load') wanted = { videoId, trackId, waited: RETRY_MS };
    if (type === 'restore') quietly(restore);
  });
  window.setInterval(() => quietly(poll), POLL_MS);
})();
