import React, { useMemo, useRef, useState } from 'react';
import {
  Stack,
  Package,
  UploadSimple,
  MagnifyingGlass,
  Plus,
  PencilSimple,
  Printer,
  ArrowSquareOut,
  Spinner,
} from '@phosphor-icons/react';
import { toast } from 'sonner';
import { BASE_FRAME_PRESETS, SUBSYSTEM_LOADOUTS } from '../../data/starterLoadouts';
import { PARTS_CATALOG } from '../../data/partsCatalog';
import { useCadStore } from '../../store/useCadStore';
import { useSimStore } from '../../store/useSimStore';
import { useUiStore } from '../../store/useUiStore';
import { getVendorBadgeColor } from '../../core/cad/snapping';
import { importCadFile } from '../../core/cad/cadImporter';
import { FloatingSidebar, StudioTooltip } from '../ui/UiPrimitives';
import type { SubsystemSlot, VendorId } from '../../types/cad';

const SLOT_ORDER: { id: Exclude<SubsystemSlot, 'chassis' | 'electronics' | 'custom'>; label: string }[] = [
  { id: 'intake', label: 'Intake' },
  { id: 'indexer', label: 'Indexer' },
  { id: 'turret', label: 'Turret' },
  { id: 'shooter', label: 'Shooter' },
  { id: 'slides', label: 'Linear Slides' },
  { id: 'vision', label: 'Vision & Odo' },
];

export const LoadoutPanel: React.FC = () => {
  const [tab, setTab] = useState<'subsystems' | 'parts' | 'import'>('subsystems');
  const [search, setSearch] = useState('');
  const [vendorFilter, setVendorFilter] = useState<VendorId | 'ALL'>('ALL');
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const leftOpen = useUiStore((s) => s.leftSidebarOpen);
  const toggleLeft = useUiStore((s) => s.toggleLeftSidebar);
  const setRightOpen = useUiStore((s) => s.setRightSidebarOpen);

  const baseFrameId = useCadStore((s) => s.baseFrameId);
  const activeLoadouts = useCadStore((s) => s.activeLoadouts);
  const selectBaseFrame = useCadStore((s) => s.selectBaseFrame);
  const equipSubsystemLoadout = useCadStore((s) => s.equipSubsystemLoadout);
  const selectSlotPart = useCadStore((s) => s.selectSlotPart);
  const addCatalogPart = useCadStore((s) => s.addCatalogPart);
  const addImportedPart = useCadStore((s) => s.addImportedPart);

  const setHubMode = useSimStore((s) => s.setHubMode);
  const setWorkspaceMode = useSimStore((s) => s.setWorkspaceMode);

  const currentBase = BASE_FRAME_PRESETS.find((b) => b.id === baseFrameId) ?? BASE_FRAME_PRESETS[0];

  const vendors = useMemo(() => {
    const set = new Set<VendorId>();
    for (const p of PARTS_CATALOG) set.add(p.vendor);
    return Array.from(set);
  }, []);

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return PARTS_CATALOG.filter((p) => {
      if (vendorFilter !== 'ALL' && p.vendor !== vendorFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.vendor.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [search, vendorFilter]);

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const mesh = await importCadFile(file);
      addImportedPart(mesh);
      toast.success(`Imported ${file.name}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to import CAD file');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  return (
    <FloatingSidebar side="left" open={leftOpen} onToggle={toggleLeft} width={316} title="Build Library">
      {/* Clean 3-Tab Switcher */}
      <div className="p-2 border-b border-[var(--border-subtle)] flex gap-1">
        {(
          [
            ['subsystems', 'Subsystems', <Stack size={14} key="s" weight="duotone" />],
            ['parts', 'COTS Parts', <Package size={14} key="p" weight="duotone" />],
            ['import', 'Import', <UploadSimple size={14} key="i" weight="duotone" />],
          ] as const
        ).map(([id, label, icon]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
              tab === id
                ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
            }`}
          >
            {icon}
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: Simplified Subsystems Configurator */}
      {tab === 'subsystems' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          {/* Compact Base Chassis Picker */}
          <section className="studio-card p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-primary)]">Chassis Frame</span>
              <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] font-semibold">
                {currentBase.driveType}
              </span>
            </div>
            <select
              value={baseFrameId}
              onChange={(e) => {
                const preset = BASE_FRAME_PRESETS.find((b) => b.id === e.target.value);
                if (preset) {
                  selectBaseFrame(preset.id);
                  setHubMode(preset.recommendedHub);
                  toast.success(`Loaded ${preset.name}`);
                }
              }}
              className="studio-input w-full pr-7 truncate font-medium"
            >
              {BASE_FRAME_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-[var(--text-secondary)] leading-snug">
              {currentBase.summary}
            </p>
          </section>

          {/* Clean Compact Subsystem Rows with Direct Edit Buttons */}
          <section className="space-y-2">
            <div className="flex items-center justify-between px-0.5">
              <span className="text-xs font-semibold text-[var(--text-primary)]">Robot Subsystems</span>
              <span className="text-[11px] text-[var(--text-muted)]">Swap or click Edit</span>
            </div>

            <div className="space-y-2">
              {SLOT_ORDER.map((slot) => {
                const options = SUBSYSTEM_LOADOUTS.filter((o) => o.slot === slot.id);
                const equippedId = activeLoadouts[slot.id] ?? options[0]?.id;
                const equippedOpt = options.find((o) => o.id === equippedId);
                const isEquipped = Boolean(equippedOpt && equippedOpt.parts.length > 0);

                return (
                  <div key={slot.id} className="studio-card p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            isEquipped ? 'bg-emerald-500' : 'bg-[var(--border-strong)]'
                          }`}
                        />
                        <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                          {slot.label}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[11px] font-mono text-[var(--text-secondary)]">
                          {(equippedOpt?.massKg ?? 0).toFixed(2)} kg
                        </span>
                        {isEquipped && (
                          <StudioTooltip content={`Select & edit ${slot.label} transform, size & color`}>
                            <button
                              onClick={() => {
                                selectSlotPart(slot.id);
                                setRightOpen(true);
                              }}
                              className="p-1 rounded-md bg-[var(--surface-hover)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white cursor-pointer transition-colors"
                              aria-label={`Edit ${slot.label}`}
                            >
                              <PencilSimple size={12} weight="bold" />
                            </button>
                          </StudioTooltip>
                        )}
                      </div>
                    </div>

                    <select
                      value={equippedId}
                      onChange={(e) => equipSubsystemLoadout(slot.id, e.target.value)}
                      className="studio-input w-full pr-7 truncate text-xs"
                    >
                      {options.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.name}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Direct Jump to Custom 3D Print Part Studio */}
          <button
            onClick={() => setWorkspaceMode('studio')}
            className="studio-btn w-full !py-2.5 justify-between px-3 text-xs"
          >
            <span className="flex items-center gap-2 font-semibold text-[var(--accent)]">
              <Printer size={15} weight="duotone" /> Design Custom 3D Printed Part
            </span>
            <span className="text-[10px] font-mono text-[var(--text-muted)]">CSG →</span>
          </button>
        </div>
      )}

      {/* TAB 2: Multi-Vendor COTS Parts Library */}
      {tab === 'parts' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="p-3 border-b border-[var(--border-subtle)] space-y-2">
            <div className="relative">
              <MagnifyingGlass
                size={14}
                className="text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SKU, goBILDA, REV, Limelight..."
                className="studio-input w-full !pl-8"
              />
            </div>

            <div className="flex flex-wrap gap-1">
              <button
                onClick={() => setVendorFilter('ALL')}
                className={`px-2 py-0.5 rounded-md text-[10px] font-medium cursor-pointer transition-colors ${
                  vendorFilter === 'ALL'
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                All
              </button>
              {vendors.map((v) => (
                <button
                  key={v}
                  onClick={() => setVendorFilter(v)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-medium cursor-pointer transition-colors ${
                    vendorFilter === v
                      ? 'bg-[var(--accent)] text-white'
                      : 'bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
            {filteredCatalog.map((part) => (
              <div
                key={part.id}
                className="studio-card p-2.5 hover:border-[var(--border-strong)] transition-colors space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--text-primary)] leading-snug">
                      {part.name}
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5 text-[10px] font-mono">
                      <span style={{ color: getVendorBadgeColor(part.vendor) }} className="font-semibold">
                        {part.vendor}
                      </span>
                      <span className="text-[var(--text-muted)]">·</span>
                      <span className="text-[var(--text-secondary)]">{part.sku}</span>
                    </div>
                  </div>
                  <StudioTooltip content="Add & snap part onto robot">
                    <button
                      onClick={() => {
                        addCatalogPart(part.id);
                        setRightOpen(true);
                        toast.success(`Added ${part.name}`);
                      }}
                      className="studio-btn studio-btn-primary !p-1.5 shrink-0"
                    >
                      <Plus size={13} weight="bold" />
                    </button>
                  </StudioTooltip>
                </div>

                <div className="flex items-center justify-between text-[11px] font-mono text-[var(--text-secondary)]">
                  <span>
                    {(part.dimensionsM.x * 1000).toFixed(0)}×{(part.dimensionsM.y * 1000).toFixed(0)}×
                    {(part.dimensionsM.z * 1000).toFixed(0)} mm
                  </span>
                  <span className="font-semibold text-[var(--text-primary)]">
                    {(part.massKg * 1000).toFixed(0)}g · ${part.priceUsd.toFixed(2)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Open-Source STEP / STL / 3MF Import & Community Repos */}
      {tab === 'import' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
          <div className="studio-card p-4 text-center space-y-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".step,.stp,.stl,.3mf"
              onChange={handleFileImport}
              className="hidden"
            />
            <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] mx-auto flex items-center justify-center">
              {importing ? <Spinner size={20} className="animate-spin" /> : <UploadSimple size={20} weight="duotone" />}
            </div>
            <div className="font-semibold text-[var(--text-primary)]">
              Import Official Vendor CAD Files
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
              Drop any real <code className="font-mono">.STEP</code>, <code className="font-mono">.STL</code>, or{' '}
              <code className="font-mono">.3MF</code> file from goBILDA, REV, Onshape, or Printables. OpenCascade WASM tessellates and auto-detects cylindrical mounting holes in a Web Worker.
            </p>
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
              className="studio-btn studio-btn-primary w-full !py-2"
            >
              {importing ? 'Converting CAD...' : 'Choose .STEP / .STL / .3MF File'}
            </button>
          </div>

          <div className="studio-card p-3 space-y-2">
            <div className="font-semibold text-[var(--text-primary)]">Open-Source FTC CAD Sources</div>
            <div className="space-y-1.5">
              {[
                ['CadGrab-FTC (goBILDA + REV STEP Scraper)', 'https://github.com/Marcus-Minions/CadGrab-FTC'],
                ['goBILDA Official STEP Downloads', 'https://www.gobilda.com/'],
                ['REV Robotics Official CAD Library', 'https://www.revrobotics.com/'],
                ['FTCDesign / Onshape Public Libraries', 'https://www.ftcdesign.org/'],
                ['FIRST Official BIOBUZZ Field CAD', 'https://ftc-resources.firstinspires.org/ftc/field'],
              ].map(([label, url]) => (
                <a
                  key={label}
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[var(--bg-canvas)] hover:bg-[var(--surface-hover)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                >
                  <span className="truncate">{label}</span>
                  <ArrowSquareOut size={13} className="shrink-0 ml-2 text-[var(--accent)]" />
                </a>
              ))}
            </div>
          </div>
        </div>
      )}
    </FloatingSidebar>
  );
};
