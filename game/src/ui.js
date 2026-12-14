// ui.js — the interface that stays out of the water: a slim top bar, contextual
// hints, the tension meter with its safe band, the catch card, the illustrated
// log book, and the night-market shop with the day's ledger beside it.

import { SPOTS, SCENES, BAITS, UPGRADES, SPECIES, rarityStars, phaseName, clockLabel } from './species.js';
import { drawFish } from './fish.js';
import { W, H, WATER_Y } from './render.js';
import { cachedGradient, drawGlow, makeCanvas } from './perf.js';

// Angler rank: a long-arc goal beside the daily market order. Score blends
// fish landed, species met and perfect hooks, so variety beats grinding.
const RANKS = [
  { at: 0, title: 'Novice' },
  { at: 8, title: 'Pier Hand' },
  { at: 18, title: 'Lantern Angler' },
  { at: 36, title: 'Tide Reader' },
  { at: 60, title: 'Market Favorite' },
  { at: 90, title: 'Lantern Master' },
];
export function rankOf(state) {
  const score = state.totalCaught
    + Object.keys(state.log).length * 4
    + (state.perfectHooks || 0) * 2;
  let i = 0;
  while (i + 1 < RANKS.length && score >= RANKS[i + 1].at) i++;
  const next = RANKS[i + 1] || null;
  return {
    title: RANKS[i].title, score,
    nextTitle: next ? next.title : null,
    toNext: next ? next.at - score : 0,
  };
}

export const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';
export const SERIF = 'Georgia, "Times New Roman", serif';

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Panels are pre-rendered sprites: the soft shadowBlur drop shadow is
// paid once per panel size, then every frame just blits the result.
// (A live shadowBlur fill of a 1088x564 panel was the single most
// expensive draw in the game.)
// Dim the scene around a panel without paying for a full-screen alpha
// fill under the panel itself (the panel is 95% opaque; the missing dim
// beneath it is invisible, the saved pixels are not).
function dimAround(ctx, x, y, w, h, alpha) {
  ctx.fillStyle = `rgba(6,12,24,${alpha})`;
  ctx.fillRect(0, 0, W, y);
  ctx.fillRect(0, y + h, W, H - y - h);
  ctx.fillRect(0, y, x, h);
  ctx.fillRect(x + w, y, W - x - w, h);
}

const panelSprites = new Map();
export function panel(ctx, x, y, w, h, alpha = 0.92) {
  const key = `${w}|${h}|${alpha}`;
  let sprite = panelSprites.get(key);
  if (!sprite) {
    const pad = 44; // room for blur 26 + offset 8 on every side
    const canvas = makeCanvas(w + pad * 2, h + pad * 2);
    const g = canvas.getContext('2d');
    g.shadowColor = 'rgba(2,8,18,0.55)';
    g.shadowBlur = 26;
    g.shadowOffsetY = 8;
    roundRect(g, pad, pad, w, h, 18);
    const grad = g.createLinearGradient(pad, pad, pad, pad + h);
    grad.addColorStop(0, `rgba(24,38,58,${alpha})`);
    grad.addColorStop(1, `rgba(13,24,40,${alpha})`);
    g.fillStyle = grad;
    g.fill();
    g.shadowBlur = 0;
    g.shadowOffsetY = 0;
    g.strokeStyle = 'rgba(255,205,120,0.4)';
    g.lineWidth = 1.6;
    g.stroke();
    sprite = { canvas, pad };
    if (panelSprites.size > 16) panelSprites.clear();
    panelSprites.set(key, sprite);
  }
  ctx.drawImage(sprite.canvas, x - sprite.pad, y - sprite.pad);
}

export function drawButton(ctx, rect, label, opts = {}) {
  const { active = false, disabled = false, accent = '#e8a13d', fontSize = 17 } = opts;
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 11);
  ctx.fillStyle = disabled ? 'rgba(70,84,104,0.55)'
    : active ? accent : 'rgba(38,58,84,0.88)';
  ctx.fill();
  ctx.strokeStyle = active ? 'rgba(255,240,200,0.9)' : 'rgba(180,205,230,0.4)';
  ctx.lineWidth = active ? 2 : 1.2;
  ctx.stroke();
  ctx.fillStyle = disabled ? '#93a5ba' : active ? '#2a1c08' : '#eaf2fa';
  ctx.font = `600 ${fontSize}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
  ctx.textAlign = 'left';
}

// Clickable regions, shared identically by drawing and input handling.
// The geometry never changes, so build it once instead of allocating a
// fresh set of rects every frame (callers only read them).
const HUD_BUTTONS = {
  spots: SPOTS.map((s, i) => ({ id: 'spot-' + s.id, x: 452 + i * 158, y: 12, w: 150, h: 38 })),
  bait: { id: 'bait', x: 936, y: 12, w: 150, h: 38 },
  scene: { id: 'scene', x: 24, y: 176, w: 196, h: 38 },
  shop: { id: 'shop', x: 1094, y: 12, w: 82, h: 38 },
  log: { id: 'log', x: 1184, y: 12, w: 82, h: 38 },
};
export function hudButtons() {
  return HUD_BUTTONS;
}

export function drawHUD(ctx, state, pal) {
  const btns = hudButtons();
  // Top bar: a translucent strip so the sky still breathes.
  ctx.fillStyle = cachedGradient('hud-bar', () => {
    const g = ctx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, 'rgba(8,16,30,0.78)');
    g.addColorStop(1, 'rgba(8,16,30,0)');
    return g;
  });
  ctx.fillRect(0, 0, W, 64);
  ctx.textBaseline = 'middle';
  // Coins, catch count, creel value — the day's worth, always visible.
  drawCoin(ctx, 30, 31, 11);
  ctx.fillStyle = '#ffd97a';
  ctx.font = `700 23px ${FONT}`;
  ctx.fillText(String(state.coins), 48, 32);
  drawFishIcon(ctx, 128, 31);
  ctx.fillStyle = '#eaf2fa';
  ctx.font = `700 21px ${FONT}`;
  ctx.fillText(`${state.dayCaught} caught`, 148, 32);
  const creelValue = state.creel.reduce((s, f) => s + f.value, 0);
  ctx.fillStyle = '#a9c6de';
  ctx.font = `600 16px ${FONT}`;
  ctx.fillText(`creel ${state.creel.length}/${state.creelCap} · ${creelValue}c`, 278, 32);
  // Spot tabs.
  SPOTS.forEach((spot, i) => {
    drawButton(ctx, btns.spots[i], `${spot.key} ${spot.name}`, {
      active: state.spotIndex === i, fontSize: 15.5,
    });
  });
  const bait = BAITS[state.baitIndex];
  drawButton(ctx, btns.bait, `Q ${bait.name}`, { fontSize: 15.5 });
  drawButton(ctx, btns.shop, 'B Shop', { active: state.phase === 'shop', fontSize: 15.5 });
  drawButton(ctx, btns.log, 'L Log', { active: state.phase === 'log', fontSize: 15.5 });
  // Clock with a little sun/moon dial under the bar, left side.
  drawClock(ctx, state, pal);
  drawRankChip(ctx, state);
  // World-scene switch, visible from the first screen: four horizons, one tap.
  drawButton(ctx, btns.scene, `🌍 V ${SCENES[state.sceneIndex].name.split(' · ')[0]} ›`,
    { fontSize: 15 });
  if (state.quest && !state.quest.done) drawQuest(ctx, state);
  if (state.toast && state.toast.until > state.time) drawToast(ctx, state);
}

// The coin is a sprite per radius: gradient, rim and the little 'c' baked in.
const coinSprites = new Map();
function drawCoin(ctx, x, y, r) {
  let sprite = coinSprites.get(r);
  if (!sprite) {
    const pad = 2, half = r + pad;
    const canvas = makeCanvas(half * 2, half * 2);
    const g = canvas.getContext('2d');
    const grad = g.createRadialGradient(half - r * 0.35, half - r * 0.35, r * 0.2, half, half, r);
    grad.addColorStop(0, '#ffeeb0');
    grad.addColorStop(1, '#e8a71c');
    g.fillStyle = grad;
    g.beginPath(); g.arc(half, half, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#b87e10';
    g.lineWidth = 1.6;
    g.beginPath(); g.arc(half, half, r - 2.5, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#8a5c08';
    g.font = `700 ${r + 2}px ${SERIF}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('c', half, half + 1);
    sprite = { canvas, half };
    coinSprites.set(r, sprite);
  }
  ctx.drawImage(sprite.canvas, x - sprite.half, y - sprite.half);
}

function drawFishIcon(ctx, x, y) {
  ctx.fillStyle = '#7fd4e8';
  ctx.beginPath();
  ctx.ellipse(x, y, 13, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - 11, y); ctx.lineTo(x - 20, y - 7); ctx.lineTo(x - 20, y + 7);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#0d2233';
  ctx.beginPath(); ctx.arc(x + 7, y - 1.5, 1.8, 0, Math.PI * 2); ctx.fill();
}

function drawClock(ctx, state, pal) {
  const x = 24, y = 76;
  roundRect(ctx, x, y, 196, 44, 12);
  ctx.fillStyle = 'rgba(10,20,36,0.62)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(180,205,230,0.3)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Day arc with the sun/moon riding it.
  ctx.strokeStyle = 'rgba(255,217,122,0.55)';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(x + 34, y + 34, 21, Math.PI, 0); ctx.stroke();
  const a = Math.PI - state.timeOfDay * Math.PI;
  const sx = x + 34 + Math.cos(a) * 21;
  const sy = y + 34 - Math.sin(a) * 21;
  ctx.fillStyle = state.timeOfDay > 0.8 ? '#f4f0dc' : '#ffd94d';
  ctx.beginPath(); ctx.arc(sx, sy, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#eaf2fa';
  ctx.font = `700 19px ${FONT}`;
  ctx.fillText(clockLabel(state.timeOfDay), x + 66, y + 17);
  ctx.fillStyle = '#a9c6de';
  ctx.font = `600 14.5px ${FONT}`;
  ctx.fillText(`Day ${state.day} · ${phaseName(state.timeOfDay)}`, x + 66, y + 36);
  void pal;
}

function drawQuest(ctx, state) {
  const q = state.quest;
  const w = 330, x = W - w - 18, y = 66;
  roundRect(ctx, x, y, w, 52, 12);
  ctx.fillStyle = 'rgba(10,20,36,0.62)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,120,0.45)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#ffd97a';
  ctx.font = `700 14px ${FONT}`;
  ctx.fillText('MARKET ORDER', x + 14, y + 16);
  ctx.fillStyle = '#eaf2fa';
  ctx.font = `600 15.5px ${FONT}`;
  ctx.fillText(`${q.text}  ${Math.min(q.progress, q.target)}/${q.target}  (+${q.reward}c)`, x + 14, y + 37);
}

// Rank + next goal, stacked under the clock so both arcs are always visible.
function drawRankChip(ctx, state) {
  const rank = rankOf(state);
  const x = 24, y = 128;
  roundRect(ctx, x, y, 196, 40, 12);
  ctx.fillStyle = 'rgba(10,20,36,0.62)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,120,0.4)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#ffd97a';
  ctx.font = `700 15px ${FONT}`;
  ctx.fillText(`★ ${rank.title}`, x + 12, y + 15);
  ctx.fillStyle = '#a9c6de';
  ctx.font = `600 12.5px ${FONT}`;
  ctx.fillText(rank.nextTitle
    ? `${rank.toNext} pts to ${rank.nextTitle}`
    : 'Top of the pier. Legend status.', x + 12, y + 32);
}

// Bite forecast: honest interest, never a countdown. It blends how long the
// bait has soaked with how close the shadow has drifted, and names only the
// shadow's size — the species stays a surprise until the plunge.
export function drawBiteForecast(ctx, state) {
  const w = 440, x = (W - w) / 2, y = H - 122;
  // Strike window: the real remaining hook time as a draining bar, so the
  // judgement is seen, never guessed.
  if (state.phase === 'bite') {
    const left = Math.max(0, Math.min(1,
      state.biteTimer / Math.max(0.1, state.biteWindow || 1.15)));
    roundRect(ctx, x, y, w, 52, 14);
    ctx.fillStyle = 'rgba(40,16,8,0.85)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,150,80,0.95)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffd94d';
    ctx.font = `800 20px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('⚡ STRIKE NOW!  Click / SPACE', W / 2, y + 20);
    ctx.textAlign = 'left';
    roundRect(ctx, x + 16, y + 32, w - 32, 12, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fill();
    if (left > 0.01) {
      roundRect(ctx, x + 16, y + 32, (w - 32) * left, 12, 6);
      ctx.fillStyle = left > 0.45 ? '#ffd94d' : '#ff7a4d';
      ctx.fill();
    }
    return;
  }
  const total = Math.max(0.1, state.waitTotal || 1);
  const soaked = Math.min(1, Math.max(0, 1 - state.waitTimer / total));
  const a = state.approacher;
  const b = state.bobber;
  const prox = a && b
    ? 1 - Math.min(1, Math.abs(a.x - b.x) / 320) : 0;
  const sizeScore = a ? Math.min(1, a.len / 190) : 0;
  // Deliberately fuzzy: a forecast, never a countdown timer in disguise.
  const interest = Math.min(0.95, soaked * 0.5 + prox * 0.3 + sizeScore * 0.2);
  const stage = interest < 0.35 ? 'The water is quiet…'
    : interest < 0.65 ? 'A shadow is circling'
      : interest < 0.88 ? 'It is closing in…'
        : 'Get ready — any moment!';
  const size = !a ? '' : a.len < 105 ? 'small shadow'
    : a.len < 145 ? 'medium shadow' : 'large shadow';
  roundRect(ctx, x, y, w, 52, 14);
  ctx.fillStyle = 'rgba(8,16,30,0.72)';
  ctx.fill();
  ctx.strokeStyle = interest >= 0.88
    ? 'rgba(255,217,122,0.85)' : 'rgba(180,205,230,0.35)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#a9c6de';
  ctx.font = `700 12.5px ${FONT}`;
  ctx.fillText('BITE FORECAST', x + 16, y + 16);
  ctx.fillStyle = interest >= 0.88 ? '#ffd97a' : '#eaf2fa';
  ctx.font = `700 15.5px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(size ? `${size} · ${stage}` : stage, x + w - 16, y + 16);
  ctx.textAlign = 'left';
  roundRect(ctx, x + 16, y + 28, w - 32, 12, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fill();
  ctx.fillStyle = cachedGradient(`forecast|${x}|${w}`, () => {
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, '#3fa7d6');
    g.addColorStop(0.7, '#7fe0a8');
    g.addColorStop(1, '#ffd94d');
    return g;
  });
  if (interest > 0.02) {
    roundRect(ctx, x + 16, y + 28, (w - 32) * interest, 12, 6);
    ctx.fill();
  }
}

// Depth ruler on the right edge: the spot's true depth in metres, with a
// live marker for the bobber, the approaching shadow or the fighting fish.
export function drawDepthRuler(ctx, state) {
  const spot = SPOTS[state.spotIndex];
  const maxM = Math.round(spot.depth * 9.4); // reeds 4m · pier 6m · channel 8m
  const x = W - 46, top = WATER_Y + 6, bottom = H - 88;
  const yOf = (m) => top + (Math.min(maxM, Math.max(0, m)) / maxM) * (bottom - top);
  roundRect(ctx, x - 8, top - 30, 46, bottom - top + 44, 12);
  ctx.fillStyle = 'rgba(8,16,30,0.55)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(180,205,230,0.28)';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.fillStyle = '#a9c6de';
  ctx.font = `700 11px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('DEPTH', x + 15, top - 18);
  ctx.font = `600 11.5px ${FONT}`;
  for (let m = 0; m <= maxM; m++) {
    const y = yOf(m);
    ctx.strokeStyle = 'rgba(234,242,250,0.5)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (m % 2 === 0 ? 12 : 7), y);
    ctx.stroke();
    if (m % 2 === 0) ctx.fillText(`${m}m`, x + 24, y + 1);
  }
  // Where the action is, in metres below the surface.
  let markM = null;
  let markLabel = '';
  if (state.phase === 'fighting' && state.fight) {
    markM = ((state.fight.fishY - WATER_Y) / (H - WATER_Y)) * maxM;
    markLabel = 'fish';
  } else if ((state.phase === 'waiting' || state.phase === 'bite') && state.approacher) {
    markM = ((state.approacher.y - WATER_Y) / (H - WATER_Y)) * maxM;
    markLabel = 'shadow';
  } else if (state.phase === 'aim' || state.phase === 'charging') {
    markM = maxM * (0.3 + 0.6 * (state.phase === 'charging' ? state.power : 0.35));
    markLabel = 'cast';
  }
  if (markM !== null) {
    const y = yOf(markM);
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.moveTo(x - 4, y);
    ctx.lineTo(x - 14, y - 6);
    ctx.lineTo(x - 14, y + 6);
    ctx.closePath();
    ctx.fill();
    ctx.font = `700 11px ${FONT}`;
    ctx.fillText(markLabel, x + 15, bottom + 12);
  }
  ctx.textAlign = 'left';
}

function drawToast(ctx, state) {
  const text = state.toast.text;
  ctx.font = `700 21px ${FONT}`;
  const w = measureCached(ctx, text) + 44;
  const x = (W - w) / 2, y = 128;
  roundRect(ctx, x, y, w, 44, 22);
  ctx.fillStyle = 'rgba(10,20,36,0.82)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,120,0.6)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#ffe9b0';
  ctx.textAlign = 'center';
  ctx.fillText(text, W / 2, y + 23);
  ctx.textAlign = 'left';
}

export function drawHint(ctx, text) {
  if (!text) return;
  ctx.font = `600 18px ${FONT}`;
  const w = measureCached(ctx, text) + 40;
  const x = (W - w) / 2, y = H - 52;
  roundRect(ctx, x, y, w, 38, 19);
  ctx.fillStyle = 'rgba(8,16,30,0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(180,205,230,0.35)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#eaf2fa';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, W / 2, y + 20);
  ctx.textAlign = 'left';
}

// Cast power: a vertical gauge beside the angler with a sweet-spot band.
export function drawPowerMeter(ctx, power) {
  const x = 392, y = 210, w = 20, h = 190;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = 'rgba(10,20,36,0.7)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(180,205,230,0.45)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Sweet band: far enough for the good fish, short of the snags.
  ctx.fillStyle = 'rgba(110,230,160,0.5)';
  ctx.fillRect(x + 3, y + h * (1 - 0.92), w - 6, h * 0.3);
  const fillH = h * Math.min(1, power);
  ctx.fillStyle = cachedGradient(`power|${y}|${h}`, () => {
    const g = ctx.createLinearGradient(0, y + h, 0, y);
    g.addColorStop(0, '#3fa7d6');
    g.addColorStop(0.65, '#ffd94d');
    g.addColorStop(1, '#e8543d');
    return g;
  });
  roundRect(ctx, x + 3, y + h - fillH, w - 6, fillH, 7);
  ctx.fill();
  ctx.fillStyle = '#eaf2fa';
  ctx.font = `700 14px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('CAST', x + w / 2, y - 14);
  ctx.textAlign = 'left';
}

// The fight meter: chunky, low on screen, safe band 25-75 marked, surge
// flashing. The scale is the real snap line (100 + 4 per silk-line level),
// so an upgraded line visibly buys headroom instead of lying about it.
export function drawTensionMeter(ctx, fight, time, lineLevel = 0, state = null) {
  const snapLine = 100 + lineLevel * 4;
  const w = 640, h = 34, x = (W - w) / 2, y = H - 108;
  ctx.fillStyle = '#eaf2fa';
  ctx.font = `700 16px ${FONT}`;
  ctx.textAlign = 'center';
  const slackDanger = fight.tension < 7 && fight.mode !== 'tired';
  const label = fight.surgeWarn > 0 ? '⚠ IT IS ABOUT TO RUN — LET GO!'
    : fight.surging ? 'IT RUNS! EASE OFF!'
    : fight.tension > snapLine ? '⚠ LINE SINGING — RELEASE NOW!'
    : slackDanger ? 'TOO SLACK — REEL, OR IT SHAKES FREE!'
    : fight.mode === 'tired' ? 'IT IS TIRED — REEL NOW, STEADY!'
    : 'LINE TENSION — hold to reel, release on the run';
  ctx.fillStyle = (fight.surgeWarn > 0 && Math.sin(time * 14) > 0) || fight.surging
    || fight.tension > snapLine || (slackDanger && Math.sin(time * 10) > 0)
    ? '#ff9a7a' : '#eaf2fa';
  ctx.fillText(label, W / 2, y - 30);
  ctx.textAlign = 'left';
  roundRect(ctx, x - 4, y - 4, w + 8, h + 8, 14);
  ctx.fillStyle = 'rgba(8,16,30,0.78)';
  ctx.fill();
  // Zones: slack (fish recovers), safe band, danger, snap headroom.
  const zone = (from, to, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x + (from / snapLine) * w, y, ((to - from) / snapLine) * w, h);
  };
  zone(0, 25, 'rgba(90,140,190,0.55)');
  zone(25, 75, 'rgba(80,200,130,0.55)');
  zone(75, 92, 'rgba(240,180,60,0.6)');
  zone(92, snapLine, 'rgba(232,72,45,0.75)');
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  for (const v of [25, 75, 92]) {
    ctx.beginPath();
    ctx.moveTo(x + (v / snapLine) * w, y);
    ctx.lineTo(x + (v / snapLine) * w, y + h);
    ctx.stroke();
  }
  // Needle, clamped to the true scale; past the snap line it pulses red.
  const nx = x + (Math.min(snapLine, fight.tension) / snapLine) * w;
  ctx.fillStyle = fight.tension > snapLine && Math.sin(time * 18) > 0 ? '#ff5a3d' : '#ffffff';
  ctx.beginPath();
  ctx.moveTo(nx, y - 9); ctx.lineTo(nx - 8, y - 20); ctx.lineTo(nx + 8, y - 20);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(nx - 2.2, y - 4, 4.4, h + 8);
  ctx.font = `600 13px ${FONT}`;
  ctx.fillStyle = 'rgba(234,242,250,0.85)';
  ctx.fillText('slack', x + 8, y + h / 2 + 1);
  ctx.fillText('safe', x + w * 0.46, y + h / 2 + 1);
  ctx.fillText('SNAP', x + w - 46, y + h / 2 + 1);
  // Distance-to-pier bar above the tension meter.
  const dy = y - 62;
  ctx.fillStyle = 'rgba(8,16,30,0.7)';
  roundRect(ctx, x, dy, w, 13, 7);
  ctx.fill();
  ctx.fillStyle = '#7fd4e8';
  roundRect(ctx, x + 2, dy + 2, (w - 4) * (1 - fight.distance), 9, 5);
  ctx.fill();
  ctx.fillStyle = '#eaf2fa';
  ctx.font = `600 13.5px ${FONT}`;
  const gradeTag = fight.hookGrade === 'perfect' ? ' · ★ PERFECT HOOK'
    : fight.hookGrade === 'good' ? ' · good hook' : '';
  ctx.fillText(`🐟 ${fight.species.name} · ${Math.max(0, fight.distance * 42).toFixed(0)} m out${gradeTag}`, x, dy - 8);
  // Control + stamina: who is winning, at a glance. Control blends keeping
  // the needle safe, wearing the fish down and closing the distance; the
  // stamina bar shows exactly when the tired windows will lengthen.
  const t = fight.tension;
  const safeScore = t < 25 ? (t / 25) * 0.6
    : t <= 75 ? 0.75 + 0.25 * (1 - Math.abs(t - 50) / 25)
      : Math.max(0, 0.75 - (t - 75) / 40);
  const staminaLeft = fight.maxStamina > 0
    ? Math.min(1, Math.max(0, fight.stamina / fight.maxStamina)) : 0;
  const control = Math.round(100 * Math.min(1, Math.max(0,
    safeScore * 0.45 + (1 - staminaLeft) * 0.3 + (1 - fight.distance) * 0.25)));
  const cy = y + h + 12;
  const half = (w - 16) / 2;
  const miniBar = (bx, frac, color, text) => {
    roundRect(ctx, bx, cy, half, 17, 8);
    ctx.fillStyle = 'rgba(8,16,30,0.78)';
    ctx.fill();
    if (frac > 0.02) {
      ctx.fillStyle = color;
      roundRect(ctx, bx + 2, cy + 2, (half - 4) * Math.min(1, frac), 13, 6);
      ctx.fill();
    }
    ctx.font = `700 12.5px ${FONT}`;
    ctx.strokeStyle = 'rgba(6,14,24,0.65)';
    ctx.lineWidth = 3;
    ctx.strokeText(text, bx + 9, cy + 9);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, bx + 9, cy + 9);
  };
  miniBar(x, control / 100,
    control >= 65 ? '#7fe0a8' : control >= 40 ? '#ffd94d' : '#ff9a7a',
    `CONTROL ${control}%`);
  miniBar(x + half + 16, staminaLeft,
    fight.mode === 'tired' ? '#7fd4e8' : '#e88ca0',
    fight.mode === 'tired'
      ? `FISH STAMINA ${Math.round(staminaLeft * 100)}% · TIRED`
      : `FISH STAMINA ${Math.round(staminaLeft * 100)}%`);
  // Second row: your arms and the hook's grip — both readable at a glance.
  if (state) {
    const cy2 = cy + 21;
    const armMax = 100 + (state.upgrades?.rod || 0) * 25;
    const armFrac = Math.min(1, (state.anglerStamina ?? 100) / armMax);
    const risk = fight.escapeRisk || 0;
    const bar2 = (bx, frac, color, text) => {
      roundRect(ctx, bx, cy2, half, 17, 8);
      ctx.fillStyle = 'rgba(8,16,30,0.78)';
      ctx.fill();
      if (frac > 0.02) {
        ctx.fillStyle = color;
        roundRect(ctx, bx + 2, cy2 + 2, (half - 4) * Math.min(1, frac), 13, 6);
        ctx.fill();
      }
      ctx.font = `700 12.5px ${FONT}`;
      ctx.strokeStyle = 'rgba(6,14,24,0.65)';
      ctx.lineWidth = 3;
      ctx.strokeText(text, bx + 9, cy2 + 9);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(text, bx + 9, cy2 + 9);
    };
    bar2(x, armFrac, armFrac < 0.2 ? '#ff9a7a' : '#7fe0c8',
      `💪 YOUR STAMINA ${Math.round(armFrac * 100)}%${armFrac < 0.2 ? ' · REST!' : ''}`);
    bar2(x + half + 16, risk,
      risk > 0.55 ? '#ff5a3d' : risk > 0.25 ? '#ffb84d' : '#5a7a96',
      risk > 0.12 ? `⚠ ESCAPE RISK ${Math.round(risk * 100)}% — ease off!`
        : '🪝 HOOK SECURE');
  }
}

export function drawTitle(ctx, state, time) {
  ctx.fillStyle = 'rgba(6,12,24,0.34)';
  ctx.fillRect(0, 0, W, H);
  const cx = W / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,217,122,0.95)';
  ctx.font = `600 21px ${FONT}`;
  ctx.fillText('· THE NIGHT MARKET IS OPEN ·', cx, 128);
  ctx.font = `700 96px ${SERIF}`;
  // Lantern-glow title without a live shadowBlur: a warm glow sprite
  // behind, then the letters stacked in fading amber offsets.
  drawGlow(ctx, cx, 196, 330, '232,161,61', 0.34, 92);
  for (const [dx, dy, alpha] of [[0, 5, 0.20], [0, 3, 0.28], [0, 1.5, 0.36]]) {
    ctx.fillStyle = `rgba(232,161,61,${alpha})`;
    ctx.fillText('Lantern Tide', cx + dx, 224 + dy);
  }
  ctx.fillStyle = '#fff6e0';
  ctx.fillText('Lantern Tide', cx, 224);
  ctx.font = `italic 600 26px ${SERIF}`;
  ctx.fillStyle = '#cfe6f5';
  ctx.fillText('Read the water. Bring home a story.', cx, 268);
  const lines = [
    '① HOLD to charge — release to cast far',
    '② STRIKE when the bobber plunges and glows',
    '③ HOLD to reel — let go when it runs!',
    'Sell at the market (B) · log (L) · spots (1·2·3) · bait (Q) · 🌍 world (V): Asia/Europe/Americas/Africa',
  ];
  ctx.font = `700 23px ${FONT}`;
  lines.forEach((line, i) => {
    ctx.fillStyle = i < 3 ? 'rgba(255,233,176,0.97)' : 'rgba(234,242,250,0.85)';
    ctx.font = i < 3 ? `700 23px ${FONT}` : `600 17px ${FONT}`;
    ctx.fillText(line, cx, 424 + i * 38);
  });
  const pulse = 0.72 + Math.sin(time * 3.2) * 0.28;
  ctx.font = `700 27px ${FONT}`;
  ctx.fillStyle = `rgba(255,217,122,${pulse})`;
  ctx.fillText('— click or press SPACE to start the day —', cx, 592);
  ctx.textAlign = 'left';
  void state;
}

export function drawCatchCard(ctx, state, time) {
  const c = state.lastCatch;
  if (!c) return;
  const sp = c.species;
  const w = 760, h = 392, x = (W - w) / 2, y = 118;
  // Entrance: the card rises and settles like the fish was just lifted in.
  const age = state.landedAt === undefined ? 1 : Math.min(1, (time - state.landedAt) / 0.32);
  const ease = 1 - Math.pow(1 - age, 3);
  ctx.save();
  ctx.globalAlpha = ease;
  ctx.translate(0, (1 - ease) * 26);
  panel(ctx, x, y, w, h, 0.94);
  // The fish, large, swimming in its card.
  const swim = time * 5;
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 8, y + 8, 408, h - 16); ctx.clip();
  drawGlow(ctx, x + 212, y + 196, 205,
    sp.rarity >= 4 ? '255,217,122' : '127,212,232', sp.rarity >= 4 ? 0.34 : 0.22);
  ctx.restore();
  drawFish(ctx, sp, x + 226, y + 200 + Math.sin(time * 1.8) * 7, 248, 1, swim, 1, c.seed);
  // Text stack.
  const tx = x + 440;
  ctx.textBaseline = 'middle';
  if (c.isNewSpecies) badge(ctx, tx, y + 52, sp.scene ? `🌍 NEW ${sp.scene.toUpperCase()} SIGNATURE!` : 'NEW SPECIES!', '#e8543d');
  else if (sp.scene) badge(ctx, tx, y + 52, `🌍 ${sp.scene.toUpperCase()} SIGNATURE`, '#2e7d6b');
  else if (c.isRecord) badge(ctx, tx, y + 52, 'NEW RECORD!', '#e8a13d');
  else {
    ctx.fillStyle = '#a9c6de';
    ctx.font = `700 16px ${FONT}`;
    ctx.fillText('CAUGHT!', tx, y + 52);
  }
  ctx.fillStyle = '#fff6e0';
  ctx.font = `700 44px ${SERIF}`;
  ctx.fillText(sp.name, tx, y + 98);
  ctx.fillStyle = '#ffd97a';
  ctx.font = `700 25px ${FONT}`;
  ctx.fillText(rarityStars(sp.rarity), tx, y + 140);
  ctx.fillStyle = '#eaf2fa';
  ctx.font = `600 22px ${FONT}`;
  const gradeText = c.hookGrade === 'perfect' ? ' · ★ PERFECT HOOK'
    : c.hookGrade === 'good' ? ' · good hook'
      : c.hookGrade === 'late' ? ' · late hook' : '';
  ctx.fillText(`${c.kg.toFixed(2)} kg${gradeText}`, tx, y + 178);
  drawCoin(ctx, tx + 12, y + 216, 12);
  ctx.fillStyle = '#ffd97a';
  ctx.font = `700 24px ${FONT}`;
  ctx.fillText(c.autoSoldFor
    ? `creel FULL (${state.creelCap}) — auto-sold 80% for ${c.autoSoldFor}c · B sell/upgrade storage`
    : `${c.value} coins at market · ${sp.rarity}★ × ${c.kg.toFixed(2)} kg`, tx + 32, y + 217);
  ctx.fillStyle = '#b9d2e6';
  ctx.font = `italic 500 17.5px ${SERIF}`;
  wrapText(ctx, sp.note, tx, y + 262, w - 472, 24);
  ctx.fillStyle = '#8fb3cc';
  ctx.font = `600 16.5px ${FONT}`;
  ctx.fillText(`Catch #${state.dayCaught} today · creel ${state.creel.length}/${state.creelCap}`
    + (c.streak >= 2 ? ` · 🔥 streak x${c.streak} (+${c.streakBonus}c)` : ''), tx, y + h - 58);
  ctx.fillStyle = 'rgba(255,217,122,0.95)';
  ctx.font = `700 18px ${FONT}`;
  const creelWorth = state.creel.reduce((s, f) => s + f.value, 0);
  ctx.fillText(c.soldNow ? `Sold for ${c.soldNow}c · Click / SPACE — cast again`
    : state.coins + creelWorth >= 1000 && state.totalCaught <= 3
    ? 'S sell now · Click keep in creel · B shop'
    : 'S sell now · Click / SPACE keep in creel', tx, y + h - 28);
  ctx.restore();
}

// Text measurement is layout work; badge widths and wrapped lines are
// pure functions of (font, text, width), so cache them instead of
// re-measuring the same strings every frame.
const measureCache = new Map();
function measureCached(ctx, text) {
  const key = `${ctx.font}|${text}`;
  let w = measureCache.get(key);
  if (w === undefined) {
    w = ctx.measureText(text).width;
    if (measureCache.size > 128) measureCache.clear();
    measureCache.set(key, w);
  }
  return w;
}

function badge(ctx, x, y, text, color) {
  ctx.font = `700 16px ${FONT}`;
  const w = measureCached(ctx, text) + 26;
  roundRect(ctx, x, y - 15, w, 30, 15);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.fillStyle = '#fff8ea';
  ctx.textAlign = 'center';
  ctx.fillText(text, x + w / 2, y + 1);
  ctx.textAlign = 'left';
}

const wrapCache = new Map();
export function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const key = `${ctx.font}|${maxWidth}|${text}`;
  let lines = wrapCache.get(key);
  if (!lines) {
    lines = [];
    let line = '';
    for (const word of text.split(' ')) {
      const test = line ? line + ' ' + word : word;
      if (measureCached(ctx, test) > maxWidth && line) {
        lines.push(line);
        line = word;
      } else line = test;
    }
    if (line) lines.push(line);
    if (wrapCache.size > 64) wrapCache.clear();
    wrapCache.set(key, lines);
  }
  let yy = y;
  for (const line of lines) {
    ctx.fillText(line, x, yy);
    yy += lineHeight;
  }
  return lines.length ? yy - lineHeight : y;
}

// Shop geometry is fixed too; one shared set of rects, read-only.
const SHOP_BUTTONS = (() => {
  const btns = [];
  UPGRADES.forEach((up, i) => {
    btns.push({ id: 'buy-' + up.id, x: 612, y: 192 + i * 70, w: 128, h: 42 });
  });
  BAITS.forEach((bait, i) => {
    if (i === 0) return;
    btns.push({ id: 'buy-bait-' + bait.id, x: 612, y: 192 + (UPGRADES.length + i - 1) * 70, w: 128, h: 42 });
  });
  btns.push({ id: 'sell-all', x: 828, y: 404, w: 300, h: 54 });
  btns.push({ id: 'close-shop', x: 1128, y: 96, w: 44, h: 44 });
  return btns;
})();
const SHOP_BUTTONS_BY_ID = Object.fromEntries(SHOP_BUTTONS.map((b) => [b.id, b]));
export function shopButtons(state) {
  void state;
  return SHOP_BUTTONS;
}

// Shop/log fish are icons, not actors: the same species at the same size
// swimming in place. Cache each as a sprite per quantised swim phase
// (12 poses per stroke) instead of repainting pattern, clips and shading
// for every icon every frame. The catch-card hero fish stays live.
const fishIconSprites = new Map();
function drawFishIconCached(ctx, sp, x, y, len, swim, seed, alpha = 1) {
  const phase = ((Math.round(swim / (Math.PI * 2) * 12) % 12) + 12) % 12;
  const key = `${sp.id}|${sp.pattern}|${sp.colors.back}|${len}|${phase}|${seed}`;
  let sprite = fishIconSprites.get(key);
  if (!sprite) {
    const padX = Math.ceil(len * 0.95), padY = Math.ceil(len * 0.62);
    const canvas = makeCanvas(padX * 2, padY * 2);
    drawFish(canvas.getContext('2d'), sp, padX, padY, len, 1,
      phase / 12 * Math.PI * 2, 1, seed);
    sprite = { canvas, padX, padY };
    if (fishIconSprites.size > 160) fishIconSprites.clear();
    fishIconSprites.set(key, sprite);
  }
  if (alpha !== 1) {
    const prev = ctx.globalAlpha;
    ctx.globalAlpha = prev * alpha;
    ctx.drawImage(sprite.canvas, x - sprite.padX, y - sprite.padY);
    ctx.globalAlpha = prev;
  } else {
    ctx.drawImage(sprite.canvas, x - sprite.padX, y - sprite.padY);
  }
}

export function drawShop(ctx, state, time) {
  dimAround(ctx, 96, 78, 1088, 564, 0.45);
  panel(ctx, 96, 78, 1088, 564, 0.95);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff6e0';
  ctx.font = `700 40px ${SERIF}`;
  ctx.fillText('🏮 Night Market', 140, 126);
  ctx.fillStyle = '#a9c6de';
  ctx.font = `600 17px ${FONT}`;
  ctx.fillText('Sell the day, buy a better tomorrow. Prices are honest; the fish are not.', 140, 162);
  drawCoin(ctx, 1010, 124, 13);
  ctx.fillStyle = '#ffd97a';
  ctx.font = `700 27px ${FONT}`;
  ctx.fillText(String(state.coins), 1032, 125);
  const byId = SHOP_BUTTONS_BY_ID;
  drawButton(ctx, byId['close-shop'], '✕', { fontSize: 20 });
  // Left column: gear.
  const rows = [
    ...UPGRADES.map((up) => ({ kind: 'upgrade', up })),
    ...BAITS.slice(1).map((bait) => ({ kind: 'bait', bait })),
  ];
  rows.forEach((row, i) => {
    const y = 192 + i * 70;
    roundRect(ctx, 140, y - 8, 616, 62, 14);
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(180,205,230,0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();
    if (row.kind === 'upgrade') {
      const up = row.up;
      const level = state.upgrades[up.id];
      ctx.fillStyle = '#eaf2fa';
      ctx.font = `700 21px ${FONT}`;
      const tierName = up.tiers ? up.tiers[level].name : up.name;
      ctx.fillText(tierName, 164, y + 10);
      const nameW = measureCached(ctx, tierName);
      ctx.fillStyle = '#ffd97a';
      ctx.font = `700 16px ${FONT}`;
      ctx.fillText('●'.repeat(level) + '○'.repeat(up.max - level), 178 + nameW, y + 10);
      ctx.fillStyle = '#a9c6de';
      ctx.font = `500 15.5px ${FONT}`;
      ctx.fillText(up.tiers && level < up.max
        ? `Next: ${up.tiers[level + 1].name} — ${up.tiers[level + 1].trait}`
        : up.blurb, 164, y + 36);
      const btn = byId['buy-' + up.id];
      if (level >= up.max) drawButton(ctx, btn, 'MAX', { disabled: true });
      else {
        const price = up.prices[level];
        drawButton(ctx, btn, `${price}c`, { disabled: state.coins < price, active: state.coins >= price });
      }
    } else {
      const bait = row.bait;
      const owned = state.ownedBaits.includes(bait.id);
      ctx.fillStyle = '#eaf2fa';
      ctx.font = `700 21px ${FONT}`;
      ctx.fillText(bait.name, 164, y + 10);
      ctx.fillStyle = '#a9c6de';
      ctx.font = `500 15.5px ${FONT}`;
      ctx.fillText(bait.blurb, 164, y + 36);
      const btn = byId['buy-bait-' + bait.id];
      if (owned) drawButton(ctx, btn, 'OWNED', { disabled: true });
      else drawButton(ctx, btn, `${bait.price}c`, { disabled: state.coins < bait.price, active: state.coins >= bait.price });
    }
  });
  // Right column: the day's ledger — what today was worth.
  const lx = 828;
  ctx.fillStyle = '#fff6e0';
  ctx.font = `700 25px ${SERIF}`;
  ctx.fillText("Today's ledger", lx, 196);
  const creelValue = state.creel.reduce((s, f) => s + f.value, 0);
  const best = state.creel.reduce((m, f) => (f.value > (m?.value || 0) ? f : m), null);
  const ledger = [
    ['Fish caught today', String(state.dayCaught)],
    ['In the creel', `${state.creel.length}/${state.creelCap}`],
    ['Creel worth', `${creelValue} coins`],
    ['Earned today', `${state.dayEarned} coins`],
    ['Best in creel', best ? `${best.species.name} · ${best.value}c` : '—'],
    ['Species in log', `${Object.keys(state.log).length}/${SPECIES.length}`],
  ];
  ledger.forEach(([k, v], i) => {
    const y = 230 + i * 28;
    ctx.fillStyle = '#a9c6de';
    ctx.font = `600 16.5px ${FONT}`;
    ctx.fillText(k, lx, y);
    ctx.fillStyle = '#eaf2fa';
    ctx.font = `700 16.5px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(v, lx + 300, y);
    ctx.textAlign = 'left';
  });
  // Creel contents as little fish, so the ledger is illustrated too.
  state.creel.slice(0, 8).forEach((f, i) => {
    const fx = lx + 34 + (i % 4) * 74;
    const fy = 492 + Math.floor(i / 4) * 50;
    drawFishIconCached(ctx, f.species, fx, fy, 58, time * 4 + i * 1.7, f.seed);
  });
  const sell = byId['sell-all'];
  drawButton(ctx, sell, creelValue > 0 ? `Sell all for ${creelValue}c` : 'Creel is empty', {
    disabled: creelValue === 0, active: creelValue > 0, fontSize: 20,
  });
  ctx.fillStyle = '#8fb3cc';
  ctx.font = `600 15.5px ${FONT}`;
  ctx.fillText('B / Esc — back to the water', lx, 592);
}

export function drawLog(ctx, state, time) {
  dimAround(ctx, 96, 78, 1088, 564, 0.45);
  panel(ctx, 96, 78, 1088, 564, 0.95);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff6e0';
  ctx.font = `700 40px ${SERIF}`;
  ctx.fillText('📖 Angler’s Log', 140, 126);
  ctx.fillStyle = '#a9c6de';
  ctx.font = `600 17px ${FONT}`;
  const found = Object.keys(state.log).length;
  const sigFound = SPECIES.filter((sp) => sp.scene && state.log[sp.id]).length;
  ctx.fillText(`${found} of ${SPECIES.length} species met · 🌍 regional signatures ${sigFound}/4. The rest are still out there.`, 140, 162);
  const rank = rankOf(state);
  ctx.fillStyle = '#ffd97a';
  ctx.font = `700 16px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(`★ ${rank.title} · ${state.totalCaught} landed`
    + (rank.nextTitle ? ` · ${rank.toNext} pts to ${rank.nextTitle}` : ''),
  1108, 162);
  ctx.textAlign = 'left';
  drawButton(ctx, { x: 1128, y: 96, w: 44, h: 44 }, '✕', { fontSize: 20 });
  const cols = 4;
  SPECIES.forEach((sp, i) => {
    const col = i % cols, row = Math.floor(i / cols);
    const x = 140 + col * 262, y = 188 + row * 106;
    const entry = state.log[sp.id];
    roundRect(ctx, x, y, 246, 96, 14);
    ctx.fillStyle = entry ? 'rgba(127,212,232,0.09)' : 'rgba(255,255,255,0.03)';
    ctx.fill();
    ctx.strokeStyle = entry && sp.rarity >= 4 ? 'rgba(255,217,122,0.65)' : 'rgba(180,205,230,0.2)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    if (entry) {
      drawFishIconCached(ctx, sp, x + 123, y + 34, 128, time * 4 + i, i + 3);
      ctx.fillStyle = '#eaf2fa';
      ctx.font = `700 16.5px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText((sp.scene ? '🌍 ' : '') + sp.name, x + 123, y + 68);
      ctx.fillStyle = '#ffd97a';
      ctx.font = `600 13.5px ${FONT}`;
      ctx.fillText(`${rarityStars(sp.rarity)}  ×${entry.count} · best ${entry.bestKg.toFixed(2)} kg`
        + (sp.scene ? ` · ${sp.scene}` : ''), x + 123, y + 86);
      ctx.textAlign = 'left';
    } else {
      // A silhouette and a hint: the log is a treasure map.
      drawFishIconCached(ctx, { ...sp, pattern: 'none', colors: { back: '#22344c', belly: '#22344c', fin: '#22344c', mark: '#22344c' } },
        x + 123, y + 34, 128, time * 3 + i, i + 3, 0.9);
      ctx.fillStyle = '#7e97ad';
      ctx.font = `700 16.5px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(sp.scene ? `🌍 ${sp.scene} signature` : '? ? ?', x + 123, y + 68);
      ctx.font = `600 13.5px ${FONT}`;
      const spotNames = sp.spots.map((id) => SPOTS.find((s) => s.id === id).name.split(' ')[0]).join(' · ');
      ctx.fillText(`${rarityStars(sp.rarity)}  ${spotNames}`, x + 123, y + 86);
      ctx.textAlign = 'left';
    }
  });
  ctx.fillStyle = '#8fb3cc';
  ctx.font = `600 15.5px ${FONT}`;
  ctx.fillText('L / Esc — back to the water', 140, 616);
}

export function drawDayEnd(ctx, state) {
  dimAround(ctx, 340, 130, 600, 440, 0.55);
  panel(ctx, 340, 130, 600, 440, 0.96);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff6e0';
  ctx.font = `700 46px ${SERIF}`;
  ctx.fillText(`Day ${state.day} is done`, W / 2, 196);
  ctx.font = `italic 600 20px ${SERIF}`;
  ctx.fillStyle = '#b9d2e6';
  ctx.fillText('The lanterns go out one by one. The river keeps the rest.', W / 2, 238);
  const rows = [
    ['Fish caught', String(state.dayCaught)],
    ['Coins earned', `${state.dayEarned}c`],
    ['Best catch', state.dayBest ? `${state.dayBest.species.name} (${state.dayBest.kg.toFixed(2)} kg)` : '—'],
    ['Species in log', `${Object.keys(state.log).length}/${SPECIES.length}`],
    ['Angler rank', `★ ${rankOf(state).title}`],
    ['Purse', `${state.coins}c`],
  ];
  rows.forEach(([k, v], i) => {
    const y = 290 + i * 38;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#a9c6de';
    ctx.font = `600 19px ${FONT}`;
    ctx.fillText(k, 440, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#eaf2fa';
    ctx.font = `700 19px ${FONT}`;
    ctx.fillText(v, 840, y);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd97a';
  ctx.font = `700 22px ${FONT}`;
  ctx.fillText('Click / SPACE — start the next dawn', W / 2, 530);
  ctx.textAlign = 'left';
}
