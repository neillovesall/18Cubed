# 18Cubed

![React 19](https://img.shields.io/badge/React-19-1e293b?style=flat-square&logo=react&logoColor=38bdf8)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-1e293b?style=flat-square&logo=typescript&logoColor=38bdf8)
![Three.js](https://img.shields.io/badge/Three.js-BVH%20%2B%20Instancing-1e293b?style=flat-square&logo=threedotjs&logoColor=f59e0b)
![Rapier3D](https://img.shields.io/badge/Rapier3D-120Hz%20WASM-1e293b?style=flat-square&logoColor=22c55e)
![FTC BIOBUZZ](https://img.shields.io/badge/FTC-BIOBUZZ%202026--2027-f59e0b?style=flat-square&labelColor=11141b)

**18Cubed** is a browser-based engineering workbench for FIRST Tech Challenge (FTC) teams. It combines rapid modular robot assembly, millimeter-accurate multi-vendor CAD snapping, a 120Hz physics simulator on the 2026-2027 BIOBUZZ field, Pedro-style Bezier path planning, and an in-browser FTC Java OpMode emulator.

The goal is simple: let teams prototype real, hardware-accurate FTC robots in minutes instead of fighting slow assembly mates, then immediately drive the exact robot on the BIOBUZZ field and test real Java autonomous and TeleOp code against physical bottlenecks before cutting metal.

---

## Core Capabilities

### 1. Modular Robot Configurator and Multi-Vendor Snap-CAD
* **Starter Base Frames:** Switch between 5 real-world FTC chassis presets (*goBILDA Strafer Mecanum*, *Studica BIOBUZZ StarterBot*, *REV DUO Extrusion Base*, *6-Wheel Drop-Center Tank*, and *Systemcore Compact Swerve Beta*).
* **One-Click Subsystem Swapping:** Swap intakes, 4-piece indexers, geared turrets, hooded flywheel shooters, cascading linear slides, and vision/odometry stacks with real dimensions, weights, and SKUs.
* **Live Inspection & BOM:** Automatic 18" x 18" x 18" sizing cube legality check, 3D Center of Mass (CoM) crosshair with stability rating, interpenetration clash highlighting, mirror across X/Z centerlines, full undo/redo history, and CSV Bill of Materials export.
* **Multi-Grid Magnetic Snapping:** Native mate snapping across goBILDA 8mm / 14mm bearing bores (24mm pitch), REV 15mm extrusion + 8mm pitch, Studica 48mm M3 metric, and Actobotics 0.770" / 1.50" imperial grids, plus automatic cross-vendor adapter bracket suggestions.
* **Browser CAD Import:** Drag and drop raw `.STEP` / `.STP` files (tessellated off-thread via `occt-import-js` OpenCascade WASM), `.STL`, or `.3MF` files directly into the 3D viewport with automatic cylindrical mounting-hole detection and `IndexedDB` caching.

### 2. Auto-Wiring Electronics and Sim-to-Real Accuracy
* **Auto HardwareMap:** Placed motors, servos, cameras, IMUs, and odometry computers bind automatically to virtual hub ports (`"frontLeft"`, `"turret"`, `"flywheel"`, `"intake"`, `"limelight"`, `"pinpoint"`).
* **Hub Architecture Limits:** Toggle between **REV FTC Legal** (Control + Expansion Hub: 8 motors, 12 servos, 1 USB camera) and **Systemcore Beta** (up to 20 actuators and multi-camera pipelines).
* **IRL Realism Controls:**
  * Configurable Limelight 3A pipeline delay (10-45ms latency ring buffer)
  * REV Hub `LynxModule` bulk-read loop times (`MANUAL`, `AUTO`, `OFF`)
  * 12V NiMH battery voltage sag under current draw (13.8V sagging toward 11.2V)
  * Real DC motor stall torque, free speed, and current curves (goBILDA Yellow Jacket, REV UltraPlanetary, Studica Maverick, SWYFT)

### 3. 2026-2027 BIOBUZZ 3D Field and 120Hz Physics
* **Regulation 12ft x 12ft Field:** Built on `@dimforge/rapier3d-compat` (WASM) running a fixed 120Hz physics loop.
* **Field Elements and Game Pieces:** Dynamic center **HIVE** seesaw on a revolute hinge joint (mass/torque tipping worth 20 points), elevated **FLOWERS**, floor **GARDENS**, official field AprilTags (IDs 11-16), 40 **POLLEN** (71mm / 2.8 in, 28g), and 16 **NECTAR** (91mm / 3.6 in, 68g) dynamic rigid bodies rendered via `InstancedMesh`.
* **Instant Drive Testing:** Drive with keyboard (`W A S D` + `Spacebar`) or two real PS4/PS5/Xbox controllers via the HTML5 Gamepad API, with a 2:38 match clock (30s Auto, 8s Transition, 2:00 TeleOp), live alliance scoreboard, 4-piece possession tracking, and ballistic trajectory arc preview.

### 4. Pedro-Style Path Planner and Live FTC Java Emulator
* **On-Field Bezier Spline Editor:** Drag waypoints and tangent handles directly on the 3D BIOBUZZ field, tune velocity and acceleration constraints, scrub a ghost target robot along the planned curve, and generate Pedro Pathing 3.0 Java code in one click.
* **Virtual Sensors:** Live 3D FOV projection for **Limelight 3A** (`tx`, `ty`, `ta`, fiducial ID, MegaTag 3D `BotPose`, neural Pollen/Nectar detection) with a Picture-in-Picture HUD, plus **goBILDA Pinpoint** `Pose2D` odometry.
* **In-Browser Java IDE:** Monaco Editor with FTC SDK, FTCLib, Pedro Pathing, and Limelight IntelliSense, sandboxed Web Worker execution with `SharedArrayBuffer` sync (automatic `postMessage` fallback), a pluggable WASM JVM `.jar` adapter interface, and live FTC Dashboard-style oscilloscope charts (Flywheel RPM, Turret PID Error, Loop Time, Battery Voltage).

---

## Controls

| Input | Action |
| :--- | :--- |
| `W` `A` `S` `D` / Left Stick | Drive and strafe (Mecanum / Swerve) or drive (6WD Tank) |
| `Q` / `E` / Right Stick X | Rotate chassis |
| `J` / `L` / Gamepad 2 Right Stick | Rotate turret |
| `I` / `K` / Gamepad 2 Left Stick | Extend / retract linear slides |
| `Shift` / Left Bumper | Toggle active intake |
| `Spacebar` / Right Trigger | Spin up flywheel and launch held Pollen / Nectar |
| `F` | Toggle Field-Centric vs Robot-Centric drive |
| `R` | Quick-reset field, match timer, and robot |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo in CAD Studio |

---

## Architecture

```text
src/
├── core/
│   ├── cad/          # Multi-grid snapping, 18" sizing, clashes, CoM, BOM, STEP Worker, hole detector, IndexedDB cache
│   ├── physics/      # 120Hz Rapier3D BIOBUZZ engine, motor curves, battery sag, Limelight 3A & Pinpoint sims
│   ├── pathing/      # Cubic Bezier sampling, curvature velocity profiling, Pedro Pathing 3.0 Java codegen
│   └── java/         # FTC Java transpiler, Web Worker runtime, SharedArrayBuffer bridge, WASM JVM adapter, Monaco IntelliSense
├── data/             # Unified multi-vendor PartManifest catalog, 5 base frames, subsystem loadouts, motor specs, sample OpModes
├── store/            # Zustand + Immer CAD store (with undo/redo), simulation runtime bus, pathing store
└── components/       # R3F 3D viewport (BVH + InstancedMesh), CAD Studio panels, DSIM HUD, Pathing UI, Monaco IDE & Canvas charts
```

---

## Local Development

```bash
# Install dependencies
npm install

# Start development server (includes COOP/COEP headers for SharedArrayBuffer)
npm run dev

# Run unit and 120Hz Rapier3D physics integration tests
npm test

# Type-check and build for production
npm run build
```

---

## License

MIT
