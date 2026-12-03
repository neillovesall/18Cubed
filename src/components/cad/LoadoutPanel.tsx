import React, { useMemo, useRef, useState } from 'react';
import {
  Layers,
  Package,
  Upload,
  Search,
  Check,
  Plus,
  Wrench,
} from 'lucide-react';
import { BASE_FRAME_PRESETS, SUBSYSTEM_LOADOUTS } from '../../data/starterLoadouts';
import { PARTS_CATALOG } from '../../data/partsCatalog';
import { useCadStore } from '../../store/useCadStore';
import { useSimStore } from '../../store/useSimStore';
import { getVendorBadgeColor } from '../../core/cad/snapping';
import { importCadFile } from '../../core/cad/cadImporter';
import type { SubsystemSlot, VendorId } from '../../types/cad';

const SLOT_ORDER: { id: Exclude<SubsystemSlot, 'chassis' | 'electronics' | 'custom'>; label: string }[] = [
  { id: 'intake', label: 'Intake' },
  { id: 'indexer', label: 'Indexer / Magazine' },
  { id: 'turret', label: 'Turret Assembly' },
  { id: 'shooter', label: 'Flywheel Shooter' },
  { id: 'slides', label: 'Linear Slides' },
  { id: 'vision', label: 'Vision & Odometry' },
];

export const LoadoutPanel: React.FC = () => {
  const [tab, setTab] = useState<'loadout' | 'catalog'>('loadout');
  const [activeSlot, setActiveSlot] = useState<Exclude<SubsystemSlot, 'chassis' | 'electronics' | 'custom'>>('turret');
  const [search, setSearch] = useState('');
  const [vendorFilter, setVendorFilter] = useState<VendorId | 'ALL'>('ALL');
  const [importing, setImporting] = useState(false);
  const [importErr, setImportErr] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const baseFrameId = useCadStore((s) => s.baseFrameId);
  const activeLoadouts = useCadStore((s) => s.activeLoadouts);
  const selectBaseFrame = useCadStore((s) => s.selectBaseFrame);
  const equipSubsystemLoadout = useCadStore((s) => s.equipSubsystemLoadout);
  const addCatalogPart = useCadStore((s) => s.addCatalogPart);
  const addImportedPart = useCadStore((s) => s.addImportedPart);
  const setHubMode = useSimStore((s) => s.setHubMode);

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

  const slotOptions = useMemo(
    () => SUBSYSTEM_LOADOUTS.filter((o) => o.slot === activeSlot),
    [activeSlot]
  );

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportErr(null);
    try {
      const mesh = await importCadFile(file);
      addImportedPart(mesh);
    } catch (err) {
      setImportErr(err instanceof Error ? err.message : 'Failed to import CAD file');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  return (
    <aside className="w-[300px] shrink-0 bg-[#11141b] border-r border-[#242c3b] flex flex-col h-full overflow-hidden">
      {/* Top Sub-Tabs */}
      <div className="p-2 border-b border-[#242c3b] flex gap-1 bg-[#0e1118]">
        <button
          onClick={() => setTab('loadout')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded text-xs font-semibold cursor-pointer transition-colors ${
            tab === 'loadout'
              ? 'bg-[#1c2330] text-amber-400 border border-amber-500/40'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Quick Loadout</span>
        </button>
        <button
          onClick={() => setTab('catalog')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded text-xs font-semibold cursor-pointer transition-colors ${
            tab === 'catalog'
              ? 'bg-[#1c2330] text-amber-400 border border-amber-500/40'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          }`}
        >
          <Package className="w-3.5 h-3.5" />
          <span>COTS Library</span>
        </button>
      </div>

      {tab === 'loadout' ? (
        <div className="flex-1 overflow-y-auto p-2.5 space-y-4">
          {/* 1. Starter Base Frame Selector */}
          <section>
            <div className="flex items-center justify-between mb-1.5">
              <h3 className="text-[11px] font-mono uppercase tracking-wider text-slate-400 font-semibold">
                1. Base Chassis Frame
              </h3>
              <span className="text-[10px] font-mono text-slate-500">5 PRESETS</span>
            </div>
            <div className="space-y-1.5">
              {BASE_FRAME_PRESETS.map((preset) => {
                const active = preset.id === baseFrameId;
                return (
                  <button
                    key={preset.id}
                    onClick={() => {
                      selectBaseFrame(preset.id);
                      setHubMode(preset.recommendedHub);
                    }}
                    className={`w-full text-left p-2 rounded border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1a202c] border-amber-500/70'
                        : 'bg-[#0d1017] border-[#222a38] hover:border-[#344258]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-100 truncate">
                        {preset.name}
                      </span>
                      <span
                        className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded uppercase shrink-0"
                        style={{
                          backgroundColor: `${getVendorBadgeColor(preset.vendor)}22`,
                          color: getVendorBadgeColor(preset.vendor),
                        }}
                      >
                        {preset.vendor}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                      {preset.summary}
                    </p>
                    <div className="flex items-center justify-between mt-1.5 text-[10px] font-mono text-slate-500">
                      <span>
                        {preset.footprintIn[0]}&quot;×{preset.footprintIn[1]}&quot;
                      </span>
                      <span className="uppercase text-sky-400/90">{preset.driveType}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Subsystem Modular Swap Slots */}
          <section>
            <div className="flex items-center justify-between mb-1.5">
              <h3 className="text-[11px] font-mono uppercase tracking-wider text-slate-400 font-semibold">
                2. Subsystem Modules
              </h3>
              <span className="text-[10px] font-mono text-amber-400">1-CLICK SWAP</span>
            </div>

            {/* Slot Selector Grid */}
            <div className="grid grid-cols-2 gap-1 mb-2">
              {SLOT_ORDER.map((slot) => {
                const isSelected = activeSlot === slot.id;
                const equippedId = activeLoadouts[slot.id];
                const isNone = equippedId?.endsWith('_none');
                return (
                  <button
                    key={slot.id}
                    onClick={() => setActiveSlot(slot.id)}
                    className={`px-2 py-1.5 rounded text-left border text-[11px] font-medium cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#1f2633] border-amber-500 text-amber-300'
                        : 'bg-[#0d1017] border-[#222a38] text-slate-300 hover:border-[#344258]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="truncate">{slot.label}</span>
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          isNone ? 'bg-slate-600' : 'bg-emerald-400'
                        }`}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Options for selected slot */}
            <div className="space-y-1.5">
              {slotOptions.map((opt) => {
                const equipped = activeLoadouts[activeSlot] === opt.id;
                return (
                  <button
                    key={opt.id}
                    onClick={() => equipSubsystemLoadout(activeSlot, opt.id)}
                    className={`w-full text-left p-2 rounded border transition-colors cursor-pointer ${
                      equipped
                        ? 'bg-[#17212b] border-sky-500/70'
                        : 'bg-[#0d1017] border-[#222a38] hover:border-[#38475e]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-semibold text-slate-100 leading-tight">
                        {opt.name}
                      </span>
                      {equipped && <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                    </div>
                    <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                      {opt.summary}
                    </p>
                    <div className="flex items-center justify-between mt-1.5 text-[10px] font-mono">
                      <span className="text-slate-500">{opt.specs}</span>
                      <span className="text-amber-400 shrink-0">{opt.massKg.toFixed(2)}kg</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      ) : (
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Search & Vendor Filter */}
          <div className="p-2.5 border-b border-[#222a38] space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SKU, goBILDA, REV, Studica..."
                className="cad-input w-full !pl-8 !py-1.5 text-xs"
              />
            </div>

            <div className="flex flex-wrap gap-1">
              <button
                onClick={() => setVendorFilter('ALL')}
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono cursor-pointer border ${
                  vendorFilter === 'ALL'
                    ? 'bg-amber-500 text-black border-amber-400 font-bold'
                    : 'bg-[#0d1017] text-slate-400 border-[#242c3b]'
                }`}
              >
                ALL
              </button>
              {vendors.map((v) => (
                <button
                  key={v}
                  onClick={() => setVendorFilter(v)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono cursor-pointer border ${
                    vendorFilter === v
                      ? 'bg-[#1f2937] text-white border-amber-500'
                      : 'bg-[#0d1017] text-slate-400 border-[#242c3b] hover:text-slate-200'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          {/* COTS Parts List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {filteredCatalog.map((part) => (
              <div
                key={part.id}
                className="p-2 rounded bg-[#0d1017] border border-[#222a38] hover:border-[#37455e] transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-medium text-slate-100 leading-snug">
                      {part.name}
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5 text-[10px] font-mono">
                      <span style={{ color: getVendorBadgeColor(part.vendor) }}>
                        {part.vendor}
                      </span>
                      <span className="text-slate-600">|</span>
                      <span className="text-slate-400">{part.sku}</span>
                      <span className="text-slate-600">|</span>
                      <span className="text-sky-400/80">{part.sourceRepo}</span>
                    </div>
                  </div>
                  <button
                    onClick={() => addCatalogPart(part.id)}
                    className="cad-btn !p-1 shrink-0"
                    title="Snap part onto robot"
                  >
                    <Plus className="w-3.5 h-3.5 text-amber-400" />
                  </button>
                </div>
                <div className="flex items-center justify-between mt-1.5 text-[10px] font-mono text-slate-500">
                  <span>
                    {(part.dimensionsM.x * 1000).toFixed(0)}×{(part.dimensionsM.y * 1000).toFixed(0)}×
                    {(part.dimensionsM.z * 1000).toFixed(0)}mm
                  </span>
                  <span>
                    {part.massKg.toFixed(3)}kg · ${part.priceUsd.toFixed(2)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Bottom Custom STEP / STL / 3MF Drop & Import Bar */}
      <div className="p-2.5 border-t border-[#242c3b] bg-[#0d1017]">
        <input
          ref={fileInputRef}
          type="file"
          accept=".step,.stp,.stl,.3mf"
          onChange={handleFileImport}
          className="hidden"
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={importing}
          className="cad-btn w-full justify-center !py-1.5 text-xs"
        >
          {importing ? (
            <Wrench className="w-3.5 h-3.5 animate-spin text-amber-400" />
          ) : (
            <Upload className="w-3.5 h-3.5 text-amber-400" />
          )}
          <span>{importing ? 'Tessellating CAD...' : 'Import .STEP / .STL / .3MF'}</span>
        </button>
        {importErr && (
          <p className="text-[10px] text-red-400 font-mono mt-1 leading-tight">{importErr}</p>
        )}
        <p className="text-[10px] text-slate-500 font-mono mt-1 text-center">
          Or drag &amp; drop CAD directly onto 3D viewport
        </p>
      </div>
    </aside>
  );
};
