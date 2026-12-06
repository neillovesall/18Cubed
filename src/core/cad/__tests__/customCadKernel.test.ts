import { describe, expect, it } from 'vitest';
import {
  buildParametricPart,
  exportPartToBinaryStl,
  partStudioToImportedMesh,
  PART_STUDIO_TEMPLATES,
  FILAMENT_MATERIALS,
  type PartStudioDesign,
} from '../customCadKernel';

describe('Onshape-Style Parametric 3D-Print Part Studio (three-bvh-csg)', () => {
  it('builds all 5 FTC 3D-print starter templates with valid manifold geometry, volume & mass', () => {
    expect(PART_STUDIO_TEMPLATES.length).toBeGreaterThanOrEqual(5);

    for (const tpl of PART_STUDIO_TEMPLATES) {
      const built = buildParametricPart(tpl);
      expect(built.triangleCount, `${tpl.name} produced empty mesh`).toBeGreaterThan(20);
      expect(built.volumeCm3, `${tpl.name} volume <= 0`).toBeGreaterThan(0.5);
      expect(built.massGrams, `${tpl.name} mass <= 0`).toBeGreaterThan(0.5);
      expect(built.filamentCostUsd).toBeGreaterThan(0);
      expect(built.dimensionsMm.x).toBeGreaterThan(5);
      expect(built.dimensionsMm.y).toBeGreaterThan(1);
      expect(built.dimensionsMm.z).toBeGreaterThan(5);
      built.geometry.dispose();
    }
  });

  it('CSG hole subtraction strictly reduces exact divergence-theorem volume & filament mass', () => {
    const solidPlate: PartStudioDesign = {
      id: 'solid_test',
      name: 'Solid Block',
      material: 'petg',
      infillPercent: 100,
      wallLoops: 4,
      colorHex: '#f59e0b',
      base: {
        kind: 'rounded_plate',
        widthMm: 48,
        depthMm: 48,
        heightMm: 10,
        wallThicknessMm: 4,
        cornerRadiusMm: 0,
        bevelMm: 0,
      },
      features: [],
    };

    const drilledPlate: PartStudioDesign = {
      ...solidPlate,
      features: [
        {
          id: 'hole_1',
          type: 'hole_pattern',
          enabled: true,
          name: 'goBILDA 14mm Bore + 16mm M4',
          pattern: 'gobilda_bearing_14mm',
          borePreset: 'm4_clear_4.4',
          diameterMm: 4.4,
          axis: 'y',
          offsetXMm: 0,
          offsetYMm: 0,
          offsetZMm: 0,
          includeCenterBore: true,
        },
      ],
    };

    const solidRes = buildParametricPart(solidPlate);
    const drilledRes = buildParametricPart(drilledPlate);

    // 48mm * 48mm * 10mm = 23.04 cm³ exact geometric volume
    expect(solidRes.volumeCm3).toBeCloseTo(23.04, 1);
    expect(solidRes.massGrams).toBeCloseTo(23.04 * FILAMENT_MATERIALS.petg.densityGPerCm3, 0);

    // 14.05mm bore + 4x 4.4mm M4 holes through 10mm plate removes ~2.16 cm³
    expect(drilledRes.volumeCm3).toBeLessThan(solidRes.volumeCm3 - 1.5);
    expect(drilledRes.massGrams).toBeLessThan(solidRes.massGrams - 1.5);

    solidRes.geometry.dispose();
    drilledRes.geometry.dispose();
  });

  it('exports valid binary STL in slicer millimeters and converts cleanly to ImportedMeshData', () => {
    const tpl = PART_STUDIO_TEMPLATES[0];
    const built = buildParametricPart(tpl);

    const stlBuf = exportPartToBinaryStl(built.geometry);
    // Binary STL: 80-byte header + 4-byte uint32 tri count + 50 bytes per triangle
    expect(stlBuf.byteLength).toBeGreaterThan(84 + 50 * 20);
    const view = new DataView(stlBuf);
    const triCount = view.getUint32(80, true);
    expect(triCount).toBe(built.triangleCount);
    expect(stlBuf.byteLength).toBe(84 + triCount * 50);

    const imported = partStudioToImportedMesh(tpl, built);
    expect(imported.format).toBe('stl');
    expect(imported.positions.length).toBeGreaterThan(60);
    expect(imported.normals.length).toBe(imported.positions.length);
    expect(imported.dimensionsM.x).toBeGreaterThan(0.01);
    expect(imported.detectedHoles.length).toBeGreaterThan(0);

    built.geometry.dispose();
  });

  it('flags FDM print bed overflow warnings when part exceeds 220mm', () => {
    const oversized: PartStudioDesign = {
      id: 'big_plate',
      name: 'Oversized Plate',
      material: 'pla',
      infillPercent: 15,
      wallLoops: 2,
      colorHex: '#3b82f6',
      base: {
        kind: 'l_bracket',
        widthMm: 260,
        depthMm: 60,
        heightMm: 50,
        wallThicknessMm: 1.5,
        cornerRadiusMm: 2,
        bevelMm: 0,
      },
      features: [],
    };
    const res = buildParametricPart(oversized);
    expect(res.fitsPrintBed).toBe(false);
    expect(res.warnings.length).toBeGreaterThanOrEqual(3); // bed overflow + thin wall + low PLA infill
    res.geometry.dispose();
  });
});
