# room-kit

The shared part of the Marshellis games' room servers (small Node apps on Fly.io, one repo each, listed in
[`servers.json`](servers.json)), and the one way to deploy them. Why it is built like this: [DECISION.md](DECISION.md).

| Here | What |
|---|---|
| `kit/` | The files every server has as its own `kit/` folder. **Change them only here.** |
| `kit/pass.js` | The game pass: who is this player, for which room, until when; renew; `timeup` + close 4003. **The master copy** |
| `kit/server.js` | For plain `ws` servers: broken addresses, socket errors and odd messages never stop the server; heartbeat; flood limit (close 4008); at most 400 people; `/health` |
| `kit/colyseus.js` | The same for a Colyseus room |
| `kit/try.js` | Pretend players for tests: good and bad passes, `abuse()`, and `live()` for the check after a deploy |
| `bin/deploy.mjs` | Deploy one server, or `--all` that are behind |
| `bin/status.mjs` | Ask every live server which kit and commit it runs. Fails when one is behind |
| `test/sample-server.js` | The smallest server that does it right: copy it for a new game |

## Change something in the kit
1. Change `kit/` here, `npm test`, merge to main.
2. `node bin/deploy.mjs --all`. For each server, one at a time: new kit in, its tests, wait until nobody is playing, commit, deploy, play
   its `flow.js` against the live server, and back to the previous version if that fails. The first failure stops the round.
3. `node bin/status.mjs` must say all are on the kit.

`FLYCTL` names the flyctl command (Bailey: `FLYCTL=<bailey repo>/bin/bailey-fly`).

## Change one server
Merge to its main. Its workflow (`uses: marshellis/room-kit/.github/workflows/server.yml@main`) runs the same `deploy.mjs`. A private repo
has no GitHub Actions when the month's free minutes are used up: then run `node bin/deploy.mjs <checkout>` yourself. Never deploy with a bare
`flyctl deploy`: `status.mjs` shows `commit ?` when somebody did.

## A new server
Copy `test/sample-server.js` (as `server.js`), run `node bin/sync.mjs <folder>`, and write a `flow.js`: two players connect, meet, see each other and leave,
in a room of their own (`if (require.main === module) live(flow)`). Its test runs that flow, `badPasses()` and `abuse()`; copy from
`hide-and-seek-server`. The Dockerfile must `COPY kit/ ./kit/`. Add it to `servers.json`. Fly: one machine, `auto_stop_machines`, the
`GAME_PASS_SECRET` secret; `/health` answers `health(<players connected>)`.

Rules that must not change, because published games rely on them: the addresses `wss://<app>.fly.dev`, close codes 4001 (pass required) and
4003 (time is up), `timeup` / `renew` / `renewed`, and guests are let in.
