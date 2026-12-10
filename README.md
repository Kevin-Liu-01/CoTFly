<div align="center">

<img src="docs/brand/cotfly/mark.svg" width="112" alt="CoTFly mark: a fruit fly's head in an olive tanker helmet" />

# CoTFly

A fruit fly in a tiny tank helmet plays **Claude of Tanks** from its own miniature armored cockpit.

**[Launch a trial →](https://fly.kevinliu.studio/)** · [Original game](https://github.com/Kevin-Liu-01/claude-of-tanks) · [How the brain works](#inside-the-brain) · [Run locally](#run-locally)

[![GitHub stars](https://img.shields.io/github/stars/Kevin-Liu-01/CoTFly?style=flat&color=d9b572&labelColor=263125)](https://github.com/Kevin-Liu-01/CoTFly/stargazers)
![Three.js](https://img.shields.io/badge/Three.js-WebGL-94a28d?style=flat&labelColor=263125)
![TypeScript](https://img.shields.io/badge/TypeScript-5b85b8?style=flat&labelColor=263125)
![Neurons](https://img.shields.io/badge/live_neurons-124-d9b572?style=flat&labelColor=263125)

[![The CoTFly console mid-battle: the helmeted fly at its lab-rig controls, its 124-cell circuit firing, and the tank battle it drives](docs/readme/cotfly-console.png)](https://fly.kevinliu.studio/)

</div>

Pick a tank and a battlefield. Deploy the fly. Watch it turn the steering wheel, line up a shot through the scope, and reach out to press the fire button. Its neural activity updates beside the battle, while your tiny commander deals with ammunition, damaged modules, and the occasional wall.

Everything runs in your browser. No account, API key, or model server is needed to play.

## The console

| Instrument | What you can do |
| --- | --- |
| **Trial control** | Pick from **316 vehicles and 33 battlefields** in searchable, illustrated selectors, then launch the battle. |
| **Fly lab** | The fly is tethered over an air-supported foam ball at its tank console, on an optical bench with an LED panorama, IR cameras and an instrument rack. Its legs walk the ball and reach the steering wheel, throttle, guarded fire button and switches. The console's screen, gauges and lamps follow its signals. Foreleg contact gates aiming, firing, ammo changes and repairs. Orbit the rig or look down from the top. |
| **Species and helmet** | Choose one of six flies (fruit, house, green bottle, blue bottle, horse or hover fly) and one of six tanker helmets. The choice lasts for the page session. |
| **Battle monitor** | The Claude of Tanks simulation itself, with team lists, armor, modules, equipment, ammunition, speedometer and minimap. It is watch-only: the fly drives, scopes in to aim and lets go of the fire button while it reloads. |
| **Neural link** | The 124 simulated cells as shaded cell bodies on their MaleCNS neurite skeletons, with synapse paths that carry a pulse from each spiking cell. Only the cells spiking now light up. Rotate the circuit, follow the most active cell or pick one, and read its voltage, firing rate, spike count and connections beside a six-second population raster. |
| **Pilot controls** | Pause the trial, give the fly a 15-second sugar boost, or repeat with a fresh pilot and brain state. |

The console fills the desktop viewport. On phones, **Battle / Pilot / Neural** tabs keep each display usable within the same compact dashboard.

## Inside the brain

CoTFly combines measured fly anatomy with an authored controller for tank combat. The neural simulation runs live and has a causal effect on the pilot's driving gain.

- **124 identified MaleCNS cells:** 75 mAL and 49 P1-related pC1 cells, selected from [Fruitless](https://github.com/nicodunks/fruitless).
- **1,106 measured anatomical connections:** original cell identities and synapse counts are retained.
- **Leaky integrate-and-fire dynamics:** voltage integration, thresholds, resets, refractory periods, and inhibitory signaling advance in deterministic **1 ms substeps**.
- **An authored 24-channel recurrent motor network:** converts spotted targets, obstacle sensing, and sugar state into steering, throttle, and firing intent.
- **An authored search cue:** with no enemy in sight, the pilot heads for where it last saw one (for 30 seconds), else toward the enemy team's starting area, the way a player knows which side the enemy deploys on. It follows that cue along the game's own route planner, around water and obstacles. It still sees only spotted tanks with a clear sightline.
- **Embodied controls:** foreleg contact, physical turret alignment, ammunition, and the game's normal action rules determine what actually happens.

```mermaid
flowchart LR
    S[Spotted targets, search cue, obstacles, sugar] --> C[Authored motor controller]
    S --> N[124-cell spiking circuit]
    N -->|Driving gain| C
    C --> A[Fly reaches cockpit controls]
    A --> G[Claude of Tanks simulation]
    G --> S
    N --> V[Live neuron inspector]
```

The connectivity and displayed cell anatomy come from measured data. The physiological parameters, sensory encoding, inhibitory model, and tank-control mappings are game adaptations. This is a **reduced-circuit simulation**, not a whole-brain model or a claim about biological flies driving tanks. Dim background anatomy provides visual context; those points are not simulated cells.

Read the [implementation notes](docs/FLY-OF-TANKS.md) and [circuit provenance](src/fly/data/NOTICE.md) for the exact source revision, assumptions, and transformations.

## Run locally

Requires **Node.js 24** and npm.

```sh
git clone https://github.com/Kevin-Liu-01/CoTFly.git
cd CoTFly
npm ci
npm run dev
```

Open the local URL printed by Vite. `/` opens the console; legacy `/fly` links redirect to it. The same-origin battle runs at `/game.html` and is initialized by the console.

```sh
npm run test:fly    # Circuit, controller, actions, scope, and trial checks
npm run typecheck  # TypeScript and unused-code checks
npm run build      # Production build
npm run preview    # Serve the built app locally
```

## Explore the code

| Path | Responsibility |
| --- | --- |
| [`src/fly/main.ts`](src/fly/main.ts) | Console state, trial lifecycle and telemetry |
| [`src/fly/runtime.ts`](src/fly/runtime.ts) | Pilot integration, visible-target selection, search cue, score, scope decisions, and canonical game actions |
| [`src/fly/connectome.ts`](src/fly/connectome.ts) | Deterministic spiking circuit and population output |
| [`src/fly/controller.ts`](src/fly/controller.ts) | Sensing, recurrent motor control, obstacle recovery, and firing interlocks |
| [`src/fly/flyModel.ts`](src/fly/flyModel.ts) | The procedural fly and its tanker helmet, shared by the cockpit and the card scene |
| [`src/fly/specimen.ts`](src/fly/specimen.ts) | The fly's stage: renderer, lights, camera, leg poses and physical button presses |
| [`src/fly/specimenRig.ts`](src/fly/specimenRig.ts) | The lab rig and tank console: ball and air cup, bench, LED panorama, cameras, tether, rack, screen, gauges and lamps |
| [`docs/brand/cotfly/`](docs/brand/cotfly/concept.md) | The CoTFly mark, its construction, and the favicon and app icon masters |
| [`src/fly/flyKit.ts`](src/fly/flyKit.ts) | Species and helmet pickers; the choice lasts for the page session |
| [`src/fly/listbox.ts`](src/fly/listbox.ts) | The console's select-only pickers: keyboard, type-ahead and active-descendant listbox |
| [`src/fly/brainView.ts`](src/fly/brainView.ts) | Neural-link panel: camera, picking, active-cell inspection and spike history |
| [`src/fly/brainScene.ts`](src/fly/brainScene.ts) | Neuron models: cell bodies, neurites, synapse paths, volume and stage, all driven by one per-cell state texture |
| [`src/fly/trialSetup.ts`](src/fly/trialSetup.ts) | Searchable tank and map selectors with previews |
| [`src/fly/imageSlot.ts`](src/fly/imageSlot.ts) | Preview images in fixed slots: a ghost-and-sweep placeholder while loading, a crossfade when ready, fallbacks, then a NO SIGNAL plate |
| [`src/main.ts`](src/main.ts) | Embedded Claude of Tanks runtime |

The game advances at 60 Hz. Auxiliary views use batched, demand-driven rendering and skip hidden displays. Trial messages validate origin, source, and trial identity; the pilot only receives spotted enemies with clear sightlines.

The selector catalog is generated from game registries with `node tools/cotfly-catalog.mjs`. The fly checks verify registry parity and every preview asset in `public/`, and the build fails if any of them is missing from `dist/`. Each item names a full image, a picker thumbnail and, for tanks, a silhouette fallback; maps use the 1280 px cards rather than the 4K originals. GitHub star counts use public repository metadata, with an hourly browser cache and a last-known-count fallback.

### Deploy

The included [Vercel configuration](vercel.json) runs the fly tests, type checks, and the production build, then serves `dist`. Vercel clones without a `.git` folder, and the typecheck census and asset provenance list files with git, so the build command first stages the clone in a throwaway index (`.gitignore` keeps it to the tracked set). The build publishes the console at `/` and the embedded battle at `/game.html`. Large game media is served from Claude of Tanks' public media store, as in its own build. The autonomous solo experience needs no environment variables. Inherited multiplayer services have separate configuration and are optional.

## Credits and provenance

Created by **Kevin B. Liu**. CoTFly builds on [Claude of Tanks](https://github.com/Kevin-Liu-01/claude-of-tanks) release 281 (`17521871a4`). The game source remains in this repository so CoTFly can run independently, with its own console and pilot.

- **Circuit data:** [Fruitless](https://github.com/nicodunks/fruitless) and [MaleCNS](https://male-cns.janelia.org/), credited under CC BY 4.0 in the [data notice](src/fly/data/NOTICE.md).
- **Fly simulation inspiration:** [flybody](https://github.com/TuragaLab/flybody), [MuJoCo Menagerie](https://github.com/google-deepmind/mujoco_menagerie), and [NeuroMechFly](https://github.com/NeLy-EPFL/flygym).
- **Fly, lab rig and neuron geometry:** original models authored in code for CoTFly.

General code is MIT. Inherited game content includes explicit exceptions; consult [LICENSE-POLICY.md](LICENSE-POLICY.md), [LICENSE](LICENSE), and [third-party attribution](docs/ATTRIBUTION.md) before reusing assets. Existing notices and reserved-content terms are preserved.

If you enjoy watching a fly operate heavy machinery, [give CoTFly a star](https://github.com/Kevin-Liu-01/CoTFly) and visit the [original Claude of Tanks](https://github.com/Kevin-Liu-01/claude-of-tanks).
