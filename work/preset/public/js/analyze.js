// Reads each photo on this computer (no model, no upload) and makes a first
// guess at what it is: person, place, detail or food. Guesses are cheap
// colour-and-edge heuristics, so they are always shown as guesses and one
// click changes them. Also measures how strong a cover it would make, where
// words could sit without covering anything, and a fingerprint for spotting
// near-duplicates.

import { detect, FOOD, TABLE } from './detect.js';

const GW = 8, GH = 10; // calm grid for text placement
export const VERSION = 4; // bump to re-read every photo after changing the heuristics

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('could not load ' + src));
    img.src = src;
  });
}

function pixels(img, max) {
  const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(8, Math.round(img.naturalWidth * s)), h = Math.max(8, Math.round(img.naturalHeight * s));
  const c = new OffscreenCanvas(w, h);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  return { w, h, d: ctx.getImageData(0, 0, w, h).data };
}

function dhash(img) {
  const c = new OffscreenCanvas(9, 8);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, 9, 8);
  const d = ctx.getImageData(0, 0, 9, 8).data;
  let bits = '';
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const i = (y * 9 + x) * 4, j = i + 4;
    bits += d[i] + d[i + 1] + d[i + 2] < d[j] + d[j + 1] + d[j + 2] ? '1' : '0';
  }
  let hex = '';
  for (let i = 0; i < 64; i += 4) hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  return hex;
}
export function hamming(a, b) {
  if (!a || !b) return 64;
  let n = 0;
  for (let i = 0; i < a.length; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x) { n += x & 1; x >>= 1; }
  }
  return n;
}

// skin needs to pass three tests at once (RGB, YCbCr and hue/saturation);
// any one alone mistakes sand, sunsets and candlelight for people
function isSkin(r, g, b) {
  if (r < 95 || g < 40 || b < 20 || r <= g || r <= b || r - g < 12) return false;
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  if (y < 70 || cb < 85 || cb > 125 || cr < 135 || cr > 175) return false;
  const mx = r, mn = Math.min(g, b);
  const s = (mx - mn) / mx;
  const h = (60 * (g - b)) / (mx - mn); // r is max, so hue is in -60..60
  return h >= 4 && h <= 36 && s >= 0.2 && s <= 0.6;
}

// the biggest connected patch of skin, and whether it is body-shaped
// (a face or a figure) rather than a band of sand or sky
function skinBlob(mask, w, h) {
  const seen = new Uint8Array(w * h);
  let best = { area: 0, x0: 0, x1: 0, y0: 0, y1: 0 };
  const stack = [];
  for (let p = 0; p < w * h; p++) {
    if (!mask[p] || seen[p]) continue;
    let area = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
    stack.push(p); seen[p] = 1;
    while (stack.length) {
      const q = stack.pop(), x = q % w, y = (q / w) | 0;
      area++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const n of [q - 1, q + 1, q - w, q + w]) {
        if (n < 0 || n >= w * h || seen[n] || !mask[n]) continue;
        if ((n === q - 1 && x === 0) || (n === q + 1 && x === w - 1)) continue;
        seen[n] = 1; stack.push(n);
      }
    }
    if (area > best.area) best = { area, x0, x1, y0, y1 };
  }
  const bw = (best.x1 - best.x0 + 1) / w, bh = (best.y1 - best.y0 + 1) / h;
  const fill = best.area / Math.max(1, (best.x1 - best.x0 + 1) * (best.y1 - best.y0 + 1));
  const frac = best.area / (w * h);
  const bodyLike = frac > 0.012 && bw < 0.8 && bw / Math.max(bh, 0.01) < 2.2 && fill > 0.3;
  return { frac, bodyLike, cy: (best.y0 + best.y1) / 2 / h, w: bw, h: bh, fill };
}

export async function analyze(src) {
  const img = await loadImage(src);
  const { w, h, d } = pixels(img, 96);
  const n = w * h;
  const L = new Float32Array(n), S = new Float32Array(n), skin = new Uint8Array(n);
  let sumL = 0, sumL2 = 0, sumS = 0, warm = 0, blue = 0, green = 0, rgS = 0, rgS2 = 0, ybS = 0, ybS2 = 0;
  const buckets = new Map();
  for (let p = 0; p < n; p++) {
    const r = d[p * 4], g = d[p * 4 + 1], b = d[p * 4 + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    const s = mx ? (mx - mn) / mx : 0;
    L[p] = l; S[p] = s;
    sumL += l; sumL2 += l * l; sumS += s; warm += (r - b) / 255;
    if (isSkin(r, g, b)) skin[p] = 1;
    if (b > r + 15 && b >= g) blue++;
    if (g > r + 8 && g > b + 8) green++;
    const rg = r - g, yb = 0.5 * (r + g) - b;
    rgS += rg; rgS2 += rg * rg; ybS += yb; ybS2 += yb * yb;
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    buckets.set(key, (buckets.get(key) || 0) + 1);
  }
  const mean = sumL / n, std = Math.sqrt(Math.max(0, sumL2 / n - mean * mean));

  // edges (sobel) + laplacian sharpness
  const E = new Float32Array(n);
  let lap = 0, lap2 = 0, lapN = 0, eMax = 1e-6;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const p = y * w + x;
    const gx = L[p - w + 1] + 2 * L[p + 1] + L[p + w + 1] - L[p - w - 1] - 2 * L[p - 1] - L[p + w - 1];
    const gy = L[p + w - 1] + 2 * L[p + w] + L[p + w + 1] - L[p - w - 1] - 2 * L[p - w] - L[p - w + 1];
    E[p] = Math.hypot(gx, gy);
    if (E[p] > eMax) eMax = E[p];
    const lp = 4 * L[p] - L[p - 1] - L[p + 1] - L[p - w] - L[p + w];
    lap += lp; lap2 += lp * lp; lapN++;
  }
  const lapVar = lap2 / lapN - (lap / lapN) ** 2;

  // regions
  let skinC = 0, cN = 0, satC = 0, satE = 0, eN = 0, sky = 0, skyN = 0, edgeMean = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = y * w + x;
    edgeMean += E[p];
    const central = x > w * 0.2 && x < w * 0.8 && y > h * 0.15 && y < h * 0.85;
    if (central) { cN++; skinC += skin[p]; satC += S[p]; }
    else { eN++; satE += S[p]; }
    if (y < h * 0.3) {
      skyN++;
      const r = d[p * 4], g = d[p * 4 + 1], b = d[p * 4 + 2];
      const sunset = L[p] > 0.4 && S[p] > 0.3 && r > b && b > g * 0.75 && E[p] / eMax < 0.25;
      if ((b > r + 10 && b >= g - 5 && L[p] > 0.4) || (L[p] > 0.82 && S[p] < 0.12) || sunset) sky++;
    }
  }
  edgeMean /= n * eMax;
  const skinAll = skin.reduce((a, b) => a + b, 0) / n;
  skinC /= cN; satC /= cN; satE /= Math.max(1, eN); sky /= skyN;
  const greenR = green / n, blueR = blue / n, warmth = warm / n;

  // calm grid: where words can sit
  const calm = [];
  for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
    let e = 0, s = 0, l = 0, c = 0;
    const x0 = Math.floor((gx * w) / GW), x1 = Math.floor(((gx + 1) * w) / GW);
    const y0 = Math.floor((gy * h) / GH), y1 = Math.floor(((gy + 1) * h) / GH);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const p = y * w + x; e += E[p] / eMax; s += skin[p]; l += L[p]; c++; }
    // pale words need somewhere quiet and not too bright
    calm.push(+Math.max(0, 1 - (e / c) * 2.2 - (s / c) * 1.6 - Math.max(0, l / c - 0.62) * 2.4).toFixed(2));
  }

  // palette: the four most common colour buckets
  const palette = [...buckets.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k]) => {
    const r = ((k >> 6) & 7) * 32 + 16, g = ((k >> 3) & 7) * 32 + 16, b = (k & 7) * 32 + 16;
    return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
  });

  const colorful = (Math.sqrt(rgS2 / n - (rgS / n) ** 2 + ybS2 / n - (ybS / n) ** 2) + 0.3 * Math.hypot(rgS / n, ybS / n)) / 100;
  const landscape = img.naturalWidth / img.naturalHeight > 1.15;

  // the guess: what the on-device detector sees first, colour heuristics after
  const found = await detect(img);
  const blob = skinBlob(skin, w, h);
  let topEdge = 0, topN = 0;
  for (let y = 0; y < h * 0.3; y++) for (let x = 0; x < w; x++) { topEdge += E[y * w + x] / eMax; topN++; }
  topEdge /= topN;
  const placeLike = sky > 0.3 || greenR > 0.3 || (landscape && topEdge < 0.06 && sky > 0.15);
  let role, confidence, personish;
  if (found) {
    const people = found.filter(d => d.label === 'person' && d.score >= 0.35);
    const biggest = people.reduce((m, d) => Math.max(m, d.area), 0);
    const food = found.filter(d => FOOD.has(d.label)).reduce((a, d) => a + d.area, 0);
    const table = found.filter(d => TABLE.has(d.label)).reduce((a, d) => a + d.area, 0);
    personish = Math.min(1, biggest * 5);
    if (biggest > 0.06 || (biggest > 0.025 && people.length <= 3)) { role = 'person'; confidence = Math.min(1, 0.5 + biggest * 3); }
    else if (food > 0.04 || (food > 0.01 && table > 0.05)) { role = 'food'; confidence = Math.min(1, 0.5 + food * 3); }
    else if (placeLike || people.length > 3) { role = 'place'; confidence = 0.6; }
    else { role = 'detail'; confidence = 0.5; }
  } else {
    personish = blob.bodyLike && !(sky > 0.5 && blob.cy > 0.65) ? Math.min(1, blob.frac * 9 + skinC * 2) : Math.min(0.25, skinC * 2);
    if (personish >= 0.35) { role = 'person'; confidence = personish * 0.7; }
    else if (placeLike) { role = 'place'; confidence = Math.min(1, Math.max(sky, greenR) * 1.6) * 0.7; }
    else if (satC > 0.4 && warmth > 0.05 && satC > satE + 0.06 && edgeMean > 0.05) { role = 'food'; confidence = 0.3; }
    else { role = 'detail'; confidence = 0.3; }
  }

  const person = personish;
  const sharp = Math.min(1, lapVar / 0.012);
  const exposure = 1 - Math.min(1, Math.abs(mean - 0.5) * 2.2);
  const strength = 0.3 * person + 0.25 * sharp + 0.2 * exposure + 0.15 * Math.min(1, colorful / 0.8) + 0.1 * Math.min(1, std / 0.25);

  return {
    v: VERSION,
    role, confidence: +confidence.toFixed(2),
    strength: +strength.toFixed(3),
    person: +person.toFixed(2), objects: found ? found.slice(0, 8) : null,
    skin: +skinAll.toFixed(3), sky: +sky.toFixed(2), green: +greenR.toFixed(2), blue: +blueR.toFixed(2),
    warmth: +warmth.toFixed(3), sat: +(sumS / n).toFixed(2), brightness: +mean.toFixed(2), contrast: +std.toFixed(3),
    sharp: +sharp.toFixed(2), edges: +edgeMean.toFixed(3), landscape,
    ratio: +(img.naturalWidth / img.naturalHeight).toFixed(3),
    palette, calm, grid: [GW, GH], hash: dhash(img),
  };
}
