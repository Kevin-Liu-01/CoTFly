# MaleCNS circuit data

Source: nicodunks/fruitless, commit 0943b2c00b47a97c8e22438b11192b33d6779f56
https://github.com/nicodunks/fruitless

MaleCNS v1.0 data © FlyEM / HHMI Janelia, University of Cambridge, MRC Laboratory of Molecular Biology, and Google Research. Licensed CC BY 4.0: https://creativecommons.org/licenses/by/4.0/
Source dataset: https://male-cns.janelia.org/download/

Derived from Fruitless assets/circuit.json and assets/context.json. We retain the 124 selected body IDs and 1,106 direct anatomical edges and their synapse counts. Neurite samples are decimated threefold; context soma coordinates are filtered to the brain region. Geometry remains in 8 nm voxel coordinates. Context points are not simulated neurons.

Our live leaky integrate-and-fire rules, sensory encoding, output gain, and tank controls are authored game adaptations, not measured physiology or a reproduction of Fruitless's courtship experiment. The inhibitory sign is a modeling assumption; anatomical counts are measured. No upstream endorsement is implied.

The flies, their headgear and the cockpit geometry (src/fly/flyModel.ts, src/fly/specimen.ts) are original procedural models; no upstream fly mesh, texture or scan is used. The tethered-fly rig around the specimen (src/fly/specimenRig.ts, src/fly/rigKit.ts: console, air-supported trackball and cup, optical bench, LED panorama, IR cameras, tether manipulator and instrument rack) and the neural-link scene (src/fly/brainScene.ts: cell bodies, neurite skeletons, synapse arcs, neuropil volume and stage) are authored in code with canvas-drawn textures; the specimen's reflections come from three.js's RoomEnvironment (MIT, generated at runtime). The rig is a stylised lab, not a record of any real setup; the neural-link scene draws only the 124-cell reduced circuit above, never a whole brain. The six variants (fruit, house, green bottle, blue bottle, horse and hover fly) are authored stylisations of each species' general colouring and proportions, not measured anatomy. The dev card scene (tools/cotfly-card) renders only those flies and Claude of Tanks' own procedural tanks. The CoTFly mark and icons (docs/brand/cotfly, public/favicon.svg, public/favicon.ico, public/apple-touch-icon.png, public/icon-192.png, public/icon-512.png) are original geometric drawings of the fruit fly variant in its helmet, coloured from flyModel.ts; they contain no third-party mark.
