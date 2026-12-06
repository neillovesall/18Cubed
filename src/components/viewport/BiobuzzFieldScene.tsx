import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { toast } from 'sonner';
import {
  FIELD_HALF_M,
  FIELD_SIZE_M,
  FLOWER_TARGETS,
  GARDEN_ZONES,
  HIVE_SPEC,
  HIVE_TAG_LOCAL_Y_IN,
  HIVE_TAG_LOCAL_Z_IN,
  HIVE_TAG_X_OFFSETS_IN,
  INCH_TO_M,
  NECTAR_RADIUS_M,
  POLLEN_RADIUS_M,
  WALL_HEIGHT_M,
} from '../../data/biobuzzField';
import { BiobuzzPhysicsEngine } from '../../core/physics/rapierEngine';
import { sharedInputController } from '../../core/physics/inputController';
import { useCadStore } from '../../store/useCadStore';
import { simRuntimeBus, useSimStore } from '../../store/useSimStore';
import { useUiStore } from '../../store/useUiStore';
import { BiobuzzGlbField, loadBiobuzzElementGeometries, makeAprilTagTexture } from './BiobuzzGlbField';

/**
 * Official 2026–2027 BIOBUZZ 3D Field + 120Hz Rapier3D Physics Driver.
 * Renders the decimated official FIRST BIOBUZZ CAD GLB (`field.glb`) + perforated
 * 26-hole Pollen & Nectar (`elements.glb`) with live bi-stable Red & Blue HIVE pivots
 * (including mounted AprilTags 30–45 pivoting with the trays) and automatic procedural fallback.
 */
export const BiobuzzFieldScene: React.FC = () => {
  const driveType = useCadStore((s) => s.driveType);
  const com = useCadStore((s) => s.com);
  const parts = useCadStore((s) => s.parts);

  const hubMode = useSimStore((s) => s.hubMode);
  const realism = useSimStore((s) => s.realism);
  const limelightCalibration = useSimStore((s) => s.limelightCalibration);
  const updateLimelightCalibration = useSimStore((s) => s.updateLimelightCalibration);
  const pidGains = useSimStore((s) => s.pidGains);
  const flowersUnlocked = useSimStore((s) => s.flowersUnlocked);
  const fieldCentric = useSimStore((s) => s.fieldCentric);
  const setScore = useSimStore((s) => s.setScore);
  const setHudSnapshot = useSimStore((s) => s.setHudSnapshot);
  const tickMatchTimer = useSimStore((s) => s.tickMatchTimer);
  const theme = useUiStore((s) => s.theme);
  const graphicsQuality = useUiStore((s) => s.graphicsQuality);
  const setGraphicsQuality = useUiStore((s) => s.setGraphicsQuality);
  const lowFpsPromptDismissed = useUiStore((s) => s.lowFpsPromptDismissed);
  const dismissLowFpsPrompt = useUiStore((s) => s.dismissLowFpsPrompt);
  const isLightTheme = theme === 'light';
  const useGlbField = graphicsQuality !== 'performance';
  const usePerforatedBalls = graphicsQuality === 'high';

  const engineRef = useRef<BiobuzzPhysicsEngine | null>(null);
  const lastResetCounterRef = useRef<number>(simRuntimeBus.pendingResetCounter);
  const lastCadLlYRef = useRef<number | null>(null);

  const glbRedTrayRef = useRef<THREE.Group | null>(null);
  const glbBlueTrayRef = useRef<THREE.Group | null>(null);
  const fallbackRedTrayRef = useRef<THREE.Group>(null);
  const fallbackBlueTrayRef = useRef<THREE.Group>(null);
  const [glbLoaded, setGlbLoaded] = useState(false);

  // Official perforated 26-hole Pollen & Nectar BufferGeometries (from elements.glb)
  const [elementGeoms, setElementGeoms] = useState<{
    pollen: THREE.BufferGeometry;
    nectar: THREE.BufferGeometry;
  } | null>(null);

  const pollenInstRef = useRef<THREE.InstancedMesh>(null);
  const nectarRedInstRef = useRef<THREE.InstancedMesh>(null);
  const nectarBlueInstRef = useRef<THREE.InstancedMesh>(null);

  const dummyObj = useMemo(() => new THREE.Object3D(), []);
  const hudTimerRef = useRef(0);
  const fpsCounterRef = useRef({ frames: 0, elapsed: 0, value: 60 });
  const lowFpsSecondsRef = useRef(0);
  const lowFpsPromptShownRef = useRef(false);

  // Reset FPS safeguard accumulator and tray refs cleanly when toggling Graphics LOD
  useEffect(() => {
    lowFpsSecondsRef.current = 0;
    if (graphicsQuality === 'performance') {
      glbRedTrayRef.current = null;
      glbBlueTrayRef.current = null;
      setGlbLoaded(false);
    }
  }, [graphicsQuality]);

  // Lightweight LOD ball geometries (12x10 for Balanced, 10x8 for Performance — saves ~119k tris/frame!)
  const balancedPollenGeom = useMemo(() => new THREE.SphereGeometry(POLLEN_RADIUS_M, 12, 10), []);
  const balancedNectarGeom = useMemo(() => new THREE.SphereGeometry(NECTAR_RADIUS_M, 12, 10), []);
  const perfPollenGeom = useMemo(() => new THREE.SphereGeometry(POLLEN_RADIUS_M, 10, 8), []);
  const perfNectarGeom = useMemo(() => new THREE.SphereGeometry(NECTAR_RADIUS_M, 10, 8), []);

  useEffect(() => {
    return () => {
      balancedPollenGeom.dispose();
      balancedNectarGeom.dispose();
      perfPollenGeom.dispose();
      perfNectarGeom.dispose();
    };
  }, [balancedPollenGeom, balancedNectarGeom, perfPollenGeom, perfNectarGeom]);

  useEffect(() => {
    if (!usePerforatedBalls) return;
    let active = true;
    loadBiobuzzElementGeometries().then((loaded) => {
      if (active && loaded) setElementGeoms(loaded);
    });
    return () => {
      active = false;
    };
  }, [usePerforatedBalls]);

  const handleGlbTraysReady = useCallback(
    (trays: { red: THREE.Group | null; blue: THREE.Group | null; loaded: boolean }) => {
      glbRedTrayRef.current = trays.red;
      glbBlueTrayRef.current = trays.blue;
      setGlbLoaded(trays.loaded);
    },
    []
  );

  const showProceduralField = !useGlbField || !glbLoaded;

  // Lazily allocate procedural AprilTag textures ONLY when Performance/fallback field is active, and dispose cleanly
  const [proceduralTagTextures, setProceduralTagTextures] = useState<Record<number, THREE.CanvasTexture>>({});
  useEffect(() => {
    if (!showProceduralField) return;
    const map: Record<number, THREE.CanvasTexture> = {};
    for (let id = 30; id <= 45; id++) {
      map[id] = makeAprilTagTexture(id);
    }
    setProceduralTagTextures(map);
    return () => {
      for (const tex of Object.values(map)) {
        tex.dispose();
      }
      setProceduralTagTextures({});
    };
  }, [showProceduralField]);

  // Initialize Rapier3D physics engine once
  useEffect(() => {
    let disposed = false;
    const engine = new BiobuzzPhysicsEngine();
    engine
      .init({
        driveType,
        robotMassKg: Math.max(6.5, com.totalMassKg + 2.5),
        hasTurret: parts.some((p) => p.slot === 'turret' && !p.hidden),
        hasShooter: parts.some((p) => p.slot === 'shooter' && !p.hidden),
        hasSlides: parts.some((p) => p.slot === 'slides' && !p.hidden),
        hasIntake: parts.some((p) => p.slot === 'intake' && !p.hidden),
        hubMode,
        realism,
        limelightCal: limelightCalibration,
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

  // Sync CAD Limelight Y changes into calibration store ONLY when user moves the CAD part,
  // so adjusting the Mount Height slider inside LimelightPip always takes live effect!
  useEffect(() => {
    const llPart = parts.find((p) => p.partId === 'limelight_3a' && !p.hidden);
    if (!llPart) return;
    if (lastCadLlYRef.current !== null && Math.abs(llPart.position.y - lastCadLlYRef.current) > 0.002) {
      updateLimelightCalibration({ mountHeightM: llPart.position.y });
    }
    lastCadLlYRef.current = llPart.position.y;
  }, [parts, updateLimelightCalibration]);

  // Sync CAD changes, Limelight calibration, live PID gains & realism seamlessly into physics
  useEffect(() => {
    engineRef.current?.applyRobotConfig({
      driveType,
      robotMassKg: Math.max(6.5, com.totalMassKg + 2.5),
      hasTurret: parts.some((p) => p.slot === 'turret' && !p.hidden),
      hasShooter: parts.some((p) => p.slot === 'shooter' && !p.hidden),
      hasSlides: parts.some((p) => p.slot === 'slides' && !p.hidden),
      hasIntake: parts.some((p) => p.slot === 'intake' && !p.hidden),
      hubMode,
      realism,
      limelightCal: limelightCalibration,
      flowersUnlocked,
      pidGains,
    });
  }, [com.totalMassKg, driveType, flowersUnlocked, hubMode, limelightCalibration, parts, pidGains, realism]);

  // 120Hz Physics + InstancedMesh GPU sync loop (0 React setStates per frame!)
  useFrame((_, delta) => {
    const engine = engineRef.current;
    if (!engine) return;

    fpsCounterRef.current.frames += 1;
    fpsCounterRef.current.elapsed += delta;
    if (fpsCounterRef.current.elapsed >= 0.5) {
      const windowElapsed = fpsCounterRef.current.elapsed;
      const measuredFps = Math.round(fpsCounterRef.current.frames / windowElapsed);
      fpsCounterRef.current.value = measuredFps;
      simRuntimeBus.fps = measuredFps;
      fpsCounterRef.current.frames = 0;
      fpsCounterRef.current.elapsed = 0;

      // Auto-Performance Safeguard: if sustained FPS < 22 for >= 3.5s in High CAD mode
      // (including 0-1 FPS stalls on software/integrated GPUs), offer 1-click Performance LOD
      if (
        graphicsQuality === 'high' &&
        !lowFpsPromptDismissed &&
        !lowFpsPromptShownRef.current
      ) {
        if (measuredFps < 22) {
          lowFpsSecondsRef.current += windowElapsed;
          if (lowFpsSecondsRef.current >= 3.5) {
            lowFpsPromptShownRef.current = true;
            toast.warning(`Low framerate detected (${measuredFps} FPS on 401k-tri CAD field)`, {
              description: 'Switch to Performance LOD (~15k tris, 96% lighter) for smooth 60 FPS on integrated GPUs.',
              duration: 9000,
              action: {
                label: 'Use Performance LOD',
                onClick: () => setGraphicsQuality('performance'),
              },
              onDismiss: () => dismissLowFpsPrompt(),
            });
          }
        } else {
          lowFpsSecondsRef.current = 0;
        }
      }
    }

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

    const ctrl = sharedInputController.sampleControlInput(fieldCentric);
    engine.step(delta, ctrl);

    const frame = engine.getLiveFrame();
    const pieces = engine.getGamePieces();
    simRuntimeBus.liveFrame = frame;
    simRuntimeBus.pieces = pieces;

    // Drive REAL GLB Red & Blue HIVE trays directly around exact CAD hinges (trays in field.glb are modeled horizontal 0°)
    if (glbRedTrayRef.current) {
      glbRedTrayRef.current.rotation.x = frame.hive.red.tiltRad;
    }
    if (glbBlueTrayRef.current) {
      glbBlueTrayRef.current.rotation.x = frame.hive.blue.tiltRad;
    }
    if (fallbackRedTrayRef.current) {
      fallbackRedTrayRef.current.rotation.x = frame.hive.red.tiltRad;
    }
    if (fallbackBlueTrayRef.current) {
      fallbackBlueTrayRef.current.rotation.x = frame.hive.blue.tiltRad;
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
        hiveTiltDeg: Math.round(((frame.hive.red.tiltRad * 180) / Math.PI) * 10) / 10,
        redHiveTiltDeg: Math.round(((frame.hive.red.tiltRad * 180) / Math.PI) * 10) / 10,
        blueHiveTiltDeg: Math.round(((frame.hive.blue.tiltRad * 180) / Math.PI) * 10) / 10,
        redHiveLoadG: frame.hive.red.loadGrams,
        blueHiveLoadG: frame.hive.blue.loadGrams,
        hiveTipped: frame.hive.tippedAlliance,
        limelightValid: frame.limelight.valid,
        limelightTagId: frame.limelight.tagId,
        limelightTx: frame.limelight.tx,
        limelightTy: frame.limelight.ty,
        limelightTa: frame.limelight.ta,
        limelightBotPoseValid: frame.limelight.botPoseValid,
        limelightPoseXIn: frame.limelight.botPoseXIn,
        limelightPoseYIn: frame.limelight.botPoseYIn,
        limelightPoseHdg: frame.limelight.botPoseHeadingDeg,
        neuralTarget: frame.limelight.neuralTargetType,
        neuralTx: frame.limelight.neuralTx,
        neuralTy: frame.limelight.neuralTy,
        pinpointXIn: frame.pinpoint.xIn,
        pinpointYIn: frame.pinpoint.yIn,
        pinpointHdgDeg:
          Math.round(((((frame.pinpoint.headingRad * 180) / Math.PI) % 360 + 360) % 360) * 10) / 10,
        fps: fpsCounterRef.current.value,
      });
    }
  });

  const floorTileTexture = useMemo(() => {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const cell = size / 6;
      for (let ix = 0; ix < 6; ix++) {
        for (let iz = 0; iz < 6; iz++) {
          const alt = (ix + iz) % 2 === 0;
          ctx.fillStyle = isLightTheme
            ? alt ? '#4b5563' : '#3f4754'
            : alt ? '#222732' : '#1d222c';
          ctx.fillRect(ix * cell, iz * cell, cell, cell);
          ctx.strokeStyle = isLightTheme ? 'rgba(15,23,42,0.18)' : 'rgba(255,255,255,0.06)';
          ctx.lineWidth = 1;
          ctx.strokeRect(ix * cell + 0.5, iz * cell + 0.5, cell - 1, cell - 1);
        }
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    return tex;
  }, [isLightTheme]);

  useEffect(() => {
    return () => {
      floorTileTexture.dispose();
    };
  }, [floorTileTexture]);

  const pollenGeo =
    usePerforatedBalls && elementGeoms
      ? elementGeoms.pollen
      : graphicsQuality === 'performance'
        ? perfPollenGeom
        : balancedPollenGeom;
  const nectarGeo =
    usePerforatedBalls && elementGeoms
      ? elementGeoms.nectar
      : graphicsQuality === 'performance'
        ? perfNectarGeom
        : balancedNectarGeom;

  const localTagYOffsetM = (HIVE_TAG_LOCAL_Z_IN - HIVE_SPEC.pivotHeightM / INCH_TO_M) * INCH_TO_M - 0.002;
  const localTagZOffsetM = HIVE_TAG_LOCAL_Y_IN * INCH_TO_M;
  const tagSizeM = 3.25 * INCH_TO_M;
  const trayDeckYOffsetM = localTagYOffsetM + 0.014;

  return (
    <group>
      {/* Official FIRST BIOBUZZ Field GLB (High CAD & Balanced modes) */}
      {useGlbField && (
        <BiobuzzGlbField isLightTheme={isLightTheme} onTraysReady={handleGlbTraysReady} />
      )}

      {/* Lightweight Articulated Procedural BIOBUZZ Field (~15k tris, 1-draw-call foam floor, exact STEP v26-27.2 coordinates) */}
      {showProceduralField && (
        <group>
          <mesh position={[0, -0.001, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow={graphicsQuality === 'high'}>
            <planeGeometry args={[FIELD_SIZE_M, FIELD_SIZE_M]} />
            <meshLambertMaterial map={floorTileTexture} />
          </mesh>

          {/* Perimeter Walls */}
          {[
            { pos: [0, WALL_HEIGHT_M / 2, FIELD_HALF_M + 0.012], args: [FIELD_SIZE_M + 0.05, WALL_HEIGHT_M, 0.02] },
            { pos: [0, WALL_HEIGHT_M / 2, -FIELD_HALF_M - 0.012], args: [FIELD_SIZE_M + 0.05, WALL_HEIGHT_M, 0.02] },
            { pos: [FIELD_HALF_M + 0.012, WALL_HEIGHT_M / 2, 0], args: [0.02, WALL_HEIGHT_M, FIELD_SIZE_M] },
            { pos: [-FIELD_HALF_M - 0.012, WALL_HEIGHT_M / 2, 0], args: [0.02, WALL_HEIGHT_M, FIELD_SIZE_M] },
          ].map((w, idx) => (
            <mesh key={idx} position={w.pos as [number, number, number]}>
              <boxGeometry args={w.args as [number, number, number]} />
              <meshLambertMaterial color="#94a3b8" transparent opacity={0.16} depthWrite={false} />
            </mesh>
          ))}

          {/* Dual Alliance HIVE A-Frame + Articulated Trays with Dynamic Tilting AprilTags 30-45 */}
          <group>
            {[-0.603, 0.603].map((fx, i) => (
              <group key={i} position={[fx, 0, 0]}>
                <mesh position={[0, 0.022, 0]}>
                  <boxGeometry args={[0.042, 0.042, 0.99]} />
                  <meshLambertMaterial color="#94a3b8" />
                </mesh>
                {/* Angled A-Frame legs matching official BIOBUZZ A-frame silhouette */}
                <mesh position={[0, HIVE_SPEC.pivotHeightM * 0.5, -0.24]} rotation={[-0.36, 0, 0]}>
                  <boxGeometry args={[0.032, HIVE_SPEC.pivotHeightM * 1.07, 0.036]} />
                  <meshLambertMaterial color="#cbd5e1" />
                </mesh>
                <mesh position={[0, HIVE_SPEC.pivotHeightM * 0.5, 0.24]} rotation={[0.36, 0, 0]}>
                  <boxGeometry args={[0.032, HIVE_SPEC.pivotHeightM * 1.07, 0.036]} />
                  <meshLambertMaterial color="#cbd5e1" />
                </mesh>
              </group>
            ))}
            {/* Central horizontal axle shaft & A-frame center tie plate */}
            <mesh position={[0, HIVE_SPEC.pivotHeightM, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.014, 0.014, 1.24, 10]} />
              <meshLambertMaterial color="#94a3b8" />
            </mesh>
            <mesh position={[0, HIVE_SPEC.pivotHeightM * 0.68, 0]}>
              <boxGeometry args={[1.16, 0.08, 0.022]} />
              <meshLambertMaterial color="#e2e8f0" />
            </mesh>

            {/* Red Alliance Pivoting HIVE Tray (Tags 30-33 Rear, 34-37 Audience) */}
            <group
              ref={fallbackRedTrayRef}
              position={[-HIVE_SPEC.pivotXOffsetM, HIVE_SPEC.pivotHeightM, 0]}
              rotation={[-HIVE_SPEC.restTiltRad, 0, 0]}
            >
              {/* Slender alloy spine + white underside decal plate (AprilTags flush beneath) */}
              <mesh position={[0, trayDeckYOffsetM, 0]}>
                <boxGeometry args={[0.43, 0.022, 0.84]} />
                <meshLambertMaterial color="#e2e8f0" />
              </mesh>
              {[-HIVE_SPEC.cellWidthM / 2 + 0.015, HIVE_SPEC.cellWidthM / 2 - 0.015].map((rx, ri) => (
                <mesh key={ri} position={[rx, 0.008, 0]}>
                  <boxGeometry args={[0.026, 0.032, HIVE_SPEC.barLengthM]} />
                  <meshLambertMaterial color="#dc2626" />
                </mesh>
              ))}
              {[-HIVE_SPEC.armLengthM, HIVE_SPEC.armLengthM].map((cz, ci) => (
                <group key={ci} position={[0, 0, cz]}>
                  <mesh position={[0, HIVE_SPEC.cellHeightM * 0.5, 0]}>
                    <boxGeometry args={[HIVE_SPEC.cellWidthM * 0.94, HIVE_SPEC.cellHeightM, HIVE_SPEC.cellDepthM]} />
                    <meshLambertMaterial color="#f87171" transparent opacity={0.22} depthWrite={false} />
                  </mesh>
                  <mesh position={[0, HIVE_SPEC.cellHeightM, 0]}>
                    <boxGeometry args={[HIVE_SPEC.cellWidthM, 0.022, HIVE_SPEC.cellDepthM]} />
                    <meshLambertMaterial color="#dc2626" wireframe />
                  </mesh>
                </group>
              ))}
              {HIVE_TAG_X_OFFSETS_IN.map((xOffIn, i) => (
                <React.Fragment key={i}>
                  {proceduralTagTextures[30 + i] && (
                    <mesh
                      position={[xOffIn * INCH_TO_M, localTagYOffsetM, -localTagZOffsetM]}
                      rotation={[Math.PI / 2, 0, 0]}
                    >
                      <planeGeometry args={[tagSizeM, tagSizeM]} />
                      <meshBasicMaterial map={proceduralTagTextures[30 + i]} side={THREE.DoubleSide} />
                    </mesh>
                  )}
                  {proceduralTagTextures[34 + i] && (
                    <mesh
                      position={[xOffIn * INCH_TO_M, localTagYOffsetM, localTagZOffsetM]}
                      rotation={[Math.PI / 2, 0, 0]}
                    >
                      <planeGeometry args={[tagSizeM, tagSizeM]} />
                      <meshBasicMaterial map={proceduralTagTextures[34 + i]} side={THREE.DoubleSide} />
                    </mesh>
                  )}
                </React.Fragment>
              ))}
            </group>

            {/* Blue Alliance Pivoting HIVE Tray (Tags 42-45 Rear, 38-41 Audience) */}
            <group
              ref={fallbackBlueTrayRef}
              position={[HIVE_SPEC.pivotXOffsetM, HIVE_SPEC.pivotHeightM, 0]}
              rotation={[HIVE_SPEC.restTiltRad, 0, 0]}
            >
              <mesh position={[0, trayDeckYOffsetM, 0]}>
                <boxGeometry args={[0.43, 0.022, 0.84]} />
                <meshLambertMaterial color="#e2e8f0" />
              </mesh>
              {[-HIVE_SPEC.cellWidthM / 2 + 0.015, HIVE_SPEC.cellWidthM / 2 - 0.015].map((rx, ri) => (
                <mesh key={ri} position={[rx, 0.008, 0]}>
                  <boxGeometry args={[0.026, 0.032, HIVE_SPEC.barLengthM]} />
                  <meshLambertMaterial color="#0284c7" />
                </mesh>
              ))}
              {[-HIVE_SPEC.armLengthM, HIVE_SPEC.armLengthM].map((cz, ci) => (
                <group key={ci} position={[0, 0, cz]}>
                  <mesh position={[0, HIVE_SPEC.cellHeightM * 0.5, 0]}>
                    <boxGeometry args={[HIVE_SPEC.cellWidthM * 0.94, HIVE_SPEC.cellHeightM, HIVE_SPEC.cellDepthM]} />
                    <meshLambertMaterial color="#60a5fa" transparent opacity={0.22} depthWrite={false} />
                  </mesh>
                  <mesh position={[0, HIVE_SPEC.cellHeightM, 0]}>
                    <boxGeometry args={[HIVE_SPEC.cellWidthM, 0.022, HIVE_SPEC.cellDepthM]} />
                    <meshLambertMaterial color="#0284c7" wireframe />
                  </mesh>
                </group>
              ))}
              {HIVE_TAG_X_OFFSETS_IN.map((xOffIn, i) => (
                <React.Fragment key={i}>
                  {proceduralTagTextures[42 + i] && (
                    <mesh
                      position={[xOffIn * INCH_TO_M, localTagYOffsetM, -localTagZOffsetM]}
                      rotation={[Math.PI / 2, 0, 0]}
                    >
                      <planeGeometry args={[tagSizeM, tagSizeM]} />
                      <meshBasicMaterial map={proceduralTagTextures[42 + i]} side={THREE.DoubleSide} />
                    </mesh>
                  )}
                  {proceduralTagTextures[38 + i] && (
                    <mesh
                      position={[xOffIn * INCH_TO_M, localTagYOffsetM, localTagZOffsetM]}
                      rotation={[Math.PI / 2, 0, 0]}
                    >
                      <planeGeometry args={[tagSizeM, tagSizeM]} />
                      <meshBasicMaterial map={proceduralTagTextures[38 + i]} side={THREE.DoubleSide} />
                    </mesh>
                  )}
                </React.Fragment>
              ))}
            </group>
          </group>

          {/* 4 Official BIOBUZZ Flowers */}
          {FLOWER_TARGETS.map((fl) => (
            <group key={fl.id} position={[fl.x, 0, fl.z]}>
              <mesh position={[0, fl.y / 2, 0]}>
                <cylinderGeometry args={[0.042, 0.048, fl.y, 12]} />
                <meshLambertMaterial color="#5fa73d" />
              </mesh>
              <mesh position={[0, fl.y, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.06, 0.012, 8, 16]} />
                <meshLambertMaterial color="#ffba52" />
              </mesh>
            </group>
          ))}

          {/* Garden Tape Zones */}
          {GARDEN_ZONES.map((gz) => (
            <mesh
              key={gz.id}
              position={[(gz.minX + gz.maxX) / 2, 0.003, (gz.minZ + gz.maxZ) / 2]}
              rotation={[-Math.PI / 2, 0, 0]}
            >
              <planeGeometry args={[gz.maxX - gz.minX, gz.maxZ - gz.minZ]} />
              <meshBasicMaterial color={gz.alliance === 'red' ? '#dc2626' : '#2563eb'} transparent opacity={0.28} />
            </mesh>
          ))}
        </group>
      )}

      {/* InstancedMesh #1: 40 POLLEN (71.1mm / 24.9g AndyMark am-5851) — geometry prop swaps in-place without reconstructing InstancedMesh */}
      <instancedMesh
        ref={pollenInstRef}
        args={[undefined, undefined, 40]}
        geometry={pollenGeo}
        frustumCulled={false}
        dispose={null}
      >
        <meshLambertMaterial color="#facc15" />
      </instancedMesh>

      {/* InstancedMesh #2: 8 RED NECTAR (91.4mm / 41.3g AndyMark am-5852) */}
      <instancedMesh
        ref={nectarRedInstRef}
        args={[undefined, undefined, 8]}
        geometry={nectarGeo}
        frustumCulled={false}
        dispose={null}
      >
        <meshLambertMaterial color="#ef4444" />
      </instancedMesh>

      {/* InstancedMesh #3: 8 BLUE NECTAR (91.4mm / 41.3g AndyMark am-5852) */}
      <instancedMesh
        ref={nectarBlueInstRef}
        args={[undefined, undefined, 8]}
        geometry={nectarGeo}
        frustumCulled={false}
        dispose={null}
      >
        <meshLambertMaterial color="#0284c7" />
      </instancedMesh>
    </group>
  );
};
