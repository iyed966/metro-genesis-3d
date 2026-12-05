export const GRID_SIZE = 48;
export const TILE_SIZE = 4;
export const HALF_MAP = (GRID_SIZE * TILE_SIZE) / 2;
export const TICKS_PER_DAY = 48; // 0.5h per tick
export const MANDATE_DAYS = 30;
export const TERRAFORM_COST = 15.0; // 15.0 M€ per terraform action
export const BUS_STOP_COST = 0.8; // 0.8 M€ per bus stop placed on a road
export const GANG_PACT_SIGNING_BONUS = 80.0; // +80.0 M€ immediate cash
export const GANG_PACT_DAILY_INCOME = 4.5; // +4.5 M€/jour

export type TerrainType =
  | 'grass'
  | 'water'
  | 'sand'
  | 'metal'
  | 'forest'
  | 'fertile'
  | 'hill'
  | 'mountain';

export type BuildingType =
  | 'none'
  | 'highway'
  | 'road'
  | 'residential'
  | 'commercial'
  | 'industrial'
  | 'metal_mine'
  | 'hightech_factory'
  | 'seaport'
  | 'airport'
  | 'power_coal'
  | 'power_solar'
  | 'water_tower'
  | 'park'
  | 'police'
  | 'police_hq'
  | 'hospital'
  | 'waste'
  | 'monument'
  | 'luxury_hotel'
  | 'scenic_park';

export type ToolCategory =
  | 'inspect'
  | 'roads'
  | 'zones'
  | 'industry'
  | 'transport'
  | 'tourism'
  | 'utilities'
  | 'services'
  | 'terraform'
  | 'bulldoze';

export type ToolId =
  | 'select'
  | 'road'
  | 'bus_stop'
  | 'residential'
  | 'commercial'
  | 'industrial'
  | 'metal_mine'
  | 'hightech_factory'
  | 'seaport'
  | 'airport'
  | 'monument'
  | 'luxury_hotel'
  | 'scenic_park'
  | 'power_coal'
  | 'power_solar'
  | 'water_tower'
  | 'park'
  | 'police'
  | 'police_hq'
  | 'hospital'
  | 'waste'
  | 'terraform_dig'
  | 'terraform_raise'
  | 'terraform_level'
  | 'bulldoze';

export type OverlayMode =
  | 'normal'
  | 'resources'
  | 'tourism'
  | 'transit'
  | 'crime'
  | 'pollution'
  | 'landValue'
  | 'utilities';

export type SimSpeed = 0 | 1 | 2 | 4;

export type CameraPreset = 'global' | 'district' | 'center';

export type AlertType =
  | 'road'
  | 'power'
  | 'water'
  | 'waste'
  | 'goods'
  | 'crime'
  | 'protest'
  | 'depleted'
  | 'disabled';

export type PoliceApproach = 'prevention' | 'firm';

export interface TileData {
  x: number;
  z: number;
  terrain: TerrainType;
  elevation: number; // < 0 means submerged under sea/river water; >= 2.8 means snowy peak
  hasTree: boolean;
  treeVariant: number;
  metalStock: number; // finite tons (50 000 t)
  maxMetalStock: number;
  forestStock: number; // finite wood/forest stock (30 000 t)
  building: BuildingType;
  hasBusStop: boolean; // Bus stop shelter placed directly on road tiles
  busLineId: number; // 0 = unassigned, 1+ = connected bus line cluster
  level: number; // 1..6 for R/C/I
  upgradeProgress: number; // 0..100
  rotation: number;
  occupants: number;
  maxOccupants: number;
  // Individual Mayor control per building
  active: boolean; // Enable / Disable toggle
  localBudget: number; // 50..150 (%) individual building budget/efficiency
  // Computed per tick
  roadConnected: boolean;
  hasPower: boolean;
  hasWater: boolean;
  wasteCovered: boolean;
  wasteLevel: number;
  hasGoods: boolean;
  busCoverage: number; // 0..100 transit boost around bus corridors
  landValue: number; // 0..100
  pollution: number; // 0..100
  trafficDensity: number; // 0..100
  serviceCoverage: number; // 0..100
  crimeLevel: number; // 0..100
  hasTrafficking: boolean;
  hasProtest: boolean;
  patrolAssigned: boolean;
  policeCoverage: number; // 0..100
  alerts: AlertType[];
  efficiency: number;
}

export interface PoliciesState {
  taxRes: number; // 0..25 (%)
  taxCom: number; // 0..25 (%)
  taxInd: number; // 0..25 (%)
  powerBudget: number; // 50..150 (%)
  waterBudget: number; // 50..150 (%)
  securityBudget: number; // 50..150 (%)
  policeApproach: PoliceApproach;
  freeTransit: boolean;
  carbonTax: boolean;
  businessDistrict: boolean;
  recyclingProgram: boolean;
  gangPact: boolean; // Secret Pact with the Gangs
}

export interface BankLoan {
  id: string;
  label: string;
  principal: number; // M€
  remaining: number; // M€
  paymentPerTick: number; // M€
  ticksLeft: number;
}

export type PromiseMetricType =
  | 'population'
  | 'low_pollution'
  | 'low_crime'
  | 'positive_budget_days'
  | 'happiness';

export interface CampaignPromise {
  id: string;
  title: string;
  description: string;
  type: PromiseMetricType;
  targetValue: number;
  currentValue: number;
  fulfilled: boolean;
}

export interface ElectionResult {
  mandateNumber: number;
  playerShare: number;
  opponentShare: number;
  opponentName: string;
  won: boolean;
  promiseFulfilled: boolean;
  grantAwarded: number; // M€
}

export interface MayorState {
  mandateNumber: number;
  approval: number;
  daysRemaining: number;
  sandboxMode: boolean;
  positiveBudgetDaysStreak: number;
  gangRetaliationTicks: number;
  activePromise: CampaignPromise | null;
  promiseChoices: CampaignPromise[];
  pendingElection: ElectionResult | null;
  loans: BankLoan[];
}

export type CitizenSentiment = 'satisfied' | 'warning' | 'angry';

export interface ChirpMessage {
  id: string;
  author: string;
  handle: string;
  role: string;
  text: string;
  hashtag: string;
  sentiment: CitizenSentiment;
  day: number;
  hourLabel: string;
}

export interface EconomyBreakdown {
  taxResIncome: number;
  taxComIncome: number;
  taxIndIncome: number;
  exportIncome: number;
  tourismIncome: number;
  gangPactIncome: number;
  carbonTaxIncome: number;
  utilitiesCost: number;
  servicesCost: number;
  roadsCost: number;
  patrolsCost: number;
  decreesCost: number;
  loanPayments: number;
  totalIncome: number;
  totalExpense: number;
  netPerTick: number;
  netPerDay: number;
}

export interface CityMetrics {
  treasury: number; // starts at 150.0 M€
  population: number;
  jobsCommercial: number;
  jobsIndustrial: number;
  unemploymentRate: number;
  happiness: number;
  crimeIndex: number;
  activeProtests: number;
  traffickingFoci: number;
  metalExtractedTotal: number;
  tourismVisitors: number;
  tourismAppeal: number; // 0..100
  exportIncome: number; // M€/tick from factories, mines, seaport & airport
  seaportCount: number;
  airportCount: number;
  busStopCount: number;
  busLineCount: number;
  busPassengers: number;
  trafficFlow: number;
  powerProduced: number;
  powerConsumed: number;
  waterProduced: number;
  waterConsumed: number;
  wasteCapacity: number;
  wasteGenerated: number;
  goodsProduced: number;
  goodsDemanded: number;
  demandR: number;
  demandC: number;
  demandI: number;
  avgLandValue: number;
  avgPollution: number;
  avgSecurity: number;
  day: number;
  hour: number;
  tickCount: number;
  economy: EconomyBreakdown;
}

export interface BuildingDefinition {
  id: BuildingType;
  name: string;
  shortDesc: string;
  cost: number; // in M€
  upkeep: number; // in M€/tick
  powerUse: number;
  powerProd: number;
  waterUse: number;
  waterProd: number;
  pollution: number;
  radius: number;
  category: ToolCategory;
  shortcut?: string;
}

export const BUILDING_DEFS: Record<BuildingType, BuildingDefinition> = {
  none: {
    id: 'none',
    name: 'Terrain libre',
    shortDesc: 'Parcelle constructible',
    cost: 0,
    upkeep: 0,
    powerUse: 0,
    powerProd: 0,
    waterUse: 0,
    waterProd: 0,
    pollution: 0,
    radius: 0,
    category: 'inspect',
  },
  highway: {
    id: 'highway',
    name: 'Autoroute Régionale',
    shortDesc: 'Connexion extérieure principale',
    cost: 0,
    upkeep: 0,
    powerUse: 0,
    powerProd: 0,
    waterUse: 0,
    waterProd: 0,
    pollution: 2,
    radius: 0,
    category: 'roads',
  },
  road: {
    id: 'road',
    name: 'Route / Pont Automatique',
    shortDesc: 'Relie la ville · Pont automatique au-dessus de l’eau',
    cost: 0.5,
    upkeep: 0.015,
    powerUse: 0,
    powerProd: 0,
    waterUse: 0,
    waterProd: 0,
    pollution: 1,
    radius: 0,
    category: 'roads',
    shortcut: '1',
  },
  residential: {
    id: 'residential',
    name: 'Zone Résidentielle (R)',
    shortDesc: 'Loge les citoyens · Évolue du Niv. 1 au Gratte-ciel Niv. 6',
    cost: 1.2,
    upkeep: 0,
    powerUse: 3,
    powerProd: 0,
    waterUse: 3,
    waterProd: 0,
    pollution: 0,
    radius: 0,
    category: 'zones',
    shortcut: '2',
  },
  commercial: {
    id: 'commercial',
    name: 'Zone Commerciale (C)',
    shortDesc: 'Tours d’affaires & commerces (Niv. 1 à 6)',
    cost: 1.8,
    upkeep: 0,
    powerUse: 5,
    powerProd: 0,
    waterUse: 3,
    waterProd: 0,
    pollution: 1,
    radius: 0,
    category: 'zones',
    shortcut: '3',
  },
  industrial: {
    id: 'industrial',
    name: 'Zone Industrielle (I)',
    shortDesc: 'Exportation manufacturière · Niv. 1 à 6',
    cost: 2.2,
    upkeep: 0,
    powerUse: 9,
    powerProd: 0,
    waterUse: 5,
    waterProd: 0,
    pollution: 18,
    radius: 4,
    category: 'zones',
    shortcut: '4',
  },
  metal_mine: {
    id: 'metal_mine',
    name: 'Mine & Fonderie de Métaux',
    shortDesc: 'Sur gisement uniquement · Exportations massives, stock fini',
    cost: 35.0,
    upkeep: 0.55,
    powerUse: 24,
    powerProd: 0,
    waterUse: 12,
    waterProd: 0,
    pollution: 40,
    radius: 6,
    category: 'industry',
    shortcut: 'M',
  },
  hightech_factory: {
    id: 'hightech_factory',
    name: 'Usine High-Tech Export',
    shortDesc: 'Transforme les métaux en exportations à haute marge',
    cost: 28.0,
    upkeep: 0.4,
    powerUse: 18,
    powerProd: 0,
    waterUse: 8,
    waterProd: 0,
    pollution: 5,
    radius: 3,
    category: 'industry',
    shortcut: 'T',
  },
  seaport: {
    id: 'seaport',
    name: 'Port Maritime',
    shortDesc: 'Sur la côte · Navires cargo, +35% export & tourisme maritime',
    cost: 42.0,
    upkeep: 0.65,
    powerUse: 16,
    powerProd: 0,
    waterUse: 8,
    waterProd: 0,
    pollution: 10,
    radius: 7,
    category: 'transport',
    shortcut: 'P',
  },
  airport: {
    id: 'airport',
    name: 'Aéroport International',
    shortDesc: 'Piste, avions 3D & terminal · Afflux massif de touristes & prestige',
    cost: 68.0,
    upkeep: 1.05,
    powerUse: 26,
    powerProd: 0,
    waterUse: 12,
    waterProd: 0,
    pollution: 16,
    radius: 9,
    category: 'transport',
    shortcut: 'I',
  },
  monument: {
    id: 'monument',
    name: 'Monument Emblématique',
    shortDesc: 'Attire des milliers de touristes · Chute si crime ou pollution',
    cost: 32.0,
    upkeep: 0.45,
    powerUse: 8,
    powerProd: 0,
    waterUse: 4,
    waterProd: 0,
    pollution: 0,
    radius: 8,
    category: 'tourism',
    shortcut: 'K',
  },
  luxury_hotel: {
    id: 'luxury_hotel',
    name: 'Hôtel de Luxe 5★',
    shortDesc: 'Haute rentabilité touristique près de la mer ou des sommets',
    cost: 22.0,
    upkeep: 0.32,
    powerUse: 11,
    powerProd: 0,
    waterUse: 8,
    waterProd: 0,
    pollution: 0,
    radius: 6,
    category: 'tourism',
    shortcut: 'H',
  },
  scenic_park: {
    id: 'scenic_park',
    name: 'Parc Panoramique',
    shortDesc: 'Belvédère naturel · Bonus littoral/montagne & dépolluant',
    cost: 9.5,
    upkeep: 0.14,
    powerUse: 2,
    powerProd: 0,
    waterUse: 2,
    waterProd: 0,
    pollution: -18,
    radius: 6,
    category: 'tourism',
    shortcut: 'V',
  },
  power_coal: {
    id: 'power_coal',
    name: 'Centrale à Charbon',
    shortDesc: '+145 MW · Puissante mais polluante',
    cost: 30.0,
    upkeep: 0.48,
    powerUse: 0,
    powerProd: 145,
    waterUse: 8,
    waterProd: 0,
    pollution: 44,
    radius: 10,
    category: 'utilities',
    shortcut: '5',
  },
  power_solar: {
    id: 'power_solar',
    name: 'Centrale Solaire',
    shortDesc: '+110 MW · Énergie 100% propre & zéro pollution',
    cost: 45.0,
    upkeep: 0.3,
    powerUse: 0,
    powerProd: 110,
    waterUse: 1,
    waterProd: 0,
    pollution: 0,
    radius: 10,
    category: 'utilities',
    shortcut: '6',
  },
  water_tower: {
    id: 'water_tower',
    name: "Château d'Eau",
    shortDesc: '+150 m³ · Bonus +30% près de la mer ou de la rivière',
    cost: 8.5,
    upkeep: 0.16,
    powerUse: 6,
    powerProd: 0,
    waterUse: 0,
    waterProd: 150,
    pollution: 0,
    radius: 10,
    category: 'utilities',
    shortcut: '7',
  },
  park: {
    id: 'park',
    name: 'Parc Urbain',
    shortDesc: '+Valeur foncière & absorbe la pollution (rayon 5)',
    cost: 2.5,
    upkeep: 0.07,
    powerUse: 1,
    powerProd: 0,
    waterUse: 2,
    waterProd: 0,
    pollution: -14,
    radius: 5,
    category: 'services',
    shortcut: '8',
  },
  police: {
    id: 'police',
    name: 'Commissariat',
    shortDesc: 'Sécurité de quartier & baisse criminalité (rayon 9)',
    cost: 18.0,
    upkeep: 0.36,
    powerUse: 6,
    powerProd: 0,
    waterUse: 3,
    waterProd: 0,
    pollution: 0,
    radius: 9,
    category: 'services',
    shortcut: '9',
  },
  police_hq: {
    id: 'police_hq',
    name: "QG d'Intervention",
    shortDesc: 'Couverture métropolitaine & démantèlement trafics (rayon 15)',
    cost: 38.0,
    upkeep: 0.72,
    powerUse: 14,
    powerProd: 0,
    waterUse: 5,
    waterProd: 0,
    pollution: 0,
    radius: 15,
    category: 'services',
    shortcut: 'G',
  },
  hospital: {
    id: 'hospital',
    name: 'Hôpital Métropolitain',
    shortDesc: 'Santé, espérance de vie & soin urbain (rayon 10)',
    cost: 18.0,
    upkeep: 0.42,
    powerUse: 10,
    powerProd: 0,
    waterUse: 8,
    waterProd: 0,
    pollution: 0,
    radius: 10,
    category: 'services',
    shortcut: '0',
  },
  waste: {
    id: 'waste',
    name: 'Déchetterie & Tri',
    shortDesc: 'Collecte des ordures dans un rayon de 12 cases',
    cost: 12.0,
    upkeep: 0.24,
    powerUse: 5,
    powerProd: 0,
    waterUse: 3,
    waterProd: 0,
    pollution: 14,
    radius: 12,
    category: 'services',
    shortcut: 'O',
  },
};

export interface SavePayload {
  version: number;
  seed: number;
  grid: TileData[][];
  metrics: CityMetrics;
  policies: PoliciesState;
  mayor?: MayorState;
  savedAt: string;
}

export interface VehicleRoadNode {
  x: number;
  z: number;
}
