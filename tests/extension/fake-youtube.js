// Trang YouTube giả: đủ những gì page.js và adapter.js chạm tới.
const fs = require('node:fs');
const path = require('node:path');
const PAGE = fs.readFileSync(path.join(__dirname, '../../extension/sites/youtube/page.js'), 'utf8');

const captionUrl = (v, lang, extra = '') => `https://www.youtube.com/api/timedtext?v=${v}&lang=${lang}${extra}`;
const body = (text) => JSON.stringify({ events: [{ tStartMs: 1000, dDurationMs: 1000, segs: [{ utf8: text }] }] });

function fakeYouTube({ videoId = 'V1', tracks = [['vi', ''], ['en', '']], ccOn = false, answer = true } = {}) {
  const listeners = [];
  const player = { ad: false, loaded: videoId, tracks, ccOn, track: ccOn ? { languageCode: 'en' } : {}, moduleLoaded: ccOn, selections: [] };
  class FakeXHR {
    constructor() { this.handlers = []; this.responseType = ''; }
    open(method, url) { this.url = url; }
    addEventListener(type, fn) { if (type === 'load') this.handlers.push(fn); }
    respond(text) { this.responseText = text; this.handlers.forEach((fn) => fn.call(this)); }
  }
  const win = {
    location: { href: `https://www.youtube.com/watch?v=${videoId}`, pathname: '/watch', search: `?v=${videoId}` },
    addEventListener: (type, fn) => { if (type === 'message') listeners.push(fn); },
    postMessage: (data) => { for (const fn of [...listeners]) fn({ source: win, data }); },
    setInterval: (...a) => setInterval(...a), clearInterval: (...a) => clearInterval(...a),
    setTimeout: (...a) => setTimeout(...a), clearTimeout: (...a) => clearTimeout(...a),
    URL, URLSearchParams, XMLHttpRequest: FakeXHR,
    fetch: async (url) => new Response(win.nextFetch ?? '', { status: 200, headers: { 'x-url': String(url) } }),
  };
  const request = (v, lang, text, extra) => { const x = new win.XMLHttpRequest(); x.open('GET', captionUrl(v, lang, extra)); x.respond(text); return x; };
  const movie = {
    classList: { contains: (c) => c === 'ad-showing' && player.ad },
    getPlayerResponse: () => ({
      videoDetails: { videoId: player.loaded },
      captions: player.tracks.length ? { playerCaptionsTracklistRenderer: { captionTracks: player.tracks.map(([lang, kind]) => ({
        languageCode: lang, kind: kind || undefined, vssId: `${kind ? 'a' : ''}.${lang}`, baseUrl: captionUrl(player.loaded, lang, kind ? `&kind=${kind}` : '') })) } } : undefined,
    }),
    loadModule: () => { player.moduleLoaded = true; },
    // Như trình phát thật: không xin includeAsr thì danh sách thiếu phụ đề tự động.
    getOption: (m, name, opts) => (name === 'track' ? player.track : player.moduleLoaded
      ? player.tracks.filter(([, kind]) => kind !== 'asr' || opts?.includeAsr).map(([languageCode, kind]) => ({ languageCode, kind })) : undefined),
    setOption: (m, name, t) => {
      player.track = t; player.ccOn = Boolean(t.languageCode); player.selections.push(t.languageCode ?? null);
      if (t.languageCode && answer) request(player.loaded, t.languageCode, body(`${player.loaded}-${t.languageCode}`), t.kind ? `&kind=${t.kind}` : '');
    },
  };
  const button = { getAttribute: () => String(player.ccOn), click: () => { player.ccOn = !player.ccOn; } };
  const video = {};
  win.document = {
    getElementById: (id) => (id === 'movie_player' ? movie : null),
    querySelector: (q) => (q.includes('subtitles-button') ? button : q.includes('video') ? video : null),
  };
  win.window = win;
  return {
    win, player, request, movie, video,
    install: () => new Function('window', PAGE)(win),
    go: (v, list) => { win.location.href = `https://www.youtube.com/watch?v=${v}`; win.location.search = `?v=${v}`; player.pendingLoad = () => { player.loaded = v; if (list) player.tracks = list; }; },
  };
}
module.exports = { fakeYouTube, body, captionUrl };
