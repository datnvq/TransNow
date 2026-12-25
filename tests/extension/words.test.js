const test = require('node:test');
const assert = require('node:assert/strict');
for (const f of ['core/sentences', 'core/words', 'sites/youtube/json3']) require(`../../extension/${f}.js`);
const { TN } = globalThis;

const words = (...list) => list.map(([startMs, text]) => ({ startMs, text }));
const every = (n, stepMs, name = 'w') => Array.from({ length: n }, (_, i) => ({ startMs: i * stepMs, text: `${name}${i}` }));
const texts = (list) => TN.buildSentencesFromWords(list).map((s) => s.text);
const body = (events) => JSON.stringify({ events });

test('từ của các dòng chồng giờ ra đúng thứ tự, không lặp, bỏ aAppend', () => {
  assert.deepEqual(TN.parseJson3Words(body([
    { tStartMs: 0, dDurationMs: 9000 },
    { tStartMs: 1000, dDurationMs: 4000, segs: [{ utf8: 'so' }, { utf8: ' today', tOffsetMs: 200 }] },
    { tStartMs: 2000, dDurationMs: 10, aAppend: 1, segs: [{ utf8: '\n' }] },
    { tStartMs: 2010, dDurationMs: 4000, segs: [{ utf8: 'i' }, { utf8: ' want', tOffsetMs: 150 }] },
  ])), words([1000, 'so'], [1200, 'today'], [2010, 'i'], [2160, 'want']));
});

test('json3 hỏng hoặc rỗng trả về mảng rỗng', () => {
  for (const bad of ['', '{', '{}']) assert.deepEqual(TN.parseJson3Words(bad), []);
});

test('bỏ chú thích trong ngoặc vuông, kể cả khi bị tách nhiều phần', () => {
  const list = words([0, '[Music]'], [500, 'hello'], [900, '['], [950, 'Applause'], [990, ']'], [1300, '>>'], [1400, 'there']);
  assert.deepEqual(texts(list), ['hello there']);
});

test('ngoặc vuông không đóng thì không nuốt phần còn lại', () => {
  assert.deepEqual(texts([...words([0, '[']), ...every(20, 300)]).join(' ').split(' ').length, 20);
});

test('khoảng nghỉ từ 1.200 ms thì cắt', () => {
  assert.equal(texts(words([0, 'a'], [300, 'b'], [1500, 'c'], [1800, 'd'])).length, 2);
  assert.equal(texts(words([0, 'a'], [300, 'b'], [1499, 'c'], [1800, 'd'])).length, 1);
});

test('có dấu kết câu thì cắt sau từ đó', () => {
  assert.deepEqual(texts(words([0, 'it'], [200, 'works.'], [400, 'now'], [600, 'run'])), ['it works.', 'now run']);
});

test('nói liền quá 10 giây thì cắt ở khoảng cách lớn nhất từ giây thứ 4', () => {
  const list = every(60, 250).map((w, i) => ({ ...w, startMs: w.startMs + (i >= 8 ? 700 : 0) + (i >= 26 ? 400 : 0) }));
  const out = TN.buildSentencesFromWords(list);
  assert.equal(out[1].text.split(' ')[0], 'w26'); // nghỉ ở w8 dài hơn nhưng mới giây thứ 2
  assert.ok(out.every((s) => s.endMs - s.startMs <= 10000));
});

test('từ đơn lẻ được gộp vào câu trước nếu còn dưới 10 giây', () => {
  assert.deepEqual(texts(words([0, 'that'], [200, 'works'], [1600, 'okay'], [3000, 'now'], [3200, 'go'])), ['that works okay', 'now go']);
  assert.equal(texts([...every(30, 300), { startMs: 10500, text: 'okay' }]).at(-1), 'okay');
});

test('mốc cuối không vượt câu sau, câu cuối dài thêm 1 giây', () => {
  const out = TN.buildSentencesFromWords(words([0, 'a'], [300, 'b.'], [600, 'c'], [900, 'd']));
  assert.deepEqual(out, [{ id: 0, startMs: 0, endMs: 600, text: 'a b.' }, { id: 1, startMs: 600, endMs: 1900, text: 'c d' }]);
  assert.equal(TN.buildSentencesFromWords(words([0, 'a'], [300, 'b'], [9000, 'c'], [9100, 'd']))[0].endMs, 1300);
});

test('không câu nào quá 10 giây dù cách nói thế nào', () => {
  let x = 7; const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647;
  let t = 0; const list = Array.from({ length: 7769 }, (_, i) => ({ startMs: (t += 60 + rnd() * (rnd() < 0.03 ? 2500 : 500)), text: `w${i}` }));
  const start = performance.now(); const out = TN.buildSentencesFromWords(list);
  assert.ok(performance.now() - start < 100);
  assert.equal(out.map((s) => s.text).join(' '), list.map((w) => w.text).join(' '));
  assert.ok(out.every((s, i) => s.endMs - s.startMs <= 10000 && s.endMs > s.startMs && s.id === i));
});

test('nhận ra phụ đề gần như không có dấu câu', () => {
  const lines = (n, dots) => Array.from({ length: n }, (_, i) => ({ text: i < dots ? 'a b.' : 'a b' }));
  assert.equal(TN.looksUnpunctuated(lines(40, 1)), true);
  assert.equal(TN.looksUnpunctuated(lines(40, 2)), false);
  assert.equal(TN.looksUnpunctuated(lines(29, 0)), false);
});

test('từ tự động tiếng Nhật được nối liền, ngắt ở 。', () => {
  const words = ['今日', 'は', 'API', 'を', '学びます。', '次', 'です。'].map((text, i) => ({ startMs: i * 300, text }));
  assert.deepEqual(TN.buildSentencesFromWords(words).map((s) => s.text), ['今日はAPIを学びます。', '次です。']);
});
