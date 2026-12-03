import * as THREE from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { ThreeMFLoader } from 'three/examples/jsm/loaders/3MFLoader.js';
import type { ImportedMeshData, MateConnector, Vec3 } from '../../types/cad';
import { detectMountingHoles } from './holeDetector';
import { saveMeshToCache } from './meshCache';

let stepWorkerInstance: Worker | null = null;

function getStepWorker(): Worker {
  if (!stepWorkerInstance) {
    stepWorkerInstance = new Worker(new URL('./stepWorker.ts', import.meta.url), {
      type: 'module',
    });
  }
  return stepWorkerInstance;
}

function normalizeGeometry(geom: THREE.BufferGeometry): {
  positions: Float32Array;
  normals: Float32Array;
  indices?: Uint32Array;
  dimensionsM: Vec3;
  estimatedMassKg: number;
  detectedHoles: MateConnector[];
} {
  geom.computeBoundingBox();
  if (!geom.attributes.normal) {
    geom.computeVertexNormals();
  }

  const bb = geom.boundingBox!;
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  bb.getSize(size);
  bb.getCenter(center);

  // FTC parts in STL/3MF are almost always authored in millimeters (> 1.5 units wide)
  const rawSpan = Math.max(size.x, size.y, size.z);
  const scaleFactor = rawSpan > 1.5 ? 0.001 : 1.0;

  const posAttr = geom.attributes.position;
  const normAttr = geom.attributes.normal;
  const positions = new Float32Array(posAttr.count * 3);
  const normals = new Float32Array(posAttr.count * 3);

  for (let i = 0; i < posAttr.count; i++) {
    positions[i * 3] = (posAttr.getX(i) - center.x) * scaleFactor;
    positions[i * 3 + 1] = (posAttr.getY(i) - center.y) * scaleFactor;
    positions[i * 3 + 2] = (posAttr.getZ(i) - center.z) * scaleFactor;
    normals[i * 3] = normAttr ? normAttr.getX(i) : 0;
    normals[i * 3 + 1] = normAttr ? normAttr.getY(i) : 1;
    normals[i * 3 + 2] = normAttr ? normAttr.getZ(i) : 0;
  }

  let indices: Uint32Array | undefined;
  if (geom.index) {
    indices = new Uint32Array(geom.index.array);
  }

  const dimensionsM: Vec3 = {
    x: Math.max(0.01, size.x * scaleFactor),
    y: Math.max(0.01, size.y * scaleFactor),
    z: Math.max(0.01, size.z * scaleFactor),
  };

  // Estimate PETG/PLA 3D printed mass (~1250 kg/m3 * 30% infill)
  const volM3 = dimensionsM.x * dimensionsM.y * dimensionsM.z * 0.30;
  const estimatedMassKg = Math.max(0.015, Math.min(3.5, Math.round(volM3 * 1250 * 1000) / 1000));
  const detectedHoles = detectMountingHoles(positions, normals, dimensionsM);

  return { positions, normals, indices, dimensionsM, estimatedMassKg, detectedHoles };
}

async function importStepViaWorker(fileName: string, buffer: ArrayBuffer): Promise<ImportedMeshData> {
  const id = `mesh_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const worker = getStepWorker();

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      worker.removeEventListener('message', onMsg);
      worker.removeEventListener('error', onErr);
    };
    const onErr = (ev: ErrorEvent) => {
      cleanup();
      reject(new Error(ev.message || 'OpenCascade STEP Worker failed to initialize'));
    };
    const onMsg = (ev: MessageEvent) => {
      if (ev.data?.id !== id) return;
      cleanup();
      if (!ev.data.success) {
        reject(new Error(ev.data.error ?? 'STEP import failed'));
        return;
      }
      resolve({
        id,
        fileName,
        format: 'step',
        positions: ev.data.positions,
        normals: ev.data.normals,
        indices: ev.data.indices,
        dimensionsM: ev.data.dimensionsM,
        estimatedMassKg: ev.data.estimatedMassKg,
        detectedHoles: ev.data.detectedHoles,
        createdAt: Date.now(),
      });
    };
    worker.addEventListener('message', onMsg);
    worker.addEventListener('error', onErr);
    worker.postMessage({ id, fileName, buffer }, [buffer]);
  });
}

/**
 * Unified CAD file ingestion pipeline supporting:
 * - .STEP / .STP via occt-import-js OpenCascade WASM Web Worker
 * - .STL via native Three.js STLLoader
 * - .3MF via native Three.js ThreeMFLoader
 * All imported meshes run cylindrical hole detection and cache into IndexedDB.
 */
export async function importCadFile(file: File): Promise<ImportedMeshData> {
  const lower = file.name.toLowerCase();
  const buffer = await file.arrayBuffer();

  let meshData: ImportedMeshData;

  if (lower.endsWith('.step') || lower.endsWith('.stp')) {
    meshData = await importStepViaWorker(file.name, buffer);
  } else if (lower.endsWith('.stl')) {
    const loader = new STLLoader();
    const geom = loader.parse(buffer);
    const normalized = normalizeGeometry(geom);
    geom.dispose();
    meshData = {
      id: `mesh_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      fileName: file.name,
      format: 'stl',
      ...normalized,
      createdAt: Date.now(),
    };
  } else if (lower.endsWith('.3mf')) {
    const loader = new ThreeMFLoader();
    const group = loader.parse(buffer);
    group.updateMatrixWorld(true);
    const collected: THREE.BufferGeometry[] = [];
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.geometry instanceof THREE.BufferGeometry) {
        const cloned = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
        cloned.applyMatrix4(obj.matrixWorld);
        if (!cloned.attributes.normal) cloned.computeVertexNormals();
        collected.push(cloned);
      }
    });
    if (collected.length === 0) {
      throw new Error('No mesh geometry found inside 3MF archive.');
    }
    let totalVerts = 0;
    for (const g of collected) totalVerts += g.attributes.position.count;
    const mergedPos = new Float32Array(totalVerts * 3);
    const mergedNorm = new Float32Array(totalVerts * 3);
    let offset = 0;
    for (const g of collected) {
      const p = g.attributes.position;
      const n = g.attributes.normal;
      for (let i = 0; i < p.count; i++) {
        mergedPos[(offset + i) * 3] = p.getX(i);
        mergedPos[(offset + i) * 3 + 1] = p.getY(i);
        mergedPos[(offset + i) * 3 + 2] = p.getZ(i);
        mergedNorm[(offset + i) * 3] = n ? n.getX(i) : 0;
        mergedNorm[(offset + i) * 3 + 1] = n ? n.getY(i) : 1;
        mergedNorm[(offset + i) * 3 + 2] = n ? n.getZ(i) : 0;
      }
      offset += p.count;
      g.dispose();
    }
    const mergedGeom = new THREE.BufferGeometry();
    mergedGeom.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
    mergedGeom.setAttribute('normal', new THREE.BufferAttribute(mergedNorm, 3));
    const normalized = normalizeGeometry(mergedGeom);
    mergedGeom.dispose();
    meshData = {
      id: `mesh_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      fileName: file.name,
      format: '3mf',
      ...normalized,
      createdAt: Date.now(),
    };
  } else {
    throw new Error(`Unsupported CAD format "${file.name}". Drop a .STEP, .STP, .STL, or .3MF file.`);
  }

  await saveMeshToCache(meshData);
  return meshData;
}
