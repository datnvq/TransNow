const test = require('node:test');
const assert = require('node:assert/strict');
for (const f of ['tracks', 'sentences', 'words', 'schedule', 'batches', 'session']) require(`../../extension/core/${f}.js`);
const { TN } = globalThis;

const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
const VI = { id: '.vi', lang: 'vi', kind: 'manual' };
const READY = { ready: true, loading: false, engine: 'vieneu', message: '', voices: [{ id: 'Trúc Ly', label: 'Trúc Ly' }] };
// Mỗi câu dài 2 giây, bắt đầu ở giây 1, 3, 5...
const linesOf = (name, n = 20) => Array.from({ length: n }, (_, i) => ({ startMs: 1000 + i * 2000, endMs: 3000 + i * 2000, text: `${name}${i}.` }));

function setup({ lines = { V1: linesOf('A'), V2: linesOf('B') }, tracks = [VI] } = {}) {
  let time = 0; let timer = null;
  const video = { currentTime: 0, paused: false, playbackRate: 1, readyState: 4, seeking: false };
  const site = { videoId: 'V1', ad: false, tracks };
  const h = { video, site, loads: [], restored: 0, spoken: [], stops: 0, pauses: 0, resumes: 0, requests: [], statuses: [], discarded: 0, overlap: false,
    server: READY, offline: false, hold: false, held: [], badVoice: new Set(), clipMs: 1500, failLoad: 0,
    batches: [], translator: 'ready', untranslatable: new Set(), heldBatches: [] };
  let active = null;
  const adapter = {
    video: () => video, state: () => ({ ...site }), onChange() {},
    loadTrack: async () => { h.loads.push(site.videoId); if (h.failLoad-- > 0) throw new Error('timeout'); const l = await lines[site.videoId]; return { lines: l, words: h.words ?? null }; },
    site: 'web', defaultStyle: 'course',
    restoreCaptions: () => { h.restored++; },
  };
  const api = {
    status: async () => { h.asked = (h.asked ?? 0) + 1; if (h.offline) throw new Error('offline'); return { translator: { state: h.translator, message: h.translatorMessage ?? '' }, ...h.server }; },
    translate: async (request) => {
      h.batches.push(request);
      assert.ok(request.sentences.length <= 20 && request.before.length <= 5);
      if (request.sentences.some((s) => !(s.ms > 0) || !s.text || s.text.length > 600)) throw new Error('rejected');
      if (h.offline) throw new Error('offline');
      if (h.translator !== 'ready') throw new Error({ reject: 'rejected', stale: 'unknown' }[h.translator] ?? 'unavailable');
      if (h.holdBatch) await new Promise((r) => h.heldBatches.push(r));
      const bad = request.sentences.filter((s) => h.untranslatable.has(s.text)).map((s) => s.id);
      return { translations: request.sentences.filter((s) => !bad.includes(s.id)).map((s) => ({ id: s.id, text: `${request.style === 'casual' ? 'vui ' : 'dich '}${s.text}` })), failed: bad };
    },
    speak: async (text, voice) => {
      h.requests.push(text); h.lastVoice = voice;
      h.pending = (h.pending ?? 0) + 1; h.maxPending = Math.max(h.maxPending ?? 0, h.pending);
      if (h.hold) await new Promise((r) => h.held.push(r));
      h.pending--;
      if (h.offline) throw new Error('offline');
      if (h.badVoice.has(text)) throw new Error('voice');
      if (h.unavailable || h.broken?.has(text)) throw new Error('unavailable');
      return { wavBase64: text, engine: 'vieneu' };
    },
  };
  const output = {
    prepare: async (wav) => ({ durationMs: h.clipMs, clip: wav }),
    play: (clip, rate) => { if (active) h.overlap = true; h.spoken.push(clip); h.lastRate = rate; return new Promise((r) => { active = { left: h.clipMs / rate, r }; }); },
    pause: () => { h.pauses++; if (active) active.paused = true; },
    resume: () => { h.resumes++; if (active) active.paused = false; },
    stop: () => { h.stops++; const a = active; active = null; a?.r(); },
    discard: () => { h.discarded++; },
  };
  const settings = { voice: 'Trúc Ly', voiceRate: 1 };
  const session = TN.createSession({ adapter, api, output, settings, onStatus: (s) => h.statuses.push(s),
    clock: { now: () => time, setInterval: (fn) => { timer = fn; return 1; }, clearInterval: () => { timer = null; } } });
  h.run = async (ms) => {
    for (let t = 0; t < ms; t += 100) {
      time += 100;
      if (!video.paused && video.readyState >= 3) video.currentTime += 0.1 * video.playbackRate;
      if (active && !active.paused && (active.left -= 100) <= 0) { const a = active; active = null; a.r(); await flush(); }
      timer?.(); await flush();
    }
  };
  h.seek = (sec) => { video.currentTime = sec; };
  h.release = async () => { h.hold = false; h.held.splice(0).forEach((r) => r()); await flush(); };
  h.last = () => h.statuses.at(-1);
  return Object.assign(h, { session, settings });
}

test('đọc lần lượt đúng thứ tự', async () => {
  const h = setup(); h.session.start();
  await h.run(8000);
  assert.deepEqual(h.spoken, ['A0.', 'A1.', 'A2.', 'A3.']);
  assert.equal(h.last().kind, 'reading');
  assert.equal(h.last().sentence.text, 'A3.');
  assert.deepEqual(h.last().voices, READY.voices);
});

test('tua ba lần khi đang tạo giọng: âm thanh cũ không phát', async () => {
  const h = setup(); h.hold = true; h.session.start();
  await h.run(500);
  for (const s of [10.9, 20.9, 30.9]) { h.seek(s); await h.run(100); }
  await h.release(); await h.run(1500);
  assert.deepEqual(h.spoken, ['A15.']);
});

test('tua lui thì đọc lại từ chỗ mới', async () => {
  const h = setup(); h.session.start();
  await h.run(8000);
  h.seek(0.9); await h.run(2500);
  assert.deepEqual(h.spoken.slice(-2), ['A0.', 'A1.']);
});

test('tua giữa lúc đang đọc thì dừng ngay', async () => {
  const h = setup(); h.session.start();
  await h.run(1500);
  const before = h.stops;
  h.seek(20); await h.run(100);
  assert.equal(h.stops, before + 1);
});

test('đổi video khi đang tạo giọng: âm thanh cũ không phát, nạp phụ đề mới', async () => {
  const h = setup(); h.hold = true; h.session.start();
  await h.run(500);
  h.site.videoId = 'V2'; h.seek(0);
  await h.run(200); await h.release(); await h.run(3500);
  assert.deepEqual(h.loads, ['V1', 'V2']);
  assert.ok(h.spoken.length >= 1 && h.spoken.every((x) => x.startsWith('B')));
});

test('phụ đề video cũ về muộn thì bỏ', async () => {
  let late; const lines = { get V1() { return new Promise((r) => { late = () => r(linesOf('A')); }); }, V2: linesOf('B') };
  const h = setup({ lines }); h.session.start();
  await h.run(300);
  h.site.videoId = 'V2'; h.seek(0);
  await h.run(300); late(); await h.run(3000);
  assert.ok(h.spoken.length && h.spoken.every((x) => x.startsWith('B')));
});

test('không bao giờ đọc chồng câu, kể cả câu quá dài', async () => {
  const h = setup(); h.clipMs = 5000; h.session.start();
  await h.run(20000);
  assert.equal(h.overlap, false);
  assert.equal(h.lastRate, 1.5);
  assert.ok(h.spoken.length >= 4);
});

test('tạm dừng thì giọng dừng, phát tiếp thì đọc tiếp', async () => {
  const h = setup(); h.session.start();
  await h.run(1500);
  h.video.paused = true; await h.run(3000);
  assert.deepEqual([h.pauses, h.resumes, h.spoken], [1, 0, ['A0.']]);
  h.video.paused = false; await h.run(100);
  assert.equal(h.resumes, 1);
  await h.run(2000);
  assert.deepEqual(h.spoken, ['A0.', 'A1.']);
});

test('video đang chờ tải thì giọng cũng dừng', async () => {
  const h = setup(); h.session.start();
  await h.run(1500);
  h.video.readyState = 2; await h.run(500);
  assert.equal(h.pauses, 1);
});

test('quảng cáo: dừng ngay, hết quảng cáo đọc tiếp', async () => {
  const h = setup(); h.session.start();
  await h.run(1500);
  const at = h.video.currentTime; const stops = h.stops;
  h.site.ad = true; h.seek(0); await h.run(5000);
  assert.equal(h.stops, stops + 1);
  assert.deepEqual(h.spoken, ['A0.']);
  h.site.ad = false; h.seek(at); await h.run(3000);
  assert.deepEqual(h.spoken, ['A0.', 'A1.']);
});

test('chỉ tạo trước tối đa 5 câu, mỗi lúc một yêu cầu, cả khi đang tạm dừng', async () => {
  const h = setup(); h.video.paused = true; h.session.start();
  await h.run(3000);
  assert.deepEqual(h.requests, ['A0.', 'A1.', 'A2.', 'A3.', 'A4.']);
  assert.equal(h.maxPending, 1);
  assert.equal(h.last().aheadSec, 11);
});

test('mất chương trình: dừng, báo rõ, có lại thì đọc tiếp', async () => {
  const h = setup(); h.session.start();
  await h.run(1500);
  h.offline = true; await h.run(4000);
  assert.deepEqual([h.last().kind, h.last().text], ['error', 'Chương trình chưa bật. Hãy bấm đúp run.bat.']);
  const count = h.spoken.length;
  await h.run(4000);
  assert.equal(h.spoken.length, count);
  h.offline = false; await h.run(8000);
  assert.equal(h.last().kind, 'reading');
  assert.ok(h.spoken.length > count);
});

test('một câu lỗi giọng thì bỏ câu đó, đọc câu sau', async () => {
  const h = setup(); h.badVoice.add('A1.'); h.session.start();
  await h.run(6500);
  assert.deepEqual(h.spoken, ['A0.', 'A2.']);
});

test('không có sub Việt hay Anh thì báo và không gọi giọng đọc', async () => {
  const h = setup({ tracks: [{ id: '.fr', lang: 'fr', kind: 'manual' }] }); h.session.start();
  await h.run(1000);
  assert.deepEqual([h.last().kind, h.last().text], ['error', 'Video này không có phụ đề Việt hoặc Anh.']);
  assert.deepEqual([h.loads, h.requests], [[], []]);
});

test('chưa biết track thì chờ, không báo lỗi', async () => {
  const h = setup({ tracks: null }); h.session.start();
  await h.run(1000);
  assert.equal(h.last().kind, 'loading');
  h.site.tracks = [VI]; await h.run(1500);
  assert.deepEqual(h.spoken, ['A0.']);
});

test('không lấy được phụ đề thì báo rồi thử lại', async () => {
  const h = setup(); h.failLoad = 1; h.session.start();
  await h.run(1000);
  assert.deepEqual([h.last().kind, h.last().text], ['error', 'Chưa lấy được phụ đề. Hãy bật CC trên video.']);
  await h.run(11000);
  assert.equal(h.last().kind, 'reading');
});

test('chương trình đang nạp giọng thì báo rồi tự chạy', async () => {
  const h = setup(); h.server = { ...READY, ready: false, loading: true, engine: null, voices: [] }; h.session.start();
  await h.run(1000);
  assert.deepEqual([h.last().kind, h.last().text], ['loading', 'Đang nạp giọng đọc']);
  h.server = READY; await h.run(5000);
  assert.ok(h.spoken.length >= 1);
});

test('dùng giọng dự phòng thì báo cho người xem biết', async () => {
  const h = setup(); h.server = { ...READY, engine: 'windows', message: 'Đang dùng giọng An của Windows.' }; h.session.start();
  await h.run(1000);
  assert.equal(h.last().notice, 'Đang dùng giọng An của Windows.');
});

test('đổi giọng thì các câu sau dùng giọng mới', async () => {
  const h = setup(); h.session.start();
  await h.run(1500);
  h.settings.voice = 'Hải Đăng'; await h.run(1000);
  assert.equal(h.lastVoice, 'Hải Đăng');
  assert.ok(h.requests.filter((x) => x === 'A1.').length === 2);
});

test('stop() dừng giọng, trả phụ đề về như cũ và không làm gì thêm', async () => {
  const h = setup(); h.session.start();
  await h.run(1500);
  const n = h.stops; h.session.stop();
  assert.equal(h.stops, n + 1);
  assert.equal(h.restored, 1);
  assert.equal(h.last().kind, 'off');
  const count = h.requests.length; await h.run(3000);
  assert.equal(h.requests.length, count);
  h.session.start(); await h.run(1500);
  assert.ok(h.spoken.length >= 2);
});

test('video dài không giữ âm thanh cũ mãi', async () => {
  const h = setup({ lines: { V1: linesOf('A', 200) } }); h.session.start();
  await h.run(300000);
  assert.ok(h.discarded >= 100);
  assert.equal(h.spoken.length, 150);
});

test('trang không có video thì nhắc mở video', async () => {
  const h = setup(); h.site.videoId = null; h.session.start();
  await h.run(300);
  assert.equal(h.last().text, 'Mở một video để nghe thuyết minh.');
});

test('video mới còn giữ giờ của video cũ rồi vào quảng cáo: vẫn đọc từ đầu', async () => {
  const h = setup({ lines: { V1: linesOf('A', 60), V2: linesOf('B', 60) } }); h.session.start();
  h.seek(80); await h.run(1000);
  h.site.videoId = 'V2'; await h.run(500);
  h.site.ad = true; h.seek(0); await h.run(3000);
  h.site.ad = false; h.seek(0); await h.run(3500);
  assert.deepEqual(h.spoken.filter((x) => x.startsWith('B')).slice(-2), ['B0.', 'B1.']);
  assert.ok(h.last().aheadSec <= 12);
});

test('tua vào giữa câu: vẫn báo đúng số giây đã có sẵn', async () => {
  const h = setup(); h.session.start();
  await h.run(500);
  h.video.readyState = 2; h.seek(12.5); await h.run(1500);
  assert.equal(h.last().aheadSec, 11); // câu 13 giây tới 23 giây
});

test('bật lại chương trình lúc tạm dừng, bấm phát khi giọng đang nạp: không mất câu nào', async () => {
  const h = setup({ lines: { V1: linesOf('A', 100) } }); h.session.start();
  await h.run(1500);
  h.video.paused = true; await h.run(3000);
  h.unavailable = true; h.server = { ...READY, ready: false, loading: true, engine: null, voices: [] };
  h.video.paused = false; await h.run(8000);
  assert.equal(h.last().text, 'Đang nạp giọng đọc');
  h.unavailable = false; h.server = READY; await h.run(6000);
  assert.equal(h.last().kind, 'reading');
  assert.ok(h.last().aheadSec <= 12);
  const count = h.spoken.length; await h.run(10000);
  assert.ok(h.spoken.length >= count + 4);
});

test('một câu cả hai giọng đều không đọc được thì bỏ riêng câu đó', async () => {
  const h = setup(); h.broken = new Set(['A1.']); h.session.start();
  await h.run(6500);
  assert.deepEqual(h.spoken, ['A0.', 'A2.']);
});

test('giọng hỏng hẳn dù chương trình vẫn báo sẵn sàng: báo lỗi, sửa xong thì đọc tiếp', async () => {
  const h = setup({ lines: { V1: linesOf('A', 100) } }); h.unavailable = true; h.session.start();
  await h.run(5000);
  assert.deepEqual([h.last().kind, h.last().text], ['error', 'Giọng đọc bị lỗi. Hãy đóng run.bat rồi mở lại.']);
  h.unavailable = false; await h.run(9000);
  assert.equal(h.last().kind, 'reading');
  assert.ok(h.spoken.length >= 1);
});

test('đổi sang giọng dự phòng giữa chừng thì báo trong vòng 10 giây', async () => {
  const h = setup({ lines: { V1: linesOf('A', 100) } }); h.session.start();
  await h.run(3000);
  h.server = { ...READY, engine: 'windows', message: 'Đang dùng giọng An của Windows.' };
  await h.run(10500);
  assert.equal(h.last().notice, 'Đang dùng giọng An của Windows.');
  assert.ok(h.asked <= 3);
});

test('tắt chương trình khi video đang tạm dừng: vẫn báo', async () => {
  const h = setup(); h.session.start();
  await h.run(1500);
  h.video.paused = true; await h.run(1000);
  h.offline = true; await h.run(11000);
  assert.equal(h.last().text, 'Chương trình chưa bật. Hãy bấm đúp run.bat.');
});

test('giọng đang đọc vẫn dừng theo video khi chương trình đang nạp lại', async () => {
  const h = setup(); h.clipMs = 1900; h.session.start();
  await h.run(1200);
  h.unavailable = true; h.server = { ...READY, ready: false, loading: true };
  h.settings.voice = 'Hải Đăng'; await h.run(300);
  h.video.paused = true; await h.run(300);
  assert.equal(h.pauses, 1);
});

const EN = { id: '.en', lang: 'en', kind: 'manual' };
const english = (n = 100) => setup({ tracks: [EN], lines: { V1: linesOf('A', n), V2: linesOf('B', n) } });

test('sub Việt không bao giờ gọi dịch', async () => {
  const h = setup({ tracks: [EN, VI] }); h.session.start();
  await h.run(6000);
  assert.deepEqual(h.batches, []);
  assert.equal(h.last().text, 'Đang đọc');
  assert.equal(h.last().translating, false);
});

test('sub Anh: dịch rồi đọc đúng thứ tự', async () => {
  const h = english(); h.session.start();
  await h.run(8000);
  assert.deepEqual(h.spoken, ['dich A0.', 'dich A1.', 'dich A2.', 'dich A3.']);
  assert.ok(h.requests.every((x) => x.startsWith('dich ')));
  const { sentences, before, ...rest } = h.batches[0];
  assert.deepEqual(rest, { site: 'web', video: 'V1', track: '.en', kind: 'manual', style: 'course' });
  assert.deepEqual([h.last().kind, h.last().text, h.last().translating], ['reading', 'Đang dịch trên máy', true]);
  assert.ok(h.last().aheadSec >= 30, `sẵn ${h.last().aheadSec}`);
});

test('mỗi lúc chỉ một lô dịch', async () => {
  const h = english(); h.holdBatch = true; h.session.start();
  await h.run(3000);
  assert.equal(h.batches.length, 1);
  assert.deepEqual(h.requests, []);
});

test('tua khi đang chờ lô: lô về muộn dùng đúng câu, lô sau ở chỗ mới', async () => {
  const h = english(); h.holdBatch = true; h.session.start();
  await h.run(500);
  h.seek(80.9); await h.run(200);
  h.holdBatch = false; h.heldBatches.splice(0).forEach((r) => r()); await flush();
  await h.run(3000);
  assert.equal(h.batches[1].sentences[0].text, 'A40.');
  assert.deepEqual(h.spoken.slice(0, 1), ['dich A40.']);
  const count = h.batches.length;
  h.seek(0.9); await h.run(1500);
  assert.equal(h.spoken.at(-1), 'dich A0.');
  assert.ok(h.batches.slice(count).every((b) => b.sentences.every((s) => s.id > 2)));
});

test('đổi video khi đang dịch: lô cũ bị bỏ', async () => {
  const h = english(); h.holdBatch = true; h.session.start();
  await h.run(500);
  h.site.videoId = 'V2'; h.seek(0); await h.run(300);
  h.holdBatch = false; h.heldBatches.splice(0).forEach((r) => r()); await flush();
  await h.run(4000);
  assert.ok(h.spoken.length && h.spoken.every((x) => x.startsWith('dich B')));
});

test('mô hình dịch đang nạp: báo rõ, không mất câu nào, xong thì đọc', async () => {
  const h = english(); h.translator = 'loading'; h.session.start();
  h.video.paused = true; await h.run(6000);
  assert.deepEqual([h.last().kind, h.last().text], ['loading', 'Đang nạp mô hình dịch']);
  assert.ok(h.batches.length <= 4);
  h.translator = 'ready'; await h.run(3000);
  assert.equal(h.last().kind, 'reading');
  h.video.paused = false; await h.run(3500);
  assert.deepEqual(h.spoken, ['dich A0.', 'dich A1.']);
});

test('thiếu mô hình hoặc hết bộ nhớ: hiện cách xử lý, có lại thì tự chạy', async () => {
  const h = english(); h.translator = 'missing'; h.translatorMessage = 'Chưa có mô hình dịch. Hãy đóng run.bat rồi mở lại để tải.'; h.session.start();
  await h.run(3000);
  assert.deepEqual([h.last().kind, h.last().text], ['error', 'Chưa có mô hình dịch. Hãy đóng run.bat rồi mở lại để tải.']);
  h.translator = 'ready'; h.translatorMessage = ''; await h.run(9000);
  assert.equal(h.last().kind, 'reading');
});

test('mô hình dịch hỏng không ảnh hưởng video có sub Việt', async () => {
  const h = setup(); h.translator = 'error'; h.translatorMessage = 'hỏng'; h.session.start();
  await h.run(6000);
  assert.equal(h.last().text, 'Đang đọc');
  assert.equal(h.spoken.length, 3);
});

test('câu không dịch được thì bỏ, câu sau vẫn đọc đúng giờ, kể cả sau khi tua', async () => {
  const h = english(); h.untranslatable.add('A1.'); h.session.start();
  await h.run(6500);
  assert.deepEqual(h.spoken, ['dich A0.', 'dich A2.']);
  h.seek(0.5); await h.run(6000);
  assert.deepEqual(h.spoken.slice(2), ['dich A0.', 'dich A2.']);
});

test('chương trình từ chối cả lô thì bỏ lô đó, không gửi lại mãi', async () => {
  const h = english(); h.translator = 'reject'; h.session.start();
  await h.run(3000);
  const ids = h.batches.flatMap((b) => b.sentences.map((s) => s.id));
  assert.equal(new Set(ids).size, ids.length);
});

test('đổi kiểu dịch: câu đang đọc đọc nốt, phía trước dịch lại', async () => {
  const h = english(); h.session.start();
  await h.run(1500);
  const stops = h.stops;
  h.settings.styles = { web: 'casual' }; await h.run(3000);
  assert.equal(h.stops, stops);
  assert.deepEqual(h.spoken, ['dich A0.', 'vui A1.']);
});

test('sub tự động dựng câu từ mốc từng từ', async () => {
  const h = setup({ tracks: [{ id: 'a.en', lang: 'en', kind: 'auto' }] });
  h.words = [[1000, 'so'], [1300, 'today'], [3000, 'we'], [3300, 'cook']].map(([startMs, text]) => ({ startMs, text })); h.session.start();
  await h.run(5000);
  assert.equal(h.batches[0].kind, 'auto');
  assert.deepEqual(h.spoken, ['dich so today', 'dich we cook']);
});

test('sub tay gần như không có dấu câu được dịch như sub tự động', async () => {
  const h = setup({ tracks: [EN], lines: { V1: linesOf('A', 40).map((l) => ({ ...l, text: 'no dots' })) } }); h.session.start();
  await h.run(1000);
  assert.equal(h.batches[0].kind, 'auto');
  assert.ok(h.batches[0].sentences.every((s) => s.ms <= 10000));
});

test('phụ đề chỉ có chú thích âm thanh thì nói rõ', async () => {
  for (const tracks of [[VI], [EN]]) {
    const h = setup({ tracks, lines: { V1: [{ startMs: 0, endMs: 1000, text: '[âm nhạc]' }] } }); h.session.start();
    await h.run(1000);
    assert.deepEqual([h.last().kind, h.last().text], ['error', 'Phụ đề của video này không có lời nói.']);
    assert.equal(h.batches.length, 0);
  }
});

test('phần nền của tiện ích còn là bản cũ: báo cách tải lại, không kẹt ở đang nạp', async () => {
  const h = english(); h.translator = 'stale'; h.session.start();
  await h.run(3000);
  assert.deepEqual([h.last().kind, h.last().text], ['error', 'Tiện ích vừa được cập nhật. Hãy bấm nút tải lại của TransNow trong edge://extensions, rồi tải lại trang.']);
});

test('hai người nói cùng lúc: không câu nào bị mất', async () => {
  const lines = linesOf('A', 12); lines.splice(1, 0, { ...lines[0], text: 'Cung luc.' });
  const h = setup({ tracks: [EN], lines: { V1: lines } }); h.session.start();
  await h.run(3000);
  assert.ok(h.batches[0].sentences.every((s) => s.ms >= 500));
  assert.ok(h.requests.includes('dich A1.') && h.requests.includes('dich A2.'));
});

test('một câu quá dài không kéo cả lô bị bỏ', async () => {
  const lines = linesOf('A', 12); lines[1] = { ...lines[1], text: `${'x'.repeat(700)}.` };
  const h = setup({ tracks: [EN], lines: { V1: lines } }); h.session.start();
  await h.run(5000);
  assert.ok(h.requests.includes('dich A0.') && h.requests.includes('dich A2.'));
});
