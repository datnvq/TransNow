const { test, mock, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
for (const f of ['core/webvtt', 'core/tracks', 'sites/udemy/adapter']) require(`../../extension/${f}.js`);
const { TN } = globalThis;
const PAGE = fs.readFileSync(path.join(__dirname, '../../extension/sites/udemy/page.js'), 'utf8');
const VTT = (t) => `WEBVTT\n\n00:01.000 --> 00:02.000\n${t}\n`;
const API = (id) => `https://www.udemy.com/api-2.0/users/me/subscribed-courses/7/lectures/${id}/?fields[asset]=captions`;
const caption = (id, locale, source, extra) => ({ id, locale_id: locale, source, url: `https://vtt-c.udemycdn.com/${id}.vtt?Signature=x`, ...extra });

const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
const pass = async (ms) => { for (let i = 0; i < ms; i += 50) { mock.timers.tick(50); await flush(); } };
beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'setInterval'] }));
afterEach(() => mock.timers.reset());
const outcome = (promise) => { const o = { state: 'pending' }; promise.then((v) => { o.state = 'done'; o.value = v; }, (e) => { o.state = 'failed'; o.message = e.message; }); return o; };

function setup() {
  const listeners = []; const files = new Map(); const asked = [];
  class FakeXHR {
    constructor() { this.handlers = []; this.responseType = ''; }
    open(method, url) { this.url = url; }
    addEventListener(type, fn) { if (type === 'load') this.handlers.push(fn); }
    respond(value) { if (this.responseType === 'json') this.response = value; else this.responseText = JSON.stringify(value); this.handlers.forEach((fn) => fn.call(this)); }
  }
  const win = {
    location: { pathname: '/course/a/learn/lecture/11', href: 'https://www.udemy.com/course/a/learn/lecture/11' },
    addEventListener: (type, fn) => { if (type === 'message') listeners.push(fn); },
    postMessage: (data) => { for (const fn of [...listeners]) fn({ source: win, data }); },
    setInterval: (...a) => setInterval(...a), setTimeout: (...a) => setTimeout(...a), clearTimeout: (...a) => clearTimeout(...a),
    URL, XMLHttpRequest: FakeXHR,
    fetch: async (url) => { asked.push(String(url?.url ?? url)); const f = files.get(String(url?.url ?? url)); if (f instanceof Error) throw f; return new Response(f ?? '', { status: f === undefined ? 403 : 200 }); },
  };
  win.window = win;
  const player = { contains: (e) => e?.inPlayer };
  const video = { closest: () => player, parentElement: player };
  win.document = { fullscreenElement: null, querySelector: (q) => (/video$/.test(q) ? win.video : null) };
  win.video = video;
  new Function('window', PAGE)(win);
  const adapter = TN.createAdapter(win);
  const open = async (id, captions) => { files.set(API(id), JSON.stringify({ id, asset: { captions } })); return win.fetch(API(id)); };
  const go = (id) => { win.location.pathname = id ? `/course/a/learn/lecture/${id}` : '/course/a/'; };
  return { win, adapter, files, asked, open, go, video, player };
}

test('lấy danh sách phụ đề từ câu trả lời trang đã nhận', async () => {
  const { adapter, open } = setup(); await pass(300);
  assert.deepEqual(adapter.state(), { videoId: '11', ad: false, tracks: null });
  let changes = 0; adapter.onChange(() => changes++);
  const reply = await open(11, [caption(1, 'pt_BR', 'auto'), caption(2, 'en_US', 'auto'), caption(3, 'vi_VN', 'manual'), { id: 4, locale_id: 'fr_FR' }]);
  assert.equal((await reply.json()).id, 11, 'trang vẫn nhận đủ');
  await pass(300);
  assert.deepEqual(adapter.state().tracks, [
    { id: '1', lang: 'pt-BR', kind: 'auto' }, { id: '2', lang: 'en-US', kind: 'auto' }, { id: '3', lang: 'vi-VN', kind: 'manual' }]);
  assert.equal(changes, 1);
  assert.equal(TN.pickTrack(adapter.state().tracks).id, '3');
  assert.deepEqual([adapter.site, adapter.defaultStyle, adapter.audio], ['udemy', 'course', undefined]);
});

test('bài tải trước không lẫn vào bài đang xem; quay lại bài cũ vẫn còn danh sách', async () => {
  const { adapter, open, go } = setup(); await pass(300);
  await open(12, [caption(5, 'en_US', 'auto')]); await pass(300);
  assert.equal(adapter.state().tracks, null);
  await open(11, []); await pass(300);
  assert.deepEqual(adapter.state().tracks, []);
  go(12); await pass(300);
  assert.deepEqual([adapter.state().videoId, adapter.state().tracks[0].id], ['12', '5']);
  go(11); await pass(300);
  assert.deepEqual(adapter.state().tracks, []);
  go(null); await pass(300);
  assert.deepEqual([adapter.state().videoId, adapter.state().tracks], [null, null]);
});

test('câu trả lời không có danh sách phụ đề, hỏng hoặc của địa chỉ khác thì bỏ qua', async () => {
  const { adapter, win, files } = setup(); await pass(300);
  const reply = async (url, body) => { files.set(url, body); await win.fetch(url); };
  await reply(API(11), JSON.stringify({ asset: { id: 1 } }));
  await reply(API(11), 'không phải json');
  await reply('https://www.udemy.com/api-2.0/courses/7/', JSON.stringify({ asset: { captions: [caption(1, 'en_US', 'auto')] } }));
  await pass(300);
  assert.equal(adapter.state().tracks, null);
  for (const responseType of ['', 'json']) {
    const x = new win.XMLHttpRequest(); x.responseType = responseType; x.open('GET', API(11));
    x.respond({ asset: { captions: [caption(responseType ? 8 : 7, 'en_US', 'auto')] } }); await pass(300);
    assert.equal(adapter.state().tracks[0].id, responseType ? '8' : '7');
  }
});

test('tải file phụ đề của đúng bài', async () => {
  const { adapter, open, files, asked } = setup(); await open(11, [caption(2, 'en_US', 'auto')]); await pass(300);
  files.set(caption(2).url, VTT('Hello.'));
  const r = outcome(adapter.loadTrack(adapter.state().tracks[0])); await pass(200);
  assert.deepEqual(r.value, { lines: [{ startMs: 1000, endMs: 2000, text: 'Hello.' }], words: null });
  assert.equal(asked.filter((u) => /vtt/.test(u)).length, 1);
});

test('địa chỉ hết hạn, mất mạng hoặc file rỗng thì báo hỏng ngay', async () => {
  const { adapter, open, files } = setup(); await open(11, [caption(2, 'en_US', 'auto')]); await pass(300);
  for (const file of [undefined, new Error('mạng'), '', '<html>']) {
    if (file === undefined) files.delete(caption(2).url); else files.set(caption(2).url, file);
    const r = outcome(adapter.loadTrack(adapter.state().tracks[0])); await pass(200);
    assert.equal(r.state, 'failed', String(file));
  }
});

test('đổi bài hoặc tắt khi file đang tải: kết quả cũ bị bỏ', async () => {
  const { adapter, open, go, files } = setup(); await open(11, [caption(2, 'en_US', 'auto')]); await open(12, [caption(3, 'en_US', 'auto')]); await pass(300);
  files.set(caption(2).url, VTT('Cũ.')); files.set(caption(3).url, VTT('Mới.'));
  const old = outcome(adapter.loadTrack(adapter.state().tracks[0]));
  go(12); mock.timers.tick(300);
  const next = outcome(adapter.loadTrack({ id: '3', lang: 'en-US', kind: 'auto' })); await pass(300);
  assert.deepEqual([old.state, next.value.lines[0].text], ['failed', 'Mới.']);
  const stopped = outcome(adapter.loadTrack({ id: '3', lang: 'en-US', kind: 'auto' })); adapter.restoreCaptions(); await pass(200);
  assert.equal(stopped.state, 'failed');
});

test('bảng nằm trong khung trình phát, kể cả khi toàn màn hình', async () => {
  const { adapter, win, player } = setup();
  assert.equal(adapter.mountPoint(), player);
  const outer = { contains: () => true }; win.document.fullscreenElement = outer;
  assert.equal(adapter.mountPoint(), player);
  const inner = { inPlayer: true, contains: (e) => e === win.video }; win.document.fullscreenElement = inner;
  assert.equal(adapter.mountPoint(), inner);
  win.video = null;
  assert.equal(adapter.mountPoint(), null);
});
