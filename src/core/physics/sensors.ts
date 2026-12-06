import type {
  GamePieceSnapshot,
  LimelightCalibration,
  LimelightResult,
  PinpointPose,
} from '../../types/simulation';
import {
  BIOBUZZ_APRILTAGS,
  computeDynamicAprilTags,
  M_TO_INCH,
  worldMToFieldInches,
} from '../../data/biobuzzField';

/**
 * Official Limelight 3A Hardware Specifications (https://limelightvision.io/products/limelight-3a):
 * - Horizontal FOV: 54.5° (±27.25° tx)
 * - Vertical FOV:   42.0° (±21.00° ty)
 * - Sensor:         OV5647 Color Rolling Shutter (640×480 @ 90 FPS)
 */
export const LL3A_HFOV_DEG = 54.5;
export const LL3A_VFOV_DEG = 42.0;
const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;

export const DEFAULT_LIMELIGHT_CALIBRATION: LimelightCalibration = {
  mountHeightM: 0.408,
  mountForwardM: 0.022,
  mountPitchDeg: 15.0, // tilted +15° upward to view elevated BIOBUZZ HIVE AprilTag clusters (IDs 30-45)
  hfovDeg: LL3A_HFOV_DEG,
  vfovDeg: LL3A_VFOV_DEG,
};

/**
 * Virtual Limelight 3A 3D Pinhole Camera Frustum Simulator.
 *
 * Coordinate conventions (right-handed Three.js Y-up):
 *   Camera looks along camFwd = (sin(camYaw), 0, cos(camYaw)), pitched upward by mountPitchDeg.
 *   Camera RIGHT vector is exact right-handed cross product:
 *     camRight = camFwd × up = (-cos(camYaw), 0, sin(camYaw))
 *
 * Official Limelight sign conventions:
 *   tx > 0 : Target is to the RIGHT of crosshair (range -HFOV/2 .. +HFOV/2)
 *   ty > 0 : Target is ABOVE the crosshair       (range -VFOV/2 .. +VFOV/2)
 *   ta     : Apparent target area percentage (0..100%) via perspective solid-angle projection
 */
export function computeLimelight3A(
  robotX: number,
  robotY: number,
  robotZ: number,
  robotYaw: number,
  turretYaw: number,
  pieces: GamePieceSnapshot[],
  latencyMs: number,
  addNoise: boolean,
  calibrationInput?: Partial<LimelightCalibration>,
  hiveTilts?: { redTiltRad: number; blueTiltRad: number }
): LimelightResult {
  const calibration: LimelightCalibration = {
    mountHeightM: calibrationInput?.mountHeightM ?? DEFAULT_LIMELIGHT_CALIBRATION.mountHeightM,
    mountForwardM: calibrationInput?.mountForwardM ?? DEFAULT_LIMELIGHT_CALIBRATION.mountForwardM,
    mountPitchDeg: calibrationInput?.mountPitchDeg ?? DEFAULT_LIMELIGHT_CALIBRATION.mountPitchDeg,
    hfovDeg: calibrationInput?.hfovDeg ?? DEFAULT_LIMELIGHT_CALIBRATION.hfovDeg,
    vfovDeg: calibrationInput?.vfovDeg ?? DEFAULT_LIMELIGHT_CALIBRATION.vfovDeg,
  };
  const camYaw = robotYaw + turretYaw;
  const fwdX = Math.sin(camYaw);
  const fwdZ = Math.cos(camYaw);
  // Exact right-handed camera RIGHT vector: fwd × (0, 1, 0) = (-cos(yaw), 0, sin(yaw))
  const rightX = -Math.cos(camYaw);
  const rightZ = Math.sin(camYaw);

  const camX = robotX + fwdX * calibration.mountForwardM;
  const camY = robotY + calibration.mountHeightM;
  const camZ = robotZ + fwdZ * calibration.mountForwardM;

  const pitchRad = calibration.mountPitchDeg * DEG_TO_RAD;
  const cosP = Math.cos(pitchRad);
  const sinP = Math.sin(pitchRad);

  const halfHfov = calibration.hfovDeg / 2;
  const halfVfov = calibration.vfovDeg / 2;

  /**
   * Projects a world-space point into the exact pitched 3D camera frame.
   * Returns null if behind camera or outside FOV frustum.
   */
  const projectToCamera = (wx: number, wy: number, wz: number) => {
    const dx = wx - camX;
    const dy = wy - camY;
    const dz = wz - camZ;

    // 1. Horizontal yaw frame
    const xHor = dx * rightX + dz * rightZ;
    const zHor = dx * fwdX + dz * fwdZ;
    const yHor = dy;

    // 2. Pitch frame (camera optical axis tilted upward by +pitchRad)
    const zCam = zHor * cosP + yHor * sinP;
    const yCam = -zHor * sinP + yHor * cosP;
    const xCam = xHor;

    if (!Number.isFinite(zCam) || zCam <= 0.15) return null;

    const tx = Math.atan2(xCam, zCam) * RAD_TO_DEG;
    const ty = Math.atan2(yCam, zCam) * RAD_TO_DEG;
    if (!Number.isFinite(tx) || !Number.isFinite(ty) || Math.abs(tx) > halfHfov || Math.abs(ty) > halfVfov) {
      return null;
    }

    return {
      tx,
      ty,
      zCam,
      dist: Math.hypot(dx, dy, dz),
      dx,
      dy,
      dz,
    };
  };

  let bestTag: {
    id: number;
    tx: number;
    ty: number;
    ta: number;
    dist: number;
  } | null = null;

  const activeTags = hiveTilts
    ? computeDynamicAprilTags(hiveTilts.redTiltRad, hiveTilts.blueTiltRad)
    : BIOBUZZ_APRILTAGS;

  for (const tag of activeTags) {
    const proj = projectToCamera(tag.x, tag.y, tag.z);
    if (!proj || proj.dist > 4.6) continue;

    // Full 3D tag normal including optional downward tilt on BIOBUZZ HIVE cells
    const tagPitch = tag.pitchRad ?? 0;
    const tagNormX = Math.sin(tag.yawRad) * Math.cos(tagPitch);
    const tagNormY = Math.sin(tagPitch);
    const tagNormZ = Math.cos(tag.yawRad) * Math.cos(tagPitch);

    // Vector from tag toward camera (enforce realistic ~75° AprilTag 36h11 incidence limit)
    const facingDot =
      (-proj.dx * tagNormX + -proj.dy * tagNormY + -proj.dz * tagNormZ) /
      Math.max(0.001, proj.dist);
    if (!Number.isFinite(facingDot) || facingDot < 0.25) continue;

    // Accurate pinhole area projection: angular width^2 * foreshortening / (HFOV * VFOV)
    const angSpanDeg = 2 * Math.atan2(tag.sizeM / 2, proj.zCam) * RAD_TO_DEG;
    const ta = Math.min(
      60,
      ((angSpanDeg * angSpanDeg) / (calibration.hfovDeg * calibration.vfovDeg)) * 100 * facingDot
    );

    if (!bestTag || ta > bestTag.ta) {
      bestTag = { id: tag.id, tx: proj.tx, ty: proj.ty, ta, dist: proj.dist };
    }
  }

  // Neural detector: uses the EXACT SAME pitched camera frame as AprilTags!
  let bestPiece: {
    type: 'pollen' | 'nectar_red' | 'nectar_blue';
    tx: number;
    ty: number;
    ta: number;
    dist: number;
  } | null = null;

  for (const p of pieces) {
    if (p.heldByRobot) continue;
    const proj = projectToCamera(p.x, p.y, p.z);
    if (!proj || proj.dist < 0.22 || proj.dist > 3.2) continue;

    const dia = p.type === 'pollen' ? 0.0711 : 0.0914;
    const angDeg = 2 * Math.atan2(dia / 2, proj.zCam) * RAD_TO_DEG;
    const ta = Math.min(
      35,
      ((Math.PI * (angDeg / 2) * (angDeg / 2)) / (calibration.hfovDeg * calibration.vfovDeg)) * 100
    );

    if (!bestPiece || proj.dist < bestPiece.dist) {
      bestPiece = { type: p.type, tx: proj.tx, ty: proj.ty, ta, dist: proj.dist };
    }
  }

  const fieldIn = worldMToFieldInches(robotX, robotZ);
  const jitter = addNoise ? Math.sin(performance.now() * 0.037) * 0.14 : 0;
  const tagLocked = bestTag !== null;

  return {
    valid: tagLocked,
    tagId: bestTag?.id ?? -1,
    tx: bestTag ? Math.round((bestTag.tx + jitter) * 100) / 100 : 0,
    ty: bestTag ? Math.round((bestTag.ty + jitter * 0.6) * 100) / 100 : 0,
    ta: bestTag ? Math.round(bestTag.ta * 100) / 100 : 0,
    distanceM: bestTag ? Math.round(bestTag.dist * 100) / 100 : 0,
    // MegaTag BotPose is ONLY valid when an AprilTag is locked!
    botPoseValid: tagLocked,
    botPoseXIn: tagLocked ? Math.round((fieldIn.xIn + (addNoise ? jitter * 0.8 : 0)) * 10) / 10 : 0,
    botPoseYIn: tagLocked ? Math.round((fieldIn.yIn - (addNoise ? jitter * 0.8 : 0)) * 10) / 10 : 0,
    botPoseHeadingDeg: tagLocked
      ? Math.round(((((robotYaw * RAD_TO_DEG) % 360) + 360) % 360) * 10) / 10
      : 0,
    neuralTargetType: bestPiece?.type ?? 'none',
    neuralTx: bestPiece ? Math.round(bestPiece.tx * 100) / 100 : 0,
    neuralTy: bestPiece ? Math.round(bestPiece.ty * 100) / 100 : 0,
    neuralTa: bestPiece ? Math.round(bestPiece.ta * 100) / 100 : 0,
    latencyMs,
  };
}

/**
 * Latency ring buffer so Limelight 3A observations arrive delayed by 15-35ms
 * matching real USB camera pipeline delay on an FTC Control Hub.
 */
export class LimelightLatencyBuffer {
  private queue: { emitAtMs: number; result: LimelightResult }[] = [];
  private latestDelivered: LimelightResult | null = null;

  push(nowMs: number, delayMs: number, result: LimelightResult): LimelightResult {
    if (delayMs <= 1) {
      this.latestDelivered = result;
      return result;
    }
    if (this.latestDelivered === null) {
      this.latestDelivered = result;
    }
    this.queue.push({ emitAtMs: nowMs + delayMs, result });
    while (this.queue.length > 0 && this.queue[0].emitAtMs <= nowMs) {
      this.latestDelivered = this.queue.shift()!.result;
    }
    if (this.queue.length > 30) {
      this.queue.splice(0, this.queue.length - 30);
    }
    return this.latestDelivered;
  }

  reset(): void {
    this.queue.length = 0;
    this.latestDelivered = null;
  }
}

/**
 * Simulates the goBILDA Pinpoint Odometry Computer Pose2D integrator.
 */
export class PinpointOdometrySim {
  private xIn = 72;
  private yIn = 72;
  private headingRad = 0;
  private driftX = 0;
  private driftY = 0;

  reset(worldX: number, worldZ: number, yawRad: number): void {
    const p = worldMToFieldInches(worldX, worldZ);
    this.xIn = p.xIn;
    this.yIn = p.yIn;
    this.headingRad = yawRad;
    this.driftX = 0;
    this.driftY = 0;
  }

  update(
    worldX: number,
    worldZ: number,
    yawRad: number,
    vxMps: number,
    vzMps: number,
    omegaRadPerSec: number,
    dt: number,
    driftEnabled: boolean
  ): PinpointPose {
    if (driftEnabled) {
      const speed = Math.hypot(vxMps, vzMps);
      this.driftX += speed * dt * 0.003 * M_TO_INCH * Math.cos(yawRad);
      this.driftY += speed * dt * 0.003 * M_TO_INCH * Math.sin(yawRad);
    }
    const p = worldMToFieldInches(worldX, worldZ);
    this.xIn = p.xIn + this.driftX;
    this.yIn = p.yIn + this.driftY;
    this.headingRad = yawRad;

    return {
      xIn: Math.round(this.xIn * 100) / 100,
      yIn: Math.round(this.yIn * 100) / 100,
      headingRad: this.headingRad,
      vxInPerSec: Math.round(vxMps * M_TO_INCH * 10) / 10,
      vyInPerSec: Math.round(-vzMps * M_TO_INCH * 10) / 10,
      omegaRadPerSec: Math.round(omegaRadPerSec * 100) / 100,
    };
  }
}
