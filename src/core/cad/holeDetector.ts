import type { MateConnector, Vec3 } from '../../types/cad';

/**
 * Automatic cylindrical mounting-hole detector for imported .STEP / .STL / .3MF meshes.
 * Finds circular boundary loops or inward-curved radial normal clusters corresponding to
 * FTC mounting bores (3mm - 16mm diameters) and emits snap-ready MateConnectors.
 */
export function detectMountingHoles(
  positions: Float32Array,
  normals: Float32Array,
  dimensionsM: Vec3
): MateConnector[] {
  const holes: MateConnector[] = [];
  const vertCount = Math.floor(positions.length / 3);
  if (vertCount < 12) return buildFallbackFaceMates(dimensionsM);

  // Sample vertices with strong radial curvature (horizontal normals orthogonal to primary axes)
  // Cluster nearby points that form closed bore rings (diameter 3mm..18mm)
  const stride = Math.max(1, Math.floor(vertCount / 1800));
  interface SamplePt {
    x: number;
    y: number;
    z: number;
    nx: number;
    ny: number;
    nz: number;
  }

  const axisBuckets: Record<'x' | 'y' | 'z', SamplePt[]> = { x: [], y: [], z: [] };

  for (let i = 0; i < vertCount; i += stride) {
    const ix = i * 3;
    const nx = normals[ix] ?? 0;
    const ny = normals[ix + 1] ?? 0;
    const nz = normals[ix + 2] ?? 0;
    const len = Math.hypot(nx, ny, nz);
    if (len < 0.5) continue;
    const ux = nx / len;
    const uy = ny / len;
    const uz = nz / len;

    // A cylinder wall along Y has |uy| < 0.15 and radial (ux, uz)
    if (Math.abs(uy) < 0.15 && Math.hypot(ux, uz) > 0.9) {
      axisBuckets.y.push({ x: positions[ix], y: positions[ix + 1], z: positions[ix + 2], nx: ux, ny: uy, nz: uz });
    } else if (Math.abs(ux) < 0.15 && Math.hypot(uy, uz) > 0.9) {
      axisBuckets.x.push({ x: positions[ix], y: positions[ix + 1], z: positions[ix + 2], nx: ux, ny: uy, nz: uz });
    } else if (Math.abs(uz) < 0.15 && Math.hypot(ux, uy) > 0.9) {
      axisBuckets.z.push({ x: positions[ix], y: positions[ix + 1], z: positions[ix + 2], nx: ux, ny: uy, nz: uz });
    }
  }

  // Cluster points in each axis bucket using a 3D spatial hash grid (O(N) vs O(N^2) BFS on dense STEP meshes)
  const neighborRadius = 0.0085;
  const invCell = 1 / neighborRadius;
  const maxBoreSpan = 0.019;
  const hashCell = (cx: number, cy: number, cz: number) => `${cx},${cy},${cz}`;

  (['y', 'x', 'z'] as const).forEach((axis) => {
    const pts = axisBuckets[axis];
    if (pts.length < 6) return;

    const grid = new Map<string, number[]>();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const key = hashCell(Math.floor(p.x * invCell), Math.floor(p.y * invCell), Math.floor(p.z * invCell));
      const bucket = grid.get(key);
      if (bucket) bucket.push(i);
      else grid.set(key, [i]);
    }

    const visited = new Uint8Array(pts.length);

    for (let i = 0; i < pts.length && holes.length < 16; i++) {
      if (visited[i]) continue;
      const seed = pts[i];
      const cluster: SamplePt[] = [seed];
      const queue: SamplePt[] = [seed];
      visited[i] = 1;

      while (queue.length > 0 && cluster.length < 128) {
        const cur = queue.shift()!;
        const gx = Math.floor(cur.x * invCell);
        const gy = Math.floor(cur.y * invCell);
        const gz = Math.floor(cur.z * invCell);
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            for (let dz = -1; dz <= 1; dz++) {
              const cell = grid.get(hashCell(gx + dx, gy + dy, gz + dz));
              if (!cell) continue;
              for (let k = 0; k < cell.length; k++) {
                const j = cell[k];
                if (visited[j]) continue;
                const p = pts[j];
                const dCur = Math.hypot(p.x - cur.x, p.y - cur.y, p.z - cur.z);
                const dSeed = Math.hypot(p.x - seed.x, p.y - seed.y, p.z - seed.z);
                if (dCur <= neighborRadius && dSeed <= maxBoreSpan) {
                  visited[j] = 1;
                  cluster.push(p);
                  queue.push(p);
                }
              }
            }
          }
        }
      }

      if (cluster.length < 6) continue;

      let cx = 0;
      let cy = 0;
      let cz = 0;
      for (const p of cluster) {
        cx += p.x;
        cy += p.y;
        cz += p.z;
      }
      cx /= cluster.length;
      cy /= cluster.length;
      cz /= cluster.length;

      // Verify radial distribution and inward-facing normals (true hole vs outer boss)
      let avgR = 0;
      let inwardVotes = 0;
      for (const p of cluster) {
        const rx = axis === 'x' ? 0 : p.x - cx;
        const ry = axis === 'y' ? 0 : p.y - cy;
        const rz = axis === 'z' ? 0 : p.z - cz;
        const r = Math.hypot(rx, ry, rz);
        avgR += r;
        const dot = rx * p.nx + ry * p.ny + rz * p.nz;
        if (dot < 0) inwardVotes++;
      }
      avgR /= cluster.length;
      const diameterMm = avgR * 2 * 1000;

      // Real FTC holes range from M3 (3.0mm) to goBILDA bearing bore (14.5mm)
      if (diameterMm >= 2.6 && diameterMm <= 16.5 && inwardVotes >= cluster.length * 0.55) {
        // Avoid duplicate hole centers within 6mm
        const dup = holes.some(
          (h) => Math.hypot(h.position.x - cx, h.position.y - cy, h.position.z - cz) < 0.006
        );
        if (dup) continue;

        const roundedDia = Math.round(diameterMm * 10) / 10;
        holes.push({
          id: `hole_${axis}_${holes.length + 1}`,
          label: `Detected Ø${roundedDia}mm Bore (${axis.toUpperCase()}-axis)`,
          position: { x: cx, y: cy, z: cz },
          normal: {
            x: axis === 'x' ? 1 : 0,
            y: axis === 'y' ? 1 : 0,
            z: axis === 'z' ? 1 : 0,
          },
          gridSystem: roundedDia >= 13.2 && roundedDia <= 14.8 ? 'gobilda_8mm' : 'free',
          boreDiameterMm: roundedDia,
          pitchMm: roundedDia >= 13.2 && roundedDia <= 14.8 ? 8 : 4,
        });
      }
    }
  });

  // Always include bounding-face mates alongside detected bores for easy flush snapping
  return [...holes, ...buildFallbackFaceMates(dimensionsM)];
}

export function buildFallbackFaceMates(dimensionsM: Vec3): MateConnector[] {
  const { x: w, y: h, z: d } = dimensionsM;
  return [
    { id: 'auto_bottom', label: 'Bottom Face', position: { x: 0, y: -h / 2, z: 0 }, normal: { x: 0, y: -1, z: 0 }, gridSystem: 'gobilda_8mm', pitchMm: 8 },
    { id: 'auto_top', label: 'Top Face', position: { x: 0, y: h / 2, z: 0 }, normal: { x: 0, y: 1, z: 0 }, gridSystem: 'gobilda_8mm', pitchMm: 8 },
    { id: 'auto_front', label: 'Front Face', position: { x: 0, y: 0, z: d / 2 }, normal: { x: 0, y: 0, z: 1 }, gridSystem: 'gobilda_8mm', pitchMm: 8 },
    { id: 'auto_back', label: 'Back Face', position: { x: 0, y: 0, z: -d / 2 }, normal: { x: 0, y: 0, z: -1 }, gridSystem: 'gobilda_8mm', pitchMm: 8 },
    { id: 'auto_left', label: 'Left Face', position: { x: -w / 2, y: 0, z: 0 }, normal: { x: -1, y: 0, z: 0 }, gridSystem: 'gobilda_8mm', pitchMm: 8 },
    { id: 'auto_right', label: 'Right Face', position: { x: w / 2, y: 0, z: 0 }, normal: { x: 1, y: 0, z: 0 }, gridSystem: 'gobilda_8mm', pitchMm: 8 },
  ];
}
