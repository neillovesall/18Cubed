import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import type {
  BomLineItem,
  CenterOfMassResult,
  CollisionPair,
  CrossoverSuggestion,
  DriveType,
  GridSystemId,
  ImportedMeshData,
  PlacedPart,
  SizingCheckResult,
  SubsystemSlot,
  Vec3,
} from '../types/cad';
import { BASE_FRAME_PRESETS, SUBSYSTEM_LOADOUTS } from '../data/starterLoadouts';
import { PARTS_BY_ID } from '../data/partsCatalog';
import {
  computeBom,
  computeCenterOfMass,
  computeCollisions,
  computeSizingCheck,
  mirrorPartAcrossAxis,
} from '../core/cad/geometryMath';
import {
  computeMagneticSnap,
  scanAssemblyCrossovers,
} from '../core/cad/snapping';

let nextUid = 1;
function uid(prefix = 'p'): string {
  return `${prefix}_${nextUid++}`;
}

function buildInitialAssembly(): {
  baseFrameId: string;
  driveType: DriveType;
  activeGrid: GridSystemId;
  activeLoadouts: Record<string, string>;
  parts: PlacedPart[];
} {
  const base = BASE_FRAME_PRESETS[0]; // goBILDA Strafer Mecanum
  const defaultLoadouts: Record<string, string> = {
    intake: 'intake_gb_wide',
    indexer: 'indexer_4ball_chute',
    turret: 'turret_gb_120t',
    shooter: 'shooter_gb_dual',
    slides: 'slides_gb_viper',
    vision: 'vision_ll3a_pinpoint',
  };

  const parts: PlacedPart[] = base.parts.map((p) => ({
    ...p,
    instanceId: uid('base'),
    position: { ...p.position },
    rotation: { ...p.rotation },
    scale: { ...p.scale },
  }));

  for (const optionId of Object.values(defaultLoadouts)) {
    const opt = SUBSYSTEM_LOADOUTS.find((o) => o.id === optionId);
    if (!opt) continue;
    for (const p of opt.parts) {
      parts.push({
        ...p,
        instanceId: uid(opt.slot),
        position: { ...p.position },
        rotation: { ...p.rotation },
        scale: { ...p.scale },
      });
    }
  }

  return {
    baseFrameId: base.id,
    driveType: base.driveType,
    activeGrid: base.gridSystem,
    activeLoadouts: defaultLoadouts,
    parts,
  };
}

function recomputeMetrics(parts: PlacedPart[]) {
  return {
    sizing: computeSizingCheck(parts),
    collisions: computeCollisions(parts),
    com: computeCenterOfMass(parts),
    bom: computeBom(parts),
    crossovers: scanAssemblyCrossovers(parts),
  };
}

const initData = buildInitialAssembly();
const initMetrics = recomputeMetrics(initData.parts);

export interface CadState {
  baseFrameId: string;
  driveType: DriveType;
  activeLoadouts: Record<string, string>;
  parts: PlacedPart[];
  selectedPartId: string | null;
  gizmoMode: 'translate' | 'rotate';
  activeGrid: GridSystemId;
  magneticSnapEnabled: boolean;
  showSizingCube: boolean;
  showCoM: boolean;
  showMates: boolean;
  units: 'in' | 'mm';
  lastSnapNote: string | null;
  activeCrossoverAlert: CrossoverSuggestion | null;

  // Derived CAD analytics
  sizing: SizingCheckResult;
  collisions: CollisionPair[];
  com: CenterOfMassResult;
  bom: BomLineItem[];
  crossovers: CrossoverSuggestion[];

  // Undo / Redo snapshots
  past: PlacedPart[][];
  future: PlacedPart[][];

  // Actions
  selectBaseFrame: (frameId: string) => void;
  equipSubsystemLoadout: (slot: Exclude<SubsystemSlot, 'chassis' | 'electronics' | 'custom'>, optionId: string) => void;
  addCatalogPart: (partId: string, initialPos?: Vec3) => void;
  addImportedPart: (mesh: ImportedMeshData) => void;
  selectPart: (instanceId: string | null) => void;
  setGizmoMode: (mode: 'translate' | 'rotate') => void;
  setActiveGrid: (grid: GridSystemId) => void;
  setMagneticSnap: (enabled: boolean) => void;
  toggleSizingCube: () => void;
  toggleCoM: () => void;
  toggleMates: () => void;
  setUnits: (units: 'in' | 'mm') => void;
  updatePartTransform: (
    instanceId: string,
    patch: { position?: Vec3; rotation?: Vec3; scale?: Vec3 },
    applySnap?: boolean,
    recordHistory?: boolean
  ) => void;
  deleteSelectedPart: () => void;
  mirrorSelectedPart: (axis: 'x' | 'z') => void;
  insertAdapterBracket: (suggestion: CrossoverSuggestion) => void;
  undo: () => void;
  redo: () => void;
}

function cloneParts(parts: PlacedPart[]): PlacedPart[] {
  return parts.map((p) => ({
    ...p,
    position: { ...p.position },
    rotation: { ...p.rotation },
    scale: { ...p.scale },
    customDimensionsM: p.customDimensionsM ? { ...p.customDimensionsM } : undefined,
  }));
}

export const useCadStore = create<CadState>()(
  immer((set) => ({
    baseFrameId: initData.baseFrameId,
    driveType: initData.driveType,
    activeLoadouts: initData.activeLoadouts,
    parts: initData.parts,
    selectedPartId: null,
    gizmoMode: 'translate',
    activeGrid: initData.activeGrid,
    magneticSnapEnabled: true,
    showSizingCube: true,
    showCoM: true,
    showMates: false,
    units: 'in',
    lastSnapNote: null,
    activeCrossoverAlert: null,

    ...initMetrics,
    past: [],
    future: [],

    selectBaseFrame: (frameId) =>
      set((state) => {
        const preset = BASE_FRAME_PRESETS.find((b) => b.id === frameId);
        if (!preset) return;
        state.past.push(cloneParts(state.parts));
        if (state.past.length > 50) state.past.shift();
        state.future = [];

        // Preserve non-chassis/non-electronics subsystems when swapping base frame!
        const preserved = state.parts.filter(
          (p) => p.slot !== 'chassis' && p.slot !== 'electronics'
        );
        const newBaseParts: PlacedPart[] = preset.parts.map((p) => ({
          ...p,
          instanceId: uid('base'),
          position: { ...p.position },
          rotation: { ...p.rotation },
          scale: { ...p.scale },
        }));

        state.baseFrameId = preset.id;
        state.driveType = preset.driveType;
        state.activeGrid = preset.gridSystem;
        state.parts = [...newBaseParts, ...preserved];
        state.selectedPartId = null;
        state.lastSnapNote = `Swapped base frame to ${preset.name} (${preset.gridSystem})`;

        const m = recomputeMetrics(state.parts);
        state.sizing = m.sizing;
        state.collisions = m.collisions;
        state.com = m.com;
        state.bom = m.bom;
        state.crossovers = m.crossovers;
      }),

    equipSubsystemLoadout: (slot, optionId) =>
      set((state) => {
        const opt = SUBSYSTEM_LOADOUTS.find((o) => o.id === optionId && o.slot === slot);
        if (!opt) return;
        state.past.push(cloneParts(state.parts));
        if (state.past.length > 50) state.past.shift();
        state.future = [];

        // Remove existing parts in that subsystem slot and snap new loadout in place
        const remaining = state.parts.filter((p) => p.slot !== slot);
        const added: PlacedPart[] = opt.parts.map((p) => ({
          ...p,
          instanceId: uid(slot),
          position: { ...p.position },
          rotation: { ...p.rotation },
          scale: { ...p.scale },
        }));

        state.activeLoadouts[slot] = optionId;
        state.parts = [...remaining, ...added];
        state.selectedPartId = added[0]?.instanceId ?? null;
        state.lastSnapNote = `Equipped ${opt.name} on ${slot} slot`;

        const m = recomputeMetrics(state.parts);
        state.sizing = m.sizing;
        state.collisions = m.collisions;
        state.com = m.com;
        state.bom = m.bom;
        state.crossovers = m.crossovers;
      }),

    addCatalogPart: (partId, initialPos) =>
      set((state) => {
        const manifest = PARTS_BY_ID[partId];
        if (!manifest) return;
        state.past.push(cloneParts(state.parts));
        if (state.past.length > 50) state.past.shift();
        state.future = [];

        const rawPos = initialPos ?? {
          x: 0,
          y: Math.max(0.14, manifest.dimensionsM.y / 2 + 0.08),
          z: 0,
        };
        const newPart: PlacedPart = {
          instanceId: uid('cots'),
          partId: manifest.id,
          name: manifest.name,
          slot: manifest.slot,
          position: rawPos,
          rotation: { x: 0, y: 0, z: 0 },
          scale: { x: 1, y: 1, z: 1 },
        };

        if (state.magneticSnapEnabled) {
          const snap = computeMagneticSnap(newPart, rawPos, state.parts, state.activeGrid);
          newPart.position = snap.position;
          state.activeCrossoverAlert = snap.crossoverSuggestion;
          state.lastSnapNote = snap.snappedMateLabel
            ? `Snapped to ${snap.snappedMateLabel}`
            : `Placed on ${state.activeGrid} grid`;
        }

        state.parts.push(newPart);
        state.selectedPartId = newPart.instanceId;

        const m = recomputeMetrics(state.parts);
        state.sizing = m.sizing;
        state.collisions = m.collisions;
        state.com = m.com;
        state.bom = m.bom;
        state.crossovers = m.crossovers;
      }),

    addImportedPart: (mesh) =>
      set((state) => {
        state.past.push(cloneParts(state.parts));
        if (state.past.length > 50) state.past.shift();
        state.future = [];

        const newPart: PlacedPart = {
          instanceId: uid('imp'),
          partId: 'custom_imported',
          name: mesh.fileName.replace(/\.(step|stp|stl|3mf)$/i, ''),
          slot: 'custom',
          position: { x: 0, y: mesh.dimensionsM.y / 2 + 0.14, z: 0 },
          rotation: { x: 0, y: 0, z: 0 },
          scale: { x: 1, y: 1, z: 1 },
          customMeshId: mesh.id,
          customDimensionsM: { ...mesh.dimensionsM },
          customMassKg: mesh.estimatedMassKg,
          detectedHoles: mesh.detectedHoles,
        };

        state.parts.push(newPart);
        state.selectedPartId = newPart.instanceId;
        const boreCount = mesh.detectedHoles.filter((h) => h.boreDiameterMm !== undefined).length;
        state.lastSnapNote = `Imported ${mesh.fileName} (${boreCount} mounting holes auto-detected & cached)`;

        const m = recomputeMetrics(state.parts);
        state.sizing = m.sizing;
        state.collisions = m.collisions;
        state.com = m.com;
        state.bom = m.bom;
        state.crossovers = m.crossovers;
      }),

    selectPart: (instanceId) =>
      set((state) => {
        state.selectedPartId = instanceId;
      }),

    setGizmoMode: (mode) =>
      set((state) => {
        state.gizmoMode = mode;
      }),

    setActiveGrid: (grid) =>
      set((state) => {
        state.activeGrid = grid;
      }),

    setMagneticSnap: (enabled) =>
      set((state) => {
        state.magneticSnapEnabled = enabled;
      }),

    toggleSizingCube: () =>
      set((state) => {
        state.showSizingCube = !state.showSizingCube;
      }),

    toggleCoM: () =>
      set((state) => {
        state.showCoM = !state.showCoM;
      }),

    toggleMates: () =>
      set((state) => {
        state.showMates = !state.showMates;
      }),

    setUnits: (units) =>
      set((state) => {
        state.units = units;
      }),

    updatePartTransform: (instanceId, patch, applySnap = false, recordHistory = true) =>
      set((state) => {
        const target = state.parts.find((p) => p.instanceId === instanceId);
        if (!target) return;

        if (recordHistory) {
          state.past.push(cloneParts(state.parts));
          if (state.past.length > 50) state.past.shift();
          state.future = [];
        }

        if (patch.position) {
          if (applySnap && state.magneticSnapEnabled) {
            const snap = computeMagneticSnap(target, patch.position, state.parts, state.activeGrid);
            target.position = snap.position;
            state.activeCrossoverAlert = snap.crossoverSuggestion;
            if (snap.snappedMateLabel) {
              state.lastSnapNote = `Mated flush to ${snap.snappedMateLabel}`;
            }
          } else {
            target.position = { ...patch.position };
          }
        }
        if (patch.rotation) {
          target.rotation = { ...patch.rotation };
        }
        if (patch.scale) {
          target.scale = { ...patch.scale };
        }

        const m = recomputeMetrics(state.parts);
        state.sizing = m.sizing;
        state.collisions = m.collisions;
        state.com = m.com;
        state.bom = m.bom;
        state.crossovers = m.crossovers;
      }),

    deleteSelectedPart: () =>
      set((state) => {
        if (!state.selectedPartId) return;
        state.past.push(cloneParts(state.parts));
        if (state.past.length > 50) state.past.shift();
        state.future = [];

        state.parts = state.parts.filter((p) => p.instanceId !== state.selectedPartId);
        state.selectedPartId = null;

        const m = recomputeMetrics(state.parts);
        state.sizing = m.sizing;
        state.collisions = m.collisions;
        state.com = m.com;
        state.bom = m.bom;
        state.crossovers = m.crossovers;
      }),

    mirrorSelectedPart: (axis) =>
      set((state) => {
        const src = state.parts.find((p) => p.instanceId === state.selectedPartId);
        if (!src) return;
        state.past.push(cloneParts(state.parts));
        if (state.past.length > 50) state.past.shift();
        state.future = [];

        const mirrored = mirrorPartAcrossAxis(src, axis);
        const created: PlacedPart = {
          ...mirrored,
          instanceId: uid('mir'),
        };
        state.parts.push(created);
        state.selectedPartId = created.instanceId;
        state.lastSnapNote = `Mirrored ${src.name} across ${axis.toUpperCase()} plane`;

        const m = recomputeMetrics(state.parts);
        state.sizing = m.sizing;
        state.collisions = m.collisions;
        state.com = m.com;
        state.bom = m.bom;
        state.crossovers = m.crossovers;
      }),

    insertAdapterBracket: (suggestion) =>
      set((state) => {
        const manifest = PARTS_BY_ID[suggestion.adapterPartId];
        if (!manifest) return;
        state.past.push(cloneParts(state.parts));
        if (state.past.length > 50) state.past.shift();
        state.future = [];

        const anchor = state.parts.find((p) => p.instanceId === state.selectedPartId);
        const pos = anchor
          ? { x: anchor.position.x, y: anchor.position.y - 0.025, z: anchor.position.z }
          : { x: 0, y: 0.088, z: 0 };

        const adapter: PlacedPart = {
          instanceId: uid('adp'),
          partId: manifest.id,
          name: manifest.name,
          slot: 'custom',
          position: pos,
          rotation: { x: 0, y: 0, z: 0 },
          scale: { x: 1, y: 1, z: 1 },
        };
        state.parts.push(adapter);
        state.selectedPartId = adapter.instanceId;
        state.activeCrossoverAlert = null;
        state.lastSnapNote = `Inserted ${manifest.name}`;

        const m = recomputeMetrics(state.parts);
        state.sizing = m.sizing;
        state.collisions = m.collisions;
        state.com = m.com;
        state.bom = m.bom;
        state.crossovers = m.crossovers;
      }),

    undo: () =>
      set((state) => {
        const prev = state.past.pop();
        if (!prev) return;
        state.future.push(cloneParts(state.parts));
        state.parts = prev;
        state.selectedPartId = null;

        const m = recomputeMetrics(state.parts);
        state.sizing = m.sizing;
        state.collisions = m.collisions;
        state.com = m.com;
        state.bom = m.bom;
        state.crossovers = m.crossovers;
      }),

    redo: () =>
      set((state) => {
        const next = state.future.pop();
        if (!next) return;
        state.past.push(cloneParts(state.parts));
        state.parts = next;
        state.selectedPartId = null;

        const m = recomputeMetrics(state.parts);
        state.sizing = m.sizing;
        state.collisions = m.collisions;
        state.com = m.com;
        state.bom = m.bom;
        state.crossovers = m.crossovers;
      }),
  }))
);
