'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const { Game, RULE_DEFS, VARIANTS, defaultRules, sanitizeRule } = require('./engine');
const { botAction } = require('./bot');

let PORT = Number(process.env.PORT) || 3000;
const PUB = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

const server = http.createServer((req, res) => {
  let url = decodeURIComponent((req.url || '/').split('?')[0]);
  if (url === '/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain', 'Access-Control-Allow-Origin': '*' }); return res.end('ok'); }
  if (url === '/') url = '/index.html';
  const file = path.normalize(path.join(PUB, url));
  if (!file.startsWith(PUB)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server });
wss.on('error', () => {}); // port errors are handled in start()
// keep connections alive through proxies (Render closes idle sockets)
setInterval(() => { for (const c of wss.clients) { try { c.ping(); } catch (e) { /* ignore */ } } }, 25000);
const rooms = new Map();
const uid = () => crypto.randomBytes(4).toString('hex');
const cleanName = (s) => String(s || '').replace(/[<>&"']/g, '').trim().slice(0, 20) || 'Player';
const MAX_PLAYERS = 10;
function lanUrls() {
  const out = [];
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) for (const n of nets[name]) if (n.family === 'IPv4' && !n.internal) out.push(`http://${n.address}:${PORT}`);
  return out;
}

function newCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  for (;;) {
    let c = '';
    for (let i = 0; i < 4; i++) c += letters[Math.floor(Math.random() * letters.length)];
    if (!rooms.has(c)) return c;
  }
}
const send = (ws, o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };

class Room {
  constructor(code) {
    this.code = code;
    this.players = []; // {id, name, token, ws, bot}
    this.hostId = null;
    this.variant = 'standard';
    this.rules = defaultRules('standard');
    this.game = null;
    this.timer = null;
    this.idleSince = null;
  }
  humans() { return this.players.filter((p) => !p.bot); }
  seat(id) { return this.game ? this.game.players.findIndex((p) => p.id === id) : -1; }
  payload(p) {
    return {
      t: 'room', code: this.code, me: p.id, hostId: this.hostId, variant: this.variant, rules: this.rules,
      players: this.players.map((x) => ({ id: x.id, name: x.name, bot: x.bot, level: x.level, connected: x.bot || !!(x.ws && x.ws.readyState === 1) })),
      game: this.game ? this.game.view(this.seat(p.id)) : null,
    };
  }
  broadcast() {
    for (const p of this.players) if (p.ws) send(p.ws, this.payload(p));
    this.schedule();
  }
  schedule() {
    clearTimeout(this.timer);
    const g = this.game;
    if (!g || g.phase !== 'play') return;
    const actor = g.await ? g.await.player : g.cur;
    if (!g.players[actor] || !g.players[actor].bot) return;
    this.timer = setTimeout(() => {
      if (!this.game || this.game.phase !== 'play') return;
      const a = botAction(this.game, actor);
      if (a) this.game.act(actor, a);
      this.broadcast();
    }, 900 + Math.random() * 700);
  }
  addPlayer(name, ws, bot) {
    const p = { id: uid(), name: cleanName(name), token: uid() + uid(), ws, bot: !!bot };
    this.players.push(p);
    if (!this.hostId && !bot) this.hostId = p.id;
    return p;
  }
  removePlayer(id) {
    this.players = this.players.filter((p) => p.id !== id);
    if (this.hostId === id) {
      const h = this.humans()[0];
      this.hostId = h ? h.id : null;
    }
  }
}

function uniqueName(room, name) {
  let n = cleanName(name), k = 2;
  const base = n;
  while (room.players.some((p) => p.name === n)) n = `${base} ${k++}`.slice(0, 18);
  return n;
}

wss.on('connection', (ws) => {
  let room = null, me = null;
  ws.on('message', (raw) => {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    try { handle(m); } catch (e) { console.error(e); send(ws, { t: 'error', msg: 'Server error: ' + e.message }); }
  });
  ws.on('close', () => {
    if (!room || !me) return;
    if (me.ws === ws) me.ws = null;
    const r = room, p = me;
    if (!r.game) {
      setTimeout(() => {
        if (!p.ws && r.players.includes(p) && !r.game) { r.removePlayer(p.id); if (!r.humans().length) rooms.delete(r.code); else r.broadcast(); }
      }, 30000);
    }
    r.broadcast();
    if (!r.humans().some((x) => x.ws)) r.idleSince = Date.now();
  });

  function err(msg) { send(ws, { t: 'error', msg }); }
  function isHost() { return room && me && room.hostId === me.id; }

  function handle(m) {
    switch (m.t) {
      case 'create': {
        const code = newCode();
        room = new Room(code);
        rooms.set(code, room);
        me = room.addPlayer(m.name, ws, false);
        send(ws, { t: 'joined', code, id: me.id, token: me.token, ruleDefs: RULE_DEFS, variants: VARIANTS, lan: lanUrls() });
        room.broadcast();
        return;
      }
      case 'join': {
        const r = rooms.get(String(m.code || '').toUpperCase().trim());
        if (!r) return err('Room not found. Check the code.');
        if (r.game) return err('That game has already started.');
        if (r.players.length >= MAX_PLAYERS) return err('Room is full.');
        room = r;
        me = room.addPlayer(uniqueName(room, m.name), ws, false);
        send(ws, { t: 'joined', code: room.code, id: me.id, token: me.token, ruleDefs: RULE_DEFS, variants: VARIANTS, lan: lanUrls() });
        room.broadcast();
        return;
      }
      case 'rejoin': {
        const r = rooms.get(String(m.code || '').toUpperCase());
        const p = r && r.players.find((x) => x.token === m.token && !x.bot);
        if (!p) return send(ws, { t: 'rejoinFailed' });
        room = r; me = p; me.ws = ws; r.idleSince = null;
        send(ws, { t: 'joined', code: r.code, id: me.id, token: me.token, ruleDefs: RULE_DEFS, variants: VARIANTS, lan: lanUrls() });
        r.broadcast();
        return;
      }
    }
    if (!room || !me) return err('Not in a room');
    switch (m.t) {
      case 'setVariant':
        if (!isHost() || room.game || !VARIANTS[m.variant]) return;
        room.variant = m.variant;
        room.rules = defaultRules(m.variant);
        return room.broadcast();
      case 'setRule': {
        if (!isHost() || room.game) return;
        const v = sanitizeRule(m.key, m.value);
        if (v === undefined) return;
        room.rules[m.key] = v;
        return room.broadcast();
      }
      case 'resetRules':
        if (!isHost() || room.game) return;
        room.rules = defaultRules(room.variant);
        return room.broadcast();
      case 'addBot': {
        if (!isHost() || room.game) return;
        if (room.players.length >= MAX_PLAYERS) return err('Room is full.');
        const names = ['Robo', 'Chip', 'Byte', 'Pixel', 'Nova', 'Sparky', 'Turbo', 'Echo', 'Zed'];
        const level = ['noob', 'mid', 'pro'].includes(m.level) ? m.level : 'mid';
        const tag = { noob: 'Noob', mid: 'Mid', pro: 'Pro' }[level];
        const nm = uniqueName(room, `Bot ${names[room.players.filter((x) => x.bot).length % names.length]} (${tag})`);
        room.addPlayer(nm, null, true).level = level;
        return room.broadcast();
      }
      case 'kick': {
        if (!isHost()) return;
        const t = room.players.find((x) => x.id === m.id);
        if (!t || t.id === me.id) return;
        if (room.game) { // mid-game: remove the human, a bot takes over the seat so the game continues
          const seat = room.seat(t.id);
          if (t.bot || seat < 0) return;
          if (t.ws) send(t.ws, { t: 'kicked' });
          t.bot = true; t.ws = null; t.token = uid() + uid();
          room.game.players[seat].bot = true;
          room.game.say(`${t.name} was removed by the host (a bot takes over).`);
          return room.broadcast();
        }
        if (t.ws) { send(t.ws, { t: 'kicked' }); }
        room.removePlayer(t.id);
        return room.broadcast();
      }
      case 'botify': {
        if (!isHost() || !room.game) return;
        const t = room.players.find((x) => x.id === m.id);
        const seat = room.seat(m.id);
        if (!t || t.bot || seat < 0 || t.ws) return;
        t.bot = true;
        room.game.players[seat].bot = true;
        return room.broadcast();
      }
      case 'start': {
        if (!isHost() || room.game) return;
        if (room.players.length < 2) return err('Need at least 2 players (add a bot!).');
        room.game = new Game(room.variant, room.rules, room.players.map((p) => ({ id: p.id, name: p.name, bot: p.bot, level: p.level })));
        room.game.startRound();
        return room.broadcast();
      }
      case 'next': {
        if (!isHost() || !room.game) return;
        const r = room.game.nextRound();
        if (r.error) return err(r.error);
        return room.broadcast();
      }
      case 'toLobby':
        if (!isHost() || !room.game) return;
        room.game = null;
        room.players = room.players.filter((p) => p.bot || p.ws);
        return room.broadcast();
      case 'leave': {
        const r = room, p = me;
        room = null; me = null;
        if (!r.game) { r.removePlayer(p.id); }
        else {
          const seat = r.seat(p.id);
          p.bot = true; p.ws = null;
          if (seat >= 0) r.game.players[seat].bot = true;
          if (r.hostId === p.id) { const h = r.humans().find((x) => x.ws); if (h) r.hostId = h.id; }
        }
        if (!r.humans().some((x) => x.ws)) rooms.delete(r.code); else r.broadcast();
        return;
      }
      case 'act': {
        if (!room.game) return;
        const seat = room.seat(me.id);
        if (seat < 0) return err('You are not in this game');
        const a = m.action || {};
        const res = room.game.act(seat, a);
        if (res.error) err(res.error);
        return room.broadcast();
      }
    }
  }
});

// Drop rooms nobody is connected to for a while.
setInterval(() => {
  for (const [code, r] of rooms) {
    if (!r.humans().some((x) => x.ws)) {
      if (!r.idleSince) r.idleSince = Date.now();
      if (Date.now() - r.idleSince > 10 * 60 * 1000) { clearTimeout(r.timer); rooms.delete(code); }
    }
  }
}, 60000);

let announced = false;
function start(tries) {
  server.once('error', (e) => {
    if (e.code === 'EADDRINUSE' && tries < 20) {
      console.log(`  Port ${PORT} is busy, trying ${PORT + 1}...`);
      PORT++;
      start(tries + 1);
    } else { console.error(e); process.exit(1); }
  });
  server.listen(PORT, '0.0.0.0', () => {
    if (announced) return;
    announced = true;
    console.log('\n  UNO LAN is running!\n');
    console.log(`  On this computer:  http://localhost:${PORT}`);
    for (const u of lanUrls()) console.log(`  On your WiFi:      ${u}`);
    if (process.env.UNO_OPEN) {
      const url = `http://localhost:${PORT}`;
      const cmd = process.platform === 'win32' ? `start "" ${url}` : process.platform === 'darwin' ? `open ${url}` : `xdg-open ${url}`;
      require('child_process').exec(cmd, () => {});
    }
    console.log('\n  Everyone on the same WiFi opens the "On your WiFi" address in their browser.\n');
  });
}
start(0);
