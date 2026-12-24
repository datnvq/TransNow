// BẢN THỬ (việc 2)
(() => {
  const tell = (via, url, text) => {
    const q = new URL(url, location.href).searchParams;
    if (text) window.postMessage({ source: 'transnow', type: 'probe', via, v: q.get('v'), lang: q.get('lang'), kind: q.get('kind'), len: text.length }, '*');
  };
  const isCaption = (u) => String(u).includes('/api/timedtext');
  const f = window.fetch;
  window.fetch = async function (...a) {
    const r = await f.apply(this, a);
    const u = a[0]?.url ?? String(a[0]);
    if (isCaption(u)) r.clone().text().then((t) => tell('fetch', u, t));
    return r;
  };
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (m, u, ...rest) {
    if (isCaption(u)) this.addEventListener('load', () => { try { tell('xhr', u, this.responseText); } catch {} });
    return open.call(this, m, u, ...rest);
  };
  window.postMessage({ source: 'transnow', type: 'probe', via: 'hooked', readyState: document.readyState }, '*');
})();
