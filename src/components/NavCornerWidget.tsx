import React, { useEffect, useRef, useState } from 'react';
import { Compass, Globe2, Home, Map as MapIcon, ChevronDown, ChevronUp } from 'lucide-react';
import { CameraPreset, GRID_SIZE, HALF_MAP, TILE_SIZE, TileData } from '../types/game';
import { isRailTile } from '../engine/simulation';
import type { CameraViewInfo } from './CityViewport';

interface NavCornerWidgetProps {
  gridRef: React.MutableRefObject<TileData[][]>;
  tileRevision: number;
  sceneRevision: number;
  cameraInfo: CameraViewInfo;
  onSelectPreset: (preset: CameraPreset) => void;
  onJumpToWorld: (wx: number, wz: number) => void;
}

const MAP_PX = 128;

export const NavCornerWidget: React.FC<NavCornerWidgetProps> = ({
  gridRef,
  tileRevision,
  sceneRevision,
  cameraInfo,
  onSelectPreset,
  onJumpToWorld,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [minimized, setMinimized] = useState(false);
  const draggingRef = useRef(false);

  // Redraw 2D mini-map when grid changes or camera moves
  useEffect(() => {
    if (minimized) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grid = gridRef.current;
    const cell = MAP_PX / GRID_SIZE;

    for (let x = 0; x < GRID_SIZE; x++) {
      for (let z = 0; z < GRID_SIZE; z++) {
        const t = grid[x][z];
        let fill = '#3d693a';
        if (t.elevation < -1.1) fill = '#0b345c';
        else if (t.elevation < -0.25) fill = '#135a8a';
        else if (t.elevation < 0) fill = '#1a8b96';
        else if (t.terrain === 'sand') fill = '#d2c08f';
        else if (t.elevation >= 2.8) fill = '#e2e8f0';
        else if (t.terrain === 'mountain') fill = '#64748b';
        else if (t.terrain === 'metal') fill = '#5b728b';
        else if (t.terrain === 'forest') fill = '#2e5f36';
        else if (t.terrain === 'fertile') fill = '#638c3e';

        if (t.building === 'highway') fill = '#f59e0b';
        else if (t.building === 'train_station' || t.building === 'freight_station') fill = '#a855f7';
        else if (isRailTile(t) && t.building !== 'road') fill = '#8b5cf6';
        else if (t.building === 'road') {
          fill = t.hasRail ? '#a78bfa' : t.hasBusStop ? '#14b8a6' : '#94a3b8';
        }
        else if (t.building === 'residential' || t.building === 'mountain_chalet') fill = '#10b981';
        else if (t.building === 'commercial') fill = '#3b82f6';
        else if (t.building === 'industrial' || t.building === 'metal_mine' || t.building === 'hightech_factory')
          fill = '#d97706';
        else if (t.building === 'seaport' || t.building === 'hydro_dam') fill = '#06b6d4';
        else if (t.building === 'airport') fill = '#e0f2fe';
        else if (t.building === 'amusement_park') fill = '#ec4899';
        else if (t.building === 'water_park') fill = '#22d3ee';
        else if (t.building === 'ski_resort') fill = '#f8fafc';
        else if (t.building === 'monument' || t.building === 'luxury_hotel' || t.building === 'scenic_park')
          fill = '#eab308';
        else if (t.building === 'police' || t.building === 'police_hq' || t.building === 'border_outpost')
          fill = '#60a5fa';
        else if (t.building === 'park') fill = '#22c55e';

        ctx.fillStyle = fill;
        ctx.fillRect(x * cell, z * cell, Math.ceil(cell), Math.ceil(cell));

        if (t.owner === 'neighbor') {
          ctx.fillStyle = 'rgba(244, 63, 94, 0.22)';
          ctx.fillRect(x * cell, z * cell, Math.ceil(cell), Math.ceil(cell));
        } else if (t.isBorder) {
          ctx.fillStyle = 'rgba(245, 158, 11, 0.55)';
          ctx.fillRect(x * cell, z * cell, Math.ceil(cell), Math.ceil(cell));
        }
      }
    }

    // Draw camera crosshair & orientation indicator
    const cx = ((cameraInfo.x + HALF_MAP) / (GRID_SIZE * TILE_SIZE)) * MAP_PX;
    const cz = ((cameraInfo.z + HALF_MAP) / (GRID_SIZE * TILE_SIZE)) * MAP_PX;
    const clampedX = Math.max(4, Math.min(MAP_PX - 4, cx));
    const clampedZ = Math.max(4, Math.min(MAP_PX - 4, cz));

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(clampedX - 8, clampedZ - 6, 16, 12);

    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(clampedX, clampedZ, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }, [gridRef, tileRevision, sceneRevision, cameraInfo, minimized]);

  const jumpFromPointer = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const u = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const v = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const wx = (u - 0.5) * (GRID_SIZE * TILE_SIZE);
    const wz = (v - 0.5) * (GRID_SIZE * TILE_SIZE);
    onJumpToWorld(wx, wz);
  };

  return (
    <div className="pointer-events-auto fixed bottom-3 right-3 z-20 flex flex-col items-end gap-1.5 select-none">
      {/* Camera View Preset Shortcuts */}
      <div className="flex items-center gap-1 bg-[#0B1018]/90 border border-white/12 rounded-lg p-1 shadow-xl">
        <button
          onClick={() => onSelectPreset('global')}
          className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-slate-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
          title="Vue d'ensemble littoral & montagnes"
        >
          <Globe2 className="w-3 h-3 text-sky-400" />
          <span>Vue Globale</span>
        </button>
        <button
          onClick={() => onSelectPreset('district')}
          className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-slate-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
          title="Zoom sur le centre-ville côtier"
        >
          <Home className="w-3 h-3 text-emerald-400" />
          <span>Vue Quartier</span>
        </button>
        <button
          onClick={() => onSelectPreset('center')}
          className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-slate-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
          title="Recentrer la caméra"
        >
          <Compass className="w-3 h-3 text-amber-300" />
          <span>Recentrer</span>
        </button>
      </div>

      {/* Clickable 2D Mini-Map */}
      <div className="bg-[#0B1018]/90 border border-white/12 rounded-xl overflow-hidden shadow-xl">
        <button
          onClick={() => setMinimized((m) => !m)}
          className="w-full flex items-center justify-between gap-2 px-2.5 py-1 bg-slate-900/90 border-b border-white/8 text-[10px] font-semibold text-slate-300 hover:text-white cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <MapIcon className="w-3 h-3 text-sky-400" />
            <span>Mini-Carte</span>
          </span>
          {minimized ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>

        {!minimized && (
          <div className="p-1.5">
            <canvas
              ref={canvasRef}
              width={MAP_PX}
              height={MAP_PX}
              onPointerDown={(e) => {
                draggingRef.current = true;
                jumpFromPointer(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (draggingRef.current) jumpFromPointer(e.clientX, e.clientY);
              }}
              onPointerUp={() => {
                draggingRef.current = false;
              }}
              onPointerLeave={() => {
                draggingRef.current = false;
              }}
              className="w-[128px] h-[128px] rounded-md border border-white/10 cursor-pointer block"
              title="Cliquer ou glisser pour déplacer la caméra"
            />
          </div>
        )}
      </div>
    </div>
  );
};
