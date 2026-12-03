import React, { useState } from 'react';
import {
  Move,
  RotateCw,
  FlipHorizontal2,
  Trash2,
  Download,
  Magnet,
  Box,
  Crosshair,
  AlertTriangle,
  Wrench,
  FileSpreadsheet,
  Sliders,
} from 'lucide-react';
import { useCadStore } from '../../store/useCadStore';
import { GRID_SPECS } from '../../core/cad/snapping';
import { exportBomCsv } from '../../core/cad/geometryMath';
import { PARTS_BY_ID } from '../../data/partsCatalog';
import type { GridSystemId } from '../../types/cad';

const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;

export const InspectorPanel: React.FC = () => {
  const [tab, setTab] = useState<'inspect' | 'bom'>('inspect');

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
  const deleteSelectedPart = useCadStore((s) => s.deleteSelectedPart);
  const mirrorSelectedPart = useCadStore((s) => s.mirrorSelectedPart);
  const insertAdapterBracket = useCadStore((s) => s.insertAdapterBracket);

  const sizing = useCadStore((s) => s.sizing);
  const collisions = useCadStore((s) => s.collisions);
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
    URL.revokeObjectURL(url);
  };

  return (
    <aside className="w-[300px] shrink-0 bg-[#11141b] border-l border-[#242c3b] flex flex-col h-full overflow-hidden">
      {/* Sub-Tabs */}
      <div className="p-2 border-b border-[#242c3b] flex gap-1 bg-[#0e1118]">
        <button
          onClick={() => setTab('inspect')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded text-xs font-semibold cursor-pointer ${
            tab === 'inspect'
              ? 'bg-[#1c2330] text-amber-400 border border-amber-500/40'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>Precision CAD</span>
        </button>
        <button
          onClick={() => setTab('bom')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded text-xs font-semibold cursor-pointer ${
            tab === 'bom'
              ? 'bg-[#1c2330] text-amber-400 border border-amber-500/40'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          }`}
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          <span>Live BOM ({bom.length})</span>
        </button>
      </div>

      {tab === 'inspect' ? (
        <div className="flex-1 overflow-y-auto p-2.5 space-y-3.5">
          {/* CAD Snap & Overlay Controls */}
          <section className="p-2 rounded bg-[#0d1017] border border-[#222a38] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono uppercase text-slate-400 font-semibold">
                Mate Grid &amp; Gizmo
              </span>
              <div className="flex items-center gap-1 text-[10px] font-mono">
                <button
                  onClick={() => setUnits('in')}
                  className={`px-1.5 py-0.5 rounded cursor-pointer ${
                    units === 'in' ? 'bg-amber-500 text-black font-bold' : 'bg-[#171c26] text-slate-400'
                  }`}
                >
                  IN
                </button>
                <button
                  onClick={() => setUnits('mm')}
                  className={`px-1.5 py-0.5 rounded cursor-pointer ${
                    units === 'mm' ? 'bg-amber-500 text-black font-bold' : 'bg-[#171c26] text-slate-400'
                  }`}
                >
                  MM
                </button>
              </div>
            </div>

            <select
              value={activeGrid}
              onChange={(e) => setActiveGrid(e.target.value as GridSystemId)}
              className="cad-input w-full text-xs !py-1"
            >
              {Object.values(GRID_SPECS).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-1">
              <button
                onClick={() => setGizmoMode('translate')}
                className={`cad-btn !py-1 text-[11px] ${
                  gizmoMode === 'translate' ? '!border-amber-500 !text-amber-300' : ''
                }`}
              >
                <Move className="w-3 h-3" /> Translate
              </button>
              <button
                onClick={() => setGizmoMode('rotate')}
                className={`cad-btn !py-1 text-[11px] ${
                  gizmoMode === 'rotate' ? '!border-amber-500 !text-amber-300' : ''
                }`}
              >
                <RotateCw className="w-3 h-3" /> Rotate
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1">
              <button
                onClick={() => setMagneticSnap(!magneticSnapEnabled)}
                className={`cad-btn !py-1 text-[11px] ${
                  magneticSnapEnabled ? '!border-emerald-500/60 !text-emerald-400' : ''
                }`}
              >
                <Magnet className="w-3 h-3" /> Snap {magneticSnapEnabled ? 'ON' : 'OFF'}
              </button>
              <button
                onClick={toggleSizingCube}
                className={`cad-btn !py-1 text-[11px] ${
                  showSizingCube ? '!border-amber-500/60 !text-amber-300' : ''
                }`}
              >
                <Box className="w-3 h-3" /> 18&quot; Cube
              </button>
              <button
                onClick={toggleCoM}
                className={`cad-btn !py-1 text-[11px] ${
                  showCoM ? '!border-sky-500/60 !text-sky-300' : ''
                }`}
              >
                <Crosshair className="w-3 h-3" /> 3D CoM
              </button>
              <button
                onClick={toggleMates}
                className={`cad-btn !py-1 text-[11px] ${
                  showMates ? '!border-sky-500/60 !text-sky-300' : ''
                }`}
              >
                <Wrench className="w-3 h-3" /> Mate Pins
              </button>
            </div>
          </section>

          {/* Smart Crossover Assist Alerts */}
          {(activeCrossoverAlert || crossovers.length > 0) && (
            <section className="p-2 rounded bg-[#141c27] border border-sky-500/40 space-y-1.5">
              <div className="text-[11px] font-mono font-semibold text-sky-400 flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5" />
                <span>CROSS-VENDOR ASSIST</span>
              </div>
              {(activeCrossoverAlert ? [activeCrossoverAlert] : crossovers.slice(0, 2)).map(
                (sug, i) => (
                  <div key={i} className="text-[10px] text-slate-300 space-y-1">
                    <p className="leading-snug">{sug.note}</p>
                    <button
                      onClick={() => insertAdapterBracket(sug)}
                      className="cad-btn !py-1 !px-2 text-[10px] w-full !border-sky-500/60 !text-sky-300"
                    >
                      + Insert {sug.adapterName}
                    </button>
                  </div>
                )
              )}
            </section>
          )}

          {/* Selected Part Exact Transform Inspector */}
          <section className="p-2 rounded bg-[#0d1017] border border-[#222a38] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono uppercase text-slate-400 font-semibold">
                Selected Component
              </span>
              {selectedPart && (
                <span className="text-[10px] font-mono text-amber-400 uppercase">
                  {selectedPart.slot}
                </span>
              )}
            </div>

            {selectedPart ? (
              <div className="space-y-2">
                <div>
                  <div className="text-xs font-semibold text-slate-100">{selectedPart.name}</div>
                  <div className="text-[10px] font-mono text-slate-500">
                    {selectedManifest
                      ? `${selectedManifest.vendor} | ${selectedManifest.sku} | ${selectedManifest.massKg}kg`
                      : `Custom CAD | ${(selectedPart.customMassKg ?? 0.15).toFixed(3)}kg`}
                  </div>
                </div>

                {/* Position X / Y / Z */}
                <div>
                  <div className="text-[10px] font-mono text-slate-500 mb-1">
                    POSITION ({units})
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['x', 'y', 'z'] as const).map((axis) => (
                      <label key={axis} className="flex flex-col gap-0.5">
                        <span className="text-[9px] font-mono uppercase text-slate-500">
                          {axis}
                        </span>
                        <input
                          type="number"
                          step={units === 'mm' ? 1 : 0.1}
                          value={toDisplayUnit(selectedPart.position[axis])}
                          onChange={(e) => {
                            const num = parseFloat(e.target.value);
                            if (Number.isNaN(num)) return;
                            updatePartTransform(
                              selectedPart.instanceId,
                              {
                                position: {
                                  ...selectedPart.position,
                                  [axis]: fromDisplayUnit(num),
                                },
                              },
                              false,
                              false
                            );
                          }}
                          className="cad-input w-full"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                {/* Rotation RX / RY / RZ */}
                <div>
                  <div className="text-[10px] font-mono text-slate-500 mb-1">ROTATION (deg)</div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['x', 'y', 'z'] as const).map((axis) => (
                      <label key={axis} className="flex flex-col gap-0.5">
                        <span className="text-[9px] font-mono uppercase text-slate-500">
                          R{axis}
                        </span>
                        <input
                          type="number"
                          step={5}
                          value={Math.round(selectedPart.rotation[axis] * RAD_TO_DEG)}
                          onChange={(e) => {
                            const num = parseFloat(e.target.value);
                            if (Number.isNaN(num)) return;
                            updatePartTransform(
                              selectedPart.instanceId,
                              {
                                rotation: {
                                  ...selectedPart.rotation,
                                  [axis]: num * DEG_TO_RAD,
                                },
                              },
                              false,
                              false
                            );
                          }}
                          className="cad-input w-full"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                {/* Mirror & Delete Actions */}
                <div className="grid grid-cols-3 gap-1 pt-1">
                  <button
                    onClick={() => mirrorSelectedPart('x')}
                    className="cad-btn !py-1 !px-1.5 text-[10px]"
                    title="Mirror across X centerline"
                  >
                    <FlipHorizontal2 className="w-3 h-3" /> Mir X
                  </button>
                  <button
                    onClick={() => mirrorSelectedPart('z')}
                    className="cad-btn !py-1 !px-1.5 text-[10px]"
                    title="Mirror across Z centerline"
                  >
                    <FlipHorizontal2 className="w-3 h-3 rotate-90" /> Mir Z
                  </button>
                  <button
                    onClick={deleteSelectedPart}
                    className="cad-btn !py-1 !px-1.5 text-[10px] hover:!border-red-500/70 hover:!text-red-400"
                    title="Delete selected part"
                  >
                    <Trash2 className="w-3 h-3" /> Del
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-[11px] text-slate-500 py-2">
                Click any component on the 3D robot to inspect coordinates, snap, mirror, or rotate.
              </div>
            )}
          </section>

          {/* 18" Sizing, CoM & Clash Report */}
          <section className="p-2 rounded bg-[#0d1017] border border-[#222a38] space-y-2">
            <div className="text-[11px] font-mono uppercase text-slate-400 font-semibold">
              Inspection &amp; Mass Properties
            </div>
            <div className="grid grid-cols-3 gap-1 text-center font-mono">
              <div className="p-1.5 rounded bg-[#121620] border border-[#202837]">
                <div className="text-[9px] text-slate-500">WIDTH (X)</div>
                <div className={`text-xs font-bold ${sizing.widthIn > 18 ? 'text-red-400' : 'text-slate-100'}`}>
                  {sizing.widthIn.toFixed(2)}&quot;
                </div>
              </div>
              <div className="p-1.5 rounded bg-[#121620] border border-[#202837]">
                <div className="text-[9px] text-slate-500">LENGTH (Z)</div>
                <div className={`text-xs font-bold ${sizing.depthIn > 18 ? 'text-red-400' : 'text-slate-100'}`}>
                  {sizing.depthIn.toFixed(2)}&quot;
                </div>
              </div>
              <div className="p-1.5 rounded bg-[#121620] border border-[#202837]">
                <div className="text-[9px] text-slate-500">HEIGHT (Y)</div>
                <div className={`text-xs font-bold ${sizing.heightIn > 18 ? 'text-red-400' : 'text-slate-100'}`}>
                  {sizing.heightIn.toFixed(2)}&quot;
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono pt-1">
              <span className="text-slate-400">CoM Height:</span>
              <span className="text-sky-400">{com.positionIn.y.toFixed(2)}&quot;</span>
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono">
              <span className="text-slate-400">Stability Rating:</span>
              <span className={com.stabilityScore >= 70 ? 'text-emerald-400' : 'text-amber-400'}>
                {com.stabilityScore}/100
              </span>
            </div>

            {collisions.length > 0 && (
              <div className="p-1.5 rounded bg-[#231114] border border-red-500/50 text-[10px] font-mono text-red-300 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-red-400" />
                <span>
                  {collisions.length} part interpenetration(s) highlighted in red.
                </span>
              </div>
            )}
          </section>

          {/* Assembly Tree List */}
          <section className="space-y-1">
            <div className="text-[11px] font-mono uppercase text-slate-400 font-semibold">
              Assembly Tree ({parts.length})
            </div>
            <div className="max-h-40 overflow-y-auto space-y-0.5 pr-1">
              {parts.map((p) => {
                const isSel = p.instanceId === selectedPartId;
                return (
                  <button
                    key={p.instanceId}
                    onClick={() => selectPart(p.instanceId)}
                    className={`w-full text-left px-2 py-1 rounded text-[11px] font-mono flex items-center justify-between cursor-pointer ${
                      isSel
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50'
                        : 'text-slate-400 hover:bg-[#171c26] hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    <span className="truncate">{p.name}</span>
                    <span className="text-[9px] text-slate-500 uppercase ml-2">{p.slot}</span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      ) : (
        /* Live Bill of Materials (BOM) */
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="p-2.5 border-b border-[#222a38] bg-[#0d1017] flex items-center justify-between">
            <div className="font-mono">
              <div className="text-[10px] text-slate-500">EST. TOTAL COST / MASS</div>
              <div className="text-xs font-bold text-slate-100">
                ${totalCost.toFixed(2)}{' '}
                <span className="text-amber-400 ml-1">({com.totalMassKg.toFixed(2)} kg)</span>
              </div>
            </div>
            <button onClick={handleDownloadCsv} className="cad-btn !py-1 !px-2 text-[11px]">
              <Download className="w-3.5 h-3.5 text-amber-400" /> CSV
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {bom.map((item) => (
              <div
                key={item.partId + item.name}
                className="p-2 rounded bg-[#0d1017] border border-[#222a38] text-[11px]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-200 truncate">{item.name}</span>
                  <span className="font-mono text-amber-400 font-bold shrink-0">
                    ×{item.quantity}
                  </span>
                </div>
                <div className="flex items-center justify-between mt-0.5 text-[10px] font-mono text-slate-500">
                  <span>
                    {item.vendor} · {item.sku}
                  </span>
                  <span>
                    {item.totalMassKg.toFixed(2)}kg · ${item.totalPriceUsd.toFixed(0)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
};
