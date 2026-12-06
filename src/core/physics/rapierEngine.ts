import RAPIER from '@dimforge/rapier3d-compat';
import type { DriveType } from '../../types/cad';
import type { HubMode, RealismSettings } from '../../types/electronics';
import type {
  GamePieceSnapshot,
  GamePieceType,
  LimelightCalibration,
  LiveSimFrame,
  RobotControlInput,
  ScoreBreakdown,
  SingleHiveState,
} from '../../types/simulation';
import {
  buildInitialGamePieces,
  FIELD_HALF_M,
  FLOWER_TARGETS,
  GARDEN_ZONES,
  HIVE_SPEC,
  MAX_POSSESSION_PIECES,
  NECTAR_MASS_KG,
  NECTAR_RADIUS_M,
  POLLEN_MASS_KG,
  POLLEN_RADIUS_M,
  SCORE_FLOWER_BOTTOM_NECTAR,
  SCORE_FLOWER_ELEMENT,
  SCORE_GARDEN_ELEMENT,
  SCORE_HIVE_TIP_BONUS,
  WALL_HEIGHT_M,
} from '../../data/biobuzzField';
import {
  computeLynxLoopTimeMs,
  DEFAULT_REALISM_SETTINGS,
  solveBatteryVoltage,
  solveMotorDynamics,
} from './hardwareSim';
import {
  computeLimelight3A,
  DEFAULT_LIMELIGHT_CALIBRATION,
  LimelightLatencyBuffer,
  PinpointOdometrySim,
} from './sensors';
import type { PidGains, PidMechanismId } from './pidTuner';

export const PHYSICS_HZ = 120;
export const PHYSICS_DT = 1 / PHYSICS_HZ;

interface InternalBall {
  id: number;
  type: GamePieceType;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  heldByRobot: boolean;
  scoredZone: GamePieceSnapshot['scoredZone'];
  shootCooldownS: number;
}

interface InternalHive {
  alliance: 'red' | 'blue';
  pivotX: number;
  tiltRad: number;     // -30deg (-0.5236) to +30deg (+0.5236)
  angularVel: number;
  upCell: 'north' | 'south';
  tipCount: number;
  ballsInUpCell: number;
  loadGrams: number;
  tipCooldownS: number;
}

let rapierInitPromise: Promise<void> | null = null;

export function ensureRapierReady(): Promise<void> {
  if (!rapierInitPromise) {
    rapierInitPromise = RAPIER.init();
  }
  return rapierInitPromise;
}

/**
 * 120Hz Fixed-Timestep BIOBUZZ Rapier3D Physics Engine.
 * Matches official FIRST 2026–2027 BIOBUZZ CAD & Competition Manual V1:
 * - Right-handed Y-up meters world (+X Blue/Right, -X Red/Left, -Z Rear, +Z Audience)
 * - Exact interior field span (141.35" / ±1.795m) with perimeter walls & 4 Flowers (F1–F4)
 * - Dual independent bi-stable Alliance HIVE trays (X = ±12.75", Y = 43.95", ±30° snap)
 *   calibrated to Event Field Setup Guide §12.3 (tips at ~192g: 8 Pollen or 3 Nectar + 3 Pollen)
 * - 40 Pollen (71.1mm, 24.9g) + 16 Nectar (91.4mm, 41.3g) dynamic rigid bodies
 * - Right-handed Mecanum / 6WD Tank / Swerve traction kinematics & calibrated Limelight 3A
 */
export class BiobuzzPhysicsEngine {
  private world!: RAPIER.World;
  private robotBody!: RAPIER.RigidBody;
  private balls: InternalBall[] = [];

  private redHive!: InternalHive;
  private blueHive!: InternalHive;

  private driveType: DriveType = 'mecanum';
  private robotMassKg = 11.4;
  private hasTurret = true;
  private hasShooter = true;
  private hasSlides = true;
  private hasIntake = true;
  private hubMode: HubMode = 'rev_standard';
  private realism: RealismSettings = { ...DEFAULT_REALISM_SETTINGS };
  private limelightCal: LimelightCalibration = { ...DEFAULT_LIMELIGHT_CALIBRATION };
  private flowersUnlocked = true;
  private pidGains?: Record<PidMechanismId, PidGains>;

  // Dynamic subsystem states
  private turretYawRad = 0;
  private turretVelRad = 0;
  private slideHeightM = 0;
  private slideVelMps = 0;
  private flywheelRpm = 0;
  private flywheelTargetRpm = 0;
  private intakeSpinRad = 0;
  private wheelSpinRad: [number, number, number, number] = [0, 0, 0, 0];
  private heldBallIds: number[] = [];
  private fireCooldownS = 0;

  // Electrical & encoder state
  private batteryVoltageV = 13.4;
  private totalCurrentA = 1.2;
  private simTimeS = 0;
  private motorTicks: Record<string, number> = {
    frontLeft: 0,
    frontRight: 0,
    backLeft: 0,
    backRight: 0,
    flywheel: 0,
    turret: 0,
    intake: 0,
    slides: 0,
  };
  private motorVelTps: Record<string, number> = {
    frontLeft: 0,
    frontRight: 0,
    backLeft: 0,
    backRight: 0,
    flywheel: 0,
    turret: 0,
    intake: 0,
    slides: 0,
  };
  private motorCurrentA: Record<string, number> = {};

  private limelightBuffer = new LimelightLatencyBuffer();
  private pinpoint = new PinpointOdometrySim();
  private lastScore: ScoreBreakdown = {
    redPollenFlower: 0,
    redPollenGarden: 0,
    redNectar: 0,
    redHiveTip: 0,
    redHiveTipsCount: 0,
    redTotal: 0,
    bluePollenFlower: 0,
    bluePollenGarden: 0,
    blueNectar: 0,
    blueHiveTip: 0,
    blueHiveTipsCount: 0,
    blueTotal: 0,
    flowersUnlocked: true,
  };

  private initialized = false;
  private accumulatorS = 0;
  private pieceSnapshots: GamePieceSnapshot[] = [];

  async init(config?: {
    driveType?: DriveType;
    robotMassKg?: number;
    hasTurret?: boolean;
    hasShooter?: boolean;
    hasSlides?: boolean;
    hasIntake?: boolean;
    hubMode?: HubMode;
    realism?: RealismSettings;
    limelightCal?: LimelightCalibration;
    pidGains?: Record<PidMechanismId, PidGains>;
  }): Promise<void> {
    await ensureRapierReady();
    if (config) {
      this.applyRobotConfig(config);
    }
    this.buildWorld();
    this.initialized = true;
  }

  applyRobotConfig(config: {
    driveType?: DriveType;
    robotMassKg?: number;
    hasTurret?: boolean;
    hasShooter?: boolean;
    hasSlides?: boolean;
    hasIntake?: boolean;
    hubMode?: HubMode;
    realism?: RealismSettings;
    limelightCal?: LimelightCalibration;
    flowersUnlocked?: boolean;
    pidGains?: Record<PidMechanismId, PidGains>;
  }): void {
    if (config.driveType !== undefined) this.driveType = config.driveType;
    if (config.robotMassKg !== undefined) this.robotMassKg = Math.max(4.5, Math.min(22, config.robotMassKg));
    if (config.hasTurret !== undefined) this.hasTurret = config.hasTurret;
    if (config.hasShooter !== undefined) this.hasShooter = config.hasShooter;
    if (config.hasSlides !== undefined) this.hasSlides = config.hasSlides;
    if (config.hasIntake !== undefined) this.hasIntake = config.hasIntake;
    if (config.hubMode !== undefined) this.hubMode = config.hubMode;
    if (config.realism !== undefined) this.realism = { ...config.realism };
    if (config.limelightCal !== undefined) this.limelightCal = { ...config.limelightCal };
    if (config.flowersUnlocked !== undefined) this.flowersUnlocked = config.flowersUnlocked;
    if (config.pidGains !== undefined) this.pidGains = config.pidGains;
  }

  private buildWorld(): void {
    if (this.world) {
      this.world.free();
    }
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.integrationParameters.dt = PHYSICS_DT;

    // 1. Regulation FTC Foam Carpet Floor
    const floorBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(FIELD_HALF_M + 0.25, 0.05, FIELD_HALF_M + 0.25)
        .setTranslation(0, -0.05, 0)
        .setFriction(0.75)
        .setRestitution(0.25),
      floorBody
    );

    // 2. Perimeter Polycarbonate Walls (exact CAD inner face ±70.674 in = ±1.795m)
    const wallT = 0.04;
    const wallSpecs = [
      { x: 0, z: FIELD_HALF_M + wallT / 2, hx: FIELD_HALF_M + wallT, hz: wallT / 2 },
      { x: 0, z: -FIELD_HALF_M - wallT / 2, hx: FIELD_HALF_M + wallT, hz: wallT / 2 },
      { x: FIELD_HALF_M + wallT / 2, z: 0, hx: wallT / 2, hz: FIELD_HALF_M + wallT },
      { x: -FIELD_HALF_M - wallT / 2, z: 0, hx: wallT / 2, hz: FIELD_HALF_M + wallT },
    ];
    for (const w of wallSpecs) {
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(w.hx, WALL_HEIGHT_M / 2, w.hz)
          .setTranslation(w.x, WALL_HEIGHT_M / 2, w.z)
          .setRestitution(0.45)
          .setFriction(0.35),
        floorBody
      );
    }

    // 3. Central HIVE A-Frame Feet Colliders (X = ±23.75 in = ±0.603m, spanning Z = ±19.47 in = ±0.495m)
    // Leaves central tunnel clear beneath the HIVE trays (lowest rib sits at 30.65 in high!).
    const footX = 23.74 * 0.0254;
    const footHalfZ = 19.47 * 0.0254;
    for (const side of [-1, 1]) {
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.028, 0.028, footHalfZ)
          .setTranslation(side * footX, 0.028, 0)
          .setFriction(0.45),
        floorBody
      );
      // A-Frame upright posts at front & rear ends of foot bar
      for (const zSign of [-1, 1]) {
        this.world.createCollider(
          RAPIER.ColliderDesc.cuboid(0.022, 0.56, 0.022)
            .setTranslation(side * footX, 0.56, zSign * (footHalfZ - 0.03))
            .setFriction(0.4),
          floorBody
        );
      }
    }

    // Dual Bi-Stable Alliance HIVE States (Red starts South-up -30°, Blue starts North-up +30°)
    this.redHive = {
      alliance: 'red',
      pivotX: -HIVE_SPEC.pivotXOffsetM,
      tiltRad: -HIVE_SPEC.restTiltRad,
      angularVel: 0,
      upCell: 'south',
      tipCount: 0,
      ballsInUpCell: 0,
      loadGrams: 0,
      tipCooldownS: 0,
    };
    this.blueHive = {
      alliance: 'blue',
      pivotX: HIVE_SPEC.pivotXOffsetM,
      tiltRad: HIVE_SPEC.restTiltRad,
      angularVel: 0,
      upCell: 'north',
      tipCount: 0,
      ballsInUpCell: 0,
      loadGrams: 0,
      tipCooldownS: 0,
    };

    // 4. Four Official BIOBUZZ FLOWERS (F1–F4 around perimeter walls)
    // Use low base pedestal collider so robot chassis cannot clip through base while
    // allowing balls to drop cleanly into the open Flower mouth (5.25"..21.40" high)!
    for (const fl of FLOWER_TARGETS) {
      this.world.createCollider(
        RAPIER.ColliderDesc.cylinder(0.055, 0.055)
          .setTranslation(fl.x, 0.055, fl.z)
          .setFriction(0.45),
        floorBody
      );
    }

    // 5. Robot Chassis Rigid Body (starts on Red Side facing Rear -Z, yaw = Math.PI)
    // At yaw = Math.PI: fwd = (0, 0, -1) toward Rear, right = (+1, 0, 0) toward Blue!
    this.robotBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(-1.12, 0.12, 1.12)
        .setRotation({ x: 0, y: 1, z: 0, w: 0 }) // yaw = Math.PI
        .setLinearDamping(1.2)
        .setAngularDamping(2.8)
        .lockRotations()
    );
    this.robotBody.setEnabledRotations(false, true, false, true);

    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.205, 0.115, 0.215)
        .setMass(this.robotMassKg)
        .setFriction(0.18)
        .setRestitution(0.12),
      this.robotBody
    );

    // 6. Spawn 40 Pollen (24.9g) + 16 Nectar (41.3g) Game Pieces
    this.balls = [];
    const spawns = buildInitialGamePieces();
    for (const sp of spawns) {
      const isPollen = sp.type === 'pollen';
      const radius = isPollen ? POLLEN_RADIUS_M : NECTAR_RADIUS_M;
      const mass = isPollen ? POLLEN_MASS_KG : NECTAR_MASS_KG;
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(sp.x, sp.y, sp.z)
          .setLinearDamping(0.45)
          .setAngularDamping(0.6)
          .setCcdEnabled(true)
      );
      const collider = this.world.createCollider(
        RAPIER.ColliderDesc.ball(radius)
          .setMass(mass)
          .setRestitution(isPollen ? 0.54 : 0.44)
          .setFriction(0.55),
        body
      );
      this.balls.push({
        id: sp.id,
        type: sp.type,
        body,
        collider,
        heldByRobot: false,
        scoredZone: 'none',
        shootCooldownS: 0,
      });
    }

    // Reset internal subsystem state
    this.turretYawRad = 0;
    this.turretVelRad = 0;
    this.slideHeightM = 0;
    this.slideVelMps = 0;
    this.flywheelRpm = 0;
    this.flywheelTargetRpm = 0;
    this.intakeSpinRad = 0;
    this.wheelSpinRad = [0, 0, 0, 0];
    this.heldBallIds = [];
    this.fireCooldownS = 0;
    this.simTimeS = 0;
    this.batteryVoltageV = this.realism.nominalBatteryV;
    this.totalCurrentA = 1.2;
    this.limelightBuffer.reset();
    this.pinpoint.reset(-1.12, 1.12, Math.PI);
    for (const k of Object.keys(this.motorTicks)) {
      this.motorTicks[k] = 0;
      this.motorVelTps[k] = 0;
    }

    // Preload 2 Pollen pieces inside robot for immediate HIVE shooting test
    this.preloadPiecesIntoRobot(2);

    // Pre-allocate reusable snapshot buffer (eliminates 112 per-frame object allocations)
    this.pieceSnapshots = this.balls.map((b) => ({
      id: b.id,
      type: b.type,
      x: 0,
      y: 0,
      z: 0,
      qx: 0,
      qy: 0,
      qz: 0,
      qw: 1,
      heldByRobot: b.heldByRobot,
      scoredZone: b.scoredZone,
    }));
  }

  private preloadPiecesIntoRobot(count: number): void {
    const pollenBalls = this.balls.filter((b) => b.type === 'pollen' && !b.heldByRobot);
    for (let i = 0; i < Math.min(count, pollenBalls.length, MAX_POSSESSION_PIECES); i++) {
      this.captureBall(pollenBalls[i]);
    }
  }

  private captureBall(ball: InternalBall): void {
    if (ball.heldByRobot || this.heldBallIds.length >= MAX_POSSESSION_PIECES) return;
    ball.heldByRobot = true;
    ball.scoredZone = 'none';
    ball.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
    ball.collider.setSensor(true);
    this.heldBallIds.push(ball.id);
  }

  reset(): void {
    if (!this.initialized) return;
    this.buildWorld();
  }

  setRobotPose(worldX: number, worldZ: number, yawRad: number): void {
    if (!this.initialized) return;
    this.robotBody.setTranslation({ x: worldX, y: 0.12, z: worldZ }, true);
    this.robotBody.setRotation({ x: 0, y: Math.sin(yawRad / 2), z: 0, w: Math.cos(yawRad / 2) }, true);
    this.robotBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.robotBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.pinpoint.reset(worldX, worldZ, yawRad);
  }

  step(frameDtSeconds: number, control: RobotControlInput): void {
    if (!this.initialized) return;
    const clampedDt = Math.min(0.05, Math.max(0, frameDtSeconds));
    this.accumulatorS += clampedDt;

    let substeps = 0;
    while (this.accumulatorS >= PHYSICS_DT && substeps < 6) {
      this.stepFixed(PHYSICS_DT, control);
      this.accumulatorS -= PHYSICS_DT;
      substeps++;
    }
  }

  stepFixed(dt: number, control: RobotControlInput): void {
    if (!this.initialized) return;
    this.simTimeS += dt;
    if (this.fireCooldownS > 0) this.fireCooldownS -= dt;

    // Current robot pose & velocity (true right-handed Y-up basis!)
    const pos = this.robotBody.translation();
    const rot = this.robotBody.rotation();
    const yaw = Math.atan2(2 * (rot.w * rot.y + rot.x * rot.z), 1 - 2 * (rot.y * rot.y + rot.z * rot.z));
    const linvel = this.robotBody.linvel();
    const angvel = this.robotBody.angvel();

    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    // Exact right-handed RIGHT vector = fwd × (0, 1, 0) = (-cos(yaw), 0, sin(yaw))
    const rightX = -Math.cos(yaw);
    const rightZ = Math.sin(yaw);

    const localFwdVel = linvel.x * fwdX + linvel.z * fwdZ;
    const localStrafeVel = linvel.x * rightX + linvel.z * rightZ;

    // Convert field-centric input (Audience view: W -> -Z Rear, D -> +X Blue Right) to robot-local commands
    let cmdFwd = control.forward;
    let cmdStrafe = control.strafe;
    const cmdTurn = control.turn;

    if (control.fieldCentric) {
      const worldDesX = control.strafe;
      const worldDesZ = -control.forward;
      cmdFwd = worldDesX * fwdX + worldDesZ * fwdZ;
      cmdStrafe = worldDesX * rightX + worldDesZ * rightZ;
    }

    if (this.driveType === 'tank_6wd') {
      cmdStrafe = 0;
    }

    // Wheel power kinematics
    const denom = Math.max(1, Math.abs(cmdFwd) + Math.abs(cmdStrafe) + Math.abs(cmdTurn));
    const pFL = (cmdFwd + cmdStrafe + cmdTurn) / denom;
    const pFR = (cmdFwd - cmdStrafe - cmdTurn) / denom;
    const pBL = (cmdFwd - cmdStrafe + cmdTurn) / denom;
    const pBR = (cmdFwd + cmdStrafe - cmdTurn) / denom;

    const driveMotorSpecId = this.driveType === 'swerve' ? 'swyft_drive' : 'gobilda_312';
    const wheelRadiusM = 0.050; // 100mm goBILDA 3606 Mecanum
    const wheelRpmFromVel = (v: number) => (v / (2 * Math.PI * wheelRadiusM)) * 60;
    const mFL = solveMotorDynamics(driveMotorSpecId, pFL, wheelRpmFromVel(localFwdVel + localStrafeVel), this.batteryVoltageV);
    const mFR = solveMotorDynamics(driveMotorSpecId, pFR, wheelRpmFromVel(localFwdVel - localStrafeVel), this.batteryVoltageV);
    const mBL = solveMotorDynamics(driveMotorSpecId, pBL, wheelRpmFromVel(localFwdVel - localStrafeVel), this.batteryVoltageV);
    const mBR = solveMotorDynamics(driveMotorSpecId, pBR, wheelRpmFromVel(localFwdVel + localStrafeVel), this.batteryVoltageV);

    const voltageScale = this.batteryVoltageV / 12.6;
    const maxForwardMps = (this.driveType === 'swerve' ? 2.6 : this.driveType === 'tank_6wd' ? 2.38 : 2.18) * voltageScale;
    const maxStrafeMps = (this.driveType === 'swerve' ? 2.6 : this.driveType === 'mecanum' ? 1.75 : 0.0) * voltageScale;
    const maxOmegaRad = (this.driveType === 'swerve' ? 5.8 : 4.9) * voltageScale;

    const targetLocalFwd = cmdFwd * maxForwardMps;
    const targetLocalStrafe = cmdStrafe * maxStrafeMps;
    // turn > 0 = E (CW right -> negative yaw in right-handed Y-up)
    const targetOmega = -cmdTurn * maxOmegaRad;

    const fwdGain = this.robotMassKg * 9.5;
    const strafeGain = this.driveType === 'tank_6wd' ? this.robotMassKg * 14.0 : this.robotMassKg * 7.6;
    const forceFwd = Math.max(-78, Math.min(78, (targetLocalFwd - localFwdVel) * fwdGain));
    const forceStrafe = Math.max(-70, Math.min(70, (targetLocalStrafe - localStrafeVel) * strafeGain));

    const worldFx = fwdX * forceFwd + rightX * forceStrafe;
    const worldFz = fwdZ * forceFwd + rightZ * forceStrafe;
    this.robotBody.applyImpulse({ x: worldFx * dt, y: 0, z: worldFz * dt }, true);

    const torqueY = (targetOmega - angvel.y) * (this.robotMassKg * 0.42);
    this.robotBody.applyTorqueImpulse({ x: 0, y: torqueY * dt, z: 0 }, true);

    // Update wheel encoders
    const wheelCmds = [pFL, pFR, pBL, pBR];
    const wheelNames = ['frontLeft', 'frontRight', 'backLeft', 'backRight'];
    for (let i = 0; i < 4; i++) {
      const omegaW = (wheelCmds[i] * maxForwardMps) / wheelRadiusM;
      this.wheelSpinRad[i] += omegaW * dt;
      const tps = (omegaW / (2 * Math.PI)) * 537.7;
      this.motorVelTps[wheelNames[i]] = tps;
      this.motorTicks[wheelNames[i]] += tps * dt;
    }

    // Turret revolute joint simulation (+/- 155 deg), responsive to live PidTunerPanel gains!
    let turretCurrent = 0;
    if (this.hasTurret) {
      const tP = this.pidGains ? Math.max(0.5, this.pidGains.turret.kP * 115) : 3.8;
      const tD = this.pidGains ? Math.max(0.04, this.pidGains.turret.kD * 45) : 0.22;
      let turretCmd = control.turretPower;
      if (control.turretTargetRad !== undefined && control.turretTargetRad !== null) {
        const err = control.turretTargetRad - this.turretYawRad;
        turretCmd = Math.max(-1, Math.min(1, err * tP - this.turretVelRad * tD));
      }
      const mTurret = solveMotorDynamics('gobilda_435', turretCmd, (this.turretVelRad * 60) / (2 * Math.PI), this.batteryVoltageV);
      turretCurrent = mTurret.currentA;
      // Positive turretPower (L key = aim right) rotates CW (-yaw), negative (J = aim left) rotates CCW (+yaw)
      const targetTurretVel = -turretCmd * 4.8 * voltageScale;
      const turretResponseHz = this.pidGains ? Math.max(6, Math.min(28, 10 + this.pidGains.turret.kP * 200)) : 16;
      this.turretVelRad += (targetTurretVel - this.turretVelRad) * Math.min(1, dt * turretResponseHz);
      this.turretYawRad = Math.max(-2.7, Math.min(2.7, this.turretYawRad + this.turretVelRad * dt));
      const tTps = (this.turretVelRad / (2 * Math.PI)) * 384.5 * 4;
      this.motorVelTps.turret = tTps;
      this.motorTicks.turret += tTps * dt;
    } else {
      this.turretYawRad = 0;
      this.turretVelRad = 0;
    }

    // Prismatic Linear Slides simulation (0m .. 0.85m vertical reach)
    let slidesCurrent = 0;
    if (this.hasSlides) {
      const mSlides = solveMotorDynamics('gobilda_435', control.slidesPower, (this.slideVelMps * 60) / 0.12, this.batteryVoltageV);
      slidesCurrent = mSlides.currentA;
      const targetSlideVel = control.slidesPower * 1.15 * voltageScale;
      const slideResponseHz = this.pidGains ? Math.max(6, Math.min(24, 8 + this.pidGains.slides.kP * 40)) : 14;
      this.slideVelMps += (targetSlideVel - this.slideVelMps) * Math.min(1, dt * slideResponseHz);
      this.slideHeightM = Math.max(0, Math.min(0.85, this.slideHeightM + this.slideVelMps * dt));
      const sTps = (this.slideVelMps / 0.12) * 384.5;
      this.motorVelTps.slides = sTps;
      this.motorTicks.slides += sTps * dt;
    }

    // Flywheel RPM PIDF + Voltage-aware spin-up (responds live to PidTunerPanel kP/kF!)
    let flywheelCurrent = 0;
    if (this.hasShooter) {
      this.flywheelTargetRpm = Math.max(0, Math.min(5800, control.flywheelTargetRpm));
      const rpmErr = this.flywheelTargetRpm - this.flywheelRpm;
      // PidTunerPanel flywheel gains are directly in motor-power-per-RPM units (default kP=0.00045, kF=0.000172)
      const fwKp = this.pidGains ? this.pidGains.flywheel.kP : 0.00045;
      const fwKf = this.pidGains ? this.pidGains.flywheel.kF : 0.000172;
      const fwCmd = this.flywheelTargetRpm > 50 ? Math.max(0, Math.min(1, rpmErr * fwKp + this.flywheelTargetRpm * fwKf)) : 0;
      const mFw = solveMotorDynamics('gobilda_6000', fwCmd, this.flywheelRpm, this.batteryVoltageV);
      flywheelCurrent = mFw.currentA;

      const accelRpmPerS = this.flywheelTargetRpm > 50 ? 5400 * Math.max(0.15, Math.min(1.4, fwCmd)) * voltageScale : -1400;
      if (this.flywheelRpm < this.flywheelTargetRpm) {
        this.flywheelRpm = Math.min(this.flywheelTargetRpm, this.flywheelRpm + accelRpmPerS * dt);
      } else {
        this.flywheelRpm = Math.max(this.flywheelTargetRpm, this.flywheelRpm - 1800 * dt);
      }
      const fwTps = (this.flywheelRpm / 60) * 28.0;
      this.motorVelTps.flywheel = fwTps;
      this.motorTicks.flywheel += fwTps * dt;
    }

    // Active Intake & 4-piece possession pickup
    let intakeCurrent = 0;
    if (this.hasIntake && control.intakeActive) {
      this.intakeSpinRad += 26 * dt;
      intakeCurrent = 2.1;
      this.motorVelTps.intake = 1800;
      this.motorTicks.intake += 1800 * dt;

      if (this.heldBallIds.length < MAX_POSSESSION_PIECES) {
        const intakeX = pos.x + fwdX * 0.27;
        const intakeZ = pos.z + fwdZ * 0.27;
        for (const ball of this.balls) {
          if (ball.heldByRobot || ball.shootCooldownS > 0) continue;
          const bp = ball.body.translation();
          if (bp.y > 0.22) continue;
          const d = Math.hypot(bp.x - intakeX, bp.z - intakeZ);
          if (d < 0.22) {
            this.captureBall(ball);
            if (this.heldBallIds.length >= MAX_POSSESSION_PIECES) break;
          }
        }
      }
    } else {
      this.motorVelTps.intake = 0;
    }

    // Fire projectile when flywheel >= 88% of target RPM
    const minReadyRpm = Math.max(1800, this.flywheelTargetRpm * 0.88);
    if (
      this.hasShooter &&
      control.fireRequested &&
      this.fireCooldownS <= 0 &&
      this.heldBallIds.length > 0 &&
      this.flywheelRpm >= minReadyRpm
    ) {
      this.launchHeldPiece(pos.x, pos.y, pos.z, yaw, linvel.x, linvel.z);
    }

    // Keep held balls tucked cleanly inside robot's internal indexer chute
    for (let idx = 0; idx < this.heldBallIds.length; idx++) {
      const b = this.balls[this.heldBallIds[idx]];
      if (!b) continue;
      const offsetFwd = 0.09 - idx * 0.068;
      const offsetY = 0.14 + idx * 0.032;
      b.body.setNextKinematicTranslation({
        x: pos.x + fwdX * offsetFwd,
        y: offsetY,
        z: pos.z + fwdZ * offsetFwd,
      });
    }

    for (const ball of this.balls) {
      if (ball.shootCooldownS > 0) {
        ball.shootCooldownS = Math.max(0, ball.shootCooldownS - dt);
      }
    }

    // Step dual bi-stable Alliance HIVE physics (calibrated to Event Field Setup Guide §12.3!)
    this.stepBiStableHive(this.redHive, dt);
    this.stepBiStableHive(this.blueHive, dt);

    // Battery sag from total motor currents
    this.motorCurrentA = {
      frontLeft: mFL.currentA,
      frontRight: mFR.currentA,
      backLeft: mBL.currentA,
      backRight: mBR.currentA,
      turret: turretCurrent,
      slides: slidesCurrent,
      flywheel: flywheelCurrent,
      intake: intakeCurrent,
    };
    const baseElectronicsA = 1.1;
    this.totalCurrentA =
      baseElectronicsA +
      mFL.currentA +
      mFR.currentA +
      mBL.currentA +
      mBR.currentA +
      turretCurrent +
      slidesCurrent +
      flywheelCurrent +
      intakeCurrent;
    this.batteryVoltageV = solveBatteryVoltage(
      this.realism.nominalBatteryV,
      this.totalCurrentA,
      this.realism.enabled && this.realism.batteryVoltageSag
    );

    // Step Rapier3D physics world!
    this.world.step();

    // Update Pinpoint Odometry & BIOBUZZ scoring
    const updatedPos = this.robotBody.translation();
    const updatedVel = this.robotBody.linvel();
    const updatedAng = this.robotBody.angvel();
    this.pinpoint.update(
      updatedPos.x,
      updatedPos.z,
      yaw,
      updatedVel.x,
      updatedVel.z,
      updatedAng.y,
      dt,
      this.realism.enabled && this.realism.odometryDriftEnabled
    );

    this.evaluateScoring();
  }

  /**
   * Simulates the bi-stable pivoting BIOBUZZ HIVE tray (±30° hard stops).
   * CoM sits above pivot (0.063m per caryden/ftc-biobuzz-sim calibration), creating an
   * inverted-pendulum bi-stable holding torque until loaded >= ~192g (8 Pollen or 3 Nectar + 3 Pollen),
   * at which point the tray snaps cleanly to the opposite 30° stop, dumps balls onto the tiles,
   * and awards +20 HIVE TIP points!
   */
  private stepBiStableHive(hive: InternalHive, dt: number): void {
    if (hive.tipCooldownS > 0) hive.tipCooldownS = Math.max(0, hive.tipCooldownS - dt);

    const rest = HIVE_SPEC.restTiltRad;
    // Detect freshly launched balls entering the upward-facing cell opening (Y: 1.28m..1.72m)
    const upCellZ = hive.upCell === 'south' ? HIVE_SPEC.armLengthM * Math.cos(rest) : -HIVE_SPEC.armLengthM * Math.cos(rest);
    const upCellY = HIVE_SPEC.pivotHeightM + HIVE_SPEC.armLengthM * Math.sin(rest) + 0.10;

    for (const ball of this.balls) {
      if (ball.heldByRobot || ball.shootCooldownS > 0.35) continue;
      const bp = ball.body.translation();
      const bv = ball.body.linvel();
      if (
        Math.abs(bp.x - hive.pivotX) < HIVE_SPEC.cellWidthM * 0.56 &&
        Math.abs(bp.z - upCellZ) < HIVE_SPEC.cellDepthM * 0.72 &&
        Math.abs(bp.y - upCellY) < 0.24 &&
        bv.y < 1.2
      ) {
        // Ball entered upward-facing HIVE cell! Add its mass to the tipping load & bounce it out cleanly
        const massG = ball.type === 'pollen' ? POLLEN_MASS_KG * 1000 : NECTAR_MASS_KG * 1000;
        hive.ballsInUpCell += 1;
        hive.loadGrams += massG;
        ball.shootCooldownS = 1.6;
        // Redirect ball softly down the chute below the HIVE
        ball.body.setLinvel({ x: (Math.random() - 0.5) * 0.6, y: -0.8, z: hive.upCell === 'south' ? 0.9 : -0.9 }, true);
      }
    }

    // Bi-stable holding moment vs tipping moment from loaded cell
    const overThreshold = hive.loadGrams >= HIVE_SPEC.tipMassThresholdGrams;
    const targetSign = hive.upCell === 'south' ? -1 : 1; // -30° = south-up, +30° = north-up
    const desiredSign = overThreshold ? -targetSign : targetSign;

    // Bi-stable inverted pendulum spring torque + Blumotion 970A damper damping
    const torque =
      (overThreshold ? desiredSign * 14.5 : Math.sin(hive.tiltRad) * 9.2) -
      hive.angularVel * 2.8;
    hive.angularVel += torque * dt;
    hive.tiltRad += hive.angularVel * dt;

    // Hard mechanical stops at -30° and +30°
    if (hive.tiltRad < -rest) {
      hive.tiltRad = -rest;
      hive.angularVel = 0;
      if (hive.upCell === 'north' && hive.tipCooldownS <= 0) {
        hive.upCell = 'south';
        hive.tipCount += 1;
        hive.ballsInUpCell = 0;
        hive.loadGrams = 0;
        hive.tipCooldownS = 0.6;
      }
    } else if (hive.tiltRad > rest) {
      hive.tiltRad = rest;
      hive.angularVel = 0;
      if (hive.upCell === 'south' && hive.tipCooldownS <= 0) {
        hive.upCell = 'north';
        hive.tipCount += 1;
        hive.ballsInUpCell = 0;
        hive.loadGrams = 0;
        hive.tipCooldownS = 0.6;
      }
    }
  }

  private launchHeldPiece(
    rx: number,
    ry: number,
    rz: number,
    robotYaw: number,
    robotVx: number,
    robotVz: number
  ): void {
    const ballId = this.heldBallIds.shift();
    if (ballId === undefined) return;
    const ball = this.balls[ballId];
    if (!ball) return;

    const shootYaw = robotYaw + this.turretYawRad;
    const dirX = Math.sin(shootYaw);
    const dirZ = Math.cos(shootYaw);

    // High-arc launch velocity tuned to clear BIOBUZZ's 53.4"–65.5" elevated HIVE mouth (~1.76m apex)
    const exitSpeed = Math.max(4.0, Math.min(7.8, (this.flywheelRpm / 3950) * 6.18));
    const launchElevRad = 0.96; // ~55.0° descending arc cleanly into HIVE cell opening

    const vx = dirX * exitSpeed * Math.cos(launchElevRad) + robotVx * 0.45;
    const vy = exitSpeed * Math.sin(launchElevRad);
    const vz = dirZ * exitSpeed * Math.cos(launchElevRad) + robotVz * 0.45;

    ball.heldByRobot = false;
    ball.shootCooldownS = 0.42;
    ball.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    ball.collider.setSensor(false);
    ball.body.setTranslation(
      {
        x: rx + dirX * 0.16,
        y: ry + 0.32,
        z: rz + dirZ * 0.16,
      },
      true
    );
    ball.body.setLinvel({ x: vx, y: vy, z: vz }, true);
    ball.body.setAngvel({ x: -dirZ * 18, y: 0, z: dirX * 18 }, true);

    this.flywheelRpm = Math.max(1200, this.flywheelRpm - (ball.type === 'pollen' ? 280 : 480));
    this.fireCooldownS = 0.24;
  }

  computeTrajectoryPreview(steps = 20): [number, number, number][] {
    if (!this.initialized || !this.hasShooter) return [];
    const pos = this.robotBody.translation();
    const rot = this.robotBody.rotation();
    const vel = this.robotBody.linvel();
    const yaw = Math.atan2(2 * (rot.w * rot.y + rot.x * rot.z), 1 - 2 * (rot.y * rot.y + rot.z * rot.z));
    const shootYaw = yaw + this.turretYawRad;
    const dirX = Math.sin(shootYaw);
    const dirZ = Math.cos(shootYaw);

    const previewRpm =
      this.flywheelTargetRpm >= 2200
        ? Math.max(this.flywheelRpm, this.flywheelTargetRpm * 0.92)
        : 3950;
    const exitSpeed = Math.max(4.0, Math.min(7.8, (previewRpm / 3950) * 6.18));
    const elev = 0.96;

    const x0 = pos.x + dirX * 0.16;
    const y0 = pos.y + 0.32;
    const z0 = pos.z + dirZ * 0.16;
    const vx = dirX * exitSpeed * Math.cos(elev) + vel.x * 0.45;
    const vy = exitSpeed * Math.sin(elev);
    const vz = dirZ * exitSpeed * Math.cos(elev) + vel.z * 0.45;

    const pts: [number, number, number][] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i * 0.055;
      const y = y0 + vy * t - 0.5 * 9.81 * t * t;
      if (y < 0.02 && i > 1) break;
      pts.push([x0 + vx * t, Math.max(0.02, y), z0 + vz * t]);
    }
    return pts;
  }

  private evaluateScoring(): void {
    let redPollenFlower = 0;
    let redPollenGarden = 0;
    let redNectar = 0;
    let bluePollenFlower = 0;
    let bluePollenGarden = 0;
    let blueNectar = 0;

    for (const ball of this.balls) {
      if (ball.heldByRobot) {
        ball.scoredZone = 'none';
        continue;
      }
      const p = ball.body.translation();
      let zone: GamePieceSnapshot['scoredZone'] = 'none';

      // Check 4 Official FLOWERS (F1–F4 scoring volume between mid ring & top ring)
      // Respects G410 / §10.5.2: Flower ownership & full Flower scoring unlock at 1:00 remaining in TeleOp (always unlocked in free-play IDLE)
      if (this.flowersUnlocked) {
        for (const fl of FLOWER_TARGETS) {
          const d = Math.hypot(p.x - fl.x, p.z - fl.z);
          if (d < fl.rimRadiusM && p.y >= fl.midY && p.y <= fl.y + 0.12) {
            zone = fl.id;
            if (fl.alliance === 'red') {
              if (ball.type === 'pollen') redPollenFlower += SCORE_FLOWER_ELEMENT;
              else if (ball.type === 'nectar_red') redNectar += SCORE_FLOWER_BOTTOM_NECTAR;
            } else {
              if (ball.type === 'pollen') bluePollenFlower += SCORE_FLOWER_ELEMENT;
              else if (ball.type === 'nectar_blue') blueNectar += SCORE_FLOWER_BOTTOM_NECTAR;
            }
            break;
          }
        }
      }

      // Check Floor GARDENS (1 pt per element per BIOBUZZ Table 10-2)
      if (zone === 'none' && p.y < 0.14) {
        for (const gz of GARDEN_ZONES) {
          if (p.x >= gz.minX && p.x <= gz.maxX && p.z >= gz.minZ && p.z <= gz.maxZ) {
            zone = gz.id;
            if (gz.alliance === 'red') {
              if (ball.type === 'pollen') redPollenGarden += SCORE_GARDEN_ELEMENT;
              else redNectar += SCORE_GARDEN_ELEMENT;
            } else {
              if (ball.type === 'pollen') bluePollenGarden += SCORE_GARDEN_ELEMENT;
              else blueNectar += SCORE_GARDEN_ELEMENT;
            }
            break;
          }
        }
      }

      ball.scoredZone = zone;
    }

    const redHiveTip = this.redHive.tipCount * SCORE_HIVE_TIP_BONUS;
    const blueHiveTip = this.blueHive.tipCount * SCORE_HIVE_TIP_BONUS;

    this.lastScore = {
      redPollenFlower,
      redPollenGarden,
      redNectar,
      redHiveTip,
      redHiveTipsCount: this.redHive.tipCount,
      redTotal: redPollenFlower + redPollenGarden + redNectar + redHiveTip,
      bluePollenFlower,
      bluePollenGarden,
      blueNectar,
      blueHiveTip,
      blueHiveTipsCount: this.blueHive.tipCount,
      blueTotal: bluePollenFlower + bluePollenGarden + blueNectar + blueHiveTip,
      flowersUnlocked: this.flowersUnlocked,
    };
  }

  /**
   * Triggers a realistic HIVE tip test (loads enough torque/mass to snap the chosen alliance's HIVE
   * through its bi-stable over-center stop for +20 pts).
   * Positive impulse tips Red HIVE; negative impulse tips Blue HIVE.
   */
  nudgeHive(impulse: number): void {
    if (!this.initialized) return;
    const target = impulse >= 0 ? this.redHive : this.blueHive;
    target.loadGrams = Math.max(target.loadGrams, HIVE_SPEC.tipMassThresholdGrams + 15);
    const snapDir = target.upCell === 'south' ? 1 : -1;
    target.angularVel += snapDir * Math.max(3.5, Math.abs(impulse) * 1.8);
  }

  getScore(): ScoreBreakdown {
    return this.lastScore;
  }

  getGamePieces(): GamePieceSnapshot[] {
    if (!this.initialized) return [];
    const len = this.balls.length;
    for (let i = 0; i < len; i++) {
      const b = this.balls[i];
      const t = b.body.translation();
      const r = b.body.rotation();
      const slot = this.pieceSnapshots[i];
      slot.x = t.x;
      slot.y = t.y;
      slot.z = t.z;
      slot.qx = r.x;
      slot.qy = r.y;
      slot.qz = r.z;
      slot.qw = r.w;
      slot.heldByRobot = b.heldByRobot;
      slot.scoredZone = b.scoredZone;
    }
    return this.pieceSnapshots;
  }

  getLiveFrame(): LiveSimFrame {
    const pos = this.robotBody.translation();
    const rot = this.robotBody.rotation();
    const vel = this.robotBody.linvel();
    const ang = this.robotBody.angvel();
    const yaw = Math.atan2(2 * (rot.w * rot.y + rot.x * rot.z), 1 - 2 * (rot.y * rot.y + rot.z * rot.z));

    const pieces = this.getGamePieces();
    const rawLl = computeLimelight3A(
      pos.x,
      0,
      pos.z,
      yaw,
      this.turretYawRad,
      pieces,
      this.realism.enabled ? this.realism.limelightLatencyMs : 0,
      this.realism.enabled,
      this.limelightCal,
      { redTiltRad: this.redHive.tiltRad, blueTiltRad: this.blueHive.tiltRad }
    );
    const delayedLl = this.limelightBuffer.push(
      this.simTimeS * 1000,
      this.realism.enabled ? this.realism.limelightLatencyMs : 0,
      rawLl
    );

    const pp = this.pinpoint.update(pos.x, pos.z, yaw, vel.x, vel.z, ang.y, 0, false);

    const toHiveView = (h: InternalHive): SingleHiveState => ({
      tiltRad: h.tiltRad,
      angularVel: h.angularVel,
      tipCount: h.tipCount,
      upCell: h.upCell,
      ballsInUpCell: h.ballsInUpCell,
      loadGrams: Math.round(h.loadGrams),
    });

    const tippedAlliance: 'none' | 'red' | 'blue' =
      this.redHive.tipCount > this.blueHive.tipCount
        ? 'red'
        : this.blueHive.tipCount > this.redHive.tipCount
          ? 'blue'
          : this.redHive.tipCount > 0
            ? 'red'
            : 'none';

    return {
      robotX: pos.x,
      robotY: pos.y,
      robotZ: pos.z,
      robotYaw: yaw,
      robotVx: vel.x,
      robotVz: vel.z,
      robotOmega: ang.y,
      turretYawRad: this.turretYawRad,
      slideHeightM: this.slideHeightM,
      flywheelRpm: Math.round(this.flywheelRpm),
      flywheelTargetRpm: Math.round(this.flywheelTargetRpm),
      intakeSpinRad: this.intakeSpinRad,
      wheelSpinRad: [...this.wheelSpinRad] as [number, number, number, number],
      heldPieceIds: [...this.heldBallIds],
      heldPieceTypes: this.heldBallIds
        .map((id) => this.balls[id]?.type)
        .filter((t): t is GamePieceType => Boolean(t)),
      hive: {
        tiltRad: this.redHive.tiltRad,
        angularVel: this.redHive.angularVel,
        redBallsOnHive: this.redHive.ballsInUpCell,
        blueBallsOnHive: this.blueHive.ballsInUpCell,
        tippedAlliance,
        red: toHiveView(this.redHive),
        blue: toHiveView(this.blueHive),
      },
      batteryVoltageV: this.batteryVoltageV,
      totalCurrentA: Math.round(this.totalCurrentA * 10) / 10,
      loopTimeMs: computeLynxLoopTimeMs(this.realism.lynxBulkMode, this.realism.enabled, this.hubMode),
      limelight: delayedLl,
      pinpoint: pp,
      trajectoryPoints: this.computeTrajectoryPreview(),
      motorTicks: { ...this.motorTicks },
      motorVelTps: { ...this.motorVelTps },
      motorCurrentA: { ...this.motorCurrentA },
    };
  }

  dispose(): void {
    if (this.world) {
      this.world.free();
    }
    this.initialized = false;
  }
}
