# 18Cubed

![React 19](https://img.shields.io/badge/React-19-1e293b?style=flat-square&logo=react&logoColor=38bdf8)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-1e293b?style=flat-square&logo=typescript&logoColor=38bdf8)
![Three.js](https://img.shields.io/badge/Three.js-BVH%20%2B%20CSG-1e293b?style=flat-square&logo=threedotjs&logoColor=f59e0b)
![Rapier3D](https://img.shields.io/badge/Rapier3D-120Hz%20WASM-1e293b?style=flat-square&logoColor=22c55e)
![FTC BIOBUZZ](https://img.shields.io/badge/FTC-BIOBUZZ%202026--2027-f59e0b?style=flat-square&labelColor=11141b)

**18Cubed** is a browser-based robotics studio for FIRST Tech Challenge (FTC) teams. It combines modular multi-vendor robot assembly, an Onshape-style parametric 3D-print Part Studio (CSG), a 120Hz physics simulator on the official 2026-2027 BIOBUZZ field CAD, Pedro Pathing trajectory planning, interactive PIDF tuning, and a live FTC Java IDE with real Java grammar checking.

---

## Workspaces

### 1. Build (Modular Robot Assembly & COTS Library)
* **Starter Base Frames:** Switch between 5 FTC drivetrain bases (*goBILDA Strafer Mecanum*, *Studica BIOBUZZ StarterBot*, *REV DUO Extrusion Base*, *6-Wheel Drop-Center Tank*, and *Systemcore Compact Swerve Beta*).
* **Editable Subsystems & COTS Catalog:** Swap complete subsystems or click any subsystem or individual part to rename it, edit position/rotation/scale, recolor, lock, hide, duplicate (`Ctrl+D`), or mirror across X/Z centerlines.
* **Engineered Geometry & Verified Specs:** Extruded/lathed procedural CAD geometry with true perforated goBILDA/Studica patterns and REV 15mm T-slots, plus vendor-verified dimensions, masses, MSRP prices, and official source links across goBILDA, REV Robotics, Studica, SWYFT, Axon, AndyMark, Actobotics, TETRIX, Limelight, and SparkFun.
* **Multi-Grid Snapping & STEP/STL Import:** Magnetic mate snapping across goBILDA 8mm / 14mm bearing bores, REV 15mm / 8mm, Studica 48mm M3, and Actobotics 0.770"/1.50" grids with crossover adapter suggestions. Drag and drop `.STEP` / `.STP` (OpenCascade WASM via `occt-import-js`), `.STL`, or `.3MF` files with cylindrical hole detection and `IndexedDB` caching.

### 2. Part Studio (Parametric 3D-Printed Parts via `three-bvh-csg`)
* **Onshape-Style CSG Feature Tree:** Start from 6 base sketches (Rounded Plate, L-Bracket, U-Bracket, Gusset, Pulley Hub, Hex Plate) or 5 FTC templates, then stack boolean bosses, pocket cuts, and an **FTC Mounting Hole Wizard** (goBILDA 16/24/32mm + 14mm bearing bore, REV 8mm, Studica 48mm, M3/M4 clearance & heat-set inserts, 8mm REX, 5mm Hex).
* **Exact Print Metrics & Export:** Divergence-theorem signed mesh volume (`cm³`), filament mass and cost across PLA+, PETG, ABS/ASA, TPU 95A, Polycarbonate, and PA12-CF, 220mm FDM print-bed warnings, binary `.STL` (mm) and `.GLB` export, and one-click insertion directly onto your robot assembly.

### 3. Field (Official 2026-2027 BIOBUZZ Field & 120Hz Physics)
* **Official BIOBUZZ Field CAD & Graphics LOD:** Loads separated official FIRST BIOBUZZ field meshes (`field.glb` and `elements.glb` from `genius0412/dsim`, derived from FIRST Field CAD STEP v26-27.2) with articulated Red and Blue alliance HIVE trays pivoting ±30° on real CAD hinge axes, 4 perimeter Flowers (`F1-F4`) with 1:00 TeleOp unlock, 40 perforated Pollen (`24.9g`) and 16 Nectar (`41.3g`) rigid bodies, and official AprilTag 36h11 clusters (IDs `30-45`, `3.25"`). Includes a 3-tier Graphics LOD switcher (`High CAD` 401k tris, `Balanced` 282k tris, `Performance LOD` 15k tris) plus an automatic low-FPS safeguard for integrated GPUs.
* **Calibrated Limelight 3A Simulation:** Right-handed 3D pinhole projection matching the official Limelight 3A `54.5° H × 42.0° V` FOV, live mount height and pitch calibration sliders, neural Pollen/Nectar detection, and honest MegaTag BotPose lock indicators.
* **Animated Interactive Guides:** Built-in visual guides explaining Field-Centric vs Robot-Centric driving, Keyboard and dual Gamepad controls, Limelight 3A calibration, and BIOBUZZ scoring rules.

### 4. Code & PID (FTC Java IDE, Compiler Check & PIDF Tuner)
* **Real Java 17/21 Syntax Checking:** Uses `java-parser` (Chevrotain Java CST grammar) to flag syntax errors with live Monaco squiggles and exact line/column diagnostics, plus live `hardwareMap.get(...)` cross-validation against your current 3D robot.
* **Interactive PIDF & Feedforward Tuner:** Deterministic 100Hz step-response simulator for Flywheel Velocity PIDF (with shot-recovery load step), Turret Angle PID+kS, Linear Slides PID+kG gravity feedforward, and Chassis Heading PID with live rise time, overshoot, settling time, and copy-ready FTC Java code.
* **FTC Inspection & Calculators (`FTC Tools`):** Live 2026-2027 inspection checklist (R104 18" cube, R501 8 motors, R503 servos, R601 battery, R605 hub, R103 no weight cap) plus Drivetrain, HTD Belt Center-to-Center, and BIOBUZZ HIVE Ballistics calculators.

### 5. Pathing (Pedro Pathing Studio)
* Drag cubic Bezier waypoints and tangent handles directly on the 3D BIOBUZZ field, tune velocity and acceleration constraints, scrub a ghost target robot along the curve, and export Pedro Pathing 3.0 Java autonomous code directly to the IDE.

---

## Controls & Shortcuts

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
| `Ctrl+K` | Open Command Palette |
| `Ctrl+D` | Duplicate selected part in Build mode |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo in Build mode |

---

## Local Development

```bash
npm install
npm run dev
npm test
npm run build
```

---

## Open-Source Credits & Licenses

18Cubed is licensed under MIT, with third-party open-source libraries and noncommercial field CAD assets credited in full in [THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md) (see [AUDIT.md](./AUDIT.md) for the open-source library evaluation, bug audit, QOL improvements, and optimization report), including:
* BIOBUZZ 2026-2027 field & element GLBs from [genius0412/dsim](https://github.com/genius0412/dsim) (Copyright 2026 Dohun Kim, PolyForm Noncommercial License 1.0.0)
* Field coordinate and rule cross-reference from [caryden/ftc-biobuzz-sim](https://github.com/caryden/ftc-biobuzz-sim) (MIT)
* `three-bvh-csg`, `three-mesh-bvh`, `occt-import-js`, `@dimforge/rapier3d-compat`, `java-parser`, `monaco-editor`, `motion`, `@radix-ui/*`, `@phosphor-icons/react`, and `sonner`.
