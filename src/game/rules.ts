import { DifficultyMode, EnemyNetState, WeaponId, WeaponRuntime, WeaponSpec } from './types';

export const WEAPON_SPECS: Record<WeaponId, WeaponSpec> = {
  rifle: {
    id: 'rifle',
    slot: 1,
    name: 'AK-5C Norrland',
    role: 'Auto Rifle',
    damage: 26,
    pellets: 1,
    spreadRad: 0.025,
    fireInterval: 0.11,
    range: 85,
    magSize: 28,
    reloadTime: 1.25,
    knockback: 3.2,
    automatic: true,
    hitstopSec: 0,
    shakeTrauma: 0.11,
    tracerColor: '#FDE68A',
  },
  shotgun: {
    id: 'shotgun',
    slot: 2,
    name: 'Piteå Pump',
    role: 'Close Burst',
    damage: 19,
    pellets: 6,
    spreadRad: 0.11,
    fireInterval: 0.62,
    range: 28,
    magSize: 6,
    reloadTime: 1.45,
    knockback: 7.5,
    automatic: false,
    hitstopSec: 0.04,
    shakeTrauma: 0.32,
    tracerColor: '#FDBA74',
  },
  marksman: {
    id: 'marksman',
    slot: 3,
    name: 'Ksp-90 Carbine',
    role: 'Heavy Precision',
    damage: 74,
    pellets: 1,
    spreadRad: 0.006,
    fireInterval: 0.52,
    range: 115,
    magSize: 8,
    reloadTime: 1.5,
    knockback: 8.5,
    automatic: false,
    hitstopSec: 0.05,
    shakeTrauma: 0.26,
    tracerColor: '#7DD3FC',
  },
};

export function createInitialWeapons(): Record<WeaponId, WeaponRuntime> {
  return {
    rifle: {
      spec: WEAPON_SPECS.rifle,
      ammoInMag: WEAPON_SPECS.rifle.magSize,
      reserveAmmo: -1,
      reloadTimer: 0,
    },
    shotgun: {
      spec: WEAPON_SPECS.shotgun,
      ammoInMag: WEAPON_SPECS.shotgun.magSize,
      reserveAmmo: 24,
      reloadTimer: 0,
    },
    marksman: {
      spec: WEAPON_SPECS.marksman,
      ammoInMag: WEAPON_SPECS.marksman.magSize,
      reserveAmmo: 24,
      reloadTimer: 0,
    },
  };
}

export function applyDamageToActor(
  hp: number,
  armor: number,
  incomingDamage: number
): { hp: number; armor: number; absorbed: number; hpDamage: number } {
  const dmg = Math.max(0, incomingDamage);
  if (dmg === 0) {
    return { hp, armor, absorbed: 0, hpDamage: 0 };
  }
  const maxAbsorb = dmg * 0.7;
  const absorbed = Math.min(armor, maxAbsorb);
  const nextArmor = Math.max(0, armor - absorbed);
  const hpDamage = dmg - absorbed;
  const nextHp = Math.max(0, hp - hpDamage);
  return {
    hp: nextHp,
    armor: nextArmor,
    absorbed,
    hpDamage,
  };
}

export function consumeAmmoOnFire(weapon: WeaponRuntime): boolean {
  if (weapon.reloadTimer > 0) return false;
  if (weapon.ammoInMag <= 0) return false;
  weapon.ammoInMag -= 1;
  return true;
}

export function startWeaponReload(weapon: WeaponRuntime): boolean {
  if (weapon.reloadTimer > 0) return false;
  if (weapon.ammoInMag >= weapon.spec.magSize) return false;
  if (weapon.reserveAmmo === 0) return false;
  weapon.reloadTimer = weapon.spec.reloadTime;
  return true;
}

export function tickWeaponReload(weapon: WeaponRuntime, dt: number): boolean {
  if (weapon.reloadTimer <= 0) return false;
  weapon.reloadTimer -= dt;
  if (weapon.reloadTimer <= 0) {
    weapon.reloadTimer = 0;
    const needed = weapon.spec.magSize - weapon.ammoInMag;
    if (weapon.reserveAmmo < 0) {
      weapon.ammoInMag = weapon.spec.magSize;
    } else {
      const taken = Math.min(needed, weapon.reserveAmmo);
      weapon.ammoInMag += taken;
      weapon.reserveAmmo -= taken;
    }
    return true;
  }
  return false;
}

export interface ZonePhaseSpec {
  phase: number;
  holdSec: number;
  shrinkSec: number;
  targetRadius: number;
  dps: number;
}

export const ZONE_PHASES: ZonePhaseSpec[] = [
  { phase: 1, holdSec: 20, shrinkSec: 24, targetRadius: 50, dps: 4 },
  { phase: 2, holdSec: 16, shrinkSec: 20, targetRadius: 32, dps: 8 },
  { phase: 3, holdSec: 14, shrinkSec: 18, targetRadius: 18, dps: 14 },
];

export interface DifficultyParams {
  spawnInterval: number;
  maxAliveEnemies: number;
  enemySpeedMul: number;
  enemyDamageMul: number;
  attackTokenCap: number;
  targetKills: number;
}

export function getDifficultyParams(
  elapsedSec: number,
  phase: number,
  mode: DifficultyMode,
  squadCount = 1
): DifficultyParams {
  const ramp = Math.min(1, elapsedSec / 95);
  const hc = mode === 'hardcore';
  const coopExtra = Math.max(0, squadCount - 1);
  return {
    spawnInterval: Math.max(1.2, (hc ? 2.6 : 3.4) - ramp * 1.15 - (phase - 1) * 0.2 - coopExtra * 0.25),
    maxAliveEnemies: Math.round((hc ? 6 : 5) + ramp * 4 + (phase - 1) + coopExtra * 2),
    enemySpeedMul: (hc ? 1.14 : 1.0) + ramp * 0.16,
    enemyDamageMul: (hc ? 1.28 : 1.0) + ramp * 0.14,
    attackTokenCap: (hc ? 4 : 3) + Math.min(2, coopExtra),
    targetKills: (hc ? 18 : 14) + coopExtra * 4,
  };
}

export function countActiveAttackTokens(enemies: Pick<EnemyNetState, 'aiState'>[]): number {
  let count = 0;
  for (let i = 0; i < enemies.length; i++) {
    if (enemies[i].aiState === 'windup') count += 1;
  }
  return count;
}

export function rayIntersectsVerticalCylinder(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  cx: number,
  cyBottom: number,
  cz: number,
  radius: number,
  height: number,
  maxDist: number
): number | null {
  const fx = ox - cx;
  const fz = oz - cz;
  const a = dx * dx + dz * dz;
  if (a < 1e-6) {
    // Nearly vertical ray
    if (fx * fx + fz * fz <= radius * radius) {
      const t = (cyBottom + height * 0.5 - oy) / (dy || 1e-6);
      if (t >= 0 && t <= maxDist) return t;
    }
    return null;
  }
  const b = 2 * (fx * dx + fz * dz);
  const c = fx * fx + fz * fz - radius * radius;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const sqrtD = Math.sqrt(disc);
  let t = (-b - sqrtD) / (2 * a);
  if (t < 0) t = (-b + sqrtD) / (2 * a);
  if (t < 0 || t > maxDist) return null;
  const hitY = oy + dy * t;
  if (hitY < cyBottom - 0.1 || hitY > cyBottom + height + 0.15) return null;
  return t;
}
