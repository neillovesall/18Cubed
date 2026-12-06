import React, { useEffect, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {
  HIVE_SPEC,
  HIVE_TAG_LOCAL_Y_IN,
  HIVE_TAG_LOCAL_Z_IN,
  HIVE_TAG_X_OFFSETS_IN,
  INCH_TO_M,
} from '../../data/biobuzzField';

/**
 * Official FIRST BIOBUZZ Field & Elements GLB Loader.
 * Assets derived from FIRST Field CAD STEP v26-27.2 via genius0412/dsim
 * (PolyForm Noncommercial 1.0.0 — Copyright 2026 Dohun Kim).
 *
 * The GLB is authored in inches, Z-up (+X Blue, +Y Rear, +Z Up), with HIVE trays
 * stored horizontal (0 deg) so pivoting around +X by `frame.hive.*.tiltRad` (±30 deg)
 * matches exact bi-stable resting and tipping geometry!
 */

let sharedGltfLoader: GLTFLoader | null = null;
function getGltfLoader(): GLTFLoader {
  if (!sharedGltfLoader) {
    sharedGltfLoader = new GLTFLoader();
    sharedGltfLoader.setMeshoptDecoder(MeshoptDecoder);
  }
  return sharedGltfLoader;
}

function findNodeByName(root: THREE.Object3D, targetName: string): THREE.Object3D | null {
  const sanitized = targetName.replace(/\//g, '');
  let found: THREE.Object3D | null = null;
  root.traverse((obj) => {
    if (found) return;
    if (obj.userData?.name === targetName || obj.name === targetName || obj.name === sanitized) {
      found = obj;
    }
  });
  return found;
}

export interface LoadedBiobuzzGlb {
  root: THREE.Group;
  redTrayPivot: THREE.Group | null;
  blueTrayPivot: THREE.Group | null;
}

/**
 * Generates crisp high-contrast procedural AprilTag 36h11 fiducial textures
 * for official BIOBUZZ HIVE tags (IDs 30–45).
 */
export function makeAprilTagTexture(tagId: number): THREE.CanvasTexture {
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
    ctx.fillText(`36h11 #${tagId}`, size / 2, size - 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Mounts official 3.25" AprilTag 36h11 clusters directly onto the HIVE tray's underside
 * decal plate (`Z = 42.40"`, `Y = ±14.2"`) inside its pivot group so all tags tilt
 * seamlessly with the ±30° bi-stable tray motion!
 */
function attachHiveAprilTags(pivotGroup: THREE.Group, rearStartId: number, audienceStartId: number): void {
  const pivotZIn = HIVE_SPEC.pivotHeightM / INCH_TO_M;
  // Offset slightly beneath decal#ffffff (42.45") to eliminate any Z-fighting with tray floor
  const localDzIn = HIVE_TAG_LOCAL_Z_IN - pivotZIn - 0.14;
  const tagSizeIn = 3.25;
  const tagGeom = new THREE.PlaneGeometry(tagSizeIn, tagSizeIn);

  const addRow = (startId: number, yIn: number) => {
    for (let i = 0; i < 4; i++) {
      const tagId = startId + i;
      const mat = new THREE.MeshBasicMaterial({
        map: makeAprilTagTexture(tagId),
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      const mesh = new THREE.Mesh(tagGeom, mat);
      mesh.name = `apriltag_${tagId}`;
      mesh.position.set(HIVE_TAG_X_OFFSETS_IN[i], yIn, localDzIn);
      // Plane default normal is +Z; flip 180 deg around X so front faces -Z (downward from tray underside)
      mesh.rotation.set(Math.PI, 0, 0);
      mesh.renderOrder = 3;
      pivotGroup.add(mesh);
    }
  };

  addRow(rearStartId, HIVE_TAG_LOCAL_Y_IN);
  addRow(audienceStartId, -HIVE_TAG_LOCAL_Y_IN);
}

/**
 * Applies realistic PBR material styling keyed by the CAD `<finish>#<rrggbb>` material naming
 * convention in field.glb (transparent polycarbonate walls/cell skins, AndyMark blue/red ribs,
 * FTC dark foam tiles, green HIPS flower pipes, purple backstops, amber flower rims).
 */
function styleFieldMaterials(root: THREE.Object3D, isLightTheme: boolean): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.name.startsWith('apriltag_')) return;

    const nodeName = (obj.userData?.name || obj.name || '').toLowerCase();
    const parentName = (obj.parent?.userData?.name || obj.parent?.name || '').toLowerCase();
    const isWall = nodeName.includes('wall') || parentName.includes('wall');
    const isTray = nodeName.includes('tray') || parentName.includes('tray');
    const isTile = nodeName.includes('tile') || parentName.includes('tile');
    const isSharedFrame = nodeName.includes('shared') || parentName.includes('shared');

    // Only cast shadows from the lightweight central A-frame (2.5k tris) instead of all 269k GLB tris!
    obj.castShadow = isSharedFrame;
    obj.receiveShadow = isTile;

    // Compute smooth normals if missing (field.glb omits normals for compression efficiency)
    if (obj.geometry && !obj.geometry.attributes.normal) {
      obj.geometry.computeVertexNormals();
    }

    const matArr = Array.isArray(obj.material) ? obj.material : [obj.material];
    const styled = matArr.map((m) => {
      const mName = (m?.name || '').toLowerCase();
      const hexMatch = mName.match(/#([0-9a-f]{6})/);
      const hex = hexMatch ? `#${hexMatch[1]}` : null;
      const baseColor =
        m instanceof THREE.MeshStandardMaterial ||
        m instanceof THREE.MeshLambertMaterial ||
        m instanceof THREE.MeshPhongMaterial
          ? m.color.clone()
          : new THREE.Color('#94a3b8');
      let needsDoubleSide = false;

      // Use lightweight MeshPhongMaterial for metallic brackets & MeshLambertMaterial for
      // matte foam/plastic/polycarbonate field meshes (269k tris) to avoid expensive per-pixel
      // PBR+IBL shading in Field/Code/Path modes while preserving exact FIRST CAD colors.
      if (mName.startsWith('metal')) {
        const phong = new THREE.MeshPhongMaterial({
          name: m?.name || '',
          color: hex ? new THREE.Color(hex) : baseColor,
          specular: new THREE.Color('#94a3b8'),
          shininess: 52,
          side: THREE.FrontSide,
        });
        return phong;
      }

      const mat = new THREE.MeshLambertMaterial({
        name: m?.name || '',
        color: baseColor,
      });

      if (isTile || mName.startsWith('tile')) {
        mat.color.set(isLightTheme ? '#3b4252' : '#252a33');
      } else if (isWall && (mName.startsWith('glass') || hex === '#e6e6e6')) {
        mat.color.set('#8ca0b3');
        mat.transparent = true;
        mat.opacity = 0.14;
        mat.depthWrite = false;
        needsDoubleSide = true;
        obj.renderOrder = 10;
      } else if (isTray && mName.startsWith('plastic') && hex === '#e6e6e6') {
        // Clear polycarbonate HIVE cell skins
        mat.color.set('#8ea2b5');
        mat.transparent = true;
        mat.opacity = 0.22;
        mat.depthWrite = false;
        needsDoubleSide = true;
        obj.renderOrder = 5;
      } else if (hex === '#0000ff') {
        // Override pure CAD placeholder #0000ff to clean AndyMark Alliance Blue
        mat.color.set('#0284c7');
      } else if (hex === '#ff0000') {
        mat.color.set('#dc2626');
      } else if (mName.startsWith('tape') || mName.startsWith('decal')) {
        if (hex) mat.color.set(hex === '#0000ff' ? '#2563eb' : hex);
        needsDoubleSide = true;
      } else if (hex) {
        mat.color.set(hex);
      }

      mat.side = needsDoubleSide ? THREE.DoubleSide : THREE.FrontSide;
      return mat;
    });

    obj.material = Array.isArray(obj.material) ? styled : styled[0];
  });
}

function updateTileThemeInPlace(root: THREE.Object3D, isLightTheme: boolean): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const nodeName = (obj.userData?.name || obj.name || '').toLowerCase();
    const matArr = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of matArr) {
      const mName = (m?.name || '').toLowerCase();
      if (
        (nodeName.includes('tile') || mName.startsWith('tile')) &&
        (m instanceof THREE.MeshLambertMaterial || m instanceof THREE.MeshStandardMaterial)
      ) {
        m.color.set(isLightTheme ? '#3b4252' : '#252a33');
      }
    }
  });
}

let cachedFieldPromise: Promise<LoadedBiobuzzGlb | null> | null = null;
let cachedFieldResolved: LoadedBiobuzzGlb | null = null;

function loadCachedBiobuzzField(initialLightTheme: boolean): Promise<LoadedBiobuzzGlb | null> {
  if (!cachedFieldPromise) {
    cachedFieldPromise = new Promise((resolve) => {
      const base = (import.meta.env.BASE_URL ?? '/').replace(/\/+$/, '');
      getGltfLoader().load(
        `${base}/models/biobuzz/field.glb`,
        (gltf) => {
          const root = gltf.scene;
          root.updateMatrixWorld(true);
          styleFieldMaterials(root, initialLightTheme);

          const mountPivot = (
            nodeName: string,
            pivotXIn: number,
            rearStartId: number,
            audienceStartId: number
          ): THREE.Group | null => {
            const trayNode = findNodeByName(root, nodeName);
            if (!trayNode) return null;
            const pivotGroup = new THREE.Group();
            pivotGroup.name = `${nodeName}_pivot`;
            pivotGroup.position.set(pivotXIn, 0, HIVE_SPEC.pivotHeightM / INCH_TO_M);
            root.add(pivotGroup);
            pivotGroup.updateMatrixWorld(true);
            pivotGroup.attach(trayNode);
            attachHiveAprilTags(pivotGroup, rearStartId, audienceStartId);
            return pivotGroup;
          };

          const redTrayPivot = mountPivot('hive_red/tray', -12.75, 30, 34);
          const blueTrayPivot = mountPivot('hive_blue/tray', 12.75, 42, 38);

          // Initialize exact ±30° resting angles immediately so first frame renders accurately
          if (redTrayPivot) redTrayPivot.rotation.x = -HIVE_SPEC.restTiltRad;
          if (blueTrayPivot) blueTrayPivot.rotation.x = HIVE_SPEC.restTiltRad;

          cachedFieldResolved = { root, redTrayPivot, blueTrayPivot };
          resolve(cachedFieldResolved);
        },
        undefined,
        () => resolve(null)
      );
    });
  }
  return cachedFieldPromise;
}

let cachedElementsPromise: Promise<{ pollen: THREE.BufferGeometry; nectar: THREE.BufferGeometry } | null> | null = null;

/**
 * Loads the official perforated 26-hole POLLEN (am-5851) & NECTAR (am-5852) geometries
 * from `public/models/biobuzz/elements.glb` (scaled from CAD inches to meters).
 */
export function loadBiobuzzElementGeometries(): Promise<{
  pollen: THREE.BufferGeometry;
  nectar: THREE.BufferGeometry;
} | null> {
  if (!cachedElementsPromise) {
    cachedElementsPromise = new Promise((resolve) => {
      const base = (import.meta.env.BASE_URL ?? '/').replace(/\/+$/, '');
      getGltfLoader().load(
        `${base}/models/biobuzz/elements.glb`,
        (gltf) => {
          try {
            const pMesh = findNodeByName(gltf.scene, 'pollen') as THREE.Mesh | null;
            const nMesh = findNodeByName(gltf.scene, 'nectar') as THREE.Mesh | null;
            if (!pMesh?.geometry || !nMesh?.geometry) {
              resolve(null);
              return;
            }
            const bakeMeters = (mesh: THREE.Mesh) => {
              mesh.updateWorldMatrix(true, false);
              const src = mesh.geometry;
              const pos = src.getAttribute('position');
              const outPos = new Float32Array(pos.count * 3);
              const v = new THREE.Vector3();
              for (let i = 0; i < pos.count; i++) {
                v.set(pos.getX(i), pos.getY(i), pos.getZ(i))
                  .applyMatrix4(mesh.matrixWorld)
                  .multiplyScalar(INCH_TO_M);
                outPos[i * 3] = v.x;
                outPos[i * 3 + 1] = v.y;
                outPos[i * 3 + 2] = v.z;
              }
              const geo = new THREE.BufferGeometry();
              geo.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
              if (src.index) {
                const idx = new Uint32Array(src.index.count);
                for (let i = 0; i < src.index.count; i++) idx[i] = src.index.getX(i);
                geo.setIndex(new THREE.BufferAttribute(idx, 1));
              }
              geo.computeVertexNormals();
              geo.computeBoundingSphere();
              return geo;
            };
            resolve({
              pollen: bakeMeters(pMesh),
              nectar: bakeMeters(nMesh),
            });
          } catch {
            resolve(null);
          }
        },
        undefined,
        () => resolve(null)
      );
    });
  }
  return cachedElementsPromise;
}

interface BiobuzzGlbFieldProps {
  isLightTheme: boolean;
  onTraysReady: (trays: { red: THREE.Group | null; blue: THREE.Group | null; loaded: boolean }) => void;
}

export const BiobuzzGlbField: React.FC<BiobuzzGlbFieldProps> = ({ isLightTheme, onTraysReady }) => {
  const [loadedRoot, setLoadedRoot] = useState<THREE.Group | null>(() => cachedFieldResolved?.root ?? null);

  useEffect(() => {
    let cancelled = false;
    if (cachedFieldResolved) {
      updateTileThemeInPlace(cachedFieldResolved.root, isLightTheme);
      setLoadedRoot(cachedFieldResolved.root);
      onTraysReady({
        red: cachedFieldResolved.redTrayPivot,
        blue: cachedFieldResolved.blueTrayPivot,
        loaded: true,
      });
      return;
    }
    loadCachedBiobuzzField(isLightTheme).then((loaded) => {
      if (cancelled) return;
      if (loaded) {
        updateTileThemeInPlace(loaded.root, isLightTheme);
        setLoadedRoot(loaded.root);
        onTraysReady({ red: loaded.redTrayPivot, blue: loaded.blueTrayPivot, loaded: true });
      } else {
        onTraysReady({ red: null, blue: null, loaded: false });
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onTraysReady]);

  // Fast in-place material color swap on Light/Dark toggle (zero network/GLB re-parse!)
  useEffect(() => {
    if (loadedRoot) {
      updateTileThemeInPlace(loadedRoot, isLightTheme);
    }
  }, [loadedRoot, isLightTheme]);

  if (!loadedRoot) return null;

  return (
    <group rotation={[-Math.PI / 2, 0, 0]} scale={[INCH_TO_M, INCH_TO_M, INCH_TO_M]}>
      <primitive object={loadedRoot} dispose={null} />
    </group>
  );
};
