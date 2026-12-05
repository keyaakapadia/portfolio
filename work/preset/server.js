// Preset: a local studio for turning your own photos into carousels.
// Runs on 127.0.0.1 only. Photos, tokens and posts live in ./data and ./exports.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { ROOT, PUBLIC, PORT, HOST, googleConfig, saveGoogleConfig } from './lib/config.js';
import * as store from './lib/store.js';
import * as google from './lib/google.js';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.mjs': 'text/javascript; charset=utf-8', '.wasm': 'application/wasm', '.tflite': 'application/octet-stream', '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.txt': 'text/plain; charset=utf-8',
};
const FONTS = path.join(ROOT, 'node_modules', '@fontsource');
const MEDIAPIPE = path.join(ROOT, 'node_modules', '@mediapipe', 'tasks-vision');
const ALLOWED_HOSTS = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`, `[::1]:${PORT}`]);
const COOKIE = 'preset_sid';

/* helpers -------------------------------------------------------------- */

const send = (res, status, body, type = 'application/json') => {
  const data = type === 'application/json' ? JSON.stringify(body) : body;
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(data);
};
const json = (res, body, status = 200) => send(res, status, body);
const fail = (res, status, message, extra = {}) => json(res, { error: message, ...extra }, status);

// A saved look is only names, numbers and short ids: nothing else is kept.
function cleanLook(l) {
  if (!l || typeof l !== 'object') return null;
  const str = (v, n = 40) => (typeof v === 'string' ? v.slice(0, n) : undefined);
  const num = (v, lo, hi) => (typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : undefined);
  const id = str(l.id, 40);
  if (!id || !/^[A-Za-z0-9_-]+$/.test(id)) return null;
  return {
    id, label: str(l.label, 40) || 'my look', note: str(l.note, 120) || '',
    grade: str(l.grade), amount: num(l.amount, 0, 1),
    font: str(l.font), titleFont: str(l.titleFont), color: str(l.color, 20),
    case: str(l.case, 10), wrap: str(l.wrap, 10), style: str(l.style, 10), size: num(l.size, 0.5, 2),
    emoji: Array.isArray(l.emoji) ? l.emoji.slice(0, 4).map(e => str(e, 16)).filter(Boolean) : [],
    createdAt: num(l.createdAt, 0, 1e15),
  };
}
const redirect = (res, to) => { res.writeHead(302, { location: to }); res.end(); };

function cookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function setSession(res, sid) {
  const v = sid ? `${COOKIE}=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 90}` : `${COOKIE}=; Path=/; Max-Age=0`;
  res.setHeader('set-cookie', v);
}

function readBody(req, limit = 60 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', c => {
      size += c.length;
      if (size > limit) { reject(Object.assign(new Error('too large'), { status: 413 })); req.destroy(); }
      else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
const readJSON = async req => {
  const b = await readBody(req, 4 * 1024 * 1024);
  try { return JSON.parse(b.toString('utf8') || '{}'); } catch { throw Object.assign(new Error('bad json'), { status: 400 }); }
};

function serveFile(req, res, file, { cache = false } = {}) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'not found', 'text/plain');
    const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const headers = { 'content-type': type, 'cache-control': cache ? 'private, max-age=31536000, immutable' : 'no-cache' };
    const range = req.headers.range && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
    if (range) {
      const start = range[1] ? +range[1] : 0;
      const end = range[2] ? Math.min(+range[2], st.size - 1) : st.size - 1;
      res.writeHead(206, { ...headers, 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${st.size}`, 'content-length': end - start + 1 });
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { ...headers, 'content-length': st.size, 'accept-ranges': 'bytes' });
    fs.createReadStream(file).pipe(res);
  });
}

const publicAccount = a => a && {
  id: a.id, provider: a.provider, email: a.email || null, name: a.name || null, picture: a.picture || null,
  createdAt: a.createdAt,
};

/* Google tokens -------------------------------------------------------- */

async function accessToken(acct) {
  const cfg = googleConfig();
  let t = store.getTokens(acct.id);
  if (!t) throw Object.assign(new Error('Google Photos is not connected for this account.'), { status: 401, reauth: true });
  if (t.expires_at - 60_000 > Date.now()) return t.access_token;
  if (!t.refresh_token) throw Object.assign(new Error('Sign in with Google again.'), { status: 401, reauth: true });
  try {
    t = await google.refreshTokens({ clientId: cfg.clientId, clientSecret: cfg.clientSecret, tokens: t });
    store.saveTokens(acct.id, t);
    return t.access_token;
  } catch (e) {
    if (e.code === 'invalid_grant') store.dropTokens(acct.id);
    throw Object.assign(new Error('Google access expired. Sign in with Google again.'), { status: 401, reauth: true });
  }
}

/* OAuth ---------------------------------------------------------------- */

const pending = new Map(); // state -> { verifier, redirectUri, at }

function startGoogle(req, res) {
  const cfg = googleConfig();
  if (!cfg.clientId || !cfg.clientSecret) return redirect(res, '/#/setup');
  const redirectUri = `http://${req.headers.host}/auth/google/callback`;
  const { verifier, challenge } = google.pkce();
  const state = store.newId(18);
  for (const [k, v] of pending) if (Date.now() - v.at > 10 * 60_000) pending.delete(k);
  pending.set(state, { verifier, redirectUri, at: Date.now() });
  redirect(res, google.authUrl({ clientId: cfg.clientId, redirectUri, state, challenge }));
}

async function finishGoogle(req, res, url) {
  const state = url.searchParams.get('state');
  const p = pending.get(state);
  pending.delete(state);
  if (url.searchParams.get('error')) return redirect(res, '/#/signin?error=' + encodeURIComponent(url.searchParams.get('error')));
  if (!p) return redirect(res, '/#/signin?error=expired');
  const cfg = googleConfig();
  try {
    const t = await google.exchangeCode({
      clientId: cfg.clientId, clientSecret: cfg.clientSecret,
      code: url.searchParams.get('code'), redirectUri: p.redirectUri, verifier: p.verifier,
    });
    if (!String(t.scope || '').includes('photospicker')) {
      return redirect(res, '/#/signin?error=photos_scope');
    }
    const claims = google.idClaims(t.id_token || '');
    const id = 'g_' + String(claims.sub || '').replace(/[^0-9A-Za-z]/g, '');
    if (id === 'g_') throw new Error('no account id');
    const existing = store.getAccount(id);
    // keep an older refresh token if Google did not send a new one
    const old = store.getTokens(id);
    store.saveTokens(id, { ...t, refresh_token: t.refresh_token || old?.refresh_token });
    store.saveAccount({
      ...(existing || { createdAt: Date.now() }),
      id, provider: 'google', email: claims.email, name: claims.name || claims.given_name || claims.email,
      picture: claims.picture || null, lastSignIn: Date.now(),
    });
    setSession(res, store.createSession(id));
    redirect(res, '/#/library');
  } catch (e) {
    console.error('[auth]', e.message);
    redirect(res, '/#/signin?error=' + encodeURIComponent(e.message));
  }
}

/* Picker imports ------------------------------------------------------- */

const jobs = new Map(); // picker session id -> job

function pickerJob(acct, sessionId) {
  const k = acct.id + ':' + sessionId;
  if (!jobs.has(k)) jobs.set(k, { status: 'waiting', total: 0, done: 0, failed: 0, items: [], error: null });
  return jobs.get(k);
}

async function runImport(acct, sessionId, job) {
  if (job.status !== 'waiting') return; // a second poll can arrive while the first is still asking Google
  job.status = 'importing';
  try {
    const token = await accessToken(acct);
    const picked = await google.listPicked(token, sessionId);
    job.total = picked.length;
    const lib = store.library(acct.id);
    const queue = [...picked];
    const worker = async () => {
      while (queue.length) {
        const m = queue.shift();
        const id = 'gp_' + String(m.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 100);
        try {
          if (lib.items[id]) { job.items.push(id); job.done++; continue; }
          const f = m.mediaFile || {};
          const meta = f.mediaFileMetadata || {};
          const isVideo = m.type === 'VIDEO' || String(f.mimeType || '').startsWith('video/');
          const dir = store.photoDir(acct.id, id);
          fs.mkdirSync(dir, { recursive: true });
          const tok = await accessToken(acct);
          await google.download(tok, `${f.baseUrl}=w2400-h2400`, path.join(dir, 'full.jpg'));
          await google.download(tok, `${f.baseUrl}=w640-h640`, path.join(dir, 'thumb.jpg'));
          let hasVideo = false;
          if (isVideo && (meta.videoMetadata?.processingStatus || 'READY') === 'READY') {
            try { await google.download(tok, `${f.baseUrl}=dv`, path.join(dir, 'video.mp4')); hasVideo = true; } catch {}
          }
          store.putPhoto(acct.id, {
            id, source: 'google', type: isVideo ? 'video' : 'photo',
            filename: f.filename || null, mime: f.mimeType || null,
            createTime: m.createTime || null, width: meta.width || null, height: meta.height || null,
            camera: [meta.cameraMake, meta.cameraModel].filter(Boolean).join(' ') || null,
            files: { full: 'full.jpg', thumb: 'thumb.jpg', ...(hasVideo ? { video: 'video.mp4' } : {}) },
            role: null, analysis: null, addedAt: Date.now(),
          });
          job.items.push(id);
        } catch (e) {
          console.error('[import]', e.message);
          job.failed++;
        }
        job.done++;
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    job.status = 'done';
  } catch (e) {
    job.status = 'error';
    job.error = e.message;
  } finally {
    accessToken(acct).then(t => google.deletePickerSession(t, sessionId)).catch(() => {});
  }
}

/* uploads from this computer ------------------------------------------- */

async function upload(req, res, acct, url) {
  const kind = url.searchParams.get('kind') === 'thumb' ? 'thumb' : 'full';
  const mime = String(req.headers['content-type'] || '');
  if (!/^image\/(jpeg|png|webp)$/.test(mime)) return fail(res, 415, 'Use JPEG, PNG or WebP.');
  const body = await readBody(req);
  let id = store.safe(url.searchParams.get('id'));
  const lib = store.library(acct.id);
  if (kind === 'full') {
    id = 'up_' + store.newId(9);
    const dir = store.photoDir(acct.id, id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'full.jpg'), body);
    const created = url.searchParams.get('createTime');
    store.putPhoto(acct.id, {
      id, source: 'upload', type: 'photo', filename: (url.searchParams.get('name') || '').slice(0, 200) || null, mime,
      createTime: created && !isNaN(Date.parse(created)) ? new Date(created).toISOString() : new Date().toISOString(),
      width: +url.searchParams.get('w') || null, height: +url.searchParams.get('h') || null, camera: null,
      files: { full: 'full.jpg', thumb: 'full.jpg' }, role: null, analysis: null, addedAt: Date.now(),
    });
    return json(res, lib.items[id]);
  }
  if (!id || !lib.items[id]) return fail(res, 404, 'no such photo');
  fs.writeFileSync(path.join(store.photoDir(acct.id, id), 'thumb.jpg'), body);
  lib.items[id].files.thumb = 'thumb.jpg';
  store.saveLibrary(acct.id);
  json(res, lib.items[id]);
}

/* exports -------------------------------------------------------------- */

const exportsOpen = new Map(); // exportId -> { dir, acct }

function reveal(dir) {
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open';
  execFile(cmd, [dir], () => {});
}

/* API ------------------------------------------------------------------ */

async function api(req, res, url, acct) {
  const parts = url.pathname.split('/').filter(Boolean).slice(1); // drop "api"
  const [a, b, c, d] = parts;
  const M = req.method;

  if (a === 'me' && M === 'GET') {
    const cfg = googleConfig();
    return json(res, {
      account: publicAccount(acct),
      google: { configured: !!(cfg.clientId && cfg.clientSecret), source: cfg.source, connected: !!(acct && store.getTokens(acct.id)) },
      accounts: store.listAccounts().map(x => ({ id: x.id, email: x.email, name: x.name, provider: x.provider })),
    });
  }

  if (a === 'setup') {
    if (M === 'GET') {
      const cfg = googleConfig();
      return json(res, { configured: !!(cfg.clientId && cfg.clientSecret), source: cfg.source, clientIdHint: cfg.clientId ? cfg.clientId.slice(0, 10) + '…' : '' });
    }
    if (M === 'POST') {
      if (googleConfig().source === 'env') return fail(res, 409, 'Set in .env. Edit that file instead.');
      const { clientId, clientSecret } = await readJSON(req);
      if (!/^[\w.-]+\.apps\.googleusercontent\.com$/.test(clientId || '') || !clientSecret) return fail(res, 400, 'That does not look like a Google OAuth client ID and secret.');
      saveGoogleConfig({ clientId: clientId.trim(), clientSecret: clientSecret.trim() });
      return json(res, { ok: true });
    }
  }

  if (!acct) return fail(res, 401, 'Sign in first.', { signin: true });

  /* library */
  if (a === 'library') {
    if (!b && M === 'GET') {
      const items = Object.values(store.library(acct.id).items).sort((x, y) => String(x.createTime).localeCompare(String(y.createTime)));
      return json(res, { items });
    }
    if (b === 'upload' && M === 'POST') return upload(req, res, acct, url);
    const id = store.safe(b);
    if (id && M === 'PATCH') {
      const item = store.patchPhoto(acct.id, id, await readJSON(req));
      return item ? json(res, item) : fail(res, 404, 'no such photo');
    }
    if (id && M === 'DELETE') return json(res, { ok: store.removePhoto(acct.id, id) });
    if (b === 'bulk-delete' && M === 'POST') {
      const { ids = [] } = await readJSON(req);
      let n = 0;
      for (const x of ids) if (store.safe(x) && store.removePhoto(acct.id, x)) n++;
      return json(res, { removed: n });
    }
  }

  /* Google Photos picker */
  if (a === 'picker') {
    if (b === 'sessions' && !c && M === 'POST') {
      const token = await accessToken(acct);
      const s = await google.createPickerSession(token);
      return json(res, { id: s.id, pickerUri: s.pickerUri, pollMs: google.durationMs(s.pollingConfig?.pollInterval, 4000), expireTime: s.expireTime });
    }
    if (b === 'sessions' && c && M === 'GET') {
      const job = pickerJob(acct, c);
      if (job.status === 'waiting') {
        const token = await accessToken(acct);
        const s = await google.getPickerSession(token, c);
        if (s.mediaItemsSet) runImport(acct, c, job);
        else return json(res, { status: 'waiting', pollMs: google.durationMs(s.pollingConfig?.pollInterval, 4000) });
      }
      return json(res, { status: job.status, total: job.total, done: job.done, failed: job.failed, items: job.status === 'done' ? job.items : [], error: job.error });
    }
    if (b === 'sessions' && c && M === 'DELETE') {
      accessToken(acct).then(t => google.deletePickerSession(t, c)).catch(() => {});
      jobs.delete(acct.id + ':' + c);
      return json(res, { ok: true });
    }
  }

  /* saved looks */
  if (a === 'looks' && !b) {
    if (M === 'GET') return json(res, { looks: store.getLooks(acct.id) });
    if (M === 'PUT') {
      const body = await readJSON(req);
      if (!Array.isArray(body?.looks)) return fail(res, 400, 'Expected a list of looks.');
      const clean = body.looks.slice(0, 60).map(cleanLook).filter(Boolean);
      return json(res, { looks: store.saveLooks(acct.id, clean) });
    }
  }

  /* posts */
  if (a === 'posts') {
    if (!b && M === 'GET') return json(res, { posts: store.listPosts(acct.id) });
    if (!b && M === 'POST') {
      const body = await readJSON(req);
      const post = { ...body, id: store.newId(8), createdAt: Date.now() };
      return json(res, store.savePost(acct.id, post));
    }
    const id = store.safe(b);
    const post = id && store.getPost(acct.id, id);
    if (!post) return fail(res, 404, 'no such post');
    if (!c && M === 'GET') return json(res, post);
    if (!c && M === 'PUT') {
      const body = await readJSON(req);
      return json(res, store.savePost(acct.id, { ...body, id: post.id, createdAt: post.createdAt, exports: post.exports }));
    }
    if (!c && M === 'DELETE') { store.deletePost(acct.id, id); return json(res, { ok: true }); }

    /* export: start -> slides -> files -> finish */
    if (c === 'export') {
      if (!d && M === 'POST') {
        const now = new Date();
        const stamp = [now.getFullYear(), now.getMonth() + 1, now.getDate(), now.getHours(), now.getMinutes()].map(n => String(n).padStart(2, '0')).join('-');
        const slug = String(post.title || 'post').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'post';
        const dir = store.exportDir(acct.id, `${stamp}-${slug}`);
        fs.mkdirSync(dir, { recursive: true });
        const exportId = store.newId(9);
        exportsOpen.set(exportId, { dir, acct: acct.id, post: id });
        return json(res, { exportId, dir });
      }
      const ex = exportsOpen.get(store.safe(d) || '');
      if (!ex || ex.acct !== acct.id) return fail(res, 404, 'no such export');
      const name = url.searchParams.get('name') || '';
      if (parts[4] === 'file' && M === 'POST') {
        if (!/^[a-z0-9_-]{1,40}\.(jpg|png|txt|json)$/i.test(name)) return fail(res, 400, 'bad file name');
        fs.writeFileSync(path.join(ex.dir, name), await readBody(req));
        return json(res, { ok: true });
      }
      if (parts[4] === 'finish' && M === 'POST') {
        const info = await readJSON(req);
        const p = store.getPost(acct.id, id);
        p.exports = [...(p.exports || []), { at: Date.now(), dir: ex.dir, slides: info.slides || 0, kind: p.kind }];
        p.exportedAt = Date.now();
        store.savePost(acct.id, p);
        return json(res, { ok: true, dir: ex.dir });
      }
      if (parts[4] === 'reveal' && M === 'POST') { reveal(ex.dir); return json(res, { ok: true }); }
    }
  }

  /* account */
  if (a === 'account' && b === 'forget' && M === 'POST') {
    const t = store.getTokens(acct.id);
    if (t) await google.revoke(t.refresh_token || t.access_token);
    store.deleteAccount(acct.id);
    setSession(res, null);
    return json(res, { ok: true });
  }

  fail(res, 404, 'no such endpoint');
}

/* server --------------------------------------------------------------- */

const server = http.createServer(async (req, res) => {
  // only answer to this computer, by name, so other sites cannot rebind to us
  if (!ALLOWED_HOSTS.has(String(req.headers.host))) return send(res, 421, 'Preset only answers on localhost.', 'text/plain');
  const url = new URL(req.url, `http://${req.headers.host}`);
  const sid = cookies(req)[COOKIE];
  const acct = store.sessionAccount(sid);

  try {
    if (url.pathname === '/auth/google') return startGoogle(req, res);
    if (url.pathname === '/auth/google/callback') return await finishGoogle(req, res, url);
    if (url.pathname === '/auth/local' && req.method === 'POST') {
      if (req.headers['x-preset'] !== '1') return fail(res, 403, 'missing header');
      const id = 'local';
      if (!store.getAccount(id)) store.saveAccount({ id, provider: 'local', name: 'This computer', createdAt: Date.now() });
      setSession(res, store.createSession(id));
      return json(res, { ok: true });
    }
    if (url.pathname === '/auth/logout' && req.method === 'POST') {
      if (sid) store.endSession(sid);
      setSession(res, null);
      return json(res, { ok: true });
    }

    if (url.pathname.startsWith('/api/')) {
      // a custom header forces a CORS preflight, which this server never grants
      if (req.method !== 'GET' && req.headers['x-preset'] !== '1') return fail(res, 403, 'missing header');
      return await api(req, res, url, acct);
    }

    // a photo, only for the person it belongs to
    const media = url.pathname.match(/^\/media\/([A-Za-z0-9_-]+)\/(full|thumb|video)$/);
    if (media) {
      if (!acct) return send(res, 401, 'sign in', 'text/plain');
      const item = store.library(acct.id).items[media[1]];
      const f = item?.files?.[media[2]];
      if (!f) return send(res, 404, 'not found', 'text/plain');
      return serveFile(req, res, path.join(store.photoDir(acct.id, item.id), f), { cache: true });
    }

    // bundled typefaces
    const font = url.pathname.match(/^\/vendor\/([a-z-]+)\/([a-z0-9-]+\.woff2)$/);
    if (font) return serveFile(req, res, path.join(FONTS, font[1], 'files', font[2]), { cache: true });

    // on-device object detection: the runtime and the model, both from this disk
    const mp = url.pathname.match(/^\/vendor\/mediapipe\/(vision_bundle\.mjs|wasm\/vision_wasm(?:_module)?_internal\.(?:js|wasm))$/);
    if (mp) return serveFile(req, res, path.join(MEDIAPIPE, mp[1]), { cache: true });
    if (url.pathname === '/models/efficientdet_lite0.tflite') return serveFile(req, res, path.join(ROOT, 'models', 'efficientdet_lite0.tflite'), { cache: true });

    // the app
    let p = decodeURIComponent(url.pathname);
    if (p === '/') p = '/index.html';
    const file = path.join(PUBLIC, path.normalize(p));
    if (!file.startsWith(PUBLIC)) return send(res, 403, 'no', 'text/plain');
    return serveFile(req, res, file);
  } catch (e) {
    if (e.status !== 401) console.error('[error]', e.message);
    if (!res.headersSent) fail(res, e.status || 500, e.message, { ...(e.reauth && { reauth: true }), ...(e.code === 'api_disabled' && { code: e.code, link: e.link }) });
  }
});

server.listen(PORT, HOST, () => {
  const cfg = googleConfig();
  console.log(`\n  Preset is running on this computer → http://localhost:${PORT}\n`);
  console.log(`  data     ${path.join(ROOT, 'data')}`);
  console.log(`  exports  ${path.join(ROOT, 'exports')}`);
  console.log(`  google   ${cfg.clientId ? 'OAuth client set (' + cfg.source + ')' : 'not set up yet, open the app to add it'}\n`);
});
