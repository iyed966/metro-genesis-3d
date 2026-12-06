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
  NeighborCityState,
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
  findRailPath,
  findRoadPath,
  getAdjacentRail,
  getAdjacentRoad,
  getAnchorTile,
  getBuildingFootprint,
  isBridgeTile,
  isDrivable,
  isRailBridgeTile,
  isRailTile,
} from '../engine/simulation';
import {
  BusVehicleLike,
  createCitizenPool,
  MAX_CITIZENS,
  trySpawnCitizens,
  updateCitizensSystem,
} from '../engine/citizens';
import { createMaterialLibrary, MaterialLibrary } from '../engine/materials';
import {
  ChimneyEmitter,
  createAirplaneGroup,
  createBridgeGroup,
  createBuildingGroup,
  createCargoShipGroup,
  createCruiseShipGroup,
  createRailBridgeGroup,
  createRailGroup,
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
  neighborRef: React.MutableRefObject<NeighborCityState>;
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
  onHoverValidation?: (msg: string | null) => void;
}

interface TileVisual {
  root: THREE.Group;
  buildingKey: string;
  emitters: ChimneyEmitter[];
  alertSprite: THREE.Sprite | null;
  alertType: string | null;
  heightApprox: number;
}

interface ActiveVehicle extends BusVehicleLike {
  colorHex: number;
  baseSpeed: number;
  lastStopKey: string;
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

interface CrimeSpot {
  wx: number;
  sy: number;
  wz: number;
  seed: number;
  severe: boolean;
}

interface ShipAgent {
  group: THREE.Group;
  isCruise: boolean;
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

interface ActiveTrain {
  kind: 'passenger' | 'freight';
  path: VehicleRoadNode[];
  dist: number;
  dir: 1 | -1;
  speed: number;
  dwellTimer: number;
  lastStationKey: string;
}

const MAX_TREES = GRID_SIZE * GRID_SIZE * 2;
const MAX_ORES = 220;
const MAX_PROTESTERS = 110;
const MAX_FLARES = 28;
const MAX_PATROLS = 72;
const MAX_CRIMINALS = 96;
const MAX_CRIME_RINGS = 32;
const MAX_TRANSIT = GRID_SIZE * GRID_SIZE;
const MAX_CARS = 44;
const MAX_TRUCKS = 24;
const MAX_BUSES = 22;
const MAX_TRAINS = 6;
const CARS_PER_TRAIN = 3;
const MAX_TRAIN_CARS = MAX_TRAINS * CARS_PER_TRAIN;
const MAX_BORDER_POSTS = 96;
const MAX_ARMOR = 12;
const MAX_BATTLE_FLASHES = 24;
const MAX_SMOKE = 110;
const MAX_SHIPS = 6;
const MAX_PLANES = 4;
const PAN_LIMIT = HALF_MAP + 36; // 132m: allows 100% map exploration edge-to-edge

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
    if (isRailTile(t) || t.building === 'train_station' || t.building === 'freight_station') return 0x8b5cf6;
    if (t.hasBusStop) return 0x14b8a6;
    if (t.busLineId > 0) return 0x0ea5e9;
    if (t.busCoverage > 0 || (t.railCoverage ?? 0) > 0) {
      const b = Math.min(1, t.busCoverage / 100 + (t.railCoverage ?? 0) / 140);
      _color2.setRGB(0.16 + b * 0.14, 0.26 + b * 0.36, 0.4 + b * 0.38);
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
      t.building === 'seaport' ||
      t.building === 'amusement_park' ||
      t.building === 'water_park' ||
      t.building === 'ski_resort'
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
  neighborRef,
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
  onHoverValidation,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const activeToolRef = useRef(activeTool);
  const overlayRef = useRef(overlayMode);
  const simSpeedRef = useRef(simSpeed);
  const selectedCoordRef = useRef(selectedTileCoord);
  const onTileActionRef = useRef(onTileAction);
  const onHoverTileRef = useRef(onHoverTile);
  const onHoverValidationRef = useRef(onHoverValidation);
  const onCameraMoveRef = useRef(onCameraMove);

  activeToolRef.current = activeTool;
  overlayRef.current = overlayMode;
  simSpeedRef.current = simSpeed;
  selectedCoordRef.current = selectedTileCoord;
  onTileActionRef.current = onTileAction;
  onHoverTileRef.current = onHoverTile;
  onHoverValidationRef.current = onHoverValidation;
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
    controls.dampingFactor = 0.085;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.minPolarAngle = 0.18;
    controls.minDistance = 14;
    controls.maxDistance = 285;
    controls.screenSpacePanning = false;
    controls.panSpeed = 1.2;
    controls.rotateSpeed = 0.85;
    controls.zoomSpeed = 1.15;
    controls.target.set(22, 0.4, 2);
    controls.mouseButtons = {
      LEFT: null as unknown as THREE.MOUSE,
      MIDDLE: THREE.MOUSE.ROTATE,
      RIGHT: THREE.MOUSE.PAN,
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
          camAnimTargetLook = new THREE.Vector3(0, 0.2, 0);
          camAnimTargetPos = new THREE.Vector3(78, 138, 148);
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
        const cx = THREE.MathUtils.clamp(wx, -PAN_LIMIT, PAN_LIMIT);
        const cz = THREE.MathUtils.clamp(wz, -PAN_LIMIT, PAN_LIMIT);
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

    // 3D Street Crime Incidents (hooded criminals + hazard ground rings)
    const criminalBodyGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.5, 6);
    const criminalInstanced = new THREE.InstancedMesh(
      criminalBodyGeo,
      mats.criminalCoat,
      MAX_CRIMINALS,
    );
    criminalInstanced.castShadow = true;
    criminalInstanced.frustumCulled = false;
    scene.add(criminalInstanced);

    const criminalHoodGeo = new THREE.SphereGeometry(0.11, 6, 6);
    const criminalHoodInstanced = new THREE.InstancedMesh(
      criminalHoodGeo,
      mats.coalPile,
      MAX_CRIMINALS,
    );
    criminalHoodInstanced.frustumCulled = false;
    scene.add(criminalHoodInstanced);

    const crimeRingGeo = new THREE.RingGeometry(TILE_SIZE * 0.36, TILE_SIZE * 0.48, 20);
    crimeRingGeo.rotateX(-Math.PI / 2);
    const crimeRingInstanced = new THREE.InstancedMesh(
      crimeRingGeo,
      mats.crimeBeacon,
      MAX_CRIME_RINGS,
    );
    crimeRingInstanced.frustumCulled = false;
    scene.add(crimeRingInstanced);

    // Intelligent Street Citizens (sidewalks & bus stops)
    const citizenPool = createCitizenPool();
    const citizenBodyGeo = new THREE.CylinderGeometry(0.09, 0.11, 0.44, 6);
    const citizenBodyInstanced = new THREE.InstancedMesh(
      citizenBodyGeo,
      mats.citizenBody,
      MAX_CITIZENS,
    );
    citizenBodyInstanced.castShadow = true;
    citizenBodyInstanced.frustumCulled = false;
    scene.add(citizenBodyInstanced);

    const citizenHeadGeo = new THREE.SphereGeometry(0.095, 6, 6);
    const citizenHeadInstanced = new THREE.InstancedMesh(
      citizenHeadGeo,
      mats.skinTone,
      MAX_CITIZENS,
    );
    citizenHeadInstanced.frustumCulled = false;
    scene.add(citizenHeadInstanced);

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

    // 3D Articulated Trains (Locomotive + 3 Cars + Headlight)
    const trainLocoGeo = new THREE.BoxGeometry(0.68, 0.58, 1.6);
    const trainLocoInstanced = new THREE.InstancedMesh(trainLocoGeo, mats.trainLocoRed, MAX_TRAINS);
    trainLocoInstanced.castShadow = true;
    trainLocoInstanced.frustumCulled = false;
    scene.add(trainLocoInstanced);

    const trainCarGeo = new THREE.BoxGeometry(0.64, 0.5, 1.42);
    const trainCarInstanced = new THREE.InstancedMesh(trainCarGeo, mats.vehicleBody, MAX_TRAIN_CARS);
    trainCarInstanced.castShadow = true;
    trainCarInstanced.frustumCulled = false;
    scene.add(trainCarInstanced);

    const trainHeadGeo = new THREE.BoxGeometry(0.42, 0.14, 0.09);
    const trainHeadInstanced = new THREE.InstancedMesh(trainHeadGeo, mats.headlightGlow, MAX_TRAINS);
    trainHeadInstanced.frustumCulled = false;
    scene.add(trainHeadInstanced);

    // Frontier Border Posts & Forceful Takeover Armored Units / Flashes
    const borderPostGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.92, 6);
    const borderPostInstanced = new THREE.InstancedMesh(borderPostGeo, mats.borderPost, MAX_BORDER_POSTS);
    borderPostInstanced.castShadow = true;
    borderPostInstanced.frustumCulled = false;
    scene.add(borderPostInstanced);

    const armorHullGeo = new THREE.BoxGeometry(0.95, 0.38, 1.45);
    const armorHullInstanced = new THREE.InstancedMesh(armorHullGeo, mats.armorGreen, MAX_ARMOR);
    armorHullInstanced.castShadow = true;
    armorHullInstanced.frustumCulled = false;
    scene.add(armorHullInstanced);

    const armorTurretGeo = new THREE.BoxGeometry(0.62, 0.26, 0.72);
    const armorTurretInstanced = new THREE.InstancedMesh(armorTurretGeo, mats.darkSteel, MAX_ARMOR);
    armorTurretInstanced.frustumCulled = false;
    scene.add(armorTurretInstanced);

    const battleFlashGeo = new THREE.SphereGeometry(0.3, 6, 6);
    const battleFlashInstanced = new THREE.InstancedMesh(
      battleFlashGeo,
      mats.muzzleFlash,
      MAX_BATTLE_FLASHES,
    );
    battleFlashInstanced.frustumCulled = false;
    scene.add(battleFlashInstanced);

    // Cargo Ships, Cruise Liners & Airliners Pools
    const shipAgents: ShipAgent[] = [];
    for (let i = 0; i < MAX_SHIPS; i++) {
      const isCruise = i >= 4;
      const grp = isCruise ? createCruiseShipGroup(mats, geos) : createCargoShipGroup(mats, geos);
      grp.visible = false;
      scene.add(grp);
      shipAgents.push({
        group: grp,
        isCruise,
        phase: (i / MAX_SHIPS) * Math.PI * 2,
        speed: isCruise ? 0.095 : 0.11 + (i % 3) * 0.025,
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
    const crimeSpots: CrimeSpot[] = [];
    const vehicles: ActiveVehicle[] = [];
    const trains: ActiveTrain[] = [];
    let nextVehicleId = 1;
    const activeSeaports: { wx: number; wz: number; w: number; d: number; level: number; tier: number }[] = [];
    const activeAirports: { wx: number; wy: number; wz: number; w: number; d: number; level: number; tier: number }[] = [];
    const activeLeisureHubs: THREE.Object3D[] = [];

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

    const getRailSurfaceY = (grid: TileData[][], t: TileData): number => {
      if (isRailBridgeTile(t) || isBridgeTile(t)) return 0.56;
      const [wx, wz] = tileToWorld(t.x, t.z);
      return Math.max(0.06, sampleTerrainHeight(grid, wx, wz)) + 0.24;
    };

    const getHeightApprox = (b: BuildingType, level: number): number => {
      if (b === 'residential') return [0, 2.2, 2.9, 4.6, 5.8, 10.6, 15.2][level] || 2.5;
      if (b === 'commercial') return [0, 2.0, 2.8, 5.2, 7.8, 12.6, 19.2][level] || 2.5;
      if (b === 'industrial') return 2.4 + level * 0.55;
      if (b === 'metal_mine') return 4.1;
      if (b === 'hightech_factory') return 3.0;
      if (b === 'seaport') return 5.8;
      if (b === 'airport') return 8.2;
      if (b === 'amusement_park') return 7.8;
      if (b === 'water_park') return 4.8;
      if (b === 'ski_resort') return 5.6;
      if (b === 'hydro_dam') return 3.2;
      if (b === 'mountain_chalet') return 3.5;
      if (b === 'border_outpost') return 5.6;
      if (b === 'train_station') return 3.8;
      if (b === 'freight_station') return 3.1;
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
        trains.length = 0;
        for (const p of smokePuffs) p.active = false;
        for (const c of citizenPool) c.active = false;
      }

      let lotCount = 0;
      let lampCount = 0;
      let treeCount = 0;
      let oreCount = 0;
      let patrolCount = 0;
      let transitCount = 0;
      let borderPostCount = 0;
      protestSpots.length = 0;
      crimeSpots.length = 0;
      activeSeaports.length = 0;
      activeAirports.length = 0;
      activeLeisureHubs.length = 0;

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
          const tier = t.expansionTier ?? 1;
          const isAnchor = t.isAnchor !== false;

          if (isAnchor && t.building === 'seaport' && t.active !== false) {
            const fp = getBuildingFootprint('seaport', tier);
            activeSeaports.push({
              wx: wx + (fp.w - 1) * TILE_SIZE * 0.5,
              wz: wz + (fp.d - 1) * TILE_SIZE * 0.5,
              w: fp.w,
              d: fp.d,
              level: t.level,
              tier,
            });
          } else if (isAnchor && t.building === 'airport' && t.active !== false) {
            const fp = getBuildingFootprint('airport', tier);
            activeAirports.push({
              wx: wx + (fp.w - 1) * TILE_SIZE * 0.5,
              wy: sy,
              wz: wz + (fp.d - 1) * TILE_SIZE * 0.5,
              w: fp.w,
              d: fp.d,
              level: t.level,
              tier,
            });
          }

          if (t.patrolAssigned && patrolCount < MAX_PATROLS && (t.elevation >= 0 || bridge)) {
            _dummy.position.set(wx, (bridge ? 0.48 : sy) + 0.16, wz);
            _dummy.rotation.set(0, 0, 0);
            _dummy.scale.set(1, 1, 1);
            _dummy.updateMatrix();
            patrolInstanced.setMatrixAt(patrolCount++, _dummy.matrix);
          }

          if (
            t.isBorder &&
            t.building === 'none' &&
            t.elevation >= 0 &&
            neighborRef.current.stance !== 'annexed' &&
            borderPostCount < MAX_BORDER_POSTS
          ) {
            _dummy.position.set(wx, sy + 0.44, wz);
            _dummy.rotation.set(0, 0, 0);
            _dummy.scale.set(1, 1, 1);
            _dummy.updateMatrix();
            borderPostInstanced.setMatrixAt(borderPostCount++, _dummy.matrix);
          }

          if (showTransitMarkers && (t.busLineId > 0 || t.hasBusStop || isRailTile(t)) && transitCount < MAX_TRANSIT) {
            const ty = (bridge ? 0.48 : sy) + 0.17;
            _dummy.position.set(wx, ty, wz);
            _dummy.rotation.set(0, 0, 0);
            _dummy.scale.set(1, t.hasBusStop ? 2.6 : 1, 1);
            _dummy.updateMatrix();
            transitInstanced.setMatrixAt(transitCount, _dummy.matrix);
            _color.setHex(t.hasBusStop ? 0xfbbf24 : isRailTile(t) ? 0x8b5cf6 : 0x14b8a6);
            transitInstanced.setColorAt(transitCount, _color);
            transitCount++;
          }

          if (t.hasProtest && (t.elevation >= 0 || bridge)) {
            protestSpots.push({ wx, sy: bridge ? 0.48 : sy + 0.12, wz, seed: x * 31 + z * 17 });
          }

          if (
            isAnchor &&
            (t.hasTrafficking || (t.crimeType && t.crimeType !== 'none' && t.crimeType !== 'riot')) &&
            t.elevation >= 0
          ) {
            crimeSpots.push({
              wx,
              sy: sy + 0.14,
              wz,
              seed: x * 41 + z * 19,
              severe: t.hasTrafficking || t.crimeType === 'gang_ops' || t.crimeType === 'trafficking',
            });
          }

          if (
            t.building !== 'none' &&
            !bridge &&
            t.building !== 'rail' &&
            !isRailBridgeTile(t) &&
            t.building !== 'seaport' &&
            t.building !== 'airport' &&
            t.building !== 'amusement_park' &&
            t.building !== 'water_park' &&
            t.building !== 'ski_resort'
          ) {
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
                      t.building === 'waste'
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

          const isRailVis = (rt: TileData | undefined) =>
            Boolean(rt && (isRailTile(rt) || rt.building === 'train_station' || rt.building === 'freight_station'));
          const nRail = z > 0 && isRailVis(grid[x][z - 1]);
          const sRail = z < GRID_SIZE - 1 && isRailVis(grid[x][z + 1]);
          const eRail = x < GRID_SIZE - 1 && isRailVis(grid[x + 1][z]);
          const wRail = x > 0 && isRailVis(grid[x - 1][z]);
          const railNeighborKey = isRailTile(t)
            ? `${nRail ? 1 : 0}${sRail ? 1 : 0}${eRail ? 1 : 0}${wRail ? 1 : 0}`
            : '';
          const railBridge = isRailBridgeTile(t);

          const isMultiHub =
            t.building === 'seaport' ||
            t.building === 'airport' ||
            t.building === 'amusement_park' ||
            t.building === 'water_park' ||
            t.building === 'ski_resort';

          let mountainMode: 'none' | 'viaduct' | 'tunnel' = 'none';
          if ((t.building === 'road' || t.building === 'rail') && t.elevation >= 1.25 && !bridge && !railBridge) {
            if (t.elevation >= 2.05) {
              mountainMode = 'tunnel';
            } else {
              const dN = z > 0 ? Math.abs(t.elevation - grid[x][z - 1].elevation) : 0;
              const dS = z < GRID_SIZE - 1 ? Math.abs(t.elevation - grid[x][z + 1].elevation) : 0;
              const dE = x < GRID_SIZE - 1 ? Math.abs(t.elevation - grid[x + 1][z].elevation) : 0;
              const dW = x > 0 ? Math.abs(t.elevation - grid[x - 1][z].elevation) : 0;
              if (Math.max(dN, dS, dE, dW) >= 0.4) {
                mountainMode = 'viaduct';
              }
            }
          }

          let rootX = wx;
          let rootZ = wz;
          let rootY = bridge || railBridge ? 0 : sy;
          if (isAnchor && isMultiHub) {
            const fp = getBuildingFootprint(t.building, tier);
            rootX = wx + (fp.w - 1) * TILE_SIZE * 0.5;
            rootZ = wz + (fp.d - 1) * TILE_SIZE * 0.5;
            if (t.building === 'seaport') {
              rootY = 0.0;
            } else if (t.building === 'ski_resort') {
              let elevSum = 0;
              let cnt = 0;
              for (let fx = x; fx < Math.min(GRID_SIZE, x + fp.w); fx++) {
                for (let fz = z; fz < Math.min(GRID_SIZE, z + fp.d); fz++) {
                  elevSum += grid[fx][fz].elevation;
                  cnt++;
                }
              }
              rootY = Number((elevSum / Math.max(1, cnt)).toFixed(2));
            }
          }

          const desiredKey = isAnchor
            ? `${t.building}_${t.level}_${tier}_${t.terrain}_${t.rotation}_${rootY.toFixed(2)}_${bridge ? 'B' : railBridge ? 'RB' : 'R'}_${mountainMode}_${t.active ? 1 : 0}_${t.hasBusStop ? 1 : 0}_${t.hasRail ? 1 : 0}_${neighborKey}_${railNeighborKey}_${t.owner ?? 'player'}`
            : 'satellite';

          if (forceRebuildAll || vis.buildingKey !== desiredKey) {
            clearGroup(vis.root);
            vis.emitters = [];
            vis.alertSprite = null;
            vis.alertType = null;
            vis.buildingKey = desiredKey;
            vis.root.position.set(rootX, rootY, rootZ);

            if (!isAnchor) {
              vis.heightApprox = 1.5;
            } else if (railBridge) {
              const railBrGrp = createRailBridgeGroup(mats, geos, {
                n: nRail,
                s: sRail,
                e: eRail,
                w: wRail,
              });
              vis.root.add(railBrGrp);
              vis.heightApprox = 1.8;
            } else if (t.building === 'rail') {
              const railGrp = createRailGroup(
                mats,
                geos,
                { n: nRail, s: sRail, e: eRail, w: wRail },
                mountainMode,
              );
              vis.root.add(railGrp);
              vis.heightApprox = 1.4;
            } else if (bridge) {
              const bridgeGrp = createBridgeGroup(
                mats,
                geos,
                { n: nRoad, s: sRoad, e: eRoad, w: wRoad },
                t.hasBusStop,
                Boolean(t.hasRail),
                { n: nRail, s: sRail, e: eRail, w: wRail },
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
                Boolean(t.hasRail),
                { n: nRail, s: sRail, e: eRail, w: wRail },
                mountainMode,
              );
              vis.root.add(roadGrp);
              vis.heightApprox = 1.6;
            } else if (t.building !== 'none') {
              const built = createBuildingGroup(t.building, t.level, mats, geos, tier);
              if (!isMultiHub) {
                built.group.rotation.y = (t.rotation * Math.PI) / 2;
              }
              vis.root.add(built.group);
              vis.emitters = built.emitters;
              vis.heightApprox = getHeightApprox(t.building, t.level);
            } else {
              vis.heightApprox = 1.5;
            }
          } else {
            vis.root.position.set(rootX, rootY, rootZ);
          }

          if (
            isAnchor &&
            t.active !== false &&
            (t.building === 'amusement_park' || t.building === 'water_park' || t.building === 'ski_resort') &&
            vis.root.children[0]
          ) {
            activeLeisureHubs.push(vis.root.children[0]);
          }

          const primaryAlert = isAnchor && t.alerts.length > 0 ? t.alerts[0] : null;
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

      borderPostInstanced.count = borderPostCount;
      borderPostInstanced.instanceMatrix.needsUpdate = true;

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

      // Assign active seaports to cargo & cruise ship pool
      const hasUpgradedPort = activeSeaports.some((sp) => sp.level >= 2 || sp.tier >= 2);
      for (let i = 0; i < shipAgents.length; i++) {
        const s = shipAgents[i];
        if (activeSeaports.length > 0) {
          const sp = activeSeaports[i % activeSeaports.length];
          s.hasDock = true;
          // Dock in the western basin right outside the port quay
          s.dockX = Math.min(sp.wx - sp.w * TILE_SIZE * 0.45 - 3.5, -22);
          s.dockZ = sp.wz + (s.isCruise ? sp.d * TILE_SIZE * 0.22 : (i % 2 === 0 ? -2.5 : 1.5));
          s.group.visible = s.isCruise ? hasUpgradedPort || i === 4 : true;
        } else {
          // Two scenic cargo ships cruise off the western coastline
          s.hasDock = false;
          s.group.visible = !s.isCruise && i < 2;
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
        onHoverValidationRef.current?.(null);
        return;
      }

      updateLocalHoverGrid(coord, true);
      const grid = gridRef.current;
      const tile = grid[coord.x][coord.z];
      const [wx, wz] = tileToWorld(coord.x, coord.z);
      const isMultiTool =
        tool === 'seaport' ||
        tool === 'airport' ||
        tool === 'amusement_park' ||
        tool === 'water_park' ||
        tool === 'ski_resort';
      const fp = isMultiTool ? getBuildingFootprint(tool as BuildingType, 1) : { w: 1, d: 1 };
      const centerWX = wx + (fp.w - 1) * TILE_SIZE * 0.5;
      const centerWZ = wz + (fp.d - 1) * TILE_SIZE * 0.5;

      const sy =
        tool === 'seaport'
          ? 0.08
          : tile.elevation < 0 && (tool === 'road' || tool === 'bus_stop' || tool === 'rail')
            ? 0.44
            : Math.max(0.02, sampleTerrainHeight(grid, centerWX, centerWZ));
      ghostGroup.visible = true;
      ghostGroup.position.set(centerWX, sy + 0.08, centerWZ);
      ghostPad.scale.set(fp.w, 1, fp.d);

      let valid = true;
      let hoverReason: string | null = null;
      if (tool === 'bulldoze') {
        valid =
          tile.owner !== 'neighbor' &&
          ((tile.building !== 'none' && tile.building !== 'highway') || tile.hasBusStop || Boolean(tile.hasRail));
        ghostPad.material = valid ? ghostMatValid : ghostMatInvalid;
      } else if (tool === 'bus_stop') {
        const res = canPlaceBusStop(tile, metricsRef.current.treasury);
        valid = res.ok;
        hoverReason = res.ok ? null : (res.reason ?? null);
        ghostPad.material = valid ? ghostMatValid : ghostMatInvalid;
      } else if (isTerraformTool(tool)) {
        valid =
          tile.owner !== 'neighbor' &&
          tile.building !== 'highway' &&
          tile.building !== 'seaport' &&
          tile.building !== 'airport' &&
          tile.building !== 'amusement_park' &&
          tile.building !== 'water_park' &&
          tile.building !== 'ski_resort' &&
          metricsRef.current.treasury >= TERRAFORM_COST;
        ghostPad.material = valid ? ghostMatTerraform : ghostMatInvalid;
      } else {
        const res = canPlaceBuilding(grid, tile, tool as BuildingType, metricsRef.current.treasury);
        valid = res.ok;
        hoverReason = res.ok ? null : (res.reason ?? null);
        ghostPad.material = valid ? ghostMatValid : ghostMatInvalid;
      }
      onHoverValidationRef.current?.(hoverReason);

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
              : tool === 'rail'
                ? createRailGroup(mats, geos, { n: false, s: false, e: true, w: true })
                : createBuildingGroup(tool as BuildingType, 1, mats, geos, 1).group;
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
            t === 'rail' ||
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
            t.building === 'airport' ||
            t.building === 'amusement_park' ||
            t.building === 'water_park' ||
            t.building === 'ski_resort'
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
        id: nextVehicleId++,
        kind,
        colorHex: _carPalette[Math.floor(Math.random() * _carPalette.length)],
        path,
        segIndex: 0,
        segProgress: 0,
        baseSpeed: kind === 'truck' ? 2.6 : kind === 'bus' ? 2.95 : 3.6,
        dwellTimer: 0,
        passengers: 0,
        lastStopKey: '',
      });
    };

    for (let i = 0; i < 16; i++) trySpawnVehicle();

    let trainSpawnTimer = 0;
    const trySpawnTrain = () => {
      if (trains.length >= MAX_TRAINS) return;
      const grid = gridRef.current;
      const paxNodes: VehicleRoadNode[] = [];
      const frtNodes: VehicleRoadNode[] = [];

      for (let x = 0; x < GRID_SIZE; x++) {
        for (let z = 0; z < GRID_SIZE; z++) {
          const t = grid[x][z];
          if (t.active === false || t.isAnchor === false) continue;
          if (t.building === 'train_station') {
            paxNodes.push({ x, z });
          } else if (t.building === 'freight_station') {
            frtNodes.push({ x, z });
          } else if (t.building === 'seaport' || t.building === 'metal_mine' || t.building === 'hightech_factory') {
            const adjR = getAdjacentRail(grid, x, z);
            if (adjR) frtNodes.push(adjR);
          }
        }
      }
      if (
        isRailTile(grid[36][13]) &&
        neighborRef.current.stance !== 'blockade' &&
        neighborRef.current.stance !== 'war' &&
        neighborRef.current.sabotageTicks === 0
      ) {
        paxNodes.push({ x: 36, z: 13 });
        frtNodes.push({ x: 36, z: 13 });
      }

      let kind: 'passenger' | 'freight' = 'passenger';
      let pool = paxNodes;
      if (paxNodes.length < 2 || (frtNodes.length >= 2 && Math.random() < 0.45)) {
        kind = 'freight';
        pool = frtNodes;
      }
      if (pool.length < 2) return;

      const iA = Math.floor(Math.random() * pool.length);
      let iB = Math.floor(Math.random() * pool.length);
      if (iB === iA) iB = (iA + 1) % pool.length;
      const a = pool[iA];
      const b = pool[iB];
      if (a.x === b.x && a.z === b.z) return;

      const path = findRailPath(grid, a.x, a.z, b.x, b.z);
      if (!path || path.length < 3) return;

      trains.push({
        kind,
        path,
        dist: 0.4,
        dir: 1,
        speed: kind === 'passenger' ? 4.4 : 3.2,
        dwellTimer: 0,
        lastStationKey: '',
      });
    };

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let smokeSpawnTimer = 0;
    let citizenSpawnTimer = 0;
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

        const nextTargetX = THREE.MathUtils.clamp(controls.target.x + _v1.x, -PAN_LIMIT, PAN_LIMIT);
        const nextTargetZ = THREE.MathUtils.clamp(controls.target.z + _v1.z, -PAN_LIMIT, PAN_LIMIT);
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

      // Enforce full-map exploration pan clamp without locking controls in center
      const clampedX = THREE.MathUtils.clamp(controls.target.x, -PAN_LIMIT, PAN_LIMIT);
      const clampedZ = THREE.MathUtils.clamp(controls.target.z, -PAN_LIMIT, PAN_LIMIT);
      const clampedY = THREE.MathUtils.clamp(controls.target.y, -0.5, 6);
      if (
        clampedX !== controls.target.x ||
        clampedZ !== controls.target.z ||
        clampedY !== controls.target.y
      ) {
        camera.position.x += clampedX - controls.target.x;
        camera.position.y += clampedY - controls.target.y;
        camera.position.z += clampedZ - controls.target.z;
        controls.target.set(clampedX, clampedY, clampedZ);
      }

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
        const rawTile = gridRef.current[sel.x]?.[sel.z];
        const st = rawTile ? getAnchorTile(gridRef.current, rawTile) : null;
        if (st) {
          const [wx, wz] = tileToWorld(st.x, st.z);
          const fp = getBuildingFootprint(st.building, st.expansionTier ?? 1);
          const cx = wx + (fp.w - 1) * TILE_SIZE * 0.5;
          const cz = wz + (fp.d - 1) * TILE_SIZE * 0.5;
          const selY = isBridgeTile(st)
            ? 0.56
            : st.building === 'seaport'
              ? 0.28
              : Math.max(0.05, sampleTerrainHeight(gridRef.current, cx, cz)) + 0.18;
          selectRing.visible = true;
          selectRing.position.set(cx, selY, cz);
          selectRing.scale.set(fp.w, 1, fp.d);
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

      // Animate Cargo Ships & Cruise Liners
      for (let i = 0; i < shipAgents.length; i++) {
        const s = shipAgents[i];
        if (!s.group.visible) continue;
        const t = elapsedTotal * s.speed + s.phase;
        let sx = -76;
        let sz = s.laneZ;
        let yaw = 0;

        if (s.hasDock) {
          const u = (Math.sin(t) + 1) * 0.5;
          const prevU = (Math.sin(t - 0.05) + 1) * 0.5;
          const xStart = -124;
          const zStart = s.dockZ + Math.sin(i * 1.9) * 36;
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
        const bob = Math.sin(elapsedTotal * 1.9 + i * 1.4) * 0.07;
        const roll = Math.cos(elapsedTotal * 1.5 + i) * 0.025;
        s.group.position.set(sx, -0.05 + bob, sz);
        s.group.rotation.set(0, yaw, roll);
      }

      // Animate Airliners over Active Airports (X-aligned runways + Landing Gear!)
      for (let i = 0; i < planeAgents.length; i++) {
        const p = planeAgents[i];
        if (!p.group.visible || activeAirports.length === 0) continue;
        const ap = activeAirports[i % activeAirports.length];
        const cycle = ((elapsedTotal * p.speed + p.phase) % (Math.PI * 2)) / (Math.PI * 2);
        const runwayZ =
          ap.wz + (ap.tier >= 2 && i % 2 === 1 ? -ap.d * TILE_SIZE * 0.3 : ap.d * TILE_SIZE * 0.24);

        let px = ap.wx;
        let py = ap.wy + 18;
        let pz = runwayZ;
        let yaw = Math.PI / 2;
        let pitch = 0;
        let bank = 0;

        if (cycle < 0.38) {
          const u = cycle / 0.38; // 0..1 approach -> touchdown -> climbout along +X runway
          px = THREE.MathUtils.lerp(ap.wx - 74, ap.wx + 74, u);
          pz = runwayZ;
          const distFromTouch = Math.abs(u - 0.5) * 2;
          py = ap.wy + 0.96 + Math.pow(distFromTouch, 1.55) * 20;
          pitch = u < 0.42 ? 0.13 : u > 0.58 ? -0.2 : 0;
          yaw = Math.PI / 2;
        } else {
          const u = (cycle - 0.38) / 0.62;
          const ang = u * Math.PI;
          const rx = 74;
          const rz = 48;
          px = ap.wx + Math.cos(ang) * rx;
          pz = runwayZ - Math.sin(ang) * rz;
          py = ap.wy + 21 + Math.sin(ang) * 8.5;
          const dx = -Math.sin(ang) * rx;
          const dz = -Math.cos(ang) * rz;
          yaw = Math.atan2(dx, dz);
          bank = -0.3 * Math.sin(ang);
          pitch = -Math.cos(ang) * 0.08;
        }

        const gear = p.group.userData.landingGear as THREE.Object3D | undefined;
        if (gear) {
          gear.visible = cycle < 0.42;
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

      // Animate 3D Street Crime Incidents (hooded criminals + pulsing hazard beacon rings)
      let crimIdx = 0;
      let ringIdx = 0;
      for (let s = 0; s < crimeSpots.length; s++) {
        const spot = crimeSpots[s];
        if (ringIdx < MAX_CRIME_RINGS) {
          const pulse = 0.88 + Math.sin(elapsedTotal * 6 + s) * 0.14;
          _dummy.position.set(spot.wx, spot.sy + 0.08, spot.wz);
          _dummy.rotation.set(0, elapsedTotal * 1.1, 0);
          _dummy.scale.set(pulse, 1, pulse);
          _dummy.updateMatrix();
          crimeRingInstanced.setMatrixAt(ringIdx++, _dummy.matrix);
        }
        const figCount = spot.severe ? 3 : 2;
        for (let k = 0; k < figCount && crimIdx < MAX_CRIMINALS; k++) {
          const orbit = elapsedTotal * (0.9 + k * 0.25) + spot.seed * 0.2 + k * 2.1;
          const rad = 1.2 + (k % 2) * 0.45;
          const cx = spot.wx + Math.cos(orbit) * rad;
          const cz = spot.wz + Math.sin(orbit) * rad;
          const pace = Math.abs(Math.sin(elapsedTotal * 4.5 + k)) * 0.08;

          _dummy.position.set(cx, spot.sy + 0.25 + pace, cz);
          _dummy.rotation.set(0, -orbit, 0);
          _dummy.scale.set(1, 1, 1);
          _dummy.updateMatrix();
          criminalInstanced.setMatrixAt(crimIdx, _dummy.matrix);
          _color.setHex(spot.severe ? 0x7f1d1d : 0x1e293b);
          criminalInstanced.setColorAt(crimIdx, _color);

          _dummy2.position.set(cx, spot.sy + 0.56 + pace, cz);
          _dummy2.rotation.set(0, -orbit, 0);
          _dummy2.scale.set(1, 1, 1);
          _dummy2.updateMatrix();
          criminalHoodInstanced.setMatrixAt(crimIdx, _dummy2.matrix);
          crimIdx++;
        }
      }
      criminalInstanced.count = crimIdx;
      criminalInstanced.instanceMatrix.needsUpdate = true;
      if (criminalInstanced.instanceColor) criminalInstanced.instanceColor.needsUpdate = true;
      criminalHoodInstanced.count = crimIdx;
      criminalHoodInstanced.instanceMatrix.needsUpdate = true;
      crimeRingInstanced.count = ringIdx;
      crimeRingInstanced.instanceMatrix.needsUpdate = true;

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

      // Vehicles along BFS road paths (and bridges / bus lines with bus stop dwell!)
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

        const currTile = grid[currNode.x]?.[currNode.z];
        const nextTile = grid[nextNode.x]?.[nextNode.z];
        const blockedByProtest = Boolean(nextTile?.hasProtest);

        if (simSpeedRef.current > 0 && !blockedByProtest) {
          if (v.kind === 'bus' && currTile?.hasBusStop) {
            const stopKey = `${currNode.x}_${currNode.z}`;
            if (v.lastStopKey !== stopKey) {
              v.lastStopKey = stopKey;
              v.dwellTimer = 0.45;
            }
          }

          if (v.dwellTimer > 0) {
            v.dwellTimer = Math.max(0, v.dwellTimer - dt * speedMult);
          } else {
            const tileTraf = currTile?.trafficDensity ?? 0;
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

      // Update Intelligent Street Citizens (sidewalk walking, bus boarding/alighting, crime avoidance)
      if (simSpeedRef.current > 0) {
        citizenSpawnTimer += dt * speedMult;
        if (citizenSpawnTimer > 0.45) {
          citizenSpawnTimer = 0;
          trySpawnCitizens(citizenPool, grid, metricsRef.current.population);
        }
      }
      const visibleCitizens = updateCitizensSystem(
        citizenPool,
        grid,
        vehicles,
        dt,
        speedMult,
        simSpeedRef.current > 0,
        tileToWorld,
        getRoadSurfaceY,
      );
      metricsRef.current.pedestriansCount = visibleCitizens;

      let citIdx = 0;
      for (let i = 0; i < citizenPool.length && citIdx < MAX_CITIZENS; i++) {
        const c = citizenPool[i];
        if (!c.active || c.state === 'in_bus') continue;
        const walkingBob =
          c.state === 'waiting_bus'
            ? 0
            : Math.abs(Math.sin(elapsedTotal * 7.5 + c.bobPhase)) * 0.06;

        _dummy.position.set(c.worldX, c.worldY + 0.22 + walkingBob, c.worldZ);
        _dummy.rotation.set(0, c.yaw, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        citizenBodyInstanced.setMatrixAt(citIdx, _dummy.matrix);
        _color.setHex(c.colorHex);
        citizenBodyInstanced.setColorAt(citIdx, _color);

        _dummy2.position.set(c.worldX, c.worldY + 0.5 + walkingBob, c.worldZ);
        _dummy2.rotation.set(0, c.yaw, 0);
        _dummy2.scale.set(1, 1, 1);
        _dummy2.updateMatrix();
        citizenHeadInstanced.setMatrixAt(citIdx, _dummy2.matrix);
        citIdx++;
      }
      citizenBodyInstanced.count = citIdx;
      citizenBodyInstanced.instanceMatrix.needsUpdate = true;
      if (citizenBodyInstanced.instanceColor) citizenBodyInstanced.instanceColor.needsUpdate = true;
      citizenHeadInstanced.count = citIdx;
      citizenHeadInstanced.instanceMatrix.needsUpdate = true;

      // 3D Articulated Trains along Railway Network
      if (simSpeedRef.current > 0) {
        trainSpawnTimer += dt * speedMult;
        if (trainSpawnTimer > 1.2) {
          trainSpawnTimer = 0;
          trySpawnTrain();
        }
      }

      const sampleRailPos = (path: VehicleRoadNode[], d: number, outPos: THREE.Vector3, outDir: THREE.Vector3) => {
        const maxD = Math.max(0.001, path.length - 1);
        const cDist = Math.max(0, Math.min(maxD - 0.0001, d));
        const idx = Math.min(path.length - 2, Math.floor(cDist));
        const frac = cDist - idx;
        const na = path[idx];
        const nb = path[idx + 1];
        const [ax, az] = tileToWorld(na.x, na.z);
        const [bx, bz] = tileToWorld(nb.x, nb.z);
        const ay = getRailSurfaceY(grid, grid[na.x][na.z]);
        const by = getRailSurfaceY(grid, grid[nb.x][nb.z]);
        outPos.set(
          THREE.MathUtils.lerp(ax, bx, frac),
          THREE.MathUtils.lerp(ay, by, frac),
          THREE.MathUtils.lerp(az, bz, frac),
        );
        outDir.set(bx - ax, by - ay, bz - az);
        if (outDir.lengthSq() < 0.0001) outDir.set(1, 0, 0);
        else outDir.normalize();
      };

      let locoIdx = 0;
      let trainCarIdx = 0;
      for (let i = trains.length - 1; i >= 0; i--) {
        const tr = trains[i];
        if (tr.path.length < 2) {
          trains.splice(i, 1);
          continue;
        }
        // Validate track still exists
        const midNode = tr.path[Math.min(tr.path.length - 1, Math.floor(tr.dist))];
        const midTile = grid[midNode.x]?.[midNode.z];
        if (
          !midTile ||
          (!isRailTile(midTile) && midTile.building !== 'train_station' && midTile.building !== 'freight_station')
        ) {
          trains.splice(i, 1);
          continue;
        }

        if (simSpeedRef.current > 0) {
          if (tr.dwellTimer > 0) {
            tr.dwellTimer = Math.max(0, tr.dwellTimer - dt * speedMult);
          } else {
            const nodeKey = `${midNode.x}_${midNode.z}`;
            if (
              (midTile.building === 'train_station' || midTile.building === 'freight_station') &&
              tr.lastStationKey !== nodeKey
            ) {
              tr.lastStationKey = nodeKey;
              tr.dwellTimer = 0.85;
            } else {
              tr.dist += (tr.dir * tr.speed * dt * speedMult) / TILE_SIZE;
              if (tr.dist >= tr.path.length - 1.15) {
                tr.dist = tr.path.length - 1.15;
                tr.dir = -1;
                tr.dwellTimer = 1.05;
              } else if (tr.dist <= 0.15) {
                tr.dist = 0.15;
                tr.dir = 1;
                tr.dwellTimer = 1.05;
              }
            }
          }
        }

        if (locoIdx < MAX_TRAINS) {
          sampleRailPos(tr.path, tr.dist, _v1, _dir);
          if (tr.dir < 0) _dir.negate();
          const yaw = Math.atan2(_dir.x, _dir.z);
          _dummy.position.set(_v1.x, _v1.y + 0.3, _v1.z);
          _dummy.rotation.set(0, yaw, 0);
          _dummy.scale.set(1, 1, 1);
          _dummy.updateMatrix();
          trainLocoInstanced.setMatrixAt(locoIdx, _dummy.matrix);

          _dummy2.position.set(_v1.x + _dir.x * 0.82, _v1.y + 0.25, _v1.z + _dir.z * 0.82);
          _dummy2.rotation.set(0, yaw, 0);
          _dummy2.scale.set(1, 1, 1);
          _dummy2.updateMatrix();
          trainHeadInstanced.setMatrixAt(locoIdx, _dummy2.matrix);
          locoIdx++;

          for (let c = 0; c < CARS_PER_TRAIN && trainCarIdx < MAX_TRAIN_CARS; c++) {
            const carDist = tr.dist - tr.dir * (0.44 * (c + 1));
            sampleRailPos(tr.path, carDist, _v1, _dir);
            if (tr.dir < 0) _dir.negate();
            const carYaw = Math.atan2(_dir.x, _dir.z);
            _dummy.position.set(_v1.x, _v1.y + 0.27, _v1.z);
            _dummy.rotation.set(0, carYaw, 0);
            _dummy.scale.set(1, 1, 1);
            _dummy.updateMatrix();
            trainCarInstanced.setMatrixAt(trainCarIdx, _dummy.matrix);
            const carHex =
              tr.kind === 'passenger'
                ? 0x2563eb
                : c === 0
                  ? 0xb45309
                  : c === 1
                    ? 0x0d9488
                    : 0x475569;
            _color.setHex(carHex);
            trainCarInstanced.setColorAt(trainCarIdx, _color);
            trainCarIdx++;
          }
        }
      }
      trainLocoInstanced.count = locoIdx;
      trainLocoInstanced.instanceMatrix.needsUpdate = true;
      trainHeadInstanced.count = locoIdx;
      trainHeadInstanced.instanceMatrix.needsUpdate = true;
      trainCarInstanced.count = trainCarIdx;
      trainCarInstanced.instanceMatrix.needsUpdate = true;
      if (trainCarInstanced.instanceColor) trainCarInstanced.instanceColor.needsUpdate = true;

      // 3D Border Armored Intervention & Skirmishes during Forceful Takeover
      const nb = neighborRef.current;
      let armorCount = 0;
      let flashCount = 0;
      if (nb.stance === 'war' && nb.battleTicks > 0) {
        const progress = Math.max(0, Math.min(1, 1 - nb.battleTicks / 12));
        for (let k = 0; k < 10 && armorCount < MAX_ARMOR; k++) {
          const gx = 21 + k * 2.2 + Math.sin(elapsedTotal * 1.4 + k) * 0.45;
          const gz = THREE.MathUtils.lerp(15.2, 6.5 + (k % 3) * 1.8, progress) + Math.cos(elapsedTotal + k) * 0.35;
          const [wx, wz] = tileToWorld(gx, gz);
          const ay = Math.max(0.15, sampleTerrainHeight(grid, wx, wz));
          const turretYaw = Math.sin(elapsedTotal * 3.2 + k * 1.7) * 0.45 + Math.PI;

          _dummy.position.set(wx, ay + 0.24, wz);
          _dummy.rotation.set(0, Math.PI, 0);
          _dummy.scale.set(1, 1, 1);
          _dummy.updateMatrix();
          armorHullInstanced.setMatrixAt(armorCount, _dummy.matrix);

          _dummy2.position.set(wx, ay + 0.54, wz);
          _dummy2.rotation.set(0, turretYaw, 0);
          _dummy2.scale.set(1, 1, 1);
          _dummy2.updateMatrix();
          armorTurretInstanced.setMatrixAt(armorCount, _dummy2.matrix);
          armorCount++;

          if (flashCount + 1 < MAX_BATTLE_FLASHES && Math.sin(elapsedTotal * 14 + k * 2.3) > 0.35) {
            _dummy.position.set(wx + Math.sin(k) * 0.4, ay + 0.65, wz - 1.2);
            _dummy.rotation.set(0, 0, 0);
            _dummy.scale.setScalar(0.8 + Math.random() * 0.8);
            _dummy.updateMatrix();
            battleFlashInstanced.setMatrixAt(flashCount++, _dummy.matrix);
          }
        }
      }
      armorHullInstanced.count = armorCount;
      armorHullInstanced.instanceMatrix.needsUpdate = true;
      armorTurretInstanced.count = armorCount;
      armorTurretInstanced.instanceMatrix.needsUpdate = true;
      battleFlashInstanced.count = flashCount;
      battleFlashInstanced.instanceMatrix.needsUpdate = true;

      // Animate Specialized Multi-Tile Leisure Hubs (Ferris Wheel, Coasters, Carousel, Wave Pool, Gondolas, Skiers)
      for (let hi = 0; hi < activeLeisureHubs.length; hi++) {
        const hub = activeLeisureHubs[hi];
        const ud = hub.userData;
        if (ud.ferrisWheel) {
          const fw = ud.ferrisWheel as THREE.Group;
          fw.rotation.z = elapsedTotal * 0.34 * speedMult;
          const cabs = ud.ferrisCabins as THREE.Object3D[] | undefined;
          if (cabs) {
            for (let ci = 0; ci < cabs.length; ci++) {
              cabs[ci].rotation.z = -fw.rotation.z;
            }
          }
        }
        if (ud.carousel) {
          (ud.carousel as THREE.Object3D).rotation.y = elapsedTotal * 0.85 * speedMult;
        }
        if (ud.coasterCars) {
          const cars = ud.coasterCars as Array<{
            mesh: THREE.Object3D;
            phase: number;
            cx: number;
            cz: number;
            rx: number;
            rz: number;
            baseY: number;
          }>;
          for (let ci = 0; ci < cars.length; ci++) {
            const c = cars[ci];
            const ang = elapsedTotal * 1.45 * speedMult + c.phase;
            const px = c.cx + Math.cos(ang) * c.rx;
            const pz = c.cz + Math.sin(ang) * c.rz;
            const py = c.baseY + Math.sin(ang * 2) * 0.85 + Math.cos(ang) * 0.35;
            c.mesh.position.set(px, py, pz);
            c.mesh.rotation.y = Math.atan2(-Math.sin(ang) * c.rx, Math.cos(ang) * c.rz);
          }
        }
        if (ud.waveBar) {
          const wb = ud.waveBar as THREE.Object3D;
          wb.position.z = 0.25 + Math.sin(elapsedTotal * 2.1 * speedMult) * 2.1;
        }
        if (ud.cableCabins) {
          const cabs = ud.cableCabins as Array<{
            mesh: THREE.Object3D;
            phase: number;
            x: number;
            y0: number;
            z0: number;
            y1: number;
            z1: number;
          }>;
          for (let ci = 0; ci < cabs.length; ci++) {
            const c = cabs[ci];
            const u = (Math.sin(elapsedTotal * 0.42 * speedMult + c.phase * Math.PI * 2) + 1) * 0.5;
            c.mesh.position.set(c.x, THREE.MathUtils.lerp(c.y0, c.y1, u), THREE.MathUtils.lerp(c.z0, c.z1, u));
          }
        }
        if (ud.skiers) {
          const skiers = ud.skiers as Array<{
            mesh: THREE.Object3D;
            phase: number;
            laneX: number;
            yTop: number;
            yBot: number;
            zTop: number;
            zBot: number;
          }>;
          for (let si = 0; si < skiers.length; si++) {
            const sk = skiers[si];
            const u = (elapsedTotal * 0.32 * speedMult + sk.phase) % 1;
            const carve = Math.sin(u * Math.PI * 6) * 0.55;
            sk.mesh.position.set(
              sk.laneX + carve,
              THREE.MathUtils.lerp(sk.yTop, sk.yBot, u),
              THREE.MathUtils.lerp(sk.zTop, sk.zBot, u),
            );
            sk.mesh.rotation.y = Math.cos(u * Math.PI * 6) * 0.35;
          }
        }
      }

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
      criminalBodyGeo.dispose();
      criminalHoodGeo.dispose();
      crimeRingGeo.dispose();
      citizenBodyGeo.dispose();
      citizenHeadGeo.dispose();
      carBodyGeo.dispose();
      carCabinGeo.dispose();
      carHeadGeo.dispose();
      truckCabGeo.dispose();
      truckCargoGeo.dispose();
      busBodyGeo.dispose();
      trainLocoGeo.dispose();
      trainCarGeo.dispose();
      trainHeadGeo.dispose();
      borderPostGeo.dispose();
      armorHullGeo.dispose();
      armorTurretGeo.dispose();
      battleFlashGeo.dispose();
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
  }, [gridRef, metricsRef, policiesRef, neighborRef, cameraControlRef]);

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
