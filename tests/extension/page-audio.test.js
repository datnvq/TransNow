const { test, mock } = require('node:test');
const assert = require('node:assert/strict');
require('../../extension/core/page-audio.js');
const { TN } = globalThis;
const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

function setup() {
  const sent = []; const listeners = [];
  const win = { addEventListener: (t, fn) => listeners.push(fn), postMessage: (d) => sent.push(d), setTimeout: (...a) => setTimeout(...a), clearTimeout: (...a) => clearTimeout(...a) };
  const audio = TN.createPageAudio(win, '#v');
  const receive = (data, source = win) => listeners.forEach((fn) => fn({ source, data: { source: 'transnow', ...data } }));
  return { win, sent, audio, receive, wants: () => sent.filter((m) => m.type === 'audio:want') };
}
const outcome = (p) => { const o = {}; p.then((v) => { o.value = v; }, (e) => { o.error = e.message; }); return o; };

test('bật, tắt và trạng thái', () => {
  const { audio, sent, receive } = setup();
  const empty = { key: '', ranges: [], endMs: Infinity, locked: false, supported: true };
  assert.deepEqual(audio.state(), empty);
  audio.start();
  assert.deepEqual(sent, [{ source: 'transnow', type: 'audio:on', selector: '#v' }]);
  const state = { key: 'k', ranges: [[0, 5]], endMs: 9, locked: false, supported: true };
  receive({ type: 'audio:state', ...state }, {});
  assert.deepEqual(audio.state(), empty, 'tin từ cửa sổ khác bị bỏ');
  receive({ type: 'audio:state', ...state });
  assert.deepEqual(audio.state(), state);
  audio.stop();
  assert.equal(sent.at(-1).type, 'audio:off');
  assert.deepEqual(audio.state(), empty);
});
test('chỉ nhận tiếng đúng lượt, đổi sang base64 không mất byte', async () => {
  const { audio, receive, wants } = setup(); audio.start();
  const got = outcome(audio.read(10, 20, 'k'));
  const { token, key, fromMs, toMs } = wants()[0];
  assert.deepEqual([key, fromMs, toMs], ['k', 10, 20]);
  receive({ type: 'audio', token: token + 1, pcm: new ArrayBuffer(2) }); await flush();
  assert.deepEqual(got, {});
  const pcm = Int16Array.from({ length: 40000 }, (_, i) => i * 7);
  receive({ type: 'audio', token, pcm: pcm.buffer }); await flush();
  assert.deepEqual(Buffer.from(got.value, 'base64'), Buffer.from(pcm.buffer));
});
test('không có tiếng, quá 5 giây hoặc bị tắt thì báo hỏng', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const { audio, receive, wants } = setup(); audio.start();
  const none = outcome(audio.read(0, 1)); receive({ type: 'audio', token: wants()[0].token, pcm: null }); await flush();
  const late = outcome(audio.read(0, 1)); mock.timers.tick(5000); await flush();
  const off = outcome(audio.read(0, 1)); audio.stop(); await flush();
  assert.deepEqual([none, late, off], Array(3).fill({ error: 'no-audio' }));
  mock.timers.reset();
});
