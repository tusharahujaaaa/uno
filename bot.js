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

function botAction(game, pi) {
  if (game.phase !== 'play') return null;
  const p = game.players[pi];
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
