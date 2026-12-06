import type { AprilTagDef, GamePieceType } from '../types/simulation';

/**
 * Official 2026–2027 FIRST Tech Challenge BIOBUZZ™ Field Specifications.
 * Dimensions verified directly against FIRST Field CAD STEP v26-27.2
 * (via field measurements published in genius0412/dsim & caryden/ftc-biobuzz-sim).
 *
 * Right-handed Three.js Y-up coordinate frame (SI meters):
 *   Origin (0, 0, 0): center of foam carpet floor
 *   +X: Audience Right (Blue Alliance side, +1.7951m)
 *   -X: Audience Left  (Red Alliance side,  -1.7951m)
 *   +Y: Vertical Up
 *   -Z: Rear / North Wall (away from Audience, -1.7951m)
 *   +Z: Audience / South Wall (nearest Audience, +1.7951m)
 */
export const INCH_TO_M = 0.0254;
export const M_TO_INCH = 1 / INCH_TO_M;

// Official CAD interior perimeter clear span: 141.348 in (±70.674 in from center)
export const FIELD_HALF_IN = 70.674;
export const FIELD_SIZE_IN = 144; // Nominal 12ft Pedro Pathing coordinate space
export const FIELD_CLEAR_IN = FIELD_HALF_IN * 2; // 141.348 in actual CAD inner wall span
export const FIELD_HALF_M = FIELD_HALF_IN * INCH_TO_M; // 1.79512m
export const FIELD_SIZE_M = FIELD_HALF_M * 2;          // 3.59024m
export const TILE_SIZE_M = 23.528 * INCH_TO_M;         // 0.59761m actual soft-tile pitch
export const WALL_HEIGHT_M = 11.644 * INCH_TO_M;       // 0.29576m perimeter assembly top rail

// Official AndyMark BIOBUZZ Scoring Element specs (am-5851 POLLEN, am-5852 NECTAR)
// Source: AndyMark product pages & FIRST BIOBUZZ CAD STEP v26-27.2
export const POLLEN_DIAMETER_M = 2.80 * INCH_TO_M;     // 71.12mm (2.8 in) perforated Gopher ball
export const POLLEN_RADIUS_M = POLLEN_DIAMETER_M / 2;
export const POLLEN_MASS_KG = 0.0249;                  // 24.9g (0.055 lb) AndyMark am-5851
export const NECTAR_DIAMETER_M = 3.60 * INCH_TO_M;     // 91.44mm (3.6 in) perforated Gopher ball
export const NECTAR_RADIUS_M = NECTAR_DIAMETER_M / 2;
export const NECTAR_MASS_KG = 0.0413;                  // 41.3g (0.091 lb) AndyMark am-5852

export const MAX_POSSESSION_PIECES = 4;

// Official BIOBUZZ Match Timing (§10.1 / §10.4): 0:30 Auto + 0:08 Transition + 2:00 TeleOp
export const AUTO_DURATION_S = 30;
export const TRANSITION_DURATION_S = 8;
export const TELEOP_DURATION_S = 120;
export const TOTAL_MATCH_DURATION_S = AUTO_DURATION_S + TRANSITION_DURATION_S + TELEOP_DURATION_S; // 158s
/** Flower ownership & full Nectar entry unlock with 60s remaining in TeleOp (G410 / §10.5.2) */
export const FLOWER_UNLOCK_REMAINING_S = 60;

// Official BIOBUZZ Competition Manual V1 Table 10-2 Scoring Values
export const SCORE_LEAVE_AUTO = 3;
export const SCORE_PARK = 5;
export const SCORE_HIVE_TIP_BONUS = 20;      // 20 pts per bi-stable HIVE TIP (AUTO & TELEOP)
export const SCORE_HIVE_CELL_REMAINING = 2;  // 2 pts per element remaining in up-CELL at end
export const SCORE_FLOWER_BOTTOM_NECTAR = 5; // 5 pts Bottom NECTAR Bonus in FLOWER
export const SCORE_FLOWER_ELEMENT = 2;       // 2 pts per POLLEN/NECTAR in owned FLOWER
export const SCORE_GARDEN_ELEMENT = 1;       // 1 pt per POLLEN/NECTAR in GARDEN

// Legacy aliases kept for backwards-compatibility across UI/tests
export const SCORE_POLLEN_FLOWER = SCORE_FLOWER_ELEMENT;
export const SCORE_POLLEN_GARDEN = SCORE_GARDEN_ELEMENT;
export const SCORE_NECTAR_FLOWER = SCORE_FLOWER_BOTTOM_NECTAR;
export const SCORE_NECTAR_GARDEN = SCORE_GARDEN_ELEMENT;

/**
 * Official BIOBUZZ Dual Alliance HIVE Geometry (measured from FIRST STEP v26-27.2).
 * Each alliance has an independent bi-stable pivoting HIVE mounted on the central A-Frame
 * at X = ±12.75 in, Y(height) = 43.95 in, snapping between -30° and +30°!
 * Calibration (Event Field Setup Guide §12.3): tips at 8 POLLEN (~199.2g) or 3 NECTAR + 3 POLLEN (~198.6g).
 */
export const HIVE_SPEC = {
  pivotXOffsetM: 12.75 * INCH_TO_M,       // 0.32385m (Red at -X, Blue at +X)
  pivotHeightM: 43.95 * INCH_TO_M,        // 1.11633m above carpet
  armLengthM: 15.519 * INCH_TO_M,         // 0.39418m pivot to cell center along tray bar
  barLengthM: 42.788 * INCH_TO_M,         // 1.08682m total tray length
  cellWidthM: 20.141 * INCH_TO_M,         // 0.51158m cell mouth width (along X)
  cellDepthM: 11.75 * INCH_TO_M,          // 0.29845m cell depth along bar
  cellHeightM: 13.997 * INCH_TO_M,        // 0.35552m cell wall height
  openingMinYM: 53.375 * INCH_TO_M,       // 1.3557m lower edge of upward cell mouth
  openingMaxYM: 65.497 * INCH_TO_M,       // 1.6636m upper edge of upward cell mouth
  restTiltRad: (30 * Math.PI) / 180,      // ±30.0° exact CAD rest angle (0.5236 rad)
  tipThresholdRad: (8 * Math.PI) / 180,   // ~8° past zero crossing completes bi-stable snap
  /** Event Field Setup Guide §12.3 tipping mass threshold (~195g = 8 Pollen or 3 Nectar + 3 Pollen) */
  tipMassThresholdGrams: 192,
  // Legacy alias properties for older callers
  center: { x: 0, y: 43.95 * INCH_TO_M, z: 0 },
  beamWidthM: 0.96,
  beamHeightM: 0.06,
  beamDepthM: 0.44,
  maxTiltRad: (30 * Math.PI) / 180,
  beamMassKg: 4.2,
};

/**
 * Official 4 BIOBUZZ FLOWERS (F1–F4) around the field perimeter.
 * Coordinates converted from official CAD sim frame (+X Blue, +Y Rear) -> Three.js (+X Blue, -Z Rear):
 *   worldX = cadX * INCH_TO_M
 *   worldZ = -cadY * INCH_TO_M
 */
export interface FlowerTargetDef {
  id: 'flower_f1' | 'flower_f2' | 'flower_f3' | 'flower_f4';
  code: 'F1' | 'F2' | 'F3' | 'F4';
  wall: 'left' | 'rear' | 'right' | 'audience';
  alliance: 'red' | 'blue';
  x: number;
  y: number;      // Top ring rim height (21.404 in = 0.5437m)
  midY: number;   // Middle ring height (5.254 in = 0.1335m)
  z: number;
  rimRadiusM: number;
}

export const FLOWER_TARGETS: FlowerTargetDef[] = [
  {
    id: 'flower_f1',
    code: 'F1',
    wall: 'left',
    alliance: 'red',
    x: -68.045 * INCH_TO_M, // -1.7283m
    y: 21.404 * INCH_TO_M,  // 0.5437m
    midY: 5.254 * INCH_TO_M,
    z: 23.392 * INCH_TO_M,  // +0.5942m (Audience-side of Red wall)
    rimRadiusM: (4.171 / 2) * INCH_TO_M * 1.65, // generous capture tolerance around 4.17" bore
  },
  {
    id: 'flower_f2',
    code: 'F2',
    wall: 'rear',
    alliance: 'red',
    x: -23.392 * INCH_TO_M,
    y: 21.404 * INCH_TO_M,
    midY: 5.254 * INCH_TO_M,
    z: -68.045 * INCH_TO_M, // Rear wall, Red half
    rimRadiusM: (4.171 / 2) * INCH_TO_M * 1.65,
  },
  {
    id: 'flower_f3',
    code: 'F3',
    wall: 'right',
    alliance: 'blue',
    x: 68.045 * INCH_TO_M,
    y: 21.404 * INCH_TO_M,
    midY: 5.254 * INCH_TO_M,
    z: -23.392 * INCH_TO_M, // Rear-side of Blue wall
    rimRadiusM: (4.171 / 2) * INCH_TO_M * 1.65,
  },
  {
    id: 'flower_f4',
    code: 'F4',
    wall: 'audience',
    alliance: 'blue',
    x: 23.392 * INCH_TO_M,
    y: 21.404 * INCH_TO_M,
    midY: 5.254 * INCH_TO_M,
    z: 68.045 * INCH_TO_M,  // Audience wall, Blue half
    rimRadiusM: (4.171 / 2) * INCH_TO_M * 1.65,
  },
];

// Official BIOBUZZ Floor GARDENS (Red Audience corner, Blue Rear corner per CAD tape measurements)
export interface GardenZoneDef {
  id: 'garden_red' | 'garden_blue';
  alliance: 'red' | 'blue';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const GARDEN_ZONES: GardenZoneDef[] = [
  {
    id: 'garden_red',
    alliance: 'red',
    minX: -70.674 * INCH_TO_M,
    maxX: -47.409 * INCH_TO_M,
    minZ: 60.0 * INCH_TO_M, // Audience-Red corner band (expanded slightly for intuitive drop)
    maxZ: 70.674 * INCH_TO_M,
  },
  {
    id: 'garden_blue',
    alliance: 'blue',
    minX: 47.409 * INCH_TO_M,
    maxX: 70.674 * INCH_TO_M,
    minZ: -70.674 * INCH_TO_M,
    maxZ: -60.0 * INCH_TO_M,
  },
];

/**
 * Official 2026–2027 BIOBUZZ AprilTag 36h11 Layout (§9.9, pp74–77).
 * 3.25 in (0.08255m) square targets arranged in 4-tag clusters mounted on the
 * underside decal plate (`Z = 42.45"`, `Y = ±14.8"`) of the pivoting Red & Blue HIVE trays:
 * - IDs 30–33: Red Rear CELL (North / -Z side)
 * - IDs 34–37: Red Audience CELL (South / +Z side)
 * - IDs 38–41: Blue Audience CELL (South / +Z side)
 * - IDs 42–45: Blue Rear CELL (North / -Z side)
 *
 * When a HIVE tray pivots by `tiltRad` around its CAD hinge (pivotHeight = 43.95"),
 * the upward-tilted cell exposes its 4 tags tilted 30° downward directly toward robots!
 */
const TAG_SIZE_M = 3.25 * INCH_TO_M; // 0.08255m exact official BIOBUZZ tag size
export const HIVE_TAG_LOCAL_Y_IN = 14.2; // distance from pivot along tray bar (matches decal#ffffff bounds ±16.5")
export const HIVE_TAG_LOCAL_Z_IN = 42.40; // underside decal plate just below 43.95" hinge
export const HIVE_TAG_X_OFFSETS_IN = [-5.7, -1.9, 1.9, 5.7]; // 4 tags across 17.0" decal width

/**
 * Computes exact live 3D world positions and downward-tilted surface normals for all 16
 * official BIOBUZZ AprilTags given the current Red & Blue HIVE tray tilt angles (rad).
 */
export function computeDynamicAprilTags(
  redTiltRad = -HIVE_SPEC.restTiltRad,
  blueTiltRad = HIVE_SPEC.restTiltRad
): AprilTagDef[] {
  const tags: AprilTagDef[] = [];
  const pivotZIn = HIVE_SPEC.pivotHeightM / INCH_TO_M;
  const localDzIn = HIVE_TAG_LOCAL_Z_IN - pivotZIn; // -1.55 in below pivot

  const addCluster = (
    startId: number,
    alliance: 'red' | 'blue',
    side: 'rear' | 'audience',
    pivotXIn: number,
    tiltRad: number
  ) => {
    const localDyIn = side === 'rear' ? HIVE_TAG_LOCAL_Y_IN : -HIVE_TAG_LOCAL_Y_IN;
    const cosT = Math.cos(tiltRad);
    const sinT = Math.sin(tiltRad);

    // Rotate tray-local point (dx, localDyIn, localDzIn) around +X in GLB Z-up inches,
    // then map to Three.js Y-up meters: worldX = xIn, worldY = zIn, worldZ = -yIn.
    const yRotIn = localDyIn * cosT - localDzIn * sinT;
    const zRotIn = pivotZIn + localDyIn * sinT + localDzIn * cosT;

    // Tray-local underside normal is (0, 0, -1) in Z-up.
    // Rotating around +X by tiltRad -> (0, sin(tiltRad), -cos(tiltRad)) in Z-up
    // Mapping to Three.js Y-up -> (0, -cos(tiltRad), -sin(tiltRad))
    const normY = -cosT;
    const normZ = -sinT;
    // Express normal as yawRad (0 = +Z Audience, PI = -Z Rear) and pitchRad (negative = downward)
    const yawRad = normZ >= 0 ? 0 : Math.PI;
    const pitchRad = Math.atan2(normY, Math.abs(normZ));

    const cluster = `${alliance}_${side}` as AprilTagDef['cluster'];
    const sideLabel = side === 'rear' ? 'Rear' : 'Audience';
    const allianceLabel = alliance === 'red' ? 'Red' : 'Blue';

    for (let i = 0; i < 4; i++) {
      const id = startId + i;
      const worldX = (pivotXIn + HIVE_TAG_X_OFFSETS_IN[i]) * INCH_TO_M;
      tags.push({
        id,
        label: `${allianceLabel} ${sideLabel} Cell #${id}`,
        cluster,
        x: worldX,
        y: zRotIn * INCH_TO_M,
        z: -yRotIn * INCH_TO_M,
        yawRad,
        pitchRad,
        sizeM: TAG_SIZE_M,
      });
    }
  };

  addCluster(30, 'red', 'rear', -12.75, redTiltRad);
  addCluster(34, 'red', 'audience', -12.75, redTiltRad);
  addCluster(38, 'blue', 'audience', 12.75, blueTiltRad);
  addCluster(42, 'blue', 'rear', 12.75, blueTiltRad);

  return tags;
}

export const BIOBUZZ_APRILTAGS: AprilTagDef[] = computeDynamicAprilTags(
  -HIVE_SPEC.restTiltRad,
  HIVE_SPEC.restTiltRad
);

export interface InitialPieceSpawn {
  id: number;
  type: GamePieceType;
  x: number;
  y: number;
  z: number;
}

/**
 * Generates official BIOBUZZ 56-piece match staging (40 POLLEN + 8 Red NECTAR + 8 Blue NECTAR):
 * - 16 Pollen staged around the 4 Flowers (4 near each Flower retrieval opening)
 * - 4 Pollen in Red Garden, 4 Pollen in Blue Garden
 * - 16 Pollen staged along alliance & neutral lines (2 preloaded into player robot on start)
 * - 8 Red Nectar & 8 Blue Nectar staged near alliance zones / loading zones
 */
export function buildInitialGamePieces(): InitialPieceSpawn[] {
  const pieces: InitialPieceSpawn[] = [];
  let id = 0;

  // 16 Pollen: 4 staged neatly near each of the 4 Flowers (accessible for rapid intake!)
  for (const fl of FLOWER_TARGETS) {
    const inwardX = fl.wall === 'left' ? 1 : fl.wall === 'right' ? -1 : 0;
    const inwardZ = fl.wall === 'rear' ? 1 : fl.wall === 'audience' ? -1 : 0;
    const tangentX = inwardZ !== 0 ? 1 : 0;
    const tangentZ = inwardX !== 0 ? 1 : 0;
    for (let k = 0; k < 4; k++) {
      pieces.push({
        id: id++,
        type: 'pollen',
        x: fl.x + inwardX * (0.24 + (k % 2) * 0.14) + tangentX * ((k - 1.5) * 0.12),
        y: POLLEN_RADIUS_M + 0.005,
        z: fl.z + inwardZ * (0.24 + (k % 2) * 0.14) + tangentZ * ((k - 1.5) * 0.12),
      });
    }
  }

  // 4 Pollen staged near Red Audience staging line (outside Red Garden tape so score starts 0-0!)
  for (let i = 0; i < 4; i++) {
    pieces.push({
      id: id++,
      type: 'pollen',
      x: -1.10 + i * 0.12,
      y: POLLEN_RADIUS_M + 0.005,
      z: 1.54,
    });
  }

  // 4 Pollen staged near Blue Rear staging line (outside Blue Garden tape so score starts 0-0!)
  for (let i = 0; i < 4; i++) {
    pieces.push({
      id: id++,
      type: 'pollen',
      x: 1.10 - i * 0.12,
      y: POLLEN_RADIUS_M + 0.005,
      z: -1.54,
    });
  }

  // 16 Pollen staged in accessible neutral & alliance practice clusters (2 get preloaded into player robot)
  const clusterZ = [-0.88, 0.88];
  for (const cz of clusterZ) {
    for (let ix = -2; ix <= 1; ix++) {
      for (let iz = 0; iz < 2; iz++) {
        pieces.push({
          id: id++,
          type: 'pollen',
          x: (ix + 0.5) * 0.28,
          y: POLLEN_RADIUS_M + 0.005,
          z: cz + (iz - 0.5) * 0.18,
        });
      }
    }
  }

  // 8 Red Nectar (91mm, 41.3g) near Red Loading Zone & wing
  for (let i = 0; i < 8; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    pieces.push({
      id: id++,
      type: 'nectar_red',
      x: -1.52 + col * 0.18,
      y: NECTAR_RADIUS_M + 0.006,
      z: -1.10 + row * 0.24,
    });
  }

  // 8 Blue Nectar (91mm, 41.3g) near Blue Loading Zone & wing
  for (let i = 0; i < 8; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    pieces.push({
      id: id++,
      type: 'nectar_blue',
      x: 1.52 - col * 0.18,
      y: NECTAR_RADIUS_M + 0.006,
      z: 0.38 + row * 0.24,
    });
  }

  return pieces;
}

/**
 * Convert Pedro Pathing field inches (0..144, origin bottom-left Red-Audience corner, +X right, +Y away from audience)
 * <-> Three.js right-handed world meters (+X right toward Blue, -Z away from audience toward Rear).
 */
export function fieldInchesToWorldM(xIn: number, yIn: number): { x: number; z: number } {
  return {
    x: (xIn - FIELD_SIZE_IN / 2) * INCH_TO_M,
    z: -(yIn - FIELD_SIZE_IN / 2) * INCH_TO_M,
  };
}

export function worldMToFieldInches(worldX: number, worldZ: number): { xIn: number; yIn: number } {
  return {
    xIn: worldX * M_TO_INCH + FIELD_SIZE_IN / 2,
    yIn: -worldZ * M_TO_INCH + FIELD_SIZE_IN / 2,
  };
}
