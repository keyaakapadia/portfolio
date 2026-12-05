// The Diary preset, written up like a case study, with live specimens
// drawn by the same code that renders your slides.
import { S, esc } from './app.js';
import { px } from './px.js';
import { SYSTEM } from './system.js';
import { GRADES, GRADE_KEYS, applyGrade } from './grade.js';
import { drawList, drawTitle, drawHook, fontsReady } from './type.js';
import { loadImage } from './analyze.js';
import { strengthOf } from './curate.js';

const W = 540, H = 675;

// a stand-in photo when the library is empty: warm room, fairy lights, a person
function scene() {
  const c = new OffscreenCanvas(W, H), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#5b4a3c'); g.addColorStop(0.55, '#8a6a4f'); g.addColorStop(1, '#3b2a20');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 40; i++) {
    const bx = (i * 97) % W, by = 40 + ((i * 53) % 200), r = 8 + (i % 5) * 5;
    const b = x.createRadialGradient(bx, by, 0, bx, by, r);
    b.addColorStop(0, 'rgba(255,214,150,.9)'); b.addColorStop(1, 'rgba(255,214,150,0)');
    x.fillStyle = b; x.beginPath(); x.arc(bx, by, r, 0, 7); x.fill();
  }
  x.fillStyle = '#c99a7a'; x.beginPath(); x.ellipse(W * 0.5, H * 0.42, 62, 78, 0, 0, 7); x.fill();
  x.fillStyle = '#2c1d16'; x.beginPath(); x.ellipse(W * 0.5, H * 0.36, 74, 70, 0, Math.PI, 0); x.fill();
  x.fillStyle = '#7b2d2a'; x.beginPath(); x.moveTo(W * 0.22, H); x.quadraticCurveTo(W * 0.24, H * 0.6, W * 0.5, H * 0.58); x.quadraticCurveTo(W * 0.76, H * 0.6, W * 0.78, H); x.fill();
  x.fillStyle = '#e8d9c2'; x.fillRect(W * 0.08, H * 0.82, W * 0.2, 6);
  return c;
}

async function base() {
  const photos = S.items.filter(i => i.type !== 'video' && i.analysis);
  const pick = photos.filter(i => (i.analysis.person || 0) > 0.3).sort((a, b) => strengthOf(b) - strengthOf(a))[0] || photos.sort((a, b) => strengthOf(b) - strengthOf(a))[0];
  if (!pick) return { src: scene(), mine: false };
  try { return { src: await loadImage(`/media/${pick.id}/full`), mine: true }; } catch { return { src: scene(), mine: false }; }
}

function draw(canvas, src, grade, words) {
  canvas.width = W; canvas.height = H;
  const x = canvas.getContext('2d', { willReadFrequently: true });
  const iw = src.naturalWidth || src.width, ih = src.naturalHeight || src.height;
  const s = Math.max(W / iw, H / ih);
  x.drawImage(src, (W - iw * s) / 2, (H - ih * s) / 2.2, iw * s, ih * s);
  if (grade) { const d = x.getImageData(0, 0, W, H); applyGrade(d, grade, 1, { seed: 3 }); x.putImageData(d, 0, 0); }
  const post = { type: { font: 'raleway', color: 'cream', size: 1, titleFont: 'instrument', hookFont: 'montserrat-bold' } };
  if (words?.list) drawList(x, W, H, words.list, { post, slide: { anchor: words.anchor || 'bl', pos: null } });
  if (words?.title) drawTitle(x, W, H, words.title, { post, slide: { pos: null } });
  if (words?.hook) drawHook(x, W, H, words.hook, { post });
}

export function renderSystem(view) {
  const t = SYSTEM;
  view.innerHTML = `
  <div class="proj">
    <header class="case-head">
      <h1 class="case-line">Diary is one system for carousels: warm flash, one thin lowercase font, a day told in order, and a caption that barely tries.</h1>
      <p class="case-name">${px('spark')}Preset · ${esc(t.name)}</p>
      <div class="case-tags">${[['type', 'Type'], ['drop', 'Grade'], ['grid', 'Sequencing'], ['caption', 'Captions'], ['reel', 'Reels']].map(([i, l]) => `<span class="pill">${px(i)}${l}</span>`).join('')}</div>
      <p class="case-meta">From a slide-by-slide read of 106 posts. The point is the consistency, not the typeface.</p>
    </header>

    <div class="desk">
      <figure class="sheet"><div class="paper"><canvas data-spec="list"></canvas></div><figcaption><b>01</b>List text. ${t.fonts.list[0].label}, pale cream or pink, 2–4 words a line, wherever the photo has room.</figcaption></figure>
      <figure class="sheet"><div class="paper"><canvas data-spec="title"></canvas></div><figcaption><b>02</b>Cover word. A tall condensed serif, cream, centre-right. One word only.</figcaption></figure>
      <figure class="sheet"><div class="paper"><canvas data-spec="hook"></canvas></div><figcaption><b>03</b>Reel hook. White, bold, lowercase, soft shadow, opening seconds only.</figcaption></figure>
    </div>

    <section class="brief">
      <div class="brief-row"><h2>${px('type')}Type</h2><div class="brief-body">
        <p>One font per carousel, never a different one per slide. Small and thin, all lowercase, pale cream or pale pink, no outline and no drop shadow. Short lines, two to four words. The words move to wherever the photo is quiet.</p>
        <p>Closest matches, since the real faces were never confirmed: ${t.fonts.list.map(f => f.label).join(', ')} for list text; ${t.fonts.title.map(f => f.label).join(', ')} for a cover word; ${t.fonts.hook.map(f => f.label).join(' or ')} for reel hooks. All bundled, nothing loads from the internet.</p></div></div>
      <div class="brief-row"><h2>${px('grid')}Edit</h2><div class="brief-body">
        <p>The edit lives in the grade and the order, not in effects. Still photos only: no stickers, doodles, frames or borders.</p>
        <ul><li>Two kinds, alternated: list carousels with words on every slide, and themed dumps with words on the cover at most.</li><li>${t.slides.min}–${t.slides.max} slides. The strongest, most recognisable shot is the cover.</li><li>Loose chronological order, morning to night.</li><li>Person → place → detail → food → person, so it reads like a day, not a shoot.</li><li>One filler landscape with nobody in it; a wide one gets letterboxed in black.</li></ul></div></div>
      <div class="brief-row"><h2>${px('drop')}Grade</h2><div class="brief-body">
        <p>Warm flash is the base: a bright, warm subject that falls off at the edges, faded blacks, a little grain. Festivals and autumn go candlelit. Trips push into a saturated, sun-bleached teal and pink.</p>
        <p>Same grade on every slide of a carousel. People should ask what the filter is.</p></div></div>
    </section>

    <div class="desk">${GRADE_KEYS.map((k, i) => `<figure class="sheet"><div class="paper"><canvas data-grade="${k}"></canvas></div><figcaption><b>${String(i + 1).padStart(2, '0')}</b>${GRADES[k].label}. ${GRADES[k].note}</figcaption></figure>`).join('')}</div>
    <p class="muted small" id="specnote" style="text-align:center;margin-top:-8px"></p>

    <section class="brief">
      <div class="brief-row"><h2>${px('caption')}Caption</h2><div class="brief-body">
        <p>Almost always lowercase and short: the first line is about five words. Two modes only. A one-liner that’s a joke or a mood, or a slide-by-slide list: one fragment per slide, places as @-tags, outfit credits on their own lines (<code>jacket @brand</code>), a little slang (fr, ur, rlly), then a sign-off like <code>fin🍯</code>.</p>
        <p>Zero to two emojis, from a small set used by theme: ${t.emoji.set.map(e => `${e.e} ${esc(e.when)}`).join(', ')}. No hashtags.</p></div></div>
      <div class="brief-row"><h2>${px('reel')}Reels</h2><div class="brief-body">
        <p>The carousel is the default; the reel is the exception, and it lands hardest on trips. Two opposite modes.</p>
        <ul><li><b>${t.reel.slow.label}</b>, for ${t.reel.slow.when}: ${t.reel.slow.notes.join('; ')}.</li><li><b>${t.reel.fast.label}</b>, for ${t.reel.fast.when}: ${t.reel.fast.notes.join('; ')}.</li></ul></div></div>
      <div class="brief-row"><h2>${px('play')}Audio</h2><div class="brief-body"><ul>${t.reel.audio.map(a => `<li>${esc(a)}</li>`).join('')}</ul></div></div>
      <div class="brief-row"><h2>${px('heart')}Content</h2><div class="brief-body">
        <p>A day or a trip becomes one dump. Trips are a series. Brand work goes into the same dump format, never a separate ad look. Thrift and affordable, with the occasional splurge, never head to toe.</p>
        <p>The list carousels are deliberately anti-perfect: reassurance that pushes back on polished feeds. They outperform the pretty dumps, by about two to one.</p></div></div>
    </section>

    <div class="chapter"><h2>${px('check')}The system as a checklist</h2><p>What Preset checks on every post. The first four are enforced, so they can’t go wrong.</p></div>
    <ol class="big-list">
      <li>One thin lowercase sans per carousel, pale cream or pink.</li>
      <li>Two to four words per line, placed where the photo has room.</li>
      <li>Warm flash grade, the same across the whole carousel.</li>
      <li>No outlines, shadows, stickers or frames on carousels.</li>
      <li>Trips go saturated teal-pink.</li>
      <li>Still photos only, ${t.slides.min} to ${t.slides.max} of them.</li>
      <li>Cover is the strongest shot.</li>
      <li>Chronological: morning, day, evening.</li>
      <li>Person, place, detail, food, person.</li>
      <li>One filler landscape, nobody in it.</li>
      <li>Caption: one line or slide by slide, lowercase, 0–2 emojis, no hashtags.</li>
      <li>Alternate list carousels and themed dumps.</li>
      <li>Reel audio matches the mood. No signature sound.</li>
      <li>Slow vlog for a solo day; fast montage only for a trip with friends.</li>
    </ol>
  </div>`;

  let dead = false;
  (async () => {
    await fontsReady({ type: { font: 'raleway', titleFont: 'instrument', hookFont: 'montserrat-bold' } });
    const { src, mine } = await base();
    if (dead) return;
    view.querySelector('#specnote').textContent = mine ? 'Shown on your strongest photo.' : 'Shown on a stand-in. Bring photos into your library to see your own.';
    const specs = {
      list: { list: 'it’s okay if you are spending the day alone', anchor: 'bl' },
      title: { title: 'miami' },
      hook: { hook: 'pov: you finally went' },
    };
    for (const c of view.querySelectorAll('[data-spec]')) {
      const k = c.dataset.spec;
      draw(c, src, k === 'hook' ? 'sunBleached' : 'warmFlash', specs[k]);
      await new Promise(r => setTimeout(r));
      if (dead) return;
    }
    for (const c of view.querySelectorAll('[data-grade]')) {
      draw(c, src, c.dataset.grade, null);
      await new Promise(r => setTimeout(r));
      if (dead) return;
    }
  })();
  return () => { dead = true; };
}
