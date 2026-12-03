import type { PlacedPart } from '../../types/cad';
import type {
  HardwareMapEntry,
  HubBudgetStatus,
  HubMode,
  LynxBulkMode,
  MotorSpec,
  RealismSettings,
} from '../../types/electronics';
import { PARTS_BY_ID } from '../../data/partsCatalog';
import { DEFAULT_MOTOR_SPEC, MOTOR_SPECS } from '../../data/motorSpecs';

/**
 * Automatically wires every placed 3D motor, servo, camera, IMU, and odometry computer
 * onto virtual REV Control + Expansion Hub or Systemcore Beta ports.
 */
export function buildAutoHardwareMap(
  parts: PlacedPart[],
  hubMode: HubMode
): { entries: HardwareMapEntry[]; budget: HubBudgetStatus } {
  const entries: HardwareMapEntry[] = [];
  const usedNames = new Map<string, number>();

  const maxMotors = hubMode === 'systemcore_beta' ? 12 : 8;
  const maxServos = hubMode === 'systemcore_beta' ? 8 : 12; // total 20 actuators on Systemcore
  const maxCameras = hubMode === 'systemcore_beta' ? 4 : 1;

  let motorIdx = 0;
  let servoIdx = 0;
  let i2cIdx = 0;
  let usbIdx = 0;

  const uniqueName = (base: string): string => {
    const count = usedNames.get(base) ?? 0;
    usedNames.set(base, count + 1);
    return count === 0 ? base : `${base}${count + 1}`;
  };

  for (const part of parts) {
    const manifest = PARTS_BY_ID[part.partId];
    if (!manifest?.hardwareBindings) continue;

    for (const binding of manifest.hardwareBindings) {
      // Preserve explicit canonical names from base presets (frontLeft, frontRight, etc.)
      const canonicalDriveNames = new Set(['frontLeft', 'frontRight', 'backLeft', 'backRight']);
      const preferredName = canonicalDriveNames.has(part.name)
        ? binding.deviceType === 'motor'
          ? part.name
          : `${part.name}${binding.deviceType === 'servo' ? 'Steer' : 'Aux'}`
        : binding.defaultName;
      const deviceName = uniqueName(preferredName);

      if (binding.deviceType === 'motor') {
        const port = motorIdx % 4;
        const hubName =
          hubMode === 'systemcore_beta'
            ? 'Systemcore CAN'
            : motorIdx < 4
              ? 'Control Hub'
              : 'Expansion Hub';
        const overBudget = motorIdx >= maxMotors;
        entries.push({
          id: `hw_${entries.length}`,
          deviceName,
          deviceType: 'motor',
          hubName,
          port: hubMode === 'systemcore_beta' ? motorIdx : port,
          bus: hubMode === 'systemcore_beta' ? 'CAN' : 'Motor',
          sourceInstanceId: part.instanceId,
          motorSpecId: binding.motorSpecId ?? DEFAULT_MOTOR_SPEC.id,
          subsystemRole: binding.subsystemRole,
          overBudget,
        });
        motorIdx++;
      } else if (binding.deviceType === 'servo' || binding.deviceType === 'crservo') {
        const port = servoIdx % 6;
        const hubName =
          hubMode === 'systemcore_beta'
            ? 'Systemcore PWM'
            : servoIdx < 6
              ? 'Control Hub'
              : 'Expansion Hub';
        const overBudget = servoIdx >= maxServos;
        entries.push({
          id: `hw_${entries.length}`,
          deviceName,
          deviceType: binding.deviceType,
          hubName,
          port: hubMode === 'systemcore_beta' ? servoIdx : port,
          bus: 'Servo',
          sourceInstanceId: part.instanceId,
          subsystemRole: binding.subsystemRole,
          overBudget,
        });
        servoIdx++;
      } else if (binding.deviceType === 'camera') {
        const overBudget = usbIdx >= maxCameras;
        entries.push({
          id: `hw_${entries.length}`,
          deviceName,
          deviceType: 'camera',
          hubName: hubMode === 'systemcore_beta' ? 'Systemcore USB-C' : 'Control Hub USB',
          port: usbIdx,
          bus: 'USB',
          sourceInstanceId: part.instanceId,
          subsystemRole: binding.subsystemRole,
          overBudget,
        });
        usbIdx++;
      } else if (binding.deviceType === 'odometry' || binding.deviceType === 'imu') {
        entries.push({
          id: `hw_${entries.length}`,
          deviceName,
          deviceType: binding.deviceType,
          hubName: hubMode === 'systemcore_beta' ? 'Systemcore I2C' : 'Control Hub I2C',
          port: i2cIdx % 4,
          bus: 'I2C',
          sourceInstanceId: part.instanceId,
          subsystemRole: binding.subsystemRole,
          overBudget: false,
        });
        i2cIdx++;
      }
    }
  }

  // Ensure an IMU is always available if a hub exists
  if (!entries.some((e) => e.deviceType === 'imu')) {
    entries.push({
      id: `hw_imu_default`,
      deviceName: 'imu',
      deviceType: 'imu',
      hubName: hubMode === 'systemcore_beta' ? 'Systemcore' : 'Control Hub',
      port: 0,
      bus: 'I2C',
      sourceInstanceId: 'builtin_imu',
      overBudget: false,
    });
  }

  const warnings: string[] = [];
  if (motorIdx > maxMotors) {
    warnings.push(`Motor limit exceeded: ${motorIdx}/${maxMotors} (${hubMode === 'rev_standard' ? 'REV Legal' : 'Systemcore'})`);
  }
  if (servoIdx > maxServos) {
    warnings.push(`Servo limit exceeded: ${servoIdx}/${maxServos}`);
  }
  if (usbIdx > maxCameras) {
    warnings.push(`USB Camera bandwidth exceeded: ${usbIdx}/${maxCameras}`);
  }
  if (hubMode === 'systemcore_beta' && motorIdx + servoIdx > 20) {
    warnings.push(`Systemcore Beta total actuator limit exceeded: ${motorIdx + servoIdx}/20`);
  }

  return {
    entries,
    budget: {
      mode: hubMode,
      maxMotors,
      usedMotors: motorIdx,
      maxServos,
      usedServos: servoIdx,
      maxCameras,
      usedCameras: usbIdx,
      isLegal: warnings.length === 0,
      warnings,
    },
  };
}

export interface MotorStepOutput {
  torqueNm: number;
  currentA: number;
  effectiveFreeSpeedRpm: number;
}

/**
 * Solves DC brushed motor electromechanical equations under real bus voltage:
 *   V_app = command * V_bus
 *   omega_free = omega_free_12V * (V_app / 12)
 *   tau = tau_stall_12V * (V_app / 12) - k_damp * omega
 *   I = I_free + (I_stall - I_free) * |tau / tau_stall|
 */
export function solveMotorDynamics(
  specId: string,
  commandPower: number,
  currentRpm: number,
  busVoltageV: number
): MotorStepOutput {
  const spec: MotorSpec = MOTOR_SPECS[specId] ?? DEFAULT_MOTOR_SPEC;
  const cmd = Math.max(-1, Math.min(1, commandPower));
  const voltageRatio = Math.max(0.5, busVoltageV / spec.nominalVoltageV);

  const effectiveFreeSpeedRpm = spec.freeSpeedRpm * voltageRatio;
  const effectiveStallTorque = spec.stallTorqueNm * voltageRatio;

  if (Math.abs(cmd) < 0.005) {
    return {
      torqueNm: 0,
      currentA: 0,
      effectiveFreeSpeedRpm,
    };
  }

  const targetSpeed = cmd * effectiveFreeSpeedRpm;
  const backEmfRatio = currentRpm / Math.max(1, effectiveFreeSpeedRpm);
  const rawTorque = (cmd - backEmfRatio) * effectiveStallTorque;
  const torqueNm = Math.max(-effectiveStallTorque, Math.min(effectiveStallTorque, rawTorque));

  const loadFraction = Math.min(1.15, Math.abs(torqueNm) / Math.max(0.01, spec.stallTorqueNm));
  const currentA =
    Math.abs(cmd) * spec.freeCurrentA +
    loadFraction * (spec.stallCurrentA - spec.freeCurrentA);

  // Subtle back-EMF check so free-spinning motor pulls only free current
  const speedRatio = Math.abs(currentRpm - targetSpeed) / Math.max(1, effectiveFreeSpeedRpm);
  const clampedCurrent = Math.max(spec.freeCurrentA * Math.abs(cmd), currentA * Math.min(1, speedRatio + 0.12));

  return {
    torqueNm,
    currentA: Math.min(spec.stallCurrentA * 1.1, clampedCurrent),
    effectiveFreeSpeedRpm,
  };
}

/**
 * Simulates real 12V 3000mAh NiMH battery voltage sag under robot current load.
 * Resting charged pack ~13.6V, internal resistance ~0.088 ohm -> sags to ~11.2V at 26A peak draw.
 */
export function solveBatteryVoltage(
  nominalV: number,
  totalCurrentA: number,
  sagEnabled: boolean
): number {
  if (!sagEnabled) return nominalV;
  const rInternalOhm = 0.088;
  const sagged = nominalV - totalCurrentA * rInternalOhm;
  return Math.max(10.6, Math.min(14.0, Math.round(sagged * 100) / 100));
}

/**
 * Computes realistic FTC OpMode loop period based on LynxModule bulk caching mode
 * and Control+Expansion Hub I2C/RS485 overhead.
 */
export function computeLynxLoopTimeMs(
  bulkMode: LynxBulkMode,
  realismEnabled: boolean,
  hubMode: HubMode
): number {
  if (!realismEnabled) return 2.5;
  if (hubMode === 'systemcore_beta') {
    return bulkMode === 'OFF' ? 4.2 : 1.8;
  }
  switch (bulkMode) {
    case 'MANUAL':
      return 3.6;
    case 'AUTO':
      return 7.4;
    case 'OFF':
    default:
      return 18.2;
  }
}

export const DEFAULT_REALISM_SETTINGS: RealismSettings = {
  enabled: true,
  limelightLatencyMs: 22,
  lynxBulkMode: 'MANUAL',
  batteryVoltageSag: true,
  motorThermalLimit: false,
  odometryDriftEnabled: false,
  nominalBatteryV: 13.4,
};
