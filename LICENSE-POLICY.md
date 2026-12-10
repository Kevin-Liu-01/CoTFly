# Claude of Tanks license policy

Copyright © 2026 Kevin B. Liu.

Claude of Tanks is **MIT-licensed by default, with expressly identified
proprietary content exceptions**. The root [`LICENSE`](LICENSE) contains the
unmodified MIT License and applies to first-party material except for the
Reserved Content below. Public availability does not place the exceptions
under MIT or grant permission beyond their separate license.

## MIT-licensed material

Except for Reserved Content and third-party material, the project's
first-party source code, tests, build tools, configuration, and general
engineering documentation are licensed under the root MIT License.

## CoTFly additions

CoTFly is this policy's game (Claude of Tanks release 281, unchanged terms)
plus its fly: `src/fly/`, the root console `index.html`, `game.html`,
`public/fly-arena-guard.js`, `tools/cotfly-*` and `tools/cotfly-card/`. Those
additions are first-party MIT material, except the MaleCNS circuit data in
`src/fly/data/`, which stays under CC BY 4.0 as its
[`NOTICE.md`](src/fly/data/NOTICE.md) states. Reserved Content below keeps its
own terms inside CoTFly; CoTFly's share image `public/og.jpg`, rendered by
`tools/cotfly-card/og.html` from the card scene's Claude of Tanks tanks and
CoTFly's flies, stays listed there. The specimen rig and neural-link scenes
(`src/fly/specimenRig.ts`, `src/fly/rigKit.ts`, `src/fly/brainScene.ts`) are
authored in code with no imported meshes or textures; the only outside piece is
three.js's MIT `RoomEnvironment`, built at runtime for reflections.

## Reserved Content

The following first-party paths are excluded from the root MIT grant and are
licensed only under
[`LICENSES/Proprietary-Content-License.txt`](LICENSES/Proprietary-Content-License.txt):

```text
src/vehicles/**
src/world/**
docs/geometry-gate/**
docs/references/**
docs/history/research/**
docs/BUILD-STANDARD.md
docs/TANK-ASSET-PIPELINE.md
docs/VEHICLE-ROSTER.md
docs/SCREENSHOT_CONTRACT.md
docs/SHOWCASE-LIBRARY.md
docs/MARKETING-BATTLE-CAMPAIGN.md
public/audio/**
public/brand/**
public/field-guide/**
public/fx/**
public/icons/**
public/maps/**
public/media/**
public/minimaps/**
public/og.jpg
server/world-collision-manifests/**
src/audio/*.generated.ts
src/docs/*.generated.json
src/fx/*.ledger.json
src/game/*.generated.ts
src/sim/*.generated.ts
src/ui/*.generated.json
src/ui/*.generated.ts
tools/audio/**
tools/marketing-shots/**
tools/media-production/**
tools/media-r5/**
```

Reserved Content includes procedural vehicle geometry and profiles; vehicle
specifications, balance data, and calibrations; procedural battlefields,
terrain, structures, props, vegetation, wrecks, placement rules, and world
composition; fleet materials and markings; vehicle and map production records;
capture recipes; generated tank renders and technical diagrams; screenshots
and video; map plates and field-guide images; world collision manifests and
generated vehicle, audio, effects and interface data; original audio and
effects and their production records; and first-party branding. Substantially
identical copies and generated forms retain the same status wherever they
appear in the repository or a build artifact.

Third-party components inside a Reserved Content path remain under their own
licenses. This policy does not claim ownership of them.

## Third-party material

Third-party fonts, marks, libraries, shaders, reference material, props,
textures, and other external works retain their original licenses and
ownership. Their notices and paths are recorded in
[`docs/ATTRIBUTION.md`](docs/ATTRIBUTION.md), `docs/licenses/`, embedded
notices, and dependency metadata.

If a file carries a specific copyright or license notice, that notice controls
for that file to the extent it conflicts with this repository-level policy.

## Earlier revisions

Public revisions up to and including commit
`8f3dd548c1e78242f73d37c6b37797c7f9cdcb22` were published with all
first-party material under MIT. Those grants remain valid for copies received
under those terms and are not revoked. The historical text is preserved in
[`LICENSES/MIT-prior-revisions.txt`](LICENSES/MIT-prior-revisions.txt).

This exception policy applies to the revision in which it first appears and
later revisions. New Reserved Content and modifications are offered only under
the proprietary content license unless an individual notice says otherwise.

## Trademarks

The project name, logos, and product identity are not licensed for use as
trademarks. No license implies sponsorship or endorsement. Permission for any
use not granted by the applicable license must be obtained from the copyright
owner.
