// Cầu nối duy nhất tới chương trình trên máy. Trang web không gọi thẳng được.
const SERVER = 'http://127.0.0.1:8765';

const WAIT_MS = { '/status': 5000, '/speak': 40000, '/translate': 28000 }; // quá 30 giây thì Edge có thể tắt cả phần nền

async function post(path, body) {
  return fetch(SERVER + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body ?? {}),
    signal: AbortSignal.timeout(WAIT_MS[path]),
  });
}

// Tin nhắn giữa service worker và trang chỉ chở được chữ, nên âm thanh đi dạng base64.
function toBase64(bytes) {
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

async function handle(message) {
  try {
    if (message.type === 'status') {
      const response = await post('/status');
      if (!response.ok) return { ok: false, error: 'offline' };
      return { ok: true, status: await response.json() };
    }
    if (message.type === 'speak') {
      const response = await post('/speak', { text: message.text, voice: message.voice });
      if (!response.ok) return { ok: false, error: response.status === 503 ? 'unavailable' : 'voice' };
      const bytes = new Uint8Array(await response.arrayBuffer());
      return { ok: true, wavBase64: toBase64(bytes), engine: response.headers.get('x-tn-engine') };
    }
    if (message.type === 'translate') {
      const response = await post('/translate', message.request);
      if (!response.ok) return { ok: false, error: response.status === 503 ? 'unavailable' : 'rejected' };
      return { ok: true, ...(await response.json()) };
    }
  } catch (error) {
    // Dịch quá lâu thì bỏ lô đó, vì chương trình vẫn đang chạy.
    const slow = message.type === 'translate' && error.name === 'TimeoutError';
    return { ok: false, error: slow ? 'rejected' : 'offline' };
  }
  return { ok: false, error: 'unknown' };
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  handle(message).then(reply);
  return true;
});
