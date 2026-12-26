# One kit, nine servers (2026-12-26)

**The problem.** Nine room servers in nine repos each had their own copy of the pass check. Three had fallen behind: they took a pass that was
issued for another game, and could not renew one, so a child was sent away after 15 minutes with play time left. What is around the check had
drifted further: eight of the nine servers could be stopped, with everybody's game, by one odd message or address from any browser. One server
(nexus) was not running its repo's main because the deploy had failed, and nobody could see it.

**Chosen: the repos stay, the shared code is one folder with one master (this repo), and only one script deploys.**
`deploy.mjs` always puts the current kit in before it deploys, so an old kit cannot go live. Each server works out the fingerprint of the
kit files it is really running and says it in `/health`; `status.mjs` compares all nine with the master and fails on any difference. A fix is one change
here and one command. Pull requests with a different `kit/` fail.

**Turned down**
- *All servers in one repo, still nine Fly apps.* Same result for players, but four of the servers are private and five are public. A private
  common repo would have no deploys (GitHub Actions has not started jobs for our private repos since mid-December: the free minutes) and the games site's multiplayer tests
  could no longer fetch the servers; a public one would publish private code. Galaga's server also shares code with its client. And the
  children's own repos would move under them.
- *Several games in one Fly app.* The addresses are inside published games, some of them Unity builds. It would save nearly
  nothing, because a sleeping app costs nothing, and one crash would stop every game.
- *An npm package.* A pinned version in nine lock files is nine changes per fix again.
- *A robot that updates and deploys by itself.* Would need a token that can write to every repo, and would deploy to children's games unattended.

**The price.** Nine copies of `kit/` exist in git. They cannot differ on a live server without `status.mjs` saying so.

**Look again if** the servers become much more alike, or there are twenty of them.
