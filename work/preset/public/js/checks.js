// The system as a checklist, run live against a post.
// Strict: Diary's rules are rules. Loose (the default): they're suggestions,
// shown as tips, and only the things that would actually go wrong count.
import { SYSTEM } from './system.js';
import { roleOf, strengthOf, disorder, repeats, timeOfDay, CURATIONS } from './curate.js';
import { buildCaption, lintCaption } from './caption.js';

export function systemChecks(post, byId, posts = []) {
  const slides = post.slides || [];
  const items = slides.map(s => byId[s.photo]).filter(Boolean);
  const n = slides.length;
  const out = [];
  const add = (c) => out.push(c);

  if (post.kind === 'reel') {
    add({ id: 'shots', label: 'Enough shots to cut', ok: n >= (post.reel?.mode === 'fast' ? 8 : 3), detail: `${n} shots` });
    add({ id: 'hook', label: 'Hook text on the opening shot only', ok: !!post.reel?.hook, detail: post.reel?.hook ? 'set' : 'add a hook' });
    add({ id: 'mode', label: post.reel?.mode === 'fast' ? 'Fast montage, for a trip with friends' : 'Slow vlog, for a solo day', ok: true, locked: true });
    add({ id: 'audio', label: 'Audio is mood-matched, no signature sound', ok: true, locked: true, detail: 'pick one song for this one' });
    return out;
  }

  const loose = !post.strict;
  const day = !post.curation || post.curation === 'day';
  add({ id: 'some', label: 'Has slides', ok: n > 0, detail: `${n} now`, fix: n ? undefined : 'count' });
  add({ id: 'ig', label: 'Fits on Instagram (20 slides at most)', ok: n <= 20, detail: `${n} now`, fix: n > 20 ? 'trim' : undefined });
  add({ id: 'count', label: `${SYSTEM.slides.min}–${SYSTEM.slides.max} slides`, ok: n >= SYSTEM.slides.min && n <= SYSTEM.slides.max, detail: `${n} now`, fix: n < SYSTEM.slides.min ? 'count' : n > SYSTEM.slides.max ? 'trim' : undefined, tip: loose });
  if (post.strict) {
    add({ id: 'font', label: 'One font across the carousel', ok: true, locked: true });
    add({ id: 'case', label: 'Lowercase, 2–4 words a line, no outline or shadow', ok: (post.type?.case || 'lower') === 'lower' && (post.type?.wrap || 'short') === 'short' && (post.type?.style || 'plain') === 'plain', detail: 'set on the left' });
  }
  add({ id: 'grade', label: 'Same grade on every slide', ok: true, locked: true });
  add({ id: 'stills', label: 'Still photos only', ok: items.every(i => i.type !== 'video'), fix: 'stills', detail: 'no video slides', tip: loose });

  if (items.length) {
    const best = Math.max(...items.map(strengthOf));
    const cover = strengthOf(items[0]);
    add({ id: 'cover', label: 'Cover is the strongest shot', ok: cover >= best * 0.9, fix: 'cover', detail: cover >= best * 0.9 ? 'yes' : 'a stronger one is further in', tip: loose });
    if (day) {
      const dis = disorder(slides, byId);
      add({ id: 'chrono', label: 'Loose chronological, morning to night', ok: dis <= 0.2, fix: 'sequence', detail: `${Math.round((1 - dis) * 100)}% in order`, tip: loose });
      const rep = repeats(slides, byId);
      add({ id: 'rhythm', label: 'Person → place → detail → food → person', ok: rep <= Math.max(1, Math.floor(n / 6)), fix: 'sequence', detail: rep ? `${rep} back-to-back repeat${rep > 1 ? 's' : ''}` : 'alternating', tip: loose });
      const fillers = slides.filter(s => s.filler).length;
      add({ id: 'filler', label: 'One filler landscape, nobody in it', ok: fillers === 1, fix: 'filler', detail: `${fillers} marked`, tip: loose });
    } else {
      add({ id: 'curation', label: CURATIONS[post.curation].label, ok: true, detail: CURATIONS[post.curation].note.toLowerCase() });
    }
  }

  if (post.kind === 'list') {
    const missing = slides.filter((s, i) => i > 0 && !s.text?.trim()).length;
    add({ id: 'words', label: 'Words on every slide, one idea each', ok: missing === 0 && n > 0, detail: missing ? `${missing} slide${missing > 1 ? 's' : ''} without` : 'all there', fix: missing ? 'write' : undefined });
  } else if (post.strict) {
    const extra = slides.filter((s, i) => i > 0 && (s.text?.trim() || s.layers?.length)).length;
    add({ id: 'words', label: 'No words after the cover', ok: extra === 0, detail: extra ? `${extra} slide${extra > 1 ? 's' : ''} with words` : post.cover?.style === 'none' ? 'cover clean too' : 'cover line only' });
  }

  const text = buildCaption(post);
  const lint = lintCaption(text, post).filter(c => !c.tip);
  const bad = lint.filter(c => !c.ok);
  add({ id: 'caption', label: loose ? 'Has a caption' : 'Caption follows the rules', ok: loose ? !!text.trim() && bad.length === 0 : bad.length === 0, fix: 'caption', detail: !text.trim() ? 'empty' : bad.length ? bad.map(b => b.label.toLowerCase()).join(', ') : 'clean' });

  // she alternates list carousels and themed dumps
  const last = posts.filter(p => p.id !== post.id && p.kind !== 'reel' && p.exportedAt).sort((a, b) => b.exportedAt - a.exportedAt)[0];
  if (last) add({ id: 'alternate', label: 'Alternates with your last post', ok: last.kind !== post.kind, tip: true, detail: `last one was a ${last.kind === 'list' ? 'list' : 'dump'}` });

  const arc = items.slice(1).map(i => timeOfDay(i.createTime)).filter(Boolean);
  if (arc.length > 3 && day) {
    const order = { morning: 0, day: 1, evening: 2, night: 3 };
    let back = 0;
    for (let i = 1; i < arc.length; i++) if (order[arc[i]] < order[arc[i - 1]]) back++;
    add({ id: 'arc', label: 'Reads like a day, not a shoot', ok: back <= 1, tip: true, detail: [...new Set(arc)].join(' → ') });
  }
  return out;
}

export const score = checks => {
  const real = checks.filter(c => !c.tip);
  return { pass: real.filter(c => c.ok).length, total: real.length };
};

export const rhythmOf = (slides, byId) => slides.map(s => roleOf(byId[s.photo]));
