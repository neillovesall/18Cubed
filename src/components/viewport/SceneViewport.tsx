import React, { Suspense, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Grid, OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { initMeshBvh } from './bvhSetup';
import { RobotAssembly } from './RobotAssembly';
import { PathOverlay3D } from './PathOverlay3D';
import { StudioEnvironment } from './StudioEnvironment';
import { useCadStore } from '../../store/useCadStore';
import { simRuntimeBus, useSimStore } from '../../store/useSimStore';
import { useUiStore } from '../../store/useUiStore';
import { importCadFile } from '../../core/cad/cadImporter';

const BiobuzzFieldScene = React.lazy(() =>
  import('./BiobuzzFieldScene').then((m) => ({ default: m.BiobuzzFieldScene }))
);

initMeshBvh();

type CadViewAngle = 'iso' | 'front' | 'side' | 'top';

const CAD_CAMERA_POSITIONS: Record<CadViewAngle, [number, number, number]> = {
  iso: [0.64, 0.50, 0.68],
  front: [0, 0.24, 0.88],
  side: [0.88, 0.24, 0],
  top: [0, 1.02, 0.01],
};

const CameraRig: React.FC<{ cadViewAngle: CadViewAngle; cadViewNonce: number }> = ({
  cadViewAngle,
  cadViewNonce,
}) => {
  const workspaceMode = useSimStore((s) => s.workspaceMode);
  const cameraPreset = useSimStore((s) => s.cameraPreset);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera } = useThree();

  useEffect(() => {
    if (workspaceMode === 'cad') {
      const [x, y, z] = CAD_CAMERA_POSITIONS[cadViewAngle];
      camera.position.set(x, y, z);
      if (controlsRef.current) {
        controlsRef.current.target.set(0, 0.20, 0);
        controlsRef.current.update();
      }
    } else if (workspaceMode === 'path' || cameraPreset === 'top') {
      camera.position.set(0, 4.7, 0.01);
      if (controlsRef.current) {
        controlsRef.current.target.set(0, 0, 0);
        controlsRef.current.update();
      }
    } else if (cameraPreset === 'orbit') {
      // Audience-side right-handed FTC camera: Red (-X) on LEFT, Blue (+X) on RIGHT, Rear (-Z) AWAY!
      camera.position.set(0, 2.95, 3.65);
      if (controlsRef.current) {
        controlsRef.current.target.set(0, 0.42, 0);
        controlsRef.current.update();
      }
    }
  }, [workspaceMode, cameraPreset, cadViewAngle, cadViewNonce, camera]);

  const desiredPos = useRef(new THREE.Vector3());
  const desiredTarget = useRef(new THREE.Vector3());

  useFrame((_, delta) => {
    if (controlsRef.current && controlsRef.current.enabled !== simRuntimeBus.orbitEnabled) {
      controlsRef.current.enabled = simRuntimeBus.orbitEnabled;
    }
    if (workspaceMode === 'cad' || workspaceMode === 'studio' || cameraPreset !== 'chase') return;
    const frame = simRuntimeBus.liveFrame;
    if (!frame || !controlsRef.current) return;

    const backX = -Math.sin(frame.robotYaw) * 1.48;
    const backZ = -Math.cos(frame.robotYaw) * 1.48;
    desiredPos.current.set(frame.robotX + backX, 0.96, frame.robotZ + backZ);
    desiredTarget.current.set(frame.robotX, 0.26, frame.robotZ);

    const alpha = Math.min(1, delta * 6);
    camera.position.lerp(desiredPos.current, alpha);
    controlsRef.current.target.lerp(desiredTarget.current, alpha);
    controlsRef.current.update();
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      maxPolarAngle={Math.PI / 2 - 0.02}
      minDistance={0.22}
      maxDistance={9.5}
    />
  );
};

const ViewportResizeSync: React.FC<{
  workspaceMode: string;
  graphicsQuality: 'high' | 'balanced' | 'performance';
}> = ({ workspaceMode, graphicsQuality }) => {
  const { gl, camera } = useThree();

  // Imperatively sync WebGL shadow map and DPR when Graphics LOD changes (R3F only reads Canvas props at mount!)
  useEffect(() => {
    const shadowsOn = graphicsQuality === 'high';
    gl.shadowMap.enabled = shadowsOn;
    gl.shadowMap.autoUpdate = shadowsOn;
    if (!shadowsOn) {
      gl.shadowMap.needsUpdate = true;
    }
    const maxDpr = graphicsQuality === 'high' ? 1.5 : graphicsQuality === 'balanced' ? 1.25 : 1.0;
    gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  }, [gl, graphicsQuality]);

  useEffect(() => {
    const syncSize = () => {
      const parent = gl.domElement.parentElement;
      if (!parent) return;
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      if (w > 0 && h > 0) {
        gl.setSize(w, h, false);
        if (camera instanceof THREE.PerspectiveCamera) {
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        }
      }
    };
    syncSize();
    const raf = requestAnimationFrame(syncSize);
    const timer = window.setTimeout(() => {
      syncSize();
      window.dispatchEvent(new Event('resize'));
    }, 60);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [workspaceMode, gl, camera]);

  return null;
};

export const SceneViewport: React.FC = () => {
  const workspaceMode = useSimStore((s) => s.workspaceMode);
  const selectPart = useCadStore((s) => s.selectPart);
  const addImportedPart = useCadStore((s) => s.addImportedPart);
  const theme = useUiStore((s) => s.theme);
  const graphicsQuality = useUiStore((s) => s.graphicsQuality);
  const isLight = theme === 'light';
  const shadowsEnabled = graphicsQuality === 'high';
  const canvasDpr: number | [number, number] =
    graphicsQuality === 'high' ? [1, 1.5] : graphicsQuality === 'balanced' ? [1, 1.25] : 1;

  const [dragOver, setDragOver] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [cadViewAngle, setCadViewAngle] = useState<CadViewAngle>('iso');
  const [cadViewNonce, setCadViewNonce] = useState(0);

  const bgHex = isLight ? '#eef1f6' : '#0e1015';

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    try {
      setImportStatus(`Tessellating ${file.name}...`);
      const mesh = await importCadFile(file);
      addImportedPart(mesh);
      setImportStatus(null);
    } catch (err) {
      setImportStatus(err instanceof Error ? err.message : 'CAD import error');
      window.setTimeout(() => setImportStatus(null), 4000);
    }
  };

  return (
    <div
      className="relative w-full h-full select-none overflow-hidden transition-colors duration-200"
      style={{ backgroundColor: bgHex }}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
    >
      <Canvas
        shadows={shadowsEnabled}
        dpr={canvasDpr}
        camera={{ fov: 44, near: 0.02, far: 40, position: [0.64, 0.50, 0.68] }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: isLight ? 1.04 : 1.12,
        }}
        onPointerMissed={() => {
          if (workspaceMode === 'cad') selectPart(null);
        }}
      >
        <color attach="background" args={[bgHex]} />
        <fog attach="fog" args={[bgHex, 9, 24]} />

        {/* Procedural Studio IBL in CAD mode; fast balanced directional+hemisphere rig on the 401k-tri BIOBUZZ field */}
        {workspaceMode === 'cad' && <StudioEnvironment intensity={isLight ? 0.85 : 0.72} />}
        <ambientLight intensity={workspaceMode === 'cad' ? (isLight ? 0.55 : 0.42) : isLight ? 0.78 : 0.68} />
        <hemisphereLight
          args={[
            isLight ? '#ffffff' : '#dbeafe',
            isLight ? '#cbd5e1' : '#334155',
            workspaceMode === 'cad' ? (isLight ? 0.55 : 0.48) : isLight ? 0.72 : 0.64,
          ]}
        />
        <directionalLight
          position={[3.8, 6.4, 4.0]}
          intensity={isLight ? 1.35 : 1.55}
          castShadow={shadowsEnabled}
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-camera-near={0.5}
          shadow-camera-far={16}
          shadow-camera-left={-3.2}
          shadow-camera-right={3.2}
          shadow-camera-top={3.2}
          shadow-camera-bottom={-3.2}
          shadow-bias={-0.0004}
        />
        <directionalLight position={[-3.4, 3.0, -2.8]} intensity={0.58} color="#93c5fd" />

        <ViewportResizeSync workspaceMode={workspaceMode} graphicsQuality={graphicsQuality} />
        <CameraRig cadViewAngle={cadViewAngle} cadViewNonce={cadViewNonce} />

        {/* Clean Studio Floor Grid in Build Mode */}
        {workspaceMode === 'cad' && (
          <group>
            <Grid
              args={[2.4, 2.4]}
              cellSize={0.024}
              cellThickness={0.55}
              cellColor={isLight ? '#cbd5e1' : '#1f2430'}
              sectionSize={0.12}
              sectionThickness={1.0}
              sectionColor={isLight ? '#94a3b8' : '#333d4f'}
              fadeDistance={3.2}
              position={[0, 0.0005, 0]}
            />
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, 0]} receiveShadow>
              <planeGeometry args={[4.5, 4.5]} />
              <meshStandardMaterial
                color={isLight ? '#e8ecf2' : '#11141c'}
                roughness={0.92}
                metalness={0.04}
              />
            </mesh>
          </group>
        )}

        {/* BIOBUZZ Field + 120Hz Physics active in Field / Path / Code modes */}
        {workspaceMode !== 'cad' && workspaceMode !== 'studio' && (
          <Suspense fallback={null}>
            <BiobuzzFieldScene />
          </Suspense>
        )}

        <PathOverlay3D />
        <RobotAssembly />
      </Canvas>

      {/* Floating Minimal Camera Pill in Build Mode */}
      {workspaceMode === 'cad' && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1 px-2 py-1.5 rounded-full studio-glass shadow-lg text-[11px]">
          {(['iso', 'front', 'side', 'top'] as CadViewAngle[]).map((v) => (
            <button
              key={v}
              onClick={() => {
                setCadViewAngle(v);
                setCadViewNonce((n) => n + 1);
              }}
              className={`px-2.5 py-0.5 rounded-full uppercase font-medium tracking-wide cursor-pointer transition-colors ${
                cadViewAngle === v
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
              }`}
            >
              {v}
            </button>
          ))}
        </div>
      )}

      {/* Drag & Drop CAD Overlay */}
      {dragOver && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 backdrop-blur-sm border-2 border-dashed border-[var(--accent)] pointer-events-none">
          <div className="px-6 py-4 rounded-xl studio-panel text-center shadow-2xl">
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              Drop .STEP, .STP, .STL, or .3MF file
            </p>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              OpenCascade WASM conversion with automatic mounting hole detection
            </p>
          </div>
        </div>
      )}

      {importStatus && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-lg studio-panel border-[var(--accent)] text-xs font-medium text-[var(--text-primary)] shadow-lg">
          {importStatus}
        </div>
      )}
    </div>
  );
};
