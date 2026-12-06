import React, { useState } from 'react';
import {
  Award,
  Bus,
  Camera,
  Droplets,
  Flag,
  FolderOpen,
  Landmark,
  Layers,
  Moon,
  Pause,
  Play,
  ShieldAlert,
  Sun,
  TrainFront,
  Users,
  Vote,
  Zap,
} from 'lucide-react';
import {
  CityMetrics,
  MayorState,
  NeighborCityState,
  OverlayMode,
  SimSpeed,
} from '../types/game';
import { formatMillions } from '../utils/format';

interface TopBarProps {
  metrics: CityMetrics;
  mayor: MayorState;
  neighbor: NeighborCityState;
  simSpeed: SimSpeed;
  overlayMode: OverlayMode;
  gangPactActive: boolean;
  onSetSpeed: (s: SimSpeed) => void;
  onSetOverlay: (m: OverlayMode) => void;
  onOpenMairie: () => void;
  onOpenDiplomacy: () => void;
  onOpenSaveLoad: () => void;
}

const OVERLAY_OPTIONS: { id: OverlayMode; label: string; color: string }[] = [
  { id: 'normal', label: 'Vue Normale', color: '#94a3b8' },
  { id: 'transit', label: 'Bus, Rail & Ports', color: '#8b5cf6' },
  { id: 'resources', label: 'Ressources & Sommets', color: '#38bdf8' },
  { id: 'tourism', label: 'Tourisme & Attractivité', color: '#eab308' },
  { id: 'crime', label: 'Criminalité & Manifs', color: '#f43f5e' },
  { id: 'landValue', label: 'Valeur Foncière', color: '#10b981' },
  { id: 'pollution', label: 'Pollution', color: '#f97316' },
  { id: 'utilities', label: 'Élec. & Eau', color: '#06b6d4' },
];

function formatHour(hour: number): string {
  const h = Math.floor(hour) % 24;
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const TopBar: React.FC<TopBarProps> = ({
  metrics,
  mayor,
  neighbor,
  simSpeed,
  overlayMode,
  gangPactActive,
  onSetSpeed,
  onSetOverlay,
  onOpenMairie,
  onOpenDiplomacy,
  onOpenSaveLoad,
}) => {
  const [overlayMenuOpen, setOverlayMenuOpen] = useState(false);

  const isNight = metrics.hour < 6 || metrics.hour >= 19.5;
  const netPos = metrics.economy.netPerDay >= 0;
  const powerOk = metrics.powerProduced >= metrics.powerConsumed;
  const waterOk = metrics.waterProduced >= metrics.waterConsumed;

  const rciHeight = (val: number) => `${Math.max(8, Math.min(100, (val + 100) / 2))}%`;

  return (
    <header className="pointer-events-auto relative z-20 flex items-center justify-between gap-3 px-4 py-2 bg-[#0B1018]/92 border-b border-white/12 text-slate-100 select-none">
      {/* Brand */}
      <div className="flex items-center gap-2 shrink-0">
        <span className="font-display font-bold text-sm lg:text-base tracking-tight text-white whitespace-nowrap">
          METRO-GENESIS 3D
        </span>
        <span className="text-[11px] font-medium text-sky-400 hidden xl:inline whitespace-nowrap">
          · Littoral &amp; Métropole
        </span>
      </div>

      {/* Key Metrics */}
      <div className="flex items-center gap-3 overflow-x-auto no-scrollbar">
        <div
          className="flex items-baseline gap-1.5 shrink-0"
          title={`Trésorerie : ${formatMillions(metrics.treasury)} · Flux : ${formatMillions(metrics.economy.netPerDay, true)}/jour`}
        >
          <span className="font-mono-num text-sm font-semibold text-white">
            {formatMillions(metrics.treasury)}
          </span>
          <span
            className={`font-mono-num text-xs font-medium ${
              netPos ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatMillions(metrics.economy.netPerDay, true)}/j
          </span>
        </div>

        <span className="text-slate-700" aria-hidden="true">|</span>

        <div className="flex items-center gap-1.5 shrink-0" title="Population totale">
          <Users className="w-3.5 h-3.5 text-emerald-400" />
          <span className="font-mono-num text-xs font-semibold text-slate-100">
            {metrics.population.toLocaleString('fr-FR')}
          </span>
        </div>

        <div
          className="flex items-center gap-1 shrink-0"
          title={`Lignes de bus : ${metrics.busLineCount} · Arrêts : ${metrics.busStopCount} · Passagers : ${metrics.busPassengers.toLocaleString('fr-FR')} · Fluidité : ${metrics.trafficFlow}%`}
        >
          <Bus className="w-3.5 h-3.5 text-teal-400" />
          <span className="font-mono-num text-xs font-semibold text-teal-200">
            {metrics.busStopCount}
          </span>
        </div>

        <div
          className="flex items-center gap-1 shrink-0"
          title={`Gares : ${metrics.stationCount} · Tronçons ferrés : ${metrics.railCount} · Passagers train : ${metrics.trainPassengers.toLocaleString('fr-FR')}`}
        >
          <TrainFront className="w-3.5 h-3.5 text-violet-400" />
          <span className="font-mono-num text-xs font-semibold text-violet-200">
            {metrics.stationCount}
          </span>
        </div>

        <div
          className="flex items-center gap-1 shrink-0"
          title={`Touristes : ${metrics.tourismVisitors.toLocaleString('fr-FR')} · Attractivité : ${metrics.tourismAppeal}% · Ports : ${metrics.seaportCount} · Aéroports : ${metrics.airportCount}`}
        >
          <Camera className="w-3.5 h-3.5 text-amber-300" />
          <span className="font-mono-num text-xs font-semibold text-amber-200">
            {metrics.tourismVisitors.toLocaleString('fr-FR')}
          </span>
        </div>

        <button
          onClick={onOpenMairie}
          className="flex items-center gap-1 shrink-0 hover:bg-white/5 px-1.5 py-0.5 rounded transition-colors cursor-pointer"
          title={`Criminalité : ${metrics.crimeIndex}% · Trafics : ${metrics.traffickingFoci} · Manifs : ${metrics.activeProtests}${gangPactActive ? ' · Pacte Gangs ACTIF' : ''}`}
        >
          <ShieldAlert
            className={`w-3.5 h-3.5 ${
              gangPactActive || metrics.crimeIndex >= 35 || metrics.traffickingFoci > 0
                ? 'text-rose-400'
                : metrics.crimeIndex >= 20
                  ? 'text-amber-400'
                  : 'text-sky-400'
            }`}
          />
          <span
            className={`font-mono-num text-xs font-semibold ${
              metrics.crimeIndex >= 35 ? 'text-rose-300' : 'text-slate-100'
            }`}
          >
            {metrics.crimeIndex}%
          </span>
        </button>

        <button
          onClick={onOpenMairie}
          className="flex items-center gap-1 shrink-0 hover:bg-white/5 px-1.5 py-0.5 rounded transition-colors cursor-pointer"
          title="Approbation du Maire"
        >
          <Award
            className={`w-3.5 h-3.5 ${
              mayor.approval >= 60
                ? 'text-emerald-400'
                : mayor.approval >= 48
                  ? 'text-amber-400'
                  : 'text-rose-400'
            }`}
          />
          <span className="font-mono-num text-xs font-semibold text-slate-100">
            {mayor.approval}%
          </span>
        </button>

        <div
          className="flex items-center gap-1 shrink-0"
          title={
            mayor.sandboxMode
              ? 'Mode Maire à Vie actif'
              : `Jours restants avant l'élection (Mandat #${mayor.mandateNumber})`
          }
        >
          <Vote className="w-3.5 h-3.5 text-sky-400" />
          <span className="font-mono-num text-xs text-slate-200 whitespace-nowrap">
            {mayor.sandboxMode ? 'Maire à Vie' : `Vote ${mayor.daysRemaining}j`}
          </span>
        </div>

        <span className="text-slate-700" aria-hidden="true">|</span>

        <div className="flex items-center gap-2.5 shrink-0">
          <div
            className="flex items-center gap-1"
            title={`Électricité : ${metrics.powerConsumed} / ${metrics.powerProduced} MW`}
          >
            <Zap className={`w-3.5 h-3.5 ${powerOk ? 'text-amber-400' : 'text-rose-400'}`} />
            <span
              className={`font-mono-num text-xs ${
                powerOk ? 'text-slate-200' : 'text-rose-400 font-semibold'
              }`}
            >
              {metrics.powerConsumed}/{metrics.powerProduced}
            </span>
          </div>

          <div
            className="flex items-center gap-1"
            title={`Eau : ${metrics.waterConsumed} / ${metrics.waterProduced} m³`}
          >
            <Droplets className={`w-3.5 h-3.5 ${waterOk ? 'text-cyan-400' : 'text-rose-400'}`} />
            <span
              className={`font-mono-num text-xs ${
                waterOk ? 'text-slate-200' : 'text-rose-400 font-semibold'
              }`}
            >
              {metrics.waterConsumed}/{metrics.waterProduced}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0" title="Demande R / C / I">
          <span className="text-[11px] font-medium text-slate-400">RCI</span>
          <div className="flex items-end gap-1 h-5 px-1.5 py-0.5 bg-slate-900/90 border border-white/10 rounded">
            <div className="w-2 h-full bg-slate-800 rounded-xs flex items-end overflow-hidden" title={`Résidentiel: ${metrics.demandR}`}>
              <div className="w-full bg-emerald-500 transition-all duration-200" style={{ height: rciHeight(metrics.demandR) }} />
            </div>
            <div className="w-2 h-full bg-slate-800 rounded-xs flex items-end overflow-hidden" title={`Commercial: ${metrics.demandC}`}>
              <div className="w-full bg-blue-500 transition-all duration-200" style={{ height: rciHeight(metrics.demandC) }} />
            </div>
            <div className="w-2 h-full bg-slate-800 rounded-xs flex items-end overflow-hidden" title={`Industriel: ${metrics.demandI}`}>
              <div className="w-full bg-amber-500 transition-all duration-200" style={{ height: rciHeight(metrics.demandI) }} />
            </div>
          </div>
        </div>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="flex items-center gap-1.5 px-2 py-1 bg-slate-900/85 border border-white/10 rounded-md">
          {isNight ? (
            <Moon className="w-3.5 h-3.5 text-indigo-300" />
          ) : (
            <Sun className="w-3.5 h-3.5 text-amber-300" />
          )}
          <span className="font-mono-num text-xs text-slate-200 whitespace-nowrap">
            J{metrics.day} · {formatHour(metrics.hour)}
          </span>
        </div>

        <div className="flex items-center bg-slate-900/90 border border-white/10 rounded-md p-0.5">
          <button
            onClick={() => onSetSpeed(0)}
            title="Pause (Espace)"
            className={`px-2 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              simSpeed === 0
                ? 'bg-rose-600 text-white'
                : 'text-slate-300 hover:text-white hover:bg-white/5'
            }`}
          >
            <Pause className="w-3.5 h-3.5" />
          </button>
          {([1, 2, 4] as SimSpeed[]).map((spd) => (
            <button
              key={spd}
              onClick={() => onSetSpeed(spd)}
              className={`px-2 py-1 rounded text-xs font-mono-num font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-0.5 ${
                simSpeed === spd
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              {spd === 1 && <Play className="w-3 h-3" />}
              {spd}x
            </button>
          ))}
        </div>

        <div className="relative">
          <button
            onClick={() => setOverlayMenuOpen((v) => !v)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              overlayMode !== 'normal'
                ? 'bg-sky-600 border-sky-400 text-white'
                : 'bg-slate-900/90 border-white/10 text-slate-200 hover:bg-slate-800'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Calques</span>
          </button>

          {overlayMenuOpen && (
            <div className="absolute right-0 mt-2 w-56 bg-[#0F1622] border border-white/15 rounded-lg shadow-xl p-1.5 z-50">
              {OVERLAY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => {
                    onSetOverlay(opt.id);
                    setOverlayMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer ${
                    overlayMode === opt.id
                      ? 'bg-white/12 text-white'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: opt.color }}
                    />
                    {opt.label}
                  </span>
                  {overlayMode === opt.id && <span className="text-emerald-400">✓</span>}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          onClick={onOpenMairie}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            gangPactActive
              ? 'bg-rose-950/60 border-rose-500/60 text-rose-200 hover:bg-rose-900/70'
              : 'bg-amber-600/20 border-amber-400/40 text-amber-200 hover:bg-amber-600/35'
          }`}
        >
          <Landmark className={`w-3.5 h-3.5 ${gangPactActive ? 'text-rose-400' : 'text-amber-400'}`} />
          <span>Mairie{gangPactActive ? ' · Pacte' : ''}</span>
        </button>

        <button
          onClick={onOpenDiplomacy}
          title={`Cité-État ${neighbor.name} (${neighbor.relation}/100) · Flux : +${formatMillions(neighbor.tradeIncomePerDay)}/j`}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            neighbor.stance === 'war'
              ? 'bg-red-700/40 border-red-400 text-red-100 hover:bg-red-700/60'
              : neighbor.ultimatumPending || neighbor.sabotageTicks > 0 || neighbor.spyActiveTicks > 0
                ? 'bg-amber-600/30 border-amber-400 text-amber-100 hover:bg-amber-600/45'
                : neighbor.stance === 'blockade' || neighbor.stance === 'tension'
                  ? 'bg-rose-950/50 border-rose-400/50 text-rose-200 hover:bg-rose-900/60'
                  : neighbor.stance === 'annexed'
                    ? 'bg-indigo-600/25 border-indigo-400/50 text-indigo-200 hover:bg-indigo-600/35'
                    : 'bg-emerald-600/20 border-emerald-400/40 text-emerald-200 hover:bg-emerald-600/35'
          }`}
        >
          <Flag className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">
            {neighbor.stance === 'war'
              ? 'Guerre!'
              : neighbor.ultimatumPending
                ? 'Ultimatum!'
                : neighbor.sabotageTicks > 0 || neighbor.spyActiveTicks > 0
                  ? 'Alerte Nord'
                  : neighbor.stance === 'annexed'
                    ? 'Annexée'
                    : neighbor.stance === 'blockade'
                      ? 'Blocus'
                      : 'Valmont'}
          </span>
        </button>

        <button
          onClick={onOpenSaveLoad}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium bg-slate-900/90 border border-white/10 text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FolderOpen className="w-3.5 h-3.5 text-sky-400" />
          <span className="hidden md:inline">Ville</span>
        </button>
      </div>
    </header>
  );
};
