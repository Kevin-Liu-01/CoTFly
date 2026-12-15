import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { catalogAssets } from './cotfly-catalog-assets.mjs';
import { fileURLToPath } from 'node:url';

const artifact = (name) => fileURLToPath(new URL(`../dist/${name}`, import.meta.url));
const game = readFileSync(artifact('game.html'), 'utf8');
const consolePage = readFileSync(artifact('index.html'), 'utf8');
assert.ok(game.includes('id="app"'), 'Expected the independently built battle entry');
assert.ok(consolePage.includes('id="specimen"'), 'Expected CoTFly at the site root');
// Every trial picker image must ship: a catalog image missing from dist/ would 404 in production.
const catalog = JSON.parse(readFileSync(new URL('../src/fly/data/trialCatalog.json', import.meta.url), 'utf8'));
const shipped = catalogAssets(catalog);
const unshipped = shipped.filter((asset) => !existsSync(artifact(asset.slice(1))));
assert.deepEqual(unshipped, [], `Trial catalog images missing from dist/: ${unshipped.slice(0, 12).join(', ')}`);
writeFileSync(artifact('robots.txt'), 'User-agent: *\nAllow: /\n\nSitemap: https://fly.kevinliu.studio/sitemap.xml\n');
writeFileSync(artifact('sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://fly.kevinliu.studio/</loc></url></urlset>\n');
// public/llms.txt describes the inherited Claude of Tanks game; the console replaces it with its own.
writeFileSync(artifact('llms.txt'), `# CoTFly

> CoTFly is a browser console where a simulated fruit fly pilots a tank in Claude of Tanks.

- The pilot is a reduced circuit of 124 neurons and 1,106 anatomical edges from the MaleCNS v1.0 connectome. The anatomy is measured; the spiking dynamics, sensory encoding and tank controls are authored. It is not a whole-brain simulation.
- The circuit runs in deterministic 1 ms substeps inside the game's 60 Hz battle.
- The console shows the fly's sensory, decision and motor neuron activity live, with a cell inspector, pause and a sugar boost.
- A trial can use any of ${catalog.tanks.length} vehicles and ${catalog.maps.length} battlefields from Claude of Tanks.

## Pages

- [CoTFly console](https://fly.kevinliu.studio/): The fly, its live neuron activity and the battle it plays.
`);
console.log(`CoTFly entrypoints: console at /; embedded battle at /game.html; ${shipped.length} trial images shipped`);
