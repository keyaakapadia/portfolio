// Where Preset keeps things, and how it finds the Google OAuth client.
// Nothing here ever leaves this computer.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const DATA = path.join(ROOT, 'data');
export const EXPORTS = path.join(ROOT, 'exports');
export const PUBLIC = path.join(ROOT, 'public');

// .env without a dependency: KEY=value lines, existing env wins
(function loadEnv() {
  const file = path.join(ROOT, '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env) && m[2] !== '') process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
})();

export const PORT = Number(process.env.PORT || 5178);
export const HOST = '127.0.0.1';

fs.mkdirSync(DATA, { recursive: true, mode: 0o700 });
fs.mkdirSync(EXPORTS, { recursive: true });

const LOCAL = path.join(DATA, 'config.local.json');

export function googleConfig() {
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(LOCAL, 'utf8')); } catch {}
  const fromEnv = !!process.env.GOOGLE_CLIENT_ID;
  return {
    clientId: process.env.GOOGLE_CLIENT_ID || saved.clientId || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || saved.clientSecret || '',
    source: fromEnv ? 'env' : saved.clientId ? 'local' : 'none',
  };
}

export function saveGoogleConfig({ clientId, clientSecret }) {
  fs.writeFileSync(LOCAL, JSON.stringify({ clientId, clientSecret }, null, 2), { mode: 0o600 });
}
