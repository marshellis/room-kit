// The kit's own rules, on a small server that uses it the way the real ones do.
const { test, after } = require('node:test');
const fs = require('fs'), os = require('os'), path = require('path');
const { pass, badPasses, player, start, abuse, nowSec, assert } = require('../kit/try');
const { kitVersion } = require('../kit/server');
const { watchClient, limitClient } = require('../kit/colyseus');

const servers = [];
const up = async (env) => { const s = await start(env, ['node', 'test/sample-server.js']); servers.push(s); return s; };
after(() => servers.forEach((s) => s.stop()));

test('a valid pass gives its name; every bad one is a guest; health counts players', async () => {
  const s = await up();
  const good = await player(s.url, { query: { pass: pass('sample', 'Zoe') } });
  assert.equal((await good.next((m) => m.type === 'hi')).name, 'Zoe');
  for (const [why, bad] of Object.entries(badPasses('sample'))) {
    const p = await player(s.url, { query: { pass: bad } });
    assert.equal((await p.next((m) => m.type === 'hi')).name, 'Guest', why); p.ws.close(); await p.closed();
  }
  const h = await s.health();
  assert.equal(h.players, 1); assert.equal(h.kit, kitVersion());
  good.ws.close();
});

test('time runs out: timeup, then 4003; a renewed pass goes on', async () => {
  const s = await up();
  const p = await player(s.url, { query: { pass: pass('sample', 'Zoe', { exp: nowSec() + 2 }) } });
  const q = await player(s.url, { query: { pass: pass('sample', 'Ann', { exp: nowSec() + 2 }) } });
  q.say({ type: 'renew', pass: pass('sample', 'Ann') });
  await q.next((m) => m.type === 'renewed'); await p.next((m) => m.type === 'timeup');
  assert.equal(await p.closed(), 4003); assert.equal(q.code, null); q.ws.close();
});

test('nothing a browser sends stops the server', async () => abuse(await up(), { tooBig: 5000 }));

test('a full server refuses the next player, and lets them in when somebody has left', async () => {
  const s = await up({ MAX: '2' });
  const a = await player(s.url), b = await player(s.url);
  await assert.rejects(player(s.url)); a.ws.close(); await a.closed(); await player(s.url); b.ws.close();
});

test('a mistake in a handler costs that message only', async () => {
  const s = await up();
  const p = await player(s.url);
  p.say({ type: 'boom' }); p.say({ type: 'echo', n: 1 });
  assert.equal((await p.next((m) => m.type === 'echo')).n, 1); p.ws.close();
});

test('the version changes with any file of the kit', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-'));
  fs.cpSync(path.join(__dirname, '../kit'), dir, { recursive: true });
  assert.equal(kitVersion(dir), kitVersion());
  fs.appendFileSync(path.join(dir, 'pass.js'), '\n'); assert.notEqual(kitVersion(dir), kitVersion());
});

test('Colyseus: timeup with 4003, renew, and a flood', async () => {
  const fake = () => { const c = { sent: [], left: null, on: {}, send: (type, m) => c.sent.push([type, m]), leave: (code) => { c.left = code; } }; c.ref = { on: (e, f) => { c.on[e] = f; } }; return c; };
  const { identify } = require('../kit/pass');
  const who = (exp) => identify(pass('sample', 'Zoe', { exp }), { GAME_PASS_SECRET: 'test-secret-not-real' }, undefined, { room: 'sample' });
  const a = fake(), b = fake(), opts = { room: 'sample', secret: 'test-secret-not-real' };
  watchClient(a, who(nowSec() + 1), opts);
  const w = watchClient(b, who(nowSec() + 1), opts), exp = nowSec() + 60;
  assert.equal(w.renew(pass('sample', 'Zoe', { exp })), true);
  await new Promise((r) => setTimeout(r, 1200));
  assert.deepEqual([a.sent, a.left], [[['timeup', {}]], 4003]);
  assert.deepEqual([b.sent, b.left], [[['renewed', { exp }]], null]); w.stop();
  limitClient(b, 5); for (let i = 0; i < 5; i++) b.on.message(); assert.equal(b.left, null); b.on.message(); assert.equal(b.left, 4008);
});
