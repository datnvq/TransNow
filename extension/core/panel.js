(() => {
  const TN = (globalThis.TN ??= {});
  const HIDE_MS = 3000;
  const FLASH_MS = 2000;
  const CSS = `
    :host { all: initial; position: absolute; inset: 0; z-index: 2000; pointer-events: none; font: 14px/1.4 system-ui, sans-serif; color: #fff; }
    button, select, input { font: inherit; }
    .open { position: absolute; top: 12px; right: 12px; pointer-events: auto; border: 0; border-radius: 18px; padding: 7px 14px;
      background: rgba(15,15,15,.82); color: #fff; cursor: pointer; transition: opacity .2s; }
    .open::before { content: ''; display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 8px; background: #888; }
    .open[data-kind=reading]::before { background: #3ecf6a; } .open[data-kind=loading]::before { background: #f5c542; } .open[data-kind=error]::before { background: #ff5b5b; }
    .idle .open { opacity: 0; pointer-events: none; }
    .open:focus-visible { opacity: 1 !important; outline: 2px solid #fff; }
    .panel { position: absolute; z-index: 1; top: 54px; right: 12px; width: 300px; max-height: calc(100% - 70px); overflow: auto; box-sizing: border-box; pointer-events: auto;
      padding: 14px; border-radius: 12px; background: rgba(15,15,15,.94); }
    .panel[hidden], .caption[hidden], .notice:empty { display: none; }
    .toggle { width: 100%; padding: 9px; border: 0; border-radius: 8px; background: #3ecf6a; color: #06210f; font-weight: 600; cursor: pointer; }
    .toggle[aria-pressed=true] { background: #444; color: #fff; }
    .status { margin: 10px 0 0; } .status[data-kind=error] { color: #ff9b9b; } .notice { margin: 4px 0 0; color: #f5c542; font-size: 13px; }
    label { display: grid; grid-template-columns: 1fr auto; gap: 4px 8px; margin-top: 12px; }
    label > select, label > input[type=range] { grid-column: 1 / -1; width: 100%; box-sizing: border-box; }
    select { padding: 6px; border-radius: 6px; border: 1px solid #555; background: #222; color: #fff; }
    input[type=range] { accent-color: #3ecf6a; } input[type=checkbox] { accent-color: #3ecf6a; width: 18px; height: 18px; }
    .hint { grid-column: 1 / -1; color: #bbb; font-size: 12px; }
    .terms { margin-top: 12px; } summary { cursor: pointer; } .terms ul { list-style: none; margin: 6px 0 0; padding: 0; max-height: 150px; overflow: auto; }
    .terms li { display: flex; gap: 8px; align-items: center; padding: 2px 0; font-size: 13px; } .terms li span { flex: 1; overflow-wrap: anywhere; }
    .terms li button { border: 0; background: none; color: #bbb; cursor: pointer; padding: 2px 6px; } .terms li button:hover { color: #fff; }
    .terms form { display: grid; grid-template-columns: 1fr 1fr auto; gap: 6px; margin-top: 8px; }
    .terms input { min-width: 0; box-sizing: border-box; padding: 6px; border-radius: 6px; border: 1px solid #555; background: #222; color: #fff; font-size: 13px; }
    .terms form button { border: 0; border-radius: 6px; padding: 6px 10px; background: #444; color: #fff; cursor: pointer; }
    .term-note { margin: 6px 0 0; color: #f5c542; font-size: 13px; } .term-note:empty { display: none; }
    .flash { position: absolute; top: 18px; left: 50%; transform: translateX(-50%); padding: 7px 14px; border-radius: 18px; background: rgba(15,15,15,.88); } .flash[hidden] { display: none; }
    .caption { position: absolute; left: 50%; bottom: 13%; transform: translateX(-50%); width: max-content; max-width: 80%; padding: 6px 12px; border-radius: 6px;
      background: rgba(0,0,0,.78); font-size: 20px; text-align: center; }`;
  const HTML = `
    <button class="open" type="button" aria-expanded="false">TransNow</button>
    <section class="panel" aria-label="TransNow" hidden>
      <button class="toggle" type="button" aria-pressed="false">Bật thuyết minh</button>
      <p class="status" role="status">Đang tắt</p><p class="notice"></p>
      <label>Kiểu dịch<select name="style"><option value="course">Khóa học</option><option value="casual">Giải trí</option></select><span class="hint"></span></label>
      <label>Giọng<select name="voice"></select></label>
      <label>Tốc độ giọng<output></output><input type="range" name="voiceRate" min="0.8" max="1.5" step="0.05"></label>
      <label>Âm lượng giọng<output></output><input type="range" name="voiceVolume" min="0" max="1" step="0.05"></label>
      <label>Tiếng gốc khi đọc<output></output><input type="range" name="originalLevel" min="0" max="1" step="0.05"></label>
      <label>Hiện phụ đề Việt<input type="checkbox" name="showSubtitle"></label>
      <details class="terms"><summary></summary>
        <ul></ul>
        <form><input class="from" maxlength="60" placeholder="Từ gốc" aria-label="Từ gốc" autocomplete="off"><input class="to" maxlength="60" placeholder="Dịch là" aria-label="Dịch là" autocomplete="off"><button>Thêm</button></form>
        <p class="term-note" role="status"></p>
        <span class="hint">Để trống ô Dịch là thì giữ nguyên từ gốc.</span>
      </details>
    </section>
    <div class="flash" role="status" hidden></div>
    <div class="caption" hidden></div>`;

  TN.styleHint = (kind, translating) => (kind === 'reading' && !translating
    ? 'Video này có sẵn phụ đề Việt nên không cần dịch.'
    : 'Áp dụng khi video phải dịch.');

  // Trang có thể thay cả khung trình phát, nên phải theo dõi chuột ở khung đang dùng.
  TN.followMouse = (wake) => {
    let target = null;
    return (next) => {
      if (next === target) return;
      target?.removeEventListener('mousemove', wake);
      target = next;
      target?.addEventListener('mousemove', wake);
    };
  };

  TN.createPanel = ({ settings, site, defaultStyle, voices = [], onToggle, onChange, onOpen = () => {} }) => {
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${CSS}</style><div class="wrap">${HTML}</div>`;
    const $ = (q) => root.querySelector(q);
    const wrap = $('.wrap'); const panel = $('.panel'); const open = $('.open'); const toggle = $('.toggle');
    let on = false; let hideTimer = null; let flashTimer = null; let voiceKey = '';

    // Phím tắt và cú nhấp trong bảng không được lọt ra trình phát.
    for (const type of ['keydown', 'keyup', 'keypress', 'click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'wheel', 'contextmenu']) {
      host.addEventListener(type, (e) => e.stopPropagation());
    }

    const wake = () => {
      wrap.classList.remove('idle');
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => { if (panel.hidden) wrap.classList.add('idle'); }, HIDE_MS);
    };
    const follow = TN.followMouse(wake);

    const showVoices = (list) => {
      const shown = list.some((v) => v.id === settings.voice) || list.length ? list : [{ id: settings.voice, label: settings.voice }];
      const key = JSON.stringify(shown);
      if (key === voiceKey) return;
      voiceKey = key;
      $('[name=voice]').replaceChildren(...shown.map((v) => new Option(v.label, v.id)));
      $('[name=voice]').value = shown.some((v) => v.id === settings.voice) ? settings.voice : shown[0].id;
    };
    const showValue = (input) => {
      const label = input.parentElement.querySelector('output');
      if (label) label.textContent = input.name === 'voiceRate' ? `${input.valueAsNumber.toFixed(2)}x` : `${Math.round(input.valueAsNumber * 100)}%`;
    };

    $('.hint').textContent = TN.styleHint('off', false);
    showVoices(voices);
    for (const input of root.querySelectorAll('input[name]')) {
      if (input.type === 'checkbox') input.checked = settings[input.name];
      else input.value = settings[input.name];
      showValue(input);
      input.addEventListener('input', () => {
        showValue(input);
        onChange({ [input.name]: input.type === 'checkbox' ? input.checked : input.valueAsNumber });
      });
    }
    $('[name=voice]').addEventListener('change', (e) => onChange({ voice: e.target.value }));
    $('[name=style]').value = settings.styles[site] ?? defaultStyle;
    $('[name=style]').addEventListener('change', (e) => onChange({ styles: { ...settings.styles, [site]: e.target.value } }));
    open.addEventListener('click', () => {
      panel.hidden = !panel.hidden;
      open.setAttribute('aria-expanded', String(!panel.hidden));
      wake();
      if (!panel.hidden) onOpen();
    });
    const showToggle = () => {
      toggle.setAttribute('aria-pressed', String(on));
      toggle.textContent = on ? 'Tắt thuyết minh' : 'Bật thuyết minh';
    };
    const flip = () => { on = !on; showToggle(); onToggle(on); };
    toggle.addEventListener('click', flip);

    const changeTerms = (terms) => { onChange({ terms }); showTerms(); };
    const showTerms = () => {
      const { terms } = settings;
      $('.terms summary').textContent = `Thuật ngữ (${terms.length})`;
      $('.terms ul').replaceChildren(...terms.map((term) => {
        const item = document.createElement('li');
        const text = document.createElement('span');
        const remove = document.createElement('button');
        text.textContent = `${term.from} → ${term.to || 'giữ nguyên'}`;
        remove.textContent = '✕';
        remove.type = 'button';
        remove.setAttribute('aria-label', `Xóa ${term.from}`);
        remove.addEventListener('click', () => { $('.term-note').textContent = ''; changeTerms(settings.terms.filter((t) => t.from !== term.from)); });
        item.append(text, remove);
        return item;
      }));
    };
    $('.terms form').addEventListener('submit', (e) => {
      e.preventDefault();
      const [from, to] = [$('.from'), $('.to')];
      if (!from.value.trim()) return from.focus();
      const terms = TN.addTerm(settings.terms, from.value, to.value);
      $('.term-note').textContent = terms ? '' : 'Đã đủ 200 từ. Hãy xóa bớt.';
      if (!terms) return;
      changeTerms(terms);
      from.value = to.value = '';
      from.focus();
      $('.terms ul').lastElementChild.scrollIntoView({ block: 'nearest' });
    });
    showTerms();

    wake();

    return {
      host,
      setVoices: showVoices,
      showTerms,
      toggle() {
        flip();
        wake();
        $('.flash').textContent = on ? 'Đã bật thuyết minh' : 'Đã tắt thuyết minh';
        $('.flash').hidden = false;
        clearTimeout(flashTimer);
        flashTimer = setTimeout(() => { $('.flash').hidden = true; }, FLASH_MS);
      },
      attach(mount) {
        follow(mount);
        if (host.parentElement !== mount) mount.append(host);
      },
      setStatus({ kind, text, aheadSec, sentence, translating, voices: list, notice }) {
        if (list.length) showVoices(list);
        open.dataset.kind = kind;
        $('.hint').textContent = TN.styleHint(kind, translating);
        $('.status').dataset.kind = kind;
        $('.status').textContent = kind === 'reading' ? `${text} · sẵn ${aheadSec} giây` : text;
        $('.notice').textContent = kind === 'reading' ? notice : '';
        $('.caption').hidden = !(settings.showSubtitle && sentence);
        $('.caption').textContent = sentence?.text ?? '';
      },
      destroy() {
        clearTimeout(hideTimer);
        clearTimeout(flashTimer);
        follow(null);
        host.remove();
      },
    };
  };
})();
