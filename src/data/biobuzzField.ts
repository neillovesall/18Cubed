import type { AprilTagDef, GamePieceType } from '../types/simulation';

/**
 * Regulation 2026-2027 BIOBUZZ FTC Field Specifications (exact SI meters).
 * 12 ft x 12 ft = 144 in x 144 in = 3.6576 m x 3.6576 m
 * World origin (0, 0, 0) is center of carpet floor.
 * X: -1.8288 (Red Alliance side) to +1.8288 (Blue Alliance side)
 * Z: -1.8288 (Audience / South) to +1.8288 (Back / North)
 */
export const INCH_TO_M = 0.0254;
export const M_TO_INCH = 1 / INCH_TO_M;

export const FIELD_SIZE_IN = 144;
export const FIELD_SIZE_M = FIELD_SIZE_IN * INCH_TO_M; // 3.6576m
export const FIELD_HALF_M = FIELD_SIZE_M / 2;          // 1.8288m
export const TILE_SIZE_M = 24 * INCH_TO_M;             // 0.6096m (6x6 foam tiles)
export const WALL_HEIGHT_M = 12 * INCH_TO_M;           // 0.3048m polycarbonate perimeter

// Game Piece real dimensions & masses
export const POLLEN_DIAMETER_M = 0.071;   // 2.8 in / 71mm
export const POLLEN_RADIUS_M = POLLEN_DIAMETER_M / 2;
export const POLLEN_MASS_KG = 0.028;      // light foam/hollow yellow ball
export const NECTAR_DIAMETER_M = 0.091;   // 3.6 in / 91mm
export const NECTAR_RADIUS_M = NECTAR_DIAMETER_M / 2;
export const NECTAR_MASS_KG = 0.068;      // heavier red/blue alliance ball

export const MAX_POSSESSION_PIECES = 4;

// Match timing (2:38 official = 30s Auto + 8s Transition + 120s TeleOp)
export const AUTO_DURATION_S = 30;
export const TRANSITION_DURATION_S = 8;
export const TELEOP_DURATION_S = 120;
export const TOTAL_MATCH_DURATION_S = AUTO_DURATION_S + TRANSITION_DURATION_S + TELEOP_DURATION_S; // 158s = 2:38

// Scoring values
export const SCORE_POLLEN_FLOWER = 5;
export const SCORE_POLLEN_GARDEN = 2;
export const SCORE_NECTAR_FLOWER = 8;
export const SCORE_NECTAR_GARDEN = 4;
export const SCORE_HIVE_TIP_BONUS = 20;

// Center HIVE tipping seesaw/platform parameters
export const HIVE_SPEC = {
  center: { x: 0, y: 0.34, z: 0 },
  beamWidthM: 0.96,    // spans along X (red <-> blue)
  beamHeightM: 0.06,
  beamDepthM: 0.44,    // along Z
  pivotHeightM: 0.31,
  maxTiltRad: 0.36,    // ~20.6 degrees physical stop
  tipThresholdRad: 0.14, // >= 8 deg counts as tipped toward alliance (20 pts)
  beamMassKg: 4.2,
};

// Elevated FLOWERS (shooting target hoops/cups)
export interface FlowerTargetDef {
  id: 'flower_red' | 'flower_blue';
  alliance: 'red' | 'blue';
  x: number;
  y: number;
  z: number;
  rimRadiusM: number;
}

export const FLOWER_TARGETS: FlowerTargetDef[] = [
  {
    id: 'flower_red',
    alliance: 'red',
    x: -1.42,
    y: 0.78,
    z: 1.38,
    rimRadiusM: 0.24,
  },
  {
    id: 'flower_blue',
    alliance: 'blue',
    x: 1.42,
    y: 0.78,
    z: 1.38,
    rimRadiusM: 0.24,
  },
];

// Floor GARDENS (low scoring zones)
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
    minX: -1.80,
    maxX: -1.08,
    minZ: -1.80,
    maxZ: -1.08,
  },
  {
    id: 'garden_blue',
    alliance: 'blue',
    minX: 1.08,
    maxX: 1.80,
    minZ: -1.80,
    maxZ: -1.08,
  },
];

// Official BIOBUZZ Field AprilTags (6" / 0.1524m tag size)
export const BIOBUZZ_APRILTAGS: AprilTagDef[] = [
  { id: 11, label: 'Red Flower Tag', x: -1.42, y: 0.42, z: 1.81, yawRad: Math.PI, sizeM: 0.1524 },
  { id: 12, label: 'Center North Tag', x: 0.0, y: 0.36, z: 1.81, yawRad: Math.PI, sizeM: 0.1524 },
  { id: 13, label: 'Blue Flower Tag', x: 1.42, y: 0.42, z: 1.81, yawRad: Math.PI, sizeM: 0.1524 },
  { id: 14, label: 'Red Loading Wall', x: -1.81, y: 0.34, z: 0.0, yawRad: Math.PI / 2, sizeM: 0.1524 },
  { id: 15, label: 'Blue Loading Wall', x: 1.81, y: 0.34, z: 0.0, yawRad: -Math.PI / 2, sizeM: 0.1524 },
  { id: 16, label: 'Audience Center Tag', x: 0.0, y: 0.34, z: -1.81, yawRad: 0, sizeM: 0.1524 },
];

export interface InitialPieceSpawn {
  id: number;
  type: GamePieceType;
  x: number;
  y: number;
  z: number;
}

/**
 * Generates deterministic official BIOBUZZ initial piece layout:
 * - 40 POLLEN (71mm yellow) arranged symmetrically across neutral & petal lines
 * - 8 RED NECTAR (91mm) + 8 BLUE NECTAR (91mm) on alliance loading/petal spikes
 */
export function buildInitialGamePieces(): InitialPieceSpawn[] {
  const pieces: InitialPieceSpawn[] = [];
  let id = 0;

  // 24 Pollen in 2 neat 4x3 neutral clusters on north & south flanks of HIVE
  const clusterZ = [-0.92, 0.92];
  for (const cz of clusterZ) {
    for (let ix = -2; ix <= 1; ix++) {
      for (let iz = -1; iz <= 1; iz++) {
        pieces.push({
          id: id++,
          type: 'pollen',
          x: (ix + 0.5) * 0.24,
          y: POLLEN_RADIUS_M + 0.005,
          z: cz + iz * 0.19,
        });
      }
    }
  }

  // 16 Pollen along alliance wing lines (8 red side, 8 blue side)
  for (const side of [-1, 1]) {
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 2; col++) {
        pieces.push({
          id: id++,
          type: 'pollen',
          x: side * (1.02 + col * 0.22),
          y: POLLEN_RADIUS_M + 0.005,
          z: -0.62 + row * 0.42,
        });
      }
    }
  }

  // 8 Red Nectar (91mm)
  for (let i = 0; i < 8; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    pieces.push({
      id: id++,
      type: 'nectar_red',
      x: -1.56 + col * 0.18,
      y: NECTAR_RADIUS_M + 0.006,
      z: -0.78 + row * 0.52,
    });
  }

  // 8 Blue Nectar (91mm)
  for (let i = 0; i < 8; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    pieces.push({
      id: id++,
      type: 'nectar_blue',
      x: 1.56 - col * 0.18,
      y: NECTAR_RADIUS_M + 0.006,
      z: -0.78 + row * 0.52,
    });
  }

  return pieces;
}

/** Convert Pedro Pathing field inches (0..144, origin bottom-left) <-> Three.js world meters (center 0,0) */
export function fieldInchesToWorldM(xIn: number, yIn: number): { x: number; z: number } {
  return {
    x: (xIn - FIELD_SIZE_IN / 2) * INCH_TO_M,
    z: (yIn - FIELD_SIZE_IN / 2) * INCH_TO_M,
  };
}

export function worldMToFieldInches(worldX: number, worldZ: number): { xIn: number; yIn: number } {
  return {
    xIn: worldX * M_TO_INCH + FIELD_SIZE_IN / 2,
    yIn: worldZ * M_TO_INCH + FIELD_SIZE_IN / 2,
  };
}
