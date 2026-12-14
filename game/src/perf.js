// perf.js — the frame-budget toolbox: pre-rendered glow sprites, cached
// gradients and offscreen layers, so a frame spends its time painting
// pixels instead of allocating paint objects. Everything here is a pure
// cache: same colours, same shapes, built once and blitted after.

export function makeCanvas(w, h, opaque = false) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  // An opaque layer (sky gradient, water body) blits as a plain copy
  // instead of an alpha blend over every pixel it covers — at 1280x720
  // that is most of a megapixel per layer per frame saved from blending.
  // The context must be requested before first use, so warm it up here.
  if (opaque) c.getContext('2d', { alpha: false });
  return c;
}

// --- Glow sprites -----------------------------------------------------------
// Every radial glow in the game is the same shape: a colour at some alpha
// in the middle fading to nothing at the rim. Render that once per colour
// at 128px, then drawImage it at whatever size/alpha the moment wants.
const glowSprites = new Map();
function glowSprite(rgb) {
  let sprite = glowSprites.get(rgb);
  if (sprite) return sprite;
  sprite = makeCanvas(128, 128);
  const g = sprite.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, `rgba(${rgb},1)`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  if (glowSprites.size > 24) glowSprites.clear();
  glowSprites.set(rgb, sprite);
  return sprite;
}

// Draw a soft round (or elliptical) glow centred at (x, y).
// rgb is "r,g,b"; alpha is the centre alpha, exactly like the old
// two-stop radial gradient it replaces.
export function drawGlow(ctx, x, y, r, rgb, alpha, ry = r) {
  if (alpha <= 0.003 || r <= 0) return;
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * Math.min(1, alpha);
  ctx.drawImage(glowSprite(rgb), x - r, y - ry, r * 2, ry * 2);
  ctx.globalAlpha = prev;
}

// --- Cached gradients -------------------------------------------------------
// CanvasGradient objects are immutable once built, so a gradient whose
// geometry and stops repeat can be built once and reused every frame.
// Callers pass a key that captures everything the gradient depends on;
// the maker runs only on a miss. Bounded: the map clears rather than grows.
const gradientCache = new Map();
export function cachedGradient(key, maker) {
  let grad = gradientCache.get(key);
  if (grad) return grad;
  grad = maker();
  if (gradientCache.size > 256) gradientCache.clear();
  gradientCache.set(key, grad);
  return grad;
}

// --- Offscreen layer cache --------------------------------------------------
// One slot per named layer. The caller supplies a key describing every
// input the layer depends on (quantised time-of-day bucket, scene, spot…);
// on a key change the layer is repainted once, otherwise it is blitted.
// Layers are painted at logical resolution (1280x720); the main canvas
// transform scales them exactly like it scaled the vector drawing, so
// sharpness matches the old path at DPR 1 and stays smooth above it.
const layers = new Map();
let layerScale = 1;
export function setLayerScale(scale) {
  if (scale > 0) layerScale = scale;
}
export function drawLayer(ctx, name, key, w, h, paint, dx = 0, dy = 0, destW = w, destH = h, opaque = false) {
  const pw = Math.round(w * layerScale), ph = Math.round(h * layerScale);
  const fullKey = `${key}|@${layerScale}`;
  let layer = layers.get(name);
  if (!layer || layer.key !== fullKey || layer.canvas.width !== pw || layer.canvas.height !== ph) {
    const canvas = layer && layer.canvas.width === pw && layer.canvas.height === ph
      ? layer.canvas : makeCanvas(pw, ph, opaque);
    const g = canvas.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, pw, ph);
    g.scale(layerScale, layerScale);
    paint(g);
    layer = { key: fullKey, canvas };
    layers.set(name, layer);
  }
  ctx.drawImage(layer.canvas, dx, dy, destW, destH);
  return layer.canvas;
}

// --- Reusable style buckets -------------------------------------------------
// Batched drawing groups hundreds of tiny shapes by quantised style
// (alpha, line width, colour). A fresh Map with string keys and fresh
// segment arrays every frame is pure allocation churn; instead each
// batch site owns a fixed set of number arrays, cleared by length and
// refilled. After warmup a frame allocates nothing here.
export function makeBuckets(count) {
  const buckets = [];
  for (let i = 0; i < count; i++) buckets.push([]);
  return buckets;
}
export function clearBuckets(buckets) {
  for (let i = 0; i < buckets.length; i++) buckets[i].length = 0;
}

// Quantise a 0..1 value into coarse buckets for cache keys: the palette
// drifts over a six-minute day, so 1/256 steps repaint a backdrop about
// every 1.4 seconds and the colour step between buckets is invisible.
export function bucket(value, steps = 256) {
  return Math.round(Math.min(1, Math.max(0, value)) * steps);
}
