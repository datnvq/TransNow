(() => {
  const TN = (globalThis.TN ??= {});
  const TIMEOUT_MS = 8000;
  const VIDEO = '#movie_player video';

  TN.createYouTubeAdapter = (win) => {
    let current = { videoId: null, ad: false, tracks: null };
    const watchers = [];
    const waiting = new Set();
    const send = (message) => win.postMessage({ source: 'transnow', ...message }, '*');

    win.addEventListener('message', (event) => {
      if (event.source !== win || event.data?.source !== 'transnow') return;
      const { type, videoId, ad, tracks, trackId, body } = event.data;
      if (type === 'state') {
        current = { videoId, ad, tracks };
        watchers.forEach((fn) => fn());
      }
      if (type === 'caption') waiting.forEach((fn) => fn(videoId, trackId, body));
      if (type === 'caption-empty') waiting.forEach((fn) => fn(videoId, trackId, null));
    });
    send({ type: 'hello' });

    let cancelLoad = () => {}; // mỗi lúc một lần lấy phụ đề: lần cũ hết giờ không được hủy lần mới
    const restoreCaptions = () => {
      cancelLoad();
      send({ type: 'restore' });
    };

    return {
      site: 'youtube',
      defaultStyle: 'course',
      video: () => win.document.querySelector(VIDEO),
      mountPoint: () => win.document.getElementById('movie_player'),
      state: () => current,
      audio: TN.createPageAudio(win, VIDEO),
      onChange: (fn) => { watchers.push(fn); },
      restoreCaptions,
      loadTrack(track) {
        const { videoId } = current;
        cancelLoad();
        return new Promise((resolve, reject) => {
          let timer = null;
          const close = () => {
            win.clearTimeout(timer);
            waiting.delete(onCaption);
            cancelLoad = () => {};
          };
          const finish = (settle, value) => {
            close();
            restoreCaptions();
            settle(value);
          };
          cancelLoad = () => { close(); reject(new Error('cancelled')); };
          const onCaption = (forVideo, trackId, body) => {
            if (forVideo !== videoId || trackId !== track.id) return;
            if (body === null) { finish(reject, new Error('empty')); return; }
            const lines = TN.parseJson3(body);
            if (lines.length) finish(resolve, { lines, words: track.kind === 'auto' ? TN.parseJson3Words(body) : null });
          };
          timer = win.setTimeout(() => finish(reject, new Error('timeout')), TIMEOUT_MS);
          waiting.add(onCaption);
          send({ type: 'load', videoId, trackId: track.id });
        });
      },
    };
  };
  TN.createAdapter = TN.createYouTubeAdapter; // lõi chung chỉ biết tên này
})();
