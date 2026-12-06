import { describe, expect, it } from 'vitest';
import {
  PID_MECHANISM_SPECS,
  simulatePidStepResponse,
  generatePidJavaSnippet,
  type PidMechanismId,
} from '../pidTuner';
import {
  evaluateFtcInspection,
  calcDrivetrainPerformance,
  calcBeltCenterDistance,
  calcBiobuzzShotBallistics,
  OPEN_SOURCE_CREDITS,
} from '../../../data/ftcRules';
import { useCadStore } from '../../../store/useCadStore';
import { useUiStore } from '../../../store/useUiStore';
import { buildAutoHardwareMap } from '../hardwareSim';

describe('FTC PID / PIDF & Feedforward Step-Response Simulator', () => {
  it('simulates all 4 FTC mechanisms with valid rise/settling metrics and Java code export', () => {
    const ids: PidMechanismId[] = ['flywheel', 'turret', 'slides', 'heading'];
    for (const id of ids) {
      const spec = PID_MECHANISM_SPECS[id];
      const res = simulatePidStepResponse(id, spec.defaultGains);
      expect(res.points.length).toBeGreaterThan(100);
      expect(res.riseTimeMs, `${id} failed to reach 90% setpoint`).not.toBeNull();
      expect(res.overshootPct).toBeLessThan(35);
      const snippet = generatePidJavaSnippet(id, spec.defaultGains);
      expect(snippet.length).toBeGreaterThan(40);
    }
  });

  it('flywheel kF feedforward drastically reduces steady-state RPM droop compared to pure P', () => {
    const base = PID_MECHANISM_SPECS.flywheel.defaultGains;
    const withFf = simulatePidStepResponse('flywheel', base);
    const noFfNoI = simulatePidStepResponse('flywheel', { ...base, kI: 0, kF: 0 });
    expect(Math.abs(withFf.steadyStateError)).toBeLessThan(Math.abs(noFfNoI.steadyStateError) * 0.25);
  });

  it('elevator slides kG gravity feedforward reduces gravity droop', () => {
    const base = PID_MECHANISM_SPECS.slides.defaultGains;
    const withKg = simulatePidStepResponse('slides', { ...base, kI: 0 });
    const noKg = simulatePidStepResponse('slides', { ...base, kI: 0, kF: 0 });
    expect(Math.abs(withKg.steadyStateError)).toBeLessThan(Math.abs(noKg.steadyStateError));
  });
});

describe('Official FTC 2026-2027 Inspection Rules & Mechanism Calculators', () => {
  it('evaluates default robot as inspection-passing with R103 confirming no weight limit', () => {
    const cad = useCadStore.getState();
    const { budget } = buildAutoHardwareMap(cad.parts, 'rev_standard');
    const checks = evaluateFtcInspection(cad.parts, cad.sizing, cad.com, budget);
    const failed = checks.filter((c) => c.status === 'fail');
    expect(failed, `Unexpected failed checks: ${JSON.stringify(failed)}`).toHaveLength(0);
    const weightRule = checks.find((c) => c.ruleCode === 'R103');
    expect(weightRule?.detail).toContain('NO official');
  });

  it('computes physically accurate drivetrain, HTD belt C2C, and BIOBUZZ HIVE ballistics', () => {
    const drive = calcDrivetrainPerformance({
      motorSpecId: 'gobilda_312',
      wheelDiameterMm: 100,
      externalGearRatio: 1.0,
      robotMassKg: 11.5,
      motorCount: 4,
      driveType: 'mecanum',
    });
    // 312 RPM * pi * 0.1m / 60 = 1.634 m/s = 5.36 ft/s
    expect(drive.freeSpeedMps).toBeCloseTo(1.634, 2);
    expect(drive.strafeSpeedFtPerSec).toBeLessThan(drive.freeSpeedFtPerSec);

    // 5mm HTD belt, 80T belt with two 20T pulleys -> C = (80*5 - 20*5*2)/2 = 150mm exact!
    const belt = calcBeltCenterDistance({
      beltPitchMm: 5,
      beltTeeth: 80,
      pulley1Teeth: 20,
      pulley2Teeth: 20,
    });
    expect(belt.valid).toBe(true);
    expect(belt.centerDistanceMm).toBeCloseTo(150, 1);

    // High-arc BIOBUZZ shot targeting 53.4"-65.5" HIVE opening from 60" away
    const shot = calcBiobuzzShotBallistics({
      flywheelRpm: 4200,
      wheelDiameterMm: 96,
      compressionEfficiency: 0.48,
      launchAngleDeg: 68,
      shooterHeightIn: 14,
      distanceToHiveIn: 60,
    });
    expect(shot.apexHeightIn).toBeGreaterThan(60);
    expect(shot.timeOfFlightS).toBeGreaterThan(0.2);
  });

  it('includes complete open-source attributions including PolyForm Noncommercial notice for dsim', () => {
    expect(OPEN_SOURCE_CREDITS.length).toBeGreaterThanOrEqual(10);
    const dsim = OPEN_SOURCE_CREDITS.find((c) => c.name.includes('dsim'));
    expect(dsim).toBeDefined();
    expect(dsim!.license).toContain('PolyForm');
    expect(dsim!.notice).toContain('Dohun Kim');
  });

  it('cycles graphics quality tiers cleanly across High CAD, Balanced, and Performance LOD', () => {
    const ui = useUiStore.getState();
    ui.setGraphicsQuality('high');
    expect(useUiStore.getState().graphicsQuality).toBe('high');
    ui.cycleGraphicsQuality();
    expect(useUiStore.getState().graphicsQuality).toBe('balanced');
    ui.cycleGraphicsQuality();
    expect(useUiStore.getState().graphicsQuality).toBe('performance');
    ui.cycleGraphicsQuality();
    expect(useUiStore.getState().graphicsQuality).toBe('high');
  });
});
