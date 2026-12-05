import React, { useState } from 'react';
import {
  Anchor,
  ArrowDownToLine,
  ArrowUpFromLine,
  Building2,
  Bus,
  ChevronDown,
  ChevronUp,
  Compass,
  Cpu,
  Droplets,
  Factory,
  Hammer,
  HeartPulse,
  Home,
  Landmark,
  Layers,
  Minus,
  MousePointer,
  Pickaxe,
  Plane,
  Route,
  Shield,
  ShieldAlert,
  Store,
  Sun,
  Trash2,
  Trees,
  Zap,
} from 'lucide-react';
import {
  BUILDING_DEFS,
  BUS_STOP_COST,
  OverlayMode,
  TERRAFORM_COST,
  TileData,
  ToolCategory,
  ToolId,
} from '../types/game';
import { formatMillions } from '../utils/format';

interface BottomDockProps {
  activeTool: ToolId;
  treasury: number;
  hoveredTile: TileData | null;
  overlayMode: OverlayMode;
  onSelectTool: (tool: ToolId) => void;
  onSelectOverlay: (mode: OverlayMode) => void;
  onOpenMairie: () => void;
}

interface CategoryTheme {
  dotClass: string;
  tabIdle: string;
  tabActive: string;
  toolIdle: string;
  toolActive: string;
  iconClass: string;
}

const CAT_THEMES: Record<ToolCategory, CategoryTheme> = {
  inspect: {
    dotClass: 'bg-[#38bdf8]',
    tabIdle:
      'border-[#38bdf8]/25 text-sky-200/85 hover:text-white hover:border-[#38bdf8]/75 hover:bg-[#38bdf8]/15 hover:shadow-[0_0_12px_rgba(56,189,248,0.35)]',
    tabActive:
      'border-[#38bdf8] bg-[#38bdf8]/22 text-white shadow-[0_0_14px_rgba(56,189,248,0.5)]',
    toolIdle:
      'border-[#38bdf8]/35 bg-[#0f1c2e] text-slate-100 hover:border-[#38bdf8] hover:bg-[#38bdf8]/15 hover:shadow-[0_0_14px_rgba(56,189,248,0.4)]',
    toolActive:
      'border-[#38bdf8] bg-[#38bdf8]/25 text-white shadow-[0_0_16px_rgba(56,189,248,0.55)]',
    iconClass: 'text-[#38bdf8]',
  },
  roads: {
    dotClass: 'bg-[#2563eb]',
    tabIdle:
      'border-[#2563eb]/35 text-blue-200/85 hover:text-white hover:border-[#3b82f6] hover:bg-[#2563eb]/20 hover:shadow-[0_0_12px_rgba(37,99,235,0.4)]',
    tabActive:
      'border-[#3b82f6] bg-[#2563eb]/30 text-white shadow-[0_0_14px_rgba(37,99,235,0.55)]',
    toolIdle:
      'border-[#2563eb]/45 bg-[#101a30] text-slate-100 hover:border-[#3b82f6] hover:bg-[#2563eb]/22 hover:shadow-[0_0_14px_rgba(37,99,235,0.45)]',
    toolActive:
      'border-[#60a5fa] bg-[#2563eb]/35 text-white shadow-[0_0_16px_rgba(37,99,235,0.65)]',
    iconClass: 'text-[#60a5fa]',
  },
  zones: {
    dotClass: 'bg-[#10b981]',
    tabIdle:
      'border-[#10b981]/30 text-emerald-200/85 hover:text-white hover:border-[#10b981] hover:bg-[#10b981]/18 hover:shadow-[0_0_12px_rgba(16,185,129,0.4)]',
    tabActive:
      'border-[#10b981] bg-[#10b981]/25 text-white shadow-[0_0_14px_rgba(16,185,129,0.55)]',
    toolIdle:
      'border-[#10b981]/40 bg-[#0d1f1d] text-slate-100 hover:border-[#10b981] hover:bg-[#10b981]/20 hover:shadow-[0_0_14px_rgba(16,185,129,0.45)]',
    toolActive:
      'border-[#34d399] bg-[#10b981]/30 text-white shadow-[0_0_16px_rgba(16,185,129,0.6)]',
    iconClass: 'text-[#10b981]',
  },
  industry: {
    dotClass: 'bg-[#f59e0b]',
    tabIdle:
      'border-[#f59e0b]/30 text-amber-200/85 hover:text-white hover:border-[#f59e0b] hover:bg-[#f59e0b]/18 hover:shadow-[0_0_12px_rgba(245,158,11,0.4)]',
    tabActive:
      'border-[#f59e0b] bg-[#f59e0b]/25 text-white shadow-[0_0_14px_rgba(245,158,11,0.55)]',
    toolIdle:
      'border-[#f59e0b]/40 bg-[#21190c] text-slate-100 hover:border-[#f59e0b] hover:bg-[#f59e0b]/20 hover:shadow-[0_0_14px_rgba(245,158,11,0.45)]',
    toolActive:
      'border-[#fbbf24] bg-[#f59e0b]/30 text-white shadow-[0_0_16px_rgba(245,158,11,0.6)]',
    iconClass: 'text-[#f59e0b]',
  },
  transport: {
    dotClass: 'bg-[#6366f1]',
    tabIdle:
      'border-[#6366f1]/35 text-indigo-200/85 hover:text-white hover:border-[#6366f1] hover:bg-[#6366f1]/20 hover:shadow-[0_0_12px_rgba(99,102,241,0.4)]',
    tabActive:
      'border-[#818cf8] bg-[#6366f1]/28 text-white shadow-[0_0_14px_rgba(99,102,241,0.55)]',
    toolIdle:
      'border-[#6366f1]/45 bg-[#151633] text-slate-100 hover:border-[#818cf8] hover:bg-[#6366f1]/22 hover:shadow-[0_0_14px_rgba(99,102,241,0.45)]',
    toolActive:
      'border-[#a5b4fc] bg-[#6366f1]/32 text-white shadow-[0_0_16px_rgba(99,102,241,0.65)]',
    iconClass: 'text-[#818cf8]',
  },
  tourism: {
    dotClass: 'bg-[#ec4899]',
    tabIdle:
      'border-[#ec4899]/30 text-pink-200/85 hover:text-white hover:border-[#ec4899] hover:bg-[#ec4899]/18 hover:shadow-[0_0_12px_rgba(236,72,153,0.4)]',
    tabActive:
      'border-[#ec4899] bg-[#ec4899]/25 text-white shadow-[0_0_14px_rgba(236,72,153,0.55)]',
    toolIdle:
      'border-[#ec4899]/40 bg-[#261121] text-slate-100 hover:border-[#f472b6] hover:bg-[#ec4899]/20 hover:shadow-[0_0_14px_rgba(236,72,153,0.45)]',
    toolActive:
      'border-[#f472b6] bg-[#ec4899]/30 text-white shadow-[0_0_16px_rgba(236,72,153,0.6)]',
    iconClass: 'text-[#ec4899]',
  },
  utilities: {
    dotClass: 'bg-[#06b6d4]',
    tabIdle:
      'border-[#06b6d4]/30 text-cyan-200/85 hover:text-white hover:border-[#06b6d4] hover:bg-[#06b6d4]/18 hover:shadow-[0_0_12px_rgba(6,182,212,0.4)]',
    tabActive:
      'border-[#22d3ee] bg-[#06b6d4]/25 text-white shadow-[0_0_14px_rgba(6,182,212,0.55)]',
    toolIdle:
      'border-[#06b6d4]/40 bg-[#0d1f26] text-slate-100 hover:border-[#22d3ee] hover:bg-[#06b6d4]/20 hover:shadow-[0_0_14px_rgba(6,182,212,0.45)]',
    toolActive:
      'border-[#22d3ee] bg-[#06b6d4]/30 text-white shadow-[0_0_16px_rgba(6,182,212,0.6)]',
    iconClass: 'text-[#06b6d4]',
  },
  services: {
    dotClass: 'bg-[#ef4444]',
    tabIdle:
      'border-[#ef4444]/30 text-rose-200/85 hover:text-white hover:border-[#ef4444] hover:bg-[#ef4444]/18 hover:shadow-[0_0_12px_rgba(239,68,68,0.4)]',
    tabActive:
      'border-[#f87171] bg-[#ef4444]/26 text-white shadow-[0_0_14px_rgba(239,68,68,0.55)]',
    toolIdle:
      'border-[#ef4444]/40 bg-[#261116] text-slate-100 hover:border-[#f87171] hover:bg-[#ef4444]/20 hover:shadow-[0_0_14px_rgba(239,68,68,0.45)]',
    toolActive:
      'border-[#fca5a5] bg-[#ef4444]/30 text-white shadow-[0_0_16px_rgba(239,68,68,0.6)]',
    iconClass: 'text-[#ef4444]',
  },
  terraform: {
    dotClass: 'bg-[#a16207]',
    tabIdle:
      'border-[#a16207]/45 text-amber-200/85 hover:text-white hover:border-[#ca8a04] hover:bg-[#a16207]/25 hover:shadow-[0_0_12px_rgba(161,98,7,0.45)]',
    tabActive:
      'border-[#eab308] bg-[#a16207]/35 text-white shadow-[0_0_14px_rgba(161,98,7,0.6)]',
    toolIdle:
      'border-[#a16207]/55 bg-[#1f170a] text-slate-100 hover:border-[#ca8a04] hover:bg-[#a16207]/28 hover:shadow-[0_0_14px_rgba(161,98,7,0.5)]',
    toolActive:
      'border-[#facc15] bg-[#a16207]/40 text-white shadow-[0_0_16px_rgba(161,98,7,0.7)]',
    iconClass: 'text-[#eab308]',
  },
  bulldoze: {
    dotClass: 'bg-[#dc2626]',
    tabIdle:
      'border-[#dc2626]/35 text-red-200/85 hover:text-white hover:border-[#dc2626] hover:bg-[#dc2626]/20 hover:shadow-[0_0_12px_rgba(220,38,38,0.45)]',
    tabActive:
      'border-[#f87171] bg-[#dc2626]/32 text-white shadow-[0_0_14px_rgba(220,38,38,0.6)]',
    toolIdle:
      'border-[#dc2626]/45 bg-[#290f12] text-slate-100 hover:border-[#ef4444] hover:bg-[#dc2626]/24 hover:shadow-[0_0_14px_rgba(220,38,38,0.5)]',
    toolActive:
      'border-[#fca5a5] bg-[#dc2626]/38 text-white shadow-[0_0_16px_rgba(220,38,38,0.7)]',
    iconClass: 'text-[#f87171]',
  },
};

const CATEGORIES: { id: ToolCategory; label: string }[] = [
  { id: 'inspect', label: 'Inspecter' },
  { id: 'roads', label: 'Routes & Bus' },
  { id: 'zones', label: 'Zones R/C/I' },
  { id: 'industry', label: 'Industries' },
  { id: 'transport', label: 'Port & Aéroport' },
  { id: 'tourism', label: 'Tourisme' },
  { id: 'utilities', label: 'Eau & Énergie' },
  { id: 'services', label: 'Police & Services' },
  { id: 'terraform', label: 'Relief' },
  { id: 'bulldoze', label: 'Bulldozer' },
];

const OVERLAY_PILLS: {
  id: OverlayMode;
  label: string;
  swatch: string;
  activeClass: string;
}[] = [
  {
    id: 'normal',
    label: 'Normal',
    swatch: 'bg-slate-400',
    activeClass:
      'bg-slate-600 border-slate-300 text-white shadow-[0_0_10px_rgba(148,163,184,0.5)]',
  },
  {
    id: 'transit',
    label: 'Bus',
    swatch: 'bg-teal-400',
    activeClass:
      'bg-teal-600 border-teal-300 text-white shadow-[0_0_10px_rgba(20,184,166,0.6)]',
  },
  {
    id: 'resources',
    label: 'Ressources',
    swatch: 'bg-[#38bdf8]',
    activeClass:
      'bg-sky-600 border-sky-300 text-white shadow-[0_0_10px_rgba(56,189,248,0.6)]',
  },
  {
    id: 'tourism',
    label: 'Tourisme',
    swatch: 'bg-[#ec4899]',
    activeClass:
      'bg-pink-600 border-pink-300 text-white shadow-[0_0_10px_rgba(236,72,153,0.6)]',
  },
  {
    id: 'crime',
    label: 'Crime',
    swatch: 'bg-[#ef4444]',
    activeClass:
      'bg-rose-600 border-rose-300 text-white shadow-[0_0_10px_rgba(239,68,68,0.6)]',
  },
  {
    id: 'pollution',
    label: 'Pollution',
    swatch: 'bg-[#f59e0b]',
    activeClass:
      'bg-amber-600 border-amber-300 text-white shadow-[0_0_10px_rgba(245,158,11,0.6)]',
  },
];

const TOOL_BUTTONS: {
  id: ToolId;
  cat: ToolCategory;
  label: string;
  cost: number | null;
  isExpensiveWarning?: boolean;
  shortcut: string;
  desc: string;
  accent?: string;
  Icon: React.FC<{ className?: string }>;
}[] = [
  {
    id: 'select',
    cat: 'inspect',
    label: 'Inspecteur',
    cost: null,
    shortcut: 'Échap',
    desc: 'Gérer chaque bâtiment (budget local, marche/arrêt, patrouille, niveau 6)',
    accent: 'text-[#38bdf8]',
    Icon: MousePointer,
  },
  {
    id: 'road',
    cat: 'roads',
    label: 'Route / Pont Auto',
    cost: BUILDING_DEFS.road.cost,
    shortcut: '1',
    desc: 'Relie la ville · Pont automatique sur la mer ou la rivière (1,5 M€ sur eau)',
    accent: 'text-[#60a5fa]',
    Icon: Route,
  },
  {
    id: 'bus_stop',
    cat: 'roads',
    label: 'Arrêt de Bus',
    cost: BUS_STOP_COST,
    shortcut: 'N',
    desc: 'Placez sur une route existante pour créer des lignes de bus et réduire le trafic',
    accent: 'text-teal-300',
    Icon: Bus,
  },
  {
    id: 'residential',
    cat: 'zones',
    label: 'Résidentiel (R)',
    cost: BUILDING_DEFS.residential.cost,
    shortcut: '2',
    desc: 'Loge les citoyens · Évolue jusqu’au gratte-ciel Niveau 6',
    accent: 'text-[#10b981]',
    Icon: Home,
  },
  {
    id: 'commercial',
    cat: 'zones',
    label: 'Commercial (C)',
    cost: BUILDING_DEFS.commercial.cost,
    shortcut: '3',
    desc: 'Tours d’affaires & commerces (Niv. 1 à 6)',
    accent: 'text-[#34d399]',
    Icon: Store,
  },
  {
    id: 'industrial',
    cat: 'zones',
    label: 'Industriel (I)',
    cost: BUILDING_DEFS.industrial.cost,
    shortcut: '4',
    desc: 'Production & camions d’exportation (Niv. 1 à 6)',
    accent: 'text-[#fbbf24]',
    Icon: Factory,
  },
  {
    id: 'metal_mine',
    cat: 'industry',
    label: 'Mine & Fonderie',
    cost: BUILDING_DEFS.metal_mine.cost,
    shortcut: 'M',
    desc: 'Sur gisement de métaux · Exportations massives, stock fini',
    accent: 'text-[#f59e0b]',
    Icon: Pickaxe,
  },
  {
    id: 'hightech_factory',
    cat: 'industry',
    label: 'Usine High-Tech',
    cost: BUILDING_DEFS.hightech_factory.cost,
    shortcut: 'T',
    desc: 'Exporte à très haute marge (+65% avec une mine active)',
    accent: 'text-orange-400',
    Icon: Cpu,
  },
  {
    id: 'seaport',
    cat: 'transport',
    label: 'Port Maritime',
    cost: BUILDING_DEFS.seaport.cost,
    shortcut: 'P',
    desc: 'Sur le littoral · Navires cargos 3D, +35% export & tourisme maritime',
    accent: 'text-[#818cf8]',
    Icon: Anchor,
  },
  {
    id: 'airport',
    cat: 'transport',
    label: 'Aéroport Int.',
    cost: BUILDING_DEFS.airport.cost,
    shortcut: 'I',
    desc: 'Avions de ligne 3D · Afflux majeur de touristes & fret aérien',
    accent: 'text-violet-300',
    Icon: Plane,
  },
  {
    id: 'monument',
    cat: 'tourism',
    label: 'Monument',
    cost: BUILDING_DEFS.monument.cost,
    shortcut: 'K',
    desc: 'Symbole métropolitain · Attire des bus touristiques',
    accent: 'text-[#ec4899]',
    Icon: Landmark,
  },
  {
    id: 'luxury_hotel',
    cat: 'tourism',
    label: 'Hôtel 5★',
    cost: BUILDING_DEFS.luxury_hotel.cost,
    shortcut: 'H',
    desc: 'Haute rentabilité touristique près de la mer ou des sommets',
    accent: 'text-pink-300',
    Icon: Building2,
  },
  {
    id: 'scenic_park',
    cat: 'tourism',
    label: 'Parc Panoramique',
    cost: BUILDING_DEFS.scenic_park.cost,
    shortcut: 'V',
    desc: 'Belvédère littoral ou montagnard · Dépollue (rayon 6)',
    accent: 'text-fuchsia-300',
    Icon: Compass,
  },
  {
    id: 'power_coal',
    cat: 'utilities',
    label: 'Charbon (+145MW)',
    cost: BUILDING_DEFS.power_coal.cost,
    shortcut: '5',
    desc: 'Forte puissance électrique mais polluante',
    accent: 'text-[#eab308]',
    Icon: Zap,
  },
  {
    id: 'power_solar',
    cat: 'utilities',
    label: 'Solaire (+110MW)',
    cost: BUILDING_DEFS.power_solar.cost,
    shortcut: '6',
    desc: 'Énergie 100% propre et silencieuse',
    accent: 'text-yellow-300',
    Icon: Sun,
  },
  {
    id: 'water_tower',
    cat: 'utilities',
    label: "Château d'Eau",
    cost: BUILDING_DEFS.water_tower.cost,
    shortcut: '7',
    desc: '+150 m³ · Bonus +30% près de l’eau',
    accent: 'text-[#06b6d4]',
    Icon: Droplets,
  },
  {
    id: 'police',
    cat: 'services',
    label: 'Commissariat',
    cost: BUILDING_DEFS.police.cost,
    shortcut: '9',
    desc: 'Sécurité de quartier (rayon 9)',
    accent: 'text-[#ef4444]',
    Icon: Shield,
  },
  {
    id: 'police_hq',
    cat: 'services',
    label: "QG d'Intervention",
    cost: BUILDING_DEFS.police_hq.cost,
    shortcut: 'G',
    desc: 'Démantèle les trafics d’armes (rayon 15)',
    accent: 'text-rose-300',
    Icon: ShieldAlert,
  },
  {
    id: 'park',
    cat: 'services',
    label: 'Parc Urbain',
    cost: BUILDING_DEFS.park.cost,
    shortcut: '8',
    desc: '+Valeur foncière & absorbe la pollution (rayon 5)',
    accent: 'text-emerald-300',
    Icon: Trees,
  },
  {
    id: 'hospital',
    cat: 'services',
    label: 'Hôpital',
    cost: BUILDING_DEFS.hospital.cost,
    shortcut: '0',
    desc: 'Santé & espérance de vie (rayon 10)',
    accent: 'text-red-400',
    Icon: HeartPulse,
  },
  {
    id: 'waste',
    cat: 'services',
    label: 'Déchetterie',
    cost: BUILDING_DEFS.waste.cost,
    shortcut: 'O',
    desc: 'Collecte des ordures dans un rayon de 12 cases',
    accent: 'text-orange-300',
    Icon: Trash2,
  },
  {
    id: 'terraform_dig',
    cat: 'terraform',
    label: 'Creuser (-0,65m)',
    cost: TERRAFORM_COST,
    isExpensiveWarning: true,
    shortcut: 'X',
    desc: 'Creuse une crique/chenal · Sous 0,0m, la mer entre ! Coût massif',
    accent: 'text-amber-400',
    Icon: ArrowDownToLine,
  },
  {
    id: 'terraform_raise',
    cat: 'terraform',
    label: 'Élever (+0,65m)',
    cost: TERRAFORM_COST,
    isExpensiveWarning: true,
    shortcut: 'R',
    desc: 'Sculpte collines et sommets enneigés (>2,8m) · Coût massif',
    accent: 'text-yellow-400',
    Icon: ArrowUpFromLine,
  },
  {
    id: 'terraform_level',
    cat: 'terraform',
    label: 'Aplanir (0,30m)',
    cost: TERRAFORM_COST,
    isExpensiveWarning: true,
    shortcut: 'L',
    desc: 'Nivelle le relief pour bâtir · Coût massif',
    accent: 'text-orange-300',
    Icon: Minus,
  },
  {
    id: 'bulldoze',
    cat: 'bulldoze',
    label: 'Bulldozer',
    cost: null,
    shortcut: 'B',
    desc: 'Détruit arrêts de bus, routes et bâtiments (+50% remb.)',
    accent: 'text-[#dc2626]',
    Icon: Hammer,
  },
];

const TERRAIN_LABELS: Record<string, string> = {
  grass: 'Plaine',
  water: 'Mer / Estuaire',
  sand: 'Plage / Littoral',
  metal: 'Gisement Métaux',
  forest: 'Forêt',
  fertile: 'Terres Fertiles',
  hill: 'Colline',
  mountain: 'Montagne',
};

export const BottomDock: React.FC<BottomDockProps> = ({
  activeTool,
  treasury,
  hoveredTile,
  overlayMode,
  onSelectTool,
  onSelectOverlay,
  onOpenMairie,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [activeCat, setActiveCat] = useState<ToolCategory>('zones');

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key.toLowerCase() === 'u') {
        setCollapsed((c) => !c);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleSelectCat = (cat: ToolCategory) => {
    setActiveCat(cat);
    const first = TOOL_BUTTONS.find((t) => t.cat === cat);
    if (first) onSelectTool(first.id);
  };

  const activeToolObj = TOOL_BUTTONS.find((t) => t.id === activeTool);
  const visibleCat = activeToolObj ? activeToolObj.cat : activeCat;
  const visibleTools = TOOL_BUTTONS.filter((t) => t.cat === visibleCat);
  const isTerraform =
    activeTool === 'terraform_dig' ||
    activeTool === 'terraform_raise' ||
    activeTool === 'terraform_level';

  return (
    <div
      className={`pointer-events-none fixed left-0 right-0 bottom-0 z-20 flex flex-col items-center px-2 pb-1.5 transition-transform duration-200 ${
        collapsed ? 'translate-y-[calc(100%-24px)]' : 'translate-y-0'
      }`}
    >
      {/* Accessible Collapse Handle */}
      <button
        onClick={() => setCollapsed((c) => !c)}
        className="pointer-events-auto flex items-center gap-1.5 px-3.5 py-0.5 rounded-t-lg bg-[#090f1a]/95 border border-b-0 border-white/20 text-[10px] font-semibold text-slate-200 hover:text-white cursor-pointer"
        title="Masquer / Afficher la barre (U)"
      >
        {collapsed ? <ChevronUp className="w-3 h-3 text-sky-400" /> : <ChevronDown className="w-3 h-3 text-sky-400" />}
        <span>{collapsed ? 'Afficher la barre' : 'Réduire'}</span>
      </button>

      {/* Full-Width Compact 2-Line Dock */}
      <div className="pointer-events-auto w-full bg-[#090f1a]/94 border border-white/18 rounded-xl shadow-[0_12px_36px_rgba(0,0,0,0.65)] overflow-hidden">
        {/* Line 1: Category Tabs + Layer Pills & Mairie */}
        <div className="flex items-center justify-between gap-2 px-2.5 py-1 border-b border-white/10 bg-[#0d1524]">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0 py-0.5">
            {CATEGORIES.map((cat) => {
              const isActive = visibleCat === cat.id;
              const theme = CAT_THEMES[cat.id];
              return (
                <button
                  key={cat.id}
                  onClick={() => handleSelectCat(cat.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive ? theme.tabActive : theme.tabIdle
                  }`}
                >
                  <span className={`w-2 h-2 rounded-xs shrink-0 ${theme.dotClass}`} />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 shrink-0 overflow-x-auto no-scrollbar max-w-[44vw] lg:max-w-none pl-2 border-l border-white/10">
            <Layers className="w-3.5 h-3.5 text-slate-400 mr-0.5 hidden xl:inline shrink-0" />
            {OVERLAY_PILLS.map((ov) => {
              const active = overlayMode === ov.id;
              return (
                <button
                  key={ov.id}
                  onClick={() => onSelectOverlay(ov.id)}
                  className={`flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? ov.activeClass
                      : 'bg-slate-800/80 border-white/15 text-slate-300 hover:text-white hover:border-white/40 hover:bg-slate-700/80'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-xs shrink-0 ${ov.swatch}`} />
                  <span>{ov.label}</span>
                </button>
              );
            })}
            <button
              onClick={onOpenMairie}
              className="flex items-center gap-1 ml-0.5 px-2.5 py-0.5 rounded-md border border-amber-400/70 bg-amber-500/20 text-[10.5px] font-bold text-amber-200 hover:text-white hover:bg-amber-500/35 hover:shadow-[0_0_12px_rgba(245,158,11,0.5)] transition-all whitespace-nowrap shrink-0 cursor-pointer"
              title="Ouvrir la Mairie"
            >
              <span className="w-2 h-2 rounded-xs bg-amber-400 shrink-0" />
              <span>Mairie</span>
            </button>
          </div>
        </div>

        {/* Line 2: Active Category Tools + Tile Coords / Tool Details */}
        <div className="flex items-center justify-between gap-3 px-2.5 py-1.5 bg-[#0b121f]">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0 py-0.5">
            {visibleTools.map((tool) => {
              const selected = activeTool === tool.id;
              const theme = CAT_THEMES[tool.cat];
              const displayCost =
                tool.id === 'road' && hoveredTile && hoveredTile.elevation < 0 ? 1.5 : tool.cost;
              const affordable = displayCost === null || treasury >= displayCost;
              const Icon = tool.Icon;
              return (
                <button
                  key={tool.id}
                  onClick={() => onSelectTool(tool.id)}
                  title={tool.desc}
                  className={`flex items-center gap-2 px-2.5 py-1 rounded-lg border text-left transition-all shrink-0 cursor-pointer ${
                    selected ? theme.toolActive : theme.toolIdle
                  } ${!affordable ? 'opacity-55' : ''}`}
                >
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${tool.accent ?? theme.iconClass}`} />
                  <div className="flex items-baseline gap-1.5 leading-tight">
                    <span className="text-[11px] font-bold whitespace-nowrap text-white">
                      {tool.label}
                    </span>
                    <span className="font-mono-num text-[9.5px] text-slate-300">
                      [{tool.shortcut}]
                    </span>
                    <span className="text-[10.5px] font-mono-num whitespace-nowrap">
                      {displayCost !== null ? (
                        <span
                          className={
                            tool.isExpensiveWarning || !affordable
                              ? 'text-rose-300 font-bold'
                              : 'text-emerald-300 font-semibold'
                          }
                        >
                          {tool.isExpensiveWarning
                            ? `-${formatMillions(displayCost)}`
                            : formatMillions(displayCost)}
                        </span>
                      ) : (
                        <span className="text-slate-300">
                          {tool.id === 'bulldoze' ? '+50%' : 'Libre'}
                        </span>
                      )}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Strip: Hovered Tile Telemetry or Active Tool Desc */}
          <div className="hidden md:flex items-center gap-2 shrink-0 border-l border-white/10 pl-3 text-[11px] text-slate-300 max-w-[420px] truncate">
            {hoveredTile ? (
              <div className="flex items-center gap-1.5 truncate">
                <span className="font-mono-num text-sky-300 font-semibold">
                  [{hoveredTile.x},{hoveredTile.z}]
                </span>
                <span className="text-white font-semibold truncate">
                  {hoveredTile.building !== 'none'
                    ? hoveredTile.building === 'road' && hoveredTile.elevation < 0
                      ? 'Pont Routier'
                      : BUILDING_DEFS[hoveredTile.building].name
                    : TERRAIN_LABELS[hoveredTile.terrain]}
                </span>
                {hoveredTile.hasBusStop && (
                  <span className="text-teal-300 font-semibold">· Arrêt Bus</span>
                )}
                <span className="font-mono-num text-slate-400">
                  · {hoveredTile.elevation.toFixed(2)}m
                </span>
                {hoveredTile.terrain === 'metal' && (
                  <span className="font-mono-num text-sky-300 font-semibold">
                    · {hoveredTile.metalStock.toLocaleString('fr-FR')}t
                  </span>
                )}
                {isTerraform && (
                  <span className="font-mono-num font-bold text-rose-400">
                    · -{formatMillions(TERRAFORM_COST)}
                  </span>
                )}
              </div>
            ) : activeToolObj ? (
              <span className="truncate text-slate-300">
                <strong className="text-white">{activeToolObj.label} :</strong> {activeToolObj.desc}
              </span>
            ) : (
              <span className="truncate text-slate-400">
                ZQSD / Flèches : Caméra · A/E ou Clic droit : Orbite · Molette : Zoom
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
