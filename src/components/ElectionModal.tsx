import React from 'react';
import { Award, RotateCcw, Sparkles, Vote } from 'lucide-react';
import { ElectionResult } from '../types/game';
import { formatMillions } from '../utils/format';

interface ElectionModalProps {
  result: ElectionResult;
  onContinueMandate: () => void;
  onEnableSandbox: () => void;
  onRestartCity: () => void;
}

export const ElectionModal: React.FC<ElectionModalProps> = ({
  result,
  onContinueMandate,
  onEnableSandbox,
  onRestartCity,
}) => {
  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md bg-[#0E1521] border border-white/15 rounded-2xl shadow-2xl overflow-hidden text-slate-100">
        <div
          className={`px-6 py-5 border-b border-white/10 ${
            result.won ? 'bg-emerald-950/60' : 'bg-rose-950/60'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Vote className={`w-6 h-6 ${result.won ? 'text-emerald-400' : 'text-rose-400'}`} />
            <div>
              <h2 className="font-display font-bold text-lg text-white">
                {result.won
                  ? `Réélu pour le Mandat #${result.mandateNumber + 1} !`
                  : `Défaite électorale — Mandat #${result.mandateNumber}`}
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Résultats officiels des élections municipales
              </p>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span className="text-emerald-300">Vous (Maire sortant)</span>
                <span className="font-mono-num text-white">{result.playerShare}%</span>
              </div>
              <div className="w-full h-3 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-500"
                  style={{ width: `${result.playerShare}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span className="text-rose-300">{result.opponentName} (Opposition)</span>
                <span className="font-mono-num text-white">{result.opponentShare}%</span>
              </div>
              <div className="w-full h-3 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-rose-500 transition-all duration-500"
                  style={{ width: `${result.opponentShare}%` }}
                />
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-900/80 border border-white/10 text-xs space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Promesse électorale :</span>
              <span
                className={`font-semibold ${
                  result.promiseFulfilled ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {result.promiseFulfilled ? '✓ Accomplie' : 'Non accomplie'}
              </span>
            </div>
            {result.won && (
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Subvention d'État :</span>
                <span className="font-mono-num font-bold text-emerald-400">
                  +{formatMillions(result.grantAwarded)}
                </span>
              </div>
            )}
          </div>

          {result.won ? (
            <button
              onClick={onContinueMandate}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <Award className="w-4 h-4" />
              <span>Entamer le nouveau mandat</span>
            </button>
          ) : (
            <div className="space-y-2.5">
              <button
                onClick={onEnableSandbox}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Basculer en Mode Maire à Vie (Bac à sable)</span>
              </button>
              <button
                onClick={onRestartCity}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Recommencer une nouvelle ville</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
