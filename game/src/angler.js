// angler.js — the fisher on the pier: straw hat, teal coat, a rod that bends
// with real tension, and the line itself — slack curve when waiting, a singing
// straight edge when a fish is on, droplets flying off it as it tightens.

import { cachedGradient, drawGlow } from './perf.js';

export const ANGLER_X = 268;
export const DECK_Y = 336; // WATER_Y + 14, kept in step with render.js

// Rod geometry: shoulder pivot, rod length, tip position for a given pose.
// pose: { aimAngle, bend (0..1), castSwing (0..1 or -1), reelShake }
export function rodTip(pose) {
  const shoulder = { x: ANGLER_X + 14, y: DECK_Y - 96 };
  const len = 252;
  let angle = pose.aimAngle;
  if (pose.castSwing >= 0) {
    // Back-swing then whip forward: angle sweeps from up-back to forward-down.
    const t = pose.castSwing;
    angle = -2.25 + (pose.aimAngle + 2.25) * (t * t * (3 - 2 * t));
  }
  const bendDrop = pose.bend * 58;
  const shake = pose.reelShake ? Math.sin(pose.reelShake * 46) * 2.2 * pose.bend : 0;
  return {
    shoulder,
    tip: {
      x: shoulder.x + Math.cos(angle) * len,
      y: shoulder.y + Math.sin(angle) * len + bendDrop + shake,
    },
    angle,
    len,
  };
}

export function drawAngler(ctx, pose, pal, time) {
  const x = ANGLER_X;
  const feet = DECK_Y;
  const breathe = Math.sin(time * 1.7) * 1.4;
  // The body tells the story: braced back against the pull while reeling,
  // deeper still at high tension, lunging forward through the cast.
  const reelLean = pose.reelActive ? -7 - pose.bend * 7 : 0;
  const lean = pose.bend * 10 + reelLean
    + (pose.castSwing >= 0 ? Math.sin(pose.castSwing * Math.PI) * -6 : 0);
  const hip = { x: x + lean * 0.4, y: feet - 58 };
  const shoulder = { x: x + 14 + lean, y: feet - 96 + breathe * 0.4 };
  const head = { x: shoulder.x + 3, y: shoulder.y - 24 };

  // Soft shadow on the planks.
  ctx.fillStyle = 'rgba(10,18,30,0.30)';
  ctx.beginPath(); ctx.ellipse(x + 8, feet + 3, 40, 7, 0, 0, Math.PI * 2); ctx.fill();

  // Legs: dark trousers, boots planted apart against the pull.
  ctx.strokeStyle = '#2c3550';
  ctx.lineWidth = 13;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(hip.x, hip.y); ctx.lineTo(x - 15, feet - 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(hip.x, hip.y); ctx.lineTo(x + 24, feet - 4); ctx.stroke();
  ctx.fillStyle = '#1d2438';
  ctx.beginPath(); ctx.ellipse(x - 17, feet - 2, 13, 5.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + 28, feet - 2, 13, 5.5, 0, 0, Math.PI * 2); ctx.fill();

  // Teal coat with a sash, flaring a little in the evening breeze.
  // The coat gradient's geometry barely moves (breathing), so it is cached
  // on a 4px grid instead of rebuilt every frame.
  const coatTop = Math.round(shoulder.y / 4) * 4;
  ctx.fillStyle = cachedGradient(`coat|${coatTop}`, () => {
    const g = ctx.createLinearGradient(x, coatTop, x, hip.y + 16);
    g.addColorStop(0, '#1f7a72');
    g.addColorStop(1, '#155a58');
    return g;
  });
  ctx.beginPath();
  ctx.moveTo(shoulder.x - 17, shoulder.y - 4);
  ctx.quadraticCurveTo(shoulder.x + 20, shoulder.y - 8, shoulder.x + 19, shoulder.y + 22);
  ctx.quadraticCurveTo(hip.x + 24 + Math.sin(time * 2.3) * 2.5, hip.y + 14, hip.x + 8, hip.y + 18);
  ctx.lineTo(hip.x - 20, hip.y + 16);
  ctx.quadraticCurveTo(shoulder.x - 22, shoulder.y + 26, shoulder.x - 17, shoulder.y - 4);
  ctx.closePath(); ctx.fill();
  // Warm lantern rim along the coat's lit edge as dark falls.
  if (pal && pal.dark > 0.18) {
    ctx.strokeStyle = `rgba(255,190,96,${0.14 + pal.dark * 0.30})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(shoulder.x + 18, shoulder.y - 2);
    ctx.quadraticCurveTo(shoulder.x + 21, shoulder.y + 24, hip.x + 14, hip.y + 16);
    ctx.stroke();
  }
  ctx.fillStyle = '#e8a13d';
  ctx.fillRect(hip.x - 19, hip.y - 6, 42, 8);
  ctx.fillStyle = '#c97e24';
  ctx.fillRect(hip.x + 14, hip.y - 6, 5, 20);

  // Head, hair bun, straw hat with a red band.
  ctx.fillStyle = '#f2c49b';
  ctx.beginPath(); ctx.arc(head.x, head.y, 14.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3a2a22';
  ctx.beginPath(); ctx.arc(head.x - 11, head.y - 9, 6.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8c97a';
  ctx.beginPath(); ctx.ellipse(head.x + 2, head.y - 11, 27, 7.5, -0.06, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(head.x - 13, head.y - 11);
  ctx.quadraticCurveTo(head.x + 2, head.y - 30, head.x + 17, head.y - 11);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#c9402e';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(head.x - 12, head.y - 12.5); ctx.lineTo(head.x + 16, head.y - 12.5); ctx.stroke();
  // Face in profile: one eye, watching the bobber.
  ctx.fillStyle = '#26303e';
  ctx.beginPath(); ctx.arc(head.x + 9, head.y - 1, 1.9, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(160,90,60,0.8)';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(head.x + 10, head.y + 5, 4, 0.3, 1.6); ctx.stroke();

  // Arms reaching to the rod grip; the far arm cranks the reel while fighting.
  const { tip, angle } = rodTip({ ...pose, aimAngle: pose.aimAngle });
  const grip = {
    x: shoulder.x + Math.cos(angle) * 44,
    y: shoulder.y + Math.sin(angle) * 44 + pose.bend * 8,
  };
  const grip2 = {
    x: shoulder.x + Math.cos(angle) * 74,
    y: shoulder.y + Math.sin(angle) * 74 + pose.bend * 14,
  };
  ctx.strokeStyle = '#1a6b64';
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(shoulder.x - 4, shoulder.y + 6);
  ctx.quadraticCurveTo((shoulder.x + grip.x) / 2, (shoulder.y + grip.y) / 2 + 14, grip.x, grip.y);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(shoulder.x + 8, shoulder.y + 8);
  ctx.quadraticCurveTo((shoulder.x + grip2.x) / 2 + 4, (shoulder.y + grip2.y) / 2 + 16, grip2.x, grip2.y);
  ctx.stroke();
  ctx.fillStyle = '#f2c49b';
  ctx.beginPath(); ctx.arc(grip.x, grip.y, 6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(grip2.x, grip2.y, 6, 0, Math.PI * 2); ctx.fill();

  drawRod(ctx, shoulder, tip, angle, pose);
  return { tip, grip };
}

function drawRod(ctx, shoulder, tip, angle, pose) {
  // The rod is a tapered curve: straight at rest, a deep arc under load.
  const bend = pose.bend;
  const mid = {
    x: shoulder.x + Math.cos(angle) * 150,
    y: shoulder.y + Math.sin(angle) * 150 + bend * 26,
  };
  const butt = {
    x: shoulder.x - Math.cos(angle) * 34,
    y: shoulder.y - Math.sin(angle) * 34,
  };
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#8a5a33';
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(butt.x, butt.y);
  ctx.quadraticCurveTo(shoulder.x + Math.cos(angle) * 60, shoulder.y + Math.sin(angle) * 60 + bend * 6, mid.x, mid.y);
  ctx.stroke();
  ctx.strokeStyle = '#a8743f';
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(mid.x, mid.y);
  ctx.quadraticCurveTo(
    shoulder.x + Math.cos(angle) * 212,
    shoulder.y + Math.sin(angle) * 212 + bend * 46,
    tip.x, tip.y,
  );
  ctx.stroke();
  // Guide rings along the blank.
  ctx.strokeStyle = 'rgba(220,228,238,0.85)';
  ctx.lineWidth = 1.6;
  for (const f of [0.42, 0.62, 0.8, 0.94]) {
    const gx = shoulder.x + (tip.x - shoulder.x) * f;
    const gy = shoulder.y + (tip.y - shoulder.y) * f + Math.sin(f * Math.PI) * bend * 12;
    ctx.beginPath(); ctx.arc(gx, gy + 4, 3.4, 0, Math.PI * 2); ctx.stroke();
  }
  // Reel under the grip, spool spinning while you crank.
  const rx = shoulder.x + Math.cos(angle) * 56;
  const ry = shoulder.y + Math.sin(angle) * 56 + 13 + bend * 9;
  ctx.fillStyle = '#39445c';
  ctx.beginPath(); ctx.arc(rx, ry, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c8d2de';
  ctx.beginPath(); ctx.arc(rx, ry, 6.5, 0, Math.PI * 2); ctx.fill();
  const spin = pose.reelSpin || 0;
  ctx.strokeStyle = '#39445c';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(rx, ry);
  ctx.lineTo(rx + Math.cos(spin) * 15, ry + Math.sin(spin) * 15);
  ctx.stroke();
  ctx.fillStyle = '#e8543d';
  ctx.beginPath();
  ctx.arc(rx + Math.cos(spin) * 16, ry + Math.sin(spin) * 16, 3.6, 0, Math.PI * 2);
  ctx.fill();
}

// The line from rod tip to bobber / fish. `taut` 0 = slack catenary, 1 = bar-tight.
export function drawLine(ctx, tip, target, taut, time) {
  if (taut > 0.62) {
    // Bar-tight: a straight singing edge from tip to fish, trembling slightly.
    ctx.strokeStyle = 'rgba(255,244,214,0.96)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(target.x, target.y + Math.sin(time * 31) * taut * 1.4);
    ctx.stroke();
    return { midX: (tip.x + target.x) / 2, midY: (tip.y + target.y) / 2 };
  }
  const sag = (1 - taut) * Math.min(120, Math.abs(target.x - tip.x) * 0.22 + 26);
  const midX = (tip.x + target.x) / 2;
  const midY = Math.max(tip.y, target.y) + sag + Math.sin(time * 3.1) * (1 - taut) * 2;
  ctx.strokeStyle = taut > 0.75 ? 'rgba(255,244,214,0.95)' : 'rgba(235,242,248,0.8)';
  ctx.lineWidth = taut > 0.75 ? 1.9 : 1.4;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.quadraticCurveTo(midX, midY, target.x, target.y);
  ctx.stroke();
  return { midX, midY };
}

// Red-and-white bobber; `dip` 0..1 sinks it, `glow` for the night lure.
export function drawBobber(ctx, x, y, dip, glow, time) {
  const bob = Math.sin(time * 2.6 + x * 0.02) * 2;
  const yy = y + bob + dip * 13;
  if (glow) drawGlow(ctx, x, yy, 34, '140,255,210', 0.55);
  ctx.save();
  ctx.translate(x, yy);
  ctx.rotate(Math.sin(time * 2.2) * 0.12 + dip * 0.3);
  ctx.fillStyle = '#e8402e';
  ctx.beginPath(); ctx.arc(0, 0, 8.5, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#f7f3e8';
  ctx.beginPath(); ctx.arc(0, 0, 8.5, 0, Math.PI); ctx.fill();
  ctx.fillStyle = '#26303e';
  ctx.fillRect(-8.5, -1.2, 17, 2.4);
  ctx.strokeStyle = '#26303e';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(0, -17); ctx.stroke();
  ctx.fillStyle = glow ? '#8cffd2' : '#ffd94d';
  ctx.beginPath(); ctx.arc(0, -19, 3.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  return yy;
}
