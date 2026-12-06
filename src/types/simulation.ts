export type WorkspaceMode = 'cad' | 'studio' | 'sim' | 'path' | 'code';

export type MatchPhase = 'IDLE' | 'AUTO' | 'TRANSITION' | 'TELEOP' | 'ENDED';

export type AllianceColor = 'red' | 'blue';

export type GamePieceType = 'pollen' | 'nectar_red' | 'nectar_blue';

export interface GamePieceSnapshot {
  id: number;
  type: GamePieceType;
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  heldByRobot: boolean;
  scoredZone:
    | 'none'
    | 'flower_f1'
    | 'flower_f2'
    | 'flower_f3'
    | 'flower_f4'
    | 'garden_red'
    | 'garden_blue'
    | 'hive_red'
    | 'hive_blue';
}

export interface SingleHiveState {
  /** Tray tilt angle in radians (-0.5236 = -30deg south-up, +0.5236 = +30deg north-up) */
  tiltRad: number;
  angularVel: number;
  /** Number of complete bi-stable tips registered during match (+20 pts each) */
  tipCount: number;
  /** Current upward-facing cell */
  upCell: 'north' | 'south';
  /** Game pieces currently seated in upward-facing cell */
  ballsInUpCell: number;
  /** Weighted mass currently in upward-facing cell (grams) */
  loadGrams: number;
}

export interface HiveState {
  /** Legacy summary tilt for HUD backward compatibility (red hive tilt) */
  tiltRad: number;
  angularVel: number;
  redBallsOnHive: number;
  blueBallsOnHive: number;
  tippedAlliance: 'none' | 'red' | 'blue';
  /** Official dual-alliance BIOBUZZ Hives */
  red: SingleHiveState;
  blue: SingleHiveState;
}

export interface AprilTagDef {
  id: number;
  label: string;
  cluster?: 'red_rear' | 'red_audience' | 'blue_audience' | 'blue_rear' | 'wall';
  x: number;
  y: number;
  z: number;
  /** Facing yaw in radians (direction tag normal points in XZ plane) */
  yawRad: number;
  /** Optional downward pitch of tag normal (radians; BIOBUZZ cell tags face downward ~30deg) */
  pitchRad?: number;
  sizeM: number;
}

export interface LimelightCalibration {
  mountHeightM: number;
  mountForwardM: number;
  mountPitchDeg: number; // positive = tilted upward
  hfovDeg: number;       // Official Limelight 3A: 54.5 deg
  vfovDeg: number;       // Official Limelight 3A: 42.0 deg
}

export interface LimelightResult {
  valid: boolean;
  tagId: number;
  tx: number;            // horizontal offset deg (-27.25..+27.25), + = right of crosshair
  ty: number;            // vertical offset deg (-21.0..+21.0), + = above crosshair
  ta: number;            // target area % (0..100)
  distanceM: number;
  botPoseValid: boolean; // true ONLY when AprilTag is locked
  botPoseXIn: number;
  botPoseYIn: number;
  botPoseHeadingDeg: number;
  neuralTargetType: 'none' | 'pollen' | 'nectar_red' | 'nectar_blue';
  neuralTx: number;
  neuralTy: number;
  neuralTa: number;
  latencyMs: number;
}

export interface PinpointPose {
  xIn: number;
  yIn: number;
  headingRad: number;
  vxInPerSec: number;
  vyInPerSec: number;
  omegaRadPerSec: number;
}

export interface ScoreBreakdown {
  redPollenFlower: number;
  redPollenGarden: number;
  redNectar: number;
  redHiveTip: number;
  redHiveTipsCount: number;
  redTotal: number;
  bluePollenFlower: number;
  bluePollenGarden: number;
  blueNectar: number;
  blueHiveTip: number;
  blueHiveTipsCount: number;
  blueTotal: number;
  flowersUnlocked: boolean;
}

export interface RobotControlInput {
  forward: number;     // -1..1
  strafe: number;      // -1..1
  turn: number;        // -1..1
  turretPower: number; // -1..1
  turretTargetRad?: number | null;
  slidesPower: number; // -1..1
  intakeActive: boolean;
  indexerPower: number;
  flywheelTargetRpm: number;
  fireRequested: boolean;
  fieldCentric: boolean;
}

export interface TelemetrySample {
  t: number;
  flywheelRpm: number;
  flywheelTargetRpm: number;
  turretAngleDeg: number;
  turretTargetDeg: number;
  turretErrorDeg: number;
  loopTimeMs: number;
  batteryVoltageV: number;
  totalCurrentA: number;
}

export interface LiveSimFrame {
  robotX: number;
  robotY: number;
  robotZ: number;
  robotYaw: number;
  robotVx: number;
  robotVz: number;
  robotOmega: number;
  turretYawRad: number;
  slideHeightM: number;
  flywheelRpm: number;
  flywheelTargetRpm: number;
  intakeSpinRad: number;
  wheelSpinRad: [number, number, number, number];
  heldPieceIds: number[];
  heldPieceTypes: GamePieceType[];
  hive: HiveState;
  batteryVoltageV: number;
  totalCurrentA: number;
  loopTimeMs: number;
  limelight: LimelightResult;
  pinpoint: PinpointPose;
  trajectoryPoints: [number, number, number][];
  motorTicks: Record<string, number>;
  motorVelTps: Record<string, number>;
  motorCurrentA: Record<string, number>;
}
