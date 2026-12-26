(() => {
  const TN = (globalThis.TN ??= {});
  const TICK_MS = 100;
  const AHEAD = 5;
  const JUMP_MS = 1500;
  const SERVER_RETRY_MS = 3000;
  const SERVER_POLL_MS = 10000;
  const TRIES_PER_SENTENCE = 2;
  const BAD_SENTENCES = 3; // số câu hỏng liên tiếp thì coi là giọng hỏng hẳn
  const CAPTION_RETRY_MS = 10000;
  const TRACKS_WAIT_MS = 10000;
  const TRANSLATE_RETRY_MS = 2000;
  const MAX_CLIPS = 40;
  const HEARD_TRACK = 'audio:parakeet-v2';
  const LISTEN_RETRY_MS = 2000;
  const SETTLE_MS = 600; // cờ quảng cáo có thể tới sau tiếng quảng cáo 0,25 giây
  const FOREIGN_MS = 45000;
  const SURE_MS = 8000; // đoạn ngắn hơn thì mô hình có thể nhầm tiếng khác là tiếng Anh
  const SURE_WORDS = 5;
  const LISTEN_TRIES = { slow: 3, 'no-audio': 5 };
  const SILENT_MS = 10000;

  const TEXT = {
    offline: 'Chương trình chưa bật. Hãy bấm đúp biểu tượng TransNow trên màn hình nền.',
    voiceLoading: 'Đang nạp giọng đọc',
    voiceBroken: 'Giọng đọc bị lỗi. Hãy tắt hẳn TransNow rồi mở lại.',
    captionLoading: 'Đang lấy phụ đề',
    noCaption: 'Video này không có phụ đề Việt, Anh, Hàn, Trung hoặc Nhật.',
    noSpeech: 'Phụ đề của video này không có lời nói.',
    captionFailed: 'Chưa lấy được phụ đề. Hãy tải lại trang.',
    noTracks: 'Chưa lấy được danh sách phụ đề. Hãy tải lại trang.',
    noVideo: 'Mở một video để nghe thuyết minh.',
    ad: 'Đang có quảng cáo',
    reading: 'Đang đọc',
    translating: 'Đang dịch trên máy',
    updated: 'TransNow vừa được cập nhật. Hãy tải lại trang.',
    staleExtension: 'Tiện ích vừa được cập nhật. Hãy bấm nút tải lại của TransNow trong edge://extensions, rồi tải lại trang.',
    translatorLoading: 'Đang nạp mô hình dịch',
    listening: 'Đang nghe tiếng của video',
    heard: 'Đang nghe và dịch trên máy',
    notEnglish: 'Video này không nói tiếng Anh nên chưa thuyết minh được.',
    locked: 'Trang này khóa bản quyền, chỉ đọc được phụ đề.',
    noSound: 'Chưa nghe được tiếng của video này.',
  };

  TN.createSession = ({ adapter, api, output, settings, onStatus, clock }) => {
    let timer = null;
    let videoId; let sentences; let clips; let done; let captionRetryAt; let captionProblem; let loadingTrack;
    let tracksSince = 0; // từ lúc nào vẫn chưa biết video có phụ đề gì
    let videoTurn = 0; // tăng khi đổi video hoặc dừng: kết quả về muộn của lượt cũ bị bỏ
    let playTurn = 0; // tăng khi giọng đang đọc bị ngắt
    let playing = null; let held = false; let inAd = false; let requesting = false;
    let server = null; let serverRetryAt = 0; let askingServer = false;
    let voiceDoubt = false; // vừa có câu không đọc được: hỏi lại chương trình trước khi xin tiếp
    let tries = new Map(); let badSentences = 0;
    let clipVoice = null;
    let source = null; // {track, kind} khi phải dịch; null khi phụ đề đã là tiếng Việt
    let failed = new Set(); // câu không dịch được
    let clipTurn = 0; // tăng khi mọi âm thanh đã xin không còn dùng được
    let stale = false; // phần nền của tiện ích là bản cũ, chưa biết dịch
    let batching = false; let translateAt = 0; let style = null; let terms = [];
    let redo = null; // câu đang đọc lúc đổi cách dịch: đọc xong mới dịch lại
    let styleTurn = 0; // tăng khi đổi kiểu dịch hoặc danh sách từ: lô cũ bị bỏ
    let hearing = null; // khi phải tự nghe vì video không có phụ đề
    let listening = false; let listenAt = 0;
    let listenTurn = 0; // tăng khi đoạn đang nghe không còn thuộc về video đang xem
    let sound = null; // {key, since}: luồng tiếng đang có và từ lúc nào
    let foreignMs = 0; // tiếng khác liên tục đã bao lâu
    let sureWords = 0; // số từ tiếng Anh nghe được trong các đoạn đủ dài
    let invented = new Set(); // câu nghe ra từ đoạn ngắn, rồi đoạn dài cho biết không phải tiếng Anh
    let listenFails = 0;
    let silentSince = null;
    let last = null; // {time, nowMs, moving, rate} của nhịp trước, để nhận ra tua
    let lastStatus = '';

    const report = (kind, text, extra = {}) => {
      const status = { kind, text, aheadSec: 0, sentence: null, translating: source !== null, voices: server?.voices ?? [], notice: server?.message ?? '', ...extra };
      const key = JSON.stringify(status);
      if (key !== lastStatus) { lastStatus = key; onStatus(status); }
    };

    const byId = (id) => sentences.find((s) => s.id === id);

    const silence = () => {
      playTurn++;
      playing = null;
      held = false;
      output.stop();
    };

    const dropClips = () => {
      for (const c of clips?.values() ?? []) output.discard(c.clip);
      clips = new Map();
    };

    const dropListening = () => {
      listenTurn++;
      listening = false;
      sound = null;
    };

    const stopHearing = () => {
      dropListening();
      if (!hearing) return;
      hearing = null;
      adapter.audio.stop();
    };

    const openVideo = (id) => {
      stopHearing();
      foreignMs = 0;
      sureWords = 0;
      invented = new Set();
      listenFails = 0;
      listenAt = 0;
      silentSince = null;
      videoTurn++;
      silence();
      dropClips();
      videoId = id;
      sentences = null;
      done = new Set();
      tries = new Map();
      captionProblem = null;
      captionRetryAt = 0;
      tracksSince = clock.now();
      loadingTrack = false;
      requesting = false;
      source = null;
      failed = new Set();
      redo = null;
      batching = false;
      translateAt = 0;
      last = null;
    };

    const serverLost = () => {
      server = { offline: true, voices: [] };
      serverRetryAt = clock.now() + SERVER_RETRY_MS;
      if (playing) silence();
    };

    const checkServer = () => {
      if (askingServer || clock.now() < serverRetryAt) return;
      askingServer = true;
      api.status().then((s) => {
        server = s;
        serverRetryAt = clock.now() + (s.ready ? SERVER_POLL_MS : SERVER_RETRY_MS);
      }, serverLost).then(() => {
        askingServer = false;
        voiceDoubt = false;
      });
    };

    // Giọng đang nạp hoặc đang hỏng không phải lỗi của câu, nên chưa bỏ câu ngay.
    const voiceFailed = (id) => {
      const count = (tries.get(id) ?? 0) + 1;
      tries.set(id, count);
      if (count >= TRIES_PER_SENTENCE) {
        done.add(id);
        badSentences++;
      }
      if (badSentences >= BAD_SENTENCES) {
        server = { ...server, ready: false, loading: false, message: TEXT.voiceBroken };
        serverRetryAt = clock.now() + SERVER_RETRY_MS;
      } else {
        voiceDoubt = true;
        serverRetryAt = 0;
      }
    };

    const startHearing = () => {
      hearing = TN.createHearing();
      sentences = [];
      source = { track: HEARD_TRACK, kind: 'auto', lang: 'en' };
      adapter.audio.start();
    };

    const loadCaptions = (tracks) => {
      if (sentences || loadingTrack || !tracks || clock.now() < captionRetryAt) return;
      const track = TN.pickTrack(tracks);
      if (!track) {
        if (!adapter.audio) captionProblem = TEXT.noCaption;
        else if (tracks.some((t) => t.kind === 'auto')) captionProblem = TEXT.notEnglish; // tiếng Anh thì đã được chọn
        else startHearing();
        return;
      }
      const turn = videoTurn;
      loadingTrack = true;
      adapter.loadTrack(track).then(({ lines, words }) => {
        if (turn !== videoTurn) return;
        loadingTrack = false;
        captionProblem = null;
        sentences = words ? TN.buildSentencesFromWords(words) : TN.buildSentences(lines, track.lang);
        if (!sentences.length) captionProblem = TEXT.noSpeech;
        if (TN.isLang(track, 'vi')) return;
        source = { track: track.id, kind: words || TN.looksUnpunctuated(lines) ? 'auto' : 'manual', lang: TN.langOf(track) };
        sentences = sentences.map((s) => ({ ...s, source: s.text, text: null }));
      }, () => {
        if (turn !== videoTurn) return;
        loadingTrack = false;
        // Có phụ đề mà trang không giao nội dung. Phần nghe chỉ hiểu tiếng Anh.
        if (adapter.audio && !['ko', 'zh', 'ja'].includes(TN.langOf(track))) { startHearing(); return; }
        captionProblem = TEXT.captionFailed;
        captionRetryAt = clock.now() + CAPTION_RETRY_MS;
      });
    };

    const listenNext = (nowMs, rate) => {
      const { key, ranges, endMs } = adapter.audio.state();
      if (sound?.key !== key) {
        dropListening();
        sound = { key, since: clock.now() };
      }
      if (listening || clock.now() < listenAt || clock.now() - sound.since < SETTLE_MS) return;
      const part = hearing.next({ nowMs, rate, ranges, endMs });
      if (!part) return;
      const turn = listenTurn;
      const current = () => turn === listenTurn;
      const sure = () => sureWords >= SURE_WORDS;
      const keep = (words) => {
        listenFails = 0;
        hearing.add(part, words);
      };
      const show = () => {
        const known = new Map(sentences.map((s) => [s.id, s]));
        sentences = hearing.sentences().filter((s) => !invented.has(s.id)).map((s) => known.get(s.id) ?? { ...s, source: s.text, text: null });
      };
      listening = true;
      adapter.audio.read(part.fromMs, part.toMs, key).then(api.listen).then(({ words, english }) => {
        if (!current()) return;
        stale = false;
        keep(words);
        if (english && part.toMs - part.fromMs >= SURE_MS) sureWords += words.length;
        if (english === false) {
          foreignMs += part.keepToMs - part.keepFromMs;
          if (!sure()) for (const s of hearing.sentences()) invented.add(s.id);
        }
        if (!sure()) return;
        if (english) foreignMs = 0;
        show();
      }, (error) => {
        if (!current()) return;
        listenFails++;
        if (error.message === 'rejected' || listenFails >= LISTEN_TRIES[error.message]) { keep([]); return; }
        listenAt = clock.now() + LISTEN_RETRY_MS;
        if (error.message === 'offline') serverLost();
        else if (error.message === 'unknown') stale = true;
        else if (error.message === 'unavailable') serverRetryAt = 0; // hỏi ngay xem thiếu gì
      }).then(() => { if (current()) listening = false; });
    };

    const soundProblem = (moving) => {
      const { ranges, locked, supported } = adapter.audio.state();
      if (locked) return TEXT.locked;
      if (!supported) return TEXT.noSound;
      if (ranges.length || !moving) { silentSince = null; return null; }
      silentSince ??= clock.now();
      return clock.now() - silentSince >= SILENT_MS ? TEXT.noSound : null;
    };

    const styleNow = () => settings.styles?.[adapter.site] ?? adapter.defaultStyle;

    // Chương trình mới là nơi quyết định câu nào có từ nào; ở đây chỉ cần không bỏ sót.
    const letters = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

    const forget = (s) => {
      s.text = null;
      if (failed.delete(s.id)) done.delete(s.id);
      if (clips.has(s.id)) output.discard(clips.get(s.id).clip);
      clips.delete(s.id);
    };

    // Sửa danh sách từ: chỉ câu có từ vừa sửa phải dịch lại, câu khác giữ nguyên giọng đã chuẩn bị.
    const noticeTerms = () => {
      const now = settings.terms ?? [];
      if (now === terms) return;
      const key = (t) => JSON.stringify([t.from, t.to]);
      const [before, after] = [new Set(terms.map(key)), new Set(now.map(key))];
      const changed = [...terms.filter((t) => !after.has(key(t))), ...now.filter((t) => !before.has(key(t)))]
        .map((t) => letters(t.from)).filter(Boolean);
      terms = now;
      if (!changed.length) return;
      styleTurn++;
      batching = false;
      requesting = false;
      clipTurn++;
      for (const s of sentences) {
        if (!changed.some((from) => letters(s.source).includes(from))) continue;
        if (s === playing) redo = s;
        else forget(s);
      }
    };

    const noticeStyle = () => {
      if (redo && redo !== playing) { forget(redo); redo = null; }
      if (style === styleNow()) return noticeTerms();
      style = styleNow();
      terms = settings.terms ?? [];
      styleTurn++;
      batching = false;
      failed = new Set();
      dropClips();
      requesting = false;
      clipTurn++;
      for (const s of sentences) if (s !== playing) s.text = null;
      redo = playing;
    };

    const nextBatch = (nowMs, rate) => TN.nextBatch({ nowMs, rate, sentences, failed, complete: hearing?.complete() ?? true });

    const translateNext = (nowMs, rate) => {
      noticeStyle();
      if (batching || clock.now() < translateAt) return;
      const batch = nextBatch(nowMs, rate);
      if (!batch) return;
      const turn = videoTurn; const turnOfStyle = styleTurn;
      const current = () => turn === videoTurn && turnOfStyle === styleTurn;
      const giveUp = (ids) => ids.forEach((id) => { failed.add(id); done.add(id); });
      batching = true;
      api.translate({ site: adapter.site, video: videoId, ...source, style, terms: settings.terms ?? [], ...batch }).then((reply) => {
        if (!current()) return;
        stale = false;
        for (const { id, text } of reply.translations) byId(id).text = text;
        giveUp(reply.failed);
        if (server?.translator) server = { ...server, translator: { state: 'ready', message: '' } };
      }, (error) => {
        if (!current()) return;
        if (error.message === 'offline') serverLost();
        else if (error.message === 'unknown') { stale = true; translateAt = clock.now() + TRANSLATE_RETRY_MS; }
        else if (error.message === 'rejected') giveUp(batch.sentences.map((s) => s.id));
        else {
          translateAt = clock.now() + TRANSLATE_RETRY_MS;
          serverRetryAt = 0; // hỏi ngay xem đang nạp hay đã hỏng
        }
      }).then(() => { if (current()) batching = false; });
    };


    const upcoming = (nowMs, rate) => sentences
      .filter((s) => s.text !== null && !done.has(s.id) && nowMs - s.startMs <= TN.MAX_LATE_MS * rate)
      .slice(0, AHEAD);

    const prepareNext = (nowMs, rate) => {
      if (clipVoice !== settings.voice) { dropClips(); clipVoice = settings.voice; }
      if (requesting || voiceDoubt) return;
      const target = upcoming(nowMs, rate).find((s) => !clips.has(s.id));
      if (!target) return;
      const turn = videoTurn; const voice = settings.voice; const turnOfClip = clipTurn;
      const current = () => turn === videoTurn && turnOfClip === clipTurn;
      requesting = true;
      api.speak(target.text, voice).then((r) => { badSentences = 0; return output.prepare(r.wavBase64); }).then((clip) => {
        if (current() && voice === settings.voice) clips.set(target.id, clip);
        else output.discard(clip.clip);
      }, (error) => {
        if (!current()) return;
        if (error.message === 'offline') serverLost();
        else if (error.message === 'unavailable') voiceFailed(target.id);
        else done.add(target.id);
      }).then(() => { if (current()) requesting = false; });
      forgetFarClips(nowMs);
    };

    const forgetFarClips = (nowMs) => {
      if (clips.size <= MAX_CLIPS) return;
      const distance = (id) => Math.abs(byId(id).startMs - nowMs);
      const far = [...clips.keys()].filter((id) => id !== playing?.id).reduce((a, b) => (distance(b) > distance(a) ? b : a));
      output.discard(clips.get(far).clip);
      clips.delete(far);
    };

    const speakDue = (nowMs, rate) => {
      const durations = new Map([...clips].map(([id, c]) => [id, c.durationMs]));
      for (;;) {
        const next = TN.decide({ nowMs, videoRate: rate, voiceRate: settings.voiceRate, sentences, durations, done });
        if (next.action === 'wait') return;
        done.add(next.id);
        if (next.action === 'skip') continue;
        const turn = ++playTurn;
        playing = byId(next.id);
        const finish = () => { if (turn === playTurn) playing = null; };
        output.play(clips.get(next.id).clip, next.rate).then(finish, finish);
        return;
      }
    };

    const noticeJump = (video, nowMs) => {
      const expected = last && last.nowMs + (last.moving ? (clock.now() - last.time) * last.rate : 0);
      const jumped = last && Math.abs(nowMs - expected) > JUMP_MS;
      last = { time: clock.now(), nowMs, moving: !video.paused && video.readyState >= 3, rate: video.playbackRate };
      if (!jumped) return;
      silence();
      done = new Set(failed);
    };

    // Giờ video không tin được quanh quảng cáo, nên câu ở phía trước không thể coi là đã đọc.
    const forgetAhead = (nowMs) => {
      done = new Set([...done].filter((id) => failed.has(id) || byId(id).startMs <= nowMs));
    };

    const aheadSec = (nowMs, rate) => {
      let end = nowMs;
      for (const s of sentences) {
        if (s.endMs <= nowMs || nowMs - s.startMs > TN.MAX_LATE_MS * rate) continue; // đã qua hoặc sẽ bị bỏ
        if (!done.has(s.id) && !(source ? s.text !== null : clips.has(s.id))) break;
        end = s.endMs;
      }
      if (hearing) end = Math.min(end, hearing.heardTo(nowMs)); // sau đó còn đoạn chưa nghe
      return Math.round((end - nowMs) / 1000);
    };

    const tick = () => {
      if (timer === null) return;
      if (api.outdated()) {
        if (playing) silence();
        return report('error', TEXT.updated);
      }
      const site = adapter.state();
      const video = adapter.video();
      if (site.videoId !== videoId) openVideo(site.videoId);
      if (!videoId || !video) return report('loading', TEXT.noVideo);
      if (site.ad) {
        if (!inAd) { inAd = true; silence(); dropListening(); }
        last = null;
        tracksSince = clock.now();
        return report('loading', TEXT.ad);
      }
      checkServer();
      loadCaptions(site.tracks);
      const nowMs = video.currentTime * 1000;
      const rate = video.playbackRate || 1;
      if (inAd) { inAd = false; forgetAhead(nowMs); }
      if (sentences) noticeJump(video, nowMs);
      const moving = Boolean(last?.moving);
      if (playing && !moving && !held) { held = true; output.pause(); }
      if (playing && moving && held) { held = false; output.resume(); }

      if (captionProblem) return report('error', captionProblem);
      if (server?.offline) return report('error', TEXT.offline);
      if (server && !server.ready) {
        return server.loading ? report('loading', TEXT.voiceLoading) : report('error', server.message);
      }
      if (!sentences && !site.tracks && clock.now() - tracksSince >= TRACKS_WAIT_MS) return report('error', TEXT.noTracks);
      if (!sentences || !server) return report('loading', TEXT.captionLoading);

      if (hearing) listenNext(nowMs, rate);
      if (source) translateNext(nowMs, rate);
      prepareNext(nowMs, rate);
      if (moving && !playing) speakDue(nowMs, rate);
      const ahead = { aheadSec: aheadSec(nowMs, rate), sentence: playing };
      if (!source) return report('reading', TEXT.reading, ahead);

      if (stale) return report('error', TEXT.staleExtension);
      const { state, message } = server.translator ?? {};
      if (!playing && !ahead.aheadSec && nextBatch(nowMs, rate) && state !== 'ready') {
        const broken = state === 'missing' || state === 'error';
        return broken ? report('error', message) : report('loading', TEXT.translatorLoading);
      }
      if (!hearing) return report('reading', TEXT.translating, ahead);
      if (playing || ahead.aheadSec > 0) return report('reading', TEXT.heard, ahead);
      const listener = server.listener ?? {};
      if (listener.state === 'missing' || listener.state === 'error') return report('error', listener.message);
      const problem = foreignMs >= FOREIGN_MS ? TEXT.notEnglish : soundProblem(moving);
      return problem ? report('error', problem) : report('loading', TEXT.listening);
    };

    return {
      tick,
      start() {
        if (timer !== null) return;
        videoId = undefined;
        server = null;
        serverRetryAt = 0;
        voiceDoubt = false;
        badSentences = 0;
        style = null;
        lastStatus = '';
        timer = clock.setInterval(tick, TICK_MS);
      },
      stop() {
        if (timer === null) return;
        clock.clearInterval(timer);
        timer = null;
        videoTurn++;
        stopHearing();
        silence();
        dropClips();
        adapter.restoreCaptions();
        report('off', 'Đang tắt');
      },
    };
  };
})();
