import type { PathConstraints, PathWaypoint, SampledPathPoint } from '../../types/pathing';
import { fieldInchesToWorldM } from '../../data/biobuzzField';

const DEG_TO_RAD = Math.PI / 180;

function evalCubic(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}

function evalCubicDeriv(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const u = 1 - t;
  return 3 * u * u * (p1 - p0) + 6 * u * t * (p2 - p1) + 3 * t * t * (p3 - p2);
}

function evalCubicSecondDeriv(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const u = 1 - t;
  return 6 * u * (p2 - 2 * p1 + p0) + 6 * t * (p3 - 2 * p2 + p1);
}

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(a: number, b: number, t: number): number {
  const diff = normalizeAngle(b - a);
  return a + diff * t;
}

export const DEFAULT_PATH_CONSTRAINTS: PathConstraints = {
  maxVelInPerSec: 68,
  maxAccelInPerSec2: 52,
  maxAngularVelDegPerSec: 240,
};

/**
 * Evaluates a multi-segment cubic Bezier Pedro-style path with curvature-aware
 * velocity limiting and forward/backward trapezoidal acceleration profiling.
 */
export function sampleBezierPath(
  waypoints: PathWaypoint[],
  constraints: PathConstraints = DEFAULT_PATH_CONSTRAINTS,
  samplesPerSegment = 32
): SampledPathPoint[] {
  if (waypoints.length < 2) {
    if (waypoints.length === 1) {
      const wp = waypoints[0];
      const w = fieldInchesToWorldM(wp.xIn, wp.yIn);
      return [
        {
          t: 0,
          timeSec: 0,
          distanceIn: 0,
          xIn: wp.xIn,
          yIn: wp.yIn,
          worldX: w.x,
          worldZ: w.z,
          headingRad: wp.headingDeg * DEG_TO_RAD,
          velocityInPerSec: 0,
          curvature: 0,
          segmentIndex: 0,
        },
      ];
    }
    return [];
  }

  const rawPoints: SampledPathPoint[] = [];
  const segCount = waypoints.length - 1;
  let cumulativeDist = 0;

  for (let s = 0; s < segCount; s++) {
    const a = waypoints[s];
    const b = waypoints[s + 1];

    const p0x = a.xIn;
    const p0y = a.yIn;
    const p1x = a.xIn + a.ctrlOutX;
    const p1y = a.yIn + a.ctrlOutY;
    const p2x = b.xIn + b.ctrlInX;
    const p2y = b.yIn + b.ctrlInY;
    const p3x = b.xIn;
    const p3y = b.yIn;

    const startIdx = s === 0 ? 0 : 1;
    for (let i = startIdx; i <= samplesPerSegment; i++) {
      const u = i / samplesPerSegment;
      const xIn = evalCubic(p0x, p1x, p2x, p3x, u);
      const yIn = evalCubic(p0y, p1y, p2y, p3y, u);
      const dx = evalCubicDeriv(p0x, p1x, p2x, p3x, u);
      const dy = evalCubicDeriv(p0y, p1y, p2y, p3y, u);
      const ddx = evalCubicSecondDeriv(p0x, p1x, p2x, p3x, u);
      const ddy = evalCubicSecondDeriv(p0y, p1y, p2y, p3y, u);

      const speedMag = Math.hypot(dx, dy);
      const curvature =
        speedMag > 1e-4 ? Math.abs(dx * ddy - dy * ddx) / (speedMag * speedMag * speedMag) : 0;

      if (rawPoints.length > 0) {
        const prev = rawPoints[rawPoints.length - 1];
        cumulativeDist += Math.hypot(xIn - prev.xIn, yIn - prev.yIn);
      }

      // Compute heading according to segment heading interpolation mode
      let headingRad: number;
      if (b.headingMode === 'tangent') {
        // Right-handed Three.js Y-up: +yIn maps to -Z Rear, robot fwd = (sin yaw, cos yaw) => yaw = atan2(dx, -dy)
        headingRad = Math.atan2(dx, -dy);
      } else if (b.headingMode === 'constant') {
        headingRad = b.headingDeg * DEG_TO_RAD;
      } else {
        headingRad = lerpAngle(a.headingDeg * DEG_TO_RAD, b.headingDeg * DEG_TO_RAD, u);
      }

      // Centripetal curvature speed cap
      const maxLatAccel = constraints.maxAccelInPerSec2 * 0.85;
      const curvLimit = curvature > 1e-4 ? Math.sqrt(maxLatAccel / curvature) : constraints.maxVelInPerSec;
      const vCap = Math.min(constraints.maxVelInPerSec, curvLimit);

      const world = fieldInchesToWorldM(xIn, yIn);
      rawPoints.push({
        t: (s + u) / segCount,
        timeSec: 0,
        distanceIn: cumulativeDist,
        xIn,
        yIn,
        worldX: world.x,
        worldZ: world.z,
        headingRad,
        velocityInPerSec: vCap,
        curvature,
        segmentIndex: s,
      });
    }
  }

  // Forward acceleration pass
  if (rawPoints.length > 0) {
    rawPoints[0].velocityInPerSec = 4; // small non-zero start impulse
    for (let i = 1; i < rawPoints.length; i++) {
      const ds = Math.max(0.001, rawPoints[i].distanceIn - rawPoints[i - 1].distanceIn);
      const vPrev = rawPoints[i - 1].velocityInPerSec;
      const vMaxReach = Math.sqrt(vPrev * vPrev + 2 * constraints.maxAccelInPerSec2 * ds);
      rawPoints[i].velocityInPerSec = Math.min(rawPoints[i].velocityInPerSec, vMaxReach);
    }

    // Backward deceleration pass
    rawPoints[rawPoints.length - 1].velocityInPerSec = 2;
    for (let i = rawPoints.length - 2; i >= 0; i--) {
      const ds = Math.max(0.001, rawPoints[i + 1].distanceIn - rawPoints[i].distanceIn);
      const vNext = rawPoints[i + 1].velocityInPerSec;
      const vMaxReach = Math.sqrt(vNext * vNext + 2 * constraints.maxAccelInPerSec2 * ds);
      rawPoints[i].velocityInPerSec = Math.min(rawPoints[i].velocityInPerSec, vMaxReach);
    }

    // Integrate timestamps along arc
    let tAccum = 0;
    rawPoints[0].timeSec = 0;
    for (let i = 1; i < rawPoints.length; i++) {
      const ds = rawPoints[i].distanceIn - rawPoints[i - 1].distanceIn;
      const vAvg = Math.max(2.0, (rawPoints[i - 1].velocityInPerSec + rawPoints[i].velocityInPerSec) / 2);
      tAccum += ds / vAvg;
      rawPoints[i].timeSec = tAccum;
    }
  }

  return rawPoints;
}

export function getTotalPathDuration(samples: SampledPathPoint[]): number {
  if (samples.length === 0) return 0;
  return samples[samples.length - 1].timeSec;
}

export function sampleGhostPoseAtTime(
  samples: SampledPathPoint[],
  timeSec: number
): SampledPathPoint | null {
  if (samples.length === 0) return null;
  if (timeSec <= 0) return samples[0];
  const last = samples[samples.length - 1];
  if (timeSec >= last.timeSec) return last;

  // Binary search segment
  let lo = 0;
  let hi = samples.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].timeSec <= timeSec) lo = mid;
    else hi = mid;
  }

  const a = samples[lo];
  const b = samples[hi];
  const span = Math.max(1e-5, b.timeSec - a.timeSec);
  const f = (timeSec - a.timeSec) / span;

  return {
    t: a.t + (b.t - a.t) * f,
    timeSec,
    distanceIn: a.distanceIn + (b.distanceIn - a.distanceIn) * f,
    xIn: a.xIn + (b.xIn - a.xIn) * f,
    yIn: a.yIn + (b.yIn - a.yIn) * f,
    worldX: a.worldX + (b.worldX - a.worldX) * f,
    worldZ: a.worldZ + (b.worldZ - a.worldZ) * f,
    headingRad: lerpAngle(a.headingRad, b.headingRad, f),
    velocityInPerSec: a.velocityInPerSec + (b.velocityInPerSec - a.velocityInPerSec) * f,
    curvature: a.curvature + (b.curvature - a.curvature) * f,
    segmentIndex: a.segmentIndex,
  };
}
