const test = require('node:test');
const assert = require('node:assert/strict');

let listener;
globalThis.chrome = { runtime: { onMessage: { addListener: (fn) => { listener = fn; } } } };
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
