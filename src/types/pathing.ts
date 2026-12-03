export type HeadingInterpolationMode = 'tangent' | 'linear' | 'constant';

export interface PathWaypoint {
  id: string;
  label: string;
  /** Field coordinates in inches (0..144 on X and Y, Pedro Pathing convention) */
  xIn: number;
  yIn: number;
  /** Target heading in degrees */
  headingDeg: number;
  /** Incoming control handle offset in inches (for cubic Bezier) */
  ctrlInX: number;
  ctrlInY: number;
  /** Outgoing control handle offset in inches */
  ctrlOutX: number;
  ctrlOutY: number;
  headingMode: HeadingInterpolationMode;
  waitSeconds?: number;
  actionTag?: 'none' | 'intake_on' | 'intake_off' | 'shoot_burst' | 'tip_hive';
}

export interface SampledPathPoint {
  t: number;            // 0..1 global normalized parameter
  timeSec: number;
  distanceIn: number;
  xIn: number;
  yIn: number;
  /** Three.js world X, Z in meters */
  worldX: number;
  worldZ: number;
  headingRad: number;
  velocityInPerSec: number;
  curvature: number;
  segmentIndex: number;
}

export interface PathConstraints {
  maxVelInPerSec: number;
  maxAccelInPerSec2: number;
  maxAngularVelDegPerSec: number;
}
