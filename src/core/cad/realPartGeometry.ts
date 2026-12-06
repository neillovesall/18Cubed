import * as THREE from 'three';

const geomCache = new Map<string, THREE.BufferGeometry>();

function cached(key: string, builder: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = geomCache.get(key);
  if (!g) {
    g = builder();
    g.computeVertexNormals();
    g.computeBoundingSphere();
    geomCache.set(key, g);
  }
  return g;
}

/**
 * Rounded rectangle THREE.Shape centered at (0,0)
 */
export function makeRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const rr = Math.min(r, w / 2 - 0.0002, h / 2 - 0.0002);
  const hw = w / 2;
  const hh = h / 2;
  const s = new THREE.Shape();
  s.moveTo(-hw + rr, -hh);
  s.lineTo(hw - rr, -hh);
  s.absarc(hw - rr, -hh + rr, rr, -Math.PI / 2, 0, false);
  s.lineTo(hw, hh - rr);
  s.absarc(hw - rr, hh - rr, rr, 0, Math.PI / 2, false);
  s.lineTo(-hw + rr, hh);
  s.absarc(-hw + rr, hh - rr, rr, Math.PI / 2, Math.PI, false);
  s.lineTo(-hw, -hh + rr);
  s.absarc(-hw + rr, -hh + rr, rr, Math.PI, (3 * Math.PI) / 2, false);
  return s;
}

function addCircleHole(shape: THREE.Shape, cx: number, cy: number, radius: number, segs = 14) {
  const hole = new THREE.Path();
  hole.absarc(cx, cy, radius, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  void segs;
}

/**
 * Real goBILDA 1120 / Studica 48mm / Actobotics perforated aluminum flange plate
 * with ACTUAL punched 14mm bearing bores (24mm pitch) & surrounding M4 8mm pattern holes!
 */
export function getPerforatedFlangeGeom(
  lengthM: number,
  heightM: number,
  wallM: number,
  pattern: 'gobilda' | 'studica' | 'actobotics'
): THREE.BufferGeometry {
  const key = `flange_${pattern}_${lengthM.toFixed(4)}_${heightM.toFixed(4)}_${wallM.toFixed(4)}`;
  return cached(key, () => {
    const shape = makeRoundedRectShape(lengthM, heightM, 0.0018);
    const pitch =
      pattern === 'gobilda' ? 0.024 : pattern === 'studica' ? 0.048 : 0.0381;
    const boreR =
      pattern === 'gobilda' ? 0.007 : pattern === 'studica' ? 0.006 : 0.00635;
    const smallR = pattern === 'studica' ? 0.0017 : 0.0021;
    const subPitch = pattern === 'gobilda' ? 0.008 : pattern === 'studica' ? 0.012 : 0.00978;

    const count = Math.max(1, Math.floor((lengthM - pitch * 0.6) / pitch));
    const startX = -((count - 1) * pitch) / 2;

    for (let i = 0; i < count; i++) {
      const cx = startX + i * pitch;
      // Central bearing bore
      if (boreR * 2 < heightM * 0.72) {
        addCircleHole(shape, cx, 0, boreR, 14);
      }
      // Surrounding 8-hole pattern ring (goBILDA 16mm / Studica 24mm diagonal M4/M3 holes)
      const ringR = pattern === 'gobilda' ? 0.016 : pattern === 'studica' ? 0.016 : 0.012;
      if (ringR + smallR < heightM / 2 - 0.0025) {
        for (let k = 0; k < 4; k++) {
          const ang = (k * Math.PI) / 2 + Math.PI / 4;
          const hx = cx + Math.cos(ang) * ringR;
          const hy = Math.sin(ang) * ringR;
          if (Math.abs(hx) < lengthM / 2 - 0.004) {
            addCircleHole(shape, hx, hy, smallR, 8);
          }
        }
      }
      // Edge M4 mounting holes along top/bottom lips
      const edgeY = heightM / 2 - 0.008;
      if (edgeY > boreR + 0.0035 && Math.abs(cx + subPitch) < lengthM / 2 - 0.004) {
        addCircleHole(shape, cx, edgeY, smallR, 8);
        addCircleHole(shape, cx, -edgeY, smallR, 8);
      }
    }

    const g = new THREE.ExtrudeGeometry(shape, {
      depth: wallM,
      bevelEnabled: false,
      curveSegments: 6,
    });
    g.translate(0, 0, -wallM / 2);
    return g;
  });
}

/**
 * True REV Robotics 15mm × 15mm aluminum T-slot extrusion cross-section
 * extruded accurately to exact length!
 */
export function getRev15mmExtrusionGeom(lengthM: number): THREE.BufferGeometry {
  const key = `rev15_${lengthM.toFixed(4)}`;
  return cached(key, () => {
    const h = 0.0075; // half of 15mm
    const sHalf = 0.0028; // slot mouth width / 2 (5.6mm M3 hex slot)
    const sDepth = 0.0032; // slot lip depth
    const cHalf = 0.0038; // inner T-channel width / 2
    const lip = 0.0014;

    const shape = new THREE.Shape();
    // Trace 4-sided 15mm T-slot profile clockwise
    shape.moveTo(-h, -h);
    // Bottom face slot
    shape.lineTo(-sHalf, -h);
    shape.lineTo(-sHalf, -h + lip);
    shape.lineTo(-cHalf, -h + lip);
    shape.lineTo(-cHalf, -h + sDepth);
    shape.lineTo(cHalf, -h + sDepth);
    shape.lineTo(cHalf, -h + lip);
    shape.lineTo(sHalf, -h + lip);
    shape.lineTo(sHalf, -h);
    shape.lineTo(h, -h);
    // Right face slot
    shape.lineTo(h, -sHalf);
    shape.lineTo(h - lip, -sHalf);
    shape.lineTo(h - lip, -cHalf);
    shape.lineTo(h - sDepth, -cHalf);
    shape.lineTo(h - sDepth, cHalf);
    shape.lineTo(h - lip, cHalf);
    shape.lineTo(h - lip, sHalf);
    shape.lineTo(h, sHalf);
    shape.lineTo(h, h);
    // Top face slot
    shape.lineTo(sHalf, h);
    shape.lineTo(sHalf, h - lip);
    shape.lineTo(cHalf, h - lip);
    shape.lineTo(cHalf, h - sDepth);
    shape.lineTo(-cHalf, h - sDepth);
    shape.lineTo(-cHalf, h - lip);
    shape.lineTo(-sHalf, h - lip);
    shape.lineTo(-sHalf, h);
    shape.lineTo(-h, h);
    // Left face slot
    shape.lineTo(-h, sHalf);
    shape.lineTo(-h + lip, sHalf);
    shape.lineTo(-h + lip, cHalf);
    shape.lineTo(-h + sDepth, cHalf);
    shape.lineTo(-h + sDepth, -cHalf);
    shape.lineTo(-h + lip, -cHalf);
    shape.lineTo(-h + lip, -sHalf);
    shape.lineTo(-h, -sHalf);
    shape.closePath();

    // Center 4.2mm bore
    addCircleHole(shape, 0, 0, 0.0021, 10);

    const g = new THREE.ExtrudeGeometry(shape, {
      depth: lengthM,
      bevelEnabled: false,
      curveSegments: 8,
    });
    g.translate(0, 0, -lengthM / 2);
    return g;
  });
}

/**
 * Contoured rubber barrel roller profile for goBILDA 3606 Mecanum wheels (LatheGeometry).
 */
export function getMecanumRollerGeom(lengthM: number, maxRadiusM: number): THREE.BufferGeometry {
  const key = `mec_roller_${lengthM.toFixed(4)}_${maxRadiusM.toFixed(4)}`;
  return cached(key, () => {
    const pts: THREE.Vector2[] = [];
    const steps = 10;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = (t - 0.5) * lengthM;
      // Parabolic crown profile matching real Mecanum wheel perimeter curvature
      const crown = 1 - 0.34 * Math.pow((t - 0.5) * 2, 2);
      pts.push(new THREE.Vector2(Math.max(0.001, maxRadiusM * crown), y));
    }
    return new THREE.LatheGeometry(pts, 14);
  });
}

/**
 * Machined anodized steel Mecanum sideplate with 6 weight-reduction pockets + center bore.
 */
export function getMecanumSideplateGeom(radiusM: number, thicknessM: number): THREE.BufferGeometry {
  const key = `mec_plate_${radiusM.toFixed(4)}_${thicknessM.toFixed(4)}`;
  return cached(key, () => {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, radiusM, 0, Math.PI * 2, false);
    addCircleHole(shape, 0, 0, radiusM * 0.28, 14);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      addCircleHole(shape, Math.cos(a) * radiusM * 0.58, Math.sin(a) * radiusM * 0.58, radiusM * 0.14, 10);
    }
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: thicknessM,
      bevelEnabled: true,
      bevelThickness: 0.0003,
      bevelSize: 0.0003,
      bevelSegments: 1,
      curveSegments: 20,
    });
    g.translate(0, 0, -thicknessM / 2);
    g.rotateY(Math.PI / 2);
    return g;
  });
}

/**
 * True toothed gear ring geometry for 120T Slewing Turret (visually legible tooth profile!).
 */
export function getGearRingGeom(
  outerRadiusM: number,
  innerRadiusM: number,
  thicknessM: number,
  teeth = 48
): THREE.BufferGeometry {
  const key = `gear_${outerRadiusM.toFixed(4)}_${innerRadiusM.toFixed(4)}_${thicknessM.toFixed(4)}_${teeth}`;
  return cached(key, () => {
    const shape = new THREE.Shape();
    const rootR = outerRadiusM * 0.935;
    const tipR = outerRadiusM;
    const step = (Math.PI * 2) / teeth;

    for (let i = 0; i < teeth; i++) {
      const a0 = i * step;
      const a1 = a0 + step * 0.22;
      const a2 = a0 + step * 0.34;
      const a3 = a0 + step * 0.66;
      const a4 = a0 + step * 0.78;
      if (i === 0) shape.moveTo(Math.cos(a0) * rootR, Math.sin(a0) * rootR);
      else shape.lineTo(Math.cos(a0) * rootR, Math.sin(a0) * rootR);
      shape.lineTo(Math.cos(a1) * rootR, Math.sin(a1) * rootR);
      shape.lineTo(Math.cos(a2) * tipR, Math.sin(a2) * tipR);
      shape.lineTo(Math.cos(a3) * tipR, Math.sin(a3) * tipR);
      shape.lineTo(Math.cos(a4) * rootR, Math.sin(a4) * rootR);
    }
    shape.closePath();

    addCircleHole(shape, 0, 0, innerRadiusM, 20);
    // 8 bolt pattern holes around bearing race
    const boltR = (rootR + innerRadiusM) / 2;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      addCircleHole(shape, Math.cos(a) * boltR, Math.sin(a) * boltR, 0.003, 8);
    }

    const g = new THREE.ExtrudeGeometry(shape, {
      depth: thicknessM,
      bevelEnabled: true,
      bevelThickness: 0.0005,
      bevelSize: 0.0005,
      bevelSegments: 1,
    });
    g.translate(0, 0, -thicknessM / 2);
    g.rotateX(Math.PI / 2);
    return g;
  });
}

/**
 * Curved polycarbonate shooter exit hood arc extruded cleanly along X.
 */
export function getCurvedHoodGeom(
  widthM: number,
  radiusM: number,
  wallM: number,
  arcAngleRad = Math.PI * 0.68
): THREE.BufferGeometry {
  const key = `hood_${widthM.toFixed(4)}_${radiusM.toFixed(4)}_${wallM.toFixed(4)}`;
  return cached(key, () => {
    const shape = new THREE.Shape();
    const startA = -Math.PI * 0.12;
    const endA = startA + arcAngleRad;
    const rOut = radiusM + wallM;
    shape.absarc(0, 0, rOut, startA, endA, false);
    shape.absarc(0, 0, radiusM, endA, startA, true);
    shape.closePath();

    const g = new THREE.ExtrudeGeometry(shape, {
      depth: widthM,
      bevelEnabled: true,
      bevelThickness: 0.0006,
      bevelSize: 0.0006,
      bevelSegments: 1,
      curveSegments: 18,
    });
    g.translate(0, 0, -widthM / 2);
    g.rotateY(Math.PI / 2);
    return g;
  });
}

/**
 * Compliant 6-fin star wheel geometry for active FTC intakes.
 */
export function getCompliantStarWheelGeom(
  outerR: number,
  hubR: number,
  widthM: number,
  fins = 6
): THREE.BufferGeometry {
  const key = `star_${outerR.toFixed(4)}_${hubR.toFixed(4)}_${widthM.toFixed(4)}_${fins}`;
  return cached(key, () => {
    const shape = new THREE.Shape();
    const step = (Math.PI * 2) / fins;
    for (let i = 0; i < fins; i++) {
      const a = i * step;
      const aMid = a + step * 0.35;
      const aNext = a + step * 0.72;
      const x0 = Math.cos(a) * hubR;
      const y0 = Math.sin(a) * hubR;
      const xTip = Math.cos(aMid) * outerR;
      const yTip = Math.sin(aMid) * outerR;
      const xBack = Math.cos(aNext) * (hubR * 1.15);
      const yBack = Math.sin(aNext) * (hubR * 1.15);
      if (i === 0) shape.moveTo(x0, y0);
      else shape.lineTo(x0, y0);
      shape.quadraticCurveTo(
        Math.cos(a + step * 0.1) * (outerR * 0.85),
        Math.sin(a + step * 0.1) * (outerR * 0.85),
        xTip,
        yTip
      );
      shape.lineTo(xBack, yBack);
    }
    shape.closePath();
    addCircleHole(shape, 0, 0, 0.0042, 8);

    const g = new THREE.ExtrudeGeometry(shape, {
      depth: widthM,
      bevelEnabled: false,
      curveSegments: 8,
    });
    g.translate(0, 0, -widthM / 2);
    g.rotateY(Math.PI / 2);
    return g;
  });
}

/**
 * CNC weight-relieved shooter / intake sideplate with triangular truss pockets.
 */
export function getTrussSideplateGeom(
  depthM: number,
  heightM: number,
  thickM: number
): THREE.BufferGeometry {
  const key = `truss_${depthM.toFixed(4)}_${heightM.toFixed(4)}_${thickM.toFixed(4)}`;
  return cached(key, () => {
    const shape = makeRoundedRectShape(depthM, heightM, 0.008);
    // Add 3 weight-relief lightening holes along the plate
    const r = Math.min(heightM * 0.22, depthM * 0.12);
    if (r > 0.005) {
      addCircleHole(shape, -depthM * 0.26, 0, r, 12);
      addCircleHole(shape, 0, 0, r * 1.1, 12);
      addCircleHole(shape, depthM * 0.26, 0, r, 12);
    }
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: thickM,
      bevelEnabled: true,
      bevelThickness: 0.0005,
      bevelSize: 0.0005,
      bevelSegments: 1,
      curveSegments: 10,
    });
    g.translate(0, 0, -thickM / 2);
    g.rotateY(Math.PI / 2);
    return g;
  });
}

/**
 * Beveled CNC housing (for Limelight 3A, REV Hubs, Systemcore, Servos, Battery).
 */
export function getBeveledBoxGeom(
  w: number,
  h: number,
  d: number,
  cornerRadiusM = 0.003
): THREE.BufferGeometry {
  const key = `bbox_${w.toFixed(4)}_${h.toFixed(4)}_${d.toFixed(4)}_${cornerRadiusM.toFixed(4)}`;
  return cached(key, () => {
    const shape = makeRoundedRectShape(w, h, cornerRadiusM);
    const bevel = Math.min(0.0012, d * 0.08);
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.001, d - bevel * 2),
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 10,
    });
    g.translate(0, 0, -(d - bevel * 2) / 2);
    return g;
  });
}
