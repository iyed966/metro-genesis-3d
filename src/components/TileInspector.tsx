import React from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  Bus,
  Droplets,
  Hammer,
  Pickaxe,
  Power,
  RotateCw,
  Shield,
  ShieldAlert,
  Sliders,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { AlertType, BUILDING_DEFS, TileData } from '../types/game';
import { getUpgradeCost, isBridgeTile, isDrivable } from '../engine/simulation';
import { formatMillions } from '../utils/format';

interface TileInspectorProps {
  tile: TileData;
  treasury: number;
  onClose: () => void;
  onUpgrade: (x: number, z: number) => void;
  onRotate: (x: number, z: number) => void;
  onDemolish: (x: number, z: number) => void;
  onTogglePatrol: (x: number, z: number) => void;
  onToggleActive: (x: number, z: number) => void;
  onToggleBusStop: (x: number, z: number) => void;
  onChangeLocalBudget: (x: number, z: number, budget: number) => void;
}

const ALERT_LABELS: Record<AlertType, { icon: string; text: string }> = {
  road: { icon: '🛣️', text: "Non relié à l'autoroute par route" },
  power: { icon: '⚡', text: "Manque d'électricité sur le réseau" },
  water: { icon: '💧', text: "Manque d'eau potable" },
  waste: { icon: '🗑️', text: "Accumulation d'ordures non collectées" },
  goods: { icon: '📦', text: 'Pénurie de marchandises industrielles' },
  crime: { icon: '🔫', text: "Foyer actif de trafic d'armes" },
  protest: { icon: '✊', text: 'Manifestation bloquant le secteur' },
  depleted: { icon: '⛏️', text: 'Gisement de métaux totalement épuisé' },
  disabled: { icon: '⏸️', text: 'Bâtiment désactivé par le Maire' },
};

const TERRAIN_LABEL: Record<string, string> = {
  grass: 'Plaine',
  water: 'Mer / Estuaire',
  sand: 'Plage / Littoral',
  metal: 'Gisement Métaux',
  forest: 'Forêt',
  fertile: 'Terres Fertiles',
  hill: 'Colline',
  mountain: 'Montagne',
};

export const TileInspector: React.FC<TileInspectorProps> = ({
  tile,
  treasury,
  onClose,
  onUpgrade,
  onRotate,
  onDemolish,
  onTogglePatrol,
  onToggleActive,
  onToggleBusStop,
  onChangeLocalBudget,
}) => {
  const def = BUILDING_DEFS[tile.building];
  const isRCI =
    tile.building === 'residential' ||
    tile.building === 'commercial' ||
    tile.building === 'industrial';
  const canUpgrade = isRCI && tile.level < 6;
  const upgradeCost = canUpgrade ? getUpgradeCost(tile.building, tile.level) : 0;
  const refund =
    tile.building !== 'none' && tile.building !== 'highway'
      ? Number((def.cost * 0.5).toFixed(2))
      : 0;

  const levelScale = isRCI ? 1 + (tile.level - 1) * 0.52 : (tile.localBudget ?? 100) / 100;
  const powerUse = Math.round(def.powerUse * levelScale);
  const waterUse = Math.round(def.waterUse * levelScale);
  const isManageableBuilding = tile.building !== 'none' && tile.building !== 'highway';

  return (
    <aside className="pointer-events-auto fixed top-14 right-4 z-20 w-80 bg-[#0B1018]/94 border border-white/12 rounded-xl shadow-2xl overflow-hidden text-slate-100 select-none">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-slate-900/90 border-b border-white/10">
        <div>
          <h3 className="font-display font-semibold text-sm text-white leading-tight">
            {isBridgeTile(tile) ? 'Pont Routier' : def.name}
          </h3>
          <div className="text-xs text-slate-400 font-mono-num mt-0.5">
            Case [{tile.x}, {tile.z}] · {TERRAIN_LABEL[tile.terrain] ?? tile.terrain} ({tile.elevation.toFixed(2)}m)
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          title="Fermer l'inspecteur"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="p-4 space-y-3 max-h-[calc(100vh-260px)] overflow-y-auto hud-scroll">
        {isRCI && (
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-slate-300 font-medium">Niveau du bâtiment</span>
              <span className="font-mono-num font-semibold text-emerald-400">
                Niveau {tile.level} / 6
              </span>
            </div>
            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${tile.level === 6 ? 100 : tile.upgradeProgress}%` }}
              />
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              {tile.level === 6
                ? 'Gratte-ciel maximal atteint'
                : `Évolution auto : ${tile.upgradeProgress}%`}
            </div>
          </div>
        )}

        {/* Bus Stop & Transit Info */}
        {tile.building === 'road' && (
          <div className="p-2.5 rounded-lg bg-teal-950/40 border border-teal-500/30 flex items-center justify-between gap-2">
            <div className="text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-teal-300">
                <Bus className="w-3.5 h-3.5" />
                <span>
                  {tile.hasBusStop
                    ? `Arrêt de Bus · Ligne #${tile.busLineId || 1}`
                    : tile.busLineId > 0
                      ? `Corridor Bus · Ligne #${tile.busLineId}`
                      : 'Aucun arrêt de bus'}
                </span>
              </div>
            </div>
            <button
              onClick={() => onToggleBusStop(tile.x, tile.z)}
              className={`px-2.5 py-1 rounded text-[11px] font-semibold border transition-colors cursor-pointer ${
                tile.hasBusStop
                  ? 'bg-rose-950/70 border-rose-500/50 text-rose-200 hover:bg-rose-900/80'
                  : 'bg-teal-700/80 border-teal-400/60 text-white hover:bg-teal-600'
              }`}
            >
              {tile.hasBusStop ? 'Retirer' : 'Ajouter (0,8M€)'}
            </button>
          </div>
        )}

        {/* Metal Deposit Stock */}
        {(tile.terrain === 'metal' || tile.building === 'metal_mine') && tile.maxMetalStock > 0 && (
          <div className="p-2.5 rounded-lg bg-sky-950/45 border border-sky-500/35">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="flex items-center gap-1.5 text-sky-300 font-semibold">
                <Pickaxe className="w-3.5 h-3.5" />
                Réserve de Métaux
              </span>
              <span className="font-mono-num text-white font-semibold">
                {tile.metalStock.toLocaleString('fr-FR')} t
              </span>
            </div>
            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-sky-400 transition-all duration-300"
                style={{ width: `${Math.round((tile.metalStock / tile.maxMetalStock) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* Active Alerts */}
        {tile.alerts.length > 0 && (
          <div className="p-2.5 rounded-lg bg-rose-950/50 border border-rose-500/35 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-300">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Alertes détectées</span>
            </div>
            {tile.alerts.map((a) => (
              <div key={a} className="text-xs text-rose-200 flex items-center gap-1.5">
                <span>{ALERT_LABELS[a].icon}</span>
                <span>{ALERT_LABELS[a].text}</span>
              </div>
            ))}
          </div>
        )}

        {/* Individual Mayor Control: Active/Inactive + Local Budget Slider */}
        {isManageableBuilding && !isDrivable(tile.building) && (
          <div className="p-3 rounded-lg bg-slate-900/85 border border-white/12 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5" />
                Contrôle individuel
              </span>
              <button
                onClick={() => onToggleActive(tile.x, tile.z)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold border transition-colors cursor-pointer ${
                  tile.active !== false
                    ? 'bg-emerald-950/70 border-emerald-500/60 text-emerald-300 hover:bg-emerald-900/70'
                    : 'bg-slate-800 border-rose-500/50 text-rose-300 hover:bg-slate-700'
                }`}
              >
                <Power className="w-3 h-3" />
                <span>{tile.active !== false ? 'Actif' : 'Désactivé'}</span>
              </button>
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="text-slate-400">Budget / Rendement local</span>
                <span className="font-mono-num font-semibold text-white">
                  {tile.localBudget ?? 100}%
                </span>
              </div>
              <input
                type="range"
                min={50}
                max={150}
                step={5}
                value={tile.localBudget ?? 100}
                onChange={(e) => onChangeLocalBudget(tile.x, tile.z, Number(e.target.value))}
                className="w-full metro-slider"
              />
            </div>
          </div>
        )}

        {/* Metrics Grid */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          {(isRCI ||
            tile.building === 'metal_mine' ||
            tile.building === 'hightech_factory' ||
            tile.building === 'seaport' ||
            tile.building === 'airport' ||
            tile.building === 'luxury_hotel' ||
            tile.building === 'monument') && (
            <div className="p-2.5 rounded-lg bg-slate-900/70 border border-white/8">
              <div className="text-slate-400 flex items-center gap-1 mb-0.5">
                <Users className="w-3 h-3 text-emerald-400" />
                <span>
                  {tile.building === 'residential'
                    ? 'Habitants'
                    : tile.building === 'luxury_hotel'
                      ? 'Clients'
                      : 'Employés'}
                </span>
              </div>
              <div className="font-mono-num font-semibold text-sm text-white">
                {tile.occupants} / {tile.maxOccupants}
              </div>
            </div>
          )}

          {tile.building !== 'none' && !isDrivable(tile.building) && (
            <>
              <div className="p-2.5 rounded-lg bg-slate-900/70 border border-white/8">
                <div className="text-slate-400 flex items-center gap-1 mb-0.5">
                  <Zap className="w-3 h-3 text-amber-400" />
                  <span>Électricité</span>
                </div>
                <div className="font-mono-num font-semibold text-sm text-white">
                  {def.powerProd > 0
                    ? `+${Math.round(def.powerProd * ((tile.localBudget ?? 100) / 100))} MW`
                    : `-${powerUse} MW`}
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-900/70 border border-white/8">
                <div className="text-slate-400 flex items-center gap-1 mb-0.5">
                  <Droplets className="w-3 h-3 text-cyan-400" />
                  <span>Eau</span>
                </div>
                <div className="font-mono-num font-semibold text-sm text-white">
                  {def.waterProd > 0
                    ? `+${Math.round(def.waterProd * ((tile.localBudget ?? 100) / 100))} m³`
                    : `-${waterUse} m³`}
                </div>
              </div>
            </>
          )}

          <div className="p-2.5 rounded-lg bg-slate-900/70 border border-white/8">
            <div className="text-slate-400 mb-0.5">Valeur foncière</div>
            <div className="font-mono-num font-semibold text-sm text-emerald-300">
              {tile.landValue} / 100
            </div>
          </div>

          <div className="p-2.5 rounded-lg bg-slate-900/70 border border-white/8">
            <div className="text-slate-400 mb-0.5">Couverture Bus</div>
            <div className="font-mono-num font-semibold text-sm text-teal-300">
              {tile.busCoverage}%
            </div>
          </div>

          <div className="p-2.5 rounded-lg bg-slate-900/70 border border-white/8">
            <div className="text-slate-400 flex items-center gap-1 mb-0.5">
              <ShieldAlert className="w-3 h-3 text-rose-400" />
              <span>Criminalité</span>
            </div>
            <div
              className={`font-mono-num font-semibold text-sm ${
                tile.crimeLevel >= 55
                  ? 'text-rose-400'
                  : tile.crimeLevel >= 28
                    ? 'text-amber-300'
                    : 'text-emerald-300'
              }`}
            >
              {tile.crimeLevel}%
            </div>
          </div>

          <div className="p-2.5 rounded-lg bg-slate-900/70 border border-white/8">
            <div className="text-slate-400 flex items-center gap-1 mb-0.5">
              <Shield className="w-3 h-3 text-sky-400" />
              <span>Police</span>
            </div>
            <div className="font-mono-num font-semibold text-sm text-sky-300">
              {tile.policeCoverage}%
            </div>
          </div>

          {isDrivable(tile.building) && (
            <div className="p-2.5 rounded-lg bg-slate-900/70 border border-white/8">
              <div className="text-slate-400 mb-0.5">Trafic routier</div>
              <div className="font-mono-num font-semibold text-sm text-amber-300">
                {Math.round(tile.trafficDensity)}%
              </div>
            </div>
          )}
        </div>

        {/* Connectivity Status Strip */}
        {tile.building !== 'none' && (
          <div className="flex flex-wrap gap-2 pt-1 text-[11px] text-slate-300">
            <span className={tile.roadConnected ? 'text-emerald-400' : 'text-rose-400'}>
              {tile.roadConnected ? '✓ Route reliée' : '✕ Hors réseau'}
            </span>
            {!isDrivable(tile.building) && (
              <>
                <span aria-hidden="true">·</span>
                <span className={tile.hasPower ? 'text-emerald-400' : 'text-rose-400'}>
                  {tile.hasPower ? '✓ Élec.' : '✕ Sans élec.'}
                </span>
                <span aria-hidden="true">·</span>
                <span className={tile.hasWater ? 'text-emerald-400' : 'text-rose-400'}>
                  {tile.hasWater ? '✓ Eau' : '✕ Sans eau'}
                </span>
              </>
            )}
          </div>
        )}

        {/* Strategic Patrol Assignment */}
        {(tile.elevation >= 0 || isBridgeTile(tile)) && (
          <button
            onClick={() => onTogglePatrol(tile.x, tile.z)}
            className={`w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
              tile.patrolAssigned
                ? 'bg-sky-900/60 border-sky-400/70 text-sky-100 hover:bg-sky-900/80'
                : 'bg-slate-800/90 border-white/12 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <Shield className="w-3.5 h-3.5 text-sky-400" />
            <span>
              {tile.patrolAssigned
                ? 'Retirer la patrouille (Active)'
                : 'Affecter patrouille (-0,14 M€/t)'}
            </span>
          </button>
        )}

        {/* Building Actions */}
        {isManageableBuilding && (
          <div className="flex flex-col gap-2 pt-2 border-t border-white/10">
            {canUpgrade && (
              <button
                onClick={() => onUpgrade(tile.x, tile.z)}
                disabled={treasury < upgradeCost}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white transition-colors cursor-pointer"
              >
                <ArrowUpCircle className="w-4 h-4" />
                <span>
                  Améliorer (Niv. {tile.level + 1}) · {formatMillions(upgradeCost)}
                </span>
              </button>
            )}

            <div className="flex items-center gap-2">
              {!isDrivable(tile.building) && (
                <button
                  onClick={() => onRotate(tile.x, tile.z)}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Pivoter</span>
                </button>
              )}

              <button
                onClick={() => onDemolish(tile.x, tile.z)}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-rose-950/70 hover:bg-rose-800/80 border border-rose-500/30 text-rose-200 transition-colors cursor-pointer"
              >
                <Hammer className="w-3.5 h-3.5" />
                <span>Démolir (+{formatMillions(refund)})</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
