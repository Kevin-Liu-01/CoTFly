import assert from 'node:assert/strict';
const messages = [];
globalThis.location = {origin:'https://fly.test', search:'?fly-agent=1'};
globalThis.window = {parent:{postMessage:(message, origin) => messages.push({message, origin})}};
globalThis.document = {createElement: tag => ({tagName:tag})};
const {flyEmbedded, createFlyBootScreen, createFlyBattleLoader, createFlyGarage, createFlyGarageStage} = await import('./embedded.ts');
assert.equal(flyEmbedded,true);
const boot = createFlyBootScreen();
boot.begin('renderer');
assert.equal(messages.at(-1).origin, location.origin);
assert.equal(messages.at(-1).message.type,'progress');
let gesture = false;
await boot.ready(() => {gesture = true;});
assert.equal(gesture,false,'embedded boot has no splash entry gesture');
const loader = createFlyBattleLoader();
loader.showPending();
assert.equal(loader.covering,true);
loader.progress(.5,'Building battlefield');
assert.equal(messages.at(-1).message.fraction,.615);
await loader.hide();
assert.equal(loader.covering,false,'covered renderer gate releases without a second loading UI');
const garage = createFlyGarage();
garage.show();
assert.equal(garage.isOpen,false);
garage.setSelected('bmp2');garage.setSelectedMap('alpine');
assert.equal(garage.getSelected(),'bmp2');assert.equal(garage.getSelectedMap(),'alpine');
assert.deepEqual(garage.getNeighborIds(),[],'no unused vehicle preloads');
assert.equal(createFlyGarageStage().group.children.length,0,'no garage geometry');
console.log('fly embedded runtime: parent progress, no splash, covered reveal and empty garage PASS');

// The battle document's classic guard (public/fly-arena-guard.js): loaded by game.html before any module, it reports a
// failed chunk or renderer to the console that owns retry, and sends a direct visit to the console.
{
  const { readFileSync } = await import('node:fs');
  const { runInNewContext } = await import('node:vm');
  const guard = readFileSync(new URL('../../public/fly-arena-guard.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../../game.html', import.meta.url), 'utf8');
  assert.ok(html.indexOf('src="/fly-arena-guard.js"') < html.indexOf('src="/src/main.ts"'), 'the guard loads before the game');
  assert.ok(!/<script>/.test(html), 'game.html keeps no inline script (the CSP allows none without a hash)');
  const posted = [], listeners = {}, replaced = [];
  const parent = { postMessage: (message, origin) => posted.push({ message, origin }) };
  const framed = { parent, addEventListener: (type, fn) => { listeners[type] = fn; } };
  runInNewContext(guard, { window: framed, URLSearchParams, location: { origin: 'https://fly.test', search: '?trial=7', replace: (url) => replaced.push(url) }, addEventListener: framed.addEventListener });
  listeners.error();
  assert.equal(posted[0].origin, 'https://fly.test');
  assert.deepEqual([posted[0].message.source, posted[0].message.type, posted[0].message.trialId], ['fly-arena', 'error', '7']);
  assert.deepEqual(replaced, [], 'a framed battle stays put');
  framed.__flyRuntimeReady = true;
  listeners.unhandledrejection();
  assert.equal(posted.length, 1, 'after the fly runtime installs, a game error is not a failed load');
  const top = { addEventListener() {} };
  top.parent = top;
  runInNewContext(guard, { window: top, URLSearchParams, location: { origin: 'https://fly.test', search: '', replace: (url) => replaced.push(url) }, addEventListener() {} });
  assert.deepEqual(replaced, ['/'], 'a direct visit goes to the console');
  console.log('fly arena guard: framed error report until the runtime installs, direct-visit redirect, no inline script PASS');
}
