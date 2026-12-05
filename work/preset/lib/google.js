// Google sign-in (OAuth 2.0 + PKCE) and the Google Photos Picker API.
//
// Since March 2025 Google no longer lets apps read a whole Photos library.
// The Picker API is the supported way: the person opens Google's own picker,
// chooses photos, and only those are shared with this app. Preset then
// downloads them to this computer, because the links Google hands back
// expire after an hour.
import crypto from 'node:crypto';
import fs from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = 'https://oauth2.googleapis.com/token';
const REVOKE = 'https://oauth2.googleapis.com/revoke';
const PICKER = 'https://photospicker.googleapis.com/v1';

export const SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/photospicker.mediaitems.readonly',
];

const b64url = buf => Buffer.from(buf).toString('base64url');

export function pkce() {
  const verifier = b64url(crypto.randomBytes(48));
  const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
  return { verifier, challenge };
}

export function authUrl({ clientId, redirectUri, state, challenge }) {
  const q = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: SCOPES.join(' '),
    access_type: 'offline',
    include_granted_scopes: 'true',
    prompt: 'consent select_account',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  });
  return `${AUTH}?${q}`;
}

async function tokenRequest(params) {
  const res = await fetch(TOKEN, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(body.error_description || body.error || `token endpoint ${res.status}`);
    err.code = body.error;
    throw err;
  }
  return body;
}

export async function exchangeCode({ clientId, clientSecret, code, redirectUri, verifier }) {
  const t = await tokenRequest({
    client_id: clientId,
    client_secret: clientSecret,
    code,
    code_verifier: verifier,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
  });
  return { ...t, expires_at: Date.now() + (t.expires_in || 3600) * 1000 };
}

export async function refreshTokens({ clientId, clientSecret, tokens }) {
  const t = await tokenRequest({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: tokens.refresh_token,
    grant_type: 'refresh_token',
  });
  return { ...tokens, ...t, expires_at: Date.now() + (t.expires_in || 3600) * 1000 };
}

// The id_token arrives straight from Google's token endpoint over TLS,
// so reading its claims without re-verifying the signature is acceptable here.
export function idClaims(idToken) {
  try { return JSON.parse(Buffer.from(idToken.split('.')[1], 'base64url').toString('utf8')); }
  catch { return {}; }
}

export async function revoke(token) {
  if (!token) return;
  await fetch(`${REVOKE}?token=${encodeURIComponent(token)}`, { method: 'POST' }).catch(() => {});
}

/* Picker --------------------------------------------------------------- */

async function picker(accessToken, pathname, init = {}) {
  const res = await fetch(PICKER + pathname, {
    ...init,
    headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json', ...(init.headers || {}) },
  });
  if (res.status === 204) return {};
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const disabled = apiDisabled(body.error);
    if (disabled) throw disabled;
    const err = new Error(body.error?.message || `Photos Picker ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return body;
}

// Google's "API has not been used in project N or it is disabled" error,
// turned into a short sentence and a link to the page with the Enable button.
// The link is built here from the project number, never copied from the reply.
function apiDisabled(e) {
  if (!e) return null;
  const info = (e.details || []).find(d => d?.reason === 'SERVICE_DISABLED');
  if (!info && !/has not been used in project|is disabled/i.test(e.message || '')) return null;
  const project = String(info?.metadata?.consumer || '').replace(/^projects\//, '') || (e.message || '').match(/project (\d+)/)?.[1] || '';
  const err = new Error('The Google Photos Picker API is turned off for your Google Cloud project. Turn it on, wait a minute, then try again.');
  err.status = 403;
  err.code = 'api_disabled';
  err.link = /^[a-z0-9-]{1,40}$/i.test(project)
    ? `https://console.cloud.google.com/apis/library/photospicker.googleapis.com?project=${project}`
    : 'https://console.cloud.google.com/apis/library/photospicker.googleapis.com';
  return err;
}

export const createPickerSession = (token, maxItemCount = 300) =>
  picker(token, '/sessions', { method: 'POST', body: JSON.stringify({ pickingConfig: { maxItemCount: String(maxItemCount) } }) });

export const getPickerSession = (token, id) => picker(token, `/sessions/${encodeURIComponent(id)}`);

export const deletePickerSession = (token, id) =>
  picker(token, `/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});

export async function listPicked(token, sessionId) {
  const out = [];
  let pageToken = '';
  do {
    const q = new URLSearchParams({ sessionId, pageSize: '100' });
    if (pageToken) q.set('pageToken', pageToken);
    const page = await picker(token, `/mediaItems?${q}`);
    out.push(...(page.mediaItems || []));
    pageToken = page.nextPageToken || '';
  } while (pageToken);
  return out;
}

// baseUrl + "=w2400-h2400" -> a JPEG that fits in 2400px; "=dv" -> the video file.
// Picker base URLs need the bearer token on the request.
export async function download(token, url, file) {
  const res = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok || !res.body) throw new Error(`download ${res.status}`);
  const tmp = file + '.part';
  await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(tmp));
  fs.renameSync(tmp, file);
}

// "5s" / "1.5s" -> ms
export const durationMs = (d, fallback) => {
  const n = parseFloat(String(d || '').replace(/s$/, ''));
  return Number.isFinite(n) ? Math.round(n * 1000) : fallback;
};
