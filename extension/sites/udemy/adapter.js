(() => {
  const TN = (globalThis.TN ??= {});
  const TIMEOUT_MS = 8000;
  const PLAYER = '[data-purpose="shaka-video-player"]';
  const VIDEO = `${PLAYER} video, [data-purpose="curriculum-item-viewer-content"] video`;

  TN.createUdemyAdapter = (win) => {
    let current = { videoId: null, ad: false, tracks: null };
    const watchers = [];
    let onCaption = () => {};
    let cancelLoad = () => {}; // mỗi lúc một lần tải phụ đề
    const send = (message) => win.postMessage({ source: 'transnow', ...message }, '*');
    const video = () => win.document.querySelector(VIDEO);

    win.addEventListener('message', (event) => {
      if (event.source !== win || event.data?.source !== 'transnow') return;
      const { type, videoId, ad, tracks, trackId, body } = event.data;
      if (type === 'state') {
        if (videoId !== current.videoId) cancelLoad();
        current = { videoId, ad, tracks };
        watchers.forEach((fn) => fn());
      }
      if (type === 'caption') onCaption(videoId, trackId, body);
    });
    send({ type: 'hello' });

    return {
      site: 'udemy',
      defaultStyle: 'course',
      video,
      mountPoint() {
        const found = video();
        if (!found) return null;
        const player = found.closest(PLAYER) ?? found.parentElement;
        const full = win.document.fullscreenElement; // chỉ thấy được thứ nằm trong khung toàn màn hình
        return full && full !== found && player.contains(full) && full.contains(found) ? full : player;
      },
      state: () => current,
      onChange: (fn) => { watchers.push(fn); },
      restoreCaptions: () => cancelLoad(), // không đụng tới CC của trang nên không có gì phải trả lại
      loadTrack(track) {
        const { videoId } = current;
        cancelLoad();
        return new Promise((resolve, reject) => {
          const finish = (settle, value) => {
            win.clearTimeout(timer);
            onCaption = () => {};
            cancelLoad = () => {};
            settle(value);
          };
          const timer = win.setTimeout(() => finish(reject, new Error('timeout')), TIMEOUT_MS);
          cancelLoad = () => finish(reject, new Error('cancelled'));
          onCaption = (forVideo, trackId, body) => {
            if (forVideo !== videoId || trackId !== track.id) return;
            const lines = TN.parseWebVtt(body);
            if (lines.length) finish(resolve, { lines, words: null });
            else finish(reject, new Error('empty'));
          };
          send({ type: 'load', videoId, trackId: track.id });
        });
      },
    };
  };
  TN.createAdapter = TN.createUdemyAdapter; // lõi chung chỉ biết tên này
})();
