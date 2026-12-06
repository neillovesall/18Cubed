import { describe, expect, it } from 'vitest';
import { BiobuzzPhysicsEngine, PHYSICS_DT } from '../rapierEngine';
import {
  buildAutoHardwareMap,
  computeLynxLoopTimeMs,
  solveBatteryVoltage,
  solveMotorDynamics,
} from '../hardwareSim';
import { computeLimelight3A, LimelightLatencyBuffer } from '../sensors';
import { computeDynamicAprilTags, HIVE_SPEC } from '../../../data/biobuzzField';
import { BASE_FRAME_PRESETS } from '../../../data/starterLoadouts';
import type { PlacedPart } from '../../../types/cad';
import type { RobotControlInput } from '../../../types/simulation';

const NEUTRAL_CTRL: RobotControlInput = {
  forward: 0,
  strafe: 0,
  turn: 0,
  turretPower: 0,
  slidesPower: 0,
  intakeActive: false,
  indexerPower: 0,
  flywheelTargetRpm: 0,
  fireRequested: false,
  fieldCentric: false,
};

describe('Hardware Simulation, Auto-Wiring & Virtual Sensors', () => {
  it('auto-wires motors, servos, camera & odometry and enforces REV vs Systemcore budgets', () => {
    const base = BASE_FRAME_PRESETS[0];
    const parts: PlacedPart[] = [
      ...base.parts.map((p, i) => ({ ...p, instanceId: `b_${i}` })),
      // Add 5 extra motors to exceed REV 8-motor legal limit (4 drive + 5 = 9 motors)
      ...Array.from({ length: 5 }, (_, i) => ({
        instanceId: `extra_${i}`,
        partId: 'gb_yj_312',
        name: `auxMotor${i}`,
        slot: 'custom' as const,
        position: { x: 0, y: 0.2, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
      })),
    ];

    const revHw = buildAutoHardwareMap(parts, 'rev_standard');
    expect(revHw.budget.usedMotors).toBe(9);
    expect(revHw.budget.isLegal).toBe(false);

    const scHw = buildAutoHardwareMap(parts, 'systemcore_beta');
    expect(scHw.budget.usedMotors).toBe(9);
    expect(scHw.budget.isLegal).toBe(true);

    // Verify Swerve pods emit distinct canonical drive motor & steer servo names
    const swerveBase = BASE_FRAME_PRESETS.find((b) => b.id === 'systemcore_swerve_beta')!;
    const swerveParts: PlacedPart[] = swerveBase.parts.map((p, i) => ({
      ...p,
      instanceId: `sw_${i}`,
    }));
    const swerveHw = buildAutoHardwareMap(swerveParts, 'systemcore_beta');
    const names = swerveHw.entries.map((e) => e.deviceName);
    expect(names).toContain('frontLeft');
    expect(names).toContain('frontLeftSteer');
    expect(swerveHw.budget.isLegal).toBe(true);
  });

  it('models DC motor torque curves, battery voltage sag, and LynxModule bulk loop latency', () => {
    const stalled = solveMotorDynamics('gobilda_312', 1.0, 0, 12.0);
    const freeSpin = solveMotorDynamics('gobilda_312', 1.0, 310, 12.0);
    expect(stalled.torqueNm).toBeGreaterThan(2.0);
    expect(stalled.currentA).toBeGreaterThan(freeSpin.currentA * 3);

    const idleV = solveBatteryVoltage(13.6, 1.0, true);
    const loadV = solveBatteryVoltage(13.6, 26.0, true);
    expect(loadV).toBeLessThan(idleV - 1.5);
    expect(loadV).toBeGreaterThan(10.5);

    expect(computeLynxLoopTimeMs('MANUAL', true, 'rev_standard')).toBeLessThan(
      computeLynxLoopTimeMs('AUTO', true, 'rev_standard')
    );
    expect(computeLynxLoopTimeMs('AUTO', true, 'rev_standard')).toBeLessThan(
      computeLynxLoopTimeMs('OFF', true, 'rev_standard')
    );
  });

  it('Limelight 3A detects official BIOBUZZ AprilTags (#30-45), enforces 54.5°×42° right-handed FOV, and delays observations', () => {
    // Robot at (-0.44, 0, 1.35) facing Rear -Z (yaw=Math.PI) directly in front of Red Audience Cell Tags #34-37 (z=0.42, y=1.24).
    // Blue Tag #38 (x=+0.20) sits at tx≈+30.6° > 27.25° half-HFOV so it MUST be rejected by exact 54.5° FOV!
    const cal = { mountHeightM: 0.34, mountPitchDeg: 38, mountForwardM: 0.12 };
    const ll = computeLimelight3A(-0.44, 0, 1.35, Math.PI, 0, [], 25, false, cal);
    expect(ll.valid).toBe(true);
    expect(ll.botPoseValid).toBe(true);
    expect(ll.tagId).toBeGreaterThanOrEqual(34);
    expect(ll.tagId).toBeLessThanOrEqual(37);
    expect(Math.abs(ll.tx)).toBeLessThan(12.0);

    // Right-handed tx sign check: shift robot LEFT (-X = -0.68) so Red Cluster (-0.44..-0.20) sits to camera RIGHT => tx > 0!
    const llRight = computeLimelight3A(-0.68, 0, 1.55, Math.PI, 0, [], 25, false, cal);
    expect(llRight.valid).toBe(true);
    expect(llRight.tagId).toBeGreaterThanOrEqual(34);
    expect(llRight.tagId).toBeLessThanOrEqual(37);
    expect(llRight.tx).toBeGreaterThan(8.0);

    // Strict 54.5° H-FOV boundary check: turn camera 38° away from tag cluster (> 27.25° half-FOV) -> must reject!
    const llOutOfFov = computeLimelight3A(-0.44, 0, 1.35, Math.PI + (42 * Math.PI) / 180, 0, [], 25, false, cal);
    expect(llOutOfFov.valid).toBe(false);
    expect(llOutOfFov.botPoseValid).toBe(false);

    // Facing AWAY from all HIVE tags (yaw = 0 toward Audience wall): no lock & honest botPoseValid=false
    const llAway = computeLimelight3A(-0.44, 0, 1.35, 0, 0, [], 25, false, cal);
    expect(llAway.valid).toBe(false);
    expect(llAway.botPoseValid).toBe(false);
    expect(llAway.tagId).toBe(-1);

    // Latency buffer delays observations accurately
    const buf = new LimelightLatencyBuffer();
    const first = buf.push(0, 25, { ...ll, tx: 10 });
    const delayed = buf.push(10, 25, { ...ll, tx: -5 });
    const arrived = buf.push(36, 25, { ...ll, tx: -5 });
    expect(first.tx).toBe(10);
    expect(delayed.tx).toBe(10);
    expect(arrived.tx).toBe(-5);
  });
});

describe('120Hz Rapier3D BIOBUZZ Field Physics Engine', () => {
  it('spawns 40 Pollen + 16 Nectar, drives Mecanum vs 6WD Tank, fires projectiles, and tips HIVE for +20 pts', async () => {
    const engine = new BiobuzzPhysicsEngine();
    await engine.init({
      driveType: 'mecanum',
      robotMassKg: 11.5,
      hasTurret: true,
      hasShooter: true,
      hasSlides: true,
      hasIntake: true,
    });

    const initialPieces = engine.getGamePieces();
    expect(initialPieces).toHaveLength(56); // 40 pollen + 8 red nectar + 8 blue nectar
    // Match score MUST start cleanly at 0-0 before any robot scores!
    engine.stepFixed(PHYSICS_DT, NEUTRAL_CTRL);
    const initScore = engine.getScore();
    expect(initScore.redTotal).toBe(0);
    expect(initScore.blueTotal).toBe(0);

    const startFrame = engine.getLiveFrame();
    expect(startFrame.heldPieceIds).toHaveLength(2); // 2 preloaded pieces

    // Drive forward (-Z Rear) + strafe right (+X Blue) on Mecanum from starting yaw=Math.PI for 0.5s (60 ticks)
    const x0 = startFrame.robotX;
    const z0 = startFrame.robotZ;
    for (let i = 0; i < 60; i++) {
      engine.stepFixed(PHYSICS_DT, {
        ...NEUTRAL_CTRL,
        forward: 0.9,
        strafe: 0.7,
      });
    }
    const afterDrive = engine.getLiveFrame();
    expect(afterDrive.robotZ).toBeLessThan(z0 - 0.25);
    expect(afterDrive.robotX).toBeGreaterThan(x0 + 0.12);

    // Spin up flywheel and fire a held Pollen piece
    for (let i = 0; i < 90; i++) {
      engine.stepFixed(PHYSICS_DT, {
        ...NEUTRAL_CTRL,
        flywheelTargetRpm: 3900,
        fireRequested: i > 65,
      });
    }
    const afterShot = engine.getLiveFrame();
    expect(afterShot.flywheelRpm).toBeGreaterThan(1500);
    expect(afterShot.heldPieceIds.length).toBeLessThan(2);

    // Tip center HIVE beam with torque impulse and confirm +20 pts awarded
    engine.nudgeHive(2.5);
    for (let i = 0; i < 45; i++) {
      engine.stepFixed(PHYSICS_DT, NEUTRAL_CTRL);
    }
    const afterHive = engine.getLiveFrame();
    expect(Math.abs(afterHive.hive.tiltRad)).toBeGreaterThan(0.14);
    const score = engine.getScore();
    expect(score.redHiveTip === 20 || score.blueHiveTip === 20).toBe(true);

    // Verify 6WD Tank rejects lateral strafing
    engine.applyRobotConfig({ driveType: 'tank_6wd' });
    engine.setRobotPose(0, -1.0, 0);
    for (let i = 0; i < 40; i++) {
      engine.stepFixed(PHYSICS_DT, { ...NEUTRAL_CTRL, strafe: 1.0 });
    }
    expect(Math.abs(engine.getLiveFrame().robotX)).toBeLessThan(0.03);

    engine.dispose();
  });

  it('waits for flywheel spin-up (>= 88% target RPM) before launching held pieces', async () => {
    const engine = new BiobuzzPhysicsEngine();
    await engine.init({
      driveType: 'mecanum',
      robotMassKg: 11.4,
      hasTurret: true,
      hasShooter: true,
      hasSlides: true,
      hasIntake: true,
    });
    for (let i = 0; i < 24; i++) {
      engine.stepFixed(PHYSICS_DT, { ...NEUTRAL_CTRL, flywheelTargetRpm: 1200 });
    }
    let rpmAtFirstShot = 0;
    let prevHeld = engine.getLiveFrame().heldPieceIds.length;
    for (let i = 0; i < 120; i++) {
      const beforeRpm = engine.getLiveFrame().flywheelRpm;
      engine.stepFixed(PHYSICS_DT, {
        ...NEUTRAL_CTRL,
        flywheelTargetRpm: 3950,
        fireRequested: true,
      });
      const nowHeld = engine.getLiveFrame().heldPieceIds.length;
      if (nowHeld < prevHeld && rpmAtFirstShot === 0) {
        rpmAtFirstShot = beforeRpm;
      }
      prevHeld = nowHeld;
    }
    engine.dispose();
    expect(rpmAtFirstShot).toBeGreaterThan(3400);
  });

  it('dynamically moves AprilTags 30-45 with pivoting HIVE trays and respects mountHeightM calibration', () => {
    const restTags = computeDynamicAprilTags(-HIVE_SPEC.restTiltRad, HIVE_SPEC.restTiltRad);
    const tippedRedTags = computeDynamicAprilTags(HIVE_SPEC.restTiltRad, HIVE_SPEC.restTiltRad);

    const restRedAud = restTags.find((t) => t.id === 34)!;
    const tippedRedAud = tippedRedTags.find((t) => t.id === 34)!;
    const tippedRedRear = tippedRedTags.find((t) => t.id === 30)!;

    // At rest (-30 deg), Red Audience cell (#34) sits elevated (~1.27m); once tipped (+30 deg), it drops & Rear (#30) rises!
    expect(restRedAud.y).toBeGreaterThan(1.2);
    expect(tippedRedAud.y).toBeLessThan(restRedAud.y - 0.25);
    expect(tippedRedRear.y).toBeGreaterThan(1.2);

    // Changing mountHeightM calibration directly shifts Limelight 3A ty reading
    const lowCam = computeLimelight3A(-0.44, 0, 1.35, Math.PI, 0, [], 0, false, {
      mountHeightM: 0.24,
      mountPitchDeg: 35,
      mountForwardM: 0.12,
    });
    const highCam = computeLimelight3A(-0.44, 0, 1.35, Math.PI, 0, [], 0, false, {
      mountHeightM: 0.44,
      mountPitchDeg: 35,
      mountForwardM: 0.12,
    });
    expect(lowCam.valid).toBe(true);
    expect(highCam.valid).toBe(true);
    expect(lowCam.ty).toBeGreaterThan(highCam.ty + 4.0);
  });

  it('modulates 120Hz flywheel spin-up using live PidTunerPanel gains and reuses piece snapshot buffer', async () => {
    const lowEngine = new BiobuzzPhysicsEngine();
    const highEngine = new BiobuzzPhysicsEngine();
    const baseGains = {
      flywheel: { kP: 0.0001, kI: 0, kD: 0, kF: 0.00004, setpoint: 3900 },
      turret: { kP: 0.022, kI: 0.002, kD: 0.0022, kF: 0.04, setpoint: 90 },
      slides: { kP: 0.11, kI: 0.005, kD: 0.009, kF: 0.12, setpoint: 22 },
      heading: { kP: 0.018, kI: 0.001, kD: 0.0024, kF: 0.05, setpoint: 90 },
    };
    const highGains = {
      ...baseGains,
      flywheel: { kP: 0.0012, kI: 0, kD: 0, kF: 0.00024, setpoint: 3900 },
    };

    await lowEngine.init({ pidGains: baseGains });
    await highEngine.init({ pidGains: highGains });

    const snapA = lowEngine.getGamePieces();
    const snapB = lowEngine.getGamePieces();
    expect(snapA).toBe(snapB); // pre-allocated snapshot buffer reused across frames

    for (let i = 0; i < 40; i++) {
      lowEngine.stepFixed(PHYSICS_DT, { ...NEUTRAL_CTRL, flywheelTargetRpm: 3900 });
      highEngine.stepFixed(PHYSICS_DT, { ...NEUTRAL_CTRL, flywheelTargetRpm: 3900 });
    }

    const lowRpm = lowEngine.getLiveFrame().flywheelRpm;
    const highRpm = highEngine.getLiveFrame().flywheelRpm;
    lowEngine.dispose();
    highEngine.dispose();

    // Higher kP/kF gains MUST visibly accelerate flywheel spin-up compared to low gains
    expect(highRpm).toBeGreaterThan(lowRpm + 250);
  });
});
