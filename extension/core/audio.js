(() => {
  const TN = (globalThis.TN ??= {});
  const RELEASE_MS = 500;

  // Giảm tiếng gốc khi đang đọc. Người xem tự chỉnh thì mức họ chọn luôn thắng.
  TN.createDucker = (getVideo) => {
    let video = null;
    let original = null; // mức cần trả về
    let written = null; // mức ta vừa ghi; null: người xem đã tự chỉnh, không đụng vào nữa
    let timer = null;

    const onVolume = () => {
      if (written === null || Math.abs(video.volume - written) <= 0.01) return;
      original = video.volume;
      written = null;
    };
    const restore = () => {
      clearTimeout(timer);
      timer = null;
      if (!video) return;
      video.removeEventListener('volumechange', onVolume);
      if (written !== null) video.volume = original;
      video = null;
      written = null;
    };

    return {
      duck(level) {
        clearTimeout(timer);
        timer = null;
        if (video && video !== getVideo()) restore();
        if (!video) {
          video = getVideo();
          if (!video) return;
          original = video.volume;
          video.addEventListener('volumechange', onVolume);
        }
        const target = original * level;
        if (written === target) return;
        written = target;
        video.volume = target;
      },
      release() {
        clearTimeout(timer);
        timer = setTimeout(restore, RELEASE_MS);
      },
      dispose: restore,
    };
  };

  const browser = () => ({
    Audio: globalThis.Audio,
    createUrl: (blob) => URL.createObjectURL(blob),
    revokeUrl: (url) => URL.revokeObjectURL(url),
  });

  TN.createOutput = ({ getVideo, settings, env = browser() }) => {
    const ducker = TN.createDucker(getVideo);
    let current = null; // {audio, finish}

    return {
      prepare(wavBase64) {
        const bytes = Uint8Array.from(atob(wavBase64), (c) => c.charCodeAt(0));
        const url = env.createUrl(new Blob([bytes], { type: 'audio/wav' }));
        const audio = new env.Audio();
        return new Promise((resolve, reject) => {
          audio.onloadedmetadata = () => resolve({ durationMs: audio.duration * 1000, clip: { audio, url } });
          audio.onerror = () => { env.revokeUrl(url); reject(new Error('voice')); };
          audio.preload = 'auto';
          audio.src = url;
        });
      },
      play({ audio }, rate) {
        return new Promise((resolve, reject) => {
          const end = (settle, value) => {
            if (current?.audio !== audio) return;
            current = null;
            ducker.release();
            settle(value);
          };
          current = { audio, finish: () => end(resolve) };
          audio.currentTime = 0;
          audio.preservesPitch = true;
          audio.playbackRate = rate;
          audio.volume = settings.voiceVolume;
          audio.onended = () => end(resolve);
          audio.onerror = () => end(reject, new Error('voice'));
          ducker.duck(settings.originalLevel);
          audio.play().catch((error) => { if (error.name !== 'AbortError') end(reject, error); });
        });
      },
      pause() {
        current?.audio.pause();
        ducker.release();
      },
      resume() {
        if (!current) return;
        ducker.duck(settings.originalLevel);
        current.audio.play().catch(() => {});
      },
      stop() {
        const stopped = current;
        stopped?.audio.pause();
        stopped?.finish();
        ducker.dispose();
      },
      discard({ audio, url }) {
        audio.onerror = null;
        env.revokeUrl(url);
      },
    };
  };
})();
