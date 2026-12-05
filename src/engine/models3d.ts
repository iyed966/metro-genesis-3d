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

export function createRoadGroup(
  mats: MaterialLibrary,
  geos: GeometryCache,
  neighbors: { n: boolean; s: boolean; e: boolean; w: boolean },
  isHighway: boolean,
  hasBusStop = false,
): THREE.Group {
  const g = new THREE.Group();
  const s = TILE_SIZE;
  const roadW = isHighway ? s * 0.82 : s * 0.64;
  const roadMat = isHighway ? mats.highwayDeck : mats.asphalt;
  const markMat = isHighway ? mats.markingYellow : mats.markingWhite;

  // Grounding slab under road so gentle slopes stay flush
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

  // Bus Stop Shelter & Transit Totem on sidewalk corner
  if (hasBusStop && !isHighway) {
    const sx = -s * 0.39;
    const sz = -s * 0.36;
    // Shelter glass & steel frame
    addShadowMesh(g, geos.box(0.95, 0.08, 0.44), mats.transitTeal, sx + 0.35, 0.68, sz);
    addShadowMesh(g, geos.box(0.88, 0.52, 0.06), mats.glassFacade, sx + 0.35, 0.38, sz - 0.16);
    addShadowMesh(g, geos.cyl(0.035, 0.04, 0.54, 6), mats.darkSteel, sx - 0.05, 0.38, sz - 0.14);
    addShadowMesh(g, geos.cyl(0.035, 0.04, 0.54, 6), mats.darkSteel, sx + 0.75, 0.38, sz - 0.14);
    // Yellow bench + Bus Stop Totem pole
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

  return g;
}

export function createBridgeGroup(
  mats: MaterialLibrary,
  geos: GeometryCache,
  neighbors: { n: boolean; s: boolean; e: boolean; w: boolean },
  hasBusStop = false,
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

  if (hasBusStop) {
    addShadowMesh(g, geos.box(0.24, 0.3, 0.1), mats.transitTeal, -s * 0.36, deckY + 0.45, -s * 0.36);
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

export function createBuildingGroup(
  type: BuildingType,
  level: number,
  mats: MaterialLibrary,
  geos: GeometryCache,
): BuiltModelResult {
  const g = new THREE.Group();
  const emitters: ChimneyEmitter[] = [];

  // Engineered foundation plinth extending below ground (-0.8m) so sloped terrain never exposes gaps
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
  } else if (type === 'seaport') {
    // Port Maritime: Concrete Quay Pier + Gantry Crane + Shipping Containers + Harbor Warehouse
    addShadowMesh(g, geos.box(3.9, 0.52, 3.7), mats.concrete, -0.45, 0.36, 0);
    // Pilings
    addShadowMesh(g, geos.cyl(0.18, 0.22, 1.6, 8), mats.darkSteel, -2.0, -0.4, -1.5);
    addShadowMesh(g, geos.cyl(0.18, 0.22, 1.6, 8), mats.darkSteel, -2.0, -0.4, 1.5);
    // Harbor Warehouse + Port Control
    addShadowMesh(g, geos.box(1.75, 1.3, 1.85), mats.industrialWall, 0.95, 1.2, -0.75);
    addShadowMesh(g, geos.box(1.85, 0.18, 1.95), mats.waterTankBlue, 0.95, 1.92, -0.75);
    addShadowMesh(g, geos.box(0.85, 2.2, 0.85), mats.plasterWhite, 1.15, 1.65, 1.05);
    addShadowMesh(g, geos.box(0.95, 0.45, 0.95), mats.glassFacade, 1.15, 2.85, 1.05);
    // Stacked Shipping Containers
    addShadowMesh(g, geos.box(1.15, 0.55, 0.55), mats.hospitalRed, -0.65, 0.9, 1.15);
    addShadowMesh(g, geos.box(1.15, 0.55, 0.55), mats.policeBlue, -0.65, 0.9, 0.52);
    addShadowMesh(g, geos.box(1.15, 0.55, 0.55), mats.transitTeal, -0.65, 1.46, 0.84);
    addShadowMesh(g, geos.box(1.15, 0.55, 0.55), mats.markingYellow, -0.65, 0.9, -1.1);
    // Gantry Crane extending over coastal water (-X direction)
    addShadowMesh(g, geos.box(0.18, 2.8, 0.18), mats.waterTankBlue, -1.35, 1.95, -0.55);
    addShadowMesh(g, geos.box(0.18, 2.8, 0.18), mats.waterTankBlue, -1.35, 1.95, 0.45);
    addShadowMesh(g, geos.box(3.3, 0.24, 0.35), mats.markingYellow, -1.75, 3.35, -0.05);
    addShadowMesh(g, geos.box(0.45, 0.3, 0.45), mats.hullRed, -2.75, 2.55, -0.05);
  } else if (type === 'airport') {
    // Aéroport International: Diagonal/Long Tarmac Apron + Runway Markings + Glass Terminal + ATC Tower + Parked Jet
    addShadowMesh(g, geos.box(3.9, 0.26, 3.9), mats.highwayDeck, 0, 0.22, 0, false, true);
    // Runway centerline dashes along Z
    for (let i = -1; i <= 1; i++) {
      addShadowMesh(g, geos.box(0.14, 0.03, 0.72), mats.markingWhite, -0.95, 0.36, i * 1.2, false, false);
    }
    addShadowMesh(g, geos.box(0.95, 0.03, 0.14), mats.markingYellow, -0.95, 0.36, 1.72, false, false);
    addShadowMesh(g, geos.box(0.95, 0.03, 0.14), mats.markingYellow, -0.95, 0.36, -1.72, false, false);
    // Curved/stepped Terminal Building
    addShadowMesh(g, geos.box(1.5, 1.25, 2.65), mats.plasterWhite, 0.95, 0.95, -0.2);
    addShadowMesh(g, geos.box(1.65, 0.18, 2.8), mats.airlineBlue, 0.95, 1.65, -0.2);
    addShadowMesh(g, geos.box(0.45, 0.85, 2.3), mats.glassFacade, 0.35, 0.8, -0.2);
    // Tall ATC Control Tower
    addShadowMesh(g, geos.cyl(0.24, 0.36, 3.4, 8), mats.plasterWhite, 1.15, 2.0, 1.25);
    addShadowMesh(g, geos.cyl(0.55, 0.38, 0.65, 8), mats.glassFacade, 1.15, 3.95, 1.25);
    addShadowMesh(g, geos.cyl(0.6, 0.6, 0.12, 8), mats.darkSteel, 1.15, 4.3, 1.25);
    addShadowMesh(g, geos.box(0.5, 0.22, 0.08), mats.windowCool, 1.15, 4.55, 1.25);
    // Parked Regional Jet at gate
    addShadowMesh(g, geos.cyl(0.14, 0.14, 1.1, 8), mats.plasterWhite, 0.05, 0.56, 0.65);
    addShadowMesh(g, geos.box(0.95, 0.05, 0.26), mats.airlineBlue, 0.05, 0.56, 0.65);
    addWindowGrid(g, geos, mats.windowCool, 1.5, 0.8, 2.65, 2, 0.45);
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
  }

  return { group: g, emitters };
}

export function createCargoShipGroup(mats: MaterialLibrary, geos: GeometryCache): THREE.Group {
  const g = new THREE.Group();
  // Hull & deck
  addShadowMesh(g, geos.box(1.3, 0.55, 4.2), mats.hullRed, 0, 0.22, 0);
  addShadowMesh(g, geos.box(1.15, 0.2, 3.9), mats.darkSteel, 0, 0.55, 0);
  // Bridge superstructure at stern
  addShadowMesh(g, geos.box(1.05, 0.95, 0.9), mats.plasterWhite, 0, 1.05, -1.35);
  addShadowMesh(g, geos.box(1.12, 0.22, 0.65), mats.glassFacade, 0, 1.35, -1.25);
  addShadowMesh(g, geos.cyl(0.1, 0.14, 0.6, 6), mats.markingYellow, 0, 1.75, -1.5);
  // Container stacks
  addShadowMesh(g, geos.box(0.95, 0.45, 0.9), mats.waterTankBlue, 0, 0.85, 0.1);
  addShadowMesh(g, geos.box(0.95, 0.45, 0.9), mats.transitTeal, 0, 0.85, 1.1);
  addShadowMesh(g, geos.box(0.85, 0.42, 0.85), mats.markingYellow, 0, 1.28, 0.55);
  return g;
}

export function createAirplaneGroup(mats: MaterialLibrary, geos: GeometryCache): THREE.Group {
  const g = new THREE.Group();
  // Fuselage along +Z
  const fuse = addShadowMesh(g, geos.cyl(0.22, 0.26, 3.2, 10), mats.plasterWhite, 0, 0, 0);
  fuse.rotation.x = Math.PI / 2;
  const nose = addShadowMesh(g, geos.cone(0.22, 0.75, 10), mats.plasterWhite, 0, 0, 1.95);
  nose.rotation.x = Math.PI / 2;
  // Cockpit visor
  addShadowMesh(g, geos.box(0.26, 0.14, 0.35), mats.glassFacade, 0, 0.12, 1.5);
  // Swept wings
  const wingL = addShadowMesh(g, geos.box(1.95, 0.06, 0.58), mats.brushedMetal, -1.05, -0.04, 0.1);
  wingL.rotation.y = 0.22;
  const wingR = addShadowMesh(g, geos.box(1.95, 0.06, 0.58), mats.brushedMetal, 1.05, -0.04, 0.1);
  wingR.rotation.y = -0.22;
  // Twin under-wing jet engines
  const engL = addShadowMesh(g, geos.cyl(0.11, 0.11, 0.52, 8), mats.airlineBlue, -0.8, -0.14, 0.25);
  engL.rotation.x = Math.PI / 2;
  const engR = addShadowMesh(g, geos.cyl(0.11, 0.11, 0.52, 8), mats.airlineBlue, 0.8, -0.14, 0.25);
  engR.rotation.x = Math.PI / 2;
  // Tailfin + horizontal stabilizers
  addShadowMesh(g, geos.box(0.08, 0.85, 0.65), mats.airlineBlue, 0, 0.48, -1.35);
  addShadowMesh(g, geos.box(1.1, 0.05, 0.35), mats.brushedMetal, 0, 0.06, -1.4);
  return g;
}
