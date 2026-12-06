import { describe, expect, it } from 'vitest';
import {
  computeBom,
  computeCenterOfMass,
  computeCollisions,
  computeSizingCheck,
  exportBomCsv,
  mirrorPartAcrossAxis,
} from '../geometryMath';
import {
  computeMagneticSnap,
  evaluateVendorCrossover,
  snapPositionToGrid,
} from '../snapping';
import { detectMountingHoles } from '../holeDetector';
import { BASE_FRAME_PRESETS, SUBSYSTEM_LOADOUTS } from '../../../data/starterLoadouts';
import { PARTS_BY_ID } from '../../../data/partsCatalog';
import { useCadStore } from '../../../store/useCadStore';
import type { PlacedPart } from '../../../types/cad';

describe('CAD Geometry, Sizing, CoM, Collisions & BOM', () => {
  it('all 5 starter base frames fit legally within 18x18x18 inches', () => {
    for (const preset of BASE_FRAME_PRESETS) {
      const placed: PlacedPart[] = preset.parts.map((p, idx) => ({
        ...p,
        instanceId: `test_${idx}`,
      }));
      const sizing = computeSizingCheck(placed);
      expect(sizing.isLegal, `${preset.name} exceeded 18" cube`).toBe(true);
      expect(sizing.widthIn).toBeLessThanOrEqual(18.02);
      expect(sizing.depthIn).toBeLessThanOrEqual(18.02);
      expect(sizing.heightIn).toBeLessThanOrEqual(18.02);
    }
  });

  it('flags out-of-bounds parts exceeding the 18 inch sizing limit', () => {
    const parts: PlacedPart[] = [
      {
        instanceId: 'a',
        partId: 'gb_1120_18hole',
        name: 'Rail A',
        slot: 'chassis',
        position: { x: -0.26, y: 0.05, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
      },
      {
        instanceId: 'b',
        partId: 'gb_1120_18hole',
        name: 'Rail B',
        slot: 'chassis',
        position: { x: 0.26, y: 0.05, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
      },
    ];
    const sizing = computeSizingCheck(parts);
    expect(sizing.isLegal).toBe(false);
    expect(sizing.overageIn.x).toBeGreaterThan(2.0);
  });

  it('detects real part collisions while ignoring well-separated parts', () => {
    const cleanParts: PlacedPart[] = [
      {
        instanceId: 'p1',
        partId: 'gb_dual_flywheel_shooter',
        name: 'Shooter',
        slot: 'shooter',
        position: { x: 0, y: 0.3, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
      },
      {
        instanceId: 'p2',
        partId: 'gb_intake_wide_roller',
        name: 'Intake',
        slot: 'intake',
        position: { x: 0, y: 0.06, z: 0.22 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
      },
    ];
    expect(computeCollisions(cleanParts)).toHaveLength(0);

    // Move intake directly inside shooter
    cleanParts[1].position = { x: 0, y: 0.3, z: 0 };
    const clashes = computeCollisions(cleanParts);
    expect(clashes.length).toBe(1);
    expect(clashes[0].overlapVolumeCm3).toBeGreaterThan(10);
  });

  it('computes accurate weighted 3D Center of Mass and handles empty input', () => {
    expect(computeCenterOfMass([]).totalMassKg).toBe(0);

    const parts: PlacedPart[] = [
      {
        instanceId: 'm1',
        partId: 'ftc_battery_12v', // 0.567kg verified REV-31-1302 spec
        name: 'Batt 1',
        slot: 'electronics',
        position: { x: -0.1, y: 0.1, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
      },
      {
        instanceId: 'm2',
        partId: 'ftc_battery_12v', // 0.567kg verified REV-31-1302 spec
        name: 'Batt 2',
        slot: 'electronics',
        position: { x: 0.1, y: 0.1, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
      },
    ];
    const com = computeCenterOfMass(parts);
    expect(com.positionM.x).toBeCloseTo(0, 5);
    expect(com.positionM.y).toBeCloseTo(0.1, 5);
    expect(com.totalMassKg).toBeCloseTo(1.134, 3);
  });

  it('aggregates BOM quantities and exports valid CSV', () => {
    const parts: PlacedPart[] = [
      {
        instanceId: '1',
        partId: 'gb_mecanum_96mm',
        name: 'W1',
        slot: 'chassis',
        position: { x: 0, y: 0.05, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
      },
      {
        instanceId: '2',
        partId: 'gb_mecanum_96mm',
        name: 'W2',
        slot: 'chassis',
        position: { x: 0.2, y: 0.05, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
      },
    ];
    const bom = computeBom(parts);
    expect(bom).toHaveLength(1);
    expect(bom[0].quantity).toBe(2);
    const csv = exportBomCsv(bom);
    expect(csv).toContain('3606-0096-0001');
    expect(csv).toContain(',2,');
  });

  it('snaps accurately to vendor grids and suggests cross-vendor adapters', () => {
    const snapped = snapPositionToGrid({ x: 0.013, y: 0.025, z: -0.011 }, 'gobilda_8mm');
    expect(snapped.x).toBeCloseTo(0.016, 4);
    expect(snapped.y).toBeCloseTo(0.024, 4);
    expect(snapped.z).toBeCloseTo(-0.008, 4);

    const revRail = PARTS_BY_ID.rev_extrusion_420;
    const gbChannel = PARTS_BY_ID.gb_1120_18hole;
    const suggestion = evaluateVendorCrossover(gbChannel, revRail);
    expect(suggestion).not.toBeNull();
    expect(suggestion?.adapterPartId).toBe('adapter_gb_to_rev');

    // Magnetic mate snapping pulls moving part flush onto target top face
    const basePart: PlacedPart = {
      instanceId: 'base',
      partId: 'gb_1120_18hole',
      name: 'Rail',
      slot: 'chassis',
      position: { x: 0, y: 0.048, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    };
    const moving: PlacedPart = {
      instanceId: 'top',
      partId: 'gb_turret_ring_360', // height 0.056 -> half 0.028; target top is 0.048+0.024=0.072 -> flush y=0.100
      name: 'Turret',
      slot: 'turret',
      position: { x: 0.005, y: 0.112, z: 0.004 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    };
    const expectedFlushY =
      basePart.position.y +
      PARTS_BY_ID.gb_1120_18hole.dimensionsM.y / 2 +
      PARTS_BY_ID.gb_turret_ring_360.dimensionsM.y / 2;
    const res = computeMagneticSnap(moving, moving.position, [basePart], 'gobilda_8mm');
    expect(res.snappedToPartId).toBe('base');
    expect(res.position.y).toBeCloseTo(expectedFlushY, 3);
  });

  it('mirrors parts cleanly across X and Z planes', () => {
    const p: PlacedPart = {
      instanceId: 'orig',
      partId: 'gb_yj_312',
      name: 'Left Motor',
      slot: 'chassis',
      position: { x: -0.14, y: 0.06, z: 0.1 },
      rotation: { x: 0, y: 0.5, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    };
    const mx = mirrorPartAcrossAxis(p, 'x');
    expect(mx.position.x).toBeCloseTo(0.14, 5);
    expect(mx.position.z).toBeCloseTo(0.1, 5);
    const mz = mirrorPartAcrossAxis(p, 'z');
    expect(mz.position.z).toBeCloseTo(-0.1, 5);
  });

  it('detects synthetic 14mm cylindrical mounting bore from mesh geometry', () => {
    // Generate 16 vertices around an inward-facing 14mm (r=0.007m) vertical cylinder bore
    const n = 16;
    const positions = new Float32Array(n * 3);
    const normals = new Float32Array(n * 3);
    const r = 0.007;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2;
      positions[i * 3] = Math.cos(ang) * r;
      positions[i * 3 + 1] = 0;
      positions[i * 3 + 2] = Math.sin(ang) * r;
      // Inward radial normal
      normals[i * 3] = -Math.cos(ang);
      normals[i * 3 + 1] = 0;
      normals[i * 3 + 2] = -Math.sin(ang);
    }
    const holes = detectMountingHoles(positions, normals, { x: 0.048, y: 0.048, z: 0.048 });
    const bore = holes.find((h) => h.boreDiameterMm !== undefined);
    expect(bore).toBeDefined();
    expect(bore!.boreDiameterMm!).toBeCloseTo(14.0, 0);
  });

  it('default full loaded robot is 18" legal and has zero false-positive collisions', () => {
    const state = useCadStore.getState();
    expect(state.sizing.isLegal).toBe(true);
    expect(state.collisions).toHaveLength(0);
    expect(state.com.totalMassKg).toBeGreaterThan(4.0);
    expect(state.bom.length).toBeGreaterThan(8);
  });

  it('supports 1-click loadout swap and full undo/redo history in Zustand store', () => {
    const store = useCadStore.getState();
    const initialTurret = store.activeLoadouts.turret;
    const altTurret = SUBSYSTEM_LOADOUTS.find(
      (o) => o.slot === 'turret' && o.id !== initialTurret
    )!;

    store.equipSubsystemLoadout('turret', altTurret.id);
    expect(useCadStore.getState().activeLoadouts.turret).toBe(altTurret.id);
    expect(useCadStore.getState().past.length).toBeGreaterThan(0);

    const countBeforeUndo = useCadStore.getState().parts.length;
    useCadStore.getState().undo();
    expect(useCadStore.getState().future.length).toBeGreaterThan(0);
    useCadStore.getState().redo();
    expect(useCadStore.getState().parts.length).toBe(countBeforeUndo);
  });

  it('all 5 base frames x all subsystem loadout swaps are 18" legal and clash-free', () => {
    const defaultIds = [
      'intake_gb_wide',
      'indexer_4ball_chute',
      'turret_gb_120t',
      'shooter_gb_dual',
      'slides_gb_viper',
      'vision_ll3a_pinpoint',
    ];
    for (const frame of BASE_FRAME_PRESETS) {
      const baseParts: PlacedPart[] = frame.parts.map((p, i) => ({
        ...p,
        instanceId: `b_${i}`,
      }));
      for (const opt of SUBSYSTEM_LOADOUTS) {
        const chosen = defaultIds.map((id) => {
          const cur = SUBSYSTEM_LOADOUTS.find((o) => o.id === id)!;
          return cur.slot === opt.slot ? opt.id : id;
        });
        const subParts: PlacedPart[] = chosen.flatMap((id) =>
          (SUBSYSTEM_LOADOUTS.find((o) => o.id === id)?.parts ?? []).map((p, i) => ({
            ...p,
            instanceId: `${id}_${i}`,
          }))
        );
        const all = [...baseParts, ...subParts];
        const sizing = computeSizingCheck(all);
        const clashes = computeCollisions(all);
        expect(sizing.isLegal, `${frame.id} + ${opt.id} exceeded 18"`).toBe(true);
        expect(clashes, `${frame.id} + ${opt.id} had clashes`).toHaveLength(0);
      }
    }
  });

  it('magnetically snaps rotated parts using full Euler XYZ mate transforms', () => {
    const basePart: PlacedPart = {
      instanceId: 'base',
      partId: 'gb_1120_18hole',
      name: 'Rotated Rail',
      slot: 'chassis',
      position: { x: 0, y: 0.1, z: 0 },
      rotation: { x: 0, y: 0, z: Math.PI / 2 }, // local +Y becomes world -X
      scale: { x: 1, y: 1, z: 1 },
    };
    const moving: PlacedPart = {
      instanceId: 'top',
      partId: 'gb_turret_ring_360', // height 0.048
      name: 'Sideways Turret',
      slot: 'turret',
      position: { x: -0.06, y: 0.1, z: 0 },
      rotation: { x: 0, y: 0, z: Math.PI / 2 }, // local -Y becomes world +X
      scale: { x: 1, y: 1, z: 1 },
    };
    const res = computeMagneticSnap(moving, moving.position, [basePart], 'gobilda_8mm');
    expect(res.snappedToPartId).toBe('base');
    expect(res.position.x).toBeCloseTo(-0.048, 3);
    expect(res.position.y).toBeCloseTo(0.1, 3);
  });

  it('coalesces rapid consecutive property/transform edits into a single undo entry and resets color overrides', () => {
    const store = useCadStore.getState();
    const target = store.parts[0];
    const origName = target.name;
    const pastBefore = store.past.length;

    // Simulate rapid typing into Inspector name field with shared coalesceKey
    for (const nextName of ['A', 'AB', 'ABC', 'ABCD', 'Custom Rail']) {
      useCadStore.getState().updatePartProps(target.instanceId, { name: nextName }, `name:${target.instanceId}`);
    }
    expect(useCadStore.getState().past.length).toBe(pastBefore + 1);
    expect(useCadStore.getState().parts.find((p) => p.instanceId === target.instanceId)?.name).toBe('Custom Rail');

    // Single undo restores the original name cleanly
    useCadStore.getState().undo();
    expect(useCadStore.getState().parts.find((p) => p.instanceId === target.instanceId)?.name).toBe(origName);

    // Override color then reset back to undefined via empty string
    useCadStore.getState().updatePartProps(target.instanceId, { colorOverrideHex: '#ff00aa' });
    expect(useCadStore.getState().parts.find((p) => p.instanceId === target.instanceId)?.colorOverrideHex).toBe('#ff00aa');
    useCadStore.getState().updatePartProps(target.instanceId, { colorOverrideHex: '' });
    expect(useCadStore.getState().parts.find((p) => p.instanceId === target.instanceId)?.colorOverrideHex).toBeUndefined();
    useCadStore.getState().undo();
    useCadStore.getState().undo();
  });
});
