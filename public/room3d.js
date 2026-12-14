import * as THREE from 'three';

// 3D casino-lounge table scene. Purely visual: the game state comes from the server via Room3D.update(G).
// Your own hand stays as DOM cards (reliable on phones); opponents, piles and played cards live here.

const TABLE_Y = 2.7;          // felt surface
const FELT_R = 3.6;
const SEAT_R = 5.6;
const CW = 0.95, CT = 0.035, CH = 1.35;
const DRAW_POS = new THREE.Vector3(-1.25, TABLE_Y, 0.1);
const DISC_POS = new THREE.Vector3(1.15, TABLE_Y, 0.1);
const HEX = { red: 0xe53935, yellow: 0xf9c80e, green: 0x2e9e4f, blue: 0x1e78d6, pink: 0xec4899, teal: 0x14b8a6, orange: 0xf97316, purple: 0x8b5cf6 };
const coarse = matchMedia('(pointer:coarse)').matches;

let quality = localStorage.getItem('uno.gfx') || (coarse ? 'low' : 'high');
let renderer, scene, camera, canvas;
let ready = false, running = false, failed = false, lost = false;
let discFill, spot, fill, hemi, discLight, ringDisc, ringDraw, turnRing, arrows, drawPile, chandelier, lightCone, dust;
const tweens = [];
const seats = [];
let discardStack = [];
let prev = { round: null, n: 0, counts: [], lastPlayN: -1, you: -1, nPlayers: 0 };
let lastG = null, pendingTop = null;
let mood = 0, moodTarget = 0, portrait = false;
const time0 = performance.now();
const texCache = new Map();
let backTex, edgeMat, backMat, fanMat, bodyGeo, faceGeo, backGeo;
const M = {};

// ---------------------------------------------------------------- helpers
const rnd = (a, b) => a + Math.random() * (b - a);
function ctex(w, h, draw, rx = 1, ry = 1, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = quality === 'high' ? 8 : 2;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function std(color, rough = .6, metal = 0, extra = {}) { return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough, metalness: metal }, extra)); }
const SHADOWS = () => quality === 'high';
function box(w, h, d, mat, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = SHADOWS(); m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
function ball(r, mat, x, y, z, parent, sx = 1, sy = 1, sz = 1, seg = 16) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg - 4)), mat);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = SHADOWS();
  if (parent) parent.add(m);
  return m;
}
function limb(a, b, r, mat, parent, r2) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r2 ?? r, r, len, 12), mat);
  m.position.copy(a).addScaledVector(d, .5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  m.castShadow = SHADOWS();
  parent.add(m);
  return m;
}
function rrShape(w, h, r) {
  const x = -w / 2, y = -h / 2, s = new THREE.Shape();
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

// ---------------------------------------------------------------- textures
function woodTex(base = [92, 52, 28], rx = 1, ry = 1) {
  return ctex(512, 512, (g, w, h) => {
    g.fillStyle = `rgb(${base})`; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 300; i++) {
      const y = Math.random() * h, a = rnd(.04, .2);
      g.strokeStyle = Math.random() < .55 ? `rgba(20,8,2,${a})` : `rgba(255,190,120,${a * .6})`;
      g.lineWidth = rnd(.5, 3);
      g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= w; x += 64) g.lineTo(x, y + Math.sin(x * .02 + i) * rnd(1, 6));
      g.stroke();
    }
  }, rx, ry);
}
function floorTex() {
  return ctex(1024, 1024, (g, w, h) => {
    const pw = 128;
    for (let i = 0; i < w / pw; i++) {
      g.fillStyle = `hsl(24 45% ${rnd(11, 19)}%)`; g.fillRect(i * pw, 0, pw, h);
      for (let k = 0; k < 50; k++) { g.strokeStyle = `rgba(0,0,0,${rnd(.05, .2)})`; g.lineWidth = rnd(.5, 2); const x = i * pw + rnd(4, pw - 4); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + rnd(-6, 6), h); g.stroke(); }
      g.fillStyle = 'rgba(0,0,0,.75)'; g.fillRect(i * pw, 0, 2, h);
      for (let y = rnd(0, 300); y < h; y += rnd(350, 600)) g.fillRect(i * pw, y, pw, 2);
    }
  }, 4, 4);
}
function brickTex() {
  return ctex(512, 512, (g, w, h) => {
    g.fillStyle = '#1e1310'; g.fillRect(0, 0, w, h);
    const bh = 32, bw = 78;
    for (let r = 0; r < h / bh; r++) for (let x = -(r % 2) * bw / 2; x < w; x += bw) { g.fillStyle = `hsl(${rnd(8, 18)} ${rnd(35, 50)}% ${rnd(14, 25)}%)`; g.fillRect(x + 2, r * bh + 2, bw - 4, bh - 4); }
    for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(0,0,0,${rnd(.04, .12)})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  }, 5, 1.8);
}
function feltTex() {
  return ctex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#1b6a3a'; g.fillRect(0, 0, w, h);
    const grad = g.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, w / 2);
    grad.addColorStop(0, 'rgba(60,170,100,.35)'); grad.addColorStop(1, 'rgba(0,30,10,.5)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60000; i++) { g.fillStyle = Math.random() < .5 ? `rgba(0,0,0,${rnd(.03, .1)})` : `rgba(160,255,190,${rnd(.02, .07)})`; g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
    g.strokeStyle = 'rgba(214,176,86,.85)'; g.lineWidth = 6; g.beginPath(); g.arc(w / 2, h / 2, w / 2 * .93, 0, 7); g.stroke();
    g.strokeStyle = 'rgba(214,176,86,.4)'; g.lineWidth = 3; g.beginPath(); g.arc(w / 2, h / 2, w / 2 * .87, 0, 7); g.stroke();
    g.font = '900 150px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(214,176,86,.16)'; g.fillText('UNO', w / 2, h / 2 + 4);
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; g.fillStyle = 'rgba(214,176,86,.5)'; g.beginPath(); g.arc(w / 2 + Math.cos(a) * w / 2 * .8, h / 2 + Math.sin(a) * w / 2 * .8, 5, 0, 7); g.fill(); }
  }, 1, 1);
}
function rugTex() {
  return ctex(1024, 1024, (g, w, h) => {
    const c = w / 2;
    g.fillStyle = '#4a0f14'; g.beginPath(); g.arc(c, c, c, 0, 7); g.fill();
    for (const [r, lw] of [[c - 20, 10], [c - 52, 3], [c * .55, 4], [c * .28, 3]]) { g.strokeStyle = '#c9a24a'; g.lineWidth = lw; g.beginPath(); g.arc(c, c, r, 0, 7); g.stroke(); }
    g.strokeStyle = 'rgba(201,162,74,.45)'; g.lineWidth = 2;
    for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2; g.beginPath(); g.moveTo(c + Math.cos(a) * c * .6, c + Math.sin(a) * c * .6); g.lineTo(c + Math.cos(a) * c * .88, c + Math.sin(a) * c * .88); g.stroke(); }
    for (let i = 0; i < 20000; i++) { g.fillStyle = `rgba(0,0,0,${rnd(.04, .1)})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  });
}
function signTex() {
  return ctex(512, 192, (g, w, h) => {
    g.fillStyle = '#0b0707'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#c9a24a'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20);
    g.font = '900 120px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = '#ff3b30'; g.shadowBlur = 24; g.fillStyle = '#ffd54f'; g.fillText('UNO', w / 2, h / 2 + 6);
  });
}

// ---------------------------------------------------------------- cards
const TXT = { red: '#e53935', yellow: '#8a6d00', green: '#2e9e4f', blue: '#1e78d6', pink: '#ec4899', teal: '#0f8f82', orange: '#d9560a', purple: '#7c4be0', wild: '#222' };
const HEXS = { red: '#e53935', yellow: '#f9c80e', green: '#2e9e4f', blue: '#1e78d6', pink: '#ec4899', teal: '#14b8a6', orange: '#f97316', purple: '#8b5cf6' };
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
const faceKey = (f) => [f.c, f.t, f.n, f.d].join('|');
function isDarkFace(f) { return ['pink', 'teal', 'orange', 'purple'].includes(f.c) || ['skipall', 'wildcolor'].includes(f.t); }
function drawFace(g, W, H, f) {
  const s = window.UNO.sym(f), dk = isDarkFace(f), k = W / 256;
  g.save(); g.scale(k, k); W = 256; H = 358;
  g.fillStyle = dk ? '#0e0e0e' : '#fdfdfb'; rr(g, 0, 0, W, H, 24); g.fill();
  rr(g, 13, 13, W - 26, H - 26, 15); g.save(); g.clip();
  if (f.c === 'wild') {
    const cols = dk ? ['#ec4899', '#14b8a6', '#f97316', '#8b5cf6'] : ['#e53935', '#1e78d6', '#2e9e4f', '#f9c80e'];
    g.fillStyle = cols[0]; g.fillRect(0, 0, W / 2, H / 2); g.fillStyle = cols[1]; g.fillRect(W / 2, 0, W / 2, H / 2);
    g.fillStyle = cols[2]; g.fillRect(0, H / 2, W / 2, H / 2); g.fillStyle = cols[3]; g.fillRect(W / 2, H / 2, W / 2, H / 2);
  } else { g.fillStyle = HEXS[f.c] || '#444'; g.fillRect(0, 0, W, H); }
  const gl = g.createLinearGradient(0, 0, W, H); gl.addColorStop(0, 'rgba(255,255,255,.18)'); gl.addColorStop(.5, 'rgba(255,255,255,0)'); gl.addColorStop(1, 'rgba(0,0,0,.18)');
  g.fillStyle = gl; g.fillRect(0, 0, W, H);
  g.restore();
  g.save(); g.translate(W / 2, H / 2); g.rotate(-0.4);
  g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 8; g.shadowOffsetY = 3;
  g.fillStyle = '#fffaf0'; g.beginPath(); g.ellipse(0, 0, 80, 120, 0, 0, 7); g.fill();
  g.shadowColor = 'transparent';
  g.fillStyle = TXT[f.c] || '#222'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const big = s.big;
  g.font = `900 ${big.length > 2 ? 54 : big.length > 1 ? 82 : 118}px system-ui, "Segoe UI", sans-serif`;
  g.save(); g.rotate(0.0);
  g.fillText(big, 0, s.label ? -12 : 4);
  if (s.label) { g.font = '800 18px system-ui, sans-serif'; g.fillStyle = '#333'; g.fillText(s.label, 0, 66); }
  g.restore(); g.restore();
  g.fillStyle = '#fff'; g.font = '900 40px system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'top';
  g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 4;
  g.fillText(s.cn, 24, 20);
  g.save(); g.translate(W - 24, H - 20); g.rotate(Math.PI); g.fillText(s.cn, 0, 0); g.restore();
  g.restore();
}
function cardTex(f) {
  const key = faceKey(f);
  if (texCache.has(key)) return texCache.get(key);
  const t = ctex(quality === 'high' ? 320 : 192, quality === 'high' ? 448 : 269, (g, W, H) => drawFace(g, W, H, f));
  t.anisotropy = 4;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  texCache.set(key, t);
  return t;
}
function makeBackTex() {
  const t = ctex(320, 448, (g, W, H) => {
    g.save(); g.scale(1.25, 1.25); W = 256; H = 358;
    g.fillStyle = '#fdfdfb'; rr(g, 0, 0, W, H, 24); g.fill();
    g.fillStyle = '#0e0e0e'; rr(g, 13, 13, W - 26, H - 26, 15); g.fill();
    g.save(); g.translate(W / 2, H / 2); g.rotate(-0.4);
    g.fillStyle = '#d32f2f'; g.beginPath(); g.ellipse(0, 0, 84, 124, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 3; g.beginPath(); g.ellipse(0, 0, 76, 116, 0, 0, 7); g.stroke();
    g.font = '900 68px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#000'; g.fillText('UNO', 4, 6); g.fillStyle = '#ffd54f'; g.fillText('UNO', 0, 0);
    g.restore(); g.restore();
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
// A table card: rounded white body + glossy face plane (up) + back plane (down). Origin at the card's underside.
function makeFaceCard(face) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(bodyGeo, edgeMat); body.castShadow = SHADOWS(); g.add(body);
  const front = new THREE.Mesh(faceGeo, new THREE.MeshBasicMaterial({ map: cardTex(face), color: 0xe6e6e6 }));
  front.position.y = CT + .002; g.add(front);
  const back = new THREE.Mesh(backGeo, backMat); back.position.y = -.002; g.add(back);
  g.userData.front = front;
  g.scale.set(1.3, 1, 1.3);
  return g;
}
function makeFanCard() {
  const m = new THREE.Mesh(faceGeo, fanMat);
  return m;
}

// ---------------------------------------------------------------- room
function buildMaterials() {
  M.walnut = std(0x5a3219, .42, .05, { map: woodTex([92, 52, 28]) });
  M.oxblood = std(0x5a1016, .5, .05);
  M.leather = std(0x4a0c12, .38, .1);
  M.gold = std(0xc9a24a, .28, .9);
  M.felt = std(0xc0cfc0, .95, 0, { map: feltTex() });
  M.black = std(0x111111, .4, .3);
  M.glass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .05, transmission: 0, transparent: true, opacity: .28, metalness: 0 });
  M.whisky = std(0xc47a1e, .15, 0, { transparent: true, opacity: .85, emissive: 0x3a1a00, emissiveIntensity: .4 });
}
function annularSector(rIn, rOut, a0, a1, h, mat, parent, y = 0) {
  const s = new THREE.Shape();
  s.absarc(0, 0, rOut, a0, a1, false);
  s.absarc(0, 0, rIn, a1, a0, true);
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 2, curveSegments: 24 });
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, mat); m.position.y = y; m.castShadow = SHADOWS(); m.receiveShadow = true;
  parent.add(m);
  return m;
}
function buildBooth(sign, z) {
  const g = new THREE.Group();
  g.position.set(sign * 12.6, 0, z);
  if (sign < 0) g.rotation.y = Math.PI;
  const span = 1.05;
  annularSector(2.1, 3.7, -span, span, .85, M.oxblood, g, .5);
  annularSector(3.45, 3.95, -span - .05, span + .05, 2.9, M.oxblood, g, .5);
  annularSector(3.9, 4.05, -span - .05, span + .05, 2.9, M.walnut, g, .5);
  annularSector(2.05, 2.15, -span, span, .12, M.gold, g, .5);
  // coffee table: smoked glass top on gold ring cage
  const top = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, .08, 32), new THREE.MeshStandardMaterial({ color: 0x2a1c10, roughness: .1, metalness: .3, transparent: true, opacity: .8 }));
  top.position.set(-.1, 1.45, 0); g.add(top);
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(.85, .035, 8, 32), M.gold); ring1.rotation.x = Math.PI / 2; ring1.position.set(-.1, 1.1, 0); g.add(ring1);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.7, .7, .06, 24), M.gold); base.position.set(-.1, .05, 0); g.add(base);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; box(.04, 1.4, .04, M.gold, -.1 + Math.cos(a) * .8, .75, Math.sin(a) * .8, g); }
  const glow = new THREE.PointLight(0xffa24a, 6, 5, 2); glow.position.set(-.1, .5, 0); g.add(glow);
  scene.add(g);
}
function artTex(variant) {
  return ctex(256, 340, (g, W, H) => {
    g.fillStyle = '#120a08'; g.fillRect(0, 0, W, H);
    const rg = g.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, 200); rg.addColorStop(0, 'rgba(255,190,100,.35)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(0, 0, W, H);
    const sets = [[['red', 'num', 7], ['yellow', 'skip'], ['blue', 'reverse']], [['green', 'draw', 2], ['wild', 'wild'], ['red', 'num', 0]], [['blue', 'num', 5], ['yellow', 'draw', 2], ['green', 'num', 9]]];
    const set = sets[variant % 3];
    set.forEach((c, i) => {
      const f = { c: c[0], t: c[1], n: c[1] === 'num' ? c[2] : undefined, d: c[1] === 'draw' ? c[2] : undefined };
      const tx = cardTex(f).image;
      g.save(); g.translate(W / 2 + (i - 1) * 46, H * .62); g.rotate((i - 1) * .34);
      g.drawImage(tx, -52, -150, 104, 146 * 1.0 + 10); g.restore();
    });
  });
}
function buildRoom() {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), std(0xffffff, .38, .12, { map: floorTex() }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const rug = new THREE.Mesh(new THREE.CircleGeometry(9.2, 64), std(0x9a8a8a, .95, 0, { map: rugTex() }));
  rug.rotation.x = -Math.PI / 2; rug.position.y = 0.02; rug.receiveShadow = true; scene.add(rug);

  const wallMat = std(0xffffff, .9, 0, { map: brickTex() });
  const wood = std(0x6a3b1d, .45, .05, { map: woodTex([84, 46, 24], 8, 1) });
  for (const [x, z, ry] of [[0, -17, 0], [0, 17, Math.PI], [-17, 0, Math.PI / 2], [17, 0, -Math.PI / 2]]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(34, 12), wallMat); w.position.set(x, 6, z); w.rotation.y = ry; w.receiveShadow = true; scene.add(w);
    const wa = new THREE.Mesh(new THREE.PlaneGeometry(34, 3.4), wood); wa.position.set(x * .997, 1.7, z * .997); wa.rotation.y = ry; scene.add(wa);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(34, .16, .22), M.gold); rail.position.set(x * .99, 3.45, z * .99); rail.rotation.y = ry; scene.add(rail);
    const base = new THREE.Mesh(new THREE.BoxGeometry(34, .35, .3), M.black); base.position.set(x * .99, .17, z * .99); base.rotation.y = ry; scene.add(base);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(34, .55, .45), M.black); crown.position.set(x * .985, 11.7, z * .985); crown.rotation.y = ry; scene.add(crown);
  }
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), std(0x140a08, 1)); ceil.rotation.x = Math.PI / 2; ceil.position.y = 12; scene.add(ceil);

  // back wall bar
  const marble = std(0x1a1210, .22, .25);
  box(13, 3.1, 1.5, marble, 0, 1.55, -14.2, scene);
  box(13.2, .16, 1.7, M.gold, 0, 3.15, -14.2, scene);
  for (let i = 0; i < 3; i++) box(13, .14, .9, M.walnut, 0, 4.6 + i * 1.45, -16.4, scene);
  const nB = 90;
  const bottles = new THREE.InstancedMesh(new THREE.CylinderGeometry(.14, .17, .95, 8), std(0xffffff, .2, .1), nB);
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  const pal = [0x2f5d2a, 0x7a4a14, 0xd4a017, 0xbfd8e0, 0x5b1a1a, 0x1b3a5c, 0xe0e0d0];
  let bi = 0;
  for (let r = 0; r < 3; r++) for (let i = 0; i < 30; i++) {
    dummy.position.set(-5.8 + i * .4, 4.6 + r * 1.45 + .55, -16.4 + rnd(-.1, .1)); dummy.scale.set(1, rnd(.8, 1.2), 1); dummy.updateMatrix();
    bottles.setMatrixAt(bi, dummy.matrix); bottles.setColorAt(bi++, col.setHex(pal[Math.floor(Math.random() * pal.length)]));
  }
  scene.add(bottles);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.95), new THREE.MeshBasicMaterial({ map: signTex() })); sign.position.set(0, 9.6, -16.9); scene.add(sign);
  // stools at the bar
  for (let i = -2; i <= 2; i++) {
    const st = new THREE.Group(); st.position.set(i * 2.2, 0, -12.2);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, 1.7, 8), M.gold); pole.position.y = .85; st.add(pole);
    const seatM = new THREE.Mesh(new THREE.CylinderGeometry(.45, .4, .25, 20), M.leather); seatM.position.y = 1.8; st.add(seatM);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(.4, .45, .06, 16), M.gold); foot.position.y = .03; st.add(foot);
    scene.add(st);
  }
  // framed card art
  const frameMat = M.gold;
  [[-9.5, 7.2, -16.85, 0], [9.5, 7.2, -16.85, 0], [-16.85, 6.4, -7, Math.PI / 2], [-16.85, 6.4, 7, Math.PI / 2], [16.85, 6.4, -7, -Math.PI / 2], [16.85, 6.4, 7, -Math.PI / 2]].forEach(([x, y, z, ry], i) => {
    const fr = new THREE.Group(); fr.position.set(x, y, z); fr.rotation.y = ry;
    box(2.7, 3.5, .12, frameMat, 0, 0, 0, fr);
    const art = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.2), new THREE.MeshBasicMaterial({ map: artTex(i) })); art.position.z = .07; fr.add(art);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(.12, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffd9a0 })); lamp.position.set(0, 1.95, .25); fr.add(lamp);
    scene.add(fr);
  });
  for (const [x, z] of [[-15.6, -10], [-15.6, 10], [15.6, -10], [15.6, 10]]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(.3, 12, 12), new THREE.MeshBasicMaterial({ color: 0xffc27a })); lamp.position.set(x, 8.2, z); scene.add(lamp);
  }
  // plants
  for (const [x, z] of [[-14, -13.5], [14, -13.5], [-14, 14], [14, 14]]) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(.7, .55, 1.3, 16), std(0x2a1a12, .5, .2)); pot.position.set(x, .65, z); scene.add(pot);
    const leaf = std(0x1f5e2a, .7);
    for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2; const l = ball(.35, leaf, x + Math.cos(a) * .45, 2.0 + (k % 3) * .35, z + Math.sin(a) * .45, scene, .6, 2.1, .6); l.rotation.z = Math.cos(a) * .5; l.rotation.x = Math.sin(a) * .5; }
  }
  buildBooth(1, -3); buildBooth(-1, -3);
  buildBooth(1, 6.5); buildBooth(-1, 6.5);
}

function buildTable() {
  const g = new THREE.Group();
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.55, 2.3, 32), M.walnut); ped.position.y = 1.4; ped.castShadow = SHADOWS(); g.add(ped);
  const col2 = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, .18, 32), M.gold); col2.position.y = 2.2; g.add(col2);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    const foot = box(.55, .28, 1.6, M.gold, Math.cos(a) * 1.8, .15, Math.sin(a) * 1.8, g); foot.rotation.y = -a;
    const arm = box(.36, .34, 1.8, M.walnut, Math.cos(a) * .95, .75, Math.sin(a) * .95, g); arm.rotation.y = -a;
    const paw = ball(.2, M.gold, Math.cos(a) * 2.5, .18, Math.sin(a) * 2.5, g, 1, .7, 1);
  }
  const top = new THREE.Mesh(new THREE.CylinderGeometry(4.05, 4.05, .28, 72), M.walnut); top.position.y = TABLE_Y - .22; top.castShadow = SHADOWS(); top.receiveShadow = true; g.add(top);
  const felt = new THREE.Mesh(new THREE.CylinderGeometry(FELT_R, FELT_R, .06, 72), M.felt); felt.position.y = TABLE_Y - .1; felt.receiveShadow = true; g.add(felt);
  const rail = new THREE.Mesh(new THREE.TorusGeometry(3.85, .3, 18, 96), M.walnut); rail.rotation.x = Math.PI / 2; rail.position.y = TABLE_Y + .0; rail.castShadow = SHADOWS(); g.add(rail);
  const pad = new THREE.Mesh(new THREE.TorusGeometry(3.74, .2, 14, 96), M.leather); pad.rotation.x = Math.PI / 2; pad.position.y = TABLE_Y + .1; g.add(pad);
  const brass = new THREE.Mesh(new THREE.TorusGeometry(3.64, .04, 8, 96), M.gold); brass.rotation.x = Math.PI / 2; brass.position.y = TABLE_Y + .03; g.add(brass);
  const outer = new THREE.Mesh(new THREE.TorusGeometry(4.12, .035, 8, 96), M.gold); outer.rotation.x = Math.PI / 2; outer.position.y = TABLE_Y - .15; g.add(outer);
  scene.add(g);
}

function buildChandelier() {
  chandelier = new THREE.Group(); chandelier.position.set(0, 9.2, 0);
  const amber = new THREE.MeshStandardMaterial({ color: 0xffb347, emissive: 0xff9a2a, emissiveIntensity: 1.5, roughness: .15, transparent: true, opacity: .92 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.9, .1, 10, 56), M.gold); ring.rotation.x = Math.PI / 2; chandelier.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.0, .08, 10, 40), M.gold); ring2.rotation.x = Math.PI / 2; ring2.position.y = -.5; chandelier.add(ring2);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 3, 8), M.gold); stem.position.y = 1.5; chandelier.add(stem);
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2;
    const d = new THREE.Mesh(new THREE.OctahedronGeometry(.26, 0), amber); d.scale.y = 1.9; d.position.set(Math.cos(a) * 1.9, -.6, Math.sin(a) * 1.9); chandelier.add(d);
    const c2 = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, .55, 4), M.gold); c2.position.set(Math.cos(a) * 1.9, -.2, Math.sin(a) * 1.9); chandelier.add(c2);
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, 1.0, 4), M.gold); sp.rotation.z = Math.PI / 2; sp.rotation.y = -a; sp.position.set(Math.cos(a) * .95, 0, Math.sin(a) * .95); chandelier.add(sp);
  }
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const d = new THREE.Mesh(new THREE.OctahedronGeometry(.2, 0), amber); d.scale.y = 1.7; d.position.set(Math.cos(a), -.95, Math.sin(a)); chandelier.add(d); }
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(.42, 14, 14), new THREE.MeshBasicMaterial({ color: 0xffe2a8 })); bulb.position.y = -.2; chandelier.add(bulb);
  scene.add(chandelier);
  lightCone = new THREE.Mesh(new THREE.ConeGeometry(4.4, 6.4, 40, 1, true), new THREE.MeshBasicMaterial({ color: 0xffc67a, transparent: true, opacity: .06, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  lightCone.position.set(0, 6.0, 0); scene.add(lightCone);
  // floating dust
  const N = 260, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { pos[i * 3] = rnd(-9, 9); pos[i * 3 + 1] = rnd(1.5, 10); pos[i * 3 + 2] = rnd(-9, 9); }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xffd9a8, size: .07, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(dust);
}

function buildLights() {
  hemi = new THREE.HemisphereLight(0xffd9a8, 0x2a1408, .62); scene.add(hemi);
  spot = new THREE.SpotLight(0xffd9a8, 320, 30, 1.0, .7, 1.7);
  spot.position.set(0, 9.0, 0); spot.target.position.set(0, TABLE_Y, 0);
  spot.castShadow = SHADOWS(); spot.shadow.mapSize.set(1536, 1536); spot.shadow.bias = -0.0004; spot.shadow.radius = 4;
  scene.add(spot, spot.target);
  fill = new THREE.PointLight(0xffb070, 80, 40, 1.6); fill.position.set(0, 6.5, 6); scene.add(fill);
  const back = new THREE.PointLight(0xff9a52, 90, 34, 1.5); back.position.set(0, 7, -11); scene.add(back);
  const rim = new THREE.PointLight(0xffc890, 40, 30, 1.6); rim.position.set(-9, 7, 4); scene.add(rim);
  const rim2 = rim.clone(); rim2.position.set(9, 7, 4); scene.add(rim2);
  discLight = new THREE.PointLight(0xffffff, 6, 5, 2); discLight.position.set(DISC_POS.x, TABLE_Y + .8, DISC_POS.z); scene.add(discLight);
}

function buildTableProps() {
  ringDisc = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.5, 64), new THREE.MeshBasicMaterial({ color: 0x888888, transparent: true, opacity: .95, side: THREE.DoubleSide }));
  discFill = new THREE.Mesh(new THREE.CircleGeometry(1.1, 48), new THREE.MeshBasicMaterial({ color: 0x888888, transparent: true, opacity: .55 }));
  { const dk = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.68, 64), new THREE.MeshBasicMaterial({ color: 0x0a0a0a, transparent: true, opacity: .85, side: THREE.DoubleSide })); dk.rotation.x = -Math.PI / 2; dk.position.set(DISC_POS.x, TABLE_Y + .01, DISC_POS.z); scene.add(dk); }
  discFill.rotation.x = -Math.PI / 2; discFill.position.set(DISC_POS.x, TABLE_Y + .008, DISC_POS.z); scene.add(discFill);
  ringDisc.rotation.x = -Math.PI / 2; ringDisc.position.set(DISC_POS.x, TABLE_Y + .012, DISC_POS.z); scene.add(ringDisc);
  ringDraw = new THREE.Mesh(new THREE.RingGeometry(.98, 1.12, 64), new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0, side: THREE.DoubleSide }));
  ringDraw.rotation.x = -Math.PI / 2; ringDraw.position.set(DRAW_POS.x, TABLE_Y + .014, DRAW_POS.z); scene.add(ringDraw);
  turnRing = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.4, 48), new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: .8, side: THREE.DoubleSide }));
  turnRing.rotation.x = -Math.PI / 2; turnRing.position.y = .05; turnRing.visible = false; scene.add(turnRing);
  arrows = new THREE.Group(); arrows.position.y = TABLE_Y + .03;
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2;
    const c = new THREE.Mesh(new THREE.ConeGeometry(.18, .45, 3), new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: .5 }));
    c.position.set(Math.cos(a) * 2.55, 0, Math.sin(a) * 2.55); c.userData.a = a; arrows.add(c);
  }
  scene.add(arrows);
  drawPile = new THREE.Group(); drawPile.position.copy(DRAW_POS);
  const body = new THREE.Mesh(bodyGeo, edgeMat); body.castShadow = true; drawPile.add(body);
  const topP = new THREE.Mesh(faceGeo, fanMat); drawPile.add(topP);
  drawPile.userData = { body, top: topP };
  scene.add(drawPile);
}

// ---------------------------------------------------------------- people & chairs
const SKIN = [0xf1c9a5, 0xe3b08a, 0xc68642, 0x8d5524, 0x6b3f1d];
const HAIR = [0x1a1210, 0x3b2314, 0x7a4a1e, 0xc9a24a, 0x6b6b6b, 0x2a2a35, 0x8b2f1b];
function makeChair() {
  const g = new THREE.Group();
  const seat = box(1.95, .4, 1.95, M.oxblood, 0, 1.55, 0, g);
  box(2.0, .08, 2.0, M.gold, 0, 1.33, 0, g);
  box(2.05, 3.0, .42, M.oxblood, 0, 3.05, -1.0, g);
  box(2.3, 3.25, .22, M.walnut, 0, 3.05, -1.2, g);
  const arc = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, .22, 20, 1, false, 0, Math.PI), M.walnut); arc.rotation.z = Math.PI / 2; arc.rotation.y = 0; arc.position.set(0, 4.68, -1.2); arc.rotation.set(Math.PI / 2, 0, Math.PI / 2); g.add(arc);
  for (const sx of [-1, 1]) {
    box(.24, 1.5, .24, M.walnut, sx * .98, 2.15, -.95, g);
    box(.2, .18, 1.6, M.walnut, sx * 1.08, 2.55, -.2, g);
    box(.22, 1.4, .22, M.walnut, sx * .88, .7, .85, g);
    box(.22, 1.4, .22, M.walnut, sx * .88, .7, -.85, g);
    ball(.15, M.gold, sx * 1.1, 4.7, -1.2, g);
    ball(.1, M.gold, sx * 1.08, 2.7, .55, g);
  }
  for (let r = 0; r < 4; r++) for (let c = -2; c <= 2; c++) ball(.05, M.gold, c * .34 + (r % 2) * .17, 2.35 + r * .5, -.78, g, 1, 1, .8, 8);
  // tufting dimples
  for (let r = 0; r < 3; r++) for (let c = -1; c <= 1; c++) ball(.035, M.black, c * .5, 2.6 + r * .55, -.79, g, 1, 1, .6, 6);
  return g;
}
function railPoint(x) { return SEAT_R - Math.sqrt(Math.max(.1, 3.82 * 3.82 - x * x)); }
function addSeatProps(group) {
  const gz = railPoint(1.55);
  const glass = new THREE.Group(); glass.position.set(1.55, TABLE_Y + .3, gz);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(.19, .15, .42, 16), M.glass); glass.add(cup);
  const liq = new THREE.Mesh(new THREE.CylinderGeometry(.165, .135, .22, 16), M.whisky); liq.position.y = -.08; glass.add(liq);
  group.add(glass);
  const cz = railPoint(-1.5);
  const colors = [0xd32f2f, 0x1e78d6, 0xf2efe6];
  colors.forEach((c, i) => {
    const h = 2 + (i % 3) * 2;
    for (let k = 0; k < h + 2; k++) {
      const chip = new THREE.Mesh(new THREE.CylinderGeometry(.16, .16, .05, 18), std(c, .5, .05));
      chip.position.set(-1.5 + i * .36 - .2, TABLE_Y + .36 + k * .052, cz - i * .05); group.add(chip);
      if (k === h + 1) { const ring = new THREE.Mesh(new THREE.TorusGeometry(.11, .01, 6, 14), M.gold); ring.rotation.x = Math.PI / 2; ring.position.set(chip.position.x, chip.position.y + .027, chip.position.z); group.add(ring); }
    }
  });
}
function makePerson(name, idx) {
  const g = new THREE.Group();
  let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 997;
  const style = (h + idx) % 6;                   // hair style
  const female = style === 2 || style === 5;
  const suitCol = new THREE.Color().setHSL(((h * 7) % 360) / 360, .5, .13);
  const suitM = std(suitCol, .7), skinM = std(SKIN[(h >> 1) % SKIN.length], .5), hairM = std(HAIR[(h >> 2) % HAIR.length], .6);
  const shirtM = std(female ? 0xe9d6c2 : 0xf6f2e8, .55);
  const dark = std(0x120d0b, .5);
  const ud = g.userData;
  // legs & lap
  for (const sx of [-1, 1]) { box(.5, .32, 1.6, suitM, sx * .38, 1.95, .7, g); limb(new THREE.Vector3(sx * .38, 1.8, 1.45), new THREE.Vector3(sx * .4, .3, 1.55), .17, suitM, g); box(.34, .18, .6, dark, sx * .4, .12, 1.7, g); }
  // torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.58, .95, 8, 18), suitM); torso.scale.set(1.12, 1, .74); torso.position.set(0, 2.95, 0); torso.castShadow = SHADOWS(); g.add(torso); ud.torso = torso;
  for (const sx of [-1, 1]) ball(.3, suitM, sx * .68, 3.55, 0, g, 1, .8, 1);
  box(.4, .95, .05, shirtM, 0, 3.05, .43, g);
  for (const sx of [-1, 1]) { const lap = box(.2, .9, .05, suitM, sx * .27, 3.05, .45, g); lap.rotation.z = sx * -.18; }
  if (!female) { box(.1, .65, .04, std(0xa3142a, .4), 0, 2.95, .47, g); } else { const nk = new THREE.Mesh(new THREE.TorusGeometry(.2, .012, 6, 20, Math.PI), M.gold); nk.position.set(0, 3.45, .35); nk.rotation.x = Math.PI * .35; nk.rotation.z = Math.PI; g.add(nk); }
  box(.12, .1, .03, std(0xe8e0d0, .6), .38, 3.2, .46, g);
  // neck + head group
  const head = new THREE.Group(); head.position.set(0, 3.95, .05); g.add(head); ud.head = head;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.17, .2, .4, 12), skinM); neck.position.set(0, 3.7, .02); g.add(neck);
  ball(.4, skinM, 0, .2, 0, head, .92, 1.08, .98, 24);
  for (const sx of [-1, 1]) {
    ball(.07, skinM, sx * .37, .16, -.02, head, .6, 1, 1, 8);
    const white = ball(.075, std(0xffffff, .3), sx * .15, .26, .36, head, 1, .8, .6, 10);
    ball(.04, std(0x1a1a1a, .2), sx * .15, .26, .41, head, 1, 1, .6, 8);
    const br = box(.17, .026, .03, hairM, sx * .15, .38, .38, head); br.rotation.z = sx * -.1;
  }
  ball(.06, skinM, 0, .13, .42, head, 1, 1.2, 1.2, 10);
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(.085, .013, 6, 14, Math.PI), std(female ? 0xb3202e : 0x6a2a22, .5)); mouth.position.set(0, -.03, .37); mouth.rotation.z = Math.PI; head.add(mouth);
  const hairCap = (r, sy = 1, y = .26) => { const hc = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 12, 0, Math.PI * 2, 0, Math.PI * .56), hairM); hc.position.set(0, y, -.02); hc.scale.y = sy; hc.rotation.x = -.18; hc.castShadow = SHADOWS(); head.add(hc); return hc; };
  if (style === 0) hairCap(.43);
  else if (style === 1) { hairCap(.44, 1.1); box(.5, .12, .3, hairM, 0, .32, -.2, head); }
  else if (style === 2) { hairCap(.45, 1.05); ball(.34, hairM, 0, -.25, -.25, head, 1.05, 1.9, .8); for (const sx of [-1, 1]) { ball(.12, hairM, sx * .38, -.15, .02, head, .8, 2.4, .9); ball(.05, M.gold, sx * .37, -.02, .08, head, 1, 1.2, 1, 8); } }
  else if (style === 3) { ball(.41, hairM, 0, -.12, .12, head, 1, .55, 1, 16); hairCap(.36, .5, .32); }
  else if (style === 4) { ball(.56, hairM, 0, .3, -.08, head, 1, .95, 1, 16); }
  else { hairCap(.44, 1.0); const bun = ball(.2, hairM, 0, .62, -.2, head); for (const sx of [-1, 1]) ball(.05, M.gold, sx * .38, -.0, .06, head, 1, 1.4, 1, 8); }
  if ((h % 4) === 0) for (const sx of [-1, 1]) { const gl = new THREE.Mesh(new THREE.TorusGeometry(.1, .016, 6, 16), M.gold); gl.position.set(sx * .15, .26, .42); head.add(gl); }
  // arms: pivots so the right arm can gesture
  ud.arms = [];
  for (const sx of [-1, 1]) {
    const piv = new THREE.Group(); piv.position.set(sx * .72, 3.45, 0); g.add(piv);
    const el = new THREE.Vector3(sx * .12, -.75, .45), hd = new THREE.Vector3(sx * -.28, -.5, 1.3);
    limb(new THREE.Vector3(0, 0, 0), el, .15, suitM, piv, .17);
    const fore = limb(el, el.clone().add(hd), .13, suitM, piv, .15);
    const hand = ball(.15, skinM, el.x + hd.x, el.y + hd.y, el.z + hd.z, piv, 1, .8, 1.2);
    if (sx < 0) { const w = new THREE.Mesh(new THREE.TorusGeometry(.13, .02, 6, 14), M.gold); w.position.set(el.x + hd.x * .85, el.y + hd.y * .85, el.z + hd.z * .85); w.rotation.x = Math.PI / 2 - .3; piv.add(w); }
    ud.arms.push(piv);
  }
  ud.phase = Math.random() * 6;
  return g;
}

function seatWorld(k, n) {
  const a = (2 * Math.PI * k) / n;
  return new THREE.Vector3(-(portrait ? 5.0 : SEAT_R) * Math.sin(a), 0, SEAT_R * Math.cos(a));
}
function clearSeats() { for (const s of seats) scene.remove(s.group); seats.length = 0; }
function rebuildSeats(G) {
  clearSeats();
  const n = G.players.length;
  for (let i = 0; i < n; i++) {
    const k = (i - G.you + n) % n;
    const pos = seatWorld(k, n);
    const group = new THREE.Group(); group.position.copy(pos); group.lookAt(0, 0, 0);
    group.add(makeChair());
    let person = null, fan = null;
    if (i !== G.you) {
      person = makePerson(G.players[i].name, i); group.add(person);
      fan = new THREE.Group(); fan.position.set(0, 2.65, 1.2); group.add(fan);
      addSeatProps(group);
    }
    scene.add(group);
    seats.push({ i, k, group, person, fan, pos, count: -1, turn: false, gesture: -1e9 });
  }
  scene.updateMatrixWorld(true);
  for (const s of seats) s.tag = s.pos.clone().setLength(portrait ? 2.9 : 3.15).setY(TABLE_Y + .15);
}
function updateFan(s, count, eliminated) {
  if (!s.fan) return;
  s.count = count;
  while (s.fan.children.length) s.fan.remove(s.fan.children[0]);
  if (s.person) s.person.visible = !eliminated;
  if (eliminated) return;
  const m = Math.min(count, 16);
  for (let c = 0; c < m; c++) {
    const t = m === 1 ? 0 : (c / (m - 1) - .5);
    const piv = new THREE.Group();
    piv.rotation.z = -t * Math.min(1.7, .13 * m + .4); piv.rotation.x = -.38;
    const card = makeFanCard(); card.scale.set(.85, 1, .85);
    card.position.set(0, .56, c * .006); card.rotation.x = Math.PI / 2;
    piv.add(card); s.fan.add(piv);
  }
}

// ---------------------------------------------------------------- piles & flights
const discardY = (idx) => TABLE_Y + 0.035 + idx * (CT + .004);
function restackDiscard() { discardStack.forEach((m, i) => { m.position.y = discardY(i); }); }
function pushDiscard(mesh) {
  discardStack.push(mesh);
  while (discardStack.length > 7) scene.remove(discardStack.shift());
  restackDiscard();
}
function setTopFace(face) {
  const top = discardStack[discardStack.length - 1];
  if (!top || !face) return;
  top.userData.front.material.map = cardTex(face);
  top.userData.front.material.needsUpdate = true;
}
function resetDiscard(face) {
  for (const m of discardStack) scene.remove(m);
  discardStack = [];
  if (!face) return;
  const m = makeFaceCard(face); m.position.set(DISC_POS.x, discardY(0), DISC_POS.z); m.rotation.y = rnd(-.3, .3);
  scene.add(m); pushDiscard(m);
}
const ease = (t) => 1 - Math.pow(1 - t, 3);
function fly(mesh, from, to, dur, o = {}) {
  mesh.position.copy(from); mesh.visible = false; scene.add(mesh);
  tweens.push({ mesh, from: from.clone(), to: to.clone(), t0: performance.now() + (o.delay || 0), dur, arc: o.arc ?? 1.4, y0: o.y0 ?? 0, y1: o.y1 ?? 0, onDone: o.onDone });
}
function stepTweens(now) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const t = tweens[i], k = (now - t.t0) / t.dur;
    if (k < 0) continue;
    t.mesh.visible = true;
    const e = ease(Math.min(1, k));
    t.mesh.position.lerpVectors(t.from, t.to, e);
    t.mesh.position.y += Math.sin(Math.PI * e) * t.arc;
    t.mesh.rotation.y = t.y0 + (t.y1 - t.y0) * e;
    t.mesh.rotation.z = Math.sin(Math.PI * e) * .25;
    if (k >= 1) { tweens.splice(i, 1); t.mesh.rotation.z = 0; if (t.onDone) t.onDone(t.mesh); }
  }
}
const seatHandWorld = (s) => new THREE.Vector3(0, 3.5, 1.3).applyMatrix4(s.group.matrixWorld);
const ME_FROM = new THREE.Vector3(0, 5.2, 8.6);
function animatePlay(G) {
  const lp = G.lastPlay;
  const s = seats.find((x) => x.i === lp.by);
  const from = s && s.i !== G.you ? seatHandWorld(s) : ME_FROM.clone();
  const mesh = makeFaceCard(lp.face);
  const yaw = rnd(-.35, .35);
  pendingTop = G;
  if (s) s.gesture = performance.now();
  const to = new THREE.Vector3(DISC_POS.x + rnd(-.08, .08), discardY(Math.min(discardStack.length, 7)), DISC_POS.z + rnd(-.08, .08));
  fly(mesh, from, to, 480, { arc: 1.3, y0: s ? s.group.rotation.y : 0, y1: yaw, onDone: (m) => { m.rotation.set(0, yaw, 0); pushDiscard(m); setTopFace(pendingTop ? pendingTop.top : G.top); pendingTop = null; } });
}
function animateDraw(G, seatIdx, n) {
  const s = seats.find((x) => x.i === seatIdx);
  const to = s && s.i !== G.you ? seatHandWorld(s) : ME_FROM.clone();
  for (let c = 0; c < Math.min(n, 4); c++) {
    const m = new THREE.Group();
    const b = new THREE.Mesh(bodyGeo, edgeMat); m.add(b);
    const bk = new THREE.Mesh(faceGeo, fanMat); bk.position.y = CT + .002; m.add(bk);
    fly(m, DRAW_POS.clone().setY(TABLE_Y + .2), to, 400, { delay: 120 + c * 130, arc: 1.0, y1: s ? s.group.rotation.y : 0, onDone: (mm) => scene.remove(mm) });
  }
}

// ---------------------------------------------------------------- public update
function update(G) {
  if (!ready || !G) return;
  lastG = G;
  const n = G.players.length;
  const needRebuild = prev.round !== G.round || prev.you !== G.you || prev.nPlayers !== n || seats.length !== n;
  moodTarget = G.side ? 1 : 0;
  ringDisc.material.color.setHex(HEX[G.color] || 0x888888); discFill.material.color.setHex(HEX[G.color] || 0x888888);
  discLight.color.setHex(HEX[G.color] || 0x888888);
  if (needRebuild) {
    for (const t of tweens) scene.remove(t.mesh);
    tweens.length = 0; pendingTop = null;
    rebuildSeats(G);
    for (const s of seats) updateFan(s, G.players[s.i].count, G.players[s.i].eliminated && !G.players[s.i].finished);
    resetDiscard(G.top);
    prev = { round: G.round, n, counts: G.players.map((p) => p.count), lastPlayN: G.lastPlay ? G.lastPlay.n : -1, you: G.you, nPlayers: n };
  } else {
    const lp = G.lastPlay;
    const swapped = G.log.slice(-3).some((l) => /swaps hands|passes their hand|shuffled together/.test(l));
    if (lp && lp.n !== prev.lastPlayN) animatePlay(G);
    else if (!pendingTop && G.top) setTopFace(G.top);
    G.players.forEach((p, i) => {
      const was = prev.counts[i] ?? p.count;
      if (!swapped && p.count > was && p.count - was <= 14) animateDraw(G, i, p.count - was);
    });
    for (const s of seats) {
      const p = G.players[s.i];
      if (s.count !== p.count || (s.person && s.person.visible === (p.eliminated && !p.finished))) updateFan(s, p.count, p.eliminated && !p.finished);
    }
    prev.counts = G.players.map((p) => p.count);
    prev.lastPlayN = lp ? lp.n : -1;
  }
  const layers = Math.max(2, Math.min(18, Math.round(G.drawCount / 6)));
  drawPile.userData.body.scale.y = layers; drawPile.userData.top.position.y = CT * layers + .003;
  ringDraw.userData.glow = !!G.canDraw;
  for (const s of seats) s.turn = G.phase === 'play' && G.cur === s.i;
  const cur = seats.find((x) => x.i === G.cur);
  if (cur && G.phase === 'play') { turnRing.visible = true; turnRing.position.x = cur.pos.x; turnRing.position.z = cur.pos.z; } else turnRing.visible = false;
  arrows.userData.dir = G.dir;
}

// ---------------------------------------------------------------- frame loop
const _v = new THREE.Vector3();
function placePlates() {
  return; // name plates are laid out as a top row by CSS, away from the players
  const w = innerWidth, h = innerHeight;
  document.querySelectorAll('.plate').forEach((el) => {
    const s = seats.find((x) => x.i === Number(el.dataset.seat));
    if (!s || !s.tag) return;
    _v.copy(s.tag).project(camera);
    if (_v.z > 1) { el.style.display = 'none'; return; }
    el.style.display = '';
    el.style.left = Math.min(w - 60, Math.max(60, (_v.x * .5 + .5) * w)) + 'px';
    el.style.top = Math.max(60, (-_v.y * .5 + .5) * h) + 'px';
  });
}
const c1 = new THREE.Color(0xffd9a8), c2 = new THREE.Color(0xb48cff), cf = new THREE.Color(), cf2 = new THREE.Color(0xffb070), cf3 = new THREE.Color(0xa070ff);
const fog1 = new THREE.Color(0x1a0e08), fog2 = new THREE.Color(0x120a24);
function frame() {
  if (!running) return;
  requestAnimationFrame(frame);
  const now = performance.now(), t = (now - time0) / 1000;
  stepTweens(now);
  mood += (moodTarget - mood) * 0.04;
  cf.copy(c1).lerp(c2, mood); spot.color.copy(cf); hemi.color.copy(cf);
  fill.color.copy(cf2).lerp(cf3, mood);
  scene.fog.color.copy(fog1).lerp(fog2, mood);
  const dir = arrows.userData.dir === -1 ? -1 : 1;
  arrows.rotation.y = -t * .35 * dir;
  arrows.children.forEach((c) => { c.rotation.order = 'YXZ'; c.rotation.set(Math.PI / 2 * dir, -c.userData.a, 0); });
  ringDraw.material.opacity = ringDraw.userData.glow ? .45 + .4 * Math.sin(t * 6) : 0;
  turnRing.material.opacity = .55 + .3 * Math.sin(t * 5);
  // people: breathing, head sway, gestures
  for (const s of seats) {
    const u = s.person && s.person.userData;
    if (!u) continue;
    const ph = u.phase;
    u.torso.scale.y = 1 + .014 * Math.sin(t * 1.7 + ph);
    u.head.rotation.y = Math.sin(t * .45 + ph) * .16;
    u.head.rotation.x = s.turn ? .14 + .06 * Math.sin(t * 3 + ph) : .04 * Math.sin(t * .8 + ph);
    u.head.position.y = 3.95 + .012 * Math.sin(t * 1.7 + ph);
    const gk = (now - s.gesture) / 520;
    u.arms[1].rotation.x = gk >= 0 && gk <= 1 ? -.7 * Math.sin(Math.PI * gk) : 0;
  }
  // dust drift
  if (dust && dust.visible) {
    const p = dust.geometry.attributes.position;
    for (let i = 0; i < p.count; i += 1) { p.setY(i, p.getY(i) + Math.sin(t * .3 + i) * .0015 - .0006); if (p.getY(i) < 1.2) p.setY(i, 10); p.setX(i, p.getX(i) + Math.cos(t * .2 + i) * .001); }
    p.needsUpdate = true;
  }
  placePlates();
  try { renderer.render(scene, camera); } catch (e) { failed = true; running = false; window.dispatchEvent(new Event('room3d-ready')); }
}

function fitCamera() {
  if (!renderer) return;
  const w = innerWidth, h = innerHeight, asp = w / h;
  renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'high' ? 2 : 1.25));
  renderer.setSize(w, h, false);
  camera.aspect = asp;
  const was = portrait;
  portrait = asp < 0.85;
  if (chandelier) { chandelier.visible = !portrait; lightCone.visible = !portrait; }
  if (was !== portrait && lastG && ready) { prev.round = null; update(lastG); }
  if (asp >= 1.4) { camera.fov = 44; camera.position.set(0, 10.6, 12.6); camera.lookAt(0, 2.0, 1.4); }
  else if (asp >= 0.85) { camera.fov = 58; camera.position.set(0, 12.8, 14.2); camera.lookAt(0, 1.8, 2.0); }
  else { camera.fov = 72; camera.position.set(0, 17.5, 15.5); camera.lookAt(0, 1.0, 2.8); }
  camera.updateProjectionMatrix();
}

function init() {
  if (ready || failed) return ready;
  try {
    canvas = document.getElementById('gl');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: quality === 'high', powerPreference: 'high-performance' });
  } catch (e) { failed = true; return false; }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;
  renderer.shadowMap.enabled = SHADOWS();
  renderer.shadowMap.type = THREE.PCFShadowMap;
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0605);
  scene.fog = new THREE.FogExp2(0x1a0e08, 0.011);
  camera = new THREE.PerspectiveCamera(46, 1, .1, 120);

  const shape = rrShape(CW, CH, .085);
  bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: CT, bevelEnabled: false, curveSegments: 6 }); bodyGeo.rotateX(-Math.PI / 2);
  faceGeo = new THREE.ShapeGeometry(shape, 6);
  { const p = faceGeo.attributes.position, uv = faceGeo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / CW + .5, p.getY(i) / CH + .5); }
  faceGeo.rotateX(-Math.PI / 2);
  backGeo = faceGeo.clone().rotateX(Math.PI);
  edgeMat = std(0xf2efe6, .6);
  backTex = makeBackTex();
  backMat = new THREE.MeshStandardMaterial({ map: backTex, roughness: .4 });
  fanMat = new THREE.MeshStandardMaterial({ map: backTex, roughness: .4, side: THREE.DoubleSide });
  buildMaterials();
  buildRoom(); buildTable(); buildChandelier(); buildLights(); buildTableProps();
  fitCamera();
  addEventListener('resize', fitCamera);
  canvas.addEventListener('pointerdown', (ev) => {
    if (!lastG || !lastG.canDraw) return;
    const r = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    const rc = new THREE.Raycaster(); rc.setFromCamera(ndc, camera);
    if (rc.intersectObject(drawPile, true).length) window.UNO.draw();
  });
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); lost = true; running = false;       // allow the browser to restore it
    document.body.classList.remove('three'); canvas.style.display = 'none';
    window.dispatchEvent(new Event('room3d-ready'));        // meanwhile the app shows the flat table
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false;
    if (quality === 'high') setQuality('low');              // GPU struggled: go lighter from now on
    window.dispatchEvent(new Event('room3d-ready'));        // app switches back to 3D and calls show(true)
  });
  ready = true;
  return true;
}
function show(on) {
  if (lost) return;
  const c = document.getElementById('gl');
  if (!on) { running = false; if (c) c.style.display = 'none'; return; }
  if (!init()) return;
  c.style.display = 'block';
  if (!running) { running = true; fitCamera(); frame(); }
}
function setQuality(q) {
  quality = q; localStorage.setItem('uno.gfx', q);
  if (!ready) return;
  renderer.shadowMap.enabled = q === 'high';
  spot.castShadow = q === 'high';
  scene.traverse((o) => { if (o.isMesh && !o.isInstancedMesh) o.castShadow = q === 'high' && o.userData.noShadow !== true; if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.needsUpdate = true; }); });
  fitCamera();
}

window.Room3D = {
  get ok() { return !failed && !lost; },
  get quality() { return quality; },
  show, update, setQuality,
  supported() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } },
};
window.dispatchEvent(new Event('room3d-ready'));
