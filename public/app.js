'use strict';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const COLORHEX = { red: '#e53935', yellow: '#f9c80e', green: '#2e9e4f', blue: '#1e78d6', pink: '#ec4899', teal: '#14b8a6', orange: '#f97316', purple: '#8b5cf6' };
const VNAMES = { standard: 'UNO Classic', flip: 'UNO Flip', nomercy: "UNO No Mercy" };
const VSUB = { standard: '2–10 players · 108/112 cards', flip: 'Light & Dark sides · Flip cards', nomercy: 'Brutal stacking · 7-0 · Mercy rule' };

let botLevel = 'mid';
let ws, S = null, ruleDefs = [], lan = [], myId = null, modalState = null, showLog = false;
let session = null;
try { session = JSON.parse(localStorage.getItem('uno.session') || 'null'); } catch (e) { session = null; }
const savedName = () => localStorage.getItem('uno.name') || '';


// ---------------- prefs, sound, effects ----------------
let muted = localStorage.getItem('uno.mute') === '1';
let cbMode = localStorage.getItem('uno.cb') === '1';
document.body.classList.toggle('cb', cbMode);
let actx;
function beep(freq, dur = 0.08, type = 'sine', vol = 0.07, delay = 0) {
  if (muted) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.value = freq; o.connect(g); g.connect(actx.destination);
    const t = actx.currentTime + delay;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.start(t); o.stop(t + dur);
  } catch (e) { /* audio not available */ }
}
const sfx = {
  play: () => beep(520, 0.07, 'triangle', 0.09),
  draw: () => { beep(260, 0.09, 'sawtooth', 0.05); beep(210, 0.1, 'sawtooth', 0.05, 0.08); },
  turn: () => { beep(660, 0.1, 'sine', 0.09); beep(880, 0.16, 'sine', 0.09, 0.11); },
  uno: () => { beep(784, 0.1); beep(988, 0.1, 'sine', 0.08, 0.1); beep(1175, 0.22, 'sine', 0.08, 0.2); },
  bad: () => beep(150, 0.28, 'square', 0.05),
  win: () => [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.18, 'triangle', 0.09, i * 0.14)),
};
function showFlash(text) {
  const d = document.createElement('div');
  d.className = 'flash'; d.textContent = text;
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 1300);
}
const FLASHES = [
  [/Skip Everyone|Everyone else is skipped/, 'SKIP ALL'], [/Direction reversed/, 'REVERSE ⇄'], [/FLIP!/, 'FLIP! ⟲'],
  [/played [A-Za-z ]*Skip$/, 'SKIP ⊘'], [/draws (\d+) and loses a turn/, null], [/until \w+ and loses a turn/, 'DRAW COLOR'],
  [/swaps hands|passes their hand/, 'SWAP!'], [/shuffled together/, 'SHUFFLE!'], [/JUMPS IN/, 'JUMP IN!'],
  [/Challenge (succeeded|failed)/, 'CHALLENGE!'], [/caught/, 'CAUGHT! 🎯'], [/Mercy rule/, 'MERCY! 💀'], [/: UNO!$/, 'UNO!'],
];
let prevN = null, prevRound = null, prevMine = false, prevTopSig = '';
function handleEvents(G, myTurnNow) {
  const n = G.logN;
  if (prevN === null || G.round !== prevRound) { prevN = n; prevRound = G.round; prevMine = myTurnNow; return; }
  if (n > prevN) {
    const fresh = G.log.slice(-Math.min(n - prevN, G.log.length));
    prevN = n;
    let flash = null, snd = null;
    for (const l of fresh) {
      for (const [re, txt] of FLASHES) {
        const m = l.match(re);
        if (m) flash = txt === null ? '+' + m[1] : txt;
      }
      if (/ played /.test(l)) snd = snd || 'play';
      if (/ draws \d+/.test(l)) snd = 'draw';
      if (/: UNO!$/.test(l)) snd = 'uno';
      if (/caught|Mercy|Challenge/.test(l)) snd = 'bad';
      if (/wins the round|WINS THE GAME/.test(l)) snd = 'win';
    }
    if (flash) showFlash(flash);
    if (snd) sfx[snd]();
  }
  if (myTurnNow && !prevMine) { setTimeout(sfx.turn, 250); if (navigator.vibrate) navigator.vibrate(120); }
  prevMine = myTurnNow;
}
const hue = (s) => { let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };
const avatar = (name, cls = '') => `<span class="av ${cls}" style="background:hsl(${hue(name)} 55% 42%)">${esc(name.trim()[0] || '?').toUpperCase()}</span>`;
const CBL = { red: 'R', yellow: 'Y', green: 'G', blue: 'B', pink: 'P', teal: 'T', orange: 'O', purple: 'V' };
function copyText(text) {
  const done = () => toast('Copied!');
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).then(done, () => toast('Press Ctrl+C to copy'));
  const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select();
  try { document.execCommand('copy'); done(); } catch (e) { toast('Press Ctrl+C to copy'); }
  t.remove();
}
let viewMode = localStorage.getItem('uno.view') || '3d';
const use3D = () => viewMode === '3d' && !!window.Room3D && window.Room3D.ok && window.Room3D.supported();
const openGroups = new Set(['Stacking', 'Winning']);

// squeeze the hand into one row (no horizontal scroll) by overlapping cards when there are many
function fitHand() {
  const h = document.getElementById('hand');
  if (!h) return;
  const cs = [...h.children], n = cs.length;
  cs.forEach((c, i) => { c.style.marginLeft = ''; c.style.zIndex = i; });
  if (n < 2) return;
  const cw = cs[0].offsetWidth, gap = 6, avail = h.clientWidth - 14;
  if (n * cw + (n - 1) * gap <= avail) return;
  const step = Math.max(14, (avail - cw) / (n - 1));
  cs.forEach((c, i) => { if (i) c.style.marginLeft = (step - cw - gap) + 'px'; });
}
addEventListener('resize', fitHand);

// ---------------- networking ----------------
function connect() {
  const srv = (window.UNO_SERVER || '').replace(/\/+$/, '');
  ws = new WebSocket(srv ? srv.replace(/^http/, 'ws') : (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
  ws.onopen = () => { $('#conn').classList.add('hidden'); if (session) send({ t: 'rejoin', code: session.code, token: session.token }); };
  ws.onclose = () => { $('#conn').classList.remove('hidden'); setTimeout(connect, 1500); };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.t === 'joined') {
      ruleDefs = m.ruleDefs; lan = m.lan || []; myId = m.id;
      session = { code: m.code, token: m.token };
      localStorage.setItem('uno.session', JSON.stringify(session));
      history.replaceState(null, '', '?room=' + m.code);
    } else if (m.t === 'room') { S = m; render(); }
    else if (m.t === 'error') toast(m.msg);
    else if (m.t === 'rejoinFailed' || m.t === 'kicked') {
      session = null; S = null; localStorage.removeItem('uno.session'); history.replaceState(null, '', location.pathname);
      if (m.t === 'kicked') toast('You were removed from the room.');
      render();
    }
  };
}
function send(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); }
const act = (a) => send({ t: 'act', action: a });
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 2600); }

// ---------------- cards ----------------
function sym(f) {
  switch (f.t) {
    case 'num': return { big: String(f.n), cn: String(f.n), label: '' };
    case 'skip': return { big: '⊘', cn: '⊘', label: 'SKIP' };
    case 'reverse': return { big: '⇄', cn: '⇄', label: 'REVERSE' };
    case 'draw': return { big: '+' + f.d, cn: '+' + f.d, label: 'DRAW' };
    case 'wild': return { big: 'W', cn: 'W', label: 'WILD' };
    case 'wilddraw': return { big: '+' + f.d, cn: '+' + f.d, label: 'WILD DRAW' };
    case 'flip': return { big: '⟲', cn: '⟲', label: 'FLIP' };
    case 'skipall': return { big: '⊘⊘', cn: '⊘⊘', label: 'SKIP ALL', sm: true };
    case 'wildcolor': return { big: '+?', cn: '+?', label: 'DRAW COLOR' };
    case 'discardall': return { big: '✕', cn: '✕', label: 'DISCARD ALL' };
    case 'wildrev4': return { big: '⇄+4', cn: '+4', label: 'WILD REV', sm: true };
    case 'roulette': return { big: '🎰', cn: '?', label: 'ROULETTE', sm: true };
    case 'shuffle': return { big: '🔀', cn: '🔀', label: 'SHUFFLE', sm: true };
  }
  return { big: '?', cn: '?', label: '' };
}
function logHtml(s) {
  return esc(s).replace(/\b(red|yellow|green|blue|pink|teal|orange|purple)\b/gi, (m) => `<b class="lc" style="background:${COLORHEX[m.toLowerCase()]};${/yellow/i.test(m) ? 'color:#222' : ''}">${m}</b>`);
}
function tinyHtml(f) {
  if (!f) return '<div class="tinyempty">—</div>';
  const s = sym(f);
  const col = f.c === 'wild' && f.chosen ? `<span class="chosen" style="background:${COLORHEX[f.chosen]}"></span>` : '';
  return `<div class="card tiny c-${f.c}"><div class="mid">${s.big}</div>${col}</div>`;
}
function cardHtml(f, extra = '', id = '') {
  const s = sym(f);
  return `<div class="card c-${f.c} ${extra}" ${id !== '' ? `data-id="${id}"` : ''}><span class="cn tl">${s.cn}</span>${f.c !== 'wild' ? `<span class="cbl">${CBL[f.c]}</span>` : ''}<div class="mid ${s.sm ? 'sm' : ''}">${s.big}${s.label ? `<small>${s.label}</small>` : ''}</div><span class="cn br">${s.cn}</span></div>`;
}
const backHtml = (cls = '') => `<div class="card c-back ${cls}"></div>`;
const colorOrder = ['red', 'yellow', 'green', 'blue', 'pink', 'teal', 'orange', 'purple', 'wild'];
function sortHand(h) {
  return h.slice().sort((a, b) => colorOrder.indexOf(a.f.c) - colorOrder.indexOf(b.f.c) || (a.f.t === 'num' ? a.f.n : 20 + (a.f.d || 0)) - (b.f.t === 'num' ? b.f.n : 20 + (b.f.d || 0)) || a.f.t.localeCompare(b.f.t));
}

// ---------------- render ----------------
function render() {
  const G = S && S.game;
  document.body.classList.toggle('dark', !!(G && G.side === 1));
  const app = $('#app');
  if (!G) { if (window.Room3D) window.Room3D.show(false); document.body.classList.remove('three'); }
  if (!S) return renderHome(app);
  if (!G) return renderLobby(app);
  renderGame(app, G);
}

function renderHome(app) {
  closeModal();
  const prefill = new URLSearchParams(location.search).get('room') || '';
  app.innerHTML = `<div class="screen">
    <div class="logo"><span class="r">U</span><span class="y">N</span><span class="g">O</span> <span class="b">LAN</span></div>
    <div class="sub">Play UNO, UNO Flip and UNO No Mercy on your WiFi</div>
    <div class="card-panel">
      <label>Your name</label>
      <input type="text" id="name" maxlength="16" placeholder="Enter your name" value="${esc(savedName())}">
    </div>
    <div class="card-panel">
      <h3>Host a game</h3>
      <button class="primary" id="create">Create room</button>
    </div>
    <div class="card-panel">
      <h3>Join a game</h3>
      <div class="row"><input type="text" id="code" class="grow" maxlength="4" placeholder="ROOM CODE" style="text-transform:uppercase;letter-spacing:4px;font-weight:800" value="${esc(prefill)}"><button id="join">Join</button></div>
    </div>
  </div>`;
  const nm = () => { const v = $('#name').value.trim(); if (!v) { toast('Enter your name first'); return null; } localStorage.setItem('uno.name', v); return v; };
  $('#create').onclick = () => { const n = nm(); if (n) send({ t: 'create', name: n }); };
  $('#join').onclick = () => { const n = nm(); if (n) send({ t: 'join', code: $('#code').value, name: n }); };
  $('#code').onkeydown = (e) => { if (e.key === 'Enter') $('#join').click(); };
}

function renderLobby(app) {
  closeModal();
  const host = S.hostId === S.me;
  const prev = app.querySelector('.screen')?.scrollTop;
  const isLocal = /^(localhost|127\.|\[::1\])/.test(location.hostname);
  const shareUrl = (isLocal && lan.length ? lan[0] : location.origin) + '/?room=' + S.code;
  let groups = {};
  for (const d of ruleDefs) if (d.variants.includes(S.variant)) (groups[d.group] = groups[d.group] || []).push(d);
  const defaults = (d) => d.defaults[S.variant];
  const rulesHtml = Object.entries(groups).map(([g, defs]) => `<details class="rg" data-g="${g}" ${openGroups.has(g) ? 'open' : ''}><summary>${g} <span class="pill">${defs.filter((d) => S.rules[d.key] !== d.defaults[S.variant]).length ? defs.filter((d) => S.rules[d.key] !== d.defaults[S.variant]).length + ' changed' : 'official'}</span></summary>${defs.map((d) => {
    const val = S.rules[d.key];
    const changed = val !== defaults(d);
    const ctl = d.type === 'bool'
      ? `<label class="sw"><input type="checkbox" data-k="${d.key}" ${val ? 'checked' : ''} ${host ? '' : 'disabled'}><i></i></label>`
      : `<input class="num" type="number" data-k="${d.key}" min="${d.min}" max="${d.max}" step="${d.step || 1}" value="${val}" ${host ? '' : 'disabled'}>`;
    return `<div class="rule"><div class="t"><b>${esc(d.label)} ${changed ? '<span class="def">(changed)</span>' : ''}</b><small>${esc(d.desc)}</small></div>${ctl}</div>`;
  }).join('')}</details>`).join('');

  app.innerHTML = `<div class="screen">
    <div class="card-panel row" style="justify-content:space-between">
      <div><div style="color:var(--muted);font-size:13px">Room code</div><div class="code">${S.code}</div></div>
      <div class="grow" style="min-width:220px"><div style="color:var(--muted);font-size:13px">Friends open this on the same WiFi</div>
        <div class="row"><input type="text" class="grow" readonly value="${esc(shareUrl)}" onclick="this.select()"><button class="small" id="copy">Copy</button></div></div>
      <button class="ghost small" id="leave">Leave</button>
    </div>
    <div class="card-panel"><h3>Players (${S.players.length}/10)</h3>
      <div class="plist">${S.players.map((p) => `<div class="pl"><span class="dot ${p.connected ? '' : 'off'}"></span>${avatar(p.name)}<span class="nm">${esc(p.name)}${p.id === S.hostId ? '<span class="pill">host</span>' : ''}${p.bot ? '<span class="pill">bot</span>' : ''}${p.id === S.me ? '<span class="pill">you</span>' : ''}</span>${host && p.id !== S.me ? `<button class="small ghost" data-kick="${p.id}">✕</button>` : ''}</div>`).join('')}</div>
      ${host ? `<div class="row" style="margin-top:10px"><select id="botlvl" style="margin-right:6px">${[['noob', 'Noob'], ['mid', 'Intermediate'], ['pro', 'Pro']].map(([v, l]) => `<option value="${v}" ${botLevel === v ? 'selected' : ''}>${l}</option>`).join('')}</select><button class="small" id="addbot">+ Add bot</button></div>` : ''}
    </div>
    <div class="card-panel"><h3>Game</h3>
      <div class="vsel">${Object.keys(VNAMES).map((v) => `<div class="vopt ${S.variant === v ? 'sel' : ''}" data-v="${v}"><b>${VNAMES[v]}</b><small>${VSUB[v]}</small></div>`).join('')}</div>
    </div>
    <div class="card-panel"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Rules & toggles</h3>${host ? '<button class="small ghost" id="reset">Reset to official</button>' : '<span style="color:var(--muted);font-size:12px">Only the host can change rules</span>'}</div>
      <div style="color:var(--muted);font-size:12.5px;margin-top:4px">Defaults follow the official Mattel rules for the selected game. Flip any switch to house-rule it.</div>
      ${rulesHtml}</div>
    ${host ? '<button class="primary" id="start" style="width:100%;font-size:20px;padding:16px">Start game</button>' : '<div class="sub">Waiting for the host to start…</div>'}
  </div>`;
  app.querySelectorAll('.vopt').forEach((el) => { el.onclick = () => host && send({ t: 'setVariant', variant: el.dataset.v }); });
  app.querySelectorAll('input[data-k]').forEach((el) => {
    el.onchange = () => send({ t: 'setRule', key: el.dataset.k, value: el.type === 'checkbox' ? el.checked : el.value });
  });
  app.querySelectorAll('details.rg').forEach((d) => { d.ontoggle = () => { d.open ? openGroups.add(d.dataset.g) : openGroups.delete(d.dataset.g); }; });
  $('#copy').onclick = () => copyText(shareUrl);
  app.querySelectorAll('[data-kick]').forEach((el) => { el.onclick = () => send({ t: 'kick', id: el.dataset.kick }); });
  $('#leave').onclick = () => { send({ t: 'leave' }); session = null; S = null; localStorage.removeItem('uno.session'); history.replaceState(null, '', location.pathname); render(); };
  if (host) { $('#addbot').onclick = () => { botLevel = $('#botlvl').value; send({ t: 'addBot', level: botLevel }); }; $('#reset').onclick = () => send({ t: 'resetRules' }); $('#start').onclick = () => send({ t: 'start' }); }
}

function renderGame(app, G) {
  const host = S.hostId === S.me;
  const me = G.players[G.you];
  const curP = G.players[G.cur];
  const pend = G.pending;
  const myTurn = G.cur === G.you && G.phase === 'play';
  const awaitMe = G.await && G.await.player === G.you;
  const n = G.players.length;
  const order = []; for (let k = 1; k < n; k++) order.push((G.you + k) % n);

  let msg = '', mine = false;
  if (G.phase !== 'play') msg = 'Round over';
  else if (awaitMe) { msg = G.await.type === 'roulette' ? (G.await.victim !== G.you ? `Color Roulette! Pick a colour — ${G.players[G.await.victim].name} draws until they hit it` : 'Color Roulette! Pick a colour — you draw until you hit it') : 'Choose a colour'; mine = true; }
  else if (G.await) msg = `${G.players[G.await.player].name} is choosing a colour…`;
  else if (myTurn) {
    mine = true;
    if (pend) msg = pend.kind === 'n' ? `Stack a draw card or take ${pend.total}` : `Take the penalty (draw until ${pend.color})`;
    else if (G.drew != null) msg = G.canPass ? 'Play the card you drew, or pass' : 'You must play the drawn card';
    else msg = G.legal.length ? 'YOUR TURN — play a glowing card' : 'YOUR TURN — no playable card, draw!';
  } else if (!me.eliminated) msg = `${curP.name}'s turn…`;
  else msg = me.finished ? `You finished #${me.finished} — watching` : 'You are out — watching';

  document.title = (mine && G.phase === 'play') ? '▶ YOUR TURN — UNO LAN' : 'UNO LAN';
  handleEvents(G, mine && G.phase === 'play');
  const topSig = JSON.stringify(G.top) + G.logN;
  const pop = prevTopSig !== '' && topSig !== prevTopSig;
  prevTopSig = topSig;

  const hotUno = (me.count === 1 && !me.called) || G.vulnerable.length > 0 || (myTurn && me.count === 2);
  const acceptLabel = pend ? (pend.kind === 'n' ? `Take ${pend.total} cards` : `Draw until ${pend.color}`) : '';
  const last = G.log.slice(-4).map(logHtml).join('<br>');
  const tight = G.hand.length > 9;

  const three = use3D();
  const oppsHtml = `<div class="opps">${order.map((i) => {
      const p = G.players[i];
      const vul = G.vulnerable.includes(i);
      const disc = host && !p.bot && !S.players.find((x) => x.id === p.id)?.connected;
      return `<div class="opp ${G.cur === i && G.phase === 'play' ? 'turn' : ''} ${p.eliminated ? 'out' : ''}">
        <div class="oh">${avatar(p.name, G.cur === i && G.phase === 'play' ? 'act' : '')}<div class="on"><div class="nm">${esc(p.name)}${p.bot ? ' 🤖' : ''}</div><div class="sc">${p.score} pts</div></div></div>
        <div class="ob"><div class="ct">${p.finished ? '#' + p.finished : p.eliminated ? 'OUT' : p.count}<small>${p.eliminated ? '' : ' cards'}</small></div><div class="lastp">${tinyHtml(p.last)}</div></div>
        ${vul ? `<button class="catch small" data-catch="1">Catch! 🎯</button>` : ''}
        ${disc ? `<button class="small ghost" data-botify="${p.id}">Make bot</button>` : ''}
        ${host && !p.bot && G.players[i].id !== S.me && !disc ? `<button class="small ghost kk" data-kickg="${p.id}" title="Remove player">✕ Remove</button>` : ''}
      </div>`;
    }).join('')}</div>`;
  const centerHtml = `<div class="center">
        <div class="pile ${G.canDraw ? 'tap' : ''}" id="pile">${backHtml()}<div class="pl2">${G.canDraw ? 'TAP TO DRAW' : G.drawCount + ' left'}</div></div>
        <div class="pile"><div class="ring" style="--rc:${COLORHEX[G.color] || '#888'}">${G.top ? cardHtml(G.top, 'big' + (pop ? ' pop' : '')) : ''}</div><div class="colorlabel"><span class="swatch" style="background:${COLORHEX[G.color] || '#888'}"></span> ${G.color ? G.color.toUpperCase() : 'CHOOSING…'}</div></div>
      </div>`;
  const platesHtml = `<div id="plates">${order.map((i) => {
    const p = G.players[i];
    const vul = G.vulnerable.includes(i);
    const turn = G.cur === i && G.phase === 'play';
    const disc = host && !p.bot && !S.players.find((x) => x.id === p.id)?.connected;
    return `<div class="plate ${turn ? 'turn' : ''} ${p.eliminated ? 'out' : ''}" data-seat="${i}">${avatar(p.name, turn ? 'act' : '')}<div class="pn"><div class="nm">${esc(p.name)}${p.bot ? ' 🤖' : ''}</div><div class="sc">${p.finished ? '#' + p.finished + ' FINISHED' : p.eliminated ? 'OUT' : p.count + ' cards'} · ${p.score} pts</div></div>${vul ? '<button class="catch small" data-catch="1">Catch! 🎯</button>' : ''}${disc ? `<button class="small ghost" data-botify="${p.id}">Bot</button>` : ''}${host && !p.bot && p.id !== S.me && !disc ? `<button class="small ghost kk" data-kickg="${p.id}" title="Remove player">✕</button>` : ''}</div>`;
  }).join('')}</div>`;
  const colorChip = `<span class="chip"><span class="swatch" style="background:${COLORHEX[G.color] || '#888'}"></span>${G.color ? G.color.toUpperCase() : 'CHOOSING…'}</span><span class="chip">You: ${G.hand.length} cards · ${me.score} pts</span>`;
  app.innerHTML = `<div id="game" class="${mine && G.phase === 'play' ? 'myturn' : ''} ${three ? 'three' : ''}">
    <div class="top">
      <span class="chip">${VNAMES[G.variant]}${G.variant === 'flip' ? (G.side ? ' · DARK' : ' · LIGHT') : ''}</span>
      <span class="chip">Round ${G.round}</span>
      ${three ? colorChip : `<span class="chip">You: ${G.hand.length} cards · ${me.score} pts</span>`}
      <span class="grow"></span>
      <span class="chip" title="Play direction"><span class="dirarrow ${G.dir === 1 ? '' : 'rev'}">↻</span></span>
      <button class="small ghost" id="logbtn">Log</button>
      <button class="small ghost" id="menu">☰</button>
    </div>
    ${three ? platesHtml : oppsHtml}
    <div class="table">
      ${three ? '' : centerHtml}
      ${pend ? `<div class="pend">${pend.kind === 'n' ? `+${pend.total} pending` : `Draw until ${pend.color}`} · from ${esc(G.players[pend.by].name)}</div>` : ''}
      <div class="msg ${mine ? 'me' : ''}">${esc(msg)}</div>
      <div class="ticker" id="tick">${last}</div>
    </div>
    <div class="dock">
      <div class="actions">
        ${G.canDraw ? '<button id="draw">Draw</button>' : ''}
        ${G.canPass ? '<button id="pass" class="ghost">Pass</button>' : ''}
        ${G.canChallenge ? '<button id="chal" class="primary">Challenge!</button>' : ''}
        ${G.canAccept ? `<button id="accept" class="warn">${esc(acceptLabel)}</button>` : ''}
        ${me.eliminated ? '' : `<button id="uno" class="unobtn ${hotUno ? 'hot' : ''}">UNO!</button>`}
      </div>
      <div class="hand ${mine ? 'mine' : ''} ${tight ? 'tight' : ''}" id="hand">${sortHand(G.hand).map((c) => cardHtml(c.f, G.legal.includes(c.id) ? 'legal' : '', c.id)).join('')}</div>
    </div>
  </div>`;

  $('#hand').querySelectorAll('.card.legal').forEach((el) => {
    el.onclick = () => playCard(G, G.hand.find((c) => c.id === Number(el.dataset.id)));
  });
  const on = (sel, fn) => { const e = $(sel); if (e) e.onclick = fn; };
  on('#draw', () => act({ type: 'draw' }));
  on('#pile', () => { if (G.canDraw) act({ type: 'draw' }); });
  on('#pass', () => act({ type: 'pass' }));
  on('#chal', () => act({ type: 'challenge' }));
  on('#accept', () => act({ type: 'accept' }));
  on('#uno', () => act({ type: 'uno' }));
  fitHand();
  app.querySelectorAll('[data-kickg]').forEach((el) => { el.onclick = () => { if (confirm('Remove this player from the game? A bot will take their seat.')) send({ t: 'kick', id: el.dataset.kickg }); }; });
  app.querySelectorAll('[data-catch]').forEach((el) => { el.onclick = () => act({ type: 'uno' }); });
  app.querySelectorAll('[data-botify]').forEach((el) => { el.onclick = () => send({ t: 'botify', id: el.dataset.botify }); });
  on('#logbtn', () => { showLog = true; renderModal(); });
  on('#tick', () => { showLog = true; renderModal(); });
  on('#menu', () => { modalState = { type: 'menu' }; renderModal(); });

  if (three) {
    document.body.classList.add('three');
    window.Room3D.show(true);
    window.Room3D.update(G);
  } else { if (window.Room3D) window.Room3D.show(false); document.body.classList.remove('three'); }

  if (awaitMe && !(modalState && modalState.type === 'color-await')) { modalState = { type: 'color-await', roulette: G.await.type === 'roulette', who: G.await.victim !== G.you && G.await.victim != null ? G.players[G.await.victim].name : null }; }
  else if (!awaitMe && modalState && modalState.type === 'color-await') modalState = null;
  if (G.phase !== 'play') modalState = { type: 'summary' };
  else if (modalState && modalState.type === 'summary') modalState = null;
  renderModal();
}

function playCard(G, c) {
  if (!c) return;
  const f = c.f;
  const a = { type: 'play', cardId: c.id };
  const needColor = f.c === 'wild' && f.t !== 'roulette';
  const needTarget = G.sevenZero && f.t === 'num' && f.n === 7;
  const others = G.players.map((p, i) => ({ p, i })).filter((x) => x.i !== G.you && !x.p.eliminated);
  const stepColor = () => {
    if (f.t === 'roulette') {
      if (S.rules && S.rules.rouletteByPlayer) {
        modalState = { type: 'color', roulette: true, who: 'The next player', onPick: (col) => { closeModal(); act(a); act({ type: 'choose', color: col }); } };
      } else {
        modalState = { type: 'confirm', title: 'Play Color Roulette?', text: 'The next player will pick a colour and draw until it shows.', ok: 'Play it', onOk: () => { closeModal(); act(a); } };
      }
      renderModal();
    } else if (needColor) { modalState = { type: 'color', onPick: (col) => { a.color = col; closeModal(); act(a); } }; renderModal(); }
    else act(a);
  };
  if (needTarget && others.length) {
    modalState = { type: 'target', others, onPick: (i) => { a.target = i; closeModal(); stepColor(); } };
    renderModal();
  } else stepColor();
}

// ---------------- modals ----------------
function closeModal() { modalState = null; showLog = false; $('#modal').classList.add('hidden'); $('#modal').innerHTML = ''; }
function colorButtons(G, cb) {
  return `<div class="colors">${G.colors.map((c) => `<button data-col="${c}" style="background:${COLORHEX[c]}">${c}</button>`).join('')}</div>`;
}
function renderModal() {
  const el = $('#modal');
  const G = S && S.game;
  if (showLog && G) {
    el.classList.remove('hidden');
    el.innerHTML = `<div class="box"><h2>Game log</h2><div class="logbox">${G.log.slice().reverse().map(esc).join('<br>')}</div><div class="row" style="justify-content:center;margin-top:12px"><button id="mclose">Close</button></div></div>`;
    $('#mclose').onclick = () => { showLog = false; renderModal(); };
    return;
  }
  const m = modalState;
  if (!m || !G) { el.classList.add('hidden'); el.innerHTML = ''; return; }
  el.classList.remove('hidden');
  if (m.type === 'color' || m.type === 'color-await') {
    el.innerHTML = `<div class="box"><h2>${m.roulette ? 'Color Roulette!' : 'Choose a colour'}</h2>${m.roulette ? `<p style="text-align:center">${m.who ? esc(m.who) + ' will draw' : 'You will draw'} cards until this colour shows.</p>` : ''}${colorButtons(G)}${m.type === 'color' ? '<div class="row" style="justify-content:center;margin-top:12px"><button class="ghost" id="mclose">Cancel</button></div>' : ''}</div>`;
    el.querySelectorAll('[data-col]').forEach((b) => {
      b.onclick = () => { if (m.type === 'color') m.onPick(b.dataset.col); else { closeModal(); act({ type: 'choose', color: b.dataset.col }); } };
    });
    const cl = $('#mclose'); if (cl) cl.onclick = closeModal;
  } else if (m.type === 'confirm') {
    el.innerHTML = `<div class="box"><h2>${esc(m.title)}</h2><p style="text-align:center">${esc(m.text)}</p><div class="row" style="justify-content:center;margin-top:12px;gap:10px"><button class="ghost" id="mclose">Cancel</button><button id="mok">${esc(m.ok)}</button></div></div>`;
    $('#mclose').onclick = closeModal; $('#mok').onclick = m.onOk;
  } else if (m.type === 'target') {
    el.innerHTML = `<div class="box"><h2>Swap hands with…</h2><div class="targets">${m.others.map((x) => `<button data-t="${x.i}">${esc(x.p.name)} (${x.p.count} cards)</button>`).join('')}</div><div class="row" style="justify-content:center;margin-top:12px"><button class="ghost" id="mclose">Cancel</button></div></div>`;
    el.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => m.onPick(Number(b.dataset.t)); });
    $('#mclose').onclick = closeModal;
  } else if (m.type === 'summary') {
    const host = S.hostId === S.me;
    const sm = G.summary;
    const over = G.phase === 'gameEnd';
    const w = G.players[sm.winner];
    el.innerHTML = `<div class="box"><div class="win">${over ? '🏆 ' + esc(G.players[G.gameWinner].name) + ' wins the game!' : esc(w.name) + ' wins the round!'}</div>
      <p style="text-align:center">+${sm.points} points${sm.knockoutBonus ? ` (incl. ${sm.knockoutBonus} knockout bonus)` : ''}</p>
      <table class="sc"><tr><th>Player</th><th>Cards left</th><th>Score</th></tr>${G.players.map((p, i) => `<tr><td>${esc(p.name)}${i === sm.winner ? ' 👑' : ''}${sm.places ? ' #' + (sm.places.indexOf(i) + 1) : p.eliminated ? ' (out)' : ''}</td><td>${sm.hands[i].length}</td><td>${p.score}</td></tr>`).join('')}</table>
      ${G.rules.targetScore ? `<p style="text-align:center;color:var(--muted)">First to ${G.rules.targetScore} wins</p>` : ''}
      <div class="row" style="justify-content:center">${host ? `<button class="primary" id="next">${over ? 'New game' : 'Next round'}</button><button class="ghost" id="lobby">Back to lobby</button>` : '<span style="color:var(--muted)">Waiting for host…</span>'}</div></div>`;
    if (host) { $('#next').onclick = () => send({ t: 'next' }); $('#lobby').onclick = () => send({ t: 'toLobby' }); }
  } else if (m.type === 'menu') {
    el.innerHTML = `<div class="box"><h2>Menu</h2><div class="targets">
      <button class="ghost" id="viewm">View: ${viewMode === '3d' ? '3D room' : 'Classic 2D'}</button>
      ${viewMode === '3d' && window.Room3D ? `<button class="ghost" id="gfx">3D graphics: ${window.Room3D.quality === 'high' ? 'High' : 'Low (faster)'}</button>` : ''}
      <button class="ghost" id="snd">Sound: ${muted ? 'OFF 🔇' : 'ON 🔊'}</button>
      <button class="ghost" id="cbm">Colour-blind letters: ${cbMode ? 'ON' : 'OFF'}</button>
      <button class="ghost" id="rules">Show active rules</button>
      <button class="ghost" id="leave">Leave game</button>
      <button id="mclose">Close</button></div></div>`;
    $('#mclose').onclick = closeModal;
    $('#viewm').onclick = () => { viewMode = viewMode === '3d' ? '2d' : '3d'; localStorage.setItem('uno.view', viewMode); closeModal(); render(); };
    const gfx = $('#gfx'); if (gfx) gfx.onclick = () => { window.Room3D.setQuality(window.Room3D.quality === 'high' ? 'low' : 'high'); renderModal(); };
    $('#snd').onclick = () => { muted = !muted; localStorage.setItem('uno.mute', muted ? '1' : '0'); if (!muted) sfx.play(); renderModal(); };
    $('#cbm').onclick = () => { cbMode = !cbMode; localStorage.setItem('uno.cb', cbMode ? '1' : '0'); document.body.classList.toggle('cb', cbMode); renderModal(); };
    $('#rules').onclick = () => { modalState = { type: 'rules' }; renderModal(); };
    $('#leave').onclick = () => { if (confirm('Leave the game? A bot will take your seat.')) { send({ t: 'leave' }); session = null; S = null; localStorage.removeItem('uno.session'); history.replaceState(null, '', location.pathname); closeModal(); render(); } };
  } else if (m.type === 'rules') {
    const rows = ruleDefs.filter((d) => d.variants.includes(G.variant)).map((d) => {
      const v = G.rules[d.key];
      return `<div class="rule"><div class="t"><b>${esc(d.label)}</b></div><div>${d.type === 'bool' ? (v ? '✅ ON' : '⬜ OFF') : v}</div></div>`;
    }).join('');
    el.innerHTML = `<div class="box"><h2>Active rules</h2>${rows}<div class="row" style="justify-content:center;margin-top:12px"><button id="mclose">Close</button></div></div>`;
    $('#mclose').onclick = closeModal;
  }
}

window.UNO = { sym, COLORHEX, draw: () => act({ type: 'draw' }) };
addEventListener('room3d-ready', () => render());
connect();
render();
