import type { GamePieceSnapshot, LimelightResult, PinpointPose } from '../../types/simulation';
import {
  BIOBUZZ_APRILTAGS,
  M_TO_INCH,
  worldMToFieldInches,
} from '../../data/biobuzzField';

const LL3A_HFOV_DEG = 63.3;
const LL3A_VFOV_DEG = 49.7;
const RAD_TO_DEG = 180 / Math.PI;

/**
 * Virtual Limelight 3A 3D FOV frustum sensor simulator.
 * Projects BIOBUZZ AprilTags into the robot/turret-mounted camera frame to compute
 * authentic tx, ty, ta, fiducial ID, and MegaTag 3D BotPose, plus neural game-piece lock.
 */
export function computeLimelight3A(
  robotX: number,
  robotY: number,
  robotZ: number,
  robotYaw: number,
  turretYaw: number,
  pieces: GamePieceSnapshot[],
  latencyMs: number,
  addNoise: boolean
): LimelightResult {
  // Camera mounts on top of turret/robot at ~0.38m height, pitched slightly up (+10 deg)
  const camYaw = robotYaw + turretYaw;
  const camX = robotX + Math.sin(camYaw) * 0.05;
  const camY = robotY + 0.38;
  const camZ = robotZ + Math.cos(camYaw) * 0.05;
  const camPitchRad = 0.14; // +8 deg upward tilt for AprilTags

  // Forward, right, up basis vectors for camera (Three.js +Z forward when yaw=0)
  const fwdX = Math.sin(camYaw);
  const fwdZ = Math.cos(camYaw);
  const rightX = Math.cos(camYaw);
  const rightZ = -Math.sin(camYaw);

  let bestTag: {
    id: number;
    tx: number;
    ty: number;
    ta: number;
    dist: number;
  } | null = null;

  for (const tag of BIOBUZZ_APRILTAGS) {
    const dx = tag.x - camX;
    const dy = tag.y - camY;
    const dz = tag.z - camZ;

    // Project into camera horizontal/depth frame
    const depth = dx * fwdX + dz * fwdZ;
    if (depth < 0.2 || depth > 4.8) continue;

    // Ensure tag is facing the camera (dot(tagNormal, vecTagToCam) > 0.15)
    const tagNormX = Math.sin(tag.yawRad);
    const tagNormZ = Math.cos(tag.yawRad);
    const facingDot = (-dx * tagNormX + -dz * tagNormZ) / Math.hypot(dx, dz);
    if (facingDot < 0.18) continue;

    const lateral = dx * rightX + dz * rightZ;
    const tx = Math.atan2(lateral, depth) * RAD_TO_DEG;
    const rawPitch = Math.atan2(dy, depth);
    const ty = (rawPitch - camPitchRad) * RAD_TO_DEG;

    if (Math.abs(tx) > LL3A_HFOV_DEG / 2 || Math.abs(ty) > LL3A_VFOV_DEG / 2) {
      continue;
    }

    const dist = Math.hypot(dx, dy, dz);
    // Apparent tag area percentage of image plane
    const angularSizeDeg = (tag.sizeM / Math.max(0.25, dist)) * RAD_TO_DEG;
    const ta = Math.min(45, ((angularSizeDeg * angularSizeDeg) / (LL3A_HFOV_DEG * LL3A_VFOV_DEG)) * 100 * facingDot);

    if (!bestTag || ta > bestTag.ta) {
      bestTag = { id: tag.id, tx, ty, ta, dist };
    }
  }

  // Neural detector: find nearest visible Pollen or Nectar on floor
  let bestPiece: {
    type: 'pollen' | 'nectar_red' | 'nectar_blue';
    tx: number;
    ty: number;
    ta: number;
    dist: number;
  } | null = null;

  for (const p of pieces) {
    if (p.heldByRobot) continue;
    const dx = p.x - camX;
    const dy = p.y - camY;
    const dz = p.z - camZ;
    const depth = dx * fwdX + dz * fwdZ;
    if (depth < 0.25 || depth > 2.8) continue;

    const lateral = dx * rightX + dz * rightZ;
    const tx = Math.atan2(lateral, depth) * RAD_TO_DEG;
    const ty = Math.atan2(dy, depth) * RAD_TO_DEG;
    if (Math.abs(tx) > LL3A_HFOV_DEG / 2 || Math.abs(ty) > LL3A_VFOV_DEG / 2) continue;

    const dist = Math.hypot(dx, dy, dz);
    const dia = p.type === 'pollen' ? 0.071 : 0.091;
    const ang = (dia / Math.max(0.25, dist)) * RAD_TO_DEG;
    const ta = Math.min(30, ((ang * ang) / (LL3A_HFOV_DEG * LL3A_VFOV_DEG)) * 100);
    if (!bestPiece || dist < bestPiece.dist) {
      bestPiece = { type: p.type, tx, ty, ta, dist };
    }
  }

  const fieldIn = worldMToFieldInches(robotX, robotZ);
  const jitter = addNoise ? (Math.sin(performance.now() * 0.037) * 0.18) : 0;

  return {
    valid: bestTag !== null,
    tagId: bestTag?.id ?? -1,
    tx: bestTag ? Math.round((bestTag.tx + jitter) * 100) / 100 : 0,
    ty: bestTag ? Math.round((bestTag.ty + jitter * 0.6) * 100) / 100 : 0,
    ta: bestTag ? Math.round(bestTag.ta * 100) / 100 : 0,
    distanceM: bestTag ? Math.round(bestTag.dist * 100) / 100 : 0,
    botPoseXIn: Math.round((fieldIn.xIn + (addNoise ? jitter * 0.8 : 0)) * 10) / 10,
    botPoseYIn: Math.round((fieldIn.yIn - (addNoise ? jitter * 0.8 : 0)) * 10) / 10,
    botPoseHeadingDeg: Math.round((((robotYaw * RAD_TO_DEG) % 360) + 360) % 360 * 10) / 10,
    neuralTargetType: bestPiece?.type ?? 'none',
    neuralTx: bestPiece ? Math.round(bestPiece.tx * 100) / 100 : 0,
    neuralTy: bestPiece ? Math.round(bestPiece.ty * 100) / 100 : 0,
    neuralTa: bestPiece ? Math.round(bestPiece.ta * 100) / 100 : 0,
    latencyMs,
  };
}

/**
 * Latency ring buffer so Limelight 3A observations arrive delayed by 15-35ms
 * exactly like real USB camera pipeline delay on an FTC robot.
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
      // Small realistic carpet slip accumulation (~0.3% of travel distance)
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
      vyInPerSec: Math.round(vzMps * M_TO_INCH * 10) / 10,
      omegaRadPerSec: Math.round(omegaRadPerSec * 100) / 100,
    };
  }
}
