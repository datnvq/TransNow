(() => {
  const TN = (globalThis.TN ??= {});
  const HIDE_MS = 3000;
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
    .caption { position: absolute; left: 50%; bottom: 13%; transform: translateX(-50%); width: max-content; max-width: 80%; padding: 6px 12px; border-radius: 6px;
      background: rgba(0,0,0,.78); font-size: 20px; text-align: center; }`;
  const HTML = `
    <button class="open" type="button" aria-expanded="false">TransNow</button>
    <section class="panel" aria-label="TransNow" hidden>
      <button class="toggle" type="button" aria-pressed="false">Bật thuyết minh</button>
      <p class="status" role="status">Đang tắt</p><p class="notice"></p>
      <label>Giọng<select name="voice"></select></label>
      <label>Tốc độ giọng<output></output><input type="range" name="voiceRate" min="0.8" max="1.5" step="0.05"></label>
      <label>Âm lượng giọng<output></output><input type="range" name="voiceVolume" min="0" max="1" step="0.05"></label>
      <label>Tiếng gốc khi đọc<output></output><input type="range" name="originalLevel" min="0" max="1" step="0.05"></label>
      <label>Hiện phụ đề Việt<input type="checkbox" name="showSubtitle"></label>
    </section>
    <div class="caption" hidden></div>`;

  TN.createPanel = ({ mount, settings, voices = [], onToggle, onChange, onOpen = () => {} }) => {
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${CSS}</style><div class="wrap">${HTML}</div>`;
    const $ = (q) => root.querySelector(q);
    const wrap = $('.wrap'); const panel = $('.panel'); const open = $('.open'); const toggle = $('.toggle');
    let on = false; let hideTimer = null; let voiceKey = '';

    // Phím tắt và cú nhấp trong bảng không được lọt ra trình phát.
    for (const type of ['keydown', 'keyup', 'keypress', 'click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'wheel', 'contextmenu']) {
      host.addEventListener(type, (e) => e.stopPropagation());
    }

    const wake = () => {
      wrap.classList.remove('idle');
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => { if (panel.hidden) wrap.classList.add('idle'); }, HIDE_MS);
    };
    mount.addEventListener('mousemove', wake);

    const showVoices = (list) => {
      const shown = list.some((v) => v.id === settings.voice) || list.length ? list : [{ id: settings.voice, label: settings.voice }];
      const key = JSON.stringify(shown);
      if (key === voiceKey) return;
      voiceKey = key;
      $('select').replaceChildren(...shown.map((v) => new Option(v.label, v.id)));
      $('select').value = shown.some((v) => v.id === settings.voice) ? settings.voice : shown[0].id;
    };
    const showValue = (input) => {
      const label = input.parentElement.querySelector('output');
      if (label) label.textContent = input.name === 'voiceRate' ? `${input.valueAsNumber.toFixed(2)}x` : `${Math.round(input.valueAsNumber * 100)}%`;
    };

    showVoices(voices);
    for (const input of root.querySelectorAll('input')) {
      if (input.type === 'checkbox') input.checked = settings[input.name];
      else input.value = settings[input.name];
      showValue(input);
      input.addEventListener('input', () => {
        showValue(input);
        onChange({ [input.name]: input.type === 'checkbox' ? input.checked : input.valueAsNumber });
      });
    }
    $('select').addEventListener('change', (e) => onChange({ voice: e.target.value }));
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
    toggle.addEventListener('click', () => { on = !on; showToggle(); onToggle(on); });

    mount.append(host);
    wake();

    return {
      host,
      setVoices: showVoices,
      setStatus({ kind, text, aheadSec, sentence, voices: list, notice }) {
        if (list.length) showVoices(list);
        open.dataset.kind = kind;
        $('.status').dataset.kind = kind;
        $('.status').textContent = kind === 'reading' ? `${text} · sẵn ${aheadSec} giây` : text;
        $('.notice').textContent = kind === 'reading' ? notice : '';
        $('.caption').hidden = !(settings.showSubtitle && sentence);
        $('.caption').textContent = sentence?.text ?? '';
      },
      destroy() {
        clearTimeout(hideTimer);
        mount.removeEventListener('mousemove', wake);
        host.remove();
      },
    };
  };
})();
