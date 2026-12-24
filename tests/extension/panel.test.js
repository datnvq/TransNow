const test = require('node:test');
const assert = require('node:assert/strict');
require('../../extension/core/panel.js');
const { TN } = globalThis;

const target = () => { const on = new Set(); return { on, addEventListener: (t, f) => on.add(f), removeEventListener: (t, f) => on.delete(f) }; };

test('trang thay khung trình phát: theo dõi chuột chuyển sang khung mới', () => {
  const a = target(); const b = target(); const wake = () => {};
  const follow = TN.followMouse(wake);
  follow(a); follow(a);
  assert.deepEqual([...a.on], [wake]);
  follow(b);
  assert.deepEqual([[...a.on], [...b.on]], [[], [wake]]);
  follow(null);
  assert.equal(b.on.size, 0);
});

test('mục kiểu dịch nói rõ khi nào có tác dụng', () => {
  assert.match(TN.styleHint('off', false), /phải dịch từ tiếng Anh/);
  assert.match(TN.styleHint('loading', false), /phải dịch từ tiếng Anh/);
  assert.match(TN.styleHint('reading', true), /phải dịch từ tiếng Anh/);
  assert.match(TN.styleHint('reading', false), /có sẵn phụ đề Việt/);
});
