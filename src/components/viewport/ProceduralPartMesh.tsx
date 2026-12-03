import React, { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import type { PartManifest, PlacedPart } from '../../types/cad';
import { PARTS_BY_ID } from '../../data/partsCatalog';
import { getMeshFromMemory, loadMeshFromCache } from '../../core/cad/meshCache';

interface ProceduralPartMeshProps {
  part: PlacedPart;
  selected?: boolean;
  colliding?: boolean;
  onSelect?: (instanceId: string) => void;
}

/**
 * Renders crisp anodized aluminum / machined PBR procedural 3D geometry for every
 * multi-vendor FTC part (goBILDA, REV, Studica, SWYFT, Axon, Limelight, Pinpoint, Systemcore)
 * OR custom imported .STEP/.STL/.3MF geometry cached in IndexedDB.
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

    const baseColor = colliding ? '#ef4444' : (manifest?.colorHex ?? '#94a3b8');
    const emissive = colliding ? '#7f1d1d' : selected ? '#92400e' : '#000000';
    const emissiveIntensity = colliding ? 0.65 : selected ? 0.45 : 0;
    const metalness = manifest?.metalness ?? 0.72;
    const roughness = manifest?.roughness ?? 0.3;

    const handleClick = (e: { stopPropagation: () => void }) => {
      if (onSelect) {
        e.stopPropagation();
        onSelect(part.instanceId);
      }
    };

    const content = useMemo(() => {
      const { x: w, y: h, z: d } = dims;

      if (shape === 'custom_mesh' && customGeom) {
        return (
          <mesh geometry={customGeom} castShadow receiveShadow onClick={handleClick}>
            <meshStandardMaterial
              color={colliding ? '#ef4444' : '#38bdf8'}
              metalness={0.55}
              roughness={0.35}
              emissive={emissive}
              emissiveIntensity={emissiveIntensity}
            />
          </mesh>
        );
      }

      switch (shape) {
        case 'u_channel':
        case 'studica_channel': {
          const wall = 0.004;
          const isAlongZ = d >= w;
          return (
            <group onClick={handleClick}>
              {/* Bottom web */}
              <mesh position={[0, -h / 2 + wall / 2, 0]} castShadow receiveShadow>
                <boxGeometry args={[w, wall, d]} />
                <meshStandardMaterial color={baseColor} metalness={metalness} roughness={roughness} emissive={emissive} emissiveIntensity={emissiveIntensity} />
              </mesh>
              {/* Two side flanges */}
              {isAlongZ ? (
                <>
                  <mesh position={[-w / 2 + wall / 2, 0, 0]} castShadow receiveShadow>
                    <boxGeometry args={[wall, h, d]} />
                    <meshStandardMaterial color={baseColor} metalness={metalness} roughness={roughness} emissive={emissive} emissiveIntensity={emissiveIntensity} />
                  </mesh>
                  <mesh position={[w / 2 - wall / 2, 0, 0]} castShadow receiveShadow>
                    <boxGeometry args={[wall, h, d]} />
                    <meshStandardMaterial color={baseColor} metalness={metalness} roughness={roughness} emissive={emissive} emissiveIntensity={emissiveIntensity} />
                  </mesh>
                  {/* Signature 14mm bearing bore pattern accents */}
                  <mesh position={[0, 0, 0]}>
                    <boxGeometry args={[w * 0.72, h * 0.38, d * 0.92]} />
                    <meshStandardMaterial color="#1e2430" metalness={0.4} roughness={0.7} />
                  </mesh>
                </>
              ) : (
                <>
                  <mesh position={[0, 0, -d / 2 + wall / 2]} castShadow receiveShadow>
                    <boxGeometry args={[w, h, wall]} />
                    <meshStandardMaterial color={baseColor} metalness={metalness} roughness={roughness} emissive={emissive} emissiveIntensity={emissiveIntensity} />
                  </mesh>
                  <mesh position={[0, 0, d / 2 - wall / 2]} castShadow receiveShadow>
                    <boxGeometry args={[w, h, wall]} />
                    <meshStandardMaterial color={baseColor} metalness={metalness} roughness={roughness} emissive={emissive} emissiveIntensity={emissiveIntensity} />
                  </mesh>
                </>
              )}
            </group>
          );
        }

        case 'extrusion_15mm': {
          return (
            <group onClick={handleClick}>
              <mesh castShadow receiveShadow>
                <boxGeometry args={[w, h, d]} />
                <meshStandardMaterial color={baseColor} metalness={0.9} roughness={0.22} emissive={emissive} emissiveIntensity={emissiveIntensity} />
              </mesh>
              {/* Dark T-slot center groove */}
              <mesh>
                <boxGeometry args={[w > d ? w * 1.002 : w * 0.35, h * 1.02, d >= w ? d * 1.002 : d * 0.35]} />
                <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.6} />
              </mesh>
            </group>
          );
        }

        case 'mecanum_wheel': {
          const r = h / 2;
          return (
            <group onClick={handleClick}>
              {/* Outer anodized side plates */}
              <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
                <cylinderGeometry args={[r * 0.88, r * 0.88, w, 20]} />
                <meshStandardMaterial color={colliding ? '#ef4444' : '#181c24'} metalness={0.65} roughness={0.35} emissive={emissive} emissiveIntensity={emissiveIntensity} />
              </mesh>
              {/* Center hub */}
              <mesh rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[r * 0.34, r * 0.34, w * 1.08, 12]} />
                <meshStandardMaterial color="#f59e0b" metalness={0.8} roughness={0.25} />
              </mesh>
              {/* 8 angled 45-deg TPU Mecanum rollers */}
              {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
                const ang = (i / 8) * Math.PI * 2;
                return (
                  <mesh
                    key={i}
                    position={[0, Math.cos(ang) * (r * 0.88), Math.sin(ang) * (r * 0.88)]}
                    rotation={[ang, 0.78, Math.PI / 4]}
                    castShadow
                  >
                    <cylinderGeometry args={[0.009, 0.009, w * 0.92, 8]} />
                    <meshStandardMaterial color="#0f172a" metalness={0.1} roughness={0.88} />
                  </mesh>
                );
              })}
            </group>
          );
        }

        case 'traction_wheel': {
          const r = h / 2;
          return (
            <group onClick={handleClick}>
              <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
                <cylinderGeometry args={[r, r, w, 24]} />
                <meshStandardMaterial color={baseColor} metalness={0.15} roughness={0.85} emissive={emissive} emissiveIntensity={emissiveIntensity} />
              </mesh>
              <mesh rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[r * 0.52, r * 0.52, w * 1.04, 12]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.25} />
              </mesh>
            </group>
          );
        }

        case 'swerve_pod': {
          return (
            <group onClick={handleClick}>
              {/* Billet swerve housing */}
              <mesh position={[0, h * 0.24, 0]} castShadow receiveShadow>
                <boxGeometry args={[w, h * 0.45, d]} />
                <meshStandardMaterial color={baseColor} metalness={0.8} roughness={0.24} emissive={emissive} emissiveIntensity={emissiveIntensity} />
              </mesh>
              {/* Steer pulley ring */}
              <mesh position={[0, h * 0.48, 0]}>
                <cylinderGeometry args={[w * 0.4, w * 0.4, 0.012, 16]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.85} roughness={0.25} />
              </mesh>
              {/* Traction wheel inside pod */}
              <mesh position={[0, -h * 0.16, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.036, 0.036, 0.028, 20]} />
                <meshStandardMaterial color="#1e293b" metalness={0.2} roughness={0.85} />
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
              {/* Motor can */}
              <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -d * 0.14]} castShadow>
                <cylinderGeometry args={[r, r, d * 0.56, 16]} />
                <meshStandardMaterial color="#1f2937" metalness={0.75} roughness={0.35} emissive={emissive} emissiveIntensity={emissiveIntensity} />
              </mesh>
              {/* Vendor planetary gearbox jacket */}
              <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, d * 0.26]} castShadow>
                <cylinderGeometry args={[r * 1.03, r * 1.03, d * 0.34, 16]} />
                <meshStandardMaterial color={baseColor} metalness={0.78} roughness={0.28} emissive={emissive} emissiveIntensity={emissiveIntensity} />
              </mesh>
              {/* Output D-shaft */}
              <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, d * 0.48]}>
                <cylinderGeometry args={[0.004, 0.004, 0.024, 10]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.95} roughness={0.18} />
              </mesh>
            </group>
          );
        }

        case 'turret_ring': {
          const r = w / 2;
          return (
            <group onClick={handleClick}>
              {/* Base gear ring */}
              <mesh position={[0, -h * 0.15, 0]} castShadow receiveShadow>
                <cylinderGeometry args={[r, r, h * 0.48, 28]} />
                <meshStandardMaterial color="#1e293b" metalness={0.75} roughness={0.35} emissive={emissive} emissiveIntensity={emissiveIntensity} />
              </mesh>
              {/* Anodized rotating upper plate */}
              <mesh position={[0, h * 0.24, 0]} castShadow>
                <cylinderGeometry args={[r * 0.88, r * 0.92, h * 0.36, 24]} />
                <meshStandardMaterial color={baseColor} metalness={0.82} roughness={0.25} emissive={emissive} emissiveIntensity={emissiveIntensity} />
              </mesh>
              {/* Center hollow cable bore */}
              <mesh position={[0, h * 0.26, 0]}>
                <cylinderGeometry args={[r * 0.32, r * 0.32, h * 0.4, 16]} />
                <meshStandardMaterial color="#0b0d11" metalness={0.2} roughness={0.9} />
              </mesh>
            </group>
          );
        }

        case 'shooter_flywheel': {
          return (
            <group onClick={handleClick}>
              {/* Left & right machined side plates */}
              <mesh position={[-w / 2 + 0.006, 0, 0]} castShadow receiveShadow>
                <boxGeometry args={[0.01, h, d]} />
                <meshStandardMaterial color="#334155" metalness={0.82} roughness={0.28} emissive={emissive} emissiveIntensity={emissiveIntensity} />
              </mesh>
              <mesh position={[w / 2 - 0.006, 0, 0]} castShadow receiveShadow>
                <boxGeometry args={[0.01, h, d]} />
                <meshStandardMaterial color="#334155" metalness={0.82} roughness={0.28} emissive={emissive} emissiveIntensity={emissiveIntensity} />
              </mesh>
              {/* Dual Gecko flywheels */}
              <mesh position={[-w * 0.2, 0.01, d * 0.16]} rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.048, 0.048, 0.032, 22]} />
                <meshStandardMaterial color="#22c55e" metalness={0.2} roughness={0.78} />
              </mesh>
              <mesh position={[w * 0.2, 0.01, d * 0.16]} rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.048, 0.048, 0.032, 22]} />
                <meshStandardMaterial color="#22c55e" metalness={0.2} roughness={0.78} />
              </mesh>
              {/* Angled exit hood */}
              <mesh position={[0, h * 0.34, -d * 0.12]} rotation={[0.58, 0, 0]} castShadow>
                <boxGeometry args={[w * 0.9, 0.012, d * 0.78]} />
                <meshStandardMaterial color={baseColor} metalness={0.68} roughness={0.32} emissive={emissive} emissiveIntensity={emissiveIntensity} />
              </mesh>
            </group>
          );
        }

        case 'intake_roller': {
          return (
            <group onClick={handleClick}>
              {/* Side intake plates */}
              <mesh position={[-w / 2 + 0.006, 0, 0]} castShadow>
                <boxGeometry args={[0.01, h * 0.8, d]} />
                <meshStandardMaterial color="#64748b" metalness={0.82} roughness={0.28} emissive={emissive} emissiveIntensity={emissiveIntensity} />
              </mesh>
              <mesh position={[w / 2 - 0.006, 0, 0]} castShadow>
                <boxGeometry args={[0.01, h * 0.8, d]} />
                <meshStandardMaterial color="#64748b" metalness={0.82} roughness={0.28} emissive={emissive} emissiveIntensity={emissiveIntensity} />
              </mesh>
              {/* Main compliant roller shaft */}
              <mesh rotation={[0, 0, Math.PI / 2]} position={[0, 0, d * 0.22]} castShadow>
                <cylinderGeometry args={[0.024, 0.024, w * 0.94, 14]} />
                <meshStandardMaterial color={baseColor} metalness={0.2} roughness={0.72} emissive={emissive} emissiveIntensity={emissiveIntensity} />
              </mesh>
              {/* Secondary bumper crossbar */}
              <mesh position={[0, h * 0.25, -d * 0.35]}>
                <boxGeometry args={[w * 0.96, 0.014, 0.014]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.25} />
              </mesh>
            </group>
          );
        }

        case 'indexer_chute': {
          return (
            <group onClick={handleClick}>
              {/* Translucent polycarbonate side guide walls */}
              <mesh position={[-w / 2 + 0.004, 0, 0]}>
                <boxGeometry args={[0.006, h, d]} />
                <meshStandardMaterial color={baseColor} transparent opacity={0.42} metalness={0.1} roughness={0.2} emissive={emissive} emissiveIntensity={emissiveIntensity} />
              </mesh>
              <mesh position={[w / 2 - 0.004, 0, 0]}>
                <boxGeometry args={[0.006, h, d]} />
                <meshStandardMaterial color={baseColor} transparent opacity={0.42} metalness={0.1} roughness={0.2} emissive={emissive} emissiveIntensity={emissiveIntensity} />
              </mesh>
              {/* Inclined transfer ramp floor */}
              <mesh position={[0, -h * 0.28, 0]} rotation={[-0.24, 0, 0]} castShadow>
                <boxGeometry args={[w * 0.92, 0.008, d * 0.96]} />
                <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.5} />
              </mesh>
            </group>
          );
        }

        case 'linear_slide': {
          return (
            <group onClick={handleClick}>
              {/* Dual parallel cascading Viper/Ascend slide towers */}
              <mesh position={[-w * 0.36, 0, 0]} castShadow receiveShadow>
                <boxGeometry args={[0.024, h, d * 0.72]} />
                <meshStandardMaterial color={baseColor} metalness={0.88} roughness={0.24} emissive={emissive} emissiveIntensity={emissiveIntensity} />
              </mesh>
              <mesh position={[w * 0.36, 0, 0]} castShadow receiveShadow>
                <boxGeometry args={[0.024, h, d * 0.72]} />
                <meshStandardMaterial color={baseColor} metalness={0.88} roughness={0.24} emissive={emissive} emissiveIntensity={emissiveIntensity} />
              </mesh>
              {/* Cross-brace plate */}
              <mesh position={[0, h * 0.42, 0]}>
                <boxGeometry args={[w * 0.94, 0.022, 0.016]} />
                <meshStandardMaterial color="#f59e0b" metalness={0.75} roughness={0.3} />
              </mesh>
            </group>
          );
        }

        case 'limelight_3a': {
          return (
            <group onClick={handleClick}>
              <mesh castShadow>
                <boxGeometry args={[w, h, d]} />
                <meshStandardMaterial color="#14532d" metalness={0.45} roughness={0.4} emissive={emissive} emissiveIntensity={emissiveIntensity} />
              </mesh>
              {/* Signature Limelight green LED ring & camera lens */}
              <mesh position={[0, 0, d / 2 + 0.002]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.014, 0.014, 0.005, 16]} />
                <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={1.6} />
              </mesh>
              <mesh position={[0, 0, d / 2 + 0.005]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.007, 0.007, 0.005, 14]} />
                <meshStandardMaterial color="#020617" metalness={0.9} roughness={0.1} />
              </mesh>
            </group>
          );
        }

        case 'rev_hub':
        case 'systemcore': {
          return (
            <group onClick={handleClick}>
              <mesh castShadow receiveShadow>
                <boxGeometry args={[w, h, d]} />
                <meshStandardMaterial color={baseColor} metalness={0.35} roughness={0.55} emissive={emissive} emissiveIntensity={emissiveIntensity} />
              </mesh>
              {/* Status LED strip */}
              <mesh position={[0, h / 2 + 0.001, d * 0.32]}>
                <boxGeometry args={[w * 0.55, 0.003, 0.008]} />
                <meshStandardMaterial
                  color={shape === 'systemcore' ? '#38bdf8' : '#22c55e'}
                  emissive={shape === 'systemcore' ? '#38bdf8' : '#22c55e'}
                  emissiveIntensity={1.2}
                />
              </mesh>
            </group>
          );
        }

        default: {
          return (
            <mesh castShadow receiveShadow onClick={handleClick}>
              <boxGeometry args={[w, h, d]} />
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
    }, [baseColor, colliding, customGeom, dims, emissive, emissiveIntensity, metalness, onSelect, part.instanceId, roughness, shape]);

    return content;
  }
);

ProceduralPartMesh.displayName = 'ProceduralPartMesh';
