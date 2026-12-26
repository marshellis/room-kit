// node bin/status.mjs : is every LIVE server on the current kit? Asks the servers themselves, so it also sees a deploy that
// failed or was forgotten. No login needed. Exit 1 when one is behind. Commits behind main are shown where the repo is public.
import { KIT_DIR, SERVERS, health, kitVersion, sh } from './lib.mjs';

const want = kitVersion(KIT_DIR);
let bad = 0;
await Promise.all(SERVERS.map(async (s) => {
  let line;
  try {
    const h = await health(s.app);
    const ok = h.kit === want;
    if (!ok) bad++;
    let main = '';
    try { main = sh('git', ['ls-remote', `https://github.com/marshellis/${s.repo}`, 'refs/heads/main'], undefined, { stdio: ['ignore', 'pipe', 'ignore'], timeout: 20000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }).slice(0, 12); } catch { /* private */ }
    line = `${ok ? 'ok    ' : 'BEHIND'} ${s.app}  kit ${h.kit ?? 'none'}  commit ${h.commit ?? '?'}${main && main !== h.commit ? `  (main is ${main})` : ''}`;
  } catch (e) { bad++; line = `DOWN   ${s.app}  ${e.message}`; }
  console.log(line);
}));
console.log(bad ? `${bad} not on kit ${want}: node bin/deploy.mjs --all` : `all ${SERVERS.length} on kit ${want}`);
process.exit(bad ? 1 : 0);
