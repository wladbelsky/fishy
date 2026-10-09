'use strict';
/* Browser-only settings drawer.
 *
 * The wallpaper is published on the web as well as in Wallpaper Engine, so every WE property has
 * to be reachable without WE. Inside WE this whole file returns early: WE has its own property UI,
 * and a second one on top of the wallpaper would just be in the way.
 *
 * The control list is generated from project.json (js/properties.js), so a new property appears
 * here automatically — never hand-maintain a second list.
 *
 * Values live in localStorage under a `fishy.` prefix: file:// pages share one origin, so an
 * unprefixed key would collide with the sibling wallpapers. Every access is wrapped — storage
 * throws in private mode and is wiped by WE's screensaver mode. */

(function () {
  if (window.wallpaperRegisterAudioListener) return;   // inside WE: nothing to do

  const KEY = 'fishy.settings';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const save = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* ignore */ } };

  let saved = load();
  const asProps = o => {
    const p = {};
    for (const k in o) p[k] = { value: o[k] };
    return p;
  };

  // stored values first, then whatever the URL asked for — a link should win over a stale drawer
  applyUserProperties(asProps(saved));
  if (window.__urlProps) applyUserProperties(window.__urlProps);

  const gear = document.getElementById('gear');
  if (gear) gear.hidden = false;

  const drawer = document.createElement('div');
  drawer.id = 'drawer';
  drawer.hidden = true;
  document.body.appendChild(drawer);

  const val = (key, def) => (saved[key] !== undefined ? saved[key] : def);
  const set = (key, v) => { saved[key] = v; save(saved); applyUserProperties(asProps({ [key]: v })); };

  const rows = Object.entries(WE_PROPERTIES)
    .filter(([, d]) => d.type !== 'color' || d.text !== 'ui_browse_properties_scheme_color')
    .sort((a, b) => (a[1].order || 0) - (b[1].order || 0));

  let html = '<div class="hdr">SETTINGS<button id="drawerClose">×</button></div>';
  for (const [key, d] of rows) {
    const v = val(key, d.value);
    html += `<label class="row" data-key="${key}" data-cond="${d.condition || ''}"><span>${d.text}</span>`;
    if (d.type === 'bool') {
      html += `<input type="checkbox" data-k="${key}"${v ? ' checked' : ''}>`;
    } else if (d.type === 'slider') {
      const stp = d.fraction ? 0.1 : 1;
      html += `<input type="range" data-k="${key}" min="${d.min}" max="${d.max}" step="${stp}" value="${v}"><b>${v}</b>`;
    } else if (d.type === 'combo') {
      html += `<select data-k="${key}">` +
        d.options.map(o => `<option value="${o.value}"${String(o.value) === String(v) ? ' selected' : ''}>${o.label}</option>`).join('') +
        '</select>';
    } else {
      html += `<input type="text" data-k="${key}" value="${v}">`;
    }
    html += '</label>';
  }
  html += '<div class="hdr">PREVIEW AUDIO</div>' +
    '<div class="row audio"><button id="aDemo" class="on">Synthetic</button>' +
    '<button id="aFile">Audio file…</button><button id="aMic">Microphone</button></div>' +
    '<input type="file" id="aPick" accept="audio/*" hidden>' +
    '<div class="note">Everything here mirrors the Wallpaper Engine properties and is stored in this browser.</div>';
  drawer.innerHTML = html;

  /* project.json conditions are tiny expressions like "timemode.value == \'fixed\'". Evaluating
   * them properly is not worth it; matching key/value is enough for the shapes we use. */
  const applyConds = () => {
    for (const row of drawer.querySelectorAll('.row[data-cond]')) {
      const c = row.dataset.cond;
      if (!c) continue;
      const m = c.match(/^(\w+)\.value\s*==\s*'?([^']*)'?$/);
      row.style.display = !m || String(val(m[1], WE_PROPERTIES[m[1]].value)) === m[2] ? '' : 'none';
    }
  };
  applyConds();

  drawer.addEventListener('input', e => {
    const el = e.target, key = el.dataset.k;
    if (!key) return;
    const v = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value;
    set(key, v);
    if (el.type === 'range') el.nextElementSibling.textContent = v;
    applyConds();
  });

  const toggle = () => { drawer.hidden = !drawer.hidden; };
  gear && gear.addEventListener('click', toggle);
  drawer.querySelector('#drawerClose').addEventListener('click', toggle);

  /* --- preview audio sources (no WE, so the analyzer needs feeding from somewhere) --- */
  const btns = { aDemo: drawer.querySelector('#aDemo'), aFile: drawer.querySelector('#aFile'), aMic: drawer.querySelector('#aMic') };
  const mark = id => { for (const k in btns) btns[k].classList.toggle('on', k === id); };
  const swap = src => { if (AUDIO_SRC && AUDIO_SRC.stop) AUDIO_SRC.stop(); AUDIO_SRC = src; };

  btns.aDemo.addEventListener('click', () => { swap(new DemoSource(a => window.onAudio(a))); mark('aDemo'); });
  btns.aFile.addEventListener('click', () => drawer.querySelector('#aPick').click());
  btns.aMic.addEventListener('click', () => {
    const s = new WebAudioSource(a => window.onAudio(a));
    s.startMic().then(() => { swap(s); mark('aMic'); }).catch(() => {});
  });
  drawer.querySelector('#aPick').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const s = new WebAudioSource(a => window.onAudio(a));
    s.startFile(f); swap(s); mark('aFile');
  });
})();
