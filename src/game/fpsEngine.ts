import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SoundEngine } from './audio';
import { CoopClient } from './coopClient';
import {
  OperatorRig,
  ProceduralTextureSet,
  ViewmodelRig,
  buildAuroraSkyDome,
  buildChurch3D,
  buildCottage3D,
  buildCrate3D,
  buildFirstPersonViewmodel3D,
  buildObstacleProp3D,
  buildOperatorRig3D,
  buildSnowbanksInstanced,
  buildSpruceInstancedGroups,
  buildStreetLamps3D,
  createProceduralTextures,
} from './models3d';
import {
  WEAPON_SPECS,
  consumeAmmoOnFire,
  createInitialWeapons,
  startWeaponReload,
  tickWeaponReload,
} from './rules';
import {
  DifficultyMode,
  GamePhaseState,
  HudSnapshot,
  RoomEventMessage,
  RoomSnapshot,
  RunSummary,
  SquadPlayerNetState,
  WeaponId,
  WeaponRuntime,
} from './types';
import {
  ARENA_HALF_D,
  ARENA_HALF_W,
  PLAYER_SPAWN_POSITIONS,
  WORLD_OUTER_HALF,
  World3DLayout,
  createOjebyn3DLayout,
  getLandmarkAt3D,
  groundHeightAt,
  isPointOnIce3D,
  resolveCircleObstacles3D,
} from './world3dData';
import {
  PlayerWalletState,
  createDefaultWallet,
  loadWalletState,
  saveWalletState,
  syncWalletFromMatchProgress,
} from './wallet';

const BEST_SCORE_KEY = 'ojebn_warzone_best_score_v2';
const EYE_HEIGHT = 1.66;
const PLAYER_RADIUS = 0.46;

interface TracerFX {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface SparkFX {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface MortarFX {
  group: THREE.Group;
  fill: THREE.Mesh;
}

export interface FpsEngineCallbacks {
  onPhaseChange: (phase: GamePhaseState) => void;
  onHudUpdate: (hud: HudSnapshot) => void;
  onGameOver: (summary: RunSummary) => void;
  onMuteChange: (muted: boolean) => void;
  onCallout?: (text: string | null) => void;
  onHitmarker?: (killed: boolean) => void;
}

function detectSoftwareWebGL(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const rendererName = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
      if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererName)) {
        return true;
      }
    }
    const baseRenderer = String(gl.getParameter(gl.RENDERER) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(baseRenderer);
  } catch {
    return false;
  }
}

export class OjebnFpsEngine {
  private readonly container: HTMLElement;
  private readonly coop: CoopClient;
  private readonly callbacks: FpsEngineCallbacks;
  private readonly audio = new SoundEngine();
  private readonly layout: World3DLayout = createOjebyn3DLayout();

  private renderer!: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private tex!: ProceduralTextureSet;
  private viewmodel!: ViewmodelRig;
  private auroraUniforms!: { uTime: { value: number } };
  private isSoftwareGl = false;

  private minimapCanvas: HTMLCanvasElement | null = null;
  private minimapCtx: CanvasRenderingContext2D | null = null;

  private phase: GamePhaseState = 'title';
  private localPaused = false;
  private adminPanelOpen = false;
  private difficulty: DifficultyMode = 'standard';
  private bestScore = 0;
  private wallet: PlayerWalletState = createDefaultWallet();
  private syncedMatchCoins = 0;
  private syncedMatchKills = 0;
  private myPlayerId = '';
  private roomSnapshot: RoomSnapshot | null = null;

  // First-person player kinematic state
  private px = 0;
  private py = 0;
  private pz = 5.5;
  private vx = 0;
  private vy = 0;
  private vz = 0;
  private yaw = 0;
  private pitch = 0;
  private grounded = true;

  // Dash, ADS & weapons
  private dashTimer = 0;
  private dashCooldown = 0;
  private dashDirX = 0;
  private dashDirZ = -1;
  private weapons: Record<WeaponId, WeaponRuntime> = createInitialWeapons();
  private activeWeapon: WeaponId = 'rifle';
  private fireCooldown = 0;
  private muzzleFlashTimer = 0;
  private pumpAnimTimer = 0;
  private recoilKick = 0;
  private walkBobPhase = 0;
  private shakeTrauma = 0;
  private adsBlend = 0;
  private aimingDownSights = false;
  private hpTrail = 100;
  private lastKnownHp = 100;
  private damageTakenTotal = 0;

  // Input state
  private heldKeys = new Set<string>();
  private mouseDown = false;
  private dragLooking = false;
  private pointerLocked = false;
  private lastMouseX = 0;
  private lastMouseY = 0;

  // Dynamic 3D scene pools
  private squadRigs = new Map<string, OperatorRig>();
  private enemyRigs = new Map<number, OperatorRig>();
  private crateMeshes = new Map<number, THREE.Group>();
  private pickupMeshes = new Map<number, THREE.Mesh>();
  private mortarMeshes = new Map<number, MortarFX>();
  private tracers: TracerFX[] = [];
  private sparks: SparkFX[] = [];
  private stormWall!: THREE.Mesh;
  private evacGroup!: THREE.Group;
  private evacBeam!: THREE.Mesh;
  private snowPoints!: THREE.Points;
  private snowPositions!: Float32Array;

  // Loop & timers
  private destroyed = false;
  private rafId: number | null = null;
  private timeoutId: number | null = null;
  private lastFrameMs = 0;
  private elapsedClock = 0;
  private poseSyncAccum = 0;
  private hudPushAccum = 0;
  private titleOrbitAngle = 0.25;
  private calloutTimer = 0;
  private currentCallout: string | null = null;
  private gameOverTriggered = false;

  private onResizeBound = () => this.handleResize();
  private onKeyDownBound = (e: KeyboardEvent) => this.handleKeyDown(e);
  private onKeyUpBound = (e: KeyboardEvent) => this.handleKeyUp(e);
  private onMouseDownBound = (e: MouseEvent) => this.handleMouseDown(e);
  private onMouseUpBound = (e: MouseEvent) => this.handleMouseUp(e);
  private onMouseMoveBound = (e: MouseEvent) => this.handleMouseMove(e);
  private onPointerLockChangeBound = () => this.handlePointerLockChange();
  private onWindowBlurBound = () => this.clearInputState();
  private onVisibilityBound = () => {
    if (document.hidden) this.clearInputState();
  };
  private onContextMenuBound = (e: MouseEvent) => e.preventDefault();

  constructor(container: HTMLElement, coop: CoopClient, callbacks: FpsEngineCallbacks) {
    this.container = container;
    this.coop = coop;
    this.callbacks = callbacks;

    try {
      const saved = localStorage.getItem(BEST_SCORE_KEY);
      if (saved) this.bestScore = Number(saved) || 0;
    } catch {
      this.bestScore = 0;
    }
    this.wallet = loadWalletState();

    this.initThree();
    this.buildWorld();
    this.bindEvents();
    this.lastFrameMs = performance.now();
    this.scheduleNextTick();
  }

  private initThree(): void {
    const probeCanvas = document.createElement('canvas');
    const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    this.isSoftwareGl = probeGl ? detectSoftwareWebGL(probeGl) : true;

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    if (!this.isSoftwareGl) {
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    this.renderer.domElement.dataset.testid = 'warzone-canvas';
    this.renderer.domElement.tabIndex = 0;
    this.renderer.domElement.className = 'block w-full h-full outline-none';
    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9fb8cc);
    this.scene.fog = new THREE.FogExp2(0x9fb8cc, 0.0088);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(74, w / Math.max(1, h), 0.1, 260);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    // Sub-arctic Aurora Sky Dome
    const aurora = buildAuroraSkyDome();
    this.auroraUniforms = aurora.uniforms;
    this.scene.add(aurora.mesh);

    // Warm/cool Nordic twilight lighting contrast
    const hemi = new THREE.HemisphereLight(0xb8d7f5, 0x3b4d63, 0.78);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe6bd, 1.85);
    sun.position.set(48, 56, 36);
    if (!this.isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.left = -75;
      sun.shadow.camera.right = 75;
      sun.shadow.camera.top = 75;
      sun.shadow.camera.bottom = -75;
      sun.shadow.camera.near = 10;
      sun.shadow.camera.far = 165;
      sun.shadow.bias = -0.0005;
    }
    this.scene.add(sun);

    // Cool northern rim light accentuating snow silhouettes & rooftops
    const rim = new THREE.DirectionalLight(0x7dd3fc, 0.45);
    rim.position.set(-40, 28, -50);
    this.scene.add(rim);

    const maxAniso = this.isSoftwareGl ? 1 : Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.tex = createProceduralTextures(maxAniso);

    // First-person weapon viewmodel
    this.viewmodel = buildFirstPersonViewmodel3D(this.tex.gunBump);
    this.viewmodel.root.visible = false;
    this.camera.add(this.viewmodel.root);

    // GPU-only subtle UnrealBloom post-processing for lanterns, Aurora, & tracers
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), 0.28, 0.45, 0.88));
      this.composer.addPass(new OutputPass());
    }
  }

  private buildWorld(): void {
    // 1. Height-sampled snow terrain (270m x 270m)
    const size = WORLD_OUTER_HALF * 2;
    const terrainGeo = new THREE.PlaneGeometry(size, size, 76, 76);
    terrainGeo.rotateX(-Math.PI * 0.5);
    const pos = terrainGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, groundHeightAt(x, z));
    }
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.tex.snowAlbedo,
      bumpMap: this.tex.snowBump,
      bumpScale: 0.085,
      roughness: 0.88,
      metalness: 0.0,
    });
    const terrain = new THREE.Mesh(terrainGeo, terrainMat);
    terrain.receiveShadow = true;
    this.scene.add(terrain);

    // 2. Piteälven Frozen River Ice Plane
    const iceMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.tex.iceAlbedo,
      bumpMap: this.tex.iceBump,
      bumpScale: 0.05,
      roughness: 0.14,
      metalness: 0.1,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18,
    });
    const iceMesh = new THREE.Mesh(new THREE.PlaneGeometry(230, 15.2), iceMat);
    iceMesh.rotation.x = -Math.PI * 0.5;
    iceMesh.position.set(0, -0.22, 31);
    iceMesh.receiveShadow = true;
    this.scene.add(iceMesh);

    // 3. Cobbled roads, plazas, and Gamla Bron bridge with stone piers
    const roadMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.tex.roadAlbedo,
      bumpMap: this.tex.roadBump,
      bumpScale: 0.07,
      roughness: 0.82,
      metalness: 0.06,
    });
    const plazaMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.tex.stoneAlbedo,
      bumpMap: this.tex.stoneBump,
      bumpScale: 0.06,
      roughness: 0.8,
      metalness: 0.06,
    });

    for (const r of this.layout.regions) {
      if (r.kind === 'ice') continue;
      if (r.kind === 'bridge') {
        const bridge = new THREE.Mesh(new THREE.BoxGeometry(r.w, 0.38, r.d), new THREE.MeshStandardMaterial({
          color: 0x5c402c,
          bumpMap: this.tex.timberBump,
          bumpScale: 0.05,
          roughness: 0.78,
        }));
        bridge.position.set(r.x, 0.24, r.z);
        bridge.castShadow = true;
        bridge.receiveShadow = true;
        this.scene.add(bridge);

        // Stone bridge piers anchored in Piteälven ice
        const pierGeo = new THREE.BoxGeometry(r.w + 0.5, 1.35, 1.4);
        for (const pz of [25.5, 31, 36.5]) {
          const pier = new THREE.Mesh(pierGeo, plazaMat);
          pier.position.set(r.x, -0.35, pz);
          this.scene.add(pier);
        }
      } else if (r.kind === 'road') {
        const road = new THREE.Mesh(new THREE.BoxGeometry(r.w, 0.04, r.d), roadMat);
        road.position.set(r.x, 0.025, r.z);
        road.receiveShadow = true;
        this.scene.add(road);
      } else if (r.kind === 'plaza') {
        const plaza = new THREE.Mesh(new THREE.BoxGeometry(r.w, 0.06, r.d), plazaMat);
        plaza.position.set(r.x, 0.035, r.z);
        plaza.receiveShadow = true;
        this.scene.add(plaza);
      }
    }

    // 4. Composite 3D Landmarks: Öjebyn Kyrka + Tower, Cottages, Props, Spruces, Street Lamps, Snowbanks
    const nave = this.layout.obstacles.find((o) => o.kind === 'church');
    const tower = this.layout.obstacles.find((o) => o.kind === 'tower');
    if (nave && tower) {
      this.scene.add(buildChurch3D(nave, tower, this.tex, !this.isSoftwareGl));
    }

    const spruces = [];
    for (const o of this.layout.obstacles) {
      if (o.kind === 'church' || o.kind === 'tower') continue;
      if (o.kind === 'spruce') {
        spruces.push(o);
      } else if (o.kind === 'cottage') {
        this.scene.add(buildCottage3D(o, this.tex));
      } else {
        this.scene.add(buildObstacleProp3D(o, this.tex));
      }
    }
    this.scene.add(buildSpruceInstancedGroups(spruces));
    this.scene.add(buildStreetLamps3D(!this.isSoftwareGl));
    this.scene.add(buildSnowbanksInstanced(this.tex));

    // 5. Arctic Storm Boundary Wall
    const stormGeo = new THREE.CylinderGeometry(1, 1, 30, 56, 1, true);
    const stormMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.stormWall = new THREE.Mesh(stormGeo, stormMat);
    this.stormWall.position.set(0, 12, 0);
    this.stormWall.scale.set(72, 1, 72);
    this.scene.add(this.stormWall);

    // 6. Extraction Beacon Pad
    this.evacGroup = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(4.8, 5.8, 40),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.82 })
    );
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.y = 0.09;
    this.evacBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 2.1, 32, 18, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false })
    );
    this.evacBeam.position.y = 16;
    this.evacGroup.add(ring, this.evacBeam);
    this.evacGroup.visible = false;
    this.scene.add(this.evacGroup);

    // 7. Ambient Snowfall Particle Cloud
    const count = this.isSoftwareGl ? 240 : 620;
    this.snowPositions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 84;
      this.snowPositions[i * 3 + 1] = Math.random() * 24;
      this.snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 84;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    const snowMat = new THREE.PointsMaterial({
      color: 0xf8fafc,
      map: this.tex.snowFlakeTex,
      size: 0.2,
      transparent: true,
      opacity: 0.82,
      alphaTest: 0.04,
      depthWrite: false,
    });
    this.snowPoints = new THREE.Points(snowGeo, snowMat);
    this.scene.add(this.snowPoints);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('mouseup', this.onMouseUpBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);
    window.addEventListener('blur', this.onWindowBlurBound);
    document.addEventListener('pointerlockchange', this.onPointerLockChangeBound);
    document.addEventListener('visibilitychange', this.onVisibilityBound);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('mousedown', this.onMouseDownBound);
    canvas.addEventListener('contextmenu', this.onContextMenuBound);
  }

  public setMinimapCanvas(canvas: HTMLCanvasElement | null): void {
    this.minimapCanvas = canvas;
    this.minimapCtx = canvas ? canvas.getContext('2d') : null;
  }

  public setMyPlayerId(id: string): void {
    this.myPlayerId = id;
  }

  public setDifficulty(mode: DifficultyMode): void {
    this.difficulty = mode;
  }

  public setAdminPanelOpen(open: boolean): void {
    this.adminPanelOpen = open;
    if (open) {
      this.clearInputState();
      this.aimingDownSights = false;
      this.exitPointerLockSafe();
    }
  }

  public isMuted(): boolean {
    return this.audio.isMuted();
  }

  public toggleMute(): boolean {
    const next = this.audio.toggleMute();
    this.callbacks.onMuteChange(next);
    return next;
  }

  public getPhase(): GamePhaseState {
    return this.phase;
  }

  public pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.localPaused = true;
    this.muzzleFlashTimer = 0;
    this.viewmodel.muzzleFlash.visible = false;
    this.viewmodel.muzzleLight.intensity = 0;
    this.aimingDownSights = false;
    this.clearInputState();
    this.exitPointerLockSafe();
    this.setPhase('paused');
  }

  public resumeGame(): void {
    if (this.phase !== 'paused') return;
    this.localPaused = false;
    this.setPhase('playing');
    if (!this.adminPanelOpen) {
      this.requestPointerLockSafe();
    }
  }

  public returnToTitle(): void {
    this.localPaused = false;
    this.aimingDownSights = false;
    this.clearInputState();
    this.exitPointerLockSafe();
    this.viewmodel.root.visible = false;
    this.setPhase('title');
  }

  private setPhase(next: GamePhaseState): void {
    if (this.phase === next) return;
    this.phase = next;
    document.body.dataset.state = next;
    this.viewmodel.root.visible = next === 'playing' || next === 'paused';
    this.callbacks.onPhaseChange(next);
    this.pushHudSnapshot();
  }

  private requestPointerLockSafe(): void {
    try {
      const el = this.renderer?.domElement;
      if (el && document.pointerLockElement !== el && typeof el.requestPointerLock === 'function') {
        const res = el.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      }
    } catch {
      // ignore
    }
  }

  private exitPointerLockSafe(): void {
    try {
      if (document.pointerLockElement && typeof document.exitPointerLock === 'function') {
        document.exitPointerLock();
      }
    } catch {
      // ignore
    }
  }

  private handlePointerLockChange(): void {
    this.pointerLocked = document.pointerLockElement === this.renderer?.domElement;
    this.pushHudSnapshot();
  }

  public applyRoomSnapshot(snapshot: RoomSnapshot): void {
    const prevPhase = this.roomSnapshot?.phase;
    this.roomSnapshot = snapshot;

    if (snapshot.phase === 'playing' && (prevPhase !== 'playing' || (snapshot.elapsedSec === 0 && this.gameOverTriggered))) {
      this.resetLocalCombatState(snapshot);
    }

    const me = snapshot.players.find((p) => p.id === this.myPlayerId);
    if (me && (snapshot.phase === 'playing' || snapshot.phase === 'gameover')) {
      const extractedNow = Boolean(snapshot.phase === 'gameover' && snapshot.outcome?.victory && !this.gameOverTriggered);
      const syncRes = syncWalletFromMatchProgress(
        this.wallet,
        this.syncedMatchCoins,
        me.coinsEarned ?? 0,
        this.syncedMatchKills,
        me.kills,
        extractedNow
      );
      this.syncedMatchCoins = syncRes.syncedMatchCoins;
      this.syncedMatchKills = syncRes.syncedMatchKills;
      if (syncRes.changed) {
        this.wallet = syncRes.wallet;
        saveWalletState(this.wallet);
      }
    }

    if (snapshot.phase === 'playing' && !this.localPaused && this.phase !== 'playing') {
      this.setPhase('playing');
    } else if (snapshot.phase === 'gameover' && this.phase !== 'gameover' && snapshot.outcome) {
      this.handleServerGameOver(snapshot);
    }

    this.syncWorldEntities(snapshot);
    this.pushHudSnapshot();
  }

  private resetLocalCombatState(snapshot: RoomSnapshot): void {
    this.localPaused = false;
    this.gameOverTriggered = false;
    this.syncedMatchCoins = 0;
    this.syncedMatchKills = 0;
    this.weapons = createInitialWeapons();
    this.activeWeapon = 'rifle';
    this.selectViewmodel('rifle');
    this.fireCooldown = 0;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.recoilKick = 0;
    this.shakeTrauma = 0;
    this.aimingDownSights = false;
    this.adsBlend = 0;
    this.damageTakenTotal = 0;

    const me = snapshot.players.find((p) => p.id === this.myPlayerId);
    const fallback = PLAYER_SPAWN_POSITIONS[0];
    this.px = me ? me.x : fallback[0];
    this.py = me ? me.y : fallback[1];
    this.pz = me ? me.z : fallback[2];
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.grounded = true;
    this.hpTrail = me ? me.hp : 100;
    this.lastKnownHp = me ? me.hp : 100;

    this.setPhase('playing');
  }

  private handleServerGameOver(snapshot: RoomSnapshot): void {
    this.gameOverTriggered = true;
    this.aimingDownSights = false;
    this.clearInputState();
    this.exitPointerLockSafe();
    this.viewmodel.root.visible = false;

    const me = snapshot.players.find((p) => p.id === this.myPlayerId);
    const score = me ? me.score : 0;
    if (score > this.bestScore) {
      this.bestScore = score;
      try {
        localStorage.setItem(BEST_SCORE_KEY, String(this.bestScore));
      } catch {
        // ignore
      }
    }

    const victory = Boolean(snapshot.outcome?.victory);
    this.audio.playOutcome(victory);

    this.setPhase('gameover');
    this.callbacks.onGameOver({
      victory,
      reason: snapshot.outcome?.reason || 'Operation Ended',
      score,
      bestScore: this.bestScore,
      kills: me ? me.kills : 0,
      squadKills: snapshot.totalKills,
      targetKills: snapshot.targetKills,
      elapsedSec: snapshot.elapsedSec,
      zonePhase: snapshot.storm.phase,
      damageTaken: Math.round(this.damageTakenTotal),
      bossDefeated: snapshot.bossDefeated,
      coinsEarned: me?.coinsEarned ?? 0,
      ojeCoins: this.wallet.ojeCoins,
    });
  }

  public applyRoomEvents(events: RoomEventMessage[]): void {
    for (const ev of events) {
      if (ev.type === 'shot' && ev.fromX !== undefined && ev.toX !== undefined) {
        const isSelf = ev.actorId === this.myPlayerId;
        if (!isSelf) {
          this.spawnTracer(
            ev.fromX,
            ev.fromY ?? 1.4,
            ev.fromZ ?? 0,
            ev.toX,
            ev.toY ?? 1.4,
            ev.toZ ?? 0,
            ev.color || '#FDE68A'
          );
          if (ev.weaponId) {
            this.audio.playShot(ev.weaponId, false);
          }
        }
        this.spawnSparks(ev.toX, ev.toY ?? 1.0, ev.toZ ?? 0, ev.color || '#FDE68A', 4);
      } else if (ev.type === 'hit') {
        if (ev.actorId === this.myPlayerId) {
          this.audio.playHit(Boolean(ev.killed));
          this.callbacks.onHitmarker?.(Boolean(ev.killed));
        }
        if (ev.toX !== undefined) {
          this.spawnSparks(ev.toX, ev.toY ?? 1.2, ev.toZ ?? 0, ev.killed ? '#F59E0B' : '#EF4444', ev.killed ? 10 : 5);
        }
      } else if (ev.type === 'explosion' && ev.toX !== undefined) {
        this.audio.playExplosion();
        this.spawnSparks(ev.toX, (ev.toY ?? 0) + 0.4, ev.toZ ?? 0, '#F59E0B', 20);
        const dist = Math.hypot(this.px - ev.toX, this.pz - (ev.toZ ?? 0));
        if (dist < 18) {
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.55 * (1 - dist / 18));
        }
      } else if (ev.type === 'pickup') {
        this.audio.playPickup();
        if (ev.actorId === this.myPlayerId || ev.text?.includes('CRATE') || ev.text?.includes('CORE')) {
          this.weapons.shotgun.reserveAmmo += 12;
          this.weapons.marksman.reserveAmmo += 10;
        }
        if (ev.text) this.showCallout(ev.text, 2.8);
      } else if (ev.type === 'teleport') {
        if (ev.actorId === this.myPlayerId && ev.toX !== undefined && ev.toZ !== undefined) {
          this.px = ev.toX;
          this.py = ev.toY ?? 0;
          this.pz = ev.toZ;
        }
        if (ev.text) this.showCallout(ev.text, 2.6);
      } else if (ev.type === 'revive' || ev.type === 'callout') {
        if (ev.type === 'revive') this.audio.playPickup();
        if (ev.text) this.showCallout(ev.text, 3.2);
      }
    }
  }

  private showCallout(text: string, duration = 2.6): void {
    this.currentCallout = text;
    this.calloutTimer = duration;
    this.callbacks.onCallout?.(text);
  }

  private syncWorldEntities(snapshot: RoomSnapshot): void {
    const me = snapshot.players.find((p) => p.id === this.myPlayerId);
    if (me) {
      if (me.hp < this.lastKnownHp - 1) {
        const diff = this.lastKnownHp - me.hp;
        this.damageTakenTotal += diff;
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.25);
        this.audio.playPlayerHurt(me.armor <= 0);
      }
      this.lastKnownHp = me.hp;
    }

    const activeSquadIds = new Set<string>();
    for (const p of snapshot.players) {
      if (p.id === this.myPlayerId) continue;
      activeSquadIds.add(p.id);
      let rig = this.squadRigs.get(p.id);
      if (!rig) {
        rig = buildOperatorRig3D(p.isBot ? 'bot' : 'teammate', this.tex.contactShadowTex);
        rig.group.position.set(p.x, p.y, p.z);
        this.scene.add(rig.group);
        this.squadRigs.set(p.id, rig);
      }
      rig.group.visible = p.alive;
      rig.group.userData = { targetX: p.x, targetY: p.y, targetZ: p.z, targetYaw: p.yaw, downed: p.downed, hp: p.hp, maxHp: p.maxHp };
    }
    for (const [id, rig] of this.squadRigs.entries()) {
      if (!activeSquadIds.has(id)) {
        this.scene.remove(rig.group);
        this.squadRigs.delete(id);
      }
    }

    const activeEnemyIds = new Set<number>();
    for (const e of snapshot.enemies) {
      activeEnemyIds.add(e.id);
      let rig = this.enemyRigs.get(e.id);
      if (!rig) {
        rig = buildOperatorRig3D(e.archetype, this.tex.contactShadowTex);
        rig.group.position.set(e.x, e.y, e.z);
        this.scene.add(rig.group);
        this.enemyRigs.set(e.id, rig);
      }
      rig.group.userData = {
        targetX: e.x,
        targetY: e.y,
        targetZ: e.z,
        targetYaw: e.yaw,
        hp: e.hp,
        maxHp: e.maxHp,
        aiState: e.aiState,
        windupRatio: e.windupRatio,
      };
    }
    for (const [id, rig] of this.enemyRigs.entries()) {
      if (!activeEnemyIds.has(id)) {
        this.scene.remove(rig.group);
        this.enemyRigs.delete(id);
      }
    }

    const activeCrateIds = new Set<number>();
    for (const c of snapshot.crates) {
      activeCrateIds.add(c.id);
      let mesh = this.crateMeshes.get(c.id);
      if (!mesh) {
        mesh = buildCrate3D(this.tex);
        mesh.position.set(c.x, c.y, c.z);
        this.scene.add(mesh);
        this.crateMeshes.set(c.id, mesh);
      }
      mesh.visible = !c.opened;
    }
    for (const [id, mesh] of this.crateMeshes.entries()) {
      if (!activeCrateIds.has(id)) {
        this.scene.remove(mesh);
        this.crateMeshes.delete(id);
      }
    }

    const activePickupIds = new Set<number>();
    for (const pk of snapshot.pickups) {
      activePickupIds.add(pk.id);
      let mesh = this.pickupMeshes.get(pk.id);
      if (!mesh) {
        const hex = pk.kind === 'ration' ? 0x22c55e : pk.kind === 'plate' ? 0x38bdf8 : 0xf59e0b;
        mesh = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.32, 0),
          new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.75, roughness: 0.2 })
        );
        mesh.position.set(pk.x, pk.y + 0.55, pk.z);
        this.scene.add(mesh);
        this.pickupMeshes.set(pk.id, mesh);
      }
    }
    for (const [id, mesh] of this.pickupMeshes.entries()) {
      if (!activePickupIds.has(id)) {
        this.scene.remove(mesh);
        this.pickupMeshes.delete(id);
      }
    }

    const activeMortarIds = new Set<number>();
    for (const m of snapshot.mortars) {
      activeMortarIds.add(m.id);
      let fx = this.mortarMeshes.get(m.id);
      if (!fx) {
        const group = new THREE.Group();
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(m.radius - 0.18, m.radius, 32),
          new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI * 0.5;
        const fill = new THREE.Mesh(
          new THREE.CircleGeometry(m.radius, 32),
          new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
        );
        fill.rotation.x = -Math.PI * 0.5;
        fill.position.y = 0.01;
        group.add(ring, fill);
        group.position.set(m.x, groundHeightAt(m.x, m.z) + 0.08, m.z);
        this.scene.add(group);
        fx = { group, fill };
        this.mortarMeshes.set(m.id, fx);
      }
      const ratio = 1 - Math.max(0, m.timer) / Math.max(0.01, m.duration);
      fx.fill.scale.setScalar(0.15 + 0.85 * ratio);
    }
    for (const [id, fx] of this.mortarMeshes.entries()) {
      if (!activeMortarIds.has(id)) {
        this.scene.remove(fx.group);
        this.mortarMeshes.delete(id);
      }
    }

    this.stormWall.position.set(snapshot.storm.centerX, 12, snapshot.storm.centerZ);
    this.stormWall.scale.set(snapshot.storm.currentRadius, 1, snapshot.storm.currentRadius);

    this.evacGroup.visible = snapshot.extraction.active;
    if (snapshot.extraction.active) {
      this.evacGroup.position.set(snapshot.extraction.x, groundHeightAt(snapshot.extraction.x, snapshot.extraction.z), snapshot.extraction.z);
    }
  }

  private handleResize(): void {
    if (this.destroyed || !this.renderer || !this.camera) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
  }

  private clearInputState(): void {
    this.heldKeys.clear();
    this.mouseDown = false;
    this.dragLooking = false;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

    if (e.code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.adminPanelOpen) return;
      if (this.phase === 'playing') {
        e.preventDefault();
        this.pauseGame();
      } else if (this.phase === 'paused' && e.code === 'KeyP') {
        e.preventDefault();
        this.resumeGame();
      }
      return;
    }

    if (this.phase !== 'playing' || this.adminPanelOpen) return;

    this.heldKeys.add(e.code);

    if (e.code === 'Digit1') this.switchWeapon('rifle');
    else if (e.code === 'Digit2') this.switchWeapon('shotgun');
    else if (e.code === 'Digit3') this.switchWeapon('marksman');
    else if (e.code === 'KeyR') {
      if (startWeaponReload(this.weapons[this.activeWeapon])) {
        this.audio.playReload(false);
      }
    } else if (e.code === 'KeyE') {
      this.tryInteractCrate();
    } else if (e.code === 'KeyF') {
      this.coop.sendRevive();
    } else if (e.code === 'Space') {
      e.preventDefault();
      if (this.grounded && !this.isLocalDowned()) {
        const lowGrav = Boolean(this.roomSnapshot?.adminConfig?.lowGravity);
        this.vy = lowGrav ? 10.6 : 7.4;
        this.grounded = false;
      }
    } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      this.tryDash();
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.heldKeys.delete(e.code);
  }

  private handleMouseDown(e: MouseEvent): void {
    if (this.phase !== 'playing' || this.adminPanelOpen) return;
    if (e.button === 0) {
      this.mouseDown = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.dragLooking = !this.pointerLocked;
      if (!this.pointerLocked) {
        this.requestPointerLockSafe();
      }
      this.tryFireWeapon();
    } else if (e.button === 2) {
      this.aimingDownSights = true;
    }
  }

  private handleMouseUp(e: MouseEvent): void {
    if (e.button === 0) {
      this.mouseDown = false;
      this.dragLooking = false;
    } else if (e.button === 2) {
      this.aimingDownSights = false;
    }
  }

  private handleMouseMove(e: MouseEvent): void {
    if (this.phase !== 'playing' || this.adminPanelOpen) return;
    const sens = this.aimingDownSights ? 0.0014 : 0.0023;
    if (this.pointerLocked) {
      if (Math.abs(e.movementX) > 250 || Math.abs(e.movementY) > 250) return;
      const mx = Math.max(-80, Math.min(80, e.movementX));
      const my = Math.max(-80, Math.min(80, e.movementY));
      this.yaw -= mx * sens;
      this.pitch = Math.max(-1.25, Math.min(1.25, this.pitch - my * sens));
    } else if (this.dragLooking) {
      const dx = Math.max(-80, Math.min(80, e.clientX - this.lastMouseX));
      const dy = Math.max(-80, Math.min(80, e.clientY - this.lastMouseY));
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.yaw -= dx * sens * 1.35;
      this.pitch = Math.max(-1.25, Math.min(1.25, this.pitch - dy * sens * 1.35));
    }
  }

  private switchWeapon(next: WeaponId): void {
    if (this.activeWeapon === next) return;
    this.activeWeapon = next;
    this.selectViewmodel(next);
    this.pushHudSnapshot();
  }

  private selectViewmodel(id: WeaponId): void {
    this.viewmodel.models.rifle.visible = id === 'rifle';
    this.viewmodel.models.shotgun.visible = id === 'shotgun';
    this.viewmodel.models.marksman.visible = id === 'marksman';
  }

  private isLocalDowned(): boolean {
    const me = this.roomSnapshot?.players.find((p) => p.id === this.myPlayerId);
    return Boolean(me?.downed || (me && !me.alive));
  }

  private tryDash(): void {
    if (this.dashCooldown > 0 || this.dashTimer > 0 || this.isLocalDowned()) return;
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    let mx = 0;
    let mz = 0;
    if (this.heldKeys.has('KeyW')) { mx += fwdX; mz += fwdZ; }
    if (this.heldKeys.has('KeyS')) { mx -= fwdX; mz -= fwdZ; }
    if (this.heldKeys.has('KeyD')) { mx += rightX; mz += rightZ; }
    if (this.heldKeys.has('KeyA')) { mx -= rightX; mz -= rightZ; }
    const len = Math.hypot(mx, mz);
    if (len > 0.01) {
      this.dashDirX = mx / len;
      this.dashDirZ = mz / len;
    } else {
      this.dashDirX = fwdX;
      this.dashDirZ = fwdZ;
    }
    this.dashTimer = 0.18;
    this.dashCooldown = 1.35;
    this.audio.playDash();
  }

  private tryInteractCrate(): void {
    if (!this.roomSnapshot || this.isLocalDowned()) return;
    for (const c of this.roomSnapshot.crates) {
      if (!c.opened && Math.hypot(c.x - this.px, c.z - this.pz) <= 4.2) {
        this.coop.sendCrateOpen(c.id);
        return;
      }
    }
  }

  private tryFireWeapon(): void {
    if (this.phase !== 'playing' || this.fireCooldown > 0 || this.isLocalDowned()) return;
    const weapon = this.weapons[this.activeWeapon];
    if (weapon.reloadTimer > 0) return;

    const infAmmo = Boolean(this.roomSnapshot?.adminConfig?.infiniteAmmo);
    if (!infAmmo && !consumeAmmoOnFire(weapon)) {
      if (startWeaponReload(weapon)) {
        this.audio.playReload(false);
      }
      return;
    }

    const spec = weapon.spec;
    this.fireCooldown = spec.fireInterval;
    this.muzzleFlashTimer = 0.06;
    if (spec.id === 'shotgun') {
      this.pumpAnimTimer = 0.28;
    }
    this.recoilKick = Math.min(0.14, this.recoilKick + (spec.id === 'shotgun' ? 0.1 : spec.id === 'marksman' ? 0.08 : 0.035));
    this.shakeTrauma = Math.min(1, this.shakeTrauma + spec.shakeTrauma * 0.45);
    this.audio.playShot(spec.id, true);

    const origin = { x: this.px, y: this.py + EYE_HEIGHT, z: this.pz };
    const forward = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    const right = new THREE.Vector3(1, 0, 0).applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    const up = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));

    const adsSpreadMul = this.aimingDownSights ? 0.42 : 1;
    const rays: { dx: number; dy: number; dz: number }[] = [];
    for (let i = 0; i < spec.pellets; i++) {
      const sx = (Math.random() - 0.5) * 2 * spec.spreadRad * adsSpreadMul;
      const sy = (Math.random() - 0.5) * 2 * spec.spreadRad * adsSpreadMul;
      const dir = forward
        .clone()
        .addScaledVector(right, sx)
        .addScaledVector(up, sy)
        .normalize();
      rays.push({ dx: dir.x, dy: dir.y, dz: dir.z });

      this.spawnTracer(
        origin.x + right.x * (0.22 * (1 - this.adsBlend * 0.7)) - up.x * 0.14 + forward.x * 0.55,
        origin.y + right.y * (0.22 * (1 - this.adsBlend * 0.7)) - up.y * 0.14 + forward.y * 0.55,
        origin.z + right.z * (0.22 * (1 - this.adsBlend * 0.7)) - up.z * 0.14 + forward.z * 0.55,
        origin.x + dir.x * Math.min(48, spec.range),
        origin.y + dir.y * Math.min(48, spec.range),
        origin.z + dir.z * Math.min(48, spec.range),
        spec.tracerColor
      );
    }

    this.coop.sendFire(origin, rays, spec.id, spec.damage, spec.range, spec.tracerColor);

    if (!infAmmo && weapon.ammoInMag === 0) {
      if (startWeaponReload(weapon)) {
        this.audio.playReload(false);
      }
    }
  }

  private spawnTracer(
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    colorHex: string
  ): void {
    const start = new THREE.Vector3(x1, y1, z1);
    const end = new THREE.Vector3(x2, y2, z2);
    const len = start.distanceTo(end);
    if (len < 0.2) return;

    const geo = new THREE.CylinderGeometry(0.024, 0.024, len, 5);
    geo.rotateX(Math.PI * 0.5);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.92 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(start).lerp(end, 0.5);
    mesh.lookAt(end);
    this.scene.add(mesh);
    this.tracers.push({ mesh, life: 0.09, maxLife: 0.09 });
  }

  private spawnSparks(x: number, y: number, z: number, colorHex: string, count: number): void {
    if (this.sparks.length > 72) return;
    if (this.camera.position.distanceToSquared(new THREE.Vector3(x, y, z)) < 2.25) return;
    const geo = new THREE.BoxGeometry(0.065, 0.065, 0.065);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      this.sparks.push({
        mesh,
        vx: (Math.random() - 0.5) * 7.5,
        vy: 1.5 + Math.random() * 4.8,
        vz: (Math.random() - 0.5) * 7.5,
        life: 0.35,
        maxLife: 0.35,
      });
    }
  }

  private scheduleNextTick(): void {
    if (this.destroyed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext();
      if (gl && 'fenceSync' in gl) {
        const gl2 = gl as WebGL2RenderingContext;
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl2.flush();
        const startMs = performance.now();
        const poll = () => {
          if (this.destroyed) return;
          const signaled = !sync || gl2.getSyncParameter(sync, gl2.SYNC_STATUS) === gl2.SIGNALED;
          const timedOut = performance.now() - startMs >= 100;
          if (signaled || timedOut) {
            if (sync) gl2.deleteSync(sync);
            this.timeoutId = window.setTimeout(() => this.tick(), 80);
          } else {
            this.timeoutId = window.setTimeout(poll, 24);
          }
        };
        this.timeoutId = window.setTimeout(poll, 80);
        return;
      }
      this.timeoutId = window.setTimeout(() => this.tick(), 90);
    } else {
      this.rafId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.destroyed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;
    this.elapsedClock += dt;

    this.updateScene(dt);
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.phase === 'playing') {
      this.drawMinimap();
    }

    this.scheduleNextTick();
  }

  private updateScene(dt: number): void {
    // 1. Aurora Borealis time uniform & Snowfall animation
    this.auroraUniforms.uTime.value = this.elapsedClock;

    const arr = this.snowPositions;
    const cx = this.camera.position.x;
    const cz = this.camera.position.z;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i + 1] -= dt * 3.1;
      arr[i] += dt * 0.7;
      if (arr[i + 1] < 0) arr[i + 1] = 24;
      if (arr[i] - cx > 42) arr[i] -= 84;
      else if (arr[i] - cx < -42) arr[i] += 84;
      if (arr[i + 2] - cz > 42) arr[i + 2] -= 84;
      else if (arr[i + 2] - cz < -42) arr[i + 2] += 84;
    }
    this.snowPoints.geometry.attributes.position.needsUpdate = true;

    // 2. Callout decay
    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0 && this.currentCallout !== null) {
        this.currentCallout = null;
        this.callbacks.onCallout?.(null);
      }
    }

    // 3. Title screen camera orbit showcasing Öjebyn Torg, Aurora & Öjebyn Kyrka
    if (this.phase === 'title') {
      this.titleOrbitAngle += dt * 0.14;
      const r = 24;
      this.camera.position.set(Math.sin(this.titleOrbitAngle) * r, 7.2, Math.cos(this.titleOrbitAngle) * r - 6);
      this.camera.lookAt(0, 3.2, -16);
      return;
    }

    // 4. First-person movement & shooting during playing
    if (this.phase === 'playing') {
      this.updateFirstPersonPlayer(dt);
    }

    // 5. Interpolate remote squadmates & enemies
    this.updateNetworkRigs(dt);

    // 6. Pickups spin & Evac beam pulse
    for (const pk of this.pickupMeshes.values()) {
      pk.rotation.y += dt * 2.5;
    }
    if (this.evacGroup.visible) {
      this.evacBeam.rotation.y += dt * 1.4;
    }

    // 7. Tracers & Sparks cleanup
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.scene.remove(tr.mesh);
        tr.mesh.geometry.dispose();
        (tr.mesh.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      } else {
        (tr.mesh.material as THREE.MeshBasicMaterial).opacity = tr.life / tr.maxLife;
      }
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life -= dt;
      if (sp.life <= 0) {
        this.scene.remove(sp.mesh);
        this.sparks.splice(i, 1);
      } else {
        sp.vy -= 14 * dt;
        sp.mesh.position.x += sp.vx * dt;
        sp.mesh.position.y += sp.vy * dt;
        sp.mesh.position.z += sp.vz * dt;
        (sp.mesh.material as THREE.MeshBasicMaterial).opacity = sp.life / sp.maxLife;
      }
    }

    // 8. Throttled HUD sync (~15Hz)
    this.hudPushAccum += dt;
    if (this.hudPushAccum >= 0.065) {
      this.hudPushAccum = 0;
      this.pushHudSnapshot();
    }
  }

  private updateFirstPersonPlayer(dt: number): void {
    const turnSpeed = 2.1;
    if (!this.adminPanelOpen) {
      if (this.heldKeys.has('ArrowLeft')) this.yaw += turnSpeed * dt;
      if (this.heldKeys.has('ArrowRight')) this.yaw -= turnSpeed * dt;
      if (this.heldKeys.has('ArrowUp')) this.pitch = Math.min(1.25, this.pitch + turnSpeed * 0.7 * dt);
      if (this.heldKeys.has('ArrowDown')) this.pitch = Math.max(-1.25, this.pitch - turnSpeed * 0.7 * dt);
    }

    const downed = this.isLocalDowned();

    let wishX = 0;
    let wishZ = 0;
    if (!downed && !this.adminPanelOpen) {
      const fwdX = -Math.sin(this.yaw);
      const fwdZ = -Math.cos(this.yaw);
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);

      if (this.heldKeys.has('KeyW')) { wishX += fwdX; wishZ += fwdZ; }
      if (this.heldKeys.has('KeyS')) { wishX -= fwdX; wishZ -= fwdZ; }
      if (this.heldKeys.has('KeyD')) { wishX += rightX; wishZ += rightZ; }
      if (this.heldKeys.has('KeyA')) { wishX -= rightX; wishZ -= rightZ; }
      const len = Math.hypot(wishX, wishZ);
      if (len > 0.01) {
        wishX /= len;
        wishZ /= len;
      }
    }

    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.vx = this.dashDirX * 18.5;
      this.vz = this.dashDirZ * 18.5;
    } else {
      const onIce = isPointOnIce3D(this.px, this.pz) && this.grounded;
      const moveSpeed = (onIce ? 9.0 : 7.4) * (this.aimingDownSights ? 0.68 : 1);
      const accel = onIce ? 4.2 : 13.5;
      this.vx += (wishX * moveSpeed - this.vx) * Math.min(1, accel * dt);
      this.vz += (wishZ * moveSpeed - this.vz) * Math.min(1, accel * dt);
    }

    const res = resolveCircleObstacles3D(
      this.px + this.vx * dt,
      this.pz + this.vz * dt,
      PLAYER_RADIUS,
      this.layout.obstacles,
      this.py
    );
    this.px = res.x;
    this.pz = res.z;

    const lowGrav = Boolean(this.roomSnapshot?.adminConfig?.lowGravity);
    const floorY = groundHeightAt(this.px, this.pz);
    this.vy -= (lowGrav ? 7.6 : 19.5) * dt;
    this.py += this.vy * dt;
    if (this.py <= floorY) {
      this.py = floorY;
      this.vy = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }

    // Weapons reload & automatic fire
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    const activeWep = this.weapons[this.activeWeapon];
    if (this.roomSnapshot?.adminConfig?.infiniteAmmo) {
      activeWep.ammoInMag = activeWep.spec.magSize;
      activeWep.reloadTimer = 0;
    } else if (tickWeaponReload(activeWep, dt)) {
      this.audio.playReload(true);
    }
    if (this.mouseDown && activeWep.spec.automatic && !this.adminPanelOpen) {
      this.tryFireWeapon();
    }

    // ADS interpolation & FOV zoom
    const adsTarget = this.aimingDownSights && !downed ? 1 : 0;
    this.adsBlend += (adsTarget - this.adsBlend) * Math.min(1, dt * 14);
    const zoomFov = this.activeWeapon === 'marksman' ? 42 : 54;
    const targetFov = 74 + (zoomFov - 74) * this.adsBlend;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    // Viewmodel recoil, walk bob, shotgun pump & muzzle light
    const speed = Math.hypot(this.vx, this.vz);
    if (this.grounded && speed > 0.4) {
      this.walkBobPhase += dt * speed * 1.45;
    }
    this.recoilKick = Math.max(0, this.recoilKick - dt * 0.55);
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 1.8);
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      this.viewmodel.muzzleFlash.visible = true;
      this.viewmodel.muzzleFlash.rotation.z += dt * 35;
      this.viewmodel.muzzleLight.intensity = 5.5;
    } else {
      this.viewmodel.muzzleFlash.visible = false;
      this.viewmodel.muzzleLight.intensity = Math.max(0, this.viewmodel.muzzleLight.intensity - dt * 45);
    }

    if (this.pumpAnimTimer > 0) {
      this.pumpAnimTimer = Math.max(0, this.pumpAnimTimer - dt);
      const t = Math.sin((this.pumpAnimTimer / 0.28) * Math.PI);
      this.viewmodel.shotgunPump.position.z = -0.28 + t * 0.095;
    } else {
      this.viewmodel.shotgunPump.position.z = -0.28;
    }

    const bobScale = 1 - this.adsBlend * 0.72;
    const bobY = this.grounded ? Math.sin(this.walkBobPhase) * Math.min(1, speed / 7) * 0.032 * bobScale : 0;
    const bobX = this.grounded ? Math.cos(this.walkBobPhase * 0.5) * Math.min(1, speed / 7) * 0.022 * bobScale : 0;
    const shakeAmt = this.shakeTrauma * this.shakeTrauma * 0.035;
    const sx = (Math.random() - 0.5) * shakeAmt;
    const sy = (Math.random() - 0.5) * shakeAmt;

    const eyeOffset = downed ? 0.65 : EYE_HEIGHT;
    this.camera.position.set(this.px + sx, this.py + eyeOffset + bobY + sy, this.pz);
    this.camera.rotation.set(this.pitch + this.recoilKick * 0.42, this.yaw, 0, 'YXZ');

    const reloadDip = activeWep.reloadTimer > 0 ? -0.14 : 0;
    const hipX = 0.27;
    const hipY = -0.24;
    const adsX = 0.0;
    const adsY = this.activeWeapon === 'marksman' ? -0.138 : -0.145;
    this.viewmodel.root.position.set(
      hipX + (adsX - hipX) * this.adsBlend + bobX * 0.6,
      hipY + (adsY - hipY) * this.adsBlend + bobY * 0.5 + reloadDip,
      -0.46 + this.recoilKick * 0.65
    );
    this.viewmodel.root.rotation.x = this.recoilKick * 0.75 + (activeWep.reloadTimer > 0 ? -0.35 : 0);

    const me = this.roomSnapshot?.players.find((p) => p.id === this.myPlayerId);
    if (me) {
      if (this.hpTrail > me.hp) {
        this.hpTrail = Math.max(me.hp, this.hpTrail - dt * 28);
      } else {
        this.hpTrail = me.hp;
      }
    }

    this.poseSyncAccum += dt;
    if (this.poseSyncAccum >= 0.05) {
      this.poseSyncAccum = 0;
      this.coop.sendPose(this.px, this.py, this.pz, this.yaw, this.pitch, this.activeWeapon);
    }
  }

  private updateNetworkRigs(dt: number): void {
    const lerpFactor = Math.min(1, dt * 14);
    const nowSec = performance.now() * 0.001;

    const animateRig = (rig: OperatorRig) => {
      const d = rig.group.userData as {
        targetX: number;
        targetY: number;
        targetZ: number;
        targetYaw: number;
        downed?: boolean;
        hp: number;
        maxHp: number;
        aiState?: string;
        windupRatio?: number;
      };
      if (d.targetX === undefined) return;
      const dx = d.targetX - rig.group.position.x;
      const dz = d.targetZ - rig.group.position.z;
      const moveSpeed = Math.hypot(dx, dz) / Math.max(0.001, dt);

      rig.group.position.x += dx * lerpFactor;
      rig.group.position.y += (d.targetY - rig.group.position.y) * lerpFactor;
      rig.group.position.z += dz * lerpFactor;

      let yawDiff = d.targetYaw - rig.bodyGroup.rotation.y;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      rig.bodyGroup.rotation.y += yawDiff * lerpFactor;

      if (d.aiState === 'ko' || d.downed) {
        rig.bodyGroup.rotation.x += (Math.PI * 0.45 - rig.bodyGroup.rotation.x) * Math.min(1, dt * 10);
      } else {
        rig.bodyGroup.rotation.x += (0 - rig.bodyGroup.rotation.x) * Math.min(1, dt * 10);
      }

      const swing = moveSpeed > 0.35 ? Math.sin(nowSec * 10) * 0.45 : 0;
      rig.leftLeg.rotation.x = swing;
      rig.rightLeg.rotation.x = -swing;

      const hpRatio = Math.max(0, Math.min(1, d.hp / Math.max(1, d.maxHp)));
      rig.hpFillMesh.scale.x = Math.max(0.001, hpRatio);
      rig.hpBarGroup.quaternion.copy(this.camera.quaternion);
      rig.hpBarGroup.visible = d.aiState !== 'ko' && d.hp > 0;

      if (rig.laserLine) {
        rig.laserLine.visible = d.aiState === 'windup' && (d.windupRatio ?? 0) > 0.05;
      }
    };

    for (const rig of this.squadRigs.values()) animateRig(rig);
    for (const rig of this.enemyRigs.values()) animateRig(rig);
  }

  private drawMinimap(): void {
    const ctx = this.minimapCtx;
    const canvas = this.minimapCanvas;
    if (!ctx || !canvas) return;
    const w = canvas.width;
    const h = canvas.height;

    const toMiniX = (x: number) => ((x + ARENA_HALF_W) / (ARENA_HALF_W * 2)) * w;
    const toMiniY = (z: number) => ((z + ARENA_HALF_D) / (ARENA_HALF_D * 2)) * h;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#1e3a5f';
    ctx.fillRect(0, toMiniY(23.5), w, toMiniY(38.5) - toMiniY(23.5));

    ctx.fillStyle = '#475569';
    for (const o of this.layout.obstacles) {
      if (o.kind === 'spruce' || o.kind === 'sandbag') continue;
      const mx = toMiniX(o.x - o.w * 0.5);
      const my = toMiniY(o.z - o.d * 0.5);
      const mw = Math.max(2, (o.w / (ARENA_HALF_W * 2)) * w);
      const mh = Math.max(2, (o.d / (ARENA_HALF_D * 2)) * h);
      ctx.fillRect(mx, my, mw, mh);
    }

    const snap = this.roomSnapshot;
    if (snap) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(
        toMiniX(snap.storm.centerX),
        toMiniY(snap.storm.centerZ),
        (snap.storm.currentRadius / (ARENA_HALF_W * 2)) * w,
        (snap.storm.currentRadius / (ARENA_HALF_D * 2)) * h,
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();

      ctx.fillStyle = '#f59e0b';
      for (const c of snap.crates) {
        if (c.opened) continue;
        ctx.fillRect(toMiniX(c.x) - 2, toMiniY(c.z) - 2, 4, 4);
      }

      if (snap.extraction.active) {
        ctx.strokeStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(toMiniX(snap.extraction.x), toMiniY(snap.extraction.z), 5, 0, Math.PI * 2);
        ctx.stroke();
      }

      for (const e of snap.enemies) {
        if (e.aiState === 'ko') continue;
        ctx.fillStyle = e.archetype === 'boss' ? '#f59e0b' : '#ef4444';
        ctx.beginPath();
        ctx.arc(toMiniX(e.x), toMiniY(e.z), e.archetype === 'boss' ? 3.5 : 2, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const p of snap.players) {
        if (p.id === this.myPlayerId || !p.alive) continue;
        ctx.fillStyle = p.downed ? '#fb923c' : '#38bdf8';
        ctx.beginPath();
        ctx.arc(toMiniX(p.x), toMiniY(p.z), 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const px = toMiniX(this.px);
    const pz = toMiniY(this.pz);
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px, pz);
    ctx.lineTo(px + fwdX * 10, pz + fwdZ * 10);
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(px, pz, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  private computeInteractPrompt(snap: RoomSnapshot | null): string | null {
    if (!snap) return null;
    const me = snap.players.find((p) => p.id === this.myPlayerId);
    if (!me || !me.alive || me.downed) return null;

    for (const p of snap.players) {
      if (p.id === this.myPlayerId || !p.alive || !p.downed) continue;
      if (Math.hypot(p.x - this.px, p.z - this.pz) <= 3.6) {
        return `[F] Revive ${p.name}`;
      }
    }

    for (const c of snap.crates) {
      if (!c.opened && Math.hypot(c.x - this.px, c.z - this.pz) <= 4.2) {
        return '[E] Open Supply Crate';
      }
    }
    return null;
  }

  public pushHudSnapshot(): void {
    const snap = this.roomSnapshot;
    const me: SquadPlayerNetState | undefined = snap?.players.find((p) => p.id === this.myPlayerId);
    const boss = snap?.enemies.find((e) => e.archetype === 'boss' && e.aiState !== 'ko');
    const openedCrates = snap ? snap.crates.filter((c) => c.opened).length : 0;
    const inStorm = snap
      ? Math.hypot(this.px - snap.storm.centerX, this.pz - snap.storm.centerZ) > snap.storm.currentRadius
      : false;

    const weaponList = (['rifle', 'shotgun', 'marksman'] as WeaponId[]).map((id) => {
      const rt = this.weapons[id];
      const reloading = rt.reloadTimer > 0;
      return {
        id,
        slot: rt.spec.slot,
        name: rt.spec.name,
        role: rt.spec.role,
        ammoInMag: rt.ammoInMag,
        magSize: rt.spec.magSize,
        reserveAmmo: rt.reserveAmmo,
        reloading,
        reloadProgress: reloading ? 1 - rt.reloadTimer / rt.spec.reloadTime : 1,
      };
    });

    this.callbacks.onHudUpdate({
      hp: me ? me.hp : 100,
      maxHp: me ? me.maxHp : 100,
      hpTrail: Math.round(this.hpTrail),
      armor: me ? me.armor : 50,
      maxArmor: me ? me.maxArmor : 100,
      downed: Boolean(me?.downed),
      downedTimer: me ? me.downedTimer : 0,
      activeSlot: WEAPON_SPECS[this.activeWeapon].slot,
      weapons: weaponList,
      dashReady: this.dashCooldown <= 0 ? 1 : Math.max(0, 1 - this.dashCooldown / 1.35),
      kills: me ? me.kills : 0,
      squadKills: snap ? snap.totalKills : 0,
      targetKills: snap ? snap.targetKills : 14,
      score: me ? me.score : 0,
      bestScore: Math.max(this.bestScore, me ? me.score : 0),
      zonePhase: snap ? snap.storm.phase : 1,
      zoneShrinking: Boolean(snap?.storm.shrinking),
      zoneTimerSec: snap ? Math.max(0, Math.ceil(snap.storm.phaseTimer)) : 20,
      inStorm,
      extractionActive: Boolean(snap?.extraction.active),
      extractionProgress: snap ? snap.extraction.progress : 0,
      bossActive: Boolean(boss),
      bossHp: boss ? boss.hp : 0,
      bossMaxHp: boss ? boss.maxHp : 1,
      damageUpgradeLevel: Math.min(3, openedCrates),
      landmarkName: getLandmarkAt3D(this.px, this.pz),
      interactPrompt: this.computeInteractPrompt(snap),
      elapsedSec: snap ? snap.elapsedSec : 0,
      pointerLocked: this.pointerLocked,
      aimingDownSights: this.aimingDownSights,
      roomCode: snap ? snap.roomCode : '----',
      connectedCount: snap ? snap.players.filter((p) => !p.isBot).length : 1,
      isAdmin: Boolean(snap?.adminIds?.includes(this.myPlayerId)),
      godMode: Boolean(me?.godMode),
      infiniteAmmo: Boolean(snap?.adminConfig?.infiniteAmmo),
      lowGravity: Boolean(snap?.adminConfig?.lowGravity),
      stormFrozen: Boolean(snap?.adminConfig?.stormFrozen),
      ojeCoins: this.wallet.ojeCoins,
      runCoinsEarned: me?.coinsEarned ?? 0,
      squad: snap
        ? snap.players.map((p) => ({
            id: p.id,
            name: p.name,
            isBot: p.isBot,
            isSelf: p.id === this.myPlayerId,
            hp: p.hp,
            maxHp: p.maxHp,
            armor: p.armor,
            downed: p.downed,
            kills: p.kills,
            godMode: Boolean(p.godMode),
            isAdmin: Boolean(p.isAdmin),
          }))
        : [],
    });
  }

  public destroy(): void {
    this.destroyed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.timeoutId !== null) clearTimeout(this.timeoutId);
    this.exitPointerLockSafe();

    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('mouseup', this.onMouseUpBound);
    window.removeEventListener('mousemove', this.onMouseMoveBound);
    window.removeEventListener('blur', this.onWindowBlurBound);
    document.removeEventListener('pointerlockchange', this.onPointerLockChangeBound);
    document.removeEventListener('visibilitychange', this.onVisibilityBound);

    const canvas = this.renderer?.domElement;
    if (canvas) {
      canvas.removeEventListener('mousedown', this.onMouseDownBound);
      canvas.removeEventListener('contextmenu', this.onContextMenuBound);
    }

    this.composer?.dispose();
    this.scene?.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material?.dispose();
        }
      }
    });
    this.renderer?.dispose();
  }
}
