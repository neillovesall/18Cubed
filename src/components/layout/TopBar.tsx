import React from 'react';
import {
  Cube,
  Printer,
  Play,
  Code,
  Path,
  ArrowUUpLeft,
  ArrowUUpRight,
  CheckCircle,
  Warning,
  Cpu,
  Sliders,
  BookOpen,
  Sun,
  Moon,
  ArrowCounterClockwise,
  MagnifyingGlass,
} from '@phosphor-icons/react';
import { useCadStore } from '../../store/useCadStore';
import { useSimStore } from '../../store/useSimStore';
import { useUiStore } from '../../store/useUiStore';
import { StudioTooltip } from '../ui/UiPrimitives';
import type { WorkspaceMode } from '../../types/simulation';

const MODE_TABS: { id: WorkspaceMode; label: string; hint: string; icon: React.ReactNode }[] = [
  { id: 'cad', label: 'Build', hint: 'Assemble & edit robot subsystems and COTS parts', icon: <Cube size={15} weight="duotone" /> },
  { id: 'studio', label: 'Part Studio', hint: 'Design custom 3D-printed parts with CSG & FTC hole patterns', icon: <Printer size={15} weight="duotone" /> },
  { id: 'sim', label: 'Field', hint: 'Drive & test on the 2026–2027 BIOBUZZ field', icon: <Play size={15} weight="duotone" /> },
  { id: 'code', label: 'Code & PID', hint: 'Write FTC Java OpModes with compiler checks & PIDF tuning', icon: <Code size={15} weight="duotone" /> },
  { id: 'path', label: 'Pathing', hint: 'Interactive Pedro Pathing Bézier spline planner', icon: <Path size={15} weight="duotone" /> },
];

export const TopBar: React.FC = () => {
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

  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const openGuide = useUiStore((s) => s.openGuide);
  const setFtcToolsOpen = useUiStore((s) => s.setFtcToolsOpen);
  const electronicsOpen = useUiStore((s) => s.electronicsOpen);
  const setElectronicsOpen = useUiStore((s) => s.setElectronicsOpen);
  const setCommandPaletteOpen = useUiStore((s) => s.setCommandPaletteOpen);

  return (
    <header className="h-12 shrink-0 bg-[var(--surface)] border-b border-[var(--border-subtle)] px-3.5 flex items-center justify-between gap-3 z-30">
      {/* Left: Minimal Wordmark + Direct Workspace Tabs */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={() => setWorkspaceMode('cad')}
          className="flex items-center gap-2 cursor-pointer shrink-0 group"
        >
          <span className="font-display font-extrabold text-[15px] tracking-tight text-[var(--text-primary)]">
            18<span className="text-[var(--accent)]">³</span>
          </span>
          <span className="text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded-md bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
            BIOBUZZ
          </span>
        </button>

        <div className="h-5 w-px bg-[var(--border-subtle)] shrink-0" />

        <nav className="flex items-center bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-lg p-0.5 gap-0.5 overflow-x-auto">
          {MODE_TABS.map((tab) => {
            const active = workspaceMode === tab.id;
            return (
              <StudioTooltip key={tab.id} content={tab.hint}>
                <button
                  onClick={() => setWorkspaceMode(tab.id)}
                  onMouseEnter={() => {
                    if (tab.id === 'code') void import('../code/JavaIdePanel');
                    else if (tab.id === 'studio') void import('../cad/PartStudioWorkspace');
                  }}
                  onFocus={() => {
                    if (tab.id === 'code') void import('../code/JavaIdePanel');
                    else if (tab.id === 'studio') void import('../cad/PartStudioWorkspace');
                  }}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${
                    active
                      ? 'bg-[var(--accent)] text-white shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              </StudioTooltip>
            );
          })}
        </nav>
      </div>

      {/* Right: Live Sizing Telemetry & Clean Studio Controls */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* 18" Sizing Pill -> opens FTC Inspection */}
        <StudioTooltip content="FTC 18×18×18 in starting cube check — click for full inspection">
          <button
            onClick={() => setFtcToolsOpen(true)}
            className={`hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono font-medium cursor-pointer transition-colors ${
              sizing.isLegal
                ? 'bg-[var(--success-soft)] border-emerald-500/30 text-emerald-500'
                : 'bg-[var(--danger-soft)] border-red-500/40 text-red-500'
            }`}
          >
            {sizing.isLegal ? <CheckCircle size={14} weight="fill" /> : <Warning size={14} weight="fill" />}
            <span>
              {sizing.widthIn.toFixed(1)}×{sizing.depthIn.toFixed(1)}×{sizing.heightIn.toFixed(1)}&quot;
            </span>
          </button>
        </StudioTooltip>

        {collisions.length > 0 && (
          <StudioTooltip content={`${collisions.length} overlapping part pair(s) highlighted in red`}>
            <span className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--danger-soft)] border border-red-500/35 text-red-500 text-[11px] font-mono font-semibold">
              <Warning size={13} weight="fill" /> {collisions.length}
            </span>
          </StudioTooltip>
        )}

        <StudioTooltip content={`Verified assembly mass: ${com.totalMassKg.toFixed(3)} kg (${com.totalMassLbs.toFixed(2)} lb)`}>
          <span className="hidden xl:inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-[11px] font-mono text-[var(--text-secondary)]">
            {com.totalMassKg.toFixed(2)} kg
          </span>
        </StudioTooltip>

        {/* Contextual Controls: Undo/Redo in Build, Camera + Reset in Field/Code */}
        {workspaceMode === 'cad' ? (
          <div className="flex items-center gap-1">
            <StudioTooltip content="Undo last CAD edit" shortcut="Ctrl+Z">
              <button onClick={undo} disabled={pastLen === 0} className="studio-btn !p-1.5">
                <ArrowUUpLeft size={14} />
              </button>
            </StudioTooltip>
            <StudioTooltip content="Redo CAD edit" shortcut="Ctrl+Y">
              <button onClick={redo} disabled={futureLen === 0} className="studio-btn !p-1.5">
                <ArrowUUpRight size={14} />
              </button>
            </StudioTooltip>
          </div>
        ) : workspaceMode !== 'studio' ? (
          <div className="flex items-center gap-1">
            <div className="hidden sm:flex items-center bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-lg p-0.5 text-[11px]">
              {(['orbit', 'chase', 'top'] as const).map((preset) => (
                <button
                  key={preset}
                  onClick={() => setCameraPreset(preset)}
                  className={`px-2 py-0.5 rounded-md capitalize font-medium cursor-pointer transition-colors ${
                    cameraPreset === preset
                      ? 'bg-[var(--surface-hover)] text-[var(--accent)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <StudioTooltip content="Reset BIOBUZZ field and robot" shortcut="R">
              <button onClick={resetMatch} className="studio-btn !p-1.5">
                <ArrowCounterClockwise size={14} />
              </button>
            </StudioTooltip>
          </div>
        ) : null}

        <div className="h-5 w-px bg-[var(--border-subtle)] mx-0.5" />

        {/* Command Palette Trigger */}
        <StudioTooltip content="Open Command Palette" shortcut="Ctrl+K">
          <button
            onClick={() => setCommandPaletteOpen(true)}
            className="hidden lg:inline-flex studio-btn !py-1 !px-2 text-[11px] text-[var(--text-secondary)]"
          >
            <MagnifyingGlass size={13} />
            <kbd className="kbd-badge !text-[9px]">Ctrl K</kbd>
          </button>
        </StudioTooltip>

        {/* FTC Inspection & Calculators */}
        <StudioTooltip content="FTC Inspection Checklist & Mechanism Calculators">
          <button onClick={() => setFtcToolsOpen(true)} className="studio-btn !py-1.5 !px-2 text-xs">
            <Sliders size={14} />
            <span className="hidden sm:inline">FTC Tools</span>
          </button>
        </StudioTooltip>

        {/* Hardware & Realism Drawer */}
        <StudioTooltip content="Auto-wired HardwareMap, Hubs & IRL Realism settings">
          <button
            onClick={() => setElectronicsOpen(!electronicsOpen)}
            className={`studio-btn !py-1.5 !px-2 text-xs ${
              electronicsOpen ? '!border-[var(--accent)] !text-[var(--accent)] !bg-[var(--accent-soft)]' : ''
            }`}
          >
            <Cpu size={14} />
            <span className="hidden md:inline">Hardware</span>
          </button>
        </StudioTooltip>

        {/* Interactive Guides Popup */}
        <StudioTooltip content="Visual Guides: Field-Centric, Controls, Limelight & BIOBUZZ Rules">
          <button
            onClick={() => openGuide(workspaceMode === 'sim' ? 'drive_modes' : 'controls')}
            className="studio-btn !p-1.5"
          >
            <BookOpen size={15} />
          </button>
        </StudioTooltip>

        {/* Light / Dark Theme Switch */}
        <StudioTooltip content={theme === 'dark' ? 'Switch to Light mode' : 'Switch to Dark mode'}>
          <button onClick={toggleTheme} className="studio-btn !p-1.5" aria-label="Toggle theme">
            {theme === 'dark' ? <Sun size={15} weight="duotone" /> : <Moon size={15} weight="duotone" />}
          </button>
        </StudioTooltip>
      </div>
    </header>
  );
};
