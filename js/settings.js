'use strict';
/* ===== Settings in a browser =====
   The wallpaper is published on the web as well as in Wallpaper Engine, so every WE property has to be reachable
   without WE: a ⚙ button and a drawer. Inside WE this whole file returns early — WE has its own property UI.

   The control list is made from project.json (js/properties.js): a new property appears here by itself.

   **Only what differs from the default is kept** (fishy.settings.v2; Pit Wall kept everything at first, and a new
   default never reached anybody). The `fishy.` prefix matters: file:// pages share one origin with the sibling
   wallpapers. Every access is wrapped — storage throws in private mode and is wiped by WE's screensaver mode. */
(function () {
  if (window.wallpaperRegisterAudioListener) return;

  const KEY = 'fishy.settings.v2';
  const load = () => {
    try {
      return JSON.parse(localStorage.getItem(KEY)) || {};
    } catch (e) {
      return {};
    }
  };
  const save = v => {
    try {
      localStorage.setItem(KEY, JSON.stringify(v));
    } catch (e) {
      /* no storage: the settings last for this page */
    }
  };
  const saved = load();
  for (const k of Object.keys(saved)) if (!WE_PROPERTIES[k]) delete saved[k]; // a property that is no more
  const asProps = o => {
    const p = {};
    for (const k in o) p[k] = { value: o[k] };
    return p;
  };
  // before init (which runs once every script has): the page starts with them; what the address names still wins
  applyUserProperties(asProps(saved), 'web');

  const gear = document.getElementById('gear');
  if (gear) gear.hidden = false;
  const drawer = document.createElement('div');
  drawer.id = 'drawer';
  drawer.hidden = true;
  document.body.appendChild(drawer);

  const val = key => (saved[key] !== undefined ? saved[key] : WE_PROPERTIES[key].value);
  const set = (key, v) => {
    if (String(v) === String(WE_PROPERTIES[key].value)) delete saved[key];
    else saved[key] = v;
    save(saved);
    applyUserProperties(asProps({ [key]: v }), 'web');
  };

  /* for what is set elsewhere than in the drawer (her name: js/yard.js): kept, applied, and shown in the drawer too */
  window.SETTINGS = {
    set(key, v) {
      set(key, v);
      const el = drawer.querySelector(`[data-k="${key}"]`);
      if (el && el.type === 'text') el.value = v;
    },
  };

  // (not a colour — Wallpaper Engine's own scheme — nor what only Wallpaper Engine has: in a browser the view always
  // follows the ship, and a save code is put in by HER LOG below, never kept as a setting)
  const WE_ONLY = ['camerafollow', 'savecode'];
  const rows = Object.entries(WE_PROPERTIES)
    .filter(([k, d]) => d.type !== 'color' && !WE_ONLY.includes(k))
    .sort((a, b) => (a[1].order || 0) - (b[1].order || 0));
  let html = '<div class="hdr">SETTINGS<button id="drawerClose">×</button></div>';
  // what the page plays itself (js/sound.js): a browser's only, so it is no property
  if (SOUND.allowed)
    html +=
      [
        ['music', 'Shanties', 'musicVol'],
        ['sea', 'Sea, weather and gulls', 'seaVol'],
        ['works', 'Engine, winch and bell', 'worksVol'],
      ]
        .map(
          ([on, name, vol]) =>
            `<label class="row snd"><span>${name}</span><input type="checkbox" data-s="${on}"></label>` +
            `<label class="row snd"><span class="sub">Volume, %</span><input type="range" data-s="${vol}" min="0" max="100" step="1"><b></b></label>`
        )
        .join('') +
      '<div class="row snd" id="playing"><span></span><button>Next</button></div><div class="line"></div>';
  for (const [key, d] of rows) {
    const v = val(key);
    html += `<label class="row" data-key="${key}" data-cond="${d.condition || ''}"><span>${d.text}</span>`;
    if (d.type === 'bool') html += `<input type="checkbox" data-k="${key}"${v ? ' checked' : ''}>`;
    else if (d.type === 'slider')
      html += `<input type="range" data-k="${key}" min="${d.min}" max="${d.max}" step="${d.fraction ? 0.1 : 1}" value="${v}"><b>${v}</b>`;
    else if (d.type === 'combo')
      html +=
        `<select data-k="${key}">` +
        d.options
          .map(o => `<option value="${o.value}"${String(o.value) === String(v) ? ' selected' : ''}>${o.label}</option>`)
          .join('') +
        '</select>';
    else html += `<input type="text" data-k="${key}" maxlength="40">`;
    html += '</label>';
  }
  // her log moved by a code (js/log.js), and the page as an app (js/app.js)
  html +=
    '<div class="hdr">HER LOG</div>' +
    '<div class="row code"><button id="codeCopy">Copy its code</button><span id="codeSay"></span></div>' +
    '<div class="row code"><input type="text" id="codeIn" placeholder="A code from elsewhere" spellcheck="false" autocomplete="off"><button id="codeLoad">Load</button></div>' +
    '<div class="row app" id="appRow" hidden><span>As an app on this device</span><button id="appGo">Install</button></div>';
  html +=
    '<div class="hdr">PREVIEW AUDIO</div>' +
    `<div class="row audio"><button id="aDemo" class="on">${SOUND.allowed ? 'The page’s' : 'Synthetic'}</button>` +
    '<button id="aFile">Audio file…</button><button id="aMic">Microphone</button></div>' +
    '<input type="file" id="aPick" accept="audio/*" hidden>' +
    '<div class="note">Everything here mirrors the Wallpaper Engine properties and is stored in this browser.</div>';
  drawer.innerHTML = html;
  // (what was typed is a value, never a piece of the page)
  for (const el of drawer.querySelectorAll('input[type="text"][data-k]')) el.value = val(el.dataset.k);

  /* project.json conditions are tiny expressions like "timemode.value == 'fixed'": matching key and value is enough
     for the shapes in use */
  const applyConds = () => {
    for (const row of drawer.querySelectorAll('.row[data-cond]')) {
      const c = row.dataset.cond;
      if (!c) continue;
      const m = c.match(/^(\w+)\.value\s*==\s*'?([^']*)'?$/);
      row.style.display = !m || String(val(m[1])) === m[2] ? '' : 'none';
    }
  };
  applyConds();

  /* the sound's rows: as they are set, what is playing, and dead where there is nothing to play */
  const sounds = () => {
    const P = drawer.querySelector('#playing');
    if (!P) return;
    const none = SOUND.state === 'none',
      now = SOUND.now && SOUND.now.el;
    for (const el of drawer.querySelectorAll('[data-s]')) {
      const v = SOUND.set[el.dataset.s];
      el.disabled = none;
      if (el.type === 'checkbox') el.checked = v && !none;
      else {
        el.value = v;
        el.nextElementSibling.textContent = v;
      }
    }
    P.firstChild.textContent = none
      ? 'No sound files in this copy'
      : now
        ? '♪ ' + SOUND.now.f.title
        : SOUND.theirs
          ? '♪ your own'
          : SOUND.set.music
            ? '♪ …'
            : '';
    P.lastChild.hidden = !now;
  };
  SOUND.told = sounds;
  if (drawer.querySelector('#playing'))
    drawer.querySelector('#playing button').addEventListener('click', () => SOUND.next());

  drawer.addEventListener('input', e => {
    const el = e.target,
      key = el.dataset.k;
    if (el.dataset.s) {
      SOUND.change(el.dataset.s, el.type === 'checkbox' ? el.checked : +el.value);
      sounds();
    }
    if (!key) return;
    const v = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value;
    set(key, v);
    if (el.type === 'range') el.nextElementSibling.textContent = v;
    applyConds();
  });
  const say = t => (drawer.querySelector('#codeSay').textContent = t);
  drawer
    .querySelector('#codeCopy')
    .addEventListener('click', () => SAVE.copy().then(ok => say(ok ? 'Copied' : 'Could not copy')));
  drawer.querySelector('#codeLoad').addEventListener('click', () => {
    const v = drawer.querySelector('#codeIn').value;
    SAVE.load(v).then(ok => ok || say('That is no code of a log'));
  });
  const appRow = drawer.querySelector('#appRow');
  APP.told = () => (appRow.hidden = !APP.prompt);
  APP.told();
  drawer.querySelector('#appGo').addEventListener('click', () => APP.install());
  const toggle = () => {
    drawer.hidden = !drawer.hidden;
  };
  if (gear) gear.addEventListener('click', toggle);
  drawer.querySelector('#drawerClose').addEventListener('click', toggle);

  /* preview audio sources: no WE here, so the analyzer is fed from a synthetic track, a file or the microphone */
  const btns = {
    aDemo: drawer.querySelector('#aDemo'),
    aFile: drawer.querySelector('#aFile'),
    aMic: drawer.querySelector('#aMic'),
  };
  const mark = id => {
    for (const k in btns) btns[k].classList.toggle('on', k === id);
  };
  /* a file's or the microphone's source, with what it opened kept, so it can be closed (js/audio.js is a verbatim copy:
     its WebAudioSource has no stop, and a second file played over the first, the microphone stayed open) */
  const web = () => {
    const s = new WebAudioSource(a => window.onAudio(a));
    s._init = (mk, out) =>
      WebAudioSource.prototype._init.call(
        s,
        ctx => {
          s.ctx = ctx;
          return mk(ctx);
        },
        out
      );
    s.stop = () => {
      clearInterval(s.id);
      if (s.el) {
        s.el.pause();
        URL.revokeObjectURL(s.el.src);
      }
      if (s.stream) for (const t of s.stream.getTracks()) t.stop();
      if (s.ctx) s.ctx.close().catch(() => {});
    };
    return s;
  };
  const swap = (src, theirs = '') => {
    if (AUDIO_SRC && AUDIO_SRC !== src && AUDIO_SRC.stop) AUDIO_SRC.stop();
    AUDIO_SRC = src;
    SOUND.theirs = theirs; // (our music is silent under the user's own; before the microphone all of it)
    sounds();
  };
  btns.aDemo.addEventListener('click', () => {
    swap(new DemoSource(a => SOUND.demo(a)));
    mark('aDemo');
  });
  btns.aFile.addEventListener('click', () => drawer.querySelector('#aPick').click());
  btns.aMic.addEventListener('click', () => {
    const s = web();
    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then(stream => {
        s.stream = stream;
        s._init(ctx => ctx.createMediaStreamSource(stream), false);
        swap(s, 'mic');
        mark('aMic');
      })
      .catch(() => {});
  });
  drawer.querySelector('#aPick').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const s = web();
    s.startFile(f);
    swap(s, 'file');
    mark('aFile');
  });
})();
