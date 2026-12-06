import * as THREE from 'three';
import { GRID_SIZE, TILE_SIZE, TileData, VehicleRoadNode } from '../types/game';
import { isBridgeTile, isDrivable } from './simulation';

export const MAX_CITIZENS = 180;

export type CitizenState = 'walking' | 'waiting_bus' | 'in_bus' | 'returning';

export interface CitizenAgent {
  active: boolean;
  homeX: number;
  homeZ: number;
  destX: number;
  destZ: number;
  state: CitizenState;
  path: VehicleRoadNode[];
  segIndex: number;
  segProgress: number;
  sideSign: number;
  waitTimer: number;
  busStopX: number;
  busStopZ: number;
  targetStopX: number;
  targetStopZ: number;
  boardedBusId: number;
  colorHex: number;
  isTourist: boolean;
  walkSpeed: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  yaw: number;
  bobPhase: number;
}

export interface BusVehicleLike {
  id: number;
  kind: 'car' | 'truck' | 'bus';
  path: VehicleRoadNode[];
  segIndex: number;
  segProgress: number;
  dwellTimer: number;
  passengers: number;
}

const DIRS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const CITIZEN_PALETTE = [
  0x38bdf8, 0xfbbf24, 0x34d399, 0xf472b6, 0xa78bfa, 0xf87171, 0xe2e8f0, 0xfb923c,
];

const TOURIST_PALETTE = [0xfef08a, 0xec4899, 0x22d3ee, 0xf97316];

// Reusable BFS buffers (zero GC)
const _visited = new Uint8Array(GRID_SIZE * GRID_SIZE);
const _parent = new Int16Array(GRID_SIZE * GRID_SIZE);
const _queue = new Int16Array(GRID_SIZE * GRID_SIZE);

function inBounds(x: number, z: number): boolean {
  return x >= 0 && x < GRID_SIZE && z >= 0 && z < GRID_SIZE;
}

function isDangerousForCitizens(t: TileData): boolean {
  if (t.hasProtest || t.hasTrafficking) return true;
  if (t.crimeType && t.crimeType !== 'none') return true;
  return t.crimeLevel >= 58;
}

export function findCitizenPath(
  grid: TileData[][],
  startX: number,
  startZ: number,
  endX: number,
  endZ: number,
): VehicleRoadNode[] | null {
  if (!inBounds(startX, startZ) || !inBounds(endX, endZ)) return null;
  if (!isDrivable(grid[startX][startZ].building) || !isDrivable(grid[endX][endZ].building)) {
    return null;
  }

  for (let pass = 0; pass < 2; pass++) {
    const avoidDanger = pass === 0;
    _visited.fill(0);
    _parent.fill(-1);

    const startIdx = startX * GRID_SIZE + startZ;
    const endIdx = endX * GRID_SIZE + endZ;
    _visited[startIdx] = 1;
    _queue[0] = startIdx;
    let qh = 0;
    let qt = 1;
    let found = false;

    while (qh < qt) {
      const curr = _queue[qh++];
      if (curr === endIdx) {
        found = true;
        break;
      }
      const cx = Math.floor(curr / GRID_SIZE);
      const cz = curr % GRID_SIZE;

      for (let d = 0; d < 4; d++) {
        const nx = cx + DIRS[d][0];
        const nz = cz + DIRS[d][1];
        if (!inBounds(nx, nz)) continue;
        const nIdx = nx * GRID_SIZE + nz;
        if (_visited[nIdx]) continue;
        const nt = grid[nx][nz];
        if (!isDrivable(nt.building)) continue;
        if (avoidDanger && nIdx !== endIdx && isDangerousForCitizens(nt)) continue;

        // Also check adjacent buildings for dangerous street crime when avoiding danger
        if (avoidDanger && nIdx !== endIdx) {
          let adjDanger = false;
          for (let ad = 0; ad < 4; ad++) {
            const ax = nx + DIRS[ad][0];
            const az = nz + DIRS[ad][1];
            if (inBounds(ax, az)) {
              const at = grid[ax][az];
              if (at.hasTrafficking || (at.crimeType && at.crimeType !== 'none')) {
                adjDanger = true;
                break;
              }
            }
          }
          if (adjDanger) continue;
        }

        _visited[nIdx] = 1;
        _parent[nIdx] = curr;
        _queue[qt++] = nIdx;
      }
    }

    if (found) {
      const path: VehicleRoadNode[] = [];
      let trace = endIdx;
      while (trace !== -1) {
        path.push({
          x: Math.floor(trace / GRID_SIZE),
          z: trace % GRID_SIZE,
        });
        trace = _parent[trace];
      }
      path.reverse();
      return path;
    }
  }

  return null;
}

export function createCitizenPool(): CitizenAgent[] {
  return Array.from({ length: MAX_CITIZENS }, (_, i) => ({
    active: false,
    homeX: 0,
    homeZ: 0,
    destX: 0,
    destZ: 0,
    state: 'walking',
    path: [],
    segIndex: 0,
    segProgress: 0,
    sideSign: i % 2 === 0 ? 1 : -1,
    waitTimer: 0,
    busStopX: -1,
    busStopZ: -1,
    targetStopX: -1,
    targetStopZ: -1,
    boardedBusId: -1,
    colorHex: CITIZEN_PALETTE[i % CITIZEN_PALETTE.length],
    isTourist: false,
    walkSpeed: 1.35 + (i % 5) * 0.14,
    worldX: 0,
    worldY: 0,
    worldZ: 0,
    yaw: 0,
    bobPhase: i * 0.73,
  }));
}

function getAdjacentRoadCoords(grid: TileData[][], x: number, z: number): VehicleRoadNode | null {
  const t = grid[x]?.[z];
  if (!t) return null;
  const w = t.footprintW ?? 1;
  const d = t.footprintD ?? 1;
  for (let fx = x; fx < x + w; fx++) {
    for (let fz = z; fz < z + d; fz++) {
      for (let i = 0; i < 4; i++) {
        const nx = fx + DIRS[i][0];
        const nz = fz + DIRS[i][1];
        if (inBounds(nx, nz) && isDrivable(grid[nx][nz].building) && grid[nx][nz].roadConnected) {
          return { x: nx, z: nz };
        }
      }
    }
  }
  return null;
}

export function trySpawnCitizens(
  pool: CitizenAgent[],
  grid: TileData[][],
  population: number,
): void {
  const targetCount = Math.min(MAX_CITIZENS, Math.max(12, Math.round(population * 0.42)));
  let activeCount = 0;
  for (let i = 0; i < pool.length; i++) {
    if (pool[i].active) activeCount++;
  }
  if (activeCount >= targetCount) return;

  const homes: VehicleRoadNode[] = [];
  const destinations: { road: VehicleRoadNode; touristSpot: boolean }[] = [];
  const busStops: TileData[] = [];

  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const t = grid[x][z];
      if (t.building === 'road' && t.hasBusStop && t.busLineId > 0 && t.roadConnected) {
        busStops.push(t);
      }
      if (t.isAnchor === false || !t.roadConnected || t.active === false) continue;
      if (isDangerousForCitizens(t)) continue;

      if (t.building === 'residential') {
        const adj = getAdjacentRoadCoords(grid, x, z);
        if (adj) homes.push(adj);
      } else if (
        t.building === 'commercial' ||
        t.building === 'industrial' ||
        t.building === 'park' ||
        t.building === 'scenic_park' ||
        t.building === 'monument' ||
        t.building === 'luxury_hotel' ||
        t.building === 'seaport' ||
        t.building === 'airport' ||
        t.building === 'amusement_park' ||
        t.building === 'water_park' ||
        t.building === 'ski_resort' ||
        t.building === 'train_station' ||
        t.building === 'hospital'
      ) {
        const adj = getAdjacentRoadCoords(grid, x, z);
        if (adj) {
          const touristSpot =
            t.building === 'monument' ||
            t.building === 'luxury_hotel' ||
            t.building === 'scenic_park' ||
            t.building === 'airport' ||
            t.building === 'seaport' ||
            t.building === 'amusement_park' ||
            t.building === 'water_park' ||
            t.building === 'ski_resort';
          destinations.push({ road: adj, touristSpot });
        }
      }
    }
  }

  if (homes.length === 0 || destinations.length === 0) return;

  let spawnsRemaining = Math.min(6, targetCount - activeCount);
  for (let i = 0; i < pool.length && spawnsRemaining > 0; i++) {
    const c = pool[i];
    if (c.active) continue;

    const h = homes[Math.floor(Math.random() * homes.length)];
    const dObj = destinations[Math.floor(Math.random() * destinations.length)];
    const d = dObj.road;
    if (h.x === d.x && h.z === d.z) continue;

    // Check if there is a bus line connecting near home and near destination
    let bestHomeStop: TileData | null = null;
    let bestDestStop: TileData | null = null;
    if (busStops.length >= 2 && Math.random() < 0.55) {
      let minHomeDist = 11;
      for (const s of busStops) {
        const dist = Math.hypot(s.x - h.x, s.z - h.z);
        if (dist < minHomeDist) {
          minHomeDist = dist;
          bestHomeStop = s;
        }
      }
      if (bestHomeStop) {
        let minDestDist = 12;
        for (const s of busStops) {
          if (
            s.busLineId === bestHomeStop.busLineId &&
            (s.x !== bestHomeStop.x || s.z !== bestHomeStop.z)
          ) {
            const dist = Math.hypot(s.x - d.x, s.z - d.z);
            if (dist < minDestDist) {
              minDestDist = dist;
              bestDestStop = s;
            }
          }
        }
      }
    }

    if (bestHomeStop && bestDestStop) {
      const walkToStop =
        bestHomeStop.x === h.x && bestHomeStop.z === h.z
          ? [h]
          : findCitizenPath(grid, h.x, h.z, bestHomeStop.x, bestHomeStop.z);
      if (walkToStop) {
        c.active = true;
        c.homeX = h.x;
        c.homeZ = h.z;
        c.destX = d.x;
        c.destZ = d.z;
        c.busStopX = bestHomeStop.x;
        c.busStopZ = bestHomeStop.z;
        c.targetStopX = bestDestStop.x;
        c.targetStopZ = bestDestStop.z;
        c.boardedBusId = -1;
        c.waitTimer = 0;
        c.isTourist = dObj.touristSpot && Math.random() < 0.6;
        c.colorHex = c.isTourist
          ? TOURIST_PALETTE[i % TOURIST_PALETTE.length]
          : CITIZEN_PALETTE[i % CITIZEN_PALETTE.length];
        c.path = walkToStop;
        c.segIndex = 0;
        c.segProgress = 0;
        c.state = walkToStop.length <= 1 ? 'waiting_bus' : 'walking';
        spawnsRemaining--;
        continue;
      }
    }

    const walkPath = findCitizenPath(grid, h.x, h.z, d.x, d.z);
    if (!walkPath || walkPath.length < 2) continue;

    c.active = true;
    c.homeX = h.x;
    c.homeZ = h.z;
    c.destX = d.x;
    c.destZ = d.z;
    c.busStopX = -1;
    c.busStopZ = -1;
    c.targetStopX = -1;
    c.targetStopZ = -1;
    c.boardedBusId = -1;
    c.waitTimer = 0;
    c.isTourist = dObj.touristSpot && Math.random() < 0.45;
    c.colorHex = c.isTourist
      ? TOURIST_PALETTE[i % TOURIST_PALETTE.length]
      : CITIZEN_PALETTE[i % CITIZEN_PALETTE.length];
    c.path = walkPath;
    c.segIndex = 0;
    c.segProgress = 0;
    c.state = 'walking';
    spawnsRemaining--;
  }
}

const _cv1 = new THREE.Vector3();
const _cv2 = new THREE.Vector3();
const _cdir = new THREE.Vector3();
const _cright = new THREE.Vector3();
const _cup = new THREE.Vector3(0, 1, 0);

export function updateCitizensSystem(
  pool: CitizenAgent[],
  grid: TileData[][],
  buses: BusVehicleLike[],
  dt: number,
  speedMult: number,
  simRunning: boolean,
  tileToWorldFn: (gx: number, gz: number) => [number, number],
  getRoadSurfaceYFn: (grid: TileData[][], t: TileData) => number,
): number {
  let visibleCount = 0;

  for (let i = 0; i < pool.length; i++) {
    const c = pool[i];
    if (!c.active) continue;

    if (c.state === 'in_bus') {
      const bus = buses.find((b) => b.id === c.boardedBusId);
      if (!bus || bus.path.length < 2) {
        // Bus finished route or disappeared -> disembark at target stop
        const sx = c.targetStopX >= 0 ? c.targetStopX : c.homeX;
        const sz = c.targetStopZ >= 0 ? c.targetStopZ : c.homeZ;
        const remain = findCitizenPath(grid, sx, sz, c.destX, c.destZ);
        if (remain && remain.length >= 2) {
          c.path = remain;
          c.segIndex = 0;
          c.segProgress = 0;
          c.state = 'walking';
          c.busStopX = -1;
          c.boardedBusId = -1;
        } else {
          c.active = false;
          continue;
        }
      } else {
        const currNode = bus.path[bus.segIndex];
        if (currNode && currNode.x === c.targetStopX && currNode.z === c.targetStopZ) {
          // Disembark at target stop!
          bus.passengers = Math.max(0, bus.passengers - 1);
          c.boardedBusId = -1;
          c.busStopX = -1;
          const remain = findCitizenPath(grid, currNode.x, currNode.z, c.destX, c.destZ);
          if (remain && remain.length >= 2) {
            c.path = remain;
            c.segIndex = 0;
            c.segProgress = 0;
            c.state = 'walking';
          } else {
            c.active = false;
            continue;
          }
        } else {
          // Hidden inside bus (not rendered on sidewalk)
          continue;
        }
      }
    }

    if (c.state === 'waiting_bus') {
      const stopTile = grid[c.busStopX]?.[c.busStopZ];
      if (!stopTile || !stopTile.hasBusStop || isDangerousForCitizens(stopTile)) {
        // Bus stop removed or unsafe -> walk directly
        const fallback = findCitizenPath(grid, c.busStopX, c.busStopZ, c.destX, c.destZ);
        if (fallback && fallback.length >= 2) {
          c.path = fallback;
          c.segIndex = 0;
          c.segProgress = 0;
          c.busStopX = -1;
          c.state = 'walking';
        } else {
          c.active = false;
          continue;
        }
      } else {
        if (simRunning) {
          c.waitTimer += dt * speedMult;
          // Look for a bus stopped/passing at this bus stop
          for (let bi = 0; bi < buses.length; bi++) {
            const b = buses[bi];
            if (b.kind !== 'bus') continue;
            const bn = b.path[b.segIndex];
            if (bn && bn.x === c.busStopX && bn.z === c.busStopZ && b.passengers < 24) {
              c.state = 'in_bus';
              c.boardedBusId = b.id;
              b.passengers += 1;
              b.dwellTimer = Math.max(b.dwellTimer, 0.38);
              break;
            }
          }
          if (c.state === 'in_bus') continue;

          // If waiting too long (> 16s), walk directly instead
          if (c.waitTimer > 16) {
            const direct = findCitizenPath(grid, c.busStopX, c.busStopZ, c.destX, c.destZ);
            if (direct && direct.length >= 2) {
              c.path = direct;
              c.segIndex = 0;
              c.segProgress = 0;
              c.busStopX = -1;
              c.state = 'walking';
            } else {
              c.active = false;
              continue;
            }
          }
        }

        // Render waiting beside the bus shelter sidewalk
        const [sx, sz] = tileToWorldFn(c.busStopX, c.busStopZ);
        const sy = getRoadSurfaceYFn(grid, stopTile);
        const slot = (i % 5) - 2;
        c.worldX = sx - TILE_SIZE * 0.34 + slot * 0.19;
        c.worldY = sy + 0.02;
        c.worldZ = sz - TILE_SIZE * 0.34 + ((i % 2) * 0.14);
        c.yaw = 0;
        visibleCount++;
        continue;
      }
    }

    // Walking or Returning along sidewalk
    if (c.path.length < 2) {
      c.active = false;
      continue;
    }

    if (simRunning) {
      const currNode = c.path[c.segIndex];
      const nextNode = c.path[c.segIndex + 1];
      const nextTile = nextNode ? grid[nextNode.x]?.[nextNode.z] : undefined;

      // Avoid stepping into sudden protest / crime outbreak: try re-routing or turning back
      if (nextTile && isDangerousForCitizens(nextTile) && currNode) {
        const alt = findCitizenPath(
          grid,
          currNode.x,
          currNode.z,
          c.state === 'returning' ? c.homeX : c.destX,
          c.state === 'returning' ? c.homeZ : c.destZ,
        );
        if (alt && alt.length >= 2 && (!alt[1] || !isDangerousForCitizens(grid[alt[1].x][alt[1].z]))) {
          c.path = alt;
          c.segIndex = 0;
          c.segProgress = 0;
        } else if (c.state === 'walking') {
          const back = findCitizenPath(grid, currNode.x, currNode.z, c.homeX, c.homeZ);
          if (back && back.length >= 2) {
            c.path = back;
            c.segIndex = 0;
            c.segProgress = 0;
            c.state = 'returning';
          } else {
            c.active = false;
            continue;
          }
        }
      }

      c.segProgress += (c.walkSpeed * dt * speedMult) / TILE_SIZE;
      while (c.segProgress >= 1) {
        c.segProgress -= 1;
        c.segIndex += 1;
        if (c.segIndex >= c.path.length - 1) break;
      }

      if (c.segIndex >= c.path.length - 1) {
        if (c.busStopX >= 0 && c.state === 'walking') {
          // Arrived at bus shelter
          c.state = 'waiting_bus';
          c.waitTimer = 0;
          continue;
        } else if (c.state === 'walking') {
          // Arrived at destination -> return home!
          const back = findCitizenPath(grid, c.destX, c.destZ, c.homeX, c.homeZ);
          if (back && back.length >= 2) {
            c.path = back;
            c.segIndex = 0;
            c.segProgress = 0;
            c.state = 'returning';
          } else {
            c.active = false;
            continue;
          }
        } else {
          c.active = false;
          continue;
        }
      }
    }

    const a = c.path[c.segIndex];
    const b = c.path[c.segIndex + 1];
    if (!a || !b) {
      c.active = false;
      continue;
    }
    const [ax, az] = tileToWorldFn(a.x, a.z);
    const [bx, bz] = tileToWorldFn(b.x, b.z);
    const ta = grid[a.x][a.z];
    const tb = grid[b.x][b.z];
    const ay = getRoadSurfaceYFn(grid, ta);
    const by = getRoadSurfaceYFn(grid, tb);

    _cv1.set(ax, ay, az);
    _cv2.set(bx, by, bz);
    _cdir.subVectors(_cv2, _cv1).normalize();
    _cright.crossVectors(_cdir, _cup).normalize();
    // Sidewalk offset outside road lanes (road width is ~2.56m, sidewalk edge is ~1.44m from center)
    const sidewalkDist = isBridgeTile(ta) ? 1.48 : 1.46;
    _cv1.lerp(_cv2, c.segProgress).addScaledVector(_cright, c.sideSign * sidewalkDist);

    c.worldX = _cv1.x;
    c.worldY = _cv1.y;
    c.worldZ = _cv1.z;
    c.yaw = Math.atan2(_cdir.x, _cdir.z);
    visibleCount++;
  }

  return visibleCount;
}
