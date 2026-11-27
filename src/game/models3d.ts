import * as THREE from 'three';
import { EnemyArchetype, Obstacle3D, WeaponId } from './types';
import { groundHeightAt } from './world3dData';

export interface ProceduralTextureSet {
  snowAlbedo: THREE.CanvasTexture;
  snowBump: THREE.CanvasTexture;
  timberAlbedo: THREE.CanvasTexture;
  timberBump: THREE.CanvasTexture;
  stoneAlbedo: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  roadAlbedo: THREE.CanvasTexture;
  roadBump: THREE.CanvasTexture;
  iceAlbedo: THREE.CanvasTexture;
  iceBump: THREE.CanvasTexture;
  gunBump: THREE.CanvasTexture;
  contactShadowTex: THREE.CanvasTexture;
  snowFlakeTex: THREE.CanvasTexture;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

export function createProceduralTextures(maxAniso: number): ProceduralTextureSet {
  // 1. Snow albedo + sastrugi drift bump
  const [sc, sctx] = makeCanvas(512);
  sctx.fillStyle = '#e3edf7';
  sctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 6) {
    const wave = Math.sin(y * 0.045) * 10;
    sctx.fillStyle = `rgba(195, 214, 234, ${0.14 + (y % 12 === 0 ? 0.08 : 0)})`;
    sctx.fillRect(0, y, 512, 3);
    sctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    sctx.fillRect((y * 7 + wave) % 512, y, 42, 2);
  }
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const shade = 216 + Math.floor(Math.random() * 38);
    sctx.fillStyle = `rgb(${shade}, ${Math.min(255, shade + 6)}, ${Math.min(255, shade + 12)})`;
    sctx.fillRect(x, y, 2, 2);
  }
  const snowAlbedo = new THREE.CanvasTexture(sc);
  snowAlbedo.colorSpace = THREE.SRGBColorSpace;
  snowAlbedo.wrapS = snowAlbedo.wrapT = THREE.RepeatWrapping;
  snowAlbedo.repeat.set(32, 32);
  snowAlbedo.anisotropy = maxAniso;

  const [sbc, sbctx] = makeCanvas(512);
  sbctx.fillStyle = '#808080';
  sbctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 8) {
    const g = 112 + Math.round(Math.sin(y * 0.06) * 26);
    sbctx.fillStyle = `rgb(${g},${g},${g})`;
    sbctx.fillRect(0, y, 512, 4);
  }
  for (let i = 0; i < 2400; i++) {
    const v = 90 + Math.floor(Math.random() * 75);
    sbctx.fillStyle = `rgb(${v},${v},${v})`;
    sbctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }
  const snowBump = new THREE.CanvasTexture(sbc);
  snowBump.wrapS = snowBump.wrapT = THREE.RepeatWrapping;
  snowBump.repeat.set(32, 32);

  // 2. Falun-red board-and-batten painted timber (albedo + bump)
  const [tc, tctx] = makeCanvas(512);
  const [tbc, tbctx] = makeCanvas(512);
  tctx.fillStyle = '#872921';
  tctx.fillRect(0, 0, 512, 512);
  tbctx.fillStyle = '#909090';
  tbctx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 24) {
    const tone = (x / 24) % 3;
    tctx.fillStyle = tone === 0 ? '#8e2d24' : tone === 1 ? '#7d241c' : '#852820';
    tctx.fillRect(x, 0, 22, 512);
    // Recessed plank seam
    tctx.fillStyle = 'rgba(20, 6, 4, 0.45)';
    tctx.fillRect(x + 21, 0, 3, 512);
    tbctx.fillStyle = '#383838';
    tbctx.fillRect(x + 21, 0, 3, 512);
    // Raised batten highlight
    tctx.fillStyle = 'rgba(255, 220, 200, 0.08)';
    tctx.fillRect(x + 2, 0, 4, 512);
    tbctx.fillStyle = '#c8c8c8';
    tbctx.fillRect(x + 1, 0, 5, 512);
    // Vertical wood grain streaks
    for (let g = 0; g < 8; g++) {
      const gx = x + 3 + Math.random() * 15;
      tctx.fillStyle = 'rgba(40, 12, 8, 0.14)';
      tctx.fillRect(gx, Math.random() * 512, 1.5, 40 + Math.random() * 90);
      tbctx.fillStyle = 'rgba(70, 70, 70, 0.35)';
      tbctx.fillRect(gx, Math.random() * 512, 1.5, 50);
    }
  }
  const timberAlbedo = new THREE.CanvasTexture(tc);
  timberAlbedo.colorSpace = THREE.SRGBColorSpace;
  timberAlbedo.wrapS = timberAlbedo.wrapT = THREE.RepeatWrapping;
  timberAlbedo.anisotropy = maxAniso;

  const timberBump = new THREE.CanvasTexture(tbc);
  timberBump.wrapS = timberBump.wrapT = THREE.RepeatWrapping;

  // 3. Norrbotten granite ashlar masonry (albedo + bump)
  const [stc, stctx] = makeCanvas(512);
  const [stbc, stbctx] = makeCanvas(512);
  stctx.fillStyle = '#3c4552';
  stctx.fillRect(0, 0, 512, 512);
  stbctx.fillStyle = '#303030';
  stbctx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 12; row++) {
    const h = 42;
    const y = row * 43;
    const offset = (row % 2) * 38;
    for (let col = -1; col < 7; col++) {
      const x = col * 78 + offset;
      const base = 66 + ((row * 17 + col * 31) % 28);
      const warm = ((row + col) % 3) * 4;
      stctx.fillStyle = `rgb(${base + warm}, ${base + 4}, ${base + 11})`;
      stctx.fillRect(x + 2, y + 2, 74, h - 3);
      stctx.fillStyle = 'rgba(255,255,255,0.08)';
      stctx.fillRect(x + 2, y + 2, 74, 3);
      const bVal = 135 + ((row * 13 + col * 23) % 45);
      stbctx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      stbctx.fillRect(x + 2, y + 2, 74, h - 3);
    }
  }
  for (let i = 0; i < 1800; i++) {
    stctx.fillStyle = Math.random() < 0.5 ? 'rgba(220,235,250,0.08)' : 'rgba(15,23,42,0.12)';
    stctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }
  const stoneAlbedo = new THREE.CanvasTexture(stc);
  stoneAlbedo.colorSpace = THREE.SRGBColorSpace;
  stoneAlbedo.wrapS = stoneAlbedo.wrapT = THREE.RepeatWrapping;
  stoneAlbedo.anisotropy = maxAniso;

  const stoneBump = new THREE.CanvasTexture(stbc);
  stoneBump.wrapS = stoneBump.wrapT = THREE.RepeatWrapping;

  // 4. Nordic cobblestone & snow-dusted plaza/road (albedo + bump)
  const [rc, rctx] = makeCanvas(512);
  const [rbc, rbctx] = makeCanvas(512);
  rctx.fillStyle = '#333d4a';
  rctx.fillRect(0, 0, 512, 512);
  rbctx.fillStyle = '#2c2c2c';
  rbctx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 16; row++) {
    const y = row * 32;
    const off = (row % 2) * 20;
    for (let col = -1; col < 14; col++) {
      const x = col * 40 + off;
      const v = 54 + ((row * 29 + col * 19) % 24);
      rctx.fillStyle = `rgb(${v}, ${v + 5}, ${v + 12})`;
      rctx.fillRect(x + 2, y + 2, 36, 28);
      const bv = 130 + ((row * 17 + col * 11) % 50);
      rbctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      rbctx.fillRect(x + 2, y + 2, 36, 28);
    }
  }
  // Light frost dusting in mortar
  for (let i = 0; i < 1200; i++) {
    rctx.fillStyle = 'rgba(218, 232, 246, 0.12)';
    rctx.fillRect(Math.random() * 512, Math.random() * 512, 4, 2);
  }
  const roadAlbedo = new THREE.CanvasTexture(rc);
  roadAlbedo.colorSpace = THREE.SRGBColorSpace;
  roadAlbedo.wrapS = roadAlbedo.wrapT = THREE.RepeatWrapping;
  roadAlbedo.repeat.set(6, 22);
  roadAlbedo.anisotropy = maxAniso;

  const roadBump = new THREE.CanvasTexture(rbc);
  roadBump.wrapS = roadBump.wrapT = THREE.RepeatWrapping;
  roadBump.repeat.set(6, 22);

  // 5. Deep cracked Arctic river ice (albedo + bump)
  const [ic, ictx] = makeCanvas(512);
  const [ibc, ibctx] = makeCanvas(512);
  const iceGrad = ictx.createLinearGradient(0, 0, 0, 512);
  iceGrad.addColorStop(0, '#a3c6df');
  iceGrad.addColorStop(0.25, '#6898bd');
  iceGrad.addColorStop(0.5, '#4b7ea6');
  iceGrad.addColorStop(0.75, '#6898bd');
  iceGrad.addColorStop(1, '#a3c6df');
  ictx.fillStyle = iceGrad;
  ictx.fillRect(0, 0, 512, 512);

  ibctx.fillStyle = '#888888';
  ibctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 42; i++) {
    const x1 = Math.random() * 512;
    const y1 = Math.random() * 512;
    const x2 = x1 + (Math.random() - 0.5) * 140;
    const y2 = y1 + (Math.random() - 0.5) * 90;
    ictx.strokeStyle = i % 2 === 0 ? 'rgba(235, 248, 255, 0.42)' : 'rgba(25, 55, 85, 0.28)';
    ictx.lineWidth = 1 + Math.random() * 1.5;
    ictx.beginPath();
    ictx.moveTo(x1, y1);
    ictx.lineTo((x1 + x2) * 0.5 + (Math.random() - 0.5) * 18, (y1 + y2) * 0.5 + (Math.random() - 0.5) * 18);
    ictx.lineTo(x2, y2);
    ictx.stroke();

    ibctx.strokeStyle = '#3a3a3a';
    ibctx.lineWidth = 2;
    ibctx.beginPath();
    ibctx.moveTo(x1, y1);
    ibctx.lineTo(x2, y2);
    ibctx.stroke();
  }
  const iceAlbedo = new THREE.CanvasTexture(ic);
  iceAlbedo.colorSpace = THREE.SRGBColorSpace;
  iceAlbedo.wrapS = iceAlbedo.wrapT = THREE.RepeatWrapping;
  iceAlbedo.repeat.set(16, 1);
  iceAlbedo.anisotropy = maxAniso;

  const iceBump = new THREE.CanvasTexture(ibc);
  iceBump.wrapS = iceBump.wrapT = THREE.RepeatWrapping;
  iceBump.repeat.set(16, 1);

  // 6. Brushed gunmetal micro-bump
  const [gc, gctx] = makeCanvas(256);
  gctx.fillStyle = '#808080';
  gctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const v = 110 + Math.floor(Math.random() * 36);
    gctx.fillStyle = `rgb(${v},${v},${v})`;
    gctx.fillRect(0, y, 256, 1);
  }
  const gunBump = new THREE.CanvasTexture(gc);
  gunBump.wrapS = gunBump.wrapT = THREE.RepeatWrapping;

  // 7. Soft radial contact shadow
  const [cc, cctx] = makeCanvas(128);
  const grad = cctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(8, 14, 22, 0.58)');
  grad.addColorStop(1, 'rgba(8, 14, 22, 0)');
  cctx.fillStyle = grad;
  cctx.fillRect(0, 0, 128, 128);
  const contactShadowTex = new THREE.CanvasTexture(cc);

  // 8. Soft circular snowflake sprite
  const [fc, fctx] = makeCanvas(64);
  const fgrad = fctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  fgrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  fgrad.addColorStop(0.5, 'rgba(235, 246, 255, 0.72)');
  fgrad.addColorStop(1, 'rgba(220, 240, 255, 0)');
  fctx.fillStyle = fgrad;
  fctx.fillRect(0, 0, 64, 64);
  const snowFlakeTex = new THREE.CanvasTexture(fc);

  return {
    snowAlbedo,
    snowBump,
    timberAlbedo,
    timberBump,
    stoneAlbedo,
    stoneBump,
    roadAlbedo,
    roadBump,
    iceAlbedo,
    iceBump,
    gunBump,
    contactShadowTex,
    snowFlakeTex,
  };
}

export function buildAuroraSkyDome(): { mesh: THREE.Mesh; uniforms: { uTime: { value: number } } } {
  const uniforms = { uTime: { value: 0 } };
  const geo = new THREE.SphereGeometry(210, 32, 20);
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vWorldDir;
      uniform float uTime;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, 0.0, 1.0);

        // Sub-arctic twilight sky gradient matching fog horizon (#9fb8cc)
        vec3 horizon = vec3(0.624, 0.722, 0.800);
        vec3 midSky = vec3(0.195, 0.315, 0.455);
        vec3 zenith = vec3(0.045, 0.095, 0.185);
        vec3 sky = mix(horizon, midSky, smoothstep(0.0, 0.28, h));
        sky = mix(sky, zenith, smoothstep(0.24, 0.88, h));

        // Warm Nordic dusk glow behind northern/western horizon
        float duskMask = smoothstep(-0.3, 0.5, -d.z) * (1.0 - smoothstep(0.0, 0.25, h));
        sky += vec3(0.14, 0.08, 0.04) * duskMask;

        // Shimmering Aurora Borealis ribbons in upper north sky
        if (h > 0.08) {
          vec2 uv = d.xz / (d.y + 0.32);
          float w1 = noise(uv * 2.2 + vec2(uTime * 0.05, -uTime * 0.03));
          float w2 = noise(uv * 4.5 - vec2(uTime * 0.08, uTime * 0.04));
          float curtain = smoothstep(0.45, 0.92, sin(uv.x * 3.1 + w1 * 4.2 + uTime * 0.18) * 0.5 + 0.5);
          float auroraFade = smoothstep(0.09, 0.24, h) * (1.0 - smoothstep(0.55, 0.92, h));
          vec3 greenGlow = vec3(0.12, 0.88, 0.62);
          vec3 violetGlow = vec3(0.32, 0.24, 0.78);
          vec3 aurora = mix(greenGlow, violetGlow, w2);
          sky += aurora * curtain * w1 * auroraFade * 0.55;

          // Subtle twilight stars near zenith
          float star = step(0.9965, hash(floor(d.xz * 260.0)));
          sky += vec3(0.85, 0.92, 1.0) * star * smoothstep(0.28, 0.75, h) * 0.55;
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

export function buildCottage3D(o: Obstacle3D, tex: ProceduralTextureSet): THREE.Group {
  const g = new THREE.Group();
  const baseY = groundHeightAt(o.x, o.z);
  g.position.set(o.x, baseY, o.z);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.stoneAlbedo,
    bumpMap: tex.stoneBump,
    bumpScale: 0.08,
    roughness: 0.9,
    metalness: 0.04,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.timberAlbedo,
    bumpMap: tex.timberBump,
    bumpScale: 0.06,
    roughness: 0.76,
    metalness: 0.02,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45, metalness: 0.05 });
  const darkSlateMat = new THREE.MeshStandardMaterial({ color: 0x242c37, roughness: 0.62, metalness: 0.14 });
  const snowRoofMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.snowAlbedo,
    bumpMap: tex.snowBump,
    bumpScale: 0.05,
    roughness: 0.86,
    metalness: 0.0,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.15,
    roughness: 0.12,
    metalness: 0.15,
  });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x5c2319, roughness: 0.7, metalness: 0.05 });

  // 1. Granite plinth foundation
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(o.w + 0.35, 0.48, o.d + 0.35), stoneMat);
  plinth.position.y = 0.24;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  g.add(plinth);

  // 2. Main timber body
  const wallH = o.h - 1.25;
  const body = new THREE.Mesh(new THREE.BoxGeometry(o.w, wallH, o.d), wallMat);
  body.position.y = 0.48 + wallH * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // 3. White corner pilasters + eaves fascia
  const corners: [number, number][] = [
    [-o.w * 0.5 + 0.1, -o.d * 0.5 + 0.1],
    [o.w * 0.5 - 0.1, -o.d * 0.5 + 0.1],
    [-o.w * 0.5 + 0.1, o.d * 0.5 - 0.1],
    [o.w * 0.5 - 0.1, o.d * 0.5 - 0.1],
  ];
  const cornerGeo = new THREE.BoxGeometry(0.28, wallH + 0.06, 0.28);
  for (const [cx, cz] of corners) {
    const trim = new THREE.Mesh(cornerGeo, trimMat);
    trim.position.set(cx, 0.48 + wallH * 0.5, cz);
    g.add(trim);
  }
  const eaves = new THREE.Mesh(new THREE.BoxGeometry(o.w + 0.45, 0.16, o.d + 0.45), trimMat);
  eaves.position.y = 0.48 + wallH + 0.04;
  g.add(eaves);

  // 4. Pitched slate under-roof + thick snow blanket
  const roofShape = new THREE.Shape();
  const halfD = o.d * 0.5 + 0.44;
  roofShape.moveTo(-halfD, 0);
  roofShape.lineTo(0, 1.62);
  roofShape.lineTo(halfD, 0);
  roofShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: o.w + 0.65, bevelEnabled: false });
  roofGeo.center();
  const slateRoof = new THREE.Mesh(roofGeo, darkSlateMat);
  slateRoof.rotation.y = Math.PI * 0.5;
  slateRoof.position.y = 0.48 + wallH + 0.78;
  slateRoof.castShadow = true;
  slateRoof.receiveShadow = true;
  g.add(slateRoof);

  const snowCap = new THREE.Mesh(roofGeo, snowRoofMat);
  snowCap.rotation.y = Math.PI * 0.5;
  snowCap.scale.set(0.98, 0.96, 0.98);
  snowCap.position.y = 0.48 + wallH + 0.88;
  snowCap.castShadow = true;
  g.add(snowCap);

  // 5. Chimney stack + cap
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.55, 0.75), stoneMat);
  chimney.position.set(o.w * 0.22, o.h + 0.38, -o.d * 0.14);
  chimney.castShadow = true;
  const chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.14, 0.9), darkSlateMat);
  chimneyCap.position.set(o.w * 0.22, o.h + 1.15, -o.d * 0.14);
  g.add(chimney, chimneyCap);

  // 6. Front paneled entry door + white surround
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.25, 0.16), trimMat);
  doorFrame.position.set(0, 1.58, o.d * 0.5 + 0.04);
  const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.02, 2.08, 0.18), doorMat);
  doorLeaf.position.set(0, 1.52, o.d * 0.5 + 0.06);
  g.add(doorFrame, doorLeaf);

  // 7. Mullioned glowing windows on front & back walls
  const frameGeo = new THREE.BoxGeometry(1.24, 1.12, 0.12);
  const glassGeo = new THREE.BoxGeometry(1.02, 0.92, 0.15);
  const mullionVGeo = new THREE.BoxGeometry(0.08, 0.94, 0.18);
  const mullionHGeo = new THREE.BoxGeometry(1.04, 0.08, 0.18);
  const winOffsets = [-o.w * 0.3, o.w * 0.3];
  for (const wx of winOffsets) {
    for (const side of [1, -1]) {
      const wz = side * (o.d * 0.5 + 0.02);
      const wf = new THREE.Mesh(frameGeo, trimMat);
      wf.position.set(wx, 1.9, wz);
      const wg = new THREE.Mesh(glassGeo, glassMat);
      wg.position.set(wx, 1.9, wz + side * 0.01);
      const mv = new THREE.Mesh(mullionVGeo, trimMat);
      mv.position.set(wx, 1.9, wz + side * 0.02);
      const mh = new THREE.Mesh(mullionHGeo, trimMat);
      mh.position.set(wx, 1.9, wz + side * 0.02);
      g.add(wf, wg, mv, mh);
    }
  }

  return g;
}

export function buildChurch3D(
  nave: Obstacle3D,
  tower: Obstacle3D,
  tex: ProceduralTextureSet,
  enablePointLights = true
): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.stoneAlbedo,
    bumpMap: tex.stoneBump,
    bumpScale: 0.1,
    roughness: 0.85,
    metalness: 0.05,
  });
  const redWoodMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.timberAlbedo,
    bumpMap: tex.timberBump,
    bumpScale: 0.06,
    roughness: 0.72,
    metalness: 0.04,
  });
  const copperMat = new THREE.MeshStandardMaterial({ color: 0x3b6e66, roughness: 0.42, metalness: 0.45 });
  const slateRoofMat = new THREE.MeshStandardMaterial({ color: 0x26303d, roughness: 0.5, metalness: 0.22 });
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.snowAlbedo,
    bumpMap: tex.snowBump,
    bumpScale: 0.05,
    roughness: 0.86,
  });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.2, metalness: 0.9 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.35 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.35,
    roughness: 0.12,
  });

  // 1. Stone Nave + Plinth + Stepped Buttresses
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(nave.w + 0.8, 0.55, nave.d + 0.8), stoneMat);
  plinth.position.set(nave.x, 0.275, nave.z);
  plinth.receiveShadow = true;
  g.add(plinth);

  const naveBody = new THREE.Mesh(new THREE.BoxGeometry(nave.w, nave.h - 1.9, nave.d), stoneMat);
  naveBody.position.set(nave.x, 0.45 + (nave.h - 1.9) * 0.5, nave.z);
  naveBody.castShadow = true;
  naveBody.receiveShadow = true;
  g.add(naveBody);

  // Buttresses along south & north facade
  const buttressGeo = new THREE.BoxGeometry(0.65, nave.h - 2.3, 0.7);
  for (const bx of [-nave.w * 0.46, -nave.w * 0.16, nave.w * 0.16, nave.w * 0.46]) {
    const bf = new THREE.Mesh(buttressGeo, stoneMat);
    bf.position.set(nave.x + bx, (nave.h - 2.3) * 0.5 + 0.3, nave.z + nave.d * 0.5 + 0.12);
    bf.castShadow = true;
    g.add(bf);
  }

  // 2. Nave Pitched Roof + Snow cap
  const shape = new THREE.Shape();
  shape.moveTo(-nave.d * 0.56, 0);
  shape.lineTo(0, 2.75);
  shape.lineTo(nave.d * 0.56, 0);
  shape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: nave.w + 0.9, bevelEnabled: false });
  roofGeo.center();
  const naveRoof = new THREE.Mesh(roofGeo, slateRoofMat);
  naveRoof.rotation.y = Math.PI * 0.5;
  naveRoof.position.set(nave.x, nave.h - 0.55, nave.z);
  naveRoof.castShadow = true;
  const naveSnow = new THREE.Mesh(roofGeo, snowMat);
  naveSnow.rotation.y = Math.PI * 0.5;
  naveSnow.scale.set(0.98, 0.96, 0.98);
  naveSnow.position.set(nave.x, nave.h - 0.42, nave.z);
  g.add(naveRoof, naveSnow);

  // 3. Recessed timber portal + flanking warm entry lanterns
  const portalArch = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.6, 0.75), stoneMat);
  portalArch.position.set(nave.x, 1.8, nave.z + nave.d * 0.5 + 0.18);
  const portalDoor = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.95, 0.85), redWoodMat);
  portalDoor.position.set(nave.x, 1.5, nave.z + nave.d * 0.5 + 0.2);
  g.add(portalArch, portalDoor);

  for (const side of [-1, 1]) {
    const lx = nave.x + side * 2.1;
    const lz = nave.z + nave.d * 0.5 + 0.65;
    const lanternGlass = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.36, 0.26), glowMat);
    lanternGlass.position.set(lx, 2.55, lz);
    const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.22, 4), trimMat);
    lanternCap.rotation.y = Math.PI * 0.25;
    lanternCap.position.set(lx, 2.82, lz);
    g.add(lanternGlass, lanternCap);
  }
  if (enablePointLights) {
    const porchLight = new THREE.PointLight(0xffb347, 5.5, 16, 1.8);
    porchLight.position.set(nave.x, 2.8, nave.z + nave.d * 0.5 + 1.4);
    g.add(porchLight);
  }

  // Tall gothic stained-glass windows with dark mullions
  for (const wx of [-4.4, 4.4]) {
    const wFrame = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.25, 0.16), trimMat);
    wFrame.position.set(nave.x + wx, 2.75, nave.z + nave.d * 0.5 + 0.04);
    const wGlass = new THREE.Mesh(new THREE.BoxGeometry(0.98, 2.02, 0.18), glowMat);
    wGlass.position.set(nave.x + wx, 2.75, nave.z + nave.d * 0.5 + 0.06);
    const wMullion = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.04, 0.2), trimMat);
    wMullion.position.set(nave.x + wx, 2.75, nave.z + nave.d * 0.5 + 0.08);
    g.add(wFrame, wGlass, wMullion);
  }

  // 4. Bell Tower Base + Red Timber Belfry + Copper Spire + Gold Cross
  const towerBase = new THREE.Mesh(new THREE.BoxGeometry(tower.w, 6.4, tower.d), stoneMat);
  towerBase.position.set(tower.x, 3.2, tower.z);
  towerBase.castShadow = true;
  towerBase.receiveShadow = true;
  g.add(towerBase);

  const belfry = new THREE.Mesh(new THREE.BoxGeometry(tower.w * 0.84, 2.8, tower.d * 0.84), redWoodMat);
  belfry.position.set(tower.x, 7.8, tower.z);
  belfry.castShadow = true;
  g.add(belfry);

  // Louvered sound openings & tower clock face facing south toward Öjebyn Torg
  const clockDial = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.12, 16), trimMat);
  clockDial.rotation.x = Math.PI * 0.5;
  clockDial.position.set(tower.x, 5.2, tower.z + tower.d * 0.5 + 0.06);
  const clockFace = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.14, 16), glowMat);
  clockFace.rotation.x = Math.PI * 0.5;
  clockFace.position.set(tower.x, 5.2, tower.z + tower.d * 0.5 + 0.07);
  g.add(clockDial, clockFace);

  const spire = new THREE.Mesh(new THREE.ConeGeometry(tower.w * 0.54, 4.6, 4), copperMat);
  spire.rotation.y = Math.PI * 0.25;
  spire.position.set(tower.x, 11.4, tower.z);
  spire.castShadow = true;
  g.add(spire);

  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.35, 0.18), goldMat);
  crossV.position.set(tower.x, 14.1, tower.z);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.18, 0.18), goldMat);
  crossH.position.set(tower.x, 14.3, tower.z);
  g.add(crossV, crossH);

  return g;
}

export function buildStreetLamps3D(enableLights: boolean): THREE.Group {
  const g = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.78 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.6,
    roughness: 0.15,
  });

  const positions: [number, number][] = [
    [-5.2, -10.5],
    [5.2, -10.5],
    [-5.2, 11.5],
    [5.2, 11.5],
    [-4.3, 24.5],
    [4.3, 37.5],
  ];

  const postGeo = new THREE.CylinderGeometry(0.08, 0.13, 3.8, 8);
  const baseGeo = new THREE.CylinderGeometry(0.22, 0.3, 0.45, 8);
  const armGeo = new THREE.BoxGeometry(0.55, 0.08, 0.08);
  const headGeo = new THREE.CylinderGeometry(0.24, 0.16, 0.38, 6);

  positions.forEach(([lx, lz], idx) => {
    const by = groundHeightAt(lx, lz);
    const lamp = new THREE.Group();
    lamp.position.set(lx, by, lz);

    const base = new THREE.Mesh(baseGeo, ironMat);
    base.position.y = 0.225;
    const post = new THREE.Mesh(postGeo, ironMat);
    post.position.y = 2.1;
    post.castShadow = true;
    const arm = new THREE.Mesh(armGeo, ironMat);
    const dir = lx < 0 ? 1 : -1;
    arm.position.set(dir * 0.24, 3.9, 0);
    const glass = new THREE.Mesh(headGeo, bulbMat);
    glass.position.set(dir * 0.45, 3.68, 0);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.2, 6), ironMat);
    cap.position.set(dir * 0.45, 3.96, 0);
    lamp.add(base, post, arm, glass, cap);

    // Cap active PointLights at 4 across Torg & Gamla Bron for optimal GPU budget
    if (enableLights && idx < 4) {
      const pt = new THREE.PointLight(0xffb85c, 4.2, 18, 1.8);
      pt.position.set(dir * 0.45, 3.55, 0);
      lamp.add(pt);
    }
    g.add(lamp);
  });

  return g;
}

export function buildObstacleProp3D(o: Obstacle3D, tex: ProceduralTextureSet): THREE.Group {
  const g = new THREE.Group();
  const baseY = groundHeightAt(o.x, o.z);
  g.position.set(o.x, baseY, o.z);

  if (o.kind === 'timber') {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0xb98b5b, bumpMap: tex.timberBump, bumpScale: 0.05, roughness: 0.82, metalness: 0.02 });
    const endGrainMat = new THREE.MeshStandardMaterial({ color: 0xd9b384, roughness: 0.88 });
    const strapMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.78 });
    const rows = 3;
    const cols = o.w > o.d ? 4 : 2;
    const logLen = Math.max(o.w, o.d);
    const logGeo = new THREE.CylinderGeometry(0.36, 0.36, logLen, 12);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const log = new THREE.Mesh(logGeo, [woodMat, endGrainMat, endGrainMat]);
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
    strap.scale.set(o.w >= o.d ? 0.05 : 1, 1, o.w >= o.d ? 1 : 0.05);
    strap.position.y = o.h * 0.42;
    g.add(strap);
  } else if (o.kind === 'sandbag') {
    const bagMat = new THREE.MeshStandardMaterial({ color: 0x7c7258, bumpMap: tex.stoneBump, bumpScale: 0.04, roughness: 0.92, metalness: 0.0 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xe3edf7, roughness: 0.88, metalness: 0.0 });
    const count = Math.max(3, Math.round(o.w / 1.0));
    const bagGeo = new THREE.BoxGeometry(o.w / count - 0.06, 0.5, o.d);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < count; c++) {
        const bag = new THREE.Mesh(bagGeo, bagMat);
        bag.position.set(-o.w * 0.5 + ((c + 0.5) * o.w) / count, 0.25 + r * 0.48, (r % 2) * 0.04);
        bag.castShadow = true;
        bag.receiveShadow = true;
        g.add(bag);
      }
    }
    const snowDust = new THREE.Mesh(new THREE.BoxGeometry(o.w * 0.92, 0.12, o.d * 0.78), capMat);
    snowDust.position.y = 1.04;
    g.add(snowDust);
  } else if (o.kind === 'bridge_rail') {
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex.stoneAlbedo, bumpMap: tex.stoneBump, bumpScale: 0.06, roughness: 0.82 });
    const woodRailMat = new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.74, metalness: 0.05 });
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(o.w * 0.7, 0.18, o.d), woodRailMat);
    railTop.position.y = o.h - 0.05;
    railTop.castShadow = true;
    g.add(railTop);
    for (let pz = -o.d * 0.46; pz <= o.d * 0.48; pz += 3.8) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(o.w, o.h + 0.15, 0.55), stoneMat);
      post.position.set(0, o.h * 0.5, pz);
      post.castShadow = true;
      g.add(post);
    }
  }

  return g;
}

export function buildSpruceInstancedGroups(spruces: Obstacle3D[]): THREE.Group {
  const group = new THREE.Group();
  const count = spruces.length;
  if (count === 0) return group;

  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.38, 2.3, 10);
  trunkGeo.translate(0, 1.15, 0);
  const cone1Geo = new THREE.ConeGeometry(2.3, 3.2, 12);
  cone1Geo.translate(0, 2.8, 0);
  const cone2Geo = new THREE.ConeGeometry(1.8, 2.9, 12);
  cone2Geo.translate(0, 4.4, 0);
  const cone3Geo = new THREE.ConeGeometry(1.3, 2.5, 12);
  cone3Geo.translate(0, 5.8, 0);
  const snowConeGeo = new THREE.ConeGeometry(0.9, 1.85, 12);
  snowConeGeo.translate(0, 7.0, 0);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x452f21, roughness: 0.94, metalness: 0.0 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.0 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xe8f1fa, roughness: 0.88, metalness: 0.0 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const c1 = new THREE.InstancedMesh(cone1Geo, pineMat, count);
  const c2 = new THREE.InstancedMesh(cone2Geo, pineMat, count);
  const c3 = new THREE.InstancedMesh(cone3Geo, pineMat, count);
  const snowCaps = new THREE.InstancedMesh(snowConeGeo, snowMat, count);

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  spruces.forEach((sp, i) => {
    const scale = 0.86 + ((i * 37) % 30) * 0.01;
    const baseY = groundHeightAt(sp.x, sp.z);
    dummy.position.set(sp.x, baseY, sp.z);
    dummy.rotation.set(0, (i * 1.7) % (Math.PI * 2), 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();

    trunks.setMatrixAt(i, dummy.matrix);
    c1.setMatrixAt(i, dummy.matrix);
    c2.setMatrixAt(i, dummy.matrix);
    c3.setMatrixAt(i, dummy.matrix);
    snowCaps.setMatrixAt(i, dummy.matrix);

    const gVal = 0.2 + ((i * 19) % 10) * 0.014;
    tint.setRGB(0.08, gVal, 0.14);
    c1.setColorAt(i, tint);
    c2.setColorAt(i, tint);
    c3.setColorAt(i, tint);
  });

  [trunks, c1, c2, c3, snowCaps].forEach((m) => {
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  });
  if (c1.instanceColor) c1.instanceColor.needsUpdate = true;
  if (c2.instanceColor) c2.instanceColor.needsUpdate = true;
  if (c3.instanceColor) c3.instanceColor.needsUpdate = true;

  return group;
}

export function buildSnowbanksInstanced(tex: ProceduralTextureSet): THREE.InstancedMesh {
  const spots: [number, number, number][] = [
    [-12, -28, 2.2], [15, -28, 2.0], [-45, -28, 2.8], [46, -24, 2.5],
    [-46, 22, 2.6], [46, 22, 2.4], [-22, 22, 2.1], [22, 22, 2.3],
    [-18, 39.5, 2.5], [18, 39.5, 2.5], [-38, 39.5, 2.8], [38, 39.5, 2.8],
    [-55, -2, 3.0], [55, -2, 3.0], [-55, 16, 2.8], [55, 16, 2.8],
    [-11, 21, 1.5], [11, 21, 1.5], [-6, -15, 1.4], [14, -15, 1.6],
  ];

  const geo = new THREE.DodecahedronGeometry(1.0, 1);
  geo.scale(1.6, 0.55, 1.2);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.snowAlbedo,
    bumpMap: tex.snowBump,
    bumpScale: 0.06,
    roughness: 0.88,
  });

  const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
  const dummy = new THREE.Object3D();
  spots.forEach(([x, z, s], i) => {
    dummy.position.set(x, groundHeightAt(x, z) - 0.12, z);
    dummy.rotation.set(0, i * 1.1, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.receiveShadow = true;
  return mesh;
}

export function buildCrate3D(tex: ProceduralTextureSet): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x334155, bumpMap: tex.gunBump, bumpScale: 0.04, roughness: 0.55, metalness: 0.35 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.7, roughness: 0.25, metalness: 0.55 });
  const lidMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.4 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.86, 0.96), baseMat);
  body.position.y = 0.43;
  body.castShadow = true;
  g.add(body);

  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.16, 1.04), lidMat);
  lid.position.y = 0.92;
  g.add(lid);

  const claspL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.08), trimMat);
  claspL.position.set(-0.36, 0.78, 0.5);
  const claspR = claspL.clone();
  claspR.position.x = 0.36;
  g.add(claspL, claspR);

  const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.26), trimMat);
  beacon.position.y = 1.04;
  g.add(beacon);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.0, 1.6),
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
  const scale = isBoss ? 1.42 : role === 'breacher' ? 1.14 : 1.0;
  bodyGroup.scale.setScalar(scale);

  const coatHex =
    role === 'teammate'
      ? 0x0369a1
      : role === 'bot'
        ? 0x0f766e
        : role === 'scout'
          ? 0x334155
          : role === 'breacher'
            ? 0x881337
            : role === 'marksman'
              ? 0xdbeafe
              : 0x7c2d12;

  const visorHex = role === 'teammate' || role === 'bot' ? 0x38bdf8 : isBoss ? 0xf59e0b : 0xef4444;

  const coatMat = new THREE.MeshStandardMaterial({ color: coatHex, roughness: 0.78, metalness: 0.06 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, metalness: 0.05 });
  const armorMat = new THREE.MeshStandardMaterial({ color: 0x26303d, roughness: 0.36, metalness: 0.58 });
  const visorMat = new THREE.MeshStandardMaterial({
    color: visorHex,
    emissive: visorHex,
    emissiveIntensity: 1.15,
    roughness: 0.14,
    metalness: 0.5,
  });
  const gunMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.25, metalness: 0.85 });

  // Contact shadow disc
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.4 * scale, 1.4 * scale),
    new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI * 0.5;
  shadow.position.y = 0.025;
  group.add(shadow);

  // Legs + tactical knee pads
  const legGeo = new THREE.BoxGeometry(0.22, 0.72, 0.24);
  legGeo.translate(0, -0.36, 0);
  const padKneeGeo = new THREE.BoxGeometry(0.24, 0.14, 0.08);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.14, 0.72, 0);
  const lk = new THREE.Mesh(padKneeGeo, armorMat);
  lk.position.set(0, -0.32, -0.12);
  leftLeg.add(lk);
  bodyGroup.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.14, 0.72, 0);
  const rk = new THREE.Mesh(padKneeGeo, armorMat);
  rk.position.set(0, -0.32, -0.12);
  rightLeg.add(rk);
  bodyGroup.add(rightLeg);

  // Torso parka + chest plate + rear tactical pack
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 0.34), coatMat);
  torso.position.y = 1.06;
  torso.castShadow = true;
  bodyGroup.add(torso);

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.44, 0.38), armorMat);
  vest.position.y = 1.1;
  bodyGroup.add(vest);

  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.22), isBoss ? visorMat : armorMat);
  pack.position.set(0, 1.12, 0.26);
  bodyGroup.add(pack);

  if (role === 'teammate' || role === 'bot' || isBoss) {
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.45, 6), gunMat);
    antenna.position.set(-0.14, 1.56, 0.28);
    bodyGroup.add(antenna);
  }

  // Articulated arms
  const armGeo = new THREE.BoxGeometry(0.16, 0.56, 0.18);
  const leftArm = new THREE.Mesh(armGeo, coatMat);
  leftArm.position.set(-0.36, 1.08, -0.08);
  leftArm.rotation.x = 0.55;
  const rightArm = new THREE.Mesh(armGeo, coatMat);
  rightArm.position.set(0.34, 1.08, -0.12);
  rightArm.rotation.x = 0.85;
  bodyGroup.add(leftArm, rightArm);

  // Shoulder pauldrons
  const padGeo = new THREE.BoxGeometry(0.2, 0.2, 0.32);
  const pl = new THREE.Mesh(padGeo, isBoss || role === 'teammate' ? visorMat : armorMat);
  pl.position.set(-0.37, 1.32, 0);
  const pr = new THREE.Mesh(padGeo, isBoss || role === 'teammate' ? visorMat : armorMat);
  pr.position.set(0.37, 1.32, 0);
  bodyGroup.add(pl, pr);

  // Helmet + NVG mount + Visor facing -Z
  const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.34, 0.39), armorMat);
  helmet.position.y = 1.6;
  helmet.castShadow = true;
  bodyGroup.add(helmet);

  const visorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.11, 0.08), visorMat);
  visorMesh.position.set(0, 1.61, -0.19);
  bodyGroup.add(visorMesh);

  // Held weapon facing -Z
  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0.24, 1.14, -0.2);
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.58), gunMat);
  receiver.position.z = -0.18;
  const barrelLen = role === 'marksman' ? 0.68 : isBoss ? 0.74 : 0.44;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, barrelLen, 8), gunMat);
  barrel.rotation.x = Math.PI * 0.5;
  barrel.position.set(0, 0.03, -0.44 - barrelLen * 0.5);
  weaponGroup.add(receiver, barrel);
  bodyGroup.add(weaponGroup);

  // Overhead HP Bar
  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.set(0, 2.2 * scale, 0);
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

  let laserLine: THREE.Line | undefined;
  if (role === 'marksman') {
    const lGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0.24, 1.18, -0.7),
      new THREE.Vector3(0.24, 1.18, -42),
    ]);
    const lMat = new THREE.LineBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.9 });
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
  muzzleLight: THREE.PointLight;
  shotgunPump: THREE.Mesh;
}

export function buildFirstPersonViewmodel3D(gunBump?: THREE.CanvasTexture): ViewmodelRig {
  const root = new THREE.Group();
  root.position.set(0.27, -0.24, -0.46);

  const gunMetal = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    bumpMap: gunBump,
    bumpScale: 0.015,
    roughness: 0.24,
    metalness: 0.88,
  });
  const chromeSteel = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.2, metalness: 0.92 });
  const darkPolymer = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.72, metalness: 0.16 });
  const norrlandOlive = new THREE.MeshStandardMaterial({ color: 0x3b4d38, roughness: 0.58, metalness: 0.14 });
  const woodStock = new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.68, metalness: 0.04 });
  const opticAmber = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.25, roughness: 0.12 });
  const opticCyan = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 1.25, roughness: 0.12 });

  // 1. AK-5C Norrland Rifle (11-part Nordic service rifle)
  const rifle = new THREE.Group();
  const rBody = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.095, 0.42), norrlandOlive);
  const rUpper = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.046, 0.38), gunMetal);
  rUpper.position.set(0, 0.064, -0.02);
  const rHandguard = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.078, 0.24), norrlandOlive);
  rHandguard.position.set(0, 0.015, -0.26);
  const rRail = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.016, 0.34), chromeSteel);
  rRail.position.set(0, 0.092, -0.04);
  const rBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.36, 12), gunMetal);
  rBarrel.rotation.x = Math.PI * 0.5;
  rBarrel.position.set(0, 0.028, -0.44);
  const rBrake = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.019, 0.075, 10), chromeSteel);
  rBrake.rotation.x = Math.PI * 0.5;
  rBrake.position.set(0, 0.028, -0.62);
  const rMag = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.18, 0.068), darkPolymer);
  rMag.rotation.x = 0.24;
  rMag.position.set(0, -0.115, -0.06);
  const rGrip = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.13, 0.055), darkPolymer);
  rGrip.rotation.x = -0.28;
  rGrip.position.set(0, -0.085, 0.11);
  const rHolosight = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.048, 0.095), darkPolymer);
  rHolosight.position.set(0, 0.122, 0.01);
  const rDot = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.014), opticAmber);
  rDot.position.set(0, 0.124, 0.02);
  const rCharge = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.018, 0.022), chromeSteel);
  rCharge.position.set(-0.045, 0.065, -0.04);
  rifle.add(rBody, rUpper, rHandguard, rRail, rBarrel, rBrake, rMag, rGrip, rHolosight, rDot, rCharge);

  // 2. Piteå Pump Shotgun (9-part tactical walnut & steel shotgun)
  const shotgun = new THREE.Group();
  const sRec = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.098, 0.36), gunMetal);
  const sPort = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.036, 0.09), chromeSteel);
  sPort.position.set(-0.042, 0.02, -0.04);
  const sBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.025, 0.52, 12), gunMetal);
  sBarrel.rotation.x = Math.PI * 0.5;
  sBarrel.position.set(0, 0.036, -0.36);
  const sRib = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.015, 0.46), chromeSteel);
  sRib.position.set(0, 0.062, -0.35);
  const sTube = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.46, 12), darkPolymer);
  sTube.rotation.x = Math.PI * 0.5;
  sTube.position.set(0, -0.014, -0.34);
  const shotgunPump = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.064, 0.2), woodStock);
  shotgunPump.position.set(0, -0.018, -0.28);
  const sStock = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.092, 0.25), woodStock);
  sStock.position.set(0, -0.022, 0.24);
  const sBead = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), opticAmber);
  sBead.position.set(0, 0.074, -0.59);
  shotgun.add(sRec, sPort, sBarrel, sRib, sTube, shotgunPump, sStock, sBead);
  shotgun.visible = false;

  // 3. Ksp-90 Precision Carbine (10-part marksman rifle with scope & bipod)
  const marksman = new THREE.Group();
  const mRec = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.092, 0.48), darkPolymer);
  const mChassis = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.065, 0.34), gunMetal);
  mChassis.position.set(0, 0.02, -0.26);
  const mBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.019, 0.6, 12), chromeSteel);
  mBarrel.rotation.x = Math.PI * 0.5;
  mBarrel.position.set(0, 0.026, -0.52);
  const mBrake = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.032, 0.075), gunMetal);
  mBrake.position.set(0, 0.026, -0.82);
  const mScope = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.28, 14), gunMetal);
  mScope.rotation.x = Math.PI * 0.5;
  mScope.position.set(0, 0.098, -0.05);
  const mTurret = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.032, 10), chromeSteel);
  mTurret.position.set(0, 0.132, -0.05);
  const mLens = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 12), opticCyan);
  mLens.rotation.x = Math.PI * 0.5;
  mLens.position.set(0, 0.098, 0.09);
  const mBipodL = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 6), chromeSteel);
  mBipodL.rotation.x = Math.PI * 0.5;
  mBipodL.position.set(-0.038, -0.028, -0.44);
  const mBipodR = mBipodL.clone();
  mBipodR.position.x = 0.038;
  marksman.add(mRec, mChassis, mBarrel, mBrake, mScope, mTurret, mLens, mBipodL, mBipodR);
  marksman.visible = false;

  // Muzzle flash star + dynamic muzzle light
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.94 });
  const muzzleFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), flashMat);
  muzzleFlash.position.set(0, 0.032, -0.68);
  muzzleFlash.visible = false;

  const muzzleLight = new THREE.PointLight(0xffb84d, 0, 14, 1.8);
  muzzleLight.position.set(0, 0.06, -0.7);

  root.add(rifle, shotgun, marksman, muzzleFlash, muzzleLight);

  return {
    root,
    models: { rifle, shotgun, marksman },
    muzzleFlash,
    muzzleLight,
    shotgunPump,
  };
}
