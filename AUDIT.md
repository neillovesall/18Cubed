# 18Cubed Architecture Audit, Library Debate, QOL Improvements & Optimizations

This audit documents the open-source library evaluation (Item #2) and a deep code-level review of bugs, architectural weaknesses, quality-of-life (QOL) improvements, and small performance optimizations across 18Cubed (Item #6).

---

## 1. Open-Source Library Evaluation & Selection Debate

Every major subsystem in 18Cubed was evaluated against real open-source libraries (targeting >=80% fit to requirements, permissive or compatible licensing, browser-only execution without mandatory login or backend servers, and acceptable bundle size).

### 1.1 CAD / Parametric 3D-Print CSG & STEP Import

| Library | License | Fit % | Bundle / Runtime Impact | Evaluation & Tradeoffs |
| :--- | :--- | :---: | :--- | :--- |
| **`three-bvh-csg` + `three-mesh-bvh`** (Selected for Part Studio) | MIT | 88% | ~85 kB JS | Pure Three.js `BufferGeometry` CSG booleans (`ADDITION`, `SUBTRACTION`, `INTERSECTION`) accelerated by BVH trees. Rebuilds parametric FTC plates, brackets, and multi-hole grids in ~15-60ms synchronously with zero WASM boot latency, and exports directly via `STLExporter` / `GLTFExporter`. Tradeoff: polygon mesh CSG rather than exact B-Rep fillets. |
| **`occt-import-js`** (Selected for `.STEP`/`.STP` import) | LGPL-2.1 / MIT wrapper | 95% | ~7.4 MB WASM (lazy Web Worker) | Real OpenCascade Technology compiled to WASM. Parses official vendor `.STEP`/`.STP` CAD files from goBILDA, REV, Studica, and Onshape inside `stepWorker.ts` without blocking the main thread. Tradeoff: read-only tessellation (not a parametric modeling kernel). |
| **`replicad` / `opencascade.js`** | Apache-2.0 / LGPL-2.1 | 92% | 18-35 MB WASM | True B-Rep parametric CAD kernel with native 3D edge fillets and chamfers. Rejected for interactive Part Studio because a 25+ MB WASM download and 2-5s cold boot violates instant browser load for school Chromebooks, though it remains a strong future "Pro B-Rep Kernel" opt-in. |
| **`manifold-3d` (ManifoldCAD)** | Apache-2.0 | 86% | ~450 kB WASM | Guaranteed watertight manifold mesh booleans with very fast C++ execution. Strong runner-up to `three-bvh-csg`; `three-bvh-csg` won for Phase 1 because it operates natively on Three.js `ExtrudeGeometry` / `LatheGeometry` shapes without JS-to-WASM mesh marshaling, while `manifold-3d` is noted on the roadmap for complex organic lofting. |
| **`@jscad/modeling`** | MIT | 78% | ~320 kB JS | Mature JS CSG library, but uses its own `geom3` format requiring extra conversion into Three.js `BufferGeometry` and produces slower booleans than BVH-accelerated `three-bvh-csg`. |

**Decision:** Combine **`three-bvh-csg`** (instant interactive parametric 3D-print Part Studio) with lazy-loaded **`occt-import-js`** (real vendor `.STEP` import in a Web Worker) and native Three.js **`STLLoader` / `ThreeMFLoader` / `STLExporter` / `GLTFExporter`**.

### 1.2 UI Primitives, Icons, Motion & Notifications

| Library | License | Fit % | Evaluation & Tradeoffs |
| :--- | :--- | :---: | :--- |
| **`@radix-ui/react-dialog`, `tooltip`, `tabs`, `popover`** (Selected) | MIT | 94% | Headless, WAI-ARIA accessible primitives (focus traps, Escape dismiss, portal positioning, keyboard navigation) with zero imposed design bloat, letting us apply custom Light/Dark CAD studio tokens. Considered **Headless UI** (smaller primitive set; no tooltip) and **Base UI / React Aria** (heavier API surface). |
| **`motion`** (Selected) | MIT | 92% | Industry-standard spring physics (`AnimatePresence`, `motion.aside`, `layout` transitions) for collapsible floating sidebars, dialogs, and animated Drive Mode diagrams. Considered **React Spring** (more verbose hooks) and **CSS-only transitions** (cannot animate unmounting cleanly). |
| **`@phosphor-icons/react`** (Selected) | MIT | 95% | 9,000+ crisp engineering-grade icons with `duotone`, `regular`, and `bold` weights that match CAD/industrial tooling far better than generic hand-written SVGs. Considered **Lucide** (clean, but single-weight stroke only) and **Heroicons** (smaller technical icon set). |
| **`sonner`** (Selected) | MIT | 96% | Lightweight, accessible, theme-synced toast notifications with action buttons (used for Field/Robot-Centric switches, CAD imports, BOM exports, and Auto-FPS Performance LOD prompts). Considered **react-hot-toast** (less polished stacking and action buttons). |
| **Tailwind CSS v4 + CSS Custom Properties** (Selected) | MIT | 93% | Fast design-token theming across `html.dark` and `html.light`, styled scrollbars, and responsive layouts. Considered **MUI** and **Chakra UI** (both impose heavy runtime CSS-in-JS and non-CAD consumer styling). |

### 1.3 Java IDE, Grammar Checking & Execution VM

| Library | License | Fit % | Evaluation & Tradeoffs |
| :--- | :--- | :---: | :--- |
| **`monaco-editor` + `@monaco-editor/react`** (Selected) | MIT | 97% | Full VS Code editing experience in browser with custom FTC SDK / Limelight 3A / Pinpoint / Pedro Pathing completions and live `setModelMarkers` diagnostic squiggles. Considered **CodeMirror 6** (lighter bundle, but lacks Monaco's rich hover/marker UX). |
| **`java-parser`** (JHipster / Chevrotain) (Selected) | Apache-2.0 | 90% | Real Java 17/21 Concrete Syntax Tree (CST) lexer and parser running in ~5-20ms in browser. Catches genuine syntax errors with exact line/column numbers, paired with our FTC semantic layer (OpMode lifecycle checks, typed FTC SDK method verification with Levenshtein typo hints, and live CAD `HardwareMap` cross-validation). Considered **Tree-sitter Java WASM** (extra WASM asset + async load) and **regex-only linting** (far below 80% accuracy). |
| **Sandboxed Web Worker (`javaTranspileCore.ts`) + Pluggable `CheerpJWasmAdapter`** (Selected) | MIT | 84% | Keeps the Java runner Web Worker tiny (16.3 kB) with instant (<15ms) boot and 60Hz `SharedArrayBuffer` / `postMessage` bridge to Rapier3D physics. Considered **CheerpJ 3/4 WASM JVM** (full OpenJDK bytecode execution, but commercial/non-free for general redistribution and 40+ MB runtime download) and **DoppioJVM** (unmaintained Java 8 runtime) and **TeaVM** (AOT compiler requiring server-side `javac`). We implemented `CheerpJWasmAdapter` as a clean plug-in hook for teams who self-host CheerpJ while giving every user zero-setup Java execution out of the box. |

### 1.4 BIOBUZZ 2026-2027 Field CAD & Physics Engine

| Library / Source | License | Fit % | Evaluation & Tradeoffs |
| :--- | :--- | :---: | :--- |
| **`genius0412/dsim` (`field.glb` + `elements.glb`)** (Selected) | PolyForm Noncommercial 1.0.0 | 96% | Separated official FIRST BIOBUZZ Field CAD (STEP v26-27.2) with distinct `tiles`, `walls`, `tape`, `hive_shared/frame`, `hive_red/frame`, `hive_blue/frame`, `hive_red/tray`, `hive_blue/tray`, `flower_0..3`, and perforated 26-hole Pollen & Nectar meshes compressed with Meshopt (~758 kB total). Full attribution notice included in `THIRD_PARTY_LICENSES.md` and in-app Credits modal. Considered raw FIRST `.STEP` (~95 MB, too heavy for web runtime) and custom hand-coded boxes (rejected by user as placeholder-looking). |
| **`caryden/ftc-biobuzz-sim`** (Reference) | MIT | 90% | Cross-referenced for official Event Field Setup Guide §12.3 HIVE tipping mass threshold (~192g), AndyMark ball specs (24.9g / 41.3g), and AprilTag 36h11 IDs 30-45 placement. |
| **`@dimforge/rapier3d-compat`** (Selected) | Apache-2.0 | 95% | Deterministic Rust-to-WASM 3D rigid-body physics running fixed 120Hz substeps. Considered **cannon-es** (pure JS, less stable stacking/tunneling on 56 small balls) and **ammo.js** (larger Emscripten glue + manual C++ pointer memory management). |

---

## 2. Bugs & Poorly Designed Components/Functions Audited

1. **`InstancedMesh` Frustum-Culling Disappearance Bug (`src/components/viewport/BiobuzzFieldScene.tsx`) — FIXED:**
   - All 3 game-piece `<instancedMesh>` instances (40 Pollen, 8 Red Nectar, 8 Blue Nectar) relied on Three.js's default `frustumCulled={true}` whose bounding sphere only covers the uninstanced base geometry at `(0, 0, 0)`. Whenever the field center left the camera frustum (e.g., Chase camera near a corner Flower), all 56 game elements vanished simultaneously. Fixed by adding `frustumCulled={false}` on all 3 instanced meshes.
2. **`LoadoutPanel.tsx` Native `<select>` Text Clipping (`src/components/cad/LoadoutPanel.tsx:140,205` & `src/index.css`) — FIXED:**
   - Long chassis and subsystem preset labels ran directly underneath the browser's native dropdown chevron. Fixed by adding `pr-7 truncate` to both `<select>` elements and adding a global `select.studio-input` CSS rule (`padding-right: 1.75rem; text-overflow: ellipsis; overflow: hidden; white-space: nowrap;`) covering `InspectorPanel`, `PartStudioWorkspace`, `PathPlannerPanel`, and `FtcToolsDialog` as well.
3. **Global Field Drive Shortcuts Firing Inside Build CAD, Part Studio & Open Modals (`src/core/physics/inputController.ts`, `src/App.tsx`) — FIXED:**
   - Pressing `R` or `F` while assembling a robot in Build mode or designing a bracket in Part Studio triggered `BIOBUZZ field reset` / `Switched to Robot-Centric Drive` toasts, and `Space` unconditionally called `e.preventDefault()`. Fixed by gating `InputController` with `isDriveModeActive()` so drive keys only activate in `sim` / `code` mode when no modal dialog is open.
4. **React 19 StrictMode Nested `setState`-Inside-Updater Anti-Pattern (`src/components/cad/PartStudioWorkspace.tsx`) — FIXED:**
   - `commitDesign` previously called `setHistory(...)` inside `setDesign((prev) => ...)`'s updater callback, causing duplicate undo snapshots under React StrictMode and violating updater purity. Replaced with a single atomic `studioState: { design, history }` state object.
5. **Inspector Undo Stack Pollution & Non-Undoable Numeric Transforms (`src/store/useCadStore.ts`, `src/components/cad/InspectorPanel.tsx`) — FIXED:**
   - Typing a part name or dragging the color picker pushed a full `cloneParts()` snapshot on every keystroke/pixel (wiping the 50-step undo history), while editing Position/Rotation/Scale number fields passed `recordHistory = false` so numeric edits could never be undone. Fixed by implementing 650ms `coalesceKey` history coalescing in `useCadStore` and enabling coalesced undo recording on all Inspector inputs.
6. **Negative Limelight Pitch Display Bug (`src/components/sim/LimelightPip.tsx:108,121`) — FIXED:**
   - Mount pitch slider allowed `-5°` to `+35°`, but the UI hardcoded a leading `+` prefix, rendering `+-5°` for negative tilt angles. Fixed to conditionally prefix `+` only when `mountPitchDeg >= 0`.
7. **Command Palette Lacked Keyboard Navigation (`src/components/ui/CommandPalette.tsx`) — FIXED:**
   - Users opening the palette with `Ctrl+K` could filter by typing, but `ArrowUp`, `ArrowDown`, and `Enter` did nothing, forcing a mouse click. Implemented full keyboard navigation with ARIA `listbox`/`option` semantics and `scrollIntoView`.
8. **Part Studio Kernel Capabilities Hidden From UI (`src/components/cad/PartStudioWorkspace.tsx`) — FIXED:**
   - `customCadKernel.ts` supported `box`/`cylinder` shapes, `add`/`subtract`/`intersect` booleans, feature renaming, and `rotXDeg`/`rotYDeg`/`rotZDeg` rotations on bosses, but the Part Studio UI only rendered `widthMm`/`heightMm`/`depthMm`. Exposed all of these controls cleanly in the feature inspector.
9. **Monolithic `ProceduralPartMesh.tsx` & `rapierEngine.ts` (Architectural Tech Debt — Documented):**
   - `ProceduralPartMesh.tsx` (905 lines) houses 15+ switch cases and creates inline `<meshStandardMaterial>` elements per sub-mesh. `rapierEngine.ts` (1,035 lines) mixes world construction, drivetrain kinematics, projectile ballistics, HIVE tipping mechanics, and scoring evaluation. Splitting into dedicated part renderers and modular physics subsystems is the top maintainability priority.
10. **Uncapped 401k-Tri Field Rendering on Low-End GPUs (`BiobuzzFieldScene.tsx` / `SceneViewport.tsx`) — FIXED:**
    - `field.glb` (268,892 tris) + 56 perforated `elements.glb` balls (132,112 tris) total 401,004 tris per frame. Added a persisted 3-tier Graphics LOD system (`High CAD` 401k tris / `Balanced` 282k tris / `Performance LOD` ~15k tris = 96% reduction with articulated HIVE trays and dynamic tilting AprilTags 30-45), zero-flash cached GLB toggling, in-place `InstancedMesh` geometry swapping (eliminating GPU buffer leaks), and an automatic low-FPS safeguard toast when sustained FPS drops below 22.
11. **Dead-Clamped Live Flywheel PIDF Wiring in 120Hz Physics (`src/core/physics/rapierEngine.ts:555-556`) — FIXED:**
    - `rapierEngine.ts` divided `pidGains.flywheel.kF` (`0.000172` power/RPM) by `13.4` (FTC SDK tick-velocity F) and scaled `kP` (`0.00045`) by `0.15`, clamping both permanently to their lower bounds (`0.5` and `0.0004`) regardless of `PidTunerPanel` slider position. Fixed to use `pidGains.flywheel.kP` and `kF` directly in motor-power-per-RPM units (`rpmErr * kP + targetRpm * kF`) matching `pidTuner.ts`, so live PIDF tuning directly modulates simulated flywheel spin-up.
12. **Java Compiler Scope Corruption on Braces Inside String Literals & Integer Telemetry Formatting (`javaCompilerCheck.ts`, `emulatorWorker.ts`) — FIXED:**
    - Braces (`{`/`}`) inside Java string or char literals corrupted the lexical scope stack in `javaCompilerCheck.ts`, and `emulatorWorker.ts` formatted integer telemetry values like AprilTag IDs as `30.00` instead of `30`. Fixed by stripping quoted literals before brace scanning and preserving integer formatting in `telemetry.addData`.
13. **Truncated Ballistic Arc Buffer & Over-Steep Launch Trajectory (`rapierEngine.ts`, `RobotAssembly.tsx`) — FIXED:**
    - `computeTrajectoryPreview(20)` emitted 21 vertices while `RobotAssembly.tsx` allocated only 20 slots, and the `6.85 m/s` launch shot above `2.09m` (clipping off-screen). Tuned launch speed to `6.18 m/s` (~1.76m apex clearing the 65.5" HIVE mouth) and expanded GPU line buffer to 24 vertices.

---

## 3. 24 Quality-of-Life (QOL) Improvements (>=20 Target)

| # | Area | Improvement | Status |
| :---: | :--- | :--- | :--- |
| 1 | Performance / Field | **3-Tier Graphics LOD Switcher (`High CAD` / `Balanced` / `Perf LOD`)** in StatusBar, SimHud, and Command Palette, persisted in `localStorage`. | `[Implemented]` |
| 2 | Performance / Field | **Automatic Low-FPS Safeguard Toast:** Detects sustained `<22 FPS` for 4s on High CAD and offers a 1-click switch to Performance LOD without nagging. | `[Implemented]` |
| 3 | Command Palette | **Full Keyboard Navigation (`ArrowUp`/`ArrowDown`/`Enter`)** with highlighted active row and auto-scroll inside `Ctrl+K` Command Palette. | `[Implemented]` |
| 4 | Build CAD | **Smart 650ms Undo Coalescing** in `useCadStore` so typing names, sliding colors, and nudging X/Y/Z numeric fields each collapse cleanly into 1 undo step. | `[Implemented]` |
| 5 | Build CAD | **Undoable Numeric Transform Edits** in `InspectorPanel` (Position, Rotation, and Scale edits now integrate with `Ctrl+Z` / `Ctrl+Y`). | `[Implemented]` |
| 6 | Build CAD | **One-Click "Reset Color" Button** in `InspectorPanel` to restore factory vendor finish after overriding a part's color. | `[Implemented]` |
| 7 | Build CAD | **Non-Clipping Dropdowns Everywhere:** Added `pr-7 truncate` and global `select.studio-input` ellipsis padding so long vendor/subsystem names never overlap the chevron. | `[Implemented]` |
| 8 | Part Studio | **Full `Ctrl+Z` Undo & `Ctrl+Y`/`Ctrl+Shift+Z` Redo in Part Studio** plus pushing starter-template switches to history and compacting Print & Export cards to eliminate clipping on 1366×840 displays. | `[Implemented]` |
| 9 | Part Studio | **Full CSG Feature Controls:** Exposed Feature Name, Shape (`Box`/`Cylinder`), Boolean Operation (`Union`/`Cut`/`Intersect`), and XYZ Rotation angles for bosses/pockets. | `[Implemented]` |
| 10 | Navigation / Hotkeys | **Context-Aware Input Gating:** Prevent `R`/`F`/`Space`/`Shift` field controls from firing while in Build CAD, Part Studio, Pathing, or inside modals. | `[Implemented]` |
| 11 | Vision HUD | **Signed Limelight Pitch Readout Fix:** Eliminated `+-5°` formatting glitches when pitching the Limelight downward for close-range intake/neural tracking. | `[Implemented]` |
| 12 | Performance / Field | **Accurate Dynamic Tilting AprilTags in Performance LOD:** Mounted AprilTags 30-45 directly inside the procedural HIVE pivots so Performance mode keeps exact vision alignment. | `[Implemented]` |
| 13 | PID Tuner | **Responsive `ResizeObserver` Plot Redraw:** Step-response canvas now crisply re-renders on split-pane or window resizes without blurring. | `[Implemented]` |
| 14 | Exports | **Safe Deferred `URL.revokeObjectURL` Cleanup** (1000ms timeout) for `.STL`, `.GLB`, and BOM `.CSV` downloads so slower browsers never abort file saves. | `[Implemented]` |
| 15 | Build CAD | **Multi-Part Selection & Group Transform (`Shift+Click`):** Select an entire subsystem (e.g., all shooter parts) and move/rotate them together around a shared pivot. | `[Roadmap]` |
| 16 | Build CAD | **Persistent Robot Save / Share JSON (`.18cubed.json`) & `localStorage` Auto-Save:** Export/import full custom robot assemblies + PID profiles + OpModes as a single project file. | `[Roadmap]` |
| 17 | Build CAD | **Interactive 3D Point-to-Point Tape Measure Tool:** Click any two faces or hole centers on the robot to inspect exact mm/inch clearance. | `[Roadmap]` |
| 18 | Build CAD | **Live 18" Sizing Cube Overage Callouts in 3D:** Highlight which specific parts breach the 18" cube envelope with directional arrow labels. | `[Roadmap]` |
| 19 | Part Studio | **Live 3D Dimension Gizmos & Centerline Snap Grid on Sketch Plane:** Visualize hole pattern pitch circles (16/24/32mm) directly on the 3D part preview. | `[Roadmap]` |
| 20 | Java IDE | **Multi-File OpMode Creation, Rename, Delete & Reset-to-Sample:** Let teams create new `.java` OpMode tabs or restore modified starter templates with one click. | `[Roadmap]` |
| 21 | Java IDE | **Clickable "Apply PIDF to Active OpMode" Button:** Patch `PIDFCoefficients` constants directly into the open Java file instead of copy-paste only. | `[Roadmap]` |
| 22 | Pathing | **Alliance Mirroring Toggle (Red <-> Blue Auto Flip):** One-click mirror all Pedro Pathing waypoints, tangent handles, and headings across the field centerline. | `[Roadmap]` |
| 23 | Field Sim | **First-Person Driver Station Camera Preset:** Add an official Alliance Driver Station eye-level camera view alongside Orbit, Chase, and Top views. | `[Roadmap]` |
| 24 | Field Sim | **Real-Time Score Breakdown Popover:** Click the Red/Blue scoreboard cards to inspect exact points per category (HIVE Tips, Flowers, Bottom Nectar, Gardens, RP progress). | `[Roadmap]` |

---

## 4. 18 Small Optimizations (>=15 Target)

| # | Target File | Optimization | Impact | Status |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `BiobuzzFieldScene.tsx` | **Low-Poly Instanced Balls in Balanced/Performance Modes (`12×10` / `10×8` spheres vs 2,360-tri perforated GLBs)** | Cuts **~119,000 triangles/frame** (-90% on game pieces) while keeping 3 `InstancedMesh` draw calls. | `[Implemented]` |
| 2 | `BiobuzzFieldScene.tsx` | **Articulated Procedural Field in Performance Mode (~15k tris + 1-draw-call 6×6 foam tile plane vs 268.9k-tri `field.glb` and 36 tile boxes)** | Cuts total field + ball triangle count from **401k -> ~15k (-96%)** and eliminates 35 floor tile draw calls for low-end/integrated GPUs. | `[Implemented]` |
| 3 | `SceneViewport.tsx` & `PartStudioWorkspace.tsx` | **Imperative WebGL `gl.shadowMap.enabled` & `gl.setPixelRatio` Runtime Sync by Graphics Tier** (fixing R3F's mount-only `shadows` prop) | Actually disables the 1024×1024 shadow map depth pass and halves fragment fill rate live at runtime without remounting the WebGL context. | `[Implemented]` |
| 4 | `StudioEnvironment.tsx` | **Split `environmentIntensity` Effect From PMREM Cubemap Generation** | Stops destroying and re-baking the GPU PMREM cubemap every time Light/Dark theme toggles. | `[Implemented]` |
| 5 | `BiobuzzFieldScene.tsx` | **Lazy Allocation & Disposal of Procedural AprilTag `CanvasTexture`s** | Eliminates 16 unused 128×128 GPU canvas textures (~1 MB VRAM + startup CPU) when `field.glb` is active. | `[Implemented]` |
| 6 | `BiobuzzFieldScene.tsx` | **Dispose Procedural Sphere `BufferGeometry` Instances on Unmount** | Prevents GPU buffer leaks when switching between Field, Build, and Part Studio tabs. | `[Implemented]` |
| 7 | `RobotAssembly.tsx` | **Dispose Ballistic `trajectoryGeometry` & `trajectoryMaterial` on Unmount** | Eliminates GPU memory leak on repeated workspace mode switches. | `[Implemented]` |
| 8 | `BiobuzzFieldScene.tsx` | **Lazy-Skip `elements.glb` Fetch in Balanced/Performance Modes** | Avoids GLB parse + vertex-baking loop when low-poly balls are active. | `[Implemented]` |
| 9 | `BiobuzzFieldScene.tsx` | **`frustumCulled={false}` on Game Piece `InstancedMesh`es** | Fixes culling glitches and skips redundant per-frame bounding sphere frustum checks on 3 always-in-arena meshes. | `[Implemented]` |
| 10 | `useCadStore.ts` | **650ms Undo Coalescing Before `cloneParts()`** | Avoids deep-cloning 30+ part objects on every single character typed or color-picker drag event. | `[Implemented]` |
| 11 | `PartStudioWorkspace.tsx` | **Atomic `{ design, history }` State Update** | Eliminates double React renders and double deep-clones per CSG edit under React 19 StrictMode. | `[Implemented]` |
| 12 | `ProceduralPartMesh.tsx` | **Shared Cached `MeshStandardMaterial` Pool** (instead of inline `<meshStandardMaterial>` per sub-mesh) | Reduces shader uniform rebinds across chassis channels, wheels, motors, and intake assemblies per frame. | `[Implemented]` |
| 13 | `ProceduralPartMesh.tsx` | **Instanced Mecanum Barrel Rollers (1 `InstancedMesh` vs 10 `<mesh>` per wheel)** | Cuts **40 draw calls down to 4 draw calls** on Mecanum drivetrains. | `[Implemented]` |
| 14 | `useJavaEmulator.ts` & `emulatorWorker.ts` | **Skip Full `postMessage` Sensor Clone When `SharedArrayBuffer` Is Active** | Writes all scalar sensors lock-free into `SAB` and posts compact `DELTA` messages only on gamepad/neural changes or low-rate current ticks. | `[Implemented]` |
| 15 | `holeDetector.ts` | **3D Spatial Hash Grid for Cylindrical Bore Clustering** | Replaces `O(N^2)` inner BFS neighbor scan across radial vertices with `O(N)` 27-neighbor hash cell lookup for dense `.STEP` meshes. | `[Implemented]` |
| 16 | `customCadKernel.ts` | **Web Worker Offloading for `three-bvh-csg` Boolean Rebuilds** | Keeps Part Studio UI at locked 60 FPS even when stacking 10+ multi-hole patterns simultaneously. | `[Roadmap]` |
| 17 | `BiobuzzGlbField.tsx` | **Merge Static Field Primitives by Material (Walls, Flowers, Frames)** | Reduces GLB draw calls from ~34 sub-primitives down to ~8 batched meshes without altering geometry. | `[Roadmap]` |
| 18 | `rapierEngine.ts` | **Pre-Allocated Reusable `GamePieceSnapshot` Array Buffer** | Eliminates allocating 112 fresh JS objects per rendered frame across `getLiveFrame()` + `getGamePieces()`. | `[Implemented]` |
