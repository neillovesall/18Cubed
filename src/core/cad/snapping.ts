import type {
  CrossoverSuggestion,
  GridSystemId,
  PartManifest,
  PlacedPart,
  Vec3,
  VendorId,
} from '../../types/cad';
import { PARTS_BY_ID } from '../../data/partsCatalog';

export interface GridSpec {
  id: GridSystemId;
  label: string;
  pitchM: number;
  majorPitchM: number;
  boreMm: number;
  description: string;
}

export const GRID_SPECS: Record<GridSystemId, GridSpec> = {
  gobilda_8mm: {
    id: 'gobilda_8mm',
    label: 'goBILDA 8mm / 14mm Bore',
    pitchM: 0.008,
    majorPitchM: 0.024,
    boreMm: 14,
    description: '8mm M4 grid with 14mm bearing bores on 24mm spacing',
  },
  rev_15mm: {
    id: 'rev_15mm',
    label: 'REV 15mm / 8mm Pitch',
    pitchM: 0.008,
    majorPitchM: 0.015,
    boreMm: 5,
    description: '15mm extrusion T-slots with 8mm bracket pitch',
  },
  studica_48mm: {
    id: 'studica_48mm',
    label: 'Studica 48mm / M3 Metric',
    pitchM: 0.012,
    majorPitchM: 0.048,
    boreMm: 12,
    description: '48mm primary pattern with 12mm/24mm M3 sub-pitch',
  },
  actobotics_imp: {
    id: 'actobotics_imp',
    label: 'Actobotics 0.770" / 1.50"',
    pitchM: 0.019558, // 0.770 inches
    majorPitchM: 0.0381, // 1.50 inches
    boreMm: 12.7,
    description: 'Imperial 0.770" hub pattern & 1.50" major channel pitch',
  },
  free: {
    id: 'free',
    label: 'Free (1mm Precision)',
    pitchM: 0.001,
    majorPitchM: 0.01,
    boreMm: 0,
    description: 'Unconstrained 1mm numeric precision',
  },
};

export function snapValueToPitch(val: number, pitchM: number): number {
  if (pitchM <= 0) return val;
  return Math.round(val / pitchM) * pitchM;
}

export function snapPositionToGrid(pos: Vec3, gridId: GridSystemId): Vec3 {
  const spec = GRID_SPECS[gridId] ?? GRID_SPECS.gobilda_8mm;
  return {
    x: snapValueToPitch(pos.x, spec.pitchM),
    y: Math.max(0.012, snapValueToPitch(pos.y, spec.pitchM)),
    z: snapValueToPitch(pos.z, spec.pitchM),
  };
}

export interface MagneticSnapResult {
  position: Vec3;
  snappedToPartId: string | null;
  snappedMateLabel: string | null;
  crossoverSuggestion: CrossoverSuggestion | null;
}

/**
 * Rotates a 3D vector by Three.js Euler XYZ angles.
 */
function rotateEulerXYZ(v: Vec3, rot: Vec3): Vec3 {
  const cx = Math.cos(rot.x);
  const sx = Math.sin(rot.x);
  const cy = Math.cos(rot.y);
  const sy = Math.sin(rot.y);
  const cz = Math.cos(rot.z);
  const sz = Math.sin(rot.z);

  // R = Rx(x) * Ry(y) * Rz(z) matching Three.js default Euler 'XYZ'
  const m00 = cy * cz;
  const m01 = -cy * sz;
  const m02 = sy;
  const m10 = cx * sz + sx * sy * cz;
  const m11 = cx * cz - sx * sy * sz;
  const m12 = -sx * cy;
  const m20 = sx * sz - cx * sy * cz;
  const m21 = sx * cz + cx * sy * sz;
  const m22 = cx * cy;

  return {
    x: m00 * v.x + m01 * v.y + m02 * v.z,
    y: m10 * v.x + m11 * v.y + m12 * v.z,
    z: m20 * v.x + m21 * v.y + m22 * v.z,
  };
}

/**
 * Attempts to magnetically snap a moving part's mate connector flush against any nearby
 * existing part's opposing mate connector, falling back to active grid quantization.
 */
export function computeMagneticSnap(
  movingPart: PlacedPart,
  candidatePos: Vec3,
  otherParts: PlacedPart[],
  activeGrid: GridSystemId,
  snapThresholdM = 0.028
): MagneticSnapResult {
  const movingManifest = PARTS_BY_ID[movingPart.partId];
  const movingMates = movingPart.detectedHoles?.length
    ? movingPart.detectedHoles
    : (movingManifest?.mates ?? []);

  let bestDist = snapThresholdM;
  let bestSnapPos: Vec3 | null = null;
  let bestTargetId: string | null = null;
  let bestTargetManifest: PartManifest | null = null;
  let bestMateLabel: string | null = null;

  for (const target of otherParts) {
    if (target.instanceId === movingPart.instanceId) continue;
    const targetManifest = PARTS_BY_ID[target.partId];
    const targetMates = target.detectedHoles?.length
      ? target.detectedHoles
      : (targetManifest?.mates ?? []);

    for (const tm of targetMates) {
      const tmScaled: Vec3 = {
        x: tm.position.x * target.scale.x,
        y: tm.position.y * target.scale.y,
        z: tm.position.z * target.scale.z,
      };
      const tmOff = rotateEulerXYZ(tmScaled, target.rotation);
      const tmNorm = rotateEulerXYZ(tm.normal, target.rotation);
      const twx = target.position.x + tmOff.x;
      const twy = target.position.y + tmOff.y;
      const twz = target.position.z + tmOff.z;

      for (const mm of movingMates) {
        const mmNorm = rotateEulerXYZ(mm.normal, movingPart.rotation);
        // Opposing face normals dot product <= -0.7
        const dot =
          tmNorm.x * mmNorm.x +
          tmNorm.y * mmNorm.y +
          tmNorm.z * mmNorm.z;
        if (dot > -0.7) continue;

        const mmScaled: Vec3 = {
          x: mm.position.x * movingPart.scale.x,
          y: mm.position.y * movingPart.scale.y,
          z: mm.position.z * movingPart.scale.z,
        };
        const mmOff = rotateEulerXYZ(mmScaled, movingPart.rotation);
        const mwx = candidatePos.x + mmOff.x;
        const mwy = candidatePos.y + mmOff.y;
        const mwz = candidatePos.z + mmOff.z;

        const dx = twx - mwx;
        const dy = twy - mwy;
        const dz = twz - mwz;
        const dist = Math.hypot(dx, dy, dz);

        if (dist < bestDist) {
          bestDist = dist;
          bestSnapPos = {
            x: candidatePos.x + dx,
            y: candidatePos.y + dy,
            z: candidatePos.z + dz,
          };
          bestTargetId = target.instanceId;
          bestTargetManifest = targetManifest ?? null;
          bestMateLabel = `${target.name} (${tm.label})`;
        }
      }
    }
  }

  if (bestSnapPos && bestTargetId) {
    let crossover: CrossoverSuggestion | null = null;
    if (movingManifest && bestTargetManifest) {
      crossover = evaluateVendorCrossover(movingManifest, bestTargetManifest);
    }
    return {
      position: bestSnapPos,
      snappedToPartId: bestTargetId,
      snappedMateLabel: bestMateLabel,
      crossoverSuggestion: crossover,
    };
  }

  return {
    position: snapPositionToGrid(candidatePos, activeGrid),
    snappedToPartId: null,
    snappedMateLabel: null,
    crossoverSuggestion: null,
  };
}

/**
 * Evaluates cross-vendor mating compatibility between two parts and suggests
 * valid crossover holes or adapter brackets when grids differ.
 */
export function evaluateVendorCrossover(
  partA: PartManifest,
  partB: PartManifest
): CrossoverSuggestion | null {
  if (partA.gridSystem === partB.gridSystem) return null;
  if (partA.gridSystem === 'free' || partB.gridSystem === 'free') return null;

  const pair = new Set<GridSystemId>([partA.gridSystem, partB.gridSystem]);

  if (pair.has('gobilda_8mm') && pair.has('rev_15mm')) {
    return {
      fromVendor: partA.vendor,
      toVendor: partB.vendor,
      fromGrid: partA.gridSystem,
      toGrid: partB.gridSystem,
      compatibleHolesCount: 2,
      adapterPartId: 'adapter_gb_to_rev',
      adapterName: 'goBILDA 8mm <-> REV 15mm Crossover Bracket',
      note: '8mm pitch aligns on 2 shared holes; add crossover bracket for rigid M4-to-M3 clamping.',
    };
  }

  if (pair.has('gobilda_8mm') && pair.has('studica_48mm')) {
    return {
      fromVendor: partA.vendor,
      toVendor: partB.vendor,
      fromGrid: partA.gridSystem,
      toGrid: partB.gridSystem,
      compatibleHolesCount: 4,
      adapterPartId: 'adapter_studica_to_gb',
      adapterName: 'Studica 48mm M3 <-> goBILDA 8mm Adapter',
      note: '24mm goBILDA & 48mm Studica share every 48mm bore; use M3-to-M4 sleeve or adapter plate.',
    };
  }

  if (pair.has('actobotics_imp')) {
    return {
      fromVendor: partA.vendor,
      toVendor: partB.vendor,
      fromGrid: partA.gridSystem,
      toGrid: partB.gridSystem,
      compatibleHolesCount: 0,
      adapterPartId: 'adapter_acto_to_gb',
      adapterName: 'Actobotics 0.770" <-> goBILDA 8mm Metric Adapter',
      note: 'Imperial 0.770" pattern does not align with metric grids; adapter bracket required.',
    };
  }

  return {
    fromVendor: partA.vendor,
    toVendor: partB.vendor,
    fromGrid: partA.gridSystem,
    toGrid: partB.gridSystem,
    compatibleHolesCount: 1,
    adapterPartId: 'adapter_gb_to_rev',
    adapterName: 'Cross-Vendor Universal Adapter Bracket',
    note: `Mating ${partA.vendor} (${partA.gridSystem}) to ${partB.vendor} (${partB.gridSystem}) requires crossover bracket.`,
  };
}

/**
 * Scans entire placed assembly for adjacent parts from mismatched grid systems.
 */
export function scanAssemblyCrossovers(parts: PlacedPart[]): CrossoverSuggestion[] {
  const suggestions: CrossoverSuggestion[] = [];
  const seenKeys = new Set<string>();

  for (let i = 0; i < parts.length; i++) {
    const a = parts[i];
    const ma = PARTS_BY_ID[a.partId];
    if (!ma) continue;

    for (let j = i + 1; j < parts.length; j++) {
      const b = parts[j];
      const mb = PARTS_BY_ID[b.partId];
      if (!mb) continue;
      if (ma.gridSystem === mb.gridSystem) continue;

      const dist = Math.hypot(
        a.position.x - b.position.x,
        a.position.y - b.position.y,
        a.position.z - b.position.z
      );
      // Only flag parts that are physically close/mated
      const reach =
        Math.max(ma.dimensionsM.x, ma.dimensionsM.y, ma.dimensionsM.z) * 0.6 +
        Math.max(mb.dimensionsM.x, mb.dimensionsM.y, mb.dimensionsM.z) * 0.6;
      if (dist > reach) continue;

      const sug = evaluateVendorCrossover(ma, mb);
      if (sug) {
        const key = [ma.gridSystem, mb.gridSystem].sort().join(':');
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          suggestions.push(sug);
        }
      }
    }
  }

  return suggestions;
}

export function getVendorBadgeColor(vendor: VendorId): string {
  switch (vendor) {
    case 'goBILDA':
      return '#eab308';
    case 'REV':
      return '#f97316';
    case 'Studica':
      return '#3b82f6';
    case 'SWYFT':
      return '#0ea5e9';
    case 'Axon':
      return '#ef4444';
    case 'AndyMark':
      return '#10b981';
    case 'Limelight':
      return '#22c55e';
    case 'SparkFun':
      return '#dc2626';
    case 'FIRST':
      return '#38bdf8';
    default:
      return '#94a3b8';
  }
}
