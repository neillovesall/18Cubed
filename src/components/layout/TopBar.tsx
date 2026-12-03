import React from 'react';
import {
  Box,
  Cpu,
  Play,
  Route,
  Code2,
  RotateCcw,
  Undo2,
  Redo2,
  CheckCircle2,
  AlertTriangle,
  Crosshair,
} from 'lucide-react';
import { useCadStore } from '../../store/useCadStore';
import { useSimStore } from '../../store/useSimStore';
import type { WorkspaceMode } from '../../types/simulation';

interface TopBarProps {
  showElectronicsDrawer: boolean;
  onToggleElectronicsDrawer: () => void;
}

const MODE_TABS: { id: WorkspaceMode; label: string; icon: React.ReactNode; short: string }[] = [
  { id: 'cad', label: 'CAD Studio', short: 'BUILD', icon: <Box className="w-3.5 h-3.5" /> },
  { id: 'sim', label: 'BIOBUZZ Field', short: 'DRIVE', icon: <Play className="w-3.5 h-3.5" /> },
  { id: 'path', label: 'Pedro Pathing', short: 'PATH', icon: <Route className="w-3.5 h-3.5" /> },
  { id: 'code', label: 'Java IDE', short: 'CODE', icon: <Code2 className="w-3.5 h-3.5" /> },
];

export const TopBar: React.FC<TopBarProps> = ({
  showElectronicsDrawer,
  onToggleElectronicsDrawer,
}) => {
  const workspaceMode = useSimStore((s) => s.workspaceMode);
  const setWorkspaceMode = useSimStore((s) => s.setWorkspaceMode);
  const resetMatch = useSimStore((s) => s.resetMatch);
  const cameraPreset = useSimStore((s) => s.cameraPreset);
  const setCameraPreset = useSimStore((s) => s.setCameraPreset);

  const sizing = useCadStore((s) => s.sizing);
  const collisions = useCadStore((s) => s.collisions);
  const com = useCadStore((s) => s.com);
  const pastLen = useCadStore((s) => s.past.length);
  const futureLen = useCadStore((s) => s.future.length);
  const undo = useCadStore((s) => s.undo);
  const redo = useCadStore((s) => s.redo);

  return (
    <header className="h-11 shrink-0 bg-[#0e1118] border-b border-[#242c3b] px-3 flex items-center justify-between gap-3 z-20">
      {/* Brand Mark */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded bg-[#171c26] border border-amber-500/60 flex items-center justify-center font-mono font-bold text-xs text-amber-400 tracking-tighter">
            18³
          </div>
          <div className="leading-none">
            <div className="text-sm font-bold tracking-tight text-slate-100 flex items-center gap-1.5">
              18Cubed
              <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[#181f2c] text-amber-400 border border-[#2b364a]">
                BIOBUZZ 26-27
              </span>
            </div>
            <div className="text-[10px] text-slate-500 font-mono">
              FTC SNAP-CAD / PHYSICS / JAVA WORKBENCH
            </div>
          </div>
        </div>

        <div className="h-5 w-px bg-[#242c3b]" />

        {/* Mode Navigation */}
        <nav className="flex items-center bg-[#0a0c11] border border-[#222a38] rounded p-0.5 gap-0.5">
          {MODE_TABS.map((tab) => {
            const active = workspaceMode === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setWorkspaceMode(tab.id)}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-amber-500 text-[#0b0d11] font-semibold'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-[#171c26]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Live Engineering Telemetry Pills */}
      <div className="flex items-center gap-2">
        {/* 18" Sizing Status Pill */}
        <div
          className={`flex items-center gap-1.5 px-2 py-1 rounded border text-[11px] font-mono ${
            sizing.isLegal
              ? 'bg-[#0f1c15] border-emerald-500/40 text-emerald-400'
              : 'bg-[#221012] border-red-500/60 text-red-400'
          }`}
          title="FTC 18x18x18 inch starting configuration sizing check"
        >
          {sizing.isLegal ? (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>
            {sizing.widthIn.toFixed(1)}×{sizing.depthIn.toFixed(1)}×{sizing.heightIn.toFixed(1)}&quot;
          </span>
        </div>

        {/* Collision Pill */}
        {collisions.length > 0 && (
          <div className="flex items-center gap-1 px-2 py-1 rounded border bg-[#221012] border-red-500/60 text-red-400 text-[11px] font-mono">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{collisions.length} Clash</span>
          </div>
        )}

        {/* Mass Pill */}
        <div className="hidden lg:flex items-center gap-1.5 px-2 py-1 rounded bg-[#131722] border border-[#242c3b] text-[11px] font-mono text-slate-300">
          <span className="text-slate-500">MASS</span>
          <span>{com.totalMassKg.toFixed(2)}kg</span>
          <span className="text-slate-600">/</span>
          <span>{com.totalMassLbs.toFixed(1)}lb</span>
        </div>

        {/* CAD Undo/Redo or SIM Camera Controls */}
        {workspaceMode === 'cad' ? (
          <div className="flex items-center gap-1">
            <button
              onClick={undo}
              disabled={pastLen === 0}
              className="cad-btn !px-2 !py-1"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={redo}
              disabled={futureLen === 0}
              className="cad-btn !px-2 !py-1"
              title="Redo (Ctrl+Y)"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1">
            <div className="flex items-center bg-[#0a0c11] border border-[#242c3b] rounded p-0.5 text-[11px] font-mono">
              {(['orbit', 'chase', 'top'] as const).map((preset) => (
                <button
                  key={preset}
                  onClick={() => setCameraPreset(preset)}
                  className={`px-2 py-0.5 rounded uppercase cursor-pointer ${
                    cameraPreset === preset
                      ? 'bg-[#1f2937] text-sky-400 font-semibold'
                      : 'text-slate-500 hover:text-slate-200'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <button
              onClick={resetMatch}
              className="cad-btn !py-1 !px-2 text-[11px] font-mono"
              title="Reset Field & Robot (R)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        )}

        {/* Hardware / Electronics / Realism Drawer Toggle */}
        <button
          onClick={onToggleElectronicsDrawer}
          className={`cad-btn !py-1 !px-2.5 text-xs ${
            showElectronicsDrawer ? '!border-sky-500 !text-sky-400 !bg-[#0f1d2a]' : ''
          }`}
        >
          <Cpu className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Hardware &amp; Realism</span>
        </button>

        {/* Instant Test on Field CTA when in CAD Mode */}
        {workspaceMode === 'cad' && (
          <button
            onClick={() => setWorkspaceMode('sim')}
            className="cad-btn cad-btn-primary !py-1 !px-3 text-xs"
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>Test on Field</span>
          </button>
        )}
      </div>
    </header>
  );
};
