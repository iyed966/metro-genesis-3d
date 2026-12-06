import {
  AIRPORT_BASE_FOOTPRINT,
  AIRPORT_EXPAND_COST,
  AIRPORT_EXPANDED_FOOTPRINT,
  AMUSEMENT_BASE_FOOTPRINT,
  AMUSEMENT_EXPAND_COST,
  AMUSEMENT_EXPANDED_FOOTPRINT,
  AlertType,
  BUILDING_DEFS,
  BUS_STOP_COST,
  BuildingType,
  CityMetrics,
  CrimeIncidentType,
  GANG_PACT_DAILY_INCOME,
  GRID_SIZE,
  MayorState,
  NeighborCityState,
  PoliciesState,
  RAIL_BRIDGE_COST,
  RAIL_COST,
  SEAPORT_BASE_FOOTPRINT,
  SEAPORT_EXPAND_COST,
  SEAPORT_EXPANDED_FOOTPRINT,
  SKI_BASE_FOOTPRINT,
  SKI_EXPAND_COST,
  SKI_EXPANDED_FOOTPRINT,
  TERRAFORM_COST,
  TICKS_PER_DAY,
  TileData,
  VehicleRoadNode,
  WATERPARK_BASE_FOOTPRINT,
  WATERPARK_EXPAND_COST,
  WATERPARK_EXPANDED_FOOTPRINT,
} from '../types/game';
import { formatMillions } from '../utils/format';
import { tickNeighborAi } from './neighborAi';

const DIRS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function inBounds(x: number, z: number): boolean {
  return x >= 0 && x < GRID_SIZE && z >= 0 && z < GRID_SIZE;
}

export function isDrivable(b: BuildingType): boolean {
  return b === 'road' || b === 'highway';
}

export function isRailTile(t: TileData): boolean {
  return (
    t.building === 'rail' ||
    t.building === 'train_station' ||
    t.building === 'freight_station' ||
    Boolean(t.hasRail)
  );
}

export function isBridgeTile(t: TileData): boolean {
  return t.building === 'road' && t.elevation < 0;
}

export function isRailBridgeTile(t: TileData): boolean {
  return t.building === 'rail' && t.elevation < 0;
}

export function getBuildingFootprint(
  building: BuildingType,
  expansionTier = 1,
): { w: number; d: number } {
  if (building === 'seaport') {
    return expansionTier >= 2 ? SEAPORT_EXPANDED_FOOTPRINT : SEAPORT_BASE_FOOTPRINT;
  }
  if (building === 'airport') {
    return expansionTier >= 2 ? AIRPORT_EXPANDED_FOOTPRINT : AIRPORT_BASE_FOOTPRINT;
  }
  if (building === 'amusement_park') {
    return expansionTier >= 2 ? AMUSEMENT_EXPANDED_FOOTPRINT : AMUSEMENT_BASE_FOOTPRINT;
  }
  if (building === 'water_park') {
    return expansionTier >= 2 ? WATERPARK_EXPANDED_FOOTPRINT : WATERPARK_BASE_FOOTPRINT;
  }
  if (building === 'ski_resort') {
    return expansionTier >= 2 ? SKI_EXPANDED_FOOTPRINT : SKI_BASE_FOOTPRINT;
  }
  return { w: 1, d: 1 };
}

export function getAnchorTile(grid: TileData[][], tile: TileData): TileData {
  if (tile.anchorX !== undefined && tile.anchorZ !== undefined) {
    return grid[tile.anchorX]?.[tile.anchorZ] ?? tile;
  }
  return tile;
}

export function getFacilityExpandCost(building: BuildingType): number {
  if (building === 'seaport') return SEAPORT_EXPAND_COST;
  if (building === 'airport') return AIRPORT_EXPAND_COST;
  if (building === 'amusement_park') return AMUSEMENT_EXPAND_COST;
  if (building === 'water_park') return WATERPARK_EXPAND_COST;
  if (building === 'ski_resort') return SKI_EXPAND_COST;
  return 0;
}

export function getRenovationCost(building: BuildingType, currentLevel: number): number {
  if (building === 'seaport') return currentLevel === 1 ? 24.0 : 38.0;
  if (building === 'airport') return currentLevel === 1 ? 34.0 : 52.0;
  if (building === 'amusement_park') return currentLevel === 1 ? 22.0 : 34.0;
  if (building === 'water_park') return currentLevel === 1 ? 18.0 : 28.0;
  if (building === 'ski_resort') return currentLevel === 1 ? 24.0 : 38.0;
  return 0;
}

export function isCoastalTile(grid: TileData[][], x: number, z: number): boolean {
  const t = grid[x]?.[z];
  if (!t || t.elevation < 0) return false;
  for (let ox = -2; ox <= 2; ox++) {
    for (let oz = -2; oz <= 2; oz++) {
      const nx = x + ox;
      const nz = z + oz;
      if (inBounds(nx, nz) && (grid[nx][nz].elevation < 0 || grid[nx][nz].terrain === 'water')) {
        if (Math.hypot(ox, oz) <= 2.1) return true;
      }
    }
  }
  return false;
}

export function getPlacementCost(building: BuildingType, tile?: TileData | null): number {
  if (building === 'road' && tile && (tile.elevation < 0 || tile.terrain === 'water')) {
    return 1.5; // Bridge span over sea/river costs 1.5 M€
  }
  if (building === 'rail' && tile && (tile.elevation < 0 || tile.terrain === 'water')) {
    return RAIL_BRIDGE_COST;
  }
  return BUILDING_DEFS[building]?.cost ?? 0;
}

export function getMaxOccupants(
  building: BuildingType,
  level: number,
  expansionTier = 1,
): number {
  if (building === 'residential') {
    return Math.round(8 * Math.pow(1.96, level - 1));
  }
  if (building === 'commercial') {
    return Math.round(10 * Math.pow(1.74, level - 1));
  }
  if (building === 'industrial') {
    return Math.round(12 * Math.pow(1.65, level - 1));
  }
  if (building === 'metal_mine') return 26;
  if (building === 'hightech_factory') return 24;
  if (building === 'train_station') return 22;
  if (building === 'freight_station') return 28;
  if (building === 'seaport') {
    return Math.round(52 * (expansionTier >= 2 ? 1.55 : 1) * (1 + (level - 1) * 0.2));
  }
  if (building === 'airport') {
    return Math.round(92 * (expansionTier >= 2 ? 1.55 : 1) * (1 + (level - 1) * 0.22));
  }
  if (building === 'amusement_park') {
    return Math.round(48 * (expansionTier >= 2 ? 1.5 : 1) * (1 + (level - 1) * 0.2));
  }
  if (building === 'water_park') {
    return Math.round(42 * (expansionTier >= 2 ? 1.5 : 1) * (1 + (level - 1) * 0.2));
  }
  if (building === 'ski_resort') {
    return Math.round(46 * (expansionTier >= 2 ? 1.5 : 1) * (1 + (level - 1) * 0.2));
  }
  if (building === 'mountain_chalet') return 12;
  if (building === 'border_outpost') return 16;
  if (building === 'luxury_hotel') return 48;
  if (building === 'monument') return 18;
  return 0;
}

export function getUpgradeCost(building: BuildingType, currentLevel: number): number {
  const base = BUILDING_DEFS[building]?.cost ?? 1.5;
  return Number((base * (currentLevel * 1.45)).toFixed(2));
}

export function applyTerraform(
  tile: TileData,
  mode: 'dig' | 'raise' | 'level',
  treasury: number,
  targetElevation = 0.3,
): { ok: boolean; reason?: string; cost: number; flooded: boolean } {
  if (tile.owner === 'neighbor') {
    return { ok: false, reason: 'Territoire voisin protégé (annexion ou diplomatie requise)', cost: 0, flooded: false };
  }
  if (tile.building === 'highway') {
    return { ok: false, reason: 'Autoroute régionale protégée', cost: 0, flooded: false };
  }
  if (
    tile.building === 'seaport' ||
    tile.building === 'airport' ||
    tile.building === 'amusement_park' ||
    tile.building === 'water_park' ||
    tile.building === 'ski_resort'
  ) {
    return {
      ok: false,
      reason: 'Démolissez l’infrastructure multi-cases avant de remodeler ce terrain',
      cost: 0,
      flooded: false,
    };
  }
  if (treasury < TERRAFORM_COST) {
    return {
      ok: false,
      reason: `Fonds insuffisants (${formatMillions(TERRAFORM_COST)} requis)`,
      cost: 0,
      flooded: false,
    };
  }

  let nextElev = tile.elevation;
  if (mode === 'dig') {
    nextElev = Math.max(-2.2, Number((tile.elevation - 0.65).toFixed(2)));
  } else if (mode === 'raise') {
    nextElev = Math.min(4.4, Number((tile.elevation + 0.65).toFixed(2)));
  } else {
    nextElev = Number(targetElevation.toFixed(2));
  }

  if (Math.abs(nextElev - tile.elevation) < 0.04 && mode === 'level') {
    return { ok: false, reason: 'Terrain déjà à ce niveau', cost: 0, flooded: false };
  }

  tile.elevation = nextElev;
  let flooded = false;

  if (tile.elevation < 0) {
    flooded = true;
    tile.terrain = 'water';
    tile.hasTree = false;
    if (tile.building !== 'road' && tile.building !== 'rail') {
      tile.building = 'none';
      tile.hasRail = false;
      tile.hasBusStop = false;
      tile.busLineId = 0;
      tile.occupants = 0;
      tile.maxOccupants = 0;
    }
    tile.metalStock = 0;
    tile.maxMetalStock = 0;
    tile.forestStock = 0;
    tile.patrolAssigned = false;
    tile.hasProtest = false;
    tile.hasTrafficking = false;
    tile.crimeType = 'none';
    tile.crimeTimer = 0;
  } else {
    if (tile.terrain === 'water') {
      tile.terrain = tile.elevation < 0.22 ? 'sand' : tile.elevation >= 1.55 ? 'mountain' : 'grass';
    } else if (tile.elevation >= 1.55) {
      tile.terrain = 'mountain';
      if (tile.elevation >= 2.55) {
        tile.hasTree = false;
      }
    } else if (tile.elevation >= 0.85 && tile.terrain !== 'metal') {
      tile.terrain = 'hill';
    } else if (tile.elevation < 0.22 && tile.terrain !== 'metal') {
      tile.terrain = 'sand';
    } else if (tile.elevation < 0.72 && (tile.terrain === 'hill' || tile.terrain === 'mountain')) {
      tile.terrain = 'grass';
    }
    if (tile.building !== 'none' && mode !== 'level') {
      tile.hasTree = false;
    }
  }

  return { ok: true, cost: TERRAFORM_COST, flooded };
}

export function canPlaceBusStop(
  tile: TileData,
  treasury: number,
): { ok: boolean; reason?: string } {
  if (tile.owner === 'neighbor') {
    return { ok: false, reason: 'Territoire voisin étranger' };
  }
  if (tile.building !== 'road') {
    return { ok: false, reason: 'Placez les arrêts directement sur une route existante' };
  }
  if (tile.hasBusStop) {
    return { ok: false, reason: 'Un arrêt de bus est déjà présent sur ce tronçon' };
  }
  if (treasury < BUS_STOP_COST) {
    return { ok: false, reason: `Fonds insuffisants (${formatMillions(BUS_STOP_COST)} requis)` };
  }
  return { ok: true };
}

export function canPlaceBuilding(
  grid: TileData[][],
  tile: TileData,
  building: BuildingType,
  treasury: number,
): { ok: boolean; reason?: string } {
  if (tile.owner === 'neighbor') {
    return { ok: false, reason: 'Territoire souverain voisin (Valmont-sur-Mer)' };
  }
  if (tile.building === 'highway') {
    return { ok: false, reason: 'Autoroute régionale protégée' };
  }

  const { w, d } = getBuildingFootprint(building, 1);

  if (w === 1 && d === 1) {
    const isLevelCrossing =
      (building === 'rail' && tile.building === 'road' && !tile.hasRail) ||
      (building === 'road' && tile.building === 'rail');

    if (tile.building !== 'none' && !isLevelCrossing) {
      return { ok: false, reason: 'Case déjà occupée (démolir d’abord)' };
    }
    if ((tile.elevation < 0 || tile.terrain === 'water') && building !== 'road' && building !== 'rail') {
      return { ok: false, reason: 'Zone immergée (route/rail = pont auto, ou élever le sol)' };
    }
    if (building === 'metal_mine' && (tile.terrain !== 'metal' || tile.metalStock <= 0)) {
      return { ok: false, reason: 'Constructible uniquement sur un gisement de métaux actif' };
    }
  } else {
    // Multi-tile footprint validation (Airport, Seaport, Amusement Park, Water Park, Ski Resort)
    if (tile.x + w > GRID_SIZE || tile.z + d > GRID_SIZE) {
      return { ok: false, reason: `Emprise ${w}×${d} hors limites de la carte` };
    }
    let waterCount = 0;
    let landCount = 0;
    let mountainTiles = 0;
    let elevSum = 0;
    let minElev = 99;
    let maxElev = -99;

    for (let fx = tile.x; fx < tile.x + w; fx++) {
      for (let fz = tile.z; fz < tile.z + d; fz++) {
        const ft = grid[fx][fz];
        if (ft.owner === 'neighbor') {
          return { ok: false, reason: 'Empiète sur le territoire de la cité voisine' };
        }
        if (ft.building !== 'none') {
          return {
            ok: false,
            reason: `Emprise ${w}×${d} bloquée en [${fx}, ${fz}]`,
          };
        }
        if (ft.elevation < 0 || ft.terrain === 'water') waterCount++;
        else landCount++;
        if (ft.terrain === 'mountain' || ft.elevation >= 1.45) mountainTiles++;
        elevSum += ft.elevation;
        if (ft.elevation < minElev) minElev = ft.elevation;
        if (ft.elevation > maxElev) maxElev = ft.elevation;
      }
    }

    const avgElev = elevSum / (w * d);

    if (building === 'airport') {
      if (waterCount > 0) {
        return {
          ok: false,
          reason: `L’aéroport (${w}×${d}) doit être entièrement sur terre ferme`,
        };
      }
      if (maxElev >= 1.65 || maxElev - minElev > 1.35) {
        return {
          ok: false,
          reason: `Terrain trop escarpé pour une piste ${w}×${d} (aérodrome plat requis)`,
        };
      }
    } else if (building === 'seaport') {
      if (waterCount < 2 || landCount < 2) {
        return {
          ok: false,
          reason: `Le Port (${w}×${d}) doit chevaucher le littoral et la mer (min. 2 cases mer & 2 terre)`,
        };
      }
    } else if (building === 'ski_resort') {
      if (waterCount > 0 || mountainTiles < w * d || avgElev < 1.55) {
        return {
          ok: false,
          reason: 'Constructible uniquement en montagne',
        };
      }
    } else if (building === 'amusement_park') {
      if (waterCount > 0) {
        return {
          ok: false,
          reason: `Le Parc d’attractions (${w}×${d}) doit être entièrement sur terre ferme`,
        };
      }
      if (maxElev >= 1.55 || maxElev - minElev > 1.35) {
        return {
          ok: false,
          reason: `Terrain trop escarpé pour un Parc d’attractions (${w}×${d} plat/colline requis)`,
        };
      }
    } else if (building === 'water_park') {
      if (minElev < -0.35 || landCount < 6) {
        return {
          ok: false,
          reason: `Le Parc aquatique (${w}×${d}) exige un sol plat ou littoral peu profond`,
        };
      }
      if (maxElev >= 0.95) {
        return {
          ok: false,
          reason: `Altitude trop élevée pour un Parc aquatique (plaine/littoral < 0.95 m requis)`,
        };
      }
    }
  }

  const cost = getPlacementCost(building, tile);
  if (treasury < cost) {
    return { ok: false, reason: `Fonds insuffisants (${formatMillions(cost)} requis)` };
  }
  return { ok: true };
}

export function placeBuilding(grid: TileData[][], anchorTile: TileData, building: BuildingType): void {
  const { w, d } = getBuildingFootprint(building, 1);

  if (w === 1 && d === 1) {
    if (building === 'rail' && anchorTile.building === 'road') {
      // Level crossing on existing road!
      anchorTile.hasRail = true;
      return;
    }
    if (building === 'road' && anchorTile.building === 'rail') {
      // Road crossing over existing rail!
      anchorTile.building = 'road';
      anchorTile.hasRail = true;
      anchorTile.active = true;
      return;
    }
    anchorTile.building = building;
    anchorTile.hasRail =
      building === 'rail' || building === 'train_station' || building === 'freight_station';
    anchorTile.isAnchor = true;
    anchorTile.anchorX = anchorTile.x;
    anchorTile.anchorZ = anchorTile.z;
    anchorTile.footprintW = 1;
    anchorTile.footprintD = 1;
    anchorTile.expansionTier = 1;
    anchorTile.hasBusStop = false;
    anchorTile.busLineId = 0;
    anchorTile.level = 1;
    anchorTile.upgradeProgress = 0;
    anchorTile.hasTree = false;
    anchorTile.rotation = 0;
    anchorTile.wasteLevel = 0;
    anchorTile.active = true;
    anchorTile.localBudget = 100;
    return;
  }

  // Smooth/level flat pads for airport, amusement_park, water_park (ski_resort keeps natural mountain slope)
  let flatElev = anchorTile.elevation;
  if (building === 'airport' || building === 'amusement_park' || building === 'water_park') {
    let sum = 0;
    for (let fx = anchorTile.x; fx < anchorTile.x + w; fx++) {
      for (let fz = anchorTile.z; fz < anchorTile.z + d; fz++) {
        sum += grid[fx][fz].elevation;
      }
    }
    const maxCap = building === 'water_park' ? 0.65 : 0.88;
    const minCap = building === 'water_park' ? 0.16 : 0.22;
    flatElev = Number(Math.max(minCap, Math.min(maxCap, sum / (w * d))).toFixed(2));
  }

  for (let fx = anchorTile.x; fx < anchorTile.x + w; fx++) {
    for (let fz = anchorTile.z; fz < anchorTile.z + d; fz++) {
      const ft = grid[fx][fz];
      const isAnc = fx === anchorTile.x && fz === anchorTile.z;
      ft.building = building;
      ft.hasRail = false;
      ft.isAnchor = isAnc;
      ft.anchorX = anchorTile.x;
      ft.anchorZ = anchorTile.z;
      ft.footprintW = w;
      ft.footprintD = d;
      ft.expansionTier = 1;
      ft.hasBusStop = false;
      ft.busLineId = 0;
      ft.level = 1;
      ft.upgradeProgress = 0;
      ft.hasTree = false;
      ft.rotation = 0;
      ft.wasteLevel = 0;
      ft.active = true;
      ft.localBudget = 100;
      ft.crimeType = 'none';
      ft.crimeTimer = 0;
      ft.hasTrafficking = false;
      ft.hasProtest = false;
      if (building === 'airport' || building === 'amusement_park' || building === 'water_park') {
        ft.elevation = flatElev;
        if (
          ft.terrain === 'hill' ||
          ft.terrain === 'mountain' ||
          ft.terrain === 'forest' ||
          ft.terrain === 'water'
        ) {
          ft.terrain = building === 'water_park' && flatElev < 0.22 ? 'sand' : 'grass';
        }
      }
    }
  }
}

export function demolishBuilding(
  grid: TileData[][],
  tile: TileData,
): { refund: number; anchorX: number; anchorZ: number } {
  const anchor = getAnchorTile(grid, tile);
  if (anchor.owner === 'neighbor' || anchor.building === 'none' || anchor.building === 'highway') {
    return { refund: 0, anchorX: anchor.x, anchorZ: anchor.z };
  }

  // If road has a level crossing, first remove the rail crossing cleanly
  if (anchor.building === 'road' && anchor.hasRail) {
    anchor.hasRail = false;
    return {
      refund: Number((RAIL_COST * 0.5).toFixed(2)),
      anchorX: anchor.x,
      anchorZ: anchor.z,
    };
  }

  const tier = anchor.expansionTier ?? 1;
  const { w, d } = getBuildingFootprint(anchor.building, tier);
  const baseCost = BUILDING_DEFS[anchor.building].cost;
  const expandBonus = tier >= 2 ? getFacilityExpandCost(anchor.building) * 0.45 : 0;
  const isMajorFacility =
    anchor.building === 'seaport' ||
    anchor.building === 'airport' ||
    anchor.building === 'amusement_park' ||
    anchor.building === 'water_park' ||
    anchor.building === 'ski_resort';
  const renoBonus = isMajorFacility && anchor.level > 1 ? (anchor.level - 1) * 12 : 0;
  const refund = Number((baseCost * 0.5 + expandBonus + renoBonus).toFixed(2));

  for (let fx = anchor.x; fx < Math.min(GRID_SIZE, anchor.x + w); fx++) {
    for (let fz = anchor.z; fz < Math.min(GRID_SIZE, anchor.z + d); fz++) {
      const ft = grid[fx][fz];
      if (fx === anchor.x && fz === anchor.z ? true : ft.anchorX === anchor.x && ft.anchorZ === anchor.z) {
        ft.building = 'none';
        ft.hasRail = false;
        ft.isAnchor = undefined;
        ft.anchorX = undefined;
        ft.anchorZ = undefined;
        ft.footprintW = undefined;
        ft.footprintD = undefined;
        ft.expansionTier = undefined;
        ft.hasBusStop = false;
        ft.busLineId = 0;
        ft.level = 1;
        ft.upgradeProgress = 0;
        ft.occupants = 0;
        ft.maxOccupants = 0;
        ft.wasteLevel = 0;
        ft.active = true;
        ft.localBudget = 100;
        ft.hasTrafficking = false;
        ft.crimeType = 'none';
        ft.crimeTimer = 0;
        ft.hasProtest = false;
        ft.alerts = [];
      }
    }
  }

  return { refund, anchorX: anchor.x, anchorZ: anchor.z };
}

function isExpandableBuilding(b: BuildingType): boolean {
  return (
    b === 'seaport' ||
    b === 'airport' ||
    b === 'amusement_park' ||
    b === 'water_park' ||
    b === 'ski_resort'
  );
}

function findExpansionOrigin(
  grid: TileData[][],
  anchor: TileData,
): { ox: number; oz: number; w: number; d: number } | null {
  const { w, d } = getBuildingFootprint(anchor.building, 2);
  const candidates: [number, number][] = [
    [anchor.x, anchor.z],
    [anchor.x - 1, anchor.z],
    [anchor.x, anchor.z - 1],
    [anchor.x - 1, anchor.z - 1],
    [anchor.x - 2, anchor.z],
    [anchor.x - 2, anchor.z - 1],
  ];

  for (const [ox, oz] of candidates) {
    if (ox < 0 || oz < 0 || ox + w > GRID_SIZE || oz + d > GRID_SIZE) continue;
    let valid = true;
    for (let fx = ox; fx < ox + w; fx++) {
      for (let fz = oz; fz < oz + d; fz++) {
        const ft = grid[fx][fz];
        const belongsToSelf = ft.anchorX === anchor.x && ft.anchorZ === anchor.z;
        if (!belongsToSelf && (ft.building !== 'none' || ft.owner === 'neighbor' || ft.isBorder)) {
          valid = false;
          break;
        }
        if ((anchor.building === 'airport' || anchor.building === 'amusement_park') && !belongsToSelf && (ft.elevation < 0 || ft.elevation >= 1.75)) {
          valid = false;
          break;
        }
        if (anchor.building === 'water_park' && !belongsToSelf && (ft.elevation < -0.35 || ft.elevation >= 1.05)) {
          valid = false;
          break;
        }
        if (anchor.building === 'ski_resort' && !belongsToSelf && (ft.elevation < 1.35 || (ft.terrain !== 'mountain' && ft.elevation < 1.45))) {
          valid = false;
          break;
        }
      }
      if (!valid) break;
    }
    if (valid) return { ox, oz, w, d };
  }
  return null;
}

export function canExpandFacility(
  grid: TileData[][],
  tile: TileData,
  treasury: number,
): { ok: boolean; reason?: string; cost: number } {
  const anchor = getAnchorTile(grid, tile);
  if (!isExpandableBuilding(anchor.building)) {
    return {
      ok: false,
      reason: 'Extension réservée au Port, à l’Aéroport et aux Grands Loisirs',
      cost: 0,
    };
  }
  if ((anchor.expansionTier ?? 1) >= 2) {
    return { ok: false, reason: 'Emprise maximale déjà atteinte', cost: 0 };
  }
  const cost = getFacilityExpandCost(anchor.building);
  const origin = findExpansionOrigin(grid, anchor);
  if (!origin) {
    const target = getBuildingFootprint(anchor.building, 2);
    return {
      ok: false,
      reason:
        anchor.building === 'ski_resort'
          ? `Dégagez des cases de montagne voisines pour passer en ${target.w}×${target.d}`
          : `Dégagez les cases voisines pour passer en ${target.w}×${target.d}`,
      cost,
    };
  }
  if (treasury < cost) {
    return { ok: false, reason: `Fonds insuffisants (${formatMillions(cost)} requis)`, cost };
  }
  return { ok: true, cost };
}

export function expandFacility(
  grid: TileData[][],
  tile: TileData,
): { ok: boolean; newAnchorX: number; newAnchorZ: number; w: number; d: number } {
  const anchor = getAnchorTile(grid, tile);
  const origin = findExpansionOrigin(grid, anchor);
  if (!origin) {
    return {
      ok: false,
      newAnchorX: anchor.x,
      newAnchorZ: anchor.z,
      w: anchor.footprintW ?? 1,
      d: anchor.footprintD ?? 1,
    };
  }

  const building = anchor.building;
  const savedLevel = anchor.level;
  const savedBudget = anchor.localBudget ?? 100;
  const savedActive = anchor.active !== false;
  const savedElev = anchor.elevation;
  const savedOcc = anchor.occupants;

  for (let fx = origin.ox; fx < origin.ox + origin.w; fx++) {
    for (let fz = origin.oz; fz < origin.oz + origin.d; fz++) {
      const ft = grid[fx][fz];
      const isAnc = fx === origin.ox && fz === origin.oz;
      ft.building = building;
      ft.isAnchor = isAnc;
      ft.anchorX = origin.ox;
      ft.anchorZ = origin.oz;
      ft.footprintW = origin.w;
      ft.footprintD = origin.d;
      ft.expansionTier = 2;
      ft.hasBusStop = false;
      ft.busLineId = 0;
      ft.level = savedLevel;
      ft.upgradeProgress = 0;
      ft.hasTree = false;
      ft.rotation = 0;
      ft.active = savedActive;
      ft.localBudget = savedBudget;
      ft.crimeType = 'none';
      ft.crimeTimer = 0;
      ft.hasTrafficking = false;
      ft.hasProtest = false;
      if (building === 'airport' || building === 'amusement_park' || building === 'water_park') {
        ft.elevation = savedElev;
        if (
          ft.terrain === 'hill' ||
          ft.terrain === 'mountain' ||
          ft.terrain === 'forest' ||
          ft.terrain === 'water'
        ) {
          ft.terrain = building === 'water_park' && savedElev < 0.22 ? 'sand' : 'grass';
        }
      }
      if (isAnc) {
        ft.maxOccupants = getMaxOccupants(building, savedLevel, 2);
        ft.occupants = Math.max(savedOcc, Math.round(ft.maxOccupants * 0.65));
      } else {
        ft.maxOccupants = 0;
        ft.occupants = 0;
      }
    }
  }

  return {
    ok: true,
    newAnchorX: origin.ox,
    newAnchorZ: origin.oz,
    w: origin.w,
    d: origin.d,
  };
}

export function renovateFacility(grid: TileData[][], tile: TileData): boolean {
  const anchor = getAnchorTile(grid, tile);
  if (!isExpandableBuilding(anchor.building)) return false;
  if (anchor.level >= 3) return false;
  const nextLevel = anchor.level + 1;
  const tier = anchor.expansionTier ?? 1;
  const { w, d } = getBuildingFootprint(anchor.building, tier);

  for (let fx = anchor.x; fx < Math.min(GRID_SIZE, anchor.x + w); fx++) {
    for (let fz = anchor.z; fz < Math.min(GRID_SIZE, anchor.z + d); fz++) {
      const ft = grid[fx][fz];
      if (ft.anchorX === anchor.x && ft.anchorZ === anchor.z) {
        ft.level = nextLevel;
      }
    }
  }
  anchor.level = nextLevel;
  anchor.maxOccupants = getMaxOccupants(anchor.building, nextLevel, tier);
  anchor.occupants = Math.min(anchor.maxOccupants, anchor.occupants + 14);
  return true;
}

export function runSimulationTick(
  grid: TileData[][],
  metrics: CityMetrics,
  policies: PoliciesState,
  mayor: MayorState | null,
  advanceClock = true,
  neighbor?: NeighborCityState | null,
): { dayChanged: boolean; battleEnded: 'none' | 'victory' | 'defeat'; harassmentEvent: string | null } {
  let dayChanged = false;

  if (advanceClock) {
    metrics.tickCount += 1;
    metrics.hour += 0.5;
    if (metrics.hour >= 24) {
      metrics.hour -= 24;
      metrics.day += 1;
      dayChanged = true;
    }
    if (mayor && mayor.gangRetaliationTicks > 0) {
      mayor.gangRetaliationTicks = Math.max(0, mayor.gangRetaliationTicks - 1);
    }
  }

  // 1. Reset computed per-tick fields
  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const t = grid[x][z];
      t.roadConnected = false;
      t.hasPower = false;
      t.hasWater = false;
      t.wasteCovered = false;
      t.pollution = 0;
      t.serviceCoverage = 0;
      t.trafficDensity = 0;
      t.busCoverage = 0;
      t.railCoverage = 0;
      t.busLineId = 0;
      t.policeCoverage = 0;
      t.alerts = [];
    }
  }

  // 2. BFS Road Connectivity from Highway tiles
  const roadQueue: [number, number][] = [];
  const visitedRoad = new Uint8Array(GRID_SIZE * GRID_SIZE);

  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      if (grid[x][z].building === 'highway') {
        grid[x][z].roadConnected = true;
        visitedRoad[x * GRID_SIZE + z] = 1;
        roadQueue.push([x, z]);
      }
    }
  }

  let head = 0;
  while (head < roadQueue.length) {
    const [cx, cz] = roadQueue[head++];
    for (const [dx, dz] of DIRS) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (!inBounds(nx, nz)) continue;
      const idx = nx * GRID_SIZE + nz;
      if (visitedRoad[idx]) continue;
      const nt = grid[nx][nz];
      if (isDrivable(nt.building) && nt.active !== false) {
        visitedRoad[idx] = 1;
        nt.roadConnected = true;
        roadQueue.push([nx, nz]);
      }
    }
  }

  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const t = grid[x][z];
      if (t.building === 'none' || isDrivable(t.building)) continue;
      for (const [dx, dz] of DIRS) {
        const nx = x + dx;
        const nz = z + dz;
        if (inBounds(nx, nz) && isDrivable(grid[nx][nz].building) && grid[nx][nz].roadConnected) {
          t.roadConnected = true;
          if (t.anchorX !== undefined && t.anchorZ !== undefined) {
            const anc = grid[t.anchorX]?.[t.anchorZ];
            if (anc) anc.roadConnected = true;
          }
          break;
        }
      }
    }
  }

  // Propagate anchor roadConnected back to satellites
  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const t = grid[x][z];
      if (t.isAnchor === false && t.anchorX !== undefined && t.anchorZ !== undefined) {
        const anc = grid[t.anchorX]?.[t.anchorZ];
        if (anc && anc.roadConnected) t.roadConnected = true;
      }
    }
  }

  // 2b. Bus Network Connectivity & Line Clustering
  const busStops: TileData[] = [];
  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const t = grid[x][z];
      if (t.building === 'road' && t.hasBusStop && t.active !== false) {
        busStops.push(t);
      } else if (t.building !== 'road') {
        t.hasBusStop = false;
      }
    }
  }

  let busLineCount = 0;
  const stopVisited = new Uint8Array(GRID_SIZE * GRID_SIZE);
  for (const stop of busStops) {
    const sIdx = stop.x * GRID_SIZE + stop.z;
    if (stopVisited[sIdx]) continue;
    const roadVis = new Uint8Array(GRID_SIZE * GRID_SIZE);
    const q: number[] = [sIdx];
    roadVis[sIdx] = 1;
    let qh = 0;
    const clusterStops: TileData[] = [];
    while (qh < q.length) {
      const curr = q[qh++];
      const cx = Math.floor(curr / GRID_SIZE);
      const cz = curr % GRID_SIZE;
      const ct = grid[cx][cz];
      if (ct.hasBusStop) clusterStops.push(ct);
      for (const [dx, dz] of DIRS) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (!inBounds(nx, nz)) continue;
        const nIdx = nx * GRID_SIZE + nz;
        if (roadVis[nIdx]) continue;
        if (isDrivable(grid[nx][nz].building) && grid[nx][nz].active !== false) {
          roadVis[nIdx] = 1;
          q.push(nIdx);
        }
      }
    }
    if (clusterStops.length >= 2) {
      busLineCount++;
      for (const cs of clusterStops) {
        cs.busLineId = busLineCount;
        stopVisited[cs.x * GRID_SIZE + cs.z] = 1;
      }
    } else {
      stop.busLineId = 0;
      stopVisited[sIdx] = 1;
    }
  }

  for (const stop of busStops) {
    const linked = stop.busLineId > 0;
    const rad = linked ? 6 : 3;
    const strength = linked ? (policies.freeTransit ? 92 : 76) : 34;
    for (let ox = -rad; ox <= rad; ox++) {
      for (let oz = -rad; oz <= rad; oz++) {
        const tx = stop.x + ox;
        const tz = stop.z + oz;
        if (!inBounds(tx, tz)) continue;
        const d = Math.hypot(ox, oz);
        if (d <= rad) {
          const cov = strength * (1 - d / (rad + 0.6));
          grid[tx][tz].busCoverage = Math.min(100, Math.max(grid[tx][tz].busCoverage, Math.round(cov)));
        }
      }
    }
  }

  // 2c. Railway Network Connectivity, Stations & Coverage
  let railCount = 0;
  const passengerStations: TileData[] = [];
  const freightStations: TileData[] = [];
  const stationConnectedMap = new Map<number, { hasRail: boolean; linkedStations: number; reachesBorder: boolean }>();

  const isRailNode = (t: TileData): boolean =>
    isRailTile(t) || t.building === 'train_station' || t.building === 'freight_station';

  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const t = grid[x][z];
      if (t.owner === 'neighbor') continue;
      if (isRailTile(t)) railCount++;
      if (t.active !== false && t.isAnchor !== false) {
        if (t.building === 'train_station') passengerStations.push(t);
        else if (t.building === 'freight_station') freightStations.push(t);
      }
    }
  }

  const allStations = [...passengerStations, ...freightStations];
  const railVisitedGlobal = new Uint8Array(GRID_SIZE * GRID_SIZE);
  for (const st of allStations) {
    const startIdx = st.x * GRID_SIZE + st.z;
    if (railVisitedGlobal[startIdx]) continue;

    const q: number[] = [];
    const compVisited = new Uint8Array(GRID_SIZE * GRID_SIZE);
    const compStations: TileData[] = [];
    let compRailTiles = 0;
    let reachesBorder = false;

    const sw = st.footprintW ?? 1;
    const sd = st.footprintD ?? 1;
    for (let fx = st.x; fx < Math.min(GRID_SIZE, st.x + sw); fx++) {
      for (let fz = st.z; fz < Math.min(GRID_SIZE, st.z + sd); fz++) {
        const idx = fx * GRID_SIZE + fz;
        compVisited[idx] = 1;
        railVisitedGlobal[idx] = 1;
        q.push(idx);
      }
    }

    let qh = 0;
    while (qh < q.length) {
      const curr = q[qh++];
      const cx = Math.floor(curr / GRID_SIZE);
      const cz = curr % GRID_SIZE;
      const ct = grid[cx][cz];
      if (ct.x === 36 && ct.z === 13 && isRailTile(ct)) {
        reachesBorder = true;
      }
      if (isRailTile(ct)) compRailTiles++;
      if (ct.isAnchor !== false && (ct.building === 'train_station' || ct.building === 'freight_station')) {
        compStations.push(ct);
      }
      for (const [dx, dz] of DIRS) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (!inBounds(nx, nz)) continue;
        const nIdx = nx * GRID_SIZE + nz;
        if (compVisited[nIdx]) continue;
        const nt = grid[nx][nz];
        if (isRailNode(nt) && nt.active !== false) {
          compVisited[nIdx] = 1;
          railVisitedGlobal[nIdx] = 1;
          q.push(nIdx);
        }
      }
    }

    for (const cst of compStations) {
      stationConnectedMap.set(cst.x * GRID_SIZE + cst.z, {
        hasRail: compRailTiles >= 2,
        linkedStations: compStations.length,
        reachesBorder,
      });
    }
  }

  let linkedPassengerStations = 0;
  for (const st of passengerStations) {
    const info = stationConnectedMap.get(st.x * GRID_SIZE + st.z);
    const linked = Boolean(info && (info.linkedStations >= 2 || (info.hasRail && info.reachesBorder)));
    if (linked) linkedPassengerStations++;
    const rad = linked ? 8 : info?.hasRail ? 5 : 2;
    const strength = linked ? (policies.freeTransit ? 94 : 82) : info?.hasRail ? 52 : 20;
    const cx = st.x + ((st.footprintW ?? 1) - 1) * 0.5;
    const cz = st.z + ((st.footprintD ?? 1) - 1) * 0.5;
    for (let ox = -rad; ox <= rad; ox++) {
      for (let oz = -rad; oz <= rad; oz++) {
        const tx = Math.round(cx) + ox;
        const tz = Math.round(cz) + oz;
        if (!inBounds(tx, tz)) continue;
        const d = Math.hypot(tx - cx, tz - cz);
        if (d <= rad) {
          const cov = strength * (1 - d / (rad + 0.6));
          grid[tx][tz].railCoverage = Math.min(100, Math.max(grid[tx][tz].railCoverage ?? 0, Math.round(cov)));
        }
      }
    }
  }

  // 3. Environmental Fields: Land Value, Pollution, Police/Hospital/Park/Waste/Port/Airport/Tourism
  const landValueGrid = new Float32Array(GRID_SIZE * GRID_SIZE);
  const securityGrid = new Float32Array(GRID_SIZE * GRID_SIZE);

  // Count active police stations first so missing police directly impacts street safety
  let policeCount = 0;
  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const t = grid[x][z];
      if (t.owner === 'neighbor') continue;
      if ((t.building === 'police' || t.building === 'police_hq') && t.active !== false && t.roadConnected) {
        policeCount++;
      }
    }
  }
  securityGrid.fill(policies.gangPact ? 4 : policeCount === 0 ? 8 : 22);

  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const t = grid[x][z];
      let baseLV = 42;
      if (t.terrain === 'sand') baseLV += 22;
      if (t.terrain === 'hill') baseLV += 10;
      if (t.terrain === 'mountain') baseLV += 16;
      if (t.terrain === 'fertile') baseLV += 5;
      if (t.hasTree) baseLV += 6;
      for (let ox = -3; ox <= 3; ox++) {
        for (let oz = -3; oz <= 3; oz++) {
          const wx = x + ox;
          const wz = z + oz;
          if (inBounds(wx, wz) && grid[wx][wz].terrain === 'water') {
            const d = Math.hypot(ox, oz);
            if (d <= 3.5) baseLV += Math.max(0, 15 - d * 3.2);
          }
        }
      }
      landValueGrid[x * GRID_SIZE + z] = baseLV;
    }
  }

  let totalPowerProd = 0;
  let totalWaterProd = 0;
  let totalWasteCap = 0;
  let totalPowerDemand = 0;
  let totalWaterDemand = 0;
  let totalWasteGen = 0;

  const powerSources: { x: number; z: number; radius: number }[] = [];
  const waterSources: { x: number; z: number; radius: number }[] = [];
  const secMult = policies.securityBudget / 100;
  const approachSecMult = policies.policeApproach === 'firm' ? 1.28 : 0.96;
  const corruptionPenalty = policies.gangPact ? 0.52 : 1.0;

  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const t = grid[x][z];

      if (t.patrolAssigned && (t.elevation >= 0 || isBridgeTile(t))) {
        for (let ox = -2; ox <= 2; ox++) {
          for (let oz = -2; oz <= 2; oz++) {
            const tx = x + ox;
            const tz = z + oz;
            if (!inBounds(tx, tz)) continue;
            const d = Math.hypot(ox, oz);
            if (d <= 2.3) {
              const falloff = 1 - d / 2.6;
              securityGrid[tx * GRID_SIZE + tz] += 54 * falloff * secMult * corruptionPenalty;
            }
          }
        }
      }

      if (t.owner === 'neighbor') continue;
      if (t.building === 'none' || t.isAnchor === false) continue;
      if (t.active === false) continue;

      const def = BUILDING_DEFS[t.building];
      const localMult = (t.localBudget ?? 100) / 100;
      const tier = t.expansionTier ?? 1;

      if (t.building === 'power_coal' || t.building === 'power_solar' || t.building === 'hydro_dam') {
        const mult = (policies.powerBudget / 100) * localMult;
        const activeFactor = t.roadConnected ? 1 : 0.65;
        totalPowerProd += def.powerProd * mult * activeFactor;
        powerSources.push({ x, z, radius: def.radius });
      }

      if (t.building === 'water_tower' || t.building === 'hydro_dam') {
        const mult = (policies.waterBudget / 100) * localMult;
        let riverBonus = 1;
        for (const [dx, dz] of DIRS) {
          const nx = x + dx;
          const nz = z + dz;
          if (inBounds(nx, nz) && (grid[nx][nz].terrain === 'water' || grid[nx][nz].terrain === 'sand')) {
            riverBonus = 1.3;
            break;
          }
        }
        totalWaterProd += def.waterProd * mult * riverBonus;
        waterSources.push({ x, z, radius: def.radius });
      }

      if (t.building === 'waste' && t.roadConnected) {
        totalWasteCap += 380 * localMult;
      }

      let poll = def.pollution;
      if (t.building === 'industrial') {
        poll = def.pollution * (0.65 + t.level * 0.32) * localMult;
        if (policies.carbonTax) poll *= 0.72;
      } else if (t.building === 'metal_mine') {
        poll = t.metalStock > 0 ? def.pollution * localMult * (policies.carbonTax ? 0.78 : 1) : 4;
      } else if (t.building === 'hightech_factory' || t.building === 'seaport' || t.building === 'airport') {
        const cleanReno = t.building === 'seaport' || t.building === 'airport' ? (t.level >= 3 ? 0.72 : t.level === 2 ? 0.86 : 1) : 1;
        poll = def.pollution * localMult * cleanReno * (policies.carbonTax ? 0.75 : 1);
      } else if (t.building === 'power_coal') {
        poll = def.pollution * localMult * (policies.carbonTax ? 0.8 : 1);
      }

      // Anchor center for multi-tile emission/coverage
      const { w, d } = getBuildingFootprint(t.building, tier);
      const cx = x + (w - 1) * 0.5;
      const cz = z + (d - 1) * 0.5;

      if (poll > 0) {
        const rad =
          t.building === 'power_coal'
            ? 9
            : t.building === 'airport'
              ? 9
              : t.building === 'metal_mine'
                ? 7
                : 5;
        for (let ox = -rad; ox <= rad; ox++) {
          for (let oz = -rad; oz <= rad; oz++) {
            const tx = Math.round(cx) + ox;
            const tz = Math.round(cz) + oz;
            if (!inBounds(tx, tz)) continue;
            const dist = Math.hypot(tx - cx, tz - cz);
            if (dist <= rad) {
              const falloff = 1 - dist / (rad + 0.5);
              grid[tx][tz].pollution += poll * falloff;
            }
          }
        }
      } else if (t.building === 'park' || t.building === 'scenic_park') {
        const rad = def.radius;
        const cleanStrength = t.building === 'scenic_park' ? 18 : 14;
        const lvBoost = t.building === 'scenic_park' ? 32 : 26;
        for (let ox = -rad; ox <= rad; ox++) {
          for (let oz = -rad; oz <= rad; oz++) {
            const tx = x + ox;
            const tz = z + oz;
            if (!inBounds(tx, tz)) continue;
            const dist = Math.hypot(ox, oz);
            if (dist <= rad) {
              const falloff = 1 - dist / (rad + 0.5);
              grid[tx][tz].pollution -= cleanStrength * falloff * localMult;
              landValueGrid[tx * GRID_SIZE + tz] += lvBoost * falloff * localMult;
              grid[tx][tz].serviceCoverage += 22 * falloff * localMult;
            }
          }
        }
      }

      if (
        (t.building === 'monument' ||
          t.building === 'airport' ||
          t.building === 'seaport' ||
          t.building === 'train_station' ||
          t.building === 'amusement_park' ||
          t.building === 'water_park' ||
          t.building === 'ski_resort') &&
        t.roadConnected
      ) {
        const rad = def.radius + (tier >= 2 ? 3 : 0);
        const lvBoost =
          t.building === 'monument'
            ? 30
            : t.building === 'amusement_park' || t.building === 'ski_resort'
              ? 28
              : t.building === 'water_park'
                ? 25
                : t.building === 'airport'
                  ? 24
                  : t.building === 'train_station'
                    ? 18
                    : 18;
        for (let ox = -rad; ox <= rad; ox++) {
          for (let oz = -rad; oz <= rad; oz++) {
            const tx = Math.round(cx) + ox;
            const tz = Math.round(cz) + oz;
            if (!inBounds(tx, tz)) continue;
            const dist = Math.hypot(tx - cx, tz - cz);
            if (dist <= rad) {
              const falloff = 1 - dist / (rad + 0.5);
              landValueGrid[tx * GRID_SIZE + tz] += lvBoost * falloff * localMult;
              grid[tx][tz].serviceCoverage += (t.building === 'train_station' ? 16 : 26) * falloff * localMult;
            }
          }
        }
      }

      if ((t.building === 'police' || t.building === 'police_hq' || t.building === 'border_outpost') && t.roadConnected) {
        const baseStrength =
          (t.building === 'police_hq' ? 92 : t.building === 'border_outpost' ? 76 : 66) *
          localMult *
          corruptionPenalty;
        const rad = Math.round(def.radius * (0.75 + secMult * 0.25));
        for (let ox = -rad; ox <= rad; ox++) {
          for (let oz = -rad; oz <= rad; oz++) {
            const tx = x + ox;
            const tz = z + oz;
            if (!inBounds(tx, tz)) continue;
            const dist = Math.hypot(ox, oz);
            if (dist <= rad) {
              const falloff = 1 - dist / (rad + 0.5);
              grid[tx][tz].serviceCoverage +=
                (t.building === 'police_hq' ? 54 : 42) * falloff * secMult * localMult;
              landValueGrid[tx * GRID_SIZE + tz] +=
                (t.building === 'police_hq' ? 18 : 13) * falloff * localMult;
              securityGrid[tx * GRID_SIZE + tz] += baseStrength * falloff * secMult * approachSecMult;
            }
          }
        }
      }

      if (t.building === 'hospital' && t.roadConnected) {
        const rad = def.radius;
        for (let ox = -rad; ox <= rad; ox++) {
          for (let oz = -rad; oz <= rad; oz++) {
            const tx = x + ox;
            const tz = z + oz;
            if (!inBounds(tx, tz)) continue;
            const dist = Math.hypot(ox, oz);
            if (dist <= rad) {
              const falloff = 1 - dist / (rad + 0.5);
              grid[tx][tz].serviceCoverage += 48 * falloff * localMult;
              landValueGrid[tx * GRID_SIZE + tz] += 18 * falloff * localMult;
              grid[tx][tz].pollution -= 8 * falloff * localMult;
            }
          }
        }
      }

      if (t.building === 'waste' && t.roadConnected) {
        const rad = def.radius;
        for (let ox = -rad; ox <= rad; ox++) {
          for (let oz = -rad; oz <= rad; oz++) {
            const tx = x + ox;
            const tz = z + oz;
            if (!inBounds(tx, tz)) continue;
            const dist = Math.hypot(ox, oz);
            if (dist <= rad) {
              grid[tx][tz].wasteCovered = true;
            }
          }
        }
      }

      if (t.building === 'commercial') {
        for (let ox = -2; ox <= 2; ox++) {
          for (let oz = -2; oz <= 2; oz++) {
            const tx = x + ox;
            const tz = z + oz;
            if (inBounds(tx, tz)) {
              landValueGrid[tx * GRID_SIZE + tz] += policies.businessDistrict ? 7 : 4;
            }
          }
        }
      }
    }
  }

  // 4. Power & Water Grid Propagation
  const propagateUtility = (
    sources: { x: number; z: number; radius: number }[],
    setter: (tile: TileData, dist: number) => void,
  ) => {
    const visited = new Float32Array(GRID_SIZE * GRID_SIZE);
    visited.fill(-1);
    const queue: [number, number, number][] = [];

    for (const src of sources) {
      const r = Math.ceil(src.radius);
      for (let ox = -r; ox <= r; ox++) {
        for (let oz = -r; oz <= r; oz++) {
          const tx = src.x + ox;
          const tz = src.z + oz;
          if (!inBounds(tx, tz)) continue;
          const d = Math.hypot(ox, oz);
          if (d <= src.radius) {
            const idx = tx * GRID_SIZE + tz;
            if (visited[idx] < 0 || d < visited[idx]) {
              visited[idx] = d;
              setter(grid[tx][tz], d);
              if (grid[tx][tz].building !== 'none') {
                queue.push([tx, tz, d]);
              }
            }
          }
        }
      }
    }

    let qh = 0;
    while (qh < queue.length) {
      const [cx, cz, dist] = queue[qh++];
      for (const [dx, dz] of DIRS) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (!inBounds(nx, nz)) continue;
        const nt = grid[nx][nz];
        if (nt.building === 'none') continue;
        const idx = nx * GRID_SIZE + nz;
        const nextDist = dist + 0.7;
        if (visited[idx] < 0 || nextDist < visited[idx]) {
          visited[idx] = nextDist;
          setter(nt, nextDist);
          queue.push([nx, nz, nextDist]);
        }
      }
    }
  };

  const powerDist = new Float32Array(GRID_SIZE * GRID_SIZE).fill(999);
  propagateUtility(powerSources, (t, d) => {
    t.hasPower = true;
    powerDist[t.x * GRID_SIZE + t.z] = d;
  });

  const waterDist = new Float32Array(GRID_SIZE * GRID_SIZE).fill(999);
  propagateUtility(waterSources, (t, d) => {
    t.hasWater = true;
    waterDist[t.x * GRID_SIZE + t.z] = d;
  });

  // Synchronize multi-tile utility & waste coverage across footprint and anchor
  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const t = grid[x][z];
      if (t.isAnchor === false && t.anchorX !== undefined && t.anchorZ !== undefined) {
        const anc = grid[t.anchorX]?.[t.anchorZ];
        if (anc) {
          if (t.hasPower) anc.hasPower = true;
          if (t.hasWater) anc.hasWater = true;
          if (t.wasteCovered) anc.wasteCovered = true;
        }
      }
    }
  }
  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const t = grid[x][z];
      if (t.isAnchor === false && t.anchorX !== undefined && t.anchorZ !== undefined) {
        const anc = grid[t.anchorX]?.[t.anchorZ];
        if (anc) {
          t.hasPower = anc.hasPower;
          t.hasWater = anc.hasWater;
          t.wasteCovered = anc.wasteCovered;
          t.roadConnected = anc.roadConnected;
        }
      }
    }
  }

  // 5. Traffic Density & Bus Congestion Relief
  const trafficSources: { x: number; z: number; load: number }[] = [];
  let protestRoadsCount = 0;

  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const t = grid[x][z];
      if (t.owner === 'neighbor') continue;
      if (isDrivable(t.building) && t.hasProtest) {
        protestRoadsCount++;
      }
      if (!t.roadConnected || t.active === false || t.isAnchor === false) continue;
      if (
        t.building === 'residential' ||
        t.building === 'commercial' ||
        t.building === 'industrial' ||
        t.building === 'metal_mine' ||
        t.building === 'hightech_factory' ||
        t.building === 'seaport' ||
        t.building === 'airport' ||
        t.building === 'amusement_park' ||
        t.building === 'water_park' ||
        t.building === 'ski_resort' ||
        t.building === 'luxury_hotel' ||
        t.building === 'monument'
      ) {
        const transitRelief = Math.max(
          0.25,
          1 - (t.busCoverage / 100) * 0.42 - ((t.railCoverage ?? 0) / 100) * 0.34,
        );
        const load = (4 + t.level * 3.8) * (policies.freeTransit ? 0.65 : 1) * transitRelief;
        trafficSources.push({ x, z, load });
      }
    }
  }

  for (const src of trafficSources) {
    const rad = 4;
    for (let ox = -rad; ox <= rad; ox++) {
      for (let oz = -rad; oz <= rad; oz++) {
        const tx = src.x + ox;
        const tz = src.z + oz;
        if (!inBounds(tx, tz)) continue;
        const nt = grid[tx][tz];
        if (isDrivable(nt.building) && nt.owner !== 'neighbor') {
          const d = Math.hypot(ox, oz);
          if (d <= rad) {
            const localTransitRelief = Math.max(
              0.3,
              1 - (nt.busCoverage / 100) * 0.35 - ((nt.railCoverage ?? 0) / 100) * 0.28,
            );
            nt.trafficDensity += src.load * (1 - d / (rad + 1)) * localTransitRelief;
          }
        }
      }
    }
  }

  let roadTrafficSum = 0;
  let activeRoadCount = 0;
  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const t = grid[x][z];
      if (t.owner === 'neighbor') continue;
      if (isDrivable(t.building)) {
        if (t.hasProtest) {
          t.trafficDensity = Math.min(100, t.trafficDensity + 48);
        }
        t.trafficDensity = Math.min(100, t.trafficDensity);
        if (t.trafficDensity > 35) {
          activeRoadCount++;
          roadTrafficSum += t.trafficDensity;
        }
        if (t.trafficDensity > 58) {
          const roadPoll = (t.trafficDensity - 58) * 0.2 * (policies.freeTransit ? 0.5 : 1);
          for (const [dx, dz] of DIRS) {
            const nx = x + dx;
            const nz = z + dz;
            if (inBounds(nx, nz)) grid[nx][nz].pollution += roadPoll;
          }
        }
      }
    }
  }

  const baseFlow =
    activeRoadCount === 0
      ? 100
      : Math.max(25, Math.round(100 - Math.max(0, roadTrafficSum / activeRoadCount - 35) * 1.1));
  const busLineMobilityBonus = Math.min(12, busLineCount * 4);
  const railMobilityBonus = Math.min(10, linkedPassengerStations * 3);
  const trafficFlow = Math.min(
    100,
    Math.max(18, Math.round(baseFlow + busLineMobilityBonus + railMobilityBonus - protestRoadsCount * 5.5)),
  );

  // 6. Capacity & Brownouts
  const buildingPowerList: { tile: TileData; demand: number; dist: number }[] = [];
  const buildingWaterList: { tile: TileData; demand: number; dist: number }[] = [];

  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const t = grid[x][z];
      if (t.owner === 'neighbor') continue;
      if (t.building === 'none' || isDrivable(t.building) || t.building === 'rail' || t.active === false || t.isAnchor === false) continue;
      const def = BUILDING_DEFS[t.building];
      const tierMult = (t.expansionTier ?? 1) >= 2 ? 1.35 : 1;
      const levelScale =
        t.building === 'residential' || t.building === 'commercial' || t.building === 'industrial'
          ? 1 + (t.level - 1) * 0.52
          : ((t.localBudget ?? 100) / 100) * tierMult;

      const pUse = def.powerUse * levelScale;
      const wUse = def.waterUse * levelScale;

      if (pUse > 0 && t.hasPower) {
        totalPowerDemand += pUse;
        buildingPowerList.push({ tile: t, demand: pUse, dist: powerDist[x * GRID_SIZE + z] });
      } else if (pUse > 0) {
        totalPowerDemand += pUse;
      }

      if (wUse > 0 && t.hasWater) {
        totalWaterDemand += wUse;
        buildingWaterList.push({ tile: t, demand: wUse, dist: waterDist[x * GRID_SIZE + z] });
      } else if (wUse > 0) {
        totalWaterDemand += wUse;
      }
    }
  }

  if (totalPowerDemand > totalPowerProd && buildingPowerList.length > 0) {
    buildingPowerList.sort((a, b) => a.dist - b.dist);
    let used = 0;
    for (const item of buildingPowerList) {
      if (used + item.demand <= totalPowerProd) used += item.demand;
      else item.tile.hasPower = false;
    }
  }

  if (totalWaterDemand > totalWaterProd && buildingWaterList.length > 0) {
    buildingWaterList.sort((a, b) => a.dist - b.dist);
    let used = 0;
    for (const item of buildingWaterList) {
      if (used + item.demand <= totalWaterProd) used += item.demand;
      else item.tile.hasWater = false;
    }
  }

  // 7. Count active Seaports & Airports (accounting for Expansion & Renovation Levels!)
  let seaportCount = 0;
  let airportCount = 0;
  let seaportExportMult = 1.0;
  let airportTourismMult = 1.0;

  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const t = grid[x][z];
      if (t.owner === 'neighbor' || t.active === false || t.isAnchor === false) continue;
      const expMult = (t.expansionTier ?? 1) >= 2 ? 1.55 : 1.0;
      const renoMult = t.level === 3 ? 1.6 : t.level === 2 ? 1.28 : 1.0;

      if (t.building === 'seaport' && t.roadConnected && t.hasPower && t.hasWater) {
        seaportCount++;
        const localMult = (t.localBudget ?? 100) / 100;
        seaportExportMult += 0.35 * localMult * expMult * renoMult;
      }
      if (t.building === 'airport' && t.roadConnected && t.hasPower && t.hasWater) {
        airportCount++;
        const localMult = (t.localBudget ?? 100) / 100;
        airportTourismMult += 0.55 * localMult * expMult * renoMult;
      }
    }
  }
  seaportExportMult = Math.min(3.2, seaportExportMult);
  airportTourismMult = Math.min(3.4, airportTourismMult);

  // 8. Clamp fields, Metal Extraction, Exportations & Supply Chain
  let goodsProduced = 0;
  let goodsDemanded = 0;
  let metalSupplyAvailable = 0;
  let exportIncome = 0;
  let hasActiveIndustrial = false;

  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const t = grid[x][z];
      t.pollution = Math.max(0, Math.min(100, Math.round(t.pollution)));
      t.serviceCoverage = Math.max(0, Math.min(100, Math.round(t.serviceCoverage)));
      t.policeCoverage = Math.max(0, Math.min(100, Math.round(securityGrid[x * GRID_SIZE + z])));
      const rawLV =
        landValueGrid[x * GRID_SIZE + z] +
        t.busCoverage * 0.08 +
        (t.railCoverage ?? 0) * 0.1 -
        t.pollution * 0.72 +
        (policies.businessDistrict ? 6 : 0) -
        (t.hasTrafficking ? 24 : 0) -
        (t.hasProtest ? 14 : 0);
      t.landValue = Math.max(5, Math.min(100, Math.round(rawLV)));

      if (t.owner === 'neighbor' || t.active === false || t.isAnchor === false) continue;
      const localMult = (t.localBudget ?? 100) / 100;
      const expMult = (t.expansionTier ?? 1) >= 2 ? 1.55 : 1.0;
      const renoRevMult = t.level === 3 ? 1.6 : t.level === 2 ? 1.28 : 1.0;

      if (t.building === 'metal_mine' && t.roadConnected && t.hasPower && t.hasWater) {
        if (t.metalStock > 0) {
          const trafficFactor = 0.65 + (trafficFlow / 100) * 0.35;
          const extracted = Math.min(t.metalStock, Math.round(240 * trafficFactor * localMult));
          if (advanceClock) {
            t.metalStock = Math.max(0, t.metalStock - extracted);
            metrics.metalExtractedTotal += extracted;
          }
          metalSupplyAvailable += extracted;
          exportIncome += 1.48 * trafficFactor * localMult * seaportExportMult;
          goodsProduced += 18 * trafficFactor * localMult;
          hasActiveIndustrial = true;
        }
      }

      if (t.building === 'industrial' && t.roadConnected && t.hasPower && t.hasWater) {
        hasActiveIndustrial = true;
        const resourceBoost = t.terrain === 'fertile' ? 1.25 : 1.0;
        const trafficFactor = 0.6 + (trafficFlow / 100) * 0.4;
        const prod = 12 * t.level * resourceBoost * trafficFactor * localMult;
        goodsProduced += prod;
        exportIncome += (0.14 + t.level * 0.085) * resourceBoost * trafficFactor * localMult * seaportExportMult;
      }

      if (t.building === 'hightech_factory' && t.roadConnected && t.hasPower && t.hasWater) {
        hasActiveIndustrial = true;
        const metalBoost = metalSupplyAvailable > 0 ? 1.65 : 0.9;
        const trafficFactor = 0.65 + (trafficFlow / 100) * 0.35;
        goodsProduced += 26 * metalBoost * trafficFactor * localMult;
        exportIncome += 1.28 * metalBoost * trafficFactor * localMult * seaportExportMult;
      }

      if (t.building === 'seaport' && t.roadConnected && t.hasPower && t.hasWater) {
        exportIncome += 1.95 * localMult * expMult * renoRevMult;
      }

      if (t.building === 'airport' && t.roadConnected && t.hasPower && t.hasWater) {
        exportIncome += 1.45 * localMult * expMult * renoRevMult;
      }

      if (t.building === 'freight_station' && t.roadConnected && t.hasPower && t.hasWater) {
        const info = stationConnectedMap.get(t.x * GRID_SIZE + t.z);
        if (info?.hasRail) {
          const linkBonus = info.linkedStations >= 2 || info.reachesBorder ? 1.65 : 1.0;
          goodsProduced += 16 * linkBonus * localMult;
          exportIncome += 1.35 * linkBonus * localMult * seaportExportMult;
        }
      }

      if (t.building === 'commercial' && t.roadConnected && t.hasPower && t.hasWater) {
        goodsDemanded += 10 * t.level * localMult;
      }
    }
  }

  const goodsRatio = goodsDemanded <= 0 ? 1 : Math.min(1, goodsProduced / goodsDemanded);

  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const t = grid[x][z];
      if (t.owner === 'neighbor' || t.active === false || t.isAnchor === false) continue;
      if (
        t.building === 'residential' ||
        t.building === 'commercial' ||
        t.building === 'industrial' ||
        t.building === 'hightech_factory' ||
        t.building === 'luxury_hotel' ||
        t.building === 'seaport' ||
        t.building === 'airport' ||
        t.building === 'amusement_park' ||
        t.building === 'water_park' ||
        t.building === 'ski_resort'
      ) {
        totalWasteGen += (4 + t.level * 4) * (policies.recyclingProgram ? 0.7 : 1);
      }
    }
  }

  const wasteEfficiency = totalWasteGen <= 0 ? 1 : Math.min(1, totalWasteCap / totalWasteGen);

  const taxAvg = (policies.taxRes + policies.taxCom + policies.taxInd) / 3;
  const highTaxesGrievance = taxAvg > 15;
  const highUnempGrievance = metrics.unemploymentRate > 15 && metrics.population > 35;
  const gangRetaliating = Boolean(mayor && mayor.gangRetaliationTicks > 0);

  let population = 0;
  let jobsCommercial = 0;
  let jobsIndustrial = 0;
  let happinessSum = 0;
  let securitySum = 0;
  let crimeSum = 0;
  let crimeSamples = 0;
  let crimeIncidentsCount = 0;
  let activeProtests = 0;
  let traffickingFoci = 0;
  let zoneCount = 0;
  let landValueSum = 0;
  let pollutionSum = 0;
  let tourismIncome = 0;
  let tourismVisitors = 0;
  let tourismSamples = 0;
  let tourismQualitySum = 0;

  let taxResIncome = 0;
  let taxComIncome = 0;
  let taxIndIncome = 0;
  let carbonTaxIncome = 0;
  let utilitiesCost = 0;
  let servicesCost = 0;
  let roadsCost = 0;
  let patrolsCost = 0;

  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const t = grid[x][z];
      if (t.owner === 'neighbor') {
        t.roadConnected = true;
        t.hasPower = true;
        t.hasWater = true;
        t.wasteCovered = true;
        t.alerts = [];
        continue;
      }

      landValueSum += t.landValue;
      pollutionSum += t.pollution;

      if (t.patrolAssigned) {
        patrolsCost += 0.14 * secMult;
      }

      if (t.isAnchor === false) {
        t.crimeType = 'none';
        t.crimeTimer = 0;
        t.hasTrafficking = false;
        t.hasProtest = false;
        continue;
      }

      if (t.building === 'none') {
        t.hasProtest = false;
        t.hasTrafficking = false;
        t.crimeType = 'none';
        t.crimeTimer = 0;
        const baseGang = policies.gangPact ? 42 : gangRetaliating ? 26 : policeCount === 0 ? 12 : 0;
        t.crimeLevel = Math.max(2, Math.min(98, Math.round(20 + baseGang - t.policeCoverage * 0.24)));
        continue;
      }

      const def = BUILDING_DEFS[t.building];
      const localMult = (t.localBudget ?? 100) / 100;

      if (t.building === 'rail') {
        roadsCost += t.elevation < 0 ? def.upkeep * 2.0 : def.upkeep;
        t.hasProtest = false;
        t.crimeType = 'none';
        t.crimeTimer = 0;
        continue;
      }

      if (t.building === 'road') {
        roadsCost +=
          (t.elevation < 0 ? def.upkeep * 1.8 : def.upkeep) +
          (t.hasBusStop ? 0.02 : 0) +
          (t.hasRail ? 0.02 : 0);
        if (t.hasProtest) {
          activeProtests++;
          t.crimeType = 'riot';
          t.crimeTimer = Math.max(t.crimeTimer ?? 0, 8);
          t.alerts.push('protest');
          if (advanceClock) {
            const calmChance =
              (policies.policeApproach === 'prevention' ? 0.22 : 0.1) +
              (t.patrolAssigned ? 0.28 : 0) +
              (t.policeCoverage >= 55 ? 0.1 : 0) -
              (policies.gangPact ? 0.12 : 0);
            const grievanceStillActive = highTaxesGrievance || highUnempGrievance || policies.gangPact;
            if ((!grievanceStillActive && Math.random() < calmChance + 0.18) || Math.random() < calmChance * 0.45) {
              t.hasProtest = false;
              t.crimeType = 'none';
              t.crimeTimer = 0;
            }
          }
        } else if (t.crimeType === 'riot') {
          t.crimeType = 'none';
          t.crimeTimer = 0;
        }
        if (t.crimeType && t.crimeType !== 'none') crimeIncidentsCount++;
        continue;
      }

      if (t.building === 'highway') {
        t.hasProtest = false;
        t.crimeType = 'none';
        t.crimeTimer = 0;
        continue;
      }

      if (t.active === false) {
        t.efficiency = 0;
        t.alerts = ['disabled'];
        t.hasProtest = false;
        t.crimeType = 'none';
        t.crimeTimer = 0;
        if (t.building === 'residential' || t.building === 'commercial' || t.building === 'industrial') {
          t.occupants = Math.max(0, Math.round(t.occupants * 0.7));
        }
        continue;
      }

      if (t.building === 'power_coal' || t.building === 'power_solar' || t.building === 'hydro_dam') {
        utilitiesCost += def.upkeep * (policies.powerBudget / 100) * localMult;
      } else if (t.building === 'water_tower') {
        utilitiesCost += def.upkeep * (policies.waterBudget / 100) * localMult;
      } else if (t.building === 'police' || t.building === 'police_hq' || t.building === 'border_outpost') {
        const firmCostMult = policies.policeApproach === 'firm' ? 1.25 : 1.0;
        servicesCost += def.upkeep * secMult * firmCostMult * localMult;
      } else if (
        t.building === 'park' ||
        t.building === 'hospital' ||
        t.building === 'waste' ||
        t.building === 'monument' ||
        t.building === 'luxury_hotel' ||
        t.building === 'scenic_park' ||
        t.building === 'metal_mine' ||
        t.building === 'hightech_factory' ||
        t.building === 'seaport' ||
        t.building === 'airport' ||
        t.building === 'amusement_park' ||
        t.building === 'water_park' ||
        t.building === 'ski_resort' ||
        t.building === 'train_station' ||
        t.building === 'freight_station'
      ) {
        const isBigHub = isExpandableBuilding(t.building);
        const expUpkeepMult = isBigHub && (t.expansionTier ?? 1) >= 2 ? 1.38 : 1.0;
        const renoUpkeepMult = isBigHub
          ? t.level === 3
            ? 0.68
            : t.level === 2
              ? 0.82
              : 1.0
          : 1.0;
        servicesCost += def.upkeep * localMult * expUpkeepMult * renoUpkeepMult;
      }

      const alerts: AlertType[] = [];
      if (!t.roadConnected) alerts.push('road');
      if (def.powerUse > 0 && !t.hasPower) alerts.push('power');
      if (def.waterUse > 0 && !t.hasWater) alerts.push('water');
      if (t.building === 'metal_mine' && t.metalStock <= 0) alerts.push('depleted');

      const isRCI =
        t.building === 'residential' || t.building === 'commercial' || t.building === 'industrial';
      const isTourism =
        t.building === 'monument' ||
        t.building === 'luxury_hotel' ||
        t.building === 'scenic_park' ||
        t.building === 'seaport' ||
        t.building === 'airport' ||
        t.building === 'amusement_park' ||
        t.building === 'water_park' ||
        t.building === 'ski_resort';
      const isWorkplace =
        isRCI ||
        t.building === 'metal_mine' ||
        t.building === 'hightech_factory' ||
        isTourism;

      if (
        isRCI ||
        t.building === 'hightech_factory' ||
        t.building === 'luxury_hotel' ||
        t.building === 'seaport' ||
        t.building === 'airport' ||
        t.building === 'amusement_park' ||
        t.building === 'water_park' ||
        t.building === 'ski_resort'
      ) {
        if (!t.wasteCovered || wasteEfficiency < 0.7) {
          t.wasteLevel = Math.min(100, t.wasteLevel + (t.wasteCovered ? 8 : 16));
        } else {
          t.wasteLevel = Math.max(0, t.wasteLevel - 18);
        }
        if (t.wasteLevel >= 65) alerts.push('waste');
      }

      if (t.building === 'commercial') {
        t.hasGoods = hasActiveIndustrial && goodsRatio >= 0.4 && t.roadConnected;
        if (!t.hasGoods && t.roadConnected && t.hasPower && t.hasWater) {
          alerts.push('goods');
        }
      }

      if (isWorkplace) {
        const povertyFactor = Math.max(0, 52 - t.landValue) * 0.6;
        const pollFactor = t.pollution * 0.25;
        const unempFactor = metrics.unemploymentRate * 0.62;
        const noPolicePenalty = policeCount === 0 && metrics.population > 18 ? 16 : 0;
        const gangBoost = policies.gangPact ? 40 : gangRetaliating ? 24 : 0;
        const rawCrime =
          10 +
          noPolicePenalty +
          gangBoost +
          povertyFactor +
          pollFactor +
          unempFactor -
          t.policeCoverage * 0.68 -
          (t.patrolAssigned ? 24 : 0);
        t.crimeLevel = Math.max(2, Math.min(98, Math.round(rawCrime)));
        crimeSum += t.crimeLevel;
        crimeSamples++;

        if (advanceClock) {
          const traffickThreshold = policies.gangPact ? 35 : 58;
          const traffickChance = policies.gangPact ? 0.16 : gangRetaliating ? 0.12 : 0.08;
          if (
            !t.hasTrafficking &&
            t.crimeLevel >= traffickThreshold &&
            (policies.gangPact || t.policeCoverage < 44) &&
            metrics.population > 30
          ) {
            if (Math.random() < traffickChance) {
              t.hasTrafficking = true;
            }
          } else if (t.hasTrafficking && !policies.gangPact) {
            const bustChance =
              policies.policeApproach === 'firm'
                ? t.patrolAssigned
                  ? 0.55
                  : t.policeCoverage >= 50
                    ? 0.35
                    : 0.08
                : t.patrolAssigned
                  ? 0.28
                  : t.policeCoverage >= 65
                    ? 0.14
                    : 0.02;
            if (Math.random() < bustChance) {
              t.hasTrafficking = false;
            }
          }

          // Visible 3D Street Crime Incidents (burglary / trafficking / racket / gang_ops / riot)
          const currentCrime = t.crimeType ?? 'none';
          if (t.hasProtest) {
            t.crimeType = 'riot';
            t.crimeTimer = Math.max(t.crimeTimer ?? 0, 8);
          } else if (t.hasTrafficking) {
            t.crimeType = policies.gangPact ? 'gang_ops' : 'trafficking';
            t.crimeTimer = Math.max(t.crimeTimer ?? 0, 12);
          } else if (currentCrime !== 'none') {
            // Active incident decay or police suppression
            const suppressStep =
              t.patrolAssigned
                ? 4
                : t.policeCoverage >= 60
                  ? 3
                  : policeCount > 0
                    ? 1
                    : Math.random() < 0.35
                      ? 1
                      : 0;
            t.crimeTimer = Math.max(0, (t.crimeTimer ?? 0) - suppressStep);
            if (t.crimeTimer <= 0) {
              t.crimeType = 'none';
            }
          } else if (metrics.population > 16) {
            const crimeChance =
              (policeCount === 0 ? 0.095 : 0.012) +
              (t.crimeLevel >= 40 ? (t.crimeLevel - 35) * 0.0022 : 0) +
              (policies.gangPact ? 0.07 : gangRetaliating ? 0.045 : 0) -
              (t.patrolAssigned ? 0.08 : 0) -
              (t.policeCoverage >= 65 ? 0.03 : 0);

            if (crimeChance > 0 && Math.random() < Math.min(0.24, crimeChance) && crimeIncidentsCount < 18) {
              let kind: CrimeIncidentType = 'burglary';
              if (policies.gangPact || t.crimeLevel >= 66) kind = 'gang_ops';
              else if (t.building === 'commercial' || t.building === 'luxury_hotel') kind = 'racket';
              else if (t.building === 'industrial' || t.building === 'seaport' || t.building === 'metal_mine')
                kind = 'trafficking';
              t.crimeType = kind;
              t.crimeTimer = policeCount === 0 ? 22 : 10;
            }
          }

          const missingBasics = !t.hasPower || !t.hasWater;
          const taxRateLocal =
            t.building === 'residential'
              ? policies.taxRes
              : t.building === 'commercial'
                ? policies.taxCom
                : policies.taxInd;
          const localAngry =
            taxRateLocal >= 16 ||
            highUnempGrievance ||
            policies.gangPact ||
            gangRetaliating ||
            (missingBasics && metrics.population > 35);

          if (localAngry && metrics.population > 35) {
            const escalateBonus =
              (policies.policeApproach === 'firm' ? 0.045 : 0.018) +
              (policies.gangPact ? 0.05 : gangRetaliating ? 0.035 : 0);
            const maxProtests = policies.gangPact ? 10 : 6;
            if (Math.random() < escalateBonus && activeProtests < maxProtests) {
              let placedOnRoad = false;
              for (const [dx, dz] of DIRS) {
                const nx = x + dx;
                const nz = z + dz;
                if (inBounds(nx, nz) && grid[nx][nz].building === 'road' && !grid[nx][nz].hasProtest) {
                  grid[nx][nz].hasProtest = true;
                  placedOnRoad = true;
                  break;
                }
              }
              if (!placedOnRoad && !t.hasProtest) {
                t.hasProtest = true;
              }
            }
          } else if (t.hasProtest) {
            const calmChance = policies.policeApproach === 'prevention' ? 0.35 : 0.18;
            if (t.patrolAssigned || Math.random() < calmChance) {
              t.hasProtest = false;
            }
          }
        }

        if (t.hasTrafficking) {
          traffickingFoci++;
          alerts.push('crime');
        } else if (t.crimeType && t.crimeType !== 'none' && t.crimeType !== 'riot') {
          alerts.push('crime');
        }
        if (t.crimeType && t.crimeType !== 'none') {
          crimeIncidentsCount++;
        }
        if (t.hasProtest) {
          activeProtests++;
          alerts.push('protest');
        }
      }

      t.alerts = alerts;

      // Tourism + Maritime Port + Airport Visitors
      if (isTourism) {
        const coreOk = t.roadConnected && t.hasPower && t.hasWater;
        const expMult = (t.expansionTier ?? 1) >= 2 ? 1.55 : 1.0;
        const renoRevMult = t.level === 3 ? 1.6 : t.level === 2 ? 1.28 : 1.0;

        let scenicBonus = 1.0 + Math.min(0.45, Math.max(0, t.elevation - 0.5) * 0.22);
        for (let ox = -2; ox <= 2; ox++) {
          for (let oz = -2; oz <= 2; oz++) {
            const wx = x + ox;
            const wz = z + oz;
            if (inBounds(wx, wz) && grid[wx][wz].terrain === 'water') {
              scenicBonus += 0.25;
              break;
            }
          }
        }
        scenicBonus = Math.min(1.65, scenicBonus);

        const pollFactor = Math.max(0.05, 1 - t.pollution / 46);
        const crimeFactor = Math.max(0.05, 1 - Math.max(0, t.crimeLevel - 14) / 48);
        const pactFactor = policies.gangPact ? 0.12 : 1.0;
        const trafficFactor = 0.65 + (trafficFlow / 100) * 0.35;
        const busBoost = 1 + (t.busCoverage / 100) * 0.24 + ((t.railCoverage ?? 0) / 100) * 0.22;

        const appeal = Math.round(
          Math.min(100, 100 * pollFactor * crimeFactor * pactFactor * (coreOk ? 1 : 0.1)),
        );
        tourismQualitySum += appeal;
        tourismSamples++;

        const eff = coreOk
          ? Math.max(0.05, pollFactor * crimeFactor * pactFactor * trafficFactor * busBoost * localMult)
          : 0.08;
        t.efficiency = eff;

        if (t.building === 'luxury_hotel') {
          t.maxOccupants = getMaxOccupants(t.building, 1);
          t.occupants = Math.round(t.maxOccupants * Math.min(1, eff));
          jobsCommercial += Math.round(t.occupants * 0.45);
          tourismVisitors += Math.round(280 * scenicBonus * eff * airportTourismMult);
          tourismIncome += 1.35 * scenicBonus * eff * airportTourismMult;
        } else if (t.building === 'monument') {
          t.maxOccupants = getMaxOccupants(t.building, 1);
          t.occupants = Math.round(t.maxOccupants * Math.min(1, eff));
          jobsCommercial += Math.round(t.occupants * 0.35);
          tourismVisitors += Math.round(420 * scenicBonus * eff * airportTourismMult);
          tourismIncome += 1.65 * scenicBonus * eff * airportTourismMult;
        } else if (t.building === 'scenic_park') {
          tourismVisitors += Math.round(160 * scenicBonus * eff * airportTourismMult);
          tourismIncome += 0.52 * scenicBonus * eff * airportTourismMult;
        } else if (t.building === 'amusement_park') {
          t.maxOccupants = getMaxOccupants(t.building, t.level, t.expansionTier ?? 1);
          t.occupants = Math.round(t.maxOccupants * (coreOk ? 0.94 : 0.25));
          jobsCommercial += t.occupants;
          tourismVisitors += Math.round(540 * scenicBonus * eff * expMult * renoRevMult * airportTourismMult);
          tourismIncome += 1.95 * scenicBonus * eff * expMult * renoRevMult * airportTourismMult;
        } else if (t.building === 'water_park') {
          t.maxOccupants = getMaxOccupants(t.building, t.level, t.expansionTier ?? 1);
          t.occupants = Math.round(t.maxOccupants * (coreOk ? 0.94 : 0.25));
          jobsCommercial += t.occupants;
          tourismVisitors += Math.round(470 * scenicBonus * eff * expMult * renoRevMult * airportTourismMult);
          tourismIncome += 1.72 * scenicBonus * eff * expMult * renoRevMult * airportTourismMult;
        } else if (t.building === 'ski_resort') {
          t.maxOccupants = getMaxOccupants(t.building, t.level, t.expansionTier ?? 1);
          t.occupants = Math.round(t.maxOccupants * (coreOk ? 0.94 : 0.25));
          jobsCommercial += t.occupants;
          const alpineBonus = 1.2 + Math.min(0.45, Math.max(0, t.elevation - 1.5) * 0.3);
          tourismVisitors += Math.round(600 * alpineBonus * eff * expMult * renoRevMult * airportTourismMult);
          tourismIncome += 2.25 * alpineBonus * eff * expMult * renoRevMult * airportTourismMult;
        } else if (t.building === 'seaport') {
          t.maxOccupants = getMaxOccupants(t.building, t.level, t.expansionTier ?? 1);
          t.occupants = Math.round(t.maxOccupants * (coreOk ? 0.92 : 0.25));
          jobsIndustrial += t.occupants;
          tourismVisitors += Math.round(320 * eff * expMult * renoRevMult * (coreOk ? 1 : 0.1));
          tourismIncome += 1.05 * eff * expMult * renoRevMult * (coreOk ? 1 : 0.1);
        } else if (t.building === 'airport') {
          t.maxOccupants = getMaxOccupants(t.building, t.level, t.expansionTier ?? 1);
          t.occupants = Math.round(t.maxOccupants * (coreOk ? 0.94 : 0.25));
          jobsCommercial += t.occupants;
          tourismVisitors += Math.round(760 * eff * expMult * renoRevMult * (coreOk ? 1 : 0.1));
          tourismIncome += 2.65 * eff * expMult * renoRevMult * (coreOk ? 1 : 0.1);
        }
      }

      if (t.building === 'mountain_chalet') {
        t.maxOccupants = getMaxOccupants('mountain_chalet', 1);
        t.occupants = t.roadConnected && t.hasPower && t.hasWater ? t.maxOccupants : 4;
        population += t.occupants;
      }

      if (t.building === 'metal_mine' || t.building === 'hightech_factory') {
        t.maxOccupants = getMaxOccupants(t.building, 1);
        const coreOk = t.roadConnected && t.hasPower && t.hasWater;
        const activeMineOk = t.building !== 'metal_mine' || t.metalStock > 0;
        const eff = (coreOk && activeMineOk ? 1 : 0.1) * localMult;
        t.efficiency = eff;
        t.occupants = Math.round(t.maxOccupants * (coreOk ? 0.92 : 0.25));
        jobsIndustrial += t.occupants;

        if (t.building === 'hightech_factory') {
          const metalBonus = metalSupplyAvailable > 0 ? 1.55 : 0.9;
          taxIndIncome += t.occupants * (policies.taxInd / 100) * 0.4 * metalBonus * eff;
          if (policies.carbonTax) carbonTaxIncome += 0.12 * localMult;
        } else if (t.building === 'metal_mine' && t.metalStock > 0) {
          taxIndIncome += t.occupants * (policies.taxInd / 100) * 0.26 * eff;
          if (policies.carbonTax) carbonTaxIncome += 0.35 * localMult;
        }
      }

      if (t.building === 'train_station' || t.building === 'freight_station') {
        const coreOk = t.roadConnected && t.hasPower && t.hasWater;
        const stInfo = stationConnectedMap.get(t.x * GRID_SIZE + t.z);
        const railOk = Boolean(stInfo?.hasRail);
        const eff = (coreOk && railOk ? 1 : coreOk ? 0.45 : 0.15) * localMult;
        t.efficiency = eff;
        t.maxOccupants = getMaxOccupants(t.building, 1);
        t.occupants = Math.round(t.maxOccupants * (coreOk ? 0.9 : 0.25));
        if (t.building === 'train_station') jobsCommercial += t.occupants;
        else jobsIndustrial += t.occupants;
      }

      if (isRCI) {
        zoneCount++;
        const localSec = Math.min(100, securityGrid[x * GRID_SIZE + z]);
        securitySum += localSec;

        t.maxOccupants = getMaxOccupants(t.building, t.level);
        const coreOk = t.roadConnected && t.hasPower && t.hasWater && t.wasteLevel < 80;
        let eff = (coreOk ? 1 : 0.12) * localMult;
        if (t.building === 'commercial' && !t.hasGoods) eff *= 0.48;
        if (t.wasteLevel >= 65) eff *= 0.65;
        if (t.hasTrafficking) eff *= 0.68;
        if (t.crimeType && t.crimeType !== 'none') eff *= 0.84;
        if (t.hasProtest) eff *= 0.55;
        t.efficiency = eff;

        const taxRate =
          t.building === 'residential'
            ? policies.taxRes
            : t.building === 'commercial'
              ? policies.taxCom
              : policies.taxInd;

        const taxPenalty = Math.max(0, (taxRate - 10) * 4.5);
        const pollPenalty = t.building === 'residential' ? t.pollution * 0.72 : t.pollution * 0.18;
        const crimePenalty = Math.max(0, t.crimeLevel - 20) * 0.36 + (t.hasTrafficking ? 15 : 0);
        const transitBonus = (t.busCoverage / 100) * 5 + ((t.railCoverage ?? 0) / 100) * 6;
        const localHappiness = Math.max(
          5,
          Math.min(
            100,
            68 +
              t.serviceCoverage * 0.22 +
              (t.landValue - 45) * 0.2 +
              transitBonus +
              (policies.freeTransit ? 6 : 0) +
              (policies.policeApproach === 'prevention' ? 3 : 0) -
              taxPenalty -
              pollPenalty -
              crimePenalty -
              (coreOk ? 0 : 36),
          ),
        );
        happinessSum += localHappiness;

        if (advanceClock) {
          const targetFactor = coreOk
            ? Math.max(0.25, Math.min(1, localHappiness / 82))
            : 0.15;
          const targetOcc = Math.round(t.maxOccupants * targetFactor);
          if (t.occupants < targetOcc) {
            t.occupants = Math.min(targetOcc, t.occupants + Math.max(1, Math.ceil(t.level * 1.6)));
          } else if (t.occupants > targetOcc) {
            t.occupants = Math.max(targetOcc, t.occupants - Math.max(1, Math.ceil(t.level * 1.2)));
          }

          let canUpgrade = false;
          if (t.level < 6 && coreOk && localHappiness >= 58 && taxRate <= 14 && !t.hasTrafficking) {
            if (t.building === 'residential') {
              const reqLV = [0, 42, 52, 62, 72, 80][t.level];
              const reqServ = [0, 0, 15, 32, 48, 62][t.level];
              canUpgrade = t.landValue >= reqLV && t.serviceCoverage >= reqServ && t.pollution < 32;
            } else if (t.building === 'commercial') {
              const bizBonus = policies.businessDistrict ? 10 : 0;
              const reqLV = [0, 40, 48, 58, 68, 76][t.level] - bizBonus;
              canUpgrade = t.landValue >= reqLV && t.hasGoods && trafficFlow >= 45;
            } else if (t.building === 'industrial') {
              const reqServ = [0, 0, 10, 22, 38, 52][t.level];
              canUpgrade = t.serviceCoverage >= reqServ && trafficFlow >= 40;
            }
          }

          if (canUpgrade) {
            const speedGain =
              (t.building === 'commercial' && policies.businessDistrict ? 15 : 10) *
              Math.max(0.5, localMult);
            t.upgradeProgress = Math.min(100, t.upgradeProgress + speedGain);
            if (t.upgradeProgress >= 100) {
              t.level += 1;
              t.upgradeProgress = 0;
              t.maxOccupants = getMaxOccupants(t.building, t.level);
            }
          } else if (!coreOk || localHappiness < 32) {
            t.upgradeProgress = Math.max(0, t.upgradeProgress - 10);
            if (t.level > 1 && localHappiness < 22 && t.upgradeProgress === 0) {
              t.level -= 1;
              t.maxOccupants = getMaxOccupants(t.building, t.level);
              t.occupants = Math.min(t.occupants, t.maxOccupants);
            }
          }
        }

        if (t.building === 'residential') {
          population += t.occupants;
          taxResIncome += t.occupants * (taxRate / 100) * 0.145 * eff;
        } else if (t.building === 'commercial') {
          jobsCommercial += t.occupants;
          const bizMult = policies.businessDistrict ? 1.25 : 1.0;
          taxComIncome += t.occupants * (taxRate / 100) * 0.23 * bizMult * eff;
        } else if (t.building === 'industrial') {
          jobsIndustrial += t.occupants;
          const fertileMult = t.terrain === 'fertile' ? 1.22 : 1.0;
          taxIndIncome += t.occupants * (taxRate / 100) * 0.2 * fertileMult * eff;
          if (policies.carbonTax) {
            carbonTaxIncome += t.level * 0.08 * localMult;
          }
        }
      }
    }
  }

  let decreesCost = 0;
  if (policies.freeTransit) decreesCost += 0.35 + population * 0.0012;
  if (policies.businessDistrict) decreesCost += 0.45 + jobsCommercial * 0.0018;
  if (policies.recyclingProgram) decreesCost += 0.28 + population * 0.0008;

  const gangPactIncome = policies.gangPact ? GANG_PACT_DAILY_INCOME / TICKS_PER_DAY : 0;

  let loanPayments = 0;
  if (mayor && mayor.loans.length > 0) {
    for (let i = mayor.loans.length - 1; i >= 0; i--) {
      const loan = mayor.loans[i];
      const pay = Math.min(loan.remaining, loan.paymentPerTick);
      loanPayments += pay;
      if (advanceClock) {
        loan.remaining = Number((loan.remaining - pay).toFixed(2));
        loan.ticksLeft = Math.max(0, loan.ticksLeft - 1);
        if (loan.remaining <= 0.01) {
          mayor.loans.splice(i, 1);
        }
      }
    }
  }

  let neighborTradeIncome = 0;
  let battleEnded: 'none' | 'victory' | 'defeat' = 'none';
  let harassmentEvent: string | null = null;
  if (neighbor) {
    const nRes = tickNeighborAi(grid, metrics, policies, mayor, neighbor, advanceClock);
    neighborTradeIncome = nRes.tradePerTick;
    battleEnded = nRes.battleEnded;
    harassmentEvent = nRes.harassmentEvent;
  }

  const r2 = (n: number) => Number(n.toFixed(2));
  const totalIncome = r2(
    taxResIncome +
      taxComIncome +
      taxIndIncome +
      exportIncome +
      tourismIncome +
      gangPactIncome +
      carbonTaxIncome +
      neighborTradeIncome,
  );
  const totalExpense = r2(
    utilitiesCost + servicesCost + roadsCost + patrolsCost + decreesCost + loanPayments,
  );
  const netPerTick = r2(totalIncome - totalExpense);
  const netPerDay = r2(netPerTick * TICKS_PER_DAY);

  if (advanceClock) {
    metrics.treasury = r2(metrics.treasury + netPerTick);
  }

  const totalJobs = jobsCommercial + jobsIndustrial;
  const workforce = Math.max(1, Math.round(population * 0.56));
  const unemploymentRate =
    population === 0
      ? 0
      : Math.max(0, Math.min(100, Math.round(((workforce - totalJobs) / workforce) * 100)));
  const happyAvg = zoneCount > 0 ? Math.round(happinessSum / zoneCount) : 78;
  const secAvg = zoneCount > 0 ? Math.round(securitySum / zoneCount) : 55;
  const crimeAvg =
    crimeSamples > 0
      ? Math.min(100, Math.round(crimeSum / crimeSamples + traffickingFoci * 3.5 + crimeIncidentsCount * 1.1))
      : policies.gangPact
        ? 46
        : policeCount === 0 && population > 20
          ? 24
          : 6;

  const avgPoll = Math.round(pollutionSum / (GRID_SIZE * GRID_SIZE));
  const cityTourismAppeal =
    tourismSamples > 0
      ? Math.round(tourismQualitySum / tourismSamples)
      : Math.max(
          5,
          Math.min(
            98,
            Math.round(
              72 +
                airportCount * 8 +
                seaportCount * 4 -
                avgPoll * 1.4 -
                Math.max(0, crimeAvg - 14) * 1.2 -
                (policies.gangPact ? 48 : 0),
            ),
          ),
        );

  const busPassengers =
    busLineCount > 0
      ? Math.round(population * Math.min(0.65, 0.14 * busLineCount) * (policies.freeTransit ? 1.35 : 1))
      : 0;
  const trainPassengers =
    linkedPassengerStations > 0
      ? Math.round(population * Math.min(0.55, 0.16 * linkedPassengerStations) * (policies.freeTransit ? 1.25 : 1))
      : 0;

  const rawDemandR =
    45 +
    (totalJobs - workforce) * 1.4 +
    (happyAvg - 65) * 0.8 -
    (policies.taxRes - 9) * 7;
  const rawDemandC =
    35 +
    (population * 0.32 - jobsCommercial) * 1.8 +
    (goodsRatio - 0.5) * 30 +
    (policies.businessDistrict ? 14 : 0) -
    (policies.taxCom - 9) * 7;
  const rawDemandI =
    42 +
    (goodsDemanded - goodsProduced) * 0.6 +
    (workforce - totalJobs) * 0.9 -
    (policies.taxInd - 9) * 7 -
    (policies.carbonTax ? 12 : 0);

  metrics.population = population;
  metrics.jobsCommercial = jobsCommercial;
  metrics.jobsIndustrial = jobsIndustrial;
  metrics.unemploymentRate = unemploymentRate;
  metrics.happiness = happyAvg;
  metrics.crimeIndex = crimeAvg;
  metrics.crimeIncidentsCount = crimeIncidentsCount;
  metrics.policeCount = policeCount;
  metrics.activeProtests = activeProtests;
  metrics.traffickingFoci = traffickingFoci;
  metrics.tourismVisitors = tourismVisitors;
  metrics.tourismAppeal = cityTourismAppeal;
  metrics.exportIncome = r2(exportIncome);
  metrics.seaportCount = seaportCount;
  metrics.airportCount = airportCount;
  metrics.busStopCount = busStops.length;
  metrics.busLineCount = busLineCount;
  metrics.busPassengers = busPassengers;
  metrics.railCount = railCount;
  metrics.stationCount = passengerStations.length + freightStations.length;
  metrics.trainPassengers = trainPassengers;
  metrics.avgSecurity = secAvg;
  metrics.trafficFlow = trafficFlow;
  metrics.powerProduced = Math.round(totalPowerProd);
  metrics.powerConsumed = Math.round(totalPowerDemand);
  metrics.waterProduced = Math.round(totalWaterProd);
  metrics.waterConsumed = Math.round(totalWaterDemand);
  metrics.wasteCapacity = Math.round(totalWasteCap);
  metrics.wasteGenerated = Math.round(totalWasteGen);
  metrics.goodsProduced = Math.round(goodsProduced);
  metrics.goodsDemanded = Math.round(goodsDemanded);
  metrics.demandR = Math.max(-100, Math.min(100, Math.round(rawDemandR)));
  metrics.demandC = Math.max(-100, Math.min(100, Math.round(rawDemandC)));
  metrics.demandI = Math.max(-100, Math.min(100, Math.round(rawDemandI)));
  metrics.avgLandValue = Math.round(landValueSum / (GRID_SIZE * GRID_SIZE));
  metrics.avgPollution = avgPoll;
  metrics.economy = {
    taxResIncome: r2(taxResIncome),
    taxComIncome: r2(taxComIncome),
    taxIndIncome: r2(taxIndIncome),
    exportIncome: r2(exportIncome),
    tourismIncome: r2(tourismIncome),
    gangPactIncome: r2(gangPactIncome),
    carbonTaxIncome: r2(carbonTaxIncome),
    neighborTradeIncome: r2(neighborTradeIncome),
    utilitiesCost: r2(utilitiesCost),
    servicesCost: r2(servicesCost),
    roadsCost: r2(roadsCost),
    patrolsCost: r2(patrolsCost),
    decreesCost: r2(decreesCost),
    loanPayments: r2(loanPayments),
    totalIncome,
    totalExpense,
    netPerTick,
    netPerDay,
  };

  return { dayChanged, battleEnded, harassmentEvent };
}

export function findRoadPath(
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

  const visited = new Uint8Array(GRID_SIZE * GRID_SIZE);
  const parent = new Int16Array(GRID_SIZE * GRID_SIZE).fill(-1);
  const queue: number[] = [];

  const startIdx = startX * GRID_SIZE + startZ;
  const endIdx = endX * GRID_SIZE + endZ;
  visited[startIdx] = 1;
  queue.push(startIdx);

  let qh = 0;
  let found = false;
  while (qh < queue.length) {
    const curr = queue[qh++];
    if (curr === endIdx) {
      found = true;
      break;
    }
    const cx = Math.floor(curr / GRID_SIZE);
    const cz = curr % GRID_SIZE;
    for (const [dx, dz] of DIRS) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (!inBounds(nx, nz)) continue;
      const nIdx = nx * GRID_SIZE + nz;
      if (visited[nIdx]) continue;
      const nt = grid[nx][nz];
      if (isDrivable(nt.building) && !nt.hasProtest) {
        visited[nIdx] = 1;
        parent[nIdx] = curr;
        queue.push(nIdx);
      }
    }
  }

  if (!found) return null;

  const path: VehicleRoadNode[] = [];
  let trace = endIdx;
  while (trace !== -1) {
    path.push({
      x: Math.floor(trace / GRID_SIZE),
      z: trace % GRID_SIZE,
    });
    trace = parent[trace];
  }
  path.reverse();
  return path;
}

export function getAdjacentRoad(grid: TileData[][], x: number, z: number): VehicleRoadNode | null {
  const t = grid[x]?.[z];
  const w = t?.footprintW ?? 1;
  const d = t?.footprintD ?? 1;
  for (let fx = x; fx < x + w; fx++) {
    for (let fz = z; fz < z + d; fz++) {
      for (const [dx, dz] of DIRS) {
        const nx = fx + dx;
        const nz = fz + dz;
        if (inBounds(nx, nz) && isDrivable(grid[nx][nz].building) && grid[nx][nz].roadConnected) {
          return { x: nx, z: nz };
        }
      }
    }
  }
  return null;
}

export function findRailPath(
  grid: TileData[][],
  startX: number,
  startZ: number,
  endX: number,
  endZ: number,
): VehicleRoadNode[] | null {
  if (!inBounds(startX, startZ) || !inBounds(endX, endZ)) return null;
  const isRailTraverse = (t: TileData) =>
    isRailTile(t) || t.building === 'train_station' || t.building === 'freight_station';
  if (!isRailTraverse(grid[startX][startZ]) || !isRailTraverse(grid[endX][endZ])) {
    return null;
  }

  const visited = new Uint8Array(GRID_SIZE * GRID_SIZE);
  const parent = new Int16Array(GRID_SIZE * GRID_SIZE).fill(-1);
  const queue: number[] = [];

  const startIdx = startX * GRID_SIZE + startZ;
  const endIdx = endX * GRID_SIZE + endZ;
  visited[startIdx] = 1;
  queue.push(startIdx);

  let qh = 0;
  let found = false;
  while (qh < queue.length) {
    const curr = queue[qh++];
    if (curr === endIdx) {
      found = true;
      break;
    }
    const cx = Math.floor(curr / GRID_SIZE);
    const cz = curr % GRID_SIZE;
    for (const [dx, dz] of DIRS) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (!inBounds(nx, nz)) continue;
      const nIdx = nx * GRID_SIZE + nz;
      if (visited[nIdx]) continue;
      const nt = grid[nx][nz];
      if (isRailTraverse(nt) && nt.active !== false) {
        visited[nIdx] = 1;
        parent[nIdx] = curr;
        queue.push(nIdx);
      }
    }
  }

  if (!found) return null;

  const path: VehicleRoadNode[] = [];
  let trace = endIdx;
  while (trace !== -1) {
    path.push({
      x: Math.floor(trace / GRID_SIZE),
      z: trace % GRID_SIZE,
    });
    trace = parent[trace];
  }
  path.reverse();
  return path;
}

export function getAdjacentRail(grid: TileData[][], x: number, z: number): VehicleRoadNode | null {
  const t = grid[x]?.[z];
  const w = t?.footprintW ?? 1;
  const d = t?.footprintD ?? 1;
  for (let fx = x; fx < x + w; fx++) {
    for (let fz = z; fz < z + d; fz++) {
      for (const [dx, dz] of DIRS) {
        const nx = fx + dx;
        const nz = fz + dz;
        if (inBounds(nx, nz) && isRailTile(grid[nx][nz])) {
          return { x: nx, z: nz };
        }
      }
    }
  }
  return null;
}
