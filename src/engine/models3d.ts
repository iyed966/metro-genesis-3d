import * as THREE from 'three';
import { BuildingType, TILE_SIZE } from '../types/game';
import { MaterialLibrary } from './materials';

export interface ChimneyEmitter {
  localPos: THREE.Vector3;
}

export interface BuiltModelResult {
  group: THREE.Group;
  emitters: ChimneyEmitter[];
}

export class GeometryCache {
  private map = new Map<string, THREE.BufferGeometry>();

  box(w: number, h: number, d: number): THREE.BufferGeometry {
    const key = `b_${w.toFixed(3)}_${h.toFixed(3)}_${d.toFixed(3)}`;
    let g = this.map.get(key);
    if (!g) {
      g = new THREE.BoxGeometry(w, h, d);
      this.map.set(key, g);
    }
    return g;
  }

  cyl(rt: number, rb: number, h: number, seg = 8): THREE.BufferGeometry {
    const key = `c_${rt.toFixed(3)}_${rb.toFixed(3)}_${h.toFixed(3)}_${seg}`;
    let g = this.map.get(key);
    if (!g) {
      g = new THREE.CylinderGeometry(rt, rb, h, seg);
      this.map.set(key, g);
    }
    return g;
  }

  cone(r: number, h: number, seg = 7): THREE.BufferGeometry {
    const key = `n_${r.toFixed(3)}_${h.toFixed(3)}_${seg}`;
    let g = this.map.get(key);
    if (!g) {
      g = new THREE.ConeGeometry(r, h, seg);
      this.map.set(key, g);
    }
    return g;
  }

  sphere(r: number, wSeg = 10, hSeg = 8): THREE.BufferGeometry {
    const key = `s_${r.toFixed(3)}_${wSeg}_${hSeg}`;
    let g = this.map.get(key);
    if (!g) {
      g = new THREE.SphereGeometry(r, wSeg, hSeg);
      this.map.set(key, g);
    }
    return g;
  }

  torus(r: number, tube: number, rSeg = 8, tSeg = 20): THREE.BufferGeometry {
    const key = `t_${r.toFixed(3)}_${tube.toFixed(3)}_${rSeg}_${tSeg}`;
    let g = this.map.get(key);
    if (!g) {
      g = new THREE.TorusGeometry(r, tube, rSeg, tSeg);
      this.map.set(key, g);
    }
    return g;
  }

  dispose() {
    this.map.forEach((g) => g.dispose());
    this.map.clear();
  }
}

function addShadowMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  cast = true,
  receive = true,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  parent.add(m);
  return m;
}

export interface CardinalNeighbors {
  n: boolean;
  s: boolean;
  e: boolean;
  w: boolean;
}

function addEmbeddedRailCrossing(
  g: THREE.Group,
  mats: MaterialLibrary,
  geos: GeometryCache,
  deckTopY: number,
  roadNeighbors: CardinalNeighbors,
  railNeighbors?: CardinalNeighbors,
) {
  const s = TILE_SIZE;
  const hasNS = Boolean(railNeighbors && (railNeighbors.n || railNeighbors.s));
  const hasEW = Boolean(railNeighbors && (railNeighbors.e || railNeighbors.w));
  const dirNS = hasNS || (!hasEW && (roadNeighbors.e || roadNeighbors.w));
  const dirEW = hasEW || !dirNS;

  if (dirNS) {
    addShadowMesh(g, geos.box(1.35, 0.025, s * 0.96), mats.railSleeper, 0, deckTopY + 0.015, 0, false, true);
    addShadowMesh(g, geos.box(0.09, 0.045, s * 0.98), mats.railSteel, -0.34, deckTopY + 0.03, 0, false, false);
    addShadowMesh(g, geos.box(0.09, 0.045, s * 0.98), mats.railSteel, 0.34, deckTopY + 0.03, 0, false, false);
  }
  if (dirEW) {
    addShadowMesh(g, geos.box(s * 0.96, 0.025, 1.35), mats.railSleeper, 0, deckTopY + 0.015, 0, false, true);
    addShadowMesh(g, geos.box(s * 0.98, 0.045, 0.09), mats.railSteel, 0, deckTopY + 0.03, -0.34, false, false);
    addShadowMesh(g, geos.box(s * 0.98, 0.045, 0.09), mats.railSteel, 0, deckTopY + 0.03, 0.34, false, false);
  }

  // Red & white level-crossing warning posts
  for (const [px, pz] of [[-s * 0.36, -s * 0.36], [s * 0.36, s * 0.36]]) {
    addShadowMesh(g, geos.cyl(0.04, 0.05, 0.85, 6), mats.brushedMetal, px, deckTopY + 0.42, pz);
    addShadowMesh(g, geos.box(0.24, 0.14, 0.08), mats.hospitalRed, px, deckTopY + 0.84, pz);
    addShadowMesh(g, geos.box(0.14, 0.07, 0.1), mats.markingYellow, px, deckTopY + 0.72, pz, false, false);
  }
}

export function createRoadGroup(
  mats: MaterialLibrary,
  geos: GeometryCache,
  neighbors: CardinalNeighbors,
  isHighway: boolean,
  hasBusStop = false,
  hasRail = false,
  railNeighbors?: CardinalNeighbors,
  mountainMode: 'none' | 'viaduct' | 'tunnel' = 'none',
): THREE.Group {
  const g = new THREE.Group();
  const s = TILE_SIZE;
  const roadW = isHighway ? s * 0.82 : s * 0.64;
  const roadMat = isHighway ? mats.highwayDeck : mats.asphalt;
  const markMat = isHighway ? mats.markingYellow : mats.markingWhite;

  addShadowMesh(g, geos.box(s * 0.94, 0.45, s * 0.94), mats.sidewalk, 0, -0.14, 0, false, true);
  addShadowMesh(g, geos.box(roadW, 0.04, roadW), roadMat, 0, 0.1, 0, false, true);

  const armLen = (s - roadW) / 2 + 0.04;
  const armOffset = roadW / 2 + armLen / 2 - 0.01;

  if (neighbors.n) {
    addShadowMesh(g, geos.box(roadW, 0.04, armLen), roadMat, 0, 0.1, -armOffset, false, true);
    addShadowMesh(g, geos.box(0.1, 0.015, armLen * 0.7), markMat, 0, 0.125, -armOffset, false, false);
  }
  if (neighbors.s) {
    addShadowMesh(g, geos.box(roadW, 0.04, armLen), roadMat, 0, 0.1, armOffset, false, true);
    addShadowMesh(g, geos.box(0.1, 0.015, armLen * 0.7), markMat, 0, 0.125, armOffset, false, false);
  }
  if (neighbors.e) {
    addShadowMesh(g, geos.box(armLen, 0.04, roadW), roadMat, armOffset, 0.1, 0, false, true);
    addShadowMesh(g, geos.box(armLen * 0.7, 0.015, 0.1), markMat, armOffset, 0.125, 0, false, false);
  }
  if (neighbors.w) {
    addShadowMesh(g, geos.box(armLen, 0.04, roadW), roadMat, -armOffset, 0.1, 0, false, true);
    addShadowMesh(g, geos.box(armLen * 0.7, 0.015, 0.1), markMat, -armOffset, 0.125, 0, false, false);
  }

  if ((neighbors.e || neighbors.w) && !neighbors.n && !neighbors.s) {
    addShadowMesh(g, geos.box(roadW * 0.55, 0.015, 0.1), markMat, 0, 0.125, 0, false, false);
  } else if ((neighbors.n || neighbors.s) && !neighbors.e && !neighbors.w) {
    addShadowMesh(g, geos.box(0.1, 0.015, roadW * 0.55), markMat, 0, 0.125, 0, false, false);
  }

  if (hasRail && !isHighway) {
    addEmbeddedRailCrossing(g, mats, geos, 0.12, neighbors, railNeighbors);
  }

  if (hasBusStop && !isHighway) {
    const sx = -s * 0.39;
    const sz = -s * 0.36;
    addShadowMesh(g, geos.box(0.95, 0.08, 0.44), mats.transitTeal, sx + 0.35, 0.68, sz);
    addShadowMesh(g, geos.box(0.88, 0.52, 0.06), mats.glassFacade, sx + 0.35, 0.38, sz - 0.16);
    addShadowMesh(g, geos.cyl(0.035, 0.04, 0.54, 6), mats.darkSteel, sx - 0.05, 0.38, sz - 0.14);
    addShadowMesh(g, geos.cyl(0.035, 0.04, 0.54, 6), mats.darkSteel, sx + 0.75, 0.38, sz - 0.14);
    addShadowMesh(g, geos.box(0.58, 0.12, 0.2), mats.markingYellow, sx + 0.35, 0.22, sz - 0.02);
    addShadowMesh(g, geos.cyl(0.04, 0.04, 0.92, 6), mats.brushedMetal, sx - 0.22, 0.56, sz + 0.08);
    addShadowMesh(g, geos.box(0.24, 0.26, 0.08), mats.transitTeal, sx - 0.22, 0.92, sz + 0.08);
    addShadowMesh(g, geos.box(0.18, 0.08, 0.09), mats.markingYellow, sx - 0.22, 0.96, sz + 0.08, false, false);
  }

  if (isHighway) {
    addShadowMesh(g, geos.box(s, 0.22, 0.14), mats.brushedMetal, 0, 0.2, -s * 0.44);
    addShadowMesh(g, geos.box(s, 0.22, 0.14), mats.brushedMetal, 0, 0.2, s * 0.44);
    if (!neighbors.w || !neighbors.e) {
      addShadowMesh(g, geos.cyl(0.1, 0.1, 1.9, 6), mats.darkSteel, 0, 0.95, -s * 0.43);
      addShadowMesh(g, geos.cyl(0.1, 0.1, 1.9, 6), mats.darkSteel, 0, 0.95, s * 0.43);
      addShadowMesh(g, geos.box(0.32, 0.36, s * 0.92), mats.policeBlue, 0, 1.82, 0);
    }
  }

  if (mountainMode === 'viaduct' && !isHighway) {
    const pierGeo = geos.cyl(0.2, 0.28, 2.0, 7);
    addShadowMesh(g, pierGeo, mats.damConcrete, -s * 0.34, -1.12, -s * 0.34);
    addShadowMesh(g, pierGeo, mats.damConcrete, s * 0.34, -1.12, s * 0.34);
    addShadowMesh(g, geos.box(s * 0.94, 0.2, 0.1), mats.brushedMetal, 0, 0.22, -s * 0.44);
    addShadowMesh(g, geos.box(s * 0.94, 0.2, 0.1), mats.brushedMetal, 0, 0.22, s * 0.44);
  } else if (mountainMode === 'tunnel' && !isHighway) {
    const nsDir = (neighbors.n || neighbors.s) && !(neighbors.e || neighbors.w);
    const portal = new THREE.Group();
    addShadowMesh(portal, geos.box(0.42, 1.35, 1.85), mats.damConcrete, -s * 0.4, 0.72, 0);
    addShadowMesh(portal, geos.box(0.42, 1.35, 1.85), mats.damConcrete, s * 0.4, 0.72, 0);
    addShadowMesh(portal, geos.box(s * 0.96, 0.42, 1.95), mats.slateRoof, 0, 1.5, 0);
    addShadowMesh(portal, geos.box(0.32, 0.14, 1.98), mats.streetLampGlow, 0, 1.24, 0, false, false);
    if (!nsDir) portal.rotation.y = Math.PI / 2;
    g.add(portal);
  }

  return g;
}

export function createBridgeGroup(
  mats: MaterialLibrary,
  geos: GeometryCache,
  neighbors: CardinalNeighbors,
  hasBusStop = false,
  hasRail = false,
  railNeighbors?: CardinalNeighbors,
): THREE.Group {
  const g = new THREE.Group();
  const s = TILE_SIZE;
  const deckY = 0.46;
  const roadW = s * 0.68;
  const sideW = s * 0.84;

  addShadowMesh(g, geos.box(sideW, 0.18, sideW), mats.concrete, 0, deckY - 0.1, 0);
  addShadowMesh(g, geos.box(roadW, 0.05, roadW), mats.asphalt, 0, deckY + 0.01, 0, false, true);

  const pierGeo = geos.cyl(0.24, 0.34, 2.8, 8);
  addShadowMesh(g, pierGeo, mats.concrete, -s * 0.28, deckY - 1.45, -s * 0.28);
  addShadowMesh(g, pierGeo, mats.concrete, s * 0.28, deckY - 1.45, s * 0.28);

  const armLen = (s - roadW) / 2 + 0.04;
  const armOffset = roadW / 2 + armLen / 2 - 0.01;
  const sideArmLen = (s - sideW) / 2 + 0.04;
  const sideArmOffset = sideW / 2 + sideArmLen / 2 - 0.01;

  if (neighbors.n) {
    addShadowMesh(g, geos.box(sideW, 0.18, sideArmLen), mats.concrete, 0, deckY - 0.1, -sideArmOffset);
    addShadowMesh(g, geos.box(roadW, 0.05, armLen), mats.asphalt, 0, deckY + 0.01, -armOffset, false, true);
    addShadowMesh(g, geos.box(0.1, 0.02, armLen * 0.7), mats.markingWhite, 0, deckY + 0.04, -armOffset, false, false);
  } else {
    addShadowMesh(g, geos.box(sideW, 0.26, 0.1), mats.brushedMetal, 0, deckY + 0.14, -sideW / 2);
  }
  if (neighbors.s) {
    addShadowMesh(g, geos.box(sideW, 0.18, sideArmLen), mats.concrete, 0, deckY - 0.1, sideArmOffset);
    addShadowMesh(g, geos.box(roadW, 0.05, armLen), mats.asphalt, 0, deckY + 0.01, armOffset, false, true);
    addShadowMesh(g, geos.box(0.1, 0.02, armLen * 0.7), mats.markingWhite, 0, deckY + 0.04, armOffset, false, false);
  } else {
    addShadowMesh(g, geos.box(sideW, 0.26, 0.1), mats.brushedMetal, 0, deckY + 0.14, sideW / 2);
  }
  if (neighbors.e) {
    addShadowMesh(g, geos.box(sideArmLen, 0.18, sideW), mats.concrete, sideArmOffset, deckY - 0.1, 0);
    addShadowMesh(g, geos.box(armLen, 0.05, roadW), mats.asphalt, armOffset, deckY + 0.01, 0, false, true);
    addShadowMesh(g, geos.box(armLen * 0.7, 0.02, 0.1), mats.markingWhite, armOffset, deckY + 0.04, 0, false, false);
  } else {
    addShadowMesh(g, geos.box(0.1, 0.26, sideW), mats.brushedMetal, sideW / 2, deckY + 0.14, 0);
  }
  if (neighbors.w) {
    addShadowMesh(g, geos.box(sideArmLen, 0.18, sideW), mats.concrete, -sideArmOffset, deckY - 0.1, 0);
    addShadowMesh(g, geos.box(armLen, 0.05, roadW), mats.asphalt, -armOffset, deckY + 0.01, 0, false, true);
    addShadowMesh(g, geos.box(armLen * 0.7, 0.02, 0.1), mats.markingWhite, -armOffset, deckY + 0.04, 0, false, false);
  } else {
    addShadowMesh(g, geos.box(0.1, 0.26, sideW), mats.brushedMetal, -sideW / 2, deckY + 0.14, 0);
  }

  if ((neighbors.e || neighbors.w) && !neighbors.n && !neighbors.s) {
    addShadowMesh(g, geos.box(s * 0.94, 0.28, 0.12), mats.brushedMetal, 0, deckY + 0.14, -sideW * 0.48);
    addShadowMesh(g, geos.box(s * 0.94, 0.28, 0.12), mats.brushedMetal, 0, deckY + 0.14, sideW * 0.48);
    addShadowMesh(g, geos.box(roadW * 0.55, 0.02, 0.1), mats.markingWhite, 0, deckY + 0.04, 0, false, false);
  } else if ((neighbors.n || neighbors.s) && !neighbors.e && !neighbors.w) {
    addShadowMesh(g, geos.box(0.12, 0.28, s * 0.94), mats.brushedMetal, -sideW * 0.48, deckY + 0.14, 0);
    addShadowMesh(g, geos.box(0.12, 0.28, s * 0.94), mats.brushedMetal, sideW * 0.48, deckY + 0.14, 0);
    addShadowMesh(g, geos.box(0.1, 0.02, roadW * 0.55), mats.markingWhite, 0, deckY + 0.04, 0, false, false);
  }

  if (hasRail) {
    addEmbeddedRailCrossing(g, mats, geos, deckY + 0.04, neighbors, railNeighbors);
  }

  if (hasBusStop) {
    addShadowMesh(g, geos.box(0.24, 0.3, 0.1), mats.transitTeal, -s * 0.36, deckY + 0.45, -s * 0.36);
  }

  return g;
}

export function createRailGroup(
  mats: MaterialLibrary,
  geos: GeometryCache,
  neighbors: CardinalNeighbors,
  mountainMode: 'none' | 'viaduct' | 'tunnel' = 'none',
): THREE.Group {
  const g = new THREE.Group();
  const s = TILE_SIZE;
  const ballW = 1.65;
  const anyNS = neighbors.n || neighbors.s;
  const anyEW = neighbors.e || neighbors.w;
  const defaultEW = !anyNS && !anyEW;

  // Center ballast hub
  addShadowMesh(g, geos.box(ballW, 0.18, ballW), mats.railBallast, 0, 0.04, 0, false, true);

  const armLen = (s - ballW) / 2 + 0.06;
  const armOff = ballW / 2 + armLen / 2 - 0.02;

  const addSleepersNS = (zStart: number, zEnd: number) => {
    for (let z = zStart; z <= zEnd + 0.05; z += 0.52) {
      addShadowMesh(g, geos.box(1.18, 0.06, 0.18), mats.railSleeper, 0, 0.15, z, false, true);
    }
  };
  const addSleepersEW = (xStart: number, xEnd: number) => {
    for (let x = xStart; x <= xEnd + 0.05; x += 0.52) {
      addShadowMesh(g, geos.box(0.18, 0.06, 1.18), mats.railSleeper, x, 0.15, 0, false, true);
    }
  };

  if (neighbors.n) {
    addShadowMesh(g, geos.box(ballW, 0.18, armLen), mats.railBallast, 0, 0.04, -armOff, false, true);
    addSleepersNS(-s * 0.44, -0.2);
    const railLen = s * 0.52;
    addShadowMesh(g, geos.box(0.08, 0.07, railLen), mats.railSteel, -0.34, 0.21, -s * 0.24, false, false);
    addShadowMesh(g, geos.box(0.08, 0.07, railLen), mats.railSteel, 0.34, 0.21, -s * 0.24, false, false);
  }
  if (neighbors.s) {
    addShadowMesh(g, geos.box(ballW, 0.18, armLen), mats.railBallast, 0, 0.04, armOff, false, true);
    addSleepersNS(0.2, s * 0.44);
    const railLen = s * 0.52;
    addShadowMesh(g, geos.box(0.08, 0.07, railLen), mats.railSteel, -0.34, 0.21, s * 0.24, false, false);
    addShadowMesh(g, geos.box(0.08, 0.07, railLen), mats.railSteel, 0.34, 0.21, s * 0.24, false, false);
  }
  if (neighbors.e || defaultEW) {
    addShadowMesh(g, geos.box(armLen, 0.18, ballW), mats.railBallast, armOff, 0.04, 0, false, true);
    addSleepersEW(0.2, s * 0.44);
    const railLen = s * 0.52;
    addShadowMesh(g, geos.box(railLen, 0.07, 0.08), mats.railSteel, s * 0.24, 0.21, -0.34, false, false);
    addShadowMesh(g, geos.box(railLen, 0.07, 0.08), mats.railSteel, s * 0.24, 0.21, 0.34, false, false);
  }
  if (neighbors.w || defaultEW) {
    addShadowMesh(g, geos.box(armLen, 0.18, ballW), mats.railBallast, -armOff, 0.04, 0, false, true);
    addSleepersEW(-s * 0.44, -0.2);
    const railLen = s * 0.52;
    addShadowMesh(g, geos.box(railLen, 0.07, 0.08), mats.railSteel, -s * 0.24, 0.21, -0.34, false, false);
    addShadowMesh(g, geos.box(railLen, 0.07, 0.08), mats.railSteel, -s * 0.24, 0.21, 0.34, false, false);
  }
  if (anyNS && !anyEW) {
    addShadowMesh(g, geos.box(1.18, 0.06, 0.18), mats.railSleeper, 0, 0.15, 0, false, true);
  } else if (anyEW && !anyNS) {
    addShadowMesh(g, geos.box(0.18, 0.06, 1.18), mats.railSleeper, 0, 0.15, 0, false, true);
  }

  if (mountainMode === 'viaduct') {
    const pierGeo = geos.cyl(0.18, 0.24, 2.0, 7);
    addShadowMesh(g, pierGeo, mats.damConcrete, -0.55, -1.0, -0.55);
    addShadowMesh(g, pierGeo, mats.damConcrete, 0.55, -1.0, 0.55);
  } else if (mountainMode === 'tunnel') {
    const nsDir = anyNS && !anyEW;
    const portal = new THREE.Group();
    addShadowMesh(portal, geos.box(0.34, 1.25, 1.5), mats.damConcrete, -1.05, 0.65, 0);
    addShadowMesh(portal, geos.box(0.34, 1.25, 1.5), mats.damConcrete, 1.05, 0.65, 0);
    addShadowMesh(portal, geos.box(2.45, 0.36, 1.58), mats.slateRoof, 0, 1.38, 0);
    addShadowMesh(portal, geos.box(0.28, 0.12, 1.6), mats.streetLampGlow, 0, 1.15, 0, false, false);
    if (!nsDir) portal.rotation.y = Math.PI / 2;
    g.add(portal);
  }

  return g;
}

export function createRailBridgeGroup(
  mats: MaterialLibrary,
  geos: GeometryCache,
  neighbors: CardinalNeighbors,
): THREE.Group {
  const g = new THREE.Group();
  const s = TILE_SIZE;
  const deckY = 0.48;
  const deckW = 2.05;
  const anyNS = neighbors.n || neighbors.s;
  const anyEW = neighbors.e || neighbors.w;
  const defaultEW = !anyNS && !anyEW;

  // Steel piers into river/sea
  const pierGeo = geos.cyl(0.22, 0.3, 2.8, 8);
  addShadowMesh(g, pierGeo, mats.concrete, -0.65, deckY - 1.45, -0.65);
  addShadowMesh(g, pierGeo, mats.concrete, 0.65, deckY - 1.45, 0.65);

  // Steel viaduct deck
  addShadowMesh(g, geos.box(deckW, 0.24, deckW), mats.darkSteel, 0, deckY - 0.12, 0, true, true);

  const armLen = (s - deckW) / 2 + 0.05;
  const armOff = deckW / 2 + armLen / 2 - 0.02;

  if (neighbors.n) {
    addShadowMesh(g, geos.box(deckW, 0.24, armLen), mats.darkSteel, 0, deckY - 0.12, -armOff);
    addShadowMesh(g, geos.box(0.1, 0.32, s * 0.52), mats.brushedMetal, -deckW * 0.46, deckY + 0.16, -s * 0.24);
    addShadowMesh(g, geos.box(0.1, 0.32, s * 0.52), mats.brushedMetal, deckW * 0.46, deckY + 0.16, -s * 0.24);
    addShadowMesh(g, geos.box(0.08, 0.07, s * 0.52), mats.railSteel, -0.34, deckY + 0.06, -s * 0.24, false, false);
    addShadowMesh(g, geos.box(0.08, 0.07, s * 0.52), mats.railSteel, 0.34, deckY + 0.06, -s * 0.24, false, false);
  }
  if (neighbors.s) {
    addShadowMesh(g, geos.box(deckW, 0.24, armLen), mats.darkSteel, 0, deckY - 0.12, armOff);
    addShadowMesh(g, geos.box(0.1, 0.32, s * 0.52), mats.brushedMetal, -deckW * 0.46, deckY + 0.16, s * 0.24);
    addShadowMesh(g, geos.box(0.1, 0.32, s * 0.52), mats.brushedMetal, deckW * 0.46, deckY + 0.16, s * 0.24);
    addShadowMesh(g, geos.box(0.08, 0.07, s * 0.52), mats.railSteel, -0.34, deckY + 0.06, s * 0.24, false, false);
    addShadowMesh(g, geos.box(0.08, 0.07, s * 0.52), mats.railSteel, 0.34, deckY + 0.06, s * 0.24, false, false);
  }
  if (neighbors.e || defaultEW) {
    addShadowMesh(g, geos.box(armLen, 0.24, deckW), mats.darkSteel, armOff, deckY - 0.12, 0);
    addShadowMesh(g, geos.box(s * 0.52, 0.32, 0.1), mats.brushedMetal, s * 0.24, deckY + 0.16, -deckW * 0.46);
    addShadowMesh(g, geos.box(s * 0.52, 0.32, 0.1), mats.brushedMetal, s * 0.24, deckY + 0.16, deckW * 0.46);
    addShadowMesh(g, geos.box(s * 0.52, 0.07, 0.08), mats.railSteel, s * 0.24, deckY + 0.06, -0.34, false, false);
    addShadowMesh(g, geos.box(s * 0.52, 0.07, 0.08), mats.railSteel, s * 0.24, deckY + 0.06, 0.34, false, false);
  }
  if (neighbors.w || defaultEW) {
    addShadowMesh(g, geos.box(armLen, 0.24, deckW), mats.darkSteel, -armOff, deckY - 0.12, 0);
    addShadowMesh(g, geos.box(s * 0.52, 0.32, 0.1), mats.brushedMetal, -s * 0.24, deckY + 0.16, -deckW * 0.46);
    addShadowMesh(g, geos.box(s * 0.52, 0.32, 0.1), mats.brushedMetal, -s * 0.24, deckY + 0.16, deckW * 0.46);
    addShadowMesh(g, geos.box(s * 0.52, 0.07, 0.08), mats.railSteel, -s * 0.24, deckY + 0.06, -0.34, false, false);
    addShadowMesh(g, geos.box(s * 0.52, 0.07, 0.08), mats.railSteel, -s * 0.24, deckY + 0.06, 0.34, false, false);
  }

  return g;
}

function addWindowGrid(
  g: THREE.Group,
  geos: GeometryCache,
  mat: THREE.Material,
  w: number,
  h: number,
  d: number,
  floors: number,
  baseY: number,
) {
  const floorH = h / Math.max(1, floors);
  const bandGeoA = geos.box(w * 0.78, floorH * 0.44, d + 0.04);
  const bandGeoB = geos.box(w + 0.04, floorH * 0.44, d * 0.78);
  for (let f = 0; f < floors; f++) {
    const wy = baseY + f * floorH + floorH * 0.5;
    addShadowMesh(g, bandGeoA, mat, 0, wy, 0, false, false);
    addShadowMesh(g, bandGeoB, mat, 0, wy, 0, false, false);
  }
}

export function createMultiTileSeaportGroup(
  level: number,
  expansionTier: number,
  mats: MaterialLibrary,
  geos: GeometryCache,
): BuiltModelResult {
  const g = new THREE.Group();
  const emitters: ChimneyEmitter[] = [];

  const wTiles = expansionTier >= 2 ? 5 : 4;
  const dTiles = expansionTier >= 2 ? 4 : 3;
  const spanW = wTiles * TILE_SIZE;
  const spanD = dTiles * TILE_SIZE;

  // Main concrete quay apron on eastern landward half (+X), leaving -X basin open for ships
  const quayW = spanW * 0.56;
  const quayCenterX = spanW * 0.21;
  addShadowMesh(g, geos.box(quayW, 2.2, spanD * 0.96), mats.concrete, quayCenterX, -0.52, 0, true, true);

  // Breakwater jetty arm on North edge extending into sea
  addShadowMesh(
    g,
    geos.box(spanW * 0.92, 1.8, 1.65),
    mats.concrete,
    0,
    -0.42,
    -spanD * 0.43,
    true,
    true,
  );
  // Harbor lighthouse / channel beacon at tip of jetty
  addShadowMesh(g, geos.cyl(0.28, 0.36, 2.1, 8), mats.plasterWhite, -spanW * 0.43, 1.5, -spanD * 0.43);
  addShadowMesh(g, geos.sphere(0.24, 8, 6), mats.beaconGreen, -spanW * 0.43, 2.65, -spanD * 0.43, false, false);

  // Heavy cylindrical pier pilings along water edge
  const pierCount = dTiles + 1;
  for (let i = 0; i < pierCount; i++) {
    const pz = -spanD * 0.36 + (i / Math.max(1, pierCount - 1)) * (spanD * 0.74);
    addShadowMesh(g, geos.cyl(0.22, 0.26, 2.6, 8), mats.darkSteel, quayCenterX - quayW * 0.52, -0.7, pz);
  }

  // Gantry cranes over the quay edge
  const craneCount = expansionTier >= 2 ? 3 : 2;
  for (let i = 0; i < craneCount; i++) {
    const cz = -spanD * 0.24 + (i / Math.max(1, craneCount - 1)) * (spanD * 0.52);
    const cx = quayCenterX - quayW * 0.34;
    addShadowMesh(g, geos.box(0.24, 3.6, 0.24), mats.waterTankBlue, cx, 2.38, cz - 0.55);
    addShadowMesh(g, geos.box(0.24, 3.6, 0.24), mats.waterTankBlue, cx, 2.38, cz + 0.55);
    addShadowMesh(g, geos.box(4.8, 0.28, 0.44), mats.markingYellow, cx - 1.15, 4.2, cz);
    addShadowMesh(g, geos.box(0.55, 0.34, 0.55), mats.hullRed, cx - 2.6, 3.25, cz);
  }

  // Colorful stacked container yards
  const stackCols = [mats.hospitalRed, mats.policeBlue, mats.transitTeal, mats.markingYellow];
  const rows = expansionTier >= 2 ? 4 : 3;
  for (let r = 0; r < rows; r++) {
    const sz = -spanD * 0.26 + r * 2.4;
    for (let c = 0; c < 2; c++) {
      const sx = quayCenterX + 0.25 + c * 2.1;
      const matA = stackCols[(r + c) % stackCols.length];
      const matB = stackCols[(r + c + 2) % stackCols.length];
      addShadowMesh(g, geos.box(1.75, 0.62, 0.72), matA, sx, 0.89, sz);
      addShadowMesh(g, geos.box(1.75, 0.62, 0.72), matB, sx, 1.52, sz);
      if ((r + c) % 2 === 0 || level >= 2) {
        addShadowMesh(g, geos.box(1.75, 0.62, 0.72), stackCols[(r + 1) % 4], sx, 2.15, sz);
      }
    }
  }

  // Port logistics warehouse + control tower
  addShadowMesh(
    g,
    geos.box(3.2, 1.55, 4.2),
    level >= 2 ? mats.plasterWhite : mats.industrialWall,
    quayCenterX + quayW * 0.24,
    1.35,
    -spanD * 0.16,
  );
  addShadowMesh(
    g,
    geos.box(3.35, 0.2, 4.35),
    level >= 3 ? mats.goldAccent : mats.waterTankBlue,
    quayCenterX + quayW * 0.24,
    2.2,
    -spanD * 0.16,
  );

  // Port control tower
  const towX = quayCenterX + quayW * 0.28;
  const towZ = spanD * 0.28;
  addShadowMesh(g, geos.box(1.3, 2.8, 1.3), mats.plasterWhite, towX, 1.98, towZ);
  addShadowMesh(g, geos.box(1.5, 0.65, 1.5), mats.glassFacade, towX, 3.65, towZ);
  addShadowMesh(g, geos.box(1.6, 0.16, 1.6), mats.darkSteel, towX, 4.05, towZ);

  // Renovation Level 2+: floodlight masts & modern glass terminal office
  if (level >= 2) {
    for (const lz of [-spanD * 0.3, spanD * 0.3]) {
      addShadowMesh(g, geos.cyl(0.08, 0.12, 3.6, 6), mats.darkSteel, quayCenterX - quayW * 0.44, 2.38, lz);
      addShadowMesh(g, geos.box(0.45, 0.2, 0.45), mats.streetLampGlow, quayCenterX - quayW * 0.44, 4.2, lz, false, false);
    }
  }

  // Renovation Level 3: Cruise Ship Passenger Terminal Pavilion on South Quay!
  if (level >= 3) {
    addShadowMesh(g, geos.box(4.6, 0.4, 2.6), mats.concrete, quayCenterX - 0.6, 0.78, spanD * 0.34);
    addShadowMesh(g, geos.box(3.6, 1.25, 1.8), mats.glassFacade, quayCenterX - 0.5, 1.55, spanD * 0.34);
    addShadowMesh(g, geos.box(4.0, 0.2, 2.1), mats.airlineBlue, quayCenterX - 0.5, 2.25, spanD * 0.34);
  }

  return { group: g, emitters };
}

export function createMultiTileAirportGroup(
  level: number,
  expansionTier: number,
  mats: MaterialLibrary,
  geos: GeometryCache,
): BuiltModelResult {
  const g = new THREE.Group();
  const emitters: ChimneyEmitter[] = [];

  const wTiles = expansionTier >= 2 ? 8 : 6;
  const dTiles = expansionTier >= 2 ? 5 : 4;
  const spanW = wTiles * TILE_SIZE; // 24m -> 32m
  const spanD = dTiles * TILE_SIZE; // 16m -> 20m

  // Graded concrete airport platform extending below ground so edges sit cleanly on terrain
  addShadowMesh(g, geos.box(spanW * 0.98, 1.15, spanD * 0.97), mats.concrete, 0, -0.38, 0, false, true);
  // Tarmac apron overlay
  addShadowMesh(g, geos.box(spanW * 0.96, 0.08, spanD * 0.94), mats.highwayDeck, 0, 0.23, 0, false, true);

  // Main Runway along X on southern half (+Z)
  const runwayZ = expansionTier >= 2 ? spanD * 0.26 : spanD * 0.24;
  const runwayW = spanW * 0.92;
  addShadowMesh(g, geos.box(runwayW, 0.05, 4.1), mats.asphalt, 0, 0.28, runwayZ, false, true);

  // Runway centerline dashes & threshold stripes
  const dashCount = expansionTier >= 2 ? 10 : 7;
  for (let i = 0; i < dashCount; i++) {
    const dx = -runwayW * 0.42 + (i / (dashCount - 1)) * (runwayW * 0.84);
    addShadowMesh(g, geos.box(1.5, 0.02, 0.18), mats.markingWhite, dx, 0.315, runwayZ, false, false);
  }
  for (const endSign of [-1, 1]) {
    for (let s = -1; s <= 1; s++) {
      addShadowMesh(
        g,
        geos.box(1.2, 0.02, 0.28),
        mats.markingWhite,
        endSign * (runwayW * 0.46),
        0.315,
        runwayZ + s * 0.85,
        false,
        false,
      );
    }
  }

  // Second parallel runway when Expanded (8x5)!
  if (expansionTier >= 2) {
    const r2Z = -spanD * 0.3;
    addShadowMesh(g, geos.box(runwayW, 0.05, 3.6), mats.asphalt, 0, 0.28, r2Z, false, true);
    for (let i = 0; i < dashCount; i++) {
      const dx = -runwayW * 0.42 + (i / (dashCount - 1)) * (runwayW * 0.84);
      addShadowMesh(g, geos.box(1.5, 0.02, 0.16), mats.markingWhite, dx, 0.315, r2Z, false, false);
    }
  }

  // Yellow taxiway connecting apron & runway
  addShadowMesh(g, geos.box(spanW * 0.72, 0.03, 0.22), mats.markingYellow, 0, 0.3, 0, false, false);

  // Main International Glass Terminal
  const termZ = -spanD * 0.04;
  const termW = expansionTier >= 2 ? 12.5 : 9.2;
  addShadowMesh(g, geos.box(termW, 1.85, 3.2), mats.plasterWhite, -1.5, 1.18, termZ);
  addShadowMesh(g, geos.box(termW + 0.6, 0.28, 3.65), mats.airlineBlue, -1.5, 2.22, termZ);
  addShadowMesh(g, geos.box(termW * 0.9, 1.15, 3.35), mats.glassFacade, -1.5, 1.2, termZ);
  addWindowGrid(g, geos, mats.windowCool, termW, 1.2, 3.2, 2, 0.55);

  // Jetbridges + Parked Jumbo Jets at gates
  const gateCount = level >= 3 ? 3 : level >= 2 ? 2 : 1;
  for (let gi = 0; gi < gateCount; gi++) {
    const gx = -termW * 0.35 + gi * 3.8;
    // Jetbridge arm
    addShadowMesh(g, geos.box(0.55, 0.52, 1.9), mats.brushedMetal, gx, 1.15, termZ + 2.3);
    // Parked jet
    const jet = createAirplaneGroup(mats, geos);
    jet.scale.setScalar(0.58);
    jet.position.set(gx, 0.65, termZ + 3.65);
    jet.rotation.y = Math.PI * 0.15;
    g.add(jet);
  }

  // Tall ATC Control Tower
  const atcX = termW * 0.5 + 1.4;
  const atcZ = termZ - 0.6;
  const towerH = level >= 2 ? 5.6 : 4.5;
  addShadowMesh(g, geos.cyl(0.42, 0.68, towerH, 10), mats.plasterWhite, atcX, 0.25 + towerH * 0.5, atcZ);
  addShadowMesh(g, geos.cyl(1.05, 0.72, 0.95, 10), mats.glassFacade, atcX, 0.55 + towerH, atcZ);
  addShadowMesh(g, geos.cyl(1.15, 1.15, 0.18, 10), mats.darkSteel, atcX, 1.1 + towerH, atcZ);
  addShadowMesh(g, geos.cyl(0.06, 0.09, 1.2, 6), mats.brushedMetal, atcX, 1.75 + towerH, atcZ);
  addShadowMesh(g, geos.sphere(0.18, 8, 6), mats.beaconRed, atcX, 2.38 + towerH, atcZ, false, false);

  // Cargo Hangar
  const hangX = -spanW * 0.36;
  const hangZ = -spanD * 0.24;
  addShadowMesh(g, geos.box(4.4, 2.0, 3.1), mats.industrialWall, hangX, 1.25, hangZ);
  addShadowMesh(g, geos.box(4.6, 0.24, 3.3), level >= 3 ? mats.solarPanel : mats.slateRoof, hangX, 2.35, hangZ);

  // Renovation Level 2+: Runway approach/edge beacons + solar wing
  if (level >= 2) {
    const lightCount = 6;
    for (let i = 0; i < lightCount; i++) {
      const lx = -runwayW * 0.44 + (i / (lightCount - 1)) * (runwayW * 0.88);
      addShadowMesh(g, geos.sphere(0.14, 6, 6), mats.beaconGreen, lx, 0.36, runwayZ - 2.1, false, false);
      addShadowMesh(g, geos.sphere(0.14, 6, 6), mats.beaconGreen, lx, 0.36, runwayZ + 2.1, false, false);
    }
  }

  // Renovation Level 3: Gold-trimmed curved sky concourse + radar dome
  if (level >= 3) {
    addShadowMesh(g, geos.box(termW * 0.85, 0.24, 4.1), mats.goldAccent, -1.5, 2.45, termZ);
    addShadowMesh(g, geos.sphere(0.62, 10, 8), mats.plasterWhite, atcX - 2.1, 2.85, atcZ);
  }

  return { group: g, emitters };
}

export function createMultiTileAmusementParkGroup(
  level: number,
  expansionTier: number,
  mats: MaterialLibrary,
  geos: GeometryCache,
): BuiltModelResult {
  const g = new THREE.Group();
  const emitters: ChimneyEmitter[] = [];

  const wTiles = expansionTier >= 2 ? 5 : 4;
  const dTiles = expansionTier >= 2 ? 5 : 4;
  const spanW = wTiles * TILE_SIZE;
  const spanD = dTiles * TILE_SIZE;

  // Fairground foundation & lawns
  addShadowMesh(g, geos.box(spanW * 0.98, 1.25, spanD * 0.98), mats.concrete, 0, -0.46, 0, false, true);
  addShadowMesh(g, geos.box(spanW * 0.94, 0.08, spanD * 0.94), mats.parkGrass, 0, 0.18, 0, false, true);
  addShadowMesh(g, geos.box(spanW * 0.72, 0.09, spanD * 0.68), mats.sidewalk, 0, 0.19, 0.4, false, true);
  addShadowMesh(g, geos.box(2.4, 0.1, spanD * 0.25), mats.plasterCream, 0, 0.2, spanD * 0.36, false, true);

  // Welcome entrance marquee on South edge (+Z)
  const gateZ = spanD * 0.44;
  addShadowMesh(g, geos.cyl(0.22, 0.26, 2.3, 8), mats.coasterRed, -2.1, 1.32, gateZ);
  addShadowMesh(g, geos.cyl(0.22, 0.26, 2.3, 8), mats.coasterRed, 2.1, 1.32, gateZ);
  addShadowMesh(g, geos.box(4.8, 0.55, 0.6), mats.goldAccent, 0, 2.55, gateZ);
  addShadowMesh(g, geos.box(3.8, 0.26, 0.66), mats.windowWarm, 0, 2.55, gateZ, false, false);

  // Giant Animated Ferris Wheel (Grande Roue)
  const fwX = -spanW * 0.2;
  const fwZ = -spanD * 0.12;
  const wheelR = expansionTier >= 2 ? 3.55 : 2.95;
  const hubY = wheelR + 1.45;
  for (const dz of [-0.85, 0.85]) {
    const legA = addShadowMesh(g, geos.cyl(0.12, 0.18, hubY + 0.3, 6), mats.brushedMetal, fwX - 1.15, hubY * 0.5, fwZ + dz);
    legA.rotation.z = -0.28;
    const legB = addShadowMesh(g, geos.cyl(0.12, 0.18, hubY + 0.3, 6), mats.brushedMetal, fwX + 1.15, hubY * 0.5, fwZ + dz);
    legB.rotation.z = 0.28;
  }

  const ferrisWheel = new THREE.Group();
  ferrisWheel.position.set(fwX, hubY, fwZ);
  const rim = addShadowMesh(ferrisWheel, geos.torus(wheelR, 0.11, 8, 24), mats.coasterRed, 0, 0, -0.55);
  rim.castShadow = true;
  addShadowMesh(ferrisWheel, geos.torus(wheelR, 0.11, 8, 24), mats.slideYellow, 0, 0, 0.55);
  addShadowMesh(ferrisWheel, geos.cyl(0.28, 0.28, 1.45, 10), mats.goldAccent, 0, 0, 0).rotation.x = Math.PI / 2;

  const cabinMats = [mats.slideBlue, mats.slideYellow, mats.coasterRed, mats.transitTeal];
  const ferrisCabins: THREE.Object3D[] = [];
  const spokeCount = 8;
  for (let i = 0; i < spokeCount; i++) {
    const ang = (i / spokeCount) * Math.PI * 2;
    const spoke = new THREE.Mesh(geos.cyl(0.04, 0.04, wheelR * 2, 6), mats.brushedMetal);
    spoke.rotation.z = ang;
    ferrisWheel.add(spoke);

    const cab = new THREE.Group();
    cab.position.set(Math.cos(ang) * wheelR, Math.sin(ang) * wheelR, 0);
    addShadowMesh(cab, geos.box(0.55, 0.52, 0.72), cabinMats[i % cabinMats.length], 0, -0.28, 0);
    addShadowMesh(cab, geos.box(0.58, 0.1, 0.75), mats.plasterWhite, 0, 0.02, 0, false, false);
    ferrisWheel.add(cab);
    ferrisCabins.push(cab);
  }
  g.add(ferrisWheel);

  // Animated Carousel (South-West Plaza)
  const carX = -spanW * 0.22;
  const carZ = spanD * 0.22;
  addShadowMesh(g, geos.cyl(1.9, 2.05, 0.24, 14), mats.concrete, carX, 0.34, carZ);
  const carousel = new THREE.Group();
  carousel.position.set(carX, 0.46, carZ);
  addShadowMesh(carousel, geos.cyl(0.24, 0.32, 1.9, 10), mats.goldAccent, 0, 0.95, 0);
  addShadowMesh(carousel, geos.cone(2.1, 0.95, 14), mats.coasterRed, 0, 2.25, 0);
  addShadowMesh(carousel, geos.cyl(1.82, 1.82, 0.16, 14), mats.slideYellow, 0, 1.78, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const hx = Math.cos(a) * 1.28;
    const hz = Math.sin(a) * 1.28;
    addShadowMesh(carousel, geos.cyl(0.03, 0.03, 1.5, 6), mats.brushedMetal, hx, 0.9, hz, false, false);
    addShadowMesh(carousel, geos.box(0.22, 0.34, 0.42), i % 2 === 0 ? mats.plasterWhite : mats.slideBlue, hx, 0.55 + (i % 2) * 0.2, hz);
  }
  g.add(carousel);

  // Elevated Roller Coaster Track Loop + Animated Coaster Cars
  const rcCenterX = spanW * 0.22;
  const rcCenterZ = -0.2;
  const rcRx = expansionTier >= 2 ? 3.45 : 2.75;
  const rcRz = expansionTier >= 2 ? 5.2 : 4.2;
  const postCount = 12;
  for (let i = 0; i < postCount; i++) {
    const a = (i / postCount) * Math.PI * 2;
    const px = rcCenterX + Math.cos(a) * rcRx;
    const pz = rcCenterZ + Math.sin(a) * rcRz;
    const hillY = 1.65 + Math.sin(a * 2) * 0.85 + Math.cos(a) * 0.35;
    addShadowMesh(g, geos.cyl(0.08, 0.11, hillY, 6), mats.darkSteel, px, hillY * 0.5 + 0.15, pz);
    addShadowMesh(g, geos.box(0.55, 0.12, 0.55), mats.coasterRed, px, hillY + 0.18, pz, false, false);
  }
  const coasterCars: Array<{
    mesh: THREE.Object3D;
    phase: number;
    cx: number;
    cz: number;
    rx: number;
    rz: number;
    baseY: number;
  }> = [];
  for (let ci = 0; ci < (expansionTier >= 2 ? 3 : 2); ci++) {
    const car = new THREE.Group();
    addShadowMesh(car, geos.box(0.62, 0.36, 0.95), ci === 0 ? mats.slideYellow : mats.slideBlue, 0, 0.22, 0);
    addShadowMesh(car, geos.box(0.52, 0.22, 0.45), mats.windowWarm, 0, 0.42, 0.15, false, false);
    g.add(car);
    coasterCars.push({
      mesh: car,
      phase: ci * 0.38,
      cx: rcCenterX,
      cz: rcCenterZ,
      rx: rcRx,
      rz: rcRz,
      baseY: 1.88,
    });
  }

  // Arcade & snack stalls + Renovation level 2/3 Freefall Drop Tower
  addShadowMesh(g, geos.box(2.1, 1.15, 1.5), mats.plasterCream, spanW * 0.18, 0.78, spanD * 0.32);
  addShadowMesh(g, geos.box(2.28, 0.24, 1.68), mats.slideBlue, spanW * 0.18, 1.45, spanD * 0.32);
  if (level >= 2) {
    const dtX = spanW * 0.3;
    const dtZ = -spanD * 0.32;
    const towerH = level >= 3 ? 7.4 : 5.6;
    addShadowMesh(g, geos.box(0.55, towerH, 0.55), mats.darkSteel, dtX, 0.2 + towerH * 0.5, dtZ);
    addShadowMesh(g, geos.box(1.45, 0.48, 1.45), mats.coasterRed, dtX, towerH * 0.72, dtZ);
    addShadowMesh(g, geos.sphere(0.28, 8, 6), mats.beaconRed, dtX, towerH + 0.42, dtZ, false, false);
  }
  if (level >= 3) {
    addShadowMesh(g, geos.box(0.32, 2.2, 0.32), mats.goldAccent, fwX + 2.8, 1.3, gateZ);
    addShadowMesh(g, geos.sphere(0.26, 8, 6), mats.beaconGreen, fwX + 2.8, 2.55, gateZ, false, false);
  }

  g.userData.ferrisWheel = ferrisWheel;
  g.userData.ferrisCabins = ferrisCabins;
  g.userData.carousel = carousel;
  g.userData.coasterCars = coasterCars;

  return { group: g, emitters };
}

export function createMultiTileWaterParkGroup(
  level: number,
  expansionTier: number,
  mats: MaterialLibrary,
  geos: GeometryCache,
): BuiltModelResult {
  const g = new THREE.Group();
  const emitters: ChimneyEmitter[] = [];

  const wTiles = expansionTier >= 2 ? 5 : 4;
  const dTiles = expansionTier >= 2 ? 4 : 3;
  const spanW = wTiles * TILE_SIZE;
  const spanD = dTiles * TILE_SIZE;

  // Resort sandy/limestone deck
  addShadowMesh(g, geos.box(spanW * 0.98, 1.35, spanD * 0.98), mats.concrete, 0, -0.5, 0, false, true);
  addShadowMesh(g, geos.box(spanW * 0.94, 0.1, spanD * 0.94), mats.plasterCream, 0, 0.2, 0, false, true);

  // Main Turquoise Wave Pool
  const poolW = spanW * 0.52;
  const poolD = spanD * 0.58;
  const poolX = -spanW * 0.15;
  const poolZ = 0.25;
  addShadowMesh(g, geos.box(poolW + 0.45, 0.22, poolD + 0.45), mats.plasterWhite, poolX, 0.24, poolZ, false, true);
  addShadowMesh(g, geos.box(poolW, 0.14, poolD), mats.poolWater, poolX, 0.3, poolZ, false, true);
  const waveBar = addShadowMesh(
    g,
    geos.box(poolW * 0.88, 0.08, 0.55),
    mats.plasterWhite,
    poolX,
    0.39,
    poolZ - poolD * 0.32,
    false,
    false,
  );
  g.userData.waveBar = waveBar;

  // Splash Landing Pool & Multi-Slide Tower (+X side)
  const slideX = spanW * 0.25;
  const slideZ = -spanD * 0.12;
  addShadowMesh(g, geos.cyl(2.15, 2.25, 0.22, 16), mats.poolWater, slideX - 0.85, 0.28, slideZ + 1.5, false, true);
  const towerH = level >= 3 ? 4.4 : 3.45;
  addShadowMesh(g, geos.box(1.75, towerH, 1.75), mats.chaletWood, slideX + 0.55, 0.24 + towerH * 0.5, slideZ - 1.2);
  addShadowMesh(g, geos.cone(1.45, 0.85, 4), mats.terracottaRoof, slideX + 0.55, 0.65 + towerH, slideZ - 1.2);

  // Curved / stepped vibrant water slides
  const slideSpecs = [
    { mat: mats.slideBlue, ox: -0.65, oz: 0.4, rotY: 0.45 },
    { mat: mats.slideYellow, ox: 0.35, oz: 0.55, rotY: -0.25 },
    { mat: mats.coasterRed, ox: -1.1, oz: -0.15, rotY: 0.9 },
  ];
  const activeSlides = expansionTier >= 2 || level >= 2 ? 3 : 2;
  for (let i = 0; i < activeSlides; i++) {
    const sp = slideSpecs[i];
    const chute = addShadowMesh(
      g,
      geos.box(0.58, 0.22, 3.65),
      sp.mat,
      slideX + sp.ox - 0.45,
      towerH * 0.52,
      slideZ + sp.oz,
    );
    chute.rotation.x = 0.56;
    chute.rotation.y = sp.rotY;
  }

  // Lazy river / kids splash pad (South-East)
  addShadowMesh(g, geos.cyl(1.45, 1.5, 0.2, 14), mats.plasterWhite, slideX + 0.35, 0.26, spanD * 0.3, false, true);
  addShadowMesh(g, geos.cyl(1.22, 1.22, 0.14, 14), mats.poolWater, slideX + 0.35, 0.31, spanD * 0.3, false, true);

  // Cabanas, colorful umbrellas & tropical palms
  const umbMats = [mats.coasterRed, mats.slideYellow, mats.slideBlue];
  for (let u = 0; u < 4; u++) {
    const ux = -spanW * 0.4 + u * 2.1;
    const uz = -spanD * 0.36;
    addShadowMesh(g, geos.cyl(0.05, 0.06, 1.15, 6), mats.brushedMetal, ux, 0.82, uz);
    addShadowMesh(g, geos.cone(0.72, 0.34, 8), umbMats[u % umbMats.length], ux, 1.45, uz);
  }
  // Tropical palm trees around perimeter
  for (const [px, pz] of [[-spanW * 0.42, spanD * 0.34], [spanW * 0.42, spanD * 0.36], [spanW * 0.42, -spanD * 0.34]]) {
    const trunk = addShadowMesh(g, geos.cyl(0.1, 0.16, 1.85, 6), mats.trunkBark, px, 1.12, pz);
    trunk.rotation.z = px < 0 ? 0.12 : -0.12;
    addShadowMesh(g, geos.cone(0.95, 0.65, 6), mats.parkGrass, px, 2.05, pz);
  }

  if (level >= 2) {
    addShadowMesh(g, geos.box(3.2, 1.2, 1.6), mats.glassFacade, -spanW * 0.12, 0.84, -spanD * 0.34);
    addShadowMesh(g, geos.box(3.45, 0.18, 1.8), mats.slideBlue, -spanW * 0.12, 1.52, -spanD * 0.34);
  }

  return { group: g, emitters };
}

export function createMultiTileSkiResortGroup(
  level: number,
  expansionTier: number,
  mats: MaterialLibrary,
  geos: GeometryCache,
): BuiltModelResult {
  const g = new THREE.Group();
  const emitters: ChimneyEmitter[] = [];

  const wTiles = expansionTier >= 2 ? 5 : 4;
  const dTiles = expansionTier >= 2 ? 5 : 4;
  const spanW = wTiles * TILE_SIZE;
  const spanD = dTiles * TILE_SIZE;

  // Deep alpine rocky/snowy base skirt anchoring smoothly into steep mountain peaks
  addShadowMesh(g, geos.box(spanW * 0.98, 2.2, spanD * 0.98), mats.damConcrete, 0, -0.95, 0, false, true);
  addShadowMesh(g, geos.box(spanW * 0.96, 0.25, spanD * 0.96), mats.snowSlope, 0, 0.2, 0, false, true);

  // Groomed Sloped Alpine Ski Piste descending from North (-Z) to Lodge Plaza (+Z)
  const piste = addShadowMesh(g, geos.box(spanW * 0.78, 0.38, spanD * 0.66), mats.snowSlope, -spanW * 0.04, 1.35, -spanD * 0.12);
  piste.rotation.x = 0.24;

  // Upper peak ridge & snow-covered pines
  addShadowMesh(g, geos.box(spanW * 0.92, 1.9, 2.8), mats.snowSlope, 0, 1.3, -spanD * 0.38);
  for (let p = 0; p < 5; p++) {
    const px = -spanW * 0.4 + p * (spanW * 0.2);
    const pz = -spanD * 0.42;
    addShadowMesh(g, geos.cyl(0.12, 0.18, 0.8, 6), mats.trunkBark, px, 2.45, pz);
    addShadowMesh(g, geos.cone(0.72, 1.55, 6), mats.foliageBase, px, 3.25, pz);
    addShadowMesh(g, geos.cone(0.54, 0.85, 6), mats.snowSlope, px, 3.72, pz);
  }

  // Slalom gates along pistes
  for (let s = 0; s < 4; s++) {
    const sz = -spanD * 0.26 + s * 2.1;
    const sy = 2.05 - s * 0.42;
    const sx = (s % 2 === 0 ? -1.4 : 1.1) - spanW * 0.06;
    addShadowMesh(g, geos.cyl(0.04, 0.04, 0.72, 6), s % 2 === 0 ? mats.coasterRed : mats.slideBlue, sx, sy, sz);
  }

  // Snow Cannon
  addShadowMesh(g, geos.cyl(0.22, 0.28, 0.75, 8), mats.slideYellow, spanW * 0.3, 1.1, -0.5).rotation.x = -0.45;

  // Cozy Timber Ski Lodge & Aprés-Ski Chalets at South Base (+Z)
  const baseZ = spanD * 0.31;
  addShadowMesh(g, geos.box(4.6, 1.65, 2.6), mats.chaletWood, -1.6, 1.1, baseZ);
  addShadowMesh(g, geos.box(4.95, 0.32, 2.95), mats.snowSlope, -1.6, 2.1, baseZ);
  addShadowMesh(g, geos.box(1.5, 0.9, 2.7), mats.windowWarm, -1.6, 1.05, baseZ, false, false);
  // Stone chimney with emitters
  addShadowMesh(g, geos.box(0.55, 1.45, 0.55), mats.damConcrete, -3.2, 2.55, baseZ - 0.55);
  emitters.push({ localPos: new THREE.Vector3(-3.2, 3.35, baseZ - 0.55) });

  if (level >= 2 || expansionTier >= 2) {
    addShadowMesh(g, geos.box(3.2, 1.45, 2.2), mats.chaletWood, 2.9, 1.0, baseZ - 0.2);
    addShadowMesh(g, geos.cone(2.2, 1.15, 4), mats.snowSlope, 2.9, 2.25, baseZ - 0.2).rotation.y = Math.PI / 4;
    addShadowMesh(g, geos.box(1.9, 0.75, 2.28), mats.windowWarm, 2.9, 0.95, baseZ - 0.2, false, false);
  }

  // Animated Gondola / Cable Car Line (Télécabines) running up the mountain
  const liftX = spanW * 0.28;
  const y0 = 1.45;
  const z0 = spanD * 0.26;
  const y1 = 4.05;
  const z1 = -spanD * 0.34;
  // Lower & Upper Lift Terminals
  addShadowMesh(g, geos.box(1.8, 1.35, 1.6), mats.darkSteel, liftX, 0.95, z0);
  addShadowMesh(g, geos.box(1.8, 1.35, 1.6), mats.darkSteel, liftX, 2.95, z1);
  // Support pylon
  addShadowMesh(g, geos.cyl(0.14, 0.22, 3.1, 8), mats.cableSteel, liftX, 1.75, (z0 + z1) * 0.5);
  addShadowMesh(g, geos.box(1.2, 0.16, 0.18), mats.cableSteel, liftX, 3.2, (z0 + z1) * 0.5);

  // Haul cables (left up-line & right down-line)
  const cableLen = Math.hypot(y1 - y0, z1 - z0);
  const cablePitch = Math.atan2(y1 - y0, z0 - z1);
  for (const laneOff of [-0.42, 0.42]) {
    const cable = addShadowMesh(
      g,
      geos.cyl(0.035, 0.035, cableLen, 6),
      mats.cableSteel,
      liftX + laneOff,
      (y0 + y1) * 0.5,
      (z0 + z1) * 0.5,
      false,
      false,
    );
    cable.rotation.x = Math.PI / 2 + cablePitch;
  }

  const cableCabins: Array<{
    mesh: THREE.Object3D;
    phase: number;
    x: number;
    y0: number;
    z0: number;
    y1: number;
    z1: number;
  }> = [];
  const cabinCount = expansionTier >= 2 ? 4 : 3;
  for (let c = 0; c < cabinCount; c++) {
    const cab = new THREE.Group();
    addShadowMesh(cab, geos.cyl(0.03, 0.03, 0.45, 6), mats.cableSteel, 0, -0.22, 0, false, false);
    addShadowMesh(cab, geos.box(0.55, 0.48, 0.65), c % 2 === 0 ? mats.coasterRed : mats.slideYellow, 0, -0.58, 0);
    addShadowMesh(cab, geos.box(0.58, 0.2, 0.46), mats.glassFacade, 0, -0.52, 0, false, false);
    g.add(cab);
    cableCabins.push({
      mesh: cab,
      phase: c / cabinCount,
      x: liftX + (c % 2 === 0 ? -0.42 : 0.42),
      y0,
      z0,
      y1,
      z1,
    });
  }

  // Animated 3D Skiers carving down the snowy pistes
  const skiers: Array<{
    mesh: THREE.Object3D;
    phase: number;
    laneX: number;
    yTop: number;
    yBot: number;
    zTop: number;
    zBot: number;
  }> = [];
  const skierCount = level >= 2 || expansionTier >= 2 ? 5 : 3;
  for (let sk = 0; sk < skierCount; sk++) {
    const skier = new THREE.Group();
    addShadowMesh(skier, geos.box(0.14, 0.04, 0.62), mats.slideYellow, -0.1, 0.03, 0, false, false);
    addShadowMesh(skier, geos.box(0.14, 0.04, 0.62), mats.slideYellow, 0.1, 0.03, 0, false, false);
    addShadowMesh(skier, geos.cyl(0.12, 0.14, 0.36, 6), sk % 2 === 0 ? mats.skiCoat : mats.slideBlue, 0, 0.28, 0);
    addShadowMesh(skier, geos.sphere(0.1, 6, 6), mats.skinTone, 0, 0.54, 0);
    g.add(skier);
    skiers.push({
      mesh: skier,
      phase: sk / skierCount,
      laneX: -spanW * 0.26 + sk * 1.45,
      yTop: 2.38,
      yBot: 0.62,
      zTop: -spanD * 0.34,
      zBot: spanD * 0.16,
    });
  }

  g.userData.cableCabins = cableCabins;
  g.userData.skiers = skiers;

  return { group: g, emitters };
}

export function createBuildingGroup(
  type: BuildingType,
  level: number,
  mats: MaterialLibrary,
  geos: GeometryCache,
  expansionTier = 1,
): BuiltModelResult {
  if (type === 'seaport') {
    return createMultiTileSeaportGroup(level, expansionTier, mats, geos);
  }
  if (type === 'airport') {
    return createMultiTileAirportGroup(level, expansionTier, mats, geos);
  }
  if (type === 'amusement_park') {
    return createMultiTileAmusementParkGroup(level, expansionTier, mats, geos);
  }
  if (type === 'water_park') {
    return createMultiTileWaterParkGroup(level, expansionTier, mats, geos);
  }
  if (type === 'ski_resort') {
    return createMultiTileSkiResortGroup(level, expansionTier, mats, geos);
  }
  if (type === 'rail') {
    return {
      group: createRailGroup(mats, geos, { n: false, s: false, e: true, w: true }),
      emitters: [],
    };
  }

  const g = new THREE.Group();
  const emitters: ChimneyEmitter[] = [];

  const plinthMat = type === 'park' || type === 'scenic_park' ? mats.parkGrass : mats.concrete;
  addShadowMesh(g, geos.box(TILE_SIZE * 0.95, 0.95, TILE_SIZE * 0.95), plinthMat, 0, -0.37, 0, false, true);

  if (type === 'residential') {
    if (level === 1) {
      addShadowMesh(g, geos.box(3.5, 0.04, 3.5), mats.parkGrass, 0, 0.12, 0, false, true);
      addShadowMesh(g, geos.box(2.15, 1.2, 1.95), mats.plasterCream, -0.1, 0.7, 0.1);
      const roof = addShadowMesh(g, geos.cone(1.7, 0.95, 4), mats.terracottaRoof, -0.1, 1.75, 0.1);
      roof.rotation.y = Math.PI / 4;
      addShadowMesh(g, geos.box(0.9, 0.75, 0.6), mats.plasterWhite, 0.4, 0.48, 1.1);
      addShadowMesh(g, geos.box(0.28, 0.9, 0.28), mats.brick, -0.65, 1.65, -0.35);
      addWindowGrid(g, geos, mats.windowWarm, 2.15, 0.85, 1.95, 1, 0.35);
    } else if (level === 2) {
      addShadowMesh(g, geos.box(2.75, 2.2, 2.25), mats.brick, 0, 1.2, 0);
      addShadowMesh(g, geos.box(2.9, 0.22, 2.4), mats.slateRoof, 0, 2.38, 0);
      addShadowMesh(g, geos.box(1.8, 0.55, 1.4), mats.plasterCream, 0, 2.75, -0.1);
      addWindowGrid(g, geos, mats.windowWarm, 2.75, 1.9, 2.25, 2, 0.3);
      addShadowMesh(g, geos.box(0.9, 0.15, 0.5), mats.darkSteel, -0.6, 1.25, 1.24);
      addShadowMesh(g, geos.box(0.9, 0.15, 0.5), mats.darkSteel, 0.6, 1.25, 1.24);
    } else if (level === 3) {
      addShadowMesh(g, geos.box(2.85, 3.9, 2.55), mats.plasterCream, 0, 2.05, 0);
      addShadowMesh(g, geos.box(3.0, 0.22, 2.7), mats.slateRoof, 0, 4.08, 0);
      addShadowMesh(g, geos.box(1.1, 0.55, 0.9), mats.concrete, -0.45, 4.45, -0.3);
      addShadowMesh(g, geos.box(0.55, 0.35, 0.55), mats.brushedMetal, 0.65, 4.35, 0.4);
      addWindowGrid(g, geos, mats.windowWarm, 2.85, 3.4, 2.55, 4, 0.4);
    } else if (level === 4) {
      addShadowMesh(g, geos.box(3.05, 1.15, 2.95), mats.concrete, 0, 0.68, 0);
      addShadowMesh(g, geos.box(2.8, 4.8, 1.45), mats.plasterWhite, 0, 3.6, -0.65);
      addShadowMesh(g, geos.box(1.4, 3.7, 1.5), mats.brick, -0.7, 3.05, 0.65);
      addShadowMesh(g, geos.box(1.3, 0.12, 1.3), mats.parkGrass, 0.72, 1.3, 0.72);
      addWindowGrid(g, geos, mats.windowWarm, 2.8, 4.3, 1.45, 5, 1.4);
      const wingWin = new THREE.Group();
      addWindowGrid(wingWin, geos, mats.windowWarm, 1.4, 3.3, 1.5, 4, 1.35);
      wingWin.position.set(-0.7, 0, 0.65);
      g.add(wingWin);
    } else if (level === 5) {
      addShadowMesh(g, geos.box(3.15, 1.25, 3.15), mats.darkSteel, 0, 0.72, 0);
      addShadowMesh(g, geos.box(2.45, 7.6, 2.45), mats.plasterWhite, 0, 5.1, 0);
      addShadowMesh(g, geos.box(1.8, 1.2, 1.8), mats.glassFacade, 0, 9.45, 0);
      addShadowMesh(g, geos.cyl(0.05, 0.08, 1.6, 6), mats.brushedMetal, 0, 10.8, 0);
      addWindowGrid(g, geos, mats.windowWarm, 2.45, 7.1, 2.45, 8, 1.5);
    } else {
      addShadowMesh(g, geos.box(3.35, 1.5, 3.35), mats.darkSteel, 0, 0.85, 0);
      addShadowMesh(g, geos.box(2.8, 6.2, 2.8), mats.plasterWhite, 0, 4.7, 0);
      addShadowMesh(g, geos.box(2.9, 0.2, 2.9), mats.brushedMetal, 0, 7.9, 0);
      addShadowMesh(g, geos.box(2.2, 4.4, 2.2), mats.glassFacade, 0, 10.2, 0);
      addShadowMesh(g, geos.box(1.5, 1.8, 1.5), mats.plasterWhite, 0, 13.3, 0);
      addShadowMesh(g, geos.box(1.65, 0.16, 1.65), mats.goldAccent, 0, 14.25, 0);
      addShadowMesh(g, geos.cyl(0.06, 0.12, 2.2, 6), mats.brushedMetal, 0, 15.4, 0);
      addWindowGrid(g, geos, mats.windowWarm, 2.8, 5.8, 2.8, 7, 1.7);
      addWindowGrid(g, geos, mats.windowWarm, 2.2, 4.0, 2.2, 5, 8.2);
    }
  } else if (type === 'commercial') {
    if (level === 1) {
      addShadowMesh(g, geos.box(2.6, 1.35, 2.2), mats.plasterCream, 0, 0.77, -0.1);
      addShadowMesh(g, geos.box(2.75, 0.2, 2.35), mats.slateRoof, 0, 1.52, -0.1);
      addShadowMesh(g, geos.box(2.4, 0.22, 0.7), mats.policeBlue, 0, 1.05, 1.25);
      addShadowMesh(g, geos.box(2.1, 0.7, 0.1), mats.windowCool, 0, 0.55, 1.02);
      addShadowMesh(g, geos.box(1.4, 0.35, 0.15), mats.markingYellow, 0, 1.75, 0.9);
    } else if (level === 2) {
      addShadowMesh(g, geos.box(2.8, 2.3, 2.5), mats.terracottaRoof, 0, 1.25, 0);
      addShadowMesh(g, geos.box(2.94, 0.24, 2.64), mats.darkSteel, 0, 2.48, 0);
      addShadowMesh(g, geos.box(2.2, 0.2, 0.65), mats.hospitalRed, 0, 1.15, 1.45);
      addWindowGrid(g, geos, mats.windowCool, 2.8, 1.9, 2.5, 2, 0.32);
    } else if (level === 3) {
      addShadowMesh(g, geos.box(3.0, 1.1, 2.9), mats.concrete, 0, 0.65, 0);
      addShadowMesh(g, geos.box(2.6, 3.7, 2.4), mats.glassFacade, 0, 3.05, 0);
      addShadowMesh(g, geos.box(2.75, 0.28, 2.55), mats.darkSteel, 0, 5.0, 0);
      addWindowGrid(g, geos, mats.windowCool, 2.6, 3.4, 2.4, 4, 1.3);
    } else if (level === 4) {
      addShadowMesh(g, geos.box(3.2, 1.4, 3.1), mats.darkSteel, 0, 0.8, 0);
      addShadowMesh(g, geos.box(2.5, 5.6, 2.3), mats.glassFacade, 0, 4.3, 0);
      addShadowMesh(g, geos.box(1.8, 0.95, 1.6), mats.brushedMetal, 0, 7.55, 0);
      addWindowGrid(g, geos, mats.windowCool, 2.5, 5.2, 2.3, 6, 1.6);
    } else if (level === 5) {
      addShadowMesh(g, geos.box(3.25, 1.5, 3.25), mats.darkSteel, 0, 0.85, 0);
      addShadowMesh(g, geos.box(2.55, 7.8, 2.55), mats.glassFacade, 0, 5.5, 0);
      addShadowMesh(g, geos.box(1.9, 2.1, 1.9), mats.brushedMetal, 0, 10.4, 0);
      addShadowMesh(g, geos.cyl(0.06, 0.12, 2.3, 6), mats.brushedMetal, 0, 12.5, 0);
      addWindowGrid(g, geos, mats.windowCool, 2.55, 7.4, 2.55, 9, 1.7);
    } else {
      addShadowMesh(g, geos.box(3.45, 1.6, 3.45), mats.darkSteel, 0, 0.9, 0);
      addShadowMesh(g, geos.box(2.85, 7.4, 2.85), mats.glassFacade, 0, 5.4, 0);
      addShadowMesh(g, geos.box(2.96, 0.25, 2.96), mats.brushedMetal, 0, 9.2, 0);
      addShadowMesh(g, geos.box(2.25, 5.2, 2.25), mats.glassFacade, 0, 11.9, 0);
      addShadowMesh(g, geos.box(1.55, 2.2, 1.55), mats.brushedMetal, 0, 15.6, 0);
      addShadowMesh(g, geos.cyl(0.05, 0.14, 3.2, 6), mats.brushedMetal, 0, 18.2, 0);
      addShadowMesh(g, geos.sphere(0.24, 8, 6), mats.windowCool, 0, 19.7, 0);
      addWindowGrid(g, geos, mats.windowCool, 2.85, 7.0, 2.85, 8, 1.8);
      addWindowGrid(g, geos, mats.windowCool, 2.25, 4.8, 2.25, 6, 9.4);
    }
  } else if (type === 'industrial') {
    const heightScale = 0.8 + Math.min(6, level) * 0.22;
    addShadowMesh(g, geos.box(3.1, 1.45 * heightScale, 2.5), mats.industrialWall, -0.1, 0.1 + 0.72 * heightScale, 0.1);
    const ridgeGeo = geos.box(0.85, 0.35, 2.52);
    for (let i = -1; i <= 1; i++) {
      addShadowMesh(g, ridgeGeo, level >= 5 ? mats.solarPanel : mats.slateRoof, i * 0.95 - 0.1, 0.25 + 1.45 * heightScale, 0.1);
    }
    addShadowMesh(g, geos.box(1.3, 0.65, 0.7), mats.copperAccent, 0.6, 0.42, 1.45);
    addShadowMesh(g, geos.box(0.45, 0.45, 0.45), mats.wasteOrange, -0.8, 0.32, 1.5);

    if (level >= 2) {
      addShadowMesh(g, geos.cyl(0.48, 0.48, 1.8 * heightScale, 10), mats.brushedMetal, 1.25, 0.1 + 0.9 * heightScale, -0.8);
    }
    if (level >= 2 && level < 5) {
      const stackH = 1.6 + level * 0.45;
      addShadowMesh(g, geos.cyl(0.18, 0.26, stackH, 8), mats.brick, -1.05, 0.1 + stackH / 2, -0.85);
      emitters.push({ localPos: new THREE.Vector3(-1.05, 0.15 + stackH, -0.85) });
      if (level >= 3) {
        addShadowMesh(g, geos.cyl(0.16, 0.22, stackH * 0.9, 8), mats.darkSteel, -0.45, 0.1 + stackH * 0.45, -0.85);
        emitters.push({ localPos: new THREE.Vector3(-0.45, 0.15 + stackH * 0.9, -0.85) });
      }
    } else if (level >= 5) {
      addShadowMesh(g, geos.sphere(0.85, 10, 8), mats.glassFacade, 0.75, 2.75, -0.5);
      if (level >= 6) {
        addShadowMesh(g, geos.box(1.8, 1.2, 1.6), mats.plasterWhite, -0.55, 2.8, 0.2);
        addWindowGrid(g, geos, mats.windowCool, 1.8, 0.9, 1.6, 2, 2.3);
      }
    }
    addWindowGrid(g, geos, mats.windowWarm, 3.1, 0.65, 2.5, 1, 0.45);
  } else if (type === 'metal_mine') {
    addShadowMesh(g, geos.box(2.2, 1.65, 1.9), mats.darkSteel, 0.55, 0.92, 0.35);
    addShadowMesh(g, geos.box(2.35, 0.2, 2.05), mats.copperAccent, 0.55, 1.82, 0.35);
    addShadowMesh(g, geos.cyl(0.65, 0.85, 1.1, 8), mats.metalOre, -0.95, 0.65, 0.9);
    addShadowMesh(g, geos.box(0.18, 3.3, 0.18), mats.darkSteel, -1.25, 1.75, -0.65);
    addShadowMesh(g, geos.box(0.18, 3.3, 0.18), mats.darkSteel, -0.45, 1.75, -0.65);
    addShadowMesh(g, geos.box(1.1, 0.25, 0.45), mats.markingYellow, -0.85, 3.35, -0.65);
    const conveyor = addShadowMesh(g, geos.box(1.6, 0.22, 0.4), mats.brushedMetal, -0.15, 1.55, 0.25);
    conveyor.rotation.z = -0.35;
    addShadowMesh(g, geos.cyl(0.2, 0.3, 3.4, 8), mats.brick, 0.25, 1.8, -0.85);
    addShadowMesh(g, geos.cyl(0.2, 0.3, 3.0, 8), mats.darkSteel, 1.05, 1.6, -0.85);
    emitters.push({ localPos: new THREE.Vector3(0.25, 3.55, -0.85) });
    emitters.push({ localPos: new THREE.Vector3(1.05, 3.15, -0.85) });
    addWindowGrid(g, geos, mats.windowWarm, 2.2, 0.7, 1.9, 1, 0.45);
  } else if (type === 'hightech_factory') {
    addShadowMesh(g, geos.box(3.2, 1.45, 2.4), mats.plasterWhite, 0, 0.82, 0.1);
    addShadowMesh(g, geos.box(1.4, 2.45, 1.6), mats.glassFacade, -0.75, 1.32, -0.2);
    addShadowMesh(g, geos.sphere(0.82, 12, 8), mats.glassFacade, 0.85, 1.55, 0.1);
    addShadowMesh(g, geos.box(1.65, 0.08, 1.3), mats.solarPanel, 0.75, 1.62, 0.75);
    addShadowMesh(g, geos.box(3.3, 0.16, 2.5), mats.brushedMetal, 0, 1.58, 0.1);
    addWindowGrid(g, geos, mats.windowCool, 3.2, 1.05, 2.4, 2, 0.32);
  } else if (type === 'monument') {
    addShadowMesh(g, geos.box(3.4, 0.35, 3.4), mats.plasterWhite, 0, 0.26, 0);
    addShadowMesh(g, geos.box(2.4, 0.35, 2.4), mats.concrete, 0, 0.6, 0);
    addShadowMesh(g, geos.box(0.55, 2.2, 0.55), mats.plasterCream, -0.85, 1.85, 0);
    addShadowMesh(g, geos.box(0.55, 2.2, 0.55), mats.plasterCream, 0.85, 1.85, 0);
    addShadowMesh(g, geos.box(2.4, 0.48, 0.75), mats.plasterWhite, 0, 3.1, 0);
    addShadowMesh(g, geos.cyl(0.28, 0.55, 3.8, 4), mats.plasterWhite, 0, 5.1, 0);
    addShadowMesh(g, geos.cone(0.32, 0.9, 4), mats.goldAccent, 0, 7.35, 0);
    addShadowMesh(g, geos.cyl(0.45, 0.45, 0.12, 12), mats.waterTankBlue, 0, 0.82, 1.0);
  } else if (type === 'luxury_hotel') {
    addShadowMesh(g, geos.box(3.4, 0.9, 3.3), mats.plasterCream, 0, 0.55, 0);
    addShadowMesh(g, geos.box(1.5, 0.12, 1.15), mats.waterTankBlue, 0.75, 1.04, 0.9);
    addShadowMesh(g, geos.box(2.8, 5.4, 1.75), mats.plasterWhite, 0, 3.7, -0.55);
    addShadowMesh(g, geos.box(1.6, 3.9, 1.6), mats.glassFacade, -0.7, 2.95, 0.55);
    addShadowMesh(g, geos.box(2.95, 0.24, 1.9), mats.goldAccent, 0, 6.5, -0.55);
    addShadowMesh(g, geos.box(1.4, 0.65, 1.1), mats.glassFacade, 0, 6.95, -0.55);
    addWindowGrid(g, geos, mats.windowWarm, 2.8, 5.0, 1.75, 7, 1.2);
  } else if (type === 'scenic_park') {
    addShadowMesh(g, geos.box(3.4, 0.1, 3.4), mats.parkGrass, 0, 0.14, 0, false, true);
    addShadowMesh(g, geos.cyl(0.9, 1.0, 0.35, 8), mats.concrete, 0, 0.32, 0);
    addShadowMesh(g, geos.cyl(0.08, 0.1, 1.1, 6), mats.copperAccent, -0.55, 0.95, -0.55);
    addShadowMesh(g, geos.cyl(0.08, 0.1, 1.1, 6), mats.copperAccent, 0.55, 0.95, -0.55);
    addShadowMesh(g, geos.cyl(0.08, 0.1, 1.1, 6), mats.copperAccent, -0.55, 0.95, 0.55);
    addShadowMesh(g, geos.cyl(0.08, 0.1, 1.1, 6), mats.copperAccent, 0.55, 0.95, 0.55);
    addShadowMesh(g, geos.cone(1.05, 0.65, 8), mats.terracottaRoof, 0, 1.75, 0);
  } else if (type === 'power_coal') {
    addShadowMesh(g, geos.box(2.6, 1.6, 2.0), mats.industrialWall, 0.35, 0.9, 0.35);
    addShadowMesh(g, geos.box(1.1, 0.7, 0.8), mats.markingYellow, 1.25, 0.45, -1.05);
    addShadowMesh(g, geos.cone(0.85, 0.75, 7), mats.coalPile, -1.05, 0.48, 1.05);
    const chimGeo = geos.cyl(0.28, 0.48, 3.2, 10);
    const capGeo = geos.cyl(0.3, 0.3, 0.2, 10);
    addShadowMesh(g, chimGeo, mats.concrete, -0.95, 1.7, -0.85);
    addShadowMesh(g, chimGeo, mats.concrete, 0.05, 1.7, -0.95);
    addShadowMesh(g, capGeo, mats.hospitalRed, -0.95, 3.2, -0.85);
    addShadowMesh(g, capGeo, mats.hospitalRed, 0.05, 3.2, -0.95);
    emitters.push({ localPos: new THREE.Vector3(-0.95, 3.35, -0.85) });
    emitters.push({ localPos: new THREE.Vector3(0.05, 3.35, -0.95) });
  } else if (type === 'power_solar') {
    addShadowMesh(g, geos.box(1.1, 0.75, 1.1), mats.plasterWhite, -1.15, 0.47, -1.15);
    addShadowMesh(g, geos.box(0.45, 0.5, 0.45), mats.markingYellow, -1.15, 0.35, 1.15);
    const legGeo = geos.cyl(0.07, 0.09, 0.45, 6);
    const panGeo = geos.box(1.05, 0.07, 0.82);
    for (let ix = 0; ix < 2; ix++) {
      for (let iz = 0; iz < 3; iz++) {
        const px = -0.3 + ix * 1.3;
        const pz = -1.1 + iz * 1.1;
        addShadowMesh(g, legGeo, mats.darkSteel, px, 0.3, pz);
        const panel = addShadowMesh(g, panGeo, mats.solarPanel, px, 0.58, pz);
        panel.rotation.x = 0.42;
      }
    }
  } else if (type === 'water_tower') {
    addShadowMesh(g, geos.box(1.5, 0.7, 1.5), mats.concrete, 0, 0.45, 0);
    const legGeo = geos.cyl(0.08, 0.11, 2.2, 6);
    for (const [lx, lz] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) {
      addShadowMesh(g, legGeo, mats.darkSteel, lx, 1.2, lz);
    }
    addShadowMesh(g, geos.cyl(0.95, 0.9, 1.25, 12), mats.waterTankBlue, 0, 2.85, 0);
    addShadowMesh(g, geos.cone(1.02, 0.55, 12), mats.plasterWhite, 0, 3.75, 0);
    addShadowMesh(g, geos.cyl(0.14, 0.14, 2.1, 8), mats.brushedMetal, 0, 1.25, 0);
  } else if (type === 'park') {
    addShadowMesh(g, geos.box(3.4, 0.04, 0.55), mats.sidewalk, 0, 0.12, 0, false, true);
    addShadowMesh(g, geos.box(0.55, 0.04, 3.4), mats.sidewalk, 0, 0.12, 0, false, true);
    addShadowMesh(g, geos.cyl(0.68, 0.74, 0.28, 12), mats.concrete, 0, 0.24, 0);
    addShadowMesh(g, geos.cyl(0.55, 0.55, 0.18, 12), mats.waterTankBlue, 0, 0.32, 0);
    addShadowMesh(g, geos.cyl(0.14, 0.18, 0.55, 8), mats.concrete, 0, 0.52, 0);
  } else if (type === 'police') {
    addShadowMesh(g, geos.box(3.0, 1.75, 2.3), mats.plasterWhite, 0, 0.97, -0.2);
    addShadowMesh(g, geos.box(3.1, 0.24, 2.4), mats.policeBlue, 0, 1.92, -0.2);
    addShadowMesh(g, geos.box(1.1, 0.95, 0.7), mats.concrete, -0.8, 0.57, 1.1);
    addShadowMesh(g, geos.box(0.95, 0.35, 0.15), mats.policeBlue, 0.4, 2.15, 0.95);
    addShadowMesh(g, geos.cyl(0.14, 0.14, 0.24, 8), mats.windowCool, 0.9, 2.15, 0.2);
    addWindowGrid(g, geos, mats.windowCool, 3.0, 1.3, 2.3, 2, 0.35);
  } else if (type === 'police_hq') {
    addShadowMesh(g, geos.box(3.4, 1.4, 3.1), mats.darkSteel, 0, 0.8, 0);
    addShadowMesh(g, geos.box(2.7, 3.0, 2.2), mats.plasterWhite, 0, 2.9, -0.15);
    addShadowMesh(g, geos.box(2.85, 0.28, 2.35), mats.policeBlue, 0, 4.45, -0.15);
    addShadowMesh(g, geos.cyl(0.72, 0.72, 0.1, 14), mats.darkSteel, -0.65, 4.62, -0.15);
    addShadowMesh(g, geos.box(0.5, 0.04, 0.12), mats.markingYellow, -0.65, 4.68, -0.15);
    addShadowMesh(g, geos.cyl(0.06, 0.12, 1.5, 6), mats.brushedMetal, 0.85, 5.25, -0.45);
    addShadowMesh(g, geos.sphere(0.24, 8, 6), mats.windowCool, 0.85, 6.0, -0.45);
    addWindowGrid(g, geos, mats.windowCool, 2.7, 2.5, 2.2, 3, 1.6);
  } else if (type === 'hospital') {
    addShadowMesh(g, geos.box(3.2, 2.2, 1.6), mats.plasterWhite, 0, 1.2, -0.45);
    addShadowMesh(g, geos.box(1.4, 1.5, 1.5), mats.plasterWhite, -0.8, 0.85, 0.75);
    addShadowMesh(g, geos.box(1.2, 0.85, 0.9), mats.glassFacade, 0.85, 0.52, 0.75);
    addShadowMesh(g, geos.box(0.7, 0.2, 0.12), mats.hospitalRed, 0, 1.85, 0.42);
    addShadowMesh(g, geos.box(0.2, 0.7, 0.12), mats.hospitalRed, 0, 1.85, 0.42);
    addShadowMesh(g, geos.cyl(0.68, 0.68, 0.08, 14), mats.darkSteel, 0.75, 2.34, -0.45);
    addShadowMesh(g, geos.box(0.55, 0.04, 0.12), mats.markingYellow, 0.75, 2.39, -0.45);
    addWindowGrid(g, geos, mats.windowCool, 3.2, 1.7, 1.6, 2, 0.35);
  } else if (type === 'waste') {
    addShadowMesh(g, geos.box(2.3, 1.35, 1.9), mats.industrialWall, -0.45, 0.77, -0.45);
    addShadowMesh(g, geos.box(2.45, 0.2, 2.05), mats.wasteOrange, -0.45, 1.52, -0.45);
    addShadowMesh(g, geos.box(0.7, 0.55, 1.1), mats.wasteOrange, 1.15, 0.37, 0.75);
    addShadowMesh(g, geos.box(0.7, 0.55, 1.1), mats.policeBlue, 0.25, 0.37, 1.05);
    addShadowMesh(g, geos.box(0.7, 0.55, 1.1), mats.parkGrass, -0.65, 0.37, 1.05);
  } else if (type === 'train_station') {
    // Grand passenger railway station with arched glass canopy, platforms & clock tower
    addShadowMesh(g, geos.box(TILE_SIZE * 0.96, 0.2, 1.1), mats.railBallast, 0, 0.14, 0.95, false, true);
    addShadowMesh(g, geos.box(TILE_SIZE * 0.96, 0.07, 0.08), mats.railSteel, 0, 0.26, 0.62, false, false);
    addShadowMesh(g, geos.box(TILE_SIZE * 0.96, 0.07, 0.08), mats.railSteel, 0, 0.26, 1.28, false, false);
    addShadowMesh(g, geos.box(3.4, 0.24, 1.05), mats.concrete, 0, 0.2, 0.1);
    addShadowMesh(g, geos.box(3.2, 1.55, 1.55), mats.brick, -0.15, 0.95, -0.85);
    addShadowMesh(g, geos.box(3.35, 0.24, 1.75), mats.slateRoof, -0.15, 1.82, -0.85);
    addShadowMesh(g, geos.box(2.85, 0.95, 1.25), mats.glassFacade, 0, 1.38, 0.85);
    addShadowMesh(g, geos.box(3.05, 0.14, 1.4), mats.darkSteel, 0, 1.9, 0.85);
    // Clock tower
    addShadowMesh(g, geos.box(0.75, 2.7, 0.75), mats.plasterCream, 1.15, 1.5, -0.95);
    addShadowMesh(g, geos.cone(0.58, 0.72, 4), mats.copperAccent, 1.15, 3.2, -0.95);
    addShadowMesh(g, geos.box(0.32, 0.32, 0.8), mats.goldAccent, 1.15, 2.45, -0.95, false, false);
    addWindowGrid(g, geos, mats.windowWarm, 3.2, 1.1, 1.55, 2, 0.35);
  } else if (type === 'freight_station') {
    // Rail freight depot with gantry crane, containers & siding
    addShadowMesh(g, geos.box(TILE_SIZE * 0.96, 0.2, 1.1), mats.railBallast, 0, 0.14, -1.05, false, true);
    addShadowMesh(g, geos.box(TILE_SIZE * 0.96, 0.07, 0.08), mats.railSteel, 0, 0.26, -1.38, false, false);
    addShadowMesh(g, geos.box(TILE_SIZE * 0.96, 0.07, 0.08), mats.railSteel, 0, 0.26, -0.72, false, false);
    // Loading warehouse
    addShadowMesh(g, geos.box(2.9, 1.35, 1.35), mats.industrialWall, 0.1, 0.8, 0.85);
    addShadowMesh(g, geos.box(3.05, 0.16, 1.5), mats.freightWagonAmber, 0.1, 1.55, 0.85);
    // Container crane spanning track
    addShadowMesh(g, geos.box(0.18, 2.35, 0.18), mats.markingYellow, -0.95, 1.3, -1.55);
    addShadowMesh(g, geos.box(0.18, 2.35, 0.18), mats.markingYellow, 0.95, 1.3, -1.55);
    addShadowMesh(g, geos.box(0.18, 2.35, 0.18), mats.markingYellow, -0.95, 1.3, -0.25);
    addShadowMesh(g, geos.box(0.18, 2.35, 0.18), mats.markingYellow, 0.95, 1.3, -0.25);
    addShadowMesh(g, geos.box(2.2, 0.22, 1.55), mats.markingYellow, 0, 2.5, -0.9);
    // Stacked containers
    addShadowMesh(g, geos.box(1.35, 0.5, 0.6), mats.policeBlue, -0.75, 0.36, 0.05);
    addShadowMesh(g, geos.box(1.35, 0.5, 0.6), mats.hospitalRed, 0.85, 0.36, 0.05);
    addShadowMesh(g, geos.box(1.35, 0.5, 0.6), mats.transitTeal, -0.75, 0.88, 0.05);
  } else if (type === 'hydro_dam') {
    // Massive alpine concrete hydroelectric dam with spillway & turbine substation
    addShadowMesh(g, geos.box(3.6, 2.4, 1.35), mats.damConcrete, 0, 1.3, -0.65);
    addShadowMesh(g, geos.box(3.75, 0.25, 1.55), mats.concrete, 0, 2.55, -0.65);
    // Angled spillway chute + rushing turquoise water
    const chute = addShadowMesh(g, geos.box(2.1, 0.26, 2.35), mats.damConcrete, 0, 1.05, 0.35);
    chute.rotation.x = 0.52;
    const rush = addShadowMesh(g, geos.box(1.75, 0.14, 2.3), mats.poolWater, 0, 1.18, 0.38, false, false);
    rush.rotation.x = 0.52;
    addShadowMesh(g, geos.box(2.6, 0.16, 1.1), mats.poolWater, 0, 0.22, 1.28, false, true);
    // Powerhouse & transformer coils
    addShadowMesh(g, geos.box(1.1, 1.05, 0.9), mats.industrialWall, 1.25, 0.65, 1.05);
    addShadowMesh(g, geos.cyl(0.14, 0.16, 0.85, 6), mats.copperAccent, 1.25, 1.55, 1.05);
  } else if (type === 'mountain_chalet') {
    // Authentic alpine timber & stone chalet with snow roof & warm balcony
    addShadowMesh(g, geos.box(3.1, 0.65, 2.9), mats.damConcrete, 0, 0.42, 0);
    addShadowMesh(g, geos.box(2.55, 1.45, 2.25), mats.chaletWood, 0, 1.4, -0.05);
    addShadowMesh(g, geos.box(2.85, 0.18, 0.72), mats.chaletWood, 0, 1.35, 1.15);
    const roof = addShadowMesh(g, geos.cone(2.15, 1.2, 4), mats.snowSlope, 0, 2.7, -0.05);
    roof.rotation.y = Math.PI / 4;
    addShadowMesh(g, geos.box(0.38, 1.1, 0.38), mats.brick, -0.75, 2.65, -0.55);
    emitters.push({ localPos: new THREE.Vector3(-0.75, 3.25, -0.55) });
    addWindowGrid(g, geos, mats.windowWarm, 2.55, 1.05, 2.25, 2, 0.85);
  } else if (type === 'border_outpost') {
    // Fortified alpine surveillance watchtower & radar post
    addShadowMesh(g, geos.box(2.9, 1.1, 2.9), mats.damConcrete, 0, 0.65, 0);
    addShadowMesh(g, geos.box(1.6, 2.6, 1.6), mats.armorGreen, -0.25, 2.35, -0.25);
    addShadowMesh(g, geos.box(1.85, 0.6, 1.85), mats.glassFacade, -0.25, 3.85, -0.25);
    addShadowMesh(g, geos.box(1.95, 0.18, 1.95), mats.darkSteel, -0.25, 4.22, -0.25);
    addShadowMesh(g, geos.cyl(0.08, 0.1, 1.05, 6), mats.brushedMetal, 0.45, 4.75, -0.25);
    addShadowMesh(g, geos.sphere(0.24, 8, 6), mats.borderPost, 0.45, 5.3, -0.25, false, false);
    addShadowMesh(g, geos.box(1.15, 0.32, 0.16), mats.borderPost, 0.9, 1.3, 1.1);
  }

  return { group: g, emitters };
}

/** Realistic Large Cargo Container Ship (~8.6m long) */
export function createCargoShipGroup(mats: MaterialLibrary, geos: GeometryCache): THREE.Group {
  const g = new THREE.Group();
  // Scaled hull & steel deck
  addShadowMesh(g, geos.box(2.4, 0.95, 8.2), mats.hullRed, 0, 0.36, 0);
  addShadowMesh(g, geos.box(2.2, 0.32, 7.8), mats.darkSteel, 0, 0.94, 0);
  const bow = addShadowMesh(g, geos.cone(1.15, 1.6, 4), mats.hullRed, 0, 0.52, 4.65);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.z = Math.PI / 4;

  // Aft bridge superstructure
  addShadowMesh(g, geos.box(1.95, 1.75, 1.7), mats.plasterWhite, 0, 1.85, -2.75);
  addShadowMesh(g, geos.box(2.2, 0.42, 1.1), mats.glassFacade, 0, 2.45, -2.55);
  addShadowMesh(g, geos.cyl(0.18, 0.24, 1.05, 8), mats.markingYellow, 0, 3.15, -3.1);

  // Stacked TEU container bays
  const bayMats = [mats.waterTankBlue, mats.transitTeal, mats.hospitalRed, mats.markingYellow];
  for (let bz = -1; bz <= 1; bz++) {
    for (let bx = -1; bx <= 1; bx += 2) {
      addShadowMesh(g, geos.box(0.88, 0.62, 1.65), bayMats[(bz + 2 + (bx > 0 ? 1 : 0)) % 4], bx * 0.48, 1.4, bz * 1.85);
      addShadowMesh(g, geos.box(0.88, 0.62, 1.65), bayMats[(bz + 3) % 4], bx * 0.48, 2.02, bz * 1.85);
    }
  }
  return g;
}

/** Realistic Large White Cruise Liner (~9.8m long) */
export function createCruiseShipGroup(mats: MaterialLibrary, geos: GeometryCache): THREE.Group {
  const g = new THREE.Group();
  // Sleek white hull & bow
  addShadowMesh(g, geos.box(2.55, 0.9, 8.8), mats.plasterWhite, 0, 0.4, 0);
  addShadowMesh(g, geos.box(2.6, 0.28, 8.9), mats.airlineBlue, 0, 0.12, 0);
  const bow = addShadowMesh(g, geos.cone(1.25, 1.9, 4), mats.plasterWhite, 0, 0.56, 5.1);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.z = Math.PI / 4;

  // Multi-tier glass passenger decks
  addShadowMesh(g, geos.box(2.3, 0.85, 7.2), mats.plasterWhite, 0, 1.25, -0.2);
  addShadowMesh(g, geos.box(2.38, 0.45, 6.9), mats.windowWarm, 0, 1.25, -0.2, false, false);
  addShadowMesh(g, geos.box(2.05, 0.8, 6.1), mats.plasterWhite, 0, 2.05, -0.35);
  addShadowMesh(g, geos.box(2.12, 0.4, 5.8), mats.glassFacade, 0, 2.08, -0.35, false, false);
  // Top lido deck + swimming pool + funnel
  addShadowMesh(g, geos.box(1.5, 0.14, 2.2), mats.waterTankBlue, 0, 2.52, 0.7);
  addShadowMesh(g, geos.cyl(0.28, 0.42, 1.25, 8), mats.airlineBlue, 0, 3.05, -2.1);
  return g;
}

/** Large, well-proportioned Commercial Airliner (~6m wingspan) with retractable landing gear */
export function createAirplaneGroup(mats: MaterialLibrary, geos: GeometryCache): THREE.Group {
  const g = new THREE.Group();
  // Long fuselage along +Z
  const fuse = addShadowMesh(g, geos.cyl(0.38, 0.44, 5.6, 12), mats.plasterWhite, 0, 0, 0);
  fuse.rotation.x = Math.PI / 2;
  const nose = addShadowMesh(g, geos.cone(0.38, 1.35, 12), mats.plasterWhite, 0, 0, 3.45);
  nose.rotation.x = Math.PI / 2;
  // Cockpit visor & cabin window stripe
  addShadowMesh(g, geos.box(0.46, 0.22, 0.62), mats.glassFacade, 0, 0.2, 2.65);
  addShadowMesh(g, geos.box(0.84, 0.14, 3.8), mats.windowCool, 0, 0.12, 0.2, false, false);

  // Swept wide wings
  const wingL = addShadowMesh(g, geos.box(3.45, 0.1, 1.05), mats.brushedMetal, -1.85, -0.06, 0.15);
  wingL.rotation.y = 0.24;
  const wingR = addShadowMesh(g, geos.box(3.45, 0.1, 1.05), mats.brushedMetal, 1.85, -0.06, 0.15);
  wingR.rotation.y = -0.24;

  // Twin high-bypass under-wing jet engines
  const engL = addShadowMesh(g, geos.cyl(0.2, 0.2, 0.92, 10), mats.airlineBlue, -1.42, -0.26, 0.42);
  engL.rotation.x = Math.PI / 2;
  const engR = addShadowMesh(g, geos.cyl(0.2, 0.2, 0.92, 10), mats.airlineBlue, 1.42, -0.26, 0.42);
  engR.rotation.x = Math.PI / 2;

  // Tall vertical tailfin + horizontal stabilizers
  addShadowMesh(g, geos.box(0.12, 1.55, 1.15), mats.airlineBlue, 0, 0.85, -2.45);
  addShadowMesh(g, geos.box(1.95, 0.08, 0.62), mats.brushedMetal, 0, 0.1, -2.55);

  // Retractable landing gear subgroup (visible on ground/approach, retracted in cruise)
  const gear = new THREE.Group();
  addShadowMesh(gear, geos.cyl(0.04, 0.04, 0.45, 6), mats.darkSteel, 0, -0.45, 2.15, false, false);
  addShadowMesh(gear, geos.cyl(0.11, 0.11, 0.14, 8), mats.coalPile, 0, -0.68, 2.15, false, false);
  addShadowMesh(gear, geos.cyl(0.05, 0.05, 0.48, 6), mats.darkSteel, -0.68, -0.45, -0.15, false, false);
  addShadowMesh(gear, geos.cyl(0.14, 0.14, 0.16, 8), mats.coalPile, -0.68, -0.68, -0.15, false, false);
  addShadowMesh(gear, geos.cyl(0.05, 0.05, 0.48, 6), mats.darkSteel, 0.68, -0.45, -0.15, false, false);
  addShadowMesh(gear, geos.cyl(0.14, 0.14, 0.16, 8), mats.coalPile, 0.68, -0.68, -0.15, false, false);
  g.add(gear);
  g.userData.landingGear = gear;

  return g;
}
