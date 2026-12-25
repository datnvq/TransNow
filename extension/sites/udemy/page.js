// Chạy trong chính trang Udemy (MAIN world), trước mọi mã của trang.
// Trang nhận sẵn danh sách phụ đề khi mở bài học; ta đọc lại câu trả lời đó rồi tải file phụ đề đã chọn.
// Không đụng tới hình, tiếng hay khóa giải mã.
(() => {
  const POLL_MS = 250;
  const LECTURE_API = /\/api-2\.0\/users\/me\/subscribed-courses\/\d+\/lectures\/(\d+)\//;

  const send = (message) => window.postMessage({ source: 'transnow', ...message }, '*');
  const quietly = (fn) => { try { return fn(); } catch { return undefined; } };

  const lectures = new Map(); // bài học -> danh sách phụ đề. Không có: chưa biết.
  const note = (url, reply) => {
    const lecture = LECTURE_API.exec(url)?.[1];
    const captions = reply?.asset?.captions;
    if (!lecture || !Array.isArray(captions)) return;
    lectures.set(lecture, captions
      .filter((c) => c?.url && c.locale_id)
      .map((c) => ({ id: String(c.id), lang: c.locale_id.replace('_', '-'), kind: c.source === 'auto' ? 'auto' : 'manual', url: c.url })));
  };

  const originalFetch = window.fetch;
  window.fetch = async function (...args) {
    const response = await originalFetch.apply(this, args);
    quietly(() => {
      const url = args[0]?.url ?? String(args[0]);
      if (LECTURE_API.test(url)) response.clone().json().then((reply) => note(url, reply)).catch(() => {});
    });
    return response;
  };
  const originalOpen = window.XMLHttpRequest.prototype.open;
  window.XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    quietly(() => {
      if (!LECTURE_API.test(url)) return;
      this.addEventListener('load', () => quietly(() => note(String(url), this.responseType === 'json' ? this.response : JSON.parse(this.responseText))));
    });
    return originalOpen.call(this, method, url, ...rest);
  };

  const currentLecture = () => /\/learn\/lecture\/(\d+)/.exec(window.location.pathname)?.[1] ?? null;

  const load = async (videoId, trackId) => {
    const track = lectures.get(videoId)?.find((t) => t.id === trackId);
    let body = null;
    try {
      const response = await originalFetch.call(window, track.url);
      if (response.ok) body = await response.text();
    } catch { /* báo hỏng bên dưới */ }
    send({ type: 'caption', videoId, trackId, body });
  };

  let lastState = '';
  const poll = () => {
    const videoId = currentLecture();
    const tracks = lectures.get(videoId)?.map(({ id, lang, kind }) => ({ id, lang, kind })) ?? null;
    const state = { type: 'state', videoId, ad: false, tracks };
    const text = JSON.stringify(state);
    if (text !== lastState) { lastState = text; send(state); }
  };

  window.addEventListener('message', (event) => {
    if (event.source !== window || event.data?.source !== 'transnow') return;
    const { type, videoId, trackId } = event.data;
    if (type === 'hello') lastState = '';
    if (type === 'load') load(videoId, trackId);
  });
  window.setInterval(() => quietly(poll), POLL_MS);
})();
