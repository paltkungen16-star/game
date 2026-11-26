import { Obstacle3D, ZoneRegion3D } from './types';

export const ARENA_HALF_W = 66;
export const ARENA_HALF_D = 54;
export const WORLD_OUTER_HALF = 135;

export const PLAYER_SPAWN_POSITIONS: [number, number, number][] = [
  [0, 0, 5.5],
  [3.2, 0, 6.2],
  [-3.2, 0, 6.2],
  [0, 0, 8.5],
];

export interface World3DLayout {
  obstacles: Obstacle3D[];
  regions: ZoneRegion3D[];
  crateSpots: [number, number][];
}

export function groundHeightAt(x: number, z: number): number {
  // Gamla Bron bridge deck spans z in [22.5, 39.5], x in [-4.5, 4.5]
  if (Math.abs(x) <= 4.5 && z >= 22.5 && z <= 39.5) {
    const t = (z - 22.5) / 17;
    return Math.sin(t * Math.PI) * 0.45 + 0.15;
  }
  // Frozen Piteälven riverbed z in [23.5, 38.5]
  if (z >= 23.5 && z <= 38.5) {
    const edge = Math.min(z - 23.5, 38.5 - z);
    const depth = Math.min(1, edge / 2.2) * 0.35;
    return -depth;
  }
  // Outer snow hills beyond playable perimeter
  const r = Math.max(Math.abs(x) - ARENA_HALF_W, Math.abs(z) - ARENA_HALF_D, 0);
  if (r > 0) {
    const hill = Math.min(8.5, r * 0.14) + Math.sin(x * 0.08) * Math.cos(z * 0.08) * 1.4;
    return Math.max(0, hill);
  }
  return 0;
}

export function isPointOnIce3D(x: number, z: number): boolean {
  if (Math.abs(x) <= 4.5 && z >= 22.5 && z <= 39.5) return false; // Bridge deck
  return z >= 23.5 && z <= 38.5;
}

export function createOjebyn3DLayout(): World3DLayout {
  const regions: ZoneRegion3D[] = [
    { id: 'river', x: 0, z: 31, w: 220, d: 15, kind: 'ice', label: 'Piteälven Ice' },
    { id: 'bridge', x: 0, z: 31, w: 9, d: 17, kind: 'bridge', label: 'Gamla Bron' },
    { id: 'road-ns', x: 0, z: 0, w: 8.2, d: 120, kind: 'road' },
    { id: 'road-ew', x: 0, z: 0, w: 140, d: 7.4, kind: 'road' },
    { id: 'plaza-torg', x: 0, z: 0, w: 22, d: 20, kind: 'plaza', label: 'Öjebyn Torg' },
    { id: 'plaza-kyrkstad', x: -29, z: -12, w: 30, d: 26, kind: 'plaza', label: 'Kyrkstaden' },
  ];

  const obstacles: Obstacle3D[] = [
    // === ÖJEBYYN KYRKA & BELL TOWER (North of Spawn — iconic skyline silhouette) ===
    { id: 'church-nave', x: 0, z: -23, w: 14, d: 9.5, h: 6.2, kind: 'church', label: 'Öjebyn Kyrka', blocksSight: true, blocksBullets: true },
    { id: 'church-tower', x: 9.2, z: -23, w: 4.6, d: 4.8, h: 11.5, kind: 'tower', blocksSight: true, blocksBullets: true },

    // === KYRKSTADEN: Falun-red traditional church cottages (West) ===
    { id: 'cot-1', x: -38, z: -22, w: 8.4, d: 5.8, h: 4.2, kind: 'cottage', label: 'Kyrkstuga', blocksSight: true, blocksBullets: true },
    { id: 'cot-2', x: -25, z: -22, w: 8.6, d: 5.8, h: 4.2, kind: 'cottage', blocksSight: true, blocksBullets: true },
    { id: 'cot-3', x: -38, z: -10, w: 8.4, d: 5.8, h: 4.2, kind: 'cottage', blocksSight: true, blocksBullets: true },
    { id: 'cot-4', x: -24, z: -10, w: 8.2, d: 5.8, h: 4.2, kind: 'cottage', blocksSight: true, blocksBullets: true },
    { id: 'cot-5', x: -33, z: 11, w: 9.0, d: 6.0, h: 4.4, kind: 'cottage', label: 'Paltstuga', blocksSight: true, blocksBullets: true },
    { id: 'cot-6', x: -19, z: 13, w: 7.6, d: 5.4, h: 4.0, kind: 'cottage', blocksSight: true, blocksBullets: true },

    // === TIMMERUPPLAG / SAWMILL (East) ===
    { id: 'cot-7', x: 30, z: -14, w: 10.0, d: 6.4, h: 4.6, kind: 'cottage', label: 'Sågverk', blocksSight: true, blocksBullets: true },
    { id: 'tim-1', x: 21, z: -24, w: 8.8, d: 3.4, h: 2.3, kind: 'timber', blocksSight: true, blocksBullets: true },
    { id: 'tim-2', x: 35, z: -25, w: 3.6, d: 8.4, h: 2.3, kind: 'timber', blocksSight: true, blocksBullets: true },
    { id: 'tim-3', x: 23, z: 10, w: 8.4, d: 3.4, h: 2.2, kind: 'timber', blocksSight: true, blocksBullets: true },
    { id: 'tim-4', x: 38, z: 9, w: 8.0, d: 3.4, h: 2.2, kind: 'timber', blocksSight: true, blocksBullets: true },

    // === ÖJEBYYN TORG TACTICAL SANDBAGS (Clear sightlines from spawn) ===
    { id: 'sand-nw', x: -9, z: -7.5, w: 5.2, d: 1.4, h: 1.15, kind: 'sandbag', blocksSight: false, blocksBullets: true },
    { id: 'sand-ne', x: 9, z: -7.5, w: 5.2, d: 1.4, h: 1.15, kind: 'sandbag', blocksSight: false, blocksBullets: true },
    { id: 'sand-sw', x: -9, z: 9.5, w: 5.2, d: 1.4, h: 1.15, kind: 'sandbag', blocksSight: false, blocksBullets: true },
    { id: 'sand-se', x: 9, z: 9.5, w: 5.2, d: 1.4, h: 1.15, kind: 'sandbag', blocksSight: false, blocksBullets: true },
    { id: 'sand-west', x: -24, z: 17, w: 5.8, d: 1.4, h: 1.15, kind: 'sandbag', blocksSight: false, blocksBullets: true },
    { id: 'sand-east', x: 22, z: 17, w: 5.8, d: 1.4, h: 1.15, kind: 'sandbag', blocksSight: false, blocksBullets: true },

    // === GAMLA BRON BRIDGE RAILS ===
    { id: 'rail-l', x: -4.4, z: 31, w: 0.6, d: 16.5, h: 1.1, kind: 'bridge_rail', blocksSight: false, blocksBullets: true },
    { id: 'rail-r', x: 4.4, z: 31, w: 0.6, d: 16.5, h: 1.1, kind: 'bridge_rail', blocksSight: false, blocksBullets: true },

    // === SOUTH BANK OUTPOST (South of Piteälven) ===
    { id: 'cot-8', x: -16, z: 46, w: 8.8, d: 5.8, h: 4.2, kind: 'cottage', label: 'Båthus', blocksSight: true, blocksBullets: true },
    { id: 'cot-9', x: 16, z: 46, w: 8.8, d: 5.8, h: 4.2, kind: 'cottage', blocksSight: true, blocksBullets: true },
    { id: 'sand-south', x: 0, z: 43, w: 6.4, d: 1.4, h: 1.15, kind: 'sandbag', blocksSight: false, blocksBullets: true },
  ];

  // Natural Nordic spruce groves framing outer perimeter and forest pockets
  const spruceCoords: [number, number][] = [
    [-52, -36], [-48, -18], [-51, 2], [-49, 18], [-44, 44],
    [-16, -38], [16, -38], [26, -36], [48, -32], [52, -12],
    [51, 6], [49, 20], [45, 44], [32, 46], [-32, 46],
    [-14, -14], [17, -14], [-13, 18], [14, 18], [28, -2],
    [-46, -42], [-28, -44], [0, -45], [28, -44], [46, -42],
    [-56, -8], [-56, 12], [56, -8], [56, 12], [54, -26],
    [-54, -26], [-20, 49], [20, 49], [0, 50],
  ];

  spruceCoords.forEach(([sx, sz], i) => {
    obstacles.push({
      id: `spruce-${i}`,
      x: sx,
      z: sz,
      w: 2.2,
      d: 2.2,
      h: 7.5,
      radius: 1.1,
      kind: 'spruce',
      blocksSight: true,
      blocksBullets: true,
    });
  });

  const crateSpots: [number, number][] = [
    [-29, -16], // Kyrkstaden alley
    [8.5, -13], // By Öjebyn Kyrka steps
    [29, -20],  // Timmerupplag
    [-25, 11],  // Västra Utposten
    [0, 31],    // Gamla Bron center
    [0, 47],    // Södra Stranden
  ];

  return { obstacles, regions, crateSpots };
}

export function resolveCircleObstacles3D(
  x: number,
  z: number,
  radius: number,
  obstacles: Obstacle3D[],
  actorY = 0
): { x: number; z: number; collided: boolean } {
  let nx = Math.max(-ARENA_HALF_W + radius, Math.min(ARENA_HALF_W - radius, x));
  let nz = Math.max(-ARENA_HALF_D + radius, Math.min(ARENA_HALF_D - radius, z));
  let collided = nx !== x || nz !== z;

  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    // Allow jumping cleanly over low sandbags
    if (actorY >= o.h - 0.15) continue;

    if (o.radius) {
      const dx = nx - o.x;
      const dz = nz - o.z;
      const minD = radius + o.radius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minD * minD) {
        const dist = Math.sqrt(distSq) || 0.001;
        const push = minD - dist;
        nx += (dx / dist) * push;
        nz += (dz / dist) * push;
        collided = true;
      }
    } else {
      const minX = o.x - o.w * 0.5;
      const maxX = o.x + o.w * 0.5;
      const minZ = o.z - o.d * 0.5;
      const maxZ = o.z + o.d * 0.5;
      const closestX = Math.max(minX, Math.min(nx, maxX));
      const closestZ = Math.max(minZ, Math.min(nz, maxZ));
      const dx = nx - closestX;
      const dz = nz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        if (distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          nx += (dx / dist) * push;
          nz += (dz / dist) * push;
        } else {
          const leftPen = nx - minX;
          const rightPen = maxX - nx;
          const topPen = nz - minZ;
          const bottomPen = maxZ - nz;
          const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
          if (minPen === leftPen) nx = minX - radius;
          else if (minPen === rightPen) nx = maxX + radius;
          else if (minPen === topPen) nz = minZ - radius;
          else nz = maxZ + radius;
        }
        collided = true;
      }
    }
  }

  return { x: nx, z: nz, collided };
}

export function pointHitsObstacle3D(x: number, y: number, z: number, o: Obstacle3D, pad = 0): boolean {
  if (y > o.h + pad || y < -1) return false;
  if (o.radius) {
    const dx = x - o.x;
    const dz = z - o.z;
    const r = o.radius + pad;
    return dx * dx + dz * dz <= r * r;
  }
  const hw = o.w * 0.5 + pad;
  const hd = o.d * 0.5 + pad;
  return x >= o.x - hw && x <= o.x + hw && z >= o.z - hd && z <= o.z + hd;
}

export function raycastObstacles3D(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  obstacles: Obstacle3D[],
  requireSightBlock = false
): number {
  const step = 0.75;
  const steps = Math.ceil(maxDist / step);
  for (let s = 1; s <= steps; s++) {
    const d = Math.min(maxDist, s * step);
    const px = ox + dx * d;
    const py = oy + dy * d;
    const pz = oz + dz * d;
    if (py <= groundHeightAt(px, pz)) return d;
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      if (requireSightBlock && !o.blocksSight) continue;
      if (!requireSightBlock && !o.blocksBullets) continue;
      if (pointHitsObstacle3D(px, py, pz, o, 0)) {
        return d;
      }
    }
  }
  return maxDist;
}

export function hasLineOfSight3D(
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  obstacles: Obstacle3D[]
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dz = z2 - z1;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.2) return true;
  const hitDist = raycastObstacles3D(x1, y1, z1, dx / dist, dy / dist, dz / dist, dist, obstacles, true);
  return hitDist >= dist - 0.5;
}

export function isSpawnClear3D(x: number, z: number, radius: number, obstacles: Obstacle3D[]): boolean {
  if (Math.abs(x) > ARENA_HALF_W - 2 || Math.abs(z) > ARENA_HALF_D - 2) return false;
  for (let i = 0; i < obstacles.length; i++) {
    if (pointHitsObstacle3D(x, 0.5, z, obstacles[i], radius + 0.5)) return false;
  }
  return true;
}

export function getLandmarkAt3D(x: number, z: number): string {
  if (x < -12 && z < 16) return 'Kyrkstaden';
  if (Math.abs(x) <= 15 && z >= -28 && z <= -12) return 'Öjebyn Kyrka';
  if (Math.abs(x) <= 14 && Math.abs(z) <= 12) return 'Öjebyn Torg';
  if (x > 16 && z < 16) return 'Timmerupplag';
  if (Math.abs(x) <= 5.5 && z >= 22 && z <= 40) return 'Gamla Bron';
  if (z >= 23 && z <= 39) return 'Piteälven Ice';
  if (z > 39) return 'Södra Stranden';
  return 'Öjebyn Sector';
}
