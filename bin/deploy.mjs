// The one way to deploy a room server, from a computer or from GitHub Actions.
//   node bin/deploy.mjs <checkout of a server repo>   that server
//   node bin/deploy.mjs --all                         every server whose live kit is not the current one (fresh clones, one by one)
//   options: --wait <minutes>  how long to wait for players to finish (default 30)
// FLYCTL = the flyctl command (default "flyctl").
//
// What it does: the checkout must be its repo's main -> put in the current kit (committed and pushed if it changed) -> tests ->
// wait until nobody is playing -> deploy, one machine -> play the server's own flow.js against the live server.
// If the live check fails it puts the previous image back and fails.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { HERE, KIT_DIR, SERVERS, health, kitVersion, sh, show, sleep, syncKit } from './lib.mjs';

const FLY = process.env.FLYCTL || 'flyctl';
const args = process.argv.slice(2);
const w = args.indexOf('--wait');
const waitMin = w >= 0 ? Number(args.splice(w, 2)[1]) : 30;
const want = kitVersion(KIT_DIR);

const machines = (app) => JSON.parse(sh(FLY, ['machines', 'list', '-a', app, '--json']));
// A sleeping machine has no players, and is not woken up to ask. A server from before the kit cannot tell (null): it is
// asked once and then left alone, because every question keeps it awake and it only falls asleep when nobody is there.
const mute = new Set();
async function playing(app) {
  if (!machines(app).some((m) => m.state === 'started')) return 0;
  if (mute.has(app)) return null;
  const h = await health(app), n = h.players ?? h.online ?? null;
  if (n === null) mute.add(app);
  return n;
}

async function deploy(repoDir) {
  repoDir = path.resolve(repoDir);
  const app = /^app\s*=\s*["'](.+?)["']/m.exec(fs.readFileSync(path.join(repoDir, 'fly.toml'), 'utf8'))?.[1];
  const s = SERVERS.find((x) => x.app === app);
  if (!s) throw new Error(`${app} is not in servers.json`);
  const git = (...a) => sh('git', a, repoDir);
  if (git('status', '--porcelain')) throw new Error(`${repoDir} has changes that are not committed`);
  git('fetch', '-q', 'origin', 'main');
  if (git('rev-parse', 'HEAD') !== git('rev-parse', 'FETCH_HEAD')) throw new Error(`${repoDir} is not at origin/main: only main is deployed`);

  const dir = path.join(repoDir, s.dir);
  const synced = syncKit(dir);
  show('npm', ['ci', '--no-audit', '--no-fund', '--silent'], repoDir);
  show('npm', ['test'], repoDir);
  if (synced) {   // after the tests: a kit this server cannot live with never reaches its main
    git('add', '-A', path.join(s.dir, 'kit'));
    git('-c', 'user.name=room-kit', '-c', 'user.email=room-kit@users.noreply.github.com', 'commit', '-qm', `Room kit ${want} [skip ci]`);
    git('push', '-q', 'origin', 'HEAD:main');
  }

  for (const end = Date.now() + waitMin * 60000; ;) {
    const n = await playing(app);
    if (n === 0) break;
    if (Date.now() >= end) throw new Error(`${app}: ${n ?? 'maybe somebody'} playing; nothing deployed, try again later`);
    console.log(`${app}: ${n ?? 'maybe somebody'} playing, waiting`);
    await sleep(30000);
  }

  const before = machines(app).map((m) => m.config?.image).find(Boolean);
  const commit = git('rev-parse', '--short=12', 'HEAD');
  console.log(`${app}: deploying ${commit}; the way back: ${FLY} deploy -a ${app} --ha=false --image ${before}`);
  try {
    show(FLY, ['deploy', '-a', app, '--remote-only', '--ha=false', '--env', `COMMIT=${commit}`], repoDir);
    const h = await health(app);
    if (h.kit !== want || h.commit !== commit) throw new Error(`live is kit ${h.kit}, commit ${h.commit}; expected ${want}, ${commit}`);
    const n = machines(app).length;
    if (n !== 1) throw new Error(`${n} machines: players would be split`);
    show('node', ['flow.js', `wss://${app}.fly.dev/`], dir);
  } catch (e) {
    console.error(`${app}: ${e.message}`);
    if (before) { console.error(`${app}: putting ${before} back`); show(FLY, ['deploy', '-a', app, '--ha=false', '--image', before], repoDir); }
    throw new Error(`${app}: deploy failed${before ? ', the previous version is back' : ''}`);
  }
  console.log(`${app}: live, kit ${want}, commit ${commit}`);
}

if (args[0] === '--all') {
  sh('git', ['fetch', '-q', 'origin', 'main'], HERE);
  if (sh('git', ['status', '--porcelain'], HERE) || sh('git', ['rev-parse', 'HEAD'], HERE) !== sh('git', ['rev-parse', 'FETCH_HEAD'], HERE)) throw new Error('this room-kit is not its origin/main: merge first, then roll out');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'room-servers-'));
  for (const s of SERVERS) {
    if ((await health(s.app)).kit === want) { console.log(`${s.app}: already kit ${want}`); continue; }
    show('git', ['clone', '-q', '--depth', '1', `https://github.com/marshellis/${s.repo}`, path.join(tmp, s.repo)]);
    await deploy(path.join(tmp, s.repo));   // the first failure stops the round: the rest keep what works
  }
  fs.rmSync(tmp, { recursive: true, force: true });
} else if (args[0]) await deploy(args[0]);
else { console.error('usage: node bin/deploy.mjs <server repo> | --all  [--wait minutes]'); process.exit(2); }
