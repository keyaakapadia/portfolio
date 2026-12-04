// Distill: hover a work card and its picture breaks into pixels. The pixels
// closest in colour to the project's mark fly off and assemble it; the rest
// settle into a halftone of the picture on the project's own ground.
// Moving the pointer opens a lens back onto the picture underneath.
(() => {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const base = new URL('../favicons/', document.currentScript.src);

  // project folder -> favicon used as its mark (ground is read from the icon;
  // marks drawn on a transparent icon need one given here)
  const MARKS = {
    squint: { icon: 'squint', ground: '#141414' },
    chaos: { icon: 'chaos' }, wired: { icon: 'wired' }, riped: { icon: 'riped' },
    bloomberg: { icon: 'editorial' }, f1atlas: { icon: 'f1atlas' },
    // Loom's gutters are thinner than a pixel, so its 3x3 grid is laid out by hand
    loom: { icon: 'loom', ground: '#1c1c1c', grid: ['yoy', 'oyg', 'ygo'], colors: { y: '#f3dc78', o: '#ed623e', g: '#a5b67d' } },
    'return-loop': { icon: 'return-loop' }, smallstop: { icon: 'smallstop' },
    unfiltered: { icon: 'unfiltered' },
  };
  const COLS = 40, N = 20; // grid columns across the card, mark size in cells

  const markFor = card => {
    if (card.dataset.mark) return MARKS[card.dataset.mark];
    const seg = new URL(card.href, location.href).pathname.split('/');
    const i = seg.lastIndexOf('work');
    return i > -1 ? MARKS[(seg[i + 1] || '').toLowerCase()] : null;
  };

  // ---------- reading a favicon into a pixel mark ----------
  const marks = {};
  function loadMark(cfg) {
    if (cfg.grid) return marks[cfg.icon] ||= Promise.resolve(gridMark(cfg));
    return marks[cfg.icon] ||= fetch(base + cfg.icon + '.svg')
      .then(r => r.ok ? r.text() : Promise.reject())
      .then(svg => new Promise((res, rej) => {
        const S = 10, size = N * S;
        const img = new Image();
        img.onload = () => { try {
          const c = document.createElement('canvas');
          c.width = c.height = size;
          const x = c.getContext('2d', { willReadFrequently: true });
          x.drawImage(img, 0, 0, size, size);
          const d = x.getImageData(0, 0, size, size).data;
          const at = (x, y) => { const p = (y * size + x) * 4; return d[p + 3] > 140 ? [d[p], d[p + 1], d[p + 2]] : null; };
          const cells = [];
          for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) cells.push(at(i * S + S / 2, j * S + S / 2));
          // ground = the colour filling most of the border ring, if the icon has one
          const ring = cells.filter((c, k) => c && (k % N === 0 || k % N === N - 1 || k < N || k >= N * N - N));
          let ground = null;
          if (ring.length > (4 * N - 4) * 0.5) {
            const tally = {};
            ring.forEach(c => { const key = c.join(); tally[key] = (tally[key] || 0) + 1; });
            ground = Object.entries(tally).sort((a, b) => b[1] - a[1])[0][0].split(',').map(Number);
          }
          // a cell joins the mark when enough of it is covered, so details
          // smaller than a pixel (Chaos's dots) still show up
          const px = [];
          for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
            const tally = {}; let hit = 0, best = null, most = 0;
            for (let y = 1; y < S; y += 2) for (let x = 1; x < S; x += 2) {
              const c = at(i * S + x, j * S + y);
              if (!c || (ground && dist(c, ground) < 48)) continue;
              hit++;
              const key = c.join(), v = tally[key] = (tally[key] || 0) + 1;
              if (v > most) { most = v; best = c; }
            }
            if (hit >= 7) px.push({ i, j, c: best });
          }
          res({ ground: ground || hex(cfg.ground || '#141414'), px });
        } catch (err) { rej(err); } };
        img.onerror = rej;
        img.src = 'data:image/svg+xml,' + encodeURIComponent(
          /<svg[^>]*\bwidth=/.test(svg) ? svg : svg.replace('<svg', `<svg width="${size}" height="${size}"`));
      }));
  }

  function gridMark(cfg) {
    const t = 4, gap = 1, o = (N - (cfg.grid.length * (t + gap) - gap)) / 2 | 0, px = [];
    cfg.grid.forEach((row, r) => [...row].forEach((k, q) => {
      const c = hex(cfg.colors[k]);
      for (let y = 0; y < t; y++) for (let x = 0; x < t; x++) px.push({ i: o + q * (t + gap) + x, j: o + r * (t + gap) + y, c });
    }));
    return { ground: hex(cfg.ground), px };
  }

  // ---------- helpers ----------
  const hex = h => { h = h.replace('#', ''); if (h.length === 3) h = [...h].map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const lum = (r, g, b) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const mix = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
  const easeIO = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const rgb = (r, g, b) => `rgb(${r | 0},${g | 0},${b | 0})`;

  function sourceOf(thumb) {
    const v = thumb.querySelector('video');
    if (v && v.readyState >= 2 && v.videoWidth) return { el: v, w: v.videoWidth, h: v.videoHeight, live: !v.paused };
    if (v && v.poster) {
      v._poster ||= Object.assign(new Image(), { src: v.poster });
      const p = v._poster;
      return p.complete && p.naturalWidth ? { el: p, w: p.naturalWidth, h: p.naturalHeight } : null;
    }
    const im = thumb.querySelector('img.on') || thumb.querySelector('img');
    return im && im.complete && im.naturalWidth ? { el: im, w: im.naturalWidth, h: im.naturalHeight } : null;
  }

  // ---------- one card ----------
  class Distill {
    constructor(card, cfg) {
      this.card = card; this.cfg = cfg;
      this.thumb = card.querySelector('.thumb');
      this.thumb.classList.add('distill');
      this.cv = document.createElement('canvas');
      this.cv.setAttribute('aria-hidden', 'true');
      this.thumb.appendChild(this.cv);
      this.ctx = this.cv.getContext('2d');
      this.small = document.createElement('canvas');
      this.sctx = this.small.getContext('2d', { willReadFrequently: true });
      this.alpha = 0; this.on = false; this.n = 0;
      this.mouse = { x: -99, y: -99, tx: -99, ty: -99 };
      loadMark(cfg).then(m => { this.mark = m; if (this.on) this.enter(this.lastOrigin); }).catch(() => {});
    }

    layout() {
      const r = this.thumb.getBoundingClientRect();
      const dpr = Math.min(devicePixelRatio || 1, 2);
      this.W = r.width; this.H = r.height; this.dpr = dpr;
      this.cv.width = Math.round(r.width * dpr); this.cv.height = Math.round(r.height * dpr);
      this.cols = COLS; this.rows = Math.max(N + 2, Math.round(COLS * r.height / r.width));
      this.cell = this.cv.width / this.cols; this.cellY = this.cv.height / this.rows;
      const n = this.cols * this.rows;
      if (n !== this.n) {
        this.n = n;
        this.pr = new Uint8ClampedArray(n); this.pg = new Uint8ClampedArray(n); this.pb = new Uint8ClampedArray(n);
        this.q = new Float32Array(n); this.go = new Float32Array(n);
        this.target = new Int16Array(n); this.bend = new Float32Array(n);
      }
      this.small.width = this.cols; this.small.height = this.rows;
    }

    sample() {
      const g = this.mark ? this.mark.ground : [20, 20, 20];
      const s = sourceOf(this.thumb);
      this.live = s && s.live;
      let d = null;
      if (s) {
        const a = this.cols / this.rows, m = s.w / s.h;
        let sw = s.w, sh = s.h, sx = 0, sy = 0;
        if (m > a) { sw = s.h * a; sx = (s.w - sw) / 2; } else { sh = s.w / a; sy = (s.h - sh) / 2; }
        try {
          this.sctx.drawImage(s.el, sx, sy, sw, sh, 0, 0, this.cols, this.rows);
          d = this.sctx.getImageData(0, 0, this.cols, this.rows).data;
        } catch { d = null; }
      }
      for (let k = 0; k < this.n; k++) {
        this.pr[k] = d ? d[k * 4] : g[0]; this.pg[k] = d ? d[k * 4 + 1] : g[1]; this.pb[k] = d ? d[k * 4 + 2] : g[2];
      }
    }

    // each mark pixel takes the nearest-in-colour picture pixel, with a pull toward short trips
    assign() {
      this.target.fill(-1);
      if (!this.mark) return;
      const { cols, rows, n } = this;
      this.ox = ((cols - N) / 2) | 0; this.oy = ((rows - N) / 2) | 0;
      const taken = new Uint8Array(n);
      const order = this.mark.px.map((p, i) => i).sort(() => Math.random() - .5);
      for (const i of order) {
        const p = this.mark.px[i], tx = p.i + this.ox, ty = p.j + this.oy;
        let best = -1, bc = Infinity;
        for (let k = 0; k < n; k++) {
          if (taken[k]) continue;
          const r = this.pr[k] - p.c[0], g = this.pg[k] - p.c[1], b = this.pb[k] - p.c[2];
          const x = k % cols - tx, y = ((k / cols) | 0) - ty;
          const cost = Math.sqrt(r * r + g * g + b * b) + Math.sqrt(x * x + y * y) * 3.2;
          if (cost < bc) { bc = cost; best = k; }
        }
        taken[best] = 1; this.target[best] = i;
        this.bend[best] = (Math.random() - .5) * .5;
      }
    }

    // schedule every pixel's start, rippling out from where the pointer crossed in
    wave(origin, spread) {
      const { cols, n } = this, now = performance.now();
      const ox = origin ? origin.x * cols : cols / 2, oy = origin ? origin.y * this.rows : this.rows / 2;
      const far = Math.hypot(cols, this.rows);
      for (let k = 0; k < n; k++) {
        const d = Math.hypot(k % cols - ox, ((k / cols) | 0) - oy) / far;
        this.go[k] = now + d * spread + (this.target[k] > -1 ? 60 : 0);
      }
    }

    enter(origin) {
      this.lastOrigin = origin;
      const fresh = !this.on || this.alpha === 0;
      this.on = true;
      if (!this.mark) return;
      if (fresh && (!this.n || this.q.every(v => v === 0))) { this.layout(); this.sample(); this.assign(); }
      this.wave(origin, 420);
      if (still.matches) { this.q.fill(1); this.alpha = 1; }
      start(this);
    }

    leave(origin) {
      this.on = false;
      if (!this.n) return;
      this.wave(origin, 220);
      if (still.matches) { this.q.fill(0); }
      start(this);
    }

    reset() { this.on = false; this.alpha = 0; if (this.n) this.q.fill(0); this.draw(); }

    point(e) {
      const r = this.thumb.getBoundingClientRect();
      return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) };
    }

    // returns true while there is still something to animate
    step(now, dt) {
      if (!this.n) return false;
      let busy = false;
      const dir = this.on ? 1 : -1;
      const durDot = this.on ? 520 : 320, durMark = this.on ? 760 : 380;
      for (let k = 0; k < this.n; k++) {
        const q = this.q[k];
        if ((dir > 0 && q >= 1) || (dir < 0 && q <= 0)) continue;
        busy = true;
        if (now < this.go[k]) continue;
        this.q[k] = clamp(q + dir * dt / (this.target[k] > -1 ? durMark : durDot));
      }
      const anyOut = !this.on && busy;
      const aim = this.on || anyOut ? 1 : 0;
      if (this.alpha !== aim) { this.alpha = clamp(this.alpha + (aim ? 1 : -1) * dt / (aim ? 110 : 180)); busy = true; }
      const m = this.mouse;
      if (Math.abs(m.tx - m.x) + Math.abs(m.ty - m.y) > .002) {
        m.x = mix(m.x, m.tx, still.matches ? 1 : .22); m.y = mix(m.y, m.ty, still.matches ? 1 : .22); busy = true;
      }
      if (this.on && this.live && this.alpha > 0) {
        if ((this.tick = (this.tick || 0) + 1) % 2 === 0) this.sample();
        busy = true;
      }
      this.draw();
      return busy;
    }

    draw() {
      const { ctx, cv } = this;
      ctx.clearRect(0, 0, cv.width, cv.height);
      this.cv.style.opacity = this.alpha;
      if (!this.alpha || !this.mark) return;
      const { cols, cell, cellY, pr, pg, pb, q, target } = this;
      const g = this.mark.ground, light = lum(...g) > .5;
      const ink = light ? 0 : 255;
      const dr = mix(g[0], ink, .2), dg = mix(g[1], ink, .2), db = mix(g[2], ink, .2);
      ctx.fillStyle = rgb(...g);
      ctx.fillRect(0, 0, cv.width, cv.height);
      const mx = this.mouse.x * cols, my = this.mouse.y * this.rows;
      const R = this.on ? 5.5 : 0;

      // picture pixels -> halftone
      for (let k = 0; k < this.n; k++) {
        if (target[k] > -1) continue;
        const e = easeOut(q[k]), i = k % cols, j = (k / cols) | 0;
        const L = lum(pr[k], pg[k], pb[k]);
        const tone = light ? 1 - L : L;
        let s = mix(1, .14 + .62 * tone, e);
        let r = mix(pr[k], dr, e), gg = mix(pg[k], dg, e), b = mix(pb[k], db, e);
        if (R && e > 0) {
          const lens = clamp(1 - Math.hypot(i + .5 - mx, j + .5 - my) / R);
          const f = lens * lens * (3 - 2 * lens) * e;
          if (f > 0) { s = mix(s, 1, f); r = mix(r, pr[k], f); gg = mix(gg, pg[k], f); b = mix(b, pb[k], f); }
        }
        const w = cell * s, h = cellY * s;
        ctx.fillStyle = rgb(r, gg, b);
        ctx.fillRect(Math.round(i * cell + (cell - w) / 2), Math.round(j * cellY + (cellY - h) / 2), Math.round(w) || 1, Math.round(h) || 1);
      }

      // picture pixels -> the mark
      for (let k = 0; k < this.n; k++) {
        const t = target[k];
        if (t < 0) continue;
        const p = this.mark.px[t], e = easeIO(q[k]);
        const i0 = k % cols, j0 = (k / cols) | 0, i1 = p.i + this.ox, j1 = p.j + this.oy;
        const dx = i1 - i0, dy = j1 - j0, arc = Math.sin(Math.PI * e) * this.bend[k];
        let x = i0 + dx * e - dy * arc, y = j0 + dy * e + dx * arc;
        if (R && e > .98) {
          const ddx = x + .5 - mx, ddy = y + .5 - my, d = Math.hypot(ddx, ddy);
          if (d < R && d > 0) { const push = Math.pow(1 - d / R, 2) * 1.4; x += ddx / d * push; y += ddy / d * push; }
        }
        const s = (1 - .35 * Math.sin(Math.PI * e)) * mix(1, .9, e);
        const w = cell * s, h = cellY * s;
        ctx.fillStyle = rgb(mix(pr[k], p.c[0], e), mix(pg[k], p.c[1], e), mix(pb[k], p.c[2], e));
        ctx.fillRect(Math.round(x * cell + (cell - w) / 2), Math.round(y * cellY + (cellY - h) / 2), Math.round(w), Math.round(h));
      }
    }
  }

  // ---------- one frame loop for every card in motion ----------
  const active = new Set();
  let raf = 0, last = 0;
  function start(d) { active.add(d); if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } }
  function loop(now) {
    const dt = Math.min(now - last, 50); last = now;
    active.forEach(d => { if (!d.step(now, dt)) active.delete(d); });
    raf = active.size ? requestAnimationFrame(loop) : 0;
  }

  const cards = [];
  document.querySelectorAll('a.work').forEach(card => {
    const cfg = markFor(card);
    if (!cfg || !card.querySelector('.thumb')) return;
    let d = null;
    const get = () => (d ||= new Distill(card, cfg));
    cards.push(() => d && d.reset());
    card.addEventListener('pointerenter', e => { const x = get(); const o = x.point(e); x.mouse.tx = x.mouse.x = o.x; x.mouse.ty = x.mouse.y = o.y; x.enter(o); });
    card.addEventListener('pointerleave', e => d && d.leave(d.point(e)));
    card.addEventListener('pointermove', e => {
      if (!d) return;
      const r = d.thumb.getBoundingClientRect();
      d.mouse.tx = (e.clientX - r.left) / r.width; d.mouse.ty = (e.clientY - r.top) / r.height;
      start(d);
    });
    card.addEventListener('focus', () => { if (card.matches(':focus-visible')) get().enter(null); });
    card.addEventListener('blur', () => d && d.leave(null));
  });
  // coming back to the page (back button) shows the pictures again
  addEventListener('pageshow', e => { if (e.persisted) cards.forEach(f => f()); });
})();
