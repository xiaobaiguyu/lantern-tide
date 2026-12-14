// render.js — the painted world: sky that turns from dawn to night, layered
// mountains and a pagoda silhouette, lantern strings over the pier, reeds and
// buoys per spot, and water you can see into — light rays, caustic shimmer,
// bubbles and a surface that ripples where things touch it.
//
// Frame budget: the still parts of the painting (sky gradient, far shore,
// water body, riverbed, pier furniture) are pre-rendered into offscreen
// layers keyed by a quantised time-of-day bucket and blitted; only the
// living parts (stars, clouds, glitter, weed, lantern sway…) are drawn
// per frame. Glows are sprites, lanterns are sprites, and the hundreds of
// tiny strokes (glitter, reflections) are batched by style bucket.

import { bucket, cachedGradient, clearBuckets, drawGlow, drawLayer, makeBuckets, makeCanvas } from './perf.js';

export const W = 1280;
export const H = 720;
export const WATER_Y = 322;

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a, b, t) {
  const ca = hexRgb(a), cb = hexRgb(b);
  return `rgb(${ca.map((v, i) => Math.round(v + (cb[i] - v) * t)).join(',')})`;
}

// Keyframes across the fishing day: dawn, morning, noon, afternoon, dusk, night.
const SKY_KEYS = [
  { t: 0.00, top: '#3a4a7a', mid: '#c96f4a', low: '#f2b879', water: '#2a5a72', deep: '#122e42', sun: '#ffd9a0', dark: 0.25 },
  { t: 0.18, top: '#5aa7d6', mid: '#a8d4ec', low: '#e8f4f8', water: '#2e7d9b', deep: '#14425e', sun: '#fff3c4', dark: 0 },
  { t: 0.42, top: '#3f96d4', mid: '#8ecfec', low: '#dff2f7', water: '#27809e', deep: '#123f5c', sun: '#fff8d6', dark: 0 },
  { t: 0.62, top: '#4a86c4', mid: '#a9c8e4', low: '#f4dfba', water: '#2a6d8c', deep: '#14384f', sun: '#ffe9b0', dark: 0.05 },
  { t: 0.78, top: '#3c3a6e', mid: '#b8546e', low: '#f29a5c', water: '#274b6e', deep: '#101f38', sun: '#ffb36b', dark: 0.35 },
  { t: 0.90, top: '#101a38', mid: '#24365e', low: '#3d4f7a', water: '#16324e', deep: '#081426', sun: '#f4f0dc', dark: 0.75 },
  { t: 1.00, top: '#0b142e', mid: '#1c2c50', low: '#31456e', water: '#122a44', deep: '#060f1e', sun: '#f4f0dc', dark: 0.85 },
];

// The palette is a pure function of time-of-day, which crawls (a six-minute
// day), so it is computed on a 1/256 grid and cached: one palette object
// per bucket, shared by the backdrop layer key and every per-frame draw.
const paletteCache = new Map();
export function paletteAt(timeOfDay) {
  const key = bucket(timeOfDay);
  let pal = paletteCache.get(key);
  if (pal) return pal;
  const tod = key / 256;
  let a = SKY_KEYS[0], b = SKY_KEYS[SKY_KEYS.length - 1];
  for (let i = 0; i < SKY_KEYS.length - 1; i++) {
    if (tod >= SKY_KEYS[i].t && tod <= SKY_KEYS[i + 1].t) {
      a = SKY_KEYS[i]; b = SKY_KEYS[i + 1]; break;
    }
  }
  const span = Math.max(0.0001, b.t - a.t);
  const t = Math.min(1, Math.max(0, (tod - a.t) / span));
  pal = { dark: a.dark + (b.dark - a.dark) * t, bucket: key };
  for (const k of ['top', 'mid', 'low', 'water', 'deep', 'sun']) pal[k] = mix(a[k], b[k], t);
  if (paletteCache.size > 300) paletteCache.clear();
  paletteCache.set(key, pal);
  return pal;
}

function hash(n) {
  const x = Math.sin(n * 91.7 + 47.3) * 24634.6;
  return x - Math.floor(x);
}

// The living scenery is seeded by hash() of fixed indices, so every
// star, sparkle, reflection dash and mote has the same layout constants
// every frame. They are computed once here instead of re-running
// hundreds of sin() hashes per frame; the values are identical, only
// the per-frame arithmetic (sin for twinkle/sway) remains.
const STAR_X = [], STAR_Y = [], STAR_S = [];
for (let i = 0; i < 110; i++) {
  STAR_X.push(hash(i * 3) * W);
  STAR_Y.push(hash(i * 7) * WATER_Y * 0.72);
  STAR_S.push(i % 9 === 0 ? 2.4 : 1.4);
}
const GLIT_DEPTH = [], GLIT_X0 = [], GLIT_LEN = [];
for (let i = 0; i < 110; i++) {
  const depthT = hash(i * 3);
  GLIT_DEPTH.push(depthT);
  GLIT_X0.push(hash(i * 11) * W);
  GLIT_LEN.push(6 + depthT * 30 * (0.5 + hash(i * 5)));
}
// Reflection dash jitter, indexed [string][lantern][segment].
const REFL_YJ = [], REFL_HALF = [];
for (let s = 0; s < 2; s++) {
  REFL_YJ.push([]); REFL_HALF.push([]);
  for (let i = 1; i < 9; i++) {
    const yj = [], half = [];
    for (let k = 0; k < 11; k++) {
      yj.push(hash(i * 31 + k * 7 + s) * 5);
      half.push(0.55 + hash(i * 17 + k * 3) * 0.7);
    }
    REFL_YJ[s].push(yj); REFL_HALF[s].push(half);
  }
}
const MOTE_X = [], MOTE_Y = [];
for (let i = 0; i < 26; i++) {
  MOTE_X.push(hash(i * 21) * W);
  MOTE_Y.push(150 + hash(i * 27) * 190);
}
const CLOUD_X = [], CLOUD_Y = [], CLOUD_S = [];
for (let i = 0; i < 6; i++) {
  CLOUD_X.push(hash(i * 13) * (W + 420));
  CLOUD_Y.push(44 + hash(i * 17) * 130);
  CLOUD_S.push(0.7 + hash(i * 19) * 0.9);
}
// Reusable style buckets for the batched scenery (see perf.js).
const starBuckets = makeBuckets(10); // alpha steps of 1/12, max ~0.75
const glitterBuckets = makeBuckets(40); // 10 alpha steps x 4 line widths
const reflectionBuckets = makeBuckets(128); // 2 colours x 16 alpha x 4 widths
const moteBuckets = makeBuckets(64); // alpha steps of 1/32, cores + halos

// The still sky: one gradient, painted into the backdrop layer.
function paintSkyBase(ctx, pal) {
  const grad = ctx.createLinearGradient(0, 0, 0, WATER_Y);
  grad.addColorStop(0, pal.top);
  grad.addColorStop(0.55, pal.mid);
  grad.addColorStop(1, pal.low);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, WATER_Y + 2);
}

// The living sky, drawn per frame over the backdrop: twinkling stars,
// the sun/moon on its arc, drifting clouds, birds.
export function drawSkyLife(ctx, pal, timeOfDay, time) {
  // Stars fade in with the dark, batched by quantised twinkle alpha
  // into reusable buckets (bucket index = alpha * 12).
  if (pal.dark > 0.15) {
    clearBuckets(starBuckets);
    for (let i = 0; i < 110; i++) {
      const tw = 0.5 + 0.5 * Math.sin(time * 2 + i * 1.7);
      const idx = Math.round((pal.dark - 0.1) * tw * 12);
      if (idx <= 0) continue;
      starBuckets[idx].push(STAR_X[i], STAR_Y[i], STAR_S[i]);
    }
    for (let idx = 1; idx < starBuckets.length; idx++) {
      const rects = starBuckets[idx];
      if (!rects.length) continue;
      ctx.fillStyle = `rgba(255,250,230,${idx / 12})`;
      ctx.beginPath();
      for (let j = 0; j < rects.length; j += 3) ctx.rect(rects[j], rects[j + 1], rects[j + 2], rects[j + 2]);
      ctx.fill();
    }
  }
  // Sun arcs across; after dusk the moon takes the same road.
  const isNight = timeOfDay > 0.82;
  const arc = isNight ? (timeOfDay - 0.82) / 0.18 : timeOfDay / 0.82;
  const sx = 140 + arc * (W - 280);
  const sy = WATER_Y - 46 - Math.sin(Math.min(1, arc) * Math.PI) * 196;
  drawGlow(ctx, sx, sy, isNight ? 90 : 150,
    isNight ? '244,240,220' : '255,220,150', isNight ? 0.5 : 0.65);
  ctx.fillStyle = pal.sun;
  ctx.beginPath(); ctx.arc(sx, sy, isNight ? 27 : 34, 0, Math.PI * 2); ctx.fill();
  if (isNight) {
    ctx.fillStyle = pal.top;
    ctx.beginPath(); ctx.arc(sx + 13, sy - 7, 23, 0, Math.PI * 2); ctx.fill();
  }
  // Drifting clouds, tinted by the hour: white noon, rose dusk, slate night.
  ctx.fillStyle = pal.dark > 0.55 ? 'rgba(34,46,78,0.5)'
    : pal.dark > 0.18 ? 'rgba(244,170,150,0.55)' : 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 6; i++) {
    const cx = ((CLOUD_X[i] + time * (5 + i * 1.6)) % (W + 420)) - 210;
    const cy = CLOUD_Y[i];
    const s = CLOUD_S[i];
    ctx.beginPath();
    ctx.ellipse(cx, cy, 74 * s, 17 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 42 * s, cy + 6 * s, 48 * s, 13 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 46 * s, cy + 5 * s, 54 * s, 14 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Birds by day, fireflies by night.
  if (pal.dark < 0.3) {
    ctx.strokeStyle = 'rgba(30,44,66,0.7)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const bx = ((time * 26 + i * 260) % (W + 160)) - 80;
      const by = 84 + i * 22 + Math.sin(time * 1.4 + i * 2) * 7;
      const flap = Math.sin(time * 7 + i * 1.3) * 5;
      ctx.beginPath();
      ctx.moveTo(bx - 10, by + flap);
      ctx.quadraticCurveTo(bx - 3, by - 4, bx, by);
      ctx.quadraticCurveTo(bx + 3, by - 4, bx + 10, by + flap);
      ctx.stroke();
    }
  }
}

function mountainLayer(ctx, baseY, amp, color, seed, time) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, WATER_Y);
  for (let x = 0; x <= W; x += 32) {
    const y = baseY - Math.abs(Math.sin(x * 0.004 + seed)) * amp - hash(Math.floor(x / 32) + seed * 10) * amp * 0.35;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, WATER_Y);
  ctx.closePath();
  ctx.fill();
  void time;
}

// The still far shore (hills, landmark masonry, tree line), painted into
// the backdrop layer. Twinkles, beacons, flames and the far boat are the
// living part, drawn per frame by drawFarShoreLife.
function paintFarShore(ctx, pal, sceneId = 'asia') {
  // Each horizon keeps its own hills: gold dunes, grey roofs, harbor haze.
  const hillFar = { asia: '#5a7a96', europe: '#6a7a96', americas: '#4a6a8a', africa: '#c8a86a' }[sceneId] || '#5a7a96';
  const hillNear = { asia: '#3d6178', europe: '#46586e', americas: '#2e4e6e', africa: '#a8824e' }[sceneId] || '#3d6178';
  mountainLayer(ctx, WATER_Y - 58, sceneId === 'africa' ? 52 : 118,
    mix(hillFar, '#141f38', pal.dark), 2.1, 0);
  mountainLayer(ctx, WATER_Y - 26, sceneId === 'africa' ? 30 : 74,
    mix(hillNear, '#0e1830', pal.dark), 5.7, 0);
  drawLandmark(ctx, pal, sceneId);
  // Tree line along the shore (acacias in Africa: flat crowns on thin trunks).
  ctx.fillStyle = mix(sceneId === 'africa' ? '#6a6e3a' : '#2e5a4c', '#0c1c22', pal.dark);
  for (let x = 330; x < W; x += 26) {
    const hgt = 22 + hash(x) * 30;
    if (sceneId === 'africa') {
      ctx.fillRect(x + 10, WATER_Y - hgt, 2.4, hgt);
      ctx.beginPath();
      ctx.ellipse(x + 11, WATER_Y - hgt - 3, 17, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(x, WATER_Y + 2);
      ctx.lineTo(x + 11, WATER_Y - hgt);
      ctx.lineTo(x + 22, WATER_Y + 2);
      ctx.closePath(); ctx.fill();
    }
  }
}

// The living far shore: tower sparkle + beacon, statue torch, far boat.
export function drawFarShoreLife(ctx, pal, spotId, time, sceneId = 'asia') {
  if (sceneId === 'europe' && pal.dark > 0.2) {
    const px = 1058, base = WATER_Y, top = WATER_Y - 212;
    ctx.fillStyle = `rgba(255,196,96,${0.35 + pal.dark * 0.6})`;
    ctx.beginPath();
    for (let i = 0; i < 26; i++) {
      const tw = 0.5 + 0.5 * Math.sin(time * 3 + i * 2.3);
      if (tw > 0.55) ctx.rect(px - 44 + hash(i * 7) * 88,
        base - 190 + hash(i * 11) * 180, 2.6, 2.6);
    }
    ctx.fill();
    drawGlow(ctx, px, top, 42, '255,220,150', 0.85);
  } else if (sceneId === 'americas') {
    drawGlow(ctx, 1058 + 38, WATER_Y - 176, 46, '255,214,120', 0.95);
  }
  if (spotId === 'channel') {
    // Clipped at the waterline, exactly where the old paint order
    // (boat first, opaque water over its hull) used to cut it.
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, WATER_Y + 1); ctx.clip();
    drawFarBoat(ctx, pal, time);
    ctx.restore();
  }
}

// Original landmark silhouettes, one per world scene, lit as dark falls.
function drawLandmark(ctx, pal, sceneId) {
  const ink = mix('#2c4a5e', '#0a1226', pal.dark);
  const lit = `rgba(255,196,96,${0.35 + pal.dark * 0.6})`;
  ctx.fillStyle = ink;
  if (sceneId === 'europe') {
    // Iron lattice tower: four legs, two decks, a spire, sparkle at night.
    const px = 1058, base = WATER_Y, top = WATER_Y - 212;
    ctx.strokeStyle = ink; ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(px - 62, base); ctx.quadraticCurveTo(px - 26, base - 110, px - 7, top + 34);
    ctx.moveTo(px + 62, base); ctx.quadraticCurveTo(px + 26, base - 110, px + 7, top + 34);
    ctx.stroke();
    ctx.lineWidth = 3;
    for (let i = 0; i < 5; i++) {
      const y = base - 34 - i * 36, half = 52 - i * 9;
      ctx.beginPath(); ctx.moveTo(px - half, y); ctx.lineTo(px + half, y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px - half, y); ctx.lineTo(px + half - 9, y - 36); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px + half, y); ctx.lineTo(px - half + 9, y - 36); ctx.stroke();
    }
    ctx.fillRect(px - 30, base - 108, 60, 7);
    ctx.fillRect(px - 17, top + 30, 34, 7);
    ctx.fillRect(px - 2, top, 4, 34);
    // Sparkle + beacon are animated: drawFarShoreLife paints them.
    // Arched bridge to the left.
    ctx.strokeStyle = ink; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(560, WATER_Y - 16);
    ctx.quadraticCurveTo(720, WATER_Y - 58, 880, WATER_Y - 16); ctx.stroke();
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      const x = 600 + i * 48;
      ctx.beginPath(); ctx.moveTo(x, WATER_Y - 30 - Math.sin(i / 5 * Math.PI) * 18);
      ctx.lineTo(x, WATER_Y); ctx.stroke();
    }
  } else if (sceneId === 'americas') {
    // Harbor statue on her island, torch up; skyline behind.
    const px = 1058, base = WATER_Y;
    ctx.fillStyle = mix('#3d5a72', '#0d1830', pal.dark);
    for (let i = 0; i < 9; i++) {
      const bx = 560 + i * 52, bh = 54 + hash(i * 3) * 92;
      ctx.fillRect(bx, base - bh, 40, bh);
      if (pal.dark > 0.15) {
        ctx.fillStyle = lit;
        for (let wy = base - bh + 8; wy < base - 10; wy += 13) {
          for (let wx = bx + 6; wx < bx + 34; wx += 11) {
            if (hash(wx * 3 + wy) > 0.45) ctx.fillRect(wx, wy, 4.5, 6);
          }
        }
        ctx.fillStyle = mix('#3d5a72', '#0d1830', pal.dark);
      }
    }
    ctx.fillStyle = ink;
    ctx.beginPath(); // island + pedestal
    ctx.moveTo(px - 64, base); ctx.lineTo(px + 64, base);
    ctx.lineTo(px + 30, base - 26); ctx.lineTo(px - 30, base - 26);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(px - 15, base - 74, 30, 50);
    // Robed figure: crown spikes, raised torch arm, tablet arm.
    ctx.beginPath();
    ctx.moveTo(px - 15, base - 74); ctx.lineTo(px - 6, base - 138);
    ctx.lineTo(px + 7, base - 138); ctx.lineTo(px + 16, base - 74);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(px, base - 146, 9, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = ink;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(px + i * 5, base - 152);
      ctx.lineTo(px + i * 8, base - 166); ctx.stroke();
    }
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(px + 6, base - 130);
    ctx.lineTo(px + 34, base - 168); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px - 7, base - 126);
    ctx.lineTo(px - 26, base - 108); ctx.stroke();
    // Torch flame glow is animated: drawFarShoreLife paints it.
  } else if (sceneId === 'africa') {
    // Two pyramids and a sphinx-ish guardian, gold against the dusk.
    const sand = mix('#b08a4e', '#2a1e10', pal.dark);
    const sandDark = mix('#8a6a38', '#1c1408', pal.dark);
    const pyramid = (cx, half, hgt) => {
      ctx.fillStyle = sand;
      ctx.beginPath();
      ctx.moveTo(cx - half, WATER_Y); ctx.lineTo(cx, WATER_Y - hgt);
      ctx.lineTo(cx, WATER_Y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = sandDark;
      ctx.beginPath();
      ctx.moveTo(cx, WATER_Y - hgt); ctx.lineTo(cx + half, WATER_Y);
      ctx.lineTo(cx, WATER_Y); ctx.closePath(); ctx.fill();
    };
    pyramid(1010, 150, 168);
    pyramid(1178, 96, 104);
    pyramid(856, 64, 66);
    ctx.fillStyle = sandDark; // guardian silhouette
    ctx.fillRect(700, WATER_Y - 26, 74, 26);
    ctx.beginPath(); ctx.arc(712, WATER_Y - 38, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(698, WATER_Y - 58, 28, 16);
    // Palm silhouettes.
    ctx.strokeStyle = mix('#4a5a2e', '#0c1408', pal.dark);
    ctx.lineWidth = 4;
    for (const px of [520, 612, 1246]) {
      ctx.beginPath(); ctx.moveTo(px, WATER_Y);
      ctx.quadraticCurveTo(px + 8, WATER_Y - 52, px + 18, WATER_Y - 84); ctx.stroke();
      ctx.lineWidth = 3;
      for (let i = 0; i < 6; i++) {
        const a = -0.4 - i * 0.42;
        ctx.beginPath(); ctx.moveTo(px + 18, WATER_Y - 84);
        ctx.quadraticCurveTo(px + 18 + Math.cos(a) * 30, WATER_Y - 84 + Math.sin(a) * 26 - 8,
          px + 18 + Math.cos(a) * 46, WATER_Y - 84 + Math.sin(a) * 34 + 10);
        ctx.stroke();
      }
      ctx.lineWidth = 4;
    }
  } else {
    // Asia: the pagoda on the far point, windows lit as dark falls.
    const px = 1058, py = WATER_Y - 96;
    ctx.fillRect(px - 13, py, 26, 96);
    for (let i = 0; i < 4; i++) {
      const wdt = 52 - i * 8;
      const y = py + 6 + i * 23;
      ctx.beginPath();
      ctx.moveTo(px - wdt / 2, y);
      ctx.quadraticCurveTo(px, y - 13, px + wdt / 2, y);
      ctx.lineTo(px + wdt / 2 - 5, y + 5);
      ctx.lineTo(px - wdt / 2 + 5, y + 5);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillRect(px - 1.5, py - 22, 3, 24);
    if (pal.dark > 0.2) {
      ctx.fillStyle = lit;
      for (let i = 0; i < 4; i++) ctx.fillRect(px - 4, py + 14 + i * 23, 8, 9);
    }
    // Torii gate standing in the shallows.
    ctx.fillStyle = mix('#a83a2e', '#2a0e0a', pal.dark);
    ctx.fillRect(618, WATER_Y - 74, 92, 9);
    ctx.fillRect(630, WATER_Y - 52, 68, 7);
    ctx.fillRect(638, WATER_Y - 74, 9, 76);
    ctx.fillRect(681, WATER_Y - 74, 9, 76);
  }
}

function drawFarBoat(ctx, pal, time) {
  const bx = 830 + Math.sin(time * 0.11) * 26;
  const by = WATER_Y - 8 + Math.sin(time * 0.9) * 2;
  ctx.fillStyle = mix('#24384c', '#0a1424', pal.dark);
  ctx.beginPath();
  ctx.moveTo(bx - 52, by);
  ctx.lineTo(bx + 52, by);
  ctx.lineTo(bx + 36, by + 13);
  ctx.lineTo(bx - 36, by + 13);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(bx - 2, by - 58, 4, 58);
  ctx.beginPath();
  ctx.moveTo(bx + 4, by - 56);
  ctx.quadraticCurveTo(bx + 40, by - 30, bx + 4, by - 4);
  ctx.closePath();
  ctx.fillStyle = mix('#e8e0cc', '#5a6480', pal.dark);
  ctx.fill();
  if (pal.dark > 0.25) drawGlow(ctx, bx - 34, by - 12, 34, '255,190,90', 0.8);
}

// The still water: body gradient, sand shelf and rocks, painted into the
// backdrop layer. Glitter, light bands, rays and swaying weed are alive.
function paintWaterBase(ctx, pal, spot) {
  const grad = ctx.createLinearGradient(0, WATER_Y, 0, H);
  grad.addColorStop(0, pal.water);
  grad.addColorStop(0.35, mix(pal.water, pal.deep, 0.55));
  grad.addColorStop(1, pal.deep);
  ctx.fillStyle = grad;
  ctx.fillRect(0, WATER_Y, W, H - WATER_Y);
  // The bed: sand shelf and rocks — shallower at the reeds, abyss at the channel.
  const bedY = WATER_Y + 120 + spot.depth * 250;
  ctx.fillStyle = mix('#8a7a52', '#1a2436', pal.dark);
  ctx.beginPath();
  ctx.moveTo(0, H);
  ctx.lineTo(0, bedY + 66);
  for (let x = 0; x <= W; x += 64) {
    ctx.lineTo(x, bedY + Math.sin(x * 0.008 + spot.depth * 9) * 18 + (x / W) * 46);
  }
  ctx.lineTo(W, H);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = mix('#5d6a72', '#141e2c', pal.dark);
  ctx.beginPath();
  for (let i = 0; i < 9; i++) {
    const x = 380 + hash(i * 23 + spot.depth * 40) * 860;
    const y = bedY + 26 + hash(i * 29) * 60;
    const r = 16 + hash(i * 31) * 34;
    ctx.moveTo(x + r, y);
    ctx.ellipse(x, y, r, r * 0.55, 0, 0, Math.PI * 2);
  }
  ctx.fill();
}

// The still painting as three blits, split so the living sky (sun, stars,
// clouds) can pass *behind* the far shore exactly as it used to:
//   sky gradient -> [sky life] -> far shore strip -> water body.
// Each layer repaints only when the time-of-day bucket, scene or spot
// changes, and each is only as tall as the painting it holds.
export function drawSkyBase(ctx, pal) {
  // Fully opaque gradient: blit as a copy, not a blend.
  drawLayer(ctx, 'sky', `${pal.bucket}`, W, WATER_Y + 2, (g) => {
    paintSkyBase(g, pal);
  }, 0, 0, W, WATER_Y + 2, true);
}

export function drawShoreAndWater(ctx, pal, spot, sceneId) {
  const shoreTop = 100; // above the tallest landmark (tower top ~110)
  drawLayer(ctx, 'shore', `${pal.bucket}|${sceneId}`, W, WATER_Y + 2 - shoreTop, (g) => {
    g.translate(0, -shoreTop);
    paintFarShore(g, pal, sceneId);
  }, 0, shoreTop);
  drawLayer(ctx, 'waterbase', `${pal.bucket}|${spot.id}`, W, H - WATER_Y, (g) => {
    g.translate(0, -WATER_Y);
    paintWaterBase(g, pal, spot);
  }, 0, WATER_Y, W, H - WATER_Y, true);
}

export function drawWaterLife(ctx, pal, spot, time) {
  // Sun / moon glitter, layered by depth: far sparkles are short, fine and
  // slow; near ones stretch longer and drift faster, so the surface reads
  // as a plane receding to the far shore instead of a flat band.
  // No clip: every sparkle's y already sits in the surface strip, and
  // strokes running past the right edge are cut by the canvas itself,
  // exactly as the old clip cut them. Batched by quantised alpha +
  // line width into reusable buckets: ~110 sparkles, a handful of strokes.
  clearBuckets(glitterBuckets);
  for (let i = 0; i < 110; i++) {
    const depthT = GLIT_DEPTH[i]; // 0 far .. 1 near
    const y = WATER_Y + 3 + depthT * 56;
    const drift = time * (3 + depthT * 15) * (i % 2 ? 1 : -0.6);
    const x = ((GLIT_X0[i] + drift + Math.sin(time * 1.3 + i) * 10) % W + W) % W;
    const twinkle = 0.55 + 0.45 * Math.sin(time * (1.6 + depthT * 2) + i * 2.3);
    const alphaIdx = Math.round((0.05 + depthT * 0.16) * twinkle * 40);
    const widthIdx = Math.round((1 + depthT * 1.3) * 2) - 2; // widths 1..2.5
    glitterBuckets[alphaIdx * 4 + widthIdx].push(x, y, x + GLIT_LEN[i]);
  }
  for (let b = 0; b < glitterBuckets.length; b++) {
    const segs = glitterBuckets[b];
    if (!segs.length) continue;
    ctx.strokeStyle = `rgba(255,240,200,${Math.floor(b / 4) / 40})`;
    ctx.lineWidth = (b % 4) / 2 + 1;
    ctx.beginPath();
    for (let i = 0; i < segs.length; i += 3) {
      ctx.moveTo(segs[i], segs[i + 1]);
      ctx.lineTo(segs[i + 2], segs[i + 1]);
    }
    ctx.stroke();
  }
  // Broad, barely-there light bands break up the flat gradient. Only
  // the slice inside the surface strip was ever visible (the old clip
  // cut the rest, two bands entirely), so paint exactly that slice.
  // Position quantised to 4px so each band gradient is a cached object.
  for (let i = 0; i < 3; i++) {
    const by = Math.round((WATER_Y + 70 + i * 96 + Math.sin(time * 0.35 + i * 2.1) * 9) / 4) * 4;
    const top = Math.max(WATER_Y, by - 26);
    const bottom = Math.min(WATER_Y + 64, by + 26);
    if (bottom <= top) continue;
    const alpha = Math.round(0.045 * (1 - pal.dark * 0.7) * 200) / 200;
    ctx.fillStyle = cachedGradient(`band|${by}|${alpha}`, () => {
      const g = ctx.createLinearGradient(0, by - 26, 0, by + 26);
      g.addColorStop(0, 'rgba(190,228,255,0)');
      g.addColorStop(0.5, `rgba(190,228,255,${alpha})`);
      g.addColorStop(1, 'rgba(190,228,255,0)');
      return g;
    });
    ctx.fillRect(0, top, W, bottom - top);
  }
  // Light rays slanting into the depths (day and dusk).
  if (pal.dark < 0.65) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) {
      const x = 420 + i * 150 + Math.sin(time * 0.23 + i * 1.9) * 26;
      const gx = Math.round(x / 16) * 16;
      const alpha = Math.round(0.10 * (1 - pal.dark) * 100) / 100;
      ctx.fillStyle = cachedGradient(`ray|${gx}|${alpha}`, () => {
        const g = ctx.createLinearGradient(gx, WATER_Y, gx + 130, H);
        g.addColorStop(0, `rgba(190,230,255,${alpha})`);
        g.addColorStop(1, 'rgba(190,230,255,0)');
        return g;
      });
      ctx.beginPath();
      ctx.moveTo(x, WATER_Y);
      ctx.lineTo(x + 56, WATER_Y);
      ctx.lineTo(x + 196, H);
      ctx.lineTo(x + 110, H);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  drawWeed(ctx, pal, spot, time, WATER_Y + 120 + spot.depth * 250);
}

// Weed layout per spot is fixed; cache the hash-derived geometry so a
// frame only pays for the sway.
const weedLayouts = new Map();
function weedLayout(spot) {
  let layout = weedLayouts.get(spot.id);
  if (layout) return layout;
  const clumps = spot.id === 'reeds' ? 26 : spot.id === 'pier' ? 14 : 8;
  layout = [];
  for (let i = 0; i < clumps; i++) {
    const blades = [];
    for (let b = 0; b < 4; b++) blades.push(44 + hash(i * 43 + b) * 66);
    layout.push({
      x: 360 + hash(i * 37 + spot.depth * 60) * 900,
      baseOff: 34 + hash(i * 41) * 54,
      blades,
    });
  }
  weedLayouts.set(spot.id, layout);
  return layout;
}

function drawWeed(ctx, pal, spot, time, bedY) {
  const layout = weedLayout(spot);
  ctx.strokeStyle = mix('#2e7d5b', '#0f2c2c', pal.dark);
  ctx.lineCap = 'round';
  // One batched path per blade width (4 strokes instead of up to 104).
  for (let b = 0; b < 4; b++) {
    ctx.lineWidth = 3.4 - b * 0.5;
    ctx.beginPath();
    for (let i = 0; i < layout.length; i++) {
      const clump = layout[i];
      const base = bedY + clump.baseOff;
      const hgt = clump.blades[b];
      const sway = Math.sin(time * 1.1 + i + b * 1.4) * 9;
      ctx.moveTo(clump.x + b * 6 - 9, base);
      ctx.quadraticCurveTo(clump.x + b * 6 - 9 + sway * 0.4, base - hgt * 0.6, clump.x + b * 6 - 9 + sway, base - hgt);
    }
    ctx.stroke();
  }
}

// Surface line with a living wave; ripples are drawn by the caller.
// 32px steps (a divisor of the width) track the ~140px wave to
// within half a pixel, half the segments of the old 16px walk.
export function drawSurface(ctx, pal, time) {
  ctx.strokeStyle = `rgba(235,250,255,${0.55 - pal.dark * 0.25})`;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 32) {
    const y = WATER_Y + Math.sin(x * 0.045 + time * 2.1) * 1.7 + Math.sin(x * 0.013 - time * 1.2) * 1.4;
    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.strokeStyle = `rgba(200,235,250,${0.20 - pal.dark * 0.08})`;
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 32) {
    const y = WATER_Y + 5 + Math.sin(x * 0.04 + time * 1.7 + 2) * 1.8;
    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

export function drawRipple(ctx, x, y, radius, alpha) {
  ctx.strokeStyle = `rgba(230,248,255,${alpha})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x, y, radius, radius * 0.26, 0, 0, Math.PI * 2);
  ctx.stroke();
  if (radius > 16) {
    ctx.strokeStyle = `rgba(230,248,255,${alpha * 0.55})`;
    ctx.beginPath();
    ctx.ellipse(x, y, radius * 0.62, radius * 0.16, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

// The pier the angler stands on, market stalls behind, lanterns overhead.
// Stalls, posts, deck and crates are still life: one cached layer blit.
// The breathing post rings and swaying lantern strings stay per-frame.
export function drawPier(ctx, pal, spotId, time, lanternLevel) {
  const deckY = WATER_Y + 14;
  drawLayer(ctx, 'pier', `${pal.bucket}`, 410, 258, (g) => {
    g.translate(0, -(deckY - 104));
    paintPierStatic(g, pal);
  }, 0, deckY - 104);
  for (const [pi, x] of [58, 168, 278, 368].entries()) {
    const ringPhase = (time * 0.22 + pi * 0.27) % 1;
    ctx.strokeStyle = `rgba(225,246,255,${0.20 * (1 - ringPhase)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(x + 6, WATER_Y + 16, 14 + ringPhase * 26, 3.6 + ringPhase * 6.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  drawLanternString(ctx, pal, time, lanternLevel, spotId);
}

function paintPierStatic(ctx, pal) {
  const deckY = WATER_Y + 14;
  // Market stall silhouettes on the bank (the night market you sell to).
  ctx.fillStyle = mix('#33506b', '#0d1830', pal.dark);
  for (let i = 0; i < 3; i++) {
    const x = 16 + i * 104;
    ctx.fillRect(x, deckY - 74, 88, 74);
    ctx.beginPath();
    ctx.moveTo(x - 8, deckY - 74);
    ctx.lineTo(x + 44, deckY - 104);
    ctx.lineTo(x + 96, deckY - 74);
    ctx.closePath(); ctx.fill();
  }
  if (pal.dark > 0.12) {
    ctx.fillStyle = `rgba(255,190,96,${0.25 + pal.dark * 0.65})`;
    for (let i = 0; i < 3; i++) ctx.fillRect(30 + i * 104, deckY - 56, 60, 34);
  }
  // Posts going down into the water, each with a dark contact band and a
  // slow breathing ring where wood meets surface.
  ctx.fillStyle = mix('#5a4230', '#1c2436', pal.dark);
  for (const x of [58, 168, 278, 368]) ctx.fillRect(x, deckY, 13, 150);
  ctx.fillStyle = 'rgba(8,20,34,0.35)';
  ctx.beginPath();
  for (const x of [58, 168, 278, 368]) {
    ctx.moveTo(x + 23, WATER_Y + 16);
    ctx.ellipse(x + 6, WATER_Y + 16, 17, 4.5, 0, 0, Math.PI * 2);
  }
  ctx.fill();
  // Deck planks.
  for (let x = 0; x < 402; x += 34) {
    ctx.fillStyle = mix(x % 68 === 0 ? '#7d5c3d' : '#8a6845', '#232c42', pal.dark * 0.8);
    ctx.fillRect(x, deckY, 32, 13);
  }
  ctx.fillStyle = mix('#6b4e33', '#1a2236', pal.dark * 0.8);
  ctx.fillRect(0, deckY + 13, 402, 7);
  // Crates, a bucket, coiled rope: a working pier, not a stage.
  ctx.fillStyle = mix('#8a6845', '#26314a', pal.dark * 0.8);
  ctx.fillRect(96, deckY - 34, 36, 34);
  ctx.fillRect(104, deckY - 62, 30, 28);
  ctx.strokeStyle = mix('#5d4630', '#1a2236', pal.dark * 0.8);
  ctx.lineWidth = 2;
  ctx.strokeRect(96, deckY - 34, 36, 34);
  ctx.fillStyle = mix('#7a8894', '#2a3650', pal.dark * 0.7);
  ctx.beginPath();
  ctx.moveTo(352, deckY - 26); ctx.lineTo(384, deckY - 26);
  ctx.lineTo(379, deckY); ctx.lineTo(357, deckY);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = mix('#c9b189', '#4a546e', pal.dark * 0.7);
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(322, deckY - 4, 17, 6, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(322, deckY - 9, 13, 5, 0, 0, Math.PI * 2); ctx.stroke();
}

function drawLanternString(ctx, pal, time, lanternLevel, spotId) {
  const lit = 0.25 + pal.dark * 0.75;
  const strings = spotId === 'pier' ? 2 : 1;
  for (let s = 0; s < strings; s++) {
    const x0 = -10, x1 = 470 + s * 190;
    const y0 = 118 + s * 54, y1 = 96 + s * 60;
    ctx.strokeStyle = 'rgba(20,28,44,0.65)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) / 2, Math.max(y0, y1) + 58, x1, y1);
    ctx.stroke();
    const count = 7 + s * 2;
    for (let i = 1; i < count; i++) {
      const t = i / count;
      const x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * ((x0 + x1) / 2) + t * t * x1;
      const y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * (Math.max(y0, y1) + 58) + t * t * y1;
      const sway = Math.sin(time * 1.6 + i * 1.3 + s * 4) * 3;
      drawLantern(ctx, x + sway, y + 15, 13 + lanternLevel * 1.5, lit, i % 3);
    }
  }
}

// One lantern, painted once into a sprite (glow, body, ribs, caps, tassel)
// per hue + quantised lit level + radius, then blitted wherever it sways.
// Fourteen lanterns used to mean twenty-eight gradients a frame; now zero.
const lanternSprites = new Map();
function lanternSprite(r, lit, huePick) {
  const litKey = Math.round(lit * 16) / 16;
  const rKey = Math.round(r * 2) / 2;
  const key = `${huePick % 3}|${litKey}|${rKey}`;
  let sprite = lanternSprites.get(key);
  if (sprite) return sprite;
  const colors = ['#e8543d', '#f2a03d', '#e8d44d'];
  const half = Math.ceil(rKey * 3.4) + 2;
  sprite = { canvas: makeCanvas(half * 2, half * 2), half };
  const ctx = sprite.canvas.getContext('2d');
  const x = half, y = half, rr = rKey;
  if (litKey > 0.3) drawGlow(ctx, x, y, rr * 3.4, '255,190,90', 0.34 * litKey);
  ctx.strokeStyle = 'rgba(20,28,44,0.8)';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(x, y - rr - 9); ctx.lineTo(x, y - rr); ctx.stroke();
  const body = ctx.createRadialGradient(x - rr * 0.3, y - rr * 0.3, rr * 0.2, x, y, rr * 1.15);
  body.addColorStop(0, litKey > 0.4 ? '#ffe9b0' : colors[huePick % 3]);
  body.addColorStop(1, colors[huePick % 3]);
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.ellipse(x, y, rr * 0.86, rr, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(120,40,20,0.45)';
  ctx.lineWidth = 1;
  for (const f of [-0.5, 0, 0.5]) {
    ctx.beginPath(); ctx.ellipse(x, y, Math.abs(f) * rr * 0.86 + 1, rr, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = '#8c2f1d';
  ctx.fillRect(x - rr * 0.34, y - rr - 3, rr * 0.68, 4);
  ctx.fillRect(x - rr * 0.34, y + rr - 1, rr * 0.68, 4);
  ctx.strokeStyle = '#c9402e';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, y + rr + 3); ctx.lineTo(x, y + rr + 13); ctx.stroke();
  if (lanternSprites.size > 64) lanternSprites.clear();
  lanternSprites.set(key, sprite);
  return sprite;
}

export function drawLantern(ctx, x, y, r, lit, huePick = 0) {
  const sprite = lanternSprite(r, lit, huePick);
  ctx.drawImage(sprite.canvas, x - sprite.half, y - sprite.half);
}

// Broken lantern reflections: each lantern throws a shimmering column of
// short dashes onto the water below it. The dashes narrow, crowd and fade
// with distance, and sway with the same breeze that moves the lantern —
// so at dusk and night the pier light visibly lives on the surface.
export function drawLanternReflections(ctx, pal, spotId, time, lanternLevel) {
  const lit = 0.25 + pal.dark * 0.75;
  if (lit < 0.38) return; // daylight: reflections wash out
  const strings = spotId === 'pier' ? 2 : 1;
  // No clip: every dash lands inside the old clip strip by construction.
  ctx.globalCompositeOperation = 'lighter';
  // Batched by colour + quantised alpha/width into reusable buckets:
  // ~150 dashes, few strokes, no per-frame Map or string keys.
  clearBuckets(reflectionBuckets);
  for (let s = 0; s < strings; s++) {
    const x0 = -10, x1 = 470 + s * 190;
    const count = 7 + s * 2;
    for (let i = 1; i < count; i++) {
      const t = i / count;
      const lx = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * ((x0 + x1) / 2) + t * t * x1;
      const sway = Math.sin(time * 1.6 + i * 1.3 + s * 4) * 3;
      const cx = lx + sway + 42; // light spills a little toward open water
      const warmIdx = i % 3 === 1 ? 1 : 0;
      const segs = 11;
      for (let k = 0; k < segs; k++) {
        const d = k / segs; // 0 at surface .. 1 deep in the column
        const y = WATER_Y + 6 + d * d * 132 + REFL_YJ[s][i - 1][k];
        const wob = Math.sin(time * (1.9 + d) + i * 2.1 + k * 1.35) * (2 + d * 5);
        const half = (15 - d * 8) * REFL_HALF[s][i - 1][k]
          * (0.8 + lanternLevel * 0.12);
        const flicker = 0.6 + 0.4 * Math.sin(time * 3.1 + i * 3.7 + k * 2.2);
        const alphaIdx = Math.round(lit * 0.44 * (1 - d) * (1 - d) * flicker * 32);
        if (alphaIdx < 1) continue;
        const widthIdx = Math.round((1.6 + d * 1.6) * 2) - 3; // widths 1.5..3
        reflectionBuckets[(warmIdx * 16 + alphaIdx) * 4 + widthIdx]
          .push(cx + wob - half, y, cx + wob + half);
      }
    }
  }
  for (let b = 0; b < reflectionBuckets.length; b++) {
    const segs = reflectionBuckets[b];
    if (!segs.length) continue;
    const warm = b >= 64 ? '255,176,84' : '255,150,76';
    ctx.strokeStyle = `rgba(${warm},${Math.floor((b % 64) / 4) / 32})`;
    ctx.lineWidth = (b % 4) / 2 + 1.5;
    ctx.beginPath();
    for (let i = 0; i < segs.length; i += 3) {
      ctx.moveTo(segs[i], segs[i + 1]);
      ctx.lineTo(segs[i + 2], segs[i + 1]);
    }
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
}

// Reeds at the shallows, buoys in the channel: the spot reads at a glance.
export function drawSpotDressing(ctx, pal, spotId, time) {
  if (spotId === 'reeds') {
    // All stems share one style: a single batched stroke, cattails one fill.
    ctx.strokeStyle = mix('#3d7d4f', '#12302e', pal.dark);
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    const cattails = [];
    for (let i = 0; i < 30; i++) {
      const x = 430 + hash(i * 7) * 810;
      if (x > 560 && x < 1020 && i % 3 !== 0) continue; // keep the casting lane open
      const hgt = 62 + hash(i * 11) * 78;
      const sway = Math.sin(time * 1.3 + i * 1.7) * 6;
      ctx.moveTo(x, WATER_Y + 26);
      ctx.quadraticCurveTo(x + sway * 0.4, WATER_Y - hgt * 0.55, x + sway, WATER_Y - hgt);
      if (i % 4 === 0) cattails.push([x + sway, WATER_Y - hgt - 8, sway * 0.02]);
    }
    ctx.stroke();
    ctx.fillStyle = mix('#7a4a26', '#2c2436', pal.dark);
    ctx.beginPath();
    for (const [x, y, rot] of cattails) {
      ctx.moveTo(x + 4.6, y);
      ctx.ellipse(x, y, 4.6, 13, rot, 0, Math.PI * 2);
    }
    ctx.fill();
    // Lily pads with one brave flower.
    for (let i = 0; i < 7; i++) {
      const x = 500 + hash(i * 13) * 700;
      const y = WATER_Y + 12 + hash(i * 17) * 26;
      ctx.fillStyle = mix('#3f8a57', '#16382f', pal.dark);
      ctx.beginPath(); ctx.ellipse(x, y, 26, 7, 0, 0.25, Math.PI * 2 - 0.25); ctx.fill();
      if (i === 2) {
        ctx.fillStyle = '#f2a7c3';
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.ellipse(x + Math.cos(a) * 6, y - 6 + Math.sin(a) * 3, 6, 4, a, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#ffd94d';
        ctx.beginPath(); ctx.arc(x, y - 6, 3.4, 0, Math.PI * 2); ctx.fill();
      }
    }
  } else if (spotId === 'channel') {
    for (const [x, phase] of [[640, 0], [920, 2.1], [1160, 4.2]]) {
      const bob = Math.sin(time * 1.5 + phase) * 4;
      drawRipple(ctx, x, WATER_Y + 12 + bob * 0.4, 30 + Math.sin(time * 1.5 + phase) * 5, 0.3);
      ctx.fillStyle = '#c9402e';
      ctx.beginPath();
      ctx.moveTo(x - 15, WATER_Y + 10 + bob);
      ctx.lineTo(x + 15, WATER_Y + 10 + bob);
      ctx.lineTo(x + 8, WATER_Y - 22 + bob);
      ctx.lineTo(x - 8, WATER_Y - 22 + bob);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f4f0dc';
      ctx.fillRect(x - 11.5, WATER_Y - 8 + bob, 23, 7);
      if (pal.dark > 0.3) {
        const blink = (Math.sin(time * 2.4 + phase) > 0.55) ? 0.9 : 0.08;
        drawGlow(ctx, x, WATER_Y - 27 + bob, 30, '255,90,70', blink);
      }
    }
  } else {
    // Pier spot: moored rowboats resting against the posts.
    for (const [x, flip] of [[492, 1], [1085, -1]]) {
      const bob = Math.sin(time * 1.2 + x) * 2.4;
      ctx.save();
      ctx.translate(x, WATER_Y + 8 + bob);
      ctx.scale(flip, 1);
      ctx.fillStyle = mix('#6b4e33', '#1e2a42', pal.dark);
      ctx.beginPath();
      ctx.moveTo(-56, 0); ctx.lineTo(56, 0); ctx.lineTo(40, 17); ctx.lineTo(-40, 17);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = mix('#8a6845', '#2a3650', pal.dark);
      ctx.fillRect(-56, -5, 112, 6);
      ctx.fillRect(-30, -11, 26, 6);
      ctx.fillRect(12, -11, 26, 6);
      ctx.restore();
      drawRipple(ctx, x, WATER_Y + 26 + bob * 0.4, 62, 0.16);
    }
  }
}

// Fireflies over the water at night; pollen motes by day. Batched by
// quantised pulse alpha (1/32 steps, invisible) into reusable buckets:
// one fill per bucket instead of two fills and two style strings a mote.
export function drawMotes(ctx, pal, time) {
  const night = pal.dark > 0.45;
  clearBuckets(moteBuckets);
  for (let i = 0; i < 26; i++) {
    const x = (MOTE_X[i] + Math.sin(time * 0.4 + i * 2.3) * 30 + W) % W;
    const y = MOTE_Y[i] + Math.cos(time * 0.55 + i * 1.9) * 14;
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.2 + i * 2.7);
    if (night) {
      // Core (r 2.1) in the low buckets, halo (r 7) offset by 32.
      moteBuckets[Math.round((0.25 + pulse * 0.65) * 32)].push(x, y, 2.1);
      moteBuckets[32 + Math.round(pulse * 0.14 * 32)].push(x, y, 7);
    } else {
      moteBuckets[Math.round((0.18 + pulse * 0.2) * 32)].push(x, y, 1.5);
    }
  }
  const rgb = night ? '255,230,140' : '255,252,235';
  for (let b = 0; b < moteBuckets.length; b++) {
    const dots = moteBuckets[b];
    if (!dots.length) continue;
    const alpha = (b >= 32 ? b - 32 : b) / 32;
    if (alpha <= 0) continue;
    ctx.fillStyle = `rgba(${rgb},${alpha})`;
    ctx.beginPath();
    for (let j = 0; j < dots.length; j += 3) {
      ctx.moveTo(dots[j] + dots[j + 2], dots[j + 1]);
      ctx.arc(dots[j], dots[j + 1], dots[j + 2], 0, Math.PI * 2);
    }
    ctx.fill();
  }
}

export function drawBubbles(ctx, bubbles) {
  if (!bubbles.length) return;
  // One stroke pass and one fill pass for the whole shoal, alpha
  // quantised to 1/16 steps so bubbles can share a style.
  clearBuckets(moteBuckets);
  for (const b of bubbles) {
    moteBuckets[Math.min(15, Math.round(b.alpha * 16))].push(b.x, b.y, b.r);
  }
  for (let idx = 0; idx < 16; idx++) {
    const dots = moteBuckets[idx];
    if (!dots.length) continue;
    ctx.strokeStyle = `rgba(220,245,255,${idx / 16})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let j = 0; j < dots.length; j += 3) {
      ctx.moveTo(dots[j] + dots[j + 2], dots[j + 1]);
      ctx.arc(dots[j], dots[j + 1], dots[j + 2], 0, Math.PI * 2);
    }
    ctx.stroke();
    ctx.fillStyle = `rgba(255,255,255,${idx / 16 * 0.8})`;
    ctx.beginPath();
    for (let j = 0; j < dots.length; j += 3) {
      const r = dots[j + 2];
      ctx.moveTo(dots[j] - r * 0.35 + r * 0.28, dots[j + 1] - r * 0.35);
      ctx.arc(dots[j] - r * 0.35, dots[j + 1] - r * 0.35, r * 0.28, 0, Math.PI * 2);
    }
    ctx.fill();
  }
}

export function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    if (p.shape === 'drop') {
      ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r * 0.7, p.r * 1.3, 0, 0, Math.PI * 2); ctx.fill();
    } else if (p.shape === 'spark') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot || 0);
      ctx.fillRect(-p.r * 2, -p.r * 0.35, p.r * 4, p.r * 0.7);
      ctx.fillRect(-p.r * 0.35, -p.r * 2, p.r * 0.7, p.r * 4);
      ctx.restore();
    } else {
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

// Vignette + a whisper of film grain feel via corner shading. Pre-rendered
// per darkness bucket: a full-screen radial fill every frame is exactly
// the kind of cost this layer exists to remove.
export function drawVignette(ctx, pal) {
  const darkKey = Math.round(pal.dark * 32) / 32;
  // Half resolution, scaled up: a vignette is all soft falloff, so the
  // upscale is invisible and the per-frame blend touches a quarter of
  // the pixels a full-screen radial fill used to.
  drawLayer(ctx, 'vignette', `${darkKey}`, W / 2, H / 2, (g) => {
    g.scale(0.5, 0.5);
    const grad = g.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, W * 0.72);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(4,10,22,${0.22 + darkKey * 0.18})`);
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
  }, 0, 0, W, H);
}
