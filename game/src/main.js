// main.js — Lantern Tide's heartbeat: state, input, the cast, the bite you
// must read, the tension fight, and the day that turns from dawn to night
// market. Rendering lives in render.js / angler.js / fish.js / ui.js.

import { SPOTS, BAITS, UPGRADES, SPECIES, speciesById, rollSpecies, rollWeightKg, valueOf } from './species.js';
import { drawFish, drawFishShadow } from './fish.js';
import {
  W, H, WATER_Y, paletteAt, drawSky, drawFarShore, drawWater, drawSurface,
  drawRipple, drawPier, drawSpotDressing, drawMotes, drawBubbles, drawParticles, drawVignette,
} from './render.js';
import { ANGLER_X, DECK_Y, rodTip, drawAngler, drawLine, drawBobber } from './angler.js';
import {
  drawHUD, drawHint, drawPowerMeter, drawTensionMeter, drawTitle,
  drawCatchCard, drawShop, drawLog, drawDayEnd, hudButtons, shopButtons,
} from './ui.js';
import { initAudio, sfx, setLineTension, tickMusic } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
let seed = Number(params.get('seed') || 20261213);
function rand() {
  seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rr = (lo, hi) => lo + rand() * (hi - lo);

export const state = {
  phase: 'title', returnPhase: 'aim', frozen: false,
  time: 0, day: 1, timeOfDay: 0.06,
  coins: 40, spotIndex: 1, baitIndex: 0, ownedBaits: ['worm'],
  upgrades: { rod: 0, line: 0, lantern: 0, creel: 0 },
  creel: [], log: {}, dayCaught: 0, dayEarned: 0, dayBest: null, totalCaught: 0,
  quest: null, toast: null, lastCatch: null,
  aimAngle: -0.62, power: 0, powerDir: 1, castSwing: -1,
  bobber: null, castDist: 0, waitTimer: 0, nibbleTimer: 0, nibbleDip: 0,
  biteTimer: 0, biteSpecies: null, approacher: null,
  fight: null, ambient: [], particles: [], ripples: [], bubbles: [],
  mouse: { x: 900, y: 300, down: false }, keys: {}, muted: false,
  reelSpin: 0, shake: 0,
};
Object.defineProperty(state, 'creelCap', { get() { return 6 + state.upgrades.creel * 4; } });
Object.defineProperty(state, 'spot', { get() { return SPOTS[state.spotIndex]; } });
Object.defineProperty(state, 'bait', { get() { return BAITS[state.baitIndex]; } });

const QUESTS = [
  { text: 'Catch 3 fish', target: 3, reward: 40, kind: 'catch' },
  { text: 'Earn 150c at market', target: 150, reward: 50, kind: 'earn' },
  { text: 'Catch a ★★★+ fish', target: 1, reward: 70, kind: 'rare' },
  { text: 'Catch 2 fish after dusk', target: 2, reward: 60, kind: 'night' },
  { text: 'Catch 5 fish', target: 5, reward: 80, kind: 'catch' },
];
let questIndex = 0;
function nextQuest() {
  const q = QUESTS[questIndex % QUESTS.length];
  questIndex++;
  state.quest = { ...q, progress: 0, done: false };
}
nextQuest();

function toast(text, seconds = 2.6) {
  state.toast = { text, until: state.time + seconds };
  statusEl.textContent = text;
}

function spawnAmbient() {
  state.ambient = [];
  const pool = SPECIES.filter((s) => s.shape !== 'junk');
  for (let i = 0; i < 13; i++) {
    const sp = pool[Math.floor(rand() * pool.length)];
    state.ambient.push({
      sp, x: rr(420, 1240), y: rr(WATER_Y + 70, H - 90),
      dir: rand() < 0.5 ? 1 : -1, speed: rr(9, 30),
      len: rr(40, 84) * (0.7 + sp.rarity * 0.13), phase: rr(0, 9),
    });
  }
}
spawnAmbient();

function burst(x, y, n, color, speed = 130, shape = 'drop', gravity = 340) {
  for (let i = 0; i < n; i++) {
    const a = rr(-Math.PI * 0.85, -Math.PI * 0.15);
    const v = rr(speed * 0.35, speed);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      r: rr(1.6, 3.6), color, shape, gravity,
      life: rr(0.4, 0.9), maxLife: 0.9, rot: rr(0, 3),
    });
  }
}
function ripple(x, y, big = false) {
  state.ripples.push({ x, y, r: big ? 12 : 6, max: big ? 86 : 44, alpha: big ? 0.85 : 0.55 });
}

// ---------- flow ----------

function startDay() {
  state.dayCaught = 0;
  state.dayEarned = 0;
  state.dayBest = null;
  state.timeOfDay = 0.04;
  state.phase = 'aim';
  state.bobber = null;
  state.fight = null;
  toast(`Day ${state.day} — the market wants fish by dark.`, 3.2);
}

function beginCharge() {
  if (state.phase !== 'aim') return;
  state.phase = 'charging';
  state.power = 0;
  state.powerDir = 1;
}

function releaseCast() {
  if (state.phase !== 'charging') return;
  state.phase = 'casting';
  state.castSwing = 0;
  sfx.castWhoosh();
}

function launchBobber(tip) {
  const targetX = 468 + state.power * 692;
  state.castDist = Math.min(1, Math.max(0.04, (targetX - 468) / 692));
  state.bobber = {
    x: tip.x, y: tip.y, sx: tip.x, sy: tip.y, tx: targetX, ty: WATER_Y + 6,
    t: 0, dur: 0.72 + state.power * 0.4, flying: true,
  };
}

function bobberLands() {
  const b = state.bobber;
  b.flying = false;
  b.y = WATER_Y + 6;
  state.phase = 'waiting';
  sfx.plop();
  burst(b.x, WATER_Y + 4, 16, '#dff4ff', 120);
  ripple(b.x, WATER_Y + 10, true);
  scheduleBite();
  // The fish that will bite is decided now, and swims in as a shadow.
  state.biteSpecies = rollSpecies(state.spot.id, state.timeOfDay, state.castDist,
    state.bait, state.upgrades.lantern, rand);
  state.approacher = {
    sp: state.biteSpecies,
    x: b.x + rr(190, 330) * (rand() < 0.7 ? 1 : -1),
    y: WATER_Y + 96 + state.spot.depth * 120 + rr(-24, 40),
    len: 74 + state.biteSpecies.rarity * 26,
    phase: rr(0, 9),
  };
}

function scheduleBite() {
  const attract = state.bait.attract * (1 + state.upgrades.lantern * 0.08);
  state.waitTimer = rr(2.6, 6.4) / attract;
  state.nibbleTimer = rr(0.9, 1.8);
  state.nibbleDip = 0;
}

function startBite() {
  state.phase = 'bite';
  state.biteTimer = 1.1; // the hook window: generous, but not forever
  sfx.bite();
  const b = state.bobber;
  burst(b.x, WATER_Y + 2, 22, '#eaf8ff', 150);
  ripple(b.x, WATER_Y + 10, true);
  ripple(b.x, WATER_Y + 10, true);
}

function hookFish() {
  const sp = state.biteSpecies;
  const kg = rollWeightKg(sp, rand);
  state.phase = 'fighting';
  sfx.hook();
  state.fight = {
    species: sp, kg, seed: Math.floor(rr(1, 9999)),
    distance: Math.max(0.3, state.castDist),
    tension: 38, stamina: sp.stamina, maxStamina: sp.stamina,
    mode: 'calm', modeTimer: rr(1.6, 3.2), surgeWarn: 0, surging: false,
    snapGrace: 0, slackTimer: 0, fishY: WATER_Y + 110 + state.spot.depth * 130,
    fishPhase: rr(0, 9), jump: 0,
  };
  burst(state.bobber.x, WATER_Y + 2, 26, '#eaf8ff', 170);
  toast(`${sp.name} on! Read the tension.`, 2);
}

function loseFish(reason) {
  const sp = state.fight?.species || state.biteSpecies;
  if (reason === 'snap') { sfx.snap(); toast('The line snapped! Ease off on the run.', 3); }
  else if (reason === 'slack') { sfx.escape(); toast('Too much slack — it shook the hook.', 3); }
  else { sfx.escape(); toast('It slipped away…', 2.4); }
  if (state.bobber) burst(state.bobber.x, WATER_Y + 2, 18, '#dff4ff', 130);
  state.fight = null;
  state.bobber = null;
  state.approacher = null;
  state.phase = 'aim';
  setLineTension(0, false);
  void sp;
}

function landFish() {
  const f = state.fight;
  const sp = f.species;
  const value = valueOf(sp, f.kg);
  const entry = state.log[sp.id];
  const isNewSpecies = !entry;
  const isRecord = !!entry && f.kg > entry.bestKg;
  state.log[sp.id] = {
    count: (entry?.count || 0) + 1,
    bestKg: Math.max(entry?.bestKg || 0, f.kg),
  };
  const caught = { species: sp, kg: f.kg, value, seed: f.seed, isNewSpecies, isRecord };
  state.lastCatch = caught;
  state.dayCaught++;
  state.totalCaught++;
  if (!state.dayBest || value > state.dayBest.value) state.dayBest = caught;
  if (state.creel.length >= state.creelCap) {
    const auto = Math.round(value * 0.8);
    state.coins += auto;
    state.dayEarned += auto;
    toast(`Creel full — sold on the spot for ${auto}c.`, 3);
    questProgress('earn', auto);
  } else {
    state.creel.push(caught);
  }
  questProgress('catch', 1);
  if (sp.rarity >= 3) questProgress('rare', 1);
  if (state.timeOfDay > 0.62) questProgress('night', 1);
  state.fight = null;
  state.bobber = null;
  state.approacher = null;
  state.phase = 'landed';
  setLineTension(0, false);
  sfx.land();
  if (sp.rarity >= 4) sfx.rare();
  burst(ANGLER_X + 130, DECK_Y - 60, 30, sp.rarity >= 4 ? '#ffd97a' : '#bfeaff', 190, 'spark', 160);
}

function questProgress(kind, amount) {
  const q = state.quest;
  if (!q || q.done || q.kind !== kind) return;
  q.progress += amount;
  if (q.progress >= q.target) {
    q.done = true;
    state.coins += q.reward;
    state.dayEarned += q.reward;
    sfx.quest();
    toast(`Market order done! +${q.reward}c`, 3.4);
    setTimeout(() => { if (state.quest === q) nextQuest(); }, 3600);
  }
}

function sellAll() {
  const total = state.creel.reduce((s, f) => s + f.value, 0);
  if (!total) return;
  state.creel = [];
  state.coins += total;
  state.dayEarned += total;
  sfx.coin();
  toast(`Sold for ${total} coins. The market approves.`, 3);
  questProgress('earn', total);
}

function buy(id) {
  if (id.startsWith('buy-bait-')) {
    const bait = BAITS.find((b) => b.id === id.slice(9));
    if (!bait || state.ownedBaits.includes(bait.id)) return;
    if (state.coins < bait.price) { sfx.denied(); return; }
    state.coins -= bait.price;
    state.ownedBaits.push(bait.id);
    state.baitIndex = BAITS.indexOf(bait);
    sfx.buy();
    toast(`${bait.name} ready — press Q to switch bait.`, 3);
    return;
  }
  const up = UPGRADES.find((u) => id === 'buy-' + u.id);
  if (!up) return;
  const level = state.upgrades[up.id];
  if (level >= up.max || state.coins < up.prices[level]) { sfx.denied(); return; }
  state.coins -= up.prices[level];
  state.upgrades[up.id]++;
  sfx.buy();
  toast(`${up.name} level ${state.upgrades[up.id]}!`, 2.6);
}

function openPanel(phase) {
  if (['fighting', 'bite', 'casting', 'charging', 'title', 'dayend'].includes(state.phase)) return;
  state.returnPhase = state.phase === 'shop' || state.phase === 'log' ? state.returnPhase : state.phase;
  state.phase = phase;
  sfx.page();
}
function closePanel() {
  state.phase = state.returnPhase || 'aim';
  sfx.page();
}

// ---------- update ----------

function update(dt) {
  state.time += dt;
  tickMusic(dt, state.timeOfDay, state.muted);
  updateParticles(dt);
  updateAmbient(dt);
  if (state.frozen) return;

  const clockRuns = ['aim', 'charging', 'casting', 'waiting', 'bite', 'fighting'].includes(state.phase);
  if (clockRuns) {
    state.timeOfDay += dt / 360; // a six-minute fishing day
    if (state.timeOfDay >= 1 && state.phase !== 'fighting') {
      state.timeOfDay = 1;
      state.phase = 'dayend';
      state.bobber = null;
      return;
    }
    state.timeOfDay = Math.min(1, state.timeOfDay);
  }

  // Aim follows the mouse.
  const shoulder = { x: ANGLER_X + 14, y: DECK_Y - 96 };
  const want = Math.atan2(state.mouse.y - shoulder.y, Math.max(60, state.mouse.x - shoulder.x));
  state.aimAngle += (Math.max(-1.18, Math.min(-0.12, want)) - state.aimAngle) * Math.min(1, dt * 9);

  if (state.phase === 'charging') {
    state.power += state.powerDir * dt * 0.85;
    if (state.power >= 1) { state.power = 1; state.powerDir = -1; }
    if (state.power <= 0) { state.power = 0; state.powerDir = 1; }
  }
  if (state.phase === 'casting') {
    state.castSwing += dt / 0.38;
    if (state.castSwing >= 0.72 && !state.bobber) {
      const { tip } = rodTip(pose());
      launchBobber(tip);
    }
    if (state.castSwing >= 1) state.castSwing = -1;
  }
  if (state.bobber?.flying) {
    const b = state.bobber;
    b.t += dt / b.dur;
    const t = Math.min(1, b.t);
    b.x = b.sx + (b.tx - b.sx) * t;
    b.y = b.sy + (b.ty - b.sy) * t - Math.sin(t * Math.PI) * (120 + state.power * 130);
    if (t >= 1) bobberLands();
  }
  if (state.phase === 'waiting') updateWaiting(dt);
  if (state.phase === 'bite') {
    state.biteTimer -= dt;
    if (state.bobber && rand() < dt * 9) ripple(state.bobber.x, WATER_Y + 10, true);
    if (state.biteTimer <= 0) loseFish('missed');
  }
  if (state.phase === 'fighting') updateFight(dt);
  state.shake = Math.max(0, state.shake - dt * 2.4);
}

function updateWaiting(dt) {
  const b = state.bobber;
  if (!b) return;
  state.waitTimer -= dt;
  state.nibbleTimer -= dt;
  state.nibbleDip = Math.max(0, state.nibbleDip - dt * 3.2);
  if (state.nibbleTimer <= 0 && state.waitTimer > 0.5) {
    // A nibble: small dip, small ring. It lies. Do not click.
    state.nibbleTimer = rr(1.1, 2.6);
    state.nibbleDip = rr(0.35, 0.7);
    sfx.nibble();
    ripple(b.x, WATER_Y + 10, false);
  }
  if (state.approacher) {
    const a = state.approacher;
    const targetX = b.x + Math.sin(state.time * 0.9) * 26;
    a.x += (targetX - a.x) * Math.min(1, dt * 0.55);
    a.y += ((WATER_Y + 92 + state.spot.depth * 90) - a.y) * Math.min(1, dt * 0.4);
    a.phase += dt * 6;
    if (rand() < dt * 2.2) {
      state.bubbles.push({ x: a.x + rr(-30, 30), y: a.y - 14, r: rr(1.6, 4), alpha: 0.55, vy: rr(16, 30) });
    }
  }
  if (state.waitTimer <= 0) startBite();
}

function updateFight(dt) {
  const f = state.fight;
  const reeling = state.mouse.down || state.keys[' '];
  f.fishPhase += dt * (4 + f.species.fight * 3.4);
  f.modeTimer -= dt;
  if (f.mode === 'calm' && f.modeTimer <= 0) {
    f.mode = 'warn'; f.modeTimer = 1.0; f.surgeWarn = 1.0;
  } else if (f.mode === 'warn' && f.modeTimer <= 0) {
    f.mode = 'surge'; f.modeTimer = rr(1.1, 1.9); f.surgeWarn = 0; f.surging = true;
    sfx.surge();
    state.shake = Math.min(1, state.shake + 0.5);
  } else if (f.mode === 'surge' && f.modeTimer <= 0) {
    f.mode = 'tired'; f.modeTimer = rr(1.3, 2.0); f.surging = false;
  } else if (f.mode === 'tired' && f.modeTimer <= 0) {
    f.mode = 'calm';
    f.modeTimer = rr(1.8, 3.4) / (0.7 + f.species.fight * 0.45);
  }
  if (f.surgeWarn > 0) f.surgeWarn = Math.max(0, f.surgeWarn - dt);

  const rodBonus = 1 + state.upgrades.rod * 0.22;
  if (reeling) {
    state.reelSpin += dt * 17;
    if (rand() < dt * 13) sfx.reelClick();
    const inSafe = f.tension >= 25 && f.tension <= 75;
    const tiredBonus = f.mode === 'tired' ? 1.85 : 1;
    const rate = (0.030 + state.upgrades.rod * 0.006) * tiredBonus * (inSafe ? 1.3 : 0.82)
      / (0.62 + f.species.fight * 0.5);
    f.distance -= rate * dt * 3.1;
    const rise = (6.5 + f.species.fight * 4.2) * (f.surging ? 3.1 : 1) * (f.mode === 'tired' ? 0.45 : 1);
    f.tension += rise * dt / rodBonus;
    f.stamina -= dt * (inSafe ? 0.16 : 0.08);
  } else {
    f.tension -= 17 * dt;
    if (f.surging) f.distance += 0.016 * dt * (0.7 + f.species.fight * 0.5);
    if (f.tension < 25) {
      f.distance += 0.006 * dt; // slack lets it recover and drift
      f.stamina = Math.min(f.maxStamina, f.stamina + dt * 0.05);
    }
  }
  f.tension = Math.max(0, Math.min(112, f.tension));
  const snapLine = 100 + state.upgrades.line * 4;
  if (f.tension > snapLine) {
    f.snapGrace += dt;
    state.shake = 1;
    if (f.snapGrace > 0.38) { loseFish('snap'); return; }
  } else f.snapGrace = Math.max(0, f.snapGrace - dt * 2);
  if (f.tension < 7 && f.mode !== 'tired') {
    f.slackTimer += dt;
    if (f.slackTimer > 2.6) { loseFish('slack'); return; }
  } else f.slackTimer = 0;
  setLineTension(f.tension, reeling);
  // The fish itself: depth, jumps near the pier, spray on surges.
  const fishX = fishScreenX(f);
  f.fishY += ((WATER_Y + 92 + state.spot.depth * 120 - f.distance * 26) - f.fishY) * Math.min(1, dt * 1.6);
  if (f.surging && rand() < dt * 16) burst(fishX, WATER_Y + 6, 3, '#dff4ff', 120);
  if (f.distance < 0.34 && rand() < dt * 1.5) f.jump = 1;
  f.jump = Math.max(0, f.jump - dt * 1.7);
  if (f.distance <= 0.045) landFish();
}

function fishScreenX(f) {
  return 452 + f.distance * 708;
}

function updateAmbient(dt) {
  for (const a of state.ambient) {
    a.x += a.dir * a.speed * dt;
    a.phase += dt * 5.2;
    a.y += Math.sin(state.time * 0.8 + a.phase) * 3.2 * dt;
    if (a.x > 1330) { a.x = 400; }
    if (a.x < 380) { a.x = 1300; }
    if (rand() < dt * 0.25) {
      state.bubbles.push({ x: a.x + a.dir * a.len * 0.4, y: a.y - 8, r: rr(1.4, 3.4), alpha: 0.4, vy: rr(14, 26) });
    }
  }
}

function updateParticles(dt) {
  for (const p of state.particles) {
    p.life -= dt;
    p.vy += (p.gravity || 0) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.rot !== undefined) p.rot += dt * 4;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const r of state.ripples) {
    r.r += dt * 64;
    r.alpha *= Math.pow(0.24, dt);
  }
  state.ripples = state.ripples.filter((r) => r.r < r.max && r.alpha > 0.02);
  for (const b of state.bubbles) {
    b.y -= b.vy * dt;
    b.x += Math.sin(state.time * 3 + b.y * 0.05) * 9 * dt;
    b.alpha -= dt * 0.16;
  }
  state.bubbles = state.bubbles.filter((b) => b.y > WATER_Y + 8 && b.alpha > 0.03);
}

// ---------- drawing ----------

function pose() {
  let bend = 0.06;
  if (state.phase === 'charging') bend = 0.1 + state.power * 0.22;
  if (state.phase === 'bite') bend = 0.42;
  if (state.phase === 'fighting' && state.fight) bend = 0.18 + (state.fight.tension / 100) * 0.82;
  if (state.phase === 'waiting') bend = 0.12 + state.nibbleDip * 0.16;
  return {
    aimAngle: state.aimAngle, bend,
    castSwing: state.phase === 'casting' ? state.castSwing : -1,
    reelShake: state.phase === 'fighting' ? state.time : 0,
    reelSpin: state.reelSpin,
  };
}

function draw() {
  const pal = paletteAt(state.timeOfDay);
  ctx.save();
  if (state.shake > 0.02) {
    ctx.translate(rr(-1, 1) * state.shake * 4, rr(-1, 1) * state.shake * 3);
  }
  drawSky(ctx, pal, state.timeOfDay, state.time);
  drawFarShore(ctx, pal, state.spot.id, state.time);
  drawWater(ctx, pal, state.spot, state.time);
  drawAmbientFish(pal);
  drawSpotDressing(ctx, pal, state.spot.id, state.time);
  drawPier(ctx, pal, state.spot.id, state.time, state.upgrades.lantern);
  drawSurface(ctx, pal, state.time);
  for (const r of state.ripples) drawRipple(ctx, r.x, r.y, r.r, r.alpha);
  drawBubbles(ctx, state.bubbles);
  drawCastZones(pal);
  const { tip } = drawAngler(ctx, pose(), pal, state.time);
  drawLineAndBobber(tip, pal);
  drawParticles(ctx, state.particles);
  drawMotes(ctx, pal, state.time);
  drawVignette(ctx, pal);
  ctx.restore();

  if (state.phase !== 'title') drawHUD(ctx, state, pal);
  if (state.phase === 'charging') drawPowerMeter(ctx, state.power);
  if (state.phase === 'fighting' && state.fight) drawTensionMeter(ctx, state.fight, state.time);
  drawHint(ctx, hintText());
  if (state.phase === 'title') drawTitle(ctx, state, state.time);
  if (state.phase === 'landed') drawCatchCard(ctx, state, state.time);
  if (state.phase === 'shop') drawShop(ctx, state, state.time);
  if (state.phase === 'log') drawLog(ctx, state, state.time);
  if (state.phase === 'dayend') drawDayEnd(ctx, state);
}

function drawAmbientFish(pal) {
  for (const a of state.ambient) {
    const depthFade = 0.13 + (1 - (a.y - WATER_Y) / (H - WATER_Y)) * 0.24;
    if (pal.dark > 0.45 && a.sp.id === 'lantern-eel') {
      drawFish(ctx, a.sp, a.x, a.y, a.len, a.dir, a.phase, 0.8, 5);
    } else {
      drawFishShadow(ctx, a.sp, a.x, a.y, a.len, a.dir, a.phase, depthFade);
    }
  }
  // The approaching fish is a shadow with intent.
  if (state.approacher && (state.phase === 'waiting' || state.phase === 'bite')) {
    const a = state.approacher;
    const dir = state.bobber && a.x > state.bobber.x ? -1 : 1;
    drawFishShadow(ctx, a.sp, a.x, a.y, a.len, dir, a.phase, 0.62);
    if (state.phase === 'bite') drawBiteReflection(a);
  }
  // The fighting fish, in full colour, on the end of the line.
  if (state.phase === 'fighting' && state.fight) {
    const f = state.fight;
    const x = fishScreenX(f);
    const jumpY = Math.sin(Math.min(1, f.jump) * Math.PI) * 86;
    const y = f.fishY - jumpY;
    const dir = f.surging ? 1 : -1;
    if (f.mode === 'warn') {
      // Telegraph: the fish flashes and an arrow shows the coming run.
      const flash = Math.sin(state.time * 16) > 0;
      if (flash) {
        ctx.save();
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = '#ffd94d';
        ctx.beginPath(); ctx.ellipse(x, y, 96, 52, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#ffd94d';
      ctx.font = '700 34px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('➤➤', x + 108, y - 54);
      ctx.textAlign = 'left';
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(f.jump > 0 ? -0.5 * Math.sin(Math.min(1, f.jump) * Math.PI) : Math.sin(f.fishPhase * 0.6) * 0.07);
    ctx.translate(-x, -y);
    drawFish(ctx, f.species, x, y, 128 + f.species.rarity * 30 + f.kg * 9, dir, f.fishPhase, 1, f.seed);
    ctx.restore();
    if (f.jump > 0.15 && rand() < 0.5) burst(x, WATER_Y + 4, 2, '#dff4ff', 110);
  }
}

// Lantern Reflection: on a real bite the fish's glowing silhouette shows
// under the bobber — nibbles never do this. That is the tell you learn.
function drawBiteReflection(a) {
  const b = state.bobber;
  if (!b) return;
  const pulse = 0.75 + Math.sin(state.time * 18) * 0.25;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(b.x, WATER_Y + 54, 4, b.x, WATER_Y + 54, 150);
  glow.addColorStop(0, `rgba(255,220,130,${0.5 * pulse})`);
  glow.addColorStop(1, 'rgba(255,220,130,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.ellipse(b.x, WATER_Y + 54, 160, 74, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  const flat = {
    ...a.sp, pattern: 'none',
    colors: { back: '#ffe9a8', belly: '#ffe9a8', fin: '#ffd97a', mark: '#ffe9a8' },
  };
  drawFish(ctx, flat, b.x, WATER_Y + 58, a.len * 1.25, a.x > b.x ? -1 : 1, a.phase, 0.92, 9);
  // HOOK! with the shrinking window ring.
  const t = Math.max(0, state.biteTimer / 1.1);
  ctx.strokeStyle = '#ffd94d';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(b.x, WATER_Y - 64, 30, -Math.PI / 2, -Math.PI / 2 + t * Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fff6e0';
  ctx.font = '700 30px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(232,161,61,0.9)';
  ctx.shadowBlur = 16;
  ctx.fillText('HOOK!', b.x, WATER_Y - 112);
  ctx.shadowBlur = 0;
  ctx.textAlign = 'left';
}

function drawCastZones(pal) {
  if (state.phase !== 'aim' && state.phase !== 'charging') return;
  // Distance rings on the water: near / mid / far, where the rare fish live.
  const zones = [
    { x: 468 + 0.33 * 692, label: 'near' },
    { x: 468 + 0.66 * 692, label: 'mid' },
    { x: 468 + 0.97 * 692, label: 'far · rare' },
  ];
  ctx.font = '600 14px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  for (const z of zones) {
    ctx.strokeStyle = `rgba(235,250,255,${0.34 - pal.dark * 0.1})`;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.ellipse(z.x, WATER_Y + 14, 86, 15, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(234,242,250,0.8)';
    ctx.fillText(z.label, z.x, WATER_Y + 44);
  }
  ctx.textAlign = 'left';
  if (state.phase === 'charging') {
    const tx = 468 + state.power * 692;
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(tx, WATER_Y + 14, 30, 8, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.moveTo(tx, WATER_Y - 26); ctx.lineTo(tx - 8, WATER_Y - 40); ctx.lineTo(tx + 8, WATER_Y - 40);
    ctx.closePath(); ctx.fill();
  }
}

function drawLineAndBobber(tip, pal) {
  const b = state.bobber;
  if (state.phase === 'fighting' && state.fight) {
    const f = state.fight;
    const jumpY = Math.sin(Math.min(1, f.jump) * Math.PI) * 86;
    const fishLen = 128 + f.species.rarity * 30 + f.kg * 9;
    const noseX = fishScreenX(f) + (f.surging ? fishLen * 0.48 : -fishLen * 0.48);
    const target = { x: noseX, y: f.fishY - jumpY - 4 };
    drawLine(ctx, tip, target, 0.35 + (f.tension / 100) * 0.65, state.time);
    return;
  }
  if (!b) {
    // Idle: the lure dangles from the tip, glinting.
    const dangle = { x: tip.x + Math.sin(state.time * 1.8) * 5, y: tip.y + 52 };
    drawLine(ctx, tip, dangle, 0.05, state.time);
    drawBobber(ctx, dangle.x, dangle.y + 8, 0, state.bait.id === 'glow', state.time);
    return;
  }
  const dip = state.phase === 'bite' ? 1 : state.nibbleDip;
  const bobY = b.flying ? b.y : WATER_Y + 6;
  drawLine(ctx, tip, { x: b.x, y: bobY - 8 }, b.flying ? 0.25 : 0.12, state.time);
  drawBobber(ctx, b.x, bobY, dip, state.bait.id === 'glow' || pal.dark > 0.6, state.time);
}

function hintText() {
  switch (state.phase) {
    case 'aim': return `${state.spot.blurb}  Hold mouse / SPACE to cast.`;
    case 'charging': return 'Release in the green band for the far water…';
    case 'waiting': return 'Nibbles lie — small dips are fakes. Wait for the plunge and the glow. (X reels in)';
    case 'bite': return 'NOW! Click or SPACE!';
    case 'fighting': return '';
    case 'landed': return '';
    default: return '';
  }
}

// ---------- input ----------

function toLogical(event) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / W, rect.height / H);
  const ox = (rect.width - W * scale) / 2;
  const oy = (rect.height - H * scale) / 2;
  return {
    x: (event.clientX - rect.left - ox) / scale,
    y: (event.clientY - rect.top - oy) / scale,
  };
}

function hit(rect, p) {
  return p.x >= rect.x && p.x <= rect.x + rect.w && p.y >= rect.y && p.y <= rect.y + rect.h;
}

function pressAction(p) {
  initAudio();
  if (state.frozen) return;
  if (state.phase === 'title') { startDay(); return; }
  if (state.phase === 'dayend') { state.day++; state.creel = state.creel; startDay(); return; }
  if (state.phase === 'landed') { state.phase = state.timeOfDay >= 1 ? 'dayend' : 'aim'; return; }
  if (state.phase === 'shop') {
    for (const btn of shopButtons(state)) {
      if (!hit(btn, p)) continue;
      if (btn.id === 'close-shop') closePanel();
      else if (btn.id === 'sell-all') sellAll();
      else buy(btn.id);
      return;
    }
    return;
  }
  if (state.phase === 'log') {
    if (hit({ x: 1128, y: 96, w: 44, h: 44 }, p)) closePanel();
    return;
  }
  // HUD buttons first, so a click on Shop never casts.
  const btns = hudButtons();
  for (let i = 0; i < btns.spots.length; i++) {
    if (hit(btns.spots[i], p)) { setSpot(i); return; }
  }
  if (hit(btns.bait, p)) { cycleBait(); return; }
  if (hit(btns.shop, p)) { openPanel('shop'); return; }
  if (hit(btns.log, p)) { openPanel('log'); return; }
  if (p.y < 66) return;

  if (state.phase === 'aim') beginCharge();
  else if (state.phase === 'bite') hookFish();
  else if (state.phase === 'waiting') {
    // Clicking at a nibble scares the fish off for a while.
    state.waitTimer += rr(2.2, 3.6);
    state.nibbleDip = 0;
    toast('Too soon! That was only a nibble…', 2.2);
    sfx.escape();
    if (state.approacher) state.approacher.x += 130;
  }
}

function releaseAction() {
  if (state.phase === 'charging') releaseCast();
}

function setSpot(i) {
  if (state.spotIndex === i) return;
  if (['fighting', 'bite', 'casting'].includes(state.phase)) return;
  state.spotIndex = i;
  state.bobber = null;
  state.approacher = null;
  if (state.phase === 'waiting') state.phase = 'aim';
  spawnAmbient();
  sfx.page();
  toast(`${state.spot.name} — ${state.spot.blurb}`, 2.8);
}

function cycleBait() {
  const owned = BAITS.filter((b) => state.ownedBaits.includes(b.id));
  const cur = owned.indexOf(state.bait);
  const next = owned[(cur + 1) % owned.length];
  state.baitIndex = BAITS.indexOf(next);
  sfx.page();
  toast(`Bait: ${next.name}`, 1.8);
}

canvas.addEventListener('pointermove', (e) => {
  const p = toLogical(e);
  state.mouse.x = p.x;
  state.mouse.y = p.y;
});
canvas.addEventListener('pointerdown', (e) => {
  const p = toLogical(e);
  state.mouse.x = p.x; state.mouse.y = p.y;
  state.mouse.down = true;
  if (e.button === 2 && state.phase === 'waiting') {
    state.bobber = null; state.approacher = null; state.phase = 'aim';
    toast('Reeled in.', 1.4);
    return;
  }
  pressAction(p);
});
window.addEventListener('pointerup', () => {
  state.mouse.down = false;
  releaseAction();
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (e.repeat) return;
  state.keys[key] = true;
  initAudio();
  if (state.frozen) return;
  if (key === ' ') {
    e.preventDefault();
    if (state.phase === 'title') startDay();
    else if (state.phase === 'dayend') { state.day++; startDay(); }
    else if (state.phase === 'landed') state.phase = state.timeOfDay >= 1 ? 'dayend' : 'aim';
    else if (state.phase === 'aim') beginCharge();
    else if (state.phase === 'bite') hookFish();
  }
  if (key === '1' || key === '2' || key === '3') setSpot(Number(key) - 1);
  if (key === 'q') cycleBait();
  if (key === 'b') state.phase === 'shop' ? closePanel() : openPanel('shop');
  if (key === 'l') state.phase === 'log' ? closePanel() : openPanel('log');
  if (key === 'escape' && (state.phase === 'shop' || state.phase === 'log')) closePanel();
  if (key === 'x' && state.phase === 'waiting') {
    state.bobber = null; state.approacher = null; state.phase = 'aim';
  }
  if (key === 'm') { state.muted = !state.muted; toast(state.muted ? 'Music off' : 'Music on', 1.4); }
});
window.addEventListener('keyup', (e) => {
  const key = e.key.toLowerCase();
  state.keys[key] = false;
  if (key === ' ') releaseAction();
});

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

// Screenshot staging (?shot=cover|bite|catch|shop) freezes a composed scene.
const shot = params.get('shot');
if (shot) applyShot(state, shot, { speciesById, toast });

// Exposed for play-testing tools and curious anglers in the console.
window.__lanternTide = state;

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / W, rect.height / H) * Math.min(2, window.devicePixelRatio || 1);
  const ox = (canvas.width - W * scale) / 2;
  const oy = (canvas.height - H * scale) / 2;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0b1626';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, ox, oy);
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
