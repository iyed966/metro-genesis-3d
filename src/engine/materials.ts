import * as THREE from 'three';
import { AlertType } from '../types/game';

export interface MaterialLibrary {
  terrainContinuous: THREE.MeshStandardMaterial;
  asphalt: THREE.MeshStandardMaterial;
  sidewalk: THREE.MeshStandardMaterial;
  highwayDeck: THREE.MeshStandardMaterial;
  markingWhite: THREE.MeshStandardMaterial;
  markingYellow: THREE.MeshStandardMaterial;
  windowWarm: THREE.MeshStandardMaterial;
  windowCool: THREE.MeshStandardMaterial;
  streetLampGlow: THREE.MeshStandardMaterial;
  headlightGlow: THREE.MeshStandardMaterial;
  taillightGlow: THREE.MeshStandardMaterial;
  glassFacade: THREE.MeshPhysicalMaterial;
  concrete: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  brushedMetal: THREE.MeshStandardMaterial;
  copperAccent: THREE.MeshStandardMaterial;
  goldAccent: THREE.MeshStandardMaterial;
  metalOre: THREE.MeshStandardMaterial;
  brick: THREE.MeshStandardMaterial;
  terracottaRoof: THREE.MeshStandardMaterial;
  slateRoof: THREE.MeshStandardMaterial;
  plasterCream: THREE.MeshStandardMaterial;
  plasterWhite: THREE.MeshStandardMaterial;
  industrialWall: THREE.MeshStandardMaterial;
  coalPile: THREE.MeshStandardMaterial;
  solarPanel: THREE.MeshPhysicalMaterial;
  waterTankBlue: THREE.MeshStandardMaterial;
  parkGrass: THREE.MeshStandardMaterial;
  foliageBase: THREE.MeshStandardMaterial;
  trunkBark: THREE.MeshStandardMaterial;
  policeBlue: THREE.MeshStandardMaterial;
  hospitalRed: THREE.MeshStandardMaterial;
  wasteOrange: THREE.MeshStandardMaterial;
  transitTeal: THREE.MeshStandardMaterial;
  hullRed: THREE.MeshStandardMaterial;
  airlineBlue: THREE.MeshStandardMaterial;
  vehicleBody: THREE.MeshStandardMaterial;
  protesterCoat: THREE.MeshStandardMaterial;
  placardRed: THREE.MeshStandardMaterial;
  flareOrange: THREE.MeshStandardMaterial;
  patrolBeacon: THREE.MeshBasicMaterial;
  crimeBeacon: THREE.MeshBasicMaterial;
  criminalCoat: THREE.MeshStandardMaterial;
  citizenBody: THREE.MeshStandardMaterial;
  skinTone: THREE.MeshStandardMaterial;
  beaconRed: THREE.MeshStandardMaterial;
  beaconGreen: THREE.MeshStandardMaterial;
  smoke: THREE.MeshStandardMaterial;
  railSteel: THREE.MeshStandardMaterial;
  railBallast: THREE.MeshStandardMaterial;
  railSleeper: THREE.MeshStandardMaterial;
  borderPost: THREE.MeshStandardMaterial;
  armorGreen: THREE.MeshStandardMaterial;
  muzzleFlash: THREE.MeshStandardMaterial;
  trainLocoRed: THREE.MeshStandardMaterial;
  trainCoachBlue: THREE.MeshStandardMaterial;
  freightWagonAmber: THREE.MeshStandardMaterial;
  snowSlope: THREE.MeshStandardMaterial;
  poolWater: THREE.MeshStandardMaterial;
  coasterRed: THREE.MeshStandardMaterial;
  slideBlue: THREE.MeshStandardMaterial;
  slideYellow: THREE.MeshStandardMaterial;
  chaletWood: THREE.MeshStandardMaterial;
  skiCoat: THREE.MeshStandardMaterial;
  cableSteel: THREE.MeshStandardMaterial;
  damConcrete: THREE.MeshStandardMaterial;
  alertMaterials: Record<AlertType, THREE.SpriteMaterial>;
  dispose: () => void;
}

function createTerrainCanvasTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f4f6f3';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 4200; i++) {
    const x = (((Math.sin(i * 12.9898) * 43758.5453) % 1) + 1) % 1 * 256;
    const y = (((Math.sin(i * 78.233) * 43758.5453) % 1) + 1) % 1 * 256;
    const shade = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(25,45,30,0.065)';
    ctx.fillStyle = shade;
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 36);
  return tex;
}

function createAlertSpriteMaterial(symbol: string, bg: string, border: string): THREE.SpriteMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = bg;
  ctx.strokeStyle = border;
  ctx.lineWidth = 7;

  ctx.beginPath();
  ctx.arc(64, 54, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(50, 92);
  ctx.lineTo(78, 92);
  ctx.lineTo(64, 118);
  ctx.closePath();
  ctx.fill();

  ctx.font = 'bold 46px system-ui, Apple Color Emoji, Segoe UI Emoji, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(symbol, 64, 56);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
}

export function createMaterialLibrary(maxAnisotropy = 4): MaterialLibrary {
  const disposable: (THREE.Material | THREE.Texture)[] = [];
  const track = <T extends THREE.Material>(m: T): T => {
    disposable.push(m);
    return m;
  };

  const terrainTex = createTerrainCanvasTexture(maxAnisotropy);
  disposable.push(terrainTex);

  const terrainContinuous = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: terrainTex,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );

  const asphalt = track(
    new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.92, metalness: 0.05 }),
  );
  const sidewalk = track(
    new THREE.MeshStandardMaterial({ color: 0x8b939e, roughness: 0.85, metalness: 0.02 }),
  );
  const highwayDeck = track(
    new THREE.MeshStandardMaterial({ color: 0x1f242b, roughness: 0.88, metalness: 0.08 }),
  );
  const markingWhite = track(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65, metalness: 0.0 }),
  );
  const markingYellow = track(
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.6, metalness: 0.0 }),
  );

  const windowWarm = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0xffd166,
      emissiveIntensity: 0.0,
      roughness: 0.2,
      metalness: 0.3,
    }),
  );
  const windowCool = track(
    new THREE.MeshStandardMaterial({
      color: 0x172536,
      emissive: 0x7dd3fc,
      emissiveIntensity: 0.0,
      roughness: 0.15,
      metalness: 0.4,
    }),
  );
  const streetLampGlow = track(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde68a,
      emissiveIntensity: 0.0,
      roughness: 0.3,
    }),
  );
  const headlightGlow = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfffbeb,
      emissiveIntensity: 0.2,
      roughness: 0.2,
    }),
  );
  const taillightGlow = track(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 0.4,
      roughness: 0.3,
    }),
  );

  const glassFacade = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x3b82a6,
      roughness: 0.12,
      metalness: 0.65,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    }),
  );

  const concrete = track(
    new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.88, metalness: 0.04 }),
  );
  const darkSteel = track(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.72 }),
  );
  const brushedMetal = track(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.85 }),
  );
  const copperAccent = track(
    new THREE.MeshStandardMaterial({ color: 0xc27848, roughness: 0.35, metalness: 0.78 }),
  );
  const goldAccent = track(
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.22, metalness: 0.88 }),
  );
  const metalOre = track(
    new THREE.MeshStandardMaterial({ color: 0x627c98, roughness: 0.32, metalness: 0.74 }),
  );
  const brick = track(
    new THREE.MeshStandardMaterial({ color: 0xa65341, roughness: 0.9, metalness: 0.02 }),
  );
  const terracottaRoof = track(
    new THREE.MeshStandardMaterial({ color: 0xb8563c, roughness: 0.82, metalness: 0.03 }),
  );
  const slateRoof = track(
    new THREE.MeshStandardMaterial({ color: 0x3b4454, roughness: 0.75, metalness: 0.1 }),
  );
  const plasterCream = track(
    new THREE.MeshStandardMaterial({ color: 0xe7dfd3, roughness: 0.85, metalness: 0.02 }),
  );
  const plasterWhite = track(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.78, metalness: 0.04 }),
  );
  const industrialWall = track(
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.68, metalness: 0.35 }),
  );
  const coalPile = track(
    new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.95, metalness: 0.08 }),
  );
  const solarPanel = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x1e3a8a,
      roughness: 0.14,
      metalness: 0.75,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
    }),
  );
  const waterTankBlue = track(
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.28 }),
  );
  const parkGrass = track(
    new THREE.MeshStandardMaterial({ color: 0x4ca657, roughness: 0.9, metalness: 0.0 }),
  );
  const foliageBase = track(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.0 }),
  );
  const trunkBark = track(
    new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.95, metalness: 0.0 }),
  );
  const policeBlue = track(
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.35, metalness: 0.35 }),
  );
  const hospitalRed = track(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.25,
      roughness: 0.4,
    }),
  );
  const wasteOrange = track(
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.55, metalness: 0.25 }),
  );
  const transitTeal = track(
    new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.35, metalness: 0.32 }),
  );
  const hullRed = track(
    new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.55, metalness: 0.2 }),
  );
  const airlineBlue = track(
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3, metalness: 0.45 }),
  );
  const vehicleBody = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.45,
    }),
  );
  const protesterCoat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.05,
    }),
  );
  const placardRed = track(
    new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      emissive: 0x9f1239,
      emissiveIntensity: 0.22,
      roughness: 0.65,
    }),
  );
  const flareOrange = track(
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xf97316,
      emissiveIntensity: 1.8,
      roughness: 0.3,
    }),
  );
  const patrolBeacon = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const crimeBeacon = track(
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const criminalCoat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.12,
    }),
  );
  const citizenBody = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.68,
      metalness: 0.05,
    }),
  );
  const skinTone = track(
    new THREE.MeshStandardMaterial({
      color: 0xf1c27d,
      roughness: 0.75,
      metalness: 0.02,
    }),
  );
  const beaconRed = track(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.9,
      roughness: 0.25,
    }),
  );
  const beaconGreen = track(
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 1.5,
      roughness: 0.25,
    }),
  );
  const smoke = track(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0.52,
      roughness: 1.0,
      depthWrite: false,
    }),
  );
  const railSteel = track(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.85 }),
  );
  const railBallast = track(
    new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.94, metalness: 0.02 }),
  );
  const railSleeper = track(
    new THREE.MeshStandardMaterial({ color: 0x5c3d2e, roughness: 0.9, metalness: 0.04 }),
  );
  const borderPost = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0x78350f,
      emissiveIntensity: 0.28,
      roughness: 0.45,
      metalness: 0.3,
    }),
  );
  const armorGreen = track(
    new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.62, metalness: 0.36 }),
  );
  const muzzleFlash = track(
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xfef08a,
      emissiveIntensity: 2.3,
      roughness: 0.2,
    }),
  );
  const trainLocoRed = track(
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.34, metalness: 0.42 }),
  );
  const trainCoachBlue = track(
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.35, metalness: 0.35 }),
  );
  const freightWagonAmber = track(
    new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.55, metalness: 0.32 }),
  );
  const snowSlope = track(
    new THREE.MeshStandardMaterial({ color: 0xf4f8fc, roughness: 0.58, metalness: 0.04 }),
  );
  const poolWater = track(
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x0891b2,
      emissiveIntensity: 0.14,
      roughness: 0.16,
      metalness: 0.25,
    }),
  );
  const coasterRed = track(
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.45 }),
  );
  const slideBlue = track(
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.28, metalness: 0.18 }),
  );
  const slideYellow = track(
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.32, metalness: 0.15 }),
  );
  const chaletWood = track(
    new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.86, metalness: 0.04 }),
  );
  const skiCoat = track(
    new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.65, metalness: 0.08 }),
  );
  const cableSteel = track(
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.8 }),
  );
  const damConcrete = track(
    new THREE.MeshStandardMaterial({ color: 0x7c8591, roughness: 0.86, metalness: 0.06 }),
  );

  const alertMaterials: Record<AlertType, THREE.SpriteMaterial> = {
    road: createAlertSpriteMaterial('🛣️', '#dc2626', '#fecaca'),
    power: createAlertSpriteMaterial('⚡', '#d97706', '#fef08a'),
    water: createAlertSpriteMaterial('💧', '#0284c7', '#bae6fd'),
    waste: createAlertSpriteMaterial('🗑️', '#65a30d', '#ecfccb'),
    goods: createAlertSpriteMaterial('📦', '#7c3aed', '#ddd6fe'),
    crime: createAlertSpriteMaterial('🔫', '#991b1b', '#fecaca'),
    protest: createAlertSpriteMaterial('✊', '#be123c', '#fda4af'),
    depleted: createAlertSpriteMaterial('⛏️', '#78350f', '#fde68a'),
    disabled: createAlertSpriteMaterial('⏸️', '#475569', '#cbd5e1'),
  };

  Object.values(alertMaterials).forEach((m) => {
    disposable.push(m);
    if (m.map) disposable.push(m.map);
  });

  return {
    terrainContinuous,
    asphalt,
    sidewalk,
    highwayDeck,
    markingWhite,
    markingYellow,
    windowWarm,
    windowCool,
    streetLampGlow,
    headlightGlow,
    taillightGlow,
    glassFacade,
    concrete,
    darkSteel,
    brushedMetal,
    copperAccent,
    goldAccent,
    metalOre,
    brick,
    terracottaRoof,
    slateRoof,
    plasterCream,
    plasterWhite,
    industrialWall,
    coalPile,
    solarPanel,
    waterTankBlue,
    parkGrass,
    foliageBase,
    trunkBark,
    policeBlue,
    hospitalRed,
    wasteOrange,
    transitTeal,
    hullRed,
    airlineBlue,
    vehicleBody,
    protesterCoat,
    placardRed,
    flareOrange,
    patrolBeacon,
    crimeBeacon,
    criminalCoat,
    citizenBody,
    skinTone,
    beaconRed,
    beaconGreen,
    smoke,
    railSteel,
    railBallast,
    railSleeper,
    borderPost,
    armorGreen,
    muzzleFlash,
    trainLocoRed,
    trainCoachBlue,
    freightWagonAmber,
    snowSlope,
    poolWater,
    coasterRed,
    slideBlue,
    slideYellow,
    chaletWood,
    skiCoat,
    cableSteel,
    damConcrete,
    alertMaterials,
    dispose: () => {
      disposable.forEach((d) => d.dispose());
    },
  };
}
