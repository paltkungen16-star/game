import * as THREE from 'three';
import { EnemyArchetype, Obstacle3D, WeaponId } from './types';
import { groundHeightAt } from './world3dData';

export interface ProceduralTextureSet {
  snowAlbedo: THREE.CanvasTexture;
  snowBump: THREE.CanvasTexture;
  timberAlbedo: THREE.CanvasTexture;
  stoneAlbedo: THREE.CanvasTexture;
  roadAlbedo: THREE.CanvasTexture;
  iceAlbedo: THREE.CanvasTexture;
  contactShadowTex: THREE.CanvasTexture;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

export function createProceduralTextures(maxAniso: number): ProceduralTextureSet {
  // 1. Snow albedo + bump
  const [sc, sctx] = makeCanvas(256);
  sctx.fillStyle = '#dfe9f3';
  sctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const shade = 212 + Math.floor(Math.random() * 35);
    sctx.fillStyle = `rgb(${shade}, ${shade + 6}, ${Math.min(255, shade + 12)})`;
    sctx.fillRect(x, y, 3, 3);
  }
  const snowAlbedo = new THREE.CanvasTexture(sc);
  snowAlbedo.colorSpace = THREE.SRGBColorSpace;
  snowAlbedo.wrapS = snowAlbedo.wrapT = THREE.RepeatWrapping;
  snowAlbedo.repeat.set(28, 28);
  snowAlbedo.anisotropy = maxAniso;

  const [sbc, sbctx] = makeCanvas(256);
  sbctx.fillStyle = '#808080';
  sbctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const v = 96 + Math.floor(Math.random() * 64);
    sbctx.fillStyle = `rgb(${v},${v},${v})`;
    sbctx.fillRect(Math.random() * 256, Math.random() * 256, 4, 4);
  }
  const snowBump = new THREE.CanvasTexture(sbc);
  snowBump.wrapS = snowBump.wrapT = THREE.RepeatWrapping;
  snowBump.repeat.set(28, 28);

  // 2. Falun-red painted timber plank texture
  const [tc, tctx] = makeCanvas(256);
  tctx.fillStyle = '#8c2d25';
  tctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) {
    tctx.fillStyle = 'rgba(20, 8, 6, 0.25)';
    tctx.fillRect(x, 0, 2, 256);
    tctx.fillStyle = 'rgba(255, 220, 210, 0.06)';
    tctx.fillRect(x + 3, 0, 3, 256);
  }
  const timberAlbedo = new THREE.CanvasTexture(tc);
  timberAlbedo.colorSpace = THREE.SRGBColorSpace;
  timberAlbedo.wrapS = timberAlbedo.wrapT = THREE.RepeatWrapping;
  timberAlbedo.anisotropy = maxAniso;

  // 3. Granite church masonry
  const [stc, stctx] = makeCanvas(256);
  stctx.fillStyle = '#47505c';
  stctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    const y = row * 32;
    const offset = (row % 2) * 32;
    stctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    stctx.fillRect(0, y, 256, 2);
    for (let col = 0; col < 4; col++) {
      const x = (col * 64 + offset) % 256;
      const v = 64 + Math.floor(Math.random() * 28);
      stctx.fillStyle = `rgb(${v}, ${v + 6}, ${v + 14})`;
      stctx.fillRect(x + 2, y + 2, 60, 28);
    }
  }
  const stoneAlbedo = new THREE.CanvasTexture(stc);
  stoneAlbedo.colorSpace = THREE.SRGBColorSpace;
  stoneAlbedo.wrapS = stoneAlbedo.wrapT = THREE.RepeatWrapping;
  stoneAlbedo.anisotropy = maxAniso;

  // 4. Plowed gravel/asphalt road
  const [rc, rctx] = makeCanvas(256);
  rctx.fillStyle = '#3c4552';
  rctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 800; i++) {
    const v = 48 + Math.floor(Math.random() * 26);
    rctx.fillStyle = `rgb(${v},${v + 4},${v + 9})`;
    rctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  const roadAlbedo = new THREE.CanvasTexture(rc);
  roadAlbedo.colorSpace = THREE.SRGBColorSpace;
  roadAlbedo.wrapS = roadAlbedo.wrapT = THREE.RepeatWrapping;
  roadAlbedo.repeat.set(4, 16);
  roadAlbedo.anisotropy = maxAniso;

  // 5. Frozen river ice
  const [ic, ictx] = makeCanvas(256);
  ictx.fillStyle = '#7ea7c7';
  ictx.fillRect(0, 0, 256, 256);
  ictx.strokeStyle = 'rgba(235, 248, 255, 0.35)';
  ictx.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    ictx.beginPath();
    ictx.moveTo(Math.random() * 256, Math.random() * 256);
    ictx.lineTo(Math.random() * 256, Math.random() * 256);
    ictx.stroke();
  }
  const iceAlbedo = new THREE.CanvasTexture(ic);
  iceAlbedo.colorSpace = THREE.SRGBColorSpace;
  iceAlbedo.wrapS = iceAlbedo.wrapT = THREE.RepeatWrapping;
  iceAlbedo.repeat.set(16, 2);
  iceAlbedo.anisotropy = maxAniso;

  // 6. Soft radial contact shadow
  const [cc, cctx] = makeCanvas(128);
  const grad = cctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(10, 16, 24, 0.55)');
  grad.addColorStop(1, 'rgba(10, 16, 24, 0)');
  cctx.fillStyle = grad;
  cctx.fillRect(0, 0, 128, 128);
  const contactShadowTex = new THREE.CanvasTexture(cc);

  return {
    snowAlbedo,
    snowBump,
    timberAlbedo,
    stoneAlbedo,
    roadAlbedo,
    iceAlbedo,
    contactShadowTex,
  };
}

export function buildCottage3D(o: Obstacle3D, tex: ProceduralTextureSet): THREE.Group {
  const g = new THREE.Group();
  const baseY = groundHeightAt(o.x, o.z);
  g.position.set(o.x, baseY, o.z);

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex.stoneAlbedo, roughness: 0.9, metalness: 0.05 });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex.timberAlbedo, roughness: 0.78, metalness: 0.02 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.48, metalness: 0.05 });
  const snowRoofMat = new THREE.MeshStandardMaterial({ color: 0xe6eff8, roughness: 0.88, metalness: 0.0 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xfde68a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.85,
    roughness: 0.16,
    metalness: 0.1,
  });

  // 1. Granite plinth foundation
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(o.w + 0.3, 0.45, o.d + 0.3), stoneMat);
  plinth.position.y = 0.225;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  g.add(plinth);

  // 2. Main timber body
  const wallH = o.h - 1.25;
  const body = new THREE.Mesh(new THREE.BoxGeometry(o.w, wallH, o.d), wallMat);
  body.position.y = 0.45 + wallH * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // 3. White corner trim pillars (4 corners)
  const corners: [number, number][] = [
    [-o.w * 0.5 + 0.12, -o.d * 0.5 + 0.12],
    [o.w * 0.5 - 0.12, -o.d * 0.5 + 0.12],
    [-o.w * 0.5 + 0.12, o.d * 0.5 - 0.12],
    [o.w * 0.5 - 0.12, o.d * 0.5 - 0.12],
  ];
  const cornerGeo = new THREE.BoxGeometry(0.28, wallH + 0.05, 0.28);
  for (const [cx, cz] of corners) {
    const trim = new THREE.Mesh(cornerGeo, trimMat);
    trim.position.set(cx, 0.45 + wallH * 0.5, cz);
    g.add(trim);
  }

  // 4. Pitched snow-capped gable roof (ExtrudeGeometry)
  const roofShape = new THREE.Shape();
  const halfD = o.d * 0.5 + 0.35;
  roofShape.moveTo(-halfD, 0);
  roofShape.lineTo(0, 1.55);
  roofShape.lineTo(halfD, 0);
  roofShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: o.w + 0.5,
    bevelEnabled: false,
  });
  roofGeo.center();
  const roof = new THREE.Mesh(roofGeo, snowRoofMat);
  roof.rotation.y = Math.PI * 0.5;
  roof.position.y = 0.45 + wallH + 0.72;
  roof.castShadow = true;
  roof.receiveShadow = true;
  g.add(roof);

  // 5. Chimney stack
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.4, 0.7), stoneMat);
  chimney.position.set(o.w * 0.22, o.h + 0.3, -o.d * 0.14);
  chimney.castShadow = true;
  g.add(chimney);

  // 6. Glowing windows on front & back walls
  const winGeo = new THREE.BoxGeometry(1.1, 0.95, 0.14);
  const winOffsets = [-o.w * 0.26, o.w * 0.26];
  for (const wx of winOffsets) {
    const wf = new THREE.Mesh(winGeo, glassMat);
    wf.position.set(wx, 1.85, o.d * 0.5 + 0.02);
    g.add(wf);
    const wb = new THREE.Mesh(winGeo, glassMat);
    wb.position.set(wx, 1.85, -o.d * 0.5 - 0.02);
    g.add(wb);
  }

  return g;
}

export function buildChurch3D(nave: Obstacle3D, tower: Obstacle3D, tex: ProceduralTextureSet): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex.stoneAlbedo, roughness: 0.85, metalness: 0.05 });
  const redWoodMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex.timberAlbedo, roughness: 0.72, metalness: 0.04 });
  const slateRoofMat = new THREE.MeshStandardMaterial({ color: 0x26303d, roughness: 0.55, metalness: 0.15 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xe6eff8, roughness: 0.88, metalness: 0.0 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25, metalness: 0.85 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.0,
    roughness: 0.15,
  });

  // 1. Stone Nave
  const naveBody = new THREE.Mesh(new THREE.BoxGeometry(nave.w, nave.h - 2.0, nave.d), stoneMat);
  naveBody.position.set(nave.x, (nave.h - 2.0) * 0.5, nave.z);
  naveBody.castShadow = true;
  naveBody.receiveShadow = true;
  g.add(naveBody);

  // 2. Nave Pitched Roof + Snow cap
  const shape = new THREE.Shape();
  shape.moveTo(-nave.d * 0.54, 0);
  shape.lineTo(0, 2.5);
  shape.lineTo(nave.d * 0.54, 0);
  shape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: nave.w + 0.6, bevelEnabled: false });
  roofGeo.center();
  const naveRoof = new THREE.Mesh(roofGeo, snowMat);
  naveRoof.rotation.y = Math.PI * 0.5;
  naveRoof.position.set(nave.x, nave.h - 0.85, nave.z);
  naveRoof.castShadow = true;
  g.add(naveRoof);

  // 3. South entry portal + warm windows
  const portal = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.1, 0.8), redWoodMat);
  portal.position.set(nave.x, 1.55, nave.z + nave.d * 0.5 + 0.2);
  g.add(portal);

  for (let wx = -4; wx <= 4; wx += 4) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.8, 0.15), glowMat);
    win.position.set(nave.x + wx, 2.6, nave.z + nave.d * 0.5 + 0.05);
    g.add(win);
  }

  // 4. Bell Tower Base + Red Timber Belfry + Spire
  const towerBase = new THREE.Mesh(new THREE.BoxGeometry(tower.w, 6.2, tower.d), stoneMat);
  towerBase.position.set(tower.x, 3.1, tower.z);
  towerBase.castShadow = true;
  towerBase.receiveShadow = true;
  g.add(towerBase);

  const belfry = new THREE.Mesh(new THREE.BoxGeometry(tower.w * 0.82, 2.6, tower.d * 0.82), redWoodMat);
  belfry.position.set(tower.x, 7.5, tower.z);
  belfry.castShadow = true;
  g.add(belfry);

  const spire = new THREE.Mesh(new THREE.ConeGeometry(tower.w * 0.52, 4.2, 4), slateRoofMat);
  spire.rotation.y = Math.PI * 0.25;
  spire.position.set(tower.x, 10.9, tower.z);
  spire.castShadow = true;
  g.add(spire);

  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.2, 0.16), goldMat);
  crossV.position.set(tower.x, 13.4, tower.z);
  g.add(crossV);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.16, 0.16), goldMat);
  crossH.position.set(tower.x, 13.6, tower.z);
  g.add(crossH);

  return g;
}

export function buildObstacleProp3D(o: Obstacle3D, tex: ProceduralTextureSet): THREE.Group {
  const g = new THREE.Group();
  const baseY = groundHeightAt(o.x, o.z);
  g.position.set(o.x, baseY, o.z);

  if (o.kind === 'timber') {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0xb98b5b, roughness: 0.82, metalness: 0.02 });
    const strapMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.7 });
    const rows = 3;
    const cols = o.w > o.d ? 4 : 2;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const log = new THREE.Mesh(
          new THREE.CylinderGeometry(0.36, 0.36, Math.max(o.w, o.d), 10),
          woodMat
        );
        if (o.w >= o.d) {
          log.rotation.z = Math.PI * 0.5;
          log.position.set(0, 0.36 + r * 0.68, (c - (cols - 1) * 0.5) * 0.78);
        } else {
          log.rotation.x = Math.PI * 0.5;
          log.position.set((c - (cols - 1) * 0.5) * 0.78, 0.36 + r * 0.68, 0);
        }
        log.castShadow = true;
        log.receiveShadow = true;
        g.add(log);
      }
    }
    const strap = new THREE.Mesh(new THREE.BoxGeometry(o.w + 0.06, o.h * 0.85, o.d + 0.06), strapMat);
    strap.scale.set(o.w >= o.d ? 0.06 : 1, 1, o.w >= o.d ? 1 : 0.06);
    strap.position.y = o.h * 0.42;
    g.add(strap);
  } else if (o.kind === 'sandbag') {
    const bagMat = new THREE.MeshStandardMaterial({ color: 0x7c7258, roughness: 0.92, metalness: 0.0 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xdfe9f3, roughness: 0.88, metalness: 0.0 });
    const count = Math.max(3, Math.round(o.w / 1.1));
    const bagGeo = new THREE.BoxGeometry(o.w / count - 0.08, 0.52, o.d);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < count; c++) {
        const bag = new THREE.Mesh(bagGeo, bagMat);
        bag.position.set(-o.w * 0.5 + ((c + 0.5) * o.w) / count, 0.26 + r * 0.5, 0);
        bag.castShadow = true;
        bag.receiveShadow = true;
        g.add(bag);
      }
    }
    const snowDust = new THREE.Mesh(new THREE.BoxGeometry(o.w * 0.9, 0.1, o.d * 0.75), capMat);
    snowDust.position.y = 1.08;
    g.add(snowDust);
  } else if (o.kind === 'bridge_rail') {
    const railMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex.stoneAlbedo, roughness: 0.75, metalness: 0.2 });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(o.w, o.h, o.d), railMat);
    bar.position.y = o.h * 0.5;
    bar.castShadow = true;
    g.add(bar);
  }

  return g;
}

export function buildSpruceInstancedGroups(spruces: Obstacle3D[]): THREE.Group {
  const group = new THREE.Group();
  const count = spruces.length;
  if (count === 0) return group;

  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.36, 2.2, 8);
  trunkGeo.translate(0, 1.1, 0);
  const cone1Geo = new THREE.ConeGeometry(2.1, 3.4, 9);
  cone1Geo.translate(0, 3.2, 0);
  const cone2Geo = new THREE.ConeGeometry(1.55, 2.9, 9);
  cone2Geo.translate(0, 5.0, 0);
  const snowConeGeo = new THREE.ConeGeometry(1.05, 1.9, 9);
  snowConeGeo.translate(0, 6.4, 0);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3525, roughness: 0.92, metalness: 0.0 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.0 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xe6eff8, roughness: 0.88, metalness: 0.0 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const c1 = new THREE.InstancedMesh(cone1Geo, pineMat, count);
  const c2 = new THREE.InstancedMesh(cone2Geo, pineMat, count);
  const snowCaps = new THREE.InstancedMesh(snowConeGeo, snowMat, count);

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  spruces.forEach((sp, i) => {
    const scale = 0.88 + ((i * 37) % 27) * 0.01;
    const baseY = groundHeightAt(sp.x, sp.z);
    dummy.position.set(sp.x, baseY, sp.z);
    dummy.rotation.set(0, (i * 1.7) % (Math.PI * 2), 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();

    trunks.setMatrixAt(i, dummy.matrix);
    c1.setMatrixAt(i, dummy.matrix);
    c2.setMatrixAt(i, dummy.matrix);
    snowCaps.setMatrixAt(i, dummy.matrix);

    const gVal = 0.22 + ((i * 19) % 10) * 0.012;
    tint.setRGB(0.11, gVal, 0.16);
    c1.setColorAt(i, tint);
    c2.setColorAt(i, tint);
  });

  [trunks, c1, c2, snowCaps].forEach((m) => {
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  });
  if (c1.instanceColor) c1.instanceColor.needsUpdate = true;
  if (c2.instanceColor) c2.instanceColor.needsUpdate = true;

  return group;
}

export function buildCrate3D(tex: ProceduralTextureSet): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.25 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.45, roughness: 0.3, metalness: 0.4 });
  const lidMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55, metalness: 0.3 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.85, 0.95), baseMat);
  body.position.y = 0.425;
  body.castShadow = true;
  g.add(body);

  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.16, 1.02), lidMat);
  lid.position.y = 0.9;
  g.add(lid);

  const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.24), trimMat);
  beacon.position.y = 1.02;
  g.add(beacon);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 1.5),
    new THREE.MeshBasicMaterial({ map: tex.contactShadowTex, transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI * 0.5;
  shadow.position.y = 0.02;
  g.add(shadow);

  return g;
}

export interface OperatorRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  weaponGroup: THREE.Group;
  visorMesh: THREE.Mesh;
  hpFillMesh: THREE.Mesh;
  hpBarGroup: THREE.Group;
  laserLine?: THREE.Line;
}

export function buildOperatorRig3D(
  role: 'teammate' | 'bot' | EnemyArchetype,
  contactShadowTex: THREE.CanvasTexture
): OperatorRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const isBoss = role === 'boss';
  const scale = isBoss ? 1.35 : role === 'breacher' ? 1.12 : 1.0;
  bodyGroup.scale.setScalar(scale);

  const coatHex =
    role === 'teammate'
      ? 0x0284c7
      : role === 'bot'
        ? 0x0d9488
        : role === 'scout'
          ? 0x334155
          : role === 'breacher'
            ? 0x991b1b
            : role === 'marksman'
              ? 0xe2e8f0
              : 0x7c2d12;

  const visorHex = role === 'teammate' || role === 'bot' ? 0x38bdf8 : isBoss ? 0xf59e0b : 0xef4444;

  const coatMat = new THREE.MeshStandardMaterial({ color: coatHex, roughness: 0.78, metalness: 0.05 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, metalness: 0.05 });
  const armorMat = new THREE.MeshStandardMaterial({ color: 0x26303d, roughness: 0.42, metalness: 0.45 });
  const visorMat = new THREE.MeshStandardMaterial({
    color: visorHex,
    emissive: visorHex,
    emissiveIntensity: 0.9,
    roughness: 0.18,
    metalness: 0.5,
  });
  const gunMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.3, metalness: 0.8 });

  // Contact shadow disc
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3 * scale, 1.3 * scale),
    new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI * 0.5;
  shadow.position.y = 0.025;
  group.add(shadow);

  // Legs
  const legGeo = new THREE.BoxGeometry(0.22, 0.72, 0.24);
  legGeo.translate(0, -0.36, 0);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.14, 0.72, 0);
  bodyGroup.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.14, 0.72, 0);
  bodyGroup.add(rightLeg);

  // Torso parka + tactical plate vest
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 0.34), coatMat);
  torso.position.y = 1.06;
  torso.castShadow = true;
  bodyGroup.add(torso);

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.44, 0.38), armorMat);
  vest.position.y = 1.1;
  bodyGroup.add(vest);

  // Shoulder pauldrons for Breacher / Boss / Teammate
  if (isBoss || role === 'breacher' || role === 'teammate') {
    const padGeo = new THREE.BoxGeometry(0.18, 0.2, 0.32);
    const pl = new THREE.Mesh(padGeo, role === 'teammate' ? visorMat : armorMat);
    pl.position.set(-0.36, 1.28, 0);
    const pr = new THREE.Mesh(padGeo, role === 'teammate' ? visorMat : armorMat);
    pr.position.set(0.36, 1.28, 0);
    bodyGroup.add(pl, pr);
  }

  // Helmet + Visor facing -Z
  const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.38), armorMat);
  helmet.position.y = 1.6;
  helmet.castShadow = true;
  bodyGroup.add(helmet);

  const visorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.08), visorMat);
  visorMesh.position.set(0, 1.61, -0.18);
  bodyGroup.add(visorMesh);

  // Held weapon facing -Z
  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0.24, 1.14, -0.2);
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.56), gunMat);
  receiver.position.z = -0.18;
  const barrelLen = role === 'marksman' ? 0.65 : isBoss ? 0.7 : 0.42;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, barrelLen, 8), gunMat);
  barrel.rotation.x = Math.PI * 0.5;
  barrel.position.set(0, 0.03, -0.42 - barrelLen * 0.5);
  weaponGroup.add(receiver, barrel);
  bodyGroup.add(weaponGroup);

  // Overhead HP Bar
  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.set(0, 2.15 * scale, 0);
  const hpBg = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95 * scale, 0.1),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
  );
  const hpFillGeo = new THREE.PlaneGeometry(0.9 * scale, 0.07);
  const hpColor = role === 'teammate' || role === 'bot' ? 0x38bdf8 : isBoss ? 0xf59e0b : 0xef4444;
  const hpFillMesh = new THREE.Mesh(
    hpFillGeo,
    new THREE.MeshBasicMaterial({ color: hpColor, side: THREE.DoubleSide })
  );
  hpFillMesh.position.z = 0.01;
  hpBarGroup.add(hpBg, hpFillMesh);
  group.add(hpBarGroup);

  // Marksman laser telegraph beam
  let laserLine: THREE.Line | undefined;
  if (role === 'marksman') {
    const lGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0.24, 1.18, -0.7),
      new THREE.Vector3(0.24, 1.18, -42),
    ]);
    const lMat = new THREE.LineBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.85 });
    laserLine = new THREE.Line(lGeo, lMat);
    laserLine.visible = false;
    bodyGroup.add(laserLine);
  }

  return { group, bodyGroup, leftLeg, rightLeg, weaponGroup, visorMesh, hpFillMesh, hpBarGroup, laserLine };
}

export interface ViewmodelRig {
  root: THREE.Group;
  models: Record<WeaponId, THREE.Group>;
  muzzleFlash: THREE.Mesh;
}

export function buildFirstPersonViewmodel3D(): ViewmodelRig {
  const root = new THREE.Group();
  root.position.set(0.28, -0.25, -0.48);

  const gunMetal = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.28, metalness: 0.82 });
  const darkPolymer = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.72, metalness: 0.15 });
  const norrlandOlive = new THREE.MeshStandardMaterial({ color: 0x3f4f3c, roughness: 0.65, metalness: 0.1 });
  const woodStock = new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.74, metalness: 0.05 });
  const opticAmber = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.9, roughness: 0.15 });
  const opticCyan = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 0.9, roughness: 0.15 });

  // 1. AK-5C Norrland Rifle
  const rifle = new THREE.Group();
  const rBody = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.1, 0.44), norrlandOlive);
  const rTop = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.36), gunMetal);
  rTop.position.set(0, 0.065, -0.02);
  const rBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.38, 10), gunMetal);
  rBarrel.rotation.x = Math.PI * 0.5;
  rBarrel.position.set(0, 0.02, -0.38);
  const rMag = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.17, 0.07), darkPolymer);
  rMag.rotation.x = 0.22;
  rMag.position.set(0, -0.11, -0.06);
  const rSight = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.07), darkPolymer);
  rSight.position.set(0, 0.1, 0.04);
  const rDot = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.012), opticAmber);
  rDot.position.set(0, 0.105, 0.04);
  rifle.add(rBody, rTop, rBarrel, rMag, rSight, rDot);

  // 2. Piteå Pump Shotgun
  const shotgun = new THREE.Group();
  const sRec = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.1, 0.36), gunMetal);
  const sBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.48, 10), gunMetal);
  sBarrel.rotation.x = Math.PI * 0.5;
  sBarrel.position.set(0, 0.035, -0.34);
  const sTube = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.42, 10), darkPolymer);
  sTube.rotation.x = Math.PI * 0.5;
  sTube.position.set(0, -0.015, -0.32);
  const sPump = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.065, 0.18), woodStock);
  sPump.position.set(0, -0.02, -0.28);
  const sStock = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.24), woodStock);
  sStock.position.set(0, -0.02, 0.24);
  shotgun.add(sRec, sBarrel, sTube, sPump, sStock);
  shotgun.visible = false;

  // 3. Ksp-90 Precision Carbine
  const marksman = new THREE.Group();
  const mRec = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.095, 0.46), darkPolymer);
  const mBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.58, 10), gunMetal);
  mBarrel.rotation.x = Math.PI * 0.5;
  mBarrel.position.set(0, 0.02, -0.48);
  const mScope = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.24, 12), gunMetal);
  mScope.rotation.x = Math.PI * 0.5;
  mScope.position.set(0, 0.095, -0.04);
  const mLens = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 10), opticCyan);
  mLens.rotation.x = Math.PI * 0.5;
  mLens.position.set(0, 0.095, 0.08);
  marksman.add(mRec, mBarrel, mScope, mLens);
  marksman.visible = false;

  // Muzzle flash star
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.92 });
  const muzzleFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), flashMat);
  muzzleFlash.position.set(0, 0.03, -0.62);
  muzzleFlash.visible = false;

  root.add(rifle, shotgun, marksman, muzzleFlash);

  return {
    root,
    models: { rifle, shotgun, marksman },
    muzzleFlash,
  };
}
