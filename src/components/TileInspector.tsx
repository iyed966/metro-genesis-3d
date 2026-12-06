import React from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  Bus,
  Droplets,
  Hammer,
  Maximize2,
  Pickaxe,
  Power,
  RotateCw,
  Shield,
  ShieldAlert,
  Sliders,
  Sparkles,
  TrainFront,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { AlertType, BUILDING_DEFS, CrimeIncidentType, TileData } from '../types/game';
import {
  getBuildingFootprint,
  getFacilityExpandCost,
  getRenovationCost,
  getUpgradeCost,
  isBridgeTile,
  isDrivable,
  isRailBridgeTile,
} from '../engine/simulation';
import { formatMillions } from '../utils/format';

interface TileInspectorProps {
  tile: TileData;
  treasury: number;
  policeCount: number;
  onClose: () => void;
  onUpgrade: (x: number, z: number) => void;
  onExpandFacility: (x: number, z: number) => void;
  onRenovateFacility: (x: number, z: number) => void;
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

const CRIME_LABELS: Record<Exclude<CrimeIncidentType, 'none'>, { title: string; desc: string }> = {
  burglary: {
    title: 'Cambriolage / Vol à la tire',
    desc: 'Des délinquants rôdent dans la rue et font fuir les habitants.',
  },
  trafficking: {
    title: 'Trafic illicite de rue',
    desc: 'Foyer clandestin actif réduisant la valeur foncière et la sécurité.',
  },
  racket: {
    title: 'Racket de commerçants',
    desc: 'Extorsion visant les boutiques et hôtels du secteur.',
  },
  gang_ops: {
    title: 'Opération de gangs',
    desc: 'Activité criminelle organisée nécessitant une intervention policière.',
  },
  riot: {
    title: 'Émeute / Trouble grave',
    desc: 'Attroupement violent perturbant la circulation et les commerces.',
  },
};

export const TileInspector: React.FC<TileInspectorProps> = ({
  tile,
  treasury,
  policeCount,
  onClose,
  onUpgrade,
  onExpandFacility,
  onRenovateFacility,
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
  const isMajorHub =
    tile.building === 'seaport' ||
    tile.building === 'airport' ||
    tile.building === 'amusement_park' ||
    tile.building === 'water_park' ||
    tile.building === 'ski_resort';
  const tier = tile.expansionTier ?? 1;
  const footprint = getBuildingFootprint(tile.building, tier);
  const nextFootprint = isMajorHub ? getBuildingFootprint(tile.building, 2) : null;
  const canExpandHub = isMajorHub && tier < 2;
  const expandCost = canExpandHub ? getFacilityExpandCost(tile.building) : 0;
  const canRenovateHub = isMajorHub && tile.level < 3;
  const renoCost = canRenovateHub ? getRenovationCost(tile.building, tile.level) : 0;

  const canUpgrade = isRCI && tile.level < 6;
  const upgradeCost = canUpgrade ? getUpgradeCost(tile.building, tile.level) : 0;
  const expandBonus = tier >= 2 ? getFacilityExpandCost(tile.building) * 0.45 : 0;
  const renoBonus = isMajorHub && tile.level > 1 ? (tile.level - 1) * 12 : 0;
  const refund =
    tile.building !== 'none' && tile.building !== 'highway'
      ? Number((def.cost * 0.5 + expandBonus + renoBonus).toFixed(2))
      : 0;

  const levelScale = isRCI
    ? 1 + (tile.level - 1) * 0.52
    : ((tile.localBudget ?? 100) / 100) * (tier >= 2 ? 1.35 : 1);
  const powerUse = Math.round(def.powerUse * levelScale);
  const waterUse = Math.round(def.waterUse * levelScale);
  const isNeighborTile = tile.owner === 'neighbor';
  const isManageableBuilding =
    !isNeighborTile && tile.building !== 'none' && tile.building !== 'highway';
  const isRailInfra =
    tile.building === 'rail' ||
    tile.building === 'train_station' ||
    tile.building === 'freight_station';
  const activeCrimeType: CrimeIncidentType =
    tile.crimeType && tile.crimeType !== 'none'
      ? tile.crimeType
      : tile.hasTrafficking
        ? 'trafficking'
        : 'none';

  return (
    <aside className="pointer-events-auto fixed top-14 right-4 z-20 w-80 bg-[#0B1018]/94 border border-white/12 rounded-xl shadow-2xl overflow-hidden text-slate-100 select-none">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-slate-900/90 border-b border-white/10">
        <div>
          <h3 className="font-display font-semibold text-sm text-white leading-tight">
            {isBridgeTile(tile)
              ? 'Pont Routier'
              : isRailBridgeTile(tile)
                ? 'Pont Ferroviaire'
                : tile.building === 'road' && tile.hasRail
                  ? 'Route · Passage à Niveau'
                  : def.name}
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
        {isNeighborTile && (
          <div className="p-3 rounded-lg bg-indigo-950/55 border border-indigo-400/45 text-xs space-y-1">
            <div className="font-semibold text-indigo-200">
              Territoire Souverain — Valmont-sur-Mer
            </div>
            <p className="text-[11px] text-indigo-200/85 leading-snug">
              Géré de façon autonome par la cité voisine. Passez par l&apos;onglet Diplomatie
              pour commercer ou annexer ce territoire.
            </p>
          </div>
        )}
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
        {tile.building === 'road' && !isNeighborTile && (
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
              {tile.hasRail && (
                <div className="flex items-center gap-1 text-[11px] text-violet-300 mt-1">
                  <TrainFront className="w-3 h-3" />
                  <span>Passage à niveau ferroviaire actif</span>
                </div>
              )}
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

        {isRailInfra && (
          <div className="p-2.5 rounded-lg bg-violet-950/45 border border-violet-400/35 text-xs space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-violet-200">
              <TrainFront className="w-3.5 h-3.5 text-violet-400" />
              <span>
                {tile.building === 'train_station'
                  ? 'Gare Voyageurs (Trains 3D)'
                  : tile.building === 'freight_station'
                    ? 'Gare de Fret Ferroviaire'
                    : isRailBridgeTile(tile)
                      ? 'Pont Ferroviaire'
                      : 'Voie Ferrée Connectée'}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 leading-snug">
              {tile.building === 'train_station'
                ? 'Reliez au moins deux gares par rail pour lancer des trains de voyageurs et réduire les bouchons.'
                : tile.building === 'freight_station'
                  ? 'Accélère l’exportation industrielle et le commerce frontalier lorsqu’elle est reliée au réseau ferré.'
                  : 'Relie vos gares et traverse les routes par passage à niveau automatique.'}
            </p>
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

        {isMajorHub && (
          <div className="p-3 rounded-lg bg-indigo-950/45 border border-indigo-400/35 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-indigo-200">
                Emprise {footprint.w}×{footprint.d} · {tier >= 2 ? 'Agrandie' : 'Standard'}
              </span>
              <span className="font-mono-num font-semibold text-amber-300">
                Rénovation Niv. {tile.level} / 3
              </span>
            </div>
            <div className="text-[11px] text-slate-300 leading-snug">
              {tile.building === 'seaport'
                ? tile.level >= 3
                  ? 'Terminal Croisière & Port en eau profonde actif (+60% capacité).'
                  : 'Agrandissez les quais (5×4) ou rénovez jusqu’au Niv. 3 pour accueillir les paquebots.'
                : tile.building === 'airport'
                  ? tile.level >= 3
                    ? 'Hub Intercontinental modernisé (+60% tourisme & fret aérien).'
                    : 'Agrandissez l’emprise (8×5) pour une 2e piste parallèle ou rénovez le terminal.'
                  : tile.building === 'amusement_park'
                    ? tile.level >= 3
                      ? 'Méga-Parc à Thème classé (+60% afflux touristique par bus & train).'
                      : 'Agrandissez en 5×5 ou rénovez jusqu’au Niv. 3 pour multiplier les attractions.'
                    : tile.building === 'water_park'
                      ? tile.level >= 3
                        ? 'Complexe Aquatique Tropical 5★ (+60% attractivité estivale).'
                        : 'Agrandissez les bassins (5×4) ou rénovez les toboggans jusqu’au Niv. 3.'
                      : tile.level >= 3
                        ? 'Domaine Skiable Olympique (+60% tourisme alpin & capacité télécabines).'
                        : 'Agrandissez les pistes en montagne (5×5) ou modernisez les remontées.'}
            </div>
            <div className="flex flex-col gap-1.5">
              {canExpandHub && nextFootprint && (
                <button
                  onClick={() => onExpandFacility(tile.x, tile.z)}
                  disabled={treasury < expandCost}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-800 disabled:text-slate-500 text-white transition-colors cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>
                    Agrandir ({nextFootprint.w}×{nextFootprint.d}) · {formatMillions(expandCost)}
                  </span>
                </button>
              )}
              {canRenovateHub && (
                <button
                  onClick={() => onRenovateFacility(tile.x, tile.z)}
                  disabled={treasury < renoCost}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-500 disabled:bg-slate-800 disabled:text-slate-500 text-white transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    Rénover / Moderniser (Niv. {tile.level + 1}) · {formatMillions(renoCost)}
                  </span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Active 3D Crime Incident Panel */}
        {activeCrimeType !== 'none' && (
          <div className="p-2.5 rounded-lg bg-rose-950/65 border border-rose-500/55 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-300">
                <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
                <span>Délit : {CRIME_LABELS[activeCrimeType].title}</span>
              </div>
            </div>
            <p className="text-[11px] text-rose-200/90 leading-snug">
              {CRIME_LABELS[activeCrimeType].desc}{' '}
              {policeCount === 0
                ? 'Cause : aucun commissariat dans la ville.'
                : tile.policeCoverage < 35
                  ? 'Cause : couverture policière insuffisante.'
                  : 'Les piétons évitent ce secteur.'}
            </p>
            {!tile.patrolAssigned && (
              <button
                onClick={() => onTogglePatrol(tile.x, tile.z)}
                className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-semibold bg-rose-600 hover:bg-rose-500 text-white transition-colors cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Envoyer une patrouille (-0,14 M€/t)</span>
              </button>
            )}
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
        {isManageableBuilding && !isDrivable(tile.building) && tile.building !== 'rail' && (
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

        {(tile.building === 'hydro_dam' ||
          tile.building === 'mountain_chalet' ||
          tile.building === 'border_outpost') && (
          <div className="p-2.5 rounded-lg bg-slate-900/80 border border-white/12 text-[11px] text-slate-300 leading-snug">
            {tile.building === 'hydro_dam'
              ? 'Barrage hydroélectrique alpin : produit 135 MW propres et alimente le réseau d’eau.'
              : tile.building === 'mountain_chalet'
                ? 'Chalet de montagne : logement panoramique et hébergement touristique d’altitude.'
                : 'Avant-poste douanier : renforce la surveillance frontalière et la défense en montagne.'}
          </div>
        )}

        {/* Metrics Grid */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          {(isRCI ||
            tile.building === 'metal_mine' ||
            tile.building === 'hightech_factory' ||
            tile.building === 'train_station' ||
            tile.building === 'freight_station' ||
            tile.building === 'seaport' ||
            tile.building === 'airport' ||
            tile.building === 'amusement_park' ||
            tile.building === 'water_park' ||
            tile.building === 'ski_resort' ||
            tile.building === 'mountain_chalet' ||
            tile.building === 'border_outpost' ||
            tile.building === 'luxury_hotel' ||
            tile.building === 'monument') && (
            <div className="p-2.5 rounded-lg bg-slate-900/70 border border-white/8">
              <div className="text-slate-400 flex items-center gap-1 mb-0.5">
                <Users className="w-3 h-3 text-emerald-400" />
                <span>
                  {tile.building === 'residential' || tile.building === 'mountain_chalet'
                    ? 'Habitants'
                    : tile.building === 'luxury_hotel' ||
                        tile.building === 'amusement_park' ||
                        tile.building === 'water_park' ||
                        tile.building === 'ski_resort'
                      ? 'Visiteurs'
                      : tile.building === 'border_outpost'
                        ? 'Garnison'
                        : 'Employés'}
                </span>
              </div>
              <div className="font-mono-num font-semibold text-sm text-white">
                {tile.occupants} / {tile.maxOccupants}
              </div>
            </div>
          )}

          {tile.building !== 'none' && !isDrivable(tile.building) && tile.building !== 'rail' && (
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
            <div className="text-slate-400 mb-0.5">Bus / Rail</div>
            <div className="font-mono-num font-semibold text-sm text-teal-300">
              {tile.busCoverage}% · {tile.railCoverage ?? 0}%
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
        {tile.building !== 'none' && !isNeighborTile && (
          <div className="flex flex-wrap gap-2 pt-1 text-[11px] text-slate-300">
            <span className={tile.roadConnected ? 'text-emerald-400' : 'text-rose-400'}>
              {tile.roadConnected ? '✓ Route reliée' : '✕ Hors réseau'}
            </span>
            {!isDrivable(tile.building) && tile.building !== 'rail' && (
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
        {!isNeighborTile && (tile.elevation >= 0 || isBridgeTile(tile)) && (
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
              {!isDrivable(tile.building) && tile.building !== 'rail' && !isMajorHub && (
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
