const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../../extension');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));

test('lõi chung không chứa gì riêng của trang nào', () => {
  for (const dir of ['core', 'page']) {
    for (const f of fs.readdirSync(path.join(root, dir))) {
      assert.doesNotMatch(fs.readFileSync(path.join(root, dir, f), 'utf8'), /youtube|ytp|movie_player|udemy|shaka/i, f);
    }
  }
});
test('manifest nạp đủ mọi file, main.js cuối cùng', () => {
  const [page, core, udemyPage, udemy] = manifest.content_scripts;
  assert.deepEqual([page.world, page.run_at, page.js], ['MAIN', 'document_start', ['page/listen.js', 'sites/youtube/page.js']]);
  assert.deepEqual([udemyPage.world, udemyPage.run_at, udemyPage.js], ['MAIN', 'document_start', ['sites/udemy/page.js']]);
  for (const f of fs.readdirSync(path.join(root, 'core'))) assert.ok([...core.js, ...udemy.js].includes(`core/${f}`), f);
  for (const entry of [core, udemy]) {
    for (const f of entry.js) assert.ok(fs.existsSync(path.join(root, f)), f);
    assert.equal(entry.js.at(-1), 'core/main.js');
  }
  // Udemy khóa bản quyền: không gắn phần nghe tiếng vào.
  assert.ok(!udemy.js.some((f) => /audio\.js|hearing/.test(f) && f !== 'core/audio.js'));
  for (const entry of [udemyPage, udemy]) assert.deepEqual(entry.matches, ['https://www.udemy.com/*']);
});
test('tiện ích chỉ xin đúng quyền cần dùng', () => {
  assert.deepEqual(manifest.permissions, ['storage']);
  assert.deepEqual(manifest.host_permissions, ['https://www.youtube.com/*', 'http://127.0.0.1:8765/*']);
});
test('phím tắt gợi ý là Alt+V', () => {
  assert.deepEqual(manifest.commands, { toggle: { suggested_key: { default: 'Alt+V' }, description: 'Bật hoặc tắt thuyết minh' } });
});
