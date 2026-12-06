import React, { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import type { PartManifest, PlacedPart } from '../../types/cad';
import { PARTS_BY_ID } from '../../data/partsCatalog';
import { getMeshFromMemory, loadMeshFromCache } from '../../core/cad/meshCache';
import {
  getBeveledBoxGeom,
  getCompliantStarWheelGeom,
  getCurvedHoodGeom,
  getGearRingGeom,
  getMecanumRollerGeom,
  getMecanumSideplateGeom,
  getPerforatedFlangeGeom,
  getRev15mmExtrusionGeom,
  getTrussSideplateGeom,
} from '../../core/cad/realPartGeometry';

interface ProceduralPartMeshProps {
  part: PlacedPart;
  selected?: boolean;
  colliding?: boolean;
  onSelect?: (instanceId: string) => void;
}

/**
 * Renders high-precision, multi-material engineered CAD 3D geometry for every
 * FTC component (punched 14mm bore goBILDA U-channels, undercut REV 15mm T-slots,
 * 45-deg barrel-roller Mecanum wheels, planetary gearmotors w/ encoder PCB & REX shafts,
 * exact 72.11x48.11x16.80mm CNC Limelight 3A w/ heatsink fins, toothed 120T turrets,
 * truss-pocketed hooded shooters, star-wheel intakes) OR imported/Part Studio CSG meshes.
 */
export const ProceduralPartMesh: React.FC<ProceduralPartMeshProps> = React.memo(
  ({ part, selected = false, colliding = false, onSelect }) => {
    const manifest: PartManifest | undefined = PARTS_BY_ID[part.partId];
    const [customGeom, setCustomGeom] = useState<THREE.BufferGeometry | null>(null);

    useEffect(() => {
      if (!part.customMeshId) {
        setCustomGeom((prev) => {
          prev?.dispose();
          return null;
        });
        return;
      }
      let cancelled = false;
      let createdGeom: THREE.BufferGeometry | null = null;
      const buildGeom = (positions: Float32Array, normals: Float32Array, indices?: Uint32Array) => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
        if (indices) {
          g.setIndex(new THREE.BufferAttribute(indices, 1));
        }
        g.computeBoundingSphere();
        if (typeof (g as unknown as { computeBoundsTree?: () => void }).computeBoundsTree === 'function') {
          (g as unknown as { computeBoundsTree: () => void }).computeBoundsTree();
        }
        return g;
      };

      const mem = getMeshFromMemory(part.customMeshId);
      if (mem) {
        createdGeom = buildGeom(mem.positions, mem.normals, mem.indices);
        setCustomGeom((prev) => {
          prev?.dispose();
          return createdGeom;
        });
      } else {
        loadMeshFromCache(part.customMeshId).then((loaded) => {
          if (!cancelled && loaded) {
            createdGeom = buildGeom(loaded.positions, loaded.normals, loaded.indices);
            setCustomGeom((prev) => {
              prev?.dispose();
              return createdGeom;
            });
          }
        });
      }
      return () => {
        cancelled = true;
        createdGeom?.dispose();
      };
    }, [part.customMeshId]);

    const dims = part.customDimensionsM ?? manifest?.dimensionsM ?? { x: 0.05, y: 0.05, z: 0.05 };
    const shape = part.customMeshId ? 'custom_mesh' : (manifest?.shapeType ?? 'u_channel');

    const baseColor = colliding
      ? '#ef4444'
      : (part.colorOverrideHex ?? manifest?.colorHex ?? '#94a3b8');
    const emissive = colliding ? '#7f1d1d' : selected ? '#1d4ed8' : '#000000';
    const emissiveIntensity = colliding ? 0.65 : selected ? 0.38 : 0;
    const metalness = manifest?.metalness ?? 0.72;
    const roughness = manifest?.roughness ?? 0.3;

    const handleClick = (e: { stopPropagation: () => void }) => {
      if (onSelect) {
        e.stopPropagation();
        onSelect(part.instanceId);
      }
    };

    const content = useMemo(() => {
      if (part.hidden) return null;
      const { x: w, y: h, z: d } = dims;

      if (shape === 'custom_mesh' && customGeom) {
        return (
          <mesh geometry={customGeom} castShadow receiveShadow onClick={handleClick}>
            <meshStandardMaterial
              color={colliding ? '#ef4444' : (part.colorOverrideHex ?? '#3b82f6')}
              metalness={part.printMaterial ? 0.14 : 0.55}
              roughness={part.printMaterial ? 0.45 : 0.34}
              emissive={emissive}
              emissiveIntensity={emissiveIntensity}
            />
          </mesh>
        );
      }

      switch (shape) {
        case 'u_channel':
        case 'studica_channel': {
          const wall = shape === 'studica_channel' ? 0.003 : 0.0025;
          const isAlongZ = d >= w;
          const length = isAlongZ ? d : w;
          const widthSpan = isAlongZ ? w : d;
          const pattern =
            shape === 'studica_channel'
              ? 'studica'
              : manifest?.gridSystem === 'actobotics_imp'
                ? 'actobotics'
                : 'gobilda';
          const flangeGeom = getPerforatedFlangeGeom(length, h, wall, pattern);
          const webGeom = getPerforatedFlangeGeom(length, widthSpan, wall, pattern);

          return (
            <group onClick={handleClick} rotation={[0, isAlongZ ? Math.PI / 2 : 0, 0]}>
              {/* Bottom perforated web */}
              <mesh
                geometry={webGeom}
                dispose={null}
                position={[0, -h / 2 + wall / 2, 0]}
                rotation={[Math.PI / 2, 0, 0]}
                castShadow
                receiveShadow
              >
                <meshStandardMaterial
                  color={baseColor}
                  metalness={metalness}
                  roughness={roughness}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                />
              </mesh>
              {/* Left perforated flange */}
              <mesh
                geometry={flangeGeom}
                dispose={null}
                position={[0, 0, -widthSpan / 2 + wall / 2]}
                castShadow
                receiveShadow
              >
                <meshStandardMaterial
                  color={baseColor}
                  metalness={metalness}
                  roughness={roughness}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                />
              </mesh>
              {/* Right perforated flange */}
              <mesh
                geometry={flangeGeom}
                dispose={null}
                position={[0, 0, widthSpan / 2 - wall / 2]}
                castShadow
                receiveShadow
              >
                <meshStandardMaterial
                  color={baseColor}
                  metalness={metalness}
                  roughness={roughness}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                />
              </mesh>
            </group>
          );
        }

        case 'extrusion_15mm': {
          const isAlongZ = d >= w;
          const length = isAlongZ ? d : w;
          const extrGeom = getRev15mmExtrusionGeom(length);
          return (
            <group onClick={handleClick} rotation={[0, isAlongZ ? 0 : Math.PI / 2, 0]}>
              <mesh geometry={extrGeom} dispose={null} castShadow receiveShadow>
                <meshStandardMaterial
                  color={baseColor}
                  metalness={0.88}
                  roughness={0.22}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                />
              </mesh>
            </group>
          );
        }

        case 'mecanum_wheel': {
          const r = h / 2;
          const sidePlateGeom = getMecanumSideplateGeom(r * 0.87, 0.003);
          const rollerGeom = getMecanumRollerGeom(w * 0.96, r * 0.21);
          const rollerCount = 10;
          const rollerOrbit = r * 0.80;
          // Left/right wheel slant handedness based on X placement
          const slantSign = part.position.x * part.position.z >= 0 ? 1 : -1;

          return (
            <group onClick={handleClick}>
              {/* Dual machined anodized steel side plates */}
              <mesh geometry={sidePlateGeom} dispose={null} position={[-w * 0.36, 0, 0]} castShadow receiveShadow>
                <meshStandardMaterial
                  color={colliding ? '#ef4444' : '#334155'}
                  metalness={0.78}
                  roughness={0.32}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                />
              </mesh>
              <mesh geometry={sidePlateGeom} dispose={null} position={[w * 0.36, 0, 0]} castShadow receiveShadow>
                <meshStandardMaterial
                  color={colliding ? '#ef4444' : '#334155'}
                  metalness={0.78}
                  roughness={0.32}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                />
              </mesh>
              {/* Gold anodized goBILDA 8mm REX clamping hub */}
              <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[r * 0.30, r * 0.30, w * 1.06, 16]} />
                <meshStandardMaterial color="#eab308" metalness={0.82} roughness={0.25} />
              </mesh>
              {/* Stainless inner axle core */}
              <mesh rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.005, 0.005, w * 1.14, 8]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.95} roughness={0.18} />
              </mesh>
              {/* 10 contoured 45-degree TPU barrel rollers tangent to wheel rim */}
              {Array.from({ length: rollerCount }, (_, i) => {
                const ang = (i / rollerCount) * Math.PI * 2;
                const y = Math.cos(ang) * rollerOrbit;
                const z = Math.sin(ang) * rollerOrbit;
                return (
                  <group key={i} position={[0, y, z]} rotation={[ang, 0, 0]}>
                    <mesh
                      geometry={rollerGeom}
                      dispose={null}
                      rotation={[0, 0, (Math.PI / 4) * slantSign]}
                      castShadow
                    >
                      <meshStandardMaterial color="#111827" metalness={0.12} roughness={0.86} />
                    </mesh>
                  </group>
                );
              })}
            </group>
          );
        }

        case 'traction_wheel': {
          const r = h / 2;
          const rimGeom = getMecanumSideplateGeom(r * 0.62, w * 0.72);
          return (
            <group onClick={handleClick}>
              {/* Outer 30A/50A Gecko urethane tread */}
              <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
                <cylinderGeometry args={[r, r, w, 28]} />
                <meshStandardMaterial
                  color={baseColor}
                  metalness={0.12}
                  roughness={0.84}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                />
              </mesh>
              {/* Machined aluminum spoke center hub */}
              <mesh geometry={rimGeom} dispose={null} castShadow>
                <meshStandardMaterial color="#d1d5db" metalness={0.88} roughness={0.22} />
              </mesh>
              <mesh rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[r * 0.22, r * 0.22, w * 1.06, 12]} />
                <meshStandardMaterial color="#eab308" metalness={0.82} roughness={0.26} />
              </mesh>
            </group>
          );
        }

        case 'swerve_pod': {
          const housingGeom = getBeveledBoxGeom(w, h * 0.42, d, 0.008);
          const steerGearGeom = getGearRingGeom(w * 0.44, w * 0.16, 0.010, 32);
          return (
            <group onClick={handleClick}>
              {/* CNC billet swerve gearbox housing */}
              <mesh geometry={housingGeom} dispose={null} position={[0, h * 0.22, 0]} castShadow receiveShadow>
                <meshStandardMaterial
                  color={baseColor}
                  metalness={0.82}
                  roughness={0.24}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                />
              </mesh>
              {/* Top steering gear ring */}
              <mesh geometry={steerGearGeom} dispose={null} position={[0, h * 0.46, 0]} castShadow>
                <meshStandardMaterial color="#e2e8f0" metalness={0.86} roughness={0.24} />
              </mesh>
              {/* Fork arms */}
              <mesh position={[-0.022, -h * 0.08, 0]} castShadow>
                <boxGeometry args={[0.008, h * 0.42, 0.032]} />
                <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.3} />
              </mesh>
              <mesh position={[0.022, -h * 0.08, 0]} castShadow>
                <boxGeometry args={[0.008, h * 0.42, 0.032]} />
                <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.3} />
              </mesh>
              {/* 72mm billet traction wheel */}
              <mesh position={[0, -h * 0.16, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.036, 0.036, 0.026, 22]} />
                <meshStandardMaterial color="#18181b" metalness={0.18} roughness={0.85} />
              </mesh>
              <mesh position={[0, -h * 0.16, 0]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.018, 0.018, 0.028, 12]} />
                <meshStandardMaterial color="#0284c7" metalness={0.82} roughness={0.25} />
              </mesh>
            </group>
          );
        }

        case 'motor_yellowjacket':
        case 'motor_ultraplanetary':
        case 'motor_maverick': {
          const r = w / 2;
          return (
            <group onClick={handleClick}>
              {/* Rear magnetic quadrature encoder cap + JST-PH header */}
              <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -d * 0.44]}>
                <cylinderGeometry args={[r * 0.88, r * 0.88, d * 0.12, 18]} />
                <meshStandardMaterial color="#0f172a" metalness={0.25} roughness={0.68} />
              </mesh>
              <mesh position={[0, r * 0.72, -d * 0.45]}>
                <boxGeometry args={[0.012, 0.008, 0.008]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.4} />
              </mesh>
              {/* RS-555 Brushed DC motor can */}
              <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -d * 0.12]} castShadow>
                <cylinderGeometry args={[r * 0.96, r * 0.96, d * 0.50, 20]} />
                <meshStandardMaterial
                  color="#1f2937"
                  metalness={0.78}
                  roughness={0.32}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                />
              </mesh>
              {/* Anodized planetary gearbox housing (Yellow / Orange / Blue) */}
              <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, d * 0.25]} castShadow>
                <cylinderGeometry args={[r * 1.02, r * 1.02, d * 0.32, 22]} />
                <meshStandardMaterial
                  color={baseColor}
                  metalness={0.78}
                  roughness={0.26}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                />
              </mesh>
              {/* Machined aluminum faceplate boss */}
              <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, d * 0.42]}>
                <cylinderGeometry args={[r * 0.58, r * 0.62, 0.006, 16]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
              </mesh>
              {/* 8mm REX / 5mm Hex stainless output shaft */}
              <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, d * 0.52]}>
                <cylinderGeometry args={[0.004, 0.004, 0.024, 6]} />
                <meshStandardMaterial color="#f1f5f9" metalness={0.95} roughness={0.16} />
              </mesh>
            </group>
          );
        }

        case 'servo_smart': {
          const bodyGeom = getBeveledBoxGeom(w, h * 0.78, d, 0.002);
          return (
            <group onClick={handleClick}>
              <mesh geometry={bodyGeom} dispose={null} castShadow>
                <meshStandardMaterial
                  color={baseColor}
                  metalness={0.55}
                  roughness={0.38}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                />
              </mesh>
              {/* Side mounting tabs */}
              <mesh position={[0, h * 0.14, 0]}>
                <boxGeometry args={[w * 1.32, 0.003, d * 0.96]} />
                <meshStandardMaterial color="#1e293b" metalness={0.4} roughness={0.5} />
              </mesh>
              {/* 25T brass spline output gear */}
              <mesh position={[w * 0.22, h * 0.44, 0]}>
                <cylinderGeometry args={[0.005, 0.005, 0.008, 16]} />
                <meshStandardMaterial color="#fbbf24" metalness={0.9} roughness={0.22} />
              </mesh>
            </group>
          );
        }

        case 'turret_ring': {
          const r = w / 2;
          const gearGeom = getGearRingGeom(r, r * 0.46, h * 0.34, 48);
          const topRingGeom = getMecanumSideplateGeom(r * 0.82, h * 0.18);
          return (
            <group onClick={handleClick}>
              {/* Real 48-tooth Mod 0.8 slewing gear ring */}
              <mesh geometry={gearGeom} dispose={null} position={[0, -h * 0.14, 0]} castShadow receiveShadow>
                <meshStandardMaterial
                  color="#3b4557"
                  metalness={0.82}
                  roughness={0.30}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                />
              </mesh>
              {/* Anodized rotating upper plate with lightening holes */}
              <mesh
                geometry={topRingGeom}
                dispose={null}
                position={[0, h * 0.24, 0]}
                rotation={[0, 0, Math.PI / 2]}
                castShadow
              >
                <meshStandardMaterial
                  color={baseColor}
                  metalness={0.84}
                  roughness={0.24}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                />
              </mesh>
              {/* 4 Structural aluminum standoff columns anchoring turret deck to chassis */}
              {[
                [-r * 0.72, -r * 0.72],
                [r * 0.72, -r * 0.72],
                [-r * 0.72, r * 0.72],
                [r * 0.72, r * 0.72],
              ].map(([sx, sz], idx) => (
                <mesh key={idx} position={[sx, -0.088, sz]} castShadow>
                  <cylinderGeometry args={[0.0055, 0.0055, 0.138, 10]} />
                  <meshStandardMaterial color="#94a3b8" metalness={0.86} roughness={0.26} />
                </mesh>
              ))}
              {/* Drive pinion gear engaging the outer ring */}
              <mesh position={[r * 0.96, -h * 0.14, r * 0.42]} castShadow>
                <cylinderGeometry args={[0.015, 0.015, h * 0.38, 14]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.22} />
              </mesh>
              {/* Vertical turret drive motor */}
              <mesh position={[r * 0.96, -h * 0.45, r * 0.42]} castShadow>
                <cylinderGeometry args={[0.016, 0.016, 0.048, 14]} />
                <meshStandardMaterial color="#eab308" metalness={0.75} roughness={0.28} />
              </mesh>
            </group>
          );
        }

        case 'shooter_flywheel': {
          const sidePlate = getTrussSideplateGeom(d, h, 0.006);
          const hoodGeom = getCurvedHoodGeom(w * 0.86, 0.072, 0.006, Math.PI * 0.65);
          return (
            <group onClick={handleClick}>
              {/* CNC truss-relieved aluminum side plates */}
              <mesh geometry={sidePlate} dispose={null} position={[-w / 2 + 0.005, 0, 0]} castShadow receiveShadow>
                <meshStandardMaterial
                  color="#475569"
                  metalness={0.82}
                  roughness={0.28}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                />
              </mesh>
              <mesh geometry={sidePlate} dispose={null} position={[w / 2 - 0.005, 0, 0]} castShadow receiveShadow>
                <meshStandardMaterial
                  color="#475569"
                  metalness={0.82}
                  roughness={0.28}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                />
              </mesh>
              {/* Dual 96mm Gecko urethane flywheels with steel inertia cores */}
              {[-w * 0.22, w * 0.22].map((fx, i) => (
                <group key={i} position={[fx, -0.004, d * 0.14]}>
                  <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
                    <cylinderGeometry args={[0.048, 0.048, 0.028, 24]} />
                    <meshStandardMaterial color="#16a34a" metalness={0.14} roughness={0.78} />
                  </mesh>
                  <mesh rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.026, 0.026, 0.032, 16]} />
                    <meshStandardMaterial color="#cbd5e1" metalness={0.92} roughness={0.2} />
                  </mesh>
                </group>
              ))}
              {/* 8mm REX flywheel drive axle */}
              <mesh position={[0, -0.004, d * 0.14]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.004, 0.004, w * 1.06, 8]} />
                <meshStandardMaterial color="#f1f5f9" metalness={0.95} roughness={0.18} />
              </mesh>
              {/* Curved anodized/polycarbonate exit hood */}
              <mesh
                geometry={hoodGeom}
                dispose={null}
                position={[0, -0.015, d * 0.12]}
                rotation={[-0.35, 0, 0]}
                castShadow
              >
                <meshStandardMaterial
                  color={baseColor}
                  metalness={0.62}
                  roughness={0.30}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                />
              </mesh>
              {/* Structural standoffs */}
              {[-d * 0.38, d * 0.38].map((sz, i) => (
                <mesh key={i} position={[0, -h * 0.36, sz]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.0045, 0.0045, w * 0.96, 8]} />
                  <meshStandardMaterial color="#94a3b8" metalness={0.88} roughness={0.24} />
                </mesh>
              ))}
            </group>
          );
        }

        case 'intake_roller': {
          const plateGeom = getTrussSideplateGeom(d, h * 0.85, 0.005);
          const starGeom = getCompliantStarWheelGeom(0.030, 0.010, 0.012, 6);
          const starCount = Math.max(4, Math.min(7, Math.floor((w * 1000) / 42)));
          return (
            <group onClick={handleClick}>
              {/* Left & right machined intake side plates */}
              <mesh geometry={plateGeom} dispose={null} position={[-w / 2 + 0.004, 0, 0]} castShadow>
                <meshStandardMaterial
                  color="#64748b"
                  metalness={0.84}
                  roughness={0.26}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                />
              </mesh>
              <mesh geometry={plateGeom} dispose={null} position={[w / 2 - 0.004, 0, 0]} castShadow>
                <meshStandardMaterial
                  color="#64748b"
                  metalness={0.84}
                  roughness={0.26}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                />
              </mesh>
              {/* Main 8mm REX drive shaft */}
              <mesh rotation={[0, 0, Math.PI / 2]} position={[0, 0, d * 0.22]}>
                <cylinderGeometry args={[0.004, 0.004, w * 0.98, 8]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.95} roughness={0.18} />
              </mesh>
              {/* Compliant 6-fin star wheels along intake axle */}
              {Array.from({ length: starCount }, (_, i) => {
                const frac = starCount === 1 ? 0 : i / (starCount - 1) - 0.5;
                return (
                  <mesh
                    key={i}
                    geometry={starGeom}
                    dispose={null}
                    position={[frac * w * 0.78, 0, d * 0.22]}
                    rotation={[i * 0.45, 0, 0]}
                    castShadow
                  >
                    <meshStandardMaterial
                      color={baseColor}
                      metalness={0.12}
                      roughness={0.78}
                      emissive={emissive}
                      emissiveIntensity={emissiveIntensity}
                    />
                  </mesh>
                );
              })}
              {/* Cross-brace tube */}
              <mesh position={[0, h * 0.24, -d * 0.34]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.006, 0.006, w * 0.96, 10]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.86} roughness={0.24} />
              </mesh>
            </group>
          );
        }

        case 'indexer_chute': {
          return (
            <group onClick={handleClick}>
              {/* Translucent 3mm polycarbonate side walls */}
              <mesh position={[-w / 2 + 0.003, 0, 0]}>
                <boxGeometry args={[0.004, h, d]} />
                <meshStandardMaterial
                  color={baseColor}
                  transparent
                  opacity={0.34}
                  metalness={0.08}
                  roughness={0.16}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                />
              </mesh>
              <mesh position={[w / 2 - 0.003, 0, 0]}>
                <boxGeometry args={[0.004, h, d]} />
                <meshStandardMaterial
                  color={baseColor}
                  transparent
                  opacity={0.34}
                  metalness={0.08}
                  roughness={0.16}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                />
              </mesh>
              {/* Inclined feeder deck + timing belt strips */}
              <mesh position={[0, -h * 0.24, 0]} rotation={[-0.24, 0, 0]} castShadow>
                <boxGeometry args={[w * 0.92, 0.006, d * 0.94]} />
                <meshStandardMaterial color="#1e293b" metalness={0.55} roughness={0.45} />
              </mesh>
              {/* Feeder urethane kicker roller */}
              <mesh position={[0, h * 0.14, -d * 0.32]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.015, 0.015, w * 0.86, 14]} />
                <meshStandardMaterial color="#f59e0b" metalness={0.2} roughness={0.75} />
              </mesh>
            </group>
          );
        }

        case 'linear_slide': {
          const stages = 4;
          return (
            <group onClick={handleClick}>
              {/* Dual cascading multi-stage slide towers */}
              {[-w * 0.36, w * 0.36].map((sx, sideIdx) => (
                <group key={sideIdx} position={[sx, 0, 0]}>
                  {Array.from({ length: stages }, (_, st) => (
                    <mesh
                      key={st}
                      position={[0, st * 0.006, (st - 1.5) * 0.011]}
                      castShadow
                      receiveShadow
                    >
                      <boxGeometry args={[0.014 - st * 0.001, h - st * 0.012, 0.009]} />
                      <meshStandardMaterial
                        color={st % 2 === 0 ? baseColor : '#64748b'}
                        metalness={0.88}
                        roughness={0.24}
                        emissive={emissive}
                        emissiveIntensity={emissiveIntensity}
                      />
                    </mesh>
                  ))}
                  {/* Top Delrin timing belt pulley */}
                  <mesh position={[0, h * 0.48, 0.018]} rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.011, 0.011, 0.008, 14]} />
                    <meshStandardMaterial color="#0f172a" roughness={0.5} />
                  </mesh>
                </group>
              ))}
              {/* Top anodized carriage cross-brace */}
              <mesh position={[0, h * 0.44, 0]} castShadow>
                <boxGeometry args={[w * 0.96, 0.020, 0.014]} />
                <meshStandardMaterial color="#f59e0b" metalness={0.78} roughness={0.28} />
              </mesh>
              {/* Bottom mounting crossbar */}
              <mesh position={[0, -h * 0.44, 0]}>
                <boxGeometry args={[w * 0.96, 0.018, 0.016]} />
                <meshStandardMaterial color="#334155" metalness={0.82} roughness={0.3} />
              </mesh>
            </group>
          );
        }

        case 'limelight_3a': {
          // Exact 72.11mm × 48.11mm × 16.80mm CNC-machined Limelight 3A enclosure + 15° mounting bracket
          const bodyGeom = getBeveledBoxGeom(w, h, d, 0.005);
          return (
            <group onClick={handleClick}>
              <mesh geometry={bodyGeom} dispose={null} castShadow receiveShadow>
                <meshStandardMaterial
                  color={colliding ? '#ef4444' : '#14532d'}
                  metalness={0.58}
                  roughness={0.34}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                />
              </mesh>
              {/* Anodized L-bracket mounting base connecting Limelight 3A down to shooter top frame */}
              <mesh position={[0, -h * 0.62, -0.004]} castShadow>
                <boxGeometry args={[w * 0.72, 0.016, 0.022]} />
                <meshStandardMaterial color="#334155" metalness={0.78} roughness={0.32} />
              </mesh>
              {/* Front machined black lens bezel */}
              <mesh position={[0, 0, d / 2 + 0.001]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.016, 0.017, 0.003, 24]} />
                <meshStandardMaterial color="#0f172a" metalness={0.65} roughness={0.32} />
              </mesh>
              {/* Illuminated green LED diffuser ring */}
              <mesh position={[0, 0, d / 2 + 0.0028]}>
                <torusGeometry args={[0.0115, 0.0022, 10, 24]} />
                <meshStandardMaterial
                  color="#22c55e"
                  emissive="#22c55e"
                  emissiveIntensity={1.6}
                  roughness={0.25}
                />
              </mesh>
              {/* OV5647 glass lens barrel */}
              <mesh position={[0, 0, d / 2 + 0.004]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.0068, 0.0072, 0.006, 18]} />
                <meshStandardMaterial color="#020617" metalness={0.92} roughness={0.08} />
              </mesh>
              {/* Rear CNC heatsink cooling fins */}
              {[-0.022, -0.011, 0, 0.011, 0.022].map((fx, i) => (
                <mesh key={i} position={[fx, 0, -d / 2 - 0.0015]}>
                  <boxGeometry args={[0.003, h * 0.78, 0.003]} />
                  <meshStandardMaterial color="#166534" metalness={0.65} roughness={0.32} />
                </mesh>
              ))}
            </group>
          );
        }

        case 'rev_hub':
        case 'systemcore': {
          const bodyGeom = getBeveledBoxGeom(w, h * 0.88, d, 0.005);
          const isSc = shape === 'systemcore';
          return (
            <group onClick={handleClick}>
              <mesh geometry={bodyGeom} dispose={null} castShadow receiveShadow>
                <meshStandardMaterial
                  color={baseColor}
                  metalness={isSc ? 0.55 : 0.25}
                  roughness={isSc ? 0.36 : 0.62}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                />
              </mesh>
              {/* Top recessed label plate */}
              <mesh position={[0, h * 0.45, 0]}>
                <boxGeometry args={[w * 0.84, 0.002, d * 0.72]} />
                <meshStandardMaterial color={isSc ? '#0369a1' : '#0f172a'} roughness={0.5} />
              </mesh>
              {/* Status LED strip */}
              <mesh position={[0, h * 0.47, d * 0.28]}>
                <boxGeometry args={[w * 0.38, 0.003, 0.007]} />
                <meshStandardMaterial
                  color={isSc ? '#38bdf8' : '#22c55e'}
                  emissive={isSc ? '#38bdf8' : '#22c55e'}
                  emissiveIntensity={1.4}
                />
              </mesh>
              {/* 4x JST-VH Motor Ports along side */}
              {[-0.032, -0.011, 0.011, 0.032].map((pz, i) => (
                <mesh key={i} position={[w / 2 + 0.001, -0.002, pz]}>
                  <boxGeometry args={[0.003, 0.009, 0.012]} />
                  <meshStandardMaterial color="#f59e0b" roughness={0.5} />
                </mesh>
              ))}
            </group>
          );
        }

        case 'battery_12v': {
          const packGeom = getBeveledBoxGeom(w, h, d, 0.006);
          return (
            <group onClick={handleClick}>
              <mesh geometry={packGeom} dispose={null} castShadow receiveShadow>
                <meshStandardMaterial
                  color="#18181b"
                  metalness={0.12}
                  roughness={0.68}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                />
              </mesh>
              {/* REV orange brand stripe + 20A inline fuse */}
              <mesh position={[0, h / 2 + 0.0008, 0]}>
                <boxGeometry args={[w * 0.72, 0.001, d * 0.28]} />
                <meshStandardMaterial color="#f97316" roughness={0.5} />
              </mesh>
              <mesh position={[w / 2 + 0.008, 0, d * 0.25]}>
                <boxGeometry args={[0.016, 0.010, 0.012]} />
                <meshStandardMaterial color="#eab308" roughness={0.45} />
              </mesh>
            </group>
          );
        }

        case 'deadwheel_pod': {
          const armGeom = getBeveledBoxGeom(w * 0.7, h * 0.52, d * 0.88, 0.004);
          return (
            <group onClick={handleClick}>
              <mesh geometry={armGeom} dispose={null} position={[0, h * 0.14, 0]} castShadow>
                <meshStandardMaterial
                  color={baseColor}
                  metalness={0.78}
                  roughness={0.28}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                />
              </mesh>
              {/* 32mm omni dead wheel */}
              <mesh position={[0, -h * 0.18, d * 0.24]} rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.016, 0.016, 0.014, 18]} />
                <meshStandardMaterial color="#18181b" roughness={0.8} />
              </mesh>
              {/* Optical 2000 PPR encoder module */}
              <mesh position={[w * 0.34, -h * 0.18, d * 0.24]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.012, 0.012, 0.010, 14]} />
                <meshStandardMaterial color="#0f172a" roughness={0.5} />
              </mesh>
            </group>
          );
        }

        case 'pinpoint_odo':
        case 'otos_sensor': {
          const pcbGeom = getBeveledBoxGeom(w, h * 0.5, d, 0.003);
          return (
            <group onClick={handleClick}>
              <mesh geometry={pcbGeom} dispose={null} castShadow>
                <meshStandardMaterial
                  color={shape === 'otos_sensor' ? '#b91c1c' : '#18181b'}
                  metalness={0.3}
                  roughness={0.45}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                />
              </mesh>
              {/* Gold QFN MCU / IMU IC */}
              <mesh position={[0, h * 0.36, 0]}>
                <boxGeometry args={[w * 0.32, h * 0.28, d * 0.32]} />
                <meshStandardMaterial color="#0f172a" metalness={0.4} roughness={0.35} />
              </mesh>
              {/* Gold accent trim */}
              <mesh position={[w * 0.32, h * 0.32, 0]}>
                <boxGeometry args={[0.008, 0.004, d * 0.45]} />
                <meshStandardMaterial color="#facc15" metalness={0.85} roughness={0.25} />
              </mesh>
            </group>
          );
        }

        default: {
          const defaultGeom = getBeveledBoxGeom(w, h, d, 0.003);
          return (
            <mesh geometry={defaultGeom} dispose={null} castShadow receiveShadow onClick={handleClick}>
              <meshStandardMaterial
                color={baseColor}
                metalness={metalness}
                roughness={roughness}
                emissive={emissive}
                emissiveIntensity={emissiveIntensity}
              />
            </mesh>
          );
        }
      }
    }, [
      baseColor,
      colliding,
      customGeom,
      dims,
      emissive,
      emissiveIntensity,
      manifest?.gridSystem,
      metalness,
      onSelect,
      part.colorOverrideHex,
      part.hidden,
      part.instanceId,
      part.position.x,
      part.position.z,
      part.printMaterial,
      roughness,
      shape,
    ]);

    return content;
  }
);

ProceduralPartMesh.displayName = 'ProceduralPartMesh';
