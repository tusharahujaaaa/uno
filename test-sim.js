'use strict';
// Bot-vs-bot simulation: checks the engine never crashes, never loses/duplicates cards, and games finish.
const { Game, RULE_DEFS, defaultRules, buildDeck } = require('./engine');
const { botAction } = require('./bot');

const expected = { standard112: 112, standard108: 108, flip: 112, nomercy: 168 };

function totalCards(g) {
  let n = g.drawPile.length + g.discard.length + g.setAside.length;
  for (const p of g.players) n += p.hand.length;
  return n;
}

function randomRules(variant) {
  const r = defaultRules(variant);
  for (const d of RULE_DEFS) {
    if (!d.variants.includes(variant)) continue;
    if (d.type === 'bool' && Math.random() < 0.4) r[d.key] = !r[d.key];
  }
  r.targetScore = 200;
  return r;
}

let games = 0, rounds = 0, failures = 0;
function runOne(variant, rules, nPlayers) {
  const seats = Array.from({ length: nPlayers }, (_, i) => ({ id: 'b' + i, name: 'Bot' + i, bot: true }));
  const g = new Game(variant, rules, seats);
  const want = variant === 'standard' ? (rules.deck112 ? 111 : 108) : variant === 'flip' ? 112 : 168;
  g.startRound();
  let steps = 0, roundCount = 1;
  while (steps++ < 20000) {
    if (g.phase === 'gameEnd') break;
    if (g.phase === 'roundEnd') { if (roundCount++ > 30) break; rounds++; g.nextRound(); continue; }
    const actor = g.await ? g.await.player : g.cur;
    const a = botAction(g, actor);
    if (!a) { console.error('bot has no action', variant, JSON.stringify(g.view(actor)).slice(0, 300)); failures++; return; }
    const res = g.act(actor, a);
    if (res.error) {
      console.error('bot action rejected:', res.error, JSON.stringify(a), variant);
      failures++; return;
    }
    const tc = totalCards(g);
    if (tc !== want) { console.error(`card count ${tc} != ${want}`, variant); failures++; return; }
    const ids = new Set();
    for (const c of [...g.drawPile, ...g.discard, ...g.setAside, ...g.players.flatMap((p) => p.hand)]) {
      if (ids.has(c.id)) { console.error('duplicate card id', c.id); failures++; return; }
      ids.add(c.id);
    }
  }
  if (steps >= 20000) { console.error('game did not finish', variant); failures++; }
  games++;
}

for (const v of ['standard', 'flip', 'nomercy']) {
  const d = buildDeck(v, defaultRules(v));
  console.log(v, 'deck size', d.length);
}
const N = Number(process.argv[2] || 150);
for (let i = 0; i < N; i++) {
  for (const v of ['standard', 'flip', 'nomercy']) {
    runOne(v, i % 3 === 0 ? defaultRules(v) : randomRules(v), 2 + Math.floor(Math.random() * 5));
  }
}
console.log(`games=${games} rounds=${rounds} failures=${failures}`);
process.exit(failures ? 1 : 0);
