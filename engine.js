'use strict';
// UNO rules engine: Classic (108/112), UNO Flip, UNO Show 'Em No Mercy.
// Pure logic, no networking. Defaults follow Mattel instruction sheets; every
// non-official behaviour is a toggle in RULE_DEFS.

const VARIANTS = {
  standard: { name: 'UNO Classic' },
  flip: { name: 'UNO Flip' },
  nomercy: { name: "UNO Show 'Em No Mercy" },
};
const ALL = ['standard', 'flip', 'nomercy'];
const D = (s, f, n) => ({ standard: s, flip: f, nomercy: n });

const RULE_DEFS = [
  // ---- Stacking ----
  { key: 'plus4OnPlus4', group: 'Stacking', type: 'bool', variants: ALL, defaults: D(false, false, true),
    label: '+4 on +4 (wild draw on wild draw)',
    desc: 'While a wild draw penalty is pending, the next player may answer with another wild draw card of the same value (Flip: Wild Draw Two on Wild Draw Two) and pass on the total.' },
  { key: 'stackSame', group: 'Stacking', type: 'bool', variants: ALL, defaults: D(false, false, true),
    label: 'Stack the same draw card (+2 on +2, ...)',
    desc: 'Answer a coloured draw card with a draw card of the same value (Draw Two on Draw Two, Draw One on Draw One, Draw Five on Draw Five). Whoever cannot stack takes everything.' },
  { key: 'stackUp', group: 'Stacking', type: 'bool', variants: ALL, defaults: D(false, false, true),
    label: 'Stack a higher draw card on a lower one',
    desc: 'e.g. +4 on +2, +6 on +4, Flip: Wild Draw Two on Draw One.' },
  { key: 'stackDown', group: 'Stacking', type: 'bool', variants: ALL, defaults: D(false, false, false),
    label: 'Stack a lower draw card on a higher one',
    desc: 'e.g. +2 on +4. Not allowed by the official No Mercy rules (equal or higher only).' },
  { key: 'stackNeedsMatch', group: 'Stacking', type: 'bool', variants: ALL, defaults: D(false, false, false),
    label: 'Coloured draw cards must match to stack',
    desc: 'A coloured draw card used to stack must match the colour or symbol of the top card. Wild draw cards can always stack.' },

  // ---- Winning ----
  { key: 'finishOnWild', group: 'Winning', type: 'bool', variants: ALL, defaults: D(true, true, true),
    label: 'Allow winning with a Wild card',
    desc: 'Turn OFF to forbid your last card being any Wild (Wild, Wild Draw, Color Roulette...). If it is your only card you must draw instead.' },
  { key: 'finishOnAction', group: 'Winning', type: 'bool', variants: ALL, defaults: D(true, true, true),
    label: 'Allow winning with an action card',
    desc: 'Turn OFF to forbid your last card being Skip, Reverse, Draw, Flip, Skip Everyone or Discard All.' },
  { key: 'playUntilLast', group: 'Winning', type: 'bool', variants: ALL, defaults: D(false, false, false),
    label: 'Keep playing after someone finishes',
    desc: 'OFF (official): the round ends when the first player empties their hand. ON: that player scores and sits out while everyone else keeps playing until only one player is left, giving a full finishing order.' },
  { key: 'targetScore', group: 'Winning', type: 'num', min: 0, max: 5000, step: 50, variants: ALL, defaults: D(500, 500, 1000),
    label: 'Points to win the game (0 = single rounds)',
    desc: 'Round winner scores the points left in opponents\' hands. First to this total wins the game.' },

  // ---- Playing ----
  { key: 'wildDrawRestriction', group: 'Playing', type: 'bool', variants: ['standard', 'flip'], defaults: D(true, true, false),
    label: 'Wild Draw only if you hold no card of the current colour',
    desc: 'Official rule for Classic and Flip. Turn OFF to play Wild Draw cards any time.' },
  { key: 'challenge', group: 'Playing', type: 'bool', variants: ['standard', 'flip'], defaults: D(true, true, false),
    label: 'Allow challenging Wild Draw cards',
    desc: 'The victim may challenge. Guilty: the player who played it draws the penalty. Innocent: the challenger draws the penalty plus 2.' },
  { key: 'voluntaryDraw', group: 'Playing', type: 'bool', variants: ALL, defaults: D(true, true, true),
    label: 'May draw even when you have a playable card',
    desc: 'Official in Classic and Flip. Official No Mercy forces you to play if you can, but here it is allowed by default; turn OFF for the strict rule.' },
  { key: 'drawUntilPlayable', group: 'Playing', type: 'bool', variants: ALL, defaults: D(false, false, false),
    label: 'Draw until you can play',
    desc: 'Keep drawing until you get a legal card (official in No Mercy).' },
  { key: 'forcedPlay', group: 'Playing', type: 'bool', variants: ALL, defaults: D(false, false, true),
    label: 'Must play a card you drew if it is playable',
    desc: 'Official in No Mercy. Otherwise you may keep the drawn card and pass.' },
  { key: 'jumpIn', group: 'Playing', type: 'bool', variants: ALL, defaults: D(false, false, false),
    label: 'Jump-In',
    desc: 'Anyone holding a card identical to the top card (same colour and number/symbol) may play it out of turn.' },
  { key: 'sevenZero', group: 'Playing', type: 'bool', variants: ['standard', 'nomercy'], defaults: D(false, false, true),
    label: '7 swaps hands, 0 passes hands',
    desc: 'Play a 7: swap hands with a player of your choice. Play a 0: everyone passes their hand in the direction of play.' },
  { key: 'twoPlayerReverseSkip', group: 'Playing', type: 'bool', variants: ALL, defaults: D(true, true, true),
    label: 'Reverse acts as Skip with two players',
    desc: 'Official two-player rule.' },
  { key: 'wildsCountForColorDraw', group: 'Playing', type: 'bool', variants: ['flip', 'nomercy'], defaults: D(false, false, false),
    label: 'Wild cards count as the chosen colour when drawing for a colour',
    desc: 'Applies to Flip Wild Draw Color and No Mercy Color Roulette. Official: they do not count.' },
  { key: 'rouletteByPlayer', group: 'Playing', type: 'bool', variants: ['nomercy'], defaults: D(false, false, true),
    label: 'Colour Roulette: the player who plays it picks the colour',
    desc: 'ON (default here) = the player who played the card picks the colour for the next player. OFF = official rule: the next player picks the colour and then draws until it shows.' },
  { key: 'deck112', group: 'Playing', type: 'bool', variants: ['standard'], defaults: D(true, true, true),
    label: 'Add 3 extra Wild cards (111-card deck)',
    desc: 'OFF = the classic 108-card deck. The Wild Shuffle Hands card is not used.' },

  // ---- Penalties ----
  { key: 'unoPenalty', group: 'Penalties', type: 'num', min: 1, max: 6, step: 1, variants: ALL, defaults: D(2, 2, 2),
    label: 'Cards drawn when caught not saying UNO',
    desc: 'Official: 2. Older rulebooks and some house rules use 4.' },
  { key: 'mercyLimit', group: 'Penalties', type: 'num', min: 0, max: 60, step: 1, variants: ALL, defaults: D(0, 0, 25),
    label: 'Mercy rule: out at this many cards (0 = off)',
    desc: 'A player reaching this many cards is eliminated. Official in No Mercy: 25. Each knockout is worth 250 points to the round winner.' },
];

function defaultRules(variant) {
  const r = {};
  for (const d of RULE_DEFS) r[d.key] = d.defaults[variant];
  return r;
}
function sanitizeRule(key, value) {
  const d = RULE_DEFS.find((x) => x.key === key);
  if (!d) return undefined;
  if (d.type === 'bool') return !!value;
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return d.min;
  return Math.max(d.min, Math.min(d.max, n));
}

const COLOR_SETS = {
  standard: ['red', 'yellow', 'green', 'blue'],
  nomercy: ['red', 'yellow', 'green', 'blue'],
  flip: [['red', 'yellow', 'green', 'blue'], ['pink', 'teal', 'orange', 'purple']],
};

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function buildDeck(variant, rules) {
  let id = 0;
  const cards = [];
  const mk = (...faces) => cards.push({ id: id++, faces });
  if (variant === 'standard') {
    for (const c of COLOR_SETS.standard) {
      mk({ c, t: 'num', n: 0, p: 0 });
      for (let n = 1; n <= 9; n++) for (let k = 0; k < 2; k++) mk({ c, t: 'num', n, p: n });
      for (let k = 0; k < 2; k++) {
        mk({ c, t: 'skip', p: 20 });
        mk({ c, t: 'reverse', p: 20 });
        mk({ c, t: 'draw', d: 2, p: 20 });
      }
    }
    for (let k = 0; k < 4; k++) {
      mk({ c: 'wild', t: 'wild', p: 50 });
      mk({ c: 'wild', t: 'wilddraw', d: 4, p: 50 });
    }
    if (rules.deck112) {
      for (let k = 0; k < 3; k++) mk({ c: 'wild', t: 'wild', p: 40 });
    }
  } else if (variant === 'nomercy') {
    for (const c of COLOR_SETS.nomercy) {
      for (let n = 0; n <= 9; n++) for (let k = 0; k < 2; k++) mk({ c, t: 'num', n, p: n });
      for (let k = 0; k < 3; k++) {
        mk({ c, t: 'skip', p: 20 });
        mk({ c, t: 'reverse', p: 20 });
        mk({ c, t: 'draw', d: 2, p: 20 });
        mk({ c, t: 'discardall', p: 20 });
      }
      for (let k = 0; k < 2; k++) {
        mk({ c, t: 'draw', d: 4, p: 20 });
        mk({ c, t: 'skipall', p: 20 });
      }
    }
    for (let k = 0; k < 8; k++) { mk({ c: 'wild', t: 'wildrev4', d: 4, p: 50 }); mk({ c: 'wild', t: 'roulette', p: 50 }); }
    for (let k = 0; k < 4; k++) { mk({ c: 'wild', t: 'wilddraw', d: 6, p: 50 }); mk({ c: 'wild', t: 'wilddraw', d: 10, p: 50 }); }
  } else {
    const sides = [[], []];
    for (let s = 0; s < 2; s++) {
      const arr = sides[s];
      for (const c of COLOR_SETS.flip[s]) {
        for (let n = 1; n <= 9; n++) for (let k = 0; k < 2; k++) arr.push({ c, t: 'num', n, p: n });
        for (let k = 0; k < 2; k++) {
          arr.push(s ? { c, t: 'draw', d: 5, p: 20 } : { c, t: 'draw', d: 1, p: 10 });
          arr.push({ c, t: 'reverse', p: 20 });
          arr.push(s ? { c, t: 'skipall', p: 30 } : { c, t: 'skip', p: 20 });
          arr.push({ c, t: 'flip', p: 20 });
        }
      }
      for (let k = 0; k < 4; k++) {
        arr.push({ c: 'wild', t: 'wild', p: 40 });
        arr.push(s ? { c: 'wild', t: 'wildcolor', p: 60 } : { c: 'wild', t: 'wilddraw', d: 2, p: 50 });
      }
    }
    shuffle(sides[1]);
    sides[0].forEach((lf, i) => mk(lf, sides[1][i]));
  }
  return cards;
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function descFace(f) {
  const names = {
    num: String(f.n), skip: 'Skip', reverse: 'Reverse', draw: 'Draw ' + f.d, wild: 'Wild',
    wilddraw: 'Wild Draw ' + f.d, flip: 'Flip', skipall: 'Skip Everyone', wildcolor: 'Wild Draw Color',
    discardall: 'Discard All', wildrev4: 'Wild Reverse Draw 4', roulette: 'Wild Color Roulette', shuffle: 'Wild Shuffle Hands',
  };
  return (f.c !== 'wild' ? cap(f.c) + ' ' : '') + names[f.t];
}
const drawVal = (f) => (f.t === 'draw' || f.t === 'wilddraw' || f.t === 'wildrev4' ? f.d : null);
const sameKey = (a, b) => (a.t === 'num' ? b.t === 'num' && a.n === b.n : a.t === b.t && a.d === b.d);

class Game {
  constructor(variant, rules, seats) {
    this.variant = variant;
    this.rules = Object.assign(defaultRules(variant), rules);
    this.players = seats.map((s) => ({ id: s.id, name: s.name, bot: !!s.bot, level: s.level, hand: [], eliminated: false, score: 0, called: false, flagged: false, preUno: false }));
    this.round = 0;
    this.dealer = -1;
    this.phase = 'idle';
    this.log = [];
    this.summary = null;
    this.gameWinner = null;
    this.side = 0;
    this.vuln = [];
  }

  // ---------- helpers ----------
  say(m) { this.logCount = (this.logCount || 0) + 1; this.log.push(m); if (this.log.length > 80) this.log.shift(); }
  nm(i) { return this.players[i].name; }
  activeIdx() { return this.players.map((p, i) => (p.eliminated ? -1 : i)).filter((i) => i >= 0); }
  colors() { return this.variant === 'flip' ? COLOR_SETS.flip[this.side] : COLOR_SETS[this.variant]; }
  face(c) { return c.faces[this.side] || c.faces[0]; }
  topCard() { return this.discard[this.discard.length - 1]; }
  topFace() { return this.face(this.topCard()); }
  step(from, k = 1) {
    const n = this.players.length;
    let i = from, c = 0, guard = 0;
    while (c < k && guard++ < 1000) {
      i = (i + this.dir + n) % n;
      if (!this.players[i].eliminated) c++;
    }
    return i;
  }

  drawCard() {
    if (this.drawPile.length === 0) {
      const top = this.discard.pop();
      const pool = this.discard.concat(this.setAside);
      this.discard = [top];
      this.setAside = [];
      shuffle(pool);
      this.drawPile = pool;
      if (pool.length) this.say('Draw pile reshuffled.');
    }
    return this.drawPile.pop() || null;
  }

  drawCards(i, n, noMercy) {
    const p = this.players[i];
    let got = 0;
    for (let k = 0; k < n; k++) {
      const c = this.drawCard();
      if (!c) break;
      p.hand.push(c);
      got++;
      if (!noMercy && this.checkMercy(i)) break;
    }
    return got;
  }

  drawUntil(i, color, noMercy) {
    const p = this.players[i];
    let got = 0;
    const wilds = this.rules.wildsCountForColorDraw;
    for (;;) {
      const c = this.drawCard();
      if (!c) break;
      p.hand.push(c);
      got++;
      if (!noMercy && this.checkMercy(i)) break;
      const f = this.face(c);
      if (f.c === color || (wilds && f.c === 'wild')) break;
    }
    return got;
  }

  checkMercy(i) {
    const lim = this.rules.mercyLimit;
    const p = this.players[i];
    if (!lim || p.eliminated || p.hand.length < lim) return false;
    p.eliminated = true;
    this.setAside.push(...p.hand);
    p.hand = [];
    this.knockouts++;
    this.say(`${p.name} hit ${lim} cards and is OUT (Mercy rule)!`);
    const act = this.activeIdx();
    if (act.length === 1 && this.phase === 'play') this.endRound(act[0]);
    return true;
  }

  // ---------- round setup ----------
  startRound() {
    const n = this.players.length;
    this.round++;
    this.dealer = this.dealer < 0 ? 0 : (this.dealer + 1) % n;
    this.side = 0;
    this.dir = 1;
    this.pending = null;
    this.await = null;
    this.drew = null;
    this.vuln = [];
    this.setAside = [];
    this.knockouts = 0;
    this.summary = null;
    this.firstFinisher = null; this.firstPts = 0; this.places = []; this.winPending = null;
    this.phase = 'play';
    for (const p of this.players) { p.finished = 0; p.hand = []; p.eliminated = false; p.called = false; p.flagged = false; p.preUno = false; p.last = null; }
    this.drawPile = shuffle(buildDeck(this.variant, this.rules));
    this.discard = [];
    for (let k = 0; k < 7; k++) for (let i = 0; i < n; i++) this.players[i].hand.push(this.drawPile.pop());
    let first = (this.dealer + 1) % n;
    this.say(`Round ${this.round}. ${this.nm(this.dealer)} deals.`);
    for (let guard = 0; guard < 500; guard++) {
      const card = this.drawPile.pop();
      const f = card.faces[0];
      if (this.variant === 'nomercy') {
        this.discard.push(card);
        if (f.t === 'num') { this.color = f.c; break; }
        continue; // action cards are ignored; keep turning
      }
      if (f.t === 'wilddraw') { this.drawPile.splice(Math.floor(Math.random() * (this.drawPile.length + 1)), 0, card); continue; }
      this.discard.push(card);
      if (f.t === 'num') this.color = f.c;
      else if (f.t === 'draw') {
        this.color = f.c;
        this.say(`${this.nm(first)} draws ${f.d} (first card) and misses a turn.`);
        this.drawCards(first, f.d, true);
        first = this.step(first, 1);
      } else if (f.t === 'reverse') { this.color = f.c; this.dir = -1; first = this.dealer; }
      else if (f.t === 'skip') { this.color = f.c; first = (first + 1) % n; }
      else if (f.t === 'flip') {
        this.doFlip();
        if (this.color === null) this.await = { type: 'color', player: first, after: 'stay' };
        this.say('First card is Flip: starting on the Dark side!');
      } else { this.color = null; this.await = { type: 'color', player: first, after: 'stay' }; }
      break;
    }
    this.cur = this.await ? this.await.player : first;
    this.afterAction();
  }

  doFlip() {
    this.side ^= 1;
    this.discard.reverse();
    this.drawPile.reverse();
    const top = this.topFace();
    this.color = top.c === 'wild' ? null : top.c;
    this.say(`FLIP! Now on the ${this.side ? 'DARK' : 'LIGHT'} side.`);
  }

  // ---------- legality ----------
  restricted(f) { return this.variant !== 'nomercy' && (f.t === 'wilddraw' || f.t === 'wildcolor'); }

  finishOk(p, card) {
    const f = this.face(card);
    let remaining = p.hand.length - 1;
    if (f.t === 'discardall') remaining = p.hand.filter((c) => c.id !== card.id && this.face(c).c !== f.c).length;
    if (remaining > 0) return true;
    if (f.c === 'wild' && !this.rules.finishOnWild) return false;
    if (f.c !== 'wild' && f.t !== 'num' && !this.rules.finishOnAction) return false;
    return true;
  }

  canStack(card) {
    const pend = this.pending;
    if (!pend || pend.kind !== 'n') return false;
    const f = this.face(card);
    const v = drawVal(f);
    if (v == null) return false;
    const r = this.rules;
    let ok;
    if (v === pend.lastVal) ok = f.c === 'wild' && pend.lastWild ? r.plus4OnPlus4 : r.stackSame;
    else if (v > pend.lastVal) ok = r.stackUp;
    else ok = r.stackDown;
    if (!ok) return false;
    if (r.stackNeedsMatch && f.c !== 'wild') {
      const top = this.topFace();
      if (!(f.c === this.color || (top.c !== 'wild' && sameKey(f, top)))) return false;
    }
    return true;
  }

  canPlayCard(pi, card) {
    const p = this.players[pi];
    if (p.eliminated) return false;
    if (this.pending) return this.canStack(card);
    if (!this.finishOk(p, card)) return false;
    const f = this.face(card);
    if (f.c === 'wild') {
      if (this.restricted(f) && this.rules.wildDrawRestriction) {
        if (p.hand.some((c) => c.id !== card.id && this.face(c).c === this.color)) return false;
      }
      return true;
    }
    const top = this.topFace();
    if (f.c === this.color) return true;
    if (top.c !== 'wild' && sameKey(f, top)) return true;
    return false;
  }

  canJumpIn(pi, card) {
    if (!this.rules.jumpIn || this.pending || this.await || this.phase !== 'play') return false;
    const f = this.face(card), top = this.topFace();
    return top.c !== 'wild' && f.c === top.c && sameKey(f, top) && this.finishOk(this.players[pi], card);
  }

  hasPlayable(pi) { return this.players[pi].hand.some((c) => this.canPlayCard(pi, c)); }

  // ---------- actions ----------
  act(pi, a) {
    if (pi < 0 || pi >= this.players.length) return { error: 'Not in this game' };
    if (this.phase !== 'play') return { error: 'Round is not running' };
    switch (a.type) {
      case 'play': return this.doPlay(pi, a);
      case 'draw': return this.doDraw(pi);
      case 'pass': return this.doPass(pi);
      case 'accept': return this.doAccept(pi);
      case 'challenge': return this.doChallenge(pi);
      case 'choose': return this.doChoose(pi, a);
      case 'uno': return this.doUno(pi);
      default: return { error: 'Unknown action' };
    }
  }

  fin(r) {
    if (this.winPending != null && this.phase === 'play') {
      const w = this.winPending;
      if (this.players[w].hand.length > 0) this.winPending = null;
      else if (!this.pending) { this.winPending = null; this.endRound(w); }
    }
    this.afterAction(); return r || { ok: true };
  }

  doPlay(pi, a) {
    const p = this.players[pi];
    if (p.eliminated) return { error: 'You are out' };
    if (this.await) return { error: 'Waiting for a colour choice' };
    const card = p.hand.find((c) => c.id === a.cardId);
    if (!card) return { error: 'Card not in hand' };
    const f = this.face(card);
    let jump = false;
    if (pi !== this.cur) {
      if (!this.canJumpIn(pi, card)) return { error: 'Not your turn' };
      jump = true;
    } else {
      if (this.drew != null && this.drew !== card.id) return { error: 'You can only play the card you drew' };
      if (!this.canPlayCard(pi, card)) return { error: "That card can't be played now" };
    }
    let color = null;
    if (f.c === 'wild' && f.t !== 'roulette') {
      if (!this.colors().includes(a.color)) return { error: 'Choose a colour' };
      color = a.color;
    }
    const others = this.activeIdx().filter((i) => i !== pi);
    let target = null;
    if (this.rules.sevenZero && f.t === 'num' && f.n === 7 && others.length) {
      target = Number(a.target);
      if (!others.includes(target)) return { error: 'Choose a player to swap with' };
    }

    // ---- commit ----
    this.vuln = [];
    this.drew = null;
    if (jump) { this.cur = pi; this.say(`${p.name} JUMPS IN!`); }
    const prevColor = this.color;
    const guilty = this.restricted(f) && p.hand.some((c) => c.id !== card.id && this.face(c).c === prevColor);
    p.hand = p.hand.filter((c) => c.id !== card.id);
    this.discard.push(card);
    p.last = Object.assign({}, f);
    this.lastPlay = { by: pi, n: ((this.lastPlay && this.lastPlay.n) || 0) + 1, face: Object.assign({}, f) };
    if (f.c === 'wild' && color) p.last.chosen = color;
    this.color = f.c === 'wild' ? (f.t === 'roulette' ? this.color : color) : f.c;
    p.preUnoNow = p.preUno; p.preUno = false;
    this.say(`${p.name} played ${descFace(f)}${color ? ' → ' + color : ''}`);

    let k = 1;
    let awaiting = false;
    switch (f.t) {
      case 'num':
        if (this.rules.sevenZero && f.n === 7 && target != null) {
          const t = this.players[target];
          [p.hand, t.hand] = [t.hand, p.hand];
          this.say(`${p.name} swaps hands with ${t.name}.`);
        } else if (this.rules.sevenZero && f.n === 0) {
          const order = [pi];
          for (let x = this.step(pi, 1); x !== pi; x = this.step(x, 1)) order.push(x);
          const hands = order.map((i) => this.players[i].hand);
          order.forEach((i, idx) => { this.players[i].hand = hands[(idx - 1 + order.length) % order.length]; });
          this.say('Everyone passes their hand along!');
        }
        break;
      case 'skip': k = 2; break;
      case 'reverse':
        this.dir *= -1;
        if (this.activeIdx().length === 2 && this.rules.twoPlayerReverseSkip) k = 2;
        this.say('Direction reversed.');
        break;
      case 'skipall': k = this.activeIdx().length; this.say('Everyone else is skipped!'); break;
      case 'flip':
        this.doFlip();
        if (this.color === null && p.hand.length) { this.await = { type: 'color', player: pi, after: 'advance' }; awaiting = true; }
        break;
      case 'discardall': {
        const mine = p.hand.filter((c) => this.face(c).c === f.c);
        p.hand = p.hand.filter((c) => this.face(c).c !== f.c);
        const top = this.discard.pop();
        this.discard.push(...mine, top);
        if (mine.length) this.say(`${p.name} discards ${mine.length} more ${f.c} card(s).`);
        break;
      }
      case 'draw':
      case 'wilddraw':
        this.addPending(pi, f, guilty, 'n');
        break;
      case 'wildrev4':
        this.dir *= -1;
        this.say('Direction reversed.');
        this.addPending(pi, f, guilty, 'n');
        break;
      case 'wildcolor':
        this.addPending(pi, f, guilty, 'until');
        break;
      case 'roulette':
        if (p.hand.length) {
          const victim = this.step(pi, 1);
          this.await = { type: 'roulette', player: this.rules.rouletteByPlayer ? pi : victim, by: pi, victim };
          awaiting = true;
        }
        break;
      case 'shuffle': {
        const act = this.activeIdx();
        const pool = [];
        for (const i of act) { pool.push(...this.players[i].hand); this.players[i].hand = []; }
        shuffle(pool);
        let x = this.step(pi, 1), c = 0;
        while (pool.length) { this.players[x].hand.push(pool.pop()); x = this.step(x, 1); c++; }
        this.say('All hands were shuffled together and redealt!');
        break;
      }
      default: break;
    }

    if (p.hand.length === 0 && this.rules.playUntilLast && this.activeIdx().length > 2) {
      // keep-playing mode: this player finishes and sits out, the others play on (any pending penalty carries to the next player)
      this.await = null;
      this.finishPlayer(pi);
      this.cur = this.step(pi, k);
      return this.fin();
    }
    {
      // a 7 / 0 swap can leave somebody else with an empty hand: they win
      const other = this.activeIdx().find((i) => i !== pi && i !== this.winPending && this.players[i].hand.length === 0);
      if (other != null) {
        this.await = null;
        this.say(`${this.nm(other)} ends up with no cards!`);
        if (this.rules.playUntilLast && this.activeIdx().length > 2) { this.finishPlayer(other); this.cur = this.step(pi, k); return this.fin(); }
        this.endRound(other);
        return this.fin();
      }
    }
    if (p.hand.length === 0 && this.pending && this.pending.kind === 'n' && this.players[this.step(pi, 1)].hand.some((c) => this.canStack(c))) {
      // last card is a draw card and the next player can counter it: the round is not over yet.
      // If the penalty gets accepted while this player still has no cards they win; if it comes back round to them they must draw it.
      this.winPending = pi;
      this.await = null;
      this.say(`${p.name} played their last card — can it be countered?`);
    } else if (p.hand.length === 0) {
      // winning card: penalty still lands on the next player and counts for score
      this.await = null;
      if (this.pending) {
        const v = this.step(pi, 1), pend = this.pending;
        this.pending = null;
        if (pend.kind === 'n') this.drawCards(v, pend.total, true);
        else this.drawUntil(v, pend.color, true);
      }
      this.endRound(pi);
      return this.fin();
    }
    if (p.preUnoNow && p.hand.length === 1) { p.called = true; this.say(`${p.name}: UNO!`); }

    if (awaiting) {
      this.cur = this.await.player;
      return this.fin();
    }
    if (f.t === 'wildrev4' && this.activeIdx().length === 2) this.cur = pi; // official 2-player quirk: you draw 4 (and may stack back)
    else this.cur = this.step(pi, k);
    this.settle();
    return this.fin();
  }

  addPending(pi, f, guilty, kind) {
    const v = drawVal(f);
    const pend = this.pending;
    if (pend && pend.kind === 'n' && kind === 'n') {
      pend.total += v; pend.lastVal = v; pend.lastWild = f.c === 'wild'; pend.by = pi; pend.count++; pend.challengeable = false;
    } else {
      this.pending = {
        kind, total: v || 0, lastVal: v, lastWild: f.c === 'wild', by: pi, count: 1,
        color: this.color, guilty, challengeable: !!(this.rules.challenge && this.restricted(f)),
      };
    }
  }

  // If the player now facing a penalty has no answer, they just take it.
  settle() {
    let guard = 0;
    while (this.pending && this.phase === 'play' && guard++ < 50) {
      const pi = this.cur;
      const pend = this.pending;
      const canAnswer = pend.challengeable || (pend.kind === 'n' && this.players[pi].hand.some((c) => this.canStack(c)));
      if (canAnswer) break;
      this.takePending();
    }
  }

  takePending() {
    const pend = this.pending, v = this.cur;
    this.pending = null;
    if (pend.kind === 'n') { this.say(`${this.nm(v)} draws ${pend.total} and loses a turn.`); this.drawCards(v, pend.total); }
    else { const g = this.drawUntil(v, pend.color); this.say(`${this.nm(v)} draws ${g} until ${pend.color} and loses a turn.`); }
    if (this.phase !== 'play') return;
    this.cur = this.step(v, 1);
  }

  doAccept(pi) {
    if (pi !== this.cur || !this.pending) return { error: 'Nothing to accept' };
    this.vuln = [];
    this.takePending();
    if (this.phase === 'play') this.settle();
    return this.fin();
  }

  doChallenge(pi) {
    const pend = this.pending;
    if (pi !== this.cur || !pend || !pend.challengeable) return { error: "Can't challenge" };
    this.vuln = [];
    this.pending = null;
    const by = pend.by;
    if (pend.guilty) {
      this.say(`Challenge succeeded! ${this.nm(by)} had a ${pend.color} card and draws the penalty.`);
      if (pend.kind === 'n') this.drawCards(by, pend.total); else this.drawUntil(by, pend.color);
      // challenger keeps their turn
    } else {
      this.say(`Challenge failed! ${this.nm(by)} was innocent. ${this.nm(pi)} draws the penalty +2.`);
      if (pend.kind === 'n') this.drawCards(pi, pend.total + 2); else { this.drawUntil(pi, pend.color); this.drawCards(pi, 2); }
      if (this.phase === 'play') this.cur = this.step(pi, 1);
    }
    return this.fin();
  }

  doDraw(pi) {
    if (pi !== this.cur) return { error: 'Not your turn' };
    if (this.await) return { error: 'Waiting for a colour choice' };
    if (this.pending) return { error: 'Answer the pending penalty first' };
    if (this.drew != null) return { error: 'You already drew' };
    if (!this.rules.voluntaryDraw && this.hasPlayable(pi)) return { error: 'You have a playable card' };
    const p = this.players[pi];
    this.vuln = [];
    let found = null, got = 0;
    if (this.rules.drawUntilPlayable) {
      for (;;) {
        const c = this.drawCard();
        if (!c) break;
        p.hand.push(c); got++;
        if (this.checkMercy(pi)) break;
        if (this.canPlayCard(pi, c)) { found = c; break; }
      }
    } else {
      const c = this.drawCard();
      if (c) {
        p.hand.push(c); got++;
        if (!this.checkMercy(pi) && this.canPlayCard(pi, c)) found = c;
      }
    }
    if (this.phase !== 'play') return this.fin();
    this.say(`${p.name} draws ${got} card${got === 1 ? '' : 's'}.`);
    if (p.eliminated) this.cur = this.step(pi, 1);
    else if (found) this.drew = found.id;
    else this.cur = this.step(pi, 1);
    this.settle();
    return this.fin();
  }

  doPass(pi) {
    if (pi !== this.cur || this.drew == null) return { error: 'Nothing to pass' };
    if (this.rules.forcedPlay) return { error: 'You must play the card you drew' };
    this.vuln = [];
    this.drew = null;
    this.cur = this.step(pi, 1);
    this.settle();
    return this.fin();
  }

  doChoose(pi, a) {
    const aw = this.await;
    if (!aw || aw.player !== pi) return { error: 'Nothing to choose' };
    if (!this.colors().includes(a.color)) return { error: 'Choose a colour' };
    this.await = null;
    this.vuln = [];
    this.color = a.color;
    if (aw.type === 'roulette') {
      const v = aw.victim != null ? aw.victim : pi;
      const g = this.drawUntil(v, a.color);
      this.say(`${this.nm(pi)} chose ${a.color}${v === pi ? '' : ' for ' + this.nm(v)}; ${this.nm(v)} draws ${g} card(s), then loses a turn.`);
      if (this.phase === 'play') this.cur = this.step(v, 1);
    } else {
      this.say(`${this.nm(pi)} chose ${a.color}.`);
      if (aw.after === 'advance') this.cur = this.step(pi, 1);
      else this.cur = pi;
    }
    if (this.phase === 'play') this.settle();
    return this.fin();
  }

  doUno(pi) {
    const p = this.players[pi];
    if (p.hand.length === 1 && !p.called) { p.called = true; this.vuln = this.vuln.filter((i) => i !== pi); this.say(`${p.name}: UNO!`); return this.fin(); }
    const victims = this.vuln.filter((i) => i !== pi && this.players[i].hand.length === 1 && !this.players[i].called);
    if (victims.length) {
      for (const v of victims) {
        this.say(`${p.name} caught ${this.nm(v)} without saying UNO! +${this.rules.unoPenalty} cards.`);
        this.drawCards(v, this.rules.unoPenalty);
      }
      this.vuln = [];
      return this.fin();
    }
    if (p.hand.length === 2 && pi === this.cur) { p.preUno = true; return { ok: true }; }
    return { error: 'Nothing to call right now' };
  }

  midTurn(i) { return !!this.await && (this.await.player === i || this.await.by === i); }

  afterAction() {
    this.players.forEach((p, i) => {
      if (p.hand.length !== 1) { p.called = false; p.flagged = false; }
      else if (!p.called && !p.flagged && !this.midTurn(i)) { // not while they are still mid-turn (e.g. choosing a colour)
        p.flagged = true;
        if (p.bot && Math.random() < 0.85) p.called = true;
        else this.vuln.push(i);
      }
    });
  }

  // ---------- scoring ----------
  finishPlayer(pi) {
    const p = this.players[pi];
    this.places.push(pi);
    if (this.firstFinisher == null) {
      let pts = 0;
      for (let i = 0; i < this.players.length; i++) {
        if (i === pi || this.players[i].eliminated) continue;
        for (const c of this.players[i].hand) pts += this.face(c).p || 0;
      }
      this.firstFinisher = pi;
      this.firstPts = pts + this.knockouts * 250;
      p.score += this.firstPts;
    }
    p.eliminated = true; p.finished = this.places.length;
    this.say(`${p.name} finished in place #${p.finished}!`);
  }

  endRound(w) {
    const cont = this.rules.playUntilLast && this.firstFinisher != null;
    if (cont) w = this.firstFinisher;
    for (const i of this.activeIdx()) if (!this.places.includes(i)) this.places.push(i); // whoever is left comes last
    const winner = this.players[w];
    let pts = 0, ko = 0;
    if (cont) pts = this.firstPts;
    else {
      for (let i = 0; i < this.players.length; i++) {
        if (i === w || this.players[i].eliminated) continue;
        for (const c of this.players[i].hand) pts += this.face(c).p || 0;
      }
      ko = this.knockouts * 250;
      winner.score += pts + ko;
    }
    this.phase = 'roundEnd';
    this.pending = null; this.await = null; this.drew = null; this.vuln = [];
    this.summary = {
      winner: w, points: pts + ko, knockoutBonus: ko, places: cont ? this.places.slice() : null,
      hands: this.players.map((p) => p.hand.map((c) => this.face(c))),
    };
    this.say(`${winner.name} wins the round and scores ${pts + ko} points!`);
    const target = this.rules.targetScore;
    if (target > 0 && winner.score >= target) {
      this.phase = 'gameEnd';
      this.gameWinner = w;
      this.say(`${winner.name} WINS THE GAME!`);
    }
  }

  nextRound() {
    if (this.phase === 'roundEnd') { this.startRound(); return { ok: true }; }
    if (this.phase === 'gameEnd') {
      for (const p of this.players) p.score = 0;
      this.gameWinner = null; this.round = 0; this.dealer = -1;
      this.startRound();
      return { ok: true };
    }
    return { error: 'Round still in progress' };
  }

  // ---------- views ----------
  legalFor(pi) {
    const p = this.players[pi];
    if (this.phase !== 'play' || p.eliminated || this.await) return [];
    if (pi === this.cur) {
      if (this.drew != null) return this.canPlayCard(pi, p.hand.find((c) => c.id === this.drew) || {}) ? [this.drew] : [];
      return p.hand.filter((c) => this.canPlayCard(pi, c)).map((c) => c.id);
    }
    return p.hand.filter((c) => this.canJumpIn(pi, c)).map((c) => c.id);
  }

  view(pi) {
    const me = this.players[pi];
    const mine = pi === this.cur && this.phase === 'play' && !this.await;
    const top = this.discard && this.discard.length ? this.topFace() : null;
    const pend = this.pending;
    return {
      variant: this.variant, rules: this.rules, phase: this.phase, round: this.round, side: this.side,
      color: this.color, dir: this.dir, cur: this.cur, dealer: this.dealer,
      top, drawCount: this.drawPile ? this.drawPile.length : 0,
      pending: pend ? { kind: pend.kind, total: pend.total, by: pend.by, color: pend.color, challengeable: pend.challengeable } : null,
      await: this.await ? { type: this.await.type, player: this.await.player, victim: this.await.victim } : null,
      players: this.players.map((p) => ({ id: p.id, name: p.name, bot: p.bot, count: p.hand.length, eliminated: p.eliminated, finished: p.finished || 0, score: p.score, called: p.called, last: p.last || null })),
      you: pi,
      hand: me && !me.eliminated ? me.hand.map((c) => ({ id: c.id, f: this.face(c) })) : [],
      legal: this.legalFor(pi),
      canDraw: mine && !pend && this.drew == null && (this.rules.voluntaryDraw || !this.hasPlayable(pi)),
      canPass: mine && this.drew != null && !this.rules.forcedPlay,
      canChallenge: mine && !!pend && pend.challengeable,
      canAccept: mine && !!pend,
      drew: mine ? this.drew : null,
      colors: this.colors(),
      sevenZero: this.rules.sevenZero,
      vulnerable: this.vuln.filter((i) => i !== pi && this.players[i].hand.length === 1 && !this.players[i].called && !this.midTurn(i)),
      log: this.log.slice(-40), logN: this.logCount || 0, lastPlay: this.lastPlay || null,
      summary: this.summary,
      gameWinner: this.gameWinner,
    };
  }
}

module.exports = { Game, RULE_DEFS, VARIANTS, defaultRules, sanitizeRule, buildDeck, descFace, COLOR_SETS };
