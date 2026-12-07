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
    chaos: { icon: 'chaos' }, wired: { icon: 'wired' },
    // RIPED keeps turning from fruit to fruit while you hover, starting with the
    // fruit whose photo is showing; `from` names each fruit's photo
    riped: { icon: 'riped', cycle: ['riped', 'riped-mango', 'riped-lemon', 'riped-orange', 'riped-strawberry'],
      from: ['cherry', 'mango', 'lemon', 'orange', 'strawberry'] },
    bloomberg: { icon: 'editorial' }, f1atlas: { icon: 'f1atlas' },
    // Loom's gutters are thinner than a pixel, so its 3x3 grid is laid out by hand
    loom: { icon: 'loom', ground: '#1c1c1c', grid: ['yoy', 'oyg', 'ygo'], colors: { y: '#f3dc78', o: '#ed623e', g: '#a5b67d' } },
    'return-loop': { icon: 'return-loop' }, smallstop: { icon: 'smallstop' },
    unfiltered: { icon: 'unfiltered' }, buzzkill: { icon: 'buzzkill' },
  };
  const COLS = 40, N = 20; // grid columns across the card, mark size in cells

  const markFor = card => {
    if (card.dataset.mark) return MARKS[card.dataset.mark];
    const seg = new URL(card.href, location.href).pathname.split('/');
    const i = seg.lastIndexOf('work');
    return i > -1 ? MARKS[(seg[i + 1] || '').toLowerCase()] : null;
  };

  // ---------- marks ----------
  // Baked from assets/favicons/<icon>.svg with the same reading loadMark does, so
  // nothing has to be fetched (fetch and pixel reads are blocked on file://).
  // icon: [ground, palette, 20x20 cells: '.' empty, else a palette index].
  // After changing an icon, re-bake it or delete its line to read the SVG live.
  const BAKED = {
    'squint': ['', 'ff5a36', '..........0................0000000..........00000.0.0000.......0.0.000000..0......0000000000000.00....000000.0.0.000.0....0.00000.000.00000..0.00.00.....0.0000..000000......0000.0..0.000.......0.000000000000.......000.0..0.000.......0.00.0..0000.0.....0000000..0..00.0.0.00000.0....00000.0000000000.....0.00000000000.0.....0000000000.000........0.0.0.0.000..........0000000................0..........'],
    'chaos': ['07070b', 'ff4fa3 ffd1a6', '...................................................................................................................0.........1....00...0...............0..............00..................0..11..0..................000........00....0...0..1.......0...00...................0.....................11.00...........00.....00....................................................................................'],
    'wired': ['ffd94a', 'd4167a 111111', '....................................................................00000..........1....00001..........1....00001..........1....00011..........11...00011..........11..100010..........11..110010...........1.1110010...........1.1110100...........111.11100...........111.01100............11.01100............1..01000...............00000...................................................................'],
    'riped': ['f6d9c8', '4a7a2a 6aa33a c1121f e5383b dd7c84', '.................................................00..11..............0011111.............00.111..............00..................00...................0...................0...............22..00333.........222222333333.......22222223333333......22442223333333......22222223333333......22222223333333......2222222233333........222222.3333..........2222...................................................'],
    'riped-mango': ['f6d9c8', '4a7a2a 6aa33a f6a01a facb81 ef5d2a', '................................................01111..............011111.............00..................00..22...............0222222.............22222222...........222222222..........22332222222.........22322244422.........2222244444.........22222444444.........22222444444.........22222444444..........222244444...........22222444.............222224................................................'],
    'riped-lemon': ['f6d9c8', '6aa33a f7d21e fbe683', '..............................................................................................000................0000............1111000...........1111111111.........111111111111.......111111111111.......111221111111........111111111111.......1111111111111.......111111111111.......111111111111.........1111111111.............11111.....................................................................'],
    'riped-orange': ['f6d9c8', '6aa33a 4a7a2a f28c18 f8c080 ea7609', '........................................................................000..............110000..............11000.............221222.............22222222...........2222222222.........222334444422........222344444442........222444444442........222444444444........222444444444........222444444444.........2224444444...........22244444..............22444...............................................'],
    'riped-strawberry': ['f6d9c8', '5aa33a d7263d f9e27d', '.............................................................................................................00..............0110000110.........110000000011........111000000111........111111111111........111211112111........111211112111.........1111221111..........1111111111...........12211211.............111111...............1111.................11.................................................'],
    'editorial': ['ffffff', 'd62828 1d4ed8 111111', '....................................................................................0000....1111.......000000..11111.......000000..111111......000000..111111.......00000..11111.........000....111.............2222...............222222..............222222..............222222..............222222...............2222..........0000000000000000.....00000000000000...........................................'],
    'f1atlas': ['15151e', 'ffffff e10600', '...............................................000111............000001111..........0000....1111.......000........11.......00..........11.....000....11....111....00....1111....11....00...111111...11....00...111111...11....00....1111....11....000....11....11......00..........11.......00........11........0000....111...........00001111.............00011................................................'],
    'return-loop': ['203bdd', 'e5fa78', '........................................................................................0000..............0000000.0..........0000..0.000.........00......000........000.....00000.......00.......000........000......000........000......000.........00.....000..........0000000000...........00000000..............0000........................................................................................'],
    'smallstop': ['faf6e9', 'a5b67d 24251f', '...................................................................000000............000000000..........00000000000.........000000000000.......00000000000000......00001000010000......00001000010000......00000000000000......00000000000000......00001000110000.......000011100000.........0000000000...........00000000.............000000...................................................................'],
    'buzzkill': ['111111', 'd4c8de f5f5f0', '............................................0.0.0.0.0............0.0.0.0.0.0........0.0.0.0.0.0..........0.0.....0.0........0.0.....0.0..........0.0.....0.0........0.0..111110..........0.0.1111110........0.0.011.011..........0.0.110.110........0.0..111110..........0.0.11..110........0.0..11.011..........0.0.1111110........0.0.0.0.0.0..........0.0.0.0.0.0............................................'],
    'unfiltered': ['2a2a2c', 'e0396a', '................................................................................................0..........00.......0........000................0000................0000................0000...............00000................00000...............0000000000..........000000000000.........00000000.00...........0000.........................................................................................'],
  };
  const unbake = ([g, pal, grid], cfg) => {
    const p = pal.split(' ').map(hex), px = [];
    [...grid].forEach((ch, k) => { if (ch !== '.') px.push({ i: k % N, j: (k / N) | 0, c: p[parseInt(ch, 36)] }); });
    return { ground: g ? hex(g) : hex(cfg.ground || '#141414'), px };
  };

  // ---------- reading a favicon into a pixel mark ----------
  const marks = {};
  function loadMark(cfg) {
    if (cfg.grid) return marks[cfg.icon] ||= Promise.resolve(gridMark(cfg));
    if (BAKED[cfg.icon]) return marks[cfg.icon] ||= Promise.resolve(unbake(BAKED[cfg.icon], cfg));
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
      this.alpha = 0; this.on = false; this.n = 0; this.hold = 0;
      this.mouse = { x: -99, y: -99, tx: -99, ty: -99 };
      const ready = cfg.cycle
        ? Promise.all(cfg.cycle.map(icon => loadMark({ icon }))).then(ms => { this.cycle = ms; return ms[0]; })
        : loadMark(cfg);
      ready.then(m => { this.mark = m; if (this.on) this.enter(this.lastOrigin); }).catch(() => {});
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
        // where each carried pixel is headed in the mark, and where it came from
        // when the mark changes (RIPED's fruits): position, colour, progress
        this.toI = new Float32Array(n); this.toJ = new Float32Array(n); this.toC = new Uint8ClampedArray(n * 3);
        this.frI = new Float32Array(n); this.frJ = new Float32Array(n); this.frC = new Uint8ClampedArray(n * 3);
        this.mp = new Float32Array(n); this.mgo = new Float32Array(n); this.mbend = new Float32Array(n);
      }
      this.small.width = this.cols; this.small.height = this.rows;
      this.ox = ((this.cols - N) / 2) | 0; this.oy = ((this.rows - N) / 2) | 0;
    }

    // Reads the picture into one colour per cell. Where the browser won't let us read
    // it (pages opened from file://), `blind` keeps the scaled-down picture to paint
    // from instead, so the effect still shows the picture.
    sample() {
      const g = this.mark ? this.mark.ground : [20, 20, 20];
      const s = sourceOf(this.thumb);
      this.live = s && s.live;
      let d = null;
      if (s) {
        const a = this.cols / this.rows, m = s.w / s.h;
        let sw = s.w, sh = s.h, sx = 0, sy = 0;
        if (m > a) { sw = s.h * a; sx = (s.w - sw) / 2; } else { sh = s.w / a; sy = (s.h - sh) / 2; }
        try { this.sctx.drawImage(s.el, sx, sy, sw, sh, 0, 0, this.cols, this.rows); } catch { }
        try { d = this.sctx.getImageData(0, 0, this.cols, this.rows).data; this.blind = false; }
        catch { d = null; this.blind = true; }
      }
      for (let k = 0; k < this.n; k++) {
        this.pr[k] = d ? d[k * 4] : g[0]; this.pg[k] = d ? d[k * 4 + 1] : g[1]; this.pb[k] = d ? d[k * 4 + 2] : g[2];
      }
    }

    aim(k, x, y, c) { this.toI[k] = x; this.toJ[k] = y; this.toC[k * 3] = c[0]; this.toC[k * 3 + 1] = c[1]; this.toC[k * 3 + 2] = c[2]; }
    rest(k) { this.frI[k] = this.toI[k]; this.frJ[k] = this.toJ[k]; for (let i = 0; i < 3; i++) this.frC[k * 3 + i] = this.toC[k * 3 + i]; this.mp[k] = 1; }

    // the nearest free picture cell to (tx, ty), weighed by colour when we can read it
    nearest(taken, tx, ty, c) {
      const { cols, n } = this;
      let best = -1, bc = Infinity;
      for (let k = 0; k < n; k++) {
        if (taken[k]) continue;
        const x = k % cols - tx, y = ((k / cols) | 0) - ty;
        let cost = Math.sqrt(x * x + y * y) * 3.2;
        if (this.blind || !c) cost += Math.random() * 24;
        else { const r = this.pr[k] - c[0], g = this.pg[k] - c[1], b = this.pb[k] - c[2]; cost += Math.sqrt(r * r + g * g + b * b); }
        if (cost < bc) { bc = cost; best = k; }
      }
      return best;
    }

    // each mark pixel takes the nearest-in-colour picture pixel, with a pull toward short trips
    assign() {
      this.target.fill(-1);
      if (!this.mark) return;
      const taken = new Uint8Array(this.n);
      const order = this.mark.px.map((p, i) => i).sort(() => Math.random() - .5);
      for (const i of order) {
        const p = this.mark.px[i], tx = p.i + this.ox, ty = p.j + this.oy;
        const k = this.nearest(taken, tx, ty, p.c);
        if (k < 0) break;
        taken[k] = 1; this.target[k] = i;
        this.bend[k] = (Math.random() - .5) * .5;
        this.aim(k, tx, ty, p.c); this.rest(k);
      }
    }

    // Re-form the assembled pixels into another mark. Each new pixel takes the
    // nearest carried pixel; spare carried pixels fold into a neighbour, and if the
    // new mark needs more, extra pixels split off the closest carried ones.
    morph(mark, now) {
      const { n, cols } = this, carriers = [];
      for (let k = 0; k < n; k++) if (this.target[k] > -1) carriers.push(k);
      const px = mark.px.map(p => ({ x: p.i + this.ox, y: p.j + this.oy, c: p.c }));
      const used = new Uint8Array(carriers.length), owner = new Int32Array(px.length).fill(-1);
      const order = px.map((p, i) => i).sort(() => Math.random() - .5);
      for (const i of order) {
        let best = -1, bd = Infinity;
        for (let c = 0; c < carriers.length; c++) {
          if (used[c]) continue;
          const k = carriers[c], dx = this.toI[k] - px[i].x, dy = this.toJ[k] - px[i].y, d = dx * dx + dy * dy;
          if (d < bd) { bd = d; best = c; }
        }
        if (best > -1) { used[best] = 1; owner[i] = carriers[best]; }
      }
      const delay = x => now + (x / cols) * 260 + Math.random() * 90;
      // pixels the new mark still needs: split off the nearest carried pixel
      const taken = new Uint8Array(n);
      carriers.forEach(k => taken[k] = 1);
      px.forEach((p, i) => {
        if (owner[i] > -1) return;
        let src = carriers[0], bd = Infinity;
        for (const k of carriers) { const dx = this.toI[k] - p.x, dy = this.toJ[k] - p.y, d = dx * dx + dy * dy; if (d < bd) { bd = d; src = k; } }
        const k = this.nearest(taken, p.x, p.y, null);
        if (k < 0 || src === undefined) return;
        taken[k] = 1; this.target[k] = 1; this.q[k] = 1; this.go[k] = 0; this.bend[k] = (Math.random() - .5) * .5;
        this.frI[k] = this.toI[src]; this.frJ[k] = this.toJ[src];
        for (let c = 0; c < 3; c++) this.frC[k * 3 + c] = this.toC[src * 3 + c];
        this.aim(k, p.x, p.y, p.c); this.mp[k] = 0; this.mgo[k] = delay(p.x); this.mbend[k] = (Math.random() - .5) * .6;
      });
      // spare carried pixels: fold into the nearest pixel of the new mark
      carriers.forEach((k, c) => {
        if (used[c]) return;
        let best = px[0], bd = Infinity;
        for (const p of px) { const dx = this.toI[k] - p.x, dy = this.toJ[k] - p.y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = p; } }
        this.rest(k); this.aim(k, best.x, best.y, best.c); this.mp[k] = 0; this.mgo[k] = delay(best.x); this.mbend[k] = 0;
      });
      // the rest travel straight to their new place
      px.forEach((p, i) => {
        const k = owner[i];
        if (k < 0) return;
        this.rest(k); this.aim(k, p.x, p.y, p.c); this.mp[k] = 0; this.mgo[k] = delay(p.x); this.mbend[k] = (Math.random() - .5) * .6;
      });
      this.mark = mark;
    }

    // which fruit is showing right now (RIPED's photos rotate)
    startIndex() {
      const from = this.cfg.from;
      if (!from) return 0;
      const im = this.thumb.querySelector('img.on') || this.thumb.querySelector('img');
      const name = (im && im.getAttribute('src') || '').toLowerCase();
      const i = from.findIndex(f => name.includes(f));
      return i < 0 ? 0 : i;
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
      if (fresh && (!this.n || this.q.every(v => v === 0))) {
        if (this.cycle) { this.ci = this.startIndex(); this.mark = this.cycle[this.ci]; }
        this.layout(); this.sample(); this.assign();
      }
      this.hold = 0;
      this.wave(origin, 420);
      if (still.matches) { this.q.fill(1); this.alpha = 1; }
      start(this);
    }

    leave(origin) {
      this.on = false; this.hold = 0;
      if (!this.n) return;
      this.wave(origin, 220);
      if (still.matches) { this.q.fill(0); }
      start(this);
    }

    reset() { this.on = false; this.alpha = 0; this.hold = 0; if (this.n) this.q.fill(0); this.draw(); }

    point(e) {
      const r = this.thumb.getBoundingClientRect();
      return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) };
    }

    // returns true while there is still something to animate
    step(now, dt) {
      if (!this.n) return false;
      let busy = false, settled = true;
      const dir = this.on ? 1 : -1;
      const durDot = this.on ? 520 : 320, durMark = this.on ? 760 : 380;
      for (let k = 0; k < this.n; k++) {
        const carried = this.target[k] > -1;
        if (carried && this.mp[k] < 1) {
          busy = true; settled = false;
          if (now >= this.mgo[k]) this.mp[k] = still.matches ? 1 : clamp(this.mp[k] + dt / 640);
        }
        const q = this.q[k];
        if ((dir > 0 && q >= 1) || (dir < 0 && q <= 0)) continue;
        busy = true;
        if (carried) settled = false;
        if (now < this.go[k]) continue;
        this.q[k] = clamp(q + dir * dt / (carried ? durMark : durDot));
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
      // a cycling mark holds for a beat once it's whole, then turns into the next one
      if (this.cycle && this.on && !still.matches) {
        busy = true;
        if (settled) {
          if (!this.hold) this.hold = now + 1100;
          else if (now >= this.hold) {
            this.hold = 0;
            this.ci = (this.ci + 1) % this.cycle.length;
            this.morph(this.cycle[this.ci], now);
          }
        }
      }
      this.draw();
      return busy;
    }

    draw() {
      const { ctx, cv } = this;
      ctx.clearRect(0, 0, cv.width, cv.height);
      this.cv.style.opacity = this.alpha;
      if (!this.alpha || !this.mark) return;
      ctx.imageSmoothingEnabled = false;
      const { cols, cell, cellY, pr, pg, pb, q, target, blind, small } = this;
      const g = this.mark.ground, light = lum(...g) > .5;
      const ink = light ? 0 : 255;
      const dr = mix(g[0], ink, .2), dg = mix(g[1], ink, .2), db = mix(g[2], ink, .2);
      const dot = rgb(dr, dg, db);
      ctx.fillStyle = rgb(...g);
      ctx.fillRect(0, 0, cv.width, cv.height);
      const mx = this.mouse.x * cols, my = this.mouse.y * this.rows;
      const R = this.on ? 5.5 : 0;

      // picture pixels -> halftone
      for (let k = 0; k < this.n; k++) {
        if (target[k] > -1) continue;
        const e = easeOut(q[k]), i = k % cols, j = (k / cols) | 0;
        let f = 0;
        if (R && e > 0) {
          const lens = clamp(1 - Math.hypot(i + .5 - mx, j + .5 - my) / R);
          f = lens * lens * (3 - 2 * lens) * e;
        }
        if (blind) {
          // can't read the colours: paint the picture's own cell, washed toward the ground
          const s = mix(mix(1, .5, e), 1, f), w = cell * s, h = cellY * s;
          const x = Math.round(i * cell + (cell - w) / 2), y = Math.round(j * cellY + (cellY - h) / 2);
          const rw = Math.round(w) || 1, rh = Math.round(h) || 1;
          ctx.drawImage(small, i, j, 1, 1, x, y, rw, rh);
          const a = e * .6 * (1 - f);
          if (a > .01) { ctx.globalAlpha = a; ctx.fillStyle = dot; ctx.fillRect(x, y, rw, rh); ctx.globalAlpha = 1; }
          continue;
        }
        const L = lum(pr[k], pg[k], pb[k]);
        const tone = light ? 1 - L : L;
        let s = mix(1, .14 + .62 * tone, e);
        let r = mix(pr[k], dr, e), gg = mix(pg[k], dg, e), b = mix(pb[k], db, e);
        if (f > 0) { s = mix(s, 1, f); r = mix(r, pr[k], f); gg = mix(gg, pg[k], f); b = mix(b, pb[k], f); }
        const w = cell * s, h = cellY * s;
        ctx.fillStyle = rgb(r, gg, b);
        ctx.fillRect(Math.round(i * cell + (cell - w) / 2), Math.round(j * cellY + (cellY - h) / 2), Math.round(w) || 1, Math.round(h) || 1);
      }

      // picture pixels -> the mark
      const { toI, toJ, toC, frI, frJ, frC, mp, mbend } = this;
      for (let k = 0; k < this.n; k++) {
        if (target[k] < 0) continue;
        const e = easeIO(q[k]), me = easeIO(mp[k]);
        // where it sits in the mark (mid-way between two marks while morphing)
        const fdx = toI[k] - frI[k], fdy = toJ[k] - frJ[k], marc = Math.sin(Math.PI * me) * mbend[k];
        const i1 = frI[k] + fdx * me - fdy * marc, j1 = frJ[k] + fdy * me + fdx * marc;
        const c3 = k * 3;
        const cr = mix(frC[c3], toC[c3], me), cg = mix(frC[c3 + 1], toC[c3 + 1], me), cb = mix(frC[c3 + 2], toC[c3 + 2], me);
        const i0 = k % cols, j0 = (k / cols) | 0;
        const dx = i1 - i0, dy = j1 - j0, arc = Math.sin(Math.PI * e) * this.bend[k];
        let x = i0 + dx * e - dy * arc, y = j0 + dy * e + dx * arc;
        if (R && e > .98) {
          const ddx = x + .5 - mx, ddy = y + .5 - my, d = Math.hypot(ddx, ddy);
          if (d < R && d > 0) { const push = Math.pow(1 - d / R, 2) * 1.4; x += ddx / d * push; y += ddy / d * push; }
        }
        const s = (1 - .35 * Math.sin(Math.PI * e)) * mix(1, .9, e) * (1 - .3 * Math.sin(Math.PI * me));
        const w = cell * s, h = cellY * s;
        const rx = Math.round(x * cell + (cell - w) / 2), ry = Math.round(y * cellY + (cellY - h) / 2), rw = Math.round(w), rh = Math.round(h);
        if (blind) {
          ctx.drawImage(small, i0, j0, 1, 1, rx, ry, rw, rh);
          if (e > .01) { ctx.globalAlpha = e; ctx.fillStyle = rgb(cr, cg, cb); ctx.fillRect(rx, ry, rw, rh); ctx.globalAlpha = 1; }
          continue;
        }
        ctx.fillStyle = rgb(mix(pr[k], cr, e), mix(pg[k], cg, e), mix(pb[k], cb, e));
        ctx.fillRect(rx, ry, rw, rh);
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
