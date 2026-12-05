// Preset: shell, sign in, library, posts. The editor lives in editor.js,
// the system page in system-page.js.
import { api } from './api.js';
import { px } from './px.js';
import { SYSTEM, ROLE_KEYS, newPostShape } from './system.js';
import { LOOKS } from './looks.js';
import { analyze, VERSION } from './analyze.js';
import { curate, byDay, roleOf, timeOf, timeOfDay, slideFor } from './curate.js';
import { renderSlide } from './render.js';
import { fontsReady } from './type.js';
import { suggestEmoji } from './caption.js';
import { takenAt } from './exif.js';
import { openEditor } from './editor.js';
import { renderSystem } from './system-page.js';

export const S = { me: null, items: [], byId: {}, posts: [], sel: new Set(), filter: 'all', anchor: null };
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const view = $('#view');
let dispose = null;

/* little things -------------------------------------------------------- */

// link: { href, label } adds one button-like link (Google Cloud pages only)
export function toast(msg, { ms = 3600, err = false, link = null } = {}) {
  const t = document.createElement('div');
  t.className = 'toast glass' + (err ? ' err' : '');
  const p = document.createElement('span');
  p.textContent = msg;
  t.append(p);
  if (link?.href && /^https:\/\/console\.cloud\.google\.com\//.test(link.href)) {
    const a = document.createElement('a');
    a.href = link.href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = link.label || 'Open';
    t.append(a);
    ms = Math.max(ms, 14000);
  }
  $('#toasts').append(t);
  requestAnimationFrame(() => t.classList.add('in'));
  let timer;
  const close = () => { t.classList.remove('in'); setTimeout(() => t.remove(), 300); };
  const arm = () => { clearTimeout(timer); timer = setTimeout(close, ms); };
  t.addEventListener('mouseenter', () => clearTimeout(timer)); // stay while you read it
  t.addEventListener('mouseleave', arm);
  arm();
}

// Errors from the server can carry a fix-it link (e.g. "turn on the Picker API")
const errToast = e => toast(e.message, { err: true, link: e.link && { href: e.link, label: 'Turn it on in Google Cloud ↗' } });

const statusEl = $('#status');
export function status(text, { progress = null, cancel = null } = {}) {
  if (!text) { statusEl.classList.remove('on'); return; }
  statusEl.innerHTML = `<span>${esc(text)}</span>${progress != null ? `<span class="bar"><i style="width:${Math.round(progress * 100)}%"></i></span>` : ''}${cancel ? '<button class="x" type="button">Cancel</button>' : ''}`;
  if (cancel) statusEl.querySelector('.x').onclick = cancel;
  statusEl.classList.add('on');
}

export const fmtTime = iso => iso ? new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s/g, ' ').toLowerCase() : '';
const fmtDay = k => k === 'undated' ? 'No date' : new Date(k + 'T12:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: new Date(k).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
export const ago = t => {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
};

function transition(fn) {
  if (document.startViewTransition && document.visibilityState === 'visible' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const t = document.startViewTransition(fn);
    t.ready.catch(() => {}); t.finished.catch(() => {}); t.updateCallbackDone.catch(e => console.error(e));
  } else fn();
}

/* data ----------------------------------------------------------------- */

async function loadMe() {
  S.me = await api.get('/api/me');
  renderWho();
}
export async function loadLibrary() {
  if (!S.me?.account) return;
  const { items } = await api.get('/api/library');
  S.items = items;
  S.byId = Object.fromEntries(items.map(i => [i.id, i]));
  for (const id of [...S.sel]) if (!S.byId[id]) S.sel.delete(id);
  analyzeAll();
}
export async function loadPosts() {
  if (!S.me?.account) return [];
  S.posts = (await api.get('/api/posts')).posts;
  return S.posts;
}

// Read every photo once, on this computer, and remember what we saw.
let analyzing = null;
export function analyzeAll() {
  if (analyzing) return analyzing;
  const todo = S.items.filter(i => !i.analysis || i.analysis.v !== VERSION);
  if (!todo.length) return Promise.resolve();
  analyzing = (async () => {
    let n = 0;
    for (const it of todo) {
      status(`Reading your photos, ${++n} of ${todo.length}`, { progress: n / todo.length });
      try {
        it.analysis = await analyze(`/media/${it.id}/thumb`);
        await api.patch(`/api/library/${it.id}`, { analysis: it.analysis });
        updateTile(it);
      } catch (e) { console.warn(e); }
    }
    status(null);
    analyzing = null;
  })();
  return analyzing;
}

/* header --------------------------------------------------------------- */

function renderWho() {
  const who = $('#who');
  $('#brand').innerHTML = `${px('spark')}Preset`;
  const a = S.me?.account;
  if (!a) { who.innerHTML = `<a href="#/signin">Sign in</a>`; return; }
  const name = a.provider === 'local' ? 'This computer' : (a.name || a.email);
  const initial = (name || '?').trim()[0].toUpperCase();
  who.innerHTML = `
    <button type="button" aria-haspopup="menu"><span class="av">${a.picture ? `<img src="${esc(a.picture)}" alt="" referrerpolicy="no-referrer">` : esc(initial)}</span><span>${esc(name)}</span></button>
    <div class="menu" role="menu">
      <p><b>${esc(name)}</b>${a.provider === 'google' ? esc(a.email) + '<br>' : ''}${S.me.google.connected ? 'Google Photos connected' : a.provider === 'local' ? 'Photos from this computer only' : 'Google Photos not connected'}</p>
      ${a.provider === 'local' ? `<a href="/auth/google">Sign in with Google Photos</a>` : `<a href="/auth/google">Switch Google account</a>`}
      <button type="button" data-act="logout">Sign out</button>
      <hr>
      <button type="button" data-act="forget" class="danger">Forget me on this computer…</button>
    </div>`;
  const menu = $('.menu', who);
  $('button', who).onclick = e => { e.stopPropagation(); menu.classList.toggle('open'); };
  document.addEventListener('click', () => menu.classList.remove('open'));
  menu.onclick = async e => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'logout') { await api.post('/auth/logout'); location.hash = '#/signin'; location.reload(); }
    if (act === 'forget') {
      const ok = await confirmDialog('Forget me on this computer?', `This deletes ${S.items.length} photo${S.items.length === 1 ? '' : 's'}, every post and ${a.provider === 'google' ? 'your Google sign-in (access is revoked with Google too)' : 'this profile'} from this computer. It can’t be undone. Nothing in your Google Photos is touched. Exports you already saved stay in the exports folder.`, 'Delete everything');
      if (!ok) return;
      await api.post('/api/account/forget');
      location.hash = '#/signin';
      location.reload();
    }
  };
}

function setNav(name) {
  $$('.nav [data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === name || (name === 'post' && a.dataset.nav === 'posts')));
}

export function confirmDialog(title, body, yes = 'OK') {
  return new Promise(resolve => {
    const d = document.createElement('dialog');
    d.className = 'dlg';
    d.innerHTML = `<form method="dialog" class="in"><h2>${esc(title)}</h2><p>${esc(body)}</p><div class="acts"><button class="btn ghost" value="no">Cancel</button><button class="btn" value="yes">${esc(yes)}</button></div></form>`;
    document.body.append(d);
    d.addEventListener('close', () => { resolve(d.returnValue === 'yes'); d.remove(); });
    d.showModal();
  });
}

/* sign in -------------------------------------------------------------- */

const ERRORS = {
  access_denied: 'You closed Google’s screen without allowing access. Try again when you’re ready.',
  photos_scope: 'Google signed you in but Photos access was left unticked. Try again and allow “View the photos you select”.',
  expired: 'That sign-in took too long. Try again.',
};

function viewSignin(q) {
  const g = S.me.google;
  const err = q.get('error');
  view.innerHTML = `
  <section class="hero">
    <h1><span class="l">Pick a day.</span><span class="l"><span class="hw">${px('spark')}Curate</span> it,</span><span class="l"><span class="hw">${px('drop')}grade</span> it,</span><span class="l"><span class="hw">${px('type')}type</span> and <span class="hw">${px('caption')}caption</span> it.</span></h1>
    <div class="hero-meta">
      <p class="intro">Preset turns your own photos into Instagram carousels that follow one system: warm flash, one thin lowercase font, a day told morning to night, a caption that barely tries. It runs on this computer. Google only shares the photos you pick in its own window, and they are saved here, not anywhere else.</p>
      <div class="now">
        ${err ? `<p class="notice"><b>Not signed in.</b> ${esc(ERRORS[err] || err)}</p>` : ''}
        ${g.configured
          ? `<a class="btn" href="/auth/google">${px('cloud')}Continue with Google Photos</a>`
          : `<a class="btn" href="#/setup">${px('cloud')}Set up Google Photos</a><p class="small muted">One-time, about five minutes. Preset needs its own Google OAuth client so every person signs in with their own account.</p>`}
        <button class="link" type="button" id="local">Use photos from this computer instead</button>
        <p class="small muted">Each person signs in with their own Google account. Their photos, posts and sign-in are kept apart in <code>data/accounts</code> and never leave this machine.</p>
      </div>
    </div>
  </section>`;
  $('#local').onclick = async () => { await api.post('/auth/local'); await loadMe(); location.hash = '#/library'; };
}

/* setup ---------------------------------------------------------------- */

async function viewSetup() {
  const cfg = await api.get('/api/setup');
  const origin = location.origin;
  view.innerHTML = `
  <section class="page">
    <h1>Connect Google Photos</h1>
    <p class="muted" style="margin-top:18px;max-width:40em;line-height:1.4;font-size:16px">Google asks every app that reads Photos to have its own OAuth client. You make it once; after that anyone you add can sign in with their own account. Their photos come straight to this computer.</p>
    <div class="brief">
      <div class="brief-row"><h2><span class="n">01</span>Make a project</h2><div class="brief-body"><p>Open <a href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noopener">Google Cloud Console</a> and create a project. Call it Preset.</p></div></div>
      <div class="brief-row"><h2><span class="n">02</span>Turn on the Picker</h2><div class="brief-body"><p>In <b>APIs &amp; Services → Library</b>, search <b>Google Photos Picker API</b> and press Enable. (Not the Library API: Google closed that to new apps in 2025. The Picker is how Photos is shared now.)</p></div></div>
      <div class="brief-row"><h2><span class="n">03</span>Consent screen</h2><div class="brief-body"><p>In <b>Google Auth Platform</b>, set the audience to <b>External</b> and leave it in <b>Testing</b>.</p><p>Add every person who will use Preset under <b>Test users</b>, using the Gmail they keep their photos in. Up to 100. Anyone not on the list can’t sign in.</p></div></div>
      <div class="brief-row"><h2><span class="n">04</span>Make a client</h2><div class="brief-body"><p>Under <b>Clients → Create client</b>, pick <b>Desktop app</b>. It works with any local address, so there is nothing else to fill in.</p><p class="muted">Prefer a Web application client? Add this as an authorised redirect URI:<br><code class="uri">${esc(origin)}/auth/google/callback</code></p></div></div>
      <div class="brief-row"><h2><span class="n">05</span>Paste it here</h2><div class="brief-body">
        ${cfg.source === 'env'
          ? `<p>Using the client from <code>.env</code> (${esc(cfg.clientIdHint)}). Edit that file to change it.</p><p><a class="btn" href="/auth/google">${px('cloud')}Sign in with Google</a></p>`
          : `<p>${cfg.configured ? `A client is saved (${esc(cfg.clientIdHint)}). Paste a new one to replace it.` : 'Copy the client ID and secret from the client you just made.'} They’re saved to <code>data/config.local.json</code> on this computer only.</p>
          <form id="setup">
            <input class="field" name="clientId" placeholder="Client ID  ·  ….apps.googleusercontent.com" autocomplete="off" spellcheck="false" required>
            <input class="field" name="clientSecret" placeholder="Client secret" type="password" autocomplete="off" required>
            <div class="row"><button class="btn" type="submit">${px('check')}Save and sign in</button>${cfg.configured ? `<a class="link" href="/auth/google">Sign in with the saved one</a>` : ''}</div>
          </form>`}
      </div></div>
      <div class="brief-row"><h2><span class="n">06</span>When you sign in</h2><div class="brief-body"><p>Google will warn that the app isn’t verified. That’s expected for your own testing client: choose <b>Continue</b>. Allow “View the photos you select”, then pick photos in Google’s window whenever you want to bring more in.</p></div></div>
    </div>
  </section>`;
  const form = $('#setup');
  if (form) form.onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(form);
    try {
      await api.post('/api/setup', { clientId: fd.get('clientId').trim(), clientSecret: fd.get('clientSecret').trim() });
      location.href = '/auth/google';
    } catch (err) { toast(err.message, { err: true }); }
  };
}

/* library -------------------------------------------------------------- */

const FILTERS = [
  ['all', 'All', 'grid'], ['person', 'Person', 'person'], ['place', 'Place', 'place'], ['detail', 'Detail', 'detail'],
  ['food', 'Food', 'food'], ['video', 'Videos', 'play'], ['guess', 'Unsorted', 'tip'],
];
const matches = (it, f) => f === 'all' ? true : f === 'video' ? it.type === 'video' : f === 'guess' ? !it.role : it.type !== 'video' && roleOf(it) === f;

function tile(it) {
  const role = roleOf(it);
  const guess = !it.role;
  const pal = (it.analysis?.palette || []).map(c => `<i style="background:${c}"></i>`).join('');
  return `<figure class="ph${S.sel.has(it.id) ? ' sel' : ''}" data-id="${it.id}">
    <div class="thumb" data-act="sel"><span class="tick">${px('check')}</span>${it.type === 'video' ? `<span class="vid">${px('play')}Video</span>` : ''}<img src="/media/${it.id}/thumb" alt="" loading="lazy" decoding="async" onload="this.classList.add('in')"><span class="pal">${pal}</span></div>
    <figcaption><button class="role${guess ? ' guess' : ''}" data-act="role" type="button" title="${guess ? 'A guess. Click to change' : 'Click to change'}">${px(SYSTEM.roles[role].px)}<span>${SYSTEM.roles[role].label}</span></button><span class="t">${fmtTime(it.createTime)}</span></figcaption>
  </figure>`;
}
function updateTile(it) {
  const el = view.querySelector(`.ph[data-id="${CSS.escape(it.id)}"]`);
  if (el) el.outerHTML = tile(it);
}

function viewLibrary() {
  const g = S.me.google;
  const items = S.items.filter(i => !i.hidden);
  const visible = items.filter(i => matches(i, S.filter));
  const days = byDay(visible);
  const counts = Object.fromEntries(FILTERS.map(([k]) => [k, items.filter(i => matches(i, k)).length]));
  const pickBtn = g.connected
    ? `<button class="btn" type="button" data-act="pick">${px('cloud')}Pick from Google Photos</button>`
    : g.configured ? `<a class="btn" href="/auth/google">${px('cloud')}Connect Google Photos</a>` : `<a class="btn" href="#/setup">${px('cloud')}Set up Google Photos</a>`;

  view.innerHTML = `
  <section class="lib-head">
    <h1>Library<small>${items.length ? `${items.length} photo${items.length === 1 ? '' : 's'} across ${byDay(items).length} day${byDay(items).length === 1 ? '' : 's'}, on this computer` : 'Nothing here yet'}</small></h1>
    <div class="actions">${pickBtn}<label class="btn ghost">${px('monitor')}Add from this computer<input type="file" id="files" multiple accept="image/jpeg,image/png,image/webp" hidden></label></div>
  </section>
  ${items.length ? `
  <div class="filters">${FILTERS.map(([k, label, icon]) => `<button type="button" class="pill${S.filter === k ? ' on' : ''}" data-filter="${k}"${counts[k] || k === 'all' ? '' : ' hidden'}>${px(icon)}${label} <span class="muted">${counts[k]}</span></button>`).join('')}
    <span class="sp"></span><button type="button" class="pill" data-act="selall">${px('check')}Select all shown</button></div>
  ${days.map(([k, list]) => {
    const arc = [...new Set(list.map(i => timeOfDay(i.createTime)).filter(Boolean))].join(' → ');
    return `<section class="day" data-day="${k}">
      <div class="day-head"><h3>${esc(fmtDay(k))}</h3><span class="muted">${list.length} photo${list.length === 1 ? '' : 's'}${arc ? ' · ' + arc : ''}</span>
      <span class="acts"><button class="link" type="button" data-act="selday">Select day</button>${list.filter(i => i.type !== 'video').length >= 4 ? `<button class="link" type="button" data-act="dayDump">Make a dump from this day</button>` : ''}</span></div>
      <div class="grid">${list.map(tile).join('')}</div>
    </section>`;
  }).join('')}` : `
  <section class="empty" id="empty">
    <div class="paper">
      <h2>${px('cloud')}From Google Photos</h2>
      <p>Opens Google’s own picker in a new window. Choose a day, a trip, an album, up to 300 at a time. Only what you pick is shared, and Preset saves a copy here because Google’s links expire after an hour.</p>
      ${pickBtn}
    </div>
    <div class="paper">
      <h2>${px('monitor')}From this computer</h2>
      <p>Drop JPEG, PNG or WebP files anywhere on this page. Preset reads when each was taken so the day still runs morning to night. iPhone HEIC files need exporting as JPEG first.</p>
      <label class="btn ghost">Choose files<input type="file" id="files2" multiple accept="image/jpeg,image/png,image/webp" hidden></label>
    </div>
  </section>`}
  <div class="selbar glass" id="selbar"></div>`;
  renderSelbar();
}

function renderSelbar() {
  const bar = $('#selbar');
  if (!bar) return;
  const n = S.sel.size;
  bar.classList.toggle('on', n > 0);
  if (!n) return;
  const stills = [...S.sel].filter(id => S.byId[id]?.type !== 'video').length;
  bar.innerHTML = `<span class="n">${n} selected</span>
    <button class="pill" type="button" data-make="list" ${stills ? '' : 'disabled'}>${px('page')}List carousel</button>
    <button class="pill" type="button" data-make="dump" ${stills ? '' : 'disabled'}>${px('grid')}Themed dump</button>
    <button class="pill" type="button" data-make="reel">${px('reel')}Reel plan</button>
    <span class="div"></span>
    <button class="pill" type="button" data-act="remove">Remove from Preset</button>
    <button class="pill" type="button" data-act="clear">Clear</button>`;
}

function flatVisible() {
  return $$('.ph', view).map(el => el.dataset.id);
}

view.addEventListener('click', async e => {
  if (!location.hash.startsWith('#/library') && location.hash !== '' && location.hash !== '#/') return;
  const t = e.target;
  const f = t.closest('[data-filter]');
  if (f) { S.filter = f.dataset.filter; return viewLibrary(); }
  const make = t.closest('[data-make]');
  if (make) return createPost(make.dataset.make, [...S.sel]);
  const act = t.closest('[data-act]')?.dataset.act;
  const ph = t.closest('.ph');
  if (act === 'pick') return pickFromGoogle();
  if (act === 'sel' && ph) {
    const id = ph.dataset.id;
    if (e.shiftKey && S.anchor) {
      const order = flatVisible();
      const [a, b] = [order.indexOf(S.anchor), order.indexOf(id)].sort((x, y) => x - y);
      order.slice(a, b + 1).forEach(x => S.sel.add(x));
      $$('.ph', view).forEach(el => el.classList.toggle('sel', S.sel.has(el.dataset.id)));
    } else {
      S.sel.has(id) ? S.sel.delete(id) : S.sel.add(id);
      ph.classList.toggle('sel', S.sel.has(id));
      S.anchor = id;
    }
    return renderSelbar();
  }
  if (act === 'role' && ph) {
    const it = S.byId[ph.dataset.id];
    const next = ROLE_KEYS[(ROLE_KEYS.indexOf(roleOf(it)) + (it.role ? 1 : 0)) % ROLE_KEYS.length];
    it.role = next; // first click confirms the guess, later clicks cycle
    updateTile(it);
    api.patch(`/api/library/${it.id}`, { role: next }).catch(err => toast(err.message, { err: true }));
    return;
  }
  if (act === 'selday') {
    const ids = $$('.ph', t.closest('.day')).map(el => el.dataset.id);
    const all = ids.every(id => S.sel.has(id));
    ids.forEach(id => all ? S.sel.delete(id) : S.sel.add(id));
    $$('.ph', view).forEach(el => el.classList.toggle('sel', S.sel.has(el.dataset.id)));
    return renderSelbar();
  }
  if (act === 'dayDump') {
    const ids = $$('.ph', t.closest('.day')).map(el => el.dataset.id);
    return createPost('dump', ids);
  }
  if (act === 'selall') {
    flatVisible().forEach(id => S.sel.add(id));
    $$('.ph', view).forEach(el => el.classList.add('sel'));
    return renderSelbar();
  }
  if (act === 'clear') { S.sel.clear(); $$('.ph.sel', view).forEach(el => el.classList.remove('sel')); return renderSelbar(); }
  if (act === 'remove') {
    const n = S.sel.size;
    const ok = await confirmDialog(`Remove ${n} photo${n === 1 ? '' : 's'} from Preset?`, 'They’re deleted from this computer’s Preset library and from any post that uses them. Your Google Photos stay exactly as they are.', 'Remove');
    if (!ok) return;
    await api.post('/api/library/bulk-delete', { ids: [...S.sel] });
    S.sel.clear();
    await loadLibrary();
    viewLibrary();
  }
});

view.addEventListener('change', e => {
  if (e.target.id === 'files' || e.target.id === 'files2') addFiles(e.target.files);
});

/* bringing photos in --------------------------------------------------- */

async function scaled(bmp, max, q) {
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = new OffscreenCanvas(Math.round(bmp.width * s), Math.round(bmp.height * s));
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c.convertToBlob({ type: 'image/jpeg', quality: q });
}

export async function addFiles(fileList) {
  if (!S.me?.account) { toast('Sign in first.'); return; }
  const files = [...fileList];
  const ok = files.filter(f => /^image\/(jpeg|png|webp)$/.test(f.type));
  const skipped = files.length - ok.length;
  if (!ok.length) { toast(skipped ? 'Those files aren’t JPEG, PNG or WebP. Export HEIC as JPEG first.' : 'No photos there.', { err: true }); return; }
  let n = 0;
  for (const f of ok) {
    status(`Adding ${++n} of ${ok.length} from this computer`, { progress: n / ok.length });
    try {
      const created = (await takenAt(f)) || new Date(f.lastModified).toISOString();
      const bmp = await createImageBitmap(f);
      const full = await scaled(bmp, 2400, 0.92);
      const thumb = await scaled(bmp, 640, 0.85);
      const q = new URLSearchParams({ name: f.name, createTime: created, w: bmp.width, h: bmp.height });
      const item = await api.post(`/api/library/upload?${q}`, full, { 'content-type': 'image/jpeg' });
      await api.post(`/api/library/upload?kind=thumb&id=${item.id}`, thumb, { 'content-type': 'image/jpeg' });
    } catch (e) { console.warn(e); toast(`Couldn’t add ${f.name}`, { err: true }); }
  }
  status(null);
  toast(`${ok.length} photo${ok.length === 1 ? '' : 's'} added${skipped ? `. Skipped ${skipped} that weren’t JPEG, PNG or WebP` : ''}.`);
  await loadLibrary();
  if (location.hash.startsWith('#/library') || !location.hash || location.hash === '#/') viewLibrary();
}

let picking = null;
async function pickFromGoogle() {
  if (picking) return;
  const win = window.open('about:blank', 'preset-picker', 'width=1120,height=820'); // open now, before awaits, so it isn't blocked
  let s;
  try {
    s = await api.post('/api/picker/sessions');
  } catch (e) {
    win?.close();
    if (e.reauth) { toast('Google needs you to sign in again.'); setTimeout(() => (location.href = '/auth/google'), 900); }
    else errToast(e);
    return;
  }
  const uri = s.pickerUri.replace(/\/$/, '') + '/autoclose';
  if (win && !win.closed) win.location.href = uri; else window.open(uri, '_blank');
  let stop = false;
  picking = { cancel: () => { stop = true; api.del(`/api/picker/sessions/${encodeURIComponent(s.id)}`).catch(() => {}); status(null); picking = null; } };
  status('Choose photos in the Google Photos window, then press Done', { cancel: picking.cancel });
  const started = Date.now();
  let wait = Math.max(2000, Math.min(s.pollMs || 4000, 6000));
  while (!stop) {
    await new Promise(r => setTimeout(r, wait));
    if (stop) break;
    if (Date.now() - started > 30 * 60_000) { toast('The Google Photos window timed out. Try again.', { err: true }); break; }
    let st;
    try { st = await api.get(`/api/picker/sessions/${encodeURIComponent(s.id)}`); }
    catch (e) { errToast(e); break; }
    if (st.status === 'waiting') continue;
    wait = 700;
    if (st.status === 'importing') { status(`Bringing ${st.total || ''} photos to this computer, ${st.done} done`, { progress: st.total ? st.done / st.total : 0, cancel: null }); continue; }
    if (st.status === 'error') { toast(st.error || 'Import failed.', { err: true }); break; }
    if (st.status === 'done') {
      toast(`${st.items.length} photo${st.items.length === 1 ? '' : 's'} saved to this computer${st.failed ? `, ${st.failed} couldn’t be downloaded` : ''}.`);
      await loadLibrary();
      st.items.forEach(id => S.sel.add(id));
      if (location.hash.startsWith('#/library') || !location.hash) viewLibrary();
      break;
    }
  }
  status(null);
  picking = null;
}

// drag files anywhere
let dragDepth = 0;
const dz = $('#dropzone');
addEventListener('dragenter', e => { if (!S.me?.account || !e.dataTransfer?.types.includes('Files')) return; dragDepth++; dz.classList.add('on'); });
addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; dz.classList.remove('on'); } });
addEventListener('dragover', e => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
addEventListener('drop', e => {
  if (!e.dataTransfer?.files?.length) return;
  e.preventDefault();
  dragDepth = 0; dz.classList.remove('on');
  addFiles(e.dataTransfer.files);
});

/* making a post -------------------------------------------------------- */

function guessTheme(items) {
  const a = items.map(i => i.analysis).filter(Boolean);
  if (!a.length) return 'everyday';
  const avg = k => a.reduce((s, x) => s + (x[k] || 0), 0) / a.length;
  const days = new Set(items.map(i => i.createTime && new Date(i.createTime).toLocaleDateString('en-CA'))).size;
  if (days >= 2 && (avg('sky') > 0.12 || avg('blue') > 0.1 || avg('sat') > 0.42)) return 'trip';
  if (avg('brightness') < 0.33 && avg('warmth') > 0.07) return 'festive';
  const months = items.map(i => i.createTime && new Date(i.createTime).getMonth()).filter(m => m != null);
  const m = months.sort()[Math.floor(months.length / 2)];
  if ([8, 9, 10].includes(m) && avg('warmth') > 0.05) return 'autumn';
  return 'everyday';
}

function defaultTitle(items) {
  const t = items.map(timeOf).filter(Boolean).sort((a, b) => a - b);
  if (!t.length) return 'untitled';
  const f = d => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toLowerCase();
  return f(t[0]) === f(t[t.length - 1]) ? f(t[0]) : `${f(t[0])} – ${f(t[t.length - 1])}`;
}

export async function createPost(kind, ids) {
  const items = ids.map(id => S.byId[id]).filter(Boolean);
  if (!items.length) return;
  if (kind !== 'reel' && items.filter(i => i.type !== 'video').length < 1) { toast('Carousels are stills only. Pick some photos.'); return; }
  status('Reading the photos first');
  await analyzeAll();
  status(null);
  const theme = guessTheme(items);
  const post = newPostShape(kind, theme);
  post.title = defaultTitle(items);
  post.source = items.map(i => i.id);
  if (kind === 'reel') {
    post.slides = [...items].sort((a, b) => timeOf(a) - timeOf(b)).slice(0, 40).map(slideFor);
    post.reel.mode = theme === 'trip' ? 'fast' : 'slow';
    if (post.reel.mode === 'fast') post.slides.forEach(s => { if (S.byId[s.photo]?.analysis?.landscape) s.letterbox = true; });
  } else {
    const stills = items.filter(i => i.type !== 'video');
    post.slides = curate(stills, { target: stills.length <= SYSTEM.slides.max ? stills.length : 15, kind });
  }
  post.caption.emoji = suggestEmoji(post, items).slice(0, 1);
  if (kind === 'list') post.caption.signoff = '';
  const saved = await api.post('/api/posts', post);
  S.sel.clear();
  location.hash = '#/post/' + saved.id;
}

/* posts ---------------------------------------------------------------- */

async function viewPosts() {
  await loadPosts();
  const kindLabel = { list: 'List carousel', dump: 'Themed dump', reel: 'Reel plan' };
  const kindIcon = { list: 'page', dump: 'grid', reel: 'reel' };
  view.innerHTML = `
  <section class="lib-head"><h1>Posts<small>${S.posts.length ? `${S.posts.length} on this computer` : 'Select photos in your library to start one'}</small></h1>
  <div class="actions"><a class="btn ghost" href="#/library">${px('plus')}New from library</a></div></section>
  ${S.posts.length ? `<section class="posts">${S.posts.map((p, i) => `
    <a class="post rv" style="--rv:${i * 40}ms" href="#/post/${p.id}">
      <div class="thumb"><canvas data-post="${p.id}"></canvas></div>
      <h2>${esc(p.title || 'untitled')}</h2>
      <div class="tags"><span class="pill">${px(kindIcon[p.kind] || 'grid')}${kindLabel[p.kind] || p.kind}</span><span class="pill">${px('drop')}${esc(LOOKS[p.look]?.label || (p.look ? 'My look' : SYSTEM.themes[p.theme]?.label || p.theme))}</span><span class="pill">${px('grid')}${p.slides?.length || 0} ${p.kind === 'reel' ? 'shots' : 'slides'}</span></div>
      <p>Edited ${ago(p.updatedAt)}${p.exportedAt ? ` · exported ${ago(p.exportedAt)}` : ''}</p>
    </a>`).join('')}</section>` : `
  <section class="empty"><div class="paper"><h2>${px('page')}List carousel</h2><p>One idea per slide, words on every slide. The reassuring, anti-perfect kind that tends to travel furthest.</p></div>
  <div class="paper"><h2>${px('grid')}Themed dump</h2><p>A day or a trip, morning to night, no words after the cover. The theme comes from the grade and what’s in the photos.</p></div></section>`}`;
  for (const c of $$('canvas[data-post]', view)) {
    const p = S.posts.find(x => x.id === c.dataset.post);
    const s = p?.slides?.[0];
    if (!s || !S.byId[s.photo]) continue;
    fontsReady(p).then(() => renderSlide(c, { post: p, slide: s, index: 0, item: S.byId[s.photo], width: 440 }));
  }
}

/* router --------------------------------------------------------------- */

async function route() {
  const [path, query] = location.hash.slice(1).split('?');
  const parts = (path || '').split('/').filter(Boolean);
  const q = new URLSearchParams(query || '');
  const name = parts[0] || 'library';
  if (dispose) { dispose(); dispose = null; }
  document.body.classList.remove('editing');
  setNav(name);
  if (!S.me.account && !['setup', 'system', 'signin'].includes(name)) return transition(() => viewSignin(q));
  if (name === 'signin') return transition(() => viewSignin(q));
  if (name === 'setup') return viewSetup();
  if (name === 'system') return transition(() => { dispose = renderSystem(view); });
  if (name === 'posts') return viewPosts();
  if (name === 'post') { document.body.classList.add('editing'); dispose = await openEditor(view, parts[1]); return; }
  transition(viewLibrary);
}

(async function start() {
  try {
    await loadMe();
    if (S.me.account) await loadLibrary();
  } catch (e) {
    view.innerHTML = `<section class="page"><h1>Preset can’t reach its server.</h1><p class="muted" style="margin-top:16px">Run <code>npm start</code> in the preset folder, then reload.</p></section>`;
    return;
  }
  addEventListener('hashchange', route);
  route();
})();
