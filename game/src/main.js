"use strict";
/* Banner of the Hollow Vale — an original turn-based tactics game.
   Five lantern-bearers cross three maps to relight the vale before the
   Ash Court snuffs the last flame. Pure canvas, no assets, no network:
   every sprite is drawn with paths, every sound is synthesized. */

const cv = document.getElementById("game");
const ctx = cv.getContext("2d");
const W = 1280, H = 720;
const COLS = 12, ROWS = 9, TILE = 64;
const BX = 24, BY = 96;                 // board origin
const PX = 816, PW = 440;               // right panel

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const key = (x, y) => x + "," + y;
const inBoard = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

/* ---------------- terrain ---------------- */
const TERRAIN = {
  ".": { name: "Meadow", cost: 1, def: 0, avoid: 0 },
  R: { name: "Old road", cost: 1, def: 0, avoid: 0 },
  F: { name: "Pinewood", cost: 2, def: 1, avoid: 15 },
  H: { name: "High ground", cost: 2, def: 1, avoid: 10, atk: 1, range: 1 },
  W: { name: "River", cost: 99, def: 0, avoid: 0 },
  B: { name: "Stone bridge", cost: 1, def: 0, avoid: 0 },
  "#": { name: "Ruined wall", cost: 99, def: 0, avoid: 0 },
  S: { name: "Lantern shrine", cost: 1, def: 1, avoid: 10, heal: 4 },
};

/* ---------------- unit classes ---------------- */
const CLASSES = {
  knight: { label: "Knight", glyph: "K", hp: 30, move: 4, atk: 9, def: 5, spd: 5,
    range: [1, 1], color: "#e8b34b", dark: "#8a5f16",
    ability: { name: "Shield Slam", cd: 3, kind: "stun", desc: "Hit for +3 and stun: the foe loses its next turn." } },
  archer: { label: "Archer", glyph: "A", hp: 21, move: 5, atk: 8, def: 2, spd: 8,
    range: [2, 3], color: "#5ec46a", dark: "#256b31",
    ability: { name: "Lantern Volley", cd: 3, kind: "volley", desc: "Shoot a foe and every enemy beside it for 5." } },
  mage: { label: "Ember Mage", glyph: "M", hp: 19, move: 4, atk: 11, def: 1, spd: 6,
    range: [1, 2], color: "#b07fe8", dark: "#5b3391",
    ability: { name: "Emberfall", cd: 4, kind: "aoe", desc: "Rain embers on a 3x3 area: 7 damage to all foes there." } },
  cleric: { label: "Cleric", glyph: "C", hp: 22, move: 5, atk: 6, def: 3, spd: 7,
    range: [1, 2], color: "#f2e3b3", dark: "#9a7f35",
    ability: { name: "Kindle", cd: 2, kind: "heal", desc: "Restore 12 HP to an ally within 3 tiles (or yourself)." } },
  rogue: { label: "Rogue", glyph: "R", hp: 23, move: 6, atk: 8, def: 2, spd: 10,
    range: [1, 1], color: "#4fc3d9", dark: "#1d6375",
    ability: { name: "Shadowstep", cd: 3, kind: "step", desc: "Blink to any tile beside a foe, then strike it for +4." } },
  husk: { label: "Ash Husk", glyph: "h", hp: 20, move: 4, atk: 7, def: 2, spd: 4,
    range: [1, 1], color: "#9a8fa8", dark: "#4c4358" },
  spear: { label: "Cinder Spear", glyph: "s", hp: 18, move: 5, atk: 8, def: 1, spd: 7,
    range: [1, 2], color: "#e07856", dark: "#7d3520" },
  wisp: { label: "Gloom Wisp", glyph: "w", hp: 14, move: 6, atk: 9, def: 0, spd: 9,
    range: [1, 2], color: "#7fe0d4", dark: "#2c6e66" },
  shaman: { label: "Ash Shaman", glyph: "a", hp: 17, move: 4, atk: 7, def: 1, spd: 6,
    range: [1, 2], color: "#d95f8e", dark: "#75264a", healer: true },
  brute: { label: "Kiln Brute", glyph: "b", hp: 34, move: 3, atk: 11, def: 4, spd: 3,
    range: [1, 1], color: "#c94f4f", dark: "#662020" },
  boss: { label: "The Snuffed King", glyph: "♛", hp: 48, move: 4, atk: 13, def: 5, spd: 6,
    range: [1, 2], color: "#ffd75e", dark: "#6e5410", boss: true },
};

/* ---------------- chapters ---------------- */
const CHAPTERS = [
  {
    name: "Chapter I — The Vale Gate", goal: "Defeat every ash creature",
    intro: "The gate lanterns are dark. Relight the vale, one battle at a time.",
    map: [
      "....FF....H.",
      ".FF....##...",
      "....RRR..F..",
      "..F.RRR...#.",
      ".H..R..S..F.",
      "....RRR.....",
      "..F...##..H.",
      ".FF....F....",
      "....H...FF..",
    ],
    heroes: [["knight", "Bram", 1, 4], ["archer", "Wren", 0, 2], ["mage", "Odile", 0, 6],
             ["cleric", "Sister Fen", 1, 6], ["rogue", "Pell", 1, 2]],
    foes: [["husk", "Ash Husk", 9, 3], ["husk", "Ash Husk", 10, 5], ["spear", "Cinder Spear", 9, 6],
           ["wisp", "Gloom Wisp", 10, 1], ["spear", "Cinder Spear", 8, 4], ["husk", "Ash Husk", 11, 4]],
  },
  {
    name: "Chapter II — The Sunken Ford", goal: "Cross the river and defeat the Ash Court",
    intro: "The ford is held. The bridge is narrow, the water is cold, the far bank is watching.",
    map: [
      "..F..WW..F..",
      "....FWW..H..",
      ".H..WW...F..",
      "....BBR..##.",
      "..F.BBR.....",
      "....WW..S.F.",
      ".FF.WW......",
      "....WW..F.H.",
      "..H.WW......",
    ],
    heroes: [["knight", "Bram", 1, 4], ["archer", "Wren", 0, 2], ["mage", "Odile", 0, 6],
             ["cleric", "Sister Fen", 1, 6], ["rogue", "Pell", 2, 3]],
    foes: [["spear", "Cinder Spear", 8, 3], ["husk", "Ash Husk", 7, 4], ["shaman", "Ash Shaman", 10, 4],
           ["wisp", "Gloom Wisp", 9, 1], ["brute", "Kiln Brute", 9, 6], ["spear", "Cinder Spear", 11, 2],
           ["husk", "Ash Husk", 10, 7]],
  },
  {
    name: "Chapter III — The Ashen Keep", goal: "Defeat the Snuffed King",
    intro: "He collects extinguished flames. Bring him five that refuse to go out.",
    map: [
      ".F..##..##..",
      "....#....#..",
      "..H......H..",
      ".F...SS...F.",
      "....F..F....",
      "..##....##..",
      "....R..R....",
      ".F..R..R..F.",
      "....R..R....",
    ],
    heroes: [["knight", "Bram", 4, 8], ["archer", "Wren", 3, 7], ["mage", "Odile", 8, 8],
             ["cleric", "Sister Fen", 7, 7], ["rogue", "Pell", 5, 7]],
    foes: [["boss", "The Snuffed King", 6, 1], ["shaman", "Ash Shaman", 4, 2], ["brute", "Kiln Brute", 7, 3],
           ["wisp", "Gloom Wisp", 2, 2], ["wisp", "Gloom Wisp", 9, 2], ["spear", "Cinder Spear", 5, 4],
           ["spear", "Cinder Spear", 6, 4], ["husk", "Ash Husk", 3, 5]],
  },
];

/* ---------------- state ---------------- */
const S = {
  screen: "title",        // title | battle | clear | defeat | victory
  chapter: 0, round: 1, phase: "player",
  units: [], selected: null, hover: { x: 1, y: 4 }, cursor: { x: 1, y: 4 },
  moveTiles: new Map(), targets: [], mode: "idle", // idle|moved|ability|step
  log: [], particles: [], floaters: [], projectiles: [],
  banner: null, shake: 0, busy: false, help: false, sound: true,
  stars: [0, 0, 0], unlocked: 1, score: 0, kills: 0, t0: 0,
  undo: null, forecast: null, time: 0, shot: null,
};
try {
  const saved = JSON.parse(localStorage.getItem("hollow-vale") || "{}");
  if (saved.stars) S.stars = saved.stars;
  if (saved.unlocked) S.unlocked = saved.unlocked;
} catch (e) { /* fresh start */ }

let uid = 1;
function makeUnit(cls, name, x, y, side) {
  const c = CLASSES[cls];
  return { id: uid++, cls, name, x, y, side, hp: c.hp, maxHp: c.hp,
    move: c.move, atk: c.atk, def: c.def, spd: c.spd, range: c.range.slice(),
    color: c.color, dark: c.dark, glyph: c.glyph, label: c.label,
    ability: c.ability || null, cd: 0, level: 1, xp: 0,
    moved: false, acted: false, stunned: false, dead: false,
    px: x, py: y, flash: 0, lunge: 0, lx: 0, ly: 0, bob: rnd() * 6.28 };
}
const tileAt = (x, y) => CHAPTERS[S.chapter].map[y][x];
const terrainAt = (x, y) => TERRAIN[tileAt(x, y)];
const unitAt = (x, y) => S.units.find((u) => !u.dead && u.x === x && u.y === y);
const heroes = () => S.units.filter((u) => u.side === "hero" && !u.dead);
const foes = () => S.units.filter((u) => u.side === "foe" && !u.dead);
const effRange = (u) => [u.range[0], u.range[1] + (terrainAt(u.x, u.y).range && u.range[1] > 1 ? 1 : 0)];

function log(msg, cls) {
  S.log.unshift({ msg, cls: cls || "" });
  if (S.log.length > 7) S.log.pop();
}
function banner(text, sub, color) {
  S.banner = { text, sub: sub || "", color: color || "#e8c87a", t: 0, dur: 1900 };
}
function saveProgress() {
  try { localStorage.setItem("hollow-vale", JSON.stringify({ stars: S.stars, unlocked: S.unlocked })); }
  catch (e) { /* storage unavailable */ }
}

function startChapter(n, keepHeroes) {
  const ch = CHAPTERS[n];
  const veterans = {};
  if (keepHeroes) for (const u of heroes()) veterans[u.name] = u;
  S.chapter = n; S.round = 1; S.phase = "player"; S.screen = "battle";
  S.selected = null; S.mode = "idle"; S.moveTiles = new Map(); S.targets = [];
  S.log = []; S.particles = []; S.floaters = []; S.projectiles = [];
  S.busy = false; S.undo = null; S.forecast = null; S.kills = 0; S.t0 = S.time;
  S.units = [];
  for (const [cls, name, x, y] of ch.heroes) {
    const u = makeUnit(cls, name, x, y, "hero");
    const v = veterans[name];
    if (v) { u.level = v.level; u.xp = v.xp; u.maxHp = v.maxHp; u.hp = v.maxHp;
             u.atk = v.atk; u.def = v.def; u.move = v.move; }
    S.units.push(u);
  }
  for (const [cls, name, x, y] of ch.foes) S.units.push(makeUnit(cls, name, x, y, "foe"));
  log(ch.goal + ".", "goal");
  log("Your move — click a hero. Blue tiles are movement, red is attack range.");
  banner(ch.name, ch.intro);
  sfx("banner");
}

/* ---------------- movement & targeting ---------------- */
function reachable(u) {
  const out = new Map([[key(u.x, u.y), { x: u.x, y: u.y, cost: 0, from: null }]]);
  const queue = [{ x: u.x, y: u.y, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBoard(x, y)) continue;
      const t = terrainAt(x, y);
      if (t.cost > 50) continue;
      const occ = unitAt(x, y);
      if (occ && occ.side !== u.side) continue;      // cannot pass through foes
      const cost = cur.cost + t.cost;
      if (cost > u.move) continue;
      const k = key(x, y);
      if (!out.has(k) || out.get(k).cost > cost) {
        out.set(k, { x, y, cost, from: key(cur.x, cur.y) });
        queue.push({ x, y, cost });
      }
    }
  }
  for (const [k, v] of [...out]) {                    // cannot stop on another unit
    const occ = unitAt(v.x, v.y);
    if (occ && occ !== u) out.delete(k);
  }
  return out;
}
function pathTo(u, tx, ty) {
  const tiles = reachable(u);
  let cur = tiles.get(key(tx, ty));
  if (!cur) return null;
  const path = [];
  while (cur) { path.unshift({ x: cur.x, y: cur.y }); cur = cur.from ? tiles.get(cur.from) : null; }
  return path;
}
function targetsFrom(u, x, y) {
  const [lo, hi] = [u.range[0], u.range[1] + (terrainAt(x, y).range && u.range[1] > 1 ? 1 : 0)];
  return foes().filter((f) => { const d = Math.abs(f.x - x) + Math.abs(f.y - y); return d >= lo && d <= hi; });
}
function attackTiles(u) {
  const tiles = [];
  const [lo, hi] = effRange(u);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = Math.abs(x - u.x) + Math.abs(y - u.y);
    if (d >= lo && d <= hi) tiles.push({ x, y });
  }
  return tiles;
}
function forecast(atk, def, bonus) {
  const t = terrainAt(def.x, def.y);
  const hill = terrainAt(atk.x, atk.y).atk || 0;
  const dmg = Math.max(1, atk.atk + (bonus || 0) + hill - def.def - t.def);
  const hit = clamp(88 - t.avoid + (atk.level - 1) * 2, 45, 98);
  const crit = atk.cls === "rogue" ? 22 : 10;
  const [lo, hi] = effRange(def);
  const d = dist(atk, def);
  const counter = d >= lo && d <= hi
    ? Math.max(1, def.atk + (terrainAt(def.x, def.y).atk || 0) - atk.def - terrainAt(atk.x, atk.y).def)
    : 0;
  return { dmg, hit, crit, counter };
}

/* ---------------- effects & sound ---------------- */
function burst(x, y, color, n, speed) {
  for (let i = 0; i < (n || 14); i++) {
    const a = rnd() * 6.283, s = (0.4 + rnd()) * (speed || 90);
    S.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40,
      life: 0.45 + rnd() * 0.5, t: 0, color, r: 1.6 + rnd() * 2.6 });
  }
}
function floater(x, y, text, color, big) {
  S.floaters.push({ x, y, text, color, t: 0, big: !!big });
}
const tileCenter = (x, y) => ({ x: BX + x * TILE + TILE / 2, y: BY + y * TILE + TILE / 2 });

let AC = null;
function audio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } }
  if (AC && AC.state === "suspended") AC.resume();
  return AC;
}
function tone(freq, dur, type, vol, slide, delay) {
  if (!S.sound) return;
  const ac = audio(); if (!ac) return;
  const t = ac.currentTime + (delay || 0);
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type || "sine"; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t + dur);
  g.gain.setValueAtTime(vol || 0.08, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noiseBurst(dur, vol, freq) {
  if (!S.sound) return;
  const ac = audio(); if (!ac) return;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource(); src.buffer = buf;
  const f = ac.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq || 900;
  const g = ac.createGain(); g.gain.value = vol || 0.12;
  src.connect(f).connect(g).connect(ac.destination); src.start();
}
function sfx(name) {
  if (name === "select") tone(660, 0.07, "triangle", 0.05);
  else if (name === "move") { tone(300, 0.1, "triangle", 0.04, 420); }
  else if (name === "swing") noiseBurst(0.12, 0.1, 1600);
  else if (name === "hit") { noiseBurst(0.16, 0.16, 500); tone(140, 0.16, "square", 0.05, 70); }
  else if (name === "crit") { noiseBurst(0.2, 0.2, 2200); tone(880, 0.22, "sawtooth", 0.06, 220); }
  else if (name === "miss") noiseBurst(0.1, 0.06, 2600);
  else if (name === "heal") { tone(523, 0.18, "sine", 0.06); tone(784, 0.24, "sine", 0.06, null, 0.1); }
  else if (name === "magic") { tone(392, 0.3, "sawtooth", 0.045, 1175); noiseBurst(0.3, 0.07, 700); }
  else if (name === "death") tone(330, 0.5, "triangle", 0.08, 55);
  else if (name === "level") [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, "triangle", 0.07, null, i * 0.09));
  else if (name === "banner") { tone(262, 0.35, "triangle", 0.06); tone(392, 0.4, "triangle", 0.06, null, 0.14); }
  else if (name === "win") [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.34, "triangle", 0.08, null, i * 0.13));
  else if (name === "lose") [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, "triangle", 0.08, null, i * 0.17));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, S.shot ? 0 : ms));

/* ---------------- combat ---------------- */
async function animateMove(u, path) {
  for (const step of path.slice(1)) {
    const from = { x: u.px, y: u.py };
    const frames = 7;
    for (let i = 1; i <= frames; i++) {
      u.px = from.x + (step.x - from.x) * (i / frames);
      u.py = from.y + (step.y - from.y) * (i / frames);
      await sleep(16);
    }
    u.x = step.x; u.y = step.y;
  }
  u.px = u.x; u.py = u.y;
}
async function strike(atk, def, bonus, opts) {
  opts = opts || {};
  const fc = forecast(atk, def, bonus);
  atk.lunge = 1; atk.lx = Math.sign(def.x - atk.x); atk.ly = Math.sign(def.y - atk.y);
  const ranged = dist(atk, def) > 1;
  if (ranged) {
    const a = tileCenter(atk.x, atk.y), b = tileCenter(def.x, def.y);
    S.projectiles.push({ x: a.x, y: a.y - 14, tx: b.x, ty: b.y - 14, t: 0,
      color: atk.cls === "mage" || atk.cls === "wisp" ? "#c99aff" : "#ffe9a8", arc: 46 });
    sfx(atk.cls === "mage" ? "magic" : "swing");
    await sleep(300);
  } else { sfx("swing"); await sleep(150); }
  const roll = rnd() * 100;
  const c = tileCenter(def.x, def.y);
  if (roll > fc.hit && !opts.sure) {
    floater(c.x, c.y - 34, "MISS", "#aab4d8"); sfx("miss");
    log(atk.name + " swings at " + def.name + " — missed.");
    await sleep(280); return 0;
  }
  const crit = rnd() * 100 < fc.crit;
  const dmg = crit ? Math.round(fc.dmg * 1.6) : fc.dmg;
  def.hp -= dmg; def.flash = 1; S.shake = crit ? 7 : 4;
  burst(c.x, c.y - 12, crit ? "#ffd75e" : "#ff8a6b", crit ? 26 : 15, crit ? 150 : 100);
  floater(c.x, c.y - 40, (crit ? "CRIT " : "") + "-" + dmg, crit ? "#ffd75e" : "#ffb59d", crit);
  sfx(crit ? "crit" : "hit");
  log(atk.name + " hits " + def.name + " for " + dmg + (crit ? " (critical!)" : "") + ".",
      atk.side === "hero" ? "good" : "bad");
  await sleep(340);
  if (def.hp <= 0) await killUnit(def, atk);
  return dmg;
}
async function killUnit(u, by) {
  u.hp = 0; u.dead = true;
  const c = tileCenter(u.x, u.y);
  burst(c.x, c.y - 14, u.side === "foe" ? "#b9a8ff" : "#ffd75e", 34, 150);
  floater(c.x, c.y - 46, u.side === "foe" ? "ASHES" : "FALLEN", "#e8e2ff", true);
  sfx("death");
  log(u.name + (u.side === "foe" ? " crumbles to ash." : " has fallen!"), u.side === "foe" ? "good" : "bad");
  if (u.side === "foe") { S.kills++; S.score += u.cls === "boss" ? 500 : 100; }
  if (by && by.side === "hero" && !by.dead) gainXp(by, u.cls === "boss" ? 90 : 34);
  await sleep(380);
}
function gainXp(u, amount) {
  u.xp += amount;
  const need = 60 + (u.level - 1) * 40;
  if (u.xp >= need) {
    u.xp -= need; u.level++;
    u.maxHp += 3; u.hp = Math.min(u.maxHp, u.hp + 8); u.atk += 1;
    if (u.level % 2 === 0) u.def += 1;
    const c = tileCenter(u.x, u.y);
    burst(c.x, c.y - 16, "#ffe9a8", 30, 120);
    floater(c.x, c.y - 52, "LEVEL " + u.level + "!", "#ffe9a8", true);
    log(u.name + " reaches level " + u.level + " (+ATK, +HP).", "good");
    sfx("level");
  }
}
async function attack(atk, def, bonus) {
  await strike(atk, def, bonus);
  if (!def.dead && !atk.dead) {
    const [lo, hi] = effRange(def);
    const d = dist(atk, def);
    if (d >= lo && d <= hi) {
      await sleep(160);
      log(def.name + " counterattacks!");
      await strike(def, atk, -1);
    }
  }
  if (atk.side === "hero" && !atk.dead) gainXp(atk, 12);
}

/* ---------------- player actions ---------------- */
function select(u) {
  S.selected = u; S.mode = "idle"; S.undo = null; S.forecast = null;
  S.moveTiles = u.moved ? new Map() : reachable(u);
  S.targets = u.acted ? [] : targetsFrom(u, u.x, u.y);
  sfx("select");
}
function deselect() {
  S.selected = null; S.mode = "idle"; S.moveTiles = new Map();
  S.targets = []; S.forecast = null; S.undo = null;
}
function finishUnit(u) {
  u.acted = true; u.moved = true;
  if (S.selected === u) deselect();
  checkEnd();
}
async function doMove(u, tx, ty) {
  const path = pathTo(u, tx, ty);
  if (!path) return;
  S.busy = true;
  S.undo = { x: u.x, y: u.y };
  sfx("move");
  await animateMove(u, path);
  u.moved = true; S.mode = "moved"; S.moveTiles = new Map();
  S.targets = targetsFrom(u, u.x, u.y);
  S.busy = false;
  if (!S.targets.length && !(u.ability && u.cd === 0)) {
    log(u.name + " moves. No foe in range — Wait, ability, or undo (Esc).");
  }
}
async function doAttack(u, target) {
  S.busy = true; S.forecast = null;
  await attack(u, target, 0);
  S.busy = false;
  finishUnit(u);
}
async function doAbility(u, tx, ty) {
  const ab = u.ability;
  S.busy = true; S.forecast = null;
  u.cd = ab.cd + 1;
  if (ab.kind === "stun") {
    const target = unitAt(tx, ty);
    await strike(u, target, 3, { sure: true });
    if (!target.dead) { target.stunned = true; floater(tileCenter(tx, ty).x, tileCenter(tx, ty).y - 58, "STUNNED", "#9be7ff", true);
      log(target.name + " is stunned and will lose its turn.", "good"); }
  } else if (ab.kind === "volley") {
    const target = unitAt(tx, ty);
    const splash = foes().filter((f) => f === target || dist(f, target) === 1);
    log("Wren looses a lantern volley!");
    for (const f of splash) {
      const a = tileCenter(u.x, u.y), b = tileCenter(f.x, f.y);
      S.projectiles.push({ x: a.x, y: a.y - 16, tx: b.x, ty: b.y - 14, t: 0, color: "#ffd75e", arc: 70 });
    }
    sfx("magic"); await sleep(360);
    for (const f of splash) {
      f.hp -= 5; f.flash = 1;
      const c = tileCenter(f.x, f.y);
      burst(c.x, c.y - 12, "#ffd75e", 16, 110);
      floater(c.x, c.y - 40, "-5", "#ffd75e");
      if (f.hp <= 0) await killUnit(f, u);
    }
    gainXp(u, 14);
  } else if (ab.kind === "aoe") {
    log("Odile calls the emberfall!");
    sfx("magic");
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!inBoard(tx + dx, ty + dy)) continue;
      const c = tileCenter(tx + dx, ty + dy);
      burst(c.x, c.y - 8, "#ff9a4d", 12, 90);
      S.projectiles.push({ x: c.x - 30, y: c.y - 130, tx: c.x, ty: c.y - 6, t: 0, color: "#ffb066", arc: -10 });
    }
    S.shake = 6;
    await sleep(420);
    for (const f of foes().filter((f) => Math.abs(f.x - tx) <= 1 && Math.abs(f.y - ty) <= 1)) {
      f.hp -= 7; f.flash = 1;
      const c = tileCenter(f.x, f.y);
      floater(c.x, c.y - 40, "-7", "#ffb066", true);
      if (f.hp <= 0) await killUnit(f, u);
    }
    gainXp(u, 14);
  } else if (ab.kind === "heal") {
    const target = unitAt(tx, ty) || u;
    const amount = Math.min(12, target.maxHp - target.hp);
    target.hp += amount;
    const c = tileCenter(target.x, target.y);
    burst(c.x, c.y - 18, "#a8ffc9", 22, 70);
    floater(c.x, c.y - 46, "+" + amount + " HP", "#a8ffc9", true);
    log(u.name + " kindles " + target.name + " for " + amount + " HP.", "good");
    sfx("heal"); gainXp(u, 16);
    await sleep(380);
  } else if (ab.kind === "step") {
    const target = unitAt(tx, ty);
    const spots = [[1,0],[-1,0],[0,1],[0,-1]].map(([dx, dy]) => ({ x: target.x + dx, y: target.y + dy }))
      .filter((p) => inBoard(p.x, p.y) && terrainAt(p.x, p.y).cost < 50 && !unitAt(p.x, p.y));
    if (spots.length) {
      const spot = spots.sort((a, b) => terrainAt(b.x, b.y).def - terrainAt(a.x, a.y).def)[0];
      const from = tileCenter(u.x, u.y);
      burst(from.x, from.y - 14, "#7fe0d4", 20, 90);
      u.x = spot.x; u.y = spot.y; u.px = spot.x; u.py = spot.y; u.moved = true;
      const to = tileCenter(u.x, u.y);
      burst(to.x, to.y - 14, "#7fe0d4", 20, 90);
      sfx("magic"); await sleep(260);
      await strike(u, target, 4);
      if (!target.dead) { /* no counter: struck from shadow */ }
      gainXp(u, 12);
    }
  }
  S.busy = false;
  finishUnit(u);
}
function abilityTargets(u) {
  const ab = u.ability;
  if (!ab || u.cd > 0) return [];
  if (ab.kind === "stun") return foes().filter((f) => dist(u, f) === 1);
  if (ab.kind === "volley") return targetsFrom(u, u.x, u.y);
  if (ab.kind === "heal") return heroes().filter((h) => dist(u, h) <= 3 && h.hp < h.maxHp);
  if (ab.kind === "step") return foes().filter((f) => dist(u, f) <= 5);
  return []; // aoe: any tile within 3
}

/* ---------------- enemy AI ---------------- */
async function enemyPhase() {
  S.phase = "enemy"; deselect();
  banner("Enemy turn", "The Ash Court moves…", "#ff9d8a");
  await sleep(850);
  const order = foes().slice().sort((a, b) => b.spd - a.spd);
  for (const u of order) {
    if (u.dead || S.screen !== "battle") continue;
    if (u.stunned) {
      u.stunned = false;
      floater(tileCenter(u.x, u.y).x, tileCenter(u.x, u.y).y - 44, "STUNNED", "#9be7ff");
      log(u.name + " is stunned and cannot move.", "good");
      await sleep(420); continue;
    }
    await enemyAct(u);
    if (checkEnd()) return;
    await sleep(180);
  }
  // new round
  S.round++; S.phase = "player";
  for (const u of S.units) {
    u.moved = false; u.acted = false;
    if (u.cd > 0) u.cd--;
    if (!u.dead && terrainAt(u.x, u.y).heal && u.hp < u.maxHp) {
      const amount = Math.min(terrainAt(u.x, u.y).heal, u.maxHp - u.hp);
      u.hp += amount;
      floater(tileCenter(u.x, u.y).x, tileCenter(u.x, u.y).y - 44, "+" + amount, "#a8ffc9");
      log(u.name + " rests at the shrine (+" + amount + " HP).");
    }
  }
  banner("Round " + S.round, "Your move, lantern-bearer.");
  sfx("banner");
  log("Round " + S.round + " — your move.");
}
async function enemyAct(u) {
  const tiles = [...reachable(u).values()];
  // healer: mend the most wounded ally in reach first
  if (CLASSES[u.cls].healer) {
    const wounded = foes().filter((f) => f !== u && f.hp < f.maxHp * 0.65)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (wounded) {
      const spot = tiles.filter((t) => Math.abs(t.x - wounded.x) + Math.abs(t.y - wounded.y) <= 2)
        .sort((a, b) => a.cost - b.cost)[0];
      if (spot) {
        await animateMove(u, pathTo(u, spot.x, spot.y));
        const amount = Math.min(9, wounded.maxHp - wounded.hp);
        wounded.hp += amount;
        const c = tileCenter(wounded.x, wounded.y);
        burst(c.x, c.y - 16, "#ff9ec4", 18, 70);
        floater(c.x, c.y - 44, "+" + amount + " HP", "#ff9ec4");
        log(u.name + " mends " + wounded.name + " (+" + amount + ").", "bad");
        sfx("heal"); await sleep(420); return;
      }
    }
  }
  // best move+attack: prefer kills, then damage, then soft targets, keep cover
  let best = null;
  for (const t of tiles) {
    for (const h of heroes()) {
      const d = Math.abs(h.x - t.x) + Math.abs(h.y - t.y);
      const hi = u.range[1] + (terrainAt(t.x, t.y).range && u.range[1] > 1 ? 1 : 0);
      if (d < u.range[0] || d > hi) continue;
      const probe = { ...u, x: t.x, y: t.y };
      const fc = forecast(probe, h, 0);
      let score = fc.dmg * (fc.hit / 100) + (fc.dmg >= h.hp ? 60 : 0)
        + (1 - h.hp / h.maxHp) * 9 + terrainAt(t.x, t.y).def * 2 - fc.counter * 0.45
        + (h.cls === "cleric" || h.cls === "mage" ? 3.5 : 0) + rnd() * 1.5;
      if (!best || score > best.score) best = { tile: t, target: h, score };
    }
  }
  if (best) {
    if (best.tile.x !== u.x || best.tile.y !== u.y) await animateMove(u, pathTo(u, best.tile.x, best.tile.y));
    await attack(u, best.target, 0);
    return;
  }
  // otherwise advance toward the nearest hero, preferring cover
  const target = heroes().sort((a, b) => dist(u, a) - dist(u, b))[0];
  if (!target) return;
  const spot = tiles.sort((a, b) =>
    (Math.abs(a.x - target.x) + Math.abs(a.y - target.y) - terrainAt(a.x, a.y).def * 0.6) -
    (Math.abs(b.x - target.x) + Math.abs(b.y - target.y) - terrainAt(b.x, b.y).def * 0.6))[0];
  if (spot && (spot.x !== u.x || spot.y !== u.y)) {
    await animateMove(u, pathTo(u, spot.x, spot.y));
    const inRange = targetsFrom(u, u.x, u.y);
    // targetsFrom lists foes of u; for an enemy that is the heroes:
    const prey = heroes().filter((h) => { const d = dist(u, h); return d >= u.range[0] && d <= effRange(u)[1]; });
    if (prey.length) await attack(u, prey.sort((a, b) => a.hp - b.hp)[0], 0);
    void inRange;
  }
}
async function endTurn() {
  if (S.busy || S.phase !== "player" || S.screen !== "battle") return;
  S.busy = true;
  await enemyPhase();
  S.busy = false;
}
function checkEnd() {
  if (S.screen !== "battle") return false;
  const bossDown = S.chapter === 2 && !foes().some((f) => f.cls === "boss");
  if (foes().length === 0 || bossDown) {
    const survivors = heroes().length;
    const stars = 1 + (survivors >= 4 ? 1 : 0) + (S.round <= 7 ? 1 : 0);
    S.stars[S.chapter] = Math.max(S.stars[S.chapter], stars);
    S.unlocked = Math.max(S.unlocked, Math.min(3, S.chapter + 2));
    S.score += survivors * 50 + Math.max(0, 300 - S.round * 25);
    saveProgress();
    S.screen = S.chapter === 2 ? "victory" : "clear";
    banner(S.chapter === 2 ? "The vale is lit again" : "Chapter clear!",
      "★".repeat(stars) + "☆".repeat(3 - stars) + "  ·  " + survivors + " heroes standing  ·  " + S.round + " rounds");
    sfx("win");
    for (let i = 0; i < 5; i++) burst(200 + i * 150, 240 + (i % 2) * 90, pick(["#ffd75e", "#7fe0d4", "#ff9ec4", "#a8ffc9"]), 30, 170);
    return true;
  }
  if (heroes().length === 0) {
    S.screen = "defeat";
    banner("The last lantern gutters…", "The Ash Court keeps the vale — this time.", "#ff9d8a");
    sfx("lose");
    return true;
  }
  return false;
}

/* ---------------- drawing helpers ---------------- */
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function text(str, x, y, size, color, align, weight, font) {
  ctx.font = (weight || "") + " " + size + "px " + (font || "Georgia, serif");
  ctx.fillStyle = color; ctx.textAlign = align || "left"; ctx.textBaseline = "middle";
  ctx.fillText(str, x, y);
}
const tileHash = (x, y) => { let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) >>> 0) / 4294967295; };

function drawTerrain(x, y) {
  const px = BX + x * TILE, py = BY + y * TILE, t = tileAt(x, y), h = tileHash(x, y);
  const checker = (x + y) % 2 === 0;
  let base = checker ? "#2e4a3a" : "#2a4436";
  if (S.chapter === 2) base = checker ? "#3a3f52" : "#343a4c";
  if (t === "W" || t === "B") base = "#1d4e6e";
  if (t === "R") base = checker ? "#6b5a3e" : "#63543a";
  if (t === "H") base = checker ? "#5c5a44" : "#54523e";
  if (t === "#") base = "#3c3a48";
  if (t === "S") base = "#4a4460";
  ctx.fillStyle = base; ctx.fillRect(px, py, TILE, TILE);
  // speckles / grass tufts
  ctx.fillStyle = "rgba(255,255,255,0.05)";
  for (let i = 0; i < 4; i++) {
    const sx = px + 6 + tileHash(x * 7 + i, y) * 52, sy = py + 6 + tileHash(x, y * 7 + i) * 52;
    ctx.fillRect(sx, sy, 3, 2);
  }
  if (t === "." || t === "F") {
    ctx.strokeStyle = "rgba(140,220,150,0.35)"; ctx.lineWidth = 1.4;
    for (let i = 0; i < 3; i++) {
      const gx = px + 10 + h * 40 + i * 7, gy = py + 50 - (i % 2) * 6;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.quadraticCurveTo(gx + 2, gy - 8, gx + 5, gy - 11); ctx.stroke();
    }
  }
  if (t === "W" || t === "B") {
    ctx.strokeStyle = "rgba(150,220,255,0.4)"; ctx.lineWidth = 2;
    for (let i = 0; i < 2; i++) {
      const wy = py + 16 + i * 26 + Math.sin(S.time / 700 + x + i * 2) * 2.5;
      ctx.beginPath();
      for (let s = 0; s <= 4; s++) {
        const wx = px + 6 + s * 13, yy = wy + Math.sin(S.time / 500 + s * 1.4 + y) * 2;
        if (s === 0) ctx.moveTo(wx, yy); else ctx.lineTo(wx, yy);
      }
      ctx.stroke();
    }
  }
  if (t === "B") {
    ctx.fillStyle = "#7a6a52"; ctx.fillRect(px, py + 8, TILE, TILE - 16);
    ctx.fillStyle = "#8d7c60";
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 3 + i * 16, py + 11, 12, TILE - 22);
    ctx.fillStyle = "rgba(0,0,0,0.25)"; ctx.fillRect(px, py + 8, TILE, 4); ctx.fillRect(px, py + TILE - 12, TILE, 4);
  }
  if (t === "R") {
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    for (let i = 0; i < 3; i++) ctx.beginPath(),
      ctx.ellipse(px + 12 + tileHash(x + i, y * 3) * 40, py + 14 + i * 18, 6, 3.4, 0, 0, 6.29), ctx.fill();
  }
  if (t === "H") {
    ctx.fillStyle = "rgba(255,255,255,0.10)";
    ctx.beginPath(); ctx.moveTo(px + 8, py + 52); ctx.lineTo(px + 32, py + 14); ctx.lineTo(px + 56, py + 52); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.beginPath(); ctx.moveTo(px + 32, py + 14); ctx.lineTo(px + 56, py + 52); ctx.lineTo(px + 32, py + 52); ctx.closePath(); ctx.fill();
    text("▲", px + 32, py + 20, 11, "rgba(255,240,200,0.75)", "center");
  }
  if (t === "F") {
    for (const [ox, oy, s] of [[20, 40, 1], [42, 34, 0.8], [32, 48, 0.65]]) {
      const sway = Math.sin(S.time / 900 + x * 2 + y + ox) * 1.6;
      ctx.fillStyle = "#4a3421"; ctx.fillRect(px + ox - 2, py + oy, 4, 10);
      ctx.fillStyle = "#1e5c38";
      ctx.beginPath(); ctx.moveTo(px + ox + sway, py + oy - 26 * s);
      ctx.lineTo(px + ox - 13 * s, py + oy + 2); ctx.lineTo(px + ox + 13 * s, py + oy + 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#2a7a4a";
      ctx.beginPath(); ctx.moveTo(px + ox + sway, py + oy - 26 * s);
      ctx.lineTo(px + ox - 8 * s, py + oy - 6 * s); ctx.lineTo(px + ox + 8 * s, py + oy - 6 * s); ctx.closePath(); ctx.fill();
    }
  }
  if (t === "#") {
    ctx.fillStyle = "#55536a"; ctx.fillRect(px + 5, py + 12, TILE - 10, TILE - 20);
    ctx.fillStyle = "#67647e"; ctx.fillRect(px + 5, py + 12, TILE - 10, 9);
    ctx.strokeStyle = "rgba(0,0,0,0.35)"; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px + 5, py + 32); ctx.lineTo(px + TILE - 5, py + 32);
    ctx.moveTo(px + 24, py + 12); ctx.lineTo(px + 24, py + 32);
    ctx.moveTo(px + 42, py + 32); ctx.lineTo(px + 42, py + TILE - 8);
    ctx.stroke();
    ctx.fillStyle = "#2e4a3a";
    ctx.beginPath(); ctx.ellipse(px + 16 + h * 30, py + 12, 9, 4.5, 0, 0, 6.29); ctx.fill();
  }
  if (t === "S") {
    const glow = 0.55 + Math.sin(S.time / 420 + x) * 0.18;
    const g = ctx.createRadialGradient(px + 32, py + 30, 2, px + 32, py + 30, 34);
    g.addColorStop(0, "rgba(255,205,110," + glow + ")"); g.addColorStop(1, "rgba(255,205,110,0)");
    ctx.fillStyle = g; ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = "#6a6486"; ctx.fillRect(px + 26, py + 34, 12, 20);
    ctx.fillStyle = "#3c3654"; rr(px + 23, py + 12, 18, 24, 4); ctx.fill();
    ctx.fillStyle = "#ffd75e"; rr(px + 27, py + 16, 10, 15, 3); ctx.fill();
    text("+4", px + 32, py + 58, 10, "#a8ffc9", "center", "bold");
  }
  ctx.strokeStyle = "rgba(8,10,22,0.4)"; ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

function drawUnit(u) {
  const cx = BX + u.px * TILE + TILE / 2 + (u.lunge > 0 ? u.lx * u.lunge * 13 : 0);
  const cy = BY + u.py * TILE + TILE / 2 + (u.lunge > 0 ? u.ly * u.lunge * 13 : 0);
  const bobY = Math.sin(S.time / 480 + u.bob) * 1.7;
  const done = u.side === "hero" && u.acted && S.phase === "player";
  ctx.save();
  if (done) ctx.globalAlpha = 0.55;
  // shadow + team ring
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath(); ctx.ellipse(cx, cy + 21, 19, 6.5, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = u.side === "hero" ? "#ffd75e" : "#ff6b5e";
  ctx.lineWidth = u === S.selected ? 3.4 : 2;
  ctx.beginPath(); ctx.ellipse(cx, cy + 20, 20, 7.5, 0, 0, 6.29); ctx.stroke();
  if (u === S.selected) {
    ctx.strokeStyle = "rgba(255,215,94," + (0.5 + Math.sin(S.time / 180) * 0.3) + ")";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(cx, cy + 20, 25, 10, 0, 0, 6.29); ctx.stroke();
    text("▼", cx, cy - 42 + Math.sin(S.time / 220) * 3, 15, "#ffd75e", "center", "bold");
  }
  // body: cloak, head, class gear
  const top = cy - 26 + bobY;
  const grad = ctx.createLinearGradient(cx, top, cx, cy + 22);
  grad.addColorStop(0, u.flash > 0 ? "#ffffff" : u.color);
  grad.addColorStop(1, u.dark);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(cx - 15, cy + 20);
  ctx.quadraticCurveTo(cx - 16, top + 14, cx - 7, top + 8);
  ctx.lineTo(cx + 7, top + 8);
  ctx.quadraticCurveTo(cx + 16, top + 14, cx + 15, cy + 20);
  ctx.quadraticCurveTo(cx, cy + 25, cx - 15, cy + 20);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(10,10,24,0.55)"; ctx.lineWidth = 1.6; ctx.stroke();
  // belt + emblem
  ctx.fillStyle = "rgba(20,16,8,0.55)"; ctx.fillRect(cx - 11, cy + 6, 22, 4);
  text(u.glyph, cx, cy - 3 + bobY, u.cls === "boss" ? 17 : 14, "rgba(255,255,255,0.92)", "center", "bold");
  // head
  ctx.fillStyle = u.side === "hero" ? "#f2c79b" : "#cbb8d8";
  ctx.beginPath(); ctx.arc(cx, top + 2, 9.5, 0, 6.29); ctx.fill();
  ctx.strokeStyle = "rgba(10,10,24,0.4)"; ctx.lineWidth = 1.2; ctx.stroke();
  // eyes (foes glow)
  ctx.fillStyle = u.side === "hero" ? "#26304a" : "#ffcf5e";
  ctx.beginPath(); ctx.arc(cx - 3.4, top + 2.5, 1.5, 0, 6.29); ctx.arc(cx + 3.4, top + 2.5, 1.5, 0, 6.29); ctx.fill();
  drawGear(u, cx, cy, top, bobY);
  if (u.side === "hero") { // lantern in hand
    const lx = cx + 17, ly = cy + 2 + bobY;
    const g = ctx.createRadialGradient(lx, ly, 1, lx, ly, 26);
    g.addColorStop(0, "rgba(255,210,110,0.65)"); g.addColorStop(1, "rgba(255,210,110,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(lx, ly, 26, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#3c3654"; rr(lx - 4.5, ly - 6, 9, 12, 2.5); ctx.fill();
    ctx.fillStyle = "#ffd75e"; rr(lx - 2.8, ly - 3.5, 5.6, 7, 1.6); ctx.fill();
  }
  ctx.restore();
  // HP bar + name for heroes / boss
  const bw = 46, bx = cx - bw / 2, byy = cy - 40 + bobY;
  ctx.fillStyle = "rgba(8,10,22,0.78)"; rr(bx - 1.5, byy - 1.5, bw + 3, 8, 3.5); ctx.fill();
  const frac = clamp(u.hp / u.maxHp, 0, 1);
  ctx.fillStyle = frac > 0.5 ? "#63d97a" : frac > 0.25 ? "#f2c14e" : "#ef5f5f";
  if (frac > 0) { rr(bx, byy, bw * frac, 5, 2.5); ctx.fill(); }
  if (u.side === "hero" || u.cls === "boss") {
    ctx.font = "bold 11px Georgia, serif"; ctx.textAlign = "center";
    ctx.lineWidth = 3.4; ctx.strokeStyle = "rgba(8,10,22,0.85)";
    const label = u.name + (u.level > 1 ? "  Lv" + u.level : "");
    ctx.strokeText(label, cx, byy - 9);
    ctx.fillStyle = u.cls === "boss" ? "#ffd75e" : "#f4ead2";
    ctx.fillText(label, cx, byy - 9);
  }
  if (u.stunned) text("✦ stunned", cx, cy + 34, 11, "#9be7ff", "center", "bold");
  if (done) text("done", cx, cy + 34, 11, "#aab4d8", "center", "italic");
}
function drawGear(u, cx, cy, top, bobY) {
  ctx.lineWidth = 2.6; ctx.lineCap = "round";
  const hand = { x: cx + 14, y: cy - 4 + bobY };
  if (u.cls === "knight" || u.cls === "husk" || u.cls === "boss") {
    ctx.strokeStyle = "#dfe6f5";
    ctx.beginPath(); ctx.moveTo(hand.x, hand.y); ctx.lineTo(hand.x + 9, hand.y - 19); ctx.stroke();
    ctx.strokeStyle = "#8a5f16";
    ctx.beginPath(); ctx.moveTo(hand.x - 3, hand.y - 3); ctx.lineTo(hand.x + 5, hand.y + 3); ctx.stroke();
    ctx.fillStyle = u.dark; rr(cx - 21, cy - 12 + bobY, 11, 20, 4); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = 1.4; rr(cx - 21, cy - 12 + bobY, 11, 20, 4); ctx.stroke();
    if (u.cls === "boss") { // broken crown
      ctx.fillStyle = "#ffd75e";
      ctx.beginPath();
      ctx.moveTo(cx - 10, top - 6); ctx.lineTo(cx - 10, top - 15); ctx.lineTo(cx - 4, top - 9);
      ctx.lineTo(cx, top - 17); ctx.lineTo(cx + 5, top - 8); ctx.lineTo(cx + 10, top - 14);
      ctx.lineTo(cx + 10, top - 6); ctx.closePath(); ctx.fill();
    } else { // helm plume
      ctx.strokeStyle = u.cls === "knight" ? "#e85d5d" : "#6a6486"; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(cx, top - 8); ctx.quadraticCurveTo(cx - 3, top - 17, cx - 10, top - 15); ctx.stroke();
    }
  } else if (u.cls === "archer" || u.cls === "spear") {
    if (u.cls === "archer") {
      ctx.strokeStyle = "#8a5a2b"; ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.arc(hand.x + 2, hand.y - 6, 15, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = "rgba(240,240,255,0.75)"; ctx.lineWidth = 1.1;
      const a1 = -1.25, a2 = 1.25;
      ctx.beginPath();
      ctx.moveTo(hand.x + 2 + Math.cos(a1) * 15, hand.y - 6 + Math.sin(a1) * 15);
      ctx.lineTo(hand.x + 2 + Math.cos(a2) * 15, hand.y - 6 + Math.sin(a2) * 15); ctx.stroke();
      ctx.fillStyle = "#3f7a45"; // hood
      ctx.beginPath(); ctx.arc(cx, top + 1, 11.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    } else {
      ctx.strokeStyle = "#a8793f"; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(hand.x - 4, hand.y + 14); ctx.lineTo(hand.x + 8, hand.y - 24); ctx.stroke();
      ctx.fillStyle = "#ff9a4d";
      ctx.beginPath(); ctx.moveTo(hand.x + 8, hand.y - 24); ctx.lineTo(hand.x + 3, hand.y - 16); ctx.lineTo(hand.x + 12, hand.y - 15); ctx.closePath(); ctx.fill();
    }
  } else if (u.cls === "mage" || u.cls === "shaman" || u.cls === "wisp") {
    ctx.strokeStyle = "#6a4a8a"; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(hand.x, hand.y + 14); ctx.lineTo(hand.x + 4, hand.y - 22); ctx.stroke();
    const orb = u.cls === "mage" ? "#ffb066" : u.cls === "shaman" ? "#ff9ec4" : "#7fe0d4";
    const g = ctx.createRadialGradient(hand.x + 4, hand.y - 26, 1, hand.x + 4, hand.y - 26, 15);
    g.addColorStop(0, orb); g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(hand.x + 4, hand.y - 26, 15, 0, 6.29); ctx.fill();
    ctx.fillStyle = orb; ctx.beginPath(); ctx.arc(hand.x + 4, hand.y - 26, 4.6, 0, 6.29); ctx.fill();
    if (u.cls === "mage") { // pointed hat
      ctx.fillStyle = "#5b3391";
      ctx.beginPath(); ctx.moveTo(cx - 12, top - 4); ctx.lineTo(cx + 3, top - 26); ctx.lineTo(cx + 12, top - 4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#ffd75e"; text("✦", cx + 1, top - 13, 10, "#ffd75e", "center");
    }
  } else if (u.cls === "cleric") {
    ctx.strokeStyle = "#c9a94e"; ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.moveTo(hand.x, hand.y + 13); ctx.lineTo(hand.x + 2, hand.y - 20); ctx.stroke();
    text("✚", hand.x + 2, hand.y - 25, 15, "#a8ffc9", "center", "bold");
    ctx.strokeStyle = "rgba(255,233,168,0.8)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(cx, top - 12, 9, 3.2, 0, 0, 6.29); ctx.stroke();
  } else if (u.cls === "rogue") {
    ctx.strokeStyle = "#dfe6f5"; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(hand.x, hand.y); ctx.lineTo(hand.x + 11, hand.y - 9); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - 14, cy - 2 + bobY); ctx.lineTo(cx - 23, cy - 10 + bobY); ctx.stroke();
    ctx.fillStyle = "#1d6375"; // hood
    ctx.beginPath(); ctx.arc(cx, top + 1, 11.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  } else if (u.cls === "brute") {
    ctx.strokeStyle = "#5a4632"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(hand.x, hand.y + 6); ctx.lineTo(hand.x + 12, hand.y - 16); ctx.stroke();
    ctx.fillStyle = "#8a8fa8"; rr(hand.x + 5, hand.y - 26, 15, 13, 3); ctx.fill();
    ctx.fillStyle = "#ff9a4d"; // furnace cracks
    ctx.beginPath(); ctx.arc(cx - 5, cy + 1 + bobY, 2.6, 0, 6.29); ctx.arc(cx + 6, cy + 9 + bobY, 2, 0, 6.29); ctx.fill();
  }
}

/* ---------------- board & HUD ---------------- */
let buttons = [];
function button(id, x, y, w, h, label, opts) {
  opts = opts || {};
  const dis = !!opts.disabled;
  const hover = S.mouse && S.mouse.x >= x && S.mouse.x <= x + w && S.mouse.y >= y && S.mouse.y <= y + h;
  ctx.fillStyle = dis ? "rgba(70,76,105,0.55)" : opts.primary ? (hover ? "#e0aa3e" : "#c9922e")
    : hover ? "#39426e" : "#2a3157";
  rr(x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = opts.primary ? "#ffe1a0" : "#57619a"; ctx.lineWidth = 1.4; rr(x, y, w, h, 8); ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 0.5, opts.size || 15,
    dis ? "#7d86ad" : opts.primary ? "#2a1d05" : "#e6eaff", "center", "bold");
  if (!dis) buttons.push({ id, x, y, w, h });
}
function drawBoard() {
  // frame + backdrop glow
  ctx.fillStyle = "#141a30"; rr(BX - 10, BY - 10, COLS * TILE + 20, ROWS * TILE + 20, 12); ctx.fill();
  ctx.strokeStyle = "#4a3f22"; ctx.lineWidth = 2; rr(BX - 10, BY - 10, COLS * TILE + 20, ROWS * TILE + 20, 12); ctx.stroke();
  ctx.save();
  if (S.shake > 0) ctx.translate((rnd() - 0.5) * S.shake, (rnd() - 0.5) * S.shake);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTerrain(x, y);
  const sel = S.selected;
  if (sel && S.phase === "player") {
    // attack-range tiles (red) under move tiles (blue)
    for (const t of attackTiles(sel)) {
      ctx.fillStyle = "rgba(239,83,80,0.20)";
      ctx.fillRect(BX + t.x * TILE + 1, BY + t.y * TILE + 1, TILE - 2, TILE - 2);
    }
    for (const t of S.moveTiles.values()) {
      if (t.x === sel.x && t.y === sel.y) continue;
      const pulse = 0.30 + Math.sin(S.time / 300) * 0.07;
      ctx.fillStyle = "rgba(84,160,255," + pulse + ")";
      ctx.fillRect(BX + t.x * TILE + 1, BY + t.y * TILE + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = "rgba(170,210,255,0.75)"; ctx.lineWidth = 1.4;
      ctx.strokeRect(BX + t.x * TILE + 2.5, BY + t.y * TILE + 2.5, TILE - 5, TILE - 5);
      text(String(t.cost), BX + t.x * TILE + 10, BY + t.y * TILE + 11, 10, "rgba(220,238,255,0.9)", "center", "bold");
    }
    // ability area preview
    if (S.mode === "ability" && sel.ability && sel.ability.kind === "aoe" && inBoard(S.hover.x, S.hover.y)) {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = S.hover.x + dx, y = S.hover.y + dy;
        if (!inBoard(x, y)) continue;
        ctx.fillStyle = "rgba(255,140,60,0.42)";
        ctx.fillRect(BX + x * TILE + 1, BY + y * TILE + 1, TILE - 2, TILE - 2);
        ctx.strokeStyle = "#ffb066"; ctx.strokeRect(BX + x * TILE + 2.5, BY + y * TILE + 2.5, TILE - 5, TILE - 5);
      }
    }
    // target markers
    const marks = S.mode === "ability" ? abilityTargets(sel) : S.targets;
    for (const t of marks) {
      const c = tileCenter(t.x, t.y);
      const isHeal = S.mode === "ability" && sel.ability.kind === "heal";
      ctx.strokeStyle = isHeal ? "#a8ffc9" : "#ff5f57"; ctx.lineWidth = 2.6;
      const r = 24 + Math.sin(S.time / 200) * 2.5;
      for (const [sx, sy] of [[-1,-1],[1,-1],[-1,1],[1,1]]) {
        ctx.beginPath();
        ctx.moveTo(c.x + sx * r, c.y + sy * r - sy * 11);
        ctx.lineTo(c.x + sx * r, c.y + sy * r);
        ctx.lineTo(c.x + sx * r - sx * 11, c.y + sy * r);
        ctx.stroke();
      }
    }
    // path preview to hovered move tile
    if (S.moveTiles.has(key(S.hover.x, S.hover.y)) && !(S.hover.x === sel.x && S.hover.y === sel.y)) {
      const path = pathTo(sel, S.hover.x, S.hover.y);
      if (path) {
        ctx.strokeStyle = "rgba(255,233,168,0.95)"; ctx.lineWidth = 3.4; ctx.lineCap = "round";
        ctx.setLineDash([1, 9]); ctx.lineDashOffset = -S.time / 28;
        ctx.beginPath();
        path.forEach((p, i) => { const c = tileCenter(p.x, p.y);
          if (i === 0) ctx.moveTo(c.x, c.y); else ctx.lineTo(c.x, c.y); });
        ctx.stroke(); ctx.setLineDash([]);
      }
    }
  }
  // hover / keyboard cursor
  if (inBoard(S.hover.x, S.hover.y) && S.screen === "battle") {
    ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 2;
    ctx.strokeRect(BX + S.hover.x * TILE + 1.5, BY + S.hover.y * TILE + 1.5, TILE - 3, TILE - 3);
  }
  const sorted = S.units.filter((u) => !u.dead).sort((a, b) => a.py - b.py);
  for (const u of sorted) drawUnit(u);
  // projectiles
  for (const p of S.projectiles) {
    const t = p.t;
    const x = p.x + (p.tx - p.x) * t;
    const y = p.y + (p.ty - p.y) * t - Math.sin(t * Math.PI) * p.arc;
    ctx.strokeStyle = p.color; ctx.lineWidth = 2.6; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x - (p.tx - p.x) * 0.05, y - (p.ty - p.y) * 0.05 + 4); ctx.lineTo(x, y); ctx.stroke();
    ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 6.29); ctx.fill();
  }
  for (const p of S.particles) {
    ctx.globalAlpha = clamp(1 - p.t / p.life, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of S.floaters) {
    ctx.globalAlpha = clamp(1.25 - f.t / 1.15, 0, 1);
    ctx.font = "bold " + (f.big ? 23 : 17) + "px Georgia, serif"; ctx.textAlign = "center";
    ctx.lineWidth = 4; ctx.strokeStyle = "rgba(8,10,22,0.9)";
    const y = f.y - f.t * 42;
    ctx.strokeText(f.text, f.x, y);
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}
function drawTopBar() {
  ctx.fillStyle = "#141a30"; rr(14, 12, W - 28, 66, 12); ctx.fill();
  ctx.strokeStyle = "#4a3f22"; ctx.lineWidth = 1.6; rr(14, 12, W - 28, 66, 12); ctx.stroke();
  text("🏮", 44, 46, 26, "#ffd75e", "center");
  text("Banner of the Hollow Vale", 68, 36, 23, "#f4ead2", "left", "bold");
  text(CHAPTERS[S.chapter].name + "  ·  " + CHAPTERS[S.chapter].goal, 68, 62, 13.5, "#9aa5cc");
  const phaseLabel = S.screen !== "battle" ? "" :
    S.phase === "player" ? "YOUR TURN" : "ENEMY TURN";
  if (phaseLabel) {
    ctx.fillStyle = S.phase === "player" ? "#2a5c3a" : "#6e2b2b";
    rr(618, 24, 150, 42, 9); ctx.fill();
    text(phaseLabel, 693, 46, 16, "#ffffff", "center", "bold");
  }
  text("Round " + S.round, 800, 36, 17, "#e8c87a", "center", "bold");
  text("Score " + S.score, 800, 60, 13, "#9aa5cc", "center");
  text("Heroes " + heroes().length + "  ·  Foes " + foes().length, 940, 36, 16, "#e6eaff", "center", "bold");
  text("★".repeat(S.stars.reduce((a, b) => a + b, 0)) + "  campaign stars", 940, 60, 13, "#9aa5cc", "center");
  button("help", 1096, 24, 76, 42, "? Help");
  button("sound", 1180, 24, 76, 42, S.sound ? "♪ On" : "♪ Off");
}
function drawPanel() {
  ctx.fillStyle = "#141a30"; rr(PX, BY - 10, PW, ROWS * TILE + 20, 12); ctx.fill();
  ctx.strokeStyle = "#4a3f22"; ctx.lineWidth = 1.6; rr(PX, BY - 10, PW, ROWS * TILE + 20, 12); ctx.stroke();
  let y = BY + 8;
  // turn order
  text("TURN ORDER  ·  by speed", PX + 18, y + 8, 13, "#e8c87a", "left", "bold");
  y += 26;
  const order = S.units.filter((u) => !u.dead).sort((a, b) => b.spd - a.spd || a.id - b.id);
  order.forEach((u, i) => {
    const cx = PX + 30 + i * 33;
    if (cx > PX + PW - 22) return;
    const active = u === S.selected;
    ctx.fillStyle = u.side === "hero" ? "#2a3a5c" : "#4c2b38";
    if ((u.side === "hero" && u.acted && S.phase === "player") || u.stunned) ctx.fillStyle = "#232842";
    ctx.beginPath(); ctx.arc(cx, y + 14, 14.5, 0, 6.29); ctx.fill();
    ctx.strokeStyle = active ? "#ffd75e" : u.side === "hero" ? "#7fa8e0" : "#e08a7f";
    ctx.lineWidth = active ? 2.6 : 1.4; ctx.stroke();
    text(u.glyph, cx, y + 15, 13, "#ffffff", "center", "bold");
    text(String(u.spd), cx, y + 38, 10, "#8f99c2", "center");
  });
  y += 56;
  ctx.strokeStyle = "#2c3458"; ctx.beginPath(); ctx.moveTo(PX + 16, y); ctx.lineTo(PX + PW - 16, y); ctx.stroke();
  y += 14;
  // unit card: selected, else hovered, else prompt
  const shown = S.selected || unitAt(S.hover.x, S.hover.y);
  if (shown) y = drawUnitCard(shown, y);
  else {
    text("Select a hero to see movement,", PX + 18, y + 12, 15, "#c6cdea");
    text("attack range and abilities.", PX + 18, y + 34, 15, "#c6cdea");
    text("Forest +15 avoid · hill +1 ATK/range", PX + 18, y + 62, 13, "#8f99c2");
    text("Shrine heals 4 at round start.", PX + 18, y + 82, 13, "#8f99c2");
    y += 104;
  }
  // forecast
  if (S.forecast && S.selected) {
    const f = S.forecast;
    ctx.fillStyle = "#3a2440"; rr(PX + 16, y, PW - 32, 62, 9); ctx.fill();
    ctx.strokeStyle = "#b07fe8"; ctx.lineWidth = 1.4; rr(PX + 16, y, PW - 32, 62, 9); ctx.stroke();
    text("⚔  " + S.selected.name + "  →  " + f.target.name, PX + 30, y + 17, 15, "#f4ead2", "left", "bold");
    text("Damage " + f.dmg + "   ·   Hit " + f.hit + "%   ·   Crit " + f.crit + "%" +
      (f.counter ? "   ·   Counter " + f.counter : "   ·   No counter"),
      PX + 30, y + 42, 14, f.dmg >= f.target.hp ? "#ffd75e" : "#e6eaff", "left", "bold");
    y += 74;
  }
  // action buttons
  const sel = S.selected;
  if (sel && S.phase === "player" && S.screen === "battle") {
    const ab = sel.ability;
    const abReady = ab && sel.cd === 0 && abilityTargets(sel).length > 0 || (ab && sel.cd === 0 && ab.kind === "aoe");
    button("ability", PX + 16, y, 252, 46,
      ab ? "✦ " + ab.name + (sel.cd > 0 ? "  (cd " + sel.cd + ")" : "") : "No ability",
      { disabled: !abReady || S.busy, size: 15 });
    button("wait", PX + 278, y, 146, 46, "Wait ✓", { disabled: S.busy });
    y += 56;
    if (S.mode === "ability") {
      text(sel.ability.kind === "aoe" ? "Click a tile: embers fall on the 3×3 around it. Esc cancels."
        : sel.ability.kind === "heal" ? "Click a wounded ally to kindle. Esc cancels."
        : "Click a marked foe. Esc cancels.", PX + 18, y + 8, 13.5, "#ffd75e");
      y += 24;
    } else if (ab) {
      text(ab.desc, PX + 18, y + 8, 13, "#9aa5cc");
      y += 24;
    }
  }
  button("endturn", PX + 16, y, PW - 32, 50,
    S.phase === "player" ? "End turn  (E)  —  " + heroes().filter((h) => !h.acted).length + " heroes ready"
      : "Enemy is moving…",
    { primary: S.phase === "player" && !S.busy, disabled: S.phase !== "player" || S.busy || S.screen !== "battle", size: 16 });
  y += 62;
  // battle log
  text("BATTLE LOG", PX + 18, y + 6, 12.5, "#e8c87a", "left", "bold");
  y += 22;
  for (const entry of S.log.slice(0, 6)) {
    const color = entry.cls === "good" ? "#a8ffc9" : entry.cls === "bad" ? "#ffb59d"
      : entry.cls === "goal" ? "#ffd75e" : "#c6cdea";
    text("· " + entry.msg, PX + 18, y + 8, 13.5, color);
    y += 21;
  }
}
function drawUnitCard(u, y) {
  const c = CLASSES[u.cls];
  ctx.fillStyle = "#1b2242"; rr(PX + 16, y, PW - 32, 118, 10); ctx.fill();
  ctx.strokeStyle = u.side === "hero" ? "#57619a" : "#8a4a44"; ctx.lineWidth = 1.4;
  rr(PX + 16, y, PW - 32, 118, 10); ctx.stroke();
  ctx.fillStyle = u.color; ctx.beginPath(); ctx.arc(PX + 48, y + 38, 21, 0, 6.29); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.6)"; ctx.stroke();
  text(u.glyph, PX + 48, y + 39, 19, "#141a30", "center", "bold");
  text(u.name, PX + 80, y + 26, 19, "#f4ead2", "left", "bold");
  text(c.label + (u.side === "hero" ? "  ·  Lv " + u.level : "") +
    (u.stunned ? "  ·  STUNNED" : ""), PX + 80, y + 48, 13.5, "#9aa5cc");
  // hp bar
  ctx.fillStyle = "#0d1124"; rr(PX + 80, y + 60, 250, 13, 6); ctx.fill();
  const frac = clamp(u.hp / u.maxHp, 0, 1);
  ctx.fillStyle = frac > 0.5 ? "#63d97a" : frac > 0.25 ? "#f2c14e" : "#ef5f5f";
  if (frac > 0) { rr(PX + 80, y + 60, 250 * frac, 13, 6); ctx.fill(); }
  text("HP " + u.hp + " / " + u.maxHp, PX + 340, y + 67, 14, "#e6eaff", "left", "bold");
  const terr = terrainAt(u.x, u.y);
  text("MOVE " + u.move + "    RANGE " + effRange(u)[0] + "–" + effRange(u)[1] +
    "    ATK " + u.atk + "    DEF " + u.def + "    SPD " + u.spd,
    PX + 30, y + 92, 14.5, "#e6eaff", "left", "bold");
  text("Standing on: " + terr.name +
    (terr.def ? "  (+" + terr.def + " DEF" + (terr.avoid ? ", +" + terr.avoid + " avoid" : "") + ")" : "") +
    (terr.heal ? "  (heals " + terr.heal + "/round)" : ""),
    PX + 30, y + 110, 12.5, "#8f99c2");
  return y + 130;
}

/* ---------------- screens ---------------- */
function drawBackdrop() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#131a38"); g.addColorStop(0.55, "#10162b"); g.addColorStop(1, "#0b0e1e");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) {
    const sx = tileHash(i, 3) * W, sy = tileHash(5, i) * 300;
    ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(S.time / 900 + i));
    ctx.fillStyle = "#dfe6ff"; ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;
  // moon + vale silhouette
  ctx.fillStyle = "#f4ead2"; ctx.beginPath(); ctx.arc(1128, 96, 34, 0, 6.29); ctx.fill();
  ctx.fillStyle = "#131a38"; ctx.beginPath(); ctx.arc(1112, 86, 30, 0, 6.29); ctx.fill();
  ctx.fillStyle = "#0e2a22";
  ctx.beginPath(); ctx.moveTo(0, 640);
  for (let x = 0; x <= W; x += 80) ctx.lineTo(x, 600 - tileHash(x, 9) * 70);
  ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  // lanterns along the vale
  for (let i = 0; i < 9; i++) {
    const lx = 70 + i * 145, ly = 648 - tileHash(i, 4) * 36 + Math.sin(S.time / 700 + i * 2) * 2;
    const g2 = ctx.createRadialGradient(lx, ly, 1, lx, ly, 34);
    g2.addColorStop(0, "rgba(255,205,110,0.8)"); g2.addColorStop(1, "rgba(255,205,110,0)");
    ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(lx, ly, 34, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#ffd75e"; rr(lx - 4, ly - 6, 8, 12, 2.5); ctx.fill();
  }
}
function drawTitle() {
  drawBackdrop();
  text("🏮", W / 2, 108, 44, "#ffd75e", "center");
  ctx.font = "bold 62px Georgia, serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.lineWidth = 8; ctx.strokeStyle = "rgba(6,8,18,0.85)";
  ctx.strokeText("Banner of the Hollow Vale", W / 2, 172);
  ctx.fillStyle = "#f4ead2"; ctx.fillText("Banner of the Hollow Vale", W / 2, 172);
  text("A turn-based tactics campaign in three chapters", W / 2, 216, 20, "#c6cdea", "center", "italic");
  text("Five lantern-bearers. One dark vale. An Ash Court that collects extinguished flames.",
    W / 2, 248, 16.5, "#9aa5cc", "center");
  // hero roster cards
  const roster = [["knight", "Bram", "Shield Slam stuns"], ["archer", "Wren", "Volley splashes"],
    ["mage", "Odile", "Emberfall 3×3"], ["cleric", "Sister Fen", "Kindle heals 12"],
    ["rogue", "Pell", "Shadowstep strikes"]];
  roster.forEach(([cls, name, note], i) => {
    const x = 190 + i * 186, y = 292;
    ctx.fillStyle = "rgba(20,26,48,0.88)"; rr(x, y, 168, 128, 12); ctx.fill();
    ctx.strokeStyle = CLASSES[cls].color; ctx.lineWidth = 1.8; rr(x, y, 168, 128, 12); ctx.stroke();
    ctx.fillStyle = CLASSES[cls].color; ctx.beginPath(); ctx.arc(x + 84, y + 40, 24, 0, 6.29); ctx.fill();
    text(CLASSES[cls].glyph, x + 84, y + 41, 22, "#141a30", "center", "bold");
    text(name, x + 84, y + 80, 17, "#f4ead2", "center", "bold");
    text(CLASSES[cls].label, x + 84, y + 100, 13, "#9aa5cc", "center");
    text(note, x + 84, y + 117, 12, "#e8c87a", "center");
  });
  button("start", W / 2 - 170, 452, 340, 58, "▶  Begin Chapter I", { primary: true, size: 20 });
  CHAPTERS.forEach((ch, i) => {
    const locked = i + 1 > S.unlocked;
    button("chapter" + i, 330 + i * 220, 530, 200, 46,
      (locked ? "🔒 " : "") + "Chapter " + ["I", "II", "III"][i] +
      (S.stars[i] ? "  " + "★".repeat(S.stars[i]) : ""),
      { disabled: locked, size: 15 });
  });
  text("Mouse or keyboard · blue = move · red = attack range · forest & hills protect · shrines heal",
    W / 2, 612, 14.5, "#8f99c2", "center");
}
function drawHelp() {
  ctx.fillStyle = "rgba(6,8,18,0.78)"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#161d3a"; rr(290, 84, 700, 552, 16); ctx.fill();
  ctx.strokeStyle = "#d9a94a"; ctx.lineWidth = 2; rr(290, 84, 700, 552, 16); ctx.stroke();
  text("How to play", W / 2, 126, 30, "#f4ead2", "center", "bold");
  const lines = [
    ["Goal", "Defeat every ash creature (Chapter III: the Snuffed King)."],
    ["Your turn", "Each hero may move once and act once, in any order."],
    ["Move", "Click a hero: blue tiles show reach (number = terrain cost)."],
    ["Attack", "Red tiles are weapon range. Hover a foe for the forecast:"],
    ["", "damage, hit %, crit % and the counterattack you would take."],
    ["Abilities", "✦ button or key 1. Stun, volley, emberfall, heal, shadowstep."],
    ["Terrain", "Forest +1 DEF/+15 avoid · hill +1 ATK & +1 range for"],
    ["", "ranged heroes · shrine heals 4 · rivers & walls block."],
    ["Undo", "Esc after moving (before acting) takes the move back."],
    ["Keys", "Arrows/WASD cursor · Enter select/confirm · Tab next hero"],
    ["", "E end turn · H help · M sound · R restart chapter."],
    ["Stars", "★ clear · ★ 4+ heroes standing · ★ finish in 7 rounds."],
    ["Levels", "Heroes gain XP, level up, and carry over between chapters."],
  ];
  lines.forEach(([k, v], i) => {
    text(k, 350, 172 + i * 31, 16, "#e8c87a", "left", "bold");
    text(v, 478, 172 + i * 31, 16, "#e6eaff");
  });
  button("closehelp", W / 2 - 90, 576, 180, 44, "Close  (H)", { primary: true });
}
function drawEnd() {
  drawBoard(); drawTopBar(); drawPanel();
  ctx.fillStyle = "rgba(6,8,18,0.62)"; ctx.fillRect(0, 0, W, H);
  const win = S.screen === "clear" || S.screen === "victory";
  ctx.fillStyle = "#161d3a"; rr(340, 190, 600, 330, 16); ctx.fill();
  ctx.strokeStyle = win ? "#d9a94a" : "#8a4a44"; ctx.lineWidth = 2.2; rr(340, 190, 600, 330, 16); ctx.stroke();
  text(win ? (S.screen === "victory" ? "🏮 The vale is lit again" : "🏮 Chapter clear!")
    : "🌑 The last lantern gutters…", W / 2, 248, 32, "#f4ead2", "center", "bold");
  if (win) text("★".repeat(S.stars[S.chapter]) + "☆".repeat(3 - S.stars[S.chapter]),
    W / 2, 296, 34, "#ffd75e", "center");
  text(heroes().length + " heroes standing · " + S.round + " rounds · " + S.kills +
    " foes to ash · score " + S.score, W / 2, 340, 16.5, "#c6cdea", "center");
  if (S.screen === "clear")
    button("next", W / 2 - 160, 382, 320, 54, "▶  Next chapter", { primary: true, size: 18 });
  else if (S.screen === "victory")
    button("again", W / 2 - 160, 382, 320, 54, "▶  Play the campaign again", { primary: true, size: 17 });
  else
    button("retry", W / 2 - 160, 382, 320, 54, "↻  Try the chapter again", { primary: true, size: 18 });
  button("menu", W / 2 - 110, 450, 220, 44, "Chapter select");
}
function drawBanner() {
  if (!S.banner) return;
  const b = S.banner;
  const a = b.t < 220 ? b.t / 220 : b.t > b.dur - 380 ? Math.max(0, (b.dur - b.t) / 380) : 1;
  ctx.globalAlpha = a;
  ctx.fillStyle = "rgba(10,13,28,0.88)"; rr(190, 300, 612, 104, 14); ctx.fill();
  ctx.strokeStyle = b.color; ctx.lineWidth = 2; rr(190, 300, 612, 104, 14); ctx.stroke();
  text(b.text, 496, 338, 30, b.color, "center", "bold");
  if (b.sub) text(b.sub, 496, 374, 15, "#e6eaff", "center", "italic");
  ctx.globalAlpha = 1;
}
function draw() {
  buttons = [];
  if (S.screen === "title") drawTitle();
  else if (S.screen === "battle") { drawBackdrop(); drawBoard(); drawTopBar(); drawPanel(); }
  else drawEnd();
  if (S.screen === "battle") drawBanner();
  if (S.help) drawHelp();
}

/* ---------------- input ---------------- */
function canvasPos(ev) {
  const r = cv.getBoundingClientRect();
  return { x: (ev.clientX - r.left) * (W / r.width), y: (ev.clientY - r.top) * (H / r.height) };
}
function tileFromPos(p) {
  const x = Math.floor((p.x - BX) / TILE), y = Math.floor((p.y - BY) / TILE);
  return inBoard(x, y) ? { x, y } : null;
}
async function boardClick(tx, ty) {
  if (S.screen !== "battle" || S.busy || S.phase !== "player" || S.help) return;
  const sel = S.selected;
  const clicked = unitAt(tx, ty);
  if (sel && S.mode === "ability") {
    const ab = sel.ability;
    if (ab.kind === "aoe") {
      if (Math.abs(tx - sel.x) + Math.abs(ty - sel.y) <= 3) { await doAbility(sel, tx, ty); return; }
    } else if (clicked && abilityTargets(sel).includes(clicked)) {
      await doAbility(sel, tx, ty); return;
    }
    S.mode = "idle"; return;
  }
  if (sel && clicked && clicked.side === "foe" && S.targets.includes(clicked)) {
    await doAttack(sel, clicked); return;
  }
  if (sel && S.moveTiles.has(key(tx, ty)) && !(tx === sel.x && ty === sel.y)) {
    await doMove(sel, tx, ty); return;
  }
  if (clicked && clicked.side === "hero" && !clicked.acted) {
    if (sel && sel !== clicked && S.undo && !sel.acted) { /* keep moved hero selectable */ }
    select(clicked); return;
  }
  if (clicked && clicked.side === "hero" && clicked.acted) {
    log(clicked.name + " has already acted this round."); return;
  }
  if (sel && clicked === sel) { /* stay selected */ return; }
  deselect();
}
function pressButton(id) {
  audio();
  if (id === "help") { S.help = !S.help; return; }
  if (id === "closehelp") { S.help = false; return; }
  if (id === "sound") { S.sound = !S.sound; if (S.sound) sfx("select"); return; }
  if (id === "start") { startChapter(0, false); return; }
  if (id.startsWith("chapter")) { startChapter(Number(id.slice(7)), false); return; }
  if (id === "next") { startChapter(S.chapter + 1, true); return; }
  if (id === "again") { S.score = 0; startChapter(0, false); return; }
  if (id === "retry") { startChapter(S.chapter, false); return; }
  if (id === "menu") { S.screen = "title"; S.banner = null; return; }
  if (id === "endturn") { endTurn(); return; }
  if (id === "wait" && S.selected) { log(S.selected.name + " waits."); finishUnit(S.selected); return; }
  if (id === "ability" && S.selected) {
    S.mode = S.mode === "ability" ? "idle" : "ability"; sfx("select"); return;
  }
}
cv.addEventListener("pointermove", (ev) => {
  const p = canvasPos(ev); S.mouse = p;
  const t = tileFromPos(p);
  if (t) { S.hover = t; S.cursor = t; }
  // forecast on hovered target
  S.forecast = null;
  if (S.selected && t && S.phase === "player" && S.mode !== "ability") {
    const u = unitAt(t.x, t.y);
    if (u && u.side === "foe" && S.targets.includes(u))
      S.forecast = { ...forecast(S.selected, u, 0), target: u };
  }
});
cv.addEventListener("pointerdown", async (ev) => {
  audio(); cv.focus();
  const p = canvasPos(ev); S.mouse = p;
  for (const b of buttons) {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { pressButton(b.id); return; }
  }
  const t = tileFromPos(p);
  if (t) await boardClick(t.x, t.y);
});
cv.addEventListener("keydown", async (ev) => {
  const k = ev.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " ", "tab"].includes(k)) ev.preventDefault();
  audio();
  if (k === "h") { S.help = !S.help; return; }
  if (k === "m") { S.sound = !S.sound; return; }
  if (S.screen === "title" && (k === "enter" || k === " ")) { startChapter(0, false); return; }
  if (S.screen !== "battle" || S.help) return;
  const move = { arrowup: [0,-1], w: [0,-1], arrowdown: [0,1], s: [0,1],
    arrowleft: [-1,0], a: [-1,0], arrowright: [1,0], d: [1,0] }[k];
  if (move) {
    S.cursor = { x: clamp(S.cursor.x + move[0], 0, COLS - 1), y: clamp(S.cursor.y + move[1], 0, ROWS - 1) };
    S.hover = S.cursor; sfx("select"); return;
  }
  if (k === "enter" || k === " ") { await boardClick(S.cursor.x, S.cursor.y); return; }
  if (k === "tab") {
    const ready = heroes().filter((h) => !h.acted);
    if (ready.length) {
      const i = S.selected ? ready.indexOf(S.selected) : -1;
      const next = ready[(i + 1) % ready.length];
      select(next); S.cursor = { x: next.x, y: next.y }; S.hover = S.cursor;
    }
    return;
  }
  if (k === "e") { endTurn(); return; }
  if (k === "r") { startChapter(S.chapter, false); return; }
  if (k === "1" && S.selected && S.selected.ability && S.selected.cd === 0) {
    S.mode = S.mode === "ability" ? "idle" : "ability"; return;
  }
  if (k === "escape") {
    const sel = S.selected;
    if (sel && S.mode === "ability") { S.mode = "idle"; return; }
    if (sel && S.undo && !sel.acted) {
      sel.x = S.undo.x; sel.y = S.undo.y; sel.px = sel.x; sel.py = sel.y;
      sel.moved = false; S.undo = null; S.mode = "idle";
      S.moveTiles = reachable(sel); S.targets = targetsFrom(sel, sel.x, sel.y);
      log(sel.name + " steps back. Move undone.");
      return;
    }
    deselect();
  }
});

/* ---------------- main loop ---------------- */
let last = performance.now();
function frame(now) {
  const dt = Math.min(50, now - last); last = now;
  S.time += dt;
  if (S.banner) { S.banner.t += dt; if (S.banner.t > S.banner.dur) S.banner = null; }
  if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 0.03);
  for (const u of S.units) {
    if (u.flash > 0) u.flash = Math.max(0, u.flash - dt / 260);
    if (u.lunge > 0) u.lunge = Math.max(0, u.lunge - dt / 300);
  }
  S.particles = S.particles.filter((p) => (p.t += dt / 1000) < p.life);
  for (const p of S.particles) { p.x += p.vx * dt / 1000; p.y += p.vy * dt / 1000; p.vy += 260 * dt / 1000; }
  S.floaters = S.floaters.filter((f) => (f.t += dt / 1000) < 1.3);
  S.projectiles = S.projectiles.filter((p) => (p.t += dt / 320) < 1);
  draw();
  requestAnimationFrame(frame);
}

/* ---------------- screenshot / playtest hooks ---------------- */
function setupShot(name) {
  S.shot = name;
  if (name === "title") { S.screen = "title"; return; }
  if (name === "battle") {
    startChapter(0, false); S.banner = null;
    // mid-battle: heroes advanced, some damage, archer selected with range shown
    const pos = { Bram: [5, 4], Wren: [4, 3], Odile: [3, 6], "Sister Fen": [4, 5], Pell: [6, 2] };
    for (const u of heroes()) { const p = pos[u.name]; u.x = p[0]; u.y = p[1]; u.px = p[0]; u.py = p[1]; }
    const foePos = [[8,3],[9,5],[8,6],[10,1],[7,4],[11,4]];
    foes().forEach((f, i) => { f.x = foePos[i][0]; f.y = foePos[i][1]; f.px = f.x; f.py = f.y; });
    heroes()[0].hp = 22; heroes()[4].hp = 16; foes()[0].hp = 11; foes()[4].hp = 9;
    S.round = 3; S.score = 200; S.kills = 2;
    log("Bram hits Ash Husk for 7.", "good");
    log("Cinder Spear counterattacks for 3.", "bad");
    const wren = heroes().find((h) => h.name === "Wren");
    select(wren);
    S.hover = { x: 7, y: 4 };
    const target = unitAt(7, 4);
    if (target) S.forecast = { ...forecast(wren, target, 0), target };
    return;
  }
  if (name === "ember") {
    startChapter(2, false); S.banner = null;
    const pos = { Bram: [5, 5], Wren: [3, 5], Odile: [6, 6], "Sister Fen": [7, 6], Pell: [8, 5] };
    for (const u of heroes()) { const p = pos[u.name]; u.x = p[0]; u.y = p[1]; u.px = p[0]; u.py = p[1]; u.level = 3; }
    heroes()[0].hp = 19; heroes()[2].hp = 14;
    foes().forEach((f) => { f.hp = Math.ceil(f.hp * 0.72); });
    S.round = 4; S.score = 850;
    log("The Snuffed King laughs like a closing door.", "bad");
    const odile = heroes().find((h) => h.name === "Odile");
    select(odile); S.mode = "ability"; S.hover = { x: 6, y: 4 };
    return;
  }
  if (name === "victory") {
    startChapter(0, false);
    for (const f of foes()) f.dead = true;
    S.round = 5; S.kills = 6; S.score = 600;
    checkEnd();
    return;
  }
}
const params = new URLSearchParams(location.search);
if (params.get("seed")) seed = Number(params.get("seed")) || 7;
if (params.get("shot")) setupShot(params.get("shot"));
window.__vale = { S, startChapter, select, endTurn, boardClick, heroes, foes, CHAPTERS };
requestAnimationFrame(frame);
