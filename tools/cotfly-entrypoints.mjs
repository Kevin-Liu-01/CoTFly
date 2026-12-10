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
console.log(`CoTFly entrypoints: console at /; embedded battle at /game.html; ${shipped.length} trial images shipped`);
