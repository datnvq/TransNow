// Cầu nối duy nhất tới chương trình trên máy. Trang web không gọi thẳng được.
const SERVER = 'http://127.0.0.1:8765';

const WAIT_MS = { '/status': 5000, '/speak': 40000, '/translate': 28000, '/listen': 28000, '/opened': 5000 }; // quá 30 giây thì Edge có thể tắt cả phần nền

async function post(path, body) {
  return fetch(SERVER + path, {
    method: 'POST',
    headers: { 'content-type': body instanceof Uint8Array ? 'application/octet-stream' : 'application/json' },
    body: body instanceof Uint8Array ? body : JSON.stringify(body ?? {}),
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
      const response = await post('/status', { version: chrome.runtime.getManifest().version });
      if (!response.ok) return { ok: false, error: 'offline' };
      return { ok: true, status: await response.json() };
    }
    if (message.type === 'opened') {
      const response = await post('/opened', { event: message.event, need: message.need });
      return response.ok ? { ok: true } : { ok: false, error: 'rejected' };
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
    if (message.type === 'listen') {
      const response = await post('/listen', Uint8Array.from(atob(message.pcmBase64), (c) => c.charCodeAt(0)));
      if (!response.ok) return { ok: false, error: response.status === 503 ? 'unavailable' : 'rejected' };
      return { ok: true, ...(await response.json()) };
    }
  } catch (error) {
    // Quá lâu thì chương trình vẫn đang chạy: lô dịch bị bỏ, đoạn nghe được thử lại.
    const late = error.name === 'TimeoutError' ? { translate: 'rejected', listen: 'slow' }[message.type] : null;
    return { ok: false, error: late ?? 'offline' };
  }
  return { ok: false, error: 'unknown' };
}

// Tiện ích cài từ thư mục không tự cập nhật: thấy thư mục có bản khác thì tự tải lại.
// Mỗi bản chỉ thử một lần, vì Edge có thể đang dùng một thư mục khác với chương trình.
async function updateTo(version) {
  if (!version || version === chrome.runtime.getManifest().version) return;
  const { triedVersion } = await chrome.storage.local.get('triedVersion');
  if (triedVersion === version) return;
  await chrome.storage.local.set({ triedVersion: version });
  chrome.runtime.reload();
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  handle(message).then((answer) => {
    reply(answer);
    return updateTo(answer.status?.extension);
  });
  return true;
});

// Trang không có TransNow, hoặc mở từ trước khi cập nhật, thì không ai nghe tin này.
chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command === 'toggle' && tab) await chrome.tabs.sendMessage(tab.id, { type: 'toggle' }).catch(() => {});
});
