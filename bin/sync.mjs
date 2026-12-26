// node bin/sync.mjs <server folder>          put the current kit in it (its kit/ folder)
// node bin/sync.mjs --check <server folder>  fail if its kit/ folder is not the current kit
import path from 'node:path';
import { KIT_DIR, kitVersion, syncKit } from './lib.mjs';

const check = process.argv[2] === '--check';
const dir = process.argv[check ? 3 : 2];
if (!dir) { console.error('usage: node bin/sync.mjs [--check] <server folder>'); process.exit(2); }
const want = kitVersion(KIT_DIR);
if (check) {
  let have = 'none';
  try { have = kitVersion(path.join(dir, 'kit')); } catch { /* no kit folder */ }
  if (have !== want) { console.error(`${dir}: kit ${have}, the current one is ${want}. Run: node <room-kit>/bin/sync.mjs ${dir} (never edit kit/ in a server)`); process.exit(1); }
  console.log(`${dir}: kit ${want}, current`);
} else console.log(syncKit(dir) ? `${dir}: now kit ${want}` : `${dir}: already kit ${want}`);
