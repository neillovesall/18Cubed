import React, { Suspense, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Grid, OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { initMeshBvh } from './bvhSetup';
import { RobotAssembly } from './RobotAssembly';
import { PathOverlay3D } from './PathOverlay3D';
import { useCadStore } from '../../store/useCadStore';
import { simRuntimeBus, useSimStore } from '../../store/useSimStore';
import { importCadFile } from '../../core/cad/cadImporter';

const BiobuzzFieldScene = React.lazy(() =>
  import('./BiobuzzFieldScene').then((m) => ({ default: m.BiobuzzFieldScene }))
);

initMeshBvh();

type CadViewAngle = 'iso' | 'front' | 'side' | 'top';

const CAD_CAMERA_POSITIONS: Record<CadViewAngle, [number, number, number]> = {
  iso: [0.68, 0.54, 0.72],
  front: [0, 0.24, 0.92],
  side: [0.92, 0.24, 0],
  top: [0, 1.05, 0.01],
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
        controlsRef.current.target.set(0, 0.19, 0);
        controlsRef.current.update();
      }
    } else if (workspaceMode === 'path' || cameraPreset === 'top') {
      camera.position.set(0, 4.45, 0.01);
      if (controlsRef.current) {
        controlsRef.current.target.set(0, 0, 0);
        controlsRef.current.update();
      }
    } else if (cameraPreset === 'orbit') {
      camera.position.set(0, 2.75, -3.25);
      if (controlsRef.current) {
        controlsRef.current.target.set(0, 0.15, 0.15);
        controlsRef.current.update();
      }
    }
  }, [workspaceMode, cameraPreset, cadViewAngle, cadViewNonce, camera]);

  // Smooth third-person chase camera when selected in SIM mode
  const desiredPos = useRef(new THREE.Vector3());
  const desiredTarget = useRef(new THREE.Vector3());

  useFrame((_, delta) => {
    if (controlsRef.current && controlsRef.current.enabled !== simRuntimeBus.orbitEnabled) {
      controlsRef.current.enabled = simRuntimeBus.orbitEnabled;
    }
    if (workspaceMode === 'cad' || cameraPreset !== 'chase') return;
    const frame = simRuntimeBus.liveFrame;
    if (!frame || !controlsRef.current) return;

    const backX = -Math.sin(frame.robotYaw) * 1.45;
    const backZ = -Math.cos(frame.robotYaw) * 1.45;
    desiredPos.current.set(frame.robotX + backX, 0.95, frame.robotZ + backZ);
    desiredTarget.current.set(frame.robotX, 0.22, frame.robotZ);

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
      minDistance={0.25}
      maxDistance={9.0}
    />
  );
};

export const SceneViewport: React.FC = () => {
  const workspaceMode = useSimStore((s) => s.workspaceMode);
  const selectPart = useCadStore((s) => s.selectPart);
  const addImportedPart = useCadStore((s) => s.addImportedPart);

  const [dragOver, setDragOver] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [cadViewAngle, setCadViewAngle] = useState<CadViewAngle>('iso');
  const [cadViewNonce, setCadViewNonce] = useState(0);

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    try {
      setImportStatus(`Tessellating ${file.name} via CAD Worker...`);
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
      className="relative w-full h-full bg-[#0a0c10] select-none overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
    >
      <Canvas
        shadows="percentage"
        dpr={[1, 2]}
        camera={{ fov: 44, near: 0.02, far: 40, position: [0.68, 0.56, 0.72] }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
        onPointerMissed={() => {
          if (workspaceMode === 'cad') selectPart(null);
        }}
      >
        <color attach="background" args={['#0b0e14']} />
        <fog attach="fog" args={['#0b0e14', 8, 22]} />

        {/* Crisp Industrial Studio Lighting (zero external HDR fetches!) */}
        <ambientLight intensity={0.48} />
        <hemisphereLight args={['#dbeafe', '#1e293b', 0.55]} />
        <directionalLight
          position={[3.5, 6.2, 3.8]}
          intensity={1.45}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-camera-near={0.5}
          shadow-camera-far={16}
          shadow-camera-left={-3}
          shadow-camera-right={3}
          shadow-camera-top={3}
          shadow-camera-bottom={-3}
          shadow-bias={-0.0005}
        />
        <directionalLight position={[-3.2, 2.8, -2.5]} intensity={0.45} color="#93c5fd" />

        <CameraRig cadViewAngle={cadViewAngle} cadViewNonce={cadViewNonce} />

        {/* CAD Bench Floor Grid in CAD Studio Mode */}
        {workspaceMode === 'cad' && (
          <group>
            <Grid
              args={[2.4, 2.4]}
              cellSize={0.024}
              cellThickness={0.6}
              cellColor="#1e293b"
              sectionSize={0.12}
              sectionThickness={1.1}
              sectionColor="#334155"
              fadeDistance={3.2}
              position={[0, 0.0005, 0]}
            />
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, 0]} receiveShadow>
              <planeGeometry args={[4, 4]} />
              <meshStandardMaterial color="#0f131b" roughness={0.92} metalness={0.05} />
            </mesh>
          </group>
        )}

        {/* BIOBUZZ Field + 120Hz Physics active in SIM / PATH / CODE modes (lazy-loaded Rapier WASM) */}
        {workspaceMode !== 'cad' && (
          <Suspense fallback={null}>
            <BiobuzzFieldScene />
          </Suspense>
        )}

        {/* Pedro 3D Bezier Pathing Overlay */}
        <PathOverlay3D />

        {/* Custom Assembled FTC Robot */}
        <RobotAssembly />
      </Canvas>

      {/* CAD Mode Quick Camera & Hint Bar */}
      {workspaceMode === 'cad' && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1 bg-[#0e1118]/92 border border-[#253044] rounded px-2 py-1 font-mono text-[10px]">
          <span className="text-slate-500 mr-1">VIEW</span>
          {(['iso', 'front', 'side', 'top'] as CadViewAngle[]).map((v) => (
            <button
              key={v}
              onClick={() => {
                setCadViewAngle(v);
                setCadViewNonce((n) => n + 1);
              }}
              className={`px-2 py-0.5 rounded uppercase cursor-pointer transition-colors ${
                cadViewAngle === v
                  ? 'bg-amber-500 text-black font-bold'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-[#1a2230]'
              }`}
            >
              {v}
            </button>
          ))}
          <span className="text-slate-600 mx-1">|</span>
          <span className="text-slate-400 hidden sm:inline">
            Click part to move/snap · Drag .STEP/.STL to import
          </span>
        </div>
      )}

      {/* Drag & Drop STEP / STL / 3MF Overlay */}
      {dragOver && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0b0d11]/85 border-2 border-dashed border-amber-500 pointer-events-none">
          <div className="px-6 py-4 rounded bg-[#11151d] border border-amber-500/50 text-center">
            <p className="text-sm font-semibold text-amber-400 tracking-wide uppercase">
              Drop .STEP / .STP / .STL / .3MF Part
            </p>
            <p className="text-xs text-slate-400 mt-1 font-mono">
              OpenCascade WASM Worker + Auto Cylindrical Hole Detection + IndexedDB Cache
            </p>
          </div>
        </div>
      )}

      {importStatus && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded bg-[#141923] border border-amber-500/60 text-xs font-mono text-amber-300 shadow-lg">
          {importStatus}
        </div>
      )}
    </div>
  );
};
