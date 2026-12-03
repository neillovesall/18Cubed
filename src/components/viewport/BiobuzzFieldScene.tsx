import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import {
  BIOBUZZ_APRILTAGS,
  FIELD_HALF_M,
  FIELD_SIZE_M,
  FLOWER_TARGETS,
  GARDEN_ZONES,
  HIVE_SPEC,
  NECTAR_RADIUS_M,
  POLLEN_RADIUS_M,
  TILE_SIZE_M,
  WALL_HEIGHT_M,
} from '../../data/biobuzzField';
import { BiobuzzPhysicsEngine } from '../../core/physics/rapierEngine';
import { sharedInputController } from '../../core/physics/inputController';
import { useCadStore } from '../../store/useCadStore';
import { simRuntimeBus, useSimStore } from '../../store/useSimStore';

/**
 * Generates a crisp high-contrast procedural AprilTag 36h11-style fiducial texture
 * on an offscreen HTML5 canvas so each field tag (IDs 11-16) is visually distinct.
 */
function makeAprilTagTexture(tagId: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#090b10';
    ctx.fillRect(10, 10, size - 20, size - 20);
    // 6x6 deterministic bit grid seeded by tagId
    const cell = (size - 40) / 6;
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 6; c++) {
        const bit = ((tagId * 31 + r * 17 + c * 13 + r * c * 7) % 5) < 2;
        if (bit) {
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(20 + c * cell, 20 + r * cell, cell + 0.5, cell + 0.5);
        }
      }
    }
    ctx.fillStyle = '#090b10';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`ID ${tagId}`, size / 2, size - 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Regulation 12ft x 12ft BIOBUZZ 3D Field + 120Hz Rapier3D Physics Driver.
 * Uses 3 InstancedMesh batches (40 Pollen, 8 Red Nectar, 8 Blue Nectar) updated
 * directly via matrix buffers inside useFrame so 56 dynamic balls run at 120 FPS.
 */
export const BiobuzzFieldScene: React.FC = () => {
  const driveType = useCadStore((s) => s.driveType);
  const com = useCadStore((s) => s.com);
  const parts = useCadStore((s) => s.parts);

  const hubMode = useSimStore((s) => s.hubMode);
  const realism = useSimStore((s) => s.realism);
  const fieldCentric = useSimStore((s) => s.fieldCentric);
  const setScore = useSimStore((s) => s.setScore);
  const setHudSnapshot = useSimStore((s) => s.setHudSnapshot);
  const tickMatchTimer = useSimStore((s) => s.tickMatchTimer);

  const engineRef = useRef<BiobuzzPhysicsEngine | null>(null);
  const lastResetCounterRef = useRef<number>(simRuntimeBus.pendingResetCounter);

  const hiveBeamRef = useRef<THREE.Group>(null);
  const hiveLedMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const pollenInstRef = useRef<THREE.InstancedMesh>(null);
  const nectarRedInstRef = useRef<THREE.InstancedMesh>(null);
  const nectarBlueInstRef = useRef<THREE.InstancedMesh>(null);

  const dummyObj = useMemo(() => new THREE.Object3D(), []);
  const hudTimerRef = useRef(0);
  const fpsCounterRef = useRef({ frames: 0, elapsed: 0, value: 60 });

  // Pre-build AprilTag textures once
  const tagTextures = useMemo(() => {
    const map: Record<number, THREE.CanvasTexture> = {};
    for (const tag of BIOBUZZ_APRILTAGS) {
      map[tag.id] = makeAprilTagTexture(tag.id);
    }
    return map;
  }, []);

  // Initialize Rapier3D physics engine once
  useEffect(() => {
    let disposed = false;
    const engine = new BiobuzzPhysicsEngine();
    engine
      .init({
        driveType,
        robotMassKg: Math.max(6.5, com.totalMassKg + 3.0),
        hasTurret: parts.some((p) => p.slot === 'turret'),
        hasShooter: parts.some((p) => p.slot === 'shooter'),
        hasSlides: parts.some((p) => p.slot === 'slides'),
        hasIntake: parts.some((p) => p.slot === 'intake'),
        hubMode,
        realism,
      })
      .then(() => {
        if (disposed) {
          engine.dispose();
          return;
        }
        engineRef.current = engine;
        simRuntimeBus.liveFrame = engine.getLiveFrame();
        simRuntimeBus.pieces = engine.getGamePieces();
      });

    return () => {
      disposed = true;
      engineRef.current = null;
      engine.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync robot CAD & realism changes seamlessly into live physics without rebuilding field
  useEffect(() => {
    engineRef.current?.applyRobotConfig({
      driveType,
      robotMassKg: Math.max(6.5, com.totalMassKg + 3.0),
      hasTurret: parts.some((p) => p.slot === 'turret'),
      hasShooter: parts.some((p) => p.slot === 'shooter'),
      hasSlides: parts.some((p) => p.slot === 'slides'),
      hasIntake: parts.some((p) => p.slot === 'intake'),
      hubMode,
      realism,
    });
  }, [com.totalMassKg, driveType, hubMode, parts, realism]);

  // 120Hz Physics + InstancedMesh GPU sync loop (0 React setStates per frame!)
  useFrame((_, delta) => {
    const engine = engineRef.current;
    if (!engine) return;

    // Track real FPS
    fpsCounterRef.current.frames += 1;
    fpsCounterRef.current.elapsed += delta;
    if (fpsCounterRef.current.elapsed >= 0.5) {
      fpsCounterRef.current.value = Math.round(
        fpsCounterRef.current.frames / fpsCounterRef.current.elapsed
      );
      simRuntimeBus.fps = fpsCounterRef.current.value;
      fpsCounterRef.current.frames = 0;
      fpsCounterRef.current.elapsed = 0;
    }

    // Check reset / pose / hive test nudge requests
    if (simRuntimeBus.pendingResetCounter !== lastResetCounterRef.current) {
      lastResetCounterRef.current = simRuntimeBus.pendingResetCounter;
      engine.reset();
    }
    if (simRuntimeBus.pendingPoseRequest) {
      const req = simRuntimeBus.pendingPoseRequest;
      simRuntimeBus.pendingPoseRequest = null;
      engine.setRobotPose(req.worldX, req.worldZ, req.yawRad);
    }
    if (simRuntimeBus.pendingHiveNudge !== 0) {
      engine.nudgeHive(simRuntimeBus.pendingHiveNudge);
      simRuntimeBus.pendingHiveNudge = 0;
    }

    // Step Rapier3D physics
    const ctrl = sharedInputController.sampleControlInput(fieldCentric);
    engine.step(delta, ctrl);

    const frame = engine.getLiveFrame();
    const pieces = engine.getGamePieces();
    simRuntimeBus.liveFrame = frame;
    simRuntimeBus.pieces = pieces;

    // Update tipping HIVE beam rotation directly on Three.js ref
    if (hiveBeamRef.current) {
      hiveBeamRef.current.rotation.z = frame.hive.tiltRad;
    }
    if (hiveLedMatRef.current) {
      if (frame.hive.tippedAlliance === 'red') {
        hiveLedMatRef.current.color.set('#ef4444');
        hiveLedMatRef.current.emissive.set('#dc2626');
      } else if (frame.hive.tippedAlliance === 'blue') {
        hiveLedMatRef.current.color.set('#3b82f6');
        hiveLedMatRef.current.emissive.set('#2563eb');
      } else {
        hiveLedMatRef.current.color.set('#f59e0b');
        hiveLedMatRef.current.emissive.set('#92400e');
      }
    }

    // Update all 56 Pollen & Nectar InstancedMesh transforms in 3 GPU uploads
    let pIdx = 0;
    let nrIdx = 0;
    let nbIdx = 0;

    for (const ball of pieces) {
      dummyObj.position.set(ball.x, ball.y, ball.z);
      dummyObj.quaternion.set(ball.qx, ball.qy, ball.qz, ball.qw);
      dummyObj.scale.setScalar(ball.heldByRobot ? 0.88 : 1.0);
      dummyObj.updateMatrix();

      if (ball.type === 'pollen' && pollenInstRef.current && pIdx < 40) {
        pollenInstRef.current.setMatrixAt(pIdx++, dummyObj.matrix);
      } else if (ball.type === 'nectar_red' && nectarRedInstRef.current && nrIdx < 8) {
        nectarRedInstRef.current.setMatrixAt(nrIdx++, dummyObj.matrix);
      } else if (ball.type === 'nectar_blue' && nectarBlueInstRef.current && nbIdx < 8) {
        nectarBlueInstRef.current.setMatrixAt(nbIdx++, dummyObj.matrix);
      }
    }

    if (pollenInstRef.current) pollenInstRef.current.instanceMatrix.needsUpdate = true;
    if (nectarRedInstRef.current) nectarRedInstRef.current.instanceMatrix.needsUpdate = true;
    if (nectarBlueInstRef.current) nectarBlueInstRef.current.instanceMatrix.needsUpdate = true;

    // Push high-rate telemetry sample for Canvas charts (~30Hz) & throttled HUD React state (~10Hz)
    hudTimerRef.current += delta;
    if (hudTimerRef.current >= 0.08) {
      const dtHud = hudTimerRef.current;
      hudTimerRef.current = 0;

      tickMatchTimer(dtHud);
      setScore(engine.getScore());

      const turretDeg = (frame.turretYawRad * 180) / Math.PI;
      const turretErrDeg = frame.limelight.valid ? frame.limelight.tx : 0;

      simRuntimeBus.pushTelemetrySample({
        t: performance.now() / 1000,
        flywheelRpm: frame.flywheelRpm,
        flywheelTargetRpm: frame.flywheelTargetRpm,
        turretAngleDeg: turretDeg,
        turretTargetDeg: turretDeg + turretErrDeg,
        turretErrorDeg: turretErrDeg,
        loopTimeMs: frame.loopTimeMs,
        batteryVoltageV: frame.batteryVoltageV,
        totalCurrentA: frame.totalCurrentA,
      });

      setHudSnapshot({
        flywheelRpm: frame.flywheelRpm,
        flywheelTargetRpm: frame.flywheelTargetRpm,
        turretAngleDeg: Math.round(turretDeg * 10) / 10,
        slideHeightIn: Math.round((frame.slideHeightM / 0.0254) * 10) / 10,
        heldCount: frame.heldPieceIds.length,
        heldTypes: frame.heldPieceTypes,
        batteryVoltageV: frame.batteryVoltageV,
        totalCurrentA: frame.totalCurrentA,
        loopTimeMs: frame.loopTimeMs,
        hiveTiltDeg: Math.round(((frame.hive.tiltRad * 180) / Math.PI) * 10) / 10,
        hiveTipped: frame.hive.tippedAlliance,
        limelightValid: frame.limelight.valid,
        limelightTagId: frame.limelight.tagId,
        limelightTx: frame.limelight.tx,
        limelightTy: frame.limelight.ty,
        limelightTa: frame.limelight.ta,
        limelightPoseXIn: frame.limelight.botPoseXIn,
        limelightPoseYIn: frame.limelight.botPoseYIn,
        limelightPoseHdg: frame.limelight.botPoseHeadingDeg,
        neuralTarget: frame.limelight.neuralTargetType,
        neuralTx: frame.limelight.neuralTx,
        neuralTy: frame.limelight.neuralTy,
        pinpointXIn: frame.pinpoint.xIn,
        pinpointYIn: frame.pinpoint.yIn,
        pinpointHdgDeg: Math.round((((frame.pinpoint.headingRad * 180) / Math.PI) % 360 + 360) % 360 * 10) / 10,
        fps: fpsCounterRef.current.value,
      });
    }
  });

  // Precompute 6x6 foam tile coordinates
  const tileCoords = useMemo(() => {
    const arr: { x: number; z: number; alt: boolean }[] = [];
    for (let ix = 0; ix < 6; ix++) {
      for (let iz = 0; iz < 6; iz++) {
        arr.push({
          x: -FIELD_HALF_M + (ix + 0.5) * TILE_SIZE_M,
          z: -FIELD_HALF_M + (iz + 0.5) * TILE_SIZE_M,
          alt: (ix + iz) % 2 === 0,
        });
      }
    }
    return arr;
  }, []);

  return (
    <group>
      {/* 6x6 FTC Foam Interlocking Tiles (12ft x 12ft) */}
      {tileCoords.map((t, i) => (
        <mesh key={i} position={[t.x, -0.008, t.z]} receiveShadow>
          <boxGeometry args={[TILE_SIZE_M - 0.004, 0.016, TILE_SIZE_M - 0.004]} />
          <meshStandardMaterial
            color={t.alt ? '#222732' : '#1d222c'}
            roughness={0.92}
            metalness={0.05}
          />
        </mesh>
      ))}

      {/* Center Division Tape & Alliance Loading Zone Markings */}
      <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.045, FIELD_SIZE_M]} />
        <meshBasicMaterial color="#e2e8f0" opacity={0.35} transparent />
      </mesh>
      {/* Red Alliance Wing Line */}
      <mesh position={[-1.22, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.04, FIELD_SIZE_M]} />
        <meshBasicMaterial color="#ef4444" opacity={0.65} transparent />
      </mesh>
      {/* Blue Alliance Wing Line */}
      <mesh position={[1.22, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.04, FIELD_SIZE_M]} />
        <meshBasicMaterial color="#3b82f6" opacity={0.65} transparent />
      </mesh>

      {/* Red & Blue Floor GARDENS */}
      {GARDEN_ZONES.map((gz) => {
        const w = gz.maxX - gz.minX;
        const d = gz.maxZ - gz.minZ;
        const cx = (gz.minX + gz.maxX) / 2;
        const cz = (gz.minZ + gz.maxZ) / 2;
        const col = gz.alliance === 'red' ? '#dc2626' : '#2563eb';
        return (
          <group key={gz.id} position={[cx, 0.003, cz]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[w, d]} />
              <meshBasicMaterial color={col} opacity={0.22} transparent />
            </mesh>
            {/* Garden tape border */}
            <mesh position={[0, 0.002, d / 2]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[w, 0.035]} />
              <meshBasicMaterial color={col} />
            </mesh>
            <mesh position={[gz.alliance === 'red' ? w / 2 : -w / 2, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.035, d]} />
              <meshBasicMaterial color={col} />
            </mesh>
          </group>
        );
      })}

      {/* 12" Regulation Perimeter Polycarbonate Walls + Aluminum Top Rails */}
      {[
        { pos: [0, WALL_HEIGHT_M / 2, FIELD_HALF_M + 0.012], args: [FIELD_SIZE_M + 0.05, WALL_HEIGHT_M, 0.02] },
        { pos: [0, WALL_HEIGHT_M / 2, -FIELD_HALF_M - 0.012], args: [FIELD_SIZE_M + 0.05, WALL_HEIGHT_M, 0.02] },
        { pos: [FIELD_HALF_M + 0.012, WALL_HEIGHT_M / 2, 0], args: [0.02, WALL_HEIGHT_M, FIELD_SIZE_M] },
        { pos: [-FIELD_HALF_M - 0.012, WALL_HEIGHT_M / 2, 0], args: [0.02, WALL_HEIGHT_M, FIELD_SIZE_M] },
      ].map((w, idx) => (
        <group key={idx} position={w.pos as [number, number, number]}>
          <mesh>
            <boxGeometry args={w.args as [number, number, number]} />
            <meshStandardMaterial color="#94a3b8" transparent opacity={0.22} roughness={0.18} metalness={0.1} />
          </mesh>
          <mesh position={[0, WALL_HEIGHT_M / 2, 0]}>
            <boxGeometry args={[w.args[0] + 0.004, 0.024, w.args[2] + 0.008]} />
            <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.3} />
          </mesh>
        </group>
      ))}

      {/* Official Field AprilTags (IDs 11-16) */}
      {BIOBUZZ_APRILTAGS.map((tag) => (
        <mesh
          key={tag.id}
          position={[tag.x, tag.y, tag.z]}
          rotation={[0, tag.yawRad, 0]}
        >
          <planeGeometry args={[tag.sizeM, tag.sizeM]} />
          <meshBasicMaterial map={tagTextures[tag.id]} />
        </mesh>
      ))}

      {/* Center BIOBUZZ HIVE Tipping Structure (20 pt dynamic seesaw) */}
      <group position={[0, 0, 0]}>
        {/* Center pivot truss */}
        <mesh position={[0, HIVE_SPEC.pivotHeightM / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.12, HIVE_SPEC.pivotHeightM, 0.28]} />
          <meshStandardMaterial color="#334155" metalness={0.78} roughness={0.32} />
        </mesh>
        {/* Dynamic Tipping Beam */}
        <group ref={hiveBeamRef} position={[0, HIVE_SPEC.center.y, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[HIVE_SPEC.beamWidthM, HIVE_SPEC.beamHeightM, HIVE_SPEC.beamDepthM]} />
            <meshStandardMaterial color="#b45309" metalness={0.45} roughness={0.45} />
          </mesh>
          {/* Red half & Blue half surface inlays */}
          <mesh position={[-HIVE_SPEC.beamWidthM * 0.24, HIVE_SPEC.beamHeightM / 2 + 0.002, 0]}>
            <boxGeometry args={[HIVE_SPEC.beamWidthM * 0.44, 0.004, HIVE_SPEC.beamDepthM * 0.84]} />
            <meshStandardMaterial color="#991b1b" roughness={0.6} />
          </mesh>
          <mesh position={[HIVE_SPEC.beamWidthM * 0.24, HIVE_SPEC.beamHeightM / 2 + 0.002, 0]}>
            <boxGeometry args={[HIVE_SPEC.beamWidthM * 0.44, 0.004, HIVE_SPEC.beamDepthM * 0.84]} />
            <meshStandardMaterial color="#1e40af" roughness={0.6} />
          </mesh>
          {/* Side retaining lip rails */}
          <mesh position={[0, HIVE_SPEC.beamHeightM / 2 + 0.016, HIVE_SPEC.beamDepthM / 2 - 0.012]}>
            <boxGeometry args={[HIVE_SPEC.beamWidthM, 0.032, 0.02]} />
            <meshStandardMaterial color="#f59e0b" metalness={0.7} roughness={0.3} />
          </mesh>
          <mesh position={[0, HIVE_SPEC.beamHeightM / 2 + 0.016, -HIVE_SPEC.beamDepthM / 2 + 0.012]}>
            <boxGeometry args={[HIVE_SPEC.beamWidthM, 0.032, 0.02]} />
            <meshStandardMaterial color="#f59e0b" metalness={0.7} roughness={0.3} />
          </mesh>
          {/* Status Indicator LED Strip */}
          <mesh position={[0, -HIVE_SPEC.beamHeightM / 2 - 0.006, HIVE_SPEC.beamDepthM / 2]}>
            <boxGeometry args={[HIVE_SPEC.beamWidthM * 0.65, 0.014, 0.014]} />
            <meshStandardMaterial ref={hiveLedMatRef} color="#f59e0b" emissive="#92400e" emissiveIntensity={1.5} />
          </mesh>
        </group>
      </group>

      {/* Elevated BIOBUZZ FLOWERS (Red & Blue Scoring Hoops) */}
      {FLOWER_TARGETS.map((fl) => {
        const col = fl.alliance === 'red' ? '#ef4444' : '#3b82f6';
        return (
          <group key={fl.id} position={[fl.x, 0, fl.z]}>
            {/* Stem support */}
            <mesh position={[0, fl.y / 2, 0]} castShadow>
              <cylinderGeometry args={[0.036, 0.044, fl.y, 16]} />
              <meshStandardMaterial color="#475569" metalness={0.82} roughness={0.28} />
            </mesh>
            {/* Scoring basket cup */}
            <mesh position={[0, fl.y - 0.04, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[fl.rimRadiusM, fl.rimRadiusM * 0.78, 0.11, 20, 1, true]} />
              <meshStandardMaterial color={col} side={THREE.DoubleSide} metalness={0.35} roughness={0.4} transparent opacity={0.78} />
            </mesh>
            {/* Bottom cup floor */}
            <mesh position={[0, fl.y - 0.09, 0]}>
              <cylinderGeometry args={[fl.rimRadiusM * 0.78, fl.rimRadiusM * 0.78, 0.016, 18]} />
              <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.5} />
            </mesh>
            {/* Bright top rim torus */}
            <mesh position={[0, fl.y + 0.012, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[fl.rimRadiusM, 0.014, 10, 28]} />
              <meshStandardMaterial color="#facc15" emissive="#ca8a04" emissiveIntensity={0.6} metalness={0.6} roughness={0.25} />
            </mesh>
          </group>
        );
      })}

      {/* InstancedMesh #1: 40 POLLEN (71mm / 2.8in light yellow balls) */}
      <instancedMesh ref={pollenInstRef} args={[undefined, undefined, 40]} castShadow receiveShadow>
        <sphereGeometry args={[POLLEN_RADIUS_M, 14, 14]} />
        <meshStandardMaterial color="#facc15" roughness={0.52} metalness={0.05} />
      </instancedMesh>

      {/* InstancedMesh #2: 8 RED NECTAR (91mm / 3.6in heavier alliance balls) */}
      <instancedMesh ref={nectarRedInstRef} args={[undefined, undefined, 8]} castShadow receiveShadow>
        <sphereGeometry args={[NECTAR_RADIUS_M, 16, 16]} />
        <meshStandardMaterial color="#ef4444" roughness={0.38} metalness={0.12} />
      </instancedMesh>

      {/* InstancedMesh #3: 8 BLUE NECTAR (91mm / 3.6in heavier alliance balls) */}
      <instancedMesh ref={nectarBlueInstRef} args={[undefined, undefined, 8]} castShadow receiveShadow>
        <sphereGeometry args={[NECTAR_RADIUS_M, 16, 16]} />
        <meshStandardMaterial color="#3b82f6" roughness={0.38} metalness={0.12} />
      </instancedMesh>
    </group>
  );
};
