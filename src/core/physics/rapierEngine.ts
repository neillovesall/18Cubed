import RAPIER from '@dimforge/rapier3d-compat';
import type { DriveType } from '../../types/cad';
import type { HubMode, RealismSettings } from '../../types/electronics';
import type {
  GamePieceSnapshot,
  GamePieceType,
  LiveSimFrame,
  RobotControlInput,
  ScoreBreakdown,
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
  SCORE_HIVE_TIP_BONUS,
  SCORE_NECTAR_FLOWER,
  SCORE_NECTAR_GARDEN,
  SCORE_POLLEN_FLOWER,
  SCORE_POLLEN_GARDEN,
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
  LimelightLatencyBuffer,
  PinpointOdometrySim,
} from './sensors';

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

let rapierInitPromise: Promise<void> | null = null;

export function ensureRapierReady(): Promise<void> {
  if (!rapierInitPromise) {
    rapierInitPromise = RAPIER.init();
  }
  return rapierInitPromise;
}

/**
 * 120Hz Fixed-Timestep BIOBUZZ Rapier3D Physics Engine.
 * Simulates:
 * - Regulation 12ft x 12ft BIOBUZZ field with perimeter walls & elevated Flowers
 * - Dynamic tipping HIVE seesaw on a real Rapier revolute hinge joint (mass/torque physics)
 * - 40 Pollen (71mm, 0.028kg) + 16 Nectar (91mm, 0.068kg) dynamic rigid-body spheres
 * - Robot chassis with real CAD mass, Mecanum roller friction vectors / 6WD Tank / Swerve
 * - Revolute turret, prismatic linear slides, flywheel RPM PID & projectile ballistics
 * - 4-piece intake compression & possession tracking
 */
export class BiobuzzPhysicsEngine {
  private world!: RAPIER.World;
  private robotBody!: RAPIER.RigidBody;
  private hiveBeamBody!: RAPIER.RigidBody;
  private balls: InternalBall[] = [];

  private driveType: DriveType = 'mecanum';
  private robotMassKg = 11.4;
  private hasTurret = true;
  private hasShooter = true;
  private hasSlides = true;
  private hasIntake = true;
  private hubMode: HubMode = 'rev_standard';
  private realism: RealismSettings = { ...DEFAULT_REALISM_SETTINGS };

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
    redTotal: 0,
    bluePollenFlower: 0,
    bluePollenGarden: 0,
    blueNectar: 0,
    blueHiveTip: 0,
    blueTotal: 0,
  };

  private initialized = false;
  private accumulatorS = 0;

  async init(config?: {
    driveType?: DriveType;
    robotMassKg?: number;
    hasTurret?: boolean;
    hasShooter?: boolean;
    hasSlides?: boolean;
    hasIntake?: boolean;
    hubMode?: HubMode;
    realism?: RealismSettings;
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
  }): void {
    if (config.driveType !== undefined) this.driveType = config.driveType;
    if (config.robotMassKg !== undefined) this.robotMassKg = Math.max(4.5, Math.min(22, config.robotMassKg));
    if (config.hasTurret !== undefined) this.hasTurret = config.hasTurret;
    if (config.hasShooter !== undefined) this.hasShooter = config.hasShooter;
    if (config.hasSlides !== undefined) this.hasSlides = config.hasSlides;
    if (config.hasIntake !== undefined) this.hasIntake = config.hasIntake;
    if (config.hubMode !== undefined) this.hubMode = config.hubMode;
    if (config.realism !== undefined) this.realism = { ...config.realism };
  }

  private buildWorld(): void {
    if (this.world) {
      this.world.free();
    }
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.integrationParameters.dt = PHYSICS_DT;

    // 1. Regulation 12ft x 12ft Foam Carpet Floor
    const floorBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(FIELD_HALF_M + 0.2, 0.05, FIELD_HALF_M + 0.2)
        .setTranslation(0, -0.05, 0)
        .setFriction(0.75)
        .setRestitution(0.25),
      floorBody
    );

    // 2. Perimeter Polycarbonate Walls (12 inches tall)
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

    // 3. Center HIVE Pivot Pillar (fixed) + Tipping Beam (dynamic on revolute hinge around Z axis)
    const hiveAnchor = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(0, HIVE_SPEC.pivotHeightM, 0)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.06, HIVE_SPEC.pivotHeightM / 2, 0.14).setTranslation(
        0,
        -HIVE_SPEC.pivotHeightM / 2,
        0
      ),
      hiveAnchor
    );

    this.hiveBeamBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(0, HIVE_SPEC.center.y, 0)
        .setAngularDamping(2.6)
        .setLinearDamping(0.5)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(
        HIVE_SPEC.beamWidthM / 2,
        HIVE_SPEC.beamHeightM / 2,
        HIVE_SPEC.beamDepthM / 2
      )
        .setMass(HIVE_SPEC.beamMassKg)
        .setFriction(0.85)
        .setRestitution(0.15),
      this.hiveBeamBody
    );

    // Side rails on HIVE platform so balls stay on beam and create real tipping torque!
    const railH = 0.032;
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(HIVE_SPEC.beamWidthM / 2, railH / 2, 0.015)
        .setTranslation(0, HIVE_SPEC.beamHeightM / 2 + railH / 2, HIVE_SPEC.beamDepthM / 2 - 0.015)
        .setMass(0.15),
      this.hiveBeamBody
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(HIVE_SPEC.beamWidthM / 2, railH / 2, 0.015)
        .setTranslation(0, HIVE_SPEC.beamHeightM / 2 + railH / 2, -HIVE_SPEC.beamDepthM / 2 + 0.015)
        .setMass(0.15),
      this.hiveBeamBody
    );

    // Revolute hinge joint around Z axis with physical stops (+/- 0.36 rad)
    const hingeJoint = RAPIER.JointData.revolute(
      { x: 0, y: 0.03, z: 0 },
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 1 }
    );
    hingeJoint.limitsEnabled = true;
    hingeJoint.limits = [-HIVE_SPEC.maxTiltRad, HIVE_SPEC.maxTiltRad];
    const createdHinge = this.world.createImpulseJoint(
      hingeJoint,
      hiveAnchor,
      this.hiveBeamBody,
      true
    );
    createdHinge.setContactsEnabled(false);

    // 4. Elevated FLOWER Target Pedestals (physical posts + cup rim)
    for (const fl of FLOWER_TARGETS) {
      // Support pole
      this.world.createCollider(
        RAPIER.ColliderDesc.cylinder(fl.y / 2, 0.038)
          .setTranslation(fl.x, fl.y / 2, fl.z)
          .setFriction(0.4),
        floorBody
      );
      // Cup floor disc slightly below rim so scored balls settle cleanly inside Flower cup
      this.world.createCollider(
        RAPIER.ColliderDesc.cylinder(0.015, fl.rimRadiusM * 0.92)
          .setTranslation(fl.x, fl.y - 0.08, fl.z)
          .setRestitution(0.15)
          .setFriction(0.7),
        floorBody
      );
      // 8-segment octagonal rim ring around Flower basket
      const segs = 8;
      for (let s = 0; s < segs; s++) {
        const ang = (s / segs) * Math.PI * 2;
        const rx = fl.x + Math.cos(ang) * fl.rimRadiusM;
        const rz = fl.z + Math.sin(ang) * fl.rimRadiusM;
        const qy = Math.sin(-ang / 2);
        const qw = Math.cos(-ang / 2);
        this.world.createCollider(
          RAPIER.ColliderDesc.cuboid(0.014, 0.05, fl.rimRadiusM * 0.44)
            .setTranslation(rx, fl.y - 0.03, rz)
            .setRotation({ x: 0, y: qy, z: 0, w: qw })
            .setRestitution(0.28),
          floorBody
        );
      }
    }

    // 5. Robot Chassis Rigid Body (starts on Red Starting Tile facing North +Z)
    this.robotBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(-1.18, 0.12, -1.18)
        .setLinearDamping(1.2)
        .setAngularDamping(2.8)
        .lockRotations() // Enable yaw-only rotation via enabledRotations
    );
    this.robotBody.setEnabledRotations(false, true, false, true);

    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.205, 0.115, 0.215)
        .setMass(this.robotMassKg)
        .setFriction(0.18) // Controlled explicitly by Mecanum/Tank/Swerve tire traction model
        .setRestitution(0.12),
      this.robotBody
    );

    // 6. Spawn 40 Pollen (71mm) + 16 Nectar (91mm) Game Pieces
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
          .setRestitution(isPollen ? 0.56 : 0.42)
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
    this.pinpoint.reset(-1.18, -1.18, 0);
    for (const k of Object.keys(this.motorTicks)) {
      this.motorTicks[k] = 0;
      this.motorVelTps[k] = 0;
    }

    // Preload 2 Pollen pieces inside robot for immediate shooting test (realistic FTC preload!)
    this.preloadPiecesIntoRobot(2);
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

  /**
   * Advances simulation with fixed 120Hz substeps for deterministic physics stability.
   */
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

  /**
   * Single 120Hz physics tick. Exported cleanly for deterministic unit tests as well.
   */
  stepFixed(dt: number, control: RobotControlInput): void {
    if (!this.initialized) return;
    this.simTimeS += dt;
    if (this.fireCooldownS > 0) this.fireCooldownS -= dt;

    // Current robot pose & velocity
    const pos = this.robotBody.translation();
    const rot = this.robotBody.rotation();
    const yaw = Math.atan2(2 * (rot.w * rot.y + rot.x * rot.z), 1 - 2 * (rot.y * rot.y + rot.z * rot.z));
    const linvel = this.robotBody.linvel();
    const angvel = this.robotBody.angvel();

    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    // Local robot frame velocities
    const localFwdVel = linvel.x * fwdX + linvel.z * fwdZ;
    const localStrafeVel = linvel.x * rightX + linvel.z * rightZ;

    // Convert field-centric input to robot-local commands
    let cmdFwd = control.forward;
    let cmdStrafe = control.strafe;
    const cmdTurn = control.turn;

    if (control.fieldCentric) {
      const cosY = Math.cos(-yaw);
      const sinY = Math.sin(-yaw);
      const rf = cmdFwd * cosY - cmdStrafe * sinY;
      const rs = cmdFwd * sinY + cmdStrafe * cosY;
      cmdFwd = rf;
      cmdStrafe = rs;
    }

    // Tank 6WD cannot strafe sideways
    if (this.driveType === 'tank_6wd') {
      cmdStrafe = 0;
    }

    // Wheel power kinematics (Mecanum / Tank / Swerve)
    const denom = Math.max(1, Math.abs(cmdFwd) + Math.abs(cmdStrafe) + Math.abs(cmdTurn));
    const pFL = (cmdFwd + cmdStrafe + cmdTurn) / denom;
    const pFR = (cmdFwd - cmdStrafe - cmdTurn) / denom;
    const pBL = (cmdFwd - cmdStrafe + cmdTurn) / denom;
    const pBR = (cmdFwd + cmdStrafe - cmdTurn) / denom;

    // Solve real DC motor dynamics & current draw under bus voltage
    const driveMotorSpecId = this.driveType === 'swerve' ? 'swyft_drive' : 'gobilda_312';
    const wheelRadiusM = 0.048; // 96mm wheel
    const wheelRpmFromVel = (v: number) => (v / (2 * Math.PI * wheelRadiusM)) * 60;
    const mFL = solveMotorDynamics(driveMotorSpecId, pFL, wheelRpmFromVel(localFwdVel + localStrafeVel), this.batteryVoltageV);
    const mFR = solveMotorDynamics(driveMotorSpecId, pFR, wheelRpmFromVel(localFwdVel - localStrafeVel), this.batteryVoltageV);
    const mBL = solveMotorDynamics(driveMotorSpecId, pBL, wheelRpmFromVel(localFwdVel - localStrafeVel), this.batteryVoltageV);
    const mBR = solveMotorDynamics(driveMotorSpecId, pBR, wheelRpmFromVel(localFwdVel + localStrafeVel), this.batteryVoltageV);

    // Realistic FTC Drivetrain Speed & Mecanum Roller Friction Vectors
    const voltageScale = this.batteryVoltageV / 12.6;
    const maxForwardMps = (this.driveType === 'swerve' ? 2.55 : this.driveType === 'tank_6wd' ? 2.35 : 2.15) * voltageScale;
    // Mecanum 45-deg rollers lose ~18% lateral efficiency vs forward speed
    const maxStrafeMps = (this.driveType === 'swerve' ? 2.55 : this.driveType === 'mecanum' ? 1.72 : 0.0) * voltageScale;
    const maxOmegaRad = (this.driveType === 'swerve' ? 5.8 : 4.9) * voltageScale;

    const targetLocalFwd = cmdFwd * maxForwardMps;
    const targetLocalStrafe = cmdStrafe * maxStrafeMps;
    const targetOmega = -cmdTurn * maxOmegaRad;

    // Apply traction forces respecting tire grip limits (higher lateral friction on 6WD tank)
    const fwdGain = this.robotMassKg * 9.5;
    const strafeGain = this.driveType === 'tank_6wd' ? this.robotMassKg * 14.0 : this.robotMassKg * 7.4;
    const forceFwd = Math.max(-75, Math.min(75, (targetLocalFwd - localFwdVel) * fwdGain));
    const forceStrafe = Math.max(-68, Math.min(68, (targetLocalStrafe - localStrafeVel) * strafeGain));

    const worldFx = fwdX * forceFwd + rightX * forceStrafe;
    const worldFz = fwdZ * forceFwd + rightZ * forceStrafe;
    this.robotBody.applyImpulse({ x: worldFx * dt, y: 0, z: worldFz * dt }, true);

    const torqueY = (targetOmega - angvel.y) * (this.robotMassKg * 0.42);
    this.robotBody.applyTorqueImpulse({ x: 0, y: torqueY * dt, z: 0 }, true);

    // Update wheel encoders & visual spin
    const wheelCmds = [pFL, pFR, pBL, pBR];
    const wheelNames = ['frontLeft', 'frontRight', 'backLeft', 'backRight'];
    for (let i = 0; i < 4; i++) {
      const omegaW = (wheelCmds[i] * maxForwardMps) / wheelRadiusM;
      this.wheelSpinRad[i] += omegaW * dt;
      const tps = (omegaW / (2 * Math.PI)) * 537.7;
      this.motorVelTps[wheelNames[i]] = tps;
      this.motorTicks[wheelNames[i]] += tps * dt;
    }

    // Turret revolute joint simulation (+/- 155 deg physical cable limit)
    let turretCurrent = 0;
    if (this.hasTurret) {
      let turretCmd = control.turretPower;
      if (control.turretTargetRad !== undefined && control.turretTargetRad !== null) {
        const err = control.turretTargetRad - this.turretYawRad;
        turretCmd = Math.max(-1, Math.min(1, err * 3.8 - this.turretVelRad * 0.22));
      }
      const mTurret = solveMotorDynamics('gobilda_435', turretCmd, (this.turretVelRad * 60) / (2 * Math.PI), this.batteryVoltageV);
      turretCurrent = mTurret.currentA;
      const targetTurretVel = turretCmd * 4.8 * voltageScale;
      this.turretVelRad += (targetTurretVel - this.turretVelRad) * Math.min(1, dt * 16);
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
      this.slideVelMps += (targetSlideVel - this.slideVelMps) * Math.min(1, dt * 14);
      this.slideHeightM = Math.max(0, Math.min(0.85, this.slideHeightM + this.slideVelMps * dt));
      const sTps = (this.slideVelMps / 0.12) * 384.5;
      this.motorVelTps.slides = sTps;
      this.motorTicks.slides += sTps * dt;
    }

    // Flywheel RPM PID + Voltage-aware spin-up dynamics
    let flywheelCurrent = 0;
    if (this.hasShooter) {
      this.flywheelTargetRpm = Math.max(0, Math.min(5800, control.flywheelTargetRpm));
      const rpmErr = this.flywheelTargetRpm - this.flywheelRpm;
      const fwCmd = this.flywheelTargetRpm > 50 ? Math.max(0, Math.min(1, rpmErr * 0.0018 + this.flywheelTargetRpm / 5800)) : 0;
      const mFw = solveMotorDynamics('gobilda_6000', fwCmd, this.flywheelRpm, this.batteryVoltageV);
      flywheelCurrent = mFw.currentA;

      const accelRpmPerS = this.flywheelTargetRpm > 50 ? 4800 * voltageScale : -1400;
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
        // Front intake zone sits ~0.27m in front of robot center
        const intakeX = pos.x + fwdX * 0.27;
        const intakeZ = pos.z + fwdZ * 0.27;
        for (const ball of this.balls) {
          if (ball.heldByRobot || ball.shootCooldownS > 0) continue;
          const bp = ball.body.translation();
          if (bp.y > 0.22) continue;
          const d = Math.hypot(bp.x - intakeX, bp.z - intakeZ);
          if (d < 0.21) {
            this.captureBall(ball);
            if (this.heldBallIds.length >= MAX_POSSESSION_PIECES) break;
          }
        }
      }
    } else {
      this.motorVelTps.intake = 0;
    }

    // Fire projectile when requested and flywheel has spun up to >= 88% of target RPM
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

    // Update cooldowns on freshly shot balls
    for (const ball of this.balls) {
      if (ball.shootCooldownS > 0) {
        ball.shootCooldownS = Math.max(0, ball.shootCooldownS - dt);
      }
    }

    // Update battery sag from total motor currents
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

    // Update Pinpoint Odometry & BIOBUZZ scoring zones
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

    // Launch speed proportional to flywheel surface speed (at 3800 RPM -> ~5.6 m/s)
    const exitSpeed = Math.max(3.2, Math.min(7.8, (this.flywheelRpm / 3800) * 5.65));
    const launchElevRad = 0.86; // ~49.2 deg optimal BIOBUZZ Flower arc

    const vx = dirX * exitSpeed * Math.cos(launchElevRad) + robotVx * 0.45;
    const vy = exitSpeed * Math.sin(launchElevRad);
    const vz = dirZ * exitSpeed * Math.cos(launchElevRad) + robotVz * 0.45;

    ball.heldByRobot = false;
    ball.shootCooldownS = 0.45;
    ball.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    ball.collider.setSensor(false);
    ball.body.setTranslation(
      {
        x: rx + dirX * 0.16,
        y: ry + 0.30,
        z: rz + dirZ * 0.16,
      },
      true
    );
    ball.body.setLinvel({ x: vx, y: vy, z: vz }, true);
    ball.body.setAngvel({ x: -dirZ * 18, y: 0, z: dirX * 18 }, true);

    // Realistic flywheel RPM drop on ball compression launch!
    this.flywheelRpm = Math.max(1100, this.flywheelRpm - (ball.type === 'pollen' ? 320 : 540));
    this.fireCooldownS = 0.24;
  }

  /**
   * Computes ballistic trajectory preview arc points from shooter exit nozzle.
   */
  computeTrajectoryPreview(steps = 18): [number, number, number][] {
    if (!this.initialized || !this.hasShooter) return [];
    const pos = this.robotBody.translation();
    const rot = this.robotBody.rotation();
    const vel = this.robotBody.linvel();
    const yaw = Math.atan2(2 * (rot.w * rot.y + rot.x * rot.z), 1 - 2 * (rot.y * rot.y + rot.z * rot.z));
    const shootYaw = yaw + this.turretYawRad;
    const dirX = Math.sin(shootYaw);
    const dirZ = Math.cos(shootYaw);
    // Preview at actual firing RPM when spinning up/firing, or nominal 3950 RPM launch speed at idle
    const previewRpm =
      this.flywheelTargetRpm >= 2200
        ? Math.max(this.flywheelRpm, this.flywheelTargetRpm * 0.92)
        : 3950;
    const exitSpeed = Math.max(3.2, Math.min(7.8, (previewRpm / 3800) * 5.65));
    const elev = 0.86;

    const x0 = pos.x + dirX * 0.16;
    const y0 = pos.y + 0.30;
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

      // Check elevated Flowers
      for (const fl of FLOWER_TARGETS) {
        const d = Math.hypot(p.x - fl.x, p.z - fl.z);
        if (d < fl.rimRadiusM * 0.92 && p.y > fl.y - 0.14 && p.y < fl.y + 0.15) {
          zone = fl.id;
          if (fl.alliance === 'red') {
            if (ball.type === 'pollen') redPollenFlower += SCORE_POLLEN_FLOWER;
            else if (ball.type === 'nectar_red') redNectar += SCORE_NECTAR_FLOWER;
          } else {
            if (ball.type === 'pollen') bluePollenFlower += SCORE_POLLEN_FLOWER;
            else if (ball.type === 'nectar_blue') blueNectar += SCORE_NECTAR_FLOWER;
          }
          break;
        }
      }

      // Check floor Gardens
      if (zone === 'none' && p.y < 0.18) {
        for (const gz of GARDEN_ZONES) {
          if (p.x >= gz.minX && p.x <= gz.maxX && p.z >= gz.minZ && p.z <= gz.maxZ) {
            zone = gz.id;
            if (gz.alliance === 'red') {
              if (ball.type === 'pollen') redPollenGarden += SCORE_POLLEN_GARDEN;
              else if (ball.type === 'nectar_red') redNectar += SCORE_NECTAR_GARDEN;
            } else {
              if (ball.type === 'pollen') bluePollenGarden += SCORE_POLLEN_GARDEN;
              else if (ball.type === 'nectar_blue') blueNectar += SCORE_NECTAR_GARDEN;
            }
            break;
          }
        }
      }

      // Check HIVE surface
      if (zone === 'none' && Math.abs(p.x) < HIVE_SPEC.beamWidthM / 2 && Math.abs(p.z) < HIVE_SPEC.beamDepthM / 2 && p.y > 0.2) {
        zone = 'hive';
      }

      ball.scoredZone = zone;
    }

    const hiveTilt = this.getHiveTiltRad();
    const redHiveTip = hiveTilt >= HIVE_SPEC.tipThresholdRad ? SCORE_HIVE_TIP_BONUS : 0;
    const blueHiveTip = hiveTilt <= -HIVE_SPEC.tipThresholdRad ? SCORE_HIVE_TIP_BONUS : 0;

    this.lastScore = {
      redPollenFlower,
      redPollenGarden,
      redNectar,
      redHiveTip,
      redTotal: redPollenFlower + redPollenGarden + redNectar + redHiveTip,
      bluePollenFlower,
      bluePollenGarden,
      blueNectar,
      blueHiveTip,
      blueTotal: bluePollenFlower + bluePollenGarden + blueNectar + blueHiveTip,
    };
  }

  private getHiveTiltRad(): number {
    const q = this.hiveBeamBody.rotation();
    return Math.atan2(2 * (q.w * q.z + q.x * q.y), 1 - 2 * (q.y * q.y + q.z * q.z));
  }

  /**
   * Apply direct impulse onto HIVE beam (useful for testing tipping mechanics or arm interaction).
   */
  nudgeHive(torqueZ: number): void {
    if (!this.initialized) return;
    this.hiveBeamBody.applyTorqueImpulse({ x: 0, y: 0, z: torqueZ }, true);
  }

  getGamePieces(): GamePieceSnapshot[] {
    if (!this.initialized) return [];
    return this.balls.map((b) => {
      const t = b.body.translation();
      const r = b.body.rotation();
      return {
        id: b.id,
        type: b.type,
        x: t.x,
        y: t.y,
        z: t.z,
        qx: r.x,
        qy: r.y,
        qz: r.z,
        qw: r.w,
        heldByRobot: b.heldByRobot,
        scoredZone: b.scoredZone,
      };
    });
  }

  getScore(): ScoreBreakdown {
    return this.lastScore;
  }

  getLiveFrame(): LiveSimFrame {
    const pos = this.robotBody.translation();
    const rot = this.robotBody.rotation();
    const yaw = Math.atan2(2 * (rot.w * rot.y + rot.x * rot.z), 1 - 2 * (rot.y * rot.y + rot.z * rot.z));
    const vel = this.robotBody.linvel();
    const ang = this.robotBody.angvel();
    const hiveTilt = this.getHiveTiltRad();
    const hiveAngVel = this.hiveBeamBody.angvel().z;

    const pieces = this.getGamePieces();
    const delayMs = this.realism.enabled ? this.realism.limelightLatencyMs : 0;
    const rawLL = computeLimelight3A(
      pos.x,
      pos.y,
      pos.z,
      yaw,
      this.turretYawRad,
      pieces,
      delayMs,
      this.realism.enabled
    );
    const limelight = this.limelightBuffer.push(this.simTimeS * 1000, delayMs, rawLL);

    let redOnHive = 0;
    let blueOnHive = 0;
    for (const p of pieces) {
      if (p.scoredZone === 'hive') {
        if (p.x < 0) redOnHive++;
        else blueOnHive++;
      }
    }

    const tippedAlliance =
      hiveTilt >= HIVE_SPEC.tipThresholdRad
        ? 'red'
        : hiveTilt <= -HIVE_SPEC.tipThresholdRad
          ? 'blue'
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
      heldPieceTypes: this.heldBallIds.map((id) => this.balls[id]?.type ?? 'pollen'),
      hive: {
        tiltRad: hiveTilt,
        angularVel: hiveAngVel,
        redBallsOnHive: redOnHive,
        blueBallsOnHive: blueOnHive,
        tippedAlliance,
      },
      batteryVoltageV: this.batteryVoltageV,
      totalCurrentA: Math.round(this.totalCurrentA * 10) / 10,
      loopTimeMs: computeLynxLoopTimeMs(this.realism.lynxBulkMode, this.realism.enabled, this.hubMode),
      limelight,
      pinpoint: this.pinpoint.update(pos.x, pos.z, yaw, vel.x, vel.z, ang.y, 0, false),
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
