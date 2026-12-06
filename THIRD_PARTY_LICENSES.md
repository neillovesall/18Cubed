# Third-Party Open-Source Licenses & Attributions

18Cubed builds directly on top of open-source CAD kernels, physics engines, compilers, UI primitives, icon libraries, and community FTC game models. Every open-source project and asset used in this repository is credited below with its license.

---

## 1. BIOBUZZ 2026-2027 Field & Game Element Models

### genius0412/dsim (`public/models/biobuzz/field.glb`, `public/models/biobuzz/elements.glb`)
- **Source:** https://github.com/genius0412/dsim
- **Derived From:** Official FIRST Tech Challenge 2026-2027 BIOBUZZ Field CAD (STEP v26-27.2)
- **License:** PolyForm Noncommercial License 1.0.0 (https://polyformproject.org/licenses/noncommercial/1.0.0)
- **Required Notice:**
  > Copyright 2026 Dohun Kim (https://github.com/genius0412). Used for noncommercial educational and FTC robotics simulation purposes under the PolyForm Noncommercial License 1.0.0.
- **Usage in 18Cubed:** Separated official field CAD meshes (`tiles`, `walls`, `tape`, `hive_shared/frame`, `hive_red/frame`, `hive_blue/frame`, `hive_red/tray`, `hive_blue/tray`, `flower_0..3`) and perforated Pollen/Nectar game element meshes loaded via Three.js `GLTFLoader` + `MeshoptDecoder`.

### caryden/ftc-biobuzz-sim (Field Specifications & Rule Measurements Reference)
- **Source:** https://github.com/caryden/ftc-biobuzz-sim
- **License:** MIT License
- **Usage in 18Cubed:** Cross-reference for official FIRST BIOBUZZ STEP v26-27.2 coordinates, dual bi-stable HIVE pivot geometry, 4-Flower perimeter layout, and AprilTag IDs 30-45 placements.

---

## 2. 3D Rendering, CAD & CSG Kernels

- **Three.js** (MIT) — https://github.com/mrdoob/three.js
  WebGL2/WebGPU 3D rendering, `InstancedMesh`, `GLTFLoader`, `MeshoptDecoder`, `STLExporter`, `GLTFExporter`.
- **@react-three/fiber & @react-three/drei** (MIT) — https://github.com/pmndrs/react-three-fiber
  React renderer for Three.js, `TransformControls`, `OrbitControls`, `Environment`, `ContactShadows`.
- **three-bvh-csg** (MIT) — https://github.com/gkjohnson/three-bvh-csg
  Real-time BVH-accelerated Constructive Solid Geometry boolean operations powering the Part Studio custom 3D-printed part builder.
- **three-mesh-bvh** (MIT) — https://github.com/gkjohnson/three-mesh-bvh
  Bounding Volume Hierarchy spatial acceleration for fast raycasting and CSG.
- **occt-import-js** (LGPL-2.1 / OpenCascade OCCT) — https://github.com/kovacsv/occt-import-js
  OpenCascade Technology compiled to WebAssembly in a Web Worker for importing raw `.STEP` / `.STP` CAD files directly in the browser.

---

## 3. Physics Engine

- **Rapier3D (`@dimforge/rapier3d-compat`)** (Apache-2.0) — https://github.com/dimforge/rapier
  Deterministic 120Hz WebAssembly rigid-body physics engine driving drivetrain dynamics, projectile ballistics, and field collisions.

---

## 4. Java IDE & Compiler Infrastructure

- **java-parser (Chevrotain Java Grammar)** (Apache-2.0) — https://github.com/jhipster/prettier-java
  Full Java 17/21 Concrete Syntax Tree (CST) lexer and parser used for real-time Java syntax checking and Monaco error diagnostics.
- **Monaco Editor (`monaco-editor`, `@monaco-editor/react`)** (MIT) — https://github.com/microsoft/monaco-editor
  In-browser code editor with FTC SDK, Limelight 3A, Pinpoint, and Pedro Pathing completions and live compiler markers.

---

## 5. UI Components, Animation & Icons

- **Radix UI Primitives (`@radix-ui/react-tooltip`, `@radix-ui/react-dialog`, `@radix-ui/react-tabs`, `@radix-ui/react-popover`)** (MIT) — https://www.radix-ui.com
  Accessible unstyled tooltips, modals, dialogs, and keyboard navigation primitives.
- **Motion (`motion`)** (MIT) — https://motion.dev
  Spring physics animations for collapsible floating sidebars, interactive feature guides, and dialogs.
- **Phosphor Icons (`@phosphor-icons/react`)** (MIT) — https://phosphoricons.com
  Consistent duotone and regular iconography across the entire application.
- **Sonner (`sonner`)** (MIT) — https://sonner.emilkowal.ski
  Toast notifications for drive mode toggles, CAD actions, and code generation.
- **Tailwind CSS** (MIT) — https://tailwindcss.com
  Utility CSS engine with custom Light and Dark studio design tokens.
- **Zustand & Immer** (MIT) — https://github.com/pmndrs/zustand
  State management and immutable CAD undo/redo history stacks.

---

## 6. Vendor Part Specification Sources

Part dimensions, masses, and MSRP prices in `src/data/partsCatalog.ts` were verified against official published vendor pages and datasheets from:
- goBILDA (https://www.gobilda.com)
- REV Robotics (https://www.revrobotics.com)
- Studica Robotics (https://www.studica.com)
- SWYFT Robotics (https://swyftrobotics.com)
- Axon Robotics (https://axon-robotics.com)
- AndyMark (https://www.andymark.com)
- ServoCity / Actobotics (https://www.servocity.com)
- Pitsco TETRIX (https://www.pitsco.com)
- Limelight Vision (https://limelightvision.io/products/limelight-3a)
- SparkFun Electronics (https://www.sparkfun.com/products/24904)
- FIRST Tech Challenge (https://www.firstinspires.org)
