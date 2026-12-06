import React, { useEffect } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * Offline procedural PMREM studio IBL environment using Three.js `RoomEnvironment`.
 * Gives CNC-anodized aluminum channels, steel axles, brass splines, and dark shooter plates
 * crisp specular CAD reflections with zero external HDRI network requests.
 */
export const StudioEnvironment: React.FC<{ intensity?: number }> = ({ intensity = 0.72 }) => {
  const { gl, scene } = useThree();

  // Bake procedural PMREM cubemap once per WebGL context/scene (no re-bake on Light/Dark toggle!)
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const envTarget = pmrem.fromScene(room, 0.04);
    scene.environment = envTarget.texture;

    return () => {
      scene.environment = null;
      envTarget.dispose();
      room.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);

  useEffect(() => {
    if ('environmentIntensity' in scene) {
      (scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = intensity;
    }
  }, [scene, intensity]);

  return null;
};
