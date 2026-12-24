const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../../extension');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));

test('lõi chung không chứa gì riêng của YouTube', () => {
  for (const dir of ['core', 'page']) {
    for (const f of fs.readdirSync(path.join(root, dir))) {
      assert.doesNotMatch(fs.readFileSync(path.join(root, dir, f), 'utf8'), /youtube|ytp|movie_player/i, f);
    }
  }
});
test('manifest nạp đủ mọi file, main.js cuối cùng', () => {
  const [page, core] = manifest.content_scripts;
  assert.deepEqual([page.world, page.run_at, page.js], ['MAIN', 'document_start', ['page/listen.js', 'sites/youtube/page.js']]);
  for (const f of fs.readdirSync(path.join(root, 'core'))) assert.ok(core.js.includes(`core/${f}`), f);
  for (const f of core.js) assert.ok(fs.existsSync(path.join(root, f)), f);
  assert.equal(core.js.at(-1), 'core/main.js');
});
test('tiện ích chỉ xin đúng quyền cần dùng', () => {
  assert.deepEqual(manifest.permissions, ['storage']);
  assert.deepEqual(manifest.host_permissions, ['https://www.youtube.com/*', 'http://127.0.0.1:8765/*']);
});
