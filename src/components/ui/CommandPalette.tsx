import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Cube,
  Compass,
  Code,
  Play,
  Path,
  Wrench,
  Sun,
  Moon,
  BookOpen,
  Cpu,
  MagnifyingGlass,
  Sliders,
  Camera,
  Gauge,
} from '@phosphor-icons/react';
import { StudioDialog } from './UiPrimitives';
import { useSimStore } from '../../store/useSimStore';
import { useUiStore } from '../../store/useUiStore';

interface CommandAction {
  id: string;
  label: string;
  section: string;
  shortcut?: string;
  icon: React.ReactNode;
  run: () => void;
}

export const CommandPalette: React.FC = () => {
  const open = useUiStore((s) => s.commandPaletteOpen);
  const setOpen = useUiStore((s) => s.setCommandPaletteOpen);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const theme = useUiStore((s) => s.theme);
  const setGraphicsQuality = useUiStore((s) => s.setGraphicsQuality);
  const openGuide = useUiStore((s) => s.openGuide);
  const setFtcToolsOpen = useUiStore((s) => s.setFtcToolsOpen);
  const setElectronicsOpen = useUiStore((s) => s.setElectronicsOpen);

  const setWorkspaceMode = useSimStore((s) => s.setWorkspaceMode);
  const toggleFieldCentric = useSimStore((s) => s.toggleFieldCentric);
  const resetMatch = useSimStore((s) => s.resetMatch);

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const actions: CommandAction[] = useMemo(
    () => [
      { id: 'tab_cad', label: 'Switch to Build (Robot Assembly)', section: 'Workspaces', icon: <Cube size={16} />, run: () => setWorkspaceMode('cad') },
      { id: 'tab_studio', label: 'Switch to Part Studio (3D Print CAD)', section: 'Workspaces', icon: <Wrench size={16} />, run: () => setWorkspaceMode('studio') },
      { id: 'tab_sim', label: 'Switch to Field Sim (BIOBUZZ 26-27)', section: 'Workspaces', icon: <Play size={16} />, run: () => setWorkspaceMode('sim') },
      { id: 'tab_code', label: 'Switch to Code & PID Tuner', section: 'Workspaces', icon: <Code size={16} />, run: () => setWorkspaceMode('code') },
      { id: 'tab_path', label: 'Switch to Pathing (Pedro Bézier)', section: 'Workspaces', icon: <Path size={16} />, run: () => setWorkspaceMode('path') },
      { id: 'guide_drive', label: 'Guide: Field-Centric vs Robot-Centric', section: 'Interactive Guides', icon: <Compass size={16} />, run: () => openGuide('drive_modes') },
      { id: 'guide_controls', label: 'Guide: Keyboard & Gamepad Controls', section: 'Interactive Guides', icon: <BookOpen size={16} />, run: () => openGuide('controls') },
      { id: 'guide_ll', label: 'Guide: Limelight 3A Calibration & FOV', section: 'Interactive Guides', icon: <Camera size={16} />, run: () => openGuide('limelight') },
      { id: 'guide_rules', label: 'Guide: BIOBUZZ Scoring & Field Rules', section: 'Interactive Guides', icon: <BookOpen size={16} />, run: () => openGuide('biobuzz_rules') },
      { id: 'ftc_tools', label: 'FTC Inspection Checklist & Engineering Calculators', section: 'Tools', icon: <Sliders size={16} />, run: () => setFtcToolsOpen(true) },
      { id: 'hw_drawer', label: 'Hardware Map, Hubs & IRL Realism Settings', section: 'Tools', icon: <Cpu size={16} />, run: () => setElectronicsOpen(true) },
      { id: 'toggle_fc', label: 'Toggle Field-Centric / Robot-Centric Drive', section: 'Simulation', shortcut: 'F', icon: <Compass size={16} />, run: toggleFieldCentric },
      { id: 'reset_field', label: 'Reset BIOBUZZ Field & Robot', section: 'Simulation', shortcut: 'R', icon: <Play size={16} />, run: resetMatch },
      { id: 'gfx_high', label: 'Graphics Quality: High CAD (401k tris, Perforated Balls + Shadows)', section: 'Graphics', icon: <Gauge size={16} />, run: () => setGraphicsQuality('high') },
      { id: 'gfx_balanced', label: 'Graphics Quality: Balanced (Official Field + Low-Poly Balls)', section: 'Graphics', icon: <Gauge size={16} />, run: () => setGraphicsQuality('balanced') },
      { id: 'gfx_perf', label: 'Graphics Quality: Performance LOD (15k tris, 96% Lighter)', section: 'Graphics', icon: <Gauge size={16} />, run: () => setGraphicsQuality('performance') },
      {
        id: 'toggle_theme',
        label: theme === 'dark' ? 'Switch to Light Studio Theme' : 'Switch to Dark Studio Theme',
        section: 'Appearance',
        icon: theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />,
        run: toggleTheme,
      },
      { id: 'credits', label: 'Open-Source Credits & Third-Party Licenses', section: 'About', icon: <BookOpen size={16} />, run: () => openGuide('credits') },
    ],
    [openGuide, resetMatch, setElectronicsOpen, setFtcToolsOpen, setGraphicsQuality, setWorkspaceMode, theme, toggleFieldCentric, toggleTheme]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions
      .filter((a) => a.label.toLowerCase().includes(q) || a.section.toLowerCase().includes(q))
      .sort((a, b) => {
        const aLabel = a.label.toLowerCase().includes(q) ? 0 : 1;
        const bLabel = b.label.toLowerCase().includes(q) ? 0 : 1;
        return aLabel - bLabel;
      });
  }, [actions, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    itemRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const executeAction = (action: CommandAction | undefined) => {
    if (!action) return;
    action.run();
    setOpen(false);
    setQuery('');
    setActiveIndex(0);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (filtered.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((idx) => (idx + 1) % filtered.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((idx) => (idx - 1 + filtered.length) % filtered.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      executeAction(filtered[activeIndex] ?? filtered[0]);
    }
  };

  return (
    <StudioDialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) {
          setQuery('');
          setActiveIndex(0);
        }
      }}
      title="Command Palette"
      subtitle="Use ↑/↓ and Enter to jump to any tab, guide, graphics tier, or tool"
      icon={<MagnifyingGlass size={18} weight="bold" />}
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-3">
        <div className="relative">
          <MagnifyingGlass
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
          />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search tools, tabs, guides, graphics LOD, PID tuner..."
            className="studio-input w-full !pl-9 !py-2 text-sm"
          />
        </div>
        <div className="max-h-[340px] overflow-y-auto space-y-1 pr-1" role="listbox">
          {filtered.map((a, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={a.id}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                role="option"
                aria-selected={isActive}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => executeAction(a)}
                className={`w-full px-3 py-2 rounded-lg flex items-center justify-between gap-3 text-left text-xs cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-[var(--accent)] shrink-0">{a.icon}</span>
                  <span className="font-medium truncate">{a.label}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[10px] text-[var(--text-muted)]">{a.section}</span>
                  {a.shortcut && <kbd className="kbd-badge">{a.shortcut}</kbd>}
                </div>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <div className="py-8 text-center text-xs text-[var(--text-muted)]">
              No matching commands found.
            </div>
          )}
        </div>
      </div>
    </StudioDialog>
  );
};
