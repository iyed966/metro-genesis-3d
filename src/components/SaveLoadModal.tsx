import React, { useRef, useState } from 'react';
import { Download, Map, RotateCcw, Save, Upload, X } from 'lucide-react';

interface SaveLoadModalProps {
  hasLocalSave: boolean;
  onSaveLocal: () => void;
  onLoadLocal: () => void;
  onExportJson: () => void;
  onImportJson: (jsonText: string) => void;
  onNewMap: (withStarterTown: boolean) => void;
  onClose: () => void;
}

export const SaveLoadModal: React.FC<SaveLoadModalProps> = ({
  hasLocalSave,
  onSaveLocal,
  onLoadLocal,
  onExportJson,
  onImportJson,
  onNewMap,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        onImportJson(String(reader.result));
        setFeedback('Ville importée avec succès.');
      } catch {
        setFeedback('Fichier JSON invalide.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4">
      <div className="w-full max-w-lg bg-[#0E1521] border border-white/12 rounded-2xl shadow-2xl overflow-hidden text-slate-100">
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900/90 border-b border-white/10">
          <div>
            <h2 className="font-display font-bold text-lg text-white">
              Gestion de la Ville & Sauvegardes
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Sauvegarde locale, exportation JSON ou génération d'une nouvelle carte
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {feedback && (
            <div className="px-3 py-2 rounded-lg bg-emerald-950/70 border border-emerald-500/40 text-xs text-emerald-200">
              {feedback}
            </div>
          )}

          {/* LocalStorage & JSON */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-300">Sauvegarde & Export</h3>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => {
                  onSaveLocal();
                  setFeedback('Ville sauvegardée dans le navigateur.');
                }}
                className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Sauvegarder</span>
              </button>

              <button
                onClick={() => {
                  onLoadLocal();
                  onClose();
                }}
                disabled={!hasLocalSave}
                className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Charger sauvegarde</span>
              </button>

              <button
                onClick={() => {
                  onExportJson();
                  setFeedback('Exportation JSON téléchargée.');
                }}
                className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4 text-sky-400" />
                <span>Exporter JSON</span>
              </button>

              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4 text-amber-400" />
                <span>Importer JSON</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          </div>

          {/* New Map */}
          <div className="space-y-2.5 pt-4 border-t border-white/10">
            <h3 className="text-xs font-semibold text-slate-300">Nouvelle Carte 48×48</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                onClick={() => {
                  onNewMap(true);
                  onClose();
                }}
                className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-xs font-semibold bg-sky-700 hover:bg-sky-600 text-white transition-colors cursor-pointer"
              >
                <Map className="w-4 h-4" />
                <span>Nouvelle ville (amorcée)</span>
              </button>

              <button
                onClick={() => {
                  onNewMap(false);
                  onClose();
                }}
                className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
              >
                <Map className="w-4 h-4 text-emerald-400" />
                <span>Vallée vierge (bac à sable)</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
