export type HubMode = 'rev_standard' | 'systemcore_beta';

export type LynxBulkMode = 'OFF' | 'AUTO' | 'MANUAL';

export interface MotorSpec {
  id: string;
  name: string;
  vendor: string;
  freeSpeedRpm: number;
  stallTorqueNm: number;
  stallCurrentA: number;
  freeCurrentA: number;
  ticksPerRev: number;
  gearRatio: number;
  nominalVoltageV: number;
}

export interface HardwareMapEntry {
  id: string;
  deviceName: string;
  deviceType: 'motor' | 'servo' | 'crservo' | 'camera' | 'odometry' | 'imu' | 'hub';
  hubName: string;
  port: number;
  bus: 'Motor' | 'Servo' | 'I2C' | 'USB' | 'CAN';
  sourceInstanceId: string;
  motorSpecId?: string;
  subsystemRole?: string;
  overBudget?: boolean;
}

export interface HubBudgetStatus {
  mode: HubMode;
  maxMotors: number;
  usedMotors: number;
  maxServos: number;
  usedServos: number;
  maxCameras: number;
  usedCameras: number;
  isLegal: boolean;
  warnings: string[];
}

export interface RealismSettings {
  enabled: boolean;
  limelightLatencyMs: number;      // 15 - 35ms configurable
  lynxBulkMode: LynxBulkMode;      // OFF (~18ms), AUTO (~7ms), MANUAL (~3.5ms)
  batteryVoltageSag: boolean;      // 13.8V down to 11.2V under load
  motorThermalLimit: boolean;
  odometryDriftEnabled: boolean;
  nominalBatteryV: number;         // e.g. 13.4V
}
