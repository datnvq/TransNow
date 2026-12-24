(() => {
  const TN = (globalThis.TN ??= {});
  TN.MAX_LATE_MS = 1000;

  // Quyết định cho câu chưa đọc sớm nhất. Mọi độ dài là thời gian thật, không phải giờ video.
  TN.decide = ({ nowMs, videoRate, voiceRate, sentences, durations, done }) => {
    const index = sentences.findIndex((s) => !done.has(s.id));
    const sentence = sentences[index];
    if (!sentence || sentence.startMs > nowMs) return { action: 'wait' };
    if ((nowMs - sentence.startMs) / videoRate > TN.MAX_LATE_MS) return { action: 'skip', id: sentence.id };
    const duration = durations.get(sentence.id);
    if (duration === undefined) return { action: 'wait' };

    const next = sentences[index + 1];
    const room = next ? Math.max(1, (next.startMs - nowMs) / videoRate) : Infinity;
    const cap = Math.max(voiceRate, videoRate <= 1 ? 1.5 : 2);
    return { action: 'speak', id: sentence.id, rate: Math.min(cap, Math.max(voiceRate, duration / room)) };
  };
})();
