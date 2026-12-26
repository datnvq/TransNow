const test = require('node:test');
const assert = require('node:assert/strict');
require('../../extension/core/settings.js');
const { TN } = globalThis;

const DEFAULTS = { voice: 'Trúc Ly', voiceRate: 1, voiceVolume: 1, originalLevel: 0.2, showSubtitle: false, styles: {}, terms: [] };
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
test('danh sách từ: bỏ mục hỏng, giữ tối đa 200', async () => {
  const load = async (terms) => (await TN.loadSettings(storage({ settings: { terms } }))).terms;
  const ok = { from: 'layer', to: 'tầng' };
  assert.deepEqual(await load([ok, { from: '', to: 'x' }, { from: 'a' }, null, 5, { from: 'a'.repeat(61), to: '' }, { from: 'b', to: '', la: 1 }]), [ok, { from: 'b', to: '' }]);
  for (const bad of [null, {}, 'x']) assert.deepEqual(await load(bad), []);
  assert.equal((await load(Array.from({ length: 250 }, (_, i) => ({ from: `a${i}`, to: '' })))).length, 200);
});
test('thêm từ: dọn khoảng trắng, từ trùng thì thay, quá giới hạn thì từ chối', () => {
  const one = TN.addTerm([], '  loss   function ', ' hàm mất mát ');
  assert.deepEqual(one, [{ from: 'loss function', to: 'hàm mất mát' }]);
  assert.deepEqual(TN.addTerm(one, 'Loss Function', ''), [{ from: 'Loss Function', to: '' }]);
  assert.deepEqual(one, [{ from: 'loss function', to: 'hàm mất mát' }], 'không sửa danh sách cũ');
  for (const [from, to] of [['  ', 'x'], ['a'.repeat(61), ''], ['a', 'b'.repeat(61)]]) assert.equal(TN.addTerm([], from, to), null);
  const full = Array.from({ length: 200 }, (_, i) => ({ from: `a${i}`, to: '' }));
  assert.equal(TN.addTerm(full, 'mới', ''), null);
  assert.equal(TN.addTerm(full, 'a7', 'x').length, 200);
});
test('không ai sửa nhầm được giá trị mặc định', async () => {
  (await TN.loadSettings(storage())).styles.web = 'casual';
  assert.deepEqual((await TN.loadSettings(storage())).styles, {});
});
