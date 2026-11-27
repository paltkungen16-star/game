import assert from 'node:assert/strict';
import test from 'node:test';
import { CoopRoom } from './coopRoom';
import { appendKillfeedItems, formatKillfeedCause, pruneExpiredKillfeed } from './killfeed';
import {
  EXTRACTION_COIN_BONUS,
  KILL_COIN_REWARDS,
  createDefaultWallet,
  loadWalletState,
  saveWalletState,
  syncWalletFromMatchProgress,
} from './wallet';
import {
  applyDamageToActor,
  consumeAmmoOnFire,
  createInitialWeapons,
  getDifficultyParams,
  rayIntersectsVerticalCylinder,
  startWeaponReload,
  tickWeaponReload,
} from './rules';
import {
  PLAYER_SPAWN_POSITIONS,
  createOjebyn3DLayout,
  getLandmarkAt3D,
  groundHeightAt,
  hasLineOfSight3D,
  isPointOnIce3D,
  isSpawnClear3D,
  resolveCircleObstacles3D,
} from './world3dData';

test('3D Öjebyn layout keeps all squad spawns clear and Gamla Bron elevated over river ice', () => {
  const layout = createOjebyn3DLayout();
  for (const [sx, , sz] of PLAYER_SPAWN_POSITIONS) {
    assert.equal(isSpawnClear3D(sx, sz, 0.46, layout.obstacles), true);
  }
  assert.equal(isPointOnIce3D(12, 31), true);
  assert.equal(isPointOnIce3D(0, 31), false); // Bridge deck
  assert.ok(groundHeightAt(0, 31) > groundHeightAt(12, 31));
  assert.equal(getLandmarkAt3D(0, 0), 'Öjebyn Torg');
  assert.equal(getLandmarkAt3D(0, -20), 'Öjebyn Kyrka');
});

test('3D obstacle collision prevents walking through church walls and blocks sight', () => {
  const layout = createOjebyn3DLayout();
  const church = layout.obstacles.find((o) => o.kind === 'church')!;
  const res = resolveCircleObstacles3D(church.x, church.z, 0.5, layout.obstacles, 0);
  assert.equal(res.collided, true);
  assert.equal(hasLineOfSight3D(0, 1.5, 5, 0, 1.5, -35, layout.obstacles), false);
  assert.equal(hasLineOfSight3D(0, 1.5, 5, 0, 1.5, -12, layout.obstacles), true);
});

test('Armor absorbs 70% damage before HP and weapon reload restores magazine', () => {
  const dmg = applyDamageToActor(100, 50, 40);
  assert.equal(dmg.armor, 22);
  assert.equal(dmg.hp, 88);

  const weapons = createInitialWeapons();
  const sg = weapons.shotgun;
  assert.equal(consumeAmmoOnFire(sg), true);
  assert.equal(sg.ammoInMag, 5);
  assert.equal(startWeaponReload(sg), true);
  tickWeaponReload(sg, sg.spec.reloadTime + 0.1);
  assert.equal(sg.ammoInMag, 6);
  assert.equal(sg.reserveAmmo, 23);
});

test('Ray vs vertical cylinder hit detection aligns with FPS shooting', () => {
  const tHit = rayIntersectsVerticalCylinder(0, 1.6, 5, 0, 0, -1, 0, 0, -10, 0.7, 1.85, 50);
  assert.ok(tHit !== null && Math.abs(tHit - 14.3) < 0.1);
  const tMiss = rayIntersectsVerticalCylinder(0, 1.6, 5, 1, 0, 0, 0, 0, -10, 0.7, 1.85, 50);
  assert.equal(tMiss, null);
});

test('CoopRoom supports multi-player squad sync, crate sharing, downed state, and [F] revive', () => {
  const room = new CoopRoom('TEST');
  room.addPlayer('p1', 'Astrid');
  room.addPlayer('p2', 'Erik');
  room.setSettings({ difficulty: 'standard', includeWingman: false });
  room.startRun();

  let snap = room.getSnapshot();
  assert.equal(snap.players.length, 2);
  assert.equal(snap.phase, 'playing');

  // Position p2 next to p1 and a crate
  room.updatePlayerPose('p1', { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, weaponId: 'rifle' });
  room.updatePlayerPose('p2', { x: 1.5, y: 0, z: 0, yaw: 0, pitch: 0, weaponId: 'rifle' });

  // Shoot an opening scout at (-24, -15) from clear Kyrkstaden alley (-18, 1.2, -15)
  const scout = snap.enemies[0];
  const ox = -18;
  const oz = -15;
  const dx = scout.x - ox;
  const dz = scout.z - oz;
  const len = Math.hypot(dx, dz) || 1;
  room.updatePlayerPose('p1', { x: ox, y: 0, z: oz, yaw: 0, pitch: 0, weaponId: 'marksman' });
  const shot1 = room.handlePlayerFire(
    'p1',
    { x: ox, y: 1.2, z: oz },
    [{ dx: dx / len, dy: 0, dz: dz / len }],
    'marksman',
    90,
    80,
    '#7DD3FC'
  );
  assert.ok(shot1.killedEnemyIds.includes(scout.id));

  // Open crate at (8.5, -13) and verify squad-wide armor/score upgrade
  room.updatePlayerPose('p1', { x: 8.5, y: 0, z: -12, yaw: 0, pitch: 0, weaponId: 'rifle' });
  const crateRes = room.handleCrateOpen('p1');
  assert.equal(crateRes.opened, true);
  snap = room.getSnapshot();
  const p2After = snap.players.find((p) => p.id === 'p2')!;
  assert.ok(p2After.armor > 50);

  // Apply lethal hazard damage to p2 -> should enter downed state while p1 stands, then p1 revives with [F]
  room.applyHazardDamage('p2', 120);
  const p2Downed = room.getSnapshot().players.find((p) => p.id === 'p2')!;
  assert.equal(p2Downed.downed, true);
  room.updatePlayerPose('p1', { x: p2Downed.x - 1.5, y: 0, z: p2Downed.z, yaw: 0, pitch: 0, weaponId: 'rifle' });
  assert.equal(room.handleReviveAttempt('p1'), true);
  assert.equal(room.getSnapshot().players.find((p) => p.id === 'p2')!.downed, false);

  // Verify difficulty scaling with squad count
  const soloParams = getDifficultyParams(0, 1, 'standard', 1);
  const duoParams = getDifficultyParams(0, 1, 'standard', 2);
  assert.ok(duoParams.targetKills > soloParams.targetKills);
});

test('CoopRoom Admin Panel enforces host/admin authority and executes cheats, spawns, and moderation', () => {
  const room = new CoopRoom('ADM1');
  room.addPlayer('host', 'Astrid');
  room.addPlayer('guest', 'Erik');
  room.setSettings({ difficulty: 'standard', includeWingman: false });
  room.startRun();

  // Non-admin guest cannot run admin commands
  const denied = room.handleAdminCommand('guest', { action: 'toggle_infinite_ammo' });
  assert.equal(denied.ok, false);
  assert.equal(room.getSnapshot().adminConfig.infiniteAmmo, false);

  // Host can enable God Mode and resist hazard damage
  const godRes = room.handleAdminCommand('host', { action: 'toggle_god_mode' });
  assert.equal(godRes.ok, true);
  room.applyHazardDamage('host', 200);
  const hostState = room.getSnapshot().players.find((p) => p.id === 'host')!;
  assert.equal(hostState.godMode, true);
  assert.equal(hostState.hp, 100);
  assert.equal(hostState.downed, false);

  // Physics, storm, infinite ammo, and boss/evac director commands
  room.handleAdminCommand('host', { action: 'toggle_infinite_ammo' });
  room.handleAdminCommand('host', { action: 'toggle_low_gravity' });
  room.handleAdminCommand('host', { action: 'toggle_storm_freeze' });
  room.handleAdminCommand('host', { action: 'adjust_storm', deltaRadius: -10 });
  room.handleAdminCommand('host', { action: 'set_enemy_tuning', speedScale: 1.5, damageScale: 0.25 });
  let snap = room.getSnapshot();
  assert.equal(snap.adminConfig.infiniteAmmo, true);
  assert.equal(snap.adminConfig.lowGravity, true);
  assert.equal(snap.adminConfig.stormFrozen, true);
  assert.equal(snap.storm.currentRadius, 62);
  assert.equal(snap.adminConfig.enemySpeedScale, 1.5);
  assert.equal(snap.adminConfig.enemyDamageScale, 0.25);

  // Clear enemies, spawn Boss, then trigger Evac Pad
  room.handleAdminCommand('host', { action: 'clear_enemies' });
  assert.equal(room.getSnapshot().enemies.length, 0);
  room.handleAdminCommand('host', { action: 'spawn_enemy', archetype: 'boss' });
  snap = room.getSnapshot();
  assert.equal(snap.bossSpawned, true);
  assert.equal(snap.enemies.some((e) => e.archetype === 'boss'), true);
  room.handleAdminCommand('host', { action: 'trigger_evac' });
  assert.equal(room.getSnapshot().extraction.active, true);

  // Heal & revive downed guest, grant & revoke admin, and kick guest
  room.applyHazardDamage('guest', 150);
  assert.equal(room.getSnapshot().players.find((p) => p.id === 'guest')!.downed, true);
  room.handleAdminCommand('host', { action: 'heal_revive_all' });
  assert.equal(room.getSnapshot().players.find((p) => p.id === 'guest')!.downed, false);

  room.handleAdminCommand('host', { action: 'toggle_admin', targetPlayerId: 'guest' });
  assert.equal(room.isAdmin('guest'), true);
  const kickRes = room.handleAdminCommand('host', { action: 'kick_player', targetPlayerId: 'guest' });
  assert.equal(kickRes.kickTargetId, 'guest');
  assert.equal(room.getHumanCount(), 1);
});

test('Killfeed emits server events on AI and player eliminations and enforces TTL + cap', () => {
  const room = new CoopRoom('KF01');
  room.addPlayer('p1', 'Astrid');
  room.addPlayer('p2', 'Erik');
  room.setSettings({ difficulty: 'standard', includeWingman: false });
  room.startRun();

  const scout = room.getSnapshot().enemies[0];
  const ox = -18;
  const oz = -15;
  const dx = scout.x - ox;
  const dz = scout.z - oz;
  const len = Math.hypot(dx, dz) || 1;
  room.updatePlayerPose('p1', { x: ox, y: 0, z: oz, yaw: 0, pitch: 0, weaponId: 'marksman' });
  room.handlePlayerFire(
    'p1',
    { x: ox, y: 1.2, z: oz },
    [{ dx: dx / len, dy: 0, dz: dz / len }],
    'marksman',
    90,
    80,
    '#7DD3FC'
  );

  // Down p2 via hazard damage, then bleedout/eliminate
  room.applyHazardDamage('p2', 120);
  const events = room.tick(0.016);
  const feedEvents = events.filter((e) => e.type === 'killfeed').map((e) => e.killfeed!);
  assert.equal(feedEvents.length, 2);
  assert.equal(feedEvents[0].killerName, 'Astrid');
  assert.equal(feedEvents[0].victimName, 'Varg Scout');
  assert.equal(feedEvents[0].cause, 'marksman');
  assert.equal(feedEvents[1].victimName, 'Erik');
  assert.equal(feedEvents[1].isDowned, true);

  // Queue caps at 5, deduplicates by id, and expires after TTL
  let queue = appendKillfeedItems([], feedEvents, 1000, 5000, 5);
  assert.equal(queue.length, 2);
  queue = appendKillfeedItems(queue, feedEvents, 1500, 5000, 5);
  assert.equal(queue.length, 2);

  const many = Array.from({ length: 6 }, (_, i) => ({
    id: `extra-${i}`,
    killerName: 'Astrid',
    killerKind: 'player' as const,
    victimName: `Scout ${i}`,
    victimKind: 'enemy' as const,
    cause: 'rifle' as const,
  }));
  queue = appendKillfeedItems(queue, many, 2000, 5000, 5);
  assert.equal(queue.length, 5);
  assert.equal(queue[0].id, 'extra-1');
  assert.equal(formatKillfeedCause('rifle'), 'AK-5C');
  assert.equal(pruneExpiredKillfeed(queue, 8000).length, 0);
});

test('Persistent Öje coin wallet rewards kills and extraction bonuses without double-counting', () => {
  const room = new CoopRoom('COINS');
  room.addPlayer('p1', 'Astrid');
  room.setSettings({ difficulty: 'standard', includeWingman: false });
  room.startRun();

  // Kill one scout from clear alley
  const scout = room.getSnapshot().enemies[0];
  const ox = -18;
  const oz = -15;
  const dx = scout.x - ox;
  const dz = scout.z - oz;
  const len = Math.hypot(dx, dz) || 1;
  room.updatePlayerPose('p1', { x: ox, y: 0, z: oz, yaw: 0, pitch: 0, weaponId: 'marksman' });
  room.handlePlayerFire(
    'p1',
    { x: ox, y: 1.2, z: oz },
    [{ dx: dx / len, dy: 0, dz: dz / len }],
    'marksman',
    90,
    80,
    '#7DD3FC'
  );

  let snap = room.getSnapshot();
  const meAfterKill = snap.players.find((p) => p.id === 'p1')!;
  assert.equal(meAfterKill.coinsEarned, KILL_COIN_REWARDS.scout);

  // Trigger evac and extract on pad at (0, 0)
  room.handleAdminCommand('p1', { action: 'trigger_evac' });
  room.updatePlayerPose('p1', { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, weaponId: 'rifle' });
  for (let i = 0; i < 80; i++) {
    room.tick(0.05);
    if (room.getPhase() === 'gameover') break;
  }
  snap = room.getSnapshot();
  assert.equal(snap.phase, 'gameover');
  assert.equal(snap.outcome?.victory, true);
  const meExtracted = snap.players.find((p) => p.id === 'p1')!;
  assert.equal(meExtracted.coinsEarned, KILL_COIN_REWARDS.scout + EXTRACTION_COIN_BONUS.standard);

  // Sync wallet state and verify persistence + idempotency across duplicate snapshots
  const memoryStore = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => memoryStore.get(k) ?? null,
    setItem: (k: string, v: string) => {
      memoryStore.set(k, v);
    },
  };

  let wallet = createDefaultWallet(100);
  const s1 = syncWalletFromMatchProgress(wallet, 0, meAfterKill.coinsEarned!, 0, 1, false, 200);
  assert.equal(s1.wallet.ojeCoins, 15);
  assert.equal(s1.changed, true);

  // Duplicate snapshot must NOT double-credit
  const sDup = syncWalletFromMatchProgress(s1.wallet, s1.syncedMatchCoins, meAfterKill.coinsEarned!, s1.syncedMatchKills, 1, false, 250);
  assert.equal(sDup.changed, false);
  assert.equal(sDup.wallet.ojeCoins, 15);

  // Extraction bonus credits remaining delta and saves/reloads cleanly
  const s2 = syncWalletFromMatchProgress(s1.wallet, s1.syncedMatchCoins, meExtracted.coinsEarned!, s1.syncedMatchKills, 1, true, 300);
  assert.equal(s2.wallet.ojeCoins, 215);
  assert.equal(s2.wallet.lifetimeExtractions, 1);
  saveWalletState(s2.wallet, mockStorage);

  const reloaded = loadWalletState(mockStorage);
  assert.equal(reloaded.ojeCoins, 215);
  assert.equal(reloaded.lifetimeKills, 1);
  assert.equal(reloaded.lifetimeExtractions, 1);
});
