const { test, mock, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
require('../../extension/core/audio.js');
const { TN } = globalThis;

beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
afterEach(() => mock.timers.reset());

// Giống trình duyệt: volumechange tới muộn hơn lệnh ghi, và ghi cùng giá trị thì không có sự kiện.
function fakeVideo(volume) {
  let v = volume; let muted = false; const handlers = new Set(); let queued = 0; let writes = 0;
  const changed = () => { queued++; };
  return {
    get volume() { return v; }, set volume(x) { writes++; if (x !== v) { v = x; changed(); } },
    get muted() { return muted; }, set muted(x) { muted = x; changed(); },
    get writes() { return writes; },
    addEventListener: (type, fn) => handlers.add(fn), removeEventListener: (type, fn) => handlers.delete(fn),
    fire() { while (queued) { queued--; handlers.forEach((fn) => fn()); } }, handlers,
  };
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} khác ${b}`);

test('0.8 giảm còn 0.16 rồi về 0.8', () => {
  const v = fakeVideo(0.8); const d = TN.createDucker(() => v);
  d.duck(0.2); v.fire(); near(v.volume, 0.16);
  d.release(); mock.timers.tick(500); near(v.volume, 0.8);
});

test('hai câu cách nhau dưới 500 ms thì không nhấp nhô', () => {
  const v = fakeVideo(0.8); const d = TN.createDucker(() => v);
  d.duck(0.2); v.fire(); d.release(); mock.timers.tick(499); near(v.volume, 0.16);
  d.duck(0.2); v.fire(); mock.timers.tick(1000); near(v.volume, 0.16);
  assert.equal(v.writes, 1);
  d.release(); mock.timers.tick(500); near(v.volume, 0.8);
});

test('kéo âm lượng lên 0.5 khi đang đọc: đọc xong vẫn là 0.5', () => {
  const v = fakeVideo(0.8); const d = TN.createDucker(() => v);
  d.duck(0.2); v.fire(); v.volume = 0.5; v.fire();
  near(v.volume, 0.5);
  d.release(); mock.timers.tick(500); near(v.volume, 0.5);
  d.duck(0.2); v.fire(); near(v.volume, 0.1);
});

test('câu kế tiếp liền sau khi tự chỉnh thì giảm theo mức mới', () => {
  const v = fakeVideo(0.8); const d = TN.createDucker(() => v);
  d.duck(0.2); v.fire(); v.volume = 0.5; v.fire(); d.release();
  d.duck(0.2); v.fire(); near(v.volume, 0.1);
  d.release(); mock.timers.tick(500); near(v.volume, 0.5);
});

test('tắt tiếng khi đang đọc: đọc xong vẫn tắt, âm lượng về như cũ', () => {
  const v = fakeVideo(0.8); const d = TN.createDucker(() => v);
  d.duck(0.2); v.fire(); v.muted = true; v.fire();
  d.release(); mock.timers.tick(500);
  assert.equal(v.muted, true); near(v.volume, 0.8);
});

test('dispose trả âm lượng ngay và gỡ theo dõi', () => {
  const v = fakeVideo(0.8); const d = TN.createDucker(() => v);
  d.duck(0.2); v.fire(); d.dispose();
  near(v.volume, 0.8); assert.equal(v.handlers.size, 0);
});

test('trang đổi thẻ video giữa chừng: thẻ cũ được trả âm lượng', () => {
  const a = fakeVideo(0.8); const b = fakeVideo(0.6); let now = a;
  const d = TN.createDucker(() => now);
  d.duck(0.2); a.fire(); now = b; d.duck(0.2); b.fire();
  near(a.volume, 0.8); near(b.volume, 0.12);
});

function fakeAudio() {
  const made = [];
  class Audio {
    constructor() { made.push(this); this.playbackRate = 1; this.played = 0; this.pausedCount = 0; }
    set src(u) { this.url = u; queueMicrotask(() => (this.bad ? this.onerror?.() : this.onloadedmetadata?.())); }
    get duration() { return 1.5; }
    async play() { this.played++; if (Audio.blocked) throw new Error('blocked'); }
    pause() { this.pausedCount++; }
  }
  return { Audio, made };
}
const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

function output() {
  const { Audio, made } = fakeAudio(); const v = fakeVideo(1); const revoked = [];
  const settings = { voiceVolume: 0.9, originalLevel: 0.2 };
  const out = TN.createOutput({ getVideo: () => v, settings, env: { Audio, createUrl: () => 'blob:1', revokeUrl: (u) => revoked.push(u) } });
  return { out, made, v, revoked, Audio, settings };
}

test('phát đúng tốc độ, giữ cao độ, đúng âm lượng, xong thì trả tiếng gốc', async () => {
  const { out, made, v } = output();
  const clip = await out.prepare('UklGRg==');
  assert.equal(clip.durationMs, 1500);
  let done = false; out.play(clip.clip, 1.4).then(() => { done = true; });
  await flush();
  assert.deepEqual([made[0].playbackRate, made[0].preservesPitch, made[0].volume], [1.4, true, 0.9]);
  near(v.volume, 0.2); assert.equal(done, false);
  made[0].onended(); await flush();
  assert.equal(done, true);
  mock.timers.tick(500); near(v.volume, 1);
});

test('pause trả tiếng gốc, resume giảm lại và phát tiếp', async () => {
  const { out, made, v } = output();
  const { clip } = await out.prepare('UklGRg=='); out.play(clip, 1); await flush();
  out.pause(); mock.timers.tick(500);
  assert.equal(made[0].pausedCount, 1); near(v.volume, 1);
  out.resume(); await flush();
  assert.equal(made[0].played, 2); near(v.volume, 0.2);
});

test('stop dừng tiếng, trả âm lượng ngay, kết thúc lời hứa đang chờ', async () => {
  const { out, made, v } = output();
  const { clip } = await out.prepare('UklGRg=='); let done = false;
  out.play(clip, 1).then(() => { done = true; }); await flush();
  out.stop(); await flush();
  assert.equal(made[0].pausedCount, 1); assert.equal(done, true); near(v.volume, 1);
});

test('đọc lại cùng một câu thì phát từ đầu', async () => {
  const { out, made } = output();
  const { clip } = await out.prepare('UklGRg=='); out.play(clip, 1); await flush();
  made[0].currentTime = 1; out.stop(); out.play(clip, 1);
  assert.equal(made[0].currentTime, 0);
});

test('discard thu hồi địa chỉ blob', async () => {
  const { out, revoked } = output();
  const { clip } = await out.prepare('UklGRg=='); out.discard(clip);
  assert.deepEqual(revoked, ['blob:1']);
});

test('trình duyệt không cho phát thì báo lỗi và trả tiếng gốc', async () => {
  const { out, v, Audio } = output(); Audio.blocked = true;
  const { clip } = await out.prepare('UklGRg==');
  await assert.rejects(out.play(clip, 1));
  mock.timers.tick(500); near(v.volume, 1);
});

test('kéo thanh âm lượng qua nhiều mức khi đang đọc: giữ mức cuối', () => {
  const v = fakeVideo(1); const d = TN.createDucker(() => v);
  d.duck(0.2); v.fire();
  for (const x of [0.25, 0.4, 0.6, 0.8]) { v.volume = x; v.fire(); }
  d.release(); d.duck(0.2); v.fire(); near(v.volume, 0.16);
  d.release(); mock.timers.tick(500); near(v.volume, 0.8);
});
