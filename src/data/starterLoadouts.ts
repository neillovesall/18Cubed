import type { BaseFramePreset, SubsystemLoadoutOption } from '../types/cad';

/**
 * 5 starter base frames ("Base Loadouts") modeled to exact real-world dimensions
 * fitting legally inside the 18" x 18" x 18" (0.4572m) FTC sizing cube.
 * Coordinate convention: Y = 0 is carpet floor, +Z is forward, +X is robot right.
 */
export const BASE_FRAME_PRESETS: BaseFramePreset[] = [
  {
    id: 'gobilda_strafer',
    name: 'goBILDA Strafer Mecanum',
    vendor: 'goBILDA',
    driveType: 'mecanum',
    gridSystem: 'gobilda_8mm',
    summary: '16.5" x 17.0" 1120 U-Channel chassis, 4x 312RPM Yellow Jackets, 96mm dual-bearing Mecanum.',
    footprintIn: [16.5, 17.0],
    recommendedHub: 'rev_standard',
    parts: [
      // Left & right side U-channels
      { partId: 'gb_1120_18hole', name: 'Left Side Rail', slot: 'chassis', position: { x: -0.176, y: 0.056, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_1120_18hole', name: 'Right Side Rail', slot: 'chassis', position: { x: 0.176, y: 0.056, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      // Front & rear cross channels
      { partId: 'gb_1120_13hole', name: 'Rear Cross Channel', slot: 'chassis', position: { x: 0, y: 0.056, z: -0.168 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_1120_13hole', name: 'Mid Cross Channel', slot: 'chassis', position: { x: 0, y: 0.056, z: -0.048 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      // 4x 96mm Mecanum wheels (Y = 0.048 sits flush on floor)
      { partId: 'gb_mecanum_96mm', name: 'Front Left Mecanum', slot: 'chassis', position: { x: -0.196, y: 0.048, z: 0.144 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_mecanum_96mm', name: 'Front Right Mecanum', slot: 'chassis', position: { x: 0.196, y: 0.048, z: 0.144 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_mecanum_96mm', name: 'Back Left Mecanum', slot: 'chassis', position: { x: -0.196, y: 0.048, z: -0.144 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_mecanum_96mm', name: 'Back Right Mecanum', slot: 'chassis', position: { x: 0.196, y: 0.048, z: -0.144 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      // 4x Drive Motors
      { partId: 'gb_yj_312', name: 'frontLeft', slot: 'chassis', position: { x: -0.136, y: 0.056, z: 0.088 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_yj_312', name: 'frontRight', slot: 'chassis', position: { x: 0.136, y: 0.056, z: 0.088 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_yj_312', name: 'backLeft', slot: 'chassis', position: { x: -0.136, y: 0.056, z: -0.104 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_yj_312', name: 'backRight', slot: 'chassis', position: { x: 0.136, y: 0.056, z: -0.104 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      // Core Electronics & Battery
      { partId: 'rev_control_hub', name: 'Control Hub', slot: 'electronics', position: { x: -0.072, y: 0.098, z: -0.140 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'rev_expansion_hub', name: 'Expansion Hub', slot: 'electronics', position: { x: 0.072, y: 0.098, z: -0.140 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'ftc_battery_12v', name: '12V Main Battery', slot: 'electronics', position: { x: 0, y: 0.096, z: -0.036 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
    ],
  },
  {
    id: 'studica_biobuzz_starter',
    name: 'Studica BIOBUZZ StarterBot',
    vendor: 'Studica',
    driveType: 'mecanum',
    gridSystem: 'studica_48mm',
    summary: '48mm metric Studica frame with Maverick 12V drive motors and Cypher Max planetary gearboxes.',
    footprintIn: [16.4, 17.0],
    recommendedHub: 'rev_standard',
    parts: [
      { partId: 'studica_channel_432', name: 'Studica Left Rail', slot: 'chassis', position: { x: -0.174, y: 0.056, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'studica_channel_432', name: 'Studica Right Rail', slot: 'chassis', position: { x: 0.174, y: 0.056, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'studica_cross_312', name: 'Studica Rear Cross', slot: 'chassis', position: { x: 0, y: 0.056, z: -0.168 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'studica_cross_312', name: 'Studica Mid Cross', slot: 'chassis', position: { x: 0, y: 0.056, z: -0.048 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_mecanum_96mm', name: 'Front Left Mecanum', slot: 'chassis', position: { x: -0.194, y: 0.048, z: 0.144 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_mecanum_96mm', name: 'Front Right Mecanum', slot: 'chassis', position: { x: 0.194, y: 0.048, z: 0.144 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_mecanum_96mm', name: 'Back Left Mecanum', slot: 'chassis', position: { x: -0.194, y: 0.048, z: -0.144 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_mecanum_96mm', name: 'Back Right Mecanum', slot: 'chassis', position: { x: 0.194, y: 0.048, z: -0.144 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'studica_maverick_motor', name: 'frontLeft', slot: 'chassis', position: { x: -0.132, y: 0.056, z: 0.102 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'studica_maverick_motor', name: 'frontRight', slot: 'chassis', position: { x: 0.132, y: 0.056, z: 0.102 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'studica_maverick_motor', name: 'backLeft', slot: 'chassis', position: { x: -0.132, y: 0.056, z: -0.102 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'studica_maverick_motor', name: 'backRight', slot: 'chassis', position: { x: 0.132, y: 0.056, z: -0.102 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'rev_control_hub', name: 'Control Hub', slot: 'electronics', position: { x: -0.068, y: 0.096, z: -0.144 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'ftc_battery_12v', name: '12V Main Battery', slot: 'electronics', position: { x: 0.056, y: 0.092, z: -0.144 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
    ],
  },
  {
    id: 'rev_duo_extrusion',
    name: 'REV DUO Extrusion Base',
    vendor: 'REV',
    driveType: 'mecanum',
    gridSystem: 'rev_15mm',
    summary: 'Lightweight 15mm T-slot extrusion chassis with UltraPlanetary 20:1 drives and low center of mass.',
    footprintIn: [15.8, 16.5],
    recommendedHub: 'rev_standard',
    parts: [
      { partId: 'rev_extrusion_420', name: 'REV Left Outer Rail', slot: 'chassis', position: { x: -0.172, y: 0.052, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'rev_extrusion_420', name: 'REV Right Outer Rail', slot: 'chassis', position: { x: 0.172, y: 0.052, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'rev_extrusion_420', name: 'REV Left Inner Rail', slot: 'chassis', position: { x: -0.12, y: 0.052, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'rev_extrusion_420', name: 'REV Right Inner Rail', slot: 'chassis', position: { x: 0.12, y: 0.052, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'rev_extrusion_340_x', name: 'REV Rear Crossbar', slot: 'chassis', position: { x: 0, y: 0.052, z: -0.185 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'rev_extrusion_340_x', name: 'REV Mid Crossbar', slot: 'chassis', position: { x: 0, y: 0.052, z: -0.048 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_mecanum_96mm', name: 'Front Left Mecanum', slot: 'chassis', position: { x: -0.194, y: 0.048, z: 0.14 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_mecanum_96mm', name: 'Front Right Mecanum', slot: 'chassis', position: { x: 0.194, y: 0.048, z: 0.14 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_mecanum_96mm', name: 'Back Left Mecanum', slot: 'chassis', position: { x: -0.194, y: 0.048, z: -0.14 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_mecanum_96mm', name: 'Back Right Mecanum', slot: 'chassis', position: { x: 0.194, y: 0.048, z: -0.14 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'rev_ultraplanetary', name: 'frontLeft', slot: 'chassis', position: { x: -0.142, y: 0.056, z: 0.068 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'rev_ultraplanetary', name: 'frontRight', slot: 'chassis', position: { x: 0.142, y: 0.056, z: 0.068 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'rev_ultraplanetary', name: 'backLeft', slot: 'chassis', position: { x: -0.142, y: 0.056, z: -0.104 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'rev_ultraplanetary', name: 'backRight', slot: 'chassis', position: { x: 0.142, y: 0.056, z: -0.104 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'rev_control_hub', name: 'Control Hub', slot: 'electronics', position: { x: 0, y: 0.088, z: -0.14 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'ftc_battery_12v', name: '12V Main Battery', slot: 'electronics', position: { x: 0, y: 0.088, z: -0.036 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
    ],
  },
  {
    id: 'six_wheel_drop_center',
    name: '6-Wheel Drop-Center Tank',
    vendor: 'goBILDA',
    driveType: 'tank_6wd',
    gridSystem: 'gobilda_8mm',
    summary: 'High-pushing-power 6x 96mm Gecko traction drive with 3mm center wheel drop for effortless turning.',
    footprintIn: [16.2, 17.0],
    recommendedHub: 'rev_standard',
    parts: [
      { partId: 'gb_1120_18hole', name: 'Left Side Rail', slot: 'chassis', position: { x: -0.172, y: 0.058, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_1120_18hole', name: 'Right Side Rail', slot: 'chassis', position: { x: 0.172, y: 0.058, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_1120_13hole', name: 'Rear Cross Channel', slot: 'chassis', position: { x: 0, y: 0.058, z: -0.168 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_1120_13hole', name: 'Center Cross Channel', slot: 'chassis', position: { x: 0, y: 0.058, z: -0.052 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      // 6 Gecko wheels (center dropped 3mm lower)
      { partId: 'gb_gecko_96mm', name: 'Front Left Gecko', slot: 'chassis', position: { x: -0.194, y: 0.051, z: 0.156 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_gecko_96mm', name: 'Center Left Gecko (Drop)', slot: 'chassis', position: { x: -0.194, y: 0.048, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_gecko_96mm', name: 'Rear Left Gecko', slot: 'chassis', position: { x: -0.194, y: 0.051, z: -0.156 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_gecko_96mm', name: 'Front Right Gecko', slot: 'chassis', position: { x: 0.194, y: 0.051, z: 0.156 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_gecko_96mm', name: 'Center Right Gecko (Drop)', slot: 'chassis', position: { x: 0.194, y: 0.048, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_gecko_96mm', name: 'Rear Right Gecko', slot: 'chassis', position: { x: 0.194, y: 0.051, z: -0.156 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      // 4x Drive Motors
      { partId: 'gb_yj_312', name: 'frontLeft', slot: 'chassis', position: { x: -0.132, y: 0.058, z: 0.096 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_yj_312', name: 'frontRight', slot: 'chassis', position: { x: 0.132, y: 0.058, z: 0.096 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_yj_312', name: 'backLeft', slot: 'chassis', position: { x: -0.132, y: 0.058, z: -0.096 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_yj_312', name: 'backRight', slot: 'chassis', position: { x: 0.132, y: 0.058, z: -0.096 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'rev_control_hub', name: 'Control Hub', slot: 'electronics', position: { x: -0.072, y: 0.098, z: -0.144 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'ftc_battery_12v', name: '12V Main Battery', slot: 'electronics', position: { x: 0.056, y: 0.094, z: -0.144 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
    ],
  },
  {
    id: 'systemcore_swerve_beta',
    name: 'Systemcore Compact Swerve Beta',
    vendor: 'SWYFT',
    driveType: 'swerve',
    gridSystem: 'gobilda_8mm',
    summary: '4-module omnidirectional compact swerve paired with FIRST Systemcore Beta compute (20-actuator bus).',
    footprintIn: [15.2, 15.2],
    recommendedHub: 'systemcore_beta',
    parts: [
      { partId: 'gb_1120_18hole', name: 'Left Swerve Side Rail', slot: 'chassis', position: { x: -0.168, y: 0.068, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_1120_18hole', name: 'Right Swerve Side Rail', slot: 'chassis', position: { x: 0.168, y: 0.068, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_1120_13hole', name: 'Mid Swerve Crossbar', slot: 'chassis', position: { x: 0, y: 0.068, z: -0.048 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_1120_13hole', name: 'Rear Swerve Crossbar', slot: 'chassis', position: { x: 0, y: 0.068, z: -0.168 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'swyft_swerve_pod', name: 'frontLeft', slot: 'chassis', position: { x: -0.168, y: 0.054, z: 0.148 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'swyft_swerve_pod', name: 'frontRight', slot: 'chassis', position: { x: 0.168, y: 0.054, z: 0.148 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'swyft_swerve_pod', name: 'backLeft', slot: 'chassis', position: { x: -0.168, y: 0.054, z: -0.148 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'swyft_swerve_pod', name: 'backRight', slot: 'chassis', position: { x: 0.168, y: 0.054, z: -0.148 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'first_systemcore', name: 'Systemcore Compute', slot: 'electronics', position: { x: 0, y: 0.109, z: -0.144 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'ftc_battery_12v', name: '12V Main Battery', slot: 'electronics', position: { x: 0, y: 0.106, z: -0.044 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
    ],
  },
];

/**
 * Clickable Subsystem Loadout Slots ("Wardrobe" one-click swap modules).
 * Each option carries exact IRL dimensions and snap coordinates onto the chassis.
 */
export const SUBSYSTEM_LOADOUTS: SubsystemLoadoutOption[] = [
  // ---- INTAKE ----
  {
    id: 'intake_gb_wide',
    slot: 'intake',
    name: 'goBILDA 232mm Inner-Rail Active Intake',
    vendor: 'goBILDA',
    summary: 'Inner-rail compliant roller intake for fast Pollen & Nectar floor pickup.',
    massKg: 0.56,
    specs: '232mm width | 1150 RPM | 71-91mm compression',
    parts: [
      { partId: 'gb_intake_wide_roller', name: 'Front Active Intake', slot: 'intake', position: { x: 0, y: 0.064, z: 0.17 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
    ],
  },
  {
    id: 'intake_am_overbumper',
    slot: 'intake',
    name: 'AndyMark Over-Bumper Compliant Intake',
    vendor: 'AndyMark',
    summary: 'Heavy-duty over-rail roller capable of grabbing stacked Nectar balls.',
    massKg: 0.64,
    specs: '340mm width | 1150 RPM | High grip 40A',
    parts: [
      { partId: 'am_stealth_intake', name: 'AndyMark Intake', slot: 'intake', position: { x: 0, y: 0.146, z: 0.168 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
    ],
  },
  {
    id: 'intake_none',
    slot: 'intake',
    name: 'No Intake (Open Front)',
    vendor: 'Community',
    summary: 'Strip intake assembly for weight savings or custom STEP import.',
    massKg: 0,
    specs: '0 kg | 0 motors',
    parts: [],
  },

  // ---- INDEXER ----
  {
    id: 'indexer_4ball_chute',
    slot: 'indexer',
    name: '4-Piece Polycarb Serpentine Indexer',
    vendor: 'goBILDA',
    summary: 'Holds up to 4 BIOBUZZ game pieces with active CRServo feeder into turret.',
    massKg: 0.42,
    specs: '4-ball max | CRServo kicker | Anti-jam rails',
    parts: [
      { partId: 'gb_indexer_4ball', name: '4-Ball Indexer', slot: 'indexer', position: { x: 0, y: 0.158, z: 0.024 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
    ],
  },
  {
    id: 'indexer_rev_fast',
    slot: 'indexer',
    name: 'REV Compact Dual-Servo Transfer',
    vendor: 'REV',
    summary: 'Minimal-mass transfer chute using REV Smart Robot Servos.',
    massKg: 0.48,
    specs: '4-ball max | Dual SRS servo',
    parts: [
      { partId: 'gb_indexer_4ball', name: 'REV Transfer Chute', slot: 'indexer', position: { x: 0, y: 0.158, z: 0.024 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 0.92, y: 0.9, z: 0.9 } },
      { partId: 'rev_srs_servo', name: 'Feeder Servo', slot: 'indexer', position: { x: 0.098, y: 0.158, z: 0.024 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
    ],
  },
  {
    id: 'indexer_none',
    slot: 'indexer',
    name: 'No Indexer',
    vendor: 'Community',
    summary: 'Remove internal magazine chute.',
    massKg: 0,
    specs: '0 kg',
    parts: [],
  },

  // ---- TURRET ----
  {
    id: 'turret_gb_120t',
    slot: 'turret',
    name: 'goBILDA 120T Slewing Turret',
    vendor: 'goBILDA',
    summary: '300-degree geared turret ring for shoot-on-the-move BIOBUZZ Flower tracking.',
    massKg: 0.62,
    specs: '120T Mod 0.8 | 435RPM | +/-150 deg sweep',
    parts: [
      { partId: 'gb_turret_ring_360', name: '120T Turret Ring', slot: 'turret', position: { x: 0, y: 0.224, z: -0.018 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
    ],
  },
  {
    id: 'turret_axon_fast',
    slot: 'turret',
    name: 'Axon Max+ Direct-Drive Turret',
    vendor: 'Axon',
    summary: 'Low-profile lightweight high-speed turret with magnetic absolute zero.',
    massKg: 0.44,
    specs: '0.44 kg | Ultra-low backlash | 500 deg/s',
    parts: [
      { partId: 'axon_max_turret', name: 'Axon Turret Base', slot: 'turret', position: { x: 0, y: 0.224, z: -0.018 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
    ],
  },
  {
    id: 'turret_none',
    slot: 'turret',
    name: 'Fixed Mount (No Turret)',
    vendor: 'Community',
    summary: 'Chassis-aimed fixed shooter without rotating turret.',
    massKg: 0,
    specs: '0 kg | Chassis aim only',
    parts: [],
  },

  // ---- SHOOTER ----
  {
    id: 'shooter_gb_dual',
    slot: 'shooter',
    name: 'goBILDA Dual-96mm Hooded Shooter',
    vendor: 'goBILDA',
    summary: 'High-recovery dual Gecko flywheel launcher with adjustable hood angle.',
    massKg: 0.88,
    specs: '6000 RPM max | Servo hood | 4.8m range',
    parts: [
      { partId: 'gb_dual_flywheel_shooter', name: 'Dual-96mm Shooter', slot: 'shooter', position: { x: 0, y: 0.314, z: -0.018 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
    ],
  },
  {
    id: 'shooter_studica_inertia',
    slot: 'shooter',
    name: 'Studica High-Inertia Single Flywheel',
    vendor: 'Studica',
    summary: 'Weighted billet flywheel tuned for steady backspin into BIOBUZZ Flowers.',
    massKg: 0.78,
    specs: '5400 RPM | Billet rotor | Consistent arc',
    parts: [
      { partId: 'studica_shooter_single', name: 'Studica Inertia Shooter', slot: 'shooter', position: { x: 0, y: 0.316, z: -0.018 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
    ],
  },
  {
    id: 'shooter_none',
    slot: 'shooter',
    name: 'No Shooter',
    vendor: 'Community',
    summary: 'Remove flywheel launcher assembly.',
    massKg: 0,
    specs: '0 kg',
    parts: [],
  },

  // ---- LINEAR SLIDES ----
  {
    id: 'slides_gb_viper',
    slot: 'slides',
    name: 'goBILDA Viper 4-Stage Slides',
    vendor: 'goBILDA',
    summary: 'Belt-driven 4-stage lift for HIVE tipping arm or elevated scoring.',
    massKg: 0.94,
    specs: '980mm reach | 435 RPM | Belt driven',
    parts: [
      { partId: 'gb_viper_slides_4stage', name: 'Viper 4-Stage Lift', slot: 'slides', position: { x: 0, y: 0.270, z: -0.168 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
    ],
  },
  {
    id: 'slides_swyft_ascend',
    slot: 'slides',
    name: 'SWYFT Ascend V2 5-Stage Carbon',
    vendor: 'SWYFT',
    summary: 'Lightweight 5-stage cascading slides with lower CG and faster extension.',
    massKg: 0.74,
    specs: '1150mm reach | 0.74 kg | Dyneema rig',
    parts: [
      { partId: 'swyft_ascend_v2', name: 'SWYFT Ascend V2', slot: 'slides', position: { x: 0, y: 0.272, z: -0.168 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
    ],
  },
  {
    id: 'slides_none',
    slot: 'slides',
    name: 'No Linear Slides',
    vendor: 'Community',
    summary: 'Keep robot compact and low-CG for pure shooter cycle speed.',
    massKg: 0,
    specs: '0 kg',
    parts: [],
  },

  // ---- VISION & ODOMETRY ----
  {
    id: 'vision_ll3a_pinpoint',
    slot: 'vision',
    name: 'Limelight 3A + Pinpoint + Dual Dead-Wheels',
    vendor: 'Limelight',
    summary: 'Competition-grade localization stack: MegaTag 3D AprilTags + 1500Hz Pinpoint odometry.',
    massKg: 0.36,
    specs: 'Limelight 3A | Pinpoint | 2x Dead-Wheel Pods',
    parts: [
      { partId: 'limelight_3a', name: 'limelight', slot: 'vision', position: { x: 0, y: 0.408, z: 0.022 }, rotation: { x: -0.18, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_pinpoint_odo', name: 'pinpoint', slot: 'vision', position: { x: 0, y: 0.052, z: 0.048 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_deadwheel_pod', name: 'Forward Dead-Wheel', slot: 'vision', position: { x: -0.092, y: 0.028, z: 0.024 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'gb_deadwheel_pod', name: 'Strafe Dead-Wheel', slot: 'vision', position: { x: 0.0, y: 0.028, z: -0.114 }, rotation: { x: 0, y: Math.PI / 2, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
    ],
  },
  {
    id: 'vision_ll3a_otos',
    slot: 'vision',
    name: 'Limelight 3A + SparkFun OTOS',
    vendor: 'SparkFun',
    summary: 'Ultra-compact optical flow odometry paired with Limelight 3A.',
    massKg: 0.113,
    specs: 'Limelight 3A | SparkFun OTOS | Zero dead-wheels',
    parts: [
      { partId: 'limelight_3a', name: 'limelight', slot: 'vision', position: { x: 0, y: 0.408, z: 0.022 }, rotation: { x: -0.18, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { partId: 'sparkfun_otos', name: 'otos', slot: 'vision', position: { x: 0, y: 0.024, z: 0.048 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
    ],
  },
  {
    id: 'vision_none',
    slot: 'vision',
    name: 'No Vision / Odo Stack',
    vendor: 'Community',
    summary: 'Rely solely on internal Hub IMU and drive motor encoders.',
    massKg: 0,
    specs: '0 kg',
    parts: [],
  },
];
