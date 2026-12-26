// The smallest room server: a template to copy for a new game, and what the kit's tests run.
const http = require('http');
const { WebSocketServer } = require('ws');
const { identify, watchPass } = require('../kit/pass');            // in a server: ./kit/pass
const { health, queryOf, send, protect, listen } = require('../kit/server');

const ROOM = 'sample';   // the room name the game asks mg.getPass() for
const server = http.createServer((req, res) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(health(wss.clients.size))); });
const wss = new WebSocketServer({ server, maxPayload: 4096 });
protect(wss, { max: Number(process.env.MAX) || undefined });
wss.on('connection', (ws, req) => {
  const who = identify(queryOf(req).get('pass'), process.env, undefined, { room: ROOM });
  if (!who) return ws.close(4001, 'pass required');
  const watch = watchPass(ws, who, { room: ROOM, secret: process.env.GAME_PASS_SECRET });
  listen(ws, {}, (m) => {
    if (m.type === 'renew') return watch.renew(m.pass);
    if (m.type === 'echo') send(ws, m);
    if (m.type === 'boom') m.no.such.thing();
  });
  send(ws, { type: 'hi', name: who.verified ? who.name : 'Guest' });   // a real game: "Guest 123", never a name somebody typed
});
server.listen(process.env.PORT || 8080);
