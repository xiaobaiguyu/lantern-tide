// shots.js — composed scenes for the entry screenshots (?shot=cover|bite|
// catch|shop). Each stages real game state — same renderer, same HUD — at
// the moment that shows the game best, then freezes the clock.

import { WATER_Y } from './render.js';

function base(state) {
  state.frozen = true;
  state.day = 2;
  state.coins = 284;
  state.totalCaught = 23;
  state.perfectHooks = 4;
  state.dayCaught = 7;
  state.dayEarned = 196;
  state.ownedBaits = ['worm', 'shrimp', 'glow'];
  state.upgrades = { rod: 1, line: 1, lantern: 2, creel: 1 };
  state.quest = { text: 'Catch a ★★★+ fish', target: 1, reward: 70, kind: 'rare', progress: 0, done: false };
}

export function applyShot(state, name, { speciesById, toast }) {
  base(state);
  const carp = speciesById('golden-carp');
  const perch = speciesById('ember-perch');
  const bass = speciesById('shadow-bass');
  const eel = speciesById('lantern-eel');
  const koi = speciesById('moon-koi');
  state.creel = [
    { species: perch, kg: 0.42, value: 16, seed: 11 },
    { species: bass, kg: 1.05, value: 48, seed: 12 },
    { species: carp, kg: 1.64, value: 118, seed: 13 },
    { species: eel, kg: 1.2, value: 214, seed: 14 },
  ];
  state.log = {
    'pearl-minnow': { count: 4, bestKg: 0.19 },
    'ember-perch': { count: 5, bestKg: 0.51 },
    'reed-pike': { count: 2, bestKg: 1.31 },
    'shadow-bass': { count: 3, bestKg: 1.22 },
    'golden-carp': { count: 2, bestKg: 1.64 },
    'lantern-eel': { count: 1, bestKg: 1.2 },
  };

  if (name === 'cover') {
    // Dusk at the pier, a Golden Carp mid-fight: taut line, bent rod,
    // tension meter in the safe band, surge telegraph flashing.
    state.phase = 'fighting';
    state.spotIndex = 1;
    state.baitIndex = 2;
    state.timeOfDay = 0.74;
    state.aimAngle = -0.5;
    state.fight = {
      species: carp, kg: 1.92, seed: 42, hookGrade: 'perfect',
      distance: 0.62, tension: 63,
      stamina: 1.1, maxStamina: 1.6, mode: 'warn', modeTimer: 0.6,
      surgeWarn: 0.6, surging: false, snapGrace: 0, slackTimer: 0,
      fishY: WATER_Y + 132, fishPhase: 2.2, jump: 0,
    };
    state.toast = { text: 'Golden Carp on! Read the tension.', until: 1e9 };
  } else if (name === 'bite') {
    // The real bite: bobber plunged, lantern-reflection silhouette glowing,
    // HOOK! ring counting down. Nibbles never look like this.
    state.phase = 'bite';
    state.spotIndex = 1;
    state.baitIndex = 2;
    state.timeOfDay = 0.8;
    state.aimAngle = -0.58;
    state.castDist = 0.68;
    state.bobber = { x: 940, y: WATER_Y + 6, flying: false };
    state.biteSpecies = eel;
    state.biteTimer = 0.82;
    state.approacher = { sp: eel, x: 1010, y: WATER_Y + 150, len: 178, phase: 1.4 };
    state.toast = null;
  } else if (name === 'catch') {
    // The Moon Koi, landed: keepsake card over a night pier.
    state.phase = 'landed';
    state.spotIndex = 1;
    state.baitIndex = 2;
    state.timeOfDay = 0.88;
    state.dayCaught = 8;
    state.quest = { text: 'Catch 2 fish after dusk', target: 2, reward: 60, kind: 'night', progress: 1, done: false };
    state.lastCatch = {
      species: koi, kg: 1.74, value: 612, seed: 77,
      isNewSpecies: true, isRecord: false, hookGrade: 'perfect',
    };
    state.creel.push({ species: koi, kg: 1.74, value: 612, seed: 77 });
    state.log['moon-koi'] = { count: 1, bestKg: 1.74 };
    state.toast = null;
  } else if (name === 'shop') {
    // Night market: gear to buy on the left, today's ledger on the right.
    state.phase = 'shop';
    state.returnPhase = 'aim';
    state.spotIndex = 1;
    state.baitIndex = 1;
    state.timeOfDay = 0.92;
    state.toast = null;
  } else if (name === 'log') {
    state.phase = 'log';
    state.returnPhase = 'aim';
    state.timeOfDay = 0.7;
    state.toast = null;
  } else {
    state.phase = 'aim';
    state.timeOfDay = 0.68;
  }
  void toast;
}
