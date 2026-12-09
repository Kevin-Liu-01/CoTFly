import assert from 'node:assert/strict';
import config from '../../vite.config.ts';
import middleware, {
  config as middlewareConfig,
  deploymentPinCookie,
  deploymentResetCookie,
  deploymentResetLocation,
} from '../../middleware.ts';

for (const route of ['/gallery', '/gallery/', '/gallery.html']) {
  assert.ok(middlewareConfig.matcher.includes(route),
    `${route} must share the site-wide deployment pin and reset handshake`);
}

assert.equal(config.experimental, undefined,
  'build URLs must stay canonical instead of query-splitting preload and import identities');
assert.equal(
  deploymentPinCookie('', 'dpl_reentry_regression'),
  '__vdpl=dpl_reentry_regression; Path=/; HttpOnly; Secure; SameSite=Strict',
  'the playable document must pin its session before module requests begin',
);
assert.equal(
  deploymentPinCookie('__vdpl=dpl_existing; other=value', 'dpl_new'),
  null,
  'an active long-lived session must retain the deployment that received it',
);
assert.equal(deploymentPinCookie('', ''), null,
  'local and non-Vercel builds must not emit a deployment cookie');

const resetRequestUrl = 'https://game.test/?tank=leo1a5&_bootretry=1-old&_dplreset=1';
const resetLocation = 'https://game.test/?tank=leo1a5&_bootretry=1-old';
assert.equal(deploymentResetLocation(resetRequestUrl), resetLocation,
  'a recovery request must retain its bounded retry receipt while dropping the one-shot signal');
assert.equal(deploymentResetLocation('https://game.test/?tank=leo1a5'), null,
  'ordinary playable documents must not redirect');
assert.match(deploymentResetCookie(), /__vdpl=; Path=\/; Max-Age=0;/,
  'recovery must expire the host-only deployment pin');

const resetResponse = await middleware(new Request(resetRequestUrl, {
  headers: { cookie: '__vdpl=dpl_stale' },
}));
assert.equal(resetResponse.status, 307,
  'the stale deployment must redirect once after expiring its own pin');
assert.equal(resetResponse.headers.get('location'), resetLocation,
  'the redirect must return to the same playable document');
assert.match(resetResponse.headers.get('set-cookie') ?? '', /Max-Age=0/,
  'the redirect must clear the stale pin before Vercel resolves the next request');
assert.equal(resetResponse.headers.get('cache-control'), 'private, no-store',
  'the deployment-reset redirect must never enter an edge or browser cache');

// CoTFly: the console and its battle always load the current deployment, and the root is never rewritten as a game
// document (a room-like query on the console stays the console).
for (const route of ['/', '/index.html', '/fly', '/fly/', '/fly.html', '/game.html']) {
  assert.ok(middlewareConfig.matcher.includes(route));
  const response = await middleware(new Request(`https://fly.kevinliu.studio${route}?room=ABC123&host=Commander`, {
    headers: { cookie: '__vdpl=dpl_previous' },
  }));
  assert.match(response.headers.get('set-cookie') ?? '', /__vdpl=;.*Max-Age=0/,
    `${route} must clear an old game pin before loading the current console assets`);
  assert.equal(response.headers.get('location'), null, 'ordinary console entry must not redirect');
}
assert.ok(!middlewareConfig.matcher.includes('/studio'), 'CoTFly sends /studio to Claude of Tanks (vercel.json)');

const galleryWithRoom = await middleware(new Request(
  'https://cot.kevinliu.studio/gallery?room=ABC123&host=Commander',
));
assert.doesNotMatch(await galleryWithRoom.text(), /Playable app/,
  'a room-like query on a non-playable page must not replace that page with the game shell');

console.log('deploymentSkew.selftest: deployment pins and crawler-visible route metadata are healthy');
