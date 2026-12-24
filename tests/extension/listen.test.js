const { test, mock, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { head, cluster, openCluster, join } = require('./webm.js');
const SOURCE = fs.readFileSync(path.join(__dirname, '../../extension/page/listen.js'), 'utf8');

const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
beforeEach(() => mock.timers.enable({ apis: ['setInterval', 'Date'] }));
afterEach(() => mock.timers.reset());
const pass = async (ms = 300) => { mock.timers.tick(ms); await flush(); };

function setup({ mime = 'audio/webm; codecs="opus"' } = {}) {
  const messages = []; const listeners = []; const captures = {}; let made = 0;
  const video = { src: '', currentSrc: '', duration: 600, mediaKeys: null };
  class SourceBuffer {
    constructor() { this.appended = []; this.timestampOffset = 0; this.kept = [[0, 1e6]]; this.aborted = 0; }
    get buffered() { return { length: this.kept.length, start: (i) => this.kept[i][0], end: (i) => this.kept[i][1] }; }
    appendBuffer(...args) { if (this.full) throw new Error('đầy'); this.appended.push(args); return 'native'; }
    abort() { this.aborted++; }
  }
  class MediaSource { constructor() { this.readyState = 'open'; } addSourceBuffer() { return new SourceBuffer(); } }
  // Giải mã giả: mỗi mẫu mang số "fill" của khối, 16 mẫu mỗi mili giây.
  class OfflineAudioContext {
    async decodeAudioData(buffer) {
      const u = new Uint8Array(buffer);
      assert.deepEqual([...u.slice(0, 4)], [0x1a, 0x45, 0xdf, 0xa3]);
      const blocks = []; for (let i = 0; i < u.length - 9; i++) if (u[i] === 0xa3 && u[i + 1] === 0x10 && u[i + 5] === 0x81) blocks.push(u[i + 9]);
      win.decodes = (win.decodes ?? 0) + 1;
      return { getChannelData: () => new Float32Array(blocks.length * 320).fill(blocks[0] / 100) };
    }
  }
  const win = {
    MediaSource, SourceBuffer, OfflineAudioContext, Uint8Array, Blob,
    URL: { createObjectURL: () => `blob:${++made}` },
    document: { querySelector: (q) => (q === '#v' ? video : null), addEventListener: (type, fn, capture) => { assert.equal(capture, true); captures[type] = fn; } },
    addEventListener: (type, fn) => listeners.push(fn),
    postMessage: (data) => { messages.push(data); for (const fn of listeners) fn({ source: win, data }); },
    setInterval: (...a) => setInterval(...a),
  };
  win.window = win;
  new Function('window', SOURCE)(win);
  const open = (type = mime) => {
    const ms = new MediaSource(); const url = win.URL.createObjectURL(ms);
    return { ms, url, sb: ms.addSourceBuffer(type), show() { video.src = video.currentSrc = url; return this; } };
  };
  const send = (data) => win.postMessage({ source: 'transnow', ...data });
  return {
    win, video, open, messages, captures,
    on: () => send({ type: 'audio:on', selector: '#v' }), off: () => send({ type: 'audio:off' }),
    state: () => messages.filter((m) => m.type === 'audio:state').at(-1),
    async want(fromMs, toMs, key = video.src) { send({ type: 'audio:want', token: 5, key, fromMs, toMs }); await flush(); await flush(); return messages.filter((m) => m.type === 'audio').at(-1); },
  };
}
const at = (reply, ms) => Math.round((new Int16Array(reply.pcm)[ms * 16] / 32767) * 100);

test('khối bị cắt làm ba lần đưa vào vẫn ghép đủ', async () => {
  const h = setup(); const { sb } = h.open().show(); h.on();
  const c = cluster(10000, 1000);
  sb.appendBuffer(head()); sb.appendBuffer(c.slice(0, 5)); sb.appendBuffer(c.slice(5, 300).buffer);
  await pass();
  assert.deepEqual(h.state().ranges, []);
  sb.appendBuffer(c.slice(300)); await pass();
  assert.deepEqual(h.state(), { source: 'transnow', type: 'audio:state', key: 'blob:1', ranges: [[10000, 11000]], endMs: 600000, locked: false, supported: true });
});
test('hai khối trong một lần, xin đoạn vắt qua cả hai', async () => {
  const h = setup(); const { sb } = h.open().show(); h.on();
  sb.appendBuffer(join(head(), cluster(0, 1000, 10), cluster(1001, 1000, 20))); await pass();
  assert.deepEqual(h.state().ranges, [[0, 2001]]);
  const reply = await h.want(500, 3000);
  assert.equal(reply.token, 5);
  assert.equal(reply.pcm.byteLength, 2500 * 16 * 2);
  assert.deepEqual([at(reply, 0), at(reply, 499), at(reply, 502), at(reply, 2400)], [10, 10, 20, 0]);
});
test('khối nằm giữa mảng lớn hơn, có timestampOffset', async () => {
  const h = setup(); const { sb } = h.open().show(); h.on();
  sb.timestampOffset = 100;
  const big = join([9, 9, 9], head(), cluster(0, 1000), [9]);
  sb.appendBuffer(new DataView(big.buffer, 3, big.length - 4)); await pass();
  assert.deepEqual(h.state().ranges, [[100000, 101000]]);
});
test('trang dùng lại vùng nhớ sau khi đưa vào thì tiếng đã giữ không đổi', async () => {
  const h = setup(); const { sb } = h.open().show(); h.on();
  const c = cluster(0, 1000, 10);
  sb.appendBuffer(head()); sb.appendBuffer(c); c.fill(0); await pass();
  assert.equal(at(await h.want(0, 1000), 500), 10);
});
test('tiếng của quảng cáo ở luồng khác không lọt ra', async () => {
  const h = setup(); const film = h.open(); const ad = h.open(); h.on();
  film.sb.appendBuffer(join(head(), cluster(0, 1000, 10))); ad.sb.appendBuffer(join(head(), cluster(5000, 1000, 90)));
  film.show(); await pass();
  assert.deepEqual(h.state().ranges, [[0, 1000]]);
  assert.equal((await h.want(5000, 6000)).pcm, null);
  ad.show(); await pass();
  assert.equal((await h.want(0, 1000, film.url)).pcm, null, 'luồng đã đổi sau khi hỏi');
  assert.deepEqual(h.state().ranges, [[5000, 6000]]);
});
test('đổi chất lượng: phần đầu mới bỏ khối dở, khối mới đè khối cũ', async () => {
  const h = setup(); const { sb } = h.open().show(); h.on();
  sb.appendBuffer(join(head(), cluster(0, 1000, 10), cluster(1000, 1000, 10).slice(0, 50)));
  sb.appendBuffer(head({ tag: 2 })); sb.appendBuffer(cluster(0, 1000, 30)); await pass();
  assert.deepEqual(h.state().ranges, [[0, 1000]]);
  assert.equal(at(await h.want(0, 1000), 500), 30);
});
test('abort bỏ khối dở và vẫn gọi abort gốc', async () => {
  const h = setup(); const { sb } = h.open().show(); h.on();
  sb.appendBuffer(join(head(), cluster(0, 1000).slice(0, 50))); sb.abort(); sb.appendBuffer(cluster(3000, 1000)); await pass();
  assert.equal(sb.aborted, 1);
  assert.deepEqual(h.state().ranges, [[3000, 4000]]);
});
test('khối trình phát đã bỏ thì ta cũng bỏ', async () => {
  const h = setup(); const { sb } = h.open().show(); h.on();
  sb.appendBuffer(join(head(), cluster(0, 1000), cluster(20000, 1000)));
  sb.kept = []; await pass();
  assert.equal(h.state().ranges.length, 2, 'vừa đưa vào thì trình phát chưa kịp ghi nhận');
  sb.kept = [[19, 30]]; await pass(6000);
  assert.deepEqual(h.state().ranges, [[20000, 21000]]);
});
test('trang khóa bản quyền: bỏ hết tiếng, không giải mã', async () => {
  for (const lock of [(h) => { h.video.mediaKeys = {}; }, (h) => h.captures.encrypted({ target: h.video })]) {
    const h = setup(); const { sb } = h.open().show(); h.on();
    sb.appendBuffer(join(head(), cluster(0, 1000))); await pass();
    lock(h); await pass();
    assert.deepEqual([h.state().locked, h.state().ranges], [true, []]);
    sb.appendBuffer(cluster(1000, 1000)); await pass();
    assert.deepEqual(h.state().ranges, []);
    assert.equal((await h.want(0, 1000)).pcm, null);
    assert.equal(h.win.decodes, undefined);
  }
});
test('kiểu tiếng chưa đọc được thì báo, không làm hỏng trình phát', async () => {
  const cases = [
    ['audio/mp4; codecs="mp4a.40.2"', new Uint8Array([0, 0, 0, 8, 0x66, 0x74, 0x79, 0x70])],
    ['audio/webm', join(head(), openCluster())], ['audio/webm', new Uint8Array(40)], ['audio/webm', head({ scale: [1, 2] })],
  ];
  for (const [mime, bytes] of cases) {
    const h = setup(); const { sb } = h.open(mime).show(); h.on();
    assert.equal(sb.appendBuffer(bytes), 'native'); await pass();
    assert.deepEqual([h.state().supported, h.state().ranges], [false, []], mime);
  }
});
test('luồng hình không bị giữ, dữ liệu lạ không ném lỗi, đối số gốc giữ nguyên', async () => {
  const h = setup(); const { sb } = h.open('video/webm').show(); h.on();
  const bytes = join(head(), cluster(0, 1000));
  sb.appendBuffer(bytes); sb.appendBuffer(undefined); await pass();
  assert.deepEqual(sb.appended, [[bytes], [undefined]]);
  assert.deepEqual(h.state().ranges, []);
});
test('chưa bật thì không gửi gì, nhưng vẫn giữ tiếng đã tải', async () => {
  const h = setup(); const { sb } = h.open().show();
  sb.appendBuffer(join(head(), cluster(0, 1000))); await pass(2000);
  assert.deepEqual(h.messages, []);
  h.on(); await pass();
  assert.deepEqual(h.state().ranges, [[0, 1000]]);
  const count = h.messages.length; await pass(2000);
  assert.equal(h.messages.length, count, 'không đổi thì không gửi lại');
  h.off(); sb.appendBuffer(cluster(1000, 1000)); await pass(2000);
  assert.equal(h.messages.length, count + 1);
});
test('trình phát từ chối rồi đưa lại đúng khối đó thì không bị ghép hai lần', async () => {
  const h = setup(); const { sb } = h.open().show(); h.on();
  const c = cluster(0, 1000);
  sb.appendBuffer(head()); sb.appendBuffer(c.slice(0, 200));
  sb.full = true;
  assert.throws(() => sb.appendBuffer(c.slice(200)), /đầy/);
  sb.full = false; sb.appendBuffer(c.slice(200)); await pass();
  assert.deepEqual([h.state().ranges, h.state().supported], [[[0, 1000]], true]);
});
test('trang đã đưa hết tiếng thì chỗ hết tiếng là hết video', async () => {
  const h = setup(); const { sb, ms } = h.open().show(); h.on();
  sb.appendBuffer(join(head(), cluster(0, 1000))); ms.readyState = 'ended'; await pass();
  assert.equal(h.state().endMs, 1000);
  ms.readyState = 'open'; await pass();
  assert.equal(h.state().endMs, 600000);
});
