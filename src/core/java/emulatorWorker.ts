/// <reference lib="webworker" />
import { transpileFtcJavaCore } from './javaTranspileCore';
import { SAB_IDX } from './sharedBuffer';
import type { EmulatorCommandPacket, EmulatorSensorSnapshot } from '../../types/java';

interface WorkerStartMsg {
  type: 'START';
  code: string;
  sharedBuffer: SharedArrayBuffer | null;
}

interface WorkerStopMsg {
  type: 'STOP';
}

interface WorkerSensorMsg {
  type: 'SENSORS';
  snapshot: EmulatorSensorSnapshot;
}

interface WorkerDeltaMsg {
  type: 'DELTA';
  gamepad1: EmulatorSensorSnapshot['gamepad1'];
  gamepad2: EmulatorSensorSnapshot['gamepad2'];
  motorCurrentA: Record<string, number>;
  neural: {
    neuralTx: number;
    neuralTy: number;
    neuralTa: number;
    neuralTargetType: EmulatorSensorSnapshot['limelight']['neuralTargetType'];
  };
}

type WorkerInbound = WorkerStartMsg | WorkerStopMsg | WorkerSensorMsg | WorkerDeltaMsg;

let running = false;
let stopRequested = false;
let sharedFloats: Float64Array | null = null;

let latestSensors: EmulatorSensorSnapshot = {
  timestampMs: 0,
  batteryVoltageV: 13.4,
  robotXIn: 24,
  robotYIn: 28,
  robotHeadingRad: 0,
  motorTicks: {},
  motorVelTps: {},
  motorCurrentA: {},
  limelight: {
    valid: false,
    tagId: -1,
    tx: 0,
    ty: 0,
    ta: 0,
    botPoseXIn: 24,
    botPoseYIn: 28,
    botPoseHeadingDeg: 0,
    neuralTx: 0,
    neuralTy: 0,
    neuralTa: 0,
    neuralTargetType: 'none',
  },
  pinpoint: {
    xIn: 24,
    yIn: 28,
    headingRad: 0,
    vxInPerSec: 0,
    vyInPerSec: 0,
    omegaRadPerSec: 0,
  },
  gamepad1: {
    left_stick_x: 0, left_stick_y: 0, right_stick_x: 0, right_stick_y: 0,
    left_trigger: 0, right_trigger: 0,
    a: false, b: false, x: false, y: false,
    left_bumper: false, right_bumper: false,
    dpad_up: false, dpad_down: false, dpad_left: false, dpad_right: false,
  },
  gamepad2: {
    left_stick_x: 0, left_stick_y: 0, right_stick_x: 0, right_stick_y: 0,
    left_trigger: 0, right_trigger: 0,
    a: false, b: false, x: false, y: false,
    left_bumper: false, right_bumper: false,
    dpad_up: false, dpad_down: false, dpad_left: false, dpad_right: false,
  },
};

function syncFromSharedBuffer() {
  if (!sharedFloats) return;
  latestSensors.timestampMs = sharedFloats[SAB_IDX.TIMESTAMP_MS];
  latestSensors.batteryVoltageV = sharedFloats[SAB_IDX.BATTERY_V];
  latestSensors.robotXIn = sharedFloats[SAB_IDX.ROBOT_X_IN];
  latestSensors.robotYIn = sharedFloats[SAB_IDX.ROBOT_Y_IN];
  latestSensors.robotHeadingRad = sharedFloats[SAB_IDX.ROBOT_HEADING_RAD];
  latestSensors.limelight.valid = sharedFloats[SAB_IDX.LL_VALID] > 0.5;
  latestSensors.limelight.tagId = Math.round(sharedFloats[SAB_IDX.LL_TAG_ID]);
  latestSensors.limelight.tx = sharedFloats[SAB_IDX.LL_TX];
  latestSensors.limelight.ty = sharedFloats[SAB_IDX.LL_TY];
  latestSensors.limelight.ta = sharedFloats[SAB_IDX.LL_TA];
  latestSensors.limelight.botPoseXIn = sharedFloats[SAB_IDX.LL_POSE_X];
  latestSensors.limelight.botPoseYIn = sharedFloats[SAB_IDX.LL_POSE_Y];
  latestSensors.limelight.botPoseHeadingDeg = sharedFloats[SAB_IDX.LL_POSE_HDG];
  latestSensors.pinpoint.xIn = sharedFloats[SAB_IDX.PP_X_IN];
  latestSensors.pinpoint.yIn = sharedFloats[SAB_IDX.PP_Y_IN];
  latestSensors.pinpoint.headingRad = sharedFloats[SAB_IDX.PP_HDG_RAD];
  latestSensors.motorTicks.frontLeft = sharedFloats[SAB_IDX.FL_TICKS];
  latestSensors.motorTicks.frontRight = sharedFloats[SAB_IDX.FR_TICKS];
  latestSensors.motorTicks.backLeft = sharedFloats[SAB_IDX.BL_TICKS];
  latestSensors.motorTicks.backRight = sharedFloats[SAB_IDX.BR_TICKS];
  latestSensors.motorVelTps.flywheel = sharedFloats[SAB_IDX.FW_VEL_TPS];
  latestSensors.motorTicks.turret = sharedFloats[SAB_IDX.TURRET_TICKS];
  latestSensors.motorTicks.slides = sharedFloats[SAB_IDX.SLIDES_TICKS];
}

function createRuntime() {
  const commandPacket: EmulatorCommandPacket = {
    motors: {},
    servos: {},
    crServos: {},
  };

  const telemetryLines: { key: string; value: string }[] = [];

  const emitCommands = () => {
    if (sharedFloats) {
      sharedFloats[SAB_IDX.CMD_FL_PWR] = commandPacket.motors.frontLeft?.power ?? 0;
      sharedFloats[SAB_IDX.CMD_FR_PWR] = commandPacket.motors.frontRight?.power ?? 0;
      sharedFloats[SAB_IDX.CMD_BL_PWR] = commandPacket.motors.backLeft?.power ?? 0;
      sharedFloats[SAB_IDX.CMD_BR_PWR] = commandPacket.motors.backRight?.power ?? 0;
      sharedFloats[SAB_IDX.CMD_TURRET_PWR] = commandPacket.motors.turret?.power ?? 0;
      sharedFloats[SAB_IDX.CMD_SLIDES_PWR] = commandPacket.motors.slides?.power ?? 0;
      sharedFloats[SAB_IDX.CMD_INTAKE_PWR] = commandPacket.motors.intake?.power ?? 0;
      sharedFloats[SAB_IDX.CMD_FW_VEL_TPS] = commandPacket.motors.flywheel?.velocityTps ?? 0;
      sharedFloats[SAB_IDX.CMD_FIRE_FLAG] = commandPacket.fireShooter ? 1 : 0;
      sharedFloats[SAB_IDX.CMD_SEQ] += 1;
    }
    self.postMessage({ type: 'COMMANDS', commands: commandPacket });
  };

  const ensureMotor = (name: string) => {
    if (!commandPacket.motors[name]) {
      commandPacket.motors[name] = {
        power: 0,
        mode: 'RUN_WITHOUT_ENCODER',
        zeroPowerBehavior: 'BRAKE',
        targetPosition: 0,
        velocityTps: null,
        pidf: { p: 10, i: 0, d: 0, f: 12 },
      };
    }
    return commandPacket.motors[name];
  };

  const motorMeta = new Map<
    string,
    { dirSign: 1 | -1; encoderZero: number; requestedPower: number }
  >();

  const ensureMeta = (name: string) => {
    let m = motorMeta.get(name);
    if (!m) {
      m = { dirSign: 1, encoderZero: 0, requestedPower: 0 };
      motorMeta.set(name, m);
    }
    return m;
  };

  const updateRunToPositionMotors = () => {
    let changed = false;
    for (const [name, state] of Object.entries(commandPacket.motors)) {
      if (state.mode !== 'RUN_TO_POSITION') continue;
      const meta = ensureMeta(name);
      const curPos = Math.round(((latestSensors.motorTicks[name] ?? 0) - meta.encoderZero) * meta.dirSign);
      const err = state.targetPosition - curPos;
      const maxPwr = Math.abs(meta.requestedPower);
      let logicalPwr = 0;
      if (Math.abs(err) > 12) {
        logicalPwr = Math.max(-maxPwr, Math.min(maxPwr, err * 0.008));
      }
      const nextPwr = logicalPwr * meta.dirSign;
      if (Math.abs(nextPwr - state.power) > 0.005) {
        state.power = nextPwr;
        changed = true;
      }
    }
    if (changed) emitCommands();
  };

  const makeMotorObj = (name: string) => {
    const state = ensureMotor(name);
    const meta = ensureMeta(name);
    return {
      setPower(p: number) {
        const clamped = Math.max(-1, Math.min(1, Number(p) || 0));
        meta.requestedPower = clamped;
        if (state.mode === 'RUN_TO_POSITION') {
          updateRunToPositionMotors();
        } else {
          state.power = clamped * meta.dirSign;
          if (name === 'intake') commandPacket.intakeActive = Math.abs(state.power) > 0.1;
          emitCommands();
        }
      },
      getPower() {
        return state.power * meta.dirSign;
      },
      setMode(m: typeof state.mode) {
        state.mode = m;
        if (m === 'STOP_AND_RESET_ENCODER') {
          syncFromSharedBuffer();
          meta.encoderZero = latestSensors.motorTicks[name] ?? 0;
          state.power = 0;
          meta.requestedPower = 0;
        } else if (m === 'RUN_TO_POSITION') {
          updateRunToPositionMotors();
        }
        emitCommands();
      },
      setZeroPowerBehavior(z: typeof state.zeroPowerBehavior) {
        state.zeroPowerBehavior = z;
      },
      setTargetPosition(ticks: number) {
        state.targetPosition = Math.round(ticks);
        if (state.mode === 'RUN_TO_POSITION') {
          updateRunToPositionMotors();
        }
        emitCommands();
      },
      getCurrentPosition() {
        syncFromSharedBuffer();
        return Math.round(((latestSensors.motorTicks[name] ?? 0) - meta.encoderZero) * meta.dirSign);
      },
      setVelocity(tps: number) {
        state.velocityTps = (Number(tps) || 0) * meta.dirSign;
        if (name === 'flywheel' && Math.abs(state.velocityTps) > 1500) {
          commandPacket.fireShooter = true;
        } else if (name === 'flywheel') {
          commandPacket.fireShooter = false;
        }
        emitCommands();
      },
      getVelocity() {
        syncFromSharedBuffer();
        return Math.round((latestSensors.motorVelTps[name] ?? 0) * meta.dirSign * 10) / 10;
      },
      setVelocityPIDFCoefficients(p: number, i: number, d: number, f: number) {
        state.pidf = { p, i, d, f };
      },
      getCurrent(unit?: string) {
        const amps = latestSensors.motorCurrentA[name] ?? 0;
        return unit === 'MILLIAMPS' ? amps * 1000 : amps;
      },
      isBusy() {
        updateRunToPositionMotors();
        return Math.abs(this.getCurrentPosition() - state.targetPosition) > 25;
      },
      setDirection(dir: 'FORWARD' | 'REVERSE') {
        meta.dirSign = dir === 'REVERSE' ? -1 : 1;
      },
    };
  };

  const hardwareMap = {
    get(typeName: string, deviceName: string) {
      const t = String(typeName);
      if (t.includes('DcMotor')) return makeMotorObj(deviceName);
      if (t.includes('CRServo')) {
        commandPacket.crServos[deviceName] = 0;
        return {
          setPower(p: number) {
            commandPacket.crServos[deviceName] = Math.max(-1, Math.min(1, p));
            emitCommands();
          },
          getPower() {
            return commandPacket.crServos[deviceName] ?? 0;
          },
        };
      }
      if (t.includes('Servo')) {
        commandPacket.servos[deviceName] = 0.5;
        return {
          setPosition(p: number) {
            commandPacket.servos[deviceName] = Math.max(0, Math.min(1, p));
            emitCommands();
          },
          getPosition() {
            return commandPacket.servos[deviceName] ?? 0.5;
          },
        };
      }
      if (t.includes('IMU')) {
        // Default zero-yaw matches starting Rear-facing orientation (Math.PI) just like real FTC BHI260AP IMU
        let imuZeroYaw = Math.PI;
        return {
          getRobotYawPitchRollAngles() {
            syncFromSharedBuffer();
            let relRad = latestSensors.robotHeadingRad - imuZeroYaw;
            while (relRad > Math.PI) relRad -= Math.PI * 2;
            while (relRad < -Math.PI) relRad += Math.PI * 2;
            return {
              getYaw(unit?: string) {
                return unit === 'DEGREES' ? (relRad * 180) / Math.PI : relRad;
              },
              getPitch() {
                return 0;
              },
              getRoll() {
                return 0;
              },
            };
          },
          resetYaw() {
            syncFromSharedBuffer();
            imuZeroYaw = latestSensors.robotHeadingRad;
          },
        };
      }
      if (t.includes('SparkFunOTOS') || t.includes('OTOS')) {
        return {
          getPosition() {
            syncFromSharedBuffer();
            return {
              x: latestSensors.pinpoint.xIn,
              y: latestSensors.pinpoint.yIn,
              h: latestSensors.pinpoint.headingRad,
            };
          },
          resetTracking() {},
          calibrateImu() {},
        };
      }
      if (t.includes('Limelight')) {
        return {
          start() {},
          pipelineSwitch() {},
          getLatestResult() {
            syncFromSharedBuffer();
            const ll = latestSensors.limelight;
            return {
              isValid: () => ll.valid,
              getTx: () => ll.tx,
              getTy: () => ll.ty,
              getTa: () => ll.ta,
              getFiducialId: () => ll.tagId,
              getNeuralTx: () => ll.neuralTx,
              getNeuralTy: () => ll.neuralTy,
              getNeuralTa: () => ll.neuralTa,
              getNeuralClass: () => ll.neuralTargetType,
              getBotpose: () => ({
                x: ll.botPoseXIn,
                y: ll.botPoseYIn,
                headingDeg: ll.botPoseHeadingDeg,
              }),
            };
          },
        };
      }
      if (t.includes('Pinpoint')) {
        return {
          update() {
            syncFromSharedBuffer();
          },
          getPosX: () => latestSensors.pinpoint.xIn,
          getPosY: () => latestSensors.pinpoint.yIn,
          getHeading: () => latestSensors.pinpoint.headingRad,
          getPosition: () => ({
            x: latestSensors.pinpoint.xIn,
            y: latestSensors.pinpoint.yIn,
            heading: latestSensors.pinpoint.headingRad,
          }),
        };
      }
      if (t.includes('LynxModule')) {
        return {
          setBulkCachingMode(mode: 'OFF' | 'AUTO' | 'MANUAL') {
            commandPacket.lynxBulkMode = mode;
            emitCommands();
          },
          clearBulkCache() {},
        };
      }
      return makeMotorObj(deviceName);
    },
    getAll(typeName: string) {
      return [this.get(typeName, 'hub')];
    },
  };

  const formatPrintf = (fmt: string, args: unknown[]): string => {
    let idx = 0;
    return fmt.replace(/%(\.\d+)?([dfs])/g, (_m, prec: string | undefined, spec: string) => {
      const val = args[idx++];
      if (spec === 'f') {
        const digits = prec ? parseInt(prec.slice(1), 10) : 2;
        return Number(val ?? 0).toFixed(digits);
      }
      if (spec === 'd') return String(Math.round(Number(val ?? 0)));
      return String(val ?? '');
    });
  };

  const telemetry = {
    addData(key: string, valueOrFmt: unknown, ...args: unknown[]) {
      const formatted =
        args.length > 0 && typeof valueOrFmt === 'string'
          ? formatPrintf(valueOrFmt, args)
          : typeof valueOrFmt === 'number'
            ? Number.isInteger(valueOrFmt)
              ? String(valueOrFmt)
              : valueOrFmt.toFixed(2)
            : String(valueOrFmt);
      const existing = telemetryLines.find((l) => l.key === key);
      if (existing) existing.value = formatted;
      else telemetryLines.push({ key, value: formatted });
    },
    addLine(text: string) {
      telemetryLines.push({ key: '>', value: text });
    },
    update() {
      self.postMessage({ type: 'TELEMETRY', lines: [...telemetryLines] });
      telemetryLines.length = 0;
    },
  };

  // FTC SDK Enums & Helper Classes
  const DcMotor = {
    RunMode: {
      RUN_WITHOUT_ENCODER: 'RUN_WITHOUT_ENCODER',
      RUN_USING_ENCODER: 'RUN_USING_ENCODER',
      RUN_TO_POSITION: 'RUN_TO_POSITION',
      STOP_AND_RESET_ENCODER: 'STOP_AND_RESET_ENCODER',
    },
    ZeroPowerBehavior: { BRAKE: 'BRAKE', FLOAT: 'FLOAT' },
    Direction: { FORWARD: 'FORWARD', REVERSE: 'REVERSE' },
  };
  const DcMotorEx = DcMotor;
  const LynxModule = {
    BulkCachingMode: { OFF: 'OFF', AUTO: 'AUTO', MANUAL: 'MANUAL' },
  };

  class ElapsedTime {
    private startMs = performance.now();
    reset() {
      this.startMs = performance.now();
    }
    milliseconds() {
      return performance.now() - this.startMs;
    }
    seconds() {
      return (performance.now() - this.startMs) / 1000;
    }
  }

  class Point {
    x: number;
    y: number;
    constructor(x: number, y: number) {
      this.x = x;
      this.y = y;
    }
  }

  class Pose {
    x: number;
    y: number;
    heading: number;
    constructor(x: number, y: number, heading = 0) {
      this.x = x;
      this.y = y;
      this.heading = heading;
    }
    getX() {
      return this.x;
    }
    getY() {
      return this.y;
    }
    getHeading() {
      return this.heading;
    }
  }

  class BezierCurve {
    points: Point[];
    constructor(...pts: Point[]) {
      this.points = pts;
    }
    getPoint(t: number): Point {
      const n = this.points.length - 1;
      if (n <= 0) return this.points[0] ?? new Point(72, 72);
      // De Casteljau evaluation for any degree Bezier
      let pts = this.points.map((p) => ({ x: p.x, y: p.y }));
      while (pts.length > 1) {
        const next: { x: number; y: number }[] = [];
        for (let i = 0; i < pts.length - 1; i++) {
          next.push({
            x: pts[i].x + (pts[i + 1].x - pts[i].x) * t,
            y: pts[i].y + (pts[i + 1].y - pts[i].y) * t,
          });
        }
        pts = next;
      }
      return new Point(pts[0].x, pts[0].y);
    }
  }

  class BezierLine extends BezierCurve {
    constructor(a: Point, b: Point) {
      super(a, b);
    }
  }

  class PIDController {
    private lastErr = 0;
    private integral = 0;
    constructor(public p: number, public i: number, public d: number) {}
    calculate(target: number, current: number, dt = 0.016) {
      const err = target - current;
      this.integral += err * dt;
      const deriv = (err - this.lastErr) / Math.max(0.001, dt);
      this.lastErr = err;
      return this.p * err + this.i * this.integral + this.d * deriv;
    }
  }

  class PIDFCoefficients {
    constructor(public p = 0, public i = 0, public d = 0, public f = 0) {}
  }

  // Pedro Pathing Follower controlling real Mecanum/Swerve drive motors!
  class Follower {
    private activeCurve: BezierCurve | null = null;
    private progress = 0;
    private fl = makeMotorObj('frontLeft');
    private fr = makeMotorObj('frontRight');
    private bl = makeMotorObj('backLeft');
    private br = makeMotorObj('backRight');

    constructor(_hwMap?: unknown) {}

    setStartingPose(pose: Pose) {
      self.postMessage({
        type: 'SET_POSE',
        xIn: pose.x,
        yIn: pose.y,
        headingRad: pose.heading,
      });
    }

    followPath(curve: BezierCurve) {
      this.activeCurve = curve;
      this.progress = 0.05;
    }

    isBusy() {
      return this.activeCurve !== null;
    }

    getPose() {
      syncFromSharedBuffer();
      return new Pose(
        latestSensors.pinpoint.xIn,
        latestSensors.pinpoint.yIn,
        latestSensors.pinpoint.headingRad
      );
    }

    update() {
      syncFromSharedBuffer();
      if (!this.activeCurve) return;
      const target = this.activeCurve.getPoint(Math.min(1, this.progress));
      const curX = latestSensors.pinpoint.xIn;
      const curY = latestSensors.pinpoint.yIn;
      const curHdg = latestSensors.pinpoint.headingRad;

      const dx = target.x - curX;
      const dy = target.y - curY;
      const dist = Math.hypot(dx, dy);

      if (dist < 4.5) {
        this.progress += 0.1;
        if (this.progress >= 1.05) {
          this.activeCurve = null;
          this.fl.setPower(0);
          this.fr.setPower(0);
          this.bl.setPower(0);
          this.br.setPower(0);
          return;
        }
      }

      // World target vector: (worldDx, worldDz) = (dx, -dy) in right-handed Three.js Y-up space.
      // Project onto robot forward=(sin(h), cos(h)) and robot right=(-cos(h), sin(h)):
      const cosH = Math.cos(curHdg);
      const sinH = Math.sin(curHdg);
      const localFwd = Math.max(-0.85, Math.min(0.85, (dx * sinH - dy * cosH) * 0.045));
      const localStrafe = Math.max(-0.85, Math.min(0.85, (-dx * cosH - dy * sinH) * 0.045));

      let turn = 0;
      if (dist > 6.0) {
        const desiredHdg = Math.atan2(dx, -dy);
        let hdgErr = desiredHdg - curHdg;
        while (hdgErr > Math.PI) hdgErr -= Math.PI * 2;
        while (hdgErr < -Math.PI) hdgErr += Math.PI * 2;
        turn = Math.max(-0.45, Math.min(0.45, -hdgErr * 0.55));
      }

      const denom = Math.max(1, Math.abs(localFwd) + Math.abs(localStrafe) + Math.abs(turn));
      this.fl.setPower((localFwd + localStrafe + turn) / denom);
      this.fr.setPower((localFwd - localStrafe - turn) / denom);
      this.bl.setPower((localFwd - localStrafe + turn) / denom);
      this.br.setPower((localFwd + localStrafe - turn) / denom);
    }
  }

  return {
    hardwareMap,
    telemetry,
    DcMotor,
    DcMotorEx,
    LynxModule,
    ElapsedTime,
    Follower,
    Pose,
    Point,
    BezierCurve,
    BezierLine,
    PIDController,
    PIDFCoefficients,
    emitCommands,
    formatPrintf,
    updateRunToPositionMotors,
  };
}

let tickCounter = 0;

self.onmessage = async (event: MessageEvent<WorkerInbound>) => {
  const msg = event.data;

  if (msg.type === 'SENSORS') {
    latestSensors = msg.snapshot;
    return;
  }

  if (msg.type === 'DELTA') {
    latestSensors.gamepad1 = msg.gamepad1;
    latestSensors.gamepad2 = msg.gamepad2;
    latestSensors.motorCurrentA = msg.motorCurrentA;
    latestSensors.limelight.neuralTx = msg.neural.neuralTx;
    latestSensors.limelight.neuralTy = msg.neural.neuralTy;
    latestSensors.limelight.neuralTa = msg.neural.neuralTa;
    latestSensors.limelight.neuralTargetType = msg.neural.neuralTargetType;
    return;
  }

  if (msg.type === 'STOP') {
    stopRequested = true;
    running = false;
    return;
  }

  if (msg.type === 'START') {
    stopRequested = false;
    running = true;
    sharedFloats = msg.sharedBuffer ? new Float64Array(msg.sharedBuffer) : null;

    const transpiled = transpileFtcJavaCore(msg.code);
    if (!transpiled.success) {
      running = false;
      self.postMessage({
        type: 'ERROR',
        error: `Java Compile Error: ${transpiled.error}`,
      });
      return;
    }

    self.postMessage({
      type: 'STATUS',
      status: 'RUNNING',
      className: transpiled.className,
    });

    const rt = createRuntime();
    const delay = (ms: number) => new Promise((r) => setTimeout(r, Math.max(4, ms)));

    const __ftc = {
      toRadians(deg: number) {
        return (deg * Math.PI) / 180;
      },
      toDegrees(rad: number) {
        return (rad * 180) / Math.PI;
      },
      clip(val: number, min: number, max: number) {
        return Math.max(min, Math.min(max, val));
      },
      format(fmt: string, ...args: unknown[]) {
        return rt.formatPrintf(fmt, args);
      },
      async waitForStart() {
        await delay(16);
      },
      async sleep(ms: number) {
        const end = performance.now() + ms;
        while (!stopRequested && performance.now() < end) {
          rt.updateRunToPositionMotors();
          await delay(Math.min(16, Math.max(4, end - performance.now())));
        }
      },
      async idle() {
        rt.updateRunToPositionMotors();
        await delay(14);
      },
      async yieldTick() {
        if (stopRequested) {
          throw new Error('__OPMODE_STOPPED__');
        }
        rt.updateRunToPositionMotors();
        tickCounter++;
        if (tickCounter % 1 === 0) {
          await delay(12);
        }
      },
    };

    const opModeIsActive = () => running && !stopRequested;

    // Live proxy getters for gamepad1/gamepad2 so loops always see freshest inputs
    const gamepad1 = new Proxy({} as EmulatorSensorSnapshot['gamepad1'], {
      get: (_t, prop: string) => (latestSensors.gamepad1 as Record<string, unknown>)[prop],
    });
    const gamepad2 = new Proxy({} as EmulatorSensorSnapshot['gamepad2'], {
      get: (_t, prop: string) => (latestSensors.gamepad2 as Record<string, unknown>)[prop],
    });

    try {
      // eslint-disable-next-line @typescript-eslint/no-implied-eval
      const runnerFactory = new Function(
        '__ftc',
        'hardwareMap',
        'telemetry',
        'gamepad1',
        'gamepad2',
        'opModeIsActive',
        'DcMotor',
        'DcMotorEx',
        'LynxModule',
        'ElapsedTime',
        'Follower',
        'Pose',
        'Point',
        'BezierCurve',
        'BezierLine',
        'PIDController',
        'PIDFCoefficients',
        `return (async () => { ${transpiled.jsBody} });`
      );

      const runner = runnerFactory(
        __ftc,
        rt.hardwareMap,
        rt.telemetry,
        gamepad1,
        gamepad2,
        opModeIsActive,
        rt.DcMotor,
        rt.DcMotorEx,
        rt.LynxModule,
        rt.ElapsedTime,
        rt.Follower,
        rt.Pose,
        rt.Point,
        rt.BezierCurve,
        rt.BezierLine,
        rt.PIDController,
        rt.PIDFCoefficients
      );

      await runner();
      running = false;
      self.postMessage({ type: 'STATUS', status: 'STOPPED' });
    } catch (err) {
      running = false;
      const errMsg = err instanceof Error ? err.message : String(err);
      if (errMsg === '__OPMODE_STOPPED__') {
        self.postMessage({ type: 'STATUS', status: 'STOPPED' });
      } else {
        self.postMessage({ type: 'ERROR', error: `Runtime Error: ${errMsg}` });
      }
    }
  }
};
