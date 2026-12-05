// Type. Diary's default is one thin lowercase sans, pale cream, 2–4 words a
// line, placed where the photo is quiet. Every part of that is a setting:
// case, line length, colour, a soft shadow or a pastel tab behind the words.
// Added elements (layers: text, title, date, place, @tag, emoji, note) are
// placed the same way, around whatever is already on the slide.
import { SYSTEM, listFont, titleFont, hookFont } from './system.js';
import { FONT_BY_ID, EMOJI_FONT, colorHex, inkOn } from './looks.js';

export const lower = s => String(s || '').toLocaleLowerCase();
export function setCase(s, mode = 'lower') {
  s = String(s || '');
  return mode === 'upper' ? s.toLocaleUpperCase() : mode === 'asis' ? s : s.toLocaleLowerCase();
}

const WRAP = { short: { min: 2, max: 4 }, natural: { min: 1, max: 6 }, asis: null };
export const typeOpts = post => ({ wrap: post?.type?.wrap || 'short', case: post?.type?.case || 'lower' });

// Splits words into lines. 'short' is Diary's 2–4 words a line and never
// leaves one word alone at the end; 'natural' runs up to six, balanced;
// 'asis' keeps only the line breaks you typed.
export function breakLines(text, { min = SYSTEM.wordsPerLine.min, max = SYSTEM.wordsPerLine.max, wrap, case: kase = 'lower' } = {}) {
  const w = wrap ? WRAP[wrap] : { min, max };
  const out = [];
  for (const para of setCase(text, kase).split(/\n+/)) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    if (!w || words.length <= w.max) { out.push(words.join(' ')); continue; }
    if (w.max > 4) {
      const n = Math.ceil(words.length / w.max);
      let i = 0;
      for (let k = n; k > 0; k--) { const take = Math.ceil((words.length - i) / k); out.push(words.slice(i, i + take).join(' ')); i += take; }
      continue;
    }
    let i = 0;
    while (i < words.length) {
      const left = words.length - i;
      let take = left <= w.max ? left : 3;
      if (left - take > 0 && left - take < w.min) take = left - w.min >= w.min ? left - w.min : Math.min(w.max, left);
      out.push(words.slice(i, i + take).join(' '));
      i += take;
    }
  }
  return out;
}

export const ANCHORS = ['tl', 'tc', 'tr', 'ml', 'mc', 'mr', 'bl', 'bc', 'br'];

function textBox(ctx, lines, size, lineH) {
  let w = 0;
  for (const l of lines) w = Math.max(w, ctx.measureText(l).width);
  return { w, h: lines.length * size * lineH - size * (lineH - 1) };
}

// box top-left for an anchor, in canvas px
function placeAt(anchor, box, W, H, m) {
  const [v, hz] = anchor;
  const x = hz === 'l' ? m : hz === 'r' ? W - m - box.w : (W - box.w) / 2;
  const y = v === 't' ? m * 1.15 : v === 'b' ? H - m * 1.25 - box.h : (H - box.h) / 2;
  return { x, y, align: hz === 'l' ? 'left' : hz === 'r' ? 'right' : 'center' };
}

// How quiet the photo is under a box (canvas px), 0..1, read off the calm
// grid through the crop that is actually showing.
function calmUnder(analysis, view, x, y, w, h, n = 4) {
  if (!analysis?.calm || !view) return 0.5;
  const [GW, GH] = analysis.grid;
  let sum = 0;
  for (let sy = 0; sy < n; sy++) for (let sx = 0; sx < n; sx++) {
    const cx = x + ((sx + 0.5) / n) * w, cy = y + ((sy + 0.5) / n) * h;
    const u = (cx - view.dx) / view.dw, v = (cy - view.dy) / view.dh;
    if (u < 0 || u > 1 || v < 0 || v > 1) { sum += 1; continue; } // black bars are always calm
    const iu = view.sx + u * view.sw, iv = view.sy + v * view.sh;
    const gx = Math.min(GW - 1, Math.floor(iu * GW)), gy = Math.min(GH - 1, Math.floor(iv * GH));
    sum += analysis.calm[gy * GW + gx];
  }
  return sum / (n * n);
}

// How even the finished picture is under a box: one flat tone (a wall,
// a sky, black bars) scores 1, a busy edge between hair and wall scores 0.
// lum is a small grid of the graded slide's brightness (see lumGrid).
function evenUnder(lum, x, y, w, h) {
  if (!lum) return null;
  const { gw, gh, cw, ch, v } = lum;
  const x0 = Math.max(0, Math.floor(x / cw)), x1 = Math.min(gw - 1, Math.floor((x + w) / cw));
  const y0 = Math.max(0, Math.floor(y / ch)), y1 = Math.min(gh - 1, Math.floor((y + h) / ch));
  let s = 0, s2 = 0, n = 0;
  for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) { const l = v[gy * gw + gx]; s += l; s2 += l * l; n++; }
  if (!n) return null;
  const sd = Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2));
  return Math.max(0, 1 - sd * 3.4);
}
export function lumGrid(ctx, W, H, gw = 36) {
  const gh = Math.round(gw * (H / W));
  const d = ctx.getImageData(0, 0, W, H).data;
  const cw = W / gw, ch = H / gh, v = new Float32Array(gw * gh);
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    let s = 0;
    for (const [fx, fy] of [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]]) {
      const i = (Math.floor((gy + fy) * ch) * W + Math.floor((gx + fx) * cw)) * 4;
      s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    }
    v[gy * gw + gx] = s / 5 / 255;
  }
  return { gw, gh, cw, ch, v };
}
// Where words can sit: the photo's calm map (no edges, no skin, not too
// bright for pale words), and when words stay readable on bright spots,
// any even patch of the finished slide counts as quiet too.
function quietUnder(o, x, y, w, h, n) {
  const calm = calmUnder(o.analysis, o.view, x, y, w, h, n);
  const even = o.mix ? evenUnder(o.lum, x, y, w, h) : null;
  return even == null ? calm : 0.4 * calm + 0.6 * even;
}

// The quietest of the nine spots.
export function autoAnchor(analysis, view, box, W, H, m, o = { analysis, view }) {
  if (!analysis?.calm && !o.lum) return 'bl';
  let best = 'bl', bestScore = -Infinity;
  for (const a of ANCHORS) {
    const p = placeAt(a, box, W, H, m);
    let score = quietUnder({ analysis, view, ...o }, p.x, p.y, box.w, box.h, 4);
    if (a === 'mc') score -= 0.2; // the subject usually lives here
    if (a[0] === 'm') score -= 0.05;
    if (score > bestScore) { bestScore = score; best = a; }
  }
  return best;
}

function setFont(ctx, f, px) {
  ctx.font = `${f.style || 'normal'} ${f.weight} ${px}px "${f.family}"`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = f.weight <= 300 && !/Mono|Caveat/.test(f.family) ? `${(px * 0.02).toFixed(2)}px` : '0px';
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

const pillPad = size => ({ x: size * 0.42, y: size * 0.22 });

/* staying readable --------------------------------------------------------
 * Pale words vanish on a bright patch (a white wall, a sky, a tablecloth).
 * When that happens they switch to a deep shade of the same colour, so
 * lilac becomes plum and cream becomes cocoa. Off with post.type.readable. */
const rgbOf = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
const lumOf = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
export function deepen(hex) {
  const [r, g, b] = rgbOf(hex);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  if (h >= 38 && h <= 68) h = 26; // deep yellow reads olive; cocoa is kinder
  const s = d ? Math.min(0.55, d / (1 - Math.abs(mx + mn - 1)) * 0.6 + 0.12) : 0.04;
  const l = 0.25;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [R, G, B] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + [R, G, B].map(v => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
}
function readable(ctx, hex, x, y, w, h, on = true, big = false) {
  if (!on) return hex;
  const L = lumOf(rgbOf(hex));
  if (L < 0.55) return hex;
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
  const ww = Math.min(W - x0, Math.ceil(w)), hh = Math.min(H - y0, Math.ceil(h));
  if (ww < 2 || hh < 2) return hex;
  const d = ctx.getImageData(x0, y0, ww, hh).data;
  const step = Math.max(1, Math.floor((ww * hh) / 900)) * 4;
  let sum = 0, n = 0, bright = 0;
  for (let i = 0; i < d.length; i += step) {
    const l = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
    sum += l; n++;
    if (l > Math.min(0.72, L - 0.1)) bright++;
  }
  // mostly bright, or a good part of it as bright as the words themselves
  // big type survives more: only go deep when it's mostly bright underneath
  return big ? (sum / n > 0.7 || bright / n > 0.55 ? deepen(hex) : hex) : sum / n > 0.62 || bright / n > 0.3 ? deepen(hex) : hex;
}

// Paints lines whose box starts at x,y. plain | shadow | pill (a pastel tab
// behind each line, with ink or white words on it, whichever reads).
function paint(ctx, lines, { x, y, w, align, size, lineH, style, hex }) {
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  const tx = align === 'left' ? x : align === 'right' ? x + w : x + w / 2;
  if (style === 'pill') {
    const pad = pillPad(size);
    ctx.fillStyle = hex;
    lines.forEach((l, i) => {
      const lw = ctx.measureText(l).width;
      const lx = align === 'left' ? x : align === 'right' ? x + w - lw : x + (w - lw) / 2;
      roundRect(ctx, lx - pad.x, y + i * size * lineH - pad.y, lw + pad.x * 2, size * 1.08 + pad.y * 2, size * 0.34);
      ctx.fill();
    });
    ctx.fillStyle = inkOn(hex);
  } else {
    ctx.fillStyle = hex;
    if (style === 'shadow') { ctx.shadowColor = 'rgba(0,0,0,.36)'; ctx.shadowBlur = size * 0.55; ctx.shadowOffsetY = size * 0.05; }
  }
  lines.forEach((l, i) => ctx.fillText(l, tx, y + i * size * lineH));
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
}

// Small words on a slide (the cover line, a list slide, words on a dump).
// Returns their box so the editor can drag them.
export function drawList(ctx, W, H, text, { post, slide, analysis, view, lum }) {
  const t = post.type || {};
  const lines = breakLines(text, typeOpts(post));
  if (!lines.length) return null;
  const f = listFont(t.font);
  const style = t.style || 'plain';
  const size = Math.round(W * 0.031 * (t.size || 1) * (f.scale || 1));
  const lineH = style === 'pill' ? 1.62 : 1.3;
  ctx.save();
  setFont(ctx, f, size);
  const inner = textBox(ctx, lines, size, lineH);
  const pad = style === 'pill' ? pillPad(size) : { x: 0, y: 0 };
  const box = { w: inner.w + pad.x * 2, h: inner.h + pad.y * 2 };
  const m = W * 0.075;
  let p;
  if (slide.pos) {
    const align = slide.pos.x < 0.38 ? 'left' : slide.pos.x > 0.62 ? 'right' : 'center';
    p = { x: slide.pos.x * W - box.w / 2, y: slide.pos.y * H - box.h / 2, align };
    p.x = Math.max(m * 0.5, Math.min(W - m * 0.5 - box.w, p.x));
    p.y = Math.max(m * 0.5, Math.min(H - m * 0.5 - box.h, p.y));
  } else {
    const mix = style === 'pill' || t.readable !== false;
    const anchor = slide.anchor && slide.anchor !== 'auto' ? slide.anchor : autoAnchor(analysis, view, box, W, H, m, { analysis, view, lum, mix });
    p = { ...placeAt(anchor, box, W, H, m), anchor };
  }
  const hex = style === 'pill' ? colorHex(t.color) : readable(ctx, colorHex(t.color), p.x, p.y, box.w, box.h, t.readable !== false);
  paint(ctx, lines, { x: p.x + pad.x, y: p.y + pad.y, w: inner.w, align: p.align, size, lineH, style, hex });
  ctx.restore();
  return { x: p.x, y: p.y, w: box.w, h: box.h, anchor: p.anchor, lines };
}

// A tall title on the cover: one word in strict Diary, a short phrase
// otherwise, on one line or two, sized to fit.
export function drawTitle(ctx, W, H, text, { post, slide }) {
  const t = post.type || {};
  let words = setCase(text, t.case || 'lower').trim().split(/\s+/).filter(Boolean).slice(0, 8);
  if (post.strict) words = words.slice(0, 1);
  if (!words.length) return null;
  const f = titleFont(t.titleFont);
  const squeeze = f.squeeze || 0.92;
  ctx.save();
  let size = Math.round(W * 0.27);
  setFont(ctx, f, size);
  const width = l => ctx.measureText(l).width * squeeze;
  const maxW = W * (words.length > 1 ? 0.84 : 0.62);
  let lines = [words.join(' ')];
  if (words.length > 1 && width(lines[0]) > maxW) {
    // two lines, split where they come out closest in length
    let best = 1, diff = Infinity;
    for (let k = 1; k < words.length; k++) {
      const d = Math.abs(width(words.slice(0, k).join(' ')) - width(words.slice(k).join(' ')));
      if (d < diff) { diff = d; best = k; }
    }
    lines = [words.slice(0, best).join(' '), words.slice(best).join(' ')];
  }
  const widest = Math.max(...lines.map(width));
  if (widest > maxW) { size = Math.max(Math.round(W * 0.08), Math.floor(size * (maxW / widest))); setFont(ctx, f, size); }
  const lw = Math.max(...lines.map(width));
  const lineH = size * 0.92;
  const cx = slide.pos ? slide.pos.x * W : words.length > 1 ? W * 0.5 : W * 0.66;
  const cy = slide.pos ? slide.pos.y * H : H * 0.5;
  const x = Math.max(W * 0.04 + lw / 2, Math.min(W * 0.96 - lw / 2, cx));
  const top = cy - (lines.length * lineH) / 2;
  ctx.fillStyle = readable(ctx, colorHex(t.color), x - lw / 2, top, lw, lines.length * lineH, t.readable !== false, true);
  if (t.style === 'shadow') { ctx.shadowColor = 'rgba(0,0,0,.32)'; ctx.shadowBlur = size * 0.18; ctx.shadowOffsetY = size * 0.02; }
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'center';
  lines.forEach((l, i) => {
    ctx.save();
    ctx.translate(x, top + i * lineH + size * 0.74);
    ctx.scale(squeeze, 1); // narrower, so it reads tall
    ctx.fillText(l, 0, 0);
    ctx.restore();
  });
  ctx.restore();
  return { x: x - lw / 2, y: top, w: lw, h: lines.length * lineH, lines };
}

// Reel hooks: white, bold, soft shadow, around the subject.
export function drawHook(ctx, W, H, text, { post }) {
  const lines = breakLines(text, { min: 2, max: 4, case: post.type?.case || 'lower' });
  if (!lines.length) return null;
  const f = hookFont(post.type.hookFont);
  const size = Math.round(W * 0.052);
  ctx.save();
  setFont(ctx, f, size);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.shadowColor = 'rgba(0,0,0,.38)';
  ctx.shadowBlur = size * 0.55;
  ctx.shadowOffsetY = size * 0.06;
  const lineH = 1.15;
  const total = lines.length * size * lineH;
  const y0 = H * 0.26 - total / 2;
  lines.forEach((l, i) => ctx.fillText(l, W / 2, y0 + i * size * lineH));
  ctx.restore();
  return { x: W * 0.1, y: y0, w: W * 0.8, h: total, lines };
}

/* layers: things you add, placed for you ---------------------------------- */

export const LAYER_KINDS = {
  text: { label: 'Text', px: 'type', size: 1, sample: 'a little note' },
  title: { label: 'Title', px: 'spark', size: 2.6, sample: 'lately' },
  date: { label: 'Date', px: 'calendar', size: 0.8, font: 'dm-mono' },
  place: { label: 'Place', px: 'place', size: 0.85, sample: '📍 somewhere good' },
  tag: { label: '@ Tag', px: 'at', size: 0.8, sample: '@friend' },
  emoji: { label: 'Emoji', px: 'smile', size: 2.2, sample: '✨' },
  note: { label: 'Note', px: 'page', size: 1, font: 'caveat', style: 'pill', sample: 'note to self' },
};

export const DATE_FORMATS = { short: 'nov 21', dots: '21.11.26', day: 'saturday', time: '9:20 pm', full: 'sat 21 nov 2026' };
export function dateText(iso, fmt = 'short') {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const p = n => String(n).padStart(2, '0');
  if (fmt === 'dots') return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${String(d.getFullYear()).slice(2)}`;
  if (fmt === 'day') return d.toLocaleDateString('en-US', { weekday: 'long' });
  if (fmt === 'time') return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s/, ' ');
  if (fmt === 'full') return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).replace(/,/g, '');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function layerText(layer, item) {
  if (layer.kind === 'date' && layer.fmt !== 'custom') return dateText(item?.createTime, layer.fmt || 'short') || layer.text || '';
  return layer.text || '';
}

export function layerFont(layer, post) {
  if (layer.kind === 'emoji') return EMOJI_FONT;
  return FONT_BY_ID[layer.font] || FONT_BY_ID[LAYER_KINDS[layer.kind]?.font] || listFont(post.type?.font);
}

// The best free spot for a box: quiet photo, clear of everything already
// placed, out of the middle where the subject usually is.
function findSpot(kind, w, h, W, H, { analysis, view, avoid, lum, mix }) {
  const m = W * 0.06;
  const spanX = Math.max(0, W - 2 * m - w), spanY = Math.max(0, H - 2 * m - h);
  const near = avoid[0];
  let best = { cx: W / 2, cy: H * 0.8 }, bestS = -Infinity;
  for (let gy = 0; gy <= 8; gy++) for (let gx = 0; gx <= 4; gx++) {
    const x = m + spanX * (gx / 4), y = m + spanY * (gy / 8);
    let s = quietUnder({ analysis, view, lum, mix }, x, y, w, h, 3);
    for (const a of avoid) {
      const g = W * 0.02; // breathing room
      const ix = Math.max(0, Math.min(x + w, a.x + a.w + g) - Math.max(x, a.x - g));
      const iy = Math.max(0, Math.min(y + h, a.y + a.h + g) - Math.max(y, a.y - g));
      s -= 3 * (ix * iy) / Math.max(1, w * h);
    }
    const middle = gx >= 1 && gx <= 3 && gy >= 2 && gy <= 6;
    if (kind !== 'title' && middle) s -= 0.12;
    if (kind === 'date' && (gx === 0 || gx === 4) && (gy === 0 || gy === 8)) s += 0.14;
    if (kind === 'emoji' && near) {
      const d = Math.hypot((x + w / 2 - (near.x + near.w / 2)) / W, (y + h / 2 - (near.y + near.h / 2)) / H);
      s -= d * 0.5;
    }
    if (s > bestS) { bestS = s; best = { cx: x + w / 2, cy: y + h / 2 }; }
  }
  return best;
}

export function drawLayer(ctx, W, H, layer, { post, item, view, avoid = [], lum }) {
  const text = layerText(layer, item);
  if (!text.trim()) return null;
  const kind = LAYER_KINDS[layer.kind] || LAYER_KINDS.text;
  const f = layerFont(layer, post);
  const postStyle = layer.kind === 'title' && post.type?.style === 'pill' ? 'plain' : post.type?.style; // a big title on a tab is too heavy
  const style = layer.kind === 'emoji' ? (layer.style === 'shadow' ? 'shadow' : 'plain') : layer.style || kind.style || postStyle || 'plain';
  const kase = layer.kind === 'emoji' ? 'asis' : layer.case || post.type?.case || 'lower';
  const size = Math.round(W * 0.031 * (layer.size ?? kind.size) * (f.scale || 1));
  const lineH = style === 'pill' ? 1.62 : layer.kind === 'title' ? 0.98 : 1.28;
  const lines = layer.kind === 'text' || layer.kind === 'note'
    ? breakLines(text, { wrap: layer.wrap || 'natural', case: kase })
    : setCase(text, kase).split('\n').map(l => l.trim()).filter(Boolean);
  if (!lines.length) return null;
  ctx.save();
  setFont(ctx, f, size);
  const inner = textBox(ctx, lines, size, lineH);
  const pad = style === 'pill' ? pillPad(size) : { x: 0, y: 0 };
  const w = inner.w + pad.x * 2, h = inner.h + pad.y * 2;
  let cx, cy, auto = false;
  if (layer.x != null && layer.y != null) { cx = layer.x * W; cy = layer.y * H; }
  else { ({ cx, cy } = findSpot(layer.kind, w, h, W, H, { analysis: item?.analysis, view, avoid, lum, mix: style === 'pill' || layer.kind === 'emoji' || post.type?.readable !== false })); auto = true; }
  const g = W * 0.02;
  cx = Math.max(g + w / 2, Math.min(W - g - w / 2, cx));
  cy = Math.max(g + h / 2, Math.min(H - g - h / 2, cy));
  const base = colorHex(layer.color || post.type?.color);
  const hex = style === 'pill' || layer.kind === 'emoji' ? base : readable(ctx, base, cx - w / 2, cy - h / 2, w, h, post.type?.readable !== false);
  ctx.translate(cx, cy);
  if (layer.rot) ctx.rotate((layer.rot * Math.PI) / 180);
  paint(ctx, lines, { x: -w / 2 + pad.x, y: -h / 2 + pad.y, w: inner.w, align: layer.align || 'center', size, lineH, style, hex });
  ctx.restore();
  return { id: layer.id, x: cx - w / 2, y: cy - h / 2, w, h, auto };
}

export async function fontsReady(post) {
  const faces = new Set([listFont(post.type.font), titleFont(post.type.titleFont), hookFont(post.type.hookFont)]);
  for (const s of post.slides || []) for (const l of s.layers || []) if (l.kind !== 'emoji') faces.add(layerFont(l, post));
  await Promise.all([...faces].map(f => document.fonts.load(`${f.style || 'normal'} ${f.weight} 40px "${f.family}"`).catch(() => {})));
}
