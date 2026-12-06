import * as THREE from 'three';
import { Brush, Evaluator, ADDITION, SUBTRACTION, INTERSECTION } from 'three-bvh-csg';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import type { ImportedMeshData, Vec3 } from '../../types/cad';
import { detectMountingHoles } from './holeDetector';
import { makeRoundedRectShape } from './realPartGeometry';

export type FilamentMaterialId = 'pla' | 'petg' | 'abs' | 'tpu95a' | 'pc' | 'pa12cf';

export interface FilamentSpec {
  id: FilamentMaterialId;
  name: string;
  densityGPerCm3: number;
  costPerKgUsd: number;
  defaultColor: string;
  notes: string;
}

export const FILAMENT_MATERIALS: Record<FilamentMaterialId, FilamentSpec> = {
  pla: {
    id: 'pla',
    name: 'PLA+ (Tough)',
    densityGPerCm3: 1.24,
    costPerKgUsd: 22,
    defaultColor: '#3b82f6',
    notes: 'High stiffness, easy print; avoid hot motors (>55°C).',
  },
  petg: {
    id: 'petg',
    name: 'PETG (FTC Standard)',
    densityGPerCm3: 1.27,
    costPerKgUsd: 24,
    defaultColor: '#f59e0b',
    notes: 'Impact-resistant, heat tolerant to 80°C; ideal for mounts & brackets.',
  },
  abs: {
    id: 'abs',
    name: 'ABS / ASA',
    densityGPerCm3: 1.04,
    costPerKgUsd: 26,
    defaultColor: '#ef4444',
    notes: 'Lightweight and tough up to 100°C; requires enclosed printer.',
  },
  tpu95a: {
    id: 'tpu95a',
    name: 'TPU 95A (Flexible)',
    densityGPerCm3: 1.21,
    costPerKgUsd: 34,
    defaultColor: '#10b981',
    notes: 'Flexible intake fingers, bumper guards, and vibration dampers.',
  },
  pc: {
    id: 'pc',
    name: 'Polycarbonate (PC)',
    densityGPerCm3: 1.20,
    costPerKgUsd: 48,
    defaultColor: '#e2e8f0',
    notes: 'Extreme impact strength for high-load shooter hoods & blocks.',
  },
  pa12cf: {
    id: 'pa12cf',
    name: 'PA12-CF (Carbon Nylon)',
    densityGPerCm3: 1.15,
    costPerKgUsd: 78,
    defaultColor: '#334155',
    notes: 'Competition structural composite: light, rigid, heat resistant.',
  },
};

export type BaseSketchKind =
  | 'rounded_plate'
  | 'l_bracket'
  | 'u_bracket'
  | 'gusset_triangle'
  | 'pulley_hub'
  | 'hex_plate';

export interface BaseSketchSpec {
  kind: BaseSketchKind;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  wallThicknessMm: number;
  cornerRadiusMm: number;
  bevelMm: number;
}

export type FtcHolePatternKind =
  | 'gobilda_16mm'
  | 'gobilda_24mm'
  | 'gobilda_32mm'
  | 'gobilda_bearing_14mm'
  | 'rev_8mm'
  | 'studica_48mm'
  | 'single_hole';

export type FastenerBorePreset =
  | 'm3_clear_3.4'
  | 'm4_clear_4.4'
  | 'm3_insert_4.6'
  | 'm4_insert_5.6'
  | 'hex_5mm'
  | 'rex_8mm'
  | 'bearing_14mm'
  | 'custom';

export const BORE_PRESET_DIAMETER_MM: Record<Exclude<FastenerBorePreset, 'custom'>, { label: string; mm: number }> = {
  'm3_clear_3.4': { label: 'M3 Clearance (3.4mm)', mm: 3.4 },
  'm4_clear_4.4': { label: 'M4 Clearance (4.4mm)', mm: 4.4 },
  'm3_insert_4.6': { label: 'M3 Heat-Set Insert (4.6mm)', mm: 4.6 },
  'm4_insert_5.6': { label: 'M4 Heat-Set Insert (5.6mm)', mm: 5.6 },
  'hex_5mm': { label: 'REV 5mm Hex Shaft (5.2mm)', mm: 5.2 },
  'rex_8mm': { label: 'goBILDA 8mm REX Bore (8.2mm)', mm: 8.2 },
  'bearing_14mm': { label: 'goBILDA 14mm Flanged Bearing', mm: 14.05 },
};

export type PartFeatureOp =
  | {
      id: string;
      name: string;
      enabled: boolean;
      type: 'hole_pattern';
      pattern: FtcHolePatternKind;
      borePreset: FastenerBorePreset;
      diameterMm: number;
      axis: 'y' | 'x' | 'z';
      offsetXMm: number;
      offsetYMm: number;
      offsetZMm: number;
      includeCenterBore?: boolean;
    }
  | {
      id: string;
      name: string;
      enabled: boolean;
      type: 'pocket_cut';
      shape: 'box' | 'cylinder';
      widthMm: number;
      heightMm: number;
      depthMm: number;
      offsetXMm: number;
      offsetYMm: number;
      offsetZMm: number;
    }
  | {
      id: string;
      name: string;
      enabled: boolean;
      type: 'boss_extrude';
      booleanOp: 'add' | 'subtract' | 'intersect';
      shape: 'box' | 'cylinder';
      widthMm: number;
      heightMm: number;
      depthMm: number;
      offsetXMm: number;
      offsetYMm: number;
      offsetZMm: number;
      rotXDeg: number;
      rotYDeg: number;
      rotZDeg: number;
    };

export interface PartStudioDesign {
  id: string;
  name: string;
  material: FilamentMaterialId;
  infillPercent: number; // 15..100
  wallLoops: number;     // 2..6
  colorHex: string;
  base: BaseSketchSpec;
  features: PartFeatureOp[];
}

export interface BuiltPartMetrics {
  geometry: THREE.BufferGeometry;
  dimensionsMm: Vec3;
  volumeCm3: number;
  massGrams: number;
  filamentCostUsd: number;
  triangleCount: number;
  fitsPrintBed: boolean;
  warnings: string[];
}

const MM_TO_M = 0.001;
const csgEvaluator = new Evaluator();
csgEvaluator.useGroups = false;

function buildBaseGeometry(base: BaseSketchSpec): THREE.BufferGeometry {
  const w = Math.max(4, base.widthMm) * MM_TO_M;
  const h = Math.max(2, base.heightMm) * MM_TO_M;
  const d = Math.max(4, base.depthMm) * MM_TO_M;
  const wall = Math.max(1.6, Math.min(base.wallThicknessMm, Math.min(base.widthMm, base.heightMm) * 0.45)) * MM_TO_M;
  const bevel = Math.min(base.bevelMm * MM_TO_M, wall * 0.25, h * 0.25);
  const cr = Math.min(base.cornerRadiusMm * MM_TO_M, w * 0.42, d * 0.42);

  if (base.kind === 'pulley_hub') {
    const g = new THREE.CylinderGeometry(w / 2, w / 2, h, 36);
    return g;
  }

  if (base.kind === 'hex_plate') {
    const shape = new THREE.Shape();
    const r = Math.min(w, d) / 2;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.001, h - bevel * 2),
      bevelEnabled: bevel > 0.0001,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
    });
    g.rotateX(-Math.PI / 2);
    g.center();
    return g;
  }

  if (base.kind === 'gusset_triangle') {
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, -d / 2);
    shape.lineTo(w / 2, -d / 2);
    shape.lineTo(-w / 2, d / 2);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.001, h - bevel * 2),
      bevelEnabled: bevel > 0.0001,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 1,
    });
    g.rotateX(-Math.PI / 2);
    g.center();
    return g;
  }

  if (base.kind === 'l_bracket') {
    // 2D L-section in XY extruded along Z (depth)
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, -h / 2);
    shape.lineTo(w / 2, -h / 2);
    shape.lineTo(w / 2, -h / 2 + wall);
    shape.lineTo(-w / 2 + wall, -h / 2 + wall);
    shape.lineTo(-w / 2 + wall, h / 2);
    shape.lineTo(-w / 2, h / 2);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.002, d - bevel * 2),
      bevelEnabled: bevel > 0.0001,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 1,
    });
    g.center();
    return g;
  }

  if (base.kind === 'u_bracket') {
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, -h / 2);
    shape.lineTo(w / 2, -h / 2);
    shape.lineTo(w / 2, h / 2);
    shape.lineTo(w / 2 - wall, h / 2);
    shape.lineTo(w / 2 - wall, -h / 2 + wall);
    shape.lineTo(-w / 2 + wall, -h / 2 + wall);
    shape.lineTo(-w / 2 + wall, h / 2);
    shape.lineTo(-w / 2, h / 2);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.002, d - bevel * 2),
      bevelEnabled: bevel > 0.0001,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 1,
    });
    g.center();
    return g;
  }

  // Default: rounded_plate extruded along Y
  const shape = makeRoundedRectShape(w, d, cr);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, h - bevel * 2),
    bevelEnabled: bevel > 0.0001,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 12,
  });
  g.rotateX(-Math.PI / 2);
  g.center();
  return g;
}

function ensureCsgCompatibleGeometry(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  // Ensure uv exists (three-bvh-csg requires matching attributes across operands)
  if (!g.attributes.uv) {
    const count = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  return g;
}

function makeHoleOffsetsMm(pattern: FtcHolePatternKind): { dx: number; dz: number; overrideDiaMm?: number }[] {
  switch (pattern) {
    case 'gobilda_16mm':
      return [
        { dx: -8, dz: -8 },
        { dx: 8, dz: -8 },
        { dx: -8, dz: 8 },
        { dx: 8, dz: 8 },
      ];
    case 'gobilda_24mm':
      return [
        { dx: -12, dz: -12 },
        { dx: 12, dz: -12 },
        { dx: -12, dz: 12 },
        { dx: 12, dz: 12 },
      ];
    case 'gobilda_32mm':
      return [
        { dx: -16, dz: 0 },
        { dx: 16, dz: 0 },
        { dx: 0, dz: -16 },
        { dx: 0, dz: 16 },
        { dx: -11.314, dz: -11.314 },
        { dx: 11.314, dz: -11.314 },
        { dx: -11.314, dz: 11.314 },
        { dx: 11.314, dz: 11.314 },
      ];
    case 'gobilda_bearing_14mm':
      return [
        { dx: 0, dz: 0, overrideDiaMm: 14.05 },
        { dx: -11.314, dz: -11.314 },
        { dx: 11.314, dz: -11.314 },
        { dx: -11.314, dz: 11.314 },
        { dx: 11.314, dz: 11.314 },
      ];
    case 'rev_8mm':
      return [
        { dx: -8, dz: 0 },
        { dx: 0, dz: 0 },
        { dx: 8, dz: 0 },
        { dx: 0, dz: -8 },
        { dx: 0, dz: 8 },
      ];
    case 'studica_48mm':
      return [
        { dx: -12, dz: -12 },
        { dx: 12, dz: -12 },
        { dx: -12, dz: 12 },
        { dx: 12, dz: 12 },
        { dx: 0, dz: 0, overrideDiaMm: 12.1 },
      ];
    case 'single_hole':
    default:
      return [{ dx: 0, dz: 0 }];
  }
}

/**
 * Exact signed triangle mesh volume (m^3) via the Divergence Theorem:
 *   V = (1/6) * sum( v0 . (v1 x v2) )
 * Accurate to <1% on watertight CSG solids — ZERO bounding-box mass guessing!
 */
export function computeExactMeshVolumeCm3(geometry: THREE.BufferGeometry): number {
  const pos = geometry.attributes.position;
  if (!pos || pos.count < 3) return 0;
  const idx = geometry.index;
  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const cross = new THREE.Vector3();

  let volM3 = 0;
  const triCount = idx ? idx.count / 3 : pos.count / 3;
  for (let i = 0; i < triCount; i++) {
    const i0 = idx ? idx.getX(i * 3) : i * 3;
    const i1 = idx ? idx.getX(i * 3 + 1) : i * 3 + 1;
    const i2 = idx ? idx.getX(i * 3 + 2) : i * 3 + 2;
    v0.fromBufferAttribute(pos, i0);
    v1.fromBufferAttribute(pos, i1);
    v2.fromBufferAttribute(pos, i2);
    cross.crossVectors(v1, v2);
    volM3 += v0.dot(cross) / 6;
  }
  return Math.abs(volM3) * 1e6; // m^3 -> cm^3
}

/**
 * Evaluates an Onshape-style parametric feature tree using three-bvh-csg
 * to produce a real watertight 3D printable solid + exact mass/printability telemetry.
 */
export function buildParametricPart(design: PartStudioDesign): BuiltPartMetrics {
  const baseGeom = ensureCsgCompatibleGeometry(buildBaseGeometry(design.base));
  let currentBrush = new Brush(baseGeom);
  currentBrush.updateMatrixWorld();

  const maxSpanM = Math.max(design.base.widthMm, design.base.heightMm, design.base.depthMm) * MM_TO_M * 1.8 + 0.04;

  for (const feat of design.features) {
    if (!feat.enabled) continue;

    if (feat.type === 'hole_pattern') {
      const holes = makeHoleOffsetsMm(feat.pattern);
      if (feat.includeCenterBore && !holes.some((h) => h.dx === 0 && h.dz === 0)) {
        holes.push({ dx: 0, dz: 0, overrideDiaMm: 14.05 });
      }
      for (const h of holes) {
        const diaMm = h.overrideDiaMm ?? feat.diameterMm;
        const r = Math.max(0.6, diaMm / 2) * MM_TO_M;
        const cyl = ensureCsgCompatibleGeometry(new THREE.CylinderGeometry(r, r, maxSpanM, 18));
        const cutter = new Brush(cyl);

        if (feat.axis === 'x') {
          cutter.rotation.set(0, 0, Math.PI / 2);
          cutter.position.set(
            feat.offsetXMm * MM_TO_M,
            (feat.offsetYMm + h.dz) * MM_TO_M,
            (feat.offsetZMm + h.dx) * MM_TO_M
          );
        } else if (feat.axis === 'z') {
          cutter.rotation.set(Math.PI / 2, 0, 0);
          cutter.position.set(
            (feat.offsetXMm + h.dx) * MM_TO_M,
            (feat.offsetYMm + h.dz) * MM_TO_M,
            feat.offsetZMm * MM_TO_M
          );
        } else {
          cutter.position.set(
            (feat.offsetXMm + h.dx) * MM_TO_M,
            feat.offsetYMm * MM_TO_M,
            (feat.offsetZMm + h.dz) * MM_TO_M
          );
        }
        cutter.updateMatrixWorld();
        const next = csgEvaluator.evaluate(currentBrush, cutter, SUBTRACTION);
        currentBrush.geometry.dispose();
        cyl.dispose();
        currentBrush = next;
      }
    } else if (feat.type === 'pocket_cut') {
      const raw =
        feat.shape === 'cylinder'
          ? new THREE.CylinderGeometry(
              (Math.max(1, feat.widthMm) / 2) * MM_TO_M,
              (Math.max(1, feat.widthMm) / 2) * MM_TO_M,
              Math.max(1, feat.heightMm) * MM_TO_M,
              22
            )
          : new THREE.BoxGeometry(
              Math.max(1, feat.widthMm) * MM_TO_M,
              Math.max(1, feat.heightMm) * MM_TO_M,
              Math.max(1, feat.depthMm) * MM_TO_M
            );
      const cutGeom = ensureCsgCompatibleGeometry(raw);
      raw.dispose();
      const cutter = new Brush(cutGeom);
      cutter.position.set(
        feat.offsetXMm * MM_TO_M,
        feat.offsetYMm * MM_TO_M,
        feat.offsetZMm * MM_TO_M
      );
      cutter.updateMatrixWorld();
      const next = csgEvaluator.evaluate(currentBrush, cutter, SUBTRACTION);
      currentBrush.geometry.dispose();
      cutGeom.dispose();
      currentBrush = next;
    } else if (feat.type === 'boss_extrude') {
      const raw =
        feat.shape === 'cylinder'
          ? new THREE.CylinderGeometry(
              (Math.max(1, feat.widthMm) / 2) * MM_TO_M,
              (Math.max(1, feat.widthMm) / 2) * MM_TO_M,
              Math.max(1, feat.heightMm) * MM_TO_M,
              24
            )
          : new THREE.BoxGeometry(
              Math.max(1, feat.widthMm) * MM_TO_M,
              Math.max(1, feat.heightMm) * MM_TO_M,
              Math.max(1, feat.depthMm) * MM_TO_M
            );
      const opGeom = ensureCsgCompatibleGeometry(raw);
      raw.dispose();
      const operand = new Brush(opGeom);
      operand.position.set(
        feat.offsetXMm * MM_TO_M,
        feat.offsetYMm * MM_TO_M,
        feat.offsetZMm * MM_TO_M
      );
      operand.rotation.set(
        (feat.rotXDeg * Math.PI) / 180,
        (feat.rotYDeg * Math.PI) / 180,
        (feat.rotZDeg * Math.PI) / 180
      );
      operand.updateMatrixWorld();
      const csgOp =
        feat.booleanOp === 'subtract'
          ? SUBTRACTION
          : feat.booleanOp === 'intersect'
            ? INTERSECTION
            : ADDITION;
      const next = csgEvaluator.evaluate(currentBrush, operand, csgOp);
      currentBrush.geometry.dispose();
      opGeom.dispose();
      currentBrush = next;
    }
  }

  const finalGeom = currentBrush.geometry;
  finalGeom.computeBoundingBox();
  finalGeom.computeVertexNormals();
  finalGeom.computeBoundingSphere();

  const size = new THREE.Vector3();
  finalGeom.boundingBox!.getSize(size);
  const dimensionsMm: Vec3 = {
    x: Math.round(size.x * 10000) / 10,
    y: Math.round(size.y * 10000) / 10,
    z: Math.round(size.z * 10000) / 10,
  };

  const volumeCm3 = Math.round(computeExactMeshVolumeCm3(finalGeom) * 100) / 100;
  const mat = FILAMENT_MATERIALS[design.material];
  // Effective print fill factor: solid perimeters (~35% shell on typical FTC brackets) + interior infill
  const shellFraction = Math.min(0.68, 0.20 + design.wallLoops * 0.08);
  const effectiveFill = Math.min(1, shellFraction + (1 - shellFraction) * (design.infillPercent / 100));
  const massGrams = Math.round(volumeCm3 * mat.densityGPerCm3 * effectiveFill * 10) / 10;
  const filamentCostUsd = Math.round(((massGrams / 1000) * mat.costPerKgUsd) * 100) / 100;

  const triCount = finalGeom.index
    ? Math.floor(finalGeom.index.count / 3)
    : Math.floor(finalGeom.attributes.position.count / 3);

  const fitsPrintBed = dimensionsMm.x <= 220 && dimensionsMm.z <= 220 && dimensionsMm.y <= 250;
  const warnings: string[] = [];
  if (!fitsPrintBed) {
    warnings.push('Exceeds standard 220×220×250mm FDM print bed; split or rotate part.');
  }
  if (design.base.wallThicknessMm < 2.0 && (design.base.kind === 'l_bracket' || design.base.kind === 'u_bracket')) {
    warnings.push('Wall thickness < 2.0mm may flex under FTC match impacts.');
  }
  if (design.material === 'pla' && design.infillPercent < 25) {
    warnings.push('PLA under 25% infill is brittle for structural mounts; consider PETG 40%+.');
  }

  return {
    geometry: finalGeom,
    dimensionsMm,
    volumeCm3,
    massGrams,
    filamentCostUsd,
    triangleCount: triCount,
    fitsPrintBed,
    warnings,
  };
}

/**
 * Exports a built parametric part to a binary STL ArrayBuffer (in millimeters for slicers!).
 */
export function exportPartToBinaryStl(geometry: THREE.BufferGeometry): ArrayBuffer {
  const scaled = geometry.clone();
  scaled.scale(1000, 1000, 1000); // meters -> standard slicer millimeters
  const mesh = new THREE.Mesh(scaled);
  const exporter = new STLExporter();
  const dataView = exporter.parse(mesh, { binary: true }) as DataView;
  scaled.dispose();
  const out = new Uint8Array(dataView.byteLength);
  out.set(new Uint8Array(dataView.buffer, dataView.byteOffset, dataView.byteLength));
  return out.buffer;
}

/**
 * Exports a built parametric part to binary GLB ArrayBuffer.
 */
export function exportPartToGlb(geometry: THREE.BufferGeometry, colorHex: string): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const mesh = new THREE.Mesh(
      geometry.clone(),
      new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.42, metalness: 0.1 })
    );
    const exporter = new GLTFExporter();
    exporter.parse(
      mesh,
      (res) => {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
        if (res instanceof ArrayBuffer) resolve(res);
        else resolve(new TextEncoder().encode(JSON.stringify(res)).buffer);
      },
      (err) => {
        mesh.geometry.dispose();
        reject(err instanceof Error ? err : new Error(String(err)));
      },
      { binary: true }
    );
  });
}

/**
 * Converts a Part Studio solid directly into an ImportedMeshData ready for robot assembly
 * with automatic cylindrical mounting hole detection.
 */
export function partStudioToImportedMesh(
  design: PartStudioDesign,
  metrics: BuiltPartMetrics
): ImportedMeshData {
  const g = metrics.geometry.index ? metrics.geometry.toNonIndexed() : metrics.geometry.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  g.computeBoundingBox();
  const center = new THREE.Vector3();
  g.boundingBox!.getCenter(center);
  g.translate(-center.x, -center.y, -center.z);

  const posAttr = g.attributes.position;
  const normAttr = g.attributes.normal;
  const positions = new Float32Array(posAttr.count * 3);
  const normals = new Float32Array(normAttr.count * 3);
  for (let i = 0; i < posAttr.count; i++) {
    positions[i * 3] = posAttr.getX(i);
    positions[i * 3 + 1] = posAttr.getY(i);
    positions[i * 3 + 2] = posAttr.getZ(i);
    normals[i * 3] = normAttr.getX(i);
    normals[i * 3 + 1] = normAttr.getY(i);
    normals[i * 3 + 2] = normAttr.getZ(i);
  }
  g.dispose();

  const dimensionsM: Vec3 = {
    x: Math.max(0.004, metrics.dimensionsMm.x * MM_TO_M),
    y: Math.max(0.004, metrics.dimensionsMm.y * MM_TO_M),
    z: Math.max(0.004, metrics.dimensionsMm.z * MM_TO_M),
  };
  const detectedHoles = detectMountingHoles(positions, normals, dimensionsM);

  return {
    id: `studio_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    fileName: `${design.name.replace(/\s+/g, '_')}.stl`,
    format: 'stl',
    positions,
    normals,
    dimensionsM,
    estimatedMassKg: Math.max(0.003, Math.round(metrics.massGrams) / 1000),
    detectedHoles,
    createdAt: Date.now(),
  };
}

/**
 * 5 Ready-to-Customize FTC 3D Print Starter Templates (fully editable feature trees!).
 */
export const PART_STUDIO_TEMPLATES: PartStudioDesign[] = [
  {
    id: 'tpl_limelight_mount',
    name: 'Limelight 3A 15° Turret Mount',
    material: 'petg',
    infillPercent: 45,
    wallLoops: 4,
    colorHex: '#10b981',
    base: {
      kind: 'l_bracket',
      widthMm: 52,
      heightMm: 52,
      depthMm: 78,
      wallThicknessMm: 5,
      cornerRadiusMm: 4,
      bevelMm: 0.8,
    },
    features: [
      {
        id: 'f1',
        name: 'goBILDA 32mm Base Pattern',
        enabled: true,
        type: 'hole_pattern',
        pattern: 'gobilda_32mm',
        borePreset: 'm4_clear_4.4',
        diameterMm: 4.4,
        axis: 'y',
        offsetXMm: 4,
        offsetYMm: -22,
        offsetZMm: 0,
      },
      {
        id: 'f2',
        name: 'Limelight M3 Heat-Set Holes',
        enabled: true,
        type: 'hole_pattern',
        pattern: 'gobilda_24mm',
        borePreset: 'm3_insert_4.6',
        diameterMm: 4.6,
        axis: 'x',
        offsetXMm: -22,
        offsetYMm: 4,
        offsetZMm: 0,
      },
      {
        id: 'f3',
        name: 'Cable Relief Window',
        enabled: true,
        type: 'pocket_cut',
        shape: 'box',
        widthMm: 18,
        heightMm: 18,
        depthMm: 22,
        offsetXMm: -22,
        offsetYMm: 4,
        offsetZMm: 0,
      },
    ],
  },
  {
    id: 'tpl_motor_plate',
    name: 'goBILDA 5203 Motor Side-Plate',
    material: 'pa12cf',
    infillPercent: 60,
    wallLoops: 5,
    colorHex: '#334155',
    base: {
      kind: 'rounded_plate',
      widthMm: 96,
      heightMm: 6,
      depthMm: 56,
      wallThicknessMm: 6,
      cornerRadiusMm: 6,
      bevelMm: 0.8,
    },
    features: [
      {
        id: 'f1',
        name: 'Left 14mm Bearing Bore + 16mm Grid',
        enabled: true,
        type: 'hole_pattern',
        pattern: 'gobilda_bearing_14mm',
        borePreset: 'm4_clear_4.4',
        diameterMm: 4.4,
        axis: 'y',
        offsetXMm: -24,
        offsetYMm: 0,
        offsetZMm: 0,
      },
      {
        id: 'f2',
        name: 'Right 14mm Bearing Bore + 16mm Grid',
        enabled: true,
        type: 'hole_pattern',
        pattern: 'gobilda_bearing_14mm',
        borePreset: 'm4_clear_4.4',
        diameterMm: 4.4,
        axis: 'y',
        offsetXMm: 24,
        offsetYMm: 0,
        offsetZMm: 0,
      },
      {
        id: 'f3',
        name: 'Center Weight Relief Slot',
        enabled: true,
        type: 'pocket_cut',
        shape: 'cylinder',
        widthMm: 16,
        heightMm: 14,
        depthMm: 16,
        offsetXMm: 0,
        offsetYMm: 0,
        offsetZMm: 0,
      },
    ],
  },
  {
    id: 'tpl_intake_hub',
    name: '8mm REX Intake Star Hub',
    material: 'tpu95a',
    infillPercent: 35,
    wallLoops: 4,
    colorHex: '#f59e0b',
    base: {
      kind: 'pulley_hub',
      widthMm: 56,
      heightMm: 18,
      depthMm: 56,
      wallThicknessMm: 6,
      cornerRadiusMm: 2,
      bevelMm: 0.6,
    },
    features: [
      {
        id: 'f1',
        name: '8mm REX Center Bore',
        enabled: true,
        type: 'hole_pattern',
        pattern: 'single_hole',
        borePreset: 'rex_8mm',
        diameterMm: 8.2,
        axis: 'y',
        offsetXMm: 0,
        offsetYMm: 0,
        offsetZMm: 0,
      },
      {
        id: 'f2',
        name: 'goBILDA 16mm Hub Pattern',
        enabled: true,
        type: 'hole_pattern',
        pattern: 'gobilda_16mm',
        borePreset: 'm4_clear_4.4',
        diameterMm: 4.4,
        axis: 'y',
        offsetXMm: 0,
        offsetYMm: 0,
        offsetZMm: 0,
      },
    ],
  },
  {
    id: 'tpl_otos_bracket',
    name: 'Pinpoint + OTOS Belly Bracket',
    material: 'petg',
    infillPercent: 40,
    wallLoops: 4,
    colorHex: '#3b82f6',
    base: {
      kind: 'u_bracket',
      widthMm: 68,
      heightMm: 28,
      depthMm: 56,
      wallThicknessMm: 4,
      cornerRadiusMm: 3,
      bevelMm: 0.5,
    },
    features: [
      {
        id: 'f1',
        name: 'OTOS Optical Lens Window',
        enabled: true,
        type: 'pocket_cut',
        shape: 'cylinder',
        widthMm: 14,
        heightMm: 16,
        depthMm: 14,
        offsetXMm: 0,
        offsetYMm: -12,
        offsetZMm: 0,
      },
      {
        id: 'f2',
        name: 'REV 8mm M3 Sensor Mount',
        enabled: true,
        type: 'hole_pattern',
        pattern: 'rev_8mm',
        borePreset: 'm3_clear_3.4',
        diameterMm: 3.4,
        axis: 'y',
        offsetXMm: 0,
        offsetYMm: -12,
        offsetZMm: 0,
      },
    ],
  },
  {
    id: 'tpl_gusset',
    name: 'goBILDA Corner Truss Gusset',
    material: 'petg',
    infillPercent: 55,
    wallLoops: 4,
    colorHex: '#6366f1',
    base: {
      kind: 'gusset_triangle',
      widthMm: 64,
      heightMm: 5,
      depthMm: 64,
      wallThicknessMm: 5,
      cornerRadiusMm: 3,
      bevelMm: 0.6,
    },
    features: [
      {
        id: 'f1',
        name: 'Corner M4 Mounting Grid',
        enabled: true,
        type: 'hole_pattern',
        pattern: 'gobilda_16mm',
        borePreset: 'm4_clear_4.4',
        diameterMm: 4.4,
        axis: 'y',
        offsetXMm: -12,
        offsetYMm: 0,
        offsetZMm: -12,
      },
      {
        id: 'f2',
        name: 'Diagonal Weight Cutout',
        enabled: true,
        type: 'pocket_cut',
        shape: 'cylinder',
        widthMm: 12,
        heightMm: 12,
        depthMm: 12,
        offsetXMm: 8,
        offsetYMm: 0,
        offsetZMm: -16,
      },
    ],
  },
];
