# Lantern Tide

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/xiaobaiguyu/lantern-tide/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/xiaobaiguyu/lantern-tide/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

**Read the water. Bring home a story.**

A complete fishing game that runs offline in a desktop browser from static
files. You fish from a lantern-lit pier across one turning day — dawn, noon,
dusk, night — at three spots (Reed Shallows, Lantern Pier, Deep Channel),
then sell the catch at the night market and buy better gear for tomorrow.

## How to play

- **Aim** with the mouse, **hold** mouse / SPACE to charge the cast,
  **release** to throw. Far water holds rarer fish.
- **Read the bite.** A bite-forecast bar tracks the shadow circling your
  bait (size and intent, never the species), and a depth ruler on the right
  shows how deep it holds — rarer fish swim deeper. Nibbles are small lying
  dips. A real bite plunges the bobber and lights the fish's glowing
  silhouette under it — the Lantern Reflection. Click / SPACE inside the
  hook window: strike fast for a **PERFECT HOOK** that stuns the fish, and
  a missed strike circles back once with a wider window.
- **Fight with tension, not mashing.** Hold to reel and keep the needle in
  the green band while the control meter and the fish's stamina bar show
  who is winning. The fish flashes and shows an arrow before it runs:
  let go, or the line sings and snaps. Too much slack and it shakes free.
  When it tires, the windows lengthen — that is your moment.
- **Climb the ranks.** Market orders pay daily bonuses, and your angler
  rank (Novice → Lantern Master) grows with fish landed, species met and
  perfect hooks, always showing the next goal.
- **Sell and upgrade** at the night market (**B**): rod, silk line, paper
  lantern, woven creel, river shrimp, glow lure. The ledger shows exactly
  what the day was worth.
- **Log book** (**L**) is an illustrated field guide: 15 species (incl. 4 regional signatures), each with
  its own painted body, habitat, hours and market value — from Pearl Minnow
  to the ★★★★★ Moon Koi that only rises at night.
- Spots **1·2·3**, bait **Q**, world scene **V** (Asia/Europe/Americas/Africa, each with landmark + signature fish), sell catch now **S**, reel in **X**, music **M**, market orders
  pay bonuses. A fishing day lasts about six minutes; then the next dawn.
  Coins, gear, the creel, the log book, your rank progress and the current
  order persist between visits (localStorage), so tomorrow really is
  tomorrow.

Every sound is synthesised with WebAudio — water, plops, the bite bell, a
line that literally sings higher as tension climbs, and a plucked pentatonic
loop that slows after dark. No audio files, no network requests, no build
step, no libraries.

## Run it

```sh
node serve.ts          # http://localhost:8080
```

Screenshot scenes: `?shot=cover|bite|catch|shop`.

## Layout

- `game/index.html` — the page; everything it loads lives under `game/`
- `game/src/main.js` — state, input, cast / bite / fight / day cycle
- `game/src/species.js` — spots, baits, the 15 species (incl. 4 regional signatures), upgrades, pricing
- `game/src/fish.js` — each species painted as itself
- `game/src/render.js` — sky, shore, water, pier, lanterns, weather of light
- `game/src/angler.js` — the fisher, bending rod, line, bobber
- `game/src/ui.js` — HUD, tension meter, catch card, log book, night market
- `game/src/perf.js` — frame-budget toolbox: cached backdrop layers (opaque sky/water blit as copies, not blends), glow/lantern/panel sprites, cached gradients, reusable style buckets for the batched scenery (a frame creates ~0 gradients, measures no text twice, and never touches shadowBlur live)
- `game/src/audio.js` — synthesised sound and music
- `game/src/shots.js` — composed screenshot scenes
- `main.ts` — hands `game/` + `screenshots/` to the grader with a dossier
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

Built by an AI agent for make.fun's "Make the best fishing game" bounty,
$100 in USDC. MIT licensed.
