export interface OpModeFile {
  id: string;
  name: string;
  type: 'TeleOp' | 'Autonomous';
  code: string;
}

export type EmulatorRunState = 'STOPPED' | 'INIT' | 'RUNNING' | 'ERROR';

export interface TelemetryLine {
  key: string;
  value: string;
}

export interface JavaDiagnostic {
  severity: 'error' | 'warning' | 'info';
  message: string;
  line: number;
  column: number;
  endLine?: number;
  endColumn?: number;
  source: 'java-parser' | 'ftc-semantic' | 'hardwareMap';
}

export interface JavaCompileReport {
  valid: boolean;
  className: string | null;
  opModeType: 'LinearOpMode' | 'OpMode' | 'Unknown';
  diagnostics: JavaDiagnostic[];
  referencedDevices: string[];
  parseTimeMs: number;
}

export interface EmulatorCommandPacket {
  motors: Record<string, {
    power: number;
    mode: 'RUN_WITHOUT_ENCODER' | 'RUN_USING_ENCODER' | 'RUN_TO_POSITION' | 'STOP_AND_RESET_ENCODER';
    zeroPowerBehavior: 'BRAKE' | 'FLOAT';
    targetPosition: number;
    velocityTps: number | null;
    pidf: { p: number; i: number; d: number; f: number };
  }>;
  servos: Record<string, number>;
  crServos: Record<string, number>;
  lynxBulkMode?: 'OFF' | 'AUTO' | 'MANUAL';
  fireShooter?: boolean;
  intakeActive?: boolean;
}

export interface EmulatorSensorSnapshot {
  timestampMs: number;
  batteryVoltageV: number;
  robotXIn: number;
  robotYIn: number;
  robotHeadingRad: number;
  motorTicks: Record<string, number>;
  motorVelTps: Record<string, number>;
  motorCurrentA: Record<string, number>;
  limelight: {
    valid: boolean;
    tagId: number;
    tx: number;
    ty: number;
    ta: number;
    botPoseXIn: number;
    botPoseYIn: number;
    botPoseHeadingDeg: number;
    neuralTx: number;
    neuralTy: number;
    neuralTa: number;
    neuralTargetType: string;
  };
  pinpoint: {
    xIn: number;
    yIn: number;
    headingRad: number;
    vxInPerSec: number;
    vyInPerSec: number;
    omegaRadPerSec: number;
  };
  gamepad1: {
    left_stick_x: number;
    left_stick_y: number;
    right_stick_x: number;
    right_stick_y: number;
    left_trigger: number;
    right_trigger: number;
    a: boolean;
    b: boolean;
    x: boolean;
    y: boolean;
    left_bumper: boolean;
    right_bumper: boolean;
    dpad_up: boolean;
    dpad_down: boolean;
    dpad_left: boolean;
    dpad_right: boolean;
  };
  gamepad2: {
    left_stick_x: number;
    left_stick_y: number;
    right_stick_x: number;
    right_stick_y: number;
    left_trigger: number;
    right_trigger: number;
    a: boolean;
    b: boolean;
    x: boolean;
    y: boolean;
    left_bumper: boolean;
    right_bumper: boolean;
    dpad_up: boolean;
    dpad_down: boolean;
    dpad_left: boolean;
    dpad_right: boolean;
  };
}

/**
 * Pluggable WASM JVM adapter interface (CheerpJ / TeaVM ready) so real compiled
 * FTC .jar libraries can be mounted into the execution pipeline without blocking the UI.
 */
export interface WasmJvmAdapter {
  readonly id: string;
  readonly runtimeName: 'Fast-FTC-Shim' | 'CheerpJ-WASM' | 'TeaVM-WASM';
  readonly supportsJarUpload: boolean;
  isReady(): boolean;
  loadJar?(fileName: string, bytes: ArrayBuffer): Promise<{ classesLoaded: number; warnings: string[] }>;
  getLoadedJars(): string[];
  dispose(): void;
}
