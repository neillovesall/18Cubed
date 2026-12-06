export type VendorId =
  | 'goBILDA'
  | 'REV'
  | 'Studica'
  | 'SWYFT'
  | 'Axon'
  | 'AndyMark'
  | 'Actobotics'
  | 'TETRIX'
  | 'Limelight'
  | 'SparkFun'
  | 'FIRST'
  | 'Community';

export type SubsystemSlot =
  | 'chassis'
  | 'intake'
  | 'indexer'
  | 'turret'
  | 'shooter'
  | 'slides'
  | 'vision'
  | 'electronics'
  | 'custom';

export type GridSystemId =
  | 'gobilda_8mm'      // 8mm grid, 14mm bearing bores on 24mm spacing
  | 'rev_15mm'         // 15mm extrusion slots + 8mm pitch
  | 'studica_48mm'     // 48mm / M3 metric pattern (12mm/24mm sub-pitch)
  | 'actobotics_imp'   // 0.770" (19.558mm) / 1.50" (38.1mm) imperial pattern
  | 'free';

export type OpenSourceRepoSource =
  | 'CadGrab-FTC'
  | 'step.parts'
  | 'OpenPartsLibrary'
  | 'Printables-FTC'
  | 'Part-Studio'
  | 'Local-STEP'
  | 'Built-In';

export type ProceduralShapeType =
  | 'u_channel'
  | 'extrusion_15mm'
  | 'studica_channel'
  | 'mecanum_wheel'
  | 'traction_wheel'
  | 'swerve_pod'
  | 'motor_yellowjacket'
  | 'motor_ultraplanetary'
  | 'motor_maverick'
  | 'servo_smart'
  | 'turret_ring'
  | 'shooter_flywheel'
  | 'intake_roller'
  | 'indexer_chute'
  | 'linear_slide'
  | 'limelight_3a'
  | 'pinpoint_odo'
  | 'otos_sensor'
  | 'deadwheel_pod'
  | 'rev_hub'
  | 'systemcore'
  | 'adapter_bracket'
  | 'battery_12v'
  | 'custom_mesh';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface MateConnector {
  id: string;
  label: string;
  position: Vec3;       // Local position in meters
  normal: Vec3;         // Outward unit normal
  gridSystem: GridSystemId;
  boreDiameterMm?: number; // e.g., 14mm bearing bore or 4mm M4 hole
  pitchMm: number;      // e.g., 8, 15, 24, 19.558
}

export interface HardwareBindingSpec {
  deviceType: 'motor' | 'servo' | 'crservo' | 'camera' | 'odometry' | 'imu' | 'hub';
  defaultName: string;
  motorSpecId?: string;
  subsystemRole?:
    | 'drive_fl'
    | 'drive_fr'
    | 'drive_bl'
    | 'drive_br'
    | 'intake'
    | 'indexer'
    | 'turret'
    | 'flywheel'
    | 'slides'
    | 'vision'
    | 'odometry';
}

export interface PartManifest {
  id: string;
  sku: string;
  name: string;
  vendor: VendorId;
  slot: SubsystemSlot;
  category: string;
  sourceRepo: OpenSourceRepoSource;
  sourceUrl?: string;
  /** Citation for verified mass & MSRP price (official vendor datasheet / product page) */
  specCitation?: string;
  gridSystem: GridSystemId;
  /** Physical bounding dimensions in meters (W=X, H=Y, D=Z) */
  dimensionsM: Vec3;
  /** Verified mass in kilograms from official vendor spec */
  massKg: number;
  /** Verified retail unit price in USD */
  priceUsd: number;
  /** Anodized / PBR material styling */
  colorHex: string;
  metalness: number;
  roughness: number;
  shapeType: ProceduralShapeType;
  /** Mounting mate connectors for magnetic snapping */
  mates: MateConnector[];
  /** Auto-wired hardware bindings exposed when placed on robot */
  hardwareBindings?: HardwareBindingSpec[];
  description: string;
  /** Optional cached custom mesh key in IndexedDB */
  customMeshId?: string;
}

export interface PlacedPart {
  instanceId: string;
  partId: string;
  name: string;
  slot: SubsystemSlot;
  /** World position relative to robot origin (meters), Y=0 is carpet floor */
  position: Vec3;
  /** Euler rotation in radians (XYZ) */
  rotation: Vec3;
  /** Scale multiplier (defaults to 1,1,1) */
  scale: Vec3;
  /** Optional user color override (hex) */
  colorOverrideHex?: string;
  /** Visibility toggle in CAD viewport */
  hidden?: boolean;
  /** Prevent accidental transform edits */
  locked?: boolean;
  /** If part was mirrored across X or Z */
  mirrored?: boolean;
  /** Optional custom mesh data key in IndexedDB */
  customMeshId?: string;
  /** Override dimensions for custom imported or edited parts */
  customDimensionsM?: Vec3;
  /** Override mass for custom imported or edited parts */
  customMassKg?: number;
  /** Optional custom price override for BOM */
  customPriceUsd?: number;
  /** Optional filament metadata for Part Studio 3D-printed parts */
  printMaterial?: string;
  /** Optional detected mounting holes (for imported STEP/STL or Part Studio parts) */
  detectedHoles?: MateConnector[];
}

export type DriveType = 'mecanum' | 'tank_6wd' | 'swerve';

export interface BaseFramePreset {
  id: string;
  name: string;
  vendor: VendorId;
  driveType: DriveType;
  gridSystem: GridSystemId;
  summary: string;
  footprintIn: [number, number]; // [widthIn, lengthIn]
  recommendedHub: 'rev_standard' | 'systemcore_beta';
  parts: Omit<PlacedPart, 'instanceId'>[];
}

export interface SubsystemLoadoutOption {
  id: string;
  slot: Exclude<SubsystemSlot, 'chassis' | 'electronics' | 'custom'>;
  name: string;
  vendor: VendorId;
  summary: string;
  massKg: number;
  specs: string;
  parts: Omit<PlacedPart, 'instanceId'>[];
}

export interface SizingCheckResult {
  widthM: number;
  heightM: number;
  depthM: number;
  widthIn: number;
  heightIn: number;
  depthIn: number;
  min: Vec3;
  max: Vec3;
  center: Vec3;
  isLegal: boolean;
  overageIn: Vec3; // positive values indicate over 18"
}

export interface CollisionPair {
  partAId: string;
  partBId: string;
  overlapVolumeCm3: number;
}

export interface CenterOfMassResult {
  positionM: Vec3;
  positionIn: Vec3;
  totalMassKg: number;
  totalMassLbs: number;
  /** 0..100 stability score based on CoM height and lateral offset */
  stabilityScore: number;
}

export interface BomLineItem {
  partId: string;
  sku: string;
  name: string;
  vendor: VendorId;
  slot: SubsystemSlot;
  quantity: number;
  unitMassKg: number;
  totalMassKg: number;
  unitPriceUsd: number;
  totalPriceUsd: number;
  sourceUrl?: string;
  specCitation?: string;
}

export interface CrossoverSuggestion {
  fromVendor: VendorId;
  toVendor: VendorId;
  fromGrid: GridSystemId;
  toGrid: GridSystemId;
  compatibleHolesCount: number;
  adapterPartId: string;
  adapterName: string;
  note: string;
}

export interface ImportedMeshData {
  id: string;
  fileName: string;
  format: 'step' | 'stl' | '3mf' | 'glb';
  positions: Float32Array;
  normals: Float32Array;
  indices?: Uint32Array;
  dimensionsM: Vec3;
  estimatedMassKg: number;
  detectedHoles: MateConnector[];
  createdAt: number;
}
