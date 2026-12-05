// The grade. One per carousel, applied to every slide the same way.
// Diary's three (warm flash, candlelit, sun-bleached) plus softer pastel,
// dreamy, mint, peach, film and clean ones. Each is warmth, tone curve,
// split tone, glow, fade and grain; nothing else.

export const GRADES = {
  warmFlash: {
    label: 'Warm flash',
    note: 'The base. Warm, bright subject, falls off at the edges.',
    temp: 0.16, tint: 0.05, exposure: 0.05, contrast: 0.16, sat: 0.03, vib: 0.12,
    shadow: [150, 92, 60], shadowAmt: 0.10, high: [255, 226, 196], highAmt: 0.10,
    flash: 0.30, vignette: 0.30, bloom: 0.10, fade: 0.04, grain: 0.035,
  },
  candlelit: {
    label: 'Candlelit',
    note: 'Festivals, autumn, nights in. Warmer and lower.',
    temp: 0.30, tint: 0.03, exposure: -0.06, contrast: 0.12, sat: 0.0, vib: 0.06,
    shadow: [110, 58, 30], shadowAmt: 0.18, high: [255, 200, 140], highAmt: 0.16,
    flash: 0.34, vignette: 0.46, bloom: 0.18, fade: 0.05, grain: 0.045,
  },
  sunBleached: {
    label: 'Sun-bleached',
    note: 'The trip variant. Saturated teal-pink plus flash.',
    temp: -0.02, tint: 0.08, exposure: 0.10, contrast: 0.10, sat: 0.30, vib: 0.22,
    shadow: [0, 128, 140], shadowAmt: 0.22, high: [255, 160, 180], highAmt: 0.16,
    flash: 0.24, vignette: 0.20, bloom: 0.12, fade: 0.07, grain: 0.03,
  },
  pastel: {
    label: 'Pastel',
    note: 'Lifted and airy. Mint shadows, pink highlights.',
    temp: 0.02, tint: 0.06, exposure: 0.12, contrast: -0.16, sat: -0.14, vib: 0.06,
    shadow: [150, 205, 192], shadowAmt: 0.24, high: [255, 208, 222], highAmt: 0.18,
    flash: 0.10, vignette: 0.04, bloom: 0.20, fade: 0.14, grain: 0.02,
  },
  dreamy: {
    label: 'Dreamy',
    note: 'Lavender haze with a soft glow.',
    temp: -0.04, tint: 0.10, exposure: 0.08, contrast: -0.10, sat: -0.06, vib: 0.10,
    shadow: [128, 110, 196], shadowAmt: 0.26, high: [255, 222, 240], highAmt: 0.20,
    flash: 0.10, vignette: 0.14, bloom: 0.34, fade: 0.12, grain: 0.025,
  },
  mint: {
    label: 'Mint',
    note: 'Cool and clean. Baby blue and mint.',
    temp: -0.10, tint: -0.03, exposure: 0.10, contrast: -0.08, sat: -0.10, vib: 0.08,
    shadow: [110, 196, 184], shadowAmt: 0.22, high: [228, 244, 255], highAmt: 0.12,
    flash: 0.08, vignette: 0.06, bloom: 0.16, fade: 0.12, grain: 0.02,
  },
  peach: {
    label: 'Peach',
    note: 'Soft apricot warmth, gentle contrast.',
    temp: 0.18, tint: 0.07, exposure: 0.08, contrast: -0.04, sat: -0.04, vib: 0.10,
    shadow: [196, 132, 116], shadowAmt: 0.16, high: [255, 216, 192], highAmt: 0.14,
    flash: 0.14, vignette: 0.12, bloom: 0.18, fade: 0.10, grain: 0.03,
  },
  film: {
    label: 'Film',
    note: 'Faded greens, warm highlights, more grain.',
    temp: 0.06, tint: -0.05, exposure: 0.0, contrast: 0.08, sat: -0.12, vib: 0.06,
    shadow: [38, 92, 82], shadowAmt: 0.24, high: [255, 226, 178], highAmt: 0.14,
    flash: 0.0, vignette: 0.22, bloom: 0.06, fade: 0.11, grain: 0.06,
  },
  clean: {
    label: 'Clean',
    note: 'Barely there. Natural colour, a touch brighter.',
    temp: 0.03, tint: 0.0, exposure: 0.04, contrast: 0.06, sat: 0.0, vib: 0.08,
    shadow: [128, 128, 128], shadowAmt: 0, high: [255, 255, 255], highAmt: 0,
    flash: 0.05, vignette: 0.08, bloom: 0.04, fade: 0.02, grain: 0.015,
  },
};
export const GRADE_KEYS = Object.keys(GRADES);

const N = 1024;
const curves = new Map();
function sCurve(k) {
  const key = k.toFixed(3);
  if (curves.has(key)) return curves.get(key);
  const lut = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const x = i / (N - 1);
    lut[i] = x < 0.5 ? 0.5 * Math.pow(2 * x, 1 + k) : 1 - 0.5 * Math.pow(2 * (1 - x), 1 + k);
  }
  curves.set(key, lut);
  return lut;
}

function hash(x, y, seed) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Grades an ImageData in place. amount 0..1 blends from the original.
// grainScale keeps grain the same size on a small preview and a full export.
export function applyGrade(img, key, amount = 1, { seed = 7, grainScale = 1 } = {}) {
  const g = GRADES[key];
  if (!g || amount <= 0) return img;
  const d = img.data, W = img.width, H = img.height;
  const e = Math.pow(2, g.exposure);
  const rMul = e * (1 + g.temp * 0.42 + g.tint * 0.05);
  const gMul = e * (1 - g.tint * 0.22);
  const bMul = e * (1 - g.temp * 0.42 + g.tint * 0.05);
  const lut = sCurve(g.contrast * 1.6);
  const sh = g.shadow.map(v => v / 255), hi = g.high.map(v => v / 255);
  const shL = 0.2126 * sh[0] + 0.7152 * sh[1] + 0.0722 * sh[2];
  const hiL = 0.2126 * hi[0] + 0.7152 * hi[1] + 0.0722 * hi[2];
  const cx = W / 2, cy = H * 0.44, maxD = Math.hypot(W / 2, H / 2);
  const gs = Math.max(1, Math.round(grainScale));
  const a = amount;

  for (let y = 0; y < H; y++) {
    const dy = (y - cy) / maxD;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const r0 = d[i] / 255, g0 = d[i + 1] / 255, b0 = d[i + 2] / 255;
      const dx = (x - cx) / maxD;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // white balance + exposure + the flash: lift where the subject is
      const f = 1 + g.flash * 0.5 * Math.max(0, 1 - dist * 1.5);
      let r = Math.min(1, r0 * rMul * f), gg = Math.min(1, g0 * gMul * f), b = Math.min(1, b0 * bMul * f);

      // contrast
      r = lut[(r * (N - 1)) | 0]; gg = lut[(gg * (N - 1)) | 0]; b = lut[(b * (N - 1)) | 0];

      // saturation + vibrance (muted colours move more)
      let l = 0.2126 * r + 0.7152 * gg + 0.0722 * b;
      const s = Math.max(r, gg, b) - Math.min(r, gg, b);
      const k = 1 + g.sat + g.vib * (1 - s);
      r = l + (r - l) * k; gg = l + (gg - l) * k; b = l + (b - l) * k;

      // split tone: colour into shadows and highlights, luminance kept
      const ws = (1 - l) * (1 - l) * g.shadowAmt, wh = l * l * g.highAmt;
      r += (sh[0] - shL) * ws + (hi[0] - hiL) * wh;
      gg += (sh[1] - shL) * ws + (hi[1] - hiL) * wh;
      b += (sh[2] - shL) * ws + (hi[2] - hiL) * wh;

      // highlights bloom a little, like a flash hitting skin
      if (l > 0.62) { const t = ((l - 0.62) / 0.38) * g.bloom; r += (1 - r) * t; gg += (1 - gg) * t; b += (1 - b) * t; }

      // fade the blacks
      r = g.fade + r * (1 - g.fade); gg = g.fade + gg * (1 - g.fade); b = g.fade + b * (1 - g.fade);

      // falloff at the edges
      const v = 1 - g.vignette * smooth(0.32, 1.05, dist);
      r *= v; gg *= v; b *= v;

      // grain, in luminance only
      const n = (hash((x / gs) | 0, (y / gs) | 0, seed) - 0.5) * g.grain;
      r += n; gg += n; b += n;

      d[i] = 255 * Math.min(1, Math.max(0, r0 + (r - r0) * a));
      d[i + 1] = 255 * Math.min(1, Math.max(0, g0 + (gg - g0) * a));
      d[i + 2] = 255 * Math.min(1, Math.max(0, b0 + (b - b0) * a));
    }
  }
  return img;
}
