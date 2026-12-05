// Draws one slide: crop (or letterbox), grade, words, then anything added.
import { SYSTEM } from './system.js';
import { applyGrade } from './grade.js';
import { drawList, drawTitle, drawHook, drawLayer, lumGrid } from './type.js';
import { loadImage } from './analyze.js';

const images = new Map();
export function photo(id, size = 'full') {
  const k = id + ':' + size;
  if (!images.has(k)) images.set(k, loadImage(`/media/${id}/${size}`).catch(e => { images.delete(k); throw e; }));
  return images.get(k);
}

// Where the photo lands on the canvas and which part of it shows.
// sx..sh are fractions of the full photo; dx..dh are canvas px.
export function viewFor(img, W, H, slide) {
  const iw = img.naturalWidth, ih = img.naturalHeight;
  if (slide.letterbox) {
    const dh = Math.min(H, (W * ih) / iw);
    const dw = dh === H ? (H * iw) / ih : W;
    return { dx: (W - dw) / 2, dy: (H - dh) / 2, dw, dh, sx: 0, sy: 0, sw: 1, sh: 1 };
  }
  const zoom = Math.max(1, slide.crop?.zoom || 1);
  const scale = Math.max(W / iw, H / ih) * zoom;
  const sw = W / scale / iw, sh = H / scale / ih; // visible fraction
  const fx = slide.crop?.x ?? 0.5, fy = slide.crop?.y ?? 0.45;
  const sx = Math.min(1 - sw, Math.max(0, fx - sw / 2));
  const sy = Math.min(1 - sh, Math.max(0, fy - sh / 2));
  return { dx: 0, dy: 0, dw: W, dh: H, sx, sy, sw, sh };
}

// what words go on slide i, given the carousel type
export function wordsFor(post, slide, i) {
  if (post.kind === 'reel') return i === 0 && post.reel?.hook ? { kind: 'hook', text: post.reel.hook } : null;
  if (i === 0) {
    if (post.cover?.style === 'title') return post.cover.text ? { kind: 'title', text: post.cover.text } : null;
    if (post.cover?.style === 'line') {
      const t = post.cover.text || (post.kind === 'list' ? slide.text : '');
      return t ? { kind: 'list', text: t } : null;
    }
    return null;
  }
  // a list has words on every slide; a dump can have them too, if you want
  return slide.text?.trim() ? { kind: 'list', text: slide.text } : null;
}

export async function renderSlide(canvas, { post, slide, index, item, width, graded = true, words = true }) {
  const W = width || SYSTEM.size.w;
  const H = Math.round((W * SYSTEM.size.h) / SYSTEM.size.w);
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  if (!item) return { view: null, text: null, layers: [] };

  const img = await photo(item.id, W > 700 ? 'full' : 'thumb').catch(() => photo(item.id, 'full'));
  const view = viewFor(img, W, H, slide);
  const iw = img.naturalWidth, ih = img.naturalHeight;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, view.sx * iw, view.sy * ih, view.sw * iw, view.sh * ih, view.dx, view.dy, view.dw, view.dh);

  if (graded && post.grade?.preset && post.grade.amount > 0) {
    const x = Math.round(view.dx), y = Math.round(view.dy), w = Math.round(view.dw), h = Math.round(view.dh);
    const data = ctx.getImageData(x, y, w, h);
    applyGrade(data, post.grade.preset, post.grade.amount, { seed: hashId(item.id), grainScale: W / 540 });
    ctx.putImageData(data, x, y);
  }

  let text = null;
  const w = words && wordsFor(post, slide, index);
  const placing = (w && w.kind === 'list' && (!slide.anchor || slide.anchor === 'auto') && !slide.pos) || slide.layers?.some(l => l.x == null);
  const lum = words && placing ? lumGrid(ctx, W, H) : null; // what the finished slide looks like, for placing words
  if (w) {
    const opts = { post, slide, analysis: item.analysis, view, lum };
    text = w.kind === 'title' ? drawTitle(ctx, W, H, w.text, opts)
      : w.kind === 'hook' ? drawHook(ctx, W, H, w.text, opts)
      : drawList(ctx, W, H, w.text, opts);
  }

  // added elements, in order, each placed clear of what came before
  const layers = [];
  if (words && slide.layers?.length) {
    const avoid = text ? [text] : [];
    for (const l of slide.layers) {
      if (l.hidden) continue;
      const b = drawLayer(ctx, W, H, l, { post, item, view, avoid, lum });
      if (b) { layers.push(b); avoid.push(b); }
    }
  }
  return { view, text, layers, W, H };
}

function hashId(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export const toBlob = (canvas, type = 'image/jpeg', q = 0.93) => new Promise(r => canvas.toBlob(r, type, q));
