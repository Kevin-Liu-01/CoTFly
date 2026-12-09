# CoTFly

The standalone CoTFly root console pairs an original procedural fruit fly and miniature armored cockpit with the actual Claude of Tanks solo game in a same-origin iframe. The intended host is `fly.kevinliu.studio`.

## Run and publish

Install with `npm ci`, run `npx vite --host 127.0.0.1 --port 5193`, and open `/`. `npm run build` includes `index.html`. The console builds directly as `index.html`, with legacy `/fly` links redirected to `/`; the iframe explicitly uses `/game.html`. The production domain is `fly.kevinliu.studio`.

## Cockpit and game controls

The fly wears an olive tanker helmet with earphones and a microphone. Its middle legs grip the rotating steering wheel; the rear legs move the ball. Forelegs reach aim, look, fire, missile-selection and repair controls, with a 90 ms contact delay before activation. The cockpit includes armored sides, bolts, guarded switches and a live instrument display showing speed, armor, reload and visible-target bearing/range.

Choose any of the 316 vehicles and 33 battlefields of Claude of Tanks release 281 before deployment (the catalog is generated from the game's registries by `tools/cotfly-catalog.mjs`). A selection during battle applies on New fly. Missile-equipped vehicles use their actual guided ammunition, switch to cannon when appropriate, and handle missile-only vehicles. Normal game actions own kit cooldowns, ammunition, firing, aiming, movement, damage and outcomes. The fly prioritizes fire extinguishing, damaged modules and injured crew when their kits are available. The adapter listens for canonical consumable-use receipts.

With no spotted target, the controller follows an authored search cue instead of a slow weave: the point where it last saw an enemy, for 30 simulation seconds or until within 20 m, else the centroid of the enemy team's starting positions until within 60 m. The fly follows the cue along waypoints from the game's bot route planner (`planBotRoute` over the battle's navigation grid), replanned when the cue moves 25 m, every 10 s, or when stuck. The cue is a map fact a player would also know; targeting, aiming and firing still use only spotted tanks with clear sightlines. The console's weapon and target cards show the fly's own score: hits on its shots and enemy tanks it destroyed, counted only while the fly drives.

Pause freezes simulation advancement. Sugar stimulates the neural model and reduces engagement distance for 15 simulation seconds. The battle view is watch-only, because the point is that the fly plays. The embedded game takes no pointer, wheel or keyboard input, and its settings gear is hidden. There is no human takeover (removed 2026-12-09). New fly creates a fresh round and brain state. Orbit/Top and drag/zoom control the specimen view. The compound-eye overlay is decorative; actual sensing uses spotted targets with clear world sightlines and three obstacle feelers.

## Neural simulation and provenance

`connectome.ts` runs 124 identified MaleCNS cells (75 mAL and 49 P1-related pC1) connected by 1,106 measured direct anatomical edges exported in Fruitless's reduced circuit. The original body IDs, types and synapse counts are retained. At 1 ms substeps, leaky integrate-and-fire neurons integrate voltage, reset after crossing threshold, observe a refractory period, and send inhibition through measured edges. No recorded spike playback is used.

Assumed dynamics: 20 ms membrane constant; −65 mV rest/reset; −50 mV threshold; 3 ms refractory period; 12 ms inhibitory decay. Counts are normalized by the mean selected incoming total. GABA annotation motivates the inhibitory sign; it is a model assumption, not a measured physiological sign table. Threat and sugar encoding, physiological constants and motor mappings are authored game adaptations. This is not a reproduction of Fruitless's courtship experiment or its separate 166,606-neuron whole-CNS simulation.

The P1-related population's smoothed firing rate modulates driving gain in `controller.ts`. An authored 24-channel recurrent rate network in `brain.ts` maps battle senses into bounded motor commands; deterministic collision recovery and turret interlocks constrain them. This preserves a causal connection from measured-circuit activity to gameplay without claiming tank behavior is biological.

`brainView.ts` displays the selected cells' actual soma coordinates and decimated sampled neurites in a rotatable Three.js cluster. Dim, filtered background soma points provide anatomical context only; they are not simulated. Cell selection exposes body ID, type, membrane voltage, smoothed Hz, cumulative spikes and measured connection count. The six-second raster records increases in live cumulative spike counts, one row per simulated cell, at 30 Hz telemetry cadence. Multiple spikes in a bin share one raster mark. Colors and afterglow aid visibility.

Data from [Fruitless](https://github.com/nicodunks/fruitless) and [MaleCNS](https://male-cns.janelia.org/download/) is CC BY 4.0. Exact upstream revision, credits and modifications are in `src/fly/data/NOTICE.md`. No upstream fly meshes or code were copied. Other inspirations: [flybody](https://github.com/TuragaLab/flybody), [MuJoCo Menagerie](https://github.com/google-deepmind/mujoco_menagerie), [NeuroMechFly](https://github.com/NeLy-EPFL/flygym), and [Nature's fly locomotion paper](https://www.nature.com/articles/s41586-025-09029-4).

## Release 281 port — 2026-12-09

The game source is Claude of Tanks release 281 (`17521871a4`), imported whole, with the fly added through narrow guards in `src/main.ts` (the `flyEmbedded` boot path skips the garage, tutorial and studio surfaces) and two engine additions: `cameraRig.trackSniperTarget` and the runtime's `beforeStep`/`afterStep` hooks around `simStep`. `game.html` carries no inline script, matching 281's `script-src 'self'` policy; `public/fly-arena-guard.js` reports load failures to the console until the fly runtime installs (after that the runtime reports its own start failures; 281 raises a non-fatal error while loading that the guard used to show as a failed load) and sends direct visits to `/`. While the fly drives, `game.html` hides the game's key-hint strip and first-use tips, since no one is at the keyboard.

`tools/cotfly-card/` is a dev-only scene (never built) that renders the fly from `flyModel.ts` on a modern tank from `createTank`, ringed by other tanks: `npx vite --host 127.0.0.1 --port 5193`, then `/tools/cotfly-card/index.html?hero=m1a2_abrams_sepv3`. Its parameters are listed at the top of `scene.ts`.

`tools/cotfly-headless.mjs` drives the player seat with the fly in seeded headless solo battles on the real simulation and bots (no browser), scoring from the battle's own events, and `--fly=DIR` runs another revision's `src/fly`. On seeds 1–8 (M1A1, Standard, 240 s cap), against the fly before the cue: battles with a sighting 7 → 8, mean first sighting 61 s → 37 s, time with an enemy in sight 47% → 74%, closest approach 59 m → 32 m, mean damage dealt 873 → 983; kills 4 → 1 and battles survived to the cap 4 → 0, because the fly now reaches the fight instead of weaving or sitting against an obstacle.

Browser receipt, 2026-12-09 (agent-browser, M1A1 on Sirocco Wadi, 1440 × 900 then 390 × 844; one run each, so single-battle numbers): the live site (pre-281) saw a target 64% of the time and was destroyed at 70 s; the plain 281 port saw no target in 83 s and showed the guard's false load error; the improved build saw its first target at 35 s, scored 3 hits from 4 shots (516 damage) and was destroyed at 56 s, with no load error. At 390 × 844 the improved build's Battle, Pilot and Neural tabs each fill the screen with the score on the stat cards (screenshots; scroll height not measured). Shots and metrics are in `.qa-fly/` of the working tree (not committed).

## Boundaries and verification

The lab and arena validate message origin and source. Fly modules load only for the lab or embedded `?fly-agent=1` solo game. Normal multiplayer is unaffected. Hidden pages pause. No fleet geometry, armor profiles or combat rules change.

Focused checks are registered in the core suite and in `npm run test:fly`: the catalog parity check, `embedded.selftest.mjs`, `controller.selftest.mjs`, `connectome.selftest.mjs`, `runtime.selftest.mjs`. The runtime check also covers the search cue (enemy start, last sighting, expiry) and that only the fly's own hits and kills on enemies score. They cover deterministic spiking, frame partition invariance, inhibitory-edge ablation, sugar responses, spotting, turret alignment, physical contact delays, kit cooldowns, depleted missiles, missile-only vehicles, pause. Existing `playerBattleActions.selftest.mjs` checks canonical kit/ammo actions. Run `npm run typecheck` and `npm run build` as integration checks.

The earlier full `npm test` run was stopped during its extensive fleet-geometry pretest sweep; no full-suite pass is claimed. Browser verification covers desktop/mobile alignment, a real selected-vehicle deployment, live shots, spike telemetry, inspector selection, pause/resume, sugar, takeover, and specimen views.

## Verification receipt — 2026-09-12

Type checks, the public production build, all three fly tests, canonical player battle actions, battle frame runtime and frame scheduler checks passed. Agent-browser verified 1440 × 1100 and 390 × 844 layouts without horizontal overflow. Live Sheridan guided fire scored a 1,000-damage penetrating hit; Bradley used TOW ammunition. Live telemetry showed cumulative neuron spikes, sugar-driven P1 output and a 41.5 Hz selected pC1 cell. Pause preserved the timer, membrane readout and raster exactly. Human takeover bypassed the brain and cleared all pressed keys. Both specimen views and cell selection worked. A ResizeObserver warning found during viewport changes was fixed by deferring canvas resizing to animation frames; repeated desktop/mobile resizing then produced no captured errors. The production preview remains available on port 5194.

## Console layout and render budget

The presentation uses a viewport-sized instrument casing, a slim control rail, two left monitors (pilot and neurons), a large battlefield display, and four aligned telemetry instruments. Perspective applies to the decorative casing so text and input coordinates remain sharp and flat. Static CSS borders, gradients and shadows provide depth; there are no animated filters or pointer-driven page transforms.

At widths up to 900 px, Battle / Pilot / Neural switches select a full-height display while retaining vehicle controls and telemetry. This avoids squeezing all three monitors onto a phone or requiring a long page. Desktop expansion temporarily gives the battlefield the full main area.

All 124 neurite clouds now share one point draw with a dynamic color buffer; context, soma, links and selection marker remain separate (five brain-scene draw calls total). Connection counts are cached. Brain rendering remains demand-driven. The specimen caps active rendering at 30 fps (10 fps with reduced motion); it settles camera/control changes and stops drawing while idle or paused. Both auxiliary renderers skip hidden tab surfaces. The tank simulation's fixed-step timing is unchanged.

Console verification: 1366 × 768 and 1440 × 900 desktop layouts and the 390 × 844 phone layout fit without document scrolling. A live Bradley battle continued while the phone displayed the neural tab; the hidden specimen produced no draw calls. The visible brain issued 120 draws over a 1.2-second sample (five draws per rendered update). After pause settled, auxiliary WebGL draw calls were zero and both the timer and spike raster were unchanged. No browser errors were captured during these checks. Taking human control switches the phone display back to Battle.

The neuron inspector defaults to automatic activity tracking. Its selector lists up to eight currently active cells ranked by smoothed firing rate (at least 1 Hz), with an explicit selection retained while it remains active. Automatic tracking uses 20% hysteresis to reduce flicker; a quiet selected cell returns to automatic tracking. Rankings refresh at most twice per second while the selected cell is active, and option lists remain stable while the selector has focus. No activity is fabricated before deployment: the inspector says Awaiting spikes.
