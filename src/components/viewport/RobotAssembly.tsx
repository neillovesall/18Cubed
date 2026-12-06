import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Line, TransformControls } from '@react-three/drei';
import { useCadStore } from '../../store/useCadStore';
import { simRuntimeBus, useSimStore } from '../../store/useSimStore';
import { FTC_SIZING_LIMIT_M } from '../../core/cad/geometryMath';
import { PARTS_BY_ID } from '../../data/partsCatalog';
import { ProceduralPartMesh } from './ProceduralPartMesh';

/**
 * Renders the custom assembled FTC robot in BOTH:
 * 1) CAD Studio Mode: interactive selection, TransformControls gizmo with magnetic
 *    grid/mate snapping, collision highlighting, 18"x18"x18" sizing cube, and 3D CoM.
 * 2) BIOBUZZ Field / Path / Code Mode: 120Hz ref-driven chassis kinematics, articulated
 *    turret rotation, linear slide elevation, and optional 3D ballistic trajectory arc.
 */
export const RobotAssembly: React.FC = () => {
  const workspaceMode = useSimStore((s) => s.workspaceMode);
  const showTrajectory = useSimStore((s) => s.showTrajectory);

  const parts = useCadStore((s) => s.parts);
  const selectedPartId = useCadStore((s) => s.selectedPartId);
  const selectPart = useCadStore((s) => s.selectPart);
  const gizmoMode = useCadStore((s) => s.gizmoMode);
  const updatePartTransform = useCadStore((s) => s.updatePartTransform);
  const sizing = useCadStore((s) => s.sizing);
  const collisions = useCadStore((s) => s.collisions);
  const com = useCadStore((s) => s.com);
  const showSizingCube = useCadStore((s) => s.showSizingCube);
  const showCoM = useCadStore((s) => s.showCoM);
  const showMates = useCadStore((s) => s.showMates);

  const isCadMode = workspaceMode === 'cad';

  const collidingIds = useMemo(() => {
    const s = new Set<string>();
    for (const c of collisions) {
      s.add(c.partAId);
      s.add(c.partBId);
    }
    return s;
  }, [collisions]);

  // Refs for zero-overhead 120Hz SIM animation
  const robotRootRef = useRef<THREE.Group>(null);
  const turretGroupRef = useRef<THREE.Group>(null);
  const slidesGroupRef = useRef<THREE.Group>(null);
  const [selectedObj, setSelectedObj] = useState<THREE.Group | null>(null);
  const trajectoryLineRef = useRef<THREE.Line>(null);

  const handleSelectedGroupRef = useCallback((node: THREE.Group | null) => {
    setSelectedObj(node);
  }, []);

  // Ensure OrbitControls is re-enabled if selection clears or mode switches
  useEffect(() => {
    if (!selectedPartId || !isCadMode) {
      setSelectedObj(null);
      simRuntimeBus.orbitEnabled = true;
    }
  }, [selectedPartId, isCadMode]);

  const trajectoryGeometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pts = new Float32Array(24 * 3);
    g.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    g.setDrawRange(0, 0);
    return g;
  }, []);

  const trajectoryMaterial = useMemo(
    () => new THREE.LineBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.9 }),
    []
  );

  const trajectoryLineObj = useMemo(
    () => new THREE.Line(trajectoryGeometry, trajectoryMaterial),
    [trajectoryGeometry, trajectoryMaterial]
  );

  // Dispose GPU trajectory resources cleanly on unmount
  useEffect(() => {
    return () => {
      trajectoryGeometry.dispose();
      trajectoryMaterial.dispose();
    };
  }, [trajectoryGeometry, trajectoryMaterial]);

  // Partition parts for articulated animation in SIM mode & compute real turret pivot
  const { staticParts, turretParts, slideParts, turretPivot } = useMemo(() => {
    const st = [];
    const tu = [];
    const sl = [];
    for (const p of parts) {
      if (p.slot === 'turret' || p.slot === 'shooter' || p.partId === 'limelight_3a') {
        tu.push(p);
      } else if (p.slot === 'slides') {
        sl.push(p);
      } else {
        st.push(p);
      }
    }
    const turretRing = tu.find((p) => p.slot === 'turret') ?? tu[0];
    const pivot: [number, number] = turretRing
      ? [turretRing.position.x, turretRing.position.z]
      : [0, -0.018];
    return { staticParts: st, turretParts: tu, slideParts: sl, turretPivot: pivot };
  }, [parts]);

  useFrame(() => {
    if (isCadMode) return;
    const frame = simRuntimeBus.liveFrame;
    if (!frame || !robotRootRef.current) return;

    robotRootRef.current.position.set(frame.robotX, 0, frame.robotZ);
    robotRootRef.current.rotation.set(0, frame.robotYaw, 0);

    if (turretGroupRef.current) {
      turretGroupRef.current.rotation.set(0, frame.turretYawRad, 0);
    }
    if (slidesGroupRef.current) {
      slidesGroupRef.current.position.set(0, frame.slideHeightM, 0);
    }

    // Update 3D ballistic trajectory arc directly in GPU buffer
    if (trajectoryLineRef.current) {
      trajectoryLineRef.current.visible = showTrajectory && frame.trajectoryPoints.length > 1;
      if (trajectoryLineRef.current.visible) {
        const attr = trajectoryGeometry.attributes.position as THREE.BufferAttribute;
        const count = Math.min(24, frame.trajectoryPoints.length);
        for (let i = 0; i < count; i++) {
          const pt = frame.trajectoryPoints[i];
          attr.setXYZ(i, pt[0], pt[1], pt[2]);
        }
        attr.needsUpdate = true;
        trajectoryGeometry.setDrawRange(0, count);
      }
    }
  });

  // 18" x 18" x 18" Sizing Cube wireframe points (0.4572m)
  const sizingBoxLines = useMemo(() => {
    const h = FTC_SIZING_LIMIT_M / 2;
    const top = FTC_SIZING_LIMIT_M;
    return [
      // Bottom loop
      [[-h, 0.002, -h], [h, 0.002, -h], [h, 0.002, h], [-h, 0.002, h], [-h, 0.002, -h]],
      // Top loop
      [[-h, top, -h], [h, top, -h], [h, top, h], [-h, top, h], [-h, top, -h]],
      // 4 vertical edges
      [[-h, 0.002, -h], [-h, top, -h]],
      [[h, 0.002, -h], [h, top, -h]],
      [[h, 0.002, h], [h, top, h]],
      [[-h, 0.002, h], [-h, top, h]],
    ] as [number, number, number][][];
  }, []);

  if (isCadMode) {
    const selectedPart = parts.find((p) => p.instanceId === selectedPartId) ?? null;

    return (
      <group key="cad-robot-root" position={[0, 0, 0]} rotation={[0, 0, 0]}>
        {/* All CAD Parts */}
        {parts.map((part) => {
          const isSelected = part.instanceId === selectedPartId;
          const isColliding = collidingIds.has(part.instanceId);
          const manifest = PARTS_BY_ID[part.partId];
          const mates = part.detectedHoles ?? manifest?.mates ?? [];

          return (
            <group
              key={part.instanceId}
              ref={isSelected ? handleSelectedGroupRef : undefined}
              position={[part.position.x, part.position.y, part.position.z]}
              rotation={[part.rotation.x, part.rotation.y, part.rotation.z]}
              scale={[part.scale.x, part.scale.y, part.scale.z]}
            >
              <ProceduralPartMesh
                part={part}
                selected={isSelected}
                colliding={isColliding}
                onSelect={selectPart}
              />
              {/* Optional Mate Connectors */}
              {showMates &&
                mates.slice(0, 6).map((m) => (
                  <mesh key={m.id} position={[m.position.x, m.position.y, m.position.z]}>
                    <sphereGeometry args={[0.005, 8, 8]} />
                    <meshBasicMaterial color={m.boreDiameterMm ? '#22c55e' : '#38bdf8'} />
                  </mesh>
                ))}
            </group>
          );
        })}

        {/* Onshape-Style Transform Gizmo with Magnetic Snapping on Release */}
        {selectedPart && !selectedPart.locked && !selectedPart.hidden && selectedObj && (
          <TransformControls
            key={selectedPart.instanceId}
            object={selectedObj}
            mode={gizmoMode}
            size={0.65}
            onMouseDown={() => {
              simRuntimeBus.orbitEnabled = false;
            }}
            onMouseUp={() => {
              simRuntimeBus.orbitEnabled = true;
              updatePartTransform(
                selectedPart.instanceId,
                {
                  position: {
                    x: selectedObj.position.x,
                    y: selectedObj.position.y,
                    z: selectedObj.position.z,
                  },
                  rotation: {
                    x: selectedObj.rotation.x,
                    y: selectedObj.rotation.y,
                    z: selectedObj.rotation.z,
                  },
                },
                gizmoMode === 'translate',
                true
              );
            }}
          />
        )}

        {/* 18" x 18" x 18" FTC Regulation Sizing Cube */}
        {showSizingCube && (
          <group>
            {sizingBoxLines.map((pts, idx) => (
              <Line
                key={idx}
                points={pts}
                color={sizing.isLegal ? '#f59e0b' : '#ef4444'}
                lineWidth={sizing.isLegal ? 1.4 : 2.4}
                dashed={sizing.isLegal}
                dashSize={0.025}
                gapSize={0.015}
              />
            ))}
          </group>
        )}

        {/* Live 3D Center of Mass (CoM) Crosshair */}
        {showCoM && com.totalMassKg > 0 && (
          <group position={[com.positionM.x, com.positionM.y, com.positionM.z]}>
            <mesh>
              <octahedronGeometry args={[0.018, 0]} />
              <meshBasicMaterial color="#38bdf8" wireframe />
            </mesh>
            <mesh>
              <sphereGeometry args={[0.01, 12, 12]} />
              <meshBasicMaterial color="#f59e0b" />
            </mesh>
            {/* Plumb drop line to floor showing CG footprint */}
            <Line
              points={[
                [0, 0, 0],
                [0, -com.positionM.y, 0],
              ]}
              color="#38bdf8"
              lineWidth={1.2}
              dashed
              dashSize={0.012}
              gapSize={0.008}
            />
          </group>
        )}
      </group>
    );
  }

  // SIM / PATH / CODE Mode: 120Hz articulated robot + ballistic trajectory arc
  return (
    <group key="sim-robot-root">
      <group ref={robotRootRef}>
        {/* Chassis, Intake, Indexer, Electronics */}
        {staticParts.map((part) => (
          <group
            key={part.instanceId}
            position={[part.position.x, part.position.y, part.position.z]}
            rotation={[part.rotation.x, part.rotation.y, part.rotation.z]}
            scale={[part.scale.x, part.scale.y, part.scale.z]}
          >
            <ProceduralPartMesh part={part} />
          </group>
        ))}

        {/* Articulated Rotating Turret + Shooter + Limelight Group */}
        <group position={[turretPivot[0], 0, turretPivot[1]]}>
          <group ref={turretGroupRef}>
            {turretParts.map((part) => (
              <group
                key={part.instanceId}
                position={[
                  part.position.x - turretPivot[0],
                  part.position.y,
                  part.position.z - turretPivot[1],
                ]}
                rotation={[part.rotation.x, part.rotation.y, part.rotation.z]}
                scale={[part.scale.x, part.scale.y, part.scale.z]}
              >
                <ProceduralPartMesh part={part} />
              </group>
            ))}
          </group>
        </group>

        {/* Articulated Prismatic Linear Slides Group */}
        <group ref={slidesGroupRef}>
          {slideParts.map((part) => (
            <group
              key={part.instanceId}
              position={[part.position.x, part.position.y, part.position.z]}
              rotation={[part.rotation.x, part.rotation.y, part.rotation.z]}
              scale={[part.scale.x, part.scale.y, part.scale.z]}
            >
              <ProceduralPartMesh part={part} />
            </group>
          ))}
        </group>
      </group>

      {/* Live 3D Ballistic Trajectory Arc Preview */}
      <primitive object={trajectoryLineObj} ref={trajectoryLineRef} dispose={null} />
    </group>
  );
};
