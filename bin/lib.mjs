import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const KIT_DIR = path.join(HERE, 'kit');
export const { kitVersion } = createRequire(import.meta.url)('../kit/server.js');
export const SERVERS = JSON.parse(fs.readFileSync(path.join(HERE, 'servers.json'), 'utf8'));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const sh = (cmd, args, cwd, opts = {}) => (execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], ...opts }) || '').trim();
export const show = (cmd, args, cwd, opts = {}) => execFileSync(cmd, args, { cwd, stdio: 'inherit', ...opts });

// Put the current kit in a server's folder. Exactly this folder: a file that left the kit goes away there too.
export function syncKit(dir) {
  const to = path.join(dir, 'kit');
  if (fs.existsSync(to) && kitVersion(to) === kitVersion(KIT_DIR)) return false;
  fs.rmSync(to, { recursive: true, force: true });
  fs.cpSync(KIT_DIR, to, { recursive: true });
  return true;
}

export async function health(app) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(`https://${app}.fly.dev/health`, { signal: AbortSignal.timeout(20000) });
      if (r.ok) return await r.json();
      throw new Error(`answers ${r.status}`);
    } catch (e) { if (i >= 5) throw new Error(`${app} /health: ${e.message}`); await sleep(2000); }
  }
}
