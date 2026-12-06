import React from 'react';
import {
  AlertTriangle,
  Anchor,
  Compass,
  Flag,
  Handshake,
  Mountain,
  Radar,
  Route,
  ShieldAlert,
  Swords,
  TrainFront,
  Users,
  X,
} from 'lucide-react';
import {
  COUNTER_INTEL_COST,
  CityMetrics,
  NeighborCityState,
  NeighborStance,
  TAKEOVER_COST,
} from '../types/game';
import { formatMillions } from '../utils/format';

interface DiplomacyModalProps {
  neighbor: NeighborCityState;
  metrics: CityMetrics;
  assessment: {
    canLaunch: boolean;
    reason?: string;
    playerPower: number;
    neighborPower: number;
    winChance: number;
  };
  onCooperate: () => void;
  onSanctions: () => void;
  onLaunchTakeover: () => void;
  onResolveUltimatum: (accept: boolean) => void;
  onCounterIntel: () => void;
  onFocusValmont: () => void;
  onClose: () => void;
}

const STANCE_BADGE: Record<NeighborStance, { label: string; cls: string }> = {
  trade: {
    label: 'Commerce Actif',
    cls: 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200',
  },
  neutral: {
    label: 'Relations Neutres',
    cls: 'bg-sky-500/20 border-sky-400/60 text-sky-200',
  },
  tension: {
    label: 'Tensions Frontalières',
    cls: 'bg-amber-500/20 border-amber-400/60 text-amber-200',
  },
  blockade: {
    label: 'Blocus Douanier',
    cls: 'bg-rose-500/25 border-rose-500/70 text-rose-200',
  },
  war: {
    label: 'Assaut Blindé 3D en Cours',
    cls: 'bg-red-600/35 border-red-400 text-red-100',
  },
  annexed: {
    label: 'Territoire Annexé',
    cls: 'bg-indigo-500/25 border-indigo-400/70 text-indigo-100',
  },
};

export const DiplomacyModal: React.FC<DiplomacyModalProps> = ({
  neighbor,
  metrics,
  assessment,
  onCooperate,
  onSanctions,
  onLaunchTakeover,
  onResolveUltimatum,
  onCounterIntel,
  onFocusValmont,
  onClose,
}) => {
  const badge = STANCE_BADGE[neighbor.stance];
  const isWar = neighbor.stance === 'war';
  const isAnnexed = neighbor.stance === 'annexed';
  const totalPower = Math.max(1, assessment.playerPower + assessment.neighborPower);
  const playerPct = Math.round((assessment.playerPower / totalPower) * 100);

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4 select-none">
      <div className="w-full max-w-2xl bg-[#0E1521] border border-white/14 rounded-2xl shadow-2xl overflow-hidden text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900/90 border-b border-white/10">
          <div className="flex items-center gap-3">
            <Flag className="w-5 h-5 text-sky-400" />
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="font-display font-bold text-lg text-white">
                  Cité-État de {neighbor.name}
                </h2>
                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${badge.cls}`}>
                  {badge.label}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Nord-Est de la baie · Frontière douanière &amp; échanges transfrontaliers
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                onFocusValmont();
                onClose();
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 border border-white/12 text-sky-300 transition-colors cursor-pointer"
              title="Centrer la caméra sur Valmont-sur-Mer"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Voir sur carte</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto hud-scroll">
          {/* Key Neighbor Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-slate-900/80 border border-white/10">
              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                <Users className="w-3 h-3 text-emerald-400" />
                <span>Population IA</span>
              </div>
              <div className="font-mono-num text-base font-bold text-white mt-0.5">
                {isAnnexed ? 'Intégrée' : neighbor.population.toLocaleString('fr-FR')}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/80 border border-white/10">
              <div className="text-[11px] text-slate-400">Trésorerie IA</div>
              <div className="font-mono-num text-base font-bold text-sky-300 mt-0.5">
                {isAnnexed ? 'Annexée' : formatMillions(neighbor.treasury)}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/80 border border-white/10">
              <div className="text-[11px] text-slate-400">Défense / Douane</div>
              <div className="font-mono-num text-base font-bold text-amber-300 mt-0.5">
                {isAnnexed ? '0%' : `${Math.round(neighbor.security)}% · ${neighbor.customsTariff}%`}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/80 border border-white/10">
              <div className="text-[11px] text-slate-400">Flux commercial</div>
              <div
                className={`font-mono-num text-base font-bold mt-0.5 ${
                  neighbor.tradeIncomePerDay > 0 ? 'text-emerald-400' : 'text-slate-400'
                }`}
              >
                {isAnnexed ? 'Direct' : `+${formatMillions(neighbor.tradeIncomePerDay)}/j`}
              </div>
            </div>
          </div>

          {/* Diplomatic Relation Meter + Active Border Links */}
          {!isAnnexed && (
            <div className="p-4 rounded-xl bg-slate-900/75 border border-white/10 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200">Indice de Relations Bilatérales</span>
                <span className="font-mono-num font-bold text-white">{neighbor.relation} / 100</span>
              </div>
              <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    neighbor.relation >= 56
                      ? 'bg-emerald-500'
                      : neighbor.relation >= 38
                        ? 'bg-amber-400'
                        : 'bg-rose-500'
                  }`}
                  style={{ width: `${neighbor.relation}%` }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-xs">
                <div
                  className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border ${
                    neighbor.roadLinked
                      ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                      : 'bg-slate-900 border-white/10 text-slate-400'
                  }`}
                >
                  <Route className="w-3.5 h-3.5 shrink-0" />
                  <span>Pont Douanier [34,13] : {neighbor.roadLinked ? 'Relié' : 'Coupé'}</span>
                </div>
                <div
                  className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border ${
                    neighbor.railLinked
                      ? 'bg-violet-950/45 border-violet-400/50 text-violet-200'
                      : 'bg-slate-900 border-white/10 text-slate-400'
                  }`}
                >
                  <TrainFront className="w-3.5 h-3.5 shrink-0" />
                  <span>Rail [36,13] : {neighbor.railLinked ? 'Relié' : 'À connecter'}</span>
                </div>
                <div
                  className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border ${
                    neighbor.seaLinked
                      ? 'bg-sky-950/45 border-sky-400/50 text-sky-200'
                      : 'bg-slate-900 border-white/10 text-slate-400'
                  }`}
                >
                  <Anchor className="w-3.5 h-3.5 shrink-0" />
                  <span>Port Maritime : {neighbor.seaLinked ? 'Actif' : 'Aucun port'}</span>
                </div>
              </div>
            </div>
          )}

          {/* Active Ultimatum Banner */}
          {!isAnnexed && !isWar && neighbor.ultimatumPending && (
            <div className="p-4 rounded-xl bg-amber-950/60 border border-amber-400/70 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-amber-200">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Ultimatum Financier de {neighbor.name}</span>
                </div>
                <span className="font-mono-num text-xs font-bold text-amber-300">
                  Expire dans {neighbor.ultimatumPending.ticksLeft} ticks
                </span>
              </div>
              <p className="text-xs text-amber-100/90 leading-relaxed">
                Motif : {neighbor.ultimatumPending.reason}. Exigence :{' '}
                <strong className="font-mono-num text-white">
                  {formatMillions(neighbor.ultimatumPending.amount)}
                </strong>
                . Un refus entraînera un durcissement douanier et des sabotages.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => onResolveUltimatum(true)}
                  disabled={metrics.treasury < neighbor.ultimatumPending.amount}
                  className="px-3.5 py-2 rounded-lg text-xs font-bold bg-amber-600 hover:bg-amber-500 disabled:bg-slate-800 disabled:text-slate-500 text-white transition-colors cursor-pointer"
                >
                  Payer le tribut (-{formatMillions(neighbor.ultimatumPending.amount)})
                </button>
                <button
                  onClick={() => onResolveUltimatum(false)}
                  className="px-3.5 py-2 rounded-lg text-xs font-bold bg-rose-800/80 hover:bg-rose-700 border border-rose-400/50 text-rose-100 transition-colors cursor-pointer"
                >
                  Refuser l&apos;ultimatum
                </button>
              </div>
            </div>
          )}

          {/* Alpine Expansion & Hybrid Harassment / Counter-Intelligence Panel */}
          {!isAnnexed && !isWar && (
            <div className="p-4 rounded-xl bg-slate-900/80 border border-white/10 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
                  <Mountain className="w-4 h-4 text-sky-400" />
                  <span>
                    Expansion Alpine &amp; Guerre Hybride · {neighbor.mountainOutposts} avant-poste(s)
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[11px] font-mono-num">
                  {neighbor.sabotageTicks > 0 && (
                    <span className="px-2 py-0.5 rounded bg-rose-950/75 border border-rose-500/50 text-rose-300 font-semibold">
                      Sabotage ({neighbor.sabotageTicks}t)
                    </span>
                  )}
                  {neighbor.spyActiveTicks > 0 && (
                    <span className="px-2 py-0.5 rounded bg-amber-950/75 border border-amber-500/50 text-amber-300 font-semibold">
                      Espions ({neighbor.spyActiveTicks}t)
                    </span>
                  )}
                </div>
              </div>

              {neighbor.lastHarassmentMsg && (
                <p className="text-xs text-rose-200/90 bg-rose-950/35 border border-rose-500/30 rounded-lg px-3 py-2">
                  {neighbor.lastHarassmentMsg}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-[11px] text-slate-400 max-w-md leading-snug">
                  Neutralisez les réseaux de sabotage ferroviaire et les agitateurs infiltrés près
                  de la frontière nord (requiert au moins 1 Commissariat ou QG).
                </p>
                <button
                  onClick={onCounterIntel}
                  disabled={
                    neighbor.counterIntelCooldown > 0 ||
                    metrics.policeCount < 1 ||
                    metrics.treasury < COUNTER_INTEL_COST
                  }
                  className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-sky-700 hover:bg-sky-600 disabled:bg-slate-800 disabled:text-slate-500 border border-sky-400/50 text-white transition-colors cursor-pointer"
                >
                  <Radar className="w-3.5 h-3.5" />
                  <span>
                    {neighbor.counterIntelCooldown > 0
                      ? `Contre-espionnage (${neighbor.counterIntelCooldown}t)`
                      : `Contre-espionnage (-${formatMillions(COUNTER_INTEL_COST)})`}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Active War Banner */}
          {isWar && (
            <div className="p-4 rounded-xl bg-red-950/55 border border-red-500/70 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold text-red-200">
                  <Swords className="w-4 h-4 text-red-400" />
                  <span>Assaut Blindé 3D en Cours à la Frontière</span>
                </div>
                <span className="font-mono-num text-xs font-bold text-amber-300">
                  Résolution : {neighbor.battleTicks} ticks
                </span>
              </div>
              <p className="text-xs text-red-100/90 leading-relaxed">
                Vos unités d&apos;intervention affrontent la garnison de Valmont-sur-Mer le long du poste frontière.
                Forces engagées : {neighbor.battlePowerPlayer} vs {neighbor.battlePowerNeighbor}.
              </p>
            </div>
          )}

          {/* Annexed Banner */}
          {isAnnexed && (
            <div className="p-4 rounded-xl bg-indigo-950/50 border border-indigo-400/60 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-indigo-100">
                  Valmont-sur-Mer intégrée à votre métropole
                </span>
                {neighbor.resistanceTicks > 0 && (
                  <span className="font-mono-num text-xs text-amber-300">
                    Stabilisation : {neighbor.resistanceTicks} ticks
                  </span>
                )}
              </div>
              <p className="text-xs text-indigo-200/90 leading-relaxed">
                Toutes les parcelles, avenues, la gare et le gisement de métaux du Nord-Est appartiennent désormais
                directement à votre ville. Vous pouvez y bâtir librement !
              </p>
            </div>
          )}

          {/* Diplomatic & Military Action Cards */}
          {!isAnnexed && !isWar && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <button
                onClick={onCooperate}
                disabled={metrics.treasury < 6.0}
                className="p-4 rounded-xl bg-emerald-950/40 hover:bg-emerald-900/50 disabled:opacity-50 border border-emerald-500/45 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="flex items-center gap-1.5 text-sm font-bold text-emerald-200">
                    <Handshake className="w-4 h-4 text-emerald-400" />
                    <span>Accord Commercial</span>
                  </span>
                  <span className="font-mono-num text-xs font-bold text-emerald-300">-6,0 M€</span>
                </div>
                <p className="text-xs text-slate-300 leading-snug">
                  +22 relations, abaisse les droits de douane à 4% et augmente les recettes route, rail et port.
                </p>
              </button>

              <button
                onClick={onSanctions}
                className="p-4 rounded-xl bg-amber-950/35 hover:bg-amber-900/45 border border-amber-500/45 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="flex items-center gap-1.5 text-sm font-bold text-amber-200">
                    <ShieldAlert className="w-4 h-4 text-amber-400" />
                    <span>Sanctions &amp; Blocus</span>
                  </span>
                  <span className="font-mono-num text-xs font-semibold text-slate-300">Gratuit</span>
                </div>
                <p className="text-xs text-slate-300 leading-snug">
                  -24 relations, hausse des tarifs douaniers à 26% et fermeture commerciale de la frontière.
                </p>
              </button>
            </div>
          )}

          {/* Forceful Takeover Card */}
          {!isAnnexed && !isWar && (
            <div className="p-4 rounded-xl bg-rose-950/40 border border-rose-500/50 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Swords className="w-4 h-4 text-rose-400" />
                    <h3 className="text-sm font-display font-bold text-white">
                      Prise de Contrôle par la Force (Annexion)
                    </h3>
                  </div>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    Lance un assaut blindé visible en 3D à la frontière pour annexer Valmont-sur-Mer,
                    capturer sa trésorerie, son gisement et ses quartiers. Renforcez vos forces via les
                    Commissariats, QG d&apos;Intervention et patrouilles.
                  </p>
                </div>
                <button
                  onClick={onLaunchTakeover}
                  disabled={!assessment.canLaunch}
                  className="shrink-0 px-3.5 py-2 rounded-lg text-xs font-bold bg-rose-700 hover:bg-rose-600 disabled:bg-slate-800 disabled:text-slate-500 border border-rose-400/50 text-white transition-colors cursor-pointer"
                >
                  Assaut ({formatMillions(TAKEOVER_COST)})
                </button>
              </div>

              {/* Balance of Power */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-sky-300 font-semibold">
                    Forces Métropole : {assessment.playerPower}
                  </span>
                  <span className="font-mono-num font-bold text-amber-300">
                    Chances : {assessment.winChance}%
                  </span>
                  <span className="text-rose-300 font-semibold">
                    Défense Valmont : {assessment.neighborPower}
                  </span>
                </div>
                <div className="w-full h-2 bg-rose-900/70 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-sky-500 transition-all duration-300"
                    style={{ width: `${playerPct}%` }}
                  />
                </div>
                {!assessment.canLaunch && assessment.reason && (
                  <div className="text-[11px] font-medium text-amber-300">
                    Condition : {assessment.reason}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
