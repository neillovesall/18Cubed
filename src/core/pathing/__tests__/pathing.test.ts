import { describe, expect, it } from 'vitest';
import {
  getTotalPathDuration,
  sampleBezierPath,
  sampleGhostPoseAtTime,
} from '../bezierMath';
import { generatePedroJavaCode } from '../pedroCodeGen';
import type { PathWaypoint } from '../../../types/pathing';

const TEST_WAYPOINTS: PathWaypoint[] = [
  {
    id: 'w1',
    label: 'Start',
    xIn: 24,
    yIn: 24,
    headingDeg: 0,
    ctrlInX: -10,
    ctrlInY: -10,
    ctrlOutX: 15,
    ctrlOutY: 15,
    headingMode: 'tangent',
    actionTag: 'intake_on',
  },
  {
    id: 'w2',
    label: 'Cluster',
    xIn: 60,
    yIn: 72,
    headingDeg: 90,
    ctrlInX: -12,
    ctrlInY: -12,
    ctrlOutX: 12,
    ctrlOutY: 12,
    headingMode: 'linear',
    actionTag: 'shoot_burst',
  },
  {
    id: 'w3',
    label: 'Flower Shot',
    xIn: 32,
    yIn: 112,
    headingDeg: -30,
    ctrlInX: 10,
    ctrlInY: -10,
    ctrlOutX: -10,
    ctrlOutY: 10,
    headingMode: 'constant',
    actionTag: 'tip_hive',
  },
];

describe('Pedro-Style Bezier Pathing & Java Codegen', () => {
  it('samples monotonic arc-length, timestamps, and velocity constraints along Bezier curves', () => {
    const samples = sampleBezierPath(TEST_WAYPOINTS, {
      maxVelInPerSec: 60,
      maxAccelInPerSec2: 45,
      maxAngularVelDegPerSec: 180,
    });
    expect(samples.length).toBeGreaterThan(40);
    expect(samples[0].xIn).toBeCloseTo(24, 2);
    expect(samples[samples.length - 1].xIn).toBeCloseTo(32, 2);

    for (let i = 1; i < samples.length; i++) {
      expect(samples[i].distanceIn).toBeGreaterThanOrEqual(samples[i - 1].distanceIn);
      expect(samples[i].timeSec).toBeGreaterThanOrEqual(samples[i - 1].timeSec);
      expect(samples[i].velocityInPerSec).toBeLessThanOrEqual(60.01);
    }

    const dur = getTotalPathDuration(samples);
    expect(dur).toBeGreaterThan(1.0);
    const mid = sampleGhostPoseAtTime(samples, dur / 2);
    expect(mid).not.toBeNull();
    expect(mid!.distanceIn).toBeGreaterThan(10);
  });

  it('handles empty and single-waypoint edge cases gracefully', () => {
    expect(sampleBezierPath([])).toHaveLength(0);
    expect(sampleGhostPoseAtTime([], 1.0)).toBeNull();
    const single = sampleBezierPath([TEST_WAYPOINTS[0]]);
    expect(single).toHaveLength(1);
    expect(single[0].xIn).toBe(24);
  });

  it('generates valid Pedro Pathing 3.0 Java OpMode code with action hooks', () => {
    const java = generatePedroJavaCode(TEST_WAYPOINTS, 'TestBiobuzzAuto');
    expect(java).toContain('public class TestBiobuzzAuto extends LinearOpMode');
    expect(java).toContain('new BezierCurve(');
    expect(java).toContain('follower.followPath(');
    expect(java).toContain('flywheel.setVelocity(2150.0)');
    expect(java).toContain('slides.setPower(0.65)');
  });
});
