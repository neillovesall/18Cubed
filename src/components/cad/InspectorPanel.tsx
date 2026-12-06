import React, { useState } from 'react';
import {
  ArrowsOutCardinal,
  ArrowClockwise,
  FlipHorizontal,
  Trash,
  DownloadSimple,
  Magnet,
  Cube,
  Crosshair,
  Wrench,
  Table,
  Sliders,
  Copy,
  Eye,
  EyeSlash,
  LockSimple,
  LockSimpleOpen,
  ArrowSquareOut,
} from '@phosphor-icons/react';
import { toast } from 'sonner';
import { useCadStore } from '../../store/useCadStore';
import { useUiStore } from '../../store/useUiStore';
import { GRID_SPECS } from '../../core/cad/snapping';
import { exportBomCsv } from '../../core/cad/geometryMath';
import { PARTS_BY_ID } from '../../data/partsCatalog';
import { FloatingSidebar, StudioTooltip } from '../ui/UiPrimitives';
import type { GridSystemId } from '../../types/cad';

const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;

export const InspectorPanel: React.FC = () => {
  const [tab, setTab] = useState<'inspect' | 'bom'>('inspect');

  const rightOpen = useUiStore((s) => s.rightSidebarOpen);
  const toggleRight = useUiStore((s) => s.toggleRightSidebar);

  const parts = useCadStore((s) => s.parts);
  const selectedPartId = useCadStore((s) => s.selectedPartId);
  const selectPart = useCadStore((s) => s.selectPart);
  const gizmoMode = useCadStore((s) => s.gizmoMode);
  const setGizmoMode = useCadStore((s) => s.setGizmoMode);
  const activeGrid = useCadStore((s) => s.activeGrid);
  const setActiveGrid = useCadStore((s) => s.setActiveGrid);
  const magneticSnapEnabled = useCadStore((s) => s.magneticSnapEnabled);
  const setMagneticSnap = useCadStore((s) => s.setMagneticSnap);
  const showSizingCube = useCadStore((s) => s.showSizingCube);
  const toggleSizingCube = useCadStore((s) => s.toggleSizingCube);
  const showCoM = useCadStore((s) => s.showCoM);
  const toggleCoM = useCadStore((s) => s.toggleCoM);
  const showMates = useCadStore((s) => s.showMates);
  const toggleMates = useCadStore((s) => s.toggleMates);
  const units = useCadStore((s) => s.units);
  const setUnits = useCadStore((s) => s.setUnits);
  const updatePartTransform = useCadStore((s) => s.updatePartTransform);
  const updatePartProps = useCadStore((s) => s.updatePartProps);
  const duplicateSelectedPart = useCadStore((s) => s.duplicateSelectedPart);
  const deleteSelectedPart = useCadStore((s) => s.deleteSelectedPart);
  const mirrorSelectedPart = useCadStore((s) => s.mirrorSelectedPart);
  const insertAdapterBracket = useCadStore((s) => s.insertAdapterBracket);

  const com = useCadStore((s) => s.com);
  const bom = useCadStore((s) => s.bom);
  const crossovers = useCadStore((s) => s.crossovers);
  const activeCrossoverAlert = useCadStore((s) => s.activeCrossoverAlert);

  const selectedPart = parts.find((p) => p.instanceId === selectedPartId) ?? null;
  const selectedManifest = selectedPart ? PARTS_BY_ID[selectedPart.partId] : undefined;

  const toDisplayUnit = (meters: number) =>
    units === 'mm' ? Math.round(meters * 10000) / 10 : Math.round((meters / 0.0254) * 100) / 100;
  const fromDisplayUnit = (val: number) => (units === 'mm' ? val / 1000 : val * 0.0254);

  const totalCost = bom.reduce((sum, item) => sum + item.totalPriceUsd, 0);

  const handleDownloadCsv = () => {
    const csv = exportBomCsv(bom);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '18cubed-ftc-bom.csv';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success('Exported verified Bill of Materials CSV');
  };

  return (
    <FloatingSidebar side="right" open={rightOpen} onToggle={toggleRight} width={316} title="Inspector">
      {/* Sub-Tabs */}
      <div className="p-2 border-b border-[var(--border-subtle)] flex gap-1">
        <button
          onClick={() => setTab('inspect')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
            tab === 'inspect'
              ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
          }`}
        >
          <Sliders size={14} weight="duotone" />
          <span>Edit &amp; Tree</span>
        </button>
        <button
          onClick={() => setTab('bom')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
            tab === 'bom'
              ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
          }`}
        >
          <Table size={14} weight="duotone" />
          <span>BOM ({bom.length})</span>
        </button>
      </div>

      {tab === 'inspect' ? (
        <div className="flex-1 overflow-y-auto p-3 space-y-3.5">
          {/* Selected Component Full Editor */}
          <section className="studio-card p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                Selected Part
              </span>
              {selectedPart && (
                <div className="flex items-center gap-1">
                  <StudioTooltip content={selectedPart.hidden ? 'Show part' : 'Hide part'}>
                    <button
                      onClick={() => updatePartProps(selectedPart.instanceId, { hidden: !selectedPart.hidden })}
                      className="p-1 rounded hover:bg-[var(--surface-hover)] text-[var(--text-secondary)] cursor-pointer"
                    >
                      {selectedPart.hidden ? <EyeSlash size={13} /> : <Eye size={13} />}
                    </button>
                  </StudioTooltip>
                  <StudioTooltip content={selectedPart.locked ? 'Unlock transform' : 'Lock transform'}>
                    <button
                      onClick={() => updatePartProps(selectedPart.instanceId, { locked: !selectedPart.locked })}
                      className="p-1 rounded hover:bg-[var(--surface-hover)] text-[var(--text-secondary)] cursor-pointer"
                    >
                      {selectedPart.locked ? <LockSimple size={13} className="text-amber-500" /> : <LockSimpleOpen size={13} />}
                    </button>
                  </StudioTooltip>
                </div>
              )}
            </div>

            {selectedPart ? (
              <div className="space-y-2.5">
                {/* Editable Part Name + Color Swatch */}
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={selectedPart.name}
                    onChange={(e) =>
                      updatePartProps(
                        selectedPart.instanceId,
                        { name: e.target.value },
                        `name:${selectedPart.instanceId}`
                      )
                    }
                    className="studio-input flex-1 min-w-0 font-medium"
                  />
                  <StudioTooltip content="Override part finish color">
                    <input
                      type="color"
                      value={selectedPart.colorOverrideHex ?? selectedManifest?.colorHex ?? '#3b82f6'}
                      onChange={(e) =>
                        updatePartProps(
                          selectedPart.instanceId,
                          { colorOverrideHex: e.target.value },
                          `color:${selectedPart.instanceId}`
                        )
                      }
                      className="w-7 h-7 rounded cursor-pointer border border-[var(--border-subtle)] bg-transparent shrink-0"
                    />
                  </StudioTooltip>
                  {selectedPart.colorOverrideHex && (
                    <StudioTooltip content="Reset to factory vendor finish color">
                      <button
                        onClick={() => updatePartProps(selectedPart.instanceId, { colorOverrideHex: '' })}
                        className="studio-btn !px-1.5 !py-1 text-[10px] shrink-0"
                      >
                        Reset
                      </button>
                    </StudioTooltip>
                  )}
                </div>

                <div className="text-[11px] font-mono text-[var(--text-secondary)] flex items-center justify-between">
                  <span className="truncate">
                    {selectedManifest ? `${selectedManifest.vendor} · ${selectedManifest.sku}` : 'Custom CAD'}
                  </span>
                  <span className="shrink-0 font-semibold text-[var(--text-primary)]">
                    {((selectedPart.customMassKg ?? selectedManifest?.massKg ?? 0.15) * 1000).toFixed(0)}g
                  </span>
                </div>

                {/* Position X / Y / Z */}
                <div>
                  <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)] mb-1">
                    <span className="font-semibold uppercase">Position ({units})</span>
                    <div className="flex gap-1 font-mono">
                      {(['in', 'mm'] as const).map((u) => (
                        <button
                          key={u}
                          onClick={() => setUnits(u)}
                          className={`px-1.5 py-0.5 rounded uppercase cursor-pointer ${
                            units === u ? 'bg-[var(--accent)] text-white font-bold' : 'bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {u}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['x', 'y', 'z'] as const).map((axis) => (
                      <label key={axis} className="space-y-0.5">
                        <span className="text-[10px] font-mono uppercase text-[var(--text-muted)]">{axis}</span>
                        <input
                          type="number"
                          step={units === 'mm' ? 1 : 0.1}
                          disabled={selectedPart.locked}
                          value={toDisplayUnit(selectedPart.position[axis])}
                          onChange={(e) => {
                            const num = parseFloat(e.target.value);
                            if (Number.isNaN(num)) return;
                            updatePartTransform(
                              selectedPart.instanceId,
                              { position: { ...selectedPart.position, [axis]: fromDisplayUnit(num) } },
                              false,
                              true,
                              `pos:${selectedPart.instanceId}:${axis}`
                            );
                          }}
                          className="studio-input w-full font-mono"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                {/* Rotation RX / RY / RZ */}
                <div>
                  <div className="text-[10px] font-semibold uppercase text-[var(--text-muted)] mb-1">
                    Rotation (deg)
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['x', 'y', 'z'] as const).map((axis) => (
                      <label key={axis} className="space-y-0.5">
                        <span className="text-[10px] font-mono uppercase text-[var(--text-muted)]">R{axis}</span>
                        <input
                          type="number"
                          step={5}
                          disabled={selectedPart.locked}
                          value={Math.round(selectedPart.rotation[axis] * RAD_TO_DEG)}
                          onChange={(e) => {
                            const num = parseFloat(e.target.value);
                            if (Number.isNaN(num)) return;
                            updatePartTransform(
                              selectedPart.instanceId,
                              { rotation: { ...selectedPart.rotation, [axis]: num * DEG_TO_RAD } },
                              false,
                              true,
                              `rot:${selectedPart.instanceId}:${axis}`
                            );
                          }}
                          className="studio-input w-full font-mono"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                {/* Scale / Resize X / Y / Z */}
                <div>
                  <div className="text-[10px] font-semibold uppercase text-[var(--text-muted)] mb-1">
                    Scale Multiplier (Edit Size)
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['x', 'y', 'z'] as const).map((axis) => (
                      <label key={axis} className="space-y-0.5">
                        <span className="text-[10px] font-mono uppercase text-[var(--text-muted)]">S{axis}</span>
                        <input
                          type="number"
                          step={0.05}
                          min={0.1}
                          max={4}
                          disabled={selectedPart.locked}
                          value={Math.round(selectedPart.scale[axis] * 100) / 100}
                          onChange={(e) => {
                            const num = parseFloat(e.target.value);
                            if (Number.isNaN(num)) return;
                            updatePartTransform(
                              selectedPart.instanceId,
                              { scale: { ...selectedPart.scale, [axis]: num } },
                              false,
                              true,
                              `scale:${selectedPart.instanceId}:${axis}`
                            );
                          }}
                          className="studio-input w-full font-mono"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                {/* Quick Part Actions */}
                <div className="grid grid-cols-4 gap-1 pt-1">
                  <StudioTooltip content="Duplicate part" shortcut="Ctrl+D">
                    <button onClick={duplicateSelectedPart} className="studio-btn !p-1.5 text-[11px]">
                      <Copy size={13} />
                    </button>
                  </StudioTooltip>
                  <StudioTooltip content="Mirror across X centerline">
                    <button onClick={() => mirrorSelectedPart('x')} className="studio-btn !p-1.5 text-[11px]">
                      <FlipHorizontal size={13} /> X
                    </button>
                  </StudioTooltip>
                  <StudioTooltip content="Mirror across Z centerline">
                    <button onClick={() => mirrorSelectedPart('z')} className="studio-btn !p-1.5 text-[11px]">
                      <FlipHorizontal size={13} className="rotate-90" /> Z
                    </button>
                  </StudioTooltip>
                  <StudioTooltip content="Delete selected part" shortcut="Del">
                    <button
                      onClick={deleteSelectedPart}
                      disabled={selectedPart.locked}
                      className="studio-btn !p-1.5 text-[11px] hover:!text-red-500 hover:!border-red-500/40"
                    >
                      <Trash size={13} />
                    </button>
                  </StudioTooltip>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed py-1">
                Click any component on the 3D robot or click an Edit icon in the Subsystems panel to adjust coordinates, rotation, scale, color, or mirror it.
              </p>
            )}
          </section>

          {/* CAD Gizmo, Grid & Overlays */}
          <section className="studio-card p-3 space-y-2">
            <span className="text-xs font-semibold text-[var(--text-primary)] block">
              Snap Grid &amp; Viewport Overlays
            </span>
            <select
              value={activeGrid}
              onChange={(e) => setActiveGrid(e.target.value as GridSystemId)}
              className="studio-input w-full pr-7 truncate"
            >
              {Object.values(GRID_SPECS).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => setGizmoMode('translate')}
                className={`studio-btn !py-1 text-[11px] ${
                  gizmoMode === 'translate' ? '!border-[var(--accent)] !text-[var(--accent)] !bg-[var(--accent-soft)]' : ''
                }`}
              >
                <ArrowsOutCardinal size={13} /> Move
              </button>
              <button
                onClick={() => setGizmoMode('rotate')}
                className={`studio-btn !py-1 text-[11px] ${
                  gizmoMode === 'rotate' ? '!border-[var(--accent)] !text-[var(--accent)] !bg-[var(--accent-soft)]' : ''
                }`}
              >
                <ArrowClockwise size={13} /> Rotate
              </button>
              <button
                onClick={() => setMagneticSnap(!magneticSnapEnabled)}
                className={`studio-btn !py-1 text-[11px] ${
                  magneticSnapEnabled ? '!border-emerald-500/50 !text-emerald-500' : ''
                }`}
              >
                <Magnet size={13} /> Snap {magneticSnapEnabled ? 'On' : 'Off'}
              </button>
              <button
                onClick={toggleSizingCube}
                className={`studio-btn !py-1 text-[11px] ${
                  showSizingCube ? '!border-[var(--accent)] !text-[var(--accent)]' : ''
                }`}
              >
                <Cube size={13} /> 18&quot; Cube
              </button>
              <button
                onClick={toggleCoM}
                className={`studio-btn !py-1 text-[11px] ${
                  showCoM ? '!border-[var(--accent)] !text-[var(--accent)]' : ''
                }`}
              >
                <Crosshair size={13} /> 3D CoM
              </button>
              <button
                onClick={toggleMates}
                className={`studio-btn !py-1 text-[11px] ${
                  showMates ? '!border-[var(--accent)] !text-[var(--accent)]' : ''
                }`}
              >
                <Wrench size={13} /> Mate Pins
              </button>
            </div>
          </section>

          {/* Cross-Vendor Adapter Assist */}
          {(activeCrossoverAlert || crossovers.length > 0) && (
            <section className="studio-card p-3 border-[var(--accent)] space-y-2">
              <div className="text-xs font-semibold text-[var(--accent)] flex items-center gap-1.5">
                <Wrench size={14} weight="duotone" />
                <span>Cross-Vendor Adapter Assist</span>
              </div>
              {(activeCrossoverAlert ? [activeCrossoverAlert] : crossovers.slice(0, 1)).map((sug, i) => (
                <div key={i} className="space-y-1.5 text-[11px] text-[var(--text-secondary)]">
                  <p>{sug.note}</p>
                  <button
                    onClick={() => insertAdapterBracket(sug)}
                    className="studio-btn w-full !py-1 text-[11px] text-[var(--accent)]"
                  >
                    + Insert {sug.adapterName}
                  </button>
                </div>
              ))}
            </section>
          )}

          {/* Assembly Tree */}
          <section className="space-y-1.5">
            <div className="text-xs font-semibold text-[var(--text-secondary)] px-0.5">
              Assembly Tree ({parts.length})
            </div>
            <div className="max-h-48 overflow-y-auto space-y-0.5 pr-1">
              {parts.map((p) => {
                const isSel = p.instanceId === selectedPartId;
                return (
                  <button
                    key={p.instanceId}
                    onClick={() => selectPart(p.instanceId)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] flex items-center justify-between cursor-pointer transition-colors ${
                      isSel
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span className={`truncate ${p.hidden ? 'line-through opacity-50' : ''}`}>
                      {p.name}
                    </span>
                    <span className="text-[10px] font-mono text-[var(--text-muted)] uppercase ml-2">
                      {p.slot}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      ) : (
        /* Verified Bill of Materials (BOM) */
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="p-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
            <div>
              <div className="text-[11px] text-[var(--text-muted)]">Verified MSRP &amp; Mass</div>
              <div className="text-sm font-bold font-mono text-[var(--text-primary)]">
                ${totalCost.toFixed(2)}{' '}
                <span className="text-[var(--accent)] ml-1">({com.totalMassKg.toFixed(3)} kg)</span>
              </div>
            </div>
            <button onClick={handleDownloadCsv} className="studio-btn !py-1 !px-2.5 text-xs">
              <DownloadSimple size={14} /> CSV
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
            {bom.map((item) => (
              <div key={item.partId + item.name} className="studio-card p-2.5 text-xs space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-medium text-[var(--text-primary)] leading-snug">
                    {item.name}
                  </span>
                  <span className="font-mono font-bold text-[var(--accent)] shrink-0">
                    ×{item.quantity}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono text-[var(--text-secondary)]">
                  <span className="truncate">
                    {item.vendor} · {item.sku}
                  </span>
                  <span className="shrink-0">
                    {(item.totalMassKg * 1000).toFixed(0)}g · ${item.totalPriceUsd.toFixed(2)}
                  </span>
                </div>
                {item.sourceUrl && (
                  <a
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[10px] text-[var(--accent)] hover:underline"
                  >
                    Official Vendor Page <ArrowSquareOut size={11} />
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </FloatingSidebar>
  );
};
