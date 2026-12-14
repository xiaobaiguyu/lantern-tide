// main.js — Lantern Tide's heartbeat: state, input, the cast, the bite you
// must read, the tension fight, and the day that turns from dawn to night
// market. Rendering lives in render.js / angler.js / fish.js / ui.js.

import { SPOTS, SCENES, BAITS, UPGRADES, SPECIES, speciesById, rollSpecies, rollWeightKg, valueOf } from './species.js';
import { drawFish, drawFishShadow } from './fish.js';
import {
  W, H, WATER_Y, paletteAt, drawSkyBase, drawSkyLife, drawShoreAndWater,
  drawFarShoreLife, drawWaterLife, drawSurface,
  drawRipple, drawPier, drawSpotDressing, drawMotes, drawBubbles, drawParticles,
  drawVignette, drawLanternReflections,
} from './render.js';
import { drawGlow, setLayerScale } from './perf.js';
import { ANGLER_X, DECK_Y, rodTip, drawAngler, drawLine, drawBobber } from './angler.js';
import {
  drawHUD, drawHint, drawPowerMeter, drawTensionMeter, drawTitle,
  drawCatchCard, drawShop, drawLog, drawDayEnd, hudButtons, shopButtons,
  drawBiteForecast, drawDepthRuler,
} from './ui.js';
import { initAudio, sfx, setLineTension, tickMusic } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
// The backdrop paints every pixel of the playfield and the letterbox
// margins are filled explicitly, so the canvas never needs alpha:
// an opaque canvas skips the compositor blend with the page.
const ctx = canvas.getContext('2d', { alpha: false });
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

// A second, purely cosmetic random stream. Splashes, shake and sparkles
// draw from here, never from the gameplay stream — so frame rate and
// particle counts can no longer change which fish bites next.
let fxSeed = 987654321;
function fxRand() {
  fxSeed |= 0; fxSeed = (fxSeed + 0x6D2B79F5) | 0;
  let t = Math.imul(fxSeed ^ (fxSeed >>> 15), 1 | fxSeed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const fxr = (lo, hi) => lo + fxRand() * (hi - lo);

export const state = {
  phase: 'title', returnPhase: 'aim', frozen: false,
  time: 0, day: 1, timeOfDay: 0.06,
  coins: 1200, spotIndex: 1, sceneIndex: 0, baitIndex: 0, ownedBaits: ['worm'],
  upgrades: { rod: 0, line: 0, lantern: 0, creel: 0 },
  creel: [], log: {}, dayCaught: 0, dayEarned: 0, dayBest: null, totalCaught: 0,
  quest: null, toast: null, lastCatch: null,
  aimAngle: -0.62, power: 0, powerDir: 1, castSwing: -1,
  bobber: null, castDist: 0, waitTimer: 0, waitTotal: 0, nibbleTimer: 0, nibbleDip: 0,
  biteTimer: 0, biteWindow: 1.1, biteSpecies: null, approacher: null,
  lastHookGrade: null, perfectHooks: 0,
  fight: null, ambient: [], particles: [], ripples: [], bubbles: [],
  mouse: { x: 900, y: 300, down: false }, keys: {}, muted: false,
  reelSpin: 0, shake: 0, bendVis: 0.06, bendVel: 0, landedAt: undefined,
  questSwapTimer: 0, pendingDayEnd: false, hooksSeen: 0, splashTimer: 0,
  streak: 0, bestStreak: 0, anglerStamina: 100, castTrail: [],
};
Object.defineProperty(state, 'creelCap', { get() { return 10 + state.upgrades.creel * 10; } });
Object.defineProperty(state, 'spot', { get() { return SPOTS[state.spotIndex]; } });
Object.defineProperty(state, 'scene', { get() { return SCENES[state.sceneIndex]; } });
Object.defineProperty(state, 'bait', { get() { return BAITS[state.baitIndex]; } });

const QUESTS = [
  { text: 'Catch 3 fish', target: 3, reward: 2400, kind: 'catch' },
  { text: 'Earn 9000c at market', target: 9000, reward: 3000, kind: 'earn' },
  { text: 'Catch a ★★★+ fish', target: 1, reward: 4200, kind: 'rare' },
  { text: 'Catch 2 fish after dusk', target: 2, reward: 3600, kind: 'night' },
  { text: 'Catch 5 fish', target: 5, reward: 4800, kind: 'catch' },
];
let questIndex = 0;
function nextQuest() {
  const q = QUESTS[questIndex % QUESTS.length];
  questIndex++;
  state.quest = { ...q, progress: 0, done: false };
}
nextQuest();

// ---------- persistence ----------
// One consistent snapshot, written whole: coins, gear, log book, quest and
// day survive a refresh. Transient fight state is never saved — a reload
// always lands back at a safe aim. Skipped for screenshot scenes and seeded
// play-tests so those stay deterministic.
const SAVE_KEY = 'lantern-tide-save-v1';
const saveEnabled = !params.get('shot') && !params.get('seed');
function saveGame() {
  if (!saveEnabled) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      v: 1, day: state.day, coins: state.coins,
      spotIndex: state.spotIndex, sceneIndex: state.sceneIndex, baitIndex: state.baitIndex,
      ownedBaits: state.ownedBaits, upgrades: state.upgrades,
      log: state.log, totalCaught: state.totalCaught,
      // The creel is real money: unsold fish must survive a refresh too.
      creel: state.creel.map((f) => ({
        id: f.species.id, kg: f.kg, seed: f.seed,
        isNewSpecies: !!f.isNewSpecies, isRecord: !!f.isRecord,
        hookGrade: f.hookGrade || null,
      })),
      perfectHooks: state.perfectHooks, hooksSeen: state.hooksSeen,
      quest: state.quest, questIndex, muted: state.muted,
    }));
  } catch { /* private mode / quota: the game simply does not persist */ }
}
function loadGame() {
  if (!saveEnabled) return;
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const s = JSON.parse(raw);
    if (!s || s.v !== 1) return;
    const clampInt = (v, lo, hi, fallback) =>
      Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : fallback;
    state.day = clampInt(s.day, 1, 9999, 1);
    state.coins = clampInt(s.coins, 0, 9999999, 1200);
    state.spotIndex = clampInt(s.spotIndex, 0, SPOTS.length - 1, 1);
    state.sceneIndex = clampInt(s.sceneIndex, 0, SCENES.length - 1, 0);
    state.baitIndex = clampInt(s.baitIndex, 0, BAITS.length - 1, 0);
    if (Array.isArray(s.ownedBaits)) {
      const owned = [...new Set(s.ownedBaits.filter((id) => BAITS.some((b) => b.id === id)))];
      if (!owned.includes('worm')) owned.unshift('worm'); // the free bait is always owned
      state.ownedBaits = owned;
    }
    if (!state.ownedBaits.includes(state.bait.id)) {
      state.baitIndex = BAITS.findIndex((b) => state.ownedBaits.includes(b.id));
    }
    if (s.upgrades && typeof s.upgrades === 'object') {
      for (const up of UPGRADES) {
        state.upgrades[up.id] = clampInt(s.upgrades[up.id], 0, up.max, 0);
      }
    }
    if (s.log && typeof s.log === 'object') {
      for (const [id, entry] of Object.entries(s.log)) {
        if (!SPECIES.some((sp) => sp.id === id) || !entry) continue;
        state.log[id] = {
          count: clampInt(entry.count, 0, 99999, 0),
          bestKg: Number.isFinite(entry.bestKg)
            ? Math.min(10, Math.max(0, entry.bestKg)) : 0,
        };
      }
    }
    state.totalCaught = clampInt(s.totalCaught, 0, 999999, 0);
    state.perfectHooks = clampInt(s.perfectHooks, 0, 999999, 0);
    state.hooksSeen = clampInt(s.hooksSeen, 0, 999999, 0);
    if (Array.isArray(s.creel)) {
      // Rebuild each fish from the species table and re-price it: a tampered
      // save can neither invent species nor inflate market value.
      state.creel = s.creel
        .filter((f) => f && SPECIES.some((sp) => sp.id === f.id))
        .slice(0, state.creelCap)
        .map((f) => {
          const sp = speciesById(f.id);
          const kg = Number.isFinite(f.kg)
            ? Math.min(sp.size[1], Math.max(sp.size[0], f.kg)) : sp.size[0];
          return {
            species: sp, kg, value: valueOf(sp, kg),
            seed: clampInt(f.seed, 0, 99999, 1),
            isNewSpecies: !!f.isNewSpecies, isRecord: !!f.isRecord,
            hookGrade: ['perfect', 'good', 'late'].includes(f.hookGrade)
              ? f.hookGrade : null,
          };
        });
    }
    // Rebuild the order from its template: text, target and reward always
    // come from QUESTS, never from the save file.
    const template = s.quest
      && QUESTS.find((q) => q.text === s.quest.text && q.kind === s.quest.kind);
    if (template) {
      state.quest = {
        ...template,
        progress: clampInt(s.quest.progress, 0, template.target, 0),
        done: !!s.quest.done,
      };
      questIndex = clampInt(s.questIndex, 0, 99999, questIndex);
      if (state.quest.done) state.questSwapTimer = 1.2;
    }
    state.muted = !!s.muted;
  } catch { /* a corrupt save must never white-screen the pier */ }
}
loadGame();

function toast(text, seconds = 2.6) {
  state.toast = { text, until: state.time + seconds };
  statusEl.textContent = text;
}

function spawnAmbient() {
  // Cosmetic stream: restocking the background must not reshuffle the
  // gameplay sequence that decides the next bite.
  state.ambient = [];
  const pool = SPECIES.filter((s) => s.shape !== 'junk');
  for (let i = 0; i < 13; i++) {
    const sp = pool[Math.floor(fxRand() * pool.length)];
    const y = fxr(WATER_Y + 70, H - 90);
    const depthT = (y - WATER_Y) / (H - WATER_Y);
    state.ambient.push({
      sp, x: fxr(420, 1240), y,
      dir: fxRand() < 0.5 ? 1 : -1, speed: fxr(10, 30) * (1 - depthT * 0.35),
      len: fxr(40, 84) * (0.7 + sp.rarity * 0.13) * (1.08 - depthT * 0.3),
      phase: fxr(0, 9),
    });
  }
}
spawnAmbient();

function burst(x, y, n, color, speed = 130, shape = 'drop', gravity = 340) {
  for (let i = 0; i < n; i++) {
    const a = fxr(-Math.PI * 0.85, -Math.PI * 0.15);
    const v = fxr(speed * 0.35, speed);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      r: fxr(1.6, 3.6), color, shape, gravity,
      life: fxr(0.4, 0.9), maxLife: 0.9, rot: fxr(0, 3),
    });
  }
  // Hard cap: oldest spray dies first, the fight feedback stays.
  if (state.particles.length > 220) {
    state.particles.splice(0, state.particles.length - 220);
  }
}
function ripple(x, y, big = false) {
  state.ripples.push({ x, y, r: big ? 12 : 6, max: big ? 86 : 44, alpha: big ? 0.85 : 0.55 });
  if (state.ripples.length > 28) state.ripples.splice(0, state.ripples.length - 28);
}

// ---------- flow ----------

function startDay() {
  state.dayCaught = 0;
  state.dayEarned = 0;
  state.dayBest = null;
  state.timeOfDay = 0.04;
  state.pendingDayEnd = false;
  state.phase = 'aim';
  state.bobber = null;
  state.fight = null;
  toast(`Day ${state.day} — the market wants fish by dark.`, 3.2);
  saveGame();
}

function beginCharge(source = 'mouse') {
  if (state.phase !== 'aim') return;
  state.phase = 'charging';
  state.chargeSource = source; // only the hand that charged may release it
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
  b.settle = 0; // sinks a few px, then pops back up: it has weight
  state.phase = 'waiting';
  sfx.plop();
  burst(b.x, WATER_Y + 4, 16, '#dff4ff', 120);
  ripple(b.x, WATER_Y + 10, true);
  scheduleBite();
  // The fish that will bite is decided now, and swims in as a shadow.
  state.biteSpecies = rollSpecies(state.spot.id, state.timeOfDay, state.castDist,
    state.bait, state.upgrades.lantern, rand, state.scene.id);
  state.approacher = {
    sp: state.biteSpecies,
    // Clamped on-screen: a far cast must not send the shadow off-canvas.
    x: Math.min(1230, Math.max(450, b.x + rr(190, 330) * (rand() < 0.7 ? 1 : -1))),
    // Rarer fish hold deeper water — the depth ruler tells the truth.
    y: WATER_Y + 84 + state.spot.depth * 100
      + (state.biteSpecies.rarity - 1) * 22 + rr(-18, 30),
    len: 74 + state.biteSpecies.rarity * 26,
    phase: rr(0, 9),
  };
}

function scheduleBite() {
  const attract = state.bait.attract * (1 + state.upgrades.lantern * 0.08);
  // Clamped both ways: good bait shortens the wait, never deletes it.
  // The very first cast of a career bites fast — nobody learns from staring.
  state.waitTimer = Math.min(7.5, Math.max(1.7, rr(2.6, 6.4) / attract));
  if (state.hooksSeen === 0 && state.totalCaught === 0) {
    state.waitTimer = Math.min(state.waitTimer, 2.4);
  }
  state.secondChanceUsed = false;
  state.waitTotal = state.waitTimer; // the bite forecast reads against this
  state.nibbleTimer = rr(0.9, 1.8);
  state.nibbleDip = 0;
}

function startBite() {
  state.phase = 'bite';
  // The hook window: generous, but not forever. A new angler's first two
  // bites linger a touch longer while the tell is being learned; rare fish
  // never secretly shorten it.
  state.biteWindow = (state.hooksSeen < 2 ? 1.5 : 1.15)
    + (state.secondChanceUsed ? 0.25 : 0); // the circle-back bite lingers
  state.biteTimer = state.biteWindow;
  state.hooksSeen++;
  sfx.bite();
  const b = state.bobber;
  burst(b.x, WATER_Y + 2, 26, '#eaf8ff', 165);
  ripple(b.x, WATER_Y + 10, true);
  ripple(b.x, WATER_Y + 10, true);
  state.shake = Math.max(state.shake, 0.22);
}

function hookFish() {
  const sp = state.biteSpecies;
  const kg = rollWeightKg(sp, rand);
  // Perfect-hook judgement: reaction time inside the window is graded.
  // A perfect set stuns the fish (less stamina, calmer line) — a reward
  // for reading the tell, never free coins that would warp the market.
  const reaction = Math.max(0, (state.biteWindow || 1.1) - state.biteTimer);
  const grade = reaction <= 0.4 ? 'perfect' : reaction <= 0.75 ? 'good' : 'late';
  state.lastHookGrade = grade;
  if (grade === 'perfect') state.perfectHooks++;
  const staminaCut = grade === 'perfect' ? 0.85 : grade === 'good' ? 0.94 : 1;
  // State first, effects after: a sound failure can never strand the game
  // in a fighting phase with no fish on the line.
  state.fight = {
    species: sp, kg, seed: Math.floor(rr(1, 9999)), hookGrade: grade,
    distance: Math.max(0.3, state.castDist),
    tension: grade === 'perfect' ? 30 : 38,
    stamina: sp.stamina * staminaCut, maxStamina: sp.stamina,
    mode: 'calm', modeTimer: rr(1.6, 3.2), surgeWarn: 0, surging: false,
    snapGrace: 0, slackTimer: 0, escapeRisk: 0, escapeHazard: 0, fishY: WATER_Y + 110 + state.spot.depth * 130,
    fishPhase: rr(0, 9), jump: 0,
  };
  state.phase = 'fighting';
  sfx.hook();
  if (grade === 'perfect' && sfx.perfect) sfx.perfect();
  // The strike moment: rod loads, water erupts, rings race out.
  state.shake = Math.max(state.shake, grade === 'perfect' ? 0.55 : 0.38);
  burst(state.bobber.x, WATER_Y + 2, grade === 'perfect' ? 44 : 30,
    grade === 'perfect' ? '#ffd97a' : '#eaf8ff', 205);
  ripple(state.bobber.x, WATER_Y + 12, true);
  ripple(state.bobber.x, WATER_Y + 12, true);
  toast(grade === 'perfect'
    ? `PERFECT HOOK! ${sp.name} is stunned — reel!`
    : grade === 'good' ? `Good hook! ${sp.name} on!`
      : `${sp.name} on! Read the tension.`, 2.2);
}

function loseFish(reason) {
  state.streak = 0;
  const sp = state.fight?.species || state.biteSpecies;
  if (reason === 'snap') { sfx.snap(); toast('The line snapped! Ease off on the run.', 3); }
  else if (reason === 'slack') { sfx.escape(); toast('Too much slack — it shook the hook.', 3); }
  else if (reason === 'escape') { sfx.escape(); toast('It shook the hook! Watch the escape risk.', 3); }
  else { sfx.escape(); toast('It slipped away…', 2.4); }
  if (state.bobber) burst(state.bobber.x, WATER_Y + 2, 18, '#dff4ff', 130);
  state.fight = null;
  state.bobber = null;
  state.approacher = null;
  state.phase = state.pendingDayEnd ? 'dayend' : 'aim';
  if (state.pendingDayEnd) { state.pendingDayEnd = false; saveGame(); }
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
  const caught = {
    species: sp, kg: f.kg, value, seed: f.seed, isNewSpecies, isRecord,
    hookGrade: f.hookGrade || null, autoSoldFor: 0,
  };
  state.lastCatch = caught;
  state.dayCaught++;
  state.totalCaught++;
  // Hot-streak: consecutive landings pay a small, visible bonus so a good
  // run feels like a run — and a lost fish visibly ends it.
  state.streak++;
  state.bestStreak = Math.max(state.bestStreak, state.streak);
  caught.streak = state.streak;
  caught.streakBonus = state.streak >= 2 ? Math.min(1800, (state.streak - 1) * 360) : 0;
  if (caught.streakBonus) {
    state.coins += caught.streakBonus;
    state.dayEarned += caught.streakBonus;
  }
  if (!state.dayBest || value > state.dayBest.value) state.dayBest = caught;
  if (state.creel.length >= state.creelCap) {
    // Sold on the spot at 80%; the catch card says so plainly instead of
    // a toast the quest banner would immediately overwrite.
    caught.autoSoldFor = Math.round(value * 0.8);
    state.coins += caught.autoSoldFor;
    state.dayEarned += caught.autoSoldFor;
    questProgress('earn', caught.autoSoldFor);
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
  state.landedAt = state.time;
  setLineTension(0, false);
  sfx.land();
  if (sp.rarity >= 4) sfx.rare();
  burst(ANGLER_X + 130, DECK_Y - 60, 30, sp.rarity >= 4 ? '#ffd97a' : '#bfeaff', 190, 'spark', 160);
  saveGame();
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
    // Swap on game time, not wall time: pausing, tabbing away or starting
    // a new day can never let a stale callback rewrite the next order.
    state.questSwapTimer = 3.6;
    saveGame();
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
  saveGame();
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
    saveGame();
    return;
  }
  const up = UPGRADES.find((u) => id === 'buy-' + u.id);
  if (!up) return;
  const level = state.upgrades[up.id];
  if (level >= up.max || state.coins < up.prices[level]) { sfx.denied(); return; }
  state.coins -= up.prices[level];
  state.upgrades[up.id]++;
  sfx.buy();
  toast(up.tiers ? `${up.tiers[state.upgrades[up.id]].name}! ${up.tiers[state.upgrades[up.id]].trait}`
    : `${up.name} level ${state.upgrades[up.id]}!`, 3);
  saveGame();
}

function openPanel(phase) {
  if (['fighting', 'bite', 'casting', 'charging', 'title', 'dayend'].includes(state.phase)) return;
  state.returnPhase = state.phase === 'shop' || state.phase === 'log' ? state.returnPhase : state.phase;
  state.phase = phase;
  sfx.page();
}
function closePanel() {
  state.phase = state.returnPhase || 'aim';
  // Never return to a wait with no bobber in the water (soft-lock guard).
  if (state.phase === 'waiting' && !state.bobber) state.phase = 'aim';
  sfx.page();
}

// ---------- update ----------

function update(dt) {
  state.time += dt;
  tickMusic(dt, state.timeOfDay, state.muted);
  updateParticles(dt);
  updateAmbient(dt);
  if (state.frozen) { state.bendVis = targetBend(); return; }
  // Rod-tip spring: the blank chases its loaded bend with a little overshoot,
  // so casts recoil and surges kick instead of teleporting between poses.
  {
    const omega = 2 * Math.PI * 3.4;
    const zeta = 0.72;
    const accel = omega * omega * (targetBend() - state.bendVis)
      - 2 * zeta * omega * state.bendVel;
    state.bendVel += accel * dt;
    state.bendVis = Math.max(-0.08, Math.min(1.25, state.bendVis + state.bendVel * dt));
  }

  const clockRuns = ['aim', 'charging', 'casting', 'waiting', 'bite', 'fighting'].includes(state.phase);
  if (clockRuns) {
    state.timeOfDay += dt / 360; // a six-minute fishing day
    if (state.timeOfDay >= 1) {
      state.timeOfDay = 1;
      // Nightfall never steals a cast already in the water: the day ends
      // when the current rod is resolved, not mid-bite or mid-flight.
      if (state.phase === 'aim' || state.phase === 'charging') {
        state.phase = 'dayend';
        state.bobber = null;
        saveGame();
        return;
      }
      state.pendingDayEnd = true;
    }
  }
  if (state.questSwapTimer > 0) {
    state.questSwapTimer -= dt;
    if (state.questSwapTimer <= 0 && state.quest?.done) {
      nextQuest();
      saveGame();
    }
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
    state.castTrail.push({ x: b.x, y: b.y, a: 1 });
    if (state.castTrail.length > 26) state.castTrail.shift();
    if (t >= 1) bobberLands();
  }
  if (state.phase === 'waiting') updateWaiting(dt);
  if (state.phase === 'bite') {
    state.biteTimer -= dt;
    if (state.bobber && fxRand() < dt * 9) ripple(state.bobber.x, WATER_Y + 10, true);
    if (state.biteTimer <= 0) {
      if (!state.secondChanceUsed && state.bobber) {
        // One circle-back per cast: a missed strike is a lesson, not a loss.
        state.secondChanceUsed = true;
        state.phase = 'waiting';
        state.waitTimer = rr(1.4, 2.4);
        state.waitTotal = state.waitTimer;
        state.nibbleTimer = rr(0.7, 1.2);
        toast('It circles back — one more chance, wider window!', 2.6);
        sfx.escape();
      } else loseFish('missed');
    }
  }
  if (state.phase === 'fighting') updateFight(dt);
  state.shake = Math.max(0, state.shake - dt * 2.4);
}

function updateWaiting(dt) {
  const b = state.bobber;
  if (!b) { state.phase = 'aim'; return; } // self-heal, never soft-lock
  if (b.settle !== undefined) b.settle += dt;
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
    a.y += ((WATER_Y + 84 + state.spot.depth * 84
      + (a.sp.rarity - 1) * 20) - a.y) * Math.min(1, dt * 0.4);
    a.phase += dt * 6;
    if (fxRand() < dt * 2.2 && state.bubbles.length < 40) {
      state.bubbles.push({ x: a.x + fxr(-30, 30), y: a.y - 14, r: fxr(1.6, 4), alpha: 0.55, vy: fxr(16, 30) });
    }
  }
  if (state.waitTimer <= 0) startBite();
}

function updateFight(dt) {
  const f = state.fight;
  if (!f) { state.phase = 'aim'; return; } // self-heal, never crash-loop
  const reeling = state.mouse.down || state.keys[' '];
  f.fishPhase += dt * (4 + f.species.fight * 3.4);
  f.modeTimer -= dt;
  if (f.mode === 'calm' && f.modeTimer <= 0) {
    f.mode = 'warn'; f.modeTimer = 1.0; f.surgeWarn = 1.0;
  } else if (f.mode === 'warn' && f.modeTimer <= 0) {
    // Stamina is real now: a spent fish runs shorter and rests longer.
    const spent = f.stamina < f.maxStamina * 0.3;
    f.mode = 'surge'; f.modeTimer = rr(1.1, 1.9) * (spent ? 0.72 : 1);
    f.surgeWarn = 0; f.surging = true;
    sfx.surge();
    state.shake = Math.min(1, state.shake + 0.5);
    burst(fishScreenX(f), WATER_Y + 4, 12, '#eaf8ff', 150);
    ripple(fishScreenX(f), WATER_Y + 12, true);
    state.splashTimer = 0;
  } else if (f.mode === 'surge' && f.modeTimer <= 0) {
    const spent = f.stamina < f.maxStamina * 0.3;
    f.mode = 'tired'; f.modeTimer = rr(1.3, 2.0) * (spent ? 1.5 : 1); f.surging = false;
  } else if (f.mode === 'tired' && f.modeTimer <= 0) {
    f.mode = 'calm';
    f.modeTimer = rr(1.8, 3.4) / (0.7 + f.species.fight * 0.45);
  }
  if (f.surgeWarn > 0) f.surgeWarn = Math.max(0, f.surgeWarn - dt);

  const rodBonus = 1 + state.upgrades.rod * 0.22;
  // Angler stamina: cranking drains it, resting refills it; a better rod
  // is literally easier on the arms. Spent arms reel slower — pace yourself.
  const staminaMax = 100 + state.upgrades.rod * 25;
  if (reeling) {
    state.anglerStamina = Math.max(0,
      state.anglerStamina - dt * (f.surging ? 13 : 7.5) / rodBonus);
  } else {
    state.anglerStamina = Math.min(staminaMax, state.anglerStamina + dt * 11);
  }
  const armFactor = state.anglerStamina < 18 ? 0.55
    : state.anglerStamina < 40 ? 0.8 : 1;
  if (reeling) {
    state.reelSpin += dt * 17;
    if (fxRand() < dt * 13) sfx.reelClick();
    const inSafe = f.tension >= 25 && f.tension <= 75;
    const tiredBonus = f.mode === 'tired' ? 1.85 : 1;
    const spentBonus = f.stamina <= 0 ? 1.45 : 1; // a beaten fish comes quietly
    // Combined cap: tired + spent must not turn the endgame into a formality.
    const wearBonus = Math.min(2.2, tiredBonus * spentBonus);
    const rate = (0.030 + state.upgrades.rod * 0.006) * wearBonus * armFactor
      * (inSafe ? 1.3 : 0.82) / (0.62 + f.species.fight * 0.5);
    f.distance -= rate * dt * 3.1;
    const rise = (6.5 + f.species.fight * 4.2) * (f.surging ? 2.8 : 1) * (f.mode === 'tired' ? 0.45 : 1);
    f.tension += rise * dt / rodBonus;
    f.stamina = Math.max(0, f.stamina - dt * (inSafe ? 0.16 : 0.08));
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
    if (f.snapGrace > 0.45) { loseFish('snap'); return; }
  } else f.snapGrace = Math.max(0, f.snapGrace - dt * 2);
  if (f.tension < 7 && f.mode !== 'tired') {
    f.slackTimer += dt;
    if (f.slackTimer > 2.6) { loseFish('slack'); return; }
  } else f.slackTimer = 0;
  // Escape risk: fair and readable, never a hidden dice roll. Danger only
  // builds while you mishandle the fish (over-tight, dead slack, cranking
  // through a run); gear and bait grip shave it down; safe play decays it.
  const grip = state.upgrades.rod * 0.16 + state.upgrades.line * 0.2
    + (state.bait.grip || 0) * 0.18
    + (f.hookGrade === 'perfect' ? 0.25 : f.hookGrade === 'good' ? 0.1 : 0);
  let danger = 0;
  if (f.tension > 85) danger += (f.tension - 85) / 15;
  if (f.tension < 14 && f.mode !== 'tired') danger += (14 - f.tension) / 14;
  if (f.surging && reeling) danger += 0.85;
  danger *= 0.55 + f.species.rarity * 0.16;
  f.escapeRisk = Math.max(0, Math.min(1, danger * (1 - Math.min(0.75, grip))));
  if (f.escapeRisk > 0.12) {
    f.escapeHazard += dt * f.escapeRisk * 0.055;
    if (rand() < dt * f.escapeRisk * 0.055) {
      loseFish('escape');
      return;
    }
  } else {
    f.escapeHazard = Math.max(0, f.escapeHazard - dt * 0.02);
  }
  setLineTension(f.tension, reeling);
  // The fish itself: depth, jumps near the pier, spray on surges. Spray is
  // timed, not per-frame random, so it reads as one animal thrashing.
  const fishX = fishScreenX(f);
  f.fishY += ((WATER_Y + 84 + state.spot.depth * 104
    + (f.species.rarity - 1) * 18 - f.distance * 26) - f.fishY) * Math.min(1, dt * 1.6);
  state.splashTimer -= dt;
  if (f.surging && state.splashTimer <= 0) {
    state.splashTimer = 0.16;
    burst(fishX + fxr(-36, 36), WATER_Y + 5, 5, '#dff4ff', 135);
    ripple(fishX, WATER_Y + 12, false);
  } else if (f.mode === 'warn' && state.splashTimer <= 0) {
    state.splashTimer = 0.3;
    ripple(fishX, WATER_Y + 12, false); // it gathers itself under the surface
  }
  // Cosmetic stream: jump timing must not reshuffle the next bite.
  if (f.distance < 0.34 && f.jump <= 0 && fxRand() < dt * 1.5) {
    f.jump = 1;
    burst(fishX, WATER_Y + 4, 10, '#dff4ff', 120);
  }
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
    // Wrap only once fully off-screen, tail included — no visible teleports.
    if (a.x - a.len > 1300) { a.x = 400 - a.len; }
    if (a.x + a.len < 380) { a.x = 1300 + a.len; }
    if (fxRand() < dt * 0.25 && state.bubbles.length < 40) {
      state.bubbles.push({ x: a.x + a.dir * a.len * 0.4, y: a.y - 8, r: fxr(1.4, 3.4), alpha: 0.4, vy: fxr(14, 26) });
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

function targetBend() {
  if (state.phase === 'charging') return 0.1 + state.power * 0.22;
  if (state.phase === 'bite') return 0.42;
  if (state.phase === 'fighting' && state.fight) {
    return 0.18 + (state.fight.tension / 100) * 0.82;
  }
  if (state.phase === 'waiting') return 0.12 + state.nibbleDip * 0.16;
  return 0.06;
}

function pose() {
  return {
    aimAngle: state.aimAngle, bend: state.bendVis,
    castSwing: state.phase === 'casting' ? state.castSwing : -1,
    reelShake: state.phase === 'fighting' ? state.time : 0,
    reelSpin: state.reelSpin,
    reelActive: state.phase === 'fighting' && (state.mouse.down || !!state.keys[' ']),
  };
}

function draw() {
  const pal = paletteAt(state.timeOfDay);
  ctx.save();
  if (state.shake > 0.02) {
    // Deterministic shake from the clock: drawing never rolls dice.
    ctx.translate(Math.sin(state.time * 71) * state.shake * 4,
      Math.cos(state.time * 83) * state.shake * 3);
  }
  // Still painting in cached layers, living sky behind the far shore.
  drawSkyBase(ctx, pal);
  drawSkyLife(ctx, pal, state.timeOfDay, state.time);
  drawShoreAndWater(ctx, pal, state.spot, state.scene.id);
  drawFarShoreLife(ctx, pal, state.spot.id, state.time, state.scene.id);
  drawWaterLife(ctx, pal, state.spot, state.time);
  drawAmbientFish(pal);
  drawLanternReflections(ctx, pal, state.spot.id, state.time, state.upgrades.lantern);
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
  if (state.phase === 'aim' || state.phase === 'charging'
    || state.phase === 'waiting' || state.phase === 'bite'
    || state.phase === 'fighting') {
    drawDepthRuler(ctx, state);
  }
  if (state.phase === 'waiting' || state.phase === 'bite') drawBiteForecast(ctx, state);
  if (state.phase === 'charging') drawPowerMeter(ctx, state.power);
  if (state.phase === 'fighting' && state.fight) {
    drawTensionMeter(ctx, state.fight, state.time, state.upgrades.line, state);
  }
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
    // Exertion follows the fight phase, so body, spray and rod all tell
    // the same story about how hard this fish is working right now.
    const exert = f.surging ? 1 : f.mode === 'warn' ? 0.65
      : f.mode === 'tired' ? 0.18 : 0.42;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(f.jump > 0 ? -0.5 * Math.sin(Math.min(1, f.jump) * Math.PI) : Math.sin(f.fishPhase * 0.6) * 0.07);
    ctx.translate(-x, -y);
    drawFish(ctx, f.species, x, y, 128 + f.species.rarity * 30 + f.kg * 9, dir, f.fishPhase, 1, f.seed, exert);
    ctx.restore(); // drawing never spawns particles; update owns effects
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
  drawGlow(ctx, b.x, WATER_Y + 54, 160, '255,220,130', 0.5 * pulse, 74);
  ctx.restore();
  const flat = {
    ...a.sp, pattern: 'none',
    colors: { back: '#ffe9a8', belly: '#ffe9a8', fin: '#ffd97a', mark: '#ffe9a8' },
  };
  drawFish(ctx, flat, b.x, WATER_Y + 58, a.len * 1.25, a.x > b.x ? -1 : 1, a.phase, 0.92, 9);
  // HOOK! with the shrinking window ring.
  const t = Math.max(0, state.biteTimer / (state.biteWindow || 1.1));
  ctx.strokeStyle = '#ffd94d';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(b.x, WATER_Y - 64, 30, -Math.PI / 2, -Math.PI / 2 + t * Math.PI * 2);
  ctx.stroke();
  ctx.font = '700 30px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  // Amber halo by stacked offsets, not a live shadowBlur.
  drawGlow(ctx, b.x, WATER_Y - 122, 74, '232,161,61', 0.5, 30);
  ctx.fillStyle = 'rgba(232,161,61,0.55)';
  ctx.fillText('HOOK!', b.x, WATER_Y - 110);
  ctx.fillStyle = '#fff6e0';
  ctx.fillText('HOOK!', b.x, WATER_Y - 112);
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
  // Cast trail: fading beads along the parabola the bobber just flew.
  for (const p of state.castTrail) {
    p.a -= 0.045;
    if (p.a <= 0) continue;
    ctx.fillStyle = `rgba(255,217,122,${p.a * 0.55})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, 2.6 * p.a + 0.8, 0, Math.PI * 2); ctx.fill();
  }
  state.castTrail = state.castTrail.filter((p) => p.a > 0);
  // While charging, a dotted preview arc shows where this power lands.
  if (state.phase === 'charging') {
    const tx = 468 + state.power * 692;
    ctx.fillStyle = 'rgba(255,240,200,0.75)';
    for (let i = 1; i <= 14; i++) {
      const t = i / 15;
      const x = tip.x + (tx - tip.x) * t;
      const y = tip.y + (WATER_Y + 6 - tip.y) * t
        - Math.sin(t * Math.PI) * (120 + state.power * 130);
      ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,217,122,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(tx, WATER_Y + 10, 26, 7, 0, 0, Math.PI * 2); ctx.stroke();
  }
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
  const settleDip = b.settle !== undefined && b.settle < 0.24
    ? Math.sin((b.settle / 0.24) * Math.PI) * 0.38 : 0;
  const dip = state.phase === 'bite' ? 1 : Math.max(state.nibbleDip, settleDip);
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
  if (hit(btns.scene, p)) { cycleScene(); return; }
  if (hit(btns.shop, p)) { openPanel('shop'); return; }
  if (hit(btns.log, p)) { openPanel('log'); return; }
  if (p.y < 66) return;

  if (state.phase === 'aim') beginCharge();
  else if (state.phase === 'bite') hookFish();
  else if (state.phase === 'waiting') scareFish();
}

// Striking at a nibble scares the fish off — mouse and SPACE alike. The
// penalty is capped so frantic clicking can never stretch one wait forever.
function scareFish() {
  state.waitTimer = Math.min(state.waitTotal + 4, state.waitTimer + rr(2.2, 3.6));
  state.nibbleDip = 0;
  toast('Too soon! That was only a nibble…', 2.2);
  sfx.escape();
  if (state.approacher) {
    state.approacher.x = Math.min(1230, state.approacher.x + 130);
  }
}

function releaseAction(source = 'mouse') {
  if (state.phase === 'charging' && state.chargeSource === source) releaseCast();
}

function setSpot(i) {
  if (state.spotIndex === i) return;
  // Only from a settled rod: never mid-charge, mid-panel or mid-fight.
  // (Panel + spot key used to strand the game in a bobber-less wait.)
  if (!['aim', 'waiting', 'landed'].includes(state.phase)) return;
  state.spotIndex = i;
  state.bobber = null;
  state.approacher = null;
  if (state.phase === 'waiting') state.phase = 'aim';
  spawnAmbient();
  sfx.page();
  toast(`${state.spot.name} — ${state.spot.blurb}`, 2.8);
  saveGame();
}

function sellLastCatch() {
  const c = state.lastCatch;
  if (!c || c.autoSoldFor || c.soldNow) return;
  const idx = state.creel.indexOf(c);
  if (idx === -1) return;
  state.creel.splice(idx, 1);
  c.soldNow = c.value;
  state.coins += c.value;
  state.dayEarned += c.value;
  questProgress('earn', c.value);
  sfx.coin();
  toast(`Sold ${c.species.name} for ${c.value}c.`, 2.4);
  saveGame();
}

function cycleScene() {
  // The horizon can change between casts, never mid-fight: the fish on the
  // line belongs to the water it bit in.
  if (!['aim', 'landed', 'title'].includes(state.phase)) {
    toast('Land this one first — then we sail.', 1.8);
    return;
  }
  state.sceneIndex = (state.sceneIndex + 1) % SCENES.length;
  spawnAmbient();
  sfx.page();
  toast(`${state.scene.name} — ${state.scene.blurb}`, 3);
  saveGame();
}

function cycleBait() {
  // Bait is chosen before the cast; swapping mid-wait would rewrite a bite
  // that was already rolled with the old bait.
  if (!['aim', 'landed'].includes(state.phase)) {
    if (state.phase === 'waiting') toast('Reel in (X) to change bait.', 1.8);
    return;
  }
  const owned = BAITS.filter((b) => state.ownedBaits.includes(b.id));
  const cur = owned.indexOf(state.bait);
  const next = owned[(cur + 1) % owned.length];
  state.baitIndex = BAITS.indexOf(next);
  sfx.page();
  toast(`Bait: ${next.name}`, 1.8);
  saveGame();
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
// Losing focus must never leave a phantom hand reeling forever — and a
// charge interrupted by blur/cancel is cancelled, never auto-cast.
function clearHeldInput() {
  state.mouse.down = false;
  state.keys = {};
  if (state.phase === 'charging') {
    state.phase = 'aim';
    state.power = 0;
    state.powerDir = 1;
  }
}
window.addEventListener('pointercancel', clearHeldInput);
window.addEventListener('blur', clearHeldInput);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearHeldInput();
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
    else if (state.phase === 'aim') beginCharge('space');
    else if (state.phase === 'bite') hookFish();
    else if (state.phase === 'waiting') scareFish();
  }
  if (key === '1' || key === '2' || key === '3') setSpot(Number(key) - 1);
  if (key === 'q') cycleBait();
  if (key === 'v') cycleScene();
  if (key === 's' && state.phase === 'landed') sellLastCatch();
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
  if (key === ' ') releaseAction('space');
});

// View geometry is cached here and refreshed only on resize: reading
// layout (getBoundingClientRect) every frame can force a reflow.
const view = { scale: 1, ox: 0, oy: 0 };
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  const rect = canvas.getBoundingClientRect();
  view.scale = Math.min(rect.width / W, rect.height / H) * dpr;
  view.ox = (canvas.width - W * view.scale) / 2;
  view.oy = (canvas.height - H * view.scale) / 2;
  // Cached layers paint at display resolution (quantised), so a retina
  // screen gets crisp backdrops instead of an upscaled logical bitmap.
  setLayerScale(Math.min(2, Math.max(0.5, Math.round(view.scale * 4) / 4)));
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
  const { scale, ox, oy } = view;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // Letterbox margins only: the backdrop blit covers the playfield itself.
  ctx.fillStyle = '#0b1626';
  if (ox > 0.5) {
    ctx.fillRect(0, 0, Math.ceil(ox), canvas.height);
    ctx.fillRect(canvas.width - Math.ceil(ox), 0, Math.ceil(ox), canvas.height);
  }
  if (oy > 0.5) {
    ctx.fillRect(0, 0, canvas.width, Math.ceil(oy));
    ctx.fillRect(0, canvas.height - Math.ceil(oy), canvas.width, Math.ceil(oy));
  }
  ctx.setTransform(scale, 0, 0, scale, ox, oy);
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
