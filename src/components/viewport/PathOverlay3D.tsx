import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import { usePathStore } from '../../store/usePathStore';
import { simRuntimeBus, useSimStore } from '../../store/useSimStore';
import {
  getTotalPathDuration,
  sampleBezierPath,
  sampleGhostPoseAtTime,
} from '../../core/pathing/bezierMath';
import { fieldInchesToWorldM, worldMToFieldInches } from '../../data/biobuzzField';

/**
 * Interactive 3D Pedro Pathing 3.0 Bezier spline overlay directly on the BIOBUZZ field.
 * Lets users drag waypoints & tangent control handles on the field floor and watch
 * a translucent ghost target robot trace the exact planned trajectory alongside physics.
 */
export const PathOverlay3D: React.FC = () => {
  const workspaceMode = useSimStore((s) => s.workspaceMode);
  const waypoints = usePathStore((s) => s.waypoints);
  const selectedWaypointId = usePathStore((s) => s.selectedWaypointId);
  const constraints = usePathStore((s) => s.constraints);
  const showGhost = usePathStore((s) => s.showGhost);
  const ghostPlaying = usePathStore((s) => s.ghostPlaying);
  const ghostTimeSec = usePathStore((s) => s.ghostTimeSec);
  const selectWaypoint = usePathStore((s) => s.selectWaypoint);
  const updateWaypoint = usePathStore((s) => s.updateWaypoint);
  const setGhostTimeSec = usePathStore((s) => s.setGhostTimeSec);

  const [dragging, setDragging] = useState<{
    wpId: string;
    kind: 'anchor' | 'ctrlIn' | 'ctrlOut';
  } | null>(null);

  const ghostRef = useRef<THREE.Group>(null);
  const playTimeRef = useRef(ghostTimeSec);
  const uiSyncAccumRef = useRef(0);

  // Sync playTimeRef when user scrubs the slider manually (while paused)
  useEffect(() => {
    if (!ghostPlaying) {
      playTimeRef.current = ghostTimeSec;
    }
  }, [ghostPlaying, ghostTimeSec]);

  // Disable OrbitControls while dragging waypoints/handles & guarantee cleanup on window pointerup
  useEffect(() => {
    simRuntimeBus.orbitEnabled = dragging === null;
    if (!dragging) return;
    const handleUp = () => {
      setDragging(null);
      simRuntimeBus.orbitEnabled = true;
    };
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointerup', handleUp);
      simRuntimeBus.orbitEnabled = true;
    };
  }, [dragging]);

  const samples = useMemo(
    () => sampleBezierPath(waypoints, constraints, 28),
    [waypoints, constraints]
  );
  const totalDuration = useMemo(() => getTotalPathDuration(samples), [samples]);

  const splinePoints = useMemo(() => {
    return samples.map((s) => [s.worldX, 0.032, s.worldZ] as [number, number, number]);
  }, [samples]);

  const splineColors = useMemo(() => {
    const maxV = Math.max(10, constraints.maxVelInPerSec);
    return samples.map((s) => {
      const ratio = Math.min(1, s.velocityInPerSec / maxV);
      // Amber slow -> Emerald fast
      const c = new THREE.Color().setHSL(0.08 + ratio * 0.32, 0.9, 0.55);
      return [c.r, c.g, c.b] as [number, number, number];
    });
  }, [samples, constraints.maxVelInPerSec]);

  useFrame((_, delta) => {
    if (!showGhost || samples.length === 0) return;

    let t = playTimeRef.current;
    if (ghostPlaying && totalDuration > 0.05) {
      t = (t + delta) % totalDuration;
      playTimeRef.current = t;
      // Throttle Zustand slider updates to ~15Hz so 3D viewport stays locked at 120 FPS
      uiSyncAccumRef.current += delta;
      if (uiSyncAccumRef.current >= 0.066) {
        uiSyncAccumRef.current = 0;
        setGhostTimeSec(t);
      }
    }

    const pose = sampleGhostPoseAtTime(samples, t);
    if (pose && ghostRef.current) {
      ghostRef.current.position.set(pose.worldX, 0.02, pose.worldZ);
      ghostRef.current.rotation.set(0, pose.headingRad, 0);
    }
  });

  const handleFloorPointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (!dragging) return;
    e.stopPropagation();
    const { xIn, yIn } = worldMToFieldInches(e.point.x, e.point.z);
    const wp = waypoints.find((w) => w.id === dragging.wpId);
    if (!wp) return;

    if (dragging.kind === 'anchor') {
      updateWaypoint(wp.id, {
        xIn: Math.round(xIn * 2) / 2,
        yIn: Math.round(yIn * 2) / 2,
      });
    } else if (dragging.kind === 'ctrlOut') {
      updateWaypoint(wp.id, {
        ctrlOutX: Math.round((xIn - wp.xIn) * 2) / 2,
        ctrlOutY: Math.round((yIn - wp.yIn) * 2) / 2,
      });
    } else if (dragging.kind === 'ctrlIn') {
      updateWaypoint(wp.id, {
        ctrlInX: Math.round((xIn - wp.xIn) * 2) / 2,
        ctrlInY: Math.round((yIn - wp.yIn) * 2) / 2,
      });
    }
  };

  const showOverlay = workspaceMode === 'path' || (workspaceMode === 'code' && showGhost);
  if (!showOverlay) return null;

  return (
    <group>
      {/* Invisible pointer drag plane over carpet when dragging a waypoint */}
      {dragging && (
        <mesh
          position={[0, 0.025, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          onPointerMove={handleFloorPointerMove}
          onPointerUp={() => setDragging(null)}
        >
          <planeGeometry args={[5.5, 5.5]} />
          <meshBasicMaterial visible={false} />
        </mesh>
      )}

      {/* Velocity-Colored Bezier Path Curve */}
      {splinePoints.length >= 2 && (
        <Line
          points={splinePoints}
          vertexColors={splineColors}
          lineWidth={3.2}
        />
      )}

      {/* Interactive Waypoints & Bezier Control Handles */}
      {workspaceMode === 'path' &&
        waypoints.map((wp, idx) => {
          const pos = fieldInchesToWorldM(wp.xIn, wp.yIn);
          const cOut = fieldInchesToWorldM(wp.xIn + wp.ctrlOutX, wp.yIn + wp.ctrlOutY);
          const cIn = fieldInchesToWorldM(wp.xIn + wp.ctrlInX, wp.yIn + wp.ctrlInY);
          const isSelected = wp.id === selectedWaypointId;

          return (
            <group key={wp.id}>
              {/* Waypoint Anchor Puck */}
              <mesh
                position={[pos.x, 0.04, pos.z]}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  selectWaypoint(wp.id);
                  setDragging({ wpId: wp.id, kind: 'anchor' });
                }}
              >
                <cylinderGeometry args={[0.055, 0.055, 0.025, 20]} />
                <meshStandardMaterial
                  color={isSelected ? '#f59e0b' : idx === 0 ? '#22c55e' : '#38bdf8'}
                  emissive={isSelected ? '#b45309' : '#0369a1'}
                  emissiveIntensity={0.6}
                />
              </mesh>

              {/* Heading Arrow */}
              <group position={[pos.x, 0.06, pos.z]} rotation={[0, (wp.headingDeg * Math.PI) / 180, 0]}>
                <mesh position={[0, 0, 0.085]} rotation={[Math.PI / 2, 0, 0]}>
                  <coneGeometry args={[0.022, 0.065, 10]} />
                  <meshBasicMaterial color="#fbbf24" />
                </mesh>
              </group>

              {/* Control Tangent Handles for selected waypoint */}
              {isSelected && (
                <>
                  {idx < waypoints.length - 1 && (
                    <>
                      <Line
                        points={[
                          [pos.x, 0.04, pos.z],
                          [cOut.x, 0.04, cOut.z],
                        ]}
                        color="#94a3b8"
                        lineWidth={1.2}
                        dashed
                        dashSize={0.04}
                        gapSize={0.03}
                      />
                      <mesh
                        position={[cOut.x, 0.04, cOut.z]}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setDragging({ wpId: wp.id, kind: 'ctrlOut' });
                        }}
                      >
                        <sphereGeometry args={[0.036, 12, 12]} />
                        <meshBasicMaterial color="#f59e0b" />
                      </mesh>
                    </>
                  )}
                  {idx > 0 && (
                    <>
                      <Line
                        points={[
                          [pos.x, 0.04, pos.z],
                          [cIn.x, 0.04, cIn.z],
                        ]}
                        color="#94a3b8"
                        lineWidth={1.2}
                        dashed
                        dashSize={0.04}
                        gapSize={0.03}
                      />
                      <mesh
                        position={[cIn.x, 0.04, cIn.z]}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setDragging({ wpId: wp.id, kind: 'ctrlIn' });
                        }}
                      >
                        <sphereGeometry args={[0.036, 12, 12]} />
                        <meshBasicMaterial color="#38bdf8" />
                      </mesh>
                    </>
                  )}
                </>
              )}
            </group>
          );
        })}

      {/* Translucent Ghost Target Robot (17"x17" outline with forward arrow) */}
      {showGhost && (
        <group ref={ghostRef}>
          <mesh position={[0, 0.14, 0]}>
            <boxGeometry args={[0.42, 0.28, 0.43]} />
            <meshBasicMaterial color="#38bdf8" wireframe transparent opacity={0.7} />
          </mesh>
          <mesh position={[0, 0.15, 0.24]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.04, 0.1, 12]} />
            <meshBasicMaterial color="#22c55e" />
          </mesh>
        </group>
      )}
    </group>
  );
};
