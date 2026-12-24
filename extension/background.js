// Cầu nối duy nhất tới chương trình trên máy. Trang web không gọi thẳng được.
const SERVER = 'http://127.0.0.1:8765';

async function post(path, body) {
  return fetch(SERVER + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
}

async function handle(message) {
  try {
    if (message.type === 'status') {
      const response = await post('/status');
      if (!response.ok) return { ok: false, error: 'offline' };
      return { ok: true, status: await response.json() };
    }
  } catch {
    return { ok: false, error: 'offline' };
  }
  return { ok: false, error: 'unknown' };
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  handle(message).then(reply);
  return true;
});
