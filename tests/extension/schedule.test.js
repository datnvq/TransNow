const test = require('node:test');
const assert = require('node:assert/strict');
require('../../extension/core/schedule.js');
const { TN } = globalThis;

const sentences = [{ id: 0, startMs: 1000, endMs: 3000, text: 'a' }, { id: 1, startMs: 3000, endMs: 5000, text: 'b' }];
const decide = (nowMs, ms, extra = {}) => TN.decide({
  nowMs, videoRate: 1, voiceRate: 1, sentences, done: new Set(),
  durations: new Map(ms ? [[0, ms], [1, ms]] : []), ...extra });

const cases = [
  ['chưa tới câu', decide(900, 1800), { action: 'wait' }],
  ['vừa đủ chỗ', decide(1000, 1800), { action: 'speak', id: 0, rate: 1 }],
  ['tăng tốc cho kịp', decide(1000, 2400), { action: 'speak', id: 0, rate: 1.2 }],
  ['trần 1,5 ở 1x', decide(1000, 9000), { action: 'speak', id: 0, rate: 1.5 }],
  ['trần 2 khi video nhanh', decide(1000, 9000, { videoRate: 1.5 }), { action: 'speak', id: 0, rate: 2 }],
  ['tính theo thời gian thật', decide(1000, 1800, { videoRate: 1.5 }), { action: 'speak', id: 0, rate: 1.35 }],
  ['chưa có âm thanh', decide(1500, null), { action: 'wait' }],
  ['trễ quá 1 giây', decide(2001, 1800), { action: 'skip', id: 0 }],
  ['trễ 700 ms thật ở 2x', decide(2400, 300, { videoRate: 2 }), { action: 'speak', id: 0, rate: 1 }],
  ['câu cuối không bị ép', decide(3000, 9000, { done: new Set([0]) }), { action: 'speak', id: 1, rate: 1 }],
  ['giữ tốc độ người dùng chọn', decide(1000, 1000, { voiceRate: 1.3 }), { action: 'speak', id: 0, rate: 1.3 }],
  ['hết câu', decide(9000, 1000, { done: new Set([0, 1]) }), { action: 'wait' }],
];
for (const [name, actual, expected] of cases) {
  test(name, () => {
    if (actual.rate) actual.rate = Math.round(actual.rate * 1000) / 1000;
    assert.deepEqual(actual, expected);
  });
}
