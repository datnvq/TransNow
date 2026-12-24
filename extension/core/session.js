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
  const MAX_CLIPS = 40;

  const TEXT = {
    offline: 'Chương trình chưa bật. Hãy bấm đúp run.bat.',
    voiceLoading: 'Đang nạp giọng đọc',
    voiceBroken: 'Giọng đọc bị lỗi. Hãy đóng run.bat rồi mở lại.',
    captionLoading: 'Đang lấy phụ đề',
    noCaption: 'Video này chưa có phụ đề tiếng Việt.',
    captionFailed: 'Chưa lấy được phụ đề. Hãy bật CC trên video.',
    noVideo: 'Mở một video để nghe thuyết minh.',
    ad: 'Đang có quảng cáo',
    reading: 'Đang đọc',
  };

  TN.createSession = ({ adapter, api, output, settings, onStatus, clock }) => {
    let timer = null;
    let videoId; let sentences; let clips; let done; let captionRetryAt; let captionProblem; let loadingTrack;
    let videoTurn = 0; // tăng khi đổi video hoặc dừng: kết quả về muộn của lượt cũ bị bỏ
    let playTurn = 0; // tăng khi giọng đang đọc bị ngắt
    let playing = null; let held = false; let inAd = false; let requesting = false;
    let server = null; let serverRetryAt = 0; let askingServer = false;
    let voiceDoubt = false; // vừa có câu không đọc được: hỏi lại chương trình trước khi xin tiếp
    let tries = new Map(); let badSentences = 0;
    let clipVoice = null;
    let last = null; // {time, nowMs, moving, rate} của nhịp trước, để nhận ra tua
    let lastStatus = '';

    const report = (kind, text, extra = {}) => {
      const status = { kind, text, aheadSec: 0, sentence: null, voices: server?.voices ?? [], notice: server?.message ?? '', ...extra };
      const key = JSON.stringify(status);
      if (key !== lastStatus) { lastStatus = key; onStatus(status); }
    };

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

    const openVideo = (id) => {
      videoTurn++;
      silence();
      dropClips();
      videoId = id;
      sentences = null;
      done = new Set();
      tries = new Map();
      captionProblem = null;
      captionRetryAt = 0;
      loadingTrack = false;
      requesting = false;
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

    const loadCaptions = (tracks) => {
      if (sentences || loadingTrack || !tracks || clock.now() < captionRetryAt) return;
      const track = TN.pickTrack(tracks);
      if (!track || !TN.isLang(track, 'vi')) { captionProblem = TEXT.noCaption; return; }
      const turn = videoTurn;
      loadingTrack = true;
      adapter.loadTrack(track).then((lines) => {
        if (turn !== videoTurn) return;
        loadingTrack = false;
        captionProblem = null;
        sentences = TN.buildSentences(lines);
      }, () => {
        if (turn !== videoTurn) return;
        loadingTrack = false;
        captionProblem = TEXT.captionFailed;
        captionRetryAt = clock.now() + CAPTION_RETRY_MS;
      });
    };

    const upcoming = (nowMs, rate) => sentences
      .filter((s) => !done.has(s.id) && nowMs - s.startMs <= TN.MAX_LATE_MS * rate)
      .slice(0, AHEAD);

    const prepareNext = (nowMs, rate) => {
      if (clipVoice !== settings.voice) { dropClips(); clipVoice = settings.voice; }
      if (requesting || voiceDoubt) return;
      const target = upcoming(nowMs, rate).find((s) => !clips.has(s.id));
      if (!target) return;
      const turn = videoTurn; const voice = settings.voice;
      requesting = true;
      api.speak(target.text, voice).then((r) => { badSentences = 0; return output.prepare(r.wavBase64); }).then((clip) => {
        if (turn === videoTurn && voice === settings.voice) clips.set(target.id, clip);
        else output.discard(clip.clip);
      }, (error) => {
        if (turn !== videoTurn) return;
        if (error.message === 'offline') serverLost();
        else if (error.message === 'unavailable') voiceFailed(target.id);
        else done.add(target.id);
      }).then(() => { if (turn === videoTurn) requesting = false; });
      forgetFarClips(nowMs);
    };

    const forgetFarClips = (nowMs) => {
      if (clips.size <= MAX_CLIPS) return;
      const distance = (id) => Math.abs(sentences[id].startMs - nowMs);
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
        playing = sentences[next.id];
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
      done = new Set();
    };

    // Giờ video không tin được quanh quảng cáo, nên câu ở phía trước không thể coi là đã đọc.
    const forgetAhead = (nowMs) => {
      done = new Set([...done].filter((id) => sentences[id].startMs <= nowMs));
    };

    const aheadSec = (nowMs, rate) => {
      let end = nowMs;
      for (const s of sentences) {
        if (s.endMs <= nowMs || nowMs - s.startMs > TN.MAX_LATE_MS * rate) continue; // đã qua hoặc sẽ bị bỏ
        if (!clips.has(s.id) && !done.has(s.id)) break;
        end = s.endMs;
      }
      return Math.round((end - nowMs) / 1000);
    };

    const tick = () => {
      if (timer === null) return;
      const site = adapter.state();
      const video = adapter.video();
      if (site.videoId !== videoId) openVideo(site.videoId);
      if (!videoId || !video) return report('loading', TEXT.noVideo);
      if (site.ad) {
        if (!inAd) { inAd = true; silence(); }
        last = null;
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
      if (!sentences || !server) return report('loading', TEXT.captionLoading);

      prepareNext(nowMs, rate);
      if (moving && !playing) speakDue(nowMs, rate);
      return report('reading', TEXT.reading, { aheadSec: aheadSec(nowMs, rate), sentence: playing });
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
        lastStatus = '';
        timer = clock.setInterval(tick, TICK_MS);
      },
      stop() {
        if (timer === null) return;
        clock.clearInterval(timer);
        timer = null;
        videoTurn++;
        silence();
        dropClips();
        adapter.restoreCaptions();
        report('off', 'Đang tắt');
      },
    };
  };
})();
