// The post editor: the look on the left, the slide in the middle with an
// Add bar under it, and slide / caption / check on the right. Everything
// saves as you go, and ⌘Z is part of the process.
import { S, $, $$, esc, toast, confirmDialog, fmtTime, loadPosts, analyzeAll } from './app.js';
import { api } from './api.js';
import { px } from './px.js';
import { SYSTEM, ROLE_KEYS, emojiMax } from './system.js';
import { GRADES, GRADE_KEYS } from './grade.js';
import { FONTS, COLORS, CASES, WRAPS, STYLES, LOOKS, colorHex, colorLabel, applyLook, lookFromPost, lookOf } from './looks.js';
import { renderSlide, wordsFor, toBlob } from './render.js';
import { breakLines, fontsReady, ANCHORS, lower, typeOpts, LAYER_KINDS, DATE_FORMATS, dateText } from './type.js';
import { curate, curateBy, CURATIONS, resequence, markFiller, roleOf, strengthOf, timeOf, timeOfDay, slideFor, byDay } from './curate.js';
import { buildCaption, lintCaption, tidy, loosen, suggestEmoji } from './caption.js';
import { systemChecks, score } from './checks.js';
import { topicOf, writeSlides, lineFor, coverIdeas, captionIdeas, emptySlots } from './write.js';
import { listFont } from './system.js';

const pad = n => String(n).padStart(2, '0');
const KIND = {
  list: { label: 'List carousel', px: 'page', help: 'One idea per slide, words on every slide. Reassuring, anti-perfect, the kind that travels furthest.' },
  dump: { label: 'Themed dump', px: 'grid', help: 'A day or a trip. Words after the cover are up to you; the theme comes from the look and what’s in the photos.' },
  reel: { label: 'Reel plan', px: 'reel', help: 'The exception, for moments that need motion. Preset plans the cut and makes the hook frame; you edit the video.' },
};
const uid = () => 'l' + Math.random().toString(36).slice(2, 9);
const fontOptions = (sel, { blank = '' } = {}) => {
  const groups = [...new Set(FONTS.map(f => f.group))];
  return (blank ? `<option value=""${!sel ? ' selected' : ''}>${blank}</option>` : '') +
    groups.map(g => `<optgroup label="${g}">${FONTS.filter(f => f.group === g).map(f => `<option value="${f.id}"${sel === f.id ? ' selected' : ''}>${f.label}${f.note ? ` · ${f.note}` : ''}</option>`).join('')}</optgroup>`).join('');
};
const swatches = (sel, attr, { inherit = '' } = {}) => `<div class="swatches">${inherit ? `<button type="button" class="inherit${!sel ? ' on' : ''}" ${attr}="" title="${inherit}" aria-label="${inherit}">${px('dot')}</button>` : ''}${COLORS.map(c => `<button type="button" class="${sel === c.id ? 'on' : ''}" ${attr}="${c.id}" style="background:${c.hex}" title="${c.label}" aria-label="${c.label}"></button>`).join('')}<label class="custom${sel && sel.startsWith('#') ? ' on' : ''}" title="Any colour"><input type="color" ${attr}-pick value="${sel && sel.startsWith('#') ? sel : '#E8D7F1'}"><span style="background:${sel && sel.startsWith('#') ? sel : 'conic-gradient(#f6d5d8,#f7ebaf,#c9eedc,#cde6f6,#d2c8f2,#f6d5d8)'}"></span></label></div>`;
const seg = (obj, cur, attr) => `<div class="seg tight">${Object.entries(obj).map(([k, l]) => `<button type="button" class="pill${cur === k ? ' on' : ''}" ${attr}="${k}">${l}</button>`).join('')}</div>`;

export async function openEditor(view, id) {
  let post;
  try { post = await api.get(`/api/posts/${encodeURIComponent(id)}`); }
  catch { view.innerHTML = `<section class="page"><h1>That post isn’t here.</h1><p style="margin-top:16px"><a class="link" href="#/posts">Back to posts</a></p></section>`; return null; }
  if (!S.posts.length) loadPosts().catch(() => {});
  if (!S.looks) api.get('/api/looks').then(r => { S.looks = r.looks || []; if (!E.dead) renderLeft(); }).catch(() => { S.looks = []; });
  const before = post.slides.length;
  post.slides = post.slides.filter(s => S.byId[s.photo]);
  // older posts: fill in what's new
  post.type = { case: 'lower', wrap: 'short', style: 'plain', ...post.type };
  post.look = post.look || 'diary';
  post.curation = post.curation || 'day';
  post.slides.forEach(s => { s.layers = s.layers || []; });
  await fontsReady(post);

  const E = {
    post, i: 0, tab: post.kind === 'reel' ? 'plan' : 'slide', sel: null,
    snapshot: JSON.stringify(post), history: [], future: [], lastKey: null, lastAt: 0,
    text: null, boxes: [], view: null, compare: false, dead: false, saveT: null, saving: false,
    seed: { text: 1, frag: 1, cap: 1, cover: 1 },
  };
  const byId = () => S.byId;
  const slide = () => E.post.slides[E.i];
  const layer = () => slide()?.layers?.find(l => l.id === E.sel) || null;

  view.innerHTML = `
  <div class="ed">
    <aside class="ed-left" id="left"></aside>
    <section class="stage">
      <div class="stage-top">
        <a href="#/posts" class="pill">${px('back')}Posts</a>
        <input class="title" id="title" aria-label="Post name" spellcheck="false" placeholder="name this post, Preset writes from it">
        <span class="saved" id="saved">Saved</span>
        <button class="btn small" id="export" type="button">${px('arrow')}Export</button>
      </div>
      <div class="frame-wrap" id="wrap">
        <div class="frame" id="frame">
          <canvas id="main" aria-label="Slide preview"></canvas>
          <div class="boxes" id="boxes"></div>
          <div class="nav-arrows"><button class="prev glass" type="button" aria-label="Previous slide">${px('back')}</button><button class="next glass" type="button" aria-label="Next slide">${px('back')}</button></div>
          <div class="hud glass" id="hud"></div>
          <button class="compare glass" id="compare" type="button" title="Hold, or hold B">Hold to compare</button>
        </div>
      </div>
      <div class="addbar" id="addbar"></div>
      <div class="strip" id="strip"></div>
    </section>
    <aside class="ed-right"><div class="tabs" id="tabs" role="tablist"></div><div class="tabpane" id="pane"></div></aside>
  </div>`;
  const left = $('#left'), pane = $('#pane'), tabs = $('#tabs'), strip = $('#strip'), main = $('#main'), frame = $('#frame'), wrap = $('#wrap'), boxesEl = $('#boxes'), addbar = $('#addbar');
  $('#title').value = post.title || '';
  if (before !== post.slides.length) toast(`${before - post.slides.length} slide${before - post.slides.length === 1 ? ' was' : 's were'} dropped: the photo is no longer in your library.`);

  /* state changes, undo, save ----------------------------------------- */

  function change(fn, { key = null, redraw = 'all' } = {}) {
    const now = Date.now();
    if (!(key && E.lastKey === key && now - E.lastAt < 1000)) {
      E.history.push(E.snapshot);
      if (E.history.length > 100) E.history.shift();
      E.future = [];
    }
    E.lastKey = key; E.lastAt = now;
    fn(E.post);
    E.snapshot = JSON.stringify(E.post);
    scheduleSave();
    redrawFor(redraw);
  }
  function restore(json) {
    E.post = JSON.parse(json);
    E.snapshot = json;
    E.i = Math.min(E.i, Math.max(0, E.post.slides.length - 1));
    if (!layer()) E.sel = null;
    $('#title').value = E.post.title || '';
    scheduleSave();
    redrawFor('all');
  }
  function undo() { if (!E.history.length) return toast('Nothing to undo.'); E.future.push(E.snapshot); restore(E.history.pop()); E.lastKey = null; }
  function redo() { if (!E.future.length) return; E.history.push(E.snapshot); restore(E.future.pop()); E.lastKey = null; }

  function scheduleSave() {
    $('#saved').textContent = 'Saving…';
    clearTimeout(E.saveT);
    E.saveT = setTimeout(save, 500);
  }
  async function save() {
    E.saveT = null;
    try {
      const saved = await api.put(`/api/posts/${E.post.id}`, E.post);
      E.post.updatedAt = saved.updatedAt;
      const k = S.posts.findIndex(p => p.id === E.post.id);
      if (k >= 0) S.posts[k] = { ...S.posts[k], ...E.post }; else S.posts.unshift({ ...E.post });
      if (!E.saveT) $('#saved').textContent = 'Saved';
    } catch (e) { $('#saved').textContent = 'Not saved'; toast(e.message, { err: true }); }
  }

  function redrawFor(what) {
    if (what === 'none') return;
    if (what === 'caption') { renderCaptionPreview(); renderTabs(); return; }
    if (what === 'main') { requestDraw(); return; }
    if (what === 'slide') { requestDraw(); drawThumb(E.i); renderTabs(); renderHud(); return; }
    if (what === 'layer') { requestDraw(); drawThumb(E.i); return; }
    renderLeft(); renderStrip(); renderTabs(); renderPane(); renderHud(); renderAddbar(); requestDraw();
  }

  /* main canvas -------------------------------------------------------- */

  function fit() {
    const r = wrap.getBoundingClientRect();
    const cs = getComputedStyle(wrap);
    const w = r.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const h = r.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const fw = Math.max(120, Math.min(w, h * 0.8));
    frame.style.width = fw + 'px';
    frame.style.height = fw * 1.25 + 'px';
    requestDraw();
  }
  const ro = new ResizeObserver(fit);
  ro.observe(wrap);

  let drawing = false, dirty = false;
  async function requestDraw() {
    if (drawing) { dirty = true; return; }
    drawing = true;
    try { await drawMain(); } finally {
      drawing = false;
      if (dirty && !E.dead) { dirty = false; requestDraw(); }
    }
  }
  const off = document.createElement('canvas');
  async function drawMain() {
    const s = slide();
    const width = Math.min(SYSTEM.size.w, Math.round(frame.clientWidth * Math.min(2, devicePixelRatio || 1)) || 540);
    if (!s) {
      main.width = width; main.height = width * 1.25;
      const c = main.getContext('2d'); c.fillStyle = '#111'; c.fillRect(0, 0, main.width, main.height);
      E.boxes = []; renderBoxes();
      return;
    }
    await fontsReady(E.post);
    const r = await renderSlide(off, { post: E.post, slide: s, index: E.i, item: byId()[s.photo], width, graded: !E.compare });
    if (E.dead) return;
    main.width = off.width; main.height = off.height;
    main.getContext('2d').drawImage(off, 0, 0);
    E.view = r.view;
    const frac = b => ({ x: b.x / r.W, y: b.y / r.H, w: b.w / r.W, h: b.h / r.H });
    E.text = r.text ? { ...frac(r.text), anchor: r.text.anchor } : null;
    E.boxes = [...(E.text ? [{ id: 'main', ...E.text }] : []), ...(r.layers || []).map(b => ({ id: b.id, auto: b.auto, ...frac(b) }))];
    renderBoxes();
    if (s.anchor === 'auto' && !s.pos) $$('.anchors button', pane).forEach(x => x.classList.toggle('auto-pick', x.dataset.anchor === E.text?.anchor));
  }
  function renderBoxes() {
    const ls = slide()?.layers || [];
    boxesEl.innerHTML = E.boxes.map(b => {
      const l = ls.find(x => x.id === b.id);
      return `<div class="box${b.id === E.sel ? ' sel' : ''}${l?.locked ? ' locked' : ''}" style="left:${b.x * 100}%;top:${b.y * 100}%;width:${b.w * 100}%;height:${b.h * 100}%">${b.id === E.sel && l?.locked ? `<i>${px('lock')}</i>` : ''}</div>`;
    }).join('');
  }

  // drag words and added things to move them, drag the photo to reframe
  let drag = null;
  const at = e => { const r = main.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
  const hit = p => {
    for (let k = E.boxes.length - 1; k >= 0; k--) {
      const b = E.boxes[k], g = 0.02;
      if (p.x > b.x - g && p.x < b.x + b.w + g && p.y > b.y - g && p.y < b.y + b.h + g) return b;
    }
    return null;
  };
  function select(id) {
    if (E.sel === id) return;
    E.sel = id;
    renderBoxes();
    if (E.tab === 'slide') renderPane();
    else if (id && E.tab !== 'shot') { E.tab = 'slide'; renderTabs(); renderPane(); }
  }
  main.addEventListener('pointerdown', e => {
    const s = slide(); if (!s) return;
    const p = at(e);
    const b = hit(p);
    if (b && b.id !== 'main') {
      select(b.id);
      const l = layer();
      if (!l || l.locked) return;
      drag = { mode: 'layer', p, c: { x: b.x + b.w / 2, y: b.y + b.h / 2 }, key: 'drag' + Date.now() };
    } else if (b) {
      select(null);
      drag = { mode: 'text', p, pos: s.pos || { x: E.text.x + E.text.w / 2, y: E.text.y + E.text.h / 2 }, key: 'drag' + Date.now() };
    } else {
      select(null);
      if (s.letterbox || !E.view) return;
      drag = { mode: 'pan', p, crop: { ...s.crop }, view: E.view, key: 'drag' + Date.now() };
    }
    main.setPointerCapture(e.pointerId);
  });
  main.addEventListener('pointermove', e => {
    const p = at(e);
    if (!drag) { main.classList.toggle('text', !!hit(p)); return; }
    const dx = p.x - drag.p.x, dy = p.y - drag.p.y;
    const clamp = v => Math.min(0.97, Math.max(0.03, v));
    if (drag.mode === 'layer') {
      change(post => { const l = post.slides[E.i].layers.find(x => x.id === E.sel); if (l) { l.x = clamp(drag.c.x + dx); l.y = clamp(drag.c.y + dy); } }, { key: drag.key, redraw: 'main' });
    } else if (drag.mode === 'text') {
      change(post => {
        post.slides[E.i].pos = { x: Math.min(0.95, Math.max(0.05, drag.pos.x + dx)), y: Math.min(0.95, Math.max(0.05, drag.pos.y + dy)) };
        post.slides[E.i].anchor = 'custom';
      }, { key: drag.key, redraw: 'main' });
    } else {
      const v = drag.view;
      change(post => {
        const c = post.slides[E.i].crop;
        c.x = Math.min(1 - v.sw / 2, Math.max(v.sw / 2, drag.crop.x - dx * v.sw));
        c.y = Math.min(1 - v.sh / 2, Math.max(v.sh / 2, drag.crop.y - dy * v.sh));
      }, { key: drag.key, redraw: 'main' });
    }
  });
  const endDrag = () => { if (!drag) return; const m = drag.mode; drag = null; drawThumb(E.i); if (E.tab === 'slide' && m !== 'layer') renderPane(); };
  main.addEventListener('pointerup', endDrag);
  main.addEventListener('pointercancel', endDrag);
  main.addEventListener('dblclick', () => (E.sel ? $('[data-l="text"]', pane) : $('#words', pane))?.focus());
  main.addEventListener('wheel', e => {
    if (!e.ctrlKey || !slide()) return;
    e.preventDefault();
    if (E.sel && layer()) { change(post => { const l = post.slides[E.i].layers.find(x => x.id === E.sel); l.size = Math.min(8, Math.max(0.4, (l.size ?? 1) * (1 - e.deltaY * 0.01))); }, { key: 'lsize', redraw: 'layer' }); return; }
    if (slide().letterbox) return;
    change(post => { const c = post.slides[E.i].crop; c.zoom = Math.min(3, Math.max(1, (c.zoom || 1) * (1 - e.deltaY * 0.01))); }, { key: 'zoom', redraw: 'main' });
  }, { passive: false });

  const cmp = $('#compare');
  const hold = v => { if (E.compare === v) return; E.compare = v; cmp.textContent = v ? 'Original' : 'Hold to compare'; requestDraw(); };
  cmp.addEventListener('pointerdown', () => hold(true));
  const release = () => hold(false);
  addEventListener('pointerup', release);
  $('.prev', frame).onclick = () => go(E.i - 1);
  $('.next', frame).onclick = () => go(E.i + 1);

  function go(i) {
    const n = E.post.slides.length;
    if (!n) return;
    E.i = (i + n) % n;
    E.sel = null;
    $$('.s', strip).forEach((el, k) => el.classList.toggle('on', k === E.i));
    $$('.s', strip)[E.i]?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    renderHud();
    if (E.tab === 'slide' || E.tab === 'shot') renderPane();
    requestDraw();
  }

  function renderHud() {
    const s = slide();
    const it = s && byId()[s.photo];
    const n = E.post.slides.length;
    $('#hud').innerHTML = s ? `${pad(E.i + 1)} / ${pad(n)} · ${px(SYSTEM.roles[roleOf(it)].px)}${SYSTEM.roles[roleOf(it)].label}${E.i === 0 ? (E.post.kind === 'reel' ? ' · hook' : ' · cover') : s.filler ? ' · filler' : ''}` : 'No slides yet';
  }

  /* add bar ---------------------------------------------------------------- */

  function renderAddbar() {
    if (E.post.kind === 'reel') { addbar.innerHTML = ''; addbar.hidden = true; return; }
    addbar.hidden = false;
    addbar.innerHTML = `<span class="label">Add</span>${Object.entries(LAYER_KINDS).map(([k, v]) => `<button class="pill" type="button" data-add="${k}" title="Add ${v.label.toLowerCase()} to this slide; Preset finds it a spot">${px(v.px)}${v.label}</button>`).join('')}`;
  }
  addbar.addEventListener('click', e => { const b = e.target.closest('[data-add]'); if (b) addLayer(b.dataset.add); });

  function defaultText(kind) {
    const s = slide(), it = byId()[s.photo];
    const topic = topicOf(E.post);
    if (kind === 'text' || kind === 'note') return lineFor(it, E.post, { used: new Set(E.post.slides.map(x => x.text).filter(Boolean)) });
    if (kind === 'title') return topic?.key || (E.post.cover?.text || '').split(/\s+/)[0] || 'lately';
    if (kind === 'place') return '📍 ' + (topic?.place || 'somewhere good');
    if (kind === 'tag') return '@';
    if (kind === 'emoji') return (E.post.caption.emoji || [])[0] || '✨';
    return '';
  }
  function addLayer(kind) {
    const s = slide();
    if (!s) return toast('Add a photo first.');
    const K = LAYER_KINDS[kind];
    const l = { id: uid(), kind, text: defaultText(kind), size: K.size, x: null, y: null, rot: 0 };
    if (kind === 'date') l.fmt = 'short';
    if (kind === 'title') l.font = E.post.type.titleFont;
    change(p => { p.slides[E.i].layers = [...(p.slides[E.i].layers || []), l]; }, { redraw: 'layer' });
    E.sel = l.id;
    if (E.tab !== 'slide') { E.tab = 'slide'; renderTabs(); }
    renderPane();
    const inp = $('[data-l="text"]', pane);
    if (inp && kind !== 'date') { inp.focus(); inp.select(); }
  }
  function editLayer(fn, opts = {}) {
    change(p => { const l = p.slides[E.i]?.layers?.find(x => x.id === E.sel); if (l) fn(l, p); }, { redraw: 'layer', ...opts });
  }

  /* strip ---------------------------------------------------------------- */

  let thumbTok = 0;
  function renderStrip() {
    const slides = E.post.slides;
    const reel = E.post.kind === 'reel';
    const durs = reel ? shotDurations() : [];
    const rhythm = !reel && E.post.curation === 'day';
    strip.innerHTML = slides.map((s, i) => {
      const it = byId()[s.photo];
      const r = roleOf(it);
      const rep = rhythm && i > 0 && r === roleOf(byId()[slides[i - 1].photo]);
      return `<div class="s${i === E.i ? ' on' : ''}" draggable="true" data-i="${i}" title="${esc(SYSTEM.roles[r].label)}${it?.createTime ? ' · ' + fmtTime(it.createTime) : ''}">
        <canvas width="132" height="165"></canvas>${i === 0 && !reel ? '<span class="tagc">cover</span>' : s.filler ? '<span class="tagc">filler</span>' : ''}
        <div class="n${rep ? ' rep' : ''}" ${rep ? 'title="Same as the slide before"' : ''}>${px(SYSTEM.roles[r].px)}${pad(i + 1)}${reel ? ` · ${durs[i]}s` : ''}</div></div>`;
    }).join('') + `<button class="add" type="button" id="addp" title="Add photos">${px('plus')}</button>`;
    drawThumbs();
  }
  async function drawThumbs() {
    const tok = ++thumbTok;
    const els = $$('.s canvas', strip);
    for (let i = 0; i < els.length; i++) {
      if (tok !== thumbTok || E.dead) return;
      await drawThumb(i, els[i]);
    }
  }
  async function drawThumb(i, el = $$('.s canvas', strip)[i]) {
    const s = E.post.slides[i];
    if (!el || !s) return;
    await renderSlide(el, { post: E.post, slide: s, index: i, item: byId()[s.photo], width: 132 }).catch(() => {});
  }
  strip.addEventListener('click', e => {
    if (e.target.closest('#addp')) return addPhotos();
    const s = e.target.closest('.s');
    if (s) go(+s.dataset.i);
  });
  let from = null;
  strip.addEventListener('dragstart', e => { const s = e.target.closest('.s'); if (!s) return; from = +s.dataset.i; s.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; });
  strip.addEventListener('dragover', e => { const s = e.target.closest('.s'); if (from == null || !s) return; e.preventDefault(); $$('.s.over', strip).forEach(x => x !== s && x.classList.remove('over')); s.classList.add('over'); });
  strip.addEventListener('dragend', () => { from = null; $$('.s', strip).forEach(x => x.classList.remove('drag', 'over')); });
  strip.addEventListener('drop', e => {
    const s = e.target.closest('.s'); if (from == null || !s) return;
    e.preventDefault();
    const to = +s.dataset.i, f = from;
    from = null;
    if (to === f) return renderStrip();
    move(f, to);
  });
  function move(f, to) {
    change(post => { const [x] = post.slides.splice(f, 1); post.slides.splice(to, 0, x); });
    E.i = to;
    redrawFor('all');
  }

  /* left: the look, post-wide -------------------------------------------- */

  const allLooks = () => [...Object.entries(LOOKS).map(([k, v]) => ({ id: k, ...v })), ...(S.looks || []).map(l => ({ ...l, mine: true }))];

  function renderLeft() {
    const p = E.post, t = p.type;
    const reel = p.kind === 'reel';
    const n = p.slides.length;
    const cur = CURATIONS[p.curation] || CURATIONS.day;
    left.innerHTML = `
    <div class="group"><span class="label">Format</span>
      <div class="seg">${Object.entries(KIND).map(([k, v]) => `<button class="pill${p.kind === k ? ' on' : ''}" data-kind="${k}" type="button">${px(v.px)}${v.label}</button>`).join('')}</div>
      <p class="help">${KIND[p.kind].help}</p></div>
    <div class="group"><div class="head"><span class="label">Look</span><span class="muted small">a starting point, change anything</span></div>
      <div class="looks">${allLooks().map(l => `<button type="button" class="${p.look === l.id ? 'on' : ''}" data-look="${esc(l.id)}" title="${esc(l.note || '')}"><canvas width="88" height="110"></canvas><span>${esc(l.label)}</span>${l.mine ? `<i data-unlook="${esc(l.id)}" title="Delete this look" aria-label="Delete ${esc(l.label)}">${px('cross')}</i>` : ''}</button>`).join('')}</div>
      <p class="help">${esc(lookOf(p.look, S.looks || [])?.note || 'Your own mix.')}</p>
      <div><button class="pill" type="button" data-act="savelook">${px('lock')}Lock in this look</button></div></div>
    <div class="group"><div class="head"><span class="label">Grade</span><span class="muted small">same on every ${reel ? 'shot' : 'slide'}</span></div>
      <div class="grades">${GRADE_KEYS.map(k => `<button type="button" class="${p.grade.preset === k ? 'on' : ''}" data-grade="${k}" title="${esc(GRADES[k].note)}"><canvas width="88" height="110"></canvas><b>${GRADES[k].label}</b></button>`).join('')}</div>
      <p class="help">${esc(GRADES[p.grade.preset]?.note || '')}</p>
      <label class="small muted">Strength <input type="range" min="0" max="100" value="${Math.round(p.grade.amount * 100)}" data-range="amount"></label></div>
    <div class="group"><div class="head"><span class="label">Words</span><span class="muted small">for the whole post</span></div>
      <div class="font-pick" style="--c:${colorHex(t.color)}"><span class="sample" style="font-family:'${listFont(t.font).family}';font-weight:${listFont(t.font).weight};font-style:${listFont(t.font).style || 'normal'}">${esc(breakLines('it’s okay if the plan changed', typeOpts(p)).join(' / '))}</span>
      <select class="field" data-sel="font" aria-label="Font">${fontOptions(t.font)}</select></div>
      <span class="small muted">Colour · ${esc(colorLabel(t.color))}</span>
      ${swatches(t.color, 'data-color')}
      <span class="small muted">Case</span>${seg(CASES, t.case || 'lower', 'data-case')}
      <span class="small muted">Lines</span>${seg(WRAPS, t.wrap || 'short', 'data-wrap')}
      <span class="small muted">Style</span>${seg(STYLES, t.style || 'plain', 'data-style')}
      <label class="small muted">Size <input type="range" min="70" max="200" value="${Math.round((t.size || 1) * 100)}" data-range="size"></label>
      <label class="check small"><input type="checkbox" data-readable${t.readable !== false ? ' checked' : ''}> Keep words readable <span class="muted">· pale words go deep on bright spots</span></label>
      ${p.cover?.style === 'title' ? `<label class="small muted">Cover title face<select class="field" data-sel="titleFont">${fontOptions(t.titleFont)}</select></label>` : ''}
      ${reel ? `<label class="small muted">Hook face<select class="field" data-sel="hookFont">${fontOptions(t.hookFont)}</select></label>` : ''}
    </div>
    <div class="group"><div class="head"><span class="label">${reel ? 'Shots' : 'Curation'}</span><span class="muted small">${reel ? n + ' shots' : `${n} slides`}</span></div>
      ${reel ? '' : `<div class="seg tight">${Object.entries(CURATIONS).map(([k, v]) => `<button type="button" class="pill${p.curation === k ? ' on' : ''}" data-curate="${k}">${px(v.px)}${v.label}</button>`).join('')}</div>
      <p class="help">${esc(cur.note)} Words and things you added stay with their photos.</p>`}
      <div class="seg">
        ${!reel && p.curation === 'day' ? `<button class="pill" type="button" data-act="sequence">${px('grid')}Re-sequence</button>` : ''}
        ${!reel ? `<button class="pill" type="button" data-act="recurate">${px('shuffle')}Pick again</button>` : ''}
        <button class="pill" type="button" data-act="add">${px('plus')}Add photos</button>
      </div>
      ${!reel ? `<label class="small muted">How many <input type="range" min="1" max="20" value="${Math.min(20, Math.max(1, n))}" data-range="count"><span class="muted small" id="countv">${n}</span></label>` : '<p class="help">Shots run in the order they were taken. Drag to reorder.</p>'}</div>
    <div class="group"><span class="muted small">⌘Z undoes, ← → moves between ${reel ? 'shots' : 'slides'}, hold B to see the original. Click anything on the slide to edit it, drag to move, ⌃-scroll to resize, Delete to remove.</span></div>`;
    drawSwatches();
  }
  async function drawSwatches() {
    const s = E.post.slides[0];
    if (!s) return;
    const item = byId()[s.photo];
    const sample = { ...s, layers: [], pos: null, anchor: 'auto' };
    for (const c of $$('.looks canvas', left)) {
      const id = c.closest('button').dataset.look;
      const look = allLooks().find(l => l.id === id);
      const p = applyLook(JSON.parse(JSON.stringify({ ...E.post, slides: [] })), id, look);
      p.cover = { style: 'line', text: (E.post.cover?.style !== 'none' && E.post.cover?.text) || 'soft days' };
      if (E.dead) return;
      await fontsReady(p);
      await renderSlide(c, { post: p, slide: sample, index: 0, item, width: 88 }).catch(() => {});
    }
    for (const c of $$('.grades canvas', left)) {
      const k = c.closest('button').dataset.grade;
      if (E.dead) return;
      await renderSlide(c, { post: { ...E.post, grade: { preset: k, amount: 1 } }, slide: s, index: 0, item, width: 88, words: false }).catch(() => {});
    }
  }

  function recurate(mode, count = E.post.slides.length) {
    const p = E.post;
    const ids = [...new Set([...(p.source || []), ...p.slides.map(s => s.photo)])];
    const pool = ids.map(id => byId()[id]).filter(Boolean);
    const keep = Object.fromEntries(p.slides.map(s => [s.photo, s]));
    change(x => {
      x.curation = mode;
      x.source = ids;
      const target = Math.max(1, Math.min(20, count || SYSTEM.slides.ideal));
      const fresh = mode === 'day' ? curate(pool, { target, kind: x.kind }) : curateBy(mode, pool, { target, kind: x.kind, seed: Date.now() });
      x.slides = fresh.map(s => keep[s.photo] ? { ...keep[s.photo], filler: mode === 'day' ? s.filler || keep[s.photo].filler : false, letterbox: keep[s.photo].letterbox || s.letterbox } : s);
    });
    E.i = 0; E.sel = null; redrawFor('all');
  }

  left.addEventListener('click', async e => {
    const un = e.target.closest('[data-unlook]');
    if (un) {
      e.stopPropagation();
      const l = (S.looks || []).find(x => x.id === un.dataset.unlook);
      if (!l || !(await confirmDialog(`Delete “${l.label}”?`, 'Posts that use it keep how they look now.', 'Delete'))) return;
      S.looks = S.looks.filter(x => x.id !== l.id);
      api.put('/api/looks', { looks: S.looks }).then(r => { S.looks = r.looks; renderLeft(); }).catch(err => toast(err.message, { err: true }));
      renderLeft();
      return;
    }
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.kind) {
      const k = t.dataset.kind;
      if (k === E.post.kind) return;
      change(p => {
        p.kind = k;
        if (k === 'list') { if (p.cover.style === 'none') p.cover.style = 'line'; p.caption.mode = 'list'; }
        if (k === 'reel') { p.reel = p.reel || { mode: 'slow', hook: '', bpm: 120 }; }
      });
      E.tab = k === 'reel' ? 'plan' : 'slide';
      return redrawFor('all');
    }
    if (t.dataset.look) {
      const look = allLooks().find(l => l.id === t.dataset.look);
      change(p => { applyLook(p, look.id, look); });
      return toast(`${look.label}. Change anything; Lock in to keep your version.`);
    }
    if (t.dataset.grade) return change(p => { p.grade.preset = t.dataset.grade; });
    if (t.dataset.color != null) return change(p => { p.type.color = t.dataset.color; });
    if (t.dataset.case) return change(p => { p.type.case = t.dataset.case; });
    if (t.dataset.wrap) return change(p => { p.type.wrap = t.dataset.wrap; });
    if (t.dataset.style) return change(p => { p.type.style = t.dataset.style; });
    if (t.dataset.curate) {
      if (t.dataset.curate === E.post.curation && t.dataset.curate !== 'mix') return;
      recurate(t.dataset.curate);
      return toast(`${CURATIONS[E.post.curation].label}. ⌘Z to go back.`);
    }
    const act = t.dataset.act;
    if (act === 'sequence') { change(p => { p.slides = resequence(p.slides, byId()); }); E.i = 0; redrawFor('all'); toast('Back in order.'); }
    if (act === 'recurate') { recurate(E.post.curation); toast('Picked again. ⌘Z to go back.'); }
    if (act === 'add') addPhotos();
    if (act === 'savelook') saveLook();
  });
  left.addEventListener('input', e => {
    const r = e.target.dataset.range;
    if (r === 'amount') change(p => { p.grade.amount = +e.target.value / 100; }, { key: 'amount', redraw: 'main' });
    if (r === 'size') change(p => { p.type.size = +e.target.value / 100; }, { key: 'size', redraw: 'main' });
    if (r === 'count') { const v = $('#countv', left); if (v) v.textContent = e.target.value; }
    if (e.target.matches('[data-color-pick]')) change(p => { p.type.color = e.target.value; }, { key: 'colorpick', redraw: 'main' });
  });
  left.addEventListener('change', e => {
    const r = e.target.dataset.range;
    if (r === 'count') { recurate(E.post.curation, +e.target.value); return; }
    if (r) { drawThumbs(); return; }
    if (e.target.matches('[data-color-pick]')) { redrawFor('all'); return; }
    if (e.target.dataset.readable != null) { change(p => { p.type.readable = e.target.checked; }); return; }
    const k = e.target.dataset.sel;
    if (k) change(p => { p.type[k] = e.target.value; });
  });

  function saveLook() {
    const d = document.createElement('dialog');
    d.className = 'dlg';
    const cur = lookOf(E.post.look, S.looks || []);
    d.innerHTML = `<form class="in" method="dialog"><h2>Lock in this look</h2><p class="muted">Saves the grade, the face, the colour and how words are set, so any post can start from it. Saved on this computer only.</p>
      <input class="field" name="n" maxlength="40" placeholder="name it" value="${esc(cur && !LOOKS[E.post.look] ? cur.label : '')}" required autofocus>
      <div class="acts"><button class="btn ghost" type="button" data-x>Cancel</button><button class="btn" value="ok">Save look</button></div></form>`;
    document.body.append(d);
    d.showModal();
    d.addEventListener('close', async () => {
      const name = d.querySelector('[name=n]').value.trim();
      const ok = d.returnValue === 'ok' && name;
      d.remove();
      if (!ok) return;
      const look = lookFromPost(E.post, name);
      try {
        const r = await api.put('/api/looks', { looks: [...(S.looks || []), look] });
        S.looks = r.looks;
        change(p => { p.look = look.id; });
        toast(`“${name}” saved. It’s in Looks on every post now.`);
      } catch (err) { toast(err.message, { err: true }); }
    });
    d.querySelector('[data-x]').onclick = () => d.close();
  }

  /* right: tabs ----------------------------------------------------------- */

  function tabList() {
    return E.post.kind === 'reel'
      ? [['plan', 'Plan'], ['shot', 'Shot'], ['check', 'Check']]
      : [['slide', 'Slide'], ['caption', 'Caption'], ['check', 'Check']];
  }
  function renderTabs() {
    const list = tabList();
    if (!list.some(([k]) => k === E.tab)) E.tab = list[0][0];
    const sc = score(systemChecks(E.post, byId(), S.posts));
    tabs.innerHTML = list.map(([k, l]) => `<button type="button" role="tab" aria-selected="${E.tab === k}" class="${E.tab === k ? 'on' : ''}" data-tab="${k}">${l}${k === 'check' ? ` <span class="sc">${sc.pass}/${sc.total}</span>` : ''}</button>`).join('');
  }
  tabs.addEventListener('click', e => {
    const b = e.target.closest('[data-tab]');
    if (!b) return;
    E.tab = b.dataset.tab;
    renderTabs(); renderPane();
  });

  function renderPane() {
    if (E.tab === 'slide' || E.tab === 'shot') return paneSlide();
    if (E.tab === 'caption') return paneCaption();
    if (E.tab === 'plan') return panePlan();
    return paneCheck();
  }

  /* slide pane */
  function layerEditor(l) {
    const K = LAYER_KINDS[l.kind] || LAYER_KINDS.text;
    const it = byId()[slide().photo];
    let text;
    if (l.kind === 'date') {
      text = `<div class="seg tight">${Object.entries(DATE_FORMATS).map(([k]) => `<button type="button" class="pill${(l.fmt || 'short') === k ? ' on' : ''}" data-lfmt="${k}">${esc(dateText(it?.createTime, k) || k)}</button>`).join('')}<button type="button" class="pill${l.fmt === 'custom' ? ' on' : ''}" data-lfmt="custom">Your own</button></div>
        ${l.fmt === 'custom' ? `<input class="field" data-l="text" value="${esc(l.text)}" placeholder="any words">` : `<p class="help">${it?.createTime ? 'From when this photo was taken.' : 'This photo has no date. Pick Your own.'}</p>`}`;
    } else if (l.kind === 'emoji') {
      text = `<input class="field" data-l="text" value="${esc(l.text)}" aria-label="Emoji">
        <div class="emoji">${[...SYSTEM.emoji.set.map(x => x.e), ...SYSTEM.emoji.more].map(e => `<button type="button" data-lemoji="${e}" class="${l.text === e ? 'on' : ''}">${e}</button>`).join('')}</div>`;
    } else {
      text = l.kind === 'text' || l.kind === 'note'
        ? `<textarea class="field" data-l="text" rows="2">${esc(l.text)}</textarea>`
        : `<input class="field" data-l="text" value="${esc(l.text)}" placeholder="${esc(K.sample || '')}">`;
    }
    return `<div class="group layer-ed">
      <div class="head"><span class="label">${px(K.px)} ${K.label}</span><span class="row"><button class="link" type="button" data-lact="deselect">Done</button></span></div>
      ${text}
      ${l.kind === 'text' || l.kind === 'note' ? `<div class="row"><button class="pill" type="button" data-lact="rewrite">${px('pen')}Write another</button></div>` : ''}
      ${l.kind !== 'emoji' ? `<select class="field" data-l="font" aria-label="Face">${fontOptions(l.font, { blank: `Same as the post (${listFont(E.post.type.font).label})` })}</select>
      <span class="small muted">Colour</span>${swatches(l.color, 'data-lcolor', { inherit: 'Same as the post' })}
      <span class="small muted">Style</span>${seg({ '': 'Post', ...STYLES }, l.style || '', 'data-lstyle')}
      <span class="small muted">Case</span>${seg({ '': 'Post', ...CASES }, l.case || '', 'data-lcase')}` : `<span class="small muted">Style</span>${seg({ plain: 'Plain', shadow: 'Soft shadow' }, l.style === 'shadow' ? 'shadow' : 'plain', 'data-lstyle')}`}
      <label class="small muted">Size <input type="range" min="40" max="800" value="${Math.round((l.size ?? K.size) * 100)}" data-l="size"></label>
      <label class="small muted">Tilt <input type="range" min="-20" max="20" value="${l.rot || 0}" data-l="rot"></label>
      <label class="check"><input type="checkbox" data-lflag="locked"${l.locked ? ' checked' : ''}> Lock in place</label>
      <div class="seg">
        <button class="pill" type="button" data-lact="auto" ${l.locked ? 'disabled' : ''}>${px('spark')}Find a spot</button>
        <button class="pill" type="button" data-lact="all">${px('grid')}Every slide</button>
        <button class="pill" type="button" data-lact="dup">${px('plus')}Duplicate</button>
        <button class="pill" type="button" data-lact="del">${px('cross')}Remove</button>
      </div>
      <p class="help">${l.x == null ? 'Placed for you, where the photo is quiet and clear of everything else.' : 'Placed by you.'} Drag it on the slide, ⌃-scroll to resize.</p></div>`;
  }

  function writeGroup(cover) {
    const p = E.post;
    const topic = topicOf(p);
    const empty = p.slides.filter((s, i) => i > 0 && !s.text?.trim()).length;
    const gen = p.slides.filter((s, i) => i > 0 && s.gen?.text).length;
    const ideas = cover && !(p.cover?.text || '').trim() && p.cover.style !== 'none' ? coverIdeas(p, byId(), E.seed.cover) : [];
    return `<div class="group write"><div class="head"><span class="label">${px('pen')} Write from ${topic ? 'your title' : 'the photos'}</span>${gen ? `<span class="muted small">${gen} written</span>` : ''}</div>
      ${ideas.length ? `<div class="chips">${ideas.map(s => `<button type="button" data-coveridea="${esc(s)}">${esc(s)}</button>`).join('')}<button type="button" data-act="moreideas" title="More ideas">${px('shuffle')}</button></div>` : ''}
      <p class="help">${topic ? `From “${esc(topic.phrase)}”${topic.vibe ? ` (reads as ${{ trip: 'a trip', celebrate: 'a celebration', food: 'food', friends: 'friends', reminders: 'a list of reminders', faves: 'a list of favourites', self: 'a solo day', season: 'a season' }[topic.vibe]})` : ''} and what’s in each photo.` : 'Give the cover a line or name the post, and the rest follows its voice. Until then, it writes from what’s in each photo.'} Your own words are never replaced.</p>
      <div class="seg">
        <button class="pill" type="button" data-act="write" ${p.slides.length < 2 ? 'disabled' : ''}>${px('pen')}${empty ? `Fill ${empty} empty slide${empty > 1 ? 's' : ''}` : 'Nothing empty'}</button>
        ${gen ? `<button class="pill" type="button" data-act="rewrite">${px('shuffle')}Shuffle</button><button class="pill" type="button" data-act="unwrite">Clear written</button>` : ''}
      </div>
      ${p.kind === 'reel' ? '' : `<label class="check small"><input type="checkbox" data-autowrite${p.autowrite !== false ? ' checked' : ''}> Write as I go</label><p class="help">${p.kind === 'list' ? 'Each slide' : 'The caption'} fills in as you name the post or change the cover line.</p>`}</div>`;
  }

  function paneSlide() {
    const p = E.post, s = slide();
    if (!s) { pane.innerHTML = `<div class="group"><p class="help">No ${p.kind === 'reel' ? 'shots' : 'slides'} yet.</p><button class="btn small" data-act="add" type="button">${px('plus')}Add photos</button></div>`; return; }
    const it = byId()[s.photo];
    const reel = p.kind === 'reel';
    const cover = E.i === 0;
    const sel = layer();
    let words = '';
    if (reel) {
      words = cover
        ? `<span class="label">Hook</span><textarea class="field" id="words" data-w="hook" placeholder="the hook, first seconds only">${esc(p.reel.hook)}</textarea><p class="help">White, bold, soft shadow, placed around the subject. Opening shot only, then nothing.</p>`
        : `<div class="locked">${px('lock')}Hook text lives on the opening shot only.</div>`;
    } else if (cover) {
      words = `<span class="label">Cover</span>
        <div class="seg">${[['line', 'Small line'], ['title', 'Title'], ['none', 'Clean']].map(([k, l]) => `<button type="button" class="pill${p.cover.style === k ? ' on' : ''}" data-cover="${k}">${l}</button>`).join('')}</div>
        ${p.cover.style === 'none' ? `<p class="help">No words. The photo carries it.</p>` : `<textarea class="field" id="words" data-w="cover" placeholder="${p.cover.style === 'title' ? 'a word or two, like miami' : 'a small line, like a day of small things'}">${esc(p.cover.text)}</textarea>
        <p class="help">${p.cover.style === 'title' ? `Tall serif, sized to fit, centred.${p.strict ? ' Strict: only the first word is used.' : ''}` : 'Same face as the rest, small, set where the photo is quiet.'}</p>`}`;
    } else {
      words = `<span class="label">Words on this slide${p.kind === 'list' ? '' : ' <span class="muted small">optional</span>'}</span><textarea class="field" id="words" data-w="slide" placeholder="${p.kind === 'list' ? 'one idea for this slide' : 'a few words, or leave it clean'}">${esc(s.text)}</textarea>`;
    }
    const w = wordsFor(p, s, E.i);
    const lines = w && w.kind !== 'title' && w.kind !== 'hook' ? breakLines(w.text, typeOpts(p)) : [];
    const f = listFont(p.type.font);
    const ls = s.layers || [];
    pane.innerHTML = `
    <div class="group">
      <div class="head"><span class="label">${reel ? 'Shot' : 'Slide'} ${pad(E.i + 1)} of ${pad(p.slides.length)}</span><span class="muted small">${it?.createTime ? fmtTime(it.createTime) + ' · ' + timeOfDay(it.createTime) : ''}</span></div>
      ${words}
      <div class="lines" id="lines" style="--c:${colorHex(p.type.color)}">${lines.map(l => `<span style="font-family:'${f.family}';font-style:${f.style || 'normal'}">${esc(l)}</span>`).join('')}</div>
    </div>
    ${sel ? layerEditor(sel) : ''}
    ${reel ? '' : writeGroup(cover)}
    ${reel ? '' : `<div class="group"><div class="head"><span class="label">On this slide</span><span class="muted small">${ls.length ? `${ls.length} added` : 'use Add, under the slide'}</span></div>
      ${ls.length ? `<ul class="layers">${ls.map(l => `<li class="${l.id === E.sel ? 'on' : ''}" data-lsel="${l.id}">${px(LAYER_KINDS[l.kind]?.px || 'type')}<span>${esc(l.kind === 'date' && l.fmt !== 'custom' ? dateText(it?.createTime, l.fmt) || 'date' : l.text || LAYER_KINDS[l.kind]?.label)}</span>${l.locked ? px('lock') : ''}<button type="button" data-ldel="${l.id}" aria-label="Remove">${px('cross')}</button></li>`).join('')}</ul>` : `<div class="addgrid">${Object.entries(LAYER_KINDS).map(([k, v]) => `<button type="button" data-add="${k}">${px(v.px)}${v.label}</button>`).join('')}</div>`}</div>`}
    ${!reel && w && w.kind === 'list' ? `<div class="group"><span class="label">Placement</span>
      <div class="place-row"><div class="anchors">${ANCHORS.map(a => `<button type="button" data-anchor="${a}" class="${s.anchor === a && !s.pos ? 'on' : ''}${s.anchor === 'auto' && E.text?.anchor === a ? ' auto-pick' : ''}" aria-label="${a}"></button>`).join('')}</div>
      <p class="help">${s.anchor === 'auto' && !s.pos ? 'Auto: words sit where this photo is quietest. The outlined square is where it chose.' : 'Placed by you.'} Or drag the words on the slide.${s.anchor !== 'auto' || s.pos ? '<br><button class="link" type="button" data-act="auto">Back to auto</button>' : ''}</p></div></div>` : ''}
    <div class="group"><div class="head"><span class="label">What it is</span>${it && !it.role ? '<span class="muted small">a guess, click to set</span>' : ''}</div>
      <div class="seg">${ROLE_KEYS.map(k => `<button type="button" class="pill${roleOf(it) === k ? ' on' : ''}" data-role="${k}">${px(SYSTEM.roles[k].px)}${SYSTEM.roles[k].label}</button>`).join('')}</div>
      ${reel ? '' : `<label class="check"><input type="checkbox" data-flag="filler"${s.filler ? ' checked' : ''}> Filler landscape, nobody in it</label>`}
      <label class="check"><input type="checkbox" data-flag="letterbox"${s.letterbox ? ' checked' : ''}> Letterbox in black${reel ? ' (16:9 inside 4:5)' : ''}</label>
    </div>
    ${s.letterbox ? '' : `<div class="group"><span class="label">Framing</span><input type="range" min="100" max="300" value="${Math.round((s.crop?.zoom || 1) * 100)}" data-zoom><p class="help">Drag the photo to reframe. Pinch or ⌃-scroll to zoom.</p></div>`}
    ${reel ? '' : `<div class="group"><span class="label">Caption line</span><input class="field" data-frag value="${esc(s.frag || '')}" placeholder="${p.kind === 'list' ? 'defaults to the words on the slide' : '@place, or a fragment'}"><p class="help">Used when the caption runs slide by slide.</p></div>`}
    <div class="group"><div class="seg">${E.i > 0 && !reel ? `<button class="pill" type="button" data-act="cover">${px('spark')}Make this the cover</button>` : ''}<button class="pill" type="button" data-act="remove">Remove slide</button></div></div>`;
  }

  function refreshLines() {
    const w = wordsFor(E.post, slide(), E.i);
    const f = listFont(E.post.type.font);
    const lines = w && w.kind !== 'title' && w.kind !== 'hook' ? breakLines(w.text, typeOpts(E.post)) : [];
    const el = $('#lines', pane);
    if (el) el.innerHTML = lines.map(l => `<span style="font-family:'${f.family}';font-style:${f.style || 'normal'}">${esc(l)}</span>`).join('');
  }

  pane.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'words') {
      const v = t.value;
      const k = t.dataset.w;
      change(p => {
        if (k === 'cover') p.cover.text = v;
        else if (k === 'hook') p.reel.hook = v;
        else { p.slides[E.i].text = v; if (p.slides[E.i].gen) p.slides[E.i].gen.text = false; }
      }, { key: 'words' + E.i, redraw: 'main' });
      refreshLines();
      clearTimeout(E.thumbT); E.thumbT = setTimeout(() => { drawThumb(E.i); renderTabs(); if (k === 'cover') { const g = $('.write', pane); if (g) g.outerHTML = writeGroup(true); } }, 500);
      if (k === 'cover') scheduleAutoWrite();
      return;
    }
    if (t.dataset.l) {
      const k = t.dataset.l;
      editLayer(l => { l[k] = k === 'size' ? +t.value / 100 : k === 'rot' ? +t.value : t.value; }, { key: 'l-' + k + E.sel });
      if (k === 'text') { const li = $(`[data-lsel="${E.sel}"] span`, pane); if (li) li.textContent = t.value || '…'; }
      return;
    }
    if (t.matches('[data-lcolor-pick]')) { editLayer(l => { l.color = t.value; }, { key: 'lcp' + E.sel }); return; }
    if (t.dataset.zoom != null) change(p => { p.slides[E.i].crop.zoom = +t.value / 100; }, { key: 'zoom' + E.i, redraw: 'main' });
    if (t.dataset.frag != null) change(p => { p.slides[E.i].frag = t.value; if (p.slides[E.i].gen) p.slides[E.i].gen.frag = false; }, { key: 'frag' + E.i, redraw: 'none' });
    if (t.dataset.c) {
      change(p => { p.caption[t.dataset.c] = t.value; if (t.dataset.c === 'line' && p.caption.gen) p.caption.gen.line = false; }, { key: 'c-' + t.dataset.c, redraw: 'caption' });
    }
    if (t.dataset.fragi != null) change(p => { const s = p.slides[+t.dataset.fragi]; s.frag = t.value; if (s.gen) s.gen.frag = false; }, { key: 'fr' + t.dataset.fragi, redraw: 'caption' });
    if (t.dataset.credit != null) {
      const [i, f] = t.dataset.credit.split(':');
      change(p => { p.caption.credits[+i][f] = t.value; }, { key: 'cr' + t.dataset.credit, redraw: 'caption' });
    }
    if (t.id === 'custom') change(p => { p.caption.custom = t.value; }, { key: 'custom', redraw: 'caption' });
    if (t.id === 'anyemoji') {
      const em = [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(t.value)].map(x => x.segment).filter(g => /\p{Extended_Pictographic}/u.test(g));
      if (em.length) { change(p => { p.caption.emoji = [...(p.caption.emoji || []), ...em].slice(-emojiMax(p)); }, { redraw: 'caption' }); t.value = ''; paneCaption(); }
    }
    if (t.dataset.reel) change(p => { p.reel[t.dataset.reel] = t.type === 'range' || t.type === 'number' ? +t.value : t.value; }, { key: 'reel-' + t.dataset.reel, redraw: t.dataset.reel === 'hook' ? 'main' : 'none' });
  });
  pane.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.zoom != null) drawThumb(E.i);
    if (t.dataset.l === 'font') renderPane();
    if (t.matches('[data-lcolor-pick]')) renderPane();
    if (t.dataset.lflag) { editLayer(l => { l[t.dataset.lflag] = t.checked; }); renderPane(); renderBoxes(); }
    if (t.dataset.flag) {
      change(p => { p.slides[E.i][t.dataset.flag] = t.checked; }, { redraw: 'slide' });
      if (t.dataset.flag === 'letterbox') renderPane();
      if (t.dataset.flag === 'filler') renderStrip();
    }
    if (t.dataset.strict != null) { change(p => { p.strict = t.checked; }); }
    if (t.dataset.autowrite != null) { change(p => { p.autowrite = t.checked; }, { redraw: 'none' }); if (t.checked) autoWrite(); }
    if (t.dataset.lower != null) { change(p => { p.caption.lower = t.checked; }, { redraw: 'caption' }); }
    if (t.dataset.reel === 'bpm') { renderStrip(); renderPane(); }
  });

  function fillFrom(where, { all = false, again = false } = {}) {
    if (again) E.seed[where]++;
    let n = 0;
    change(p => {
      // a named post with an empty cover: the name goes on the cover first
      const topic = topicOf(p);
      if (where === 'text' && p.kind !== 'reel' && p.cover.style !== 'none' && !p.cover.text?.trim() && topic) { p.cover.text = topic.phrase; n++; }
      n += writeSlides(p, byId(), { where, seed: E.seed[where], all });
      const now = topicOf(p);
      if (now) p.wrote = now.phrase;
    });
    return n;
  }

  /* Writing as you go. Once the post has a name or a cover line, the rest
   * fills in its voice: a list post gets words on each slide, a dump gets
   * its caption (a line per photo when it runs slide by slide, or the one
   * line). Only empty spots and lines Preset wrote are touched, a spot you
   * emptied yourself stays empty, and ⌘Z takes it all back. */
  function autoTargets(p) {
    const c = p.caption;
    const t = [];
    if (p.kind === 'list') t.push('text');
    else if (c.custom == null && c.mode === 'list') t.push('frag');
    if (c.custom == null && c.mode === 'oneliner' && (!(c.line || '').trim() || c.gen?.line)) t.push('line');
    return t;
  }
  function autoWrite({ quiet = false } = {}) {
    const p = E.post;
    if (E.dead || p.kind === 'reel' || p.autowrite === false || p.slides.length < 2) return 0;
    const topic = topicOf(p);
    if (!topic) return 0;
    const fresh = p.wrote !== topic.phrase; // the name changed since Preset last wrote
    const todo = autoTargets(p).filter(w => w === 'line'
      ? !(p.caption.line || '').trim() || fresh
      : emptySlots(p, w) > 0 || (fresh && p.slides.some(s => s.gen?.[w])));
    if (!todo.length) return 0;
    let n = 0, line = false;
    change(q => {
      for (const w of todo) {
        if (w === 'line') {
          const idea = captionIdeas(q, byId(), E.seed.cap).find(x => x.mode === 'oneliner');
          if (!idea) continue;
          q.caption.line = idea.line;
          q.caption.gen = { ...(q.caption.gen || {}), line: true };
          if (!(q.caption.emoji || []).length) q.caption.emoji = idea.emoji;
          line = true;
        } else n += writeSlides(q, byId(), { where: w, seed: E.seed[w], auto: true });
      }
      q.wrote = topic.phrase;
    }, { key: 'autowrite', redraw: 'none' });
    // don't pull the cursor out of a box you're typing in
    const a = document.activeElement;
    if (pane.contains(a) && /^(INPUT|TEXTAREA)$/.test(a.tagName)) {
      renderStrip(); renderTabs(); renderHud(); requestDraw();
      const g = $('.write', pane); if (g) g.outerHTML = writeGroup(E.i === 0);
    } else redrawFor('all');
    if (!quiet && (n || line)) {
      const what = [n ? `${n} ${p.kind === 'list' ? 'slide' : 'caption line'}${n > 1 ? 's' : ''}` : '', line ? 'a caption' : ''].filter(Boolean).join(' and ');
      toast(`Wrote ${what} from “${topic.phrase}”. Type over anything, or ⌘Z.`);
    }
    return n + line;
  }
  function scheduleAutoWrite(ms = 1200) {
    clearTimeout(E.autoT);
    E.autoT = setTimeout(() => autoWrite(), ms);
  }

  pane.addEventListener('click', async e => {
    const t = e.target.closest('button, li[data-lsel]');
    if (!t) return;
    const s = slide();
    // layers
    if (t.dataset.add) return addLayer(t.dataset.add);
    if (t.dataset.ldel) { const id = t.dataset.ldel; change(p => { p.slides[E.i].layers = p.slides[E.i].layers.filter(l => l.id !== id); }, { redraw: 'layer' }); if (E.sel === id) E.sel = null; renderPane(); return; }
    if (t.dataset.lsel) { select(E.sel === t.dataset.lsel ? null : t.dataset.lsel); return; }
    if (t.dataset.lfmt) { editLayer(l => { l.fmt = t.dataset.lfmt; if (l.fmt === 'custom' && !l.text) l.text = dateText(byId()[s.photo]?.createTime, 'short'); }); renderPane(); return; }
    if (t.dataset.lemoji) { editLayer(l => { l.text = t.dataset.lemoji; }); renderPane(); return; }
    if (t.dataset.lcolor != null) { editLayer(l => { l.color = t.dataset.lcolor || undefined; }); renderPane(); return; }
    if (t.dataset.lstyle != null) { editLayer(l => { l.style = t.dataset.lstyle || undefined; }); renderPane(); return; }
    if (t.dataset.lcase != null) { editLayer(l => { l.case = t.dataset.lcase || undefined; }); renderPane(); return; }
    if (t.dataset.lact) {
      const a = t.dataset.lact, l = layer();
      if (a === 'deselect') return select(null);
      if (!l) return;
      if (a === 'del') { change(p => { p.slides[E.i].layers = p.slides[E.i].layers.filter(x => x.id !== l.id); }, { redraw: 'layer' }); E.sel = null; renderPane(); return; }
      if (a === 'auto') { editLayer(x => { x.x = null; x.y = null; }); renderPane(); return; }
      if (a === 'rewrite') { const v = lineFor(byId()[s.photo], E.post, { used: new Set([l.text]) }); editLayer(x => { x.text = v; }); renderPane(); return; }
      if (a === 'dup') { const c = { ...JSON.parse(JSON.stringify(l)), id: uid(), x: null, y: null }; change(p => { p.slides[E.i].layers.push(c); }, { redraw: 'layer' }); E.sel = c.id; renderPane(); return; }
      if (a === 'all') {
        let n = 0;
        change(p => p.slides.forEach((x, i) => {
          if (i === E.i) return;
          x.layers = x.layers || [];
          if (x.layers.some(y => y.kind === l.kind && y.text === l.text && y.fmt === l.fmt)) return;
          x.layers.push({ ...JSON.parse(JSON.stringify(l)), id: uid(), x: l.locked ? l.x : null, y: l.locked ? l.y : null });
          n++;
        }));
        toast(n ? `Added to ${n} more slide${n > 1 ? 's' : ''}${l.kind === 'date' ? ', each with its own date' : ''}, each placed for its photo.` : 'Already on every slide.');
        return;
      }
    }
    if (t.dataset.cover) { change(p => { p.cover.style = t.dataset.cover; }); return; }
    if (t.dataset.coveridea) {
      const v = t.dataset.coveridea;
      change(p => { p.cover.text = v; });
      autoWrite();
      return;
    }
    if (t.dataset.anchor) { change(p => { p.slides[E.i].anchor = t.dataset.anchor; p.slides[E.i].pos = null; }, { redraw: 'slide' }); renderPane(); return; }
    if (t.dataset.role) {
      const it = byId()[s.photo];
      it.role = t.dataset.role;
      api.patch(`/api/library/${it.id}`, { role: it.role }).catch(err => toast(err.message, { err: true }));
      change(() => {}, { redraw: 'all' }); // roles live in the library, not the post; redraw rhythm and checks
      return;
    }
    if (t.dataset.mode) { change(p => { p.caption.mode = t.dataset.mode; }); autoWrite(); return; }
    if (t.dataset.idea != null) {
      const idea = E.ideas?.[+t.dataset.idea];
      if (!idea) return;
      change(p => {
        Object.assign(p.caption, { mode: idea.mode, line: idea.line, signoff: idea.signoff, emoji: idea.emoji, custom: null, gen: { ...(p.caption.gen || {}), line: false } });
        if (idea.mode === 'list') writeSlides(p, byId(), { where: 'frag', seed: E.seed.frag });
      });
      toast(idea.mode === 'list' ? 'Slide by slide, with a line for each photo. Edit any of them.' : 'Caption set. Edit it below.');
      return;
    }
    if (t.dataset.reelmode) {
      change(p => {
        p.reel.mode = t.dataset.reelmode;
        if (p.reel.mode === 'fast') p.slides.forEach(x => { if (byId()[x.photo]?.analysis?.landscape) x.letterbox = true; });
      });
      return;
    }
    if (t.dataset.starter) {
      const v = t.dataset.starter;
      change(p => { p.caption.line = v; if (p.caption.gen) p.caption.gen.line = false; }, { redraw: 'caption' });
      const inp = $('[data-c="line"]', pane);
      if (inp) { inp.value = v; inp.focus(); const k = v.indexOf('___'); if (k >= 0) inp.setSelectionRange(k, k + 3); }
      return;
    }
    if (t.dataset.signoff != null) { change(p => { p.caption.signoff = t.dataset.signoff; }, { redraw: 'caption' }); const i = $('[data-c="signoff"]', pane); if (i) i.value = t.dataset.signoff; return; }
    if (t.dataset.emoji) {
      const em = t.dataset.emoji;
      const max = emojiMax(E.post);
      change(p => {
        const cur = p.caption.emoji || [];
        p.caption.emoji = cur.includes(em) ? cur.filter(x => x !== em) : [...cur, em].slice(-max);
      }, { redraw: 'caption' });
      $$('.emoji button[data-emoji]', pane).forEach(b => b.classList.toggle('on', E.post.caption.emoji.includes(b.dataset.emoji)));
      $('#emcount', pane).textContent = `${E.post.caption.emoji.length}/${max}`;
      return;
    }
    const act = t.dataset.act;
    if (act === 'write') {
      const n = fillFrom('text');
      toast(n ? `Wrote ${n} slide${n > 1 ? 's' : ''}${topicOf(E.post) ? ' from your title' : ''}. Shuffle for another set, or type over any of them.` : 'Every slide already has words.');
      if (n && E.post.kind === 'dump' && E.post.cover.style === 'none') toast('The cover is clean; the other slides now have small words.');
    }
    if (act === 'rewrite') { fillFrom('text', { again: true }); toast('A new set. Yours stayed put.'); }
    if (act === 'unwrite') { change(p => p.slides.forEach(x => { if (x.gen?.text) { x.text = ''; x.gen.text = false; } })); toast('Cleared what Preset wrote. ⌘Z to bring it back.'); }
    if (act === 'moreideas') { E.seed.cover++; const g = $('.write', pane); if (g) g.outerHTML = writeGroup(E.i === 0); return; }
    if (act === 'capideas') { E.seed.cap++; paneCaption(); return; }
    if (act === 'fillfrags') { const n = fillFrom('frag'); toast(n ? `${n} caption line${n > 1 ? 's' : ''} written from the photos.` : 'Every slide already has a caption line.'); }
    if (act === 'refrags') { fillFrom('frag', { again: true }); }
    if (act === 'auto') { change(p => { p.slides[E.i].anchor = 'auto'; p.slides[E.i].pos = null; }, { redraw: 'slide' }); renderPane(); }
    if (act === 'cover') { move(E.i, 0); toast('New cover.'); }
    if (act === 'remove') {
      change(p => { p.slides.splice(E.i, 1); });
      E.i = Math.min(E.i, E.post.slides.length - 1);
      E.sel = null;
      redrawFor('all');
      toast('Removed. ⌘Z brings it back.');
    }
    if (act === 'add') addPhotos();
    if (act === 'credit') { change(p => { p.caption.credits = [...(p.caption.credits || []), { item: '', handle: '' }]; }, { redraw: 'none' }); paneCaption(); $$('.credits .field', pane).at(-2)?.focus(); }
    if (act === 'uncredit') { const i = +t.dataset.i; change(p => { p.caption.credits.splice(i, 1); }, { redraw: 'caption' }); paneCaption(); }
    if (act === 'loosen') {
      change(p => {
        p.caption.line = loosen(p.caption.line);
        p.caption.signoff = loosen(p.caption.signoff);
        p.slides.forEach(x => { if (x.frag) x.frag = loosen(x.frag); });
        if (p.caption.custom != null) p.caption.custom = loosen(p.caption.custom);
      });
      toast('Loosened: really → rlly, for real → fr, your → ur.');
    }
    if (act === 'tidy') { change(p => { p.caption.custom = tidy(buildCaption(p), p); }); toast(`Lowercased, hashtags out, emojis capped at ${emojiMax(E.post)}.`); }
    if (act === 'custom') { change(p => { p.caption.custom = buildCaption(p); }); }
    if (act === 'builder') { const ok = await confirmDialog('Back to the builder?', 'Your hand edits to the caption will be replaced by the builder’s version.', 'Use the builder'); if (ok) change(p => { p.caption.custom = null; }); }
    if (act === 'copy') { await navigator.clipboard.writeText(buildCaption(E.post)); toast('Caption copied.'); }
    if (act === 'fix') fix(t.dataset.fix);
  });

  /* caption pane */
  function paneCaption() {
    const p = E.post, c = p.caption;
    const items = p.slides.map(s => byId()[s.photo]);
    const sug = suggestEmoji(p, items);
    const custom = c.custom != null;
    const max = emojiMax(p);
    const topic = topicOf(p);
    E.ideas = captionIdeas(p, byId(), E.seed.cap);
    const set = p.strict ? SYSTEM.emoji.set.filter(x => x.e !== '🍯').map(x => x.e) : [...SYSTEM.emoji.set.filter(x => x.e !== '🍯').map(x => x.e), ...SYSTEM.emoji.more];
    const extra = (c.emoji || []).filter(e => !set.includes(e));
    pane.innerHTML = `
    <div class="group"><div class="head"><span class="label">${px('pen')} Ideas</span><button class="link" type="button" data-act="capideas">More ideas</button></div>
      <div class="ideas">${E.ideas.map((x, i) => `<button type="button" data-idea="${i}"><span>${esc(x.mode === 'list' ? (x.line ? x.line + ' …' : 'slide by slide …') : x.line)}${esc((x.emoji || []).join(''))}</span><i>${x.mode === 'list' ? 'slide by slide, a line per photo' + (x.signoff ? ', ' + esc(x.signoff) : '') : 'one line'}</i></button>`).join('')}</div>
      <p class="help">${topic ? `Written from “${esc(topic.phrase)}” and the photos.` : 'Name the post or give the cover a line and these follow its voice.'}</p></div>
    <div class="group"><span class="label">Caption</span>
      <div class="seg"><button type="button" class="pill${c.mode === 'oneliner' ? ' on' : ''}" data-mode="oneliner">One line</button><button type="button" class="pill${c.mode === 'list' ? ' on' : ''}" data-mode="list">Slide by slide</button></div>
      <p class="help">${c.mode === 'oneliner' ? 'A joke or a mood, five words or so.' : 'One fragment per slide, @-tags for places, outfit credits on their own lines, then a sign-off.'}</p></div>
    ${custom ? `<div class="group"><div class="locked">${px('lock')}Edited by hand. The builder is paused.</div></div>` : `
    <div class="group"><span class="label">${c.mode === 'oneliner' ? 'The line' : 'Opening line, optional'}</span>
      <input class="field" data-c="line" value="${esc(c.line)}" placeholder="${c.mode === 'oneliner' ? 'trying to make gta about me' : 'things i did to get my spark back'}">
      ${c.mode === 'oneliner' ? `<div class="chips">${SYSTEM.caption.starters.map(s => `<button type="button" data-starter="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}</div>
    ${c.mode === 'list' ? `<div class="group"><div class="head"><span class="label">Fragments</span><span class="row"><button class="link" type="button" data-act="fillfrags">Fill empty</button>${p.slides.some(s => s.gen?.frag) ? '<button class="link" type="button" data-act="refrags">Shuffle</button>' : ''}</span></div><div class="frags">${p.slides.map((s, i) => `<label><span>${pad(i + 1)}</span><input class="field" data-fragi="${i}" value="${esc(s.frag || '')}" placeholder="${esc(lower(s.text || '').replace(/\n/g, ' ') || '@place or a fragment')}"></label>`).join('')}</div><p class="help">Empty ones fall back to the words on the slide, or are skipped. Fill empty writes them from each photo.</p></div>` : ''}
    <div class="group"><span class="label">Credits</span>
      <div class="credits">${(c.credits || []).map((cr, i) => `<div class="row"><input class="field" data-credit="${i}:item" value="${esc(cr.item)}" placeholder="jacket"><input class="field" data-credit="${i}:handle" value="${esc(cr.handle)}" placeholder="@brand"><button type="button" data-act="uncredit" data-i="${i}" aria-label="Remove credit">${px('cross')}</button></div>`).join('')}</div>
      <div><button class="pill" type="button" data-act="credit">${px('plus')}Add a credit</button></div></div>
    <div class="group"><span class="label">Sign-off</span><input class="field" data-c="signoff" value="${esc(c.signoff)}" placeholder="fin🍯">
      <div class="chips">${SYSTEM.caption.signoffs.map(s => `<button type="button" data-signoff="${esc(s)}">${esc(s)}</button>`).join('')}<button type="button" data-signoff="">none</button></div></div>
    <div class="group"><div class="head"><span class="label">Emoji</span><span class="muted small"><span id="emcount">${(c.emoji || []).length}/${max}</span> · dot = fits this post</span></div>
      <div class="emoji">${[...set, ...extra].map(e => `<button type="button" data-emoji="${e}" class="${(c.emoji || []).includes(e) ? 'on' : ''}${sug.includes(e) ? ' sug' : ''}">${e}</button>`).join('')}</div>
      ${p.strict ? '' : `<input class="field" id="anyemoji" placeholder="or type any emoji" aria-label="Any emoji">`}</div>`}
    <div class="group"><div class="head"><span class="label">Preview</span><span class="row"><button class="link" type="button" data-act="loosen">Loosen</button><button class="link" type="button" data-act="copy">Copy</button></span></div>
      ${custom ? `<textarea class="field" id="custom" rows="8">${esc(c.custom)}</textarea>` : `<div class="ig" id="ig"></div>`}
      <div class="row">${custom ? `<button class="link" type="button" data-act="builder">Back to the builder</button><button class="link" type="button" data-act="tidy">Tidy</button>` : `<button class="link" type="button" data-act="custom">Edit by hand</button>`}</div>
      ${custom ? '' : `<label class="check"><input type="checkbox" data-lower${c.lower !== false ? ' checked' : ''}> All lowercase</label>`}
      <ul class="checks" id="lint"></ul></div>`;
    renderCaptionPreview();
  }
  function renderCaptionPreview() {
    const text = buildCaption(E.post);
    const ig = $('#ig', pane);
    if (ig) ig.innerHTML = `<b>you</b>${esc(text) || '<span class="muted">your caption</span>'}`;
    const lint = $('#lint', pane);
    if (lint) lint.innerHTML = lintCaption(text, E.post).map(checkRow).join('');
  }

  /* plan pane (reels) */
  function shotDurations() {
    const p = E.post;
    if (p.reel?.mode === 'fast') {
      const beat = 60 / (p.reel.bpm || 120);
      const pattern = [2, 3, 2, 4];
      return p.slides.map((_, i) => +(beat * pattern[i % 4]).toFixed(1));
    }
    return p.slides.map((s, i) => {
      if (i === 0) return 4;
      const r = roleOf(byId()[s.photo]);
      return r === 'place' ? 6 : r === 'person' ? 5 : 3.5;
    });
  }
  function panePlan() {
    const p = E.post, r = p.reel;
    const m = SYSTEM.reel[r.mode];
    const d = shotDurations();
    const total = d.reduce((a, b) => a + b, 0);
    pane.innerHTML = `
    <div class="group"><span class="label">Mode</span>
      <div class="seg">${Object.entries(SYSTEM.reel).filter(([k]) => k !== 'audio').map(([k, v]) => `<button type="button" class="pill${r.mode === k ? ' on' : ''}" data-reelmode="${k}">${v.label}</button>`).join('')}</div>
      <p class="help">${esc(m.label)} is for ${esc(m.when)}.</p>
      <ul class="notes">${m.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul></div>
    <div class="group"><span class="label">Hook</span><input class="field" data-reel="hook" value="${esc(r.hook)}" placeholder="pov: you finally went">
      <p class="help">On the opening shot only. Preview it on shot 01.</p></div>
    ${r.mode === 'fast' ? `<div class="group"><span class="label">Tempo</span><label class="small muted">${r.bpm || 120} bpm, cut every 2–4 beats<input type="range" min="80" max="160" step="2" value="${r.bpm || 120}" data-reel="bpm"></label></div>` : ''}
    <div class="group"><div class="head"><span class="label">Cut</span><span class="muted small">${p.slides.length} shots · ${total.toFixed(1)}s</span></div>
      <ol class="shots">${p.slides.map((s, i) => { const it = byId()[s.photo]; return `<li><img src="/media/${s.photo}/thumb" alt=""><span>${pad(i + 1)} · ${SYSTEM.roles[roleOf(it)].label}${it?.type === 'video' ? ' · video' : ''}${i === 0 && r.mode === 'slow' ? ' · selfie intro + voiceover' : ''}</span><span class="d">${d[i]}s</span></li>`; }).join('')}</ol></div>
    <div class="group"><span class="label">Audio</span><ul class="notes">${SYSTEM.reel.audio.map(n => `<li>${esc(n)}</li>`).join('')}</ul></div>`;
  }

  /* check pane */
  function checkRow(c) {
    return `<li class="${c.ok ? 'ok' : c.tip ? 'tip' : 'bad'}">${px(c.ok ? 'check' : c.tip ? 'tip' : 'cross')}<span><b>${esc(c.label)}</b>${c.detail ? `<small>${esc(c.detail)}${c.locked ? ' · enforced' : ''}</small>` : c.locked ? '<small>enforced</small>' : ''}</span>${!c.ok && c.fix ? `<button class="pill fix" type="button" data-act="fix" data-fix="${c.fix}">Fix</button>` : '<span></span>'}</li>`;
  }
  function paneCheck() {
    const checks = systemChecks(E.post, byId(), S.posts);
    const sc = score(checks);
    const tips = checks.filter(c => c.tip && !c.ok).length;
    pane.innerHTML = `
    <div class="group"><label class="check"><input type="checkbox" data-strict${E.post.strict ? ' checked' : ''}> Strict Diary rules</label>
      <p class="help">${E.post.strict ? 'Diary’s rules count as rules: 10–20 slides, morning to night, one filler, lowercase, no words after a dump’s cover, two emojis at most.' : 'Loose: Diary’s rules show as suggestions. Only what would actually go wrong counts.'}</p></div>
    <div class="score"><b>${sc.pass}/${sc.total}</b><span>${E.post.strict ? 'on system' : 'ready checks'}${tips ? `<br>${tips} suggestion${tips > 1 ? 's' : ''}` : sc.pass === sc.total ? '<br>ready to post' : ''}</span></div>
    <ul class="checks">${checks.map(checkRow).join('')}</ul>`;
  }

  function fix(what) {
    const p = E.post;
    if (what === 'sequence') { change(x => { x.slides = resequence(x.slides, byId()); }); E.i = 0; redrawFor('all'); }
    if (what === 'cover') {
      const best = p.slides.reduce((a, s, i) => (strengthOf(byId()[s.photo]) > strengthOf(byId()[p.slides[a].photo]) ? i : a), 0);
      move(best, 0);
    }
    if (what === 'filler') {
      change(x => {
        const marked = x.slides.map((s, i) => (s.filler ? i : -1)).filter(i => i >= 0);
        if (marked.length > 1) { const mid = x.slides.length / 2; const keep = marked.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0]; x.slides.forEach((s, i) => { s.filler = i === keep; }); }
        else markFiller(x.slides, byId());
      });
      if (!E.post.slides.some(s => s.filler)) toast('No empty landscape in this post. Add one, or mark a place shot as filler on the Slide tab.');
    }
    if (what === 'stills') { change(x => { x.slides = x.slides.filter(s => byId()[s.photo]?.type !== 'video'); }); E.i = 0; redrawFor('all'); }
    if (what === 'caption') { E.tab = 'caption'; renderTabs(); renderPane(); }
    if (what === 'write') { const n = fillFrom('text'); toast(`Wrote ${n} slide${n === 1 ? '' : 's'}.`); }
    if (what === 'count') addPhotos();
    if (what === 'trim') {
      const max = p.strict ? SYSTEM.slides.max : 20;
      change(x => {
        while (x.slides.length > max) {
          let weak = 1;
          for (let i = 2; i < x.slides.length; i++) if (!x.slides[i].filler && strengthOf(byId()[x.slides[i].photo]) < strengthOf(byId()[x.slides[weak].photo])) weak = i;
          x.slides.splice(weak, 1);
        }
      });
      E.i = 0; redrawFor('all'); toast(`Trimmed to ${max}: the weakest shots went. ⌘Z to undo.`);
    }
  }

  /* add photos ------------------------------------------------------------ */

  function addPhotos() {
    const inPost = new Set(E.post.slides.map(s => s.photo));
    const avail = S.items.filter(i => !inPost.has(i.id) && (E.post.kind === 'reel' || i.type !== 'video'));
    const pick = new Set();
    const d = document.createElement('dialog');
    d.className = 'dlg wide';
    d.innerHTML = `<div class="in"><h2>Add photos</h2>
      ${avail.length ? byDay(avail).map(([k, list]) => `<div><span class="label" style="margin:6px 0 10px">${k === 'undated' ? 'No date' : new Date(k + 'T12:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</span><div class="grid">${list.map(it => `<figure class="ph" data-id="${it.id}"><div class="thumb"><span class="tick">${px('check')}</span><img class="in" src="/media/${it.id}/thumb" alt="" loading="lazy"></div></figure>`).join('')}</div></div>`).join('') : '<p>Everything in your library is already in this post. Bring more in from the Library.</p>'}
      <div class="acts"><button class="btn ghost" type="button" data-x>Cancel</button><button class="btn" type="button" data-ok disabled>Add</button></div></div>`;
    document.body.append(d);
    d.showModal();
    d.addEventListener('close', () => d.remove());
    d.addEventListener('click', e => {
      if (e.target === d || e.target.closest('[data-x]')) return d.close();
      const ph = e.target.closest('.ph');
      if (ph) {
        pick.has(ph.dataset.id) ? pick.delete(ph.dataset.id) : pick.add(ph.dataset.id);
        ph.classList.toggle('sel');
        const ok = $('[data-ok]', d);
        ok.disabled = !pick.size;
        ok.textContent = pick.size ? `Add ${pick.size}` : 'Add';
      }
      if (e.target.closest('[data-ok]')) {
        change(p => {
          for (const id of pick) {
            const t = timeOf(byId()[id]);
            let at = p.slides.findIndex((s, i) => i > 0 && timeOf(byId()[s.photo]) > t);
            if (at < 0) at = p.slides.length;
            p.slides.splice(Math.max(p.slides.length ? 1 : 0, at), 0, slideFor(byId()[id]));
          }
          p.source = [...new Set([...(p.source || []), ...pick])];
        });
        toast(`${pick.size} added in time order.`);
        d.close();
      }
    });
  }

  /* export ------------------------------------------------------------------ */

  $('#export').onclick = exportPost;
  async function exportPost() {
    const p = E.post;
    if (!p.slides.length) return toast('Nothing to export yet.');
    if (E.saveT) { clearTimeout(E.saveT); await save(); }
    const reel = p.kind === 'reel';
    const d = document.createElement('dialog');
    d.className = 'dlg';
    d.innerHTML = `<div class="in"><h2>Exporting ${p.slides.length} ${reel ? 'frames' : 'slides'}</h2><p class="muted" id="xs">Rendering at 1080 × 1350…</p><div class="prog"><i id="xp"></i></div><div class="acts" id="xa"></div></div>`;
    document.body.append(d);
    d.addEventListener('close', () => d.remove());
    d.addEventListener('cancel', e => e.preventDefault());
    d.showModal();
    try {
      await fontsReady(p);
      const ex = await api.post(`/api/posts/${p.id}/export`);
      const put = (name, blob, type) => api.post(`/api/posts/${p.id}/export/${ex.exportId}/file?name=${encodeURIComponent(name)}`, blob, { 'content-type': type });
      const c = document.createElement('canvas');
      for (let i = 0; i < p.slides.length; i++) {
        $('#xs', d).textContent = `Rendering ${i + 1} of ${p.slides.length} at 1080 × 1350`;
        $('#xp', d).style.width = `${((i + 0.5) / p.slides.length) * 100}%`;
        await renderSlide(c, { post: p, slide: p.slides[i], index: i, item: byId()[p.slides[i].photo], width: SYSTEM.size.w });
        await put(`${reel && i === 0 ? 'hook-frame' : pad(i + 1)}.jpg`, await toBlob(c), 'image/jpeg');
      }
      const caption = buildCaption(p);
      if (!reel) await put('caption.txt', new Blob([caption + '\n'], { type: 'text/plain' }), 'text/plain');
      if (reel) await put('reel-plan.txt', new Blob([reelPlanText()], { type: 'text/plain' }), 'text/plain');
      const checks = systemChecks(p, byId(), S.posts);
      const look = lookOf(p.look, S.looks || []);
      await put('post.json', new Blob([JSON.stringify({ preset: look?.label || SYSTEM.name, curation: CURATIONS[p.curation]?.label, exportedAt: new Date().toISOString(), post: p, caption, checks: checks.map(({ id, label, ok }) => ({ id, label, ok })) }, null, 2)], { type: 'application/json' }), 'application/json');
      const done = await api.post(`/api/posts/${p.id}/export/${ex.exportId}/finish`, { slides: p.slides.length });
      E.post.exportedAt = Date.now();
      const k = S.posts.findIndex(x => x.id === p.id);
      if (k >= 0) S.posts[k].exportedAt = E.post.exportedAt;
      $('#xp', d).style.width = '100%';
      d.querySelector('h2').textContent = reel ? 'Plan and frames saved' : `${p.slides.length} slides saved`;
      $('#xs', d).outerHTML = `<p>Numbered in order${reel ? ', with the hook frame and a shot list' : ', with the caption next to them'}. Post them in this order.</p><div class="path">${esc(done.dir)}</div>`;
      $('#xa', d).innerHTML = `${reel ? '' : `<button class="btn ghost" type="button" data-copy>Copy caption</button>`}<button class="btn ghost" type="button" data-reveal>${px('folder')}Show in Finder</button><button class="btn" type="button" data-done>Done</button>`;
      d.onclick = async e => {
        if (e.target.closest('[data-done]')) d.close();
        if (e.target.closest('[data-reveal]')) api.post(`/api/posts/${p.id}/export/${ex.exportId}/reveal`).catch(() => {});
        if (e.target.closest('[data-copy]')) { await navigator.clipboard.writeText(caption); toast('Caption copied.'); }
      };
      renderTabs();
    } catch (e) {
      d.querySelector('h2').textContent = 'Export stopped';
      $('#xa', d).innerHTML = `<button class="btn" type="button" onclick="this.closest('dialog').close()">Close</button>`;
      const xs = $('#xs', d); if (xs) xs.textContent = e.message;
    }
  }
  function reelPlanText() {
    const p = E.post, r = p.reel, m = SYSTEM.reel[r.mode], d = shotDurations();
    return [
      `${p.title || 'reel'} · ${m.label.toLowerCase()} (${m.when})`,
      `grade: ${GRADES[p.grade.preset]?.label.toLowerCase()} at ${Math.round(p.grade.amount * 100)}%`,
      r.hook ? `hook (opening shot only): ${lower(r.hook)}` : 'hook: none yet',
      r.mode === 'fast' ? `tempo: ${r.bpm} bpm, hard cuts on the beat` : '',
      '',
      ...m.notes.map(n => `- ${n}`),
      '',
      'shots',
      ...p.slides.map((s, i) => { const it = byId()[s.photo]; return `${pad(i + 1)}  ${String(d[i]).padStart(4)}s  ${SYSTEM.roles[roleOf(it)].label.toLowerCase()}${it?.type === 'video' ? ' (video)' : ''}  ${it?.filename || ''}`; }),
      `total ${d.reduce((a, b) => a + b, 0).toFixed(1)}s`,
      '',
      'audio',
      ...SYSTEM.reel.audio.map(n => `- ${n}`),
      '',
    ].filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n');
  }

  /* keys --------------------------------------------------------------------- */

  function typing(e) { return e.target.closest('input, textarea, select, [contenteditable]'); }
  function onKey(e) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !typing(e)) { e.preventDefault(); return e.shiftKey ? redo() : undo(); }
    if (typing(e) || document.querySelector('dialog[open]')) return;
    if ((e.key === 'Delete' || e.key === 'Backspace') && E.sel && layer()) {
      e.preventDefault();
      const id = E.sel;
      change(p => { p.slides[E.i].layers = p.slides[E.i].layers.filter(l => l.id !== id); }, { redraw: 'layer' });
      E.sel = null; renderPane(); return;
    }
    if (e.key === 'Escape' && E.sel) { select(null); return; }
    if (e.key === 'ArrowRight') { e.preventDefault(); e.altKey ? E.i < E.post.slides.length - 1 && move(E.i, E.i + 1) : go(E.i + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); e.altKey ? E.i > 0 && move(E.i, E.i - 1) : go(E.i - 1); }
    if (e.key.toLowerCase() === 'b' && !e.repeat) hold(true);
  }
  function onKeyUp(e) { if (e.key.toLowerCase() === 'b') hold(false); }
  addEventListener('keydown', onKey);
  addEventListener('keyup', onKeyUp);

  $('#title').addEventListener('input', e => {
    change(p => { p.title = e.target.value; }, { key: 'title', redraw: 'none' });
    clearTimeout(E.titleT);
    E.titleT = setTimeout(() => { if (E.tab === 'slide') { const g = $('.write', pane); if (g) g.outerHTML = writeGroup(E.i === 0); } }, 500);
    scheduleAutoWrite();
  });

  redrawFor('all');
  fit();
  // photos still being read get their roles and text spots as they finish
  analyzeAll().then(() => { if (!E.dead) { redrawFor('all'); autoWrite(); } });

  return () => {
    E.dead = true;
    clearTimeout(E.autoT);
    ro.disconnect();
    removeEventListener('keydown', onKey);
    removeEventListener('keyup', onKeyUp);
    removeEventListener('pointerup', release);
    if (E.saveT) { clearTimeout(E.saveT); save(); }
  };
}
