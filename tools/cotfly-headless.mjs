#!/usr/bin/env node
// CoTFly headless battles: the fly drives the player seat of a seeded Claude of Tanks solo battle, on the real
// simulation and bots, with no browser. The battle is set up as tools/mode-aggression-harness.mjs sets one up (random
// roster through setupBattle, headless collision world, a headless visual whose muzzle is the authority's gun pose); the
// player seat has no bot controller, and src/fly/runtime.ts writes its input before every simStep, as in the game.
// Measurement only. The score comes from the battle's own events, so two fly versions are measured the same way.
//
//   node tools/cotfly-headless.mjs --seeds=1-8 [--fly=DIR] [--capS=300] [--player=m1a1] [--map=desert] [--mode=standard]
//     --fly=DIR   the directory holding the fly's runtime.ts (default src/fly), e.g. an older revision's src/fly
//   One JSON line per seed on stdout, then a summary line.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = new URL('../', import.meta.url);
const arg = (name, fallback) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const range = (text) => text.split(',').flatMap((part) => {
  const [a, b] = part.split('-').map(Number);
  return b ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [a];
});
const seeds = range(arg('seeds', '1-4'));
const capS = Number(arg('capS', 300));
const mode = arg('mode', 'standard');
const flyDir = resolve(arg('fly', new URL('src/fly', ROOT).pathname));

// The runtime is written for the arena iframe: a parent window, its origin and a trial id.
const messages = [];
let messageListener = null;
const parent = { postMessage: (m) => messages.push(m) };
globalThis.location = { origin: 'https://fly.test', search: '?fly-agent=1&trial=1' };
globalThis.document = { documentElement: { dataset: {} } };
globalThis.window = { parent, addEventListener: (type, listener) => { if (type === 'message') messageListener = listener; } };

const { ensureFullFleet } = await import(new URL('src/vehicles/fleetFactory.ts', ROOT).href);
const { createGameState, setupBattle, simStep, createCollider, createBus } = await import(new URL('src/game/state.ts', ROOT).href);
const { soloMatchSeed, spawnTanks } = await import(new URL('src/game/rosterState.ts', ROOT).href);
const { createDedicatedWorldCollision } = await import(new URL('server/dedicatedWorldCollision.ts', ROOT).href);
const { terrainVariantFor } = await import(new URL('src/sim/matchRuleset.ts', ROOT).href);
const { canSelfRightTank, requestTankSelfRight } = await import(new URL('src/sim/rollover.ts', ROOT).href);
const { installFlyRuntime } = await import(pathToFileURL(`${flyDir}/runtime.ts`).href);
const { planBotRoute } = await import(new URL('src/sim/botRoutePlanner.ts', ROOT).href);
const { roleOf, mulberry32 } = await import(new URL('src/game/ai.ts', ROOT).href);
const THREE = await import('three');
await ensureFullFleet();

// The authority's gun pose (sim/authoritativeMatch.ts gunWorldPose), as the aggression harness's headless visual.
const _euler = new THREE.Euler(), _quat = new THREE.Quaternion(), _unit = new THREE.Vector3(), _hull = new THREE.Matrix4();
const _local = new THREE.Matrix4(), _turret = new THREE.Matrix4(), _dir = new THREE.Vector3(), _muzzle = new THREE.Vector3();
function gunPose(entity) {
  const state = entity.state, armor = entity.spec.armor || {};
  const turretPivot = armor.turretPivot || [0, entity.spec.dims.heightM * 0.7, 0];
  const gunPivot = armor.gunPivot || [0, entity.spec.dims.heightM * 0.15, 0];
  const barrelM = Math.max(0.5, Number.isFinite(armor.gunBarrel?.lengthM) ? armor.gunBarrel.lengthM : 3);
  _euler.set(-(state.visualPitch || 0), state.yaw, state.visualRoll || 0, 'YXZ');
  _quat.setFromEuler(_euler);
  _unit.setScalar(state.modeScale ?? 1);
  _hull.compose(state.pos, _quat, _unit);
  _local.makeRotationY(state.turretYaw || 0);
  _local.setPosition(turretPivot[0], turretPivot[1], turretPivot[2]);
  _turret.multiplyMatrices(_hull, _local);
  _dir.set(0, Math.sin(state.gunPitch || 0), Math.cos(state.gunPitch || 0)).transformDirection(_turret).normalize();
  _muzzle.set(gunPivot[0], gunPivot[1], gunPivot[2]).applyMatrix4(_turret).addScaledVector(_dir, barrelM * (state.modeScale ?? 1));
}
const headlessVisual = (entity) => ({
  root: { userData: { aircraftOnly: true } }, contactGeom: null,
  setVisible() {}, syncFromState() {}, dispose() {}, recoilKick() {}, setDestroyed() {}, resetDestroyed() {},
  gunMuzzleWorld(out) { gunPose(entity); return out.copy(_muzzle); },
  gunDirWorld(out) { gunPose(entity); return out.copy(_dir); },
  gunPivotWorld(out) { gunPose(entity); return out.copy(_muzzle); },
  turretTopWorld(out) { return out.copy(entity.state.pos); },
});
const MAP_ROTATION = ['verdant', 'badlands', 'urban', 'desert', 'winter', 'autumn', 'steppe', 'coastal']; // the aggression harness's rotation

async function battle(seed) {
  const mapId = arg('map', MAP_ROTATION[(seed - 1) % MAP_ROTATION.length]);
  const playerSpecId = arg('player', 'm1a1');
  const world = createDedicatedWorldCollision(mapId, { retain: true, variant: terrainVariantFor(mode) });
  const spawns = world.heightField._layout.spawns;
  const at = (p) => ({ pos: [p.x, world.heightField.getHeightAt(p.x, p.z), p.z], yaw: p.yaw ?? 0 });
  world.spawnPoints = { player: at(spawns.player), enemies: spawns.enemies.map(at) };
  const game = createGameState({ rosterSeed: seed });
  game.mapId = mapId;
  spawnTanks(game, { scene: { remove() {} } });
  for (const entity of game.allTanks) entity.visual = headlessVisual(entity);
  const listeners = { shot: [], hit: [], kill: [] };
  const events = { fired: 0, hits: 0, damage: 0, kills: 0 };
  const bus = createBus((name, p) => {
    const player = game.player;
    if (!player) return;
    const enemy = (id) => game.tanks.some((t) => t.id === id && t.team !== player.team);
    if (name === 'shell:fired' && p.shooterId === player.id) { events.fired++; for (const l of listeners.shot) l(); }
    if (name === 'shell:hit' && p.attackerId === player.id && enemy(p.targetId)) { events.hits++; events.damage += Math.max(0, p.hpRemoved ?? p.damage ?? 0); }
    if (name === 'shell:hit') for (const l of listeners.hit) l(p.attackerId, p.targetId, p.hpRemoved ?? 0);
    if (name === 'tank:destroyed' && p.killerId === player.id && enemy(p.id)) events.kills++;
    if (name === 'tank:destroyed') for (const l of listeners.kill) l(p.killerId ?? '', p.id);
  });
  messages.length = 0;
  const routeRng = mulberry32(0xf17);
  const runtime = installFlyRuntime({
    game,
    start: async () => {
      setupBattle(game, playerSpecId, world, { gameMode: mode, random: true, brain: null, seed: soloMatchSeed(seed, true),
        deferVisuals: true, deferCamoRepaint: true, deferOpeningRoutes: false });
      for (const entity of game.tanks) if (!entity.visual) entity.visual = headlessVisual(entity);
      game.player.aiCtl = null;
      game.phase = 'battle';
    },
    onShot: (l) => listeners.shot.push(l),
    onHit: (l) => listeners.hit.push(l),
    onKill: (l) => listeners.kill.push(l),
    isSpotted: (id) => !game.spotting || game.spotting.isSpotted(id, game.player?.team ?? 'player', game.player),
    raycast: (origin, direction, max) => world.raycast(origin, direction, max),
    follow() {},
    // as the game entry wires it (src/main.ts); an older fly without the port ignores it
    planRoute: (from, to) => planBotRoute({ start: from, goal: to, navigation: game._botNavigation, rng: routeRng, role: roleOf(game.player.spec),
      spec: game.player.spec, useRoleDetour: false }),
  });
  await messageListener({ origin: location.origin, source: parent, data: { source: 'fly-lab', trialId: '1', type: 'start', tankId: playerSpecId, mapId } });
  const collider = createCollider(game, world);
  const player = game.player;
  const enemiesStart = game.tanks.filter((t) => t.team !== player.team).length;
  let firstSightS = null, sightTicks = 0, ticks = 0, travelled = 0, closest = Infinity, intents = {};
  const last = player.state.pos.clone();
  const started = performance.now();
  while (game.timeS < capS && game.result == null) {
    runtime.beforeStep();
    simStep(game, bus, world, null, collider);
    runtime.afterStep();
    if (canSelfRightTank(player.state)) requestTankSelfRight(player.state, 1);
    ticks++;
    const t = messages.at(-1);
    if (t?.type === 'telemetry' && t.target) { sightTicks++; if (firstSightS === null) firstSightS = game.timeS; }
    if (t?.type === 'telemetry' && !player.combat.destroyed) intents[t.intent] = (intents[t.intent] ?? 0) + 1;
    if (!player.combat.destroyed) {
      travelled += Math.hypot(player.state.pos.x - last.x, player.state.pos.z - last.z);
      last.copy(player.state.pos);
      for (const e of game.tanks) if (e.team !== player.team && !e.combat.destroyed)
        closest = Math.min(closest, Math.hypot(e.state.pos.x - player.state.pos.x, e.state.pos.z - player.state.pos.z));
    }
  }
  world.release?.();
  const total = Object.values(intents).reduce((a, b) => a + b, 0) || 1;
  return {
    seed, mapId, player: playerSpecId, simS: Math.round(game.timeS), wallS: +((performance.now() - started) / 1000).toFixed(1),
    result: game.result ?? 'running', survived: !player.combat.destroyed, firstSightS: firstSightS === null ? null : Math.round(firstSightS),
    sightPct: Math.round((sightTicks / ticks) * 1000) / 10, shots: events.fired, hits: events.hits, damage: Math.round(events.damage),
    kills: events.kills, enemiesStart, travelledM: Math.round(travelled), closestEnemyM: Number.isFinite(closest) ? Math.round(closest) : null,
    intents: Object.fromEntries(Object.entries(intents).map(([k, v]) => [k, Math.round((v / total) * 100)])),
  };
}

const rows = [];
for (const seed of seeds) {
  const row = await battle(seed);
  rows.push(row);
  console.log(JSON.stringify(row));
}
const mean = (key) => Math.round((rows.reduce((s, r) => s + (r[key] ?? 0), 0) / rows.length) * 10) / 10;
const sighted = rows.filter((r) => r.firstSightS !== null);
console.log(JSON.stringify({
  summary: true, fly: flyDir, seeds: seeds.join(','), capS, battles: rows.length,
  sighted: sighted.length, meanFirstSightS: sighted.length ? Math.round(sighted.reduce((s, r) => s + r.firstSightS, 0) / sighted.length) : null,
  meanSightPct: mean('sightPct'), meanShots: mean('shots'), meanHits: mean('hits'), meanDamage: mean('damage'), totalKills: rows.reduce((s, r) => s + r.kills, 0),
  survived: rows.filter((r) => r.survived).length, meanTravelledM: mean('travelledM'), meanClosestEnemyM: mean('closestEnemyM'),
}));
process.exit(0);
