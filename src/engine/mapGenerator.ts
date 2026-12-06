import {
  BuildingType,
  CityMetrics,
  GRID_SIZE,
  MANDATE_DAYS,
  MayorState,
  NeighborCityState,
  PoliciesState,
  TerrainType,
  TileData,
} from '../types/game';
import { generatePromiseChoices } from './mayorAndChirper';

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// Smooth layered fractal noise in [-1, 1] -> [0, 1]
function fbm2D(x: number, z: number, seed: number): number {
  const n1 = Math.sin(x * 0.14 + seed * 1.13) * Math.cos(z * 0.15 - seed * 0.71);
  const n2 = 0.55 * Math.sin((x + z) * 0.22 + seed * 2.1) * Math.cos((x - z) * 0.12);
  const n3 = 0.28 * Math.cos(x * 0.37 - z * 0.31 + seed * 0.43);
  const n4 = 0.14 * Math.sin(x * 0.61 + z * 0.57 - seed * 1.7);
  return Math.max(0, Math.min(1, (n1 + n2 + n3 + n4 + 1.97) / 3.94));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function createDefaultPolicies(): PoliciesState {
  return {
    taxRes: 9,
    taxCom: 9,
    taxInd: 9,
    powerBudget: 100,
    waterBudget: 100,
    securityBudget: 100,
    policeApproach: 'prevention',
    freeTransit: false,
    carbonTax: false,
    businessDistrict: false,
    recyclingProgram: false,
    gangPact: false,
  };
}

export function createInitialMetrics(treasury = 150.0): CityMetrics {
  return {
    treasury,
    population: 0,
    jobsCommercial: 0,
    jobsIndustrial: 0,
    unemploymentRate: 0,
    happiness: 78,
    crimeIndex: 8,
    crimeIncidentsCount: 0,
    policeCount: 0,
    activeProtests: 0,
    traffickingFoci: 0,
    metalExtractedTotal: 0,
    tourismVisitors: 0,
    tourismAppeal: 64,
    exportIncome: 0,
    seaportCount: 0,
    airportCount: 0,
    busStopCount: 0,
    busLineCount: 0,
    busPassengers: 0,
    railCount: 0,
    stationCount: 0,
    trainPassengers: 0,
    pedestriansCount: 0,
    trafficFlow: 100,
    powerProduced: 0,
    powerConsumed: 0,
    waterProduced: 0,
    waterConsumed: 0,
    wasteCapacity: 0,
    wasteGenerated: 0,
    goodsProduced: 0,
    goodsDemanded: 0,
    demandR: 68,
    demandC: 44,
    demandI: 52,
    avgLandValue: 54,
    avgPollution: 0,
    avgSecurity: 60,
    day: 1,
    hour: 9.5,
    tickCount: 0,
    economy: {
      taxResIncome: 0,
      taxComIncome: 0,
      taxIndIncome: 0,
      exportIncome: 0,
      neighborTradeIncome: 0,
      tourismIncome: 0,
      gangPactIncome: 0,
      carbonTaxIncome: 0,
      utilitiesCost: 0,
      servicesCost: 0,
      roadsCost: 0,
      patrolsCost: 0,
      decreesCost: 0,
      loanPayments: 0,
      totalIncome: 0,
      totalExpense: 0,
      netPerTick: 0,
      netPerDay: 0,
    },
  };
}

export function createInitialMayor(metrics: CityMetrics): MayorState {
  const choices = generatePromiseChoices(metrics, 1);
  return {
    mandateNumber: 1,
    approval: 74,
    daysRemaining: MANDATE_DAYS,
    sandboxMode: false,
    positiveBudgetDaysStreak: 0,
    gangRetaliationTicks: 0,
    activePromise: null,
    promiseChoices: choices,
    pendingElection: null,
    loans: [],
  };
}

export function createInitialNeighborState(): NeighborCityState {
  return {
    name: 'Valmont-sur-Mer',
    treasury: 95.0,
    population: 145,
    security: 48,
    relation: 66,
    stance: 'trade',
    roadLinked: false,
    railLinked: false,
    seaLinked: false,
    tradeIncomePerDay: 0,
    customsTariff: 8,
    battleTicks: 0,
    battlePowerPlayer: 0,
    battlePowerNeighbor: 0,
    lastOutcome: 'none',
    resistanceTicks: 0,
    sabotageTicks: 0,
    spyActiveTicks: 0,
    counterIntelCooldown: 0,
    mountainOutposts: 1,
    ultimatumPending: null,
    lastHarassmentMsg: null,
  };
}

export function isNeighborTerritoryCoord(x: number, z: number): boolean {
  return x >= 20 && x <= 45 && z >= 2 && z <= 12;
}

export function isBorderStripCoord(x: number, z: number): boolean {
  return (z === 13 && x >= 19 && x <= 46) || (x === 19 && z >= 2 && z <= 13);
}

export function generateTerrainGrid(seed: number): TileData[][] {
  const rand = seededRandom(seed);
  const grid: TileData[][] = [];

  // 5 limited metal deposits: 3 in player territory + 2 in Valmont / mountain peaks
  const metalCenters = [
    { cx: 23, cz: 10, r: 2.1 },
    { cx: 42, cz: 3, r: 1.9 },
    { cx: 36, cz: 35, r: 2.5 },
    { cx: 19, cz: 35, r: 2.2 },
    { cx: 40, cz: 38, r: 2.2 },
  ];

  // Organic coastline along the West side (x ~ 10..15 with bay & headland)
  const getCoastlineX = (z: number) =>
    11.8 +
    Math.sin(z * 0.14 + seed * 0.1) * 2.9 +
    Math.cos(z * 0.07 - seed * 0.15) * 1.8;

  // River inlet flowing from North-East down to the Western Sea around z ~ 14..17
  const getRiverZ = (x: number) =>
    15.5 + Math.sin(x * 0.19 + seed * 0.25) * 1.8;

  for (let x = 0; x < GRID_SIZE; x++) {
    const col: TileData[] = [];
    for (let z = 0; z < GRID_SIZE; z++) {
      const coastX = getCoastlineX(z);
      const distFromCoast = x - coastX; // < 0 is open sea, > 0 is land

      const riverZ = getRiverZ(x);
      const distFromRiver = x > coastX - 1 && x < 41 ? Math.abs(z - riverZ) : 99;

      const n = fbm2D(x, z, seed);
      const ridgeN = fbm2D(x * 1.15 + 11, z * 1.15 + 23, seed + 7);
      const fertileN = fbm2D(x * 0.85 + 18, z * 0.85 - 12, seed + 13);

      const inNeighborPlateau = x >= 21 && x <= 43 && z >= 4 && z <= 12;
      const inBorderCorridor = x === 34 && z >= 13 && z <= 18;

      // Smooth peripheral mountains along North edge (including z<=3 behind Valmont), wide South alpine ridge & East ridge
      const highwayCorridor = x >= GRID_SIZE - 11 && z >= 21 && z <= 27;
      const edgeNorth = inNeighborPlateau ? 0 : smoothstep(4.6, 0.2, z);
      const edgeSouth = smoothstep(GRID_SIZE - 9.8, GRID_SIZE - 2.0, z);
      const edgeEast =
        smoothstep(GRID_SIZE - 5.5, GRID_SIZE - 0.5, x) * (highwayCorridor || inNeighborPlateau ? 0 : 0.78);
      const seaFade = smoothstep(-2.0, 5.5, distFromCoast);
      const mountainMask = Math.max(edgeNorth, edgeSouth, edgeEast) * seaFade;

      let elevation = 0.18 + n * 0.52;

      if (distFromCoast < 2.2) {
        const seaT = smoothstep(2.2, -7.0, distFromCoast);
        const shallowShelf = -0.15 - seaT * 2.25 + (n - 0.5) * 0.18;
        const coastalSlope = smoothstep(-0.3, 2.2, distFromCoast);
        elevation = shallowShelf * (1 - coastalSlope) + elevation * coastalSlope;
      }

      if (distFromRiver < 2.4 && distFromCoast > -1.0) {
        const riverDepth = smoothstep(2.4, 0.0, distFromRiver);
        elevation -= riverDepth * 0.85;
      }

      if (mountainMask > 0.02) {
        elevation += mountainMask * (2.25 + ridgeN * 1.85);
      } else if (n > 0.68 && distFromCoast > 4.0 && !highwayCorridor && !inNeighborPlateau) {
        elevation += (n - 0.68) * 2.4;
      }

      if (inNeighborPlateau) {
        elevation = 0.34 + n * 0.28;
      }

      if (highwayCorridor) {
        const hwBlend = smoothstep(GRID_SIZE - 11, GRID_SIZE - 7, x) * (1 - Math.abs(z - 24) / 4);
        elevation = elevation * (1 - hwBlend) + 0.34 * hwBlend;
      }

      if (inBorderCorridor && distFromRiver >= 1.8) {
        elevation = Math.max(0.28, elevation);
      }

      elevation = Number(elevation.toFixed(2));

      const inMetal =
        elevation >= 0.18 &&
        metalCenters.some((mc) => Math.hypot(x - mc.cx, z - mc.cz) <= mc.r);

      let terrain: TerrainType = 'grass';
      let metalStock = 0;
      let maxMetalStock = 0;
      let forestStock = 0;

      if (elevation < 0) {
        terrain = 'water';
      } else if (elevation < 0.22) {
        terrain = 'sand';
      } else if (inMetal) {
        terrain = 'metal';
        metalStock = 50000;
        maxMetalStock = 50000;
      } else if (elevation >= 1.55) {
        terrain = 'mountain';
      } else if (elevation >= 0.85) {
        terrain = 'hill';
      } else if (fertileN > 0.64 && distFromCoast > 2.5 && x < GRID_SIZE - 5) {
        terrain = 'fertile';
      }

      const isForest =
        (terrain === 'grass' || terrain === 'hill' || (terrain === 'mountain' && elevation < 2.25)) &&
        !highwayCorridor &&
        !inNeighborPlateau &&
        rand() > (terrain === 'hill' ? 0.48 : terrain === 'mountain' ? 0.66 : 0.74);

      if (isForest) {
        if (terrain === 'grass' && rand() > 0.42) {
          terrain = 'forest';
        }
        forestStock = 30000;
      }

      col.push({
        x,
        z,
        terrain,
        elevation,
        hasTree: isForest,
        treeVariant: Math.floor(rand() * 3),
        metalStock,
        maxMetalStock,
        forestStock,
        building: 'none',
        hasRail: false,
        owner: isNeighborTerritoryCoord(x, z) ? 'neighbor' : 'player',
        isBorder: isBorderStripCoord(x, z),
        hasBusStop: false,
        busLineId: 0,
        level: 1,
        upgradeProgress: 0,
        rotation: 0,
        occupants: 0,
        maxOccupants: 0,
        active: true,
        localBudget: 100,
        roadConnected: false,
        hasPower: false,
        hasWater: false,
        wasteCovered: true,
        wasteLevel: 0,
        hasGoods: true,
        busCoverage: 0,
        railCoverage: 0,
        landValue:
          terrain === 'sand'
            ? 68
            : terrain === 'mountain'
              ? 66
              : terrain === 'fertile'
                ? 55
                : 46,
        pollution: 0,
        trafficDensity: 0,
        serviceCoverage: 0,
        crimeLevel: 6,
        hasTrafficking: false,
        crimeType: 'none',
        crimeTimer: 0,
        hasProtest: false,
        patrolAssigned: false,
        policeCoverage: 0,
        alerts: [],
        efficiency: 1,
      });
    }
    grid.push(col);
  }

  // Regional Entry Highway from East edge (x = 47 -> 43, z = 24)
  const hwZ = 24;
  for (let x = GRID_SIZE - 1; x >= GRID_SIZE - 5; x--) {
    const t = grid[x][hwZ];
    t.terrain = 'grass';
    t.elevation = 0.34;
    t.hasTree = false;
    t.metalStock = 0;
    t.maxMetalStock = 0;
    t.forestStock = 0;
    t.building = 'highway';
  }

  return grid;
}

export function applyNeighborStarterTown(grid: TileData[][]): void {
  const setNeighborTile = (
    x: number,
    z: number,
    building: BuildingType,
    level = 1,
    rotation = 0,
    withRail = false,
  ) => {
    const t = grid[x]?.[z];
    if (!t || t.owner !== 'neighbor') return;
    t.hasTree = false;
    t.building = building;
    t.hasRail =
      withRail || building === 'rail' || building === 'train_station' || building === 'freight_station';
    t.level = level;
    t.rotation = rotation;
    t.active = true;
    t.localBudget = 100;
    if (building === 'residential') {
      t.maxOccupants = Math.round(8 * Math.pow(1.96, level - 1));
      t.occupants = Math.round(t.maxOccupants * 0.9);
    } else if (building === 'commercial' || building === 'industrial') {
      t.maxOccupants = Math.round(10 * Math.pow(1.74, level - 1));
      t.occupants = Math.round(t.maxOccupants * 0.85);
    } else {
      t.maxOccupants = 0;
      t.occupants = 0;
    }
  };

  // Valmont Avenue & Cross Street
  for (let z = 4; z <= 12; z++) {
    setNeighborTile(34, z, 'road', 1, 0, z >= 8 && z <= 12);
  }
  for (let x = 26; x <= 42; x++) {
    setNeighborTile(x, 8, 'road');
  }
  for (let x = 28; x <= 40; x++) {
    setNeighborTile(x, 4, 'road');
  }

  // Border Rail Corridor entering Valmont Station at [36, 9]
  for (let z = 9; z <= 12; z++) {
    setNeighborTile(36, z, 'rail', 1, 0, true);
  }
  setNeighborTile(36, 9, 'train_station', 1, 0, true);

  // Border Customs Gate Bridge across river/border at x = 34 (Road) & x = 36 (Rail border stub)
  for (let z = 13; z <= 16; z++) {
    const bt = grid[34]?.[z];
    if (bt) {
      bt.hasTree = false;
      bt.building = 'road';
      bt.hasRail = false;
      bt.active = true;
    }
  }
  const borderRailStub = grid[36]?.[13];
  if (borderRailStub) {
    borderRailStub.hasTree = false;
    borderRailStub.building = 'rail';
    borderRailStub.hasRail = true;
    borderRailStub.active = true;
  }

  // Residential, Commercial & Industrial quarters of Valmont-sur-Mer
  setNeighborTile(30, 6, 'residential', 2, 0);
  setNeighborTile(31, 6, 'residential', 3, 0);
  setNeighborTile(32, 6, 'residential', 2, 0);
  setNeighborTile(30, 5, 'residential', 2, 2);
  setNeighborTile(31, 5, 'residential', 2, 2);
  setNeighborTile(35, 6, 'commercial', 3, 2);
  setNeighborTile(37, 6, 'commercial', 2, 2);
  setNeighborTile(38, 6, 'commercial', 2, 0);
  setNeighborTile(39, 9, 'industrial', 2, 0);
  setNeighborTile(40, 9, 'industrial', 2, 0);

  // Valmont Services, Power, Water & Defense
  setNeighborTile(28, 6, 'power_solar', 1, 0);
  setNeighborTile(27, 6, 'water_tower', 1, 0);
  setNeighborTile(33, 6, 'police_hq', 1, 0);
  setNeighborTile(32, 10, 'park', 1, 0);
  setNeighborTile(41, 6, 'luxury_hotel', 1, 0);
}

export function applyStarterTown(grid: TileData[][]): void {
  const setTile = (
    x: number,
    z: number,
    building: BuildingType,
    level = 1,
    rotation = 0,
    hasBusStop = false,
  ) => {
    const t = grid[x]?.[z];
    if (!t || t.owner === 'neighbor' || (t.elevation < 0 && building !== 'road')) return;
    t.hasTree = false;
    t.building = building;
    t.hasRail = building === 'rail' || building === 'train_station' || building === 'freight_station';
    t.hasBusStop = building === 'road' && hasBusStop;
    t.level = level;
    t.rotation = rotation;
    t.active = true;
    t.localBudget = 100;
    if (building === 'residential') {
      t.maxOccupants = Math.round(8 * Math.pow(1.96, level - 1));
      t.occupants = Math.round(t.maxOccupants * 0.88);
    } else if (
      building === 'commercial' ||
      building === 'industrial' ||
      building === 'hightech_factory'
    ) {
      t.maxOccupants = Math.round(10 * Math.pow(1.74, level - 1));
      t.occupants = Math.round(t.maxOccupants * 0.85);
    } else if (building === 'metal_mine') {
      t.maxOccupants = 26;
      t.occupants = 26;
    } else if (building === 'luxury_hotel') {
      t.maxOccupants = 48;
      t.occupants = 36;
    }
  };

  // Main Avenue from East Highway toward the coastal bay
  for (let x = 42; x >= 18; x--) {
    const bus = x === 34 || x === 24;
    setTile(x, 24, 'road', 1, 0, bus);
  }
  for (let z = 17; z <= 30; z++) {
    setTile(34, z, 'road');
    if (z >= 19) setTile(28, z, 'road');
  }
  for (let x = 23; x <= 37; x++) {
    setTile(x, 19, 'road');
    setTile(x, 29, 'road');
  }

  // Residential district
  setTile(29, 20, 'residential', 2, 0);
  setTile(30, 20, 'residential', 2, 0);
  setTile(31, 20, 'residential', 1, 0);
  setTile(29, 23, 'residential', 2, 2);
  setTile(30, 23, 'residential', 2, 2);
  setTile(31, 23, 'residential', 1, 2);
  setTile(26, 21, 'residential', 2, 1);
  setTile(26, 22, 'residential', 1, 1);

  // Commercial core
  setTile(35, 23, 'commercial', 2, 2);
  setTile(36, 23, 'commercial', 2, 2);
  setTile(35, 25, 'commercial', 2, 0);
  setTile(36, 25, 'commercial', 1, 0);

  // Park, Water, Police, Waste
  setTile(30, 21, 'park', 1, 0);
  setTile(23, 25, 'water_tower', 1, 0);
  setTile(30, 28, 'police', 1, 0);
  setTile(32, 30, 'waste', 1, 0);

  // Industrial & Power
  setTile(36, 28, 'industrial', 2, 2);
  setTile(37, 28, 'industrial', 1, 2);
  setTile(35, 30, 'industrial', 2, 0);
  setTile(38, 30, 'power_coal', 1, 0);
}
