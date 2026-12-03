import * as THREE from 'three';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';

let patched = false;

/**
 * Enables three-mesh-bvh accelerated raycasting globally on Three.js meshes
 * so assemblies with 500+ CAD parts stay fast at 120 FPS.
 */
export function initMeshBvh(): void {
  if (patched) return;
  patched = true;
  (THREE.BufferGeometry.prototype as unknown as Record<string, unknown>).computeBoundsTree =
    computeBoundsTree;
  (THREE.BufferGeometry.prototype as unknown as Record<string, unknown>).disposeBoundsTree =
    disposeBoundsTree;
  THREE.Mesh.prototype.raycast = acceleratedRaycast;
}

export function checkWebGpuAvailable(): boolean {
  return typeof navigator !== 'undefined' && 'gpu' in navigator;
}
