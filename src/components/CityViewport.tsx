import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BUILDING_DEFS,
  BuildingType,
  CameraPreset,
  CityMetrics,
  GRID_SIZE,
  HALF_MAP,
  OverlayMode,
  PoliciesState,
  SimSpeed,
  TERRAFORM_COST,
  TILE_SIZE,
  TileData,
  ToolId,
  VehicleRoadNode,
} from '../types/game';
import {
  canPlaceBuilding,
  canPlaceBusStop,
  findRoadPath,
  getAdjacentRoad,
  isBridgeTile,
  isDrivable,
} from '../engine/simulation';
import { createMaterialLibrary, MaterialLibrary } from '../engine/materials';
import {
  ChimneyEmitter,
  createAirplaneGroup,
  createBridgeGroup,
  createBuildingGroup,
  createCargoShipGroup,
  createRoadGroup,
  GeometryCache,
} from '../engine/models3d';

export interface CameraControlApi {
  setPreset: (preset: CameraPreset) => void;
  jumpTo: (wx: number, wz: number) => void;
}

export interface CameraViewInfo {
  x: number;
  z: number;
  yaw: number;
}

interface CityViewportProps {
  gridRef: React.MutableRefObject<TileData[][]>;
  metricsRef: React.MutableRefObject<CityMetrics>;
  policiesRef: React.MutableRefObject<PoliciesState>;
  activeTool: ToolId;
  overlayMode: OverlayMode;
  simSpeed: SimSpeed;
  selectedTileCoord: { x: number; z: number } | null;
  sceneRevision: number;
  tileRevision: number;
  cameraControlRef: React.MutableRefObject<CameraControlApi | null>;
  onCameraMove?: (info: CameraViewInfo) => void;
  onTileAction: (x: number, z: number, isDrag: boolean) => void;
  onHoverTile: (tile: TileData | null) => void;
}

interface TileVisual {
  root: THREE.Group;
  buildingKey: string;
  emitters: ChimneyEmitter[];
  alertSprite: THREE.Sprite | null;
  alertType: string | null;
  heightApprox: number;
}

interface ActiveVehicle {
  kind: 'car' | 'truck' | 'bus';
  colorHex: number;
  path: VehicleRoadNode[];
  segIndex: number;
  segProgress: number;
  baseSpeed: number;
}

interface SmokePuff {
  active: boolean;
  x: number;
  y: number;
  z: number;
  age: number;
  life: number;
  vx: number;
  vy: number;
  vz: number;
}

interface ProtestSpot {
  wx: number;
  sy: number;
  wz: number;
  seed: number;
}

interface ShipAgent {
  group: THREE.Group;
  phase: number;
  speed: number;
  laneZ: number;
  dockX: number;
  dockZ: number;
  hasDock: boolean;
}

interface PlaneAgent {
  group: THREE.Group;
  phase: number;
  speed: number;
}

const MAX_TREES = GRID_SIZE * GRID_SIZE * 2;
const MAX_ORES = 220;
const MAX_PROTESTERS = 110;
const MAX_FLARES = 28;
const MAX_PATROLS = 72;
const MAX_TRANSIT = GRID_SIZE * GRID_SIZE;
const MAX_CARS = 44;
const MAX_TRUCKS = 24;
const MAX_BUSES = 22;
const MAX_SMOKE = 110;
const MAX_SHIPS = 6;
const MAX_PLANES = 4;

const TERRAIN_SPAN = GRID_SIZE * TILE_SIZE + 160; // 192 + 160 = 352m
const TERRAIN_SEGS = 144;
const WATER_SPAN = 460;
const WATER_SEGS = 88;
const HEIGHT_TEX_RES = 64;

// Module-level reusable math helpers (Zero GC inside render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _dummy = new THREE.Object3D();
const _dummy2 = new THREE.Object3D();
const _color = new THREE.Color();
const _color2 = new THREE.Color();
const _skyColor = new THREE.Color();
const _sunColor = new THREE.Color();
const _hemiSky = new THREE.Color();
const _hemiGround = new THREE.Color();
const _cNightSky = new THREE.Color(0x0b1528);
const _cDaySky = new THREE.Color(0x88c7ec);
const _cDuskSky = new THREE.Color(0xe88b5a);
const _cNightSun = new THREE.Color(0x8fa8d8);
const _cDaySun = new THREE.Color(0xfff5db);
const _cDuskSun = new THREE.Color(0xff9b54);
const _cNightHemiSky = new THREE.Color(0x1e293b);
const _cDayHemiSky = new THREE.Color(0xdbeafe);
const _cNightHemiGnd = new THREE.Color(0x0f172a);
const _cDayHemiGnd = new THREE.Color(0x475e3c);
const _foliagePalette = [0x2f7d3c, 0x3d8c45, 0x236932];
const _carPalette = [0xef4444, 0x3b82f6, 0xe2e8f0, 0x10b981, 0xf59e0b, 0x64748b];
const _protesterPalette = [0xe11d48, 0xf97316, 0xfacc15, 0xec4899, 0xef4444];

export function tileToWorld(gx: number, gz: number): [number, number] {
  return [
    (gx - GRID_SIZE / 2 + 0.5) * TILE_SIZE,
    (gz - GRID_SIZE / 2 + 0.5) * TILE_SIZE,
  ];
}

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/** Continuous smooth height sampling across the sculpted terrain */
export function sampleTerrainHeight(grid: TileData[][], wx: number, wz: number): number {
  const fx = wx / TILE_SIZE + GRID_SIZE / 2 - 0.5;
  const fz = wz / TILE_SIZE + GRID_SIZE / 2 - 0.5;

  const ix0 = Math.max(0, Math.min(GRID_SIZE - 1, Math.floor(fx)));
  const iz0 = Math.max(0, Math.min(GRID_SIZE - 1, Math.floor(fz)));
  const ix1 = Math.min(GRID_SIZE - 1, ix0 + 1);
  const iz1 = Math.min(GRID_SIZE - 1, iz0 + 1);

  const tx = smoothstep01(fx - ix0);
  const tz = smoothstep01(fz - iz0);

  const e00 = grid[ix0][iz0].elevation;
  const e10 = grid[ix1][iz0].elevation;
  const e01 = grid[ix0][iz1].elevation;
  const e11 = grid[ix1][iz1].elevation;

  const ex0 = e00 + (e10 - e00) * tx;
  const ex1 = e01 + (e11 - e01) * tx;
  let elev = ex0 + (ex1 - ex0) * tz;

  // Outside the 48x48 map, taper West into open ocean and East/North/South gently down/up
  const overW = Math.max(0, -HALF_MAP - wx);
  const overE = Math.max(0, wx - HALF_MAP);
  const overN = Math.max(0, -HALF_MAP - wz);
  const overS = Math.max(0, wz - HALF_MAP);

  if (overW > 0) {
    const seaBlend = smoothstep01(overW / 24);
    elev = elev * (1 - seaBlend) + -2.5 * seaBlend;
  }
  const edgeDist = Math.max(overE, overN, overS);
  if (edgeDist > 0 && overW === 0) {
    const skirtBlend = smoothstep01(edgeDist / 48);
    // Keep underwater estuary submerged beyond edges
    const targetOuter = elev < 0 ? -2.2 : Math.max(0.2, elev * 0.85);
    elev = elev * (1 - skirtBlend) + targetOuter * skirtBlend;
  }

  return elev;
}

function getTerrainBaseColor(t: TileData, smoothElev: number): number {
  if (smoothElev < -0.15) return 0x164d6e;
  if (smoothElev < 0.22 || t.terrain === 'sand') return 0xd8c698;
  if (smoothElev >= 2.8) return 0xf1f5f9; // Alpine snow peaks
  if (smoothElev >= 2.05) return 0x8994a4; // High granite
  if (t.terrain === 'mountain') return 0x67727c;
  if (t.terrain === 'metal') return t.metalStock > 0 ? 0x5c6e82 : 0x6a6c68;
  if (t.terrain === 'fertile') return 0x729c45;
  if (t.terrain === 'forest') return 0x457c43;
  if (t.terrain === 'hill') return 0x4f7c48;
  return 0x5a914e;
}

function getOverlayColor(t: TileData, mode: OverlayMode, smoothElev: number): number {
  if (smoothElev < -0.15 && mode !== 'normal') return 0x123e5e;
  if (mode === 'resources') {
    if (t.terrain === 'metal') return t.metalStock > 0 ? 0x38bdf8 : 0x64748b;
    if (t.terrain === 'fertile') return 0x84cc16;
    if (t.terrain === 'forest' || t.hasTree) return 0x16a34a;
    if (smoothElev >= 2.8) return 0xe2e8f0;
    return 0x2b3644;
  }
  if (mode === 'transit') {
    if (t.hasBusStop) return 0x14b8a6;
    if (t.busLineId > 0) return 0x0ea5e9;
    if (t.busCoverage > 0) {
      const b = t.busCoverage / 100;
      _color2.setRGB(0.12 + b * 0.08, 0.28 + b * 0.45, 0.36 + b * 0.38);
      return _color2.getHex();
    }
    if (t.building === 'seaport' || t.building === 'airport') return 0x38bdf8;
    return 0x25303d;
  }
  if (mode === 'crime') {
    if (t.hasTrafficking) return 0xdc2626;
    if (t.hasProtest) return 0xf43f5e;
    if (t.patrolAssigned) return 0x2563eb;
    const c = t.crimeLevel / 100;
    _color2.setHSL(Math.max(0, 0.34 - c * 0.34), 0.85, 0.44 - c * 0.14);
    return _color2.getHex();
  }
  if (mode === 'tourism') {
    if (
      t.building === 'monument' ||
      t.building === 'luxury_hotel' ||
      t.building === 'scenic_park' ||
      t.building === 'airport' ||
      t.building === 'seaport'
    ) {
      return 0xeab308;
    }
    if (t.pollution > 25 || t.crimeLevel > 40) return 0x7f1d1d;
    if (t.terrain === 'sand' || smoothElev >= 1.4) return 0x38bdf8;
    return 0x2c3f4d;
  }
  if (mode === 'landValue') {
    const v = t.landValue / 100;
    _color2.setHSL(0.05 + v * 0.3, 0.78, 0.34 + v * 0.22);
    return _color2.getHex();
  }
  if (mode === 'pollution') {
    const p = t.pollution / 100;
    if (p < 0.05) return 0x3b7d54;
    _color2.setHSL(Math.max(0, 0.28 - p * 0.28), 0.85, 0.45 - p * 0.16);
    return _color2.getHex();
  }
  if (mode === 'utilities') {
    if (t.hasPower && t.hasWater) return 0x10b981;
    if (t.hasPower) return 0xf59e0b;
    if (t.hasWater) return 0x06b6d4;
    return 0x334155;
  }
  return getTerrainBaseColor(t, smoothElev);
}

function isTerraformTool(tool: ToolId): boolean {
  return tool === 'terraform_dig' || tool === 'terraform_raise' || tool === 'terraform_level';
}

export const CityViewport: React.FC<CityViewportProps> = ({
  gridRef,
  metricsRef,
  policiesRef,
  activeTool,
  overlayMode,
  simSpeed,
  selectedTileCoord,
  sceneRevision,
  tileRevision,
  cameraControlRef,
  onCameraMove,
  onTileAction,
  onHoverTile,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const activeToolRef = useRef(activeTool);
  const overlayRef = useRef(overlayMode);
  const simSpeedRef = useRef(simSpeed);
  const selectedCoordRef = useRef(selectedTileCoord);
  const onTileActionRef = useRef(onTileAction);
  const onHoverTileRef = useRef(onHoverTile);
  const onCameraMoveRef = useRef(onCameraMove);

  activeToolRef.current = activeTool;
  overlayRef.current = overlayMode;
  simSpeedRef.current = simSpeed;
  selectedCoordRef.current = selectedTileCoord;
  onTileActionRef.current = onTileAction;
  onHoverTileRef.current = onHoverTile;
  onCameraMoveRef.current = onCameraMove;

  const syncSceneRef = useRef<((forceRebuildAll?: boolean) => void) | null>(null);
  const updateTerrainRef = useRef<(() => void) | null>(null);
  const refreshGhostRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x88c7ec);
    scene.fog = new THREE.FogExp2(0x88c7ec, 0.0024);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      44,
      container.clientWidth / container.clientHeight,
      0.5,
      900,
    );
    camera.position.set(78, 62, 86);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.43;
    controls.minPolarAngle = 0.24;
    controls.minDistance = 20;
    controls.maxDistance = 240;
    controls.target.set(22, 0.4, 2);
    controls.mouseButtons = {
      LEFT: null as unknown as THREE.MOUSE,
      MIDDLE: THREE.MOUSE.PAN,
      RIGHT: THREE.MOUSE.ROTATE,
    };

    // Smooth preset / mini-map camera animation state
    let camAnimTargetPos: THREE.Vector3 | null = null;
    let camAnimTargetLook: THREE.Vector3 | null = null;
    const cancelCamAnim = () => {
      camAnimTargetPos = null;
      camAnimTargetLook = null;
    };
    controls.addEventListener('start', cancelCamAnim);

    cameraControlRef.current = {
      setPreset: (preset: CameraPreset) => {
        if (preset === 'global') {
          camAnimTargetLook = new THREE.Vector3(-4, 0.2, 0);
          camAnimTargetPos = new THREE.Vector3(64, 118, 128);
        } else if (preset === 'district') {
          // Focus on coastal downtown + starter bay
          camAnimTargetLook = new THREE.Vector3(18, 0.5, 2);
          camAnimTargetPos = new THREE.Vector3(56, 36, 46);
        } else {
          // Recentrer
          camAnimTargetLook = new THREE.Vector3(10, 0.4, 0);
          camAnimTargetPos = new THREE.Vector3(74, 58, 82);
        }
      },
      jumpTo: (wx: number, wz: number) => {
        const cx = THREE.MathUtils.clamp(wx, -HALF_MAP, HALF_MAP);
        const cz = THREE.MathUtils.clamp(wz, -HALF_MAP, HALF_MAP);
        const offsetX = camera.position.x - controls.target.x;
        const offsetY = camera.position.y - controls.target.y;
        const offsetZ = camera.position.z - controls.target.z;
        camAnimTargetLook = new THREE.Vector3(cx, 0.4, cz);
        camAnimTargetPos = new THREE.Vector3(cx + offsetX, Math.max(18, offsetY), cz + offsetZ);
      },
    };

    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x3b4a33, 0.78);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff5e0, 1.9);
    sunLight.position.set(70, 95, 55);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 320;
    const d = 122;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight);
    scene.add(sunLight.target);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.36);
    rimLight.position.set(-75, 45, -70);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const mats: MaterialLibrary = createMaterialLibrary(maxAniso);
    const geos = new GeometryCache();

    // =========================================================================
    // 1. CONTINUOUS HIGH-RESOLUTION SCULPTED TERRAIN (NO BLOCKY TILES!)
    // =========================================================================
    const terrainGeo = new THREE.PlaneGeometry(
      TERRAIN_SPAN,
      TERRAIN_SPAN,
      TERRAIN_SEGS,
      TERRAIN_SEGS,
    );
    terrainGeo.rotateX(-Math.PI / 2);
    const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
    const vertCount = posAttr.count;
    const colorArray = new Float32Array(vertCount * 3);
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colorArray, 3));

    const terrainMesh = new THREE.Mesh(terrainGeo, mats.terrainContinuous);
    terrainMesh.receiveShadow = true;
    terrainMesh.castShadow = false;
    terrainMesh.layers.enable(1);
    scene.add(terrainMesh);

    // =========================================================================
    // 2. REALISTIC ANIMATED SEA WITH COASTAL DEPTH GRADIENT & SHORELINE FOAM
    // =========================================================================
    const heightTexData = new Uint8Array(HEIGHT_TEX_RES * HEIGHT_TEX_RES * 4);
    const heightTex = new THREE.DataTexture(
      heightTexData,
      HEIGHT_TEX_RES,
      HEIGHT_TEX_RES,
      THREE.RGBAFormat,
    );
    heightTex.minFilter = THREE.LinearFilter;
    heightTex.magFilter = THREE.LinearFilter;
    heightTex.wrapS = THREE.ClampToEdgeWrapping;
    heightTex.wrapT = THREE.ClampToEdgeWrapping;
    heightTex.needsUpdate = true;

    const waterUniforms = {
      uTime: { value: 0 },
      uHeightTex: { value: heightTex },
      uTerrainSpan: { value: TERRAIN_SPAN },
      uNightFactor: { value: 0 },
    };

    const waterGeo = new THREE.PlaneGeometry(WATER_SPAN, WATER_SPAN, WATER_SEGS, WATER_SEGS);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.13,
      metalness: 0.28,
      clearcoat: 0.92,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: 0.88,
    });
    waterMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = waterUniforms.uTime;
      shader.uniforms.uHeightTex = waterUniforms.uHeightTex;
      shader.uniforms.uTerrainSpan = waterUniforms.uTerrainSpan;
      shader.uniforms.uNightFactor = waterUniforms.uNightFactor;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uTime;
           varying vec2 vWaterXZ;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vWaterXZ = position.xz;
           float w1 = sin(position.x * 0.17 + uTime * 1.35) * 0.032;
           float w2 = cos(position.z * 0.21 - uTime * 1.05) * 0.026;
           float w3 = sin((position.x + position.z) * 0.28 + uTime * 1.8) * 0.015;
           transformed.y += w1 + w2 + w3;`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uTime;
           uniform sampler2D uHeightTex;
           uniform float uTerrainSpan;
           uniform float uNightFactor;
           varying vec2 vWaterXZ;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           vec2 hUv = clamp((vWaterXZ + uTerrainSpan * 0.5) / uTerrainSpan, 0.005, 0.995);
           float encodedH = texture2D(uHeightTex, hUv).r;
           float bedElev = encodedH * 8.0 - 3.0;
           float waterDepth = max(0.0, -bedElev);

           vec3 shallowCol = vec3(0.14, 0.78, 0.75);
           vec3 midCol     = vec3(0.06, 0.50, 0.78);
           vec3 deepCol    = vec3(0.03, 0.20, 0.42);

           vec3 seaCol = mix(shallowCol, midCol, smoothstep(0.08, 0.75, waterDepth));
           seaCol = mix(seaCol, deepCol, smoothstep(0.75, 1.95, waterDepth));

           // Subtle wave crest sparkle & coastal shoreline foam
           float ripple = sin(vWaterXZ.x * 0.42 + uTime * 1.9) * cos(vWaterXZ.y * 0.39 - uTime * 1.6);
           seaCol += vec3(0.04, 0.08, 0.10) * max(0.0, ripple);

           float shoreBand = 1.0 - smoothstep(0.0, 0.34, waterDepth);
           float foamWave = sin(waterDepth * 34.0 - uTime * 2.8) * 0.5 + 0.5;
           float foam = shoreBand * (0.45 + 0.55 * foamWave);
           seaCol = mix(seaCol, vec3(0.88, 0.96, 0.99), clamp(foam * 0.78, 0.0, 0.85));

           seaCol *= mix(1.0, 0.42, uNightFactor);
           diffuseColor.rgb *= seaCol;`,
        );
    };

    const waterPlane = new THREE.Mesh(waterGeo, waterMat);
    waterPlane.position.set(0, -0.02, 0);
    waterPlane.receiveShadow = true;
    waterPlane.layers.enable(1);
    scene.add(waterPlane);

    // Distant Alpine Mountain Backdrop on East/North/South (leave West open for the endless sea!)
    const backdropGroup = new THREE.Group();
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x525e69, roughness: 0.9 });
    const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.72 });
    const hillGeo = new THREE.ConeGeometry(28, 22, 7);
    const snowConeGeo = new THREE.ConeGeometry(11.5, 9.0, 7);
    const ringOffsets = [
      [12, -155],
      [96, -148],
      [154, -76],
      [158, 12],
      [148, 96],
      [82, 156],
      [-6, 154],
    ];
    for (const [hx, hz] of ringOffsets) {
      const syScale = 0.85 + Math.abs(hz % 4) * 0.22;
      const m = new THREE.Mesh(hillGeo, hillMat);
      m.position.set(hx, 6.2 * syScale, hz);
      m.scale.set(1.25 + Math.abs(hx % 3) * 0.25, syScale, 1.3);
      m.rotation.y = (hx + hz) * 0.1;
      backdropGroup.add(m);

      const cap = new THREE.Mesh(snowConeGeo, snowCapMat);
      cap.position.set(hx, 12.2 * syScale, hz);
      cap.scale.set(1.25 + Math.abs(hx % 3) * 0.25, syScale, 1.3);
      cap.rotation.y = (hx + hz) * 0.1;
      backdropGroup.add(cap);
    }
    scene.add(backdropGroup);

    const updateContinuousTerrain = () => {
      const grid = gridRef.current;
      const mode = overlayRef.current;
      const colAttr = terrainGeo.attributes.color as THREE.BufferAttribute;

      for (let i = 0; i < vertCount; i++) {
        const vx = posAttr.getX(i);
        const vz = posAttr.getZ(i);
        const vy = sampleTerrainHeight(grid, vx, vz);
        posAttr.setY(i, vy);

        const gx = Math.max(0, Math.min(GRID_SIZE - 1, Math.floor(vx / TILE_SIZE + GRID_SIZE / 2)));
        const gz = Math.max(0, Math.min(GRID_SIZE - 1, Math.floor(vz / TILE_SIZE + GRID_SIZE / 2)));
        const t = grid[gx][gz];
        const hex = getOverlayColor(t, mode, vy);
        _color.setHex(hex);
        colAttr.setXYZ(i, _color.r, _color.g, _color.b);
      }

      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      terrainGeo.computeVertexNormals();

      // Update water depth texture for coastline gradient & shoreline foam
      for (let iz = 0; iz < HEIGHT_TEX_RES; iz++) {
        const v = iz / (HEIGHT_TEX_RES - 1);
        const wz = (v - 0.5) * TERRAIN_SPAN;
        for (let ix = 0; ix < HEIGHT_TEX_RES; ix++) {
          const u = ix / (HEIGHT_TEX_RES - 1);
          const wx = (u - 0.5) * TERRAIN_SPAN;
          const elev = sampleTerrainHeight(grid, wx, wz);
          const norm = Math.max(0, Math.min(1, (elev + 3.0) / 8.0));
          const byte = Math.round(norm * 255);
          const idx = (iz * HEIGHT_TEX_RES + ix) * 4;
          heightTexData[idx] = byte;
          heightTexData[idx + 1] = byte;
          heightTexData[idx + 2] = byte;
          heightTexData[idx + 3] = 255;
        }
      }
      heightTex.needsUpdate = true;
    };
    updateTerrainRef.current = updateContinuousTerrain;

    // =========================================================================
    // 3. INSTANCED GPU MESHES (60 FPS)
    // =========================================================================
    const tileCount = GRID_SIZE * GRID_SIZE;

    const lotBaseGeo = new THREE.BoxGeometry(TILE_SIZE * 0.96, 0.36, TILE_SIZE * 0.96);
    const lotBaseMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.03 });
    const lotBaseInstanced = new THREE.InstancedMesh(lotBaseGeo, lotBaseMat, tileCount);
    lotBaseInstanced.receiveShadow = true;
    lotBaseInstanced.castShadow = false;
    lotBaseInstanced.frustumCulled = false;
    scene.add(lotBaseInstanced);

    const lampPoleGeo = new THREE.CylinderGeometry(0.04, 0.055, 1.35, 6);
    const lampPoleInstanced = new THREE.InstancedMesh(lampPoleGeo, mats.darkSteel, tileCount);
    lampPoleInstanced.castShadow = true;
    lampPoleInstanced.frustumCulled = false;
    scene.add(lampPoleInstanced);

    const lampBulbGeo = new THREE.SphereGeometry(0.1, 6, 6);
    const lampBulbInstanced = new THREE.InstancedMesh(lampBulbGeo, mats.streetLampGlow, tileCount);
    lampBulbInstanced.frustumCulled = false;
    scene.add(lampBulbInstanced);

    const transitMarkerGeo = new THREE.BoxGeometry(TILE_SIZE * 0.42, 0.08, TILE_SIZE * 0.42);
    const transitMarkerMat = new THREE.MeshBasicMaterial({
      color: 0x14b8a6,
      transparent: true,
      opacity: 0.78,
    });
    const transitInstanced = new THREE.InstancedMesh(transitMarkerGeo, transitMarkerMat, MAX_TRANSIT);
    transitInstanced.frustumCulled = false;
    scene.add(transitInstanced);

    // Metallic Ore Deposits
    const oreRockGeo = new THREE.DodecahedronGeometry(0.58, 0);
    const metalOreInstanced = new THREE.InstancedMesh(oreRockGeo, mats.metalOre, MAX_ORES);
    metalOreInstanced.castShadow = true;
    metalOreInstanced.frustumCulled = false;
    scene.add(metalOreInstanced);

    // Trees
    const trunkGeo = new THREE.CylinderGeometry(0.11, 0.16, 0.75, 6);
    const treeTrunkInstanced = new THREE.InstancedMesh(trunkGeo, mats.trunkBark, MAX_TREES);
    treeTrunkInstanced.castShadow = true;
    treeTrunkInstanced.frustumCulled = false;
    scene.add(treeTrunkInstanced);

    const crownLowerGeo = new THREE.ConeGeometry(0.62, 1.05, 7);
    const treeCrownLowerInstanced = new THREE.InstancedMesh(crownLowerGeo, mats.foliageBase, MAX_TREES);
    treeCrownLowerInstanced.castShadow = true;
    treeCrownLowerInstanced.frustumCulled = false;
    scene.add(treeCrownLowerInstanced);

    const crownUpperGeo = new THREE.ConeGeometry(0.45, 0.85, 7);
    const treeCrownUpperInstanced = new THREE.InstancedMesh(crownUpperGeo, mats.foliageBase, MAX_TREES);
    treeCrownUpperInstanced.castShadow = true;
    treeCrownUpperInstanced.frustumCulled = false;
    scene.add(treeCrownUpperInstanced);

    // Protesters + Placards + Flares + Patrol Beacons
    const protesterBodyGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.48, 6);
    const protesterInstanced = new THREE.InstancedMesh(
      protesterBodyGeo,
      mats.protesterCoat,
      MAX_PROTESTERS,
    );
    protesterInstanced.castShadow = true;
    protesterInstanced.frustumCulled = false;
    scene.add(protesterInstanced);

    const placardGeo = new THREE.BoxGeometry(0.32, 0.24, 0.04);
    const placardInstanced = new THREE.InstancedMesh(
      placardGeo,
      mats.placardRed,
      MAX_PROTESTERS,
    );
    placardInstanced.frustumCulled = false;
    scene.add(placardInstanced);

    const flareGeo = new THREE.SphereGeometry(0.16, 6, 6);
    const flareInstanced = new THREE.InstancedMesh(flareGeo, mats.flareOrange, MAX_FLARES);
    flareInstanced.frustumCulled = false;
    scene.add(flareInstanced);

    const patrolRingGeo = new THREE.RingGeometry(TILE_SIZE * 0.34, TILE_SIZE * 0.44, 16);
    patrolRingGeo.rotateX(-Math.PI / 2);
    const patrolInstanced = new THREE.InstancedMesh(patrolRingGeo, mats.patrolBeacon, MAX_PATROLS);
    patrolInstanced.frustumCulled = false;
    scene.add(patrolInstanced);

    // Vehicles
    const carBodyGeo = new THREE.BoxGeometry(0.38, 0.17, 0.72);
    const carBodyInstanced = new THREE.InstancedMesh(carBodyGeo, mats.vehicleBody, MAX_CARS);
    carBodyInstanced.castShadow = true;
    carBodyInstanced.frustumCulled = false;
    scene.add(carBodyInstanced);

    const carCabinGeo = new THREE.BoxGeometry(0.31, 0.14, 0.36);
    const carCabinInstanced = new THREE.InstancedMesh(carCabinGeo, mats.glassFacade, MAX_CARS);
    carCabinInstanced.frustumCulled = false;
    scene.add(carCabinInstanced);

    const carHeadGeo = new THREE.BoxGeometry(0.28, 0.05, 0.05);
    const carHeadInstanced = new THREE.InstancedMesh(
      carHeadGeo,
      mats.headlightGlow,
      MAX_CARS + MAX_TRUCKS + MAX_BUSES,
    );
    carHeadInstanced.frustumCulled = false;
    scene.add(carHeadInstanced);

    const truckCabGeo = new THREE.BoxGeometry(0.42, 0.28, 0.34);
    const truckCabInstanced = new THREE.InstancedMesh(truckCabGeo, mats.vehicleBody, MAX_TRUCKS);
    truckCabInstanced.castShadow = true;
    truckCabInstanced.frustumCulled = false;
    scene.add(truckCabInstanced);

    const truckCargoGeo = new THREE.BoxGeometry(0.44, 0.38, 0.68);
    const truckCargoInstanced = new THREE.InstancedMesh(truckCargoGeo, mats.plasterWhite, MAX_TRUCKS);
    truckCargoInstanced.castShadow = true;
    truckCargoInstanced.frustumCulled = false;
    scene.add(truckCargoInstanced);

    const busBodyGeo = new THREE.BoxGeometry(0.44, 0.36, 1.08);
    const busBodyInstanced = new THREE.InstancedMesh(busBodyGeo, mats.transitTeal, MAX_BUSES);
    busBodyInstanced.castShadow = true;
    busBodyInstanced.frustumCulled = false;
    scene.add(busBodyInstanced);

    // Cargo Ships & Airliners Pools
    const shipAgents: ShipAgent[] = [];
    for (let i = 0; i < MAX_SHIPS; i++) {
      const grp = createCargoShipGroup(mats, geos);
      grp.visible = false;
      scene.add(grp);
      shipAgents.push({
        group: grp,
        phase: (i / MAX_SHIPS) * Math.PI * 2,
        speed: 0.11 + (i % 3) * 0.025,
        laneZ: -58 + i * 22,
        dockX: -54,
        dockZ: -24 + i * 12,
        hasDock: false,
      });
    }

    const planeAgents: PlaneAgent[] = [];
    for (let i = 0; i < MAX_PLANES; i++) {
      const grp = createAirplaneGroup(mats, geos);
      grp.visible = false;
      scene.add(grp);
      planeAgents.push({
        group: grp,
        phase: (i / MAX_PLANES) * Math.PI * 2,
        speed: 0.17 + (i % 2) * 0.04,
      });
    }

    // Smoke Particle Pool
    const smokeGeo = new THREE.DodecahedronGeometry(0.24, 0);
    const smokeInstanced = new THREE.InstancedMesh(smokeGeo, mats.smoke, MAX_SMOKE);
    smokeInstanced.frustumCulled = false;
    scene.add(smokeInstanced);

    const smokePuffs: SmokePuff[] = Array.from({ length: MAX_SMOKE }, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      age: 0,
      life: 2.5,
      vx: 0.5,
      vy: 1.4,
      vz: -0.2,
    }));

    // Local Subtle Terrain-Hugging Hover Grid (5x5 lines around cursor when building)
    const localGridLinesVerts = new Float32Array(12 * 10 * 3); // 12 lines * 10 segments approx -> alloc generous
    const localGridGeo = new THREE.BufferGeometry();
    localGridGeo.setAttribute('position', new THREE.BufferAttribute(localGridLinesVerts, 3));
    const localGridMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.28,
    });
    const localGridLines = new THREE.LineSegments(localGridGeo, localGridMat);
    localGridLines.visible = false;
    scene.add(localGridLines);

    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);

    // Ghost Preview + Radius Ring + Selection Ring
    const ghostGroup = new THREE.Group();
    ghostGroup.visible = false;
    scene.add(ghostGroup);

    const ghostHighlightGeo = new THREE.BoxGeometry(TILE_SIZE * 0.96, 0.18, TILE_SIZE * 0.96);
    const ghostMatValid = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    const ghostMatInvalid = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    const ghostMatTerraform = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    const ghostPad = new THREE.Mesh(ghostHighlightGeo, ghostMatValid);
    ghostGroup.add(ghostPad);

    const radiusRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    let radiusRingMesh: THREE.Mesh | null = null;
    let lastGhostTool = '';
    let ghostPreviewSubgroup: THREE.Group | null = null;

    const selectRingGeo = new THREE.RingGeometry(TILE_SIZE * 0.44, TILE_SIZE * 0.52, 4);
    selectRingGeo.rotateX(-Math.PI / 2);
    selectRingGeo.rotateY(Math.PI / 4);
    const selectRingMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const selectRing = new THREE.Mesh(selectRingGeo, selectRingMat);
    selectRing.visible = false;
    scene.add(selectRing);

    const cityGroup = new THREE.Group();
    scene.add(cityGroup);

    const tileVisuals: TileVisual[][] = [];
    for (let x = 0; x < GRID_SIZE; x++) {
      const row: TileVisual[] = [];
      for (let z = 0; z < GRID_SIZE; z++) {
        const root = new THREE.Group();
        cityGroup.add(root);
        row.push({
          root,
          buildingKey: '',
          emitters: [],
          alertSprite: null,
          alertType: null,
          heightApprox: 2.0,
        });
      }
      tileVisuals.push(row);
    }

    const protestSpots: ProtestSpot[] = [];
    const vehicles: ActiveVehicle[] = [];
    const activeSeaports: { wx: number; wz: number }[] = [];
    const activeAirports: { wx: number; wy: number; wz: number }[] = [];

    const clearGroup = (grp: THREE.Group) => {
      while (grp.children.length > 0) {
        grp.remove(grp.children[0]);
      }
    };

    const getTileAnchorY = (grid: TileData[][], x: number, z: number): number => {
      const [wx, wz] = tileToWorld(x, z);
      const sampled = sampleTerrainHeight(grid, wx, wz);
      const t = grid[x][z];
      return Math.max(t.elevation, sampled);
    };

    const getRoadSurfaceY = (grid: TileData[][], t: TileData): number => {
      if (isBridgeTile(t)) return 0.46;
      const [wx, wz] = tileToWorld(t.x, t.z);
      return Math.max(0.06, sampleTerrainHeight(grid, wx, wz)) + 0.14;
    };

    const getHeightApprox = (b: BuildingType, level: number): number => {
      if (b === 'residential') return [0, 2.2, 2.9, 4.6, 5.8, 10.6, 15.2][level] || 2.5;
      if (b === 'commercial') return [0, 2.0, 2.8, 5.2, 7.8, 12.6, 19.2][level] || 2.5;
      if (b === 'industrial') return 2.4 + level * 0.55;
      if (b === 'metal_mine') return 4.1;
      if (b === 'hightech_factory') return 3.0;
      if (b === 'seaport') return 5.4;
      if (b === 'airport') return 4.8;
      if (b === 'monument') return 7.6;
      if (b === 'luxury_hotel') return 7.2;
      if (b === 'scenic_park') return 2.5;
      if (b === 'police_hq') return 6.2;
      if (b === 'power_coal' || b === 'water_tower') return 4.2;
      if (b === 'hospital' || b === 'police') return 2.7;
      return 2.0;
    };

    const syncScene = (forceRebuildAll = false) => {
      const grid = gridRef.current;

      if (forceRebuildAll) {
        vehicles.length = 0;
        for (const p of smokePuffs) p.active = false;
      }

      let lotCount = 0;
      let lampCount = 0;
      let treeCount = 0;
      let oreCount = 0;
      let patrolCount = 0;
      let transitCount = 0;
      protestSpots.length = 0;
      activeSeaports.length = 0;
      activeAirports.length = 0;

      const showTransitMarkers =
        overlayRef.current === 'transit' || activeToolRef.current === 'bus_stop';

      const pushTreeInstance = (wx: number, sy: number, wz: number, variant: number, scale: number) => {
        if (treeCount >= MAX_TREES) return;
        const tid = treeCount++;
        _color.setHex(_foliagePalette[variant % _foliagePalette.length]);

        _dummy.position.set(wx, sy + 0.32 * scale, wz);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(scale);
        _dummy.updateMatrix();
        treeTrunkInstanced.setMatrixAt(tid, _dummy.matrix);

        _dummy.position.set(wx, sy + 1.0 * scale, wz);
        _dummy.updateMatrix();
        treeCrownLowerInstanced.setMatrixAt(tid, _dummy.matrix);
        treeCrownLowerInstanced.setColorAt(tid, _color);

        _dummy.position.set(wx, sy + 1.5 * scale, wz);
        _dummy.updateMatrix();
        treeCrownUpperInstanced.setMatrixAt(tid, _dummy.matrix);
        treeCrownUpperInstanced.setColorAt(tid, _color);
      };

      for (let x = 0; x < GRID_SIZE; x++) {
        for (let z = 0; z < GRID_SIZE; z++) {
          const t = grid[x][z];
          const [wx, wz] = tileToWorld(x, z);
          const sy = Math.max(0.02, getTileAnchorY(grid, x, z));
          const bridge = isBridgeTile(t);

          if (t.building === 'seaport' && t.active !== false) {
            activeSeaports.push({ wx, wz });
          } else if (t.building === 'airport' && t.active !== false) {
            activeAirports.push({ wx, wy: sy, wz });
          }

          if (t.patrolAssigned && patrolCount < MAX_PATROLS && (t.elevation >= 0 || bridge)) {
            _dummy.position.set(wx, (bridge ? 0.48 : sy) + 0.16, wz);
            _dummy.rotation.set(0, 0, 0);
            _dummy.scale.set(1, 1, 1);
            _dummy.updateMatrix();
            patrolInstanced.setMatrixAt(patrolCount++, _dummy.matrix);
          }

          if (showTransitMarkers && (t.busLineId > 0 || t.hasBusStop) && transitCount < MAX_TRANSIT) {
            const ty = (bridge ? 0.48 : sy) + 0.17;
            _dummy.position.set(wx, ty, wz);
            _dummy.rotation.set(0, 0, 0);
            _dummy.scale.set(1, t.hasBusStop ? 2.6 : 1, 1);
            _dummy.updateMatrix();
            transitInstanced.setMatrixAt(transitCount, _dummy.matrix);
            _color.setHex(t.hasBusStop ? 0xfbbf24 : 0x14b8a6);
            transitInstanced.setColorAt(transitCount, _color);
            transitCount++;
          }

          if (t.hasProtest && (t.elevation >= 0 || bridge)) {
            protestSpots.push({ wx, sy: bridge ? 0.48 : sy + 0.12, wz, seed: x * 31 + z * 17 });
          }

          if (t.building !== 'none' && !bridge) {
            _dummy.position.set(wx, sy - 0.08, wz);
            _dummy.rotation.set(0, 0, 0);
            _dummy.scale.set(1, 1, 1);
            _dummy.updateMatrix();
            lotBaseInstanced.setMatrixAt(lotCount, _dummy.matrix);
            const lotHex =
              t.active === false
                ? 0x475569
                : t.building === 'park' || t.building === 'scenic_park'
                  ? 0x4ca657
                  : t.building === 'industrial' ||
                      t.building === 'metal_mine' ||
                      t.building === 'power_coal' ||
                      t.building === 'waste' ||
                      t.building === 'seaport' ||
                      t.building === 'airport'
                    ? 0x9ca3af
                    : t.building === 'highway'
                      ? 0x9ca3af
                      : 0x8b939e;
            _color.setHex(lotHex);
            lotBaseInstanced.setColorAt(lotCount, _color);
            lotCount++;
          }

          if (t.building === 'road') {
            const lampBaseY = bridge ? 0.44 : sy;
            const lx = wx + TILE_SIZE * 0.38;
            const lz = wz + TILE_SIZE * 0.38;
            _dummy.position.set(lx, lampBaseY + 0.72, lz);
            _dummy.rotation.set(0, 0, 0);
            _dummy.scale.set(1, 1, 1);
            _dummy.updateMatrix();
            lampPoleInstanced.setMatrixAt(lampCount, _dummy.matrix);

            _dummy.position.set(lx, lampBaseY + 1.42, lz);
            _dummy.updateMatrix();
            lampBulbInstanced.setMatrixAt(lampCount, _dummy.matrix);
            lampCount++;
          }

          if (t.terrain === 'metal' && t.metalStock > 0 && t.building === 'none' && t.elevation >= 0) {
            const ratio = Math.max(0.35, t.metalStock / Math.max(1, t.maxMetalStock));
            if (oreCount < MAX_ORES) {
              _dummy.position.set(wx - 0.55, sy + 0.25 * ratio, wz + 0.35);
              _dummy.rotation.set(0.2, x * 0.7, 0.15);
              _dummy.scale.set(0.85 * ratio, 0.65 * ratio, 0.75 * ratio);
              _dummy.updateMatrix();
              metalOreInstanced.setMatrixAt(oreCount++, _dummy.matrix);
            }
            if (oreCount < MAX_ORES) {
              _dummy.position.set(wx + 0.55, sy + 0.2 * ratio, wz - 0.4);
              _dummy.rotation.set(0.1, z * 0.9, 0.2);
              _dummy.scale.set(0.65 * ratio, 0.55 * ratio, 0.6 * ratio);
              _dummy.updateMatrix();
              metalOreInstanced.setMatrixAt(oreCount++, _dummy.matrix);
            }
          }

          if (t.building === 'none' && t.hasTree && t.elevation >= 0.08 && t.elevation < 2.55) {
            const ox = (((x * 19) % 7) - 3) * 0.22;
            const oz = (((z * 23) % 7) - 3) * 0.22;
            const treeY = sampleTerrainHeight(grid, wx + ox, wz + oz);
            const sc = 0.85 + ((x + z) % 3) * 0.13;
            pushTreeInstance(wx + ox, Math.max(0.02, treeY), wz + oz, t.treeVariant, sc);
          } else if (t.building === 'park' || t.building === 'scenic_park') {
            pushTreeInstance(wx - 1.15, sy + 0.1, wz - 1.15, 0, 0.84);
            pushTreeInstance(wx + 1.15, sy + 0.1, wz - 1.15, 1, 0.88);
            pushTreeInstance(wx - 1.15, sy + 0.1, wz + 1.15, 2, 0.82);
            pushTreeInstance(wx + 1.15, sy + 0.1, wz + 1.15, 0, 0.86);
          } else if (t.building === 'residential' && t.level === 1) {
            pushTreeInstance(wx + 1.22, sy + 0.1, wz - 1.1, 1, 0.56);
          }

          const vis = tileVisuals[x][z];
          const nRoad = z > 0 && isDrivable(grid[x][z - 1].building);
          const sRoad = z < GRID_SIZE - 1 && isDrivable(grid[x][z + 1].building);
          const eRoad = x < GRID_SIZE - 1 && isDrivable(grid[x + 1][z].building);
          const wRoad = x > 0 && isDrivable(grid[x - 1][z].building);
          const neighborKey = isDrivable(t.building)
            ? `${nRoad ? 1 : 0}${sRoad ? 1 : 0}${eRoad ? 1 : 0}${wRoad ? 1 : 0}`
            : '';

          const rootY = bridge ? 0 : sy;
          const desiredKey = `${t.building}_${t.level}_${t.terrain}_${t.rotation}_${rootY.toFixed(2)}_${bridge ? 'B' : 'R'}_${t.active ? 1 : 0}_${t.hasBusStop ? 1 : 0}_${neighborKey}`;

          if (forceRebuildAll || vis.buildingKey !== desiredKey) {
            clearGroup(vis.root);
            vis.emitters = [];
            vis.alertSprite = null;
            vis.alertType = null;
            vis.buildingKey = desiredKey;
            vis.root.position.set(wx, rootY, wz);

            if (bridge) {
              const bridgeGrp = createBridgeGroup(
                mats,
                geos,
                { n: nRoad, s: sRoad, e: eRoad, w: wRoad },
                t.hasBusStop,
              );
              vis.root.add(bridgeGrp);
              vis.heightApprox = 2.0;
            } else if (t.building === 'road' || t.building === 'highway') {
              const roadGrp = createRoadGroup(
                mats,
                geos,
                { n: nRoad, s: sRoad, e: eRoad, w: wRoad },
                t.building === 'highway',
                t.hasBusStop,
              );
              vis.root.add(roadGrp);
              vis.heightApprox = 1.6;
            } else if (t.building !== 'none') {
              const built = createBuildingGroup(t.building, t.level, mats, geos);
              built.group.rotation.y = (t.rotation * Math.PI) / 2;
              vis.root.add(built.group);
              vis.emitters = built.emitters;
              vis.heightApprox = getHeightApprox(t.building, t.level);
            } else {
              vis.heightApprox = 1.5;
            }
          } else {
            vis.root.position.set(wx, rootY, wz);
          }

          const primaryAlert = t.alerts.length > 0 ? t.alerts[0] : null;
          if (primaryAlert !== vis.alertType) {
            if (vis.alertSprite) {
              vis.root.remove(vis.alertSprite);
              vis.alertSprite = null;
            }
            vis.alertType = primaryAlert;
            if (primaryAlert && mats.alertMaterials[primaryAlert]) {
              const sprite = new THREE.Sprite(mats.alertMaterials[primaryAlert]);
              sprite.scale.set(1.65, 1.65, 1);
              sprite.position.set(0, vis.heightApprox + 1.4, 0);
              vis.root.add(sprite);
              vis.alertSprite = sprite;
            }
          }
        }
      }

      lotBaseInstanced.count = lotCount;
      lotBaseInstanced.instanceMatrix.needsUpdate = true;
      if (lotBaseInstanced.instanceColor) lotBaseInstanced.instanceColor.needsUpdate = true;

      lampPoleInstanced.count = lampCount;
      lampPoleInstanced.instanceMatrix.needsUpdate = true;
      lampBulbInstanced.count = lampCount;
      lampBulbInstanced.instanceMatrix.needsUpdate = true;

      transitInstanced.count = transitCount;
      transitInstanced.instanceMatrix.needsUpdate = true;
      if (transitInstanced.instanceColor) transitInstanced.instanceColor.needsUpdate = true;

      metalOreInstanced.count = oreCount;
      metalOreInstanced.instanceMatrix.needsUpdate = true;

      patrolInstanced.count = patrolCount;
      patrolInstanced.instanceMatrix.needsUpdate = true;

      treeTrunkInstanced.count = treeCount;
      treeTrunkInstanced.instanceMatrix.needsUpdate = true;
      treeCrownLowerInstanced.count = treeCount;
      treeCrownLowerInstanced.instanceMatrix.needsUpdate = true;
      if (treeCrownLowerInstanced.instanceColor) treeCrownLowerInstanced.instanceColor.needsUpdate = true;
      treeCrownUpperInstanced.count = treeCount;
      treeCrownUpperInstanced.instanceMatrix.needsUpdate = true;
      if (treeCrownUpperInstanced.instanceColor) treeCrownUpperInstanced.instanceColor.needsUpdate = true;

      // Assign active seaports to cargo ship pool
      for (let i = 0; i < shipAgents.length; i++) {
        const s = shipAgents[i];
        if (activeSeaports.length > 0) {
          const sp = activeSeaports[i % activeSeaports.length];
          s.hasDock = true;
          s.dockX = Math.min(sp.wx - 7.5, -24);
          s.dockZ = sp.wz;
          s.group.visible = true;
        } else {
          // Two scenic cargo ships cruise off the western coastline
          s.hasDock = false;
          s.group.visible = i < 2;
        }
      }

      // Assign airplanes when airports exist
      for (let i = 0; i < planeAgents.length; i++) {
        planeAgents[i].group.visible =
          activeAirports.length > 0 && i < Math.min(MAX_PLANES, activeAirports.length * 2);
      }

      updateContinuousTerrain();
    };
    syncSceneRef.current = syncScene;
    syncScene(true);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const keys: Record<string, boolean> = {};
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      keys[e.code] = true;
      if (
        e.code === 'KeyW' ||
        e.code === 'KeyZ' ||
        e.code === 'KeyS' ||
        e.code === 'KeyQ' ||
        e.code === 'KeyD' ||
        e.code === 'KeyA' ||
        e.code === 'KeyE' ||
        e.code.startsWith('Arrow')
      ) {
        cancelCamAnim();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    let hoveredCoord: { x: number; z: number } | null = null;
    let isLeftDragging = false;
    let lastDraggedCoordKey = '';
    let lastRaycastTime = 0;

    const pointerNDC = new THREE.Vector2();
    const updatePointerAndRaycast = (clientX: number, clientY: number): { x: number; z: number } | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNDC, camera);
      const hits = raycaster.intersectObjects([terrainMesh, waterPlane], false);
      if (hits.length === 0) return null;
      const p = hits[0].point;
      const gx = Math.floor(p.x / TILE_SIZE + GRID_SIZE / 2);
      const gz = Math.floor(p.z / TILE_SIZE + GRID_SIZE / 2);
      if (gx < 0 || gx >= GRID_SIZE || gz < 0 || gz >= GRID_SIZE) return null;
      return { x: gx, z: gz };
    };

    const updateLocalHoverGrid = (coord: { x: number; z: number } | null, show: boolean) => {
      if (!coord || !show) {
        localGridLines.visible = false;
        return;
      }
      const grid = gridRef.current;
      const attr = localGridGeo.attributes.position as THREE.BufferAttribute;
      let ptr = 0;
      const rad = 2; // 5x5 local grid hugging sculpted terrain
      const xStart = Math.max(0, coord.x - rad);
      const xEnd = Math.min(GRID_SIZE, coord.x + rad + 1);
      const zStart = Math.max(0, coord.z - rad);
      const zEnd = Math.min(GRID_SIZE, coord.z + rad + 1);

      for (let gx = xStart; gx <= xEnd; gx++) {
        const wx = (gx - GRID_SIZE / 2) * TILE_SIZE;
        for (let gz = zStart; gz < zEnd; gz++) {
          const wz0 = (gz - GRID_SIZE / 2) * TILE_SIZE;
          const wz1 = wz0 + TILE_SIZE;
          const y0 = Math.max(-0.01, sampleTerrainHeight(grid, wx, wz0)) + 0.08;
          const y1 = Math.max(-0.01, sampleTerrainHeight(grid, wx, wz1)) + 0.08;
          if (ptr + 6 <= localGridLinesVerts.length) {
            localGridLinesVerts[ptr++] = wx;
            localGridLinesVerts[ptr++] = y0;
            localGridLinesVerts[ptr++] = wz0;
            localGridLinesVerts[ptr++] = wx;
            localGridLinesVerts[ptr++] = y1;
            localGridLinesVerts[ptr++] = wz1;
          }
        }
      }
      for (let gz = zStart; gz <= zEnd; gz++) {
        const wz = (gz - GRID_SIZE / 2) * TILE_SIZE;
        for (let gx = xStart; gx < xEnd; gx++) {
          const wx0 = (gx - GRID_SIZE / 2) * TILE_SIZE;
          const wx1 = wx0 + TILE_SIZE;
          const y0 = Math.max(-0.01, sampleTerrainHeight(grid, wx0, wz)) + 0.08;
          const y1 = Math.max(-0.01, sampleTerrainHeight(grid, wx1, wz)) + 0.08;
          if (ptr + 6 <= localGridLinesVerts.length) {
            localGridLinesVerts[ptr++] = wx0;
            localGridLinesVerts[ptr++] = y0;
            localGridLinesVerts[ptr++] = wz;
            localGridLinesVerts[ptr++] = wx1;
            localGridLinesVerts[ptr++] = y1;
            localGridLinesVerts[ptr++] = wz;
          }
        }
      }
      localGridGeo.setDrawRange(0, ptr / 3);
      attr.needsUpdate = true;
      localGridLines.visible = true;
    };

    const updateGhostPreview = (coord: { x: number; z: number } | null) => {
      const tool = activeToolRef.current;
      if (!coord || tool === 'select') {
        ghostGroup.visible = false;
        updateLocalHoverGrid(coord, false);
        return;
      }

      updateLocalHoverGrid(coord, true);
      const grid = gridRef.current;
      const tile = grid[coord.x][coord.z];
      const [wx, wz] = tileToWorld(coord.x, coord.z);
      const sy =
        tile.elevation < 0 && (tool === 'road' || tool === 'bus_stop')
          ? 0.42
          : Math.max(0.02, sampleTerrainHeight(grid, wx, wz));
      ghostGroup.visible = true;
      ghostGroup.position.set(wx, sy + 0.08, wz);

      let valid = true;
      if (tool === 'bulldoze') {
        valid = (tile.building !== 'none' && tile.building !== 'highway') || tile.hasBusStop;
        ghostPad.material = valid ? ghostMatValid : ghostMatInvalid;
      } else if (tool === 'bus_stop') {
        valid = canPlaceBusStop(tile, metricsRef.current.treasury).ok;
        ghostPad.material = valid ? ghostMatValid : ghostMatInvalid;
      } else if (isTerraformTool(tool)) {
        valid =
          tile.building !== 'highway' && metricsRef.current.treasury >= TERRAFORM_COST;
        ghostPad.material = valid ? ghostMatTerraform : ghostMatInvalid;
      } else {
        valid = canPlaceBuilding(grid, tile, tool as BuildingType, metricsRef.current.treasury).ok;
        ghostPad.material = valid ? ghostMatValid : ghostMatInvalid;
      }

      if (lastGhostTool !== tool) {
        lastGhostTool = tool;
        if (ghostPreviewSubgroup) {
          ghostGroup.remove(ghostPreviewSubgroup);
          ghostPreviewSubgroup = null;
        }
        if (radiusRingMesh) {
          ghostGroup.remove(radiusRingMesh);
          radiusRingMesh.geometry.dispose();
          radiusRingMesh = null;
        }
        if (tool !== 'bulldoze' && !isTerraformTool(tool)) {
          const preview =
            tool === 'road' || tool === 'bus_stop'
              ? createRoadGroup(
                  mats,
                  geos,
                  { n: false, s: false, e: true, w: true },
                  false,
                  tool === 'bus_stop',
                )
              : createBuildingGroup(tool as BuildingType, 1, mats, geos).group;
          preview.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const m = obj as THREE.Mesh;
              m.castShadow = false;
              m.receiveShadow = false;
            }
          });
          ghostPreviewSubgroup = preview;
          ghostGroup.add(preview);

          const def = BUILDING_DEFS[tool as BuildingType];
          if (def && def.radius > 0) {
            const radWorld = def.radius * TILE_SIZE;
            const ringGeo = new THREE.RingGeometry(radWorld - 0.35, radWorld, 48);
            ringGeo.rotateX(-Math.PI / 2);
            radiusRingMesh = new THREE.Mesh(ringGeo, radiusRingMat);
            radiusRingMesh.position.y = 0.2;
            ghostGroup.add(radiusRingMesh);
          }
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (!isLeftDragging && now - lastRaycastTime < 20) return;
      lastRaycastTime = now;

      const coord = updatePointerAndRaycast(e.clientX, e.clientY);
      hoveredCoord = coord;
      onHoverTileRef.current(coord ? gridRef.current[coord.x][coord.z] : null);
      updateGhostPreview(coord);

      if (isLeftDragging && coord) {
        const key = `${coord.x},${coord.z}`;
        if (key !== lastDraggedCoordKey) {
          lastDraggedCoordKey = key;
          const t = activeToolRef.current;
          if (
            t === 'road' ||
            t === 'residential' ||
            t === 'commercial' ||
            t === 'industrial' ||
            t === 'bulldoze'
          ) {
            onTileActionRef.current(coord.x, coord.z, true);
            updateGhostPreview(coord);
          }
        }
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const coord = updatePointerAndRaycast(e.clientX, e.clientY);
      hoveredCoord = coord;
      if (!coord) return;
      isLeftDragging = true;
      lastDraggedCoordKey = `${coord.x},${coord.z}`;
      onTileActionRef.current(coord.x, coord.z, false);
      updateGhostPreview(coord);
    };

    const onPointerUp = () => {
      isLeftDragging = false;
      lastDraggedCoordKey = '';
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();
    refreshGhostRef.current = () => updateGhostPreview(hoveredCoord);

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('contextmenu', onContextMenu);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let vehicleSpawnTimer = 0;
    const trySpawnVehicle = () => {
      const grid = gridRef.current;
      const maxTotal = policiesRef.current.freeTransit ? 62 : 48;
      if (vehicles.length >= maxTotal) return;

      const resRoads: VehicleRoadNode[] = [];
      const comRoads: VehicleRoadNode[] = [];
      const indRoads: VehicleRoadNode[] = [];
      const tourismRoads: VehicleRoadNode[] = [];
      const hwRoads: VehicleRoadNode[] = [];
      const busLineStops = new Map<number, VehicleRoadNode[]>();

      for (let x = 0; x < GRID_SIZE; x++) {
        for (let z = 0; z < GRID_SIZE; z++) {
          const t = grid[x][z];
          if (t.building === 'highway') hwRoads.push({ x, z });
          if (t.hasBusStop && t.busLineId > 0 && t.roadConnected) {
            const arr = busLineStops.get(t.busLineId) ?? [];
            arr.push({ x, z });
            busLineStops.set(t.busLineId, arr);
          }
          if (!t.roadConnected || t.active === false) continue;
          if (t.building === 'residential') {
            const adj = getAdjacentRoad(grid, x, z);
            if (adj) resRoads.push(adj);
          } else if (t.building === 'commercial') {
            const adj = getAdjacentRoad(grid, x, z);
            if (adj) comRoads.push(adj);
          } else if (
            t.building === 'industrial' ||
            t.building === 'metal_mine' ||
            t.building === 'hightech_factory' ||
            t.building === 'seaport'
          ) {
            const adj = getAdjacentRoad(grid, x, z);
            if (adj) indRoads.push(adj);
          } else if (
            t.building === 'monument' ||
            t.building === 'luxury_hotel' ||
            t.building === 'scenic_park' ||
            t.building === 'airport'
          ) {
            const adj = getAdjacentRoad(grid, x, z);
            if (adj) tourismRoads.push(adj);
          }
        }
      }

      if (hwRoads.length === 0) return;

      // Collect eligible multi-stop Bus Lines
      const validLines: VehicleRoadNode[][] = [];
      busLineStops.forEach((stops) => {
        if (stops.length >= 2) validLines.push(stops);
      });

      let kind: 'car' | 'truck' | 'bus' = 'car';
      let from: VehicleRoadNode | null = null;
      let to: VehicleRoadNode | null = null;

      const roll = Math.random();
      if (validLines.length > 0 && roll < (policiesRef.current.freeTransit ? 0.36 : 0.25)) {
        // City Bus operating strictly along connected Bus Line stops!
        const line = validLines[Math.floor(Math.random() * validLines.length)];
        const iA = Math.floor(Math.random() * line.length);
        let iB = Math.floor(Math.random() * line.length);
        if (iB === iA) iB = (iA + 1) % line.length;
        kind = 'bus';
        from = line[iA];
        to = line[iB];
      } else if (roll < 0.48 && indRoads.length > 0 && hwRoads.length > 0) {
        kind = 'truck';
        from = indRoads[Math.floor(Math.random() * indRoads.length)];
        to =
          Math.random() < 0.65 || comRoads.length === 0
            ? hwRoads[Math.floor(Math.random() * hwRoads.length)]
            : comRoads[Math.floor(Math.random() * comRoads.length)];
      } else if (
        tourismRoads.length > 0 &&
        roll < 0.65 &&
        (hwRoads.length > 0 || comRoads.length > 0)
      ) {
        kind = 'bus';
        from =
          hwRoads.length > 0
            ? hwRoads[Math.floor(Math.random() * hwRoads.length)]
            : comRoads[Math.floor(Math.random() * comRoads.length)];
        to = tourismRoads[Math.floor(Math.random() * tourismRoads.length)];
      } else if (resRoads.length > 0) {
        kind = 'car';
        from = resRoads[Math.floor(Math.random() * resRoads.length)];
        const pool = comRoads.length > 0 ? comRoads : hwRoads;
        to = pool[Math.floor(Math.random() * pool.length)];
      } else if (comRoads.length > 0) {
        kind = 'car';
        from = hwRoads[Math.floor(Math.random() * hwRoads.length)];
        to = comRoads[Math.floor(Math.random() * comRoads.length)];
      }

      if (!from || !to || (from.x === to.x && from.z === to.z)) return;
      const path = findRoadPath(grid, from.x, from.z, to.x, to.z);
      if (!path || path.length < 2) return;

      vehicles.push({
        kind,
        colorHex: _carPalette[Math.floor(Math.random() * _carPalette.length)],
        path,
        segIndex: 0,
        segProgress: 0,
        baseSpeed: kind === 'truck' ? 2.6 : kind === 'bus' ? 2.95 : 3.6,
      });
    };

    for (let i = 0; i < 16; i++) trySpawnVehicle();

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let smokeSpawnTimer = 0;
    let elapsedTotal = 0;
    let lastCamNotify = 0;

    const updateDayNight = (hour: number) => {
      const dayAngle = ((hour - 6) / 24) * Math.PI * 2;
      const sunY = Math.sin(dayAngle);
      const sunX = Math.cos(dayAngle);

      const isNight = sunY < -0.05;
      const arcY = isNight ? Math.max(25, -sunY * 80) : Math.max(12, sunY * 95);
      sunLight.position.set(sunX * 88, arcY, 44);

      const daylight = THREE.MathUtils.smoothstep(sunY, -0.2, 0.35);
      const twilight = Math.exp(-Math.pow(sunY * 4.5, 2));

      _skyColor.copy(_cNightSky).lerp(_cDaySky, daylight);
      if (twilight > 0.05) {
        _skyColor.lerp(_cDuskSky, twilight * 0.55);
      }
      (scene.background as THREE.Color).copy(_skyColor);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(_skyColor);
        scene.fog.density = THREE.MathUtils.lerp(0.0036, 0.0023, daylight);
      }

      _sunColor.copy(_cNightSun).lerp(_cDaySun, daylight);
      if (twilight > 0.1) _sunColor.lerp(_cDuskSun, twilight * 0.65);
      sunLight.color.copy(_sunColor);
      sunLight.intensity = THREE.MathUtils.lerp(0.55, 1.92, daylight);

      _hemiSky.copy(_cNightHemiSky).lerp(_cDayHemiSky, daylight);
      _hemiGround.copy(_cNightHemiGnd).lerp(_cDayHemiGnd, daylight);
      hemiLight.color.copy(_hemiSky);
      hemiLight.groundColor.copy(_hemiGround);
      hemiLight.intensity = THREE.MathUtils.lerp(0.45, 0.86, daylight);

      const nightGlow = THREE.MathUtils.smoothstep(-sunY, -0.05, 0.25);
      waterUniforms.uNightFactor.value = nightGlow;
      mats.windowWarm.emissiveIntensity = nightGlow * 1.45;
      mats.windowCool.emissiveIntensity = nightGlow * 1.25;
      mats.streetLampGlow.emissiveIntensity = nightGlow * 2.3;
      mats.headlightGlow.emissiveIntensity = 0.25 + nightGlow * 2.2;
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.1);
      elapsedTotal += dt;
      waterUniforms.uTime.value = elapsedTotal;
      const speedMult = simSpeedRef.current === 0 ? 0.25 : Math.min(2.5, simSpeedRef.current);

      // Smooth preset / mini-map camera glide
      if (camAnimTargetLook && camAnimTargetPos) {
        controls.target.x = THREE.MathUtils.damp(controls.target.x, camAnimTargetLook.x, 7, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, camAnimTargetLook.y, 7, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, camAnimTargetLook.z, 7, dt);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, camAnimTargetPos.x, 7, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, camAnimTargetPos.y, 7, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, camAnimTargetPos.z, 7, dt);
        if (
          controls.target.distanceTo(camAnimTargetLook) < 0.25 &&
          camera.position.distanceTo(camAnimTargetPos) < 0.35
        ) {
          cancelCamAnim();
        }
      }

      // Keyboard Pan (ZQSD / WASD / Arrows) + Keyboard Orbit Rotation (A / E)
      let moveFwd = 0;
      let moveRight = 0;
      if (keys['KeyW'] || keys['KeyZ'] || keys['ArrowUp']) moveFwd += 1;
      if (keys['KeyS'] || keys['ArrowDown']) moveFwd -= 1;
      if (keys['KeyD'] || keys['ArrowRight']) moveRight += 1;
      if (keys['KeyQ'] || keys['ArrowLeft']) moveRight -= 1;

      if (moveFwd !== 0 || moveRight !== 0) {
        camera.getWorldDirection(_dir);
        _dir.y = 0;
        _dir.normalize();
        _right.crossVectors(_dir, _up).normalize();

        const camDist = camera.position.distanceTo(controls.target);
        const panSpeed = (34 + camDist * 0.45) * dt;
        _v1.set(0, 0, 0)
          .addScaledVector(_dir, moveFwd * panSpeed)
          .addScaledVector(_right, moveRight * panSpeed);

        const nextTargetX = THREE.MathUtils.clamp(controls.target.x + _v1.x, -HALF_MAP, HALF_MAP);
        const nextTargetZ = THREE.MathUtils.clamp(controls.target.z + _v1.z, -HALF_MAP, HALF_MAP);
        const dx = nextTargetX - controls.target.x;
        const dz = nextTargetZ - controls.target.z;

        controls.target.x += dx;
        controls.target.z += dz;
        camera.position.x += dx;
        camera.position.z += dz;
      }

      // A / E smooth orbital yaw rotation around target
      let rotDir = 0;
      if (keys['KeyA']) rotDir += 1;
      if (keys['KeyE']) rotDir -= 1;
      if (rotDir !== 0) {
        const angle = rotDir * 1.35 * dt;
        const rx = camera.position.x - controls.target.x;
        const rz = camera.position.z - controls.target.z;
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        camera.position.x = controls.target.x + rx * cosA - rz * sinA;
        camera.position.z = controls.target.z + rx * sinA + rz * cosA;
      }

      controls.update();

      // Throttle camera indicator broadcast to MiniMap (~12 Hz)
      if (onCameraMoveRef.current && elapsedTotal - lastCamNotify > 0.08) {
        lastCamNotify = elapsedTotal;
        camera.getWorldDirection(_dir);
        onCameraMoveRef.current({
          x: controls.target.x,
          z: controls.target.z,
          yaw: Math.atan2(_dir.x, _dir.z),
        });
      }

      const sel = selectedCoordRef.current;
      if (sel) {
        const st = gridRef.current[sel.x]?.[sel.z];
        if (st) {
          const [wx, wz] = tileToWorld(sel.x, sel.z);
          const selY = isBridgeTile(st)
            ? 0.56
            : Math.max(0.05, sampleTerrainHeight(gridRef.current, wx, wz)) + 0.18;
          selectRing.visible = true;
          selectRing.position.set(wx, selY, wz);
        } else {
          selectRing.visible = false;
        }
      } else {
        selectRing.visible = false;
      }

      updateDayNight(metricsRef.current.hour);

      for (let x = 0; x < GRID_SIZE; x++) {
        for (let z = 0; z < GRID_SIZE; z++) {
          const vis = tileVisuals[x][z];
          if (vis.alertSprite) {
            vis.alertSprite.position.y =
              vis.heightApprox + 1.35 + Math.sin(elapsedTotal * 3.2 + x + z) * 0.16;
          }
        }
      }

      // Animate Cargo Ships
      for (let i = 0; i < shipAgents.length; i++) {
        const s = shipAgents[i];
        if (!s.group.visible) continue;
        const t = elapsedTotal * s.speed + s.phase;
        let sx = -76;
        let sz = s.laneZ;
        let yaw = 0;

        if (s.hasDock) {
          // Cruise smoothly between deep western sea (-115) and coastal seaport dock
          const u = (Math.sin(t) + 1) * 0.5;
          const prevU = (Math.sin(t - 0.05) + 1) * 0.5;
          const xStart = -118;
          const zStart = s.dockZ + Math.sin(i * 1.7) * 32;
          sx = THREE.MathUtils.lerp(xStart, s.dockX, u);
          sz = THREE.MathUtils.lerp(zStart, s.dockZ, u) + Math.sin(u * Math.PI) * 5;
          const px = THREE.MathUtils.lerp(xStart, s.dockX, prevU);
          const pz = THREE.MathUtils.lerp(zStart, s.dockZ, prevU) + Math.sin(prevU * Math.PI) * 5;
          yaw = Math.atan2(sx - px, sz - pz);
        } else {
          sx = -82 + Math.sin(t * 0.5) * 14;
          sz = ((t * 28) % 180) - 90;
          yaw = 0;
        }
        const bob = Math.sin(elapsedTotal * 1.9 + i * 1.4) * 0.06;
        const roll = Math.cos(elapsedTotal * 1.5 + i) * 0.03;
        s.group.position.set(sx, -0.04 + bob, sz);
        s.group.rotation.set(0, yaw, roll);
      }

      // Animate Airliners over Active Airports
      for (let i = 0; i < planeAgents.length; i++) {
        const p = planeAgents[i];
        if (!p.group.visible || activeAirports.length === 0) continue;
        const ap = activeAirports[i % activeAirports.length];
        const cycle = ((elapsedTotal * p.speed + p.phase) % (Math.PI * 2)) / (Math.PI * 2); // 0..1

        // 0..0.38: approach/touchdown/takeoff along Z runway; 0.38..1.0: scenic banking oval
        let px = ap.wx;
        let py = ap.wy + 18;
        let pz = ap.wz;
        let yaw = 0;
        let pitch = 0;
        let bank = 0;

        if (cycle < 0.36) {
          const u = cycle / 0.36; // 0..1 across runway axis
          pz = THREE.MathUtils.lerp(ap.wz - 62, ap.wz + 62, u);
          px = ap.wx;
          const distFromTouch = Math.abs(u - 0.5) * 2; // 1 -> 0 -> 1
          py = ap.wy + 0.55 + Math.pow(distFromTouch, 1.5) * 19;
          pitch = u < 0.45 ? 0.14 : u > 0.55 ? -0.22 : 0;
          yaw = 0;
        } else {
          const u = (cycle - 0.36) / 0.64; // 0..1 oval return loop
          const ang = u * Math.PI;
          const rx = 46;
          const rz = 62;
          px = ap.wx - Math.sin(ang) * rx;
          pz = ap.wz + Math.cos(ang) * rz;
          py = ap.wy + 19.5 + Math.sin(ang) * 7.5;
          const dx = -Math.cos(ang) * rx;
          const dz = -Math.sin(ang) * rz;
          yaw = Math.atan2(dx, dz);
          bank = 0.28 * Math.sin(ang);
          pitch = -Math.cos(ang) * 0.08;
        }

        p.group.position.set(px, py, pz);
        p.group.rotation.set(pitch, yaw, bank, 'YXZ');
      }

      // Animate 3D Protesters + Placards + Flares
      let protIdx = 0;
      let flareIdx = 0;
      for (let s = 0; s < protestSpots.length; s++) {
        const spot = protestSpots[s];
        if (flareIdx < MAX_FLARES) {
          _dummy.position.set(spot.wx, spot.sy + 0.16, spot.wz);
          _dummy.rotation.set(0, elapsedTotal * 2, 0);
          const pulse = 0.85 + Math.sin(elapsedTotal * 9 + s) * 0.25;
          _dummy.scale.setScalar(pulse);
          _dummy.updateMatrix();
          flareInstanced.setMatrixAt(flareIdx++, _dummy.matrix);
        }
        for (let k = 0; k < 5 && protIdx < MAX_PROTESTERS; k++) {
          const ang = (k / 5) * Math.PI * 2 + spot.seed * 0.1 + Math.sin(elapsedTotal * 2.2 + k) * 0.15;
          const rad = 0.65 + (k % 2) * 0.32;
          const px = spot.wx + Math.cos(ang) * rad;
          const pz = spot.wz + Math.sin(ang) * rad;
          const hop = Math.abs(Math.sin(elapsedTotal * 6.5 + k * 1.3 + spot.seed)) * 0.16;

          _dummy.position.set(px, spot.sy + 0.24 + hop, pz);
          _dummy.rotation.set(0, ang + Math.PI, 0);
          _dummy.scale.set(1, 1, 1);
          _dummy.updateMatrix();
          protesterInstanced.setMatrixAt(protIdx, _dummy.matrix);
          _color.setHex(_protesterPalette[(k + s) % _protesterPalette.length]);
          protesterInstanced.setColorAt(protIdx, _color);

          _dummy2.position.set(px, spot.sy + 0.64 + hop * 1.4, pz);
          _dummy2.rotation.set(0, ang + elapsedTotal * 0.4, Math.sin(elapsedTotal * 5 + k) * 0.14);
          _dummy2.scale.set(1, 1, 1);
          _dummy2.updateMatrix();
          placardInstanced.setMatrixAt(protIdx, _dummy2.matrix);
          protIdx++;
        }
      }
      protesterInstanced.count = protIdx;
      protesterInstanced.instanceMatrix.needsUpdate = true;
      if (protesterInstanced.instanceColor) protesterInstanced.instanceColor.needsUpdate = true;
      placardInstanced.count = protIdx;
      placardInstanced.instanceMatrix.needsUpdate = true;
      flareInstanced.count = flareIdx;
      flareInstanced.instanceMatrix.needsUpdate = true;

      // Recycled Smoke Particles
      if (simSpeedRef.current > 0) {
        smokeSpawnTimer += dt * speedMult;
        if (smokeSpawnTimer > 0.25) {
          smokeSpawnTimer = 0;
          const grid = gridRef.current;
          for (let x = 0; x < GRID_SIZE; x++) {
            for (let z = 0; z < GRID_SIZE; z++) {
              const vis = tileVisuals[x][z];
              if (vis.emitters.length === 0) continue;
              const t = grid[x][z];
              if (t.active === false) continue;
              if (!t.roadConnected && t.building !== 'power_coal') continue;
              if (t.building === 'metal_mine' && t.metalStock <= 0) continue;
              if (Math.random() > 0.34) continue;
              const slot = smokePuffs.find((p) => !p.active);
              if (!slot) break;
              const em = vis.emitters[Math.floor(Math.random() * vis.emitters.length)];
              slot.active = true;
              slot.age = 0;
              slot.life = 2.2 + Math.random() * 0.9;
              slot.x = vis.root.position.x + em.localPos.x;
              slot.y = vis.root.position.y + em.localPos.y;
              slot.z = vis.root.position.z + em.localPos.z;
              slot.vx = 0.45 + Math.random() * 0.25;
              slot.vy = 1.35 + Math.random() * 0.4;
              slot.vz = -0.25 + Math.random() * 0.2;
            }
          }
        }
      }

      let smokeIdx = 0;
      for (let i = 0; i < MAX_SMOKE; i++) {
        const p = smokePuffs[i];
        if (!p.active) continue;
        p.age += dt * speedMult;
        if (p.age >= p.life) {
          p.active = false;
          continue;
        }
        p.x += p.vx * dt * speedMult;
        p.y += p.vy * dt * speedMult;
        p.z += p.vz * dt * speedMult;
        const sc = 0.7 + (p.age / p.life) * 2.1;
        _dummy.position.set(p.x, p.y, p.z);
        _dummy.rotation.set(p.age, p.age * 0.7, 0);
        _dummy.scale.setScalar(sc);
        _dummy.updateMatrix();
        smokeInstanced.setMatrixAt(smokeIdx++, _dummy.matrix);
      }
      smokeInstanced.count = smokeIdx;
      smokeInstanced.instanceMatrix.needsUpdate = true;

      // Vehicles along BFS road paths (and bridges / bus lines)
      if (simSpeedRef.current > 0) {
        vehicleSpawnTimer += dt * speedMult;
        if (vehicleSpawnTimer > 0.36) {
          vehicleSpawnTimer = 0;
          trySpawnVehicle();
        }
      }

      let carIdx = 0;
      let truckIdx = 0;
      let busIdx = 0;
      let headIdx = 0;
      const grid = gridRef.current;

      for (let i = vehicles.length - 1; i >= 0; i--) {
        const v = vehicles[i];
        const currNode = v.path[v.segIndex];
        const nextNode = v.path[v.segIndex + 1];
        if (!currNode || !nextNode) {
          vehicles.splice(i, 1);
          continue;
        }

        const nextTile = grid[nextNode.x]?.[nextNode.z];
        const blockedByProtest = Boolean(nextTile?.hasProtest);

        if (simSpeedRef.current > 0 && !blockedByProtest) {
          const tileTraf = grid[currNode.x]?.[currNode.z]?.trafficDensity ?? 0;
          const congestionMult = Math.max(0.32, 1 - (tileTraf / 100) * 0.65);

          v.segProgress += (v.baseSpeed * congestionMult * dt * speedMult) / TILE_SIZE;
          while (v.segProgress >= 1) {
            v.segProgress -= 1;
            v.segIndex += 1;
            if (v.segIndex >= v.path.length - 1) break;
          }

          if (v.segIndex >= v.path.length - 1) {
            vehicles.splice(i, 1);
            continue;
          }
        }

        const a = v.path[v.segIndex];
        const b = v.path[v.segIndex + 1];
        const [ax, az] = tileToWorld(a.x, a.z);
        const [bx, bz] = tileToWorld(b.x, b.z);
        const ay = getRoadSurfaceY(grid, grid[a.x][a.z]);
        const by = getRoadSurfaceY(grid, grid[b.x][b.z]);

        _v1.set(ax, ay, az);
        _v2.set(bx, by, bz);
        _dir.subVectors(_v2, _v1).normalize();
        _right.crossVectors(_dir, _up).normalize();
        _v1.lerp(_v2, v.segProgress).addScaledVector(_right, 0.46);

        const yaw = Math.atan2(_dir.x, _dir.z);
        _color.setHex(v.colorHex);

        if (v.kind === 'car' && carIdx < MAX_CARS) {
          _dummy.position.set(_v1.x, _v1.y + 0.14, _v1.z);
          _dummy.rotation.set(0, yaw, 0);
          _dummy.scale.set(1, 1, 1);
          _dummy.updateMatrix();
          carBodyInstanced.setMatrixAt(carIdx, _dummy.matrix);
          carBodyInstanced.setColorAt(carIdx, _color);

          _dummy2.position.set(_v1.x, _v1.y + 0.27, _v1.z);
          _dummy2.rotation.set(0, yaw, 0);
          _dummy2.scale.set(1, 1, 1);
          _dummy2.updateMatrix();
          carCabinInstanced.setMatrixAt(carIdx, _dummy2.matrix);
          carIdx++;

          _dummy2.position.set(_v1.x + _dir.x * 0.36, _v1.y + 0.14, _v1.z + _dir.z * 0.36);
          _dummy2.updateMatrix();
          carHeadInstanced.setMatrixAt(headIdx++, _dummy2.matrix);
        } else if (v.kind === 'truck' && truckIdx < MAX_TRUCKS) {
          _dummy.position.set(_v1.x + _dir.x * 0.34, _v1.y + 0.22, _v1.z + _dir.z * 0.34);
          _dummy.rotation.set(0, yaw, 0);
          _dummy.scale.set(1, 1, 1);
          _dummy.updateMatrix();
          truckCabInstanced.setMatrixAt(truckIdx, _dummy.matrix);
          truckCabInstanced.setColorAt(truckIdx, _color);

          _dummy2.position.set(_v1.x - _dir.x * 0.2, _v1.y + 0.29, _v1.z - _dir.z * 0.2);
          _dummy2.rotation.set(0, yaw, 0);
          _dummy2.scale.set(1, 1, 1);
          _dummy2.updateMatrix();
          truckCargoInstanced.setMatrixAt(truckIdx, _dummy2.matrix);
          truckIdx++;

          _dummy2.position.set(_v1.x + _dir.x * 0.52, _v1.y + 0.15, _v1.z + _dir.z * 0.52);
          _dummy2.updateMatrix();
          carHeadInstanced.setMatrixAt(headIdx++, _dummy2.matrix);
        } else if (v.kind === 'bus' && busIdx < MAX_BUSES) {
          _dummy.position.set(_v1.x, _v1.y + 0.25, _v1.z);
          _dummy.rotation.set(0, yaw, 0);
          _dummy.scale.set(1, 1, 1);
          _dummy.updateMatrix();
          busBodyInstanced.setMatrixAt(busIdx++, _dummy.matrix);

          _dummy2.position.set(_v1.x + _dir.x * 0.54, _v1.y + 0.15, _v1.z + _dir.z * 0.54);
          _dummy2.rotation.set(0, yaw, 0);
          _dummy2.scale.set(1, 1, 1);
          _dummy2.updateMatrix();
          carHeadInstanced.setMatrixAt(headIdx++, _dummy2.matrix);
        }
      }

      carBodyInstanced.count = carIdx;
      carBodyInstanced.instanceMatrix.needsUpdate = true;
      if (carBodyInstanced.instanceColor) carBodyInstanced.instanceColor.needsUpdate = true;
      carCabinInstanced.count = carIdx;
      carCabinInstanced.instanceMatrix.needsUpdate = true;

      truckCabInstanced.count = truckIdx;
      truckCabInstanced.instanceMatrix.needsUpdate = true;
      if (truckCabInstanced.instanceColor) truckCabInstanced.instanceColor.needsUpdate = true;
      truckCargoInstanced.count = truckIdx;
      truckCargoInstanced.instanceMatrix.needsUpdate = true;

      busBodyInstanced.count = busIdx;
      busBodyInstanced.instanceMatrix.needsUpdate = true;

      carHeadInstanced.count = headIdx;
      carHeadInstanced.instanceMatrix.needsUpdate = true;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(tick, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      frameId = window.setTimeout(tick, 0);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cameraControlRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);

      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('start', cancelCamAnim);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      controls.dispose();
      mats.dispose();
      geos.dispose();
      terrainGeo.dispose();
      heightTex.dispose();
      waterGeo.dispose();
      waterMat.dispose();
      hillGeo.dispose();
      hillMat.dispose();
      snowConeGeo.dispose();
      snowCapMat.dispose();
      lotBaseGeo.dispose();
      lotBaseMat.dispose();
      lampPoleGeo.dispose();
      lampBulbGeo.dispose();
      transitMarkerGeo.dispose();
      transitMarkerMat.dispose();
      oreRockGeo.dispose();
      trunkGeo.dispose();
      crownLowerGeo.dispose();
      crownUpperGeo.dispose();
      protesterBodyGeo.dispose();
      placardGeo.dispose();
      flareGeo.dispose();
      patrolRingGeo.dispose();
      carBodyGeo.dispose();
      carCabinGeo.dispose();
      carHeadGeo.dispose();
      truckCabGeo.dispose();
      truckCargoGeo.dispose();
      busBodyGeo.dispose();
      smokeGeo.dispose();
      localGridGeo.dispose();
      localGridMat.dispose();
      ghostHighlightGeo.dispose();
      ghostMatValid.dispose();
      ghostMatInvalid.dispose();
      ghostMatTerraform.dispose();
      radiusRingMat.dispose();
      selectRingGeo.dispose();
      selectRingMat.dispose();

      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [gridRef, metricsRef, policiesRef, cameraControlRef]);

  useEffect(() => {
    syncSceneRef.current?.(false);
  }, [tileRevision]);

  useEffect(() => {
    syncSceneRef.current?.(true);
  }, [sceneRevision]);

  useEffect(() => {
    updateTerrainRef.current?.();
    syncSceneRef.current?.(false);
  }, [overlayMode]);

  useEffect(() => {
    syncSceneRef.current?.(false);
    refreshGhostRef.current?.();
  }, [activeTool, tileRevision]);

  return (
    <div className="relative w-full h-full">
      <div ref={mountRef} className="w-full h-full cursor-crosshair" />
      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0B1018] text-slate-200 z-50">
          <div className="text-center max-w-md p-6 border border-white/10 rounded-xl bg-[#131B26]">
            <h2 className="font-display text-lg font-semibold mb-2">Contexte WebGL suspendu</h2>
            <p className="text-sm text-slate-400">
              Le rendu 3D est en cours de réinitialisation par votre navigateur.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
