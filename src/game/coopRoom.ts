import {
  AdminCommand,
  AdminConfigState,
  CrateNetState,
  DifficultyMode,
  EnemyArchetype,
  EnemyNetState,
  ExtractionNetState,
  GamePhaseState,
  KillfeedCause,
  KillfeedEventPayload,
  MortarNetState,
  PickupNetState,
  RoomEventMessage,
  RoomSnapshot,
  SquadPlayerNetState,
  StormNetState,
  WeaponId,
} from './types';
import {
  PLAYER_SPAWN_POSITIONS,
  createOjebyn3DLayout,
  groundHeightAt,
  hasLineOfSight3D,
  isSpawnClear3D,
  raycastObstacles3D,
  resolveCircleObstacles3D,
} from './world3dData';
import {
  ZONE_PHASES,
  applyDamageToActor,
  countActiveAttackTokens,
  getDifficultyParams,
  rayIntersectsVerticalCylinder,
} from './rules';
import { getExtractionCoinBonus, getKillCoinReward } from './wallet';

interface ServerEnemy extends EnemyNetState {
  vx: number;
  vz: number;
  radius: number;
  height: number;
  stateTimer: number;
  cooldownTimer: number;
  windupDuration: number;
  strafeDir: 1 | -1;
  scoreValue: number;
  koTimer: number;
}

interface ServerPlayer extends SquadPlayerNetState {
  damageUpgradeLevel: number;
  wingmanFireCooldown: number;
  godMode: boolean;
  coinsEarned: number;
}

const WINGMAN_ID = 'bot-kalle';

export class CoopRoom {
  public readonly roomCode: string;
  private readonly layout = createOjebyn3DLayout();

  private phase: GamePhaseState = 'title';
  private difficulty: DifficultyMode = 'standard';
  private includeWingman = true;
  private hostId = '';
  private adminIds = new Set<string>();
  private adminConfig: AdminConfigState = {
    stormFrozen: false,
    lowGravity: false,
    infiniteAmmo: false,
    enemySpeedScale: 1,
    enemyDamageScale: 1,
  };

  private players = new Map<string, ServerPlayer>();
  private enemies: ServerEnemy[] = [];
  private crates: CrateNetState[] = [];
  private pickups: PickupNetState[] = [];
  private mortars: MortarNetState[] = [];
  private pendingEvents: RoomEventMessage[] = [];

  private elapsedSec = 0;
  private totalKills = 0;
  private bossSpawned = false;
  private bossDefeated = false;
  private nextId = 1;
  private spawnTimer = 2.0;
  private outcome?: { victory: boolean; reason: string };

  private storm: StormNetState = {
    centerX: 0,
    centerZ: 0,
    currentRadius: 72,
    targetRadius: ZONE_PHASES[0].targetRadius,
    phase: 1,
    shrinking: false,
    phaseTimer: ZONE_PHASES[0].holdSec,
    dps: ZONE_PHASES[0].dps,
  };

  private extraction: ExtractionNetState = {
    active: false,
    x: 0,
    z: 0,
    radius: 5.8,
    progress: 0,
  };

  constructor(roomCode: string) {
    this.roomCode = roomCode.toUpperCase();
  }

  public getPhase(): GamePhaseState {
    return this.phase;
  }

  public getHumanCount(): number {
    let c = 0;
    for (const p of this.players.values()) {
      if (!p.isBot) c += 1;
    }
    return c;
  }

  public isAdmin(playerId: string): boolean {
    return this.adminIds.has(playerId);
  }

  public getHostId(): string {
    return this.hostId;
  }

  private formatEnemyLabel(archetype: EnemyArchetype): string {
    switch (archetype) {
      case 'scout':
        return 'Varg Scout';
      case 'breacher':
        return 'Breacher';
      case 'marksman':
        return 'Sniper';
      case 'boss':
        return 'Kommandant Varg';
    }
  }

  private emitKillfeed(payload: Omit<KillfeedEventPayload, 'id'>): void {
    this.pendingEvents.push({
      type: 'killfeed',
      killfeed: {
        id: `kf-${this.nextId++}`,
        ...payload,
      },
    });
  }

  public addPlayer(id: string, name: string): SquadPlayerNetState {
    const existing = this.players.get(id);
    if (existing) return existing;

    const idx = this.getHumanCount() % PLAYER_SPAWN_POSITIONS.length;
    const [sx, sy, sz] = PLAYER_SPAWN_POSITIONS[idx];
    if (!this.hostId) {
      this.hostId = id;
      this.adminIds.add(id);
    }

    const p: ServerPlayer = {
      id,
      name: name || `Operator ${this.getHumanCount() + 1}`,
      isBot: false,
      x: sx,
      y: sy,
      z: sz,
      yaw: 0,
      pitch: 0,
      hp: 100,
      maxHp: 100,
      armor: 50,
      maxArmor: 100,
      weaponId: 'rifle',
      downed: false,
      downedTimer: 0,
      reviveProgress: 0,
      kills: 0,
      score: 0,
      alive: true,
      damageUpgradeLevel: 0,
      wingmanFireCooldown: 0,
      godMode: false,
      coinsEarned: 0,
    };
    this.players.set(id, p);
    return p;
  }

  public removePlayer(id: string): void {
    this.players.delete(id);
    this.adminIds.delete(id);
    if (this.hostId === id) {
      const nextHuman = Array.from(this.players.values()).find((p) => !p.isBot);
      this.hostId = nextHuman ? nextHuman.id : '';
      if (nextHuman) {
        this.adminIds.add(nextHuman.id);
      }
    }
  }

  public setSettings(settings: { difficulty?: DifficultyMode; includeWingman?: boolean }): void {
    if (settings.difficulty) this.difficulty = settings.difficulty;
    if (typeof settings.includeWingman === 'boolean') {
      this.includeWingman = settings.includeWingman;
    }
  }

  public startRun(): void {
    this.phase = 'playing';
    this.elapsedSec = 0;
    this.totalKills = 0;
    this.bossSpawned = false;
    this.bossDefeated = false;
    this.outcome = undefined;
    this.spawnTimer = 1.8;
    this.enemies = [];
    this.pickups = [];
    this.mortars = [];
    this.pendingEvents = [];

    // Reset human players
    let idx = 0;
    for (const p of this.players.values()) {
      if (p.isBot) continue;
      const [sx, sy, sz] = PLAYER_SPAWN_POSITIONS[idx % PLAYER_SPAWN_POSITIONS.length];
      p.x = sx;
      p.y = sy;
      p.z = sz;
      p.yaw = 0;
      p.pitch = 0;
      p.hp = 100;
      p.armor = 50;
      p.downed = false;
      p.downedTimer = 0;
      p.reviveProgress = 0;
      p.kills = 0;
      p.score = 0;
      p.alive = true;
      p.damageUpgradeLevel = 0;
      p.coinsEarned = 0;
      idx++;
    }

    // Manage AI Co-op Wingman Kalle-90
    this.players.delete(WINGMAN_ID);
    if (this.includeWingman) {
      this.players.set(WINGMAN_ID, {
        id: WINGMAN_ID,
        name: 'Kalle-90 [BOT]',
        isBot: true,
        x: -2.6,
        y: 0,
        z: 5.4,
        yaw: 0,
        pitch: 0,
        hp: 120,
        maxHp: 120,
        armor: 60,
        maxArmor: 100,
        weaponId: 'rifle',
        downed: false,
        downedTimer: 0,
        reviveProgress: 0,
        kills: 0,
        score: 0,
        alive: true,
        damageUpgradeLevel: 0,
        wingmanFireCooldown: 0.8,
        godMode: false,
        coinsEarned: 0,
      });
    }

    this.storm = {
      centerX: 0,
      centerZ: 0,
      currentRadius: 72,
      targetRadius: ZONE_PHASES[0].targetRadius,
      phase: 1,
      shrinking: false,
      phaseTimer: ZONE_PHASES[0].holdSec,
      dps: ZONE_PHASES[0].dps,
    };

    this.extraction = {
      active: false,
      x: 0,
      z: 0,
      radius: 5.8,
      progress: 0,
    };

    this.crates = this.layout.crateSpots.map(([cx, cz]) => ({
      id: this.nextId++,
      x: cx,
      y: groundHeightAt(cx, cz),
      z: cz,
      opened: false,
    }));

    // Opening pickups at Öjebyn Torg
    this.pickups.push(
      { id: this.nextId++, kind: 'plate', x: -6.5, y: 0, z: -2.5 },
      { id: this.nextId++, kind: 'ammo', x: 6.5, y: 0, z: 2.5 }
    );

    // Fair opening patrols well away from spawn (~26-34m away)
    this.spawnEnemy('scout', -24, -15);
    this.spawnEnemy('scout', 24, -14);
    this.spawnEnemy('breacher', 18, 22);
    for (const e of this.enemies) {
      e.cooldownTimer = 2.6 + Math.random() * 1.2;
    }
  }

  public updatePlayerPose(
    id: string,
    pose: { x: number; y: number; z: number; yaw: number; pitch: number; weaponId: WeaponId }
  ): void {
    const p = this.players.get(id);
    if (!p || !p.alive) return;
    if (!p.downed) {
      p.x = Math.max(-65, Math.min(65, pose.x));
      p.y = Math.max(-1, Math.min(8, pose.y));
      p.z = Math.max(-53, Math.min(53, pose.z));
    }
    p.yaw = pose.yaw;
    p.pitch = pose.pitch;
    p.weaponId = pose.weaponId;
  }

  public handlePlayerFire(
    playerId: string,
    origin: { x: number; y: number; z: number },
    rays: { dx: number; dy: number; dz: number }[],
    weaponId: WeaponId,
    baseDamage: number,
    maxRange: number,
    color: string
  ): { hitEnemyIds: number[]; killedEnemyIds: number[] } {
    const p = this.players.get(playerId);
    if (!p || !p.alive || p.downed || this.phase !== 'playing') {
      return { hitEnemyIds: [], killedEnemyIds: [] };
    }

    const dmgScale = 1 + p.damageUpgradeLevel * 0.18;
    const hitEnemyIds: number[] = [];
    const killedEnemyIds: number[] = [];

    for (const r of rays) {
      const wallDist = raycastObstacles3D(
        origin.x,
        origin.y,
        origin.z,
        r.dx,
        r.dy,
        r.dz,
        maxRange,
        this.layout.obstacles,
        false
      );

      let bestDist = wallDist;
      let hitEnemy: ServerEnemy | null = null;

      for (const e of this.enemies) {
        if (e.aiState === 'ko') continue;
        const t = rayIntersectsVerticalCylinder(
          origin.x,
          origin.y,
          origin.z,
          r.dx,
          r.dy,
          r.dz,
          e.x,
          e.y,
          e.z,
          e.radius + 0.18,
          e.height,
          bestDist
        );
        if (t !== null && t < bestDist) {
          bestDist = t;
          hitEnemy = e;
        }
      }

      const endX = origin.x + r.dx * bestDist;
      const endY = origin.y + r.dy * bestDist;
      const endZ = origin.z + r.dz * bestDist;

      this.pendingEvents.push({
        type: 'shot',
        actorId: playerId,
        fromX: origin.x,
        fromY: origin.y - 0.12,
        fromZ: origin.z,
        toX: endX,
        toY: endY,
        toZ: endZ,
        color,
        weaponId,
      });

      if (hitEnemy) {
        const dmg = Math.round(baseDamage * dmgScale);
        hitEnemy.hp = Math.max(0, hitEnemy.hp - dmg);
        hitEnemyIds.push(hitEnemy.id);

        if (hitEnemy.hp <= 0) {
          hitEnemy.aiState = 'ko';
          hitEnemy.koTimer = hitEnemy.archetype === 'boss' ? 0.55 : 0.35;
          killedEnemyIds.push(hitEnemy.id);
          p.kills += 1;
          p.score += hitEnemy.scoreValue;
          p.coinsEarned += getKillCoinReward(hitEnemy.archetype, this.difficulty);
          this.totalKills += 1;

          this.pendingEvents.push({
            type: 'hit',
            actorId: playerId,
            enemyId: hitEnemy.id,
            killed: true,
            toX: endX,
            toY: endY,
            toZ: endZ,
          });

          this.emitKillfeed({
            killerName: p.name,
            killerKind: p.isBot ? 'bot' : 'player',
            killerId: p.id,
            victimName: this.formatEnemyLabel(hitEnemy.archetype),
            victimKind: hitEnemy.archetype === 'boss' ? 'boss' : 'enemy',
            cause: weaponId,
          });

          if (hitEnemy.archetype === 'boss') {
            this.bossDefeated = true;
            this.extraction.active = true;
            this.extraction.x = this.storm.centerX;
            this.extraction.z = this.storm.centerZ;
            this.extraction.progress = 0;
            this.pendingEvents.push({
              type: 'callout',
              text: 'KOMMANDANT VARG DEFEATED · HOLD EVAC PAD',
            });
          } else {
            const dropRoll = Math.random();
            if (dropRoll < 0.78) {
              const kind = dropRoll < 0.3 ? 'ration' : dropRoll < 0.6 ? 'plate' : 'ammo';
              this.pickups.push({
                id: this.nextId++,
                kind,
                x: hitEnemy.x,
                y: groundHeightAt(hitEnemy.x, hitEnemy.z),
                z: hitEnemy.z,
              });
            }
          }
        } else {
          this.pendingEvents.push({
            type: 'hit',
            actorId: playerId,
            enemyId: hitEnemy.id,
            killed: false,
            toX: endX,
            toY: endY,
            toZ: endZ,
          });
        }
      }
    }

    return { hitEnemyIds, killedEnemyIds };
  }

  public handleCrateOpen(playerId: string, crateId?: number): { opened: boolean; upgradeLevel: number } {
    const p = this.players.get(playerId);
    if (!p || !p.alive || p.downed || this.phase !== 'playing') {
      return { opened: false, upgradeLevel: 0 };
    }

    let target: CrateNetState | undefined;
    for (const c of this.crates) {
      if (c.opened) continue;
      if (crateId !== undefined && c.id !== crateId) continue;
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (d <= 4.2) {
        target = c;
        break;
      }
    }
    if (!target) return { opened: false, upgradeLevel: p.damageUpgradeLevel };

    target.opened = true;
    // Share tactical benefits across active squad!
    for (const member of this.players.values()) {
      if (!member.alive || member.downed) continue;
      member.hp = Math.min(member.maxHp, member.hp + 25);
      member.armor = Math.min(member.maxArmor, member.armor + 35);
      if (member.damageUpgradeLevel < 3) {
        member.damageUpgradeLevel += 1;
      }
      member.score += 100;
    }

    this.pendingEvents.push({
      type: 'pickup',
      actorId: playerId,
      toX: target.x,
      toY: target.y + 0.6,
      toZ: target.z,
      text: 'SUPPLY CRATE OPENED · SQUAD CORE UPGRADED',
    });

    return { opened: true, upgradeLevel: p.damageUpgradeLevel };
  }

  public handleReviveAttempt(reviverId: string): boolean {
    const reviver = this.players.get(reviverId);
    if (!reviver || !reviver.alive || reviver.downed || this.phase !== 'playing') return false;

    for (const target of this.players.values()) {
      if (target.id === reviverId || !target.alive || !target.downed) continue;
      const d = Math.hypot(target.x - reviver.x, target.z - reviver.z);
      if (d <= 3.6) {
        target.downed = false;
        target.downedTimer = 0;
        target.reviveProgress = 0;
        target.hp = 50;
        target.armor = 25;
        reviver.score += 150;
        this.pendingEvents.push({
          type: 'revive',
          actorId: reviverId,
          text: `${reviver.name} REVIVED ${target.name}`,
        });
        return true;
      }
    }
    return false;
  }

  public handleAdminCommand(
    actorId: string,
    cmd: AdminCommand
  ): { ok: boolean; kickTargetId?: string; events: RoomEventMessage[] } {
    if (!this.isAdmin(actorId)) {
      return { ok: false, events: [] };
    }

    const actor = this.players.get(actorId);
    const immediateEvents: RoomEventMessage[] = [];

    switch (cmd.action) {
      case 'toggle_god_mode': {
        const target = this.players.get(cmd.targetPlayerId || actorId);
        if (target) {
          target.godMode = !target.godMode;
          if (target.godMode) {
            target.downed = false;
            target.alive = true;
            target.hp = target.maxHp;
            target.armor = target.maxArmor;
          }
          immediateEvents.push({
            type: 'callout',
            text: `ADMIN: ${target.name} GOD MODE ${target.godMode ? 'ENABLED' : 'DISABLED'}`,
          });
        }
        break;
      }
      case 'toggle_infinite_ammo': {
        this.adminConfig.infiniteAmmo = !this.adminConfig.infiniteAmmo;
        immediateEvents.push({
          type: 'callout',
          text: `ADMIN: INFINITE AMMO ${this.adminConfig.infiniteAmmo ? 'ON' : 'OFF'}`,
        });
        break;
      }
      case 'toggle_low_gravity': {
        this.adminConfig.lowGravity = !this.adminConfig.lowGravity;
        immediateEvents.push({
          type: 'callout',
          text: `ADMIN: ARCTIC LOW GRAVITY ${this.adminConfig.lowGravity ? 'ON' : 'OFF'}`,
        });
        break;
      }
      case 'toggle_storm_freeze': {
        this.adminConfig.stormFrozen = !this.adminConfig.stormFrozen;
        immediateEvents.push({
          type: 'callout',
          text: `ADMIN: STORM ${this.adminConfig.stormFrozen ? 'FROZEN' : 'ACTIVE'}`,
        });
        break;
      }
      case 'adjust_storm': {
        this.storm.currentRadius = Math.max(12, Math.min(95, this.storm.currentRadius + cmd.deltaRadius));
        break;
      }
      case 'set_enemy_tuning': {
        if (typeof cmd.speedScale === 'number') {
          this.adminConfig.enemySpeedScale = Math.max(0.25, Math.min(2.5, cmd.speedScale));
        }
        if (typeof cmd.damageScale === 'number') {
          this.adminConfig.enemyDamageScale = Math.max(0, Math.min(3.0, cmd.damageScale));
        }
        break;
      }
      case 'heal_revive_all': {
        for (const p of this.players.values()) {
          p.alive = true;
          p.downed = false;
          p.downedTimer = 0;
          p.reviveProgress = 0;
          p.hp = p.maxHp;
          p.armor = p.maxArmor;
        }
        immediateEvents.push({ type: 'revive', actorId, text: 'ADMIN: FULL SQUAD HEALED & REVIVED' });
        break;
      }
      case 'max_upgrade_squad': {
        for (const p of this.players.values()) {
          p.damageUpgradeLevel = 3;
          p.armor = p.maxArmor;
          p.hp = p.maxHp;
        }
        immediateEvents.push({ type: 'pickup', actorId, text: 'ADMIN: MAX SQUAD CORE +3' });
        break;
      }
      case 'spawn_enemy': {
        if (this.phase === 'playing') {
          const ax = actor ? actor.x : 0;
          const az = actor ? actor.z : 0;
          const yaw = actor ? actor.yaw : 0;
          let spawned = false;
          for (const dist of [16, 12, 22]) {
            const sx = ax - Math.sin(yaw) * dist;
            const sz = az - Math.cos(yaw) * dist;
            if (isSpawnClear3D(sx, sz, 0.85, this.layout.obstacles)) {
              this.spawnEnemy(cmd.archetype, sx, sz);
              spawned = true;
              break;
            }
          }
          if (!spawned) {
            this.spawnEnemy(cmd.archetype, 0, -14);
          }
          if (cmd.archetype === 'boss') this.bossSpawned = true;
          immediateEvents.push({ type: 'callout', text: `ADMIN: SPAWNED ${cmd.archetype.toUpperCase()}` });
        }
        break;
      }
      case 'spawn_crate': {
        if (this.phase === 'playing' && actor) {
          const cx = Math.max(-60, Math.min(60, actor.x - Math.sin(actor.yaw) * 3.5));
          const cz = Math.max(-48, Math.min(48, actor.z - Math.cos(actor.yaw) * 3.5));
          this.crates.push({
            id: this.nextId++,
            x: cx,
            y: groundHeightAt(cx, cz),
            z: cz,
            opened: false,
          });
          immediateEvents.push({ type: 'callout', text: 'ADMIN: SUPPLY CRATE AIRDROPPED' });
        }
        break;
      }
      case 'clear_enemies': {
        const clearedCount = this.enemies.filter((e) => e.aiState !== 'ko').length;
        this.enemies = [];
        this.mortars = [];
        if (clearedCount > 0) {
          this.emitKillfeed({
            killerName: actor?.name || 'Command',
            killerKind: 'player',
            killerId: actorId,
            victimName: `${clearedCount} ${clearedCount === 1 ? 'Hostile' : 'Hostiles'}`,
            victimKind: 'enemy',
            cause: 'admin',
          });
        }
        immediateEvents.push({ type: 'callout', text: 'ADMIN: SECTOR HOSTILES CLEARED' });
        break;
      }
      case 'trigger_evac': {
        if (this.phase === 'playing') {
          this.bossSpawned = true;
          this.bossDefeated = true;
          this.extraction.active = true;
          this.extraction.x = this.storm.centerX;
          this.extraction.z = this.storm.centerZ;
          this.extraction.progress = 0;
          immediateEvents.push({ type: 'callout', text: 'ADMIN: EVAC PAD ACTIVATED AT ÖJEBYYN TORG' });
        }
        break;
      }
      case 'teleport_to_me': {
        const target = this.players.get(cmd.targetPlayerId);
        if (actor && target && target.id !== actor.id) {
          const tx = Math.max(-63, Math.min(63, actor.x + 2));
          const tz = Math.max(-51, Math.min(51, actor.z));
          const ty = groundHeightAt(tx, tz);
          target.x = tx;
          target.y = ty;
          target.z = tz;
          immediateEvents.push({
            type: 'teleport',
            actorId: target.id,
            toX: tx,
            toY: ty,
            toZ: tz,
            text: `ADMIN TELEPORTED ${target.name}`,
          });
        }
        break;
      }
      case 'toggle_admin': {
        if (actorId === this.hostId && cmd.targetPlayerId !== this.hostId) {
          const target = this.players.get(cmd.targetPlayerId);
          if (target && !target.isBot) {
            if (this.adminIds.has(target.id)) this.adminIds.delete(target.id);
            else this.adminIds.add(target.id);
          }
        }
        break;
      }
      case 'kick_player': {
        const target = this.players.get(cmd.targetPlayerId);
        if (target && !target.isBot && target.id !== actorId && target.id !== this.hostId) {
          this.removePlayer(target.id);
          immediateEvents.push({ type: 'callout', text: `ADMIN REMOVED ${target.name}` });
          this.pendingEvents.push(...immediateEvents);
          return { ok: true, kickTargetId: target.id, events: immediateEvents };
        }
        break;
      }
    }

    this.pendingEvents.push(...immediateEvents);
    return { ok: true, events: immediateEvents };
  }

  public tick(dt: number): RoomEventMessage[] {
    if (this.phase !== 'playing') return [];
    const clampedDt = Math.min(dt, 0.05);
    this.elapsedSec += clampedDt;

    this.updateStorm(clampedDt);
    this.updateDownedPlayers(clampedDt);
    this.updateWingman(clampedDt);
    this.updateEnemies(clampedDt);
    this.updateMortars(clampedDt);
    this.updatePickups();
    this.updateExtraction(clampedDt);
    this.checkSquadDefeat();

    const events = this.pendingEvents;
    this.pendingEvents = [];
    return events;
  }

  private updateStorm(dt: number): void {
    const spec = ZONE_PHASES[Math.min(this.storm.phase - 1, ZONE_PHASES.length - 1)];
    this.storm.dps = spec.dps;
    if (!this.adminConfig.stormFrozen) {
      this.storm.phaseTimer -= dt;

      if (!this.storm.shrinking) {
        if (this.storm.phaseTimer <= 0) {
          this.storm.shrinking = true;
          this.storm.phaseTimer = spec.shrinkSec;
        }
      } else {
        const startR = this.storm.phase === 1 ? 72 : ZONE_PHASES[this.storm.phase - 2].targetRadius;
        const t = 1 - Math.max(0, this.storm.phaseTimer) / spec.shrinkSec;
        this.storm.currentRadius = startR + (spec.targetRadius - startR) * t;
        if (this.storm.phaseTimer <= 0) {
          this.storm.currentRadius = spec.targetRadius;
          this.storm.shrinking = false;
          if (this.storm.phase < ZONE_PHASES.length) {
            this.storm.phase += 1;
            const next = ZONE_PHASES[this.storm.phase - 1];
            this.storm.targetRadius = next.targetRadius;
            this.storm.phaseTimer = next.holdSec;
          } else {
            this.storm.phaseTimer = 999;
          }
        }
      }
    }

    for (const p of this.players.values()) {
      if (!p.alive || p.downed) continue;
      const dist = Math.hypot(p.x - this.storm.centerX, p.z - this.storm.centerZ);
      if (dist > this.storm.currentRadius) {
        this.applyDamageToSquadMember(p, this.storm.dps * dt, true, {
          name: 'Arctic Blizzard',
          kind: 'hazard',
          cause: 'storm',
        });
      }
    }
  }

  private updateDownedPlayers(dt: number): void {
    for (const p of this.players.values()) {
      if (!p.alive || !p.downed) continue;
      p.downedTimer -= dt;
      if (p.downedTimer <= 0) {
        p.alive = false;
        p.hp = 0;
        this.emitKillfeed({
          killerName: 'Bleedout',
          killerKind: 'hazard',
          victimName: p.name,
          victimKind: p.isBot ? 'bot' : 'player',
          victimId: p.id,
          cause: 'bleedout',
          isDowned: false,
        });
      }
    }
  }

  private updateWingman(dt: number): void {
    const bot = this.players.get(WINGMAN_ID);
    if (!bot || !bot.alive || bot.downed) return;

    const humans = Array.from(this.players.values()).filter((p) => !p.isBot && p.alive);
    if (humans.length === 0) return;

    // Priority 1: Revive downed human teammate!
    const downedHuman = humans.find((h) => h.downed);
    if (downedHuman) {
      const dx = downedHuman.x - bot.x;
      const dz = downedHuman.z - bot.z;
      const dist = Math.hypot(dx, dz) || 1;
      bot.yaw = Math.atan2(-dx, -dz);
      if (dist > 2.4) {
        const res = resolveCircleObstacles3D(
          bot.x + (dx / dist) * 6.5 * dt,
          bot.z + (dz / dist) * 6.5 * dt,
          0.45,
          this.layout.obstacles
        );
        bot.x = res.x;
        bot.z = res.z;
        bot.y = groundHeightAt(bot.x, bot.z);
      } else {
        downedHuman.reviveProgress += dt / 1.8;
        if (downedHuman.reviveProgress >= 1) {
          this.handleReviveAttempt(bot.id);
        }
      }
      return;
    }

    // Priority 2: Follow lead human at tactical flank offset & engage visible enemies
    const leader = humans[0];
    const targetX = leader.x - Math.cos(leader.yaw) * 3.2 - Math.sin(leader.yaw) * 2.5;
    const targetZ = leader.z + Math.sin(leader.yaw) * 3.2 - Math.cos(leader.yaw) * 2.5;
    const fdx = targetX - bot.x;
    const fdz = targetZ - bot.z;
    const fdist = Math.hypot(fdx, fdz);
    if (fdist > 1.8) {
      const spd = Math.min(6.4, fdist * 1.9);
      const res = resolveCircleObstacles3D(
        bot.x + (fdx / fdist) * spd * dt,
        bot.z + (fdz / fdist) * spd * dt,
        0.45,
        this.layout.obstacles
      );
      bot.x = res.x;
      bot.z = res.z;
      bot.y = groundHeightAt(bot.x, bot.z);
    }

    // Engage nearest visible enemy
    bot.wingmanFireCooldown = Math.max(0, bot.wingmanFireCooldown - dt);
    let nearestEnemy: ServerEnemy | null = null;
    let bestD = 36;
    for (const e of this.enemies) {
      if (e.aiState === 'ko') continue;
      const d = Math.hypot(e.x - bot.x, e.z - bot.z);
      if (d < bestD && hasLineOfSight3D(bot.x, bot.y + 1.4, bot.z, e.x, e.y + 1.2, e.z, this.layout.obstacles)) {
        bestD = d;
        nearestEnemy = e;
      }
    }

    if (nearestEnemy) {
      const edx = nearestEnemy.x - bot.x;
      const edz = nearestEnemy.z - bot.z;
      bot.yaw = Math.atan2(-edx, -edz);
      if (bot.wingmanFireCooldown <= 0) {
        bot.wingmanFireCooldown = 0.42;
        const len = Math.hypot(edx, edz) || 1;
        this.handlePlayerFire(
          bot.id,
          { x: bot.x, y: bot.y + 1.4, z: bot.z },
          [{ dx: edx / len, dy: (nearestEnemy.y + 1.0 - (bot.y + 1.4)) / len, dz: edz / len }],
          'rifle',
          14,
          42,
          '#38BDF8'
        );
      }
    } else if (fdist > 1.8) {
      bot.yaw = Math.atan2(-fdx, -fdz);
    }
  }

  private updateEnemies(dt: number): void {
    const activeSquadCount = Array.from(this.players.values()).filter((p) => p.alive).length;
    const params = getDifficultyParams(this.elapsedSec, this.storm.phase, this.difficulty, activeSquadCount);

    if (!this.bossSpawned && this.totalKills >= params.targetKills) {
      this.bossSpawned = true;
      this.spawnBoss();
    }

    if (!this.bossDefeated) {
      this.spawnTimer -= dt;
      const aliveCount = this.enemies.filter((e) => e.aiState !== 'ko').length;
      if (this.spawnTimer <= 0 && aliveCount < params.maxAliveEnemies) {
        this.spawnTimer = params.spawnInterval;
        this.spawnEnemyNearPerimeter();
      }
    }

    let activeTokens = countActiveAttackTokens(this.enemies);
    const livingPlayers = Array.from(this.players.values()).filter((p) => p.alive && !p.downed);
    if (livingPlayers.length === 0) return;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.aiState === 'ko') {
        e.koTimer -= dt;
        if (e.koTimer <= 0) {
          this.enemies.splice(i, 1);
        }
        continue;
      }

      e.cooldownTimer = Math.max(0, e.cooldownTimer - dt);

      // Pick closest living squad member
      let target = livingPlayers[0];
      let bestDist = Math.hypot(target.x - e.x, target.z - e.z);
      for (let pi = 1; pi < livingPlayers.length; pi++) {
        const d = Math.hypot(livingPlayers[pi].x - e.x, livingPlayers[pi].z - e.z);
        if (d < bestDist) {
          bestDist = d;
          target = livingPlayers[pi];
        }
      }

      e.targetPlayerId = target.id;
      const dx = target.x - e.x;
      const dz = target.z - e.z;
      const dist = Math.hypot(dx, dz) || 1;
      const desiredYaw = Math.atan2(-dx, -dz);
      const los = hasLineOfSight3D(e.x, e.y + 1.4, e.z, target.x, target.y + 1.35, target.z, this.layout.obstacles);

      if (e.aiState !== 'windup' || e.archetype === 'scout') {
        let diff = desiredYaw - e.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        e.yaw += diff * Math.min(1, dt * 8);
      }

      if (e.aiState === 'windup') {
        e.stateTimer -= dt;
        e.windupRatio = 1 - Math.max(0, e.stateTimer) / Math.max(0.01, e.windupDuration);
        e.vx *= Math.pow(0.8, dt * 60);
        e.vz *= Math.pow(0.8, dt * 60);
        if (e.stateTimer <= 0) {
          this.executeEnemyAttack(e, target, params.enemyDamageMul * this.adminConfig.enemyDamageScale);
          activeTokens = Math.max(0, activeTokens - 1);
          e.aiState = 'recover';
          e.windupRatio = 0;
          e.stateTimer = e.archetype === 'marksman' ? 0.85 : 0.48;
        }
      } else if (e.aiState === 'recover') {
        e.stateTimer -= dt;
        e.vx *= Math.pow(0.86, dt * 60);
        e.vz *= Math.pow(0.86, dt * 60);
        if (e.stateTimer <= 0) e.aiState = 'approach';
      } else {
        const baseSpd =
          e.archetype === 'scout'
            ? 5.2
            : e.archetype === 'breacher'
              ? 4.7
              : e.archetype === 'marksman'
                ? 3.8
                : 3.6;
        const spd = baseSpd * params.enemySpeedMul * this.adminConfig.enemySpeedScale;
        let dvx = 0;
        let dvz = 0;

        if (e.archetype === 'scout') {
          if (dist > 14 || !los) {
            dvx = (dx / dist) * spd;
            dvz = (dz / dist) * spd;
          } else {
            dvx = (-dz / dist) * e.strafeDir * spd * 0.9;
            dvz = (dx / dist) * e.strafeDir * spd * 0.9;
          }
          if (los && dist < 28 && e.cooldownTimer <= 0 && activeTokens < params.attackTokenCap) {
            e.aiState = 'windup';
            e.windupDuration = 0.35;
            e.stateTimer = 0.35;
            e.cooldownTimer = 1.85;
            activeTokens += 1;
          }
        } else if (e.archetype === 'breacher') {
          if (dist > 8.5 || !los) {
            dvx = (dx / dist) * spd;
            dvz = (dz / dist) * spd;
          }
          if (los && dist < 13 && e.cooldownTimer <= 0 && activeTokens < params.attackTokenCap) {
            e.aiState = 'windup';
            e.windupDuration = 0.55;
            e.stateTimer = 0.55;
            e.cooldownTimer = 2.2;
            activeTokens += 1;
          }
        } else if (e.archetype === 'marksman') {
          if (dist < 17) {
            dvx = (-dx / dist) * spd;
            dvz = (-dz / dist) * spd;
          } else if (dist > 32 || !los) {
            dvx = (dx / dist) * spd * 0.85;
            dvz = (dz / dist) * spd * 0.85;
          } else {
            dvx = (-dz / dist) * e.strafeDir * spd * 0.55;
            dvz = (dx / dist) * e.strafeDir * spd * 0.55;
          }
          if (los && dist < 44 && e.cooldownTimer <= 0 && activeTokens < params.attackTokenCap) {
            e.aiState = 'windup';
            e.yaw = desiredYaw;
            e.windupDuration = 0.8;
            e.stateTimer = 0.8;
            e.cooldownTimer = 2.8;
            activeTokens += 1;
          }
        } else {
          // Boss: Kommandant Varg
          if (dist > 14 || !los) {
            dvx = (dx / dist) * spd;
            dvz = (dz / dist) * spd;
          } else {
            dvx = (-dz / dist) * e.strafeDir * spd * 0.7;
            dvz = (dx / dist) * e.strafeDir * spd * 0.7;
          }
          if (dist < 44 && e.cooldownTimer <= 0) {
            e.aiState = 'windup';
            e.windupDuration = 0.65;
            e.stateTimer = 0.65;
            e.cooldownTimer = 2.1;
          }
        }

        e.vx += (dvx - e.vx) * Math.min(1, dt * 8);
        e.vz += (dvz - e.vz) * Math.min(1, dt * 8);
      }

      const res = resolveCircleObstacles3D(
        e.x + e.vx * dt,
        e.z + e.vz * dt,
        e.radius,
        this.layout.obstacles
      );
      if (res.collided) {
        e.strafeDir = e.strafeDir === 1 ? -1 : 1;
      }
      e.x = res.x;
      e.z = res.z;
      e.y = groundHeightAt(e.x, e.z);
    }
  }

  private executeEnemyAttack(e: ServerEnemy, target: ServerPlayer, dmgMul: number): void {
    const ox = e.x;
    const oy = e.y + 1.35;
    const oz = e.z;
    const tx = target.x;
    const ty = target.y + 1.2;
    const tz = target.z;
    const dx = tx - ox;
    const dy = ty - oy;
    const dz = tz - oz;
    const dist = Math.hypot(dx, dy, dz) || 1;

    const los = hasLineOfSight3D(ox, oy, oz, tx, ty, tz, this.layout.obstacles);

    const accuracyChance =
      e.archetype === 'marksman' ? 0.78 : e.archetype === 'breacher' ? 0.74 : e.archetype === 'boss' ? 0.8 : 0.58;
    const dmgBase =
      e.archetype === 'marksman' ? 22 : e.archetype === 'breacher' ? 18 : e.archetype === 'boss' ? 20 : 10;

    const spread = (Math.random() - 0.5) * 0.25;
    this.pendingEvents.push({
      type: 'shot',
      fromX: ox,
      fromY: oy,
      fromZ: oz,
      toX: tx + spread * 4,
      toY: ty,
      toZ: tz - spread * 4,
      color: e.archetype === 'marksman' ? '#EF4444' : e.archetype === 'boss' ? '#F59E0B' : '#FB923C',
      weaponId: e.archetype === 'breacher' ? 'shotgun' : e.archetype === 'marksman' ? 'marksman' : 'rifle',
    });

    if (los && dist < 44 && Math.random() < accuracyChance) {
      this.applyDamageToSquadMember(target, Math.round(dmgBase * dmgMul), false, {
        name: this.formatEnemyLabel(e.archetype),
        kind: 'enemy',
        cause: e.archetype === 'breacher' ? 'shotgun' : e.archetype === 'marksman' ? 'marksman' : 'enemy',
      });
    }

    if (e.archetype === 'boss') {
      this.mortars.push({
        id: this.nextId++,
        x: Math.max(-55, Math.min(55, target.x)),
        z: Math.max(-45, Math.min(45, target.z)),
        radius: 4.5,
        timer: 1.0,
        duration: 1.0,
      });
    }
  }

  private updateMortars(dt: number): void {
    for (let i = this.mortars.length - 1; i >= 0; i--) {
      const m = this.mortars[i];
      m.timer -= dt;
      if (m.timer <= 0) {
        this.mortars.splice(i, 1);
        this.pendingEvents.push({
          type: 'explosion',
          toX: m.x,
          toY: groundHeightAt(m.x, m.z),
          toZ: m.z,
          color: '#F59E0B',
        });
        for (const p of this.players.values()) {
          if (!p.alive || p.downed) continue;
          const d = Math.hypot(p.x - m.x, p.z - m.z);
          if (d <= m.radius) {
            this.applyDamageToSquadMember(p, 26, false, {
              name: 'Varg Mortar',
              kind: 'hazard',
              cause: 'mortar',
            });
          }
        }
      }
    }
  }

  private updatePickups(): void {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      for (const p of this.players.values()) {
        if (!p.alive || p.downed) continue;
        if (Math.hypot(p.x - pk.x, p.z - pk.z) <= 2.1) {
          if (pk.kind === 'ration') p.hp = Math.min(p.maxHp, p.hp + 30);
          else if (pk.kind === 'plate') p.armor = Math.min(p.maxArmor, p.armor + 35);
          p.score += 40;
          this.pendingEvents.push({
            type: 'pickup',
            actorId: p.id,
            toX: pk.x,
            toY: pk.y + 0.5,
            toZ: pk.z,
            text: pk.kind === 'ration' ? '+30 HP' : pk.kind === 'plate' ? '+35 ARMOR' : '+AMMO',
          });
          this.pickups.splice(i, 1);
          break;
        }
      }
    }
  }

  private updateExtraction(dt: number): void {
    if (!this.extraction.active) return;
    const onPad = Array.from(this.players.values()).some(
      (p) => !p.isBot && p.alive && !p.downed && Math.hypot(p.x - this.extraction.x, p.z - this.extraction.z) <= this.extraction.radius
    );
    if (onPad) {
      this.extraction.progress = Math.min(1, this.extraction.progress + dt / 3.2);
      if (this.extraction.progress >= 1) {
        const extractionBonus = getExtractionCoinBonus(this.difficulty);
        for (const p of this.players.values()) {
          if (!p.isBot && p.alive) {
            p.score += 750;
            p.coinsEarned += extractionBonus;
          }
        }
        this.phase = 'gameover';
        this.outcome = { victory: true, reason: 'Squad Extracted from Öjebyn Warzone' };
      }
    } else {
      this.extraction.progress = Math.max(0, this.extraction.progress - dt * 0.2);
    }
  }

  public applyHazardDamage(playerId: string, amount: number): void {
    const p = this.players.get(playerId);
    if (p) {
      this.applyDamageToSquadMember(p, amount, true, {
        name: 'Sector Hazard',
        kind: 'hazard',
        cause: 'bleedout',
      });
    }
  }

  private applyDamageToSquadMember(
    p: ServerPlayer,
    amount: number,
    bypassArmor: boolean,
    source?: { name: string; kind: 'enemy' | 'hazard'; cause: KillfeedCause }
  ): void {
    if (!p.alive || p.downed || p.godMode) return;
    if (bypassArmor) {
      p.hp = Math.max(0, p.hp - amount);
    } else {
      const res = applyDamageToActor(p.hp, p.armor, amount);
      p.hp = res.hp;
      p.armor = res.armor;
    }

    if (p.hp <= 0) {
      const hasStandingTeammate = Array.from(this.players.values()).some(
        (other) => other.id !== p.id && other.alive && !other.downed
      );
      if (hasStandingTeammate) {
        p.downed = true;
        p.downedTimer = 20;
        p.reviveProgress = 0;
        this.pendingEvents.push({
          type: 'callout',
          text: `${p.name} DOWNED · PRESS [F] NEARBY TO REVIVE`,
        });
      } else {
        p.alive = false;
      }

      this.emitKillfeed({
        killerName: source?.name || 'Hostile',
        killerKind: source?.kind || 'enemy',
        victimName: p.name,
        victimKind: p.isBot ? 'bot' : 'player',
        victimId: p.id,
        cause: source?.cause || 'enemy',
        isDowned: hasStandingTeammate,
      });
    }
  }

  private checkSquadDefeat(): void {
    if (this.phase !== 'playing') return;
    const standingHuman = Array.from(this.players.values()).some((p) => !p.isBot && p.alive && !p.downed);
    const downedHuman = Array.from(this.players.values()).some((p) => !p.isBot && p.alive && p.downed);
    const standingBot = Array.from(this.players.values()).some((p) => p.isBot && p.alive && !p.downed);

    if (!standingHuman && !(downedHuman && standingBot)) {
      this.phase = 'gameover';
      this.outcome = { victory: false, reason: 'Squad Eliminated in Öjebyn Sector' };
    }
  }

  private spawnEnemyNearPerimeter(): void {
    const humans = Array.from(this.players.values()).filter((p) => !p.isBot && p.alive);
    const anchor = humans[0] || { x: 0, z: 0 };

    for (let attempt = 0; attempt < 16; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 24 + Math.random() * 18;
      const sx = anchor.x + Math.cos(angle) * dist;
      const sz = anchor.z + Math.sin(angle) * dist;
      if (!isSpawnClear3D(sx, sz, 0.7, this.layout.obstacles)) continue;
      if (Math.hypot(sx - this.storm.centerX, sz - this.storm.centerZ) > this.storm.currentRadius - 2) continue;

      const roll = Math.random();
      const arch: EnemyArchetype =
        this.elapsedSec < 12 ? 'scout' : roll < 0.45 ? 'scout' : roll < 0.75 ? 'breacher' : 'marksman';
      this.spawnEnemy(arch, sx, sz);
      return;
    }
  }

  private spawnEnemy(archetype: EnemyArchetype, x: number, z: number): void {
    const hpMap: Record<EnemyArchetype, number> = {
      scout: 70,
      breacher: 105,
      marksman: 62,
      boss: 520,
    };
    const scoreMap: Record<EnemyArchetype, number> = {
      scout: 100,
      breacher: 150,
      marksman: 175,
      boss: 1000,
    };
    const hcScale = this.difficulty === 'hardcore' ? 1.22 : 1;
    const maxHp = Math.round(hpMap[archetype] * hcScale);
    const y = groundHeightAt(x, z);

    this.enemies.push({
      id: this.nextId++,
      archetype,
      x,
      y,
      z,
      yaw: 0,
      vx: 0,
      vz: 0,
      radius: archetype === 'boss' ? 0.85 : archetype === 'breacher' ? 0.62 : 0.52,
      height: archetype === 'boss' ? 2.4 : 1.85,
      hp: maxHp,
      maxHp,
      aiState: 'approach',
      windupRatio: 0,
      targetPlayerId: null,
      stateTimer: 0,
      cooldownTimer: 0.9 + Math.random() * 0.9,
      windupDuration: 0.45,
      strafeDir: Math.random() < 0.5 ? 1 : -1,
      scoreValue: scoreMap[archetype],
      koTimer: 0,
    });
  }

  private spawnBoss(): void {
    this.spawnEnemy('boss', 0, -14);
    this.pendingEvents.push({
      type: 'callout',
      text: 'KOMMANDANT VARG DEPLOYED AT ÖJEBYYN KYRKA',
    });
  }

  public getSnapshot(): RoomSnapshot {
    const activeSquadCount = Array.from(this.players.values()).filter((p) => p.alive).length;
    const params = getDifficultyParams(this.elapsedSec, this.storm.phase, this.difficulty, activeSquadCount);

    return {
      roomCode: this.roomCode,
      phase: this.phase,
      difficulty: this.difficulty,
      includeWingman: this.includeWingman,
      hostId: this.hostId,
      adminIds: Array.from(this.adminIds),
      adminConfig: { ...this.adminConfig },
      elapsedSec: Math.round(this.elapsedSec),
      targetKills: params.targetKills,
      totalKills: this.totalKills,
      bossSpawned: this.bossSpawned,
      bossDefeated: this.bossDefeated,
      players: Array.from(this.players.values()).map((p) => ({
        id: p.id,
        name: p.name,
        isBot: p.isBot,
        x: p.x,
        y: p.y,
        z: p.z,
        yaw: p.yaw,
        pitch: p.pitch,
        hp: Math.round(p.hp),
        maxHp: p.maxHp,
        armor: Math.round(p.armor),
        maxArmor: p.maxArmor,
        weaponId: p.weaponId,
        downed: p.downed,
        downedTimer: Math.max(0, Math.ceil(p.downedTimer)),
        reviveProgress: p.reviveProgress,
        kills: p.kills,
        score: p.score,
        alive: p.alive,
        godMode: p.godMode,
        isAdmin: this.adminIds.has(p.id),
        coinsEarned: p.coinsEarned,
      })),
      enemies: this.enemies.map((e) => ({
        id: e.id,
        archetype: e.archetype,
        x: e.x,
        y: e.y,
        z: e.z,
        yaw: e.yaw,
        hp: e.hp,
        maxHp: e.maxHp,
        aiState: e.aiState,
        windupRatio: e.windupRatio,
        targetPlayerId: e.targetPlayerId,
      })),
      crates: this.crates,
      pickups: this.pickups,
      mortars: this.mortars,
      storm: this.storm,
      extraction: this.extraction,
      outcome: this.outcome,
    };
  }
}
