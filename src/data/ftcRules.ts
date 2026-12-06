import type { PlacedPart, SizingCheckResult, CenterOfMassResult } from '../types/cad';
import type { HubBudgetStatus } from '../types/electronics';
import { PARTS_BY_ID } from './partsCatalog';
import { MOTOR_SPECS } from './motorSpecs';

export interface InspectionCheckItem {
  id: string;
  ruleCode: string;
  title: string;
  status: 'pass' | 'fail' | 'warn' | 'info';
  detail: string;
}

/**
 * Official FTC 2026–2027 (BIOBUZZ) Robot Inspection Rule Evaluator.
 * References Game Manual Part 1 / BIOBUZZ Competition Manual V1 (R101–R7xx).
 */
export function evaluateFtcInspection(
  parts: PlacedPart[],
  sizing: SizingCheckResult,
  com: CenterOfMassResult,
  budget: HubBudgetStatus
): InspectionCheckItem[] {
  const hasControlHub = parts.some(
    (p) => p.partId === 'rev_control_hub' || p.partId === 'first_systemcore'
  );
  const batteryCount = parts.filter((p) => p.partId === 'ftc_battery_12v').length;

  const checks: InspectionCheckItem[] = [
    {
      id: 'r104_sizing',
      ruleCode: 'R104',
      title: '18" × 18" × 18" Starting Configuration',
      status: sizing.isLegal ? 'pass' : 'fail',
      detail: sizing.isLegal
        ? `Fits legally (${sizing.widthIn.toFixed(2)}" × ${sizing.depthIn.toFixed(2)}" × ${sizing.heightIn.toFixed(2)}").`
        : `Exceeds 18" sizing cube by X:+${sizing.overageIn.x.toFixed(2)}", Y:+${sizing.overageIn.y.toFixed(2)}", Z:+${sizing.overageIn.z.toFixed(2)}".`,
    },
    {
      id: 'r501_motors',
      ruleCode: 'R501',
      title: 'DC Motor Limit (Max 8 FTC-Legal Motors)',
      status: budget.usedMotors <= budget.maxMotors ? 'pass' : 'fail',
      detail: `${budget.usedMotors} / ${budget.maxMotors} DC motors allocated (${budget.mode === 'rev_standard' ? 'Standard FTC Legal' : 'Systemcore Beta'}).`,
    },
    {
      id: 'r503_servos',
      ruleCode: 'R503',
      title: 'Servo / CRServo Limit',
      status: budget.usedServos <= budget.maxServos ? 'pass' : 'fail',
      detail:
        budget.mode === 'rev_standard'
          ? `${budget.usedServos} / ${budget.maxServos} servos (note: recent FTC seasons limit servos to 10–12 max via Control + Expansion Hub).`
          : `${budget.usedServos} / ${budget.maxServos} servos on Systemcore Beta bus.`,
    },
    {
      id: 'r601_battery',
      ruleCode: 'R601',
      title: 'Single 12V NiMH Main Battery Pack',
      status: batteryCount === 1 ? 'pass' : batteryCount === 0 ? 'warn' : 'fail',
      detail:
        batteryCount === 1
          ? '1× REV-31-1302 12V 3000mAh NiMH battery detected. Ensure 20A inline fuse & labeled main power switch.'
          : batteryCount === 0
            ? 'No 12V battery placed in assembly. Add 1× legal 12V NiMH pack (REV-31-1302).'
            : `${batteryCount} main batteries placed! FTC R601 permits strictly ONE 12V main battery.`,
    },
    {
      id: 'r605_hub',
      ruleCode: 'R605',
      title: 'Approved Robot Controller Hub',
      status: hasControlHub ? 'pass' : 'fail',
      detail: hasControlHub
        ? 'Primary controller hub present. Keep power switch & LED status indicator clearly visible to inspectors.'
        : 'Missing Control Hub (REV-31-1595) or Systemcore compute module.',
    },
    {
      id: 'r105_weight',
      ruleCode: 'R103',
      title: 'Robot Mass (No Official FTC Weight Cap)',
      status: com.totalMassLbs > 32 ? 'warn' : 'info',
      detail:
        com.totalMassLbs > 32
          ? `${com.totalMassKg.toFixed(2)} kg (${com.totalMassLbs.toFixed(1)} lb). FTC has NO official weight limit, but >32 lb risks tile damage & heavy NiMH voltage sag.`
          : `${com.totalMassKg.toFixed(2)} kg (${com.totalMassLbs.toFixed(1)} lb). FTC has NO official maximum weight limit; typical competitive bots range 18–30 lb.`,
    },
    {
      id: 'r106_com',
      ruleCode: 'TIP',
      title: 'Center of Mass & Stability Margin',
      status: com.stabilityScore >= 65 ? 'pass' : 'warn',
      detail: `CoM at (${com.positionIn.x.toFixed(2)}", ${com.positionIn.y.toFixed(2)}" high, ${com.positionIn.z.toFixed(2)}"). Stability score: ${com.stabilityScore}/100.`,
    },
    {
      id: 'r204_signage',
      ruleCode: 'R402',
      title: 'Team Numbers & Alliance Markers (Manual Check)',
      status: 'info',
      detail: 'Verify 2.5" tall high-contrast team numbers on 2 opposite sides + removable Red/Blue alliance markers before field inspection.',
    },
  ];

  // Check if any non-FTC custom electronics or excess cameras exist
  if (budget.usedCameras > budget.maxCameras) {
    checks.push({
      id: 'r612_usb',
      ruleCode: 'R612',
      title: 'USB Vision Camera Bus Bandwidth',
      status: 'fail',
      detail: `${budget.usedCameras} / ${budget.maxCameras} USB cameras exceed single Control Hub bandwidth.`,
    });
  }

  return checks;
}

/**
 * FTC Engineering Mechanism Calculators (exact physics formulas, no guesswork).
 */
export function calcDrivetrainPerformance(params: {
  motorSpecId: string;
  wheelDiameterMm: number;
  externalGearRatio: number; // output / input (e.g., 1.0 direct, 0.5 overdrive, 2.0 reduction)
  robotMassKg: number;
  motorCount: number;
  driveType: 'mecanum' | 'tank_6wd' | 'swerve';
}) {
  const spec = MOTOR_SPECS[params.motorSpecId] ?? MOTOR_SPECS.gobilda_312;
  const effRpm = spec.freeSpeedRpm / Math.max(0.1, params.externalGearRatio);
  const wheelCircM = Math.PI * (params.wheelDiameterMm / 1000);
  const freeSpeedMps = (effRpm / 60) * wheelCircM;
  const freeSpeedFtPerSec = freeSpeedMps * 3.28084;
  const strafeSpeedFtPerSec =
    params.driveType === 'mecanum'
      ? freeSpeedFtPerSec * 0.82
      : params.driveType === 'swerve'
        ? freeSpeedFtPerSec
        : 0;

  const wheelRadiusM = (params.wheelDiameterMm / 1000) / 2;
  const totalStallTorqueNm = spec.stallTorqueNm * params.externalGearRatio * params.motorCount * 0.85;
  const pushForceN = totalStallTorqueNm / Math.max(0.01, wheelRadiusM);
  const maxTractionN = params.robotMassKg * 9.81 * (params.driveType === 'mecanum' ? 0.65 : 0.95);
  const effectivePushN = Math.min(pushForceN, maxTractionN);
  const peakAccelMps2 = effectivePushN / Math.max(1, params.robotMassKg);
  const peakCurrentA = spec.stallCurrentA * params.motorCount;

  return {
    wheelRpm: effRpm,
    freeSpeedMps,
    freeSpeedFtPerSec,
    strafeSpeedFtPerSec,
    pushForceN,
    effectivePushN,
    peakAccelMps2,
    peakCurrentA,
    tractionLimited: pushForceN > maxTractionN,
  };
}

export function calcBeltCenterDistance(params: {
  beltPitchMm: number; // e.g., 5mm HTD or 3mm HTD
  beltTeeth: number;
  pulley1Teeth: number;
  pulley2Teeth: number;
}) {
  const L = params.beltTeeth * params.beltPitchMm;
  const p = params.beltPitchMm;
  const N1 = Math.max(params.pulley1Teeth, params.pulley2Teeth);
  const N2 = Math.min(params.pulley1Teeth, params.pulley2Teeth);
  const b = 2 * L - p * (N1 + N2);
  const disc = b * b - 8 * Math.pow((N1 - N2) * p / Math.PI, 2);
  if (disc < 0) {
    return { valid: false, centerDistanceMm: 0, centerDistanceIn: 0, ratio: N1 / Math.max(1, N2) };
  }
  const cMm = (b + Math.sqrt(disc)) / 8;
  return {
    valid: cMm > ((N1 + N2) * p) / (2 * Math.PI),
    centerDistanceMm: cMm,
    centerDistanceIn: cMm / 25.4,
    ratio: N1 / Math.max(1, N2),
  };
}

export function calcBiobuzzShotBallistics(params: {
  flywheelRpm: number;
  wheelDiameterMm: number;
  compressionEfficiency: number; // typically 0.45..0.60 for single/dual flywheel
  launchAngleDeg: number;
  shooterHeightIn: number;
  distanceToHiveIn: number;
}) {
  const surfaceSpeedMps =
    (params.flywheelRpm / 60) * Math.PI * (params.wheelDiameterMm / 1000);
  const exitSpeedMps = surfaceSpeedMps * params.compressionEfficiency;
  const rad = (params.launchAngleDeg * Math.PI) / 180;
  const vx = exitSpeedMps * Math.cos(rad);
  const vy = exitSpeedMps * Math.sin(rad);
  const distM = params.distanceToHiveIn * 0.0254;
  const y0 = params.shooterHeightIn * 0.0254;
  const tAtTarget = vx > 0.1 ? distM / vx : 0;
  const yAtTargetM = y0 + vy * tAtTarget - 0.5 * 9.81 * tAtTarget * tAtTarget;
  const yAtTargetIn = yAtTargetM / 0.0254;
  const apexIn = (y0 + (vy * vy) / (2 * 9.81)) / 0.0254;

  // Official BIOBUZZ HIVE upward cell mouth spans 53.375" .. 65.497"
  const hitsHive = yAtTargetIn >= 53.4 && yAtTargetIn <= 65.5;
  const descentAtTarget = vy - 9.81 * tAtTarget < 0;

  return {
    surfaceSpeedMps,
    exitSpeedMps,
    timeOfFlightS: tAtTarget,
    heightAtTargetIn: yAtTargetIn,
    apexHeightIn: apexIn,
    hitsHive,
    descendingIntoCell: hitsHive && descentAtTarget,
    verdict: hitsHive && descentAtTarget
      ? 'OPTIMAL HIVE ENTRY'
      : hitsHive
        ? 'LOW ARC (RISING)'
        : yAtTargetIn < 53.4
          ? 'SHORT / TOO LOW'
          : 'OVERSHOOTS HIVE',
  };
}

export interface OpenSourceCredit {
  name: string;
  category: '3D / CAD' | 'Physics' | 'BIOBUZZ Field' | 'Java / IDE' | 'UI & Icons';
  license: string;
  url: string;
  usage: string;
  notice?: string;
}

export const OPEN_SOURCE_CREDITS: OpenSourceCredit[] = [
  {
    name: 'Three.js & @react-three/fiber / drei',
    category: '3D / CAD',
    license: 'MIT',
    url: 'https://github.com/mrdoob/three.js',
    usage: 'WebGL2/WebGPU 3D rendering, InstancedMesh, STLExporter, GLTFExporter, GLTFLoader & MeshoptDecoder.',
  },
  {
    name: 'three-bvh-csg & three-mesh-bvh',
    category: '3D / CAD',
    license: 'MIT',
    url: 'https://github.com/gkjohnson/three-bvh-csg',
    usage: 'Real-time BVH-accelerated CSG boolean operations for Part Studio custom 3D printed parts & raycasting.',
  },
  {
    name: 'occt-import-js (OpenCascade Technology)',
    category: '3D / CAD',
    license: 'MIT / LGPL-2.1',
    url: 'https://github.com/kovacsv/occt-import-js',
    usage: 'Browser WASM OpenCascade kernel for importing real .STEP / .STP vendor CAD files in a Web Worker.',
  },
  {
    name: 'Rapier3D (@dimforge/rapier3d-compat)',
    category: 'Physics',
    license: 'Apache-2.0',
    url: 'https://github.com/dimforge/rapier.js',
    usage: 'Fixed 120Hz WASM rigid-body dynamics, revolute joints, Mecanum kinematics, and projectile ballistics.',
  },
  {
    name: 'DSIM BIOBUZZ Field Assets (genius0412/dsim)',
    category: 'BIOBUZZ Field',
    license: 'PolyForm Noncommercial 1.0.0',
    url: 'https://github.com/genius0412/dsim',
    usage: 'Decimated FIRST BIOBUZZ field.glb, perforated 26-hole elements.glb (Pollen & Nectar), and CAD field measurements.',
    notice: 'Required Notice: Copyright 2026 Dohun Kim (https://github.com/genius0412) — PolyForm Noncommercial License 1.0.0.',
  },
  {
    name: 'ftc-biobuzz-sim (caryden / NCSSM FTC 5064, 8569, 22377)',
    category: 'BIOBUZZ Field',
    license: 'MIT',
    url: 'https://github.com/caryden/ftc-biobuzz-sim',
    usage: 'Event Field Setup Guide §12.3 HIVE tipping calibration methodology & AndyMark ball mass research (24.9g / 41.3g).',
  },
  {
    name: 'Monaco Editor',
    category: 'Java / IDE',
    license: 'MIT',
    url: 'https://github.com/microsoft/monaco-editor',
    usage: 'In-browser Java code editor with live FTC SDK autocomplete and compiler diagnostic squiggles.',
  },
  {
    name: 'java-parser (JHipster / Chevrotain)',
    category: 'Java / IDE',
    license: 'Apache-2.0',
    url: 'https://github.com/jhipster/prettier-java',
    usage: 'Full Java 17/21 Concrete Syntax Tree (CST) parser powering real-time syntax validation in the Java IDE.',
  },
  {
    name: 'Radix UI Primitives',
    category: 'UI & Icons',
    license: 'MIT',
    url: 'https://www.radix-ui.com/',
    usage: 'Accessible headless tooltips, dialogs, popovers, and tab primitives.',
  },
  {
    name: 'Motion (Framer Motion)',
    category: 'UI & Icons',
    license: 'MIT',
    url: 'https://motion.dev/',
    usage: 'Spring physics transitions for collapsible floating sidebars, guide modals, and command palette.',
  },
  {
    name: 'Phosphor Icons (@phosphor-icons/react)',
    category: 'UI & Icons',
    license: 'MIT',
    url: 'https://phosphoricons.com/',
    usage: 'Clean engineering-grade iconography across all toolbars, panels, and guides.',
  },
  {
    name: 'Sonner & Zustand + Immer',
    category: 'UI & Icons',
    license: 'MIT',
    url: 'https://github.com/emilkowalski/sonner',
    usage: 'Toast notifications and immutable undo/redo CAD state management.',
  },
];

export function computeCatalogStats() {
  const parts = Object.values(PARTS_BY_ID);
  const vendors = new Set(parts.map((p) => p.vendor));
  return { totalParts: parts.length, totalVendors: vendors.size };
}
