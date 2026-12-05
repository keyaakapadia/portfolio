// Captions. Two modes: a one-line joke, or one fragment per slide with
// @-tags, outfit credits on their own lines and a sign-off. Diary's voice
// is lowercase, short, 0–2 emojis from a small set, no hashtags; with the
// rules loose, those are suggestions and any emoji goes.
import { SYSTEM, emojiMax } from './system.js';

const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const EMOJI = /\p{Extended_Pictographic}/u;
export const emojis = s => [...seg.segment(String(s || ''))].map(x => x.segment).filter(g => EMOJI.test(g));
const words = s => String(s || '').trim().split(/\s+/).filter(w => w && !EMOJI.test(w));

export function loosen(s) {
  let out = String(s || '').toLocaleLowerCase();
  for (const [re, to] of SYSTEM.caption.slang) out = out.replace(re, to);
  return out;
}

export function buildCaption(post) {
  const c = post.caption || {};
  if (c.custom != null) return c.custom;
  const max = emojiMax(post);
  const em = (c.emoji || []).slice(-max);
  const signoffEmoji = emojis(c.signoff).length;
  const room = Math.max(0, max - signoffEmoji);
  const tail = room ? em.slice(-room).join('') : ''; // the most recent picks win
  const lines = [];

  if (c.mode === 'oneliner') {
    const line = (c.line || '').trim();
    if (line || tail) lines.push(line + tail);
    for (const cr of c.credits || []) if (cr.item || cr.handle) lines.push(credit(cr));
    if (c.signoff) lines.push(c.signoff);
  } else {
    if (c.line) lines.push(c.line.trim());
    const frags = post.slides
      .map((s, i) => (s.frag || (post.kind === 'list' && i > 0 ? s.text : '') || '').replace(/\s*\n\s*/g, ' ').trim())
      .filter(Boolean);
    lines.push(...frags);
    for (const cr of c.credits || []) if (cr.item || cr.handle) lines.push(credit(cr));
    if (c.signoff) lines.push(c.signoff);
    if (tail && lines.length) lines[lines.length - 1] += tail;
    else if (tail) lines.push(tail);
  }
  return lines.map(l => (c.lower === false ? l : l.toLocaleLowerCase())).join('\n');
}

function credit(cr) {
  const handle = String(cr.handle || '').trim().replace(/^@?/, '@').replace(/^@$/, '');
  return [String(cr.item || '').trim(), handle].filter(Boolean).join(' ');
}

export function lintCaption(text, post) {
  const t = String(text || '');
  const lines = t.split('\n').filter(l => l.trim());
  const first = lines[0] || '';
  const em = emojis(t);
  const letters = t.replace(/@[\w.]+/g, '');
  const loose = !post?.strict; // loose: Diary's rules show as suggestions
  const max = emojiMax(post);
  const checks = [
    { id: 'lower', label: 'All lowercase', ok: letters === letters.toLocaleLowerCase(), tip: loose },
    { id: 'first', label: `Opens with a 1–${SYSTEM.caption.maxFirstLine} word line`, ok: words(first).length >= 1 && words(first).length <= SYSTEM.caption.maxFirstLine, detail: `${words(first).length} words`, tip: loose },
    { id: 'emoji', label: `0–${max} emojis`, ok: em.length <= max, detail: em.length ? em.join(' ') : 'none' },
    { id: 'offset', label: 'Emojis from the set', ok: !post?.strict || em.every(e => SYSTEM.emoji.set.some(x => x.e === e)), tip: true },
    { id: 'tags', label: 'No hashtags', ok: !/(^|\s)#[\p{L}\d_]+/u.test(t), tip: loose },
    { id: 'short', label: 'Fragments, not sentences', ok: lines.every(l => words(l).length <= 12), detail: 'no line over 12 words', tip: loose },
  ];
  if (post?.caption?.mode === 'list') {
    checks.push({ id: 'signoff', label: 'Ends with a sign-off', ok: !!post.caption.signoff, tip: true });
  }
  return checks;
}

export function tidy(text, post) {
  let t = String(text || '').toLocaleLowerCase().replace(/(^|\s)#[\p{L}\d_]+/gu, '').replace(/[ \t]+\n/g, '\n');
  let seen = 0;
  const max = emojiMax(post);
  t = [...seg.segment(t)].map(x => (EMOJI.test(x.segment) ? (++seen <= max ? x.segment : '') : x.segment)).join('');
  return t.replace(/\n{3,}/g, '\n\n').trim();
}

// emoji that fits this post: theme first, then colour
export function suggestEmoji(post, items) {
  const theme = SYSTEM.themes[post.theme] || SYSTEM.themes.everyday;
  const out = [...theme.emoji];
  const blue = items.length ? items.reduce((a, it) => a + (it?.analysis?.blue || 0), 0) / items.length : 0;
  if (blue > 0.18) out.unshift('🩵');
  return [...new Set(out)];
}
