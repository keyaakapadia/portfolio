// Sequencing: how a pile of photos becomes a day.
//  1. drop near-duplicates (keep the strongest of each burst)
//  2. the strongest, most recognisable shot is the cover
//  3. the rest run in loose chronological order, morning to night,
//     nudged so it alternates person → place → detail → food → person
//  4. exactly one filler landscape with nobody in it; a wide one gets letterboxed
import { SYSTEM } from './system.js';
import { hamming } from './analyze.js';

export const roleOf = item => item?.role || item?.analysis?.role || 'detail';
export const strengthOf = item => item?.analysis?.strength ?? 0.4;
export const timeOf = item => (item?.createTime ? Date.parse(item.createTime) : 0) || 0;

export function timeOfDay(iso) {
  if (!iso) return null;
  const h = new Date(iso).getHours();
  if (h >= 5 && h < 11) return 'morning';
  if (h >= 11 && h < 17) return 'day';
  if (h >= 17 && h < 21) return 'evening';
  return 'night';
}

export function dedupe(items) {
  const sorted = [...items].sort((a, b) => timeOf(a) - timeOf(b));
  const keep = [];
  for (const it of sorted) {
    const prev = keep[keep.length - 1];
    const close = prev && Math.abs(timeOf(it) - timeOf(prev)) < 120_000;
    const alike = prev && hamming(it.analysis?.hash, prev.analysis?.hash) <= 10;
    if (close && alike) {
      if (strengthOf(it) > strengthOf(prev)) keep[keep.length - 1] = it;
    } else keep.push(it);
  }
  return keep;
}

const isFillerCandidate = it =>
  roleOf(it) === 'place' && (it.analysis?.person ?? 0) < 0.15 && it.type !== 'video';

// Nudge a time-ordered list so neighbours differ, moving nothing more than
// a few places, so the day still reads in order. Prefers whichever role the
// rhythm (person → place → detail → food) wants next.
export function rhythmPass(list, role = roleOf, reach = 3) {
  const out = list.map((v, k) => ({ v, k })); // k = place in time order
  for (let i = 1; i < out.length; i++) {
    const prev = role(out[i - 1].v);
    if (role(out[i].v) !== prev) continue;
    const want = SYSTEM.rhythm[(SYSTEM.rhythm.indexOf(prev) + 1) % 4];
    let pick = -1;
    for (let j = i + 1; j < out.length && out[j].k - i <= reach; j++) {
      const r = role(out[j].v);
      if (r === want) { pick = j; break; }
      if (r !== prev && pick < 0) pick = j;
    }
    if (pick > 0) out.splice(i, 0, out.splice(pick, 1)[0]);
  }
  return out.map(x => x.v);
}

// Pick and order photos for a carousel.
export function curate(items, { target = SYSTEM.slides.ideal, kind = 'dump' } = {}) {
  const pool = dedupe(items.filter(i => i.type !== 'video'));
  if (!pool.length) return [];
  const count = Math.min(pool.length, Math.max(1, Math.min(20, target))); // Instagram's limit; Diary's 10–20 is a check, not a cap

  const cover = pool.reduce((a, b) => (strengthOf(b) > strengthOf(a) ? b : a));
  let rest = pool.filter(i => i !== cover).sort((a, b) => timeOf(a) - timeOf(b));

  const picked = [cover];
  let start = (SYSTEM.rhythm.indexOf(roleOf(cover)) + 1) % 4;
  let slot = 0;
  while (picked.length < count && rest.length) {
    const left = count - picked.length;
    // a window that lets us skip ahead in time without running out
    const window = Math.max(1, Math.min(rest.length - left + 1, Math.ceil(rest.length / left) + 2));
    const want = SYSTEM.rhythm[(start + slot) % 4];
    const prevRole = roleOf(picked[picked.length - 1]);
    const options = rest.slice(0, window);
    let choice =
      options.filter(o => roleOf(o) === want).sort((a, b) => strengthOf(b) - strengthOf(a))[0] ||
      options.find(o => roleOf(o) !== prevRole) ||
      options[0];
    const at = rest.indexOf(choice);
    rest = rest.slice(at + 1); // whatever we skipped past is left out
    picked.push(choice);
    slot++;
  }
  // if skipping left us short, top up from what was left, in time order
  if (picked.length < count) {
    const used = new Set(picked);
    picked.push(...pool.filter(p => !used.has(p)).sort((a, b) => timeOf(a) - timeOf(b)).slice(0, count - picked.length));
    const [c, ...others] = picked;
    picked.splice(0, picked.length, c, ...others.sort((a, b) => timeOf(a) - timeOf(b)));
  }

  const [first, ...after] = picked;
  const slides = [first, ...rhythmPass(after.sort((a, b) => timeOf(a) - timeOf(b)))].map(it => slideFor(it));
  markFiller(slides, Object.fromEntries(items.map(i => [i.id, i])), kind);
  return slides;
}

/* other ways to curate -------------------------------------------------- */

export const CURATIONS = {
  day: { label: 'Day in order', px: 'sun', note: 'Strongest first, then morning to night, alternating person, place, detail, food. One filler.' },
  best: { label: 'Best of', px: 'spark', note: 'Only the strongest shots, still in the order they were taken.' },
  colour: { label: 'Colour story', px: 'drop', note: 'The photos run as a gradient, colour into colour, soft neutrals at the end.' },
  mood: { label: 'One mood', px: 'moon', note: 'Keeps the shots that feel like the cover: the same light, warmth and colour.' },
  mix: { label: 'Loose mix', px: 'grid', note: 'A real dump: shuffled, never two of a kind in a row. Pick again for a new mix.' },
};

function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// the most colourful of a photo's main colours, as hue/saturation/lightness
export function colourOf(item) {
  const pal = item?.analysis?.palette || [];
  let best = { h: 0, s: 0, l: item?.analysis?.brightness ?? 0.5 };
  for (const hex of pal.slice(0, 3)) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    let h = 0;
    if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = ((h * 60) + 360) % 360;
    if (sat * (1 - Math.abs(l - 0.5)) > best.s * (1 - Math.abs(best.l - 0.5))) best = { h, s: sat, l };
  }
  return best;
}

const feel = it => { const a = it?.analysis || {}; return [(a.warmth || 0) * 4, (a.brightness ?? 0.5) * 2, (a.sat || 0) * 2, (a.blue || 0) * 2, (a.green || 0) * 2, a.sky || 0]; };
const dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

// Pick and order photos with any of the curations above.
export function curateBy(mode, items, { target = SYSTEM.slides.ideal, kind = 'dump', seed = Date.now() } = {}) {
  if (!mode || mode === 'day' || !CURATIONS[mode]) return curate(items, { target, kind });
  const pool = dedupe(items.filter(i => i.type !== 'video'));
  if (!pool.length) return [];
  const count = Math.min(pool.length, Math.max(1, target));
  const cover = pool.reduce((a, b) => (strengthOf(b) > strengthOf(a) ? b : a));
  const rest = pool.filter(i => i !== cover);
  let picked;

  if (mode === 'best') {
    picked = rest.sort((a, b) => strengthOf(b) - strengthOf(a)).slice(0, count - 1).sort((a, b) => timeOf(a) - timeOf(b));
  } else if (mode === 'mood') {
    const f = feel(cover);
    picked = rest.sort((a, b) => dist(feel(a), f) - dist(feel(b), f)).slice(0, count - 1);
    picked = rhythmPass(picked.sort((a, b) => timeOf(a) - timeOf(b)));
  } else if (mode === 'colour') {
    const chosen = rest.sort((a, b) => strengthOf(b) - strengthOf(a)).slice(0, count - 1);
    const start = colourOf(cover).h;
    const vivid = chosen.filter(i => colourOf(i).s >= 0.14);
    const quiet = chosen.filter(i => colourOf(i).s < 0.14);
    vivid.sort((a, b) => ((colourOf(a).h - start + 360) % 360) - ((colourOf(b).h - start + 360) % 360));
    quiet.sort((a, b) => colourOf(b).l - colourOf(a).l);
    picked = [...vivid, ...quiet];
  } else { // mix
    const r = rng(seed);
    picked = rest.map(i => ({ i, k: strengthOf(i) * 0.6 + r() * 0.4 })).sort((a, b) => b.k - a.k).slice(0, count - 1)
      .map(x => ({ i: x.i, k: r() })).sort((a, b) => a.k - b.k).map(x => x.i);
    picked = rhythmPass(picked, roleOf, 6);
  }
  return [cover, ...picked].map(slideFor);
}

export function slideFor(item) {
  return { photo: item.id, text: '', frag: '', anchor: 'auto', pos: null, crop: { x: 0.5, y: 0.45, zoom: 1 }, letterbox: false, filler: false, layers: [] };
}

// exactly one filler: an empty landscape somewhere in the middle
export function markFiller(slides, byId) {
  if (slides.some(s => s.filler)) return slides;
  const mid = slides.length / 2;
  const candidates = slides
    .map((s, i) => ({ s, i, it: byId[s.photo] }))
    .filter(x => x.i > 0 && isFillerCandidate(x.it))
    .sort((a, b) => Math.abs(a.i - mid) - Math.abs(b.i - mid));
  const f = candidates[0];
  if (f) {
    f.s.filler = true;
    if (f.it.analysis?.landscape) f.s.letterbox = true;
  }
  return slides;
}

// Keep the same photos, put them back in system order.
export function resequence(slides, byId) {
  if (slides.length < 3) return slides;
  const items = slides.map(s => ({ s, it: byId[s.photo] }));
  const cover = items.reduce((a, b) => (strengthOf(b.it) > strengthOf(a.it) ? b : a));
  const rest = items.filter(x => x !== cover).sort((a, b) => timeOf(a.it) - timeOf(b.it));
  const ordered = rhythmPass(rest, x => roleOf(x.it));
  return [cover, ...ordered].map(x => x.s);
}

// How far a sequence is from chronological (cover excluded), 0..1
export function disorder(slides, byId) {
  const t = slides.slice(1).map(s => timeOf(byId[s.photo]));
  if (t.length < 2) return 0;
  let inv = 0, pairs = 0;
  for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) { pairs++; if (t[i] > t[j]) inv++; }
  return inv / pairs;
}

export function repeats(slides, byId) {
  let n = 0;
  for (let i = 1; i < slides.length; i++) if (roleOf(byId[slides[i].photo]) === roleOf(byId[slides[i - 1].photo])) n++;
  return n;
}

// Group a library into days, newest first
export function byDay(items) {
  const days = new Map();
  for (const it of items) {
    const k = it.createTime ? new Date(it.createTime).toLocaleDateString('en-CA') : 'undated';
    if (!days.has(k)) days.set(k, []);
    days.get(k).push(it);
  }
  return [...days.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
}
