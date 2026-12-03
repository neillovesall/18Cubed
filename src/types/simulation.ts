export type WorkspaceMode = 'cad' | 'sim' | 'path' | 'code';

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
  scoredZone: 'none' | 'flower_red' | 'flower_blue' | 'garden_red' | 'garden_blue' | 'hive';
}

export interface HiveState {
  /** Tilt angle in radians (+ tilts toward blue, - tilts toward red) */
  tiltRad: number;
  angularVel: number;
  redBallsOnHive: number;
  blueBallsOnHive: number;
  tippedAlliance: 'none' | 'red' | 'blue';
}

export interface AprilTagDef {
  id: number;
  label: string;
  x: number;
  y: number;
  z: number;
  /** Facing yaw in radians (direction tag normal points) */
  yawRad: number;
  sizeM: number;
}

export interface LimelightResult {
  valid: boolean;
  tagId: number;
  tx: number;       // horizontal offset deg (-29.8..29.8)
  ty: number;       // vertical offset deg (-24.85..24.85)
  ta: number;       // target area % (0..100)
  distanceM: number;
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
  redTotal: number;
  bluePollenFlower: number;
  bluePollenGarden: number;
  blueNectar: number;
  blueHiveTip: number;
  blueTotal: number;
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
