const { test, mock, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
require('../../extension/sites/youtube/json3.js');
require('../../extension/core/page-audio.js');
require('../../extension/sites/youtube/adapter.js');
const { fakeYouTube, body, captionUrl } = require('./fake-youtube.js');
const { TN } = globalThis;

const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
const pass = async (ms) => { for (let i = 0; i < ms; i += 50) { mock.timers.tick(50); await flush(); } };
beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'setInterval'] }));
afterEach(() => mock.timers.reset());

function setup(options) {
  const yt = fakeYouTube(options);
  yt.install();
  const adapter = TN.createYouTubeAdapter(yt.win);
  return { ...yt, adapter, vi: { id: '.vi', lang: 'vi', kind: 'manual' } };
}
const outcome = (promise) => { const o = { state: 'pending' }; promise.then((v) => { o.state = 'done'; o.value = v; }, (e) => { o.state = 'failed'; o.message = e.message; }); return o; };

test('báo mã video, quảng cáo và danh sách track', async () => {
  const { adapter, player } = setup({ tracks: [['vi', ''], ['en', 'asr']] });
  let changes = 0; adapter.onChange(() => changes++);
  await pass(300);
  assert.deepEqual(adapter.state(), { videoId: 'V1', ad: false, tracks: [
    { id: '.vi', lang: 'vi', kind: 'manual' }, { id: 'a.en', lang: 'en', kind: 'auto' }] });
  const before = changes;
  await pass(1000);
  assert.equal(changes, before);
  player.ad = true;
  await pass(300);
  assert.equal(adapter.state().ad, true);
  assert.equal(changes, before + 1);
});

test('đang chuyển video thì track chưa biết, không phải không có', async () => {
  const { adapter, go, player } = setup();
  await pass(300);
  go('V2', []);
  await pass(300);
  assert.deepEqual(adapter.state(), { videoId: 'V2', ad: false, tracks: null });
  player.pendingLoad();
  await pass(300);
  assert.deepEqual(adapter.state().tracks, []);
});

test('tải track rồi trả CC đang tắt về tắt', async () => {
  const { adapter, vi, player } = setup({ ccOn: false });
  await pass(300);
  const r = outcome(adapter.loadTrack(vi));
  await pass(1000);
  assert.deepEqual(r.value.lines, [{ startMs: 1000, endMs: 2000, text: 'V1-vi' }]);
  assert.equal(player.ccOn, false);
});

test('tải track rồi trả CC đang bật tiếng Anh về tiếng Anh', async () => {
  const { adapter, vi, player } = setup({ ccOn: true });
  await pass(300);
  const r = outcome(adapter.loadTrack(vi));
  await pass(1000);
  assert.equal(r.state, 'done');
  assert.equal(player.ccOn, true);
  assert.equal(player.track.languageCode, 'en');
  const count = player.selections.length;
  adapter.restoreCaptions();
  await pass(500);
  assert.equal(player.selections.length, count);
});

test('nhận phụ đề đã bắt trước khi bấm Bật', async () => {
  const { adapter, vi, player, request } = setup({ answer: false });
  request('V1', 'vi', body('có sẵn'));
  await pass(300);
  const r = outcome(adapter.loadTrack(vi));
  await pass(300);
  assert.equal(r.value.lines[0].text, 'có sẵn');
  assert.deepEqual(player.selections, []);
});

test('bỏ phụ đề của video khác, có tlang, sai ngôn ngữ hoặc rỗng', async () => {
  const { adapter, vi, request } = setup({ answer: false });
  await pass(300);
  const r = outcome(adapter.loadTrack(vi));
  request('AD', 'vi', body('quảng cáo'));
  request('V1', 'vi', body('máy dịch'), '&tlang=vi');
  request('V1', 'en', body('english'));
  request('V1', 'vi', body('tự động'), '&kind=asr');
  request('V1', 'vi', '');
  await pass(1000);
  assert.equal(r.state, 'pending');
  request('V1', 'vi', body('đúng'));
  await pass(300);
  assert.equal(r.value.lines[0].text, 'đúng');
});

test('phụ đề tải hai lần chỉ trả về một kết quả', async () => {
  const { adapter, vi, request } = setup({ answer: false });
  await pass(300);
  const r = outcome(adapter.loadTrack(vi));
  request('V1', 'vi', body('một'));
  request('V1', 'vi', body('một'));
  await pass(500);
  assert.equal(r.value.lines.length, 1);
});

test('hết 8 giây thì báo timeout và trả CC về như cũ', async () => {
  const { adapter, vi, player } = setup({ answer: false });
  await pass(300);
  const r = outcome(adapter.loadTrack(vi));
  await pass(7900);
  assert.equal(r.state, 'pending');
  await pass(400);
  assert.deepEqual([r.state, r.message], ['failed', 'timeout']);
  assert.equal(player.ccOn, false);
});

test('đang quảng cáo thì chưa đụng tới CC', async () => {
  const { adapter, vi, player } = setup();
  player.ad = true;
  await pass(300);
  const r = outcome(adapter.loadTrack(vi));
  await pass(1000);
  assert.deepEqual(player.selections, []);
  player.ad = false;
  await pass(1000);
  assert.equal(r.state, 'done');
});

test('bỏ tin nhắn không có source transnow', async () => {
  const { adapter, win } = setup();
  await pass(300);
  win.postMessage({ type: 'state', videoId: 'X', ad: true, tracks: [] });
  assert.equal(adapter.state().videoId, 'V1');
});

test('trang vẫn nhận đủ phản hồi gốc của fetch và XHR', async () => {
  const { win, request } = setup();
  win.nextFetch = body('qua fetch');
  const response = await win.fetch(captionUrl('V1', 'vi'));
  assert.equal(await response.text(), body('qua fetch'));
  assert.equal(request('V1', 'vi', 'abc').responseText, 'abc');
  const x = new win.XMLHttpRequest();
  x.open('GET', captionUrl('V1', 'vi'));
  Object.defineProperty(x, 'responseText', { get() { throw new Error('hỏng'); }, set() {} });
  assert.doesNotThrow(() => x.respond('abc'));
});

test('trang không phải video thì videoId là null', async () => {
  const { adapter, win } = setup();
  Object.assign(win.location, { href: 'https://www.youtube.com/', pathname: '/', search: '' });
  await pass(300);
  assert.equal(adapter.state().videoId, null);
});

test('hết giờ của lần lấy phụ đề cũ không hủy lần mới', async () => {
  const { adapter, vi, go, player, request } = setup({ answer: false });
  await pass(300);
  outcome(adapter.loadTrack(vi)); await pass(5000);
  go('V2'); player.pendingLoad(); await pass(300);
  const r = outcome(adapter.loadTrack(vi)); await pass(4000);
  request('V2', 'vi', body('mới')); await pass(500);
  assert.equal(r.state, 'done');
  assert.equal(r.value.lines[0].text, 'mới');
});

test('CC đang bật mà không rõ track thì không bị tắt', async () => {
  const { adapter, vi, player } = setup({ ccOn: true });
  player.track = {};
  await pass(300);
  outcome(adapter.loadTrack(vi)); await pass(1000);
  assert.equal(player.ccOn, true);
});

test('sub tự động trả về mốc từng từ, sub tay thì không', async () => {
  const { adapter, vi, request } = setup({ answer: false, tracks: [['vi', ''], ['en', 'asr']] });
  request('V1', 'vi', body('tay')); request('V1', 'en', body('auto words'), '&kind=asr');
  await pass(300);
  const manual = outcome(adapter.loadTrack(vi)); await pass(300);
  assert.equal(manual.value.words, null);
  const auto = outcome(adapter.loadTrack({ id: 'a.en', lang: 'en', kind: 'auto' })); await pass(300);
  assert.deepEqual(auto.value.words, [{ startMs: 1000, text: 'auto words' }]);
  assert.deepEqual([adapter.site, adapter.defaultStyle], ['youtube', 'course']);
});

test('có phần nghe tiếng của đúng video chính', () => {
  const { adapter, win } = setup();
  const sent = [];
  win.addEventListener('message', (e) => sent.push(e.data));
  adapter.audio.start();
  assert.deepEqual(sent, [{ source: 'transnow', type: 'audio:on', selector: '#movie_player video' }]);
});

test('YouTube trả phụ đề rỗng hai lần thì báo ngay, không đợi đủ 8 giây', async () => {
  const { adapter, vi, request, player } = setup({ answer: false });
  await pass(300);
  const r = outcome(adapter.loadTrack(vi)); await pass(500);
  request('V1', 'vi', ''); request('V1', 'en', ''); await pass(500);
  assert.equal(r.state, 'pending');
  request('V1', 'vi', ''); await pass(300);
  assert.deepEqual([r.state, r.message, player.ccOn], ['failed', 'empty', false]);
});

test('đã thấy rỗng từ trước mà trình phát không xin lại thì đợi khoảng 3 giây rồi thôi', async () => {
  const { adapter, vi, request, go, player } = setup({ answer: false });
  await pass(300); request('V1', 'vi', '');
  const r = outcome(adapter.loadTrack(vi)); await pass(2500);
  assert.equal(r.state, 'pending');
  await pass(1500);
  assert.deepEqual([r.state, r.message], ['failed', 'empty']);
  go('V2'); player.pendingLoad(); await pass(300);
  const other = outcome(adapter.loadTrack(vi)); await pass(4500);
  assert.equal(other.state, 'pending', 'video khác thì tính lại từ đầu');
});
test('đã thấy rỗng từ trước nhưng xin lại thì có: vẫn dùng phụ đề', async () => {
  const { adapter, vi, request } = setup();
  await pass(300); request('V1', 'vi', '');
  const r = outcome(adapter.loadTrack(vi)); await pass(1000);
  assert.equal(r.state, 'done');
});

test('đã thấy rỗng mà trình phát không có danh sách phụ đề: vẫn chỉ đợi khoảng 3 giây', async () => {
  const { adapter, vi, request, movie } = setup({ answer: false });
  movie.loadModule = () => {};
  await pass(300); request('V1', 'vi', '');
  const r = outcome(adapter.loadTrack(vi)); await pass(2500);
  assert.equal(r.state, 'pending');
  await pass(1500);
  assert.deepEqual([r.state, r.message], ['failed', 'empty']);
});

test('chỉ có phụ đề tự động và CC đang tắt: vẫn lấy được', async () => {
  for (const tracks of [[['en', 'asr']], [['en', ''], ['en', 'asr']]]) {
    const { adapter, player } = setup({ tracks });
    await pass(300);
    const r = outcome(adapter.loadTrack({ id: 'a.en', lang: 'en', kind: 'auto' })); await pass(1000);
    assert.equal(r.state, 'done');
    assert.ok(r.value.words.length);
    assert.equal(player.ccOn, false);
  }
});
