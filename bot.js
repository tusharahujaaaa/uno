'use strict';
// Simple bot: returns an action object for seat `pi`, or null if it has nothing to do.

function mostCommonColor(game, pi, exceptCardId) {
  const counts = {};
  for (const c of game.colors()) counts[c] = 0;
  for (const c of game.players[pi].hand) {
    if (c.id === exceptCardId) continue;
    const f = game.face(c);
    if (f.c !== 'wild') counts[f.c]++;
  }
  const best = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const top = best.filter((e) => e[1] === best[0][1]);
  return top[Math.floor(Math.random() * top.length)][0];
}

function score(f) {
  // lower = play earlier
  if (f.t === 'num') return 10 - f.n * 0.1 + (10 - f.n);
  if (f.c === 'wild') return 100;
  return 40;
}

function fewestColor(game, pi) {
  const counts = {};
  for (const c of game.colors()) counts[c] = 0;
  for (const c of game.players[pi].hand) { const f = game.face(c); if (f.c !== 'wild') counts[f.c]++; }
  const best = Object.entries(counts).sort((a, b) => a[1] - b[1]);
  const low = best.filter((e) => e[1] === best[0][1]);
  return low[Math.floor(Math.random() * low.length)][0];
}
const pickOne = (a) => a[Math.floor(Math.random() * a.length)];

// ---- noob: plays any legal card at random, picks random colours, stacks/challenges by coin flip
function noobAction(game, pi) {
  const p = game.players[pi];
  const cs = game.colors();
  if (game.await) return { type: 'choose', color: pickOne(cs) };
  if (game.pending) {
    if (game.pending.challengeable && Math.random() < 0.5) return { type: 'challenge' };
    const st = p.hand.filter((c) => game.canStack(c));
    if (st.length && Math.random() < 0.35) { const c = pickOne(st); return { type: 'play', cardId: c.id, color: game.face(c).c === 'wild' ? pickOne(cs) : undefined, target: pickOne(game.activeIdx().filter((i) => i !== pi)) }; }
    return { type: 'accept' };
  }
  const legal = game.legalFor(pi);
  if (!legal.length) return game.drew != null ? { type: 'pass' } : { type: 'draw' };
  const pid = pickOne(legal); const c = p.hand.find((x) => x.id === pid);
  return { type: 'play', cardId: c.id, color: game.face(c).c === 'wild' ? pickOne(cs) : undefined, target: pickOne(game.activeIdx().filter((i) => i !== pi)) };
}

// ---- pro: saves wilds/attacks for when they hurt, dumps high numbers, keeps colour variety, hunts the leader
function proAction(game, pi) {
  const p = game.players[pi];
  if (game.await) {
    if (game.await.victim != null && game.await.victim !== pi) return { type: 'choose', color: mostCommonColor(game, pi) }; // colour I hold most = rarest left in the deck
    return { type: 'choose', color: game.await.type === 'roulette' ? fewestColor(game, pi) : mostCommonColor(game, pi) };
  }
  const others = game.activeIdx().filter((i) => i !== pi);
  const nextIdx = game.step(pi, 1);
  const next = game.players[nextIdx];
  const minOpp = Math.min(...others.map((i) => game.players[i].hand.length));
  const target = (() => { const o = [...others].sort((a, b) => game.players[a].hand.length - game.players[b].hand.length); return o[0]; })();
  const mk = (c) => ({ type: 'play', cardId: c.id, color: game.face(c).c === 'wild' ? mostCommonColor(game, pi, c.id) : undefined, target });
  if (game.pending) {
    if (game.pending.challengeable && Math.random() < 0.2) return { type: 'challenge' };
    const st = p.hand.filter((c) => game.canStack(c));
    if (st.length) {
      st.sort((a, b) => (game.face(a).c === 'wild') - (game.face(b).c === 'wild') || (game.face(b).d || 0) - (game.face(a).d || 0));
      return mk(st[0]);
    }
    return { type: 'accept' };
  }
  const legalIds = game.legalFor(pi);
  if (!legalIds.length) return game.drew != null ? { type: 'pass' } : { type: 'draw' };
  const cards = p.hand.filter((c) => legalIds.includes(c.id));
  if (p.hand.length <= 2) { const nw = cards.find((c) => game.face(c).c !== 'wild'); return mk(nw || cards[0]); }
  const colorCount = {};
  for (const c of p.hand) { const f = game.face(c); if (f.c !== 'wild') colorCount[f.c] = (colorCount[f.c] || 0) + 1; }
  const danger = next.hand.length <= 3 || minOpp <= 2;
  const val = (c) => {
    const f = game.face(c);
    let s = 0;
    if (f.c === 'wild') s += p.hand.length > 4 ? 50 : 20;
    else s -= (colorCount[f.c] || 0) * 2.6;          // steer the table colour towards the colour I hold most
    if (f.t === 'num') s -= f.n * 0.4;
    else if (f.d) s -= 14 + f.d;                              // draw cards: make them eat cards, gain tempo
    else if (['skip', 'skipall'].includes(f.t)) s -= 9;       // skips: free tempo
    else if (f.t === 'reverse') s -= game.activeIdx().length === 2 ? 9 : 2;
    else s -= 4;
    if (danger && (f.d || ['skip', 'skipall', 'roulette'].includes(f.t))) s -= 70 + (f.d || 0);
    return s;
  };
  cards.sort((a, b) => val(a) - val(b));
  return mk(cards[0]);
}

function botAction(game, pi) {
  if (game.phase !== 'play') return null;
  const p = game.players[pi];
  if (p.eliminated) return null;
  const lv = p.level || 'mid';
  if (lv === 'noob' || lv === 'pro') {
    if (game.await ? game.await.player !== pi : game.cur !== pi) return null;
    return lv === 'noob' ? noobAction(game, pi) : proAction(game, pi);
  }
  if (p.eliminated) return null;
  if (game.await) {
    if (game.await.player !== pi) return null;
    if (game.await.victim != null && game.await.victim !== pi) { const cs = game.colors(); return { type: 'choose', color: cs[Math.floor(Math.random() * cs.length)] }; }
    return { type: 'choose', color: mostCommonColor(game, pi) };
  }
  if (game.cur !== pi) return null;

  if (game.pending) {
    if (game.pending.challengeable && Math.random() < 0.3) return { type: 'challenge' };
    const stackers = p.hand.filter((c) => game.canStack(c));
    if (stackers.length && Math.random() < 0.8) {
      const c = stackers[Math.floor(Math.random() * stackers.length)];
      const f = game.face(c);
      return { type: 'play', cardId: c.id, color: f.c === 'wild' ? mostCommonColor(game, pi, c.id) : undefined, target: pickTarget(game, pi) };
    }
    return { type: 'accept' };
  }

  const legalIds = game.legalFor(pi);
  if (!legalIds.length) {
    if (game.drew != null) return { type: 'pass' };
    return { type: 'draw' };
  }
  const cards = p.hand.filter((c) => legalIds.includes(c.id));
  // prefer non-wild cards; among them, prefer cards that match our dominant colour
  cards.sort((a, b) => score(game.face(a)) - score(game.face(b)));
  let pick = cards[0];
  // sometimes play an attack card when the next player is low on cards
  const next = game.players[game.step(pi, 1)];
  if (next.hand.length <= 2) {
    const atk = cards.find((c) => game.face(c).d || ['skip', 'skipall', 'roulette'].includes(game.face(c).t));
    if (atk) pick = atk;
  }
  const f = game.face(pick);
  return {
    type: 'play', cardId: pick.id,
    color: f.c === 'wild' ? mostCommonColor(game, pi, pick.id) : undefined,
    target: pickTarget(game, pi),
  };
}

function pickTarget(game, pi) {
  const others = game.activeIdx().filter((i) => i !== pi);
  others.sort((a, b) => game.players[a].hand.length - game.players[b].hand.length);
  return others[0];
}

module.exports = { botAction };
