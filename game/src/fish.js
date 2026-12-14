// fish.js — painting each species so it looks like itself: body plan, pattern,
// fins and tail are all driven by the species table, never a generic fish blob.

import { cachedGradient, drawGlow } from './perf.js';

// Deterministic little hash so a species' spots stay put between frames.
function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const BODY = {
  slim:    { depth: 0.30, nose: 0.62, tail: 0.30 },
  deep:    { depth: 0.52, nose: 0.55, tail: 0.34 },
  long:    { depth: 0.26, nose: 0.78, tail: 0.26 },
  round:   { depth: 0.50, nose: 0.52, tail: 0.38 },
  broad:   { depth: 0.42, nose: 0.72, tail: 0.30 },
  eel:     { depth: 0.20, nose: 0.60, tail: 0.18 },
  armored: { depth: 0.36, nose: 0.86, tail: 0.40 },
  junk:    { depth: 0.55, nose: 0.50, tail: 0.00 },
};

function bodyPath(ctx, len, depth, nose, bend) {
  const h = len * depth;
  ctx.beginPath();
  ctx.moveTo(len * 0.5, bend * 0.2);                       // nose
  ctx.quadraticCurveTo(len * (0.5 - nose * 0.35), -h * 0.62 + bend, -len * 0.08, -h * 0.5 + bend * 1.4);
  ctx.quadraticCurveTo(-len * 0.34, -h * 0.34 + bend * 2, -len * 0.5, bend * 2.2); // tail joint
  ctx.quadraticCurveTo(-len * 0.34, h * 0.36 + bend * 2, -len * 0.06, h * 0.52 + bend * 1.4);
  ctx.quadraticCurveTo(len * (0.5 - nose * 0.32), h * 0.6 + bend, len * 0.5, bend * 0.2);
  ctx.closePath();
}

function paintPattern(ctx, sp, len, depth, bend, seed) {
  const h = len * depth;
  const c = sp.colors;
  ctx.save();
  bodyPath(ctx, len, depth, BODY[sp.shape].nose, bend);
  ctx.clip();
  if (sp.pattern === 'stripes') {
    // Five rotated bars as one path: same geometry the save/translate/
    // rotate/fillRect loop painted, one fill instead of five state swaps.
    ctx.fillStyle = c.mark;
    const cos = Math.cos(0.22), sin = Math.sin(0.22);
    const hw = len * 0.035, hh = h * 0.7;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const cx = len * (0.34 - i * 0.17);
      const cy = bend * (1 + i * 0.25);
      for (const [lx, ly] of [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]]) {
        const px = cx + lx * cos - ly * sin;
        const py = cy + lx * sin + ly * cos;
        if (lx === -hw && ly === -hh) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }
    ctx.fill();
  } else if (sp.pattern === 'spots' || sp.pattern === 'mottle') {
    ctx.fillStyle = c.mark;
    ctx.globalAlpha = sp.pattern === 'spots' ? 0.85 : 0.4;
    const n = sp.pattern === 'spots' ? 26 : 16;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = (hash(seed + i * 3) - 0.52) * len * 0.92;
      const y = (hash(seed + i * 7) - 0.5) * h * 0.85 + bend * 1.5;
      const r = len * (0.018 + hash(seed + i * 11) * 0.03);
      ctx.moveTo(x + r * 1.6, y);
      ctx.ellipse(x, y, r * 1.6, r, 0, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (sp.pattern === 'band') {
    ctx.strokeStyle = c.mark;
    ctx.lineWidth = len * 0.07;
    ctx.beginPath();
    ctx.moveTo(len * 0.42, bend - h * 0.1);
    ctx.quadraticCurveTo(-len * 0.05, bend * 1.6, -len * 0.48, bend * 2.2);
    ctx.stroke();
  } else if (sp.pattern === 'scales') {
    ctx.strokeStyle = c.mark;
    ctx.lineWidth = Math.max(1, len * 0.008);
    ctx.globalAlpha = 0.55;
    // All 45 scale arcs in one path, one stroke.
    ctx.beginPath();
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 9; col++) {
        const x = len * (0.4 - col * 0.1) + (row % 2) * len * 0.05;
        const y = -h * 0.34 + row * h * 0.17 + bend * 1.5;
        ctx.moveTo(x + Math.cos(0.15 * Math.PI) * len * 0.055,
          y + Math.sin(0.15 * Math.PI) * len * 0.055);
        ctx.arc(x, y, len * 0.055, 0.15 * Math.PI, 0.85 * Math.PI);
      }
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else if (sp.pattern === 'glowdots') {
    for (let i = 0; i < 9; i++) {
      const x = len * (0.38 - i * 0.105);
      const y = bend * (1 + i * 0.16) + h * 0.12;
      drawGlow(ctx, x, y, len * 0.07, '255,226,122', 0.95);
    }
  } else if (sp.pattern === 'moonpatch') {
    ctx.fillStyle = c.mark;
    ctx.beginPath(); ctx.arc(len * 0.08, bend * 1.4 - h * 0.08, len * 0.16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(217,79,61,0.5)';
    ctx.beginPath(); ctx.arc(-len * 0.3, bend * 2 + h * 0.16, len * 0.07, 0, Math.PI * 2); ctx.fill();
  } else if (sp.pattern === 'plates') {
    ctx.fillStyle = c.mark;
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const x = len * (0.36 - i * 0.13);
      const y = bend * (1 + i * 0.2);
      ctx.moveTo(x, y - h * 0.34); ctx.lineTo(x + len * 0.045, y);
      ctx.lineTo(x, y + h * 0.34); ctx.lineTo(x - len * 0.045, y);
      ctx.closePath();
    }
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (sp.pattern === 'shine') {
    const hKey = Math.round(h);
    ctx.fillStyle = cachedGradient(`fish-shine|${hKey}`, () => {
      const g = ctx.createLinearGradient(0, -hKey / 2, 0, hKey / 2);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.45, 'rgba(255,255,255,0.85)');
      g.addColorStop(0.6, 'rgba(255,255,255,0)');
      return g;
    });
    ctx.fillRect(-len / 2, -h / 2 + bend, len, h);
  }
  ctx.restore();
}

function drawJunk(ctx, sp, len, bend) {
  ctx.save();
  ctx.translate(0, bend);
  if (sp.pattern === 'boot') {
    ctx.fillStyle = sp.colors.back;
    ctx.beginPath();
    ctx.moveTo(-len * 0.16, -len * 0.42);
    ctx.lineTo(len * 0.14, -len * 0.42);
    ctx.lineTo(len * 0.14, len * 0.1);
    ctx.quadraticCurveTo(len * 0.46, len * 0.16, len * 0.46, len * 0.34);
    ctx.lineTo(-len * 0.16, len * 0.34);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = sp.colors.belly;
    ctx.fillRect(-len * 0.2, len * 0.34, len * 0.7, len * 0.1);
    ctx.strokeStyle = sp.colors.mark; ctx.lineWidth = len * 0.03;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-len * 0.1, -len * (0.3 - i * 0.14));
      ctx.lineTo(len * 0.1, -len * (0.22 - i * 0.14));
      ctx.stroke();
    }
  } else { // sunken tin lantern, still glowing
    drawGlow(ctx, 0, 0, len * 0.75, '255,217,122', 0.55);
    ctx.fillStyle = '#ffd97a';
    ctx.beginPath(); ctx.ellipse(0, 0, len * 0.24, len * 0.34, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = sp.colors.back; ctx.lineWidth = len * 0.035;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.abs(i) * len * 0.1 + len * 0.02, len * 0.34, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = sp.colors.back;
    ctx.fillRect(-len * 0.16, -len * 0.42, len * 0.32, len * 0.09);
    ctx.fillRect(-len * 0.16, len * 0.33, len * 0.32, len * 0.09);
  }
  ctx.restore();
}

// Draw one fish centred at (x, y), facing `dir` (+1 right, -1 left).
// `swim` is a phase in radians; `alpha` lets distant shadows stay shadowy.
// `exert` 0..1 is how hard the fish is working: calm cruising barely bends,
// a surging fish throws its whole rear half into every stroke.
export function drawFish(ctx, sp, x, y, len, dir, swim, alpha = 1, seed = 1, exert = 0.35) {
  const plan = BODY[sp.shape] || BODY.deep;
  // Travelling wave: the head stays nearly still, amplitude grows toward
  // the tail, and the tail lags the body — a fish, not a waving flag.
  const bend = Math.sin(swim) * len * (0.028 + exert * 0.038);
  const headSteady = Math.sin(swim - 0.55) * len * 0.008;
  ctx.save();
  ctx.translate(x, y + headSteady);
  ctx.scale(dir, 1);
  ctx.globalAlpha = alpha;
  if (sp.shape === 'junk') {
    ctx.rotate(Math.sin(swim * 0.7) * 0.18);
    drawJunk(ctx, sp, len, bend);
    ctx.restore();
    return;
  }
  const h = len * plan.depth;
  // Tail fin, wagging against the body bend.
  const wag = Math.sin(swim - 0.9) * len * (0.11 + exert * 0.13);
  ctx.fillStyle = sp.colors.fin;
  ctx.beginPath();
  ctx.moveTo(-len * 0.46, bend * 2.1);
  if (sp.shape === 'round') { // flowing koi / carp tail
    ctx.quadraticCurveTo(-len * 0.66, -h * 0.62 + wag, -len * 0.8, -h * 0.1 + wag * 1.25);
    ctx.quadraticCurveTo(-len * 0.64, bend * 2.1 + wag * 0.6, -len * 0.8, h * 0.48 + wag * 1.25);
    ctx.quadraticCurveTo(-len * 0.66, h * 0.6 + wag, -len * 0.46, bend * 2.1);
  } else if (sp.shape === 'armored') { // shark-like upper lobe
    ctx.lineTo(-len * 0.82, -h * 0.95 + wag);
    ctx.lineTo(-len * 0.68, bend * 2.1 + wag * 0.5);
    ctx.lineTo(-len * 0.76, h * 0.55 + wag);
    ctx.closePath();
  } else {
    ctx.lineTo(-len * (0.5 + plan.tail), -h * 0.72 + wag);
    ctx.quadraticCurveTo(-len * 0.62, bend * 2.1 + wag * 0.5, -len * (0.5 + plan.tail), h * 0.72 + wag);
    ctx.closePath();
  }
  ctx.fill();
  // Dorsal fin.
  ctx.beginPath();
  ctx.moveTo(len * 0.18, -h * 0.44 + bend * 0.8);
  ctx.quadraticCurveTo(-len * 0.05, -h * (sp.shape === 'deep' ? 0.95 : 0.78) + bend * 1.2, -len * 0.3, -h * 0.36 + bend * 1.7);
  ctx.quadraticCurveTo(-len * 0.05, -h * 0.5 + bend * 1.3, len * 0.18, -h * 0.44 + bend * 0.8);
  ctx.fill();
  // Body with a back-to-belly gradient. Local-space geometry, so the
  // gradient object is cacheable per species + rounded body height.
  const hKey = Math.round(h);
  const grad = cachedGradient(`fish-body|${sp.colors.back}|${sp.colors.belly}|${hKey}`, () => {
    const g = ctx.createLinearGradient(0, -hKey / 2, 0, hKey / 2);
    g.addColorStop(0, sp.colors.back);
    g.addColorStop(0.55, sp.colors.back);
    g.addColorStop(1, sp.colors.belly);
    return g;
  });
  bodyPath(ctx, len, plan.depth, plan.nose, bend);
  ctx.fillStyle = grad;
  ctx.fill();
  paintPattern(ctx, sp, len, plan.depth, bend, seed);
  // Volume: a dark back, a lit flank band and a soft belly glow, clipped to
  // the body so the pattern sits inside the form instead of on a flat cutout.
  ctx.save();
  bodyPath(ctx, len, plan.depth, plan.nose, bend);
  ctx.clip();
  const shade = cachedGradient(`fish-shade|${hKey}`, () => {
    const g = ctx.createLinearGradient(0, -hKey * 0.62, 0, hKey * 0.62);
    g.addColorStop(0, 'rgba(6,18,32,0.34)');
    g.addColorStop(0.34, 'rgba(6,18,32,0.05)');
    g.addColorStop(0.52, 'rgba(255,252,238,0.20)');
    g.addColorStop(0.72, 'rgba(255,252,238,0.04)');
    g.addColorStop(1, 'rgba(10,26,44,0.20)');
    return g;
  });
  ctx.fillStyle = shade;
  ctx.fillRect(-len * 0.55, -h * 0.7 + bend, len * 1.1, h * 1.4);
  // A wet sheen sweeping along the flank as the body rolls through a stroke.
  // Position and strength are quantised so the gradient itself is cacheable;
  // the sweep still moves in fine steps, it just reuses paint objects.
  const lenKey = Math.round(len);
  const sheenStep = Math.round(Math.sin(swim - 0.4) * 8) / 8;
  const sheenX = sheenStep * lenKey * 0.16;
  const sheenAlpha = Math.round((0.10 + exert * 0.10) * 20) / 20;
  const sheen = cachedGradient(`fish-sheen|${lenKey}|${sheenStep}|${sheenAlpha}`, () => {
    const g = ctx.createLinearGradient(sheenX - lenKey * 0.2, 0, sheenX + lenKey * 0.2, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, `rgba(255,255,255,${sheenAlpha})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    return g;
  });
  ctx.fillStyle = sheen;
  ctx.fillRect(-len * 0.55, -h * 0.7 + bend, len * 1.1, h * 1.4);
  // Gill-plate shadow: depth where the head meets the body.
  ctx.strokeStyle = 'rgba(8,20,34,0.30)';
  ctx.lineWidth = len * 0.028;
  ctx.beginPath();
  ctx.arc(len * 0.31, bend * 0.6, h * 0.36, -0.95, 0.95);
  ctx.stroke();
  ctx.restore();
  // Pectoral fin, rowing harder the harder the fish works.
  ctx.fillStyle = sp.colors.fin;
  ctx.save();
  ctx.translate(len * 0.16, h * 0.18 + bend);
  ctx.rotate(0.7 + Math.sin(swim * 2) * (0.22 + exert * 0.3));
  ctx.beginPath();
  ctx.ellipse(len * 0.09, 0, len * 0.11, len * 0.045, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Gill curve and eye.
  ctx.strokeStyle = 'rgba(10,20,30,0.35)';
  ctx.lineWidth = Math.max(1, len * 0.012);
  ctx.beginPath();
  ctx.arc(len * 0.3, bend * 0.6, h * 0.34, -0.9, 0.9);
  ctx.stroke();
  // Eye with a dark socket ring, so it reads at fight distance.
  ctx.fillStyle = 'rgba(8,18,30,0.45)';
  ctx.beginPath(); ctx.arc(len * 0.36, -h * 0.14 + bend * 0.5, Math.max(2.2, len * 0.046), 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0d1620';
  ctx.beginPath(); ctx.arc(len * 0.36, -h * 0.14 + bend * 0.5, Math.max(1.6, len * 0.032), 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath(); ctx.arc(len * 0.375, -h * 0.18 + bend * 0.5, Math.max(0.8, len * 0.013), 0, Math.PI * 2); ctx.fill();
  // Catfish whiskers / pike jaw / sturgeon snout details.
  if (sp.id === 'mist-catfish') {
    ctx.strokeStyle = 'rgba(230,238,242,0.85)';
    ctx.lineWidth = Math.max(1, len * 0.01);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(len * 0.48, bend * 0.2 + s * h * 0.08);
      ctx.quadraticCurveTo(len * 0.72, s * h * 0.3 + Math.sin(swim + s) * 3, len * 0.62, s * h * 0.62);
      ctx.stroke();
    }
  }
  if (sp.id === 'reed-pike') {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 4; i++) {
      const tx = len * (0.5 - i * 0.045);
      ctx.beginPath();
      ctx.moveTo(tx, bend * 0.2 + h * 0.05);
      ctx.lineTo(tx - len * 0.012, bend * 0.2 + h * 0.16);
      ctx.lineTo(tx - len * 0.03, bend * 0.2 + h * 0.05);
      ctx.fill();
    }
  }
  ctx.restore();
}

// A soft underwater shadow version: same silhouette, one flat colour.
// Fast path — tail, dorsal fin and body as flat fills only. A shadow has
// no pattern, eye or gradient to see, so it must not pay for them: this
// runs for every ambient fish, every frame.
export function drawFishShadow(ctx, sp, x, y, len, dir, swim, alpha) {
  const plan = BODY[sp.shape] || BODY.deep;
  const bend = Math.sin(swim) * len * (0.028 + 0.35 * 0.038);
  const headSteady = Math.sin(swim - 0.55) * len * 0.008;
  const h = len * plan.depth;
  const wag = Math.sin(swim - 0.9) * len * (0.11 + 0.35 * 0.13);
  ctx.save();
  ctx.translate(x, y + headSteady);
  ctx.scale(dir, 1);
  // Slightly deeper than the old flat colour: the full drawFish path used
  // to stack a shade gradient over the silhouette, darkening it further.
  ctx.globalAlpha = Math.min(0.85, alpha * 1.45);
  ctx.fillStyle = '#071c2e';
  if (sp.shape === 'junk') {
    ctx.beginPath(); ctx.ellipse(0, bend, len * 0.3, len * 0.34, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    return;
  }
  // Tail fin, wagging against the body bend (same geometry as drawFish).
  ctx.beginPath();
  ctx.moveTo(-len * 0.46, bend * 2.1);
  if (sp.shape === 'round') {
    ctx.quadraticCurveTo(-len * 0.66, -h * 0.62 + wag, -len * 0.8, -h * 0.1 + wag * 1.25);
    ctx.quadraticCurveTo(-len * 0.64, bend * 2.1 + wag * 0.6, -len * 0.8, h * 0.48 + wag * 1.25);
    ctx.quadraticCurveTo(-len * 0.66, h * 0.6 + wag, -len * 0.46, bend * 2.1);
  } else if (sp.shape === 'armored') {
    ctx.lineTo(-len * 0.82, -h * 0.95 + wag);
    ctx.lineTo(-len * 0.68, bend * 2.1 + wag * 0.5);
    ctx.lineTo(-len * 0.76, h * 0.55 + wag);
    ctx.closePath();
  } else {
    ctx.lineTo(-len * (0.5 + plan.tail), -h * 0.72 + wag);
    ctx.quadraticCurveTo(-len * 0.62, bend * 2.1 + wag * 0.5, -len * (0.5 + plan.tail), h * 0.72 + wag);
    ctx.closePath();
  }
  ctx.fill();
  // Dorsal fin.
  ctx.beginPath();
  ctx.moveTo(len * 0.18, -h * 0.44 + bend * 0.8);
  ctx.quadraticCurveTo(-len * 0.05, -h * (sp.shape === 'deep' ? 0.95 : 0.78) + bend * 1.2, -len * 0.3, -h * 0.36 + bend * 1.7);
  ctx.quadraticCurveTo(-len * 0.05, -h * 0.5 + bend * 1.3, len * 0.18, -h * 0.44 + bend * 0.8);
  ctx.fill();
  // Body silhouette.
  bodyPath(ctx, len, plan.depth, plan.nose, bend);
  ctx.fill();
  ctx.restore();
}
