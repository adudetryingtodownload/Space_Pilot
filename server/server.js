// Space Pilot multiplayer server — no dependencies, plain Node (18+).
//   node server/server.js            (PORT env var, default 8080)
// Serves the game files from the folder above this one, and runs the WebSocket game server at /ws.
// Deploy on Render as a "Web Service": root = the game folder, build command = (none), start command = node server/server.js
//
// The server is a relay: every client flies its own ship and simulates its own NPCs. The server keeps rooms
// (hosted galaxies), relays player states ~10×/s, relays events (shots, chat, boss fights) and tracks fleets.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');

const PORT = +process.env.PORT || 8080;
const ROOT = path.join(__dirname, '..');
const TICK_MS = 100, MAX_ROOMS = 200, MAX_MSG = 64 * 1024;

// ---------------- static files ----------------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.md': 'text/plain; charset=utf-8' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (p === '/health') { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end(`ok · ${rooms.size} rooms · ${clients.size} players`); return; }
  if (p === '/' || p === '') p = '/index.html';
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT) || file.includes(path.sep + 'server' + path.sep) || path.basename(file).startsWith('.')) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
});

// ---------------- minimal WebSocket (RFC 6455: text frames, ping/pong, close) ----------------
const clients = new Map(); // id -> client
let nextId = 1;
server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key || (req.headers.upgrade || '').toLowerCase() !== 'websocket') { socket.destroy(); return; }
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  socket.setNoDelay(true);
  const c = { id: nextId++, socket, buf: Buffer.alloc(0), name: 'Pilot', room: null, fleet: null, state: null, alive: true, frag: null };
  clients.set(c.id, c);
  socket.on('data', (d) => { c.buf = Buffer.concat([c.buf, d]); if (c.buf.length > MAX_MSG * 4) return drop(c); readFrames(c); });
  socket.on('close', () => drop(c));
  socket.on('error', () => drop(c));
  send(c, { t: 'welcome', id: c.id });
});
function readFrames(c) {
  for (;;) {
    const b = c.buf; if (b.length < 2) return;
    const fin = b[0] & 0x80, op = b[0] & 0x0f, masked = b[1] & 0x80;
    let len = b[1] & 0x7f, off = 2;
    if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
    else if (len === 127) { if (b.length < 10) return; len = Number(b.readBigUInt64BE(2)); off = 10; }
    if (len > MAX_MSG) return drop(c);
    const mOff = off; if (masked) off += 4;
    if (b.length < off + len) return;
    let payload = b.subarray(off, off + len);
    if (masked) { const m = b.subarray(mOff, mOff + 4); payload = Buffer.from(payload); for (let i = 0; i < payload.length; i++) payload[i] ^= m[i & 3]; }
    c.buf = b.subarray(off + len);
    if (op === 0x8) return drop(c);
    if (op === 0x9) { raw(c, payload, 0xA); continue; }
    if (op === 0xA) { c.alive = true; continue; }
    if (op === 0x1 || op === 0x0) {
      c.frag = c.frag ? Buffer.concat([c.frag, payload]) : (op === 0x1 ? payload : null);
      if (!fin || !c.frag) continue;
      const text = c.frag.toString('utf8'); c.frag = null;
      let msg; try { msg = JSON.parse(text); } catch (e) { continue; }
      try { handle(c, msg); } catch (e) { console.error('handler error', e); }
    }
  }
}
function raw(c, payload, op = 0x1) {
  if (!c.socket.writable) return;
  const len = payload.length;
  const head = len < 126 ? Buffer.from([0x80 | op, len]) : len < 65536 ? Buffer.from([0x80 | op, 126, len >> 8, len & 255]) : (() => { const h = Buffer.alloc(10); h[0] = 0x80 | op; h[1] = 127; h.writeBigUInt64BE(BigInt(len), 2); return h; })();
  c.socket.write(Buffer.concat([head, payload]));
}
const send = (c, obj) => raw(c, Buffer.from(JSON.stringify(obj)));
function drop(c) {
  if (!clients.has(c.id)) return;
  clients.delete(c.id);
  leaveRoom(c);
  try { c.socket.destroy(); } catch (e) {}
}
setInterval(() => { // keepalive: ping everyone, drop the silent
  for (const c of clients.values()) { if (!c.alive) { drop(c); continue; } c.alive = false; raw(c, Buffer.alloc(0), 0x9); }
}, 25000);

// ---------------- rooms (hosted galaxies) ----------------
const rooms = new Map(); // code -> room
const WORDS = ['NEBULA', 'COMET', 'ORBIT', 'QUASAR', 'PULSAR', 'NOVA', 'ZENITH', 'VORTEX', 'AURORA', 'ECLIPSE', 'METEOR', 'GALAXY', 'PHOTON', 'STELLAR'];
function newCode() { for (;;) { const c = WORDS[(Math.random() * WORDS.length) | 0] + '-' + (10 + ((Math.random() * 90) | 0)); if (!rooms.has(c)) return c; } }
const clean = (s, n) => String(s == null ? '' : s).replace(/[<>]/g, '').slice(0, n);
const pub = (c) => ({ id: c.id, name: c.name, look: c.look, model: c.model, level: c.level });
function roomInfo(r) { return { code: r.code, name: r.name, seed: r.seed, max: r.max, players: r.members.size, host: r.hostName, locked: !!r.pass, vis: r.vis, pvp: r.pvp }; }
function toRoom(r, obj, except) { const s = Buffer.from(JSON.stringify(obj)); for (const m of r.members) if (m !== except) raw(m, s); }
function joinRoom(c, r) {
  leaveRoom(c);
  r.members.add(c); c.room = r;
  send(c, { t: 'joined', room: roomInfo(r), you: c.id, players: [...r.members].filter((m) => m !== c).map(pub) });
  toRoom(r, { t: 'peer-join', p: pub(c) }, c);
}
function leaveRoom(c) {
  const r = c.room; if (!r) return;
  leaveFleet(c);
  r.members.delete(c); c.room = null;
  toRoom(r, { t: 'peer-leave', id: c.id });
  if (!r.members.size) rooms.delete(r.code);
  else if (r.host === c) { r.host = [...r.members][0]; r.hostName = r.host.name; toRoom(r, { t: 'host-changed', id: r.host.id, name: r.hostName }); }
}

// ---------------- fleets (groups of players inside a room) ----------------
let nextFleet = 1;
function fleetMsg(f) { return { t: 'fleet', fleet: { id: f.id, leader: f.leader.id, members: [...f.members].map((m) => m.id) } }; }
function sendFleet(f) { const m = fleetMsg(f); for (const x of f.members) send(x, m); }
function leaveFleet(c) {
  const f = c.fleet; if (!f) return;
  f.members.delete(c); c.fleet = null;
  send(c, { t: 'fleet', fleet: null });
  if (f.members.size < 2) { for (const m of f.members) { m.fleet = null; send(m, { t: 'fleet', fleet: null }); } return; }
  if (f.leader === c) f.leader = [...f.members][0];
  sendFleet(f);
}

// ---------------- messages ----------------
function handle(c, m) {
  switch (m.t) {
    case 'hello': c.name = clean(m.name, 24) || 'Pilot'; c.look = m.look; c.model = clean(m.model, 16); c.level = m.level | 0; return;
    case 'list': send(c, { t: 'list', rooms: [...rooms.values()].filter((r) => r.vis === 'public').map(roomInfo) }); return;
    case 'peek': { const r = rooms.get(clean(m.code, 20).toUpperCase()); send(c, r ? { t: 'peek', room: roomInfo(r) } : { t: 'error', msg: 'No galaxy with that code.' }); return; }
    case 'host': {
      if (rooms.size >= MAX_ROOMS) { send(c, { t: 'error', msg: 'The server is full right now.' }); return; }
      const r = { code: newCode(), name: clean(m.name, 40) || `${c.name}'s galaxy`, seed: m.seed | 0 || 1337, max: Math.max(2, Math.min(16, m.max | 0 || 8)),
        vis: ['public', 'friends', 'private'].includes(m.vis) ? m.vis : 'public', pass: clean(m.pass, 40), pvp: !!m.pvp, host: c, hostName: c.name, members: new Set() };
      rooms.set(r.code, r); joinRoom(c, r); return;
    }
    case 'join': {
      const r = rooms.get(clean(m.code, 20).toUpperCase());
      if (!r) { send(c, { t: 'error', msg: 'No galaxy with that code. It may have closed.' }); return; }
      if (r.pass && m.pass !== r.pass) { send(c, { t: 'error', msg: 'Wrong password.' }); return; }
      if (r.members.size >= r.max) { send(c, { t: 'error', msg: 'That galaxy is full.' }); return; }
      joinRoom(c, r); return;
    }
    case 'leave': leaveRoom(c); return;
    case 'state': c.state = m.s; return; // relayed by the tick below
    case 'chat': if (c.room) toRoom(c.room, { t: 'chat', from: c.id, name: c.name, text: clean(m.text, 200) }); return;
    case 'ev': { // gameplay events: to the whole room, or just your fleet
      if (!c.room) return;
      const out = { t: 'ev', from: c.id, e: m.e };
      if (m.scope === 'fleet') { if (c.fleet) { const s = Buffer.from(JSON.stringify(out)); for (const x of c.fleet.members) if (x !== c) raw(x, s); } }
      else if (m.to) { const x = clients.get(m.to | 0); if (x && x.room === c.room) send(x, out); }
      else toRoom(c.room, out, c);
      return;
    }
    case 'fleet-invite': {
      const x = clients.get(m.to | 0); if (!x || x.room !== c.room || x === c) return;
      if (c.fleet && c.fleet.leader !== c) { send(c, { t: 'error', msg: 'Only your fleet leader can invite pilots.' }); return; }
      if (c.fleet && c.fleet.members.size >= 4) { send(c, { t: 'error', msg: 'Your fleet is full (4 pilots).' }); return; }
      x.invite = c.id; send(x, { t: 'fleet-invited', from: c.id, name: c.name }); return;
    }
    case 'fleet-accept': {
      const x = clients.get(m.from | 0); if (!x || x.room !== c.room || c.invite !== x.id) return;
      c.invite = null; leaveFleet(c);
      let f = x.fleet; if (!f) { f = { id: nextFleet++, leader: x, members: new Set([x]) }; x.fleet = f; }
      if (f.members.size >= 4) { send(c, { t: 'error', msg: 'That fleet is full.' }); return; }
      f.members.add(c); c.fleet = f; sendFleet(f); return;
    }
    case 'fleet-leave': leaveFleet(c); return;
  }
}

// relay player states ~10×/s
setInterval(() => {
  for (const r of rooms.values()) {
    const list = [...r.members].filter((m) => m.state).map((m) => [m.id, m.state]);
    if (!list.length) continue;
    for (const m of r.members) { const others = list.filter(([id]) => id !== m.id); if (others.length) send(m, { t: 'states', list: others }); }
  }
}, TICK_MS);

server.listen(PORT, () => console.log(`Space Pilot server on http://localhost:${PORT}  (WebSocket at /ws)`));
