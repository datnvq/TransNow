const test = require('node:test');
const assert = require('node:assert/strict');
require('../../extension/core/webvtt.js');
const { TN } = globalThis;
const text = (cue) => TN.parseWebVtt(`WEBVTT\n\n00:01.000 --> 00:02.000\n${cue}\n`)[0]?.text;

test('đọc mốc giờ có và không có giờ, CRLF, BOM, mã dòng, vị trí', () => {
  const file = '\uFEFFWEBVTT - tiêu đề\r\n\r\n1\r\n00:00:01.500 --> 00:00:03.000 align:start position:0%\r\nHello\r\nworld.\r\n\r\n01:02.250 --> 01:04.000\r\nNext.\r\n\r\n01:00:00.000 --> 01:00:01.000\r\nLate.';
  assert.deepEqual(TN.parseWebVtt(file), [
    { startMs: 1500, endMs: 3000, text: 'Hello world.' },
    { startMs: 62250, endMs: 64000, text: 'Next.' },
    { startMs: 3600000, endMs: 3601000, text: 'Late.' }]);
});
test('bỏ NOTE, STYLE, mục rỗng; file không phải phụ đề thì không có dòng nào', () => {
  const file = 'WEBVTT\n\nNOTE ghi chú\nhai dòng\n\nSTYLE\n::cue { color: red }\n\n00:01.000 --> 00:02.000\n\n\n00:03.000 --> 00:04.000\nOk\n';
  assert.deepEqual(TN.parseWebVtt(file).map((l) => l.text), ['Ok']);
  for (const bad of ['', '<html>', '{"a":1}', null]) assert.deepEqual(TN.parseWebVtt(bad), []);
});
test('bỏ thẻ định dạng, giữ tên thẻ HTML mà người dạy nói tới', () => {
  assert.equal(text('<v Angela><i>Hi</i> <c.yellow>there</c> <00:01.500>now'), 'Hi there now');
  assert.equal(text('the &lt;h1&gt; and &lt;/div&gt; tags'), 'the h1 and div tags');
  assert.equal(text('use <h1 class="a"> here'), 'use h1 here');
  assert.equal(text('a &amp; b&nbsp;&#39;c&#39; &quot;d&quot; if x &lt; 5'), 'a & b \'c\' "d" if x < 5');
});
