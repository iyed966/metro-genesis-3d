import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BUILDING_DEFS,
  BuildingType,
  BUS_STOP_COST,
  CameraPreset,
  CampaignPromise,
  ChirpMessage,
  CityMetrics,
  GANG_PACT_SIGNING_BONUS,
  GRID_SIZE,
  MayorState,
  OverlayMode,
  PoliciesState,
  SavePayload,
  SimSpeed,
  TileData,
  ToolId,
} from './types/game';
import {
  applyStarterTown,
  createDefaultPolicies,
  createInitialMayor,
  createInitialMetrics,
  generateTerrainGrid,
} from './engine/mapGenerator';
import {
  applyTerraform,
  canPlaceBuilding,
  canPlaceBusStop,
  getMaxOccupants,
  getPlacementCost,
  getUpgradeCost,
  isDrivable,
  runSimulationTick,
} from './engine/simulation';
import {
  generateContextualChirp,
  LOAN_CATALOG,
  startNextMandate,
  updateMayorState,
} from './engine/mayorAndChirper';
import { formatMillions } from './utils/format';
import { CameraControlApi, CameraViewInfo, CityViewport } from './components/CityViewport';
import { TopBar } from './components/TopBar';
import { BottomDock } from './components/BottomDock';
import { NavCornerWidget } from './components/NavCornerWidget';
import { TileInspector } from './components/TileInspector';
import { ChirperFeed } from './components/ChirperFeed';
import { MairieModal } from './components/MairieModal';
import { ElectionModal } from './components/ElectionModal';
import { SaveLoadModal } from './components/SaveLoadModal';

const LOCAL_STORAGE_KEY = 'metro_genesis_3d_littoral_v5';

function buildInitialWorld(withStarterTown: boolean, seed = 4219) {
  const grid = generateTerrainGrid(seed);
  if (withStarterTown) {
    applyStarterTown(grid);
  }
  const metrics = createInitialMetrics(150.0);
  const policies = createDefaultPolicies();
  const mayor = createInitialMayor(metrics);
  runSimulationTick(grid, metrics, policies, mayor, false);
  const initialChirp = generateContextualChirp(grid, metrics, policies, mayor, []);
  return {
    seed,
    grid,
    metrics,
    policies,
    mayor,
    chirps: initialChirp ? [initialChirp] : [],
  };
}

export default function App() {
  const initialWorld = useRef(buildInitialWorld(true, 4219));

  const seedRef = useRef<number>(initialWorld.current.seed);
  const gridRef = useRef<TileData[][]>(initialWorld.current.grid);
  const metricsRef = useRef<CityMetrics>(initialWorld.current.metrics);
  const policiesRef = useRef<PoliciesState>(initialWorld.current.policies);
  const mayorRef = useRef<MayorState>(initialWorld.current.mayor);
  const cameraControlRef = useRef<CameraControlApi | null>(null);

  const [metricsView, setMetricsView] = useState<CityMetrics>(() => ({
    ...initialWorld.current.metrics,
    economy: { ...initialWorld.current.metrics.economy },
  }));
  const [policiesView, setPoliciesView] = useState<PoliciesState>(() => ({
    ...initialWorld.current.policies,
  }));
  const [mayorView, setMayorView] = useState<MayorState>(() => ({
    ...initialWorld.current.mayor,
    loans: [...initialWorld.current.mayor.loans],
  }));
  const [chirps, setChirps] = useState<ChirpMessage[]>(initialWorld.current.chirps);

  const [activeTool, setActiveTool] = useState<ToolId>('select');
  const [overlayMode, setOverlayMode] = useState<OverlayMode>('normal');
  const [simSpeed, setSimSpeed] = useState<SimSpeed>(1);
  const [selectedCoord, setSelectedCoord] = useState<{ x: number; z: number } | null>(null);
  const [hoveredTile, setHoveredTile] = useState<TileData | null>(null);
  const [cameraInfo, setCameraInfo] = useState<CameraViewInfo>({ x: 22, z: 2, yaw: 0 });

  const [mairieOpen, setMairieOpen] = useState(false);
  const [saveLoadOpen, setSaveLoadOpen] = useState(false);
  const [hasLocalSave, setHasLocalSave] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem(LOCAL_STORAGE_KEY));
    } catch {
      return false;
    }
  });

  const [sceneRevision, setSceneRevision] = useState(0);
  const [tileRevision, setTileRevision] = useState(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2800);
  }, []);

  const syncSnapshots = useCallback(() => {
    setMetricsView({
      ...metricsRef.current,
      economy: { ...metricsRef.current.economy },
    });
    setMayorView({
      ...mayorRef.current,
      loans: mayorRef.current.loans.map((l) => ({ ...l })),
      activePromise: mayorRef.current.activePromise ? { ...mayorRef.current.activePromise } : null,
      promiseChoices: [...mayorRef.current.promiseChoices],
      pendingElection: mayorRef.current.pendingElection
        ? { ...mayorRef.current.pendingElection }
        : null,
    });
  }, []);

  const electionActive = Boolean(mayorView.pendingElection);

  // Simulation tick loop (1x / 2x / 4x)
  useEffect(() => {
    if (simSpeed === 0 || electionActive) return;
    const intervalMs = Math.round(1000 / simSpeed);
    const timer = window.setInterval(() => {
      const { dayChanged } = runSimulationTick(
        gridRef.current,
        metricsRef.current,
        policiesRef.current,
        mayorRef.current,
        true,
      );
      const { promiseJustFulfilled } = updateMayorState(
        mayorRef.current,
        metricsRef.current,
        policiesRef.current,
        dayChanged,
      );

      if (promiseJustFulfilled) {
        showToast('Promesse électorale accomplie ! +12% popularité');
      }

      syncSnapshots();
      setTileRevision((r) => r + 1);
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [simSpeed, electionActive, syncSnapshots, showToast]);

  // Real-time Intelligent Citizen Feed loop (~15 to 25 seconds, average 20s, zero spam)
  useEffect(() => {
    if (simSpeed === 0 || electionActive) return;
    let timerId = 0;
    let cancelled = false;

    const scheduleNextChirp = () => {
      const delayMs = 15000 + Math.round(Math.random() * 10000); // 15s - 25s
      timerId = window.setTimeout(() => {
        if (cancelled) return;
        setChirps((prev) => {
          const lastTexts = prev.slice(0, 3).map((c) => c.text);
          const nextMsg = generateContextualChirp(
            gridRef.current,
            metricsRef.current,
            policiesRef.current,
            mayorRef.current,
            lastTexts,
          );
          if (!nextMsg) return prev;
          return [nextMsg, ...prev].slice(0, 18);
        });
        scheduleNextChirp();
      }, delayMs);
    };

    scheduleNextChirp();
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [simSpeed, electionActive]);

  // Non-conflicting Keyboard Shortcuts (Z/Q/S/D/W/A/E reserved for camera!)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (e.key === 'Escape') {
        if (mairieOpen) setMairieOpen(false);
        else if (saveLoadOpen) setSaveLoadOpen(false);
        else if (activeTool !== 'select') setActiveTool('select');
        else setSelectedCoord(null);
      } else if (e.code === 'Space') {
        e.preventDefault();
        setSimSpeed((prev) => (prev === 0 ? 1 : 0));
      } else if (e.key === '1') setActiveTool('road');
      else if (k === 'n') setActiveTool('bus_stop');
      else if (e.key === '2') setActiveTool('residential');
      else if (e.key === '3') setActiveTool('commercial');
      else if (e.key === '4') setActiveTool('industrial');
      else if (e.key === '5') setActiveTool('power_coal');
      else if (e.key === '6') setActiveTool('power_solar');
      else if (e.key === '7') setActiveTool('water_tower');
      else if (e.key === '8') setActiveTool('park');
      else if (e.key === '9') setActiveTool('police');
      else if (e.key === '0') setActiveTool('hospital');
      else if (k === 'm') setActiveTool('metal_mine');
      else if (k === 't') setActiveTool('hightech_factory');
      else if (k === 'p') setActiveTool('seaport');
      else if (k === 'i') setActiveTool('airport');
      else if (k === 'k') setActiveTool('monument');
      else if (k === 'h') setActiveTool('luxury_hotel');
      else if (k === 'v') setActiveTool('scenic_park');
      else if (k === 'g') setActiveTool('police_hq');
      else if (k === 'o') setActiveTool('waste');
      else if (k === 'x') setActiveTool('terraform_dig');
      else if (k === 'r') setActiveTool('terraform_raise');
      else if (k === 'l') setActiveTool('terraform_level');
      else if (k === 'b') setActiveTool('bulldoze');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTool, mairieOpen, saveLoadOpen]);

  const handleTileAction = useCallback(
    (x: number, z: number, isDrag: boolean) => {
      const grid = gridRef.current;
      const tile = grid[x]?.[z];
      if (!tile) return;

      if (activeTool === 'select') {
        if (!isDrag) setSelectedCoord({ x, z });
        return;
      }

      if (activeTool === 'bus_stop') {
        if (isDrag) return;
        const check = canPlaceBusStop(tile, metricsRef.current.treasury);
        if (!check.ok) {
          if (check.reason) showToast(check.reason);
          return;
        }
        metricsRef.current.treasury = Number((metricsRef.current.treasury - BUS_STOP_COST).toFixed(2));
        tile.hasBusStop = true;
        runSimulationTick(grid, metricsRef.current, policiesRef.current, mayorRef.current, false);
        syncSnapshots();
        setTileRevision((r) => r + 1);
        showToast(
          `Arrêt de bus installé (-${formatMillions(BUS_STOP_COST)}) · Ligne #${tile.busLineId || 1}`,
        );
        return;
      }

      if (
        activeTool === 'terraform_dig' ||
        activeTool === 'terraform_raise' ||
        activeTool === 'terraform_level'
      ) {
        if (isDrag) return;
        const mode =
          activeTool === 'terraform_dig'
            ? 'dig'
            : activeTool === 'terraform_raise'
              ? 'raise'
              : 'level';
        const res = applyTerraform(tile, mode, metricsRef.current.treasury);
        if (!res.ok) {
          if (res.reason) showToast(res.reason);
          return;
        }
        metricsRef.current.treasury = Number((metricsRef.current.treasury - res.cost).toFixed(2));
        if (res.flooded) {
          showToast(`Crique creusée (${tile.elevation.toFixed(2)}m) : la mer remplit la zone !`);
        } else if (tile.elevation >= 2.8) {
          showToast(`Sommet enneigé sculpté (${tile.elevation.toFixed(2)}m) (-${formatMillions(res.cost)})`);
        } else {
          showToast(`Terraforming effectué (-${formatMillions(res.cost)})`);
        }
        runSimulationTick(grid, metricsRef.current, policiesRef.current, mayorRef.current, false);
        syncSnapshots();
        setTileRevision((r) => r + 1);
        return;
      }

      if (activeTool === 'bulldoze') {
        if (tile.building === 'highway') {
          if (!isDrag) showToast("L'autoroute régionale ne peut pas être détruite");
          return;
        }
        if (tile.building === 'road' && tile.hasBusStop && !isDrag) {
          tile.hasBusStop = false;
          tile.busLineId = 0;
          const refundStop = Number((BUS_STOP_COST * 0.5).toFixed(2));
          metricsRef.current.treasury = Number((metricsRef.current.treasury + refundStop).toFixed(2));
          runSimulationTick(grid, metricsRef.current, policiesRef.current, mayorRef.current, false);
          syncSnapshots();
          setTileRevision((r) => r + 1);
          showToast(`Arrêt de bus retiré (+${formatMillions(refundStop)})`);
          return;
        }
        if (tile.building === 'none') {
          if (tile.hasTree) {
            tile.hasTree = false;
            setTileRevision((r) => r + 1);
          }
          return;
        }
        const refund = Number((BUILDING_DEFS[tile.building].cost * 0.5).toFixed(2));
        metricsRef.current.treasury = Number((metricsRef.current.treasury + refund).toFixed(2));
        tile.building = 'none';
        tile.hasBusStop = false;
        tile.busLineId = 0;
        tile.level = 1;
        tile.upgradeProgress = 0;
        tile.occupants = 0;
        tile.maxOccupants = 0;
        tile.wasteLevel = 0;
        tile.active = true;
        tile.localBudget = 100;
        tile.hasTrafficking = false;
        tile.hasProtest = false;
        tile.alerts = [];

        if (selectedCoord && selectedCoord.x === x && selectedCoord.z === z) {
          setSelectedCoord(null);
        }

        runSimulationTick(grid, metricsRef.current, policiesRef.current, mayorRef.current, false);
        syncSnapshots();
        setTileRevision((r) => r + 1);
        return;
      }

      const bType = activeTool as BuildingType;
      const check = canPlaceBuilding(grid, tile, bType, metricsRef.current.treasury);
      if (!check.ok) {
        if (!isDrag && check.reason) showToast(check.reason);
        return;
      }

      const cost = getPlacementCost(bType, tile);
      metricsRef.current.treasury = Number((metricsRef.current.treasury - cost).toFixed(2));
      const wasWater = tile.elevation < 0;
      tile.building = bType;
      tile.hasBusStop = false;
      tile.busLineId = 0;
      tile.level = 1;
      tile.upgradeProgress = 0;
      tile.hasTree = false;
      tile.rotation = 0;
      tile.wasteLevel = 0;
      tile.active = true;
      tile.localBudget = 100;

      if (bType === 'road' && wasWater && !isDrag) {
        showToast('Pont routier construit au-dessus de l’eau (-1,5 M€)');
      } else if (bType === 'seaport') {
        showToast('Port Maritime inauguré ! Les navires cargos arrivent.');
      } else if (bType === 'airport') {
        showToast('Aéroport International inauguré ! Rotation aérienne lancée.');
      }

      if (
        bType === 'residential' ||
        bType === 'commercial' ||
        bType === 'industrial' ||
        bType === 'metal_mine' ||
        bType === 'hightech_factory' ||
        bType === 'seaport' ||
        bType === 'airport' ||
        bType === 'luxury_hotel' ||
        bType === 'monument'
      ) {
        tile.maxOccupants = getMaxOccupants(bType, 1);
        tile.occupants =
          bType === 'metal_mine' || bType === 'hightech_factory'
            ? 14
            : bType === 'seaport' || bType === 'airport'
              ? 22
              : bType === 'luxury_hotel' || bType === 'monument'
                ? 12
                : 2;
      } else {
        tile.maxOccupants = 0;
        tile.occupants = 0;
      }

      runSimulationTick(grid, metricsRef.current, policiesRef.current, mayorRef.current, false);
      syncSnapshots();
      setTileRevision((r) => r + 1);
    },
    [activeTool, selectedCoord, showToast, syncSnapshots],
  );

  const handleManualUpgrade = useCallback(
    (x: number, z: number) => {
      const tile = gridRef.current[x]?.[z];
      if (!tile) return;
      if (
        tile.building !== 'residential' &&
        tile.building !== 'commercial' &&
        tile.building !== 'industrial'
      ) {
        return;
      }
      if (tile.level >= 6) return;
      const cost = getUpgradeCost(tile.building, tile.level);
      if (metricsRef.current.treasury < cost) {
        showToast(`Fonds insuffisants (${formatMillions(cost)} requis)`);
        return;
      }
      metricsRef.current.treasury = Number((metricsRef.current.treasury - cost).toFixed(2));
      tile.level += 1;
      tile.upgradeProgress = 0;
      tile.maxOccupants = getMaxOccupants(tile.building, tile.level);
      tile.occupants = Math.min(tile.maxOccupants, tile.occupants + 8);

      runSimulationTick(
        gridRef.current,
        metricsRef.current,
        policiesRef.current,
        mayorRef.current,
        false,
      );
      syncSnapshots();
      setTileRevision((r) => r + 1);
    },
    [showToast, syncSnapshots],
  );

  const handleRotateTile = useCallback((x: number, z: number) => {
    const tile = gridRef.current[x]?.[z];
    if (!tile || tile.building === 'none' || isDrivable(tile.building)) return;
    tile.rotation = (tile.rotation + 1) % 4;
    setTileRevision((r) => r + 1);
  }, []);

  const handleToggleBusStop = useCallback(
    (x: number, z: number) => {
      const tile = gridRef.current[x]?.[z];
      if (!tile || tile.building !== 'road') return;
      if (tile.hasBusStop) {
        tile.hasBusStop = false;
        tile.busLineId = 0;
        const refund = Number((BUS_STOP_COST * 0.5).toFixed(2));
        metricsRef.current.treasury = Number((metricsRef.current.treasury + refund).toFixed(2));
        showToast(`Arrêt de bus retiré (+${formatMillions(refund)})`);
      } else {
        const check = canPlaceBusStop(tile, metricsRef.current.treasury);
        if (!check.ok) {
          if (check.reason) showToast(check.reason);
          return;
        }
        metricsRef.current.treasury = Number(
          (metricsRef.current.treasury - BUS_STOP_COST).toFixed(2),
        );
        tile.hasBusStop = true;
        showToast(`Arrêt de bus installé (-${formatMillions(BUS_STOP_COST)})`);
      }
      runSimulationTick(
        gridRef.current,
        metricsRef.current,
        policiesRef.current,
        mayorRef.current,
        false,
      );
      syncSnapshots();
      setTileRevision((r) => r + 1);
    },
    [showToast, syncSnapshots],
  );

  const handleTogglePatrol = useCallback(
    (x: number, z: number) => {
      const tile = gridRef.current[x]?.[z];
      if (!tile || (tile.elevation < 0 && tile.building !== 'road')) return;
      tile.patrolAssigned = !tile.patrolAssigned;
      showToast(
        tile.patrolAssigned
          ? `Patrouille affectée en [${x}, ${z}] (-0,14 M€/t)`
          : `Patrouille retirée de [${x}, ${z}]`,
      );
      runSimulationTick(
        gridRef.current,
        metricsRef.current,
        policiesRef.current,
        mayorRef.current,
        false,
      );
      syncSnapshots();
      setTileRevision((r) => r + 1);
    },
    [showToast, syncSnapshots],
  );

  const handleToggleActive = useCallback(
    (x: number, z: number) => {
      const tile = gridRef.current[x]?.[z];
      if (!tile || tile.building === 'none' || tile.building === 'highway') return;
      tile.active = tile.active === false ? true : false;
      showToast(
        tile.active
          ? `${BUILDING_DEFS[tile.building].name} réactivé`
          : `${BUILDING_DEFS[tile.building].name} mis en pause`,
      );
      runSimulationTick(
        gridRef.current,
        metricsRef.current,
        policiesRef.current,
        mayorRef.current,
        false,
      );
      syncSnapshots();
      setTileRevision((r) => r + 1);
    },
    [showToast, syncSnapshots],
  );

  const handleChangeLocalBudget = useCallback(
    (x: number, z: number, budget: number) => {
      const tile = gridRef.current[x]?.[z];
      if (!tile || tile.building === 'none') return;
      tile.localBudget = Math.max(50, Math.min(150, budget));
      runSimulationTick(
        gridRef.current,
        metricsRef.current,
        policiesRef.current,
        mayorRef.current,
        false,
      );
      syncSnapshots();
      setTileRevision((r) => r + 1);
    },
    [syncSnapshots],
  );

  const handleDemolishSelected = useCallback(
    (x: number, z: number) => {
      const tile = gridRef.current[x]?.[z];
      if (!tile || tile.building === 'none' || tile.building === 'highway') return;
      const refund = Number((BUILDING_DEFS[tile.building].cost * 0.5).toFixed(2));
      metricsRef.current.treasury = Number((metricsRef.current.treasury + refund).toFixed(2));
      tile.building = 'none';
      tile.hasBusStop = false;
      tile.busLineId = 0;
      tile.level = 1;
      tile.upgradeProgress = 0;
      tile.occupants = 0;
      tile.maxOccupants = 0;
      tile.active = true;
      tile.localBudget = 100;
      tile.hasTrafficking = false;
      tile.hasProtest = false;
      tile.alerts = [];
      setSelectedCoord(null);

      runSimulationTick(
        gridRef.current,
        metricsRef.current,
        policiesRef.current,
        mayorRef.current,
        false,
      );
      syncSnapshots();
      setTileRevision((r) => r + 1);
    },
    [syncSnapshots],
  );

  const handleUpdatePolicies = useCallback(
    (next: PoliciesState) => {
      policiesRef.current = next;
      setPoliciesView(next);
      runSimulationTick(gridRef.current, metricsRef.current, next, mayorRef.current, false);
      syncSnapshots();
      setTileRevision((r) => r + 1);
    },
    [syncSnapshots],
  );

  const handleToggleGangPact = useCallback(() => {
    const signing = !policiesRef.current.gangPact;
    const nextPolicies: PoliciesState = {
      ...policiesRef.current,
      gangPact: signing,
    };
    policiesRef.current = nextPolicies;
    setPoliciesView(nextPolicies);

    if (signing) {
      metricsRef.current.treasury = Number(
        (metricsRef.current.treasury + GANG_PACT_SIGNING_BONUS).toFixed(2),
      );
      showToast(
        `Pacte secret signé (+${formatMillions(GANG_PACT_SIGNING_BONUS)}) : la criminalité explose !`,
      );
    } else {
      mayorRef.current.gangRetaliationTicks = 36;
      showToast('Pacte rompu ! Attention aux représailles temporaires des gangs.');
    }

    runSimulationTick(
      gridRef.current,
      metricsRef.current,
      nextPolicies,
      mayorRef.current,
      false,
    );
    syncSnapshots();
    setTileRevision((r) => r + 1);
  }, [showToast, syncSnapshots]);

  const handleSelectPromise = (promise: CampaignPromise) => {
    mayorRef.current.activePromise = { ...promise };
    syncSnapshots();
    showToast(`Promesse engagée : ${promise.title}`);
  };

  const handleTakeLoan = (loanId: string) => {
    const spec = LOAN_CATALOG.find((l) => l.id === loanId);
    if (!spec || mayorRef.current.loans.some((l) => l.id === loanId)) return;
    const totalWithInterest = Number((spec.principal * 1.15).toFixed(2));
    mayorRef.current.loans.push({
      ...spec,
      remaining: totalWithInterest,
      ticksLeft: Math.ceil(totalWithInterest / spec.paymentPerTick),
    });
    metricsRef.current.treasury = Number(
      (metricsRef.current.treasury + spec.principal).toFixed(2),
    );
    runSimulationTick(
      gridRef.current,
      metricsRef.current,
      policiesRef.current,
      mayorRef.current,
      false,
    );
    syncSnapshots();
    showToast(`Emprunt accordé : +${formatMillions(spec.principal)}`);
  };

  const handleRepayLoan = (loanId: string) => {
    const idx = mayorRef.current.loans.findIndex((l) => l.id === loanId);
    if (idx === -1) return;
    const loan = mayorRef.current.loans[idx];
    const pay = Number(loan.remaining.toFixed(2));
    if (metricsRef.current.treasury < pay) {
      showToast('Fonds insuffisants pour solder cet emprunt');
      return;
    }
    metricsRef.current.treasury = Number((metricsRef.current.treasury - pay).toFixed(2));
    mayorRef.current.loans.splice(idx, 1);
    runSimulationTick(
      gridRef.current,
      metricsRef.current,
      policiesRef.current,
      mayorRef.current,
      false,
    );
    syncSnapshots();
    showToast('Emprunt soldé intégralement');
  };

  const handleContinueMandate = () => {
    startNextMandate(mayorRef.current, metricsRef.current);
    syncSnapshots();
    showToast(`Mandat #${mayorRef.current.mandateNumber} entamé ! Choisissez une promesse à la Mairie.`);
  };

  const handleEnableSandbox = () => {
    mayorRef.current.sandboxMode = true;
    mayorRef.current.pendingElection = null;
    syncSnapshots();
    showToast('Mode Maire à Vie (Bac à sable) activé');
  };

  const createSavePayload = (): SavePayload => ({
    version: 5,
    seed: seedRef.current,
    grid: gridRef.current,
    metrics: metricsRef.current,
    policies: policiesRef.current,
    mayor: mayorRef.current,
    savedAt: new Date().toISOString(),
  });

  const applySavePayload = (payload: SavePayload) => {
    if (!payload.grid || payload.grid.length !== GRID_SIZE) {
      throw new Error(`Grille incompatible (${GRID_SIZE}×${GRID_SIZE} requis)`);
    }
    seedRef.current = payload.seed || 4219;
    gridRef.current = payload.grid;
    metricsRef.current = payload.metrics;
    policiesRef.current = {
      ...createDefaultPolicies(),
      ...payload.policies,
    };
    mayorRef.current = payload.mayor ?? createInitialMayor(payload.metrics);
    setPoliciesView({ ...policiesRef.current });
    runSimulationTick(
      gridRef.current,
      metricsRef.current,
      policiesRef.current,
      mayorRef.current,
      false,
    );
    syncSnapshots();
    setSelectedCoord(null);
    setSceneRevision((r) => r + 1);
  };

  const handleSaveLocal = () => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(createSavePayload()));
      setHasLocalSave(true);
      showToast('Ville sauvegardée localement');
    } catch {
      showToast('Erreur de sauvegarde locale');
    }
  };

  const handleLoadLocal = () => {
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (!raw) return;
      applySavePayload(JSON.parse(raw) as SavePayload);
      showToast('Sauvegarde chargée');
    } catch {
      showToast('Sauvegarde incompatible ou corrompue');
    }
  };

  const handleExportJson = () => {
    const dataStr = JSON.stringify(createSavePayload(), null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `metro-genesis-littoral-j${metricsRef.current.day}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (jsonText: string) => {
    const parsed = JSON.parse(jsonText) as SavePayload;
    applySavePayload(parsed);
    showToast('Ville importée');
  };

  const handleNewMap = (withStarterTown: boolean) => {
    const nextSeed = Math.floor(Math.random() * 90000) + 1000;
    const world = buildInitialWorld(withStarterTown, nextSeed);
    seedRef.current = world.seed;
    gridRef.current = world.grid;
    metricsRef.current = world.metrics;
    policiesRef.current = world.policies;
    mayorRef.current = world.mayor;
    setPoliciesView({ ...world.policies });
    setChirps(world.chirps);
    syncSnapshots();
    setSelectedCoord(null);
    setSceneRevision((r) => r + 1);
    showToast(withStarterTown ? 'Nouveau littoral généré' : 'Nouvelle côte vierge générée');
  };

  const handleCameraPreset = useCallback((preset: CameraPreset) => {
    cameraControlRef.current?.setPreset(preset);
  }, []);

  const handleJumpToWorld = useCallback((wx: number, wz: number) => {
    cameraControlRef.current?.jumpTo(wx, wz);
  }, []);

  const selectedTile =
    selectedCoord ? gridRef.current[selectedCoord.x]?.[selectedCoord.z] ?? null : null;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0B1018]">
      <div className="absolute inset-0">
        <CityViewport
          gridRef={gridRef}
          metricsRef={metricsRef}
          policiesRef={policiesRef}
          activeTool={activeTool}
          overlayMode={overlayMode}
          simSpeed={simSpeed}
          selectedTileCoord={selectedCoord}
          sceneRevision={sceneRevision}
          tileRevision={tileRevision}
          cameraControlRef={cameraControlRef}
          onCameraMove={setCameraInfo}
          onTileAction={handleTileAction}
          onHoverTile={setHoveredTile}
        />
      </div>

      <TopBar
        metrics={metricsView}
        mayor={mayorView}
        simSpeed={simSpeed}
        overlayMode={overlayMode}
        gangPactActive={policiesView.gangPact}
        onSetSpeed={setSimSpeed}
        onSetOverlay={setOverlayMode}
        onOpenMairie={() => setMairieOpen(true)}
        onOpenSaveLoad={() => setSaveLoadOpen(true)}
      />

      <ChirperFeed messages={chirps} />

      {/* Overlay Color Legend */}
      {overlayMode !== 'normal' && (
        <div className="pointer-events-auto fixed bottom-36 left-4 z-20 px-3.5 py-2.5 bg-[#0B1018]/92 border border-white/12 rounded-xl text-xs text-slate-200 space-y-1.5">
          <div className="font-semibold text-white">
            {overlayMode === 'transit' && 'Calque : Réseau de Bus & Pôles'}
            {overlayMode === 'resources' && 'Calque : Ressources & Montagnes'}
            {overlayMode === 'tourism' && 'Calque : Tourisme & Attractivité'}
            {overlayMode === 'crime' && 'Calque : Criminalité & Patrouilles'}
            {overlayMode === 'landValue' && 'Calque : Valeur Foncière'}
            {overlayMode === 'pollution' && 'Calque : Pollution'}
            {overlayMode === 'utilities' && 'Calque : Électricité & Eau'}
          </div>
          {overlayMode === 'transit' ? (
            <div className="flex items-center gap-3 text-[11px]">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-teal-400" /> Arrêt Bus
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-sky-500" /> Ligne Bus / Port
              </span>
            </div>
          ) : overlayMode === 'resources' ? (
            <div className="flex items-center gap-3 text-[11px]">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-sky-400" /> Métaux
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-lime-500" /> Fertile
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-green-600" /> Forêt
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-slate-200" /> Neige
              </span>
            </div>
          ) : overlayMode === 'tourism' ? (
            <div className="flex items-center gap-3 text-[11px]">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-400" /> Attrait
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-sky-400" /> Littoral / Vue
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-rose-900" /> Pollué/Crime
              </span>
            </div>
          ) : overlayMode === 'utilities' ? (
            <div className="flex items-center gap-3 text-[11px]">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" /> Élec + Eau
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" /> Élec seule
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-cyan-500" /> Eau seule
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <span>{overlayMode === 'landValue' ? 'Faible' : 'Sûr / Sain'}</span>
              <div
                className="w-28 h-2 rounded-full"
                style={{
                  background:
                    overlayMode === 'landValue'
                      ? 'linear-gradient(90deg, #b91c1c, #eab308, #10b981)'
                      : 'linear-gradient(90deg, #10b981, #f59e0b, #dc2626)',
                }}
              />
              <span>{overlayMode === 'landValue' ? 'Élevée' : 'Critique'}</span>
            </div>
          )}
        </div>
      )}

      {toastMsg && (
        <div className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-lg bg-[#0B1018]/95 border border-amber-400/40 text-xs font-medium text-amber-200 shadow-lg">
          {toastMsg}
        </div>
      )}

      {selectedTile && (
        <TileInspector
          tile={selectedTile}
          treasury={metricsView.treasury}
          onClose={() => setSelectedCoord(null)}
          onUpgrade={handleManualUpgrade}
          onRotate={handleRotateTile}
          onDemolish={handleDemolishSelected}
          onTogglePatrol={handleTogglePatrol}
          onToggleActive={handleToggleActive}
          onToggleBusStop={handleToggleBusStop}
          onChangeLocalBudget={handleChangeLocalBudget}
        />
      )}

      <BottomDock
        activeTool={activeTool}
        treasury={metricsView.treasury}
        hoveredTile={hoveredTile}
        overlayMode={overlayMode}
        onSelectTool={setActiveTool}
        onSelectOverlay={setOverlayMode}
        onOpenMairie={() => setMairieOpen(true)}
      />

      <NavCornerWidget
        gridRef={gridRef}
        tileRevision={tileRevision}
        sceneRevision={sceneRevision}
        cameraInfo={cameraInfo}
        onSelectPreset={handleCameraPreset}
        onJumpToWorld={handleJumpToWorld}
      />

      {mairieOpen && (
        <MairieModal
          policies={policiesView}
          metrics={metricsView}
          mayor={mayorView}
          onUpdatePolicies={handleUpdatePolicies}
          onToggleGangPact={handleToggleGangPact}
          onSelectPromise={handleSelectPromise}
          onTakeLoan={handleTakeLoan}
          onRepayLoan={handleRepayLoan}
          onClose={() => setMairieOpen(false)}
        />
      )}

      {mayorView.pendingElection && (
        <ElectionModal
          result={mayorView.pendingElection}
          onContinueMandate={handleContinueMandate}
          onEnableSandbox={handleEnableSandbox}
          onRestartCity={() => handleNewMap(true)}
        />
      )}

      {saveLoadOpen && (
        <SaveLoadModal
          hasLocalSave={hasLocalSave}
          onSaveLocal={handleSaveLocal}
          onLoadLocal={handleLoadLocal}
          onExportJson={handleExportJson}
          onImportJson={handleImportJson}
          onNewMap={handleNewMap}
          onClose={() => setSaveLoadOpen(false)}
        />
      )}
    </div>
  );
}
