import assert from 'node:assert/strict';
import test from 'node:test';
import { CoopRoom } from './coopRoom';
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
