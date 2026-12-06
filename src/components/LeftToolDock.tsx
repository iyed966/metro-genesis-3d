import React, { useState } from 'react';
import {
  Anchor,
  ArrowDownToLine,
  ArrowUpFromLine,
  Building2,
  Bus,
  ChevronLeft,
  ChevronRight,
  Compass,
  Cpu,
  Droplets,
  Factory,
  FerrisWheel,
  Flag,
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
  Snowflake,
  Store,
  Sun,
  TrainFront,
  Trash2,
  Trees,
  Warehouse,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import {
  BUILDING_DEFS,
  BUS_STOP_COST,
  NeighborStance,
  OverlayMode,
  RAIL_BRIDGE_COST,
  TERRAFORM_COST,
  TileData,
  ToolCategory,
  ToolId,
} from '../types/game';
import { formatMillions } from '../utils/format';

interface LeftToolDockProps {
  activeTool: ToolId;
  treasury: number;
  hoveredTile: TileData | null;
  overlayMode: OverlayMode;
  neighborStance: NeighborStance;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onSelectTool: (tool: ToolId) => void;
  onSelectOverlay: (mode: OverlayMode) => void;
  onOpenMairie: () => void;
  onOpenDiplomacy: () => void;
}

interface CategoryTheme {
  dotClass: string;
  railIdle: string;
  railActive: string;
  toolIdle: string;
  toolActive: string;
  iconClass: string;
}

const CAT_THEMES: Record<ToolCategory, CategoryTheme> = {
  inspect: {
    dotClass: 'bg-[#38bdf8]',
    railIdle:
      'border-[#38bdf8]/25 text-sky-300/85 hover:text-white hover:border-[#38bdf8]/80 hover:bg-[#38bdf8]/18',
    railActive:
      'border-[#38bdf8] bg-[#38bdf8]/25 text-white shadow-[0_0_12px_rgba(56,189,248,0.55)]',
    toolIdle:
      'border-[#38bdf8]/35 bg-[#0f1c2e] text-slate-100 hover:border-[#38bdf8] hover:bg-[#38bdf8]/15',
    toolActive:
      'border-[#38bdf8] bg-[#38bdf8]/25 text-white shadow-[0_0_14px_rgba(56,189,248,0.55)]',
    iconClass: 'text-[#38bdf8]',
  },
  roads: {
    dotClass: 'bg-[#2563eb]',
    railIdle:
      'border-[#2563eb]/35 text-blue-300/85 hover:text-white hover:border-[#3b82f6] hover:bg-[#2563eb]/20',
    railActive:
      'border-[#3b82f6] bg-[#2563eb]/32 text-white shadow-[0_0_12px_rgba(37,99,235,0.55)]',
    toolIdle:
      'border-[#2563eb]/45 bg-[#101a30] text-slate-100 hover:border-[#3b82f6] hover:bg-[#2563eb]/22',
    toolActive:
      'border-[#60a5fa] bg-[#2563eb]/35 text-white shadow-[0_0_14px_rgba(37,99,235,0.65)]',
    iconClass: 'text-[#60a5fa]',
  },
  rail: {
    dotClass: 'bg-[#8b5cf6]',
    railIdle:
      'border-[#8b5cf6]/35 text-violet-300/85 hover:text-white hover:border-[#a78bfa] hover:bg-[#8b5cf6]/20',
    railActive:
      'border-[#a78bfa] bg-[#8b5cf6]/30 text-white shadow-[0_0_12px_rgba(139,92,246,0.6)]',
    toolIdle:
      'border-[#8b5cf6]/45 bg-[#19132e] text-slate-100 hover:border-[#a78bfa] hover:bg-[#8b5cf6]/22',
    toolActive:
      'border-[#c4b5fd] bg-[#8b5cf6]/35 text-white shadow-[0_0_14px_rgba(139,92,246,0.65)]',
    iconClass: 'text-[#a78bfa]',
  },
  zones: {
    dotClass: 'bg-[#10b981]',
    railIdle:
      'border-[#10b981]/30 text-emerald-300/85 hover:text-white hover:border-[#10b981] hover:bg-[#10b981]/18',
    railActive:
      'border-[#10b981] bg-[#10b981]/25 text-white shadow-[0_0_12px_rgba(16,185,129,0.55)]',
    toolIdle:
      'border-[#10b981]/40 bg-[#0d1f1d] text-slate-100 hover:border-[#10b981] hover:bg-[#10b981]/20',
    toolActive:
      'border-[#34d399] bg-[#10b981]/30 text-white shadow-[0_0_14px_rgba(16,185,129,0.6)]',
    iconClass: 'text-[#10b981]',
  },
  industry: {
    dotClass: 'bg-[#f59e0b]',
    railIdle:
      'border-[#f59e0b]/30 text-amber-300/85 hover:text-white hover:border-[#f59e0b] hover:bg-[#f59e0b]/18',
    railActive:
      'border-[#f59e0b] bg-[#f59e0b]/25 text-white shadow-[0_0_12px_rgba(245,158,11,0.55)]',
    toolIdle:
      'border-[#f59e0b]/40 bg-[#21190c] text-slate-100 hover:border-[#f59e0b] hover:bg-[#f59e0b]/20',
    toolActive:
      'border-[#fbbf24] bg-[#f59e0b]/30 text-white shadow-[0_0_14px_rgba(245,158,11,0.6)]',
    iconClass: 'text-[#f59e0b]',
  },
  transport: {
    dotClass: 'bg-[#6366f1]',
    railIdle:
      'border-[#6366f1]/35 text-indigo-300/85 hover:text-white hover:border-[#6366f1] hover:bg-[#6366f1]/20',
    railActive:
      'border-[#818cf8] bg-[#6366f1]/28 text-white shadow-[0_0_12px_rgba(99,102,241,0.55)]',
    toolIdle:
      'border-[#6366f1]/45 bg-[#151633] text-slate-100 hover:border-[#818cf8] hover:bg-[#6366f1]/22',
    toolActive:
      'border-[#a5b4fc] bg-[#6366f1]/32 text-white shadow-[0_0_14px_rgba(99,102,241,0.65)]',
    iconClass: 'text-[#818cf8]',
  },
  tourism: {
    dotClass: 'bg-[#ec4899]',
    railIdle:
      'border-[#ec4899]/30 text-pink-300/85 hover:text-white hover:border-[#ec4899] hover:bg-[#ec4899]/18',
    railActive:
      'border-[#ec4899] bg-[#ec4899]/25 text-white shadow-[0_0_12px_rgba(236,72,153,0.55)]',
    toolIdle:
      'border-[#ec4899]/40 bg-[#261121] text-slate-100 hover:border-[#f472b6] hover:bg-[#ec4899]/20',
    toolActive:
      'border-[#f472b6] bg-[#ec4899]/30 text-white shadow-[0_0_14px_rgba(236,72,153,0.6)]',
    iconClass: 'text-[#ec4899]',
  },
  leisure: {
    dotClass: 'bg-[#d946ef]',
    railIdle:
      'border-[#d946ef]/35 text-fuchsia-300/90 hover:text-white hover:border-[#e879f9] hover:bg-[#d946ef]/20',
    railActive:
      'border-[#e879f9] bg-[#d946ef]/30 text-white shadow-[0_0_12px_rgba(217,70,239,0.6)]',
    toolIdle:
      'border-[#d946ef]/45 bg-[#24102b] text-slate-100 hover:border-[#e879f9] hover:bg-[#d946ef]/22',
    toolActive:
      'border-[#f0abfc] bg-[#d946ef]/35 text-white shadow-[0_0_14px_rgba(217,70,239,0.65)]',
    iconClass: 'text-[#e879f9]',
  },
  utilities: {
    dotClass: 'bg-[#06b6d4]',
    railIdle:
      'border-[#06b6d4]/30 text-cyan-300/85 hover:text-white hover:border-[#06b6d4] hover:bg-[#06b6d4]/18',
    railActive:
      'border-[#22d3ee] bg-[#06b6d4]/25 text-white shadow-[0_0_12px_rgba(6,182,212,0.55)]',
    toolIdle:
      'border-[#06b6d4]/40 bg-[#0d1f26] text-slate-100 hover:border-[#22d3ee] hover:bg-[#06b6d4]/20',
    toolActive:
      'border-[#22d3ee] bg-[#06b6d4]/30 text-white shadow-[0_0_14px_rgba(6,182,212,0.6)]',
    iconClass: 'text-[#06b6d4]',
  },
  services: {
    dotClass: 'bg-[#ef4444]',
    railIdle:
      'border-[#ef4444]/30 text-rose-300/85 hover:text-white hover:border-[#ef4444] hover:bg-[#ef4444]/18',
    railActive:
      'border-[#f87171] bg-[#ef4444]/26 text-white shadow-[0_0_12px_rgba(239,68,68,0.55)]',
    toolIdle:
      'border-[#ef4444]/40 bg-[#261116] text-slate-100 hover:border-[#f87171] hover:bg-[#ef4444]/20',
    toolActive:
      'border-[#fca5a5] bg-[#ef4444]/30 text-white shadow-[0_0_14px_rgba(239,68,68,0.6)]',
    iconClass: 'text-[#ef4444]',
  },
  terraform: {
    dotClass: 'bg-[#eab308]',
    railIdle:
      'border-[#a16207]/45 text-amber-300/85 hover:text-white hover:border-[#eab308] hover:bg-[#a16207]/25',
    railActive:
      'border-[#eab308] bg-[#a16207]/35 text-white shadow-[0_0_12px_rgba(234,179,8,0.55)]',
    toolIdle:
      'border-[#a16207]/55 bg-[#1f170a] text-slate-100 hover:border-[#ca8a04] hover:bg-[#a16207]/28',
    toolActive:
      'border-[#facc15] bg-[#a16207]/40 text-white shadow-[0_0_14px_rgba(234,179,8,0.65)]',
    iconClass: 'text-[#eab308]',
  },
  bulldoze: {
    dotClass: 'bg-[#dc2626]',
    railIdle:
      'border-[#dc2626]/35 text-red-300/85 hover:text-white hover:border-[#dc2626] hover:bg-[#dc2626]/20',
    railActive:
      'border-[#f87171] bg-[#dc2626]/32 text-white shadow-[0_0_12px_rgba(220,38,38,0.6)]',
    toolIdle:
      'border-[#dc2626]/45 bg-[#290f12] text-slate-100 hover:border-[#ef4444] hover:bg-[#dc2626]/24',
    toolActive:
      'border-[#fca5a5] bg-[#dc2626]/38 text-white shadow-[0_0_14px_rgba(220,38,38,0.65)]',
    iconClass: 'text-[#f87171]',
  },
};

const CATEGORIES: {
  id: ToolCategory;
  label: string;
  Icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'inspect', label: 'Inspecter', Icon: MousePointer },
  { id: 'roads', label: 'Routes & Bus', Icon: Route },
  { id: 'rail', label: 'Chemin de fer', Icon: TrainFront },
  { id: 'zones', label: 'Zones R/C/I', Icon: Home },
  { id: 'industry', label: 'Industries', Icon: Pickaxe },
  { id: 'transport', label: 'Port & Aéroport', Icon: Anchor },
  { id: 'tourism', label: 'Tourisme', Icon: Compass },
  { id: 'leisure', label: 'Grands Loisirs & Tourisme', Icon: FerrisWheel },
  { id: 'utilities', label: 'Eau & Énergie', Icon: Zap },
  { id: 'services', label: 'Police & Services', Icon: Shield },
  { id: 'terraform', label: 'Relief', Icon: ArrowUpFromLine },
  { id: 'bulldoze', label: 'Bulldozer', Icon: Hammer },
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
    activeClass: 'bg-slate-600 border-slate-300 text-white',
  },
  {
    id: 'transit',
    label: 'Bus & Rail',
    swatch: 'bg-[#8b5cf6]',
    activeClass: 'bg-violet-600 border-violet-300 text-white',
  },
  {
    id: 'resources',
    label: 'Ressources',
    swatch: 'bg-[#38bdf8]',
    activeClass: 'bg-sky-600 border-sky-300 text-white',
  },
  {
    id: 'tourism',
    label: 'Tourisme',
    swatch: 'bg-[#ec4899]',
    activeClass: 'bg-pink-600 border-pink-300 text-white',
  },
  {
    id: 'crime',
    label: 'Crime',
    swatch: 'bg-[#ef4444]',
    activeClass: 'bg-rose-600 border-rose-300 text-white',
  },
  {
    id: 'pollution',
    label: 'Pollution',
    swatch: 'bg-[#f59e0b]',
    activeClass: 'bg-amber-600 border-amber-300 text-white',
  },
];

const TOOL_BUTTONS: {
  id: ToolId;
  cat: ToolCategory;
  label: string;
  cost: number | null;
  isExpensiveWarning?: boolean;
  shortcut?: string;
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
    id: 'rail',
    cat: 'rail',
    label: 'Voie Ferrée',
    cost: BUILDING_DEFS.rail.cost,
    shortcut: 'F',
    desc: 'Tracez librement · Pont sur eau (2,2 M€), passage à niveau sur route',
    accent: 'text-[#a78bfa]',
    Icon: TrainFront,
  },
  {
    id: 'train_station',
    cat: 'rail',
    label: 'Gare Voyageurs',
    cost: BUILDING_DEFS.train_station.cost,
    shortcut: 'Y',
    desc: 'Trains 3D de passagers · Désengorge les routes dans un rayon de 8 cases',
    accent: 'text-violet-300',
    Icon: Building2,
  },
  {
    id: 'freight_station',
    cat: 'rail',
    label: 'Gare de Fret',
    cost: BUILDING_DEFS.freight_station.cost,
    shortcut: 'J',
    desc: 'Trains de marchandises · Booste usines, mines, port & commerce frontalier',
    accent: 'text-amber-300',
    Icon: Warehouse,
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
    label: 'Port Maritime (4×3)',
    cost: BUILDING_DEFS.seaport.cost,
    shortcut: 'P',
    desc: 'Sur le littoral · Extensible 5×4, cargos 3D, +export & tourisme',
    accent: 'text-[#818cf8]',
    Icon: Anchor,
  },
  {
    id: 'airport',
    cat: 'transport',
    label: 'Aéroport Int. (6×4)',
    cost: BUILDING_DEFS.airport.cost,
    shortcut: 'I',
    desc: 'Grande piste extensible 8×5 · Avions de ligne 3D & afflux touristique',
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
    id: 'amusement_park',
    cat: 'leisure',
    label: "Parc d'Attractions (4×4)",
    cost: BUILDING_DEFS.amusement_park.cost,
    shortcut: 'C',
    desc: 'Grande Roue & montagnes russes · Extensible 5×5, afflux bus/train',
    accent: 'text-fuchsia-300',
    Icon: FerrisWheel,
  },
  {
    id: 'water_park',
    cat: 'leisure',
    label: 'Parc Aquatique (4×3)',
    cost: BUILDING_DEFS.water_park.cost,
    desc: 'Toboggans & bassins à vagues · Extensible 5×4, plaine ou littoral',
    accent: 'text-cyan-300',
    Icon: Waves,
  },
  {
    id: 'ski_resort',
    cat: 'leisure',
    label: 'Station de Ski (4×4)',
    cost: BUILDING_DEFS.ski_resort.cost,
    desc: 'Montagne uniquement · Pistes, télécabines 3D & skieurs, extensible 5×5',
    accent: 'text-sky-200',
    Icon: Snowflake,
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
    desc: 'Démantèle les trafics & renforce les forces (rayon 15)',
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
    desc: 'Détruit passages à niveau, arrêts de bus, routes, rails et bâtiments (+50%)',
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

const STANCE_COLOR: Record<NeighborStance, string> = {
  trade: 'border-emerald-400/60 text-emerald-300 bg-emerald-500/15 hover:bg-emerald-500/30',
  neutral: 'border-sky-400/50 text-sky-300 bg-sky-500/15 hover:bg-sky-500/30',
  tension: 'border-amber-400/60 text-amber-300 bg-amber-500/20 hover:bg-amber-500/35',
  blockade: 'border-rose-500/70 text-rose-300 bg-rose-500/20 hover:bg-rose-500/35',
  war: 'border-red-500 text-red-200 bg-red-600/35 hover:bg-red-600/50',
  annexed: 'border-indigo-400/60 text-indigo-300 bg-indigo-500/20 hover:bg-indigo-500/35',
};

export const LeftToolDock: React.FC<LeftToolDockProps> = ({
  activeTool,
  treasury,
  hoveredTile,
  overlayMode,
  neighborStance,
  collapsed,
  onToggleCollapsed,
  onSelectTool,
  onSelectOverlay,
  onOpenMairie,
  onOpenDiplomacy,
}) => {
  const [activeCat, setActiveCat] = useState<ToolCategory>('zones');
  const [flyoutOpen, setFlyoutOpen] = useState<boolean>(true);
  const [layersOpen, setLayersOpen] = useState<boolean>(false);

  const activeToolObj = TOOL_BUTTONS.find((t) => t.id === activeTool);
  const visibleCat = activeToolObj ? activeToolObj.cat : activeCat;
  const visibleTools = TOOL_BUTTONS.filter((t) => t.cat === visibleCat);
  const catMeta = CATEGORIES.find((c) => c.id === visibleCat) ?? CATEGORIES[0];
  const catTheme = CAT_THEMES[visibleCat];

  const handleSelectCat = (cat: ToolCategory) => {
    setActiveCat(cat);
    setLayersOpen(false);
    setFlyoutOpen(true);
    const first = TOOL_BUTTONS.find((t) => t.cat === cat);
    if (first && (!activeToolObj || activeToolObj.cat !== cat)) {
      onSelectTool(first.id);
    }
  };

  return (
    <>
      {/* Left Vertical Compact Icon Rail + Edge Slide Toggle */}
      <div className="pointer-events-none fixed left-3 top-1/2 -translate-y-1/2 z-20 flex items-center select-none">
        <div
          className={`relative w-12 pointer-events-auto transition-transform duration-200 ${
            collapsed ? '-translate-x-[64px]' : 'translate-x-0'
          }`}
        >
          {/* Rail Container */}
          <div className="w-12 py-1.5 px-1 bg-[#090f1a]/94 border border-white/18 rounded-xl shadow-[0_12px_32px_rgba(0,0,0,0.65)] flex flex-col items-center gap-1">
            {CATEGORIES.map((cat) => {
              const isActive = visibleCat === cat.id && !layersOpen;
              const theme = CAT_THEMES[cat.id];
              const Icon = cat.Icon;
              return (
                <button
                  key={cat.id}
                  onClick={() => handleSelectCat(cat.id)}
                  title={cat.label}
                  aria-label={cat.label}
                  className={`relative w-9 h-7 rounded-lg border flex items-center justify-center transition-all cursor-pointer ${
                    isActive ? theme.railActive : theme.railIdle
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span
                    className={`absolute -left-0.5 top-1/2 -translate-y-1/2 w-1 h-3 rounded-r ${theme.dotClass} ${
                      isActive ? 'opacity-100' : 'opacity-60'
                    }`}
                  />
                </button>
              );
            })}

            <div className="w-7 h-px bg-white/12 my-0.5" />

            {/* Calques Quick Toggle */}
            <button
              onClick={() => {
                setLayersOpen((v) => !v);
                setFlyoutOpen(false);
              }}
              title="Calques d'analyse"
              aria-label="Calques"
              className={`w-9 h-7 rounded-lg border flex items-center justify-center transition-all cursor-pointer ${
                layersOpen || overlayMode !== 'normal'
                  ? 'border-sky-400 bg-sky-500/25 text-white'
                  : 'border-white/15 text-slate-300 hover:text-white hover:border-white/40 hover:bg-white/10'
              }`}
            >
              <Layers className="w-4 h-4" />
            </button>

            {/* Mairie Shortcut */}
            <button
              onClick={onOpenMairie}
              title="Hôtel de Ville (Fiscalité, Police, Mandat)"
              aria-label="Mairie"
              className="w-9 h-7 rounded-lg border border-amber-400/50 bg-amber-500/18 text-amber-300 hover:text-white hover:bg-amber-500/35 flex items-center justify-center transition-all cursor-pointer"
            >
              <Landmark className="w-4 h-4" />
            </button>

            {/* Diplomacy / Neighbor City Shortcut */}
            <button
              onClick={onOpenDiplomacy}
              title="Diplomatie & Frontière (Valmont-sur-Mer)"
              aria-label="Diplomatie Valmont-sur-Mer"
              className={`w-9 h-7 rounded-lg border flex items-center justify-center transition-all cursor-pointer ${STANCE_COLOR[neighborStance]}`}
            >
              <Flag className="w-4 h-4" />
            </button>
          </div>

          {/* Edge Collapse / Expand Tab (< / >) */}
          <button
            onClick={onToggleCollapsed}
            title={collapsed ? 'Afficher la barre d’outils (U)' : 'Cacher la barre d’outils (U)'}
            aria-label={collapsed ? 'Afficher' : 'Cacher'}
            className="absolute left-full top-3 ml-1.5 w-6 h-12 rounded-lg bg-[#090f1a]/94 border border-white/20 text-slate-200 hover:text-white hover:border-sky-400/70 shadow-lg flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors"
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4 text-sky-400" />
            ) : (
              <ChevronLeft className="w-4 h-4 text-sky-400" />
            )}
          </button>
        </div>
      </div>

      {/* Compact Tool Flyout Strip (Bottom-Left, clear of rail, ChirperFeed & NavCornerWidget) */}
      {!collapsed && (flyoutOpen || layersOpen) && (
        <div className="pointer-events-auto fixed bottom-3 left-[68px] z-20 max-w-[min(560px,calc(100vw-350px))] bg-[#090f1a]/94 border border-white/18 rounded-xl shadow-[0_12px_32px_rgba(0,0,0,0.65)] overflow-hidden select-none">
          {/* Header Strip */}
          <div className="flex items-center justify-between gap-3 px-3 py-1.5 bg-[#0d1524] border-b border-white/10">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2 h-2 rounded-xs shrink-0 ${
                  layersOpen ? 'bg-sky-400' : catTheme.dotClass
                }`}
              />
              <span className="text-xs font-bold text-white truncate">
                {layersOpen ? 'Calques de Simulation' : catMeta.label}
              </span>
              {!layersOpen && activeToolObj && (
                <span className="text-[11px] text-slate-400 truncate hidden sm:inline">
                  · {activeToolObj.desc}
                </span>
              )}
            </div>
            <button
              onClick={() => {
                setFlyoutOpen(false);
                setLayersOpen(false);
              }}
              className="p-0.5 rounded text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
              title="Réduire le tiroir d'outils"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Tools or Layers Grid */}
          {layersOpen ? (
            <div className="p-2 flex flex-wrap gap-1.5">
              {OVERLAY_PILLS.map((ov) => {
                const active = overlayMode === ov.id;
                return (
                  <button
                    key={ov.id}
                    onClick={() => onSelectOverlay(ov.id)}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? ov.activeClass
                        : 'bg-slate-800/80 border-white/15 text-slate-300 hover:text-white hover:border-white/40'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-xs shrink-0 ${ov.swatch}`} />
                    <span>{ov.label}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="p-2 flex flex-wrap items-center gap-1.5">
              {visibleTools.map((tool) => {
                const selected = activeTool === tool.id;
                const theme = CAT_THEMES[tool.cat];
                const isWater = hoveredTile && hoveredTile.elevation < 0;
                const displayCost =
                  tool.id === 'road' && isWater
                    ? 1.5
                    : tool.id === 'rail' && isWater
                      ? RAIL_BRIDGE_COST
                      : tool.cost;
                const affordable = displayCost === null || treasury >= displayCost;
                const Icon = tool.Icon;
                return (
                  <button
                    key={tool.id}
                    onClick={() => onSelectTool(tool.id)}
                    title={tool.desc}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-left transition-all cursor-pointer ${
                      selected ? theme.toolActive : theme.toolIdle
                    } ${!affordable ? 'opacity-55' : ''}`}
                  >
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${tool.accent ?? theme.iconClass}`} />
                    <div className="flex items-baseline gap-1.5 leading-tight">
                      <span className="text-[11px] font-bold whitespace-nowrap text-white">
                        {tool.label}
                      </span>
                      {tool.shortcut && (
                        <span className="font-mono-num text-[9.5px] text-slate-300">
                          [{tool.shortcut}]
                        </span>
                      )}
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
          )}

          {/* Hovered Tile Info Strip */}
          <div className="px-3 py-1 bg-[#0b121f] border-t border-white/8 text-[11px] text-slate-300 flex items-center justify-between gap-2">
            {hoveredTile ? (
              <div className="flex items-center gap-1.5 truncate">
                <span className="font-mono-num text-sky-300 font-semibold">
                  [{hoveredTile.x},{hoveredTile.z}]
                </span>
                <span className="text-white font-semibold truncate">
                  {hoveredTile.building !== 'none'
                    ? hoveredTile.building === 'road' && hoveredTile.elevation < 0
                      ? 'Pont Routier'
                      : hoveredTile.building === 'rail' && hoveredTile.elevation < 0
                        ? 'Pont Ferroviaire'
                        : BUILDING_DEFS[hoveredTile.building].name
                    : TERRAIN_LABELS[hoveredTile.terrain]}
                </span>
                {hoveredTile.building === 'road' && hoveredTile.hasRail && (
                  <span className="text-violet-300 font-semibold">· Passage à Niveau</span>
                )}
                {hoveredTile.hasBusStop && (
                  <span className="text-teal-300 font-semibold">· Arrêt Bus</span>
                )}
                {hoveredTile.owner === 'neighbor' && (
                  <span className="text-amber-300 font-semibold">· Valmont-sur-Mer</span>
                )}
                <span className="font-mono-num text-slate-400">
                  · {hoveredTile.elevation.toFixed(2)}m
                </span>
                {hoveredTile.terrain === 'metal' && (
                  <span className="font-mono-num text-sky-300 font-semibold">
                    · {hoveredTile.metalStock.toLocaleString('fr-FR')}t
                  </span>
                )}
              </div>
            ) : (
              <span className="truncate text-slate-400">
                ZQSD/Flèches : Déplacer · Clic droit : Pan · Molette+glisser : Orbite · U : Cacher
              </span>
            )}
          </div>
        </div>
      )}
    </>
  );
};
