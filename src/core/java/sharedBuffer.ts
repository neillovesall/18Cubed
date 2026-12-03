/**
 * SharedArrayBuffer state layout for zero-copy high-frequency sync between
 * the 120Hz Rapier3D physics loop and the FTC Java Web Worker.
 * Automatically falls back to postMessage when crossOriginIsolated is false.
 */
export const SAB_FLOAT_COUNT = 48;

export const SAB_IDX = {
  // Sensor section (written by main thread, read by worker)
  TIMESTAMP_MS: 0,
  BATTERY_V: 1,
  ROBOT_X_IN: 2,
  ROBOT_Y_IN: 3,
  ROBOT_HEADING_RAD: 4,
  LL_VALID: 5,
  LL_TAG_ID: 6,
  LL_TX: 7,
  LL_TY: 8,
  LL_TA: 9,
  LL_POSE_X: 10,
  LL_POSE_Y: 11,
  LL_POSE_HDG: 12,
  PP_X_IN: 13,
  PP_Y_IN: 14,
  PP_HDG_RAD: 15,
  FL_TICKS: 16,
  FR_TICKS: 17,
  BL_TICKS: 18,
  BR_TICKS: 19,
  FW_VEL_TPS: 20,
  TURRET_TICKS: 21,
  SLIDES_TICKS: 22,
  // Command section (written by worker, read by main thread)
  CMD_SEQ: 24,
  CMD_FL_PWR: 25,
  CMD_FR_PWR: 26,
  CMD_BL_PWR: 27,
  CMD_BR_PWR: 28,
  CMD_TURRET_PWR: 29,
  CMD_SLIDES_PWR: 30,
  CMD_INTAKE_PWR: 31,
  CMD_FW_VEL_TPS: 32,
  CMD_FIRE_FLAG: 33,
} as const;

export function isSharedArrayBufferAvailable(): boolean {
  try {
    return (
      typeof SharedArrayBuffer !== 'undefined' &&
      (typeof crossOriginIsolated === 'undefined' || crossOriginIsolated)
    );
  } catch {
    return false;
  }
}

export function createSharedStateBuffer(): SharedArrayBuffer | null {
  if (!isSharedArrayBufferAvailable()) return null;
  try {
    return new SharedArrayBuffer(SAB_FLOAT_COUNT * Float64Array.BYTES_PER_ELEMENT);
  } catch {
    return null;
  }
}
