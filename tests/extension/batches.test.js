const test = require('node:test');
const assert = require('node:assert/strict');
require('../../extension/core/schedule.js');
require('../../extension/core/batches.js');
const { TN } = globalThis;

// Mỗi câu 4 giây.
const make = (n, translated = 0) => Array.from({ length: n }, (_, i) => ({ id: i, startMs: i * 4000, endMs: i * 4000 + 3800, source: `s${i}`, text: i < translated ? `v${i}` : null }));
const next = (extra) => TN.nextBatch({ nowMs: 0, rate: 1, failed: new Set(), ...extra });
const ids = (b) => b && b.sentences.map((s) => s.id);

test('chưa có gì sẵn thì lô 3 câu cho nhanh có tiếng', () => {
  assert.deepEqual(ids(next({ sentences: make(100) })), [0, 1, 2]);
  assert.deepEqual(ids(next({ sentences: make(100, 3) })), [3, 4, 5]);
});
test('đã có sẵn từ 15 giây thì lô 10 câu, kèm 3 câu trước', () => {
  const b = next({ sentences: make(100, 5) });
  assert.deepEqual(ids(b), [5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
  assert.deepEqual(b.before, ['s2', 's3', 's4']);
  assert.deepEqual(next({ sentences: make(100) }).before, []);
});
test('chỉ dịch trước 60 giây xem, tính theo tốc độ video', () => {
  assert.equal(next({ sentences: make(100, 16) }), null);
  assert.deepEqual(ids(next({ sentences: make(100, 13), rate: 2 })), [13, 14, 15, 16, 17, 18, 19, 20, 21, 22]);
});
test('không xin lô vụn: đợi đủ 10 câu hoặc còn dưới 30 giây', () => {
  assert.equal(next({ sentences: make(100, 9) }), null);
  assert.deepEqual(ids(next({ sentences: make(100, 7) })), [7, 8, 9, 10, 11, 12, 13, 14, 15]);
});
test('gần hết video vẫn dịch nốt các câu cuối', () => {
  assert.deepEqual(ids(next({ sentences: make(11, 9) })), [9, 10]);
});
test('bỏ câu đã trễ quá 1 giây và câu đã hỏng', () => {
  assert.deepEqual(ids(next({ sentences: make(100), nowMs: 5001 })), [2, 3, 4]);
  assert.deepEqual(ids(next({ sentences: make(100), nowMs: 5000 })), [1, 2, 3]);
  assert.deepEqual(ids(next({ sentences: make(100), failed: new Set([0, 2]) })), [1, 3, 4]);
});
test('không gửi lại câu đã dịch nằm giữa', () => {
  const s = make(100); s[1].text = 'v1';
  assert.deepEqual(ids(next({ sentences: s })), [0, 2, 3]);
});
test('mỗi câu kèm thời gian tới câu sau', () => {
  assert.deepEqual(next({ sentences: make(2) }).sentences, [{ id: 0, text: 's0', ms: 4000 }, { id: 1, text: 's1', ms: 3800 }]);
});
test('id của câu không phải là vị trí', () => {
  const s = [[7, 0], [3, 4000], [9, 9000]].map(([id, startMs]) => ({ id, startMs, endMs: startMs + 3000, source: `s${id}`, text: id === 7 ? 'v7' : null }));
  const b = next({ sentences: s });
  assert.deepEqual(b.before, ['s7']);
  assert.deepEqual(b.sentences.map(({ id, ms }) => [id, ms]), [[3, 5000], [9, 3000]]);
});
test('còn câu sẽ tới thì câu cuối chưa phải là hết video', () => {
  const s = make(12, 10);
  assert.equal(next({ sentences: s, complete: false }), null);
  assert.deepEqual(ids(next({ sentences: s })), [10, 11]);
});
