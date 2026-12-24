const test = require('node:test');
const assert = require('node:assert/strict');
for (const f of ['tracks', 'sentences', 'words', 'hearing']) require(`../../extension/core/${f}.js`);
const { TN } = globalThis;
const END = 600000;
const ask = (h, nowMs, ranges, extra) => h.next({ nowMs, rate: 1, ranges, endMs: END, ...extra });
const span = (w) => w && [w.fromMs, w.toMs, w.keepFromMs, w.keepToMs];
// Lời nói giả: mỗi giây một từ, cứ 5 từ hết một câu.
const WORDS = Array.from({ length: 600 }, (_, i) => ({ text: `w${i}${i % 5 === 4 ? '.' : ''}`, at: i * 1000 + 100 }));
const hear = (w) => WORDS.filter((x) => x.at >= w.fromMs && x.at < w.toMs).map((x) => ({ text: x.text, ms: x.at - w.fromMs }));
const listen = (h, nowMs, ranges, extra) => {
  const spans = [];
  for (let w; (w = ask(h, nowMs, ranges, extra)); ) { spans.push(span(w)); h.add(w, hear(w)); assert.ok(spans.length < 100); }
  return spans;
};
const texts = (h) => h.sentences().map((s) => s.text);

test('cửa sổ 20 giây, chồng lên nhau 2 giây mỗi đầu', () => {
  const h = TN.createHearing();
  const first = ask(h, 0, [[0, 20000]]);
  assert.deepEqual(span(first), [0, 20000, 0, 18000]);
  h.add(first, []);
  assert.deepEqual(span(ask(h, 0, [[0, 40000]])), [16000, 36000, 18000, 34000]);
});
test('đợi đủ 8 giây tiếng mới, trừ khi đã gấp', () => {
  const h = TN.createHearing();
  h.add(ask(h, 0, [[0, 20000]]), []);
  assert.equal(ask(h, 0, [[0, 23000]]), null);
  assert.equal(ask(h, 14000, [[0, 21500]]), null);
  assert.deepEqual(span(ask(h, 14000, [[0, 23000]])), [16000, 23000, 18000, 21000]);
});
test('chỉ nghe trước 60 giây xem, tính theo tốc độ video', () => {
  const h = TN.createHearing();
  listen(h, 0, [[0, 300000]]);
  const heard = h.heardTo(0);
  assert.ok(heard >= 60000 && heard < 80000, heard);
  listen(h, 0, [[0, 300000]], { rate: 1.5 });
  assert.ok(h.heardTo(0) >= 90000);
});
test('câu nằm vắt qua chỗ nối ra đúng một lần, đủ chữ', () => {
  const h = TN.createHearing();
  listen(h, 0, [[0, 100000]]);
  const said = texts(h).join(' ').split(' ');
  assert.deepEqual(said, WORDS.slice(0, said.length).map((w) => w.text));
  assert.ok(said.length >= 55);
  assert.ok(texts(h).every((t) => t.split(' ').length === 5));
});
test('từ ở chỗ nối bị lệch giờ không lặp lại', () => {
  const h = TN.createHearing();
  h.add(ask(h, 0, [[0, 20000]]), [{ text: 'one', ms: 17000 }, { text: 'two', ms: 17950 }]);
  h.add(ask(h, 0, [[0, 40000]]), [{ text: 'Two', ms: 2050 }, { text: 'three.', ms: 2500 }]);
  assert.deepEqual(texts(h), ['one two three.']);
});
test('tua tới chỗ chưa nghe, rồi tua về: tiếp chỗ còn thiếu, câu cũ giữ id', () => {
  const h = TN.createHearing();
  h.add(ask(h, 0, [[0, 20000]]), hear({ fromMs: 0, toMs: 20000 }));
  const before = structuredClone(h.sentences());
  assert.ok(before.length);
  const far = ask(h, 300000, [[290000, 330000]]);
  assert.deepEqual(span(far), [296000, 316000, 298000, 314000]);
  h.add(far, hear(far));
  assert.equal(ask(h, 0, [[0, 40000]]).keepFromMs, 18000);
  for (const s of before) assert.deepEqual(h.sentences().find((x) => x.id === s.id), s);
  const all = h.sentences();
  assert.deepEqual(all.map((s) => s.startMs), all.map((s) => s.startMs).toSorted((a, b) => a - b));
  assert.equal(new Set(all.map((s) => s.id)).size, all.length);
});
test('quãng nghe chạm quãng đã nghe thì nối vào, không nghe hay đọc lặp', () => {
  const h = TN.createHearing();
  const ahead = ask(h, 40000, [[0, 60000]]);
  h.add(ahead, hear(ahead));
  const spans = listen(h, 0, [[0, 60000]]);
  assert.deepEqual(spans.map((x) => x.slice(2)), [[0, 18000], [18000, 34000], [34000, 38000], [54000, 58000]].slice(0, spans.length));
  assert.ok(spans.length >= 3);
  const said = texts(h).join(' ').split(' ');
  assert.equal(new Set(said).size, said.length);
  assert.deepEqual(said, WORDS.slice(0, said.length).map((w) => w.text));
  assert.ok(h.heardTo(0) >= 54000);
});
test('đoạn không có lời vẫn tính là đã nghe', () => {
  const h = TN.createHearing();
  assert.equal(h.add(ask(h, 0, [[0, 20000]]), []), false);
  assert.equal(h.heardTo(0), 18000);
  assert.deepEqual(h.sentences(), []);
});
test('tới hết video: đưa ra cả câu cuối không có dấu chấm', () => {
  const h = TN.createHearing();
  const w = ask(h, 0, [[0, 11900]], { endMs: 12000 });
  assert.equal(h.complete(), false);
  h.add(w, [{ text: 'the', ms: 11000 }, { text: 'end', ms: 11500 }]);
  assert.deepEqual(texts(h), ['the end']);
  assert.equal(h.complete(), true);
  assert.equal(ask(h, 0, [[0, 11900]], { endMs: 12000 }), null);
});
test('câu cuối chỉ được đưa ra sớm khi đã nghe thấy khoảng nghỉ', () => {
  const h = TN.createHearing();
  assert.equal(h.add(ask(h, 0, [[0, 20000]]), [{ text: 'still', ms: 17000 }, { text: 'going', ms: 17500 }]), false);
  const g = TN.createHearing();
  assert.equal(g.add(ask(g, 0, [[0, 20000]]), [{ text: 'all', ms: 5000 }, { text: 'done', ms: 5500 }]), true);
});
test('chỗ mới: nghe lùi 2 giây để câu đang nói có đủ đầu, nhưng không lấn chỗ đã nghe hay chỗ không có tiếng', () => {
  const h = TN.createHearing();
  assert.deepEqual(span(ask(h, 1000, [[0, 20000]])), [0, 20000, 0, 18000]);
  assert.equal(ask(h, 50000, [[49000, 90000]]).keepFromMs, 49000);
  h.add(ask(h, 0, [[0, 20000]]), hear({ fromMs: 0, toMs: 20000 }));
  const near = ask(h, 19000, [[0, 60000]]);
  assert.equal(near.keepFromMs, 18000);
  h.add(near, hear(near));
  assert.equal(h.heardTo(0), near.keepToMs);
});
test('không có tiếng ở chỗ đang xem thì chưa nghe', () => {
  assert.equal(ask(TN.createHearing(), 50000, [[0, 20000]]), null);
  assert.equal(ask(TN.createHearing(), 0, []), null);
});
test('khối tiếng đầu bắt đầu muộn vài mili giây vẫn nghe được', () => {
  assert.deepEqual(span(ask(TN.createHearing(), 0, [[7, 20000]])), [7, 20000, 0, 18000]);
});
test('tiếng bắt đầu sau chỗ đang xem chút ít: không nghe lặp, không lặp câu', () => {
  const h = TN.createHearing();
  const spans = listen(h, 100000, [[100400, 140000]]);
  assert.equal(new Set(spans.map(String)).size, spans.length);
  assert.ok(spans.length >= 2);
  assert.equal(new Set(texts(h)).size, texts(h).length);
});
test('thử ngẫu nhiên: luôn tiến, cửa sổ hợp lệ, không lặp câu', () => {
  let seed = 7; const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let run = 0; run < 400; run++) {
    const h = TN.createHearing(); const cuts = Array.from({ length: 6 }, () => rnd(200000)).sort((a, b) => a - b);
    const ranges = [[cuts[0], cuts[1]], [cuts[2], cuts[3]], [cuts[4], cuts[5]]].filter(([a, b]) => b > a);
    for (let k = 0; k < 6; k++) {
      const now = rnd(200000) + 0.5; const rate = [0.5, 1, 1.5, 2][rnd(4)]; const endMs = [Infinity, 200000][rnd(2)];
      for (const s of listen(h, now, ranges, { rate, endMs })) {
        assert.ok(s.slice(0, 3).every(Number.isInteger) && s[1] > s[0] && s[1] - s[0] <= 22000 && s[3] > s[2], s);
      }
    }
    const said = texts(h).join(' ').split(' ').filter(Boolean);
    assert.equal(new Set(said).size, said.length, `lượt ${run}`);
  }
});
