import type {
  BomLineItem,
  CenterOfMassResult,
  CollisionPair,
  PlacedPart,
  SizingCheckResult,
  Vec3,
} from '../../types/cad';
import { PARTS_BY_ID } from '../../data/partsCatalog';
import { INCH_TO_M, M_TO_INCH } from '../../data/biobuzzField';

export const FTC_SIZING_LIMIT_IN = 18.0;
export const FTC_SIZING_LIMIT_M = FTC_SIZING_LIMIT_IN * INCH_TO_M; // 0.4572m
const KG_TO_LBS = 2.20462262;

export interface PartAABB {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

/**
 * Computes conservative world-space AABB for a placed part including Euler XYZ rotation and scale.
 */
export function getPartAABB(part: PlacedPart): PartAABB {
  const manifest = PARTS_BY_ID[part.partId];
  const baseDim: Vec3 = part.customDimensionsM ?? manifest?.dimensionsM ?? { x: 0.05, y: 0.05, z: 0.05 };

  const hx = (baseDim.x * Math.abs(part.scale.x)) / 2;
  const hy = (baseDim.y * Math.abs(part.scale.y)) / 2;
  const hz = (baseDim.z * Math.abs(part.scale.z)) / 2;

  // Rotation matrix (XYZ Euler) to bound rotated extents accurately
  const cx = Math.cos(part.rotation.x);
  const sx = Math.sin(part.rotation.x);
  const cy = Math.cos(part.rotation.y);
  const sy = Math.sin(part.rotation.y);
  const cz = Math.cos(part.rotation.z);
  const sz = Math.sin(part.rotation.z);

  const m00 = cy * cz;
  const m01 = -cy * sz;
  const m02 = sy;
  const m10 = cx * sz + sx * sy * cz;
  const m11 = cx * cz - sx * sy * sz;
  const m12 = -sx * cy;
  const m20 = sx * sz - cx * sy * cz;
  const m21 = sx * cz + cx * sy * sz;
  const m22 = cx * cy;

  const ex = Math.abs(m00) * hx + Math.abs(m01) * hy + Math.abs(m02) * hz;
  const ey = Math.abs(m10) * hx + Math.abs(m11) * hy + Math.abs(m12) * hz;
  const ez = Math.abs(m20) * hx + Math.abs(m21) * hy + Math.abs(m22) * hz;

  return {
    minX: part.position.x - ex,
    maxX: part.position.x + ex,
    minY: part.position.y - ey,
    maxY: part.position.y + ey,
    minZ: part.position.z - ez,
    maxZ: part.position.z + ez,
  };
}

/**
 * Checks whether the full assembled robot fits legally within the 18" x 18" x 18" FTC sizing cube.
 */
export function computeSizingCheck(parts: PlacedPart[]): SizingCheckResult {
  const active = parts.filter((p) => !p.hidden);
  if (active.length === 0) {
    return {
      widthM: 0,
      heightM: 0,
      depthM: 0,
      widthIn: 0,
      heightIn: 0,
      depthIn: 0,
      min: { x: 0, y: 0, z: 0 },
      max: { x: 0, y: 0, z: 0 },
      center: { x: 0, y: 0, z: 0 },
      isLegal: true,
      overageIn: { x: 0, y: 0, z: 0 },
    };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const part of active) {
    const bb = getPartAABB(part);
    if (bb.minX < minX) minX = bb.minX;
    if (bb.maxX > maxX) maxX = bb.maxX;
    if (bb.minY < minY) minY = bb.minY;
    if (bb.maxY > maxY) maxY = bb.maxY;
    if (bb.minZ < minZ) minZ = bb.minZ;
    if (bb.maxZ > maxZ) maxZ = bb.maxZ;
  }

  const widthM = Math.max(0, maxX - minX);
  const heightM = Math.max(0, maxY - Math.min(0, minY)); // measure from carpet floor Y=0
  const depthM = Math.max(0, maxZ - minZ);

  const widthIn = widthM * M_TO_INCH;
  const heightIn = heightM * M_TO_INCH;
  const depthIn = depthM * M_TO_INCH;

  const eps = 0.02; // 0.02" floating tolerance
  const overX = Math.max(0, widthIn - FTC_SIZING_LIMIT_IN);
  const overY = Math.max(0, heightIn - FTC_SIZING_LIMIT_IN);
  const overZ = Math.max(0, depthIn - FTC_SIZING_LIMIT_IN);

  return {
    widthM,
    heightM,
    depthM,
    widthIn,
    heightIn,
    depthIn,
    min: { x: minX, y: Math.min(0, minY), z: minZ },
    max: { x: maxX, y: maxY, z: maxZ },
    center: { x: (minX + maxX) / 2, y: heightM / 2, z: (minZ + maxZ) / 2 },
    isLegal: overX <= eps && overY <= eps && overZ <= eps,
    overageIn: { x: overX, y: overY, z: overZ },
  };
}

/**
 * Detects substantive physical interpenetrations between placed parts.
 */
export function computeCollisions(parts: PlacedPart[]): CollisionPair[] {
  const active = parts.filter((p) => !p.hidden);
  const boxes = active.map((p) => ({ part: p, bb: getPartAABB(p) }));
  const collisions: CollisionPair[] = [];
  const margin = 0.008; // 8mm flush-fastener / flange clearance tolerance

  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const A = boxes[i];
      const B = boxes[j];

      if (A.part.slot === 'chassis' && B.part.slot === 'chassis') {
        const ma = PARTS_BY_ID[A.part.partId];
        const mb = PARTS_BY_ID[B.part.partId];
        if (
          (ma?.category === 'Structure' && mb?.category === 'Structure') ||
          (ma?.category === 'Structure' && mb?.category === 'Actuators') ||
          (mb?.category === 'Structure' && ma?.category === 'Actuators') ||
          (ma?.category === 'Structure' && mb?.category === 'Wheels') ||
          (mb?.category === 'Structure' && ma?.category === 'Wheels') ||
          (ma?.category === 'Structure' && mb?.category === 'Drivetrain') ||
          (mb?.category === 'Structure' && ma?.category === 'Drivetrain')
        ) {
          continue;
        }
      }

      const ox = Math.min(A.bb.maxX, B.bb.maxX) - Math.max(A.bb.minX, B.bb.minX) - margin;
      if (ox <= 0) continue;
      const oy = Math.min(A.bb.maxY, B.bb.maxY) - Math.max(A.bb.minY, B.bb.minY) - margin;
      if (oy <= 0) continue;
      const oz = Math.min(A.bb.maxZ, B.bb.maxZ) - Math.max(A.bb.minZ, B.bb.minZ) - margin;
      if (oz <= 0) continue;

      const overlapVolCm3 = ox * oy * oz * 1e6;
      if (overlapVolCm3 > 6.0) {
        collisions.push({
          partAId: A.part.instanceId,
          partBId: B.part.instanceId,
          overlapVolumeCm3: Math.round(overlapVolCm3 * 10) / 10,
        });
      }
    }
  }

  return collisions;
}

/**
 * Computes exact 3D Center of Mass (CoM) weighted by verified vendor part masses (kg).
 */
export function computeCenterOfMass(parts: PlacedPart[]): CenterOfMassResult {
  let totalMass = 0;
  let wx = 0;
  let wy = 0;
  let wz = 0;

  for (const part of parts) {
    if (part.hidden) continue;
    const manifest = PARTS_BY_ID[part.partId];
    const scaleFactor =
      part.customMassKg !== undefined
        ? 1
        : Math.max(0.1, Math.abs(part.scale.x * part.scale.y * part.scale.z));
    const mass = (part.customMassKg ?? (manifest?.massKg ?? 0.15) * scaleFactor);
    totalMass += mass;
    wx += part.position.x * mass;
    wy += part.position.y * mass;
    wz += part.position.z * mass;
  }

  if (totalMass <= 0) {
    return {
      positionM: { x: 0, y: 0, z: 0 },
      positionIn: { x: 0, y: 0, z: 0 },
      totalMassKg: 0,
      totalMassLbs: 0,
      stabilityScore: 100,
    };
  }

  const cx = wx / totalMass;
  const cy = wy / totalMass;
  const cz = wz / totalMass;

  const radialOffset = Math.hypot(cx, cz);
  const heightPenalty = Math.max(0, (cy - 0.10) * 180);
  const offsetPenalty = radialOffset * 220;
  const stabilityScore = Math.max(15, Math.min(100, Math.round(100 - heightPenalty - offsetPenalty)));

  return {
    positionM: { x: cx, y: cy, z: cz },
    positionIn: { x: cx * M_TO_INCH, y: cy * M_TO_INCH, z: cz * M_TO_INCH },
    totalMassKg: Math.round(totalMass * 1000) / 1000,
    totalMassLbs: Math.round(totalMass * KG_TO_LBS * 100) / 100,
    stabilityScore,
  };
}

/**
 * Generates live aggregated Bill of Materials (BOM) sorted by vendor and name,
 * carrying verified official MSRP prices, masses, and source URLs.
 */
export function computeBom(parts: PlacedPart[]): BomLineItem[] {
  const map = new Map<string, BomLineItem>();

  for (const part of parts) {
    if (part.hidden) continue;
    const manifest = PARTS_BY_ID[part.partId];
    const key = manifest ? manifest.id : `custom_${part.name}`;
    const unitMass = part.customMassKg ?? manifest?.massKg ?? 0.15;
    const unitPrice = part.customPriceUsd ?? manifest?.priceUsd ?? 0;

    const existing = map.get(key);
    if (existing) {
      existing.quantity += 1;
      existing.totalMassKg = Math.round(existing.quantity * existing.unitMassKg * 1000) / 1000;
      existing.totalPriceUsd = Math.round(existing.quantity * existing.unitPriceUsd * 100) / 100;
    } else {
      map.set(key, {
        partId: part.partId,
        sku: manifest?.sku ?? (part.printMaterial ? `3DP-${part.printMaterial.toUpperCase()}` : 'CUSTOM-CAD'),
        name: manifest?.name ?? part.name,
        vendor: manifest?.vendor ?? 'Community',
        slot: part.slot,
        quantity: 1,
        unitMassKg: unitMass,
        totalMassKg: unitMass,
        unitPriceUsd: unitPrice,
        totalPriceUsd: unitPrice,
        sourceUrl: manifest?.sourceUrl,
        specCitation: manifest?.specCitation ?? (part.printMaterial ? `3D Printed (${part.printMaterial})` : undefined),
      });
    }
  }

  return Array.from(map.values()).sort((a, b) =>
    a.vendor.localeCompare(b.vendor) || a.name.localeCompare(b.name)
  );
}

export function exportBomCsv(bom: BomLineItem[]): string {
  const header = 'SKU,Vendor,Part Name,Subsystem,Qty,Unit Mass (kg),Total Mass (kg),Unit Price (USD),Total Price (USD),Source';
  const rows = bom.map((item) =>
    [
      `"${item.sku}"`,
      `"${item.vendor}"`,
      `"${item.name.replace(/"/g, '""')}"`,
      `"${item.slot}"`,
      item.quantity,
      item.unitMassKg.toFixed(3),
      item.totalMassKg.toFixed(3),
      item.unitPriceUsd.toFixed(2),
      item.totalPriceUsd.toFixed(2),
      `"${(item.specCitation ?? item.sourceUrl ?? '').replace(/"/g, '""')}"`,
    ].join(',')
  );
  return [header, ...rows].join('\n');
}

export function mirrorPartAcrossAxis(
  part: PlacedPart,
  axis: 'x' | 'z'
): Omit<PlacedPart, 'instanceId'> {
  return {
    partId: part.partId,
    name: `${part.name} (Mirror ${axis.toUpperCase()})`,
    slot: part.slot,
    position: {
      x: axis === 'x' ? -part.position.x : part.position.x,
      y: part.position.y,
      z: axis === 'z' ? -part.position.z : part.position.z,
    },
    rotation: {
      x: part.rotation.x,
      y: axis === 'x' ? -part.rotation.y : Math.PI - part.rotation.y,
      z: part.rotation.z,
    },
    scale: { ...part.scale },
    colorOverrideHex: part.colorOverrideHex,
    mirrored: !part.mirrored,
    customMeshId: part.customMeshId,
    customDimensionsM: part.customDimensionsM ? { ...part.customDimensionsM } : undefined,
    customMassKg: part.customMassKg,
    customPriceUsd: part.customPriceUsd,
    printMaterial: part.printMaterial,
    detectedHoles: part.detectedHoles,
  };
}
