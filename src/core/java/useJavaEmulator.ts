import { useCallback, useEffect, useRef } from 'react';
import { createSharedStateBuffer, SAB_IDX } from './sharedBuffer';
import { simRuntimeBus, useSimStore } from '../../store/useSimStore';
import { fieldInchesToWorldM } from '../../data/biobuzzField';
import { sharedInputController } from '../physics/inputController';
import type { EmulatorCommandPacket } from '../../types/java';

/**
 * Manages the FTC Java Web Worker lifecycle, SharedArrayBuffer / postMessage sensor bridge,
 * and telemetry routing without blocking the 120Hz Three.js / Rapier3D loop.
 */
export function useJavaEmulator() {
  const workerRef = useRef<Worker | null>(null);
  const sabRef = useRef<SharedArrayBuffer | null>(null);
  const sabFloatsRef = useRef<Float64Array | null>(null);

  const setEmulatorState = useSimStore((s) => s.setEmulatorState);
  const setTelemetryLines = useSimStore((s) => s.setTelemetryLines);
  const updateRealism = useSimStore((s) => s.updateRealism);

  const stopOpMode = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.postMessage({ type: 'STOP' });
      workerRef.current.terminate();
      workerRef.current = null;
    }
    simRuntimeBus.workerActive = false;
    simRuntimeBus.workerCommands = null;
    setEmulatorState('STOPPED', null);
  }, [setEmulatorState]);

  const startOpMode = useCallback(
    (javaCode: string) => {
      stopOpMode();
      setEmulatorState('INIT', null);
      setTelemetryLines([{ key: 'System', value: 'Compiling & booting FTC Java Worker...' }]);

      const worker = new Worker(new URL('./emulatorWorker.ts', import.meta.url), {
        type: 'module',
      });
      workerRef.current = worker;

      const sab = createSharedStateBuffer();
      sabRef.current = sab;
      sabFloatsRef.current = sab ? new Float64Array(sab) : null;

      worker.onmessage = (ev: MessageEvent) => {
        const msg = ev.data;
        if (msg.type === 'STATUS') {
          if (msg.status === 'RUNNING') {
            simRuntimeBus.workerActive = true;
            setEmulatorState('RUNNING', null);
          } else {
            simRuntimeBus.workerActive = false;
            simRuntimeBus.workerCommands = null;
            setEmulatorState('STOPPED', null);
          }
        } else if (msg.type === 'ERROR') {
          simRuntimeBus.workerActive = false;
          simRuntimeBus.workerCommands = null;
          setEmulatorState('ERROR', msg.error);
        } else if (msg.type === 'TELEMETRY') {
          setTelemetryLines(msg.lines ?? []);
        } else if (msg.type === 'COMMANDS') {
          const cmds = msg.commands as EmulatorCommandPacket;
          simRuntimeBus.workerCommands = cmds;
          if (cmds.lynxBulkMode) {
            updateRealism({ lynxBulkMode: cmds.lynxBulkMode });
          }
        } else if (msg.type === 'SET_POSE') {
          const w = fieldInchesToWorldM(msg.xIn, msg.yIn);
          simRuntimeBus.pendingPoseRequest = {
            worldX: w.x,
            worldZ: w.z,
            yawRad: msg.headingRad ?? 0,
          };
        }
      };

      worker.onerror = (err) => {
        simRuntimeBus.workerActive = false;
        setEmulatorState('ERROR', err.message || 'Worker execution crashed');
      };

      worker.postMessage({
        type: 'START',
        code: javaCode,
        sharedBuffer: sab,
      });
    },
    [setEmulatorState, setTelemetryLines, stopOpMode, updateRealism]
  );

  // Continuously push live physics sensors & gamepads to worker at ~60Hz while running
  useEffect(() => {
    let sabTick = 0;
    let lastGamepadSig = '';
    let lastNeuralSig = '';

    const interval = window.setInterval(() => {
      const worker = workerRef.current;
      const frame = simRuntimeBus.liveFrame;
      if (!worker || !frame) return;

      const { gp1, gp2 } = sharedInputController.readGamepads();

      if (sabFloatsRef.current) {
        const f = sabFloatsRef.current;
        f[SAB_IDX.TIMESTAMP_MS] = performance.now();
        f[SAB_IDX.BATTERY_V] = frame.batteryVoltageV;
        f[SAB_IDX.ROBOT_X_IN] = frame.pinpoint.xIn;
        f[SAB_IDX.ROBOT_Y_IN] = frame.pinpoint.yIn;
        f[SAB_IDX.ROBOT_HEADING_RAD] = frame.robotYaw;
        f[SAB_IDX.LL_VALID] = frame.limelight.valid ? 1 : 0;
        f[SAB_IDX.LL_TAG_ID] = frame.limelight.tagId;
        f[SAB_IDX.LL_TX] = frame.limelight.tx;
        f[SAB_IDX.LL_TY] = frame.limelight.ty;
        f[SAB_IDX.LL_TA] = frame.limelight.ta;
        f[SAB_IDX.LL_POSE_X] = frame.limelight.botPoseXIn;
        f[SAB_IDX.LL_POSE_Y] = frame.limelight.botPoseYIn;
        f[SAB_IDX.LL_POSE_HDG] = frame.limelight.botPoseHeadingDeg;
        f[SAB_IDX.PP_X_IN] = frame.pinpoint.xIn;
        f[SAB_IDX.PP_Y_IN] = frame.pinpoint.yIn;
        f[SAB_IDX.PP_HDG_RAD] = frame.pinpoint.headingRad;
        f[SAB_IDX.FL_TICKS] = frame.motorTicks.frontLeft ?? 0;
        f[SAB_IDX.FR_TICKS] = frame.motorTicks.frontRight ?? 0;
        f[SAB_IDX.BL_TICKS] = frame.motorTicks.backLeft ?? 0;
        f[SAB_IDX.BR_TICKS] = frame.motorTicks.backRight ?? 0;
        f[SAB_IDX.FW_VEL_TPS] = frame.motorVelTps.flywheel ?? 0;
        f[SAB_IDX.TURRET_TICKS] = frame.motorTicks.turret ?? 0;
        f[SAB_IDX.SLIDES_TICKS] = frame.motorTicks.slides ?? 0;

        // SAB already carries all scalar telemetry lock-free; only post lightweight deltas
        // for gamepads, neural detector strings, and low-rate motor current updates!
        sabTick++;
        const gpSig = `${gp1.left_stick_x},${gp1.left_stick_y},${gp1.right_stick_x},${gp1.right_trigger},${gp1.left_bumper},${gp1.a},${gp2.right_stick_x},${gp2.left_stick_y}`;
        const neuralSig = `${frame.limelight.neuralTargetType}:${frame.limelight.neuralTx.toFixed(1)}`;
        if (gpSig !== lastGamepadSig || neuralSig !== lastNeuralSig || sabTick % 6 === 0) {
          lastGamepadSig = gpSig;
          lastNeuralSig = neuralSig;
          worker.postMessage({
            type: 'DELTA',
            gamepad1: gp1,
            gamepad2: gp2,
            motorCurrentA: frame.motorCurrentA,
            neural: {
              neuralTx: frame.limelight.neuralTx,
              neuralTy: frame.limelight.neuralTy,
              neuralTa: frame.limelight.neuralTa,
              neuralTargetType: frame.limelight.neuralTargetType,
            },
          });
        }
        return;
      }

      worker.postMessage({
        type: 'SENSORS',
        snapshot: {
          timestampMs: performance.now(),
          batteryVoltageV: frame.batteryVoltageV,
          robotXIn: frame.pinpoint.xIn,
          robotYIn: frame.pinpoint.yIn,
          robotHeadingRad: frame.robotYaw,
          motorTicks: frame.motorTicks,
          motorVelTps: frame.motorVelTps,
          motorCurrentA: frame.motorCurrentA,
          limelight: {
            valid: frame.limelight.valid,
            tagId: frame.limelight.tagId,
            tx: frame.limelight.tx,
            ty: frame.limelight.ty,
            ta: frame.limelight.ta,
            botPoseXIn: frame.limelight.botPoseXIn,
            botPoseYIn: frame.limelight.botPoseYIn,
            botPoseHeadingDeg: frame.limelight.botPoseHeadingDeg,
            neuralTx: frame.limelight.neuralTx,
            neuralTy: frame.limelight.neuralTy,
            neuralTa: frame.limelight.neuralTa,
            neuralTargetType: frame.limelight.neuralTargetType,
          },
          pinpoint: frame.pinpoint,
          gamepad1: gp1,
          gamepad2: gp2,
        },
      });
    }, 16);

    return () => {
      window.clearInterval(interval);
    };
  }, []);

  // Cleanup on unmount
  useEffect(() => stopOpMode, [stopOpMode]);

  return { startOpMode, stopOpMode };
}
