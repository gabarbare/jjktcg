const http = require('http'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');
const page = fs.readFileSync(path.join(__dirname, 'public', 'index.html'));
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(page);
});
const rooms = new Map(); // salons en mémoire
const wss = new WebSocketServer({ server, maxPayload: 100 * 1024 });
wss.on('connection', ws => {
  ws.subs = new Set();
  ws.on('message', raw => {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m.path !== 'string' || !/^rooms\/[A-Z0-9]{4}$/.test(m.path)) return;
    const room = rooms.get(m.path);
    const reply = o => ws.send(JSON.stringify({ id: m.id, ...o }));
    if (m.op === 'get') reply({ v: room && room.v });
    if (m.op === 'set') {
      if (!room && rooms.size >= 500) return reply({ error: true });
      rooms.set(m.path, { v: m.v, at: Date.now() });
      reply({});
      for (const c of wss.clients)
        if (c.subs.has(m.path)) c.send(JSON.stringify({ path: m.path, v: m.v }));
    }
    if (m.op === 'sub') {
      ws.subs.add(m.path);
      reply({});
      if (room) ws.send(JSON.stringify({ path: m.path, v: room.v }));
    }
    if (m.op === 'unsub') ws.subs.delete(m.path);
  });
});
setInterval(() => {
  for (const [k, r] of rooms) if (Date.now() - r.at > 2 * 3600e3) rooms.delete(k);
}, 600e3);
server.listen(process.env.PORT || 3000, () => console.log('Jeu lancé'));
