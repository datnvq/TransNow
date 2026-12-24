const test = require('node:test');
const assert = require('node:assert/strict');
require('../../extension/core/settings.js');
const { TN } = globalThis;

const DEFAULTS = { voice: 'Trúc Ly', voiceRate: 1, voiceVolume: 1, originalLevel: 0.2, showSubtitle: false, styles: {} };
const storage = (data = {}) => ({ data, get: async (k) => ({ [k]: data[k] }), set: async (o) => { Object.assign(data, structuredClone(o)); } });

test('chưa lưu gì thì dùng mặc định', async () => {
  assert.deepEqual(await TN.loadSettings(storage()), DEFAULTS);
});
test('lưu một mục không làm mất mục khác', async () => {
  const s = storage();
  await TN.saveSettings(s, { voice: 'Hải Đăng' });
  await TN.saveSettings(s, { voiceRate: 1.2 });
  assert.deepEqual(await TN.loadSettings(s), { ...DEFAULTS, voice: 'Hải Đăng', voiceRate: 1.2 });
});
test('hai lần lưu liền nhau không ghi đè nhau', async () => {
  const s = storage();
  await Promise.all([TN.saveSettings(s, { voice: 'Hải Đăng' }), TN.saveSettings(s, { voiceRate: 1.2 })]);
  assert.deepEqual(await TN.loadSettings(s), { ...DEFAULTS, voice: 'Hải Đăng', voiceRate: 1.2 });
});
test('giá trị hỏng về mặc định', async () => {
  const bad = { voice: 5, voiceRate: 9, voiceVolume: -1, originalLevel: 'x', showSubtitle: 'có', la: 1 };
  assert.deepEqual(await TN.loadSettings(storage({ settings: bad })), DEFAULTS);
  assert.deepEqual(await TN.loadSettings(storage({ settings: null })), DEFAULTS);
});
test('giá trị ở hai đầu khoảng vẫn hợp lệ', async () => {
  const edge = { ...DEFAULTS, voiceRate: 1.5, voiceVolume: 0, originalLevel: 1 };
  assert.deepEqual(await TN.loadSettings(storage({ settings: edge })), edge);
});
test('kiểu dịch nhớ riêng từng trang, giá trị lạ bị bỏ, cài đặt cũ còn nguyên', async () => {
  const s = storage({ settings: { voice: 'Hải Đăng', styles: { youtube: 'casual', phim: 'x', udemy: 3 } } });
  assert.deepEqual((await TN.loadSettings(s)).styles, { youtube: 'casual' });
  await TN.saveSettings(s, { styles: { youtube: 'casual', udemy: 'course' } });
  assert.deepEqual(await TN.loadSettings(s), { ...DEFAULTS, voice: 'Hải Đăng', styles: { youtube: 'casual', udemy: 'course' } });
  for (const bad of [null, [], 'casual']) assert.deepEqual((await TN.loadSettings(storage({ settings: { styles: bad } }))).styles, {});
});
test('không ai sửa nhầm được giá trị mặc định', async () => {
  (await TN.loadSettings(storage())).styles.web = 'casual';
  assert.deepEqual((await TN.loadSettings(storage())).styles, {});
});
