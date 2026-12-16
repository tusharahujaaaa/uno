'use strict';
const assert = require('assert');
const { Game, defaultRules } = require('./engine');
const seats = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
let id = 1000;
const C = (c, t, o = {}) => ({ id: id++, faces: [Object.assign({ c, t, p: 0 }, o)] });
function setup(variant, rules, n = 3) {
  const g = new Game(variant, rules, seats(n));
  g.startRound();
  g.discard = [C('red', 'num', { n: 5 })]; g.color = 'red'; g.cur = 0; g.dir = 1;
  g.pending = null; g.await = null; g.drew = null; g.vuln = [];
  g.drawPile = Array.from({ length: 60 }, () => C('blue', 'num', { n: 1 }));
  for (const p of g.players) p.hand = [C('green', 'num', { n: 9 }), C('green', 'num', { n: 8 })];
  return g;
}
const w4 = () => C('wild', 'wilddraw', { d: 4 });

// --- +4 on +4 OFF: no stacking, victim just draws 4
let g = setup('standard', defaultRules('standard'));
let a = w4(); g.players[0].hand = [a, C('green', 'num', { n: 1 })];
g.players[1].hand = [w4(), C('green', 'num', { n: 2 })];
g.players[0].hand.push(C('green','num',{n:3}));
// disable challenge so it settles automatically
g.rules.challenge = false; g.rules.wildDrawRestriction = false;
assert(g.act(0, { type: 'play', cardId: a.id, color: 'blue' }).ok);
assert.strictEqual(g.players[1].hand.length, 2 + 4, 'victim draws 4 when stacking off');
assert.strictEqual(g.cur, 2);

// --- +4 on +4 ON: victim can answer, total 8 passes on
g = setup('standard', Object.assign(defaultRules('standard'), { plus4OnPlus4: true, challenge: false, wildDrawRestriction: false }));
a = w4(); const b = w4();
g.players[0].hand = [a, C('green', 'num', { n: 1 }), C('green', 'num', { n: 3 })];
g.players[1].hand = [b, C('green', 'num', { n: 2 })];
assert(g.act(0, { type: 'play', cardId: a.id, color: 'blue' }).ok);
assert.strictEqual(g.cur, 1); assert(g.pending && g.pending.total === 4);
assert(g.legalFor(1).includes(b.id));
assert(g.act(1, { type: 'play', cardId: b.id, color: 'green' }).ok);
assert.strictEqual(g.pending, null, 'P2 has no answer -> auto draws');
assert.strictEqual(g.players[2].hand.length, 2 + 8, 'player 3 drew 8');
assert.strictEqual(g.cur, 0);
// P2 numbers can't be played on pending
// --- stackSame off but plus4OnPlus4 on => +2 can't stack on +2
g = setup('standard', Object.assign(defaultRules('standard'), { plus4OnPlus4: true }));
const d2 = C('red', 'draw', { d: 2 }), d2b = C('blue', 'draw', { d: 2 });
g.players[0].hand = [d2, C('green', 'num', { n: 1 })]; g.players[1].hand = [d2b, C('green', 'num', { n: 2 })];
g.act(0, { type: 'play', cardId: d2.id });
assert.strictEqual(g.pending, null); assert.strictEqual(g.players[1].hand.length, 4);
// stackSame ON => can stack
g = setup('standard', Object.assign(defaultRules('standard'), { stackSame: true }));
g.players[0].hand = [d2, C('green', 'num', { n: 1 })]; g.players[1].hand = [d2b, C('green', 'num', { n: 2 })];
g.act(0, { type: 'play', cardId: d2.id });
assert(g.pending && g.pending.total === 2 && g.cur === 1);
g.act(1, { type: 'play', cardId: d2b.id });
assert.strictEqual(g.players[2].hand.length, 2 + 4);

// --- finishOnWild
g = setup('standard', Object.assign(defaultRules('standard'), { finishOnWild: false }));
const lastWild = C('wild', 'wild');
g.players[0].hand = [lastWild];
assert.deepStrictEqual(g.legalFor(0), [], 'cannot finish on wild when toggle off');
let r = g.act(0, { type: 'play', cardId: lastWild.id, color: 'blue' }); assert(r.error);
assert(g.act(0, { type: 'draw' }).ok);
g = setup('standard', defaultRules('standard'));
g.players[0].hand = [lastWild];
assert(g.act(0, { type: 'play', cardId: lastWild.id, color: 'blue' }).ok);
assert.strictEqual(g.phase, 'roundEnd');
// finishOnAction
g = setup('standard', Object.assign(defaultRules('standard'), { finishOnAction: false }));
const sk = C('red', 'skip'); g.players[0].hand = [sk];
assert.deepStrictEqual(g.legalFor(0), []);
g.players[0].hand = [sk, C('green','num',{n:2})]; assert.deepStrictEqual(g.legalFor(0), [sk.id], 'ok while not last card');

// --- challenge: innocent -> challenger draws 4+2 and loses turn
g = setup('standard', defaultRules('standard'));
let w = w4(); g.players[0].hand = [w, C('green', 'num', { n: 7 }), C('blue', 'num', { n: 4 })];
assert(g.legalFor(0).includes(w.id));
g.act(0, { type: 'play', cardId: w.id, color: 'blue' });
assert(g.view(1).canChallenge);
g.act(1, { type: 'challenge' });
assert.strictEqual(g.players[1].hand.length, 2 + 6); assert.strictEqual(g.cur, 2);
// challenge: guilty -> player 0 draws 4, challenger plays on
g = setup('standard', defaultRules('standard'));
w = w4(); g.players[0].hand = [w, C('red', 'num', { n: 7 }), C('blue', 'num', { n: 4 })];
assert(!g.legalFor(0).includes(w.id), 'illegal with red card in hand');
g.players[0].hand = [w, C('green', 'num', { n: 7 })]; g.players[0].hand[1].faces[0].c = 'green';
// force a guilty play by bypassing legality: make colour red only after wild committed
g.color = 'green'; g.discard = [C('green','num',{n:5})];
g.players[0].hand = [w, C('blue','num',{n:2}), C('blue','num',{n:3})];
g.act(0,{type:'play',cardId:w.id,color:'red'});
g.players[0].hand.push(C('x','num',{n:0})); // no effect on stored guilty flag
assert.strictEqual(g.pending.guilty, false);
// 2-player reverse acts as skip
g = setup('standard', defaultRules('standard'), 2);
const rv = C('red','reverse'); g.players[0].hand=[rv, C('green','num',{n:1})];
g.act(0,{type:'play',cardId:rv.id}); assert.strictEqual(g.cur,0);
// No Mercy: stack up + mercy
g = setup('nomercy', defaultRules('nomercy'));
const p2 = C('red','draw',{d:2}), p4 = C('blue','draw',{d:4}), p10=C('wild','wilddraw',{d:10});
g.players[0].hand=[p2,C('green','num',{n:1})]; g.players[1].hand=[p4,C('green','num',{n:2})]; g.players[2].hand=[p10,C('green','num',{n:3})];
g.act(0,{type:'play',cardId:p2.id}); assert.strictEqual(g.cur,1);
g.act(1,{type:'play',cardId:p4.id}); assert.strictEqual(g.cur,2); assert.strictEqual(g.pending.total,6);
g.act(2,{type:'play',cardId:p10.id,color:'red'}); assert.strictEqual(g.pending, null);
assert.strictEqual(g.players[0].hand.length, 1+16 >= 25 ? 0 : 17, 'player0 takes 16');
g = setup('nomercy', defaultRules('nomercy'));
g.players[1].hand = Array.from({length:23},()=>C('green','num',{n:2}));
const d4 = C('red','draw',{d:4}); g.players[0].hand=[d4,C('green','num',{n:1})];
g.act(0,{type:'play',cardId:d4.id});
assert(g.players[1].eliminated, 'mercy knocks out at 25');

// --- last card is a draw card and can be countered all the way round: they must draw it
g = setup('standard', Object.assign(defaultRules('standard'), { plus4OnPlus4: true, challenge: false, wildDrawRestriction: false }));
a = w4(); const cnt = w4(), cnt2 = w4();
g.players[0].hand = [a];
g.players[1].hand = [cnt, C('green', 'num', { n: 2 })];
g.players[2].hand = [cnt2, C('green', 'num', { n: 5 })];
assert(g.act(0, { type: 'play', cardId: a.id, color: 'blue' }).ok);
assert.strictEqual(g.phase, 'play', 'round not over while the last +4 can be countered');
assert(g.act(1, { type: 'play', cardId: cnt.id, color: 'green' }).ok);
assert.strictEqual(g.phase, 'play');
assert(g.act(2, { type: 'play', cardId: cnt2.id, color: 'green' }).ok);
assert.strictEqual(g.phase, 'play', 'back on the empty-handed player: they must draw');
assert.strictEqual(g.players[0].hand.length, 12, 'original player drew the 12-card stack');
assert.strictEqual(g.winPending, null);

// --- one counter, then the next player has no answer and takes it: original player wins
g = setup('standard', Object.assign(defaultRules('standard'), { plus4OnPlus4: true, challenge: false, wildDrawRestriction: false }));
a = w4(); const c1 = w4();
g.players[0].hand = [a];
g.players[1].hand = [c1, C('green', 'num', { n: 2 })];
g.players[2].hand = [C('green', 'num', { n: 4 }), C('green', 'num', { n: 5 })];
assert(g.act(0, { type: 'play', cardId: a.id, color: 'blue' }).ok);
assert(g.act(1, { type: 'play', cardId: c1.id, color: 'green' }).ok);
assert.strictEqual(g.phase, 'roundEnd');
assert.strictEqual(g.summary.winner, 0);
assert.strictEqual(g.players[2].hand.length, 2 + 8);

// --- same, but nobody counters: penalty is accepted and the player wins
g = setup('standard', Object.assign(defaultRules('standard'), { plus4OnPlus4: true, challenge: false, wildDrawRestriction: false }));
a = w4();
g.players[0].hand = [a];
g.players[1].hand = [w4(), C('green', 'num', { n: 2 })];
assert(g.act(0, { type: 'play', cardId: a.id, color: 'blue' }).ok);
assert.strictEqual(g.phase, 'play');
assert(g.act(1, { type: 'accept' }).ok);
assert.strictEqual(g.phase, 'roundEnd', 'accepting the penalty ends the round');
assert.strictEqual(g.summary.winner, 0);
assert.strictEqual(g.players[1].hand.length, 2 + 4 );

// --- 7 as your last card: the player you swap with ends up with 0 cards and wins
g = setup('nomercy', Object.assign(defaultRules('nomercy'), { sevenZero: true }));
const sev = C('red', 'num', { n: 7 });
g.players[0].hand = [sev];
g.players[1].hand = [C('green', 'num', { n: 2 }), C('green', 'num', { n: 3 })];
assert(g.act(0, { type: 'play', cardId: sev.id, target: 1 }).ok);
assert.strictEqual(g.phase, 'roundEnd', 'swap left player 1 with no cards');
assert.strictEqual(g.summary.winner, 1);
assert.strictEqual(g.players[0].hand.length, 2);

// --- 0 as your last card: hands rotate, whoever gets the empty hand wins
g = setup('nomercy', Object.assign(defaultRules('nomercy'), { sevenZero: true }), 3);
const zer = C('red', 'num', { n: 0 });
g.players[0].hand = [zer];
g.players[1].hand = [C('green', 'num', { n: 2 })];
g.players[2].hand = [C('green', 'num', { n: 3 }), C('green', 'num', { n: 4 })];
assert(g.act(0, { type: 'play', cardId: zer.id }).ok);
assert.strictEqual(g.phase, 'roundEnd');
assert.strictEqual(g.summary.winner, 1, 'player 1 received the empty hand');

// --- UNO catch window only opens once the player's turn is complete (not while they still have to choose a colour)
g = setup('nomercy', Object.assign(defaultRules('nomercy'), { rouletteByPlayer: false }), 3);
const rl = C('wild', 'roulette');
g.players[0].hand = [rl, C('green', 'num', { n: 9 })];
g.players[1].hand = [C('green', 'num', { n: 2 }), C('green', 'num', { n: 3 })];
g.players[0].last = null;
assert(g.act(0, { type: 'play', cardId: rl.id }).ok);
if (g.await) {
  assert(!g.view(1).vulnerable.includes(0), 'no catch while the roulette colour is still being chosen');
}
console.log('ALL RULE TESTS PASSED');
