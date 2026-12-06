import React, { useState } from 'react';
import {
  Award,
  CheckCircle2,
  Landmark,
  PiggyBank,
  ShieldAlert,
  Skull,
  Sliders,
  X,
} from 'lucide-react';
import {
  CampaignPromise,
  CityMetrics,
  GANG_PACT_DAILY_INCOME,
  GANG_PACT_SIGNING_BONUS,
  MayorState,
  PoliciesState,
  TICKS_PER_DAY,
} from '../types/game';
import { LOAN_CATALOG } from '../engine/mayorAndChirper';
import { formatMillions } from '../utils/format';

interface MairieModalProps {
  policies: PoliciesState;
  metrics: CityMetrics;
  mayor: MayorState;
  onUpdatePolicies: (next: PoliciesState) => void;
  onToggleGangPact: () => void;
  onSelectPromise: (promise: CampaignPromise) => void;
  onTakeLoan: (loanId: string) => void;
  onRepayLoan: (loanId: string) => void;
  onClose: () => void;
}

type MairieTab = 'taxes' | 'police' | 'mandate' | 'loans' | 'decrees';

export const MairieModal: React.FC<MairieModalProps> = ({
  policies,
  metrics,
  mayor,
  onUpdatePolicies,
  onToggleGangPact,
  onSelectPromise,
  onTakeLoan,
  onRepayLoan,
  onClose,
}) => {
  const [tab, setTab] = useState<MairieTab>('taxes');
  const eco = metrics.economy;

  const toggleDecree = (
    key: 'freeTransit' | 'carbonTax' | 'businessDistrict' | 'recyclingProgram',
  ) => {
    onUpdatePolicies({ ...policies, [key]: !policies[key] });
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4">
      <div className="w-full max-w-2xl bg-[#0E1521] border border-white/12 rounded-2xl shadow-2xl overflow-hidden text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900/90 border-b border-white/10">
          <div className="flex items-center gap-3">
            <Landmark className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-display font-bold text-lg text-white">
                Hôtel de Ville — Mandat #{mayor.mandateNumber}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Approbation : {mayor.approval}% ·{' '}
                {mayor.sandboxMode
                  ? 'Mode Maire à Vie actif'
                  : `${mayor.daysRemaining} jours avant l'élection`}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 px-6 pt-3 bg-slate-900/50 border-b border-white/10 overflow-x-auto no-scrollbar">
          {[
            { id: 'taxes' as const, label: 'Fiscalité & Finances', Icon: Sliders },
            { id: 'police' as const, label: 'Police & Gangs', Icon: ShieldAlert },
            { id: 'mandate' as const, label: 'Promesse & Mandat', Icon: Award },
            { id: 'loans' as const, label: 'Emprunts Bancaires', Icon: PiggyBank },
            { id: 'decrees' as const, label: 'Décrets Urbains', Icon: CheckCircle2 },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-t-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === id
                  ? 'bg-[#0E1521] text-white border-t border-x border-white/12'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="p-6 max-h-[68vh] overflow-y-auto hud-scroll">
          {tab === 'taxes' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <h3 className="text-xs font-semibold text-slate-300 border-b border-white/10 pb-2">
                  Impôts sectoriels (Optimum : 9%)
                </h3>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-emerald-400 font-medium">Résidentiel (R)</span>
                    <span className="font-mono-num font-semibold text-white">{policies.taxRes}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={25}
                    value={policies.taxRes}
                    onChange={(e) =>
                      onUpdatePolicies({ ...policies, taxRes: Number(e.target.value) })
                    }
                    className="w-full metro-slider"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-blue-400 font-medium">Commercial (C)</span>
                    <span className="font-mono-num font-semibold text-white">{policies.taxCom}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={25}
                    value={policies.taxCom}
                    onChange={(e) =>
                      onUpdatePolicies({ ...policies, taxCom: Number(e.target.value) })
                    }
                    className="w-full metro-slider"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-amber-400 font-medium">Industriel & Mines (I)</span>
                    <span className="font-mono-num font-semibold text-white">{policies.taxInd}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={25}
                    value={policies.taxInd}
                    onChange={(e) =>
                      onUpdatePolicies({ ...policies, taxInd: Number(e.target.value) })
                    }
                    className="w-full metro-slider"
                  />
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="text-xs font-semibold text-slate-300 border-b border-white/10 pb-2">
                  Budgets Publics (50% – 150%)
                </h3>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-amber-300 font-medium">Budget Électricité</span>
                    <span className="font-mono-num font-semibold text-white">
                      {policies.powerBudget}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={150}
                    step={5}
                    value={policies.powerBudget}
                    onChange={(e) =>
                      onUpdatePolicies({ ...policies, powerBudget: Number(e.target.value) })
                    }
                    className="w-full metro-slider"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-cyan-300 font-medium">Budget Eau</span>
                    <span className="font-mono-num font-semibold text-white">
                      {policies.waterBudget}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={150}
                    step={5}
                    value={policies.waterBudget}
                    onChange={(e) =>
                      onUpdatePolicies({ ...policies, waterBudget: Number(e.target.value) })
                    }
                    className="w-full metro-slider"
                  />
                </div>

                <div className="p-3 rounded-xl bg-slate-900/80 border border-white/10 text-xs space-y-1">
                  <div className="flex justify-between text-slate-300">
                    <span>Impôts R / C / I</span>
                    <span className="font-mono-num text-emerald-400">
                      +{formatMillions((eco.taxResIncome + eco.taxComIncome + eco.taxIndIncome) * TICKS_PER_DAY)}/j
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-300">
                    <span>Exportations (usines, mines, ports)</span>
                    <span className="font-mono-num text-sky-300">
                      +{formatMillions(eco.exportIncome * TICKS_PER_DAY)}/j
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-300">
                    <span>Tourisme &amp; Aéroport ({metrics.tourismAppeal}% attrait)</span>
                    <span className="font-mono-num text-amber-300">
                      +{formatMillions(eco.tourismIncome * TICKS_PER_DAY)}/j
                    </span>
                  </div>
                  {eco.neighborTradeIncome > 0 && (
                    <div className="flex justify-between text-slate-300">
                      <span>Commerce frontalier (Valmont)</span>
                      <span className="font-mono-num text-violet-300">
                        +{formatMillions(eco.neighborTradeIncome * TICKS_PER_DAY)}/j
                      </span>
                    </div>
                  )}
                  {policies.gangPact && (
                    <div className="flex justify-between text-rose-300">
                      <span>Pacte secret des Gangs</span>
                      <span className="font-mono-num">
                        +{formatMillions(eco.gangPactIncome * TICKS_PER_DAY)}/j
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-rose-400 pt-1 border-t border-white/8">
                    <span>Dépenses publiques &amp; dettes</span>
                    <span className="font-mono-num font-semibold">
                      -{formatMillions(eco.totalExpense * TICKS_PER_DAY)}/j
                    </span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-white/10 font-semibold text-white">
                    <span>Flux net quotidien</span>
                    <span
                      className={`font-mono-num ${
                        eco.netPerDay >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatMillions(eco.netPerDay, true)}/j
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'police' && (
            <div className="space-y-5">
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-3 rounded-xl bg-slate-900/80 border border-white/10">
                  <div className="text-[11px] text-slate-400">Indice Criminalité</div>
                  <div
                    className={`font-mono-num text-lg font-bold mt-0.5 ${
                      metrics.crimeIndex >= 35 ? 'text-rose-400' : 'text-emerald-400'
                    }`}
                  >
                    {metrics.crimeIndex}%
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-900/80 border border-white/10">
                  <div className="text-[11px] text-slate-400">Foyers de Trafic</div>
                  <div
                    className={`font-mono-num text-lg font-bold mt-0.5 ${
                      metrics.traffickingFoci > 0 ? 'text-rose-400' : 'text-slate-100'
                    }`}
                  >
                    {metrics.traffickingFoci}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-900/80 border border-white/10">
                  <div className="text-[11px] text-slate-400">Manifestations</div>
                  <div
                    className={`font-mono-num text-lg font-bold mt-0.5 ${
                      metrics.activeProtests > 0 ? 'text-amber-400' : 'text-slate-100'
                    }`}
                  >
                    {metrics.activeProtests}
                  </div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-blue-300 font-medium">
                    Budget &amp; Effectifs de Police (Patrouilles : {formatMillions(eco.patrolsCost * TICKS_PER_DAY)}/j)
                  </span>
                  <span className="font-mono-num font-semibold text-white">
                    {policies.securityBudget}%
                  </span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={150}
                  step={5}
                  value={policies.securityBudget}
                  onChange={(e) =>
                    onUpdatePolicies({ ...policies, securityBudget: Number(e.target.value) })
                  }
                  className="w-full metro-slider"
                />
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold text-slate-300">
                  Doctrine d&apos;Intervention Policière
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    onClick={() =>
                      onUpdatePolicies({ ...policies, policeApproach: 'prevention' })
                    }
                    className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      policies.policeApproach === 'prevention'
                        ? 'bg-sky-950/60 border-sky-400/80 text-white'
                        : 'bg-slate-900/70 border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-semibold">Prévention &amp; Îlotage</span>
                      {policies.policeApproach === 'prevention' && (
                        <span className="text-[10px] font-bold text-sky-300">ACTIF</span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 leading-snug">
                      Désamorce pacifiquement les manifestations, +3% bonheur, budget maîtrisé.
                    </p>
                  </button>

                  <button
                    onClick={() => onUpdatePolicies({ ...policies, policeApproach: 'firm' })}
                    className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      policies.policeApproach === 'firm'
                        ? 'bg-rose-950/55 border-rose-500/80 text-white'
                        : 'bg-slate-900/70 border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-semibold">Brigade Spéciale (Ferme)</span>
                      {policies.policeApproach === 'firm' && (
                        <span className="text-[10px] font-bold text-rose-300">ACTIF</span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 leading-snug">
                      Démantèle rapidement les trafics d&apos;armes (+28% sécurité), coûte +25% et peut tendre les manifs.
                    </p>
                  </button>
                </div>
              </div>

              {/* Secret Gang Pact Card */}
              <div
                className={`p-4 rounded-xl border ${
                  policies.gangPact
                    ? 'bg-rose-950/50 border-rose-500/70'
                    : 'bg-slate-900/85 border-amber-500/30'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Skull className={`w-4 h-4 ${policies.gangPact ? 'text-rose-400' : 'text-amber-400'}`} />
                      <h3 className="text-sm font-display font-bold text-white">
                        Pacte Secret avec les Gangs
                      </h3>
                      <span
                        className={`text-[10px] font-mono-num font-bold px-1.5 py-0.5 rounded ${
                          policies.gangPact
                            ? 'bg-rose-600/30 text-rose-200 border border-rose-400/50'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {policies.gangPact ? 'PACTE ACTIF' : 'INACTIF'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                      {policies.gangPact
                        ? `Vous percevez +${formatMillions(GANG_PACT_DAILY_INCOME)}/jour d'argent sale. En échange, la criminalité explose (+40%), les policiers sont corrompus (-48%), le tourisme s'effondre et des trafics/émeutes éclatent. Rompre le pacte déclenchera des représailles temporaires.`
                        : `Recevez immédiatement +${formatMillions(GANG_PACT_SIGNING_BONUS)} en cash et +${formatMillions(GANG_PACT_DAILY_INCOME)}/jour en fermant les yeux sur les trafics d'armes. Risque majeur : explosion du crime, chute du tourisme et scandale citoyen.`}
                    </p>
                  </div>
                  <button
                    onClick={onToggleGangPact}
                    className={`shrink-0 px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      policies.gangPact
                        ? 'bg-emerald-700 hover:bg-emerald-600 border-emerald-400/50 text-white'
                        : 'bg-rose-700 hover:bg-rose-600 border-rose-400/50 text-white'
                    }`}
                  >
                    {policies.gangPact ? 'Rompre le Pacte' : `Signer (+${formatMillions(GANG_PACT_SIGNING_BONUS)})`}
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'mandate' && (
            <div className="space-y-5">
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-3 rounded-xl bg-slate-900/80 border border-white/10">
                  <div className="text-[11px] text-slate-400">Approbation</div>
                  <div className="font-mono-num text-lg font-bold text-emerald-400 mt-0.5">
                    {mayor.approval}%
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-900/80 border border-white/10">
                  <div className="text-[11px] text-slate-400">Chômage</div>
                  <div className="font-mono-num text-lg font-bold text-slate-100 mt-0.5">
                    {metrics.unemploymentRate}%
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-900/80 border border-white/10">
                  <div className="text-[11px] text-slate-400">Métal extrait</div>
                  <div className="font-mono-num text-lg font-bold text-sky-400 mt-0.5">
                    {metrics.metalExtractedTotal.toLocaleString('fr-FR')} t
                  </div>
                </div>
              </div>

              {mayor.activePromise ? (
                <div
                  className={`p-4 rounded-xl border ${
                    mayor.activePromise.fulfilled
                      ? 'bg-emerald-950/45 border-emerald-500/60'
                      : 'bg-slate-900/80 border-amber-400/40'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-amber-300">
                      Promesse Électorale Active
                    </span>
                    <span
                      className={`text-xs font-semibold ${
                        mayor.activePromise.fulfilled ? 'text-emerald-400' : 'text-slate-300'
                      }`}
                    >
                      {mayor.activePromise.fulfilled ? '✓ Tenue (+12% popularité)' : 'En cours'}
                    </span>
                  </div>
                  <div className="font-display font-bold text-base text-white">
                    {mayor.activePromise.title}
                  </div>
                  <p className="text-xs text-slate-300 mt-1">{mayor.activePromise.description}</p>
                  <div className="mt-3 text-xs font-mono-num text-slate-200">
                    Progression : {mayor.activePromise.currentValue} / {mayor.activePromise.targetValue}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <h3 className="text-xs font-semibold text-slate-300">
                    Choisissez votre Promesse Électorale pour ce mandat :
                  </h3>
                  <div className="grid grid-cols-1 gap-2.5">
                    {mayor.promiseChoices.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => onSelectPromise(p)}
                        className="p-3.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-white/12 hover:border-amber-400/60 text-left transition-colors cursor-pointer"
                      >
                        <div className="font-semibold text-sm text-white">{p.title}</div>
                        <div className="text-xs text-slate-400 mt-0.5">{p.description}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'loans' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-xs font-semibold text-slate-300 mb-2.5">
                  Contracter un emprunt bancaire
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {LOAN_CATALOG.map((loan) => {
                    const alreadyActive = mayor.loans.some((l) => l.id === loan.id);
                    return (
                      <div
                        key={loan.id}
                        className="p-3.5 rounded-xl bg-slate-900/80 border border-white/10 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="text-xs font-semibold text-white">{loan.label}</div>
                          <div className="font-mono-num text-base font-bold text-emerald-400 mt-1">
                            +{formatMillions(loan.principal)}
                          </div>
                          <div className="text-[11px] font-mono-num text-slate-400 mt-1">
                            Mensualité : -{formatMillions(loan.paymentPerTick * TICKS_PER_DAY)}/j
                          </div>
                        </div>
                        <button
                          onClick={() => onTakeLoan(loan.id)}
                          disabled={alreadyActive}
                          className="w-full py-1.5 px-3 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white transition-colors cursor-pointer"
                        >
                          {alreadyActive ? 'Emprunt en cours' : 'Emprunter'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 border-t border-white/10">
                <h3 className="text-xs font-semibold text-slate-300 mb-2.5">
                  Emprunts en cours ({mayor.loans.length})
                </h3>
                {mayor.loans.length === 0 ? (
                  <p className="text-xs text-slate-400">Aucune dette municipale active.</p>
                ) : (
                  <div className="space-y-2">
                    {mayor.loans.map((l) => (
                      <div
                        key={l.id}
                        className="flex items-center justify-between p-3 rounded-lg bg-slate-900/70 border border-white/10 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-white">{l.label}</div>
                          <div className="font-mono-num text-slate-400">
                            Restant : {formatMillions(l.remaining)} · {formatMillions(l.paymentPerTick * TICKS_PER_DAY)}/j
                          </div>
                        </div>
                        <button
                          onClick={() => onRepayLoan(l.id)}
                          disabled={metrics.treasury < l.remaining}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold cursor-pointer"
                        >
                          Solder ({formatMillions(l.remaining)})
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'decrees' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                {
                  key: 'freeTransit' as const,
                  title: 'Transports gratuits',
                  desc: '-35% trafic automobile, +6% bonheur, plus de bus 3D sur les routes',
                  cost: '~16 M€/j + pop.',
                },
                {
                  key: 'carbonTax' as const,
                  title: 'Taxe écologique',
                  desc: '-28% pollution industrielle, +recettes vertes, -12% demande I',
                  cost: 'Génère des recettes',
                },
                {
                  key: 'businessDistrict' as const,
                  title: "Quartier d'affaires",
                  desc: '+25% recettes commerciales, accélère l’évolution C vers Niv. 6',
                  cost: '~21 M€/j + emplois C',
                },
                {
                  key: 'recyclingProgram' as const,
                  title: 'Recyclage citoyen',
                  desc: 'Réduit de 30% la production de déchets de toute la ville',
                  cost: '~13 M€/j + pop.',
                },
              ].map((d) => {
                const active = policies[d.key];
                return (
                  <button
                    key={d.key}
                    onClick={() => toggleDecree(d.key)}
                    className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-950/50 border-emerald-500/70 text-white'
                        : 'bg-slate-900/70 border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-semibold">{d.title}</span>
                      <span
                        className={`text-[11px] font-mono-num font-semibold ${
                          active ? 'text-emerald-400' : 'text-slate-500'
                        }`}
                      >
                        {active ? 'ACTIF' : 'INACTIF'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-snug">{d.desc}</p>
                    <div className="text-[10px] font-mono-num text-slate-500 mt-1.5">{d.cost}</div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
