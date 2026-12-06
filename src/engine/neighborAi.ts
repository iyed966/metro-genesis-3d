import {
  BuildingType,
  COUNTER_INTEL_COST,
  CityMetrics,
  GRID_SIZE,
  MayorState,
  NeighborCityState,
  PoliciesState,
  TAKEOVER_COST,
  TICKS_PER_DAY,
  TileData,
} from '../types/game';
import { formatMillions } from '../utils/format';

const DIRS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function inBounds(x: number, z: number): boolean {
  return x >= 0 && x < GRID_SIZE && z >= 0 && z < GRID_SIZE;
}

function isRailCapable(t: TileData): boolean {
  return (
    t.building === 'rail' ||
    t.building === 'train_station' ||
    t.building === 'freight_station' ||
    Boolean(t.hasRail)
  );
}

export function getBorderCrossingCoords(): { x: number; z: number }[] {
  return [
    { x: 34, z: 13 },
    { x: 36, z: 13 },
    { x: 26, z: 13 },
    { x: 20, z: 10 },
  ];
}

export function computePlayerMilitaryPower(
  grid: TileData[][],
  metrics: CityMetrics,
  policies: PoliciesState,
): { playerPower: number; policeHqCount: number; patrolCount: number } {
  let policeHqCount = 0;
  let patrolCount = 0;
  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const t = grid[x][z];
      if (t.owner === 'neighbor') continue;
      if (t.patrolAssigned) patrolCount++;
      if (t.building === 'police_hq' && t.active !== false && t.roadConnected && t.isAnchor !== false) {
        policeHqCount++;
      }
    }
  }
  const secBudgetBonus = (policies.securityBudget - 100) * 0.25;
  const firmBonus = policies.policeApproach === 'firm' ? 14 : 0;
  const pactPenalty = policies.gangPact ? -22 : 0;
  const popBonus = Math.min(24, metrics.population * 0.04);

  const playerPower = Math.max(
    5,
    Math.round(
      14 +
        metrics.policeCount * 15 +
        policeHqCount * 16 +
        Math.min(18, patrolCount * 3) +
        metrics.avgSecurity * 0.28 +
        popBonus +
        secBudgetBonus +
        firmBonus +
        pactPenalty,
    ),
  );
  return { playerPower, policeHqCount, patrolCount };
}

export function computeTakeoverAssessment(
  grid: TileData[][],
  metrics: CityMetrics,
  policies: PoliciesState,
  neighbor: NeighborCityState,
): {
  canLaunch: boolean;
  reason?: string;
  playerPower: number;
  neighborPower: number;
  winChance: number;
} {
  const { playerPower } = computePlayerMilitaryPower(grid, metrics, policies);
  const outpostBonus = neighbor.mountainOutposts * 4;
  const neighborPower = Math.max(20, Math.round(neighbor.security * 1.15 + 12 + outpostBonus));
  const ratio = playerPower / (playerPower + neighborPower);
  const winChance = Math.max(12, Math.min(94, Math.round(ratio * 100)));

  if (neighbor.stance === 'annexed') {
    return { canLaunch: false, reason: 'Territoire déjà annexé', playerPower, neighborPower, winChance };
  }
  if (neighbor.stance === 'war' && neighbor.battleTicks > 0) {
    return { canLaunch: false, reason: 'Assaut blindé déjà en cours', playerPower, neighborPower, winChance };
  }
  if (metrics.policeCount < 1) {
    return {
      canLaunch: false,
      reason: 'Construisez au moins 1 Commissariat ou QG pour mobiliser des forces',
      playerPower,
      neighborPower,
      winChance,
    };
  }
  if (metrics.treasury < TAKEOVER_COST) {
    return {
      canLaunch: false,
      reason: `Fonds insuffisants (${formatMillions(TAKEOVER_COST)} requis)`,
      playerPower,
      neighborPower,
      winChance,
    };
  }
  return { canLaunch: true, playerPower, neighborPower, winChance };
}

export function launchMilitaryTakeover(
  grid: TileData[][],
  metrics: CityMetrics,
  policies: PoliciesState,
  neighbor: NeighborCityState,
): { ok: boolean; reason?: string } {
  const check = computeTakeoverAssessment(grid, metrics, policies, neighbor);
  if (!check.canLaunch) {
    return { ok: false, reason: check.reason };
  }
  metrics.treasury = Number((metrics.treasury - TAKEOVER_COST).toFixed(2));
  neighbor.stance = 'war';
  neighbor.relation = 0;
  neighbor.battleTicks = 12;
  neighbor.battlePowerPlayer = check.playerPower;
  neighbor.battlePowerNeighbor = check.neighborPower;
  neighbor.tradeIncomePerDay = 0;
  neighbor.ultimatumPending = null;
  neighbor.sabotageTicks = 0;
  neighbor.spyActiveTicks = 0;
  return { ok: true };
}

export function applyDiplomaticCooperation(
  neighbor: NeighborCityState,
  metrics: CityMetrics,
): { ok: boolean; reason?: string } {
  if (neighbor.stance === 'annexed') {
    return { ok: false, reason: 'Territoire déjà intégré à votre métropole' };
  }
  if (neighbor.stance === 'war') {
    return { ok: false, reason: 'Impossible pendant les combats frontaliers' };
  }
  const accordCost = 6.0;
  if (metrics.treasury < accordCost) {
    return { ok: false, reason: `Fonds insuffisants (${formatMillions(accordCost)} requis)` };
  }
  metrics.treasury = Number((metrics.treasury - accordCost).toFixed(2));
  neighbor.relation = Math.min(100, neighbor.relation + 22);
  neighbor.customsTariff = 4;
  neighbor.sabotageTicks = 0;
  neighbor.spyActiveTicks = 0;
  neighbor.ultimatumPending = null;
  neighbor.lastHarassmentMsg = null;
  if (neighbor.relation >= 42) {
    neighbor.stance = 'trade';
  } else {
    neighbor.stance = 'neutral';
  }
  return { ok: true };
}

export function applyDiplomaticSanctions(neighbor: NeighborCityState): { ok: boolean; reason?: string } {
  if (neighbor.stance === 'annexed') {
    return { ok: false, reason: 'Territoire déjà intégré à votre métropole' };
  }
  if (neighbor.stance === 'war') {
    return { ok: false, reason: 'Conflit armé déjà engagé' };
  }
  neighbor.relation = Math.max(0, neighbor.relation - 24);
  neighbor.customsTariff = 26;
  neighbor.stance = neighbor.relation < 26 ? 'blockade' : 'tension';
  return { ok: true };
}

export function resolveUltimatum(
  neighbor: NeighborCityState,
  metrics: CityMetrics,
  accept: boolean,
): { ok: boolean; message: string } {
  const ult = neighbor.ultimatumPending;
  if (!ult) {
    return { ok: false, message: 'Aucun ultimatum actif.' };
  }
  if (accept) {
    if (metrics.treasury < ult.amount) {
      return { ok: false, message: `Fonds insuffisants (${formatMillions(ult.amount)} requis).` };
    }
    metrics.treasury = Number((metrics.treasury - ult.amount).toFixed(2));
    neighbor.treasury = Number((neighbor.treasury + ult.amount).toFixed(2));
    neighbor.relation = Math.min(72, neighbor.relation + 16);
    neighbor.customsTariff = Math.max(6, neighbor.customsTariff - 6);
    neighbor.sabotageTicks = 0;
    neighbor.spyActiveTicks = 0;
    neighbor.ultimatumPending = null;
    neighbor.lastHarassmentMsg = 'Tribut réglé : apaisement temporaire à la frontière.';
    if (neighbor.relation >= 42) neighbor.stance = 'neutral';
    return { ok: true, message: `Tribut de ${formatMillions(ult.amount)} versé à ${neighbor.name}.` };
  } else {
    neighbor.ultimatumPending = null;
    neighbor.relation = Math.max(0, neighbor.relation - 14);
    neighbor.customsTariff = Math.min(34, neighbor.customsTariff + 8);
    neighbor.sabotageTicks = Math.max(neighbor.sabotageTicks, 14);
    neighbor.stance = neighbor.relation < 22 ? 'blockade' : 'tension';
    neighbor.lastHarassmentMsg = 'Ultimatum rejeté : Valmont riposte par des droits de douane et du sabotage !';
    return { ok: true, message: `Ultimatum rejeté ! ${neighbor.name} durcit le blocus douanier.` };
  }
}

export function launchCounterIntelligence(
  grid: TileData[][],
  metrics: CityMetrics,
  policies: PoliciesState,
  neighbor: NeighborCityState,
): { ok: boolean; message: string } {
  if (neighbor.stance === 'annexed') {
    return { ok: false, message: 'Territoire déjà annexé.' };
  }
  if (metrics.policeCount < 1) {
    return { ok: false, message: 'Construisez au moins 1 Commissariat ou QG pour mener le contre-espionnage.' };
  }
  if (neighbor.counterIntelCooldown > 0) {
    return {
      ok: false,
      message: `Cellule de contre-espionnage en réorganisation (${neighbor.counterIntelCooldown} ticks).`,
    };
  }
  if (metrics.treasury < COUNTER_INTEL_COST) {
    return { ok: false, message: `Fonds insuffisants (${formatMillions(COUNTER_INTEL_COST)} requis).` };
  }

  metrics.treasury = Number((metrics.treasury - COUNTER_INTEL_COST).toFixed(2));
  neighbor.sabotageTicks = 0;
  neighbor.spyActiveTicks = 0;
  neighbor.ultimatumPending = null;
  neighbor.counterIntelCooldown = 28;
  neighbor.customsTariff = Math.max(6, neighbor.customsTariff - 6);
  neighbor.security = Math.max(30, neighbor.security - 5);
  neighbor.lastHarassmentMsg =
    'Contre-espionnage réussi : réseaux de sabotage et agents adverses neutralisés à la frontière !';

  // Neutralize spy-planted crimes/protests in the northern border belt
  const maxClear = policies.policeApproach === 'firm' ? 6 : 4;
  let cleared = 0;
  for (let x = 16; x < GRID_SIZE && cleared < maxClear; x++) {
    for (let z = 14; z <= 23 && cleared < maxClear; z++) {
      const t = grid[x][z];
      if (t.owner === 'player' && (t.hasProtest || t.hasTrafficking || (t.crimeType && t.crimeType !== 'none'))) {
        t.hasProtest = false;
        t.hasTrafficking = false;
        t.crimeType = 'none';
        t.crimeTimer = 0;
        cleared++;
      }
    }
  }

  return {
    ok: true,
    message: `Riposte de contre-espionnage lancée (-${formatMillions(COUNTER_INTEL_COST)}) : sabotage stoppé et ${cleared} foyer(s) frontalier(s) démantelé(s) !`,
  };
}

function isMountainPlot(t: TileData): boolean {
  return t.terrain === 'mountain' || t.terrain === 'hill' || t.elevation >= 0.95;
}

function isNearWater(grid: TileData[][], x: number, z: number): boolean {
  for (let ox = -2; ox <= 2; ox++) {
    for (let oz = -2; oz <= 2; oz++) {
      const nt = grid[x + ox]?.[z + oz];
      if (nt && (nt.terrain === 'water' || nt.elevation < 0.05)) return true;
    }
  }
  return false;
}

function growNeighborCity(
  grid: TileData[][],
  neighbor: NeighborCityState,
  metrics: CityMetrics,
): void {
  const flatPlots: TileData[] = [];
  const mountainPlots: TileData[] = [];
  const roadExpandCandidates: TileData[] = [];
  const metalDeposits: TileData[] = [];
  const existingRoads: TileData[] = [];

  let neighborRes = 0;
  let neighborCom = 0;
  let neighborInd = 0;
  let neighborPolice = 0;
  let neighborPower = 0;
  let neighborWater = 0;
  let neighborTourism = 0;
  let neighborOutposts = 0;
  let neighborPop = 0;

  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const t = grid[x][z];
      const inMountainClaimZone =
        t.owner === 'player' && t.building === 'none' && x >= 22 && x <= 44 && z <= 1 && t.elevation >= 0.3;

      if (t.owner !== 'neighbor' && !inMountainClaimZone) continue;

      if (t.owner === 'neighbor') {
        if (t.building === 'road') existingRoads.push(t);
        if (t.building === 'residential' || t.building === 'mountain_chalet') {
          if (t.building === 'mountain_chalet') {
            neighborOutposts++;
            neighborTourism++;
          }
          neighborRes++;
          if (t.building === 'residential' && t.level < 4 && neighbor.treasury > 18 && Math.random() < 0.09) {
            t.level++;
            t.maxOccupants = Math.round(8 * Math.pow(1.96, t.level - 1));
            t.occupants = Math.round(t.maxOccupants * 0.9);
            neighbor.treasury -= 2.0;
          }
          neighborPop += t.occupants;
        } else if (t.building === 'commercial') {
          neighborCom++;
          if (t.level < 4 && neighbor.treasury > 20 && Math.random() < 0.08) {
            t.level++;
            t.maxOccupants = Math.round(10 * Math.pow(1.74, t.level - 1));
            t.occupants = Math.round(t.maxOccupants * 0.85);
            neighbor.treasury -= 2.2;
          }
        } else if (t.building === 'industrial' || t.building === 'metal_mine') {
          neighborInd++;
          if (t.building === 'metal_mine' && isMountainPlot(t)) neighborOutposts++;
        } else if (t.building === 'police' || t.building === 'police_hq') {
          neighborPolice++;
        } else if (t.building === 'border_outpost') {
          neighborPolice++;
          neighborOutposts++;
        } else if (t.building === 'power_solar' || t.building === 'power_coal') {
          neighborPower++;
        } else if (t.building === 'water_tower') {
          neighborWater++;
        } else if (t.building === 'hydro_dam') {
          neighborPower++;
          neighborWater++;
          neighborOutposts++;
        } else if (t.building === 'luxury_hotel' || t.building === 'park' || t.building === 'scenic_park') {
          neighborTourism++;
        }
      }

      if (t.building === 'none' && t.elevation >= 0.05) {
        let hasRoadAdj = false;
        for (const [dx, dz] of DIRS) {
          const nt = grid[x + dx]?.[z + dz];
          if (nt && nt.owner === 'neighbor' && nt.building === 'road') {
            hasRoadAdj = true;
            break;
          }
        }
        if (hasRoadAdj) {
          if (t.terrain === 'metal' && t.metalStock > 0) {
            metalDeposits.push(t);
          } else if (isMountainPlot(t) || z <= 3) {
            mountainPlots.push(t);
          } else {
            flatPlots.push(t);
          }
          // Candidate for extending switchback roads into mountains (North / East alpine ridges)
          if (z <= 4 && (z >= 1 || neighbor.treasury > 34)) {
            roadExpandCandidates.push(t);
          }
        }
      }
    }
  }

  // Step A: Extend switchback mountain roads toward northern peaks & metal deposit [42, 3]
  if (
    neighbor.treasury >= 24 &&
    existingRoads.length < 48 &&
    roadExpandCandidates.length > 0 &&
    (mountainPlots.length < 4 || Math.random() < 0.42)
  ) {
    // Prefer climbing northward or toward the mountain mine [42, 3]
    roadExpandCandidates.sort((a, b) => {
      const scoreA = (4 - a.z) * 2.5 - Math.abs(a.x - 42) * 0.15 + (a.terrain === 'mountain' ? 1.5 : 0);
      const scoreB = (4 - b.z) * 2.5 - Math.abs(b.x - 42) * 0.15 + (b.terrain === 'mountain' ? 1.5 : 0);
      return scoreB - scoreA;
    });
    const pickRoad = roadExpandCandidates[0];
    if (pickRoad && pickRoad.terrain !== 'metal') {
      pickRoad.owner = 'neighbor';
      pickRoad.isBorder = false;
      pickRoad.hasTree = false;
      pickRoad.building = 'road';
      pickRoad.level = 1;
      pickRoad.active = true;
      pickRoad.localBudget = 100;
      neighbor.treasury -= 1.2;
    }
  }

  // Step B: Need-driven AI planner (Housing, Jobs, Energy/Dam, Security, Mountain Tourism)
  if (neighbor.treasury >= 22) {
    const needSecurity =
      neighbor.security < 60 ||
      neighbor.stance === 'tension' ||
      neighbor.stance === 'blockade' ||
      neighborOutposts < 2;
    const needHydroOrUtility = neighborPower < 1 + Math.floor(neighborRes / 5) || neighborWater < 1 + Math.floor(neighborRes / 6);
    const needJobs = neighborCom + neighborInd < Math.max(4, Math.floor(neighborRes * 0.9));
    const needTourism = neighborTourism < 3 || metrics.tourismVisitors > 150;

    let chosenPlot: TileData | undefined;
    let choice: BuildingType = 'residential';

    if (metalDeposits.length > 0 && neighbor.treasury >= 28) {
      chosenPlot = metalDeposits[0];
      choice = 'metal_mine';
    } else if (needHydroOrUtility && mountainPlots.length > 0 && neighbor.treasury >= 28) {
      // Pick high elevation or near-water gorge tile for hydroelectric dam
      const hydroSpots = [...mountainPlots, ...flatPlots].filter(
        (p) => p.elevation >= 0.75 || isNearWater(grid, p.x, p.z),
      );
      chosenPlot = hydroSpots[0] ?? mountainPlots[0];
      choice = 'hydro_dam';
    } else if (needSecurity && neighbor.treasury >= 26) {
      // Place border_outpost near border (z >= 10) or mountain overlook
      const outpostCandidates = [...flatPlots, ...mountainPlots].sort((a, b) => b.z - a.z);
      chosenPlot = outpostCandidates[0];
      choice = chosenPlot && (chosenPlot.z >= 9 || isMountainPlot(chosenPlot)) ? 'border_outpost' : 'police';
    } else if (needTourism && mountainPlots.length > 0 && Math.random() < 0.65) {
      chosenPlot = mountainPlots[Math.floor(Math.random() * mountainPlots.length)];
      choice = 'mountain_chalet';
    } else if (needJobs && flatPlots.length > 0) {
      chosenPlot = flatPlots[Math.floor(Math.random() * flatPlots.length)];
      choice = neighborCom <= neighborInd ? 'commercial' : 'industrial';
    } else if (mountainPlots.length > 0 && Math.random() < 0.62) {
      chosenPlot = mountainPlots[Math.floor(Math.random() * mountainPlots.length)];
      choice = 'mountain_chalet';
    } else if (flatPlots.length > 0) {
      chosenPlot = flatPlots[Math.floor(Math.random() * flatPlots.length)];
      choice = Math.random() < 0.72 ? 'residential' : 'park';
    }

    if (chosenPlot) {
      chosenPlot.owner = 'neighbor';
      chosenPlot.isBorder = false;
      chosenPlot.hasTree = false;
      chosenPlot.building = choice;
      chosenPlot.level = 1;
      chosenPlot.active = true;
      chosenPlot.localBudget = 100;

      if (choice === 'residential') {
        chosenPlot.maxOccupants = 8;
        chosenPlot.occupants = 7;
        neighbor.treasury -= 2.4;
      } else if (choice === 'mountain_chalet') {
        chosenPlot.maxOccupants = 12;
        chosenPlot.occupants = 10;
        neighbor.treasury -= 4.5;
        neighborOutposts++;
      } else if (choice === 'commercial' || choice === 'industrial') {
        chosenPlot.maxOccupants = 10;
        chosenPlot.occupants = 8;
        neighbor.treasury -= 3.0;
      } else if (choice === 'metal_mine') {
        chosenPlot.maxOccupants = 26;
        chosenPlot.occupants = 24;
        neighbor.treasury -= 10.0;
        neighborOutposts++;
      } else if (choice === 'hydro_dam') {
        neighbor.treasury -= 12.0;
        neighborOutposts++;
      } else if (choice === 'border_outpost' || choice === 'police') {
        neighbor.treasury -= 11.0;
        neighbor.security = Math.min(96, neighbor.security + 7);
        if (choice === 'border_outpost') neighborOutposts++;
      } else {
        neighbor.treasury -= 2.0;
      }
      neighborPop += chosenPlot.occupants;
    }
  }

  neighbor.mountainOutposts = Math.max(1, neighborOutposts);
  neighbor.population = Math.max(60, neighborPop);
  neighbor.treasury = Number(
    Math.min(
      520,
      neighbor.treasury +
        0.42 +
        neighbor.population * 0.0045 +
        neighborOutposts * 0.14 +
        (neighbor.stance === 'trade' ? 0.38 : 0),
    ).toFixed(2),
  );
  if (neighbor.stance === 'tension' || neighbor.stance === 'blockade') {
    neighbor.security = Math.min(95, Number((neighbor.security + 0.45).toFixed(1)));
  } else {
    neighbor.security = Math.max(38, Math.min(88, 40 + neighborPolice * 10 + neighborOutposts * 3));
  }
}

function plantSpyIncidentNearBorder(grid: TileData[][]): boolean {
  const candidates: TileData[] = [];
  for (let x = 16; x < GRID_SIZE - 2; x++) {
    for (let z = 14; z <= 23; z++) {
      const t = grid[x][z];
      if (t.owner !== 'player') continue;
      if (t.building === 'road' && !t.hasProtest && !t.patrolAssigned) {
        candidates.push(t);
      } else if (
        (t.building === 'residential' || t.building === 'commercial' || t.building === 'industrial') &&
        t.isAnchor !== false &&
        !t.hasTrafficking &&
        !t.patrolAssigned
      ) {
        candidates.push(t);
      }
    }
  }
  if (candidates.length === 0) return false;
  const pick = candidates[Math.floor(Math.random() * candidates.length)];
  if (pick.building === 'road') {
    pick.hasProtest = true;
    pick.crimeType = 'riot';
    pick.crimeTimer = 14;
  } else {
    pick.hasTrafficking = true;
    pick.crimeType = 'trafficking';
    pick.crimeTimer = 14;
  }
  return true;
}

export function tickNeighborAi(
  grid: TileData[][],
  metrics: CityMetrics,
  policies: PoliciesState,
  mayor: MayorState | null,
  neighbor: NeighborCityState,
  advanceClock: boolean,
): { battleEnded: 'none' | 'victory' | 'defeat'; tradePerTick: number; harassmentEvent: string | null } {
  let harassmentEvent: string | null = null;

  if (neighbor.stance === 'annexed') {
    neighbor.roadLinked = true;
    neighbor.railLinked = metrics.railCount > 0;
    neighbor.seaLinked = metrics.seaportCount > 0;
    neighbor.tradeIncomePerDay = 0;
    neighbor.sabotageTicks = 0;
    neighbor.spyActiveTicks = 0;
    neighbor.ultimatumPending = null;
    if (advanceClock && neighbor.resistanceTicks > 0) {
      neighbor.resistanceTicks = Math.max(0, neighbor.resistanceTicks - 1);
    }
    return { battleEnded: 'none', tradePerTick: 0, harassmentEvent: null };
  }

  // Detect active cross-border infrastructure links
  const borderRoad = grid[34]?.[13];
  const southRoad = grid[34]?.[17];
  const roadLinked = Boolean(
    borderRoad &&
      (borderRoad.building === 'road' || borderRoad.building === 'highway') &&
      southRoad &&
      southRoad.roadConnected,
  );

  let railLinked = false;
  for (let x = 35; x <= 37; x++) {
    const rTile = grid[x]?.[14];
    const bTile = grid[x]?.[13];
    if (rTile && bTile && isRailCapable(rTile) && isRailCapable(bTile)) {
      railLinked = true;
      break;
    }
  }
  if (!railLinked) {
    for (let x = 20; x <= 44; x++) {
      if (isRailCapable(grid[x][14]) && isRailCapable(grid[x][13]) && isRailCapable(grid[x][12])) {
        railLinked = true;
        break;
      }
    }
  }

  const seaLinked = metrics.seaportCount > 0;
  neighbor.roadLinked = roadLinked;
  neighbor.railLinked = railLinked && neighbor.sabotageTicks === 0;
  neighbor.seaLinked = seaLinked;

  // Handle active war / 3D armored battle resolution
  if (neighbor.stance === 'war') {
    if (advanceClock && neighbor.battleTicks > 0) {
      neighbor.battleTicks -= 1;
      const { playerPower } = computePlayerMilitaryPower(grid, metrics, policies);
      neighbor.battlePowerPlayer = playerPower;
      neighbor.battlePowerNeighbor = Math.max(
        20,
        Math.round(neighbor.security * 1.15 + 12 + neighbor.mountainOutposts * 4),
      );

      if (neighbor.battleTicks <= 0) {
        const winScore = playerPower * (0.85 + Math.random() * 0.35);
        if (winScore >= neighbor.battlePowerNeighbor) {
          neighbor.stance = 'annexed';
          neighbor.lastOutcome = 'victory';
          neighbor.resistanceTicks = 28;
          const loot = Number(Math.max(25, neighbor.treasury * 0.65).toFixed(2));
          metrics.treasury = Number((metrics.treasury + loot).toFixed(2));
          neighbor.treasury = 0;

          let protestLeft = 6;
          for (let x = 0; x < GRID_SIZE; x++) {
            for (let z = 0; z < GRID_SIZE; z++) {
              const t = grid[x][z];
              if (t.owner === 'neighbor') {
                t.owner = 'player';
                if (
                  protestLeft > 0 &&
                  (t.building === 'road' || t.building === 'residential') &&
                  Math.random() < 0.25
                ) {
                  t.hasProtest = true;
                  protestLeft--;
                }
              }
              if (t.isBorder) {
                t.isBorder = false;
              }
            }
          }
          return { battleEnded: 'victory', tradePerTick: 0, harassmentEvent: null };
        } else {
          neighbor.stance = 'blockade';
          neighbor.lastOutcome = 'defeat';
          neighbor.relation = 10;
          metrics.treasury = Number((metrics.treasury - 26.0).toFixed(2));
          if (mayor) {
            mayor.approval = Math.max(5, mayor.approval - 14);
          }
          let unrest = 3;
          for (let x = 22; x < 42 && unrest > 0; x++) {
            for (let z = 18; z < 32 && unrest > 0; z++) {
              const t = grid[x][z];
              if (t.building === 'road' && !t.hasProtest && Math.random() < 0.2) {
                t.hasProtest = true;
                unrest--;
              }
            }
          }
          return { battleEnded: 'defeat', tradePerTick: 0, harassmentEvent: null };
        }
      }
    }
    neighbor.tradeIncomePerDay = 0;
    return { battleEnded: 'none', tradePerTick: 0, harassmentEvent: null };
  }

  // Diplomatic drift, autonomous mountain/city growth & active strategic harassment
  if (advanceClock) {
    if (neighbor.sabotageTicks > 0) neighbor.sabotageTicks = Math.max(0, neighbor.sabotageTicks - 1);
    if (neighbor.spyActiveTicks > 0) neighbor.spyActiveTicks = Math.max(0, neighbor.spyActiveTicks - 1);
    if (neighbor.counterIntelCooldown > 0) {
      neighbor.counterIntelCooldown = Math.max(0, neighbor.counterIntelCooldown - 1);
    }

    if (neighbor.ultimatumPending) {
      neighbor.ultimatumPending.ticksLeft -= 1;
      if (neighbor.ultimatumPending.ticksLeft <= 0) {
        neighbor.ultimatumPending = null;
        neighbor.relation = Math.max(0, neighbor.relation - 12);
        neighbor.customsTariff = Math.min(34, neighbor.customsTariff + 8);
        neighbor.sabotageTicks = Math.max(neighbor.sabotageTicks, 14);
        harassmentEvent = `Ultimatum expiré : ${neighbor.name} déclenche un sabotage frontalier et relève ses taxes douanières !`;
        neighbor.lastHarassmentMsg = harassmentEvent;
      }
    }

    if (metrics.tickCount % 4 === 0) {
      growNeighborCity(grid, neighbor, metrics);
    }

    let drift = 0;
    if (roadLinked) drift += 0.1;
    if (railLinked && neighbor.sabotageTicks === 0) drift += 0.2;
    if (seaLinked) drift += 0.12;
    if (policies.gangPact) drift -= 0.72;
    if (metrics.avgPollution > 28) drift -= 0.35;
    if (neighbor.customsTariff > 18) drift -= 0.42;
    else if (neighbor.customsTariff <= 8) drift += 0.14;
    // Economic / tourist rivalry pressure when player booms fast
    if (metrics.tourismVisitors > 260 && neighbor.relation < 72) drift -= 0.14;

    neighbor.relation = Math.max(0, Math.min(100, Number((neighbor.relation + drift).toFixed(1))));

    // Active Strategic Harassment when hostiles / rivals / superior neighbor force
    const strongRivalry =
      metrics.tourismVisitors >= 240 ||
      metrics.exportIncome >= 2.3 ||
      neighbor.security > metrics.avgSecurity + 8;

    if (
      neighbor.counterIntelCooldown === 0 &&
      metrics.tickCount % 7 === 0 &&
      metrics.population >= 30 &&
      (neighbor.relation < 52 || (strongRivalry && neighbor.relation < 66))
    ) {
      const hostility = neighbor.relation < 26 ? 0.34 : neighbor.relation < 45 ? 0.24 : 0.14;
      if (Math.random() < hostility) {
        const roll = Math.random();
        if (!neighbor.ultimatumPending && neighbor.relation < 46 && roll < 0.3) {
          const amount = Number(Math.max(8, Math.min(26, 9 + metrics.treasury * 0.08)).toFixed(1));
          neighbor.ultimatumPending = {
            amount,
            ticksLeft: 20,
            reason: 'Taxe de passage alpin et compensation commerciale frontalière',
          };
          harassmentEvent = `⚠️ Ultimatum financier de ${neighbor.name} : ${formatMillions(amount)} exigés !`;
          neighbor.lastHarassmentMsg = harassmentEvent;
        } else if ((railLinked || roadLinked) && neighbor.sabotageTicks === 0 && roll < 0.6) {
          neighbor.sabotageTicks = 16;
          harassmentEvent = `🚧 Sabotage frontalier attribué à ${neighbor.name} : vos trains et convois vers le Nord sont perturbés !`;
          neighbor.lastHarassmentMsg = harassmentEvent;
        } else if (neighbor.spyActiveTicks === 0 && roll < 0.85) {
          neighbor.spyActiveTicks = 18;
          plantSpyIncidentNearBorder(grid);
          harassmentEvent = `🕵️ Espions et agitateurs de ${neighbor.name} infiltrés dans vos quartiers nord !`;
          neighbor.lastHarassmentMsg = harassmentEvent;
        } else if (neighbor.customsTariff < 32) {
          neighbor.customsTariff = Math.min(34, neighbor.customsTariff + 5);
          harassmentEvent = `🛂 Intimidation douanière : ${neighbor.name} relève ses droits de douane à ${neighbor.customsTariff}% !`;
          neighbor.lastHarassmentMsg = harassmentEvent;
        }
      }
    }

    if (neighbor.relation < 22) neighbor.stance = 'blockade';
    else if (neighbor.relation < 40) neighbor.stance = 'tension';
    else if (neighbor.relation < 56) neighbor.stance = 'neutral';
    else neighbor.stance = 'trade';
  }

  // Trade Revenue Calculation (penalized by sabotage & customs tariffs)
  let tradePerTick = 0;
  if (neighbor.stance === 'trade' || neighbor.stance === 'neutral') {
    const stanceMult = neighbor.stance === 'trade' ? 1.0 : 0.52;
    const tariffPenalty = Math.max(0.32, 1 - neighbor.customsTariff * 0.02);
    const sabotagePenalty = neighbor.sabotageTicks > 0 ? 0.35 : 1.0;
    const effectiveRail = railLinked && neighbor.sabotageTicks === 0;
    const linkBonus =
      (roadLinked ? 0.075 : 0) + (effectiveRail ? 0.16 : 0) + (seaLinked ? 0.11 : 0);
    const scale = 0.65 + Math.min(1.85, (neighbor.population + metrics.population) / 450);
    tradePerTick = Number((linkBonus * scale * stanceMult * tariffPenalty * sabotagePenalty).toFixed(3));
  }

  neighbor.tradeIncomePerDay = Number((tradePerTick * TICKS_PER_DAY).toFixed(2));
  return { battleEnded: 'none', tradePerTick, harassmentEvent };
}
