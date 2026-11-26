export type GamePhaseState = 'title' | 'playing' | 'paused' | 'gameover';

export type DifficultyMode = 'standard' | 'hardcore';

export type WeaponId = 'rifle' | 'shotgun' | 'marksman';

export interface WeaponSpec {
  id: WeaponId;
  slot: 1 | 2 | 3;
  name: string;
  role: string;
  damage: number;
  pellets: number;
  spreadRad: number;
  fireInterval: number;
  range: number;
  magSize: number;
  reloadTime: number;
  knockback: number;
  automatic: boolean;
  hitstopSec: number;
  shakeTrauma: number;
  tracerColor: string;
}

export interface WeaponRuntime {
  spec: WeaponSpec;
  ammoInMag: number;
  reserveAmmo: number; // -1 for unlimited primary
  reloadTimer: number;
}

export type ObstacleKind = 'cottage' | 'church' | 'tower' | 'timber' | 'sandbag' | 'bridge_rail' | 'spruce';

export interface Obstacle3D {
  id: string;
  x: number; // center X (meters)
  z: number; // center Z (meters)
  w: number; // width along X
  d: number; // depth along Z
  h: number; // height along Y
  kind: ObstacleKind;
  label?: string;
  blocksSight: boolean;
  blocksBullets: boolean;
  radius?: number; // for circular trees
}

export interface ZoneRegion3D {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  kind: 'ice' | 'road' | 'plaza' | 'bridge';
  label?: string;
}

export type EnemyArchetype = 'scout' | 'breacher' | 'marksman' | 'boss';

export type EnemyAIState = 'patrol' | 'approach' | 'strafe' | 'windup' | 'recover' | 'ko';

export interface EnemyNetState {
  id: number;
  archetype: EnemyArchetype;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  aiState: EnemyAIState;
  windupRatio: number; // 0..1 during telegraph
  targetPlayerId: string | null;
}

export interface SquadPlayerNetState {
  id: string;
  name: string;
  isBot: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  weaponId: WeaponId;
  downed: boolean;
  downedTimer: number;
  reviveProgress: number;
  kills: number;
  score: number;
  alive: boolean;
}

export interface CrateNetState {
  id: number;
  x: number;
  y: number;
  z: number;
  opened: boolean;
}

export interface PickupNetState {
  id: number;
  kind: 'ration' | 'plate' | 'ammo';
  x: number;
  y: number;
  z: number;
}

export interface MortarNetState {
  id: number;
  x: number;
  z: number;
  radius: number;
  timer: number;
  duration: number;
}

export interface StormNetState {
  centerX: number;
  centerZ: number;
  currentRadius: number;
  targetRadius: number;
  phase: number;
  shrinking: boolean;
  phaseTimer: number;
  dps: number;
}

export interface ExtractionNetState {
  active: boolean;
  x: number;
  z: number;
  radius: number;
  progress: number;
}

export interface RoomSnapshot {
  roomCode: string;
  phase: GamePhaseState;
  difficulty: DifficultyMode;
  includeWingman: boolean;
  hostId: string;
  elapsedSec: number;
  targetKills: number;
  totalKills: number;
  bossSpawned: boolean;
  bossDefeated: boolean;
  players: SquadPlayerNetState[];
  enemies: EnemyNetState[];
  crates: CrateNetState[];
  pickups: PickupNetState[];
  mortars: MortarNetState[];
  storm: StormNetState;
  extraction: ExtractionNetState;
  outcome?: {
    victory: boolean;
    reason: string;
  };
}

export interface RoomEventMessage {
  type: 'shot' | 'explosion' | 'pickup' | 'hit' | 'revive' | 'callout';
  actorId?: string;
  fromX?: number;
  fromY?: number;
  fromZ?: number;
  toX?: number;
  toY?: number;
  toZ?: number;
  color?: string;
  weaponId?: WeaponId;
  text?: string;
  enemyId?: number;
  killed?: boolean;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  hpTrail: number;
  armor: number;
  maxArmor: number;
  downed: boolean;
  downedTimer: number;
  activeSlot: 1 | 2 | 3;
  weapons: {
    id: WeaponId;
    slot: 1 | 2 | 3;
    name: string;
    role: string;
    ammoInMag: number;
    magSize: number;
    reserveAmmo: number;
    reloading: boolean;
    reloadProgress: number;
  }[];
  dashReady: number;
  kills: number;
  squadKills: number;
  targetKills: number;
  score: number;
  bestScore: number;
  zonePhase: number;
  zoneShrinking: boolean;
  zoneTimerSec: number;
  inStorm: boolean;
  extractionActive: boolean;
  extractionProgress: number;
  bossActive: boolean;
  bossHp: number;
  bossMaxHp: number;
  damageUpgradeLevel: number;
  landmarkName: string;
  interactPrompt: string | null;
  elapsedSec: number;
  pointerLocked: boolean;
  roomCode: string;
  connectedCount: number;
  squad: {
    id: string;
    name: string;
    isBot: boolean;
    isSelf: boolean;
    hp: number;
    maxHp: number;
    armor: number;
    downed: boolean;
    kills: number;
  }[];
}

export interface RunSummary {
  victory: boolean;
  reason: string;
  score: number;
  bestScore: number;
  kills: number;
  squadKills: number;
  targetKills: number;
  elapsedSec: number;
  zonePhase: number;
  damageTaken: number;
  bossDefeated: boolean;
}
