import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { Grid, OrbitControls } from '@react-three/drei';
import {
  Cube,
  Plus,
  Trash,
  Copy,
  Eye,
  EyeSlash,
  DownloadSimple,
  ArrowRight,
  CirclesFour,
  Scissors,
  Warning,
  CheckCircle,
  Printer,
  ArrowUUpLeft,
  ArrowUUpRight,
} from '@phosphor-icons/react';
import { toast } from 'sonner';
import { StudioEnvironment } from '../viewport/StudioEnvironment';
import {
  BORE_PRESET_DIAMETER_MM,
  buildParametricPart,
  exportPartToBinaryStl,
  exportPartToGlb,
  FILAMENT_MATERIALS,
  PART_STUDIO_TEMPLATES,
  partStudioToImportedMesh,
  type BaseSketchKind,
  type FastenerBorePreset,
  type FilamentMaterialId,
  type FtcHolePatternKind,
  type PartFeatureOp,
  type PartStudioDesign,
} from '../../core/cad/customCadKernel';
import { saveMeshToCache } from '../../core/cad/meshCache';
import { useCadStore } from '../../store/useCadStore';
import { useSimStore } from '../../store/useSimStore';
import { useUiStore } from '../../store/useUiStore';
import { FloatingSidebar, StudioTooltip } from '../ui/UiPrimitives';

function cloneDesign(d: PartStudioDesign): PartStudioDesign {
  return {
    ...d,
    base: { ...d.base },
    features: d.features.map((f) => ({ ...f })),
  };
}

/**
 * Onshape-Style Parametric 3D-Printed Part Studio powered by `three-bvh-csg`.
 * Lets FTC students sketch base solids, punch exact goBILDA/REV/Studica mounting
 * hole patterns & heat-set inserts, add boolean pockets/bosses, compute true mesh-volume
 * filament mass, export binary .STL / .GLB, and insert directly onto their robot!
 */
export const PartStudioWorkspace: React.FC = () => {
  const [studioState, setStudioState] = useState<{
    design: PartStudioDesign;
    history: PartStudioDesign[];
    future: PartStudioDesign[];
  }>(() => ({
    design: cloneDesign(PART_STUDIO_TEMPLATES[0]),
    history: [],
    future: [],
  }));
  const { design, history, future } = studioState;
  const [selectedFeatId, setSelectedFeatId] = useState<string | null>(
    PART_STUDIO_TEMPLATES[0].features[0]?.id ?? null
  );
  const [wireframe, setWireframe] = useState(false);
  const [showBed, setShowBed] = useState(true);

  // Pure atomic state+history update (React 19 StrictMode safe, full Undo & Redo)
  const commitDesign = (updater: (prev: PartStudioDesign) => PartStudioDesign) => {
    setStudioState((prev) => ({
      design: updater(prev.design),
      history: [...prev.history.slice(-24), cloneDesign(prev.design)],
      future: [],
    }));
  };

  const setDesignDirect = (updater: (prev: PartStudioDesign) => PartStudioDesign) => {
    setStudioState((prev) => ({
      ...prev,
      design: updater(prev.design),
    }));
  };

  const undoDesign = () => {
    setStudioState((prev) => {
      if (prev.history.length === 0) return prev;
      return {
        design: prev.history[prev.history.length - 1],
        history: prev.history.slice(0, -1),
        future: [cloneDesign(prev.design), ...prev.future.slice(0, 24)],
      };
    });
  };

  const redoDesign = () => {
    setStudioState((prev) => {
      if (prev.future.length === 0) return prev;
      return {
        design: prev.future[0],
        history: [...prev.history.slice(-24), cloneDesign(prev.design)],
        future: prev.future.slice(1),
      };
    });
  };

  // Support Ctrl+Z undo & Ctrl+Y / Ctrl+Shift+Z redo inside Part Studio
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target instanceof Element ? e.target : null;
      if (
        el &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          el.tagName === 'SELECT' ||
          (el as HTMLElement).isContentEditable)
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redoDesign();
        else undoDesign();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redoDesign();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const theme = useUiStore((s) => s.theme);
  const graphicsQuality = useUiStore((s) => s.graphicsQuality);
  const leftOpen = useUiStore((s) => s.leftSidebarOpen);
  const toggleLeft = useUiStore((s) => s.toggleLeftSidebar);
  const rightOpen = useUiStore((s) => s.rightSidebarOpen);
  const toggleRight = useUiStore((s) => s.toggleRightSidebar);

  const addImportedPart = useCadStore((s) => s.addImportedPart);
  const setWorkspaceMode = useSimStore((s) => s.setWorkspaceMode);

  // Defer CSG rebuild slightly so typing/dragging parameters keeps UI responsive
  const deferredDesign = useDeferredValue(design);
  const built = useMemo(() => buildParametricPart(deferredDesign), [deferredDesign]);

  // Dispose old GPU BufferGeometry cleanly on rebuild
  useEffect(() => {
    const geom = built.geometry;
    return () => {
      geom.dispose();
    };
  }, [built.geometry]);

  const selectedFeat = design.features.find((f) => f.id === selectedFeatId) ?? null;
  const isLight = theme === 'light';
  const bgHex = isLight ? '#eef1f6' : '#0e1015';

  const updateBase = (patch: Partial<PartStudioDesign['base']>) => {
    commitDesign((d) => ({ ...d, base: { ...d.base, ...patch } }));
  };

  const updateFeature = (id: string, patch: Partial<PartFeatureOp>) => {
    commitDesign((d) => ({
      ...d,
      features: d.features.map((f) => (f.id === id ? ({ ...f, ...patch } as PartFeatureOp) : f)),
    }));
  };

  const duplicateFeature = (id: string) => {
    const src = design.features.find((f) => f.id === id);
    if (!src) return;
    const copyId = `feat_${Date.now()}`;
    const copy: PartFeatureOp = {
      ...src,
      id: copyId,
      name: `${src.name} Copy`,
      offsetXMm: src.offsetXMm + 8,
    };
    commitDesign((d) => ({ ...d, features: [...d.features, copy] }));
    setSelectedFeatId(copyId);
  };

  const addHoleFeature = () => {
    const id = `feat_${Date.now()}`;
    const feat: PartFeatureOp = {
      id,
      name: 'goBILDA 16mm M4 Pattern',
      enabled: true,
      type: 'hole_pattern',
      pattern: 'gobilda_16mm',
      borePreset: 'm4_clear_4.4',
      diameterMm: 4.4,
      axis: 'y',
      offsetXMm: 0,
      offsetYMm: 0,
      offsetZMm: 0,
    };
    commitDesign((d) => ({ ...d, features: [...d.features, feat] }));
    setSelectedFeatId(id);
  };

  const addPocketFeature = () => {
    const id = `feat_${Date.now()}`;
    const feat: PartFeatureOp = {
      id,
      name: 'Weight-Relief Pocket',
      enabled: true,
      type: 'pocket_cut',
      shape: 'box',
      widthMm: 16,
      heightMm: 20,
      depthMm: 16,
      offsetXMm: 0,
      offsetYMm: 0,
      offsetZMm: 0,
    };
    commitDesign((d) => ({ ...d, features: [...d.features, feat] }));
    setSelectedFeatId(id);
  };

  const addBossFeature = () => {
    const id = `feat_${Date.now()}`;
    const feat: PartFeatureOp = {
      id,
      name: 'Extrude Boss / Flange',
      enabled: true,
      type: 'boss_extrude',
      booleanOp: 'add',
      shape: 'cylinder',
      widthMm: 18,
      heightMm: 14,
      depthMm: 18,
      offsetXMm: 0,
      offsetYMm: 8,
      offsetZMm: 0,
      rotXDeg: 0,
      rotYDeg: 0,
      rotZDeg: 0,
    };
    commitDesign((d) => ({ ...d, features: [...d.features, feat] }));
    setSelectedFeatId(id);
  };

  const deleteFeature = (id: string) => {
    commitDesign((d) => ({ ...d, features: d.features.filter((f) => f.id !== id) }));
    if (selectedFeatId === id) setSelectedFeatId(null);
  };

  const handleExportStl = () => {
    const buf = exportPartToBinaryStl(built.geometry);
    const blob = new Blob([buf], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${design.name.replace(/\s+/g, '_')}.stl`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success(`Exported ${design.name}.stl (${built.massGrams}g ${design.material.toUpperCase()})`);
  };

  const handleExportGlb = async () => {
    const buf = await exportPartToGlb(built.geometry, design.colorHex);
    const blob = new Blob([buf], { type: 'model/gltf-binary' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${design.name.replace(/\s+/g, '_')}.glb`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success(`Exported ${design.name}.glb`);
  };

  const handleAddToRobot = async () => {
    const meshData = partStudioToImportedMesh(design, built);
    await saveMeshToCache(meshData);
    addImportedPart(meshData, {
      colorHex: design.colorHex,
      priceUsd: built.filamentCostUsd,
      printMaterial: FILAMENT_MATERIALS[design.material].name,
    });
    toast.success(`Inserted "${design.name}" onto robot (${built.massGrams}g)`);
    setWorkspaceMode('cad');
  };

  return (
    <div className="relative w-full h-full overflow-hidden" style={{ backgroundColor: bgHex }}>
      {/* Live Full-Bleed 3D CSG Preview Viewport */}
      <Canvas
        shadows={graphicsQuality === 'high' ? 'percentage' : false}
        dpr={graphicsQuality === 'high' ? [1, 1.75] : graphicsQuality === 'balanced' ? [1, 1.25] : 1}
        camera={{ fov: 40, near: 0.005, far: 10, position: [0.11, 0.09, 0.12] }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
      >
        <color attach="background" args={[bgHex]} />
        <StudioEnvironment intensity={isLight ? 0.85 : 0.72} />
        <ambientLight intensity={isLight ? 0.56 : 0.42} />
        <hemisphereLight args={['#ffffff', isLight ? '#cbd5e1' : '#1e293b', 0.55]} />
        <directionalLight position={[0.4, 0.7, 0.5]} intensity={1.45} castShadow={graphicsQuality === 'high'} />
        <directionalLight position={[-0.4, 0.3, -0.4]} intensity={0.48} color="#93c5fd" />

        {/* Standard 220x220mm FDM Print Bed Grid */}
        {showBed && (
          <Grid
            args={[0.22, 0.22]}
            cellSize={0.01}
            cellThickness={0.5}
            cellColor={isLight ? '#cbd5e1' : '#1f2937'}
            sectionSize={0.05}
            sectionThickness={1.0}
            sectionColor={isLight ? '#94a3b8' : '#334155'}
            position={[0, -(built.dimensionsMm.y * 0.0005) - 0.0005, 0]}
          />
        )}

        <mesh geometry={built.geometry} castShadow receiveShadow>
          <meshStandardMaterial
            color={design.colorHex}
            roughness={design.material === 'pa12cf' ? 0.55 : 0.36}
            metalness={design.material === 'pa12cf' ? 0.22 : 0.08}
            wireframe={wireframe}
          />
        </mesh>

        <OrbitControls makeDefault enableDamping dampingFactor={0.08} minDistance={0.04} maxDistance={0.8} />
      </Canvas>

      {/* Left Floating Feature Tree Sidebar */}
      <FloatingSidebar side="left" open={leftOpen} onToggle={toggleLeft} width={320} title="Feature Tree">
        <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Printer size={16} weight="duotone" className="text-[var(--accent)]" />
            <span className="text-xs font-bold text-[var(--text-primary)]">3D Print Part Studio</span>
          </div>
          <div className="flex items-center gap-1">
            <StudioTooltip content="Undo last Part Studio edit" shortcut="Ctrl+Z">
              <button
                onClick={undoDesign}
                disabled={history.length === 0}
                className="studio-btn !py-0.5 !px-1.5 text-[10px]"
              >
                <ArrowUUpLeft size={12} /> Undo
              </button>
            </StudioTooltip>
            <StudioTooltip content="Redo Part Studio edit" shortcut="Ctrl+Y">
              <button
                onClick={redoDesign}
                disabled={future.length === 0}
                className="studio-btn !py-0.5 !px-1.5 text-[10px]"
              >
                <ArrowUUpRight size={12} />
              </button>
            </StudioTooltip>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          {/* Starter Templates */}
          <section className="space-y-1.5">
            <label className="text-[11px] font-semibold text-[var(--text-secondary)] block">
              FTC Starter Template
            </label>
            <select
              value={design.id}
              onChange={(e) => {
                const tpl = PART_STUDIO_TEMPLATES.find((t) => t.id === e.target.value);
                if (tpl) {
                  const next = cloneDesign(tpl);
                  commitDesign(() => next);
                  setSelectedFeatId(next.features[0]?.id ?? null);
                }
              }}
              className="studio-input w-full pr-7 truncate"
            >
              {PART_STUDIO_TEMPLATES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={design.name}
              onChange={(e) => setDesignDirect((d) => ({ ...d, name: e.target.value }))}
              placeholder="Part Name"
              className="studio-input w-full font-medium"
            />
          </section>

          {/* Base Sketch Solid */}
          <section className="studio-card p-3 space-y-2.5">
            <div className="text-[11px] font-semibold text-[var(--text-primary)] flex items-center justify-between">
              <span>1. Base Extrude Profile</span>
              <span className="text-[10px] font-mono text-[var(--text-muted)]">mm</span>
            </div>
            <select
              value={design.base.kind}
              onChange={(e) => updateBase({ kind: e.target.value as BaseSketchKind })}
              className="studio-input w-full"
            >
              <option value="rounded_plate">Rounded Plate</option>
              <option value="l_bracket">L-Bracket (90°)</option>
              <option value="u_bracket">U-Channel Bracket</option>
              <option value="gusset_triangle">Triangular Gusset</option>
              <option value="pulley_hub">Cylindrical Pulley / Hub</option>
              <option value="hex_plate">Hexagonal Plate</option>
            </select>

            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['widthMm', 'Width'],
                  ['heightMm', 'Height'],
                  ['depthMm', 'Depth'],
                ] as const
              ).map(([field, label]) => (
                <label key={field} className="space-y-0.5">
                  <span className="text-[10px] text-[var(--text-muted)]">{label}</span>
                  <input
                    type="number"
                    min={2}
                    max={220}
                    value={design.base[field]}
                    onChange={(e) => updateBase({ [field]: Math.max(2, Number(e.target.value) || 10) })}
                    className="studio-input w-full font-mono"
                  />
                </label>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <label className="space-y-0.5">
                <span className="text-[10px] text-[var(--text-muted)]">Wall</span>
                <input
                  type="number"
                  step={0.5}
                  min={1.6}
                  max={20}
                  value={design.base.wallThicknessMm}
                  onChange={(e) => updateBase({ wallThicknessMm: Math.max(1.6, Number(e.target.value) || 4) })}
                  className="studio-input w-full font-mono"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[10px] text-[var(--text-muted)]">Fillet R</span>
                <input
                  type="number"
                  step={0.5}
                  min={0}
                  max={30}
                  value={design.base.cornerRadiusMm}
                  onChange={(e) => updateBase({ cornerRadiusMm: Math.max(0, Number(e.target.value) || 0) })}
                  className="studio-input w-full font-mono"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[10px] text-[var(--text-muted)]">Bevel</span>
                <input
                  type="number"
                  step={0.2}
                  min={0}
                  max={4}
                  value={design.base.bevelMm}
                  onChange={(e) => updateBase({ bevelMm: Math.max(0, Number(e.target.value) || 0) })}
                  className="studio-input w-full font-mono"
                />
              </label>
            </div>
          </section>

          {/* Feature Tree Operations */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                2. Feature Tree ({design.features.length})
              </span>
              <div className="flex items-center gap-1">
                <StudioTooltip content="Add FTC Mounting Hole Pattern">
                  <button onClick={addHoleFeature} className="studio-btn !px-2 !py-1 text-[11px]">
                    <CirclesFour size={13} className="text-[var(--accent)]" /> Holes
                  </button>
                </StudioTooltip>
                <StudioTooltip content="Add Extrude Cut Pocket">
                  <button onClick={addPocketFeature} className="studio-btn !px-2 !py-1 text-[11px]">
                    <Scissors size={13} className="text-amber-500" /> Cut
                  </button>
                </StudioTooltip>
                <StudioTooltip content="Add Boolean Boss / Flange">
                  <button onClick={addBossFeature} className="studio-btn !px-2 !py-1 text-[11px]">
                    <Plus size={13} className="text-emerald-500" /> Boss
                  </button>
                </StudioTooltip>
              </div>
            </div>

            <div className="space-y-1">
              {design.features.map((feat) => {
                const active = feat.id === selectedFeatId;
                return (
                  <div
                    key={feat.id}
                    onClick={() => setSelectedFeatId(feat.id)}
                    className={`px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[var(--accent-soft)] border-[var(--accent)]'
                        : 'bg-[var(--surface-elevated)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {feat.name}
                      </div>
                      <div className="text-[10px] font-mono text-[var(--text-muted)] uppercase">
                        {feat.type === 'hole_pattern'
                          ? `${feat.pattern} · Ø${feat.diameterMm}mm`
                          : feat.type === 'pocket_cut'
                            ? `cut ${feat.shape} ${feat.widthMm}×${feat.depthMm}mm`
                            : `${feat.booleanOp} ${feat.shape}`}
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <StudioTooltip content="Duplicate feature">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            duplicateFeature(feat.id);
                          }}
                          className="p-1 rounded hover:bg-[var(--surface-hover)] text-[var(--text-secondary)] cursor-pointer"
                        >
                          <Copy size={13} />
                        </button>
                      </StudioTooltip>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          updateFeature(feat.id, { enabled: !feat.enabled });
                        }}
                        className="p-1 rounded hover:bg-[var(--surface-hover)] text-[var(--text-secondary)] cursor-pointer"
                      >
                        {feat.enabled ? <Eye size={13} /> : <EyeSlash size={13} />}
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteFeature(feat.id);
                        }}
                        className="p-1 rounded hover:bg-[var(--danger-soft)] text-[var(--text-secondary)] hover:text-red-500 cursor-pointer"
                      >
                        <Trash size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Selected Feature Parameter Editor */}
          {selectedFeat && (
            <section className="studio-card p-3 space-y-2.5">
              <div className="space-y-1">
                <div className="text-[10px] font-semibold uppercase text-[var(--accent)]">
                  Edit Feature
                </div>
                <input
                  type="text"
                  value={selectedFeat.name}
                  onChange={(e) => updateFeature(selectedFeat.id, { name: e.target.value })}
                  className="studio-input w-full text-xs font-medium"
                />
              </div>

              {selectedFeat.type === 'hole_pattern' && (
                <>
                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[var(--text-muted)]">FTC Pattern</span>
                      <select
                        value={selectedFeat.pattern}
                        onChange={(e) =>
                          updateFeature(selectedFeat.id, {
                            pattern: e.target.value as FtcHolePatternKind,
                          })
                        }
                        className="studio-input w-full"
                      >
                        <option value="gobilda_16mm">goBILDA 16mm Grid</option>
                        <option value="gobilda_24mm">goBILDA 24mm Grid</option>
                        <option value="gobilda_32mm">goBILDA 32mm 8-Hole</option>
                        <option value="gobilda_bearing_14mm">goBILDA 14mm Bore + 16mm</option>
                        <option value="rev_8mm">REV 8mm Pattern</option>
                        <option value="studica_48mm">Studica 48mm M3</option>
                        <option value="single_hole">Single Bore / Shaft</option>
                      </select>
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[var(--text-muted)]">Drill Axis</span>
                      <select
                        value={selectedFeat.axis}
                        onChange={(e) =>
                          updateFeature(selectedFeat.id, { axis: e.target.value as 'x' | 'y' | 'z' })
                        }
                        className="studio-input w-full font-mono"
                      >
                        <option value="y">Top/Bottom (Y)</option>
                        <option value="x">Left/Right (X)</option>
                        <option value="z">Front/Back (Z)</option>
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[var(--text-muted)]">Fastener / Shaft</span>
                      <select
                        value={selectedFeat.borePreset}
                        onChange={(e) => {
                          const preset = e.target.value as FastenerBorePreset;
                          const mm =
                            preset !== 'custom'
                              ? BORE_PRESET_DIAMETER_MM[preset].mm
                              : selectedFeat.diameterMm;
                          updateFeature(selectedFeat.id, { borePreset: preset, diameterMm: mm });
                        }}
                        className="studio-input w-full"
                      >
                        {Object.entries(BORE_PRESET_DIAMETER_MM).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v.label}
                          </option>
                        ))}
                        <option value="custom">Custom Ø</option>
                      </select>
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[var(--text-muted)]">Diameter (mm)</span>
                      <input
                        type="number"
                        step={0.1}
                        min={1.5}
                        max={40}
                        value={selectedFeat.diameterMm}
                        onChange={(e) =>
                          updateFeature(selectedFeat.id, {
                            borePreset: 'custom',
                            diameterMm: Math.max(1.5, Number(e.target.value) || 4.4),
                          })
                        }
                        className="studio-input w-full font-mono"
                      />
                    </label>
                  </div>
                </>
              )}

              {(selectedFeat.type === 'pocket_cut' || selectedFeat.type === 'boss_extrude') && (
                <>
                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[var(--text-muted)]">Profile Shape</span>
                      <select
                        value={selectedFeat.shape}
                        onChange={(e) =>
                          updateFeature(selectedFeat.id, {
                            shape: e.target.value as 'box' | 'cylinder',
                          })
                        }
                        className="studio-input w-full"
                      >
                        <option value="box">Rectangular Box</option>
                        <option value="cylinder">Cylinder</option>
                      </select>
                    </label>
                    {selectedFeat.type === 'boss_extrude' && (
                      <label className="space-y-0.5">
                        <span className="text-[10px] text-[var(--text-muted)]">CSG Boolean</span>
                        <select
                          value={selectedFeat.booleanOp}
                          onChange={(e) =>
                            updateFeature(selectedFeat.id, {
                              booleanOp: e.target.value as 'add' | 'subtract' | 'intersect',
                            })
                          }
                          className="studio-input w-full"
                        >
                          <option value="add">Union (Add)</option>
                          <option value="subtract">Cut (Subtract)</option>
                          <option value="intersect">Intersect</option>
                        </select>
                      </label>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['widthMm', 'heightMm', 'depthMm'] as const).map((k) => (
                      <label key={k} className="space-y-0.5">
                        <span className="text-[10px] text-[var(--text-muted)]">
                          {k.replace('Mm', '')}
                        </span>
                        <input
                          type="number"
                          min={2}
                          max={160}
                          value={selectedFeat[k]}
                          onChange={(e) =>
                            updateFeature(selectedFeat.id, {
                              [k]: Math.max(2, Number(e.target.value) || 10),
                            })
                          }
                          className="studio-input w-full font-mono"
                        />
                      </label>
                    ))}
                  </div>
                  {selectedFeat.type === 'boss_extrude' && (
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['rotXDeg', 'rotYDeg', 'rotZDeg'] as const).map((k, idx) => (
                        <label key={k} className="space-y-0.5">
                          <span className="text-[10px] text-[var(--text-muted)]">
                            Rot {['X', 'Y', 'Z'][idx]} (°)
                          </span>
                          <input
                            type="number"
                            step={5}
                            value={selectedFeat[k]}
                            onChange={(e) =>
                              updateFeature(selectedFeat.id, {
                                [k]: Number(e.target.value) || 0,
                              })
                            }
                            className="studio-input w-full font-mono"
                          />
                        </label>
                      ))}
                    </div>
                  )}
                </>
              )}

              {/* XYZ Offset for every feature type */}
              <div className="grid grid-cols-3 gap-1.5">
                {(['offsetXMm', 'offsetYMm', 'offsetZMm'] as const).map((k, idx) => (
                  <label key={k} className="space-y-0.5">
                    <span className="text-[10px] text-[var(--text-muted)]">
                      Pos {['X', 'Y', 'Z'][idx]}
                    </span>
                    <input
                      type="number"
                      step={2}
                      value={selectedFeat[k]}
                      onChange={(e) =>
                        updateFeature(selectedFeat.id, { [k]: Number(e.target.value) || 0 })
                      }
                      className="studio-input w-full font-mono"
                    />
                  </label>
                ))}
              </div>
            </section>
          )}
        </div>
      </FloatingSidebar>

      {/* Right Floating Filament, Mass & Export Sidebar */}
      <FloatingSidebar side="right" open={rightOpen} onToggle={toggleRight} width={296} title="Print & Export">
        <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <span className="text-xs font-bold text-[var(--text-primary)]">3D Print &amp; Export</span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setWireframe((v) => !v)}
              className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                wireframe ? 'bg-[var(--accent)] text-white' : 'bg-[var(--surface-elevated)] text-[var(--text-secondary)]'
              }`}
            >
              Wire
            </button>
            <button
              onClick={() => setShowBed((v) => !v)}
              className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                showBed ? 'bg-[var(--accent)] text-white' : 'bg-[var(--surface-elevated)] text-[var(--text-secondary)]'
              }`}
            >
              Bed
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
          {/* Exact Mesh Volume & Mass Card */}
          <div className="studio-card p-2.5 space-y-1.5">
            <div className="flex items-baseline justify-between">
              <span className="text-[11px] text-[var(--text-secondary)]">Calculated Print Mass</span>
              <span className="text-base font-bold font-mono text-[var(--accent)]">
                {built.massGrams.toFixed(1)} g
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono text-[var(--text-secondary)] pt-1 border-t border-[var(--border-subtle)]">
              <div>Volume: {built.volumeCm3.toFixed(1)} cm³</div>
              <div className="text-right">Cost: ${built.filamentCostUsd.toFixed(2)}</div>
              <div className="col-span-2 text-[10px] text-[var(--text-muted)]">
                Envelope: {built.dimensionsMm.x.toFixed(1)} × {built.dimensionsMm.y.toFixed(1)} ×{' '}
                {built.dimensionsMm.z.toFixed(1)} mm ({built.triangleCount} tris)
              </div>
            </div>
          </div>

          {/* Filament Material & Infill */}
          <div className="studio-card p-2.5 space-y-2 text-xs">
            <label className="space-y-1 block">
              <span className="text-[11px] text-[var(--text-secondary)] block">Filament Material</span>
              <select
                value={design.material}
                onChange={(e) => {
                  const mat = e.target.value as FilamentMaterialId;
                  setDesignDirect((d) => ({
                    ...d,
                    material: mat,
                    colorHex: FILAMENT_MATERIALS[mat].defaultColor,
                  }));
                }}
                className="studio-input w-full pr-7 truncate"
              >
                {Object.values(FILAMENT_MATERIALS).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.densityGPerCm3} g/cm³)
                  </option>
                ))}
              </select>
            </label>
            <p className="text-[11px] text-[var(--text-muted)] leading-snug">
              {FILAMENT_MATERIALS[design.material].notes}
            </p>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-[var(--text-secondary)]">Infill Density</span>
                <span className="font-mono font-semibold text-[var(--text-primary)]">
                  {design.infillPercent}%
                </span>
              </div>
              <input
                type="range"
                min={15}
                max={100}
                step={5}
                value={design.infillPercent}
                onChange={(e) => setDesignDirect((d) => ({ ...d, infillPercent: Number(e.target.value) }))}
                className="w-full"
              />
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[11px] text-[var(--text-secondary)]">Wall Loops</span>
              <div className="flex gap-1">
                {[2, 3, 4, 5, 6].map((n) => (
                  <button
                    key={n}
                    onClick={() => setDesignDirect((d) => ({ ...d, wallLoops: n }))}
                    className={`w-6 h-6 rounded text-[11px] font-mono cursor-pointer ${
                      design.wallLoops === n
                        ? 'bg-[var(--accent)] text-white font-bold'
                        : 'bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-[var(--text-secondary)]">Filament Color</span>
              <input
                type="color"
                value={design.colorHex}
                onChange={(e) => setDesignDirect((d) => ({ ...d, colorHex: e.target.value }))}
                className="w-7 h-6 rounded cursor-pointer border-0 bg-transparent"
              />
            </div>
          </div>

          {/* Printability Diagnostics */}
          <div className="studio-card p-2.5 space-y-1 text-[11px]">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
              {built.warnings.length === 0 ? (
                <>
                  <CheckCircle size={15} weight="fill" className="text-emerald-500" />
                  <span>Ready for FDM Slicing</span>
                </>
              ) : (
                <>
                  <Warning size={15} weight="fill" className="text-amber-500" />
                  <span>Printability Notes</span>
                </>
              )}
            </div>
            {built.warnings.length === 0 ? (
              <p className="text-[var(--text-secondary)]">
                Fits 220×220×250mm print bed with watertight CSG mesh geometry.
              </p>
            ) : (
              built.warnings.map((w, i) => (
                <p key={i} className="text-amber-500 leading-snug">
                  {w}
                </p>
              ))
            )}
          </div>
        </div>

        {/* Bottom Export & Insert Actions */}
        <div className="p-3 border-t border-[var(--border-subtle)] space-y-2">
          <button
            onClick={handleAddToRobot}
            className="studio-btn studio-btn-primary w-full !py-2 text-xs"
          >
            <Cube size={15} weight="bold" />
            <span>Insert onto Robot Assembly</span>
            <ArrowRight size={13} weight="bold" />
          </button>
          <div className="grid grid-cols-2 gap-1.5">
            <button onClick={handleExportStl} className="studio-btn !py-1.5 text-[11px]">
              <DownloadSimple size={14} /> Export .STL
            </button>
            <button onClick={handleExportGlb} className="studio-btn !py-1.5 text-[11px]">
              <DownloadSimple size={14} /> Export .GLB
            </button>
          </div>
        </div>
      </FloatingSidebar>
    </div>
  );
};
