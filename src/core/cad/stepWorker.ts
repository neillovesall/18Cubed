/// <reference lib="webworker" />
import occtWasmUrl from 'occt-import-js/dist/occt-import-js.wasm?url';
import { detectMountingHoles } from './holeDetector';

interface StepWorkerRequest {
  id: string;
  fileName: string;
  buffer: ArrayBuffer;
}

interface OcctMesh {
  attributes: {
    position: { array: number[] };
    normal?: { array: number[] };
  };
  index?: { array: number[] };
}

interface OcctImportResult {
  success: boolean;
  meshes: OcctMesh[];
}

type OcctInitFn = (options?: {
  locateFile?: (path: string) => string;
}) => Promise<{
  ReadStepFile: (fileBuffer: Uint8Array, params: unknown) => OcctImportResult;
}>;

let occtInstancePromise: Promise<{
  ReadStepFile: (fileBuffer: Uint8Array, params: unknown) => OcctImportResult;
}> | null = null;

async function getOcct() {
  if (!occtInstancePromise) {
    const mod = await import('occt-import-js');
    const init = (mod.default ?? mod) as unknown as OcctInitFn;
    occtInstancePromise = init({
      locateFile: (path: string) => (path.endsWith('.wasm') ? occtWasmUrl : path),
    });
  }
  return occtInstancePromise;
}

self.onmessage = async (event: MessageEvent<StepWorkerRequest>) => {
  const { id, fileName, buffer } = event.data;
  try {
    const occt = await getOcct();
    const result = occt.ReadStepFile(new Uint8Array(buffer), {
      linearUnit: 'meter',
      linearDeflectionType: 'bounding_box_ratio',
      linearDeflection: 0.002,
      angularDeflection: 0.35,
    });

    if (!result.success || !result.meshes || result.meshes.length === 0) {
      throw new Error('OpenCascade WASM could not tessellate any solid geometry in STEP file.');
    }

    // Merge all sub-meshes into a single indexed buffer for high-FPS rendering
    let totalPos = 0;
    let totalIdx = 0;
    for (const m of result.meshes) {
      totalPos += m.attributes.position.array.length;
      totalIdx += m.index ? m.index.array.length : m.attributes.position.array.length / 3;
    }

    const positions = new Float32Array(totalPos);
    const normals = new Float32Array(totalPos);
    const indices = new Uint32Array(totalIdx);

    let posOffset = 0;
    let idxOffset = 0;
    let vertBase = 0;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (const m of result.meshes) {
      const pArr = m.attributes.position.array;
      const nArr = m.attributes.normal?.array;
      const vertCount = pArr.length / 3;

      for (let i = 0; i < pArr.length; i += 3) {
        const x = pArr[i];
        const y = pArr[i + 1];
        const z = pArr[i + 2];
        positions[posOffset + i] = x;
        positions[posOffset + i + 1] = y;
        positions[posOffset + i + 2] = z;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;

        if (nArr && nArr.length === pArr.length) {
          normals[posOffset + i] = nArr[i];
          normals[posOffset + i + 1] = nArr[i + 1];
          normals[posOffset + i + 2] = nArr[i + 2];
        } else {
          normals[posOffset + i] = 0;
          normals[posOffset + i + 1] = 1;
          normals[posOffset + i + 2] = 0;
        }
      }

      if (m.index) {
        for (let i = 0; i < m.index.array.length; i++) {
          indices[idxOffset + i] = m.index.array[i] + vertBase;
        }
        idxOffset += m.index.array.length;
      } else {
        for (let i = 0; i < vertCount; i++) {
          indices[idxOffset + i] = vertBase + i;
        }
        idxOffset += vertCount;
      }

      posOffset += pArr.length;
      vertBase += vertCount;
    }

    // Auto-scale mm -> meters if raw CAD file was exported in millimeters
    const rawSpan = Math.max(maxX - minX, maxY - minY, maxZ - minZ);
    const scaleFactor = rawSpan > 1.5 ? 0.001 : 1.0;

    const cx = ((minX + maxX) / 2) * scaleFactor;
    const cy = ((minY + maxY) / 2) * scaleFactor;
    const cz = ((minZ + maxZ) / 2) * scaleFactor;

    for (let i = 0; i < positions.length; i += 3) {
      positions[i] = positions[i] * scaleFactor - cx;
      positions[i + 1] = positions[i + 1] * scaleFactor - cy;
      positions[i + 2] = positions[i + 2] * scaleFactor - cz;
    }

    const dimensionsM = {
      x: Math.max(0.01, (maxX - minX) * scaleFactor),
      y: Math.max(0.01, (maxY - minY) * scaleFactor),
      z: Math.max(0.01, (maxZ - minZ) * scaleFactor),
    };

    // Estimate 6061 aluminum / 3D printed PETG mass (~35% bounding fill factor)
    const volM3 = dimensionsM.x * dimensionsM.y * dimensionsM.z * 0.32;
    const estimatedMassKg = Math.max(0.02, Math.min(4.5, Math.round(volM3 * 1850 * 1000) / 1000));
    const detectedHoles = detectMountingHoles(positions, normals, dimensionsM);

    self.postMessage(
      {
        id,
        success: true,
        fileName,
        positions,
        normals,
        indices,
        dimensionsM,
        estimatedMassKg,
        detectedHoles,
      },
      [positions.buffer, normals.buffer, indices.buffer]
    );
  } catch (err) {
    self.postMessage({
      id,
      success: false,
      fileName,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
