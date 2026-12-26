const test = require('node:test');
const assert = require('node:assert/strict');

let listener; let onCommand; const toTabs = [];
let reloads = 0; const stored = {};
globalThis.chrome = {
  runtime: { onMessage: { addListener: (fn) => { listener = fn; } }, getManifest: () => ({ version: '1.0.0' }), reload: () => { reloads++; } },
  commands: { onCommand: { addListener: (fn) => { onCommand = fn; } } },
  tabs: { sendMessage: async (id, message) => { toTabs.push([id, message]); if (id === 9) throw new Error('Could not establish connection'); } },
  storage: { local: { get: async (key) => ({ [key]: stored[key] }), set: async (values) => { Object.assign(stored, values); } } },
};
require('../../extension/background.js');
const ask = (message) => new Promise((resolve) => { assert.equal(listener(message, {}, resolve), true); });
const speakWith = (response) => { globalThis.fetch = async () => response(); return ask({ type: 'speak', text: 'a', voice: 'b' }); };

test('phân biệt câu bị từ chối, giọng chưa dùng được và chương trình tắt', async () => {
  assert.deepEqual(await speakWith(() => new Response('', { status: 400 })), { ok: false, error: 'voice' });
  assert.deepEqual(await speakWith(() => new Response('', { status: 503 })), { ok: false, error: 'unavailable' });
  assert.deepEqual(await speakWith(() => { throw new TypeError('Failed to fetch'); }), { ok: false, error: 'offline' });
});

test('âm thanh về trang dạng base64', async () => {
  const reply = await speakWith(() => new Response('RIFF', { headers: { 'x-tn-engine': 'vieneu' } }));
  assert.deepEqual(reply, { ok: true, wavBase64: 'UklGRg==', engine: 'vieneu' });
});

test('dịch: chuyển nguyên yêu cầu, phân biệt các lỗi', async () => {
  const request = { site: 'web', sentences: [{ id: 1, text: 'a', ms: 5 }] };
  let sent;
  const translate = (response) => { globalThis.fetch = async (url, options) => { sent = [url, JSON.parse(options.body)]; return response(); }; return ask({ type: 'translate', request }); };
  const good = { translations: [{ id: 1, text: 'b' }], failed: [] };
  assert.deepEqual(await translate(() => Response.json(good)), { ok: true, ...good });
  assert.deepEqual(sent, ['http://127.0.0.1:8765/translate', request]);
  assert.deepEqual(await translate(() => new Response('', { status: 503 })), { ok: false, error: 'unavailable' });
  assert.deepEqual(await translate(() => new Response('', { status: 400 })), { ok: false, error: 'rejected' });
});

test('chương trình bị treo thì coi như đã tắt, sau thời gian hợp lý', async (t) => {
  const waits = [];
  t.mock.method(AbortSignal, 'timeout', (ms) => { waits.push(ms); return AbortSignal.abort(new DOMException('', 'TimeoutError')); });
  globalThis.fetch = async (url, { signal }) => { signal.throwIfAborted(); };
  for (const message of [{ type: 'status' }, { type: 'speak', text: 'a' }]) assert.deepEqual(await ask(message), { ok: false, error: 'offline' });
  // Dịch quá lâu thì bỏ lô đó: chương trình vẫn đang chạy, và gửi lại chỉ lặp mãi.
  assert.deepEqual(await ask({ type: 'translate', request: {} }), { ok: false, error: 'rejected' });
  assert.deepEqual(waits, [5000, 40000, 28000]);
});

test('nghe: gửi byte thô, phân biệt các lỗi', async () => {
  let sent;
  const listen = (response) => { globalThis.fetch = async (url, options) => { sent = [url, options]; return response(); }; return ask({ type: 'listen', pcmBase64: 'AAH/fw==' }); };
  const good = { words: [{ text: 'hi', ms: 5 }], english: true };
  assert.deepEqual(await listen(() => Response.json(good)), { ok: true, ...good });
  assert.equal(sent[0], 'http://127.0.0.1:8765/listen');
  assert.equal(sent[1].headers['content-type'], 'application/octet-stream');
  assert.deepEqual([...sent[1].body], [0, 1, 255, 127]);
  assert.deepEqual(await listen(() => new Response('', { status: 503 })), { ok: false, error: 'unavailable' });
  assert.deepEqual(await listen(() => new Response('', { status: 400 })), { ok: false, error: 'rejected' });
  assert.deepEqual(await listen(() => { throw new DOMException('', 'TimeoutError'); }), { ok: false, error: 'slow' });
  assert.deepEqual(await listen(() => { throw new TypeError(''); }), { ok: false, error: 'offline' });
});

test('thư mục có bản khác thì tự tải lại, mỗi bản chỉ thử một lần', async () => {
  const statusFrom = async (extension) => {
    globalThis.fetch = async () => Response.json({ ready: true, extension });
    assert.equal((await ask({ type: 'status' })).ok, true);
    await new Promise((r) => setTimeout(r, 5));
    return reloads;
  };
  assert.equal(await statusFrom('1.0.0'), 0);
  assert.equal(await statusFrom(undefined), 0); // chương trình bản cũ
  assert.equal(await statusFrom(null), 0);
  assert.equal(await statusFrom('1.1.0'), 1);
  assert.equal(await statusFrom('1.1.0'), 1); // tải lại rồi mà vẫn khác: không lặp mãi
  assert.equal(await statusFrom('1.2.0'), 2);
});

test('cho chương trình biết phiên bản tiện ích đang chạy', async () => {
  let sent;
  globalThis.fetch = async (url, options) => { sent = JSON.parse(options.body); return Response.json({ ready: true }); };
  await ask({ type: 'status' });
  assert.deepEqual(sent, { version: '1.0.0' });
});

test('báo cho chương trình khi mở video hoặc bảng', async () => {
  let sent;
  globalThis.fetch = async (url, options) => { sent = [url, JSON.parse(options.body)]; return Response.json({ ok: true }); };
  assert.deepEqual(await ask({ type: 'opened', event: 'video', need: 'listen' }), { ok: true });
  assert.deepEqual(sent, ['http://127.0.0.1:8765/opened', { event: 'video', need: 'listen' }]);
  globalThis.fetch = async () => { throw new TypeError(''); };
  assert.deepEqual(await ask({ type: 'opened', event: 'video', need: 'listen' }), { ok: false, error: 'offline' });
});

test('phím tắt báo cho thẻ đang xem; trang không có TransNow thì thôi', async () => {
  await onCommand('toggle', { id: 4 });
  await onCommand('toggle', { id: 9 });
  await onCommand('toggle', undefined);
  await onCommand('la', { id: 4 });
  assert.deepEqual(toTabs, [[4, { type: 'toggle' }], [9, { type: 'toggle' }]]);
});
