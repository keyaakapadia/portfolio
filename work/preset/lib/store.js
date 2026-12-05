// Plain JSON on disk, one folder per person who signs in.
//
// data/
//   sessions.json                  browser cookie -> account
//   accounts/<account>/
//     account.json                 who this is (email, name)
//     google.json                  their OAuth tokens (mode 600, never sent to the browser)
//     library.json                 index of photos they brought in
//     library/<photo>/full.jpg     the photo itself
//     library/<photo>/thumb.jpg
//     posts/<post>.json            carousels they are building
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DATA, EXPORTS } from './config.js';

const ACCOUNTS = path.join(DATA, 'accounts');
fs.mkdirSync(ACCOUNTS, { recursive: true, mode: 0o700 });

export const SAFE_ID = /^[A-Za-z0-9_-]{1,128}$/;
export const safe = id => (typeof id === 'string' && SAFE_ID.test(id) ? id : null);
export const newId = (n = 12) => crypto.randomBytes(n).toString('base64url');

function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
function writeJSON(file, value, mode = 0o600) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2), { mode });
  fs.renameSync(tmp, file);
}

/* sessions ------------------------------------------------------------- */

const SESSIONS = path.join(DATA, 'sessions.json');
let sessions = readJSON(SESSIONS, {});

export function sessionAccount(sid) {
  const s = sid && sessions[sid];
  if (!s) return null;
  return getAccount(s.account);
}
export function createSession(accountId) {
  const sid = newId(24);
  sessions[sid] = { account: accountId, at: Date.now() };
  writeJSON(SESSIONS, sessions);
  return sid;
}
export function endSession(sid) {
  if (sessions[sid]) { delete sessions[sid]; writeJSON(SESSIONS, sessions); }
}
function endSessionsFor(accountId) {
  for (const [k, v] of Object.entries(sessions)) if (v.account === accountId) delete sessions[k];
  writeJSON(SESSIONS, sessions);
}

/* accounts ------------------------------------------------------------- */

export const accountDir = id => path.join(ACCOUNTS, id);

export function getAccount(id) {
  if (!safe(id)) return null;
  return readJSON(path.join(accountDir(id), 'account.json'), null);
}
export function saveAccount(acct) {
  writeJSON(path.join(accountDir(acct.id), 'account.json'), acct);
  return acct;
}
export function listAccounts() {
  return fs.readdirSync(ACCOUNTS).map(getAccount).filter(Boolean);
}
export function getTokens(id) {
  return readJSON(path.join(accountDir(id), 'google.json'), null);
}
export function saveTokens(id, tokens) {
  writeJSON(path.join(accountDir(id), 'google.json'), tokens, 0o600);
}
export function dropTokens(id) {
  fs.rmSync(path.join(accountDir(id), 'google.json'), { force: true });
}
// "forget me": every photo, post and token for this person, gone from disk
export function deleteAccount(id) {
  if (!safe(id)) return;
  endSessionsFor(id);
  libraries.delete(id);
  fs.rmSync(accountDir(id), { recursive: true, force: true });
}

/* library -------------------------------------------------------------- */

const libraries = new Map();
const libFile = id => path.join(accountDir(id), 'library.json');
export const photoDir = (acct, photo) => path.join(accountDir(acct), 'library', photo);

export function library(acct) {
  if (!libraries.has(acct)) libraries.set(acct, readJSON(libFile(acct), { items: {} }));
  return libraries.get(acct);
}
export function saveLibrary(acct) {
  writeJSON(libFile(acct), library(acct));
}
export function putPhoto(acct, item) {
  library(acct).items[item.id] = item;
  saveLibrary(acct);
  return item;
}
export function patchPhoto(acct, id, patch) {
  const item = library(acct).items[id];
  if (!item) return null;
  for (const k of ['role', 'analysis', 'note', 'hidden']) if (k in patch) item[k] = patch[k];
  saveLibrary(acct);
  return item;
}
export function removePhoto(acct, id) {
  const lib = library(acct);
  if (!lib.items[id]) return false;
  delete lib.items[id];
  saveLibrary(acct);
  fs.rmSync(photoDir(acct, id), { recursive: true, force: true });
  return true;
}

/* posts ---------------------------------------------------------------- */

const postFile = (acct, id) => path.join(accountDir(acct), 'posts', id + '.json');

export function listPosts(acct) {
  const dir = path.join(accountDir(acct), 'posts');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter(f => f.endsWith('.json'))
    .map(f => readJSON(path.join(dir, f), null))
    .filter(Boolean)
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}
export function getPost(acct, id) {
  return safe(id) ? readJSON(postFile(acct, id), null) : null;
}
export function savePost(acct, post) {
  post.updatedAt = Date.now();
  writeJSON(postFile(acct, post.id), post);
  return post;
}
export function deletePost(acct, id) {
  if (safe(id)) fs.rmSync(postFile(acct, id), { force: true });
}

/* saved looks ---------------------------------------------------------- */
// A person's own looks: grade, type and colour settings they locked in.

const looksFile = acct => path.join(accountDir(acct), 'looks.json');
export function getLooks(acct) {
  return readJSON(looksFile(acct), []);
}
export function saveLooks(acct, looks) {
  writeJSON(looksFile(acct), looks);
  return looks;
}

/* exports -------------------------------------------------------------- */

export function exportDir(acct, folder) {
  const account = getAccount(acct);
  const who = (account?.email || acct).replace(/[^a-z0-9]+/gi, '-').toLowerCase();
  return path.join(EXPORTS, who, folder);
}
