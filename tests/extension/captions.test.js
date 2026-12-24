const test = require('node:test');
const assert = require('node:assert/strict');
require('../../extension/core/tracks.js');
require('../../extension/core/sentences.js');
require('../../extension/sites/youtube/json3.js');
const { TN } = globalThis;

const t = (lang, kind) => ({ id: `${kind}.${lang}`, lang, kind });
const line = (startMs, endMs, text) => ({ startMs, endMs, text });
const texts = (lines) => TN.buildSentences(lines).map((s) => s.text);

test('thứ tự chọn track', () => {
  assert.equal(TN.pickTrack([t('en', 'auto'), t('en', 'manual'), t('vi', 'manual')]).id, 'manual.vi');
  assert.equal(TN.pickTrack([t('en', 'auto'), t('en-GB', 'manual')]).id, 'manual.en-GB');
  assert.equal(TN.pickTrack([t('vi', 'auto'), t('en', 'auto')]).id, 'auto.en');
  assert.equal(TN.pickTrack([t('fr', 'manual')]), null);
  assert.equal(TN.pickTrack([]), null);
});

test('json3: bỏ mục trống, nối segs, đổi xuống dòng thành dấu cách', () => {
  const body = JSON.stringify({ events: [
    { tStartMs: 0, dDurationMs: 9000 },
    { tStartMs: 1000, dDurationMs: 1500, segs: [{ utf8: 'xin\n' }, { utf8: 'chào' }] },
    { tStartMs: 3000, dDurationMs: 10, aAppend: 1, segs: [{ utf8: '\n' }] }] });
  assert.deepEqual(TN.parseJson3(body), [line(1000, 2500, 'xin chào')]);
});

test('json3 rỗng hoặc hỏng trả về mảng rỗng', () => {
  assert.deepEqual(TN.parseJson3(''), []);
  assert.deepEqual(TN.parseJson3('{'), []);
  assert.deepEqual(TN.parseJson3('{}'), []);
});

test('làm sạch chữ', () => {
  assert.equal(TN.cleanText('[Âm nhạc] Xin chào'), 'Xin chào');
  assert.equal(TN.cleanText('(tiếng cửa đóng)'), '');
  assert.equal(TN.cleanText('Dùng API (giao diện) này'), 'Dùng API (giao diện) này');
  assert.equal(TN.cleanText('(một) và (hai)'), '(một) và (hai)');
  assert.equal(TN.cleanText('♪ la la ♪'), 'la la');
  assert.equal(TN.cleanText('>> - <i>Được</i>'), 'Được');
  assert.equal(TN.cleanText('nếu a < b thì'), 'nếu a < b thì');
});

test('dòng chỉ có dấu câu thì không đọc', () => {
  assert.equal(TN.cleanText('...'), '');
  assert.equal(TN.cleanText('- "'), '');
});

test('gộp dòng tới khi hết câu', () => {
  assert.deepEqual(TN.buildSentences([line(0, 1000, 'Tôi học'), line(1000, 2000, 'ở đây.'), line(2000, 3000, 'Hết.')]), [
    { id: 0, startMs: 0, endMs: 2000, text: 'Tôi học ở đây.' },
    { id: 1, startMs: 2000, endMs: 3000, text: 'Hết.' }]);
});

test('các kiểu kết câu', () => {
  for (const end of ['a.', 'a?', 'a!', 'a…', 'a."', 'a?”', 'a!)']) {
    assert.deepEqual(texts([line(0, 1000, end), line(1000, 2000, 'b')]), [end, 'b']);
  }
  assert.deepEqual(texts([line(0, 1000, 'mở main.py rồi'), line(1000, 2000, 'chạy.')]), ['mở main.py rồi chạy.']);
});

test('khoảng nghỉ từ 700 ms thì cắt', () => {
  assert.equal(texts([line(0, 1000, 'a'), line(1700, 2000, 'b')]).length, 2);
  assert.equal(texts([line(0, 1000, 'a'), line(1699, 2000, 'b')]).length, 1);
});

test('không gộp quá 10 giây', () => {
  assert.equal(texts([line(0, 5000, 'a'), line(5000, 10000, 'b')]).length, 1);
  assert.equal(texts([line(0, 5000, 'a'), line(5000, 10001, 'b')]).length, 2);
});

test('không gộp quá 600 ký tự, giới hạn của chương trình', () => {
  assert.equal(texts([line(0, 1000, 'a'.repeat(400)), line(1000, 2000, 'b'.repeat(300))]).length, 2);
});

test('bỏ dòng rỗng sau khi làm sạch', () => {
  assert.deepEqual(texts([line(0, 1000, '[Vỗ tay]'), line(1000, 2000, 'Chào.')]), ['Chào.']);
});

test('dòng chồng giờ: mốc cuối không vượt mốc đầu câu sau', () => {
  const s = TN.buildSentences([line(0, 3000, 'Một.'), line(2000, 4000, 'Hai.')]);
  assert.equal(s[0].endMs, 2000);
});

test('dòng sai thứ tự được xếp lại', () => {
  assert.deepEqual(texts([line(2000, 3000, 'Hai.'), line(0, 1000, 'Một.')]), ['Một.', 'Hai.']);
});
