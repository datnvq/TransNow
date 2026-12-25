(() => {
  const TN = (globalThis.TN ??= {});
  const TIMING = /^\s*(?:(\d+):)?(\d\d):(\d\d)[.,](\d{3})\s+-->\s+(?:(\d+):)?(\d\d):(\d\d)[.,](\d{3})/;
  const FORMAT_TAG = /<\/?(?:[cibuv]|lang|ruby|rt)(?:[.\s][^>]*)?>|<[\d:.]+>/gi;
  const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', lrm: '', rlm: '' };

  const msOf = (h, m, s, ms) => ((Number(h ?? 0) * 60 + Number(m)) * 60 + Number(s)) * 1000 + Number(ms);

  // Người dạy lập trình hay nói tới thẻ như <h1>: giữ lại tên thẻ để còn đọc được.
  const plain = (text) => text
    .replace(FORMAT_TAG, '')
    .replace(/(?:<|&lt;)\/?([a-z][\w-]*)(?:\s[^<>&]*)?\/?(?:>|&gt;)/gi, '$1')
    .replace(/&(?:#(\d+)|([a-z]+));/gi, (all, code, name) => (code ? String.fromCodePoint(Math.min(Number(code), 0x10ffff)) : ENTITIES[name.toLowerCase()] ?? all))
    .replace(/\s+/g, ' ')
    .trim();

  TN.parseWebVtt = (body) => {
    if (!/^\uFEFF?WEBVTT/.test(body ?? '')) return [];
    const lines = [];
    for (const block of body.replace(/\r\n?/g, '\n').split(/\n\n+/)) {
      const rows = block.split('\n');
      const at = rows.findIndex((row) => TIMING.test(row));
      if (at < 0) continue;
      const t = TIMING.exec(rows[at]);
      const text = plain(rows.slice(at + 1).join(' '));
      if (text) lines.push({ startMs: msOf(...t.slice(1, 5)), endMs: msOf(...t.slice(5, 9)), text });
    }
    return lines;
  };
})();
