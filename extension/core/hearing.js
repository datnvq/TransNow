(() => {
  const TN = (globalThis.TN ??= {});
  const WINDOW_MS = 20000;
  const LEAD_MS = 2000; // mô hình hay mất từ ở hai đầu, nên nghe chồng rồi chỉ giữ phần giữa
  const TAIL_MS = 2000;
  const BACK_MS = 2000; // ở chỗ mới, câu đang nói dở cần có phần đầu
  const ENOUGH_MS = 8000;
  const URGENT_MS = 5000;
  const LEAST_MS = 4000;
  const AHEAD_MS = 60000;
  const PAUSE_MS = 1200;
  const SAME_WORD_MS = 300;
  const SLACK_MS = 500; // tiếng có thể bắt đầu hoặc hết lệch chút ít so với video

  const plain = (word) => word.text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

  // Chọn đoạn tiếng cần nghe kế tiếp và ghép các từ nghe được thành câu có id cố định.
  TN.createHearing = () => {
    const stretches = []; // quãng đã nghe, xếp theo giờ: {fromMs, toMs, pending, lastWord}
    let sentences = [];
    let nextId = 0;
    let finished = false;

    const around = (nowMs) => stretches.find((s) => s.fromMs <= nowMs && nowMs <= s.toMs);

    return {
      sentences: () => sentences,
      complete: () => finished,
      heardTo: (nowMs) => around(nowMs)?.toMs ?? nowMs,

      next({ nowMs, rate, ranges, endMs }) {
        const at = around(nowMs) ? nowMs : Math.max(nowMs, ranges.find(([a, b]) => a <= nowMs + SLACK_MS && b > nowMs)?.[0] ?? nowMs);
        const here = around(at);
        const from = here?.toMs ?? at;
        if (from >= Math.min(endMs - SLACK_MS, nowMs + AHEAD_MS * rate)) return null;
        const range = ranges.find(([a, b]) => a <= from + SLACK_MS && b > from);
        if (!range) return null;
        const before = stretches.findLast((s) => s.toMs < at)?.toMs ?? 0;
        const start = Math.round(here ? from : Math.max(nowMs - BACK_MS, before, range[0] > SLACK_MS ? range[0] : 0));
        const wall = stretches.find((s) => s.fromMs > start)?.fromMs ?? Infinity;
        const fromMs = Math.max(range[0], start - LEAD_MS);
        const toMs = Math.min(fromMs + WINDOW_MS, range[1], wall + TAIL_MS);
        const reachesEnd = toMs >= endMs - SLACK_MS;
        const final = reachesEnd || toMs >= wall;
        const need = start - nowMs < URGENT_MS * rate ? LEAST_MS : ENOUGH_MS;
        if (!final && toMs - Math.max(start, nowMs) < need) return null;
        const keepToMs = toMs >= wall ? wall : reachesEnd ? Math.max(toMs, endMs) : toMs - TAIL_MS;
        return { fromMs, toMs, keepFromMs: start, keepToMs, final, reachesEnd: reachesEnd && toMs < wall };
      },

      add(heard, words) {
        let stretch = stretches.find((s) => s.toMs === heard.keepFromMs);
        if (!stretch) {
          stretch = { fromMs: heard.keepFromMs, toMs: heard.keepFromMs, pending: [], lastWord: null };
          stretches.push(stretch);
          stretches.sort((a, b) => a.fromMs - b.fromMs);
        }
        const fresh = words.map(({ text, ms }) => ({ text, startMs: heard.fromMs + ms }))
          .filter((w) => w.startMs >= heard.keepFromMs && w.startMs < heard.keepToMs);
        const { lastWord } = stretch;
        if (lastWord && fresh[0] && plain(fresh[0]) === plain(lastWord) && fresh[0].startMs - lastWord.startMs < SAME_WORD_MS) fresh.shift();
        const all = [...stretch.pending, ...fresh];
        stretch.lastWord = all.at(-1) ?? lastWord;
        stretch.toMs = heard.keepToMs;

        const groups = TN.buildSentencesFromWords(all);
        const ended = heard.final || !all.length || heard.keepToMs - all.at(-1).startMs > PAUSE_MS;
        const open = ended ? null : groups.pop();
        stretch.pending = open ? all.filter((w) => w.startMs >= open.startMs) : [];
        if (groups.length) {
          sentences = [...sentences, ...groups.map((g) => ({ ...g, id: nextId++ }))].sort((a, b) => a.startMs - b.startMs);
        }
        if (heard.reachesEnd) finished = true;

        const after = stretches[stretches.indexOf(stretch) + 1];
        if (after && after.fromMs <= stretch.toMs) {
          after.fromMs = stretch.fromMs;
          stretches.splice(stretches.indexOf(stretch), 1);
        }
        return groups.length > 0;
      },
    };
  };
})();
