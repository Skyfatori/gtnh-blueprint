# Cosmic Hands Meteor Frame (v2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild `shell/design.jsx` with anatomically sculpted upward-cradling voxel Cosmic Hands around the `R_meteor = 34` meteor using a 14-stop Grimstone-free GTNH dark-stone shade palette, multi-step SDF AO, and zero keep-out shaving or purple accents.

**Architecture:** Three-stage procedural SDF pipeline inside `shell/design.jsx`: (1) canonical local-space right-hand SDF (`sdCanonicalPalm`, `evalCanonicalHand`) with parameterized FK finger/thumb rigs (`makeHandRig`) and anatomical `detailOut` masks, (2) 100% rigid orthonormal world frames (`makeBasisFrame`) placing Left (`det = -1`) and Right (`det = +1`) hands symmetrically upward around `(0, 0, 0)`, and (3) hollow surface-shell extraction shaded by 4-step `d0`-corrected AO, symmetric wrap diffuse, underside lift, and meteor rim bounce sampled across a 14-stop monotonic `gradientSampler`.

**Tech Stack:** Node.js v24 (ESM), React 18 (declarative `<Structure>` / `<Block>` / `<GradientStrip>`), Babel standalone UMD, `gtnh-blueprint` (`library/dist/index.js`), `catalog.json`.

**Spec:** `docs/superpowers/specs/2026-12-11-cosmic-hands-v2-design.md`

## Global Constraints

- Meteor sphere centered at `(0, 0, 0)` with `R_meteor = 34`; raw hand SDF must satisfy `minDist >= 36.0` with `shavedByKeepOut === 0` (no `smax` keep-out clipper).
- Zero drop-column violations (`wy > 34 && Math.hypot(wx, wz) < 34` has `0` voxels) and `12–18` block front-center air gap between Left and Right fingertips.
- Zero boundary-clipped voxels (`x in [1..SX-2]`, `y in [1..SY-2]`, `z in [1..SZ-2]`) and `nonShellInteriorCubes === 0`.
- `100%` full opaque `faces=1` isotropic cubes from GTNH 2.9 Survival-accessible mods; zero `chisel:grimstone@*`, zero anisotropic/pillar blocks (`deepslate@0`, `blackstone@0`), zero `concrete_powder`/`GalacticraftAmunRa`/`GalaxySpace`, zero purple/violet accents, zero `<Slab>`/`<Stairs>`/`<ArchShape>`/`<Strip>`/`<Corner>`.
- `shell/design.jsx` must stay purely declarative (no React hooks/state) and export cleanly via `node shell/export.mjs out/cosmic-hands.schematic` with exit code `0`.

## Review Focus

1. **Silent keep-out amputation (`shavedByKeepOut > 0` or `minDist < 36.0`):** Pinned in Task 1 & Task 3 — `test/cosmic-hands.mjs` explicitly asserts `minDist >= 36.0` and zero difference between raw hand SDF and `evalWorld`.
2. **Inverted finger order or wrong handedness (`detL !== -1`, `detR !== +1`, or Pinky above Middle):** Pinned in Task 1 & Task 3 — `test/cosmic-hands.mjs` asserts `detL === -1`, `detR === +1`, `Middle_Tip.y > Thumb_Tip.y`, and `Index_MCP.y > Thumb_Tip.y` in world coordinates.
3. **Dynamic-range collapse or banned/unknown palette blocks:** Pinned in Task 1 & Task 4 — `test/cosmic-hands.mjs` inspects `library/src/generated/catalog.json` and `STONE_WAYPOINTS` to reject Grimstone, anisotropic blocks, purple blocks, or unknown keys, and asserts every one of the 14 stops has `count > 0` with top-3 highlights `>= 3%`.
4. **AO early-reject cliff or blind palm hollow (`ao > 1.0` or `palmHollow` AO `>= 0.95`):** Pinned in Task 1 & Task 4 — `test/cosmic-hands.mjs` samples `computeAO()` at the inner palm hollow center, dorsal wrist cut, and fingertips, asserting `palmHollowAO < 0.85` and `0.12 <= ao <= 1.0` everywhere.
5. **Bounding-box clipping or non-hollow interior (`clippedBoundaryVoxels > 0` or `nonShellInteriorCubes > 0`):** Pinned in Task 1 & Task 3/4 — `test/cosmic-hands.mjs` checks every emitted `<Block>` against `[1..SX-2, 1..SY-2, 1..SZ-2]` and verifies every emitted voxel has at least one 6-neighbor air cell.

---

### Task 1: Create Automated Geometry, Palette, Shading & 3-View Audit Script (`test/cosmic-hands.mjs`)

**Files:**
- Create: `test/cosmic-hands.mjs`
- Reads: `shell/design.jsx`, `library/src/generated/catalog.json`, `library/dist/index.js`

**Interfaces:**
- Consumes from `shell/design.jsx` (`globalThis.__cosmicHandCanonical`): `{ SIZE, CX, CY, CZ, R_METEOR, R_SAFE, STONE_WAYPOINTS, LEFT_RIG, RIGHT_RIG, LEFT_FRAME, RIGHT_FRAME, evalCanonicalHand, evalFrame, evalWorld, computeAO }`
- Produces: Executable Node assertion suite `node test/cosmic-hands.mjs` printing Stage 3 metrics, palette counts, AO probe readings, and Front (`XY`), Top (`XZ`), and Side (`ZY`) ASCII projections, exiting `0` on full pass or `1` on any assertion failure.

- [ ] **Step 1: Write `test/cosmic-hands.mjs` covering all 5 Review Focus gates and Spec acceptance criteria**

Load `shell/design.jsx` via Babel + `library/dist/index.js` (mirroring `shell/export.mjs`'s headless React walker to capture emitted `<Structure>` / `<Block>` ops), then assert:
1. **Stage 1 Canonical Metrics:** At `lz = 18`, `evalCanonicalHand` spans `widthY >= 26`, `thickX` in `8..11` (and hollow center `lx` span at `(0, 18)` `>= 8.0`); at `lz = 36..38`, adjacent finger bases have `1..3` blocks air gap; `evalCanonicalHand` at `lz = -12` returns `>= 11` (no `10.0` early-reject cliff inside AO reach); inner wrist center `lz = 0.5, ly = 0, lx = 0` is recessed (`d > 0`) relative to `lz = 1.5`.
2. **Stage 2 & 3 World Clearances + Handedness:** `detL === -1`, `detR === +1`; `minDist >= 36.0`; `shavedByKeepOut === 0` (`evalWorld` matches raw `Math.min(dL, dR)`); `dropColViolations === 0`; `clippedBoundaryVoxels === 0`; `nonShellInteriorCubes === 0`; `Middle_Tip.y > Thumb_Tip.y` and `Index_MCP.y > Thumb_Tip.y` on both hands; front fingertip air gap between Left and Right Index/Middle tips in `12..18`; vertical world span covers `wy <= -24` to `wy >= +32`.
3. **Palette & Dynamic Range:** Every key in `STONE_WAYPOINTS` exists in `catalog.json` with `shape === "cube"`, `alpha === "opaque"`, `light === 0`, `new Set(faces).size === 1`, non-Grimstone (`!/grimstone/i`), monotonically increasing CIELAB `L*`; emitted `<Block>` ops contain `0` purple/accent blocks (`!/greenscreen|voidstone|neonite|antiBlock|crystalBlock|amethyst/i`), all 14 stops have `count > 0`, and combined top-3 brightest stops `>= 3%` of shell blocks.
4. **AO Probes:** `computeAO(palmHollowWorld)` `< 0.85` and wrist/dorsal probes satisfy `0.12 <= ao <= 1.0`.
5. **3-View ASCII Silhouettes:** Render compact `Front (XY)`, `Top (XZ)`, and `Side (ZY)` ASCII maps (`#` = hand voxel, `o` = meteor `R=34` reference circle) to stdout for visual silhouette verification.

- [ ] **Step 2: Run `node test/cosmic-hands.mjs` against current `shell/design.jsx` to verify RED baseline**

Run: `node test/cosmic-hands.mjs`
Expected: FAIL (`exit 1`) reporting v1 failures (keep-out shaving, `minDist` / thumb orientation, Grimstone/anisotropic blocks, purple accents, dynamic range collapse, and missing `computeAO` / `LEFT_RIG`).

- [ ] **Step 3: Commit baseline test**

```powershell
git add test/cosmic-hands.mjs
git commit -m "test: add cosmic-hands v2 geometry, palette, and shading audit"
```

---

### Task 2: Rebuild Stage 1 Canonical Hand Geometry & Parameterized Rig (`shell/design.jsx`)

**Files:**
- Modify: `shell/design.jsx:96-352` (Stage 1 SDF primitives, `makeHandRig`, `sdCanonicalPalm`, `evalCanonicalHand`)
- Test: `test/cosmic-hands.mjs`

**Interfaces:**
- Consumes: SDF primitives (`smin`, `smax`, `sdSphere`, `sdEllipsoid`, `sdRoundCone`, `clamp`, `mix`, `smoothstep`, `norm3`)
- Produces:
  - `makeHandRig(overrides = {}) -> { fingers, thumb }`
  - `sdCanonicalPalm(lx, ly, lz, detailOut?) -> number`
  - `evalCanonicalHand(lx, ly, lz, rig, detailOut?) -> number` populating `detailOut = { creviceShadow, ridgeHighlight, isWristCut, isInner }`

- [ ] **Step 1: Implement `makeHandRig(overrides)` with Spec Stage 1 proportions and hover-flick curl easing**

Use exact canonical MCP anchors (`[0, 11.8, 34.0]`, `[0, 3.5, 36.0]`, `[0, -4.8, 34.0]`, `[0, -12.4, 30.0]`), segment lengths (`[15,10,7.5]`, `[17,11,8]`, `[15.5,10,7.5]`, `[12,8,6]`), tapered radii, and opposable thumb anchored at `[3.2, 13.0, 11.5]` (`lengths: [14.0, 11.0]`, `radii: [4.5, 3.5, 2.5]`). Parameterize `fingerSplay`, `fingerCurls`, `thumbYaw`, `thumbPitch`, `thumbCurls` via `overrides` with clean canonical defaults.

- [ ] **Step 2: Implement `sdCanonicalPalm` and `evalCanonicalHand(lx, ly, lz, rig, detailOut)`**

Include:
- Palm slab (`lz = 0..36`, width `~20..31`, half-thickness `4.9..5.25`), thenar mound, hypothenar ridge, 4 dorsal extensor tendons + MCP bumps, and calibrated concave palm hollow (`lx` thickness at `(0, 18)` `>= 8.2`, overall `midPalm` `thickX` in `8..11`).
- Isolated per-finger `dFinger` accumulation (with `+0.35` PIP/DIP joint swell `smin(..., 0.8)`) combined across fingers via `Math.min`, then blended into `dPalm` with `smin(dPalm, dFingers, 2.0)`.
- Opposable thumb blended via `smin(d, dThumb, 3.0)`.
- Flat wrist cut at `lz = 0`: outer 1-block bevel chamfer (`lz < 1.2`) plus true 1-block recessed inner plate (`smax` shallow cylinder/ellipsoid at `lz < 1.2`, keeping outer rim raised and crisp).
- Widened early-reject envelope (`lz < -16 || lz > 88 || Math.abs(ly) > 48 || lx < -26 || lx > 52`) returning `Math.max(10.0, Math.abs(lz) - 2)` or simple outer box distance so 12-block AO probes never hit a discontinuous `10.0` jump.
- Populate `detailOut` with normalized `[0..1]` anatomical modulation masks (`creviceShadow`, `ridgeHighlight`, `isWristRim`, `isWristRecess`, `isFingertip`), removing all `violetMask` logic.

- [ ] **Step 3: Run Stage 1 checks in `node test/cosmic-hands.mjs`**

Run: `node test/cosmic-hands.mjs`
Expected: Stage 1 canonical assertions (palm width `>= 26`, palm thickness `8..11` including hollow `>= 8.0`, knuckle gap `1..3` blocks, wrist recess, expanded AO bounds) PASS; Stage 2/3 pose & Stage 4 palette checks still fail until Tasks 3–4.

- [ ] **Step 4: Commit Stage 1 canonical hand**

```powershell
git add shell/design.jsx
git commit -m "feat: rebuild Stage 1 canonical hand SDF and parameterized rig"
```

---

### Task 3: Implement Stage 2 Upward-Cradling Rigid Frames & Tune Clearances (`shell/design.jsx`)

**Files:**
- Modify: `shell/design.jsx:1-12, 353-464` (`SIZE`, `CX`, `CY`, `CZ`, `R_SAFE`, `makeBasisFrame`, `LEFT_FRAME`, `RIGHT_FRAME`, `LEFT_RIG`, `RIGHT_RIG`, `evalFrame`, `evalWorld`)
- Test: `test/cosmic-hands.mjs`

**Interfaces:**
- Consumes: `evalCanonicalHand`, `makeHandRig`, `norm3`, `cross`, `dot`
- Produces:
  - `R_SAFE = 36.0`, expanded `SIZE` and `[CX, CY, CZ]`
  - `makeBasisFrame({ palmCenter, palmLocalZ, ezDir, exHint, handedness }) -> { origin, ex, ey, ez, handedness }`
  - `LEFT_FRAME` (`det = -1`), `RIGHT_FRAME` (`det = +1`), `LEFT_RIG`, `RIGHT_RIG`
  - `evalWorld(wx, wy, wz, detailOut?) -> number` (pure `Math.min(dL, dR)`, zero `smax` keep-out clipper)

- [ ] **Step 1: Replace `makeHandFrame` with `makeBasisFrame` and set initial Direction-1 frames & expanded `SIZE`**

Set `R_SAFE = 36.0`, `SIZE = [168, 112, 112]`, `[CX, CY, CZ] = [84, 52, 48]`. Configure `LEFT_FRAME` (`handedness: -1`, `ex.z < 0` dorsal tilt, `ezDir` upward-inward-forward, `ey` forward-down) and `RIGHT_FRAME` (`handedness: +1`, `ex.z > 0` open concave palm, `ezDir` upward-inward-forward, `ey` forward-down), with `LEFT_RIG` slightly more splayed across the upper-left-front face and `RIGHT_RIG` fanned smoothly along the right-front edge. Remove `smax(d, R_SAFE - rMeteor, 0.8)` from `evalWorld`.

- [ ] **Step 2: Run `node test/cosmic-hands.mjs` and inspect 3-view ASCII + clearance table**

Run: `node test/cosmic-hands.mjs`
Inspect `minDist`, per-finger/thumb surface clearances, `dropColViolations`, `clippedBoundaryVoxels`, front fingertip air gap, vertical `wy` coverage, and the Front/Top/Side ASCII projections against `Hand reference.png`.

- [ ] **Step 3: Tune `LEFT_FRAME` / `RIGHT_FRAME` / `LEFT_RIG` / `RIGHT_RIG` (and `SIZE` if needed)**

Adjust `palmCenter`, `ezDir`, `exHint`, and per-hand FK curl/splay angles until ALL geometry assertions pass (`minDist >= 36.0`, `shavedByKeepOut === 0`, `detL === -1`, `detR === +1`, `dropColViolations === 0`, `clippedBoundaryVoxels === 0`, `nonShellInteriorCubes === 0`, front gap `12..18`, full `wy` framing matching `Hand reference.png`).

- [ ] **Step 4: Commit Stage 2 upward-cradling placement**

```powershell
git add shell/design.jsx
git commit -m "feat: place upward-cradling asymmetric hands with >=36 clearance"
```

---

### Task 4: Implement 14-Stop Grimstone-Free Palette & 3D Anatomical Shading (`shell/design.jsx`)

**Files:**
- Modify: `shell/design.jsx:13-33, 465-596` (`STONE_WAYPOINTS`, `computeAO`, `LIGHT_DIR`, `buildCosmicHandsOps`)
- Test: `test/cosmic-hands.mjs`

**Interfaces:**
- Consumes: `evalWorld`, `evalFrame`, `distField`, `detailOut`, `gradientSampler`
- Produces:
  - 14-stop `STONE_WAYPOINTS` (zero Grimstone, zero anisotropic blocks, zero purple accents)
  - `computeAO(wx, wy, wz, nx, ny, nz, d0) -> number`
  - Updated `buildCosmicHandsOps()` emitting 100% hollow surface-shell `<Block>` ops and `<GradientStrip>`

- [ ] **Step 1: Replace `STONE_WAYPOINTS` with the 14-stop Survival palette and delete all purple accent constants/branches**

Insert the 14 verified `faces=1` blocks from `minecraft:coal_block@0` (`L*=4.7`) through `minecraft:cobblestone@0` (`L*=53.3`), remove `PURPLE_LAPIS`, `MAGENTA_LAPIS`, `VOIDSTONE`, and remove the `violetMask` branch in `buildCosmicHandsOps`. Configure `gradientSampler(STONE_WAYPOINTS, STONE_WAYPOINTS.length, { mode: "noise", randomness: 0.24, scale: 6, octaves: 2, seed: 17 })`.

- [ ] **Step 2: Implement 4-step `d0`-corrected `computeAO` and symmetric anatomical shading**

- `computeAO(wx, wy, wz, nx, ny, nz, d0)`: steps `[1.5, 3.5, 7.0, 12.0]`, weights `[1.0, 0.6, 0.36, 0.216]`, `occ += w * clamp(1 - (evalWorld(...) - d0) / s, 0, 1)`, returning `clamp(1 - 1.35 * (occ / wsum), 0.12, 1.0)`.
- `LIGHT_DIR = norm3([0.0, 0.74, 0.67])`; wrap diffuse `clamp((dot(n, LIGHT_DIR) + 0.45) / 1.45, 0, 1)`; underside lift `+0.14 * clamp(-n[1], 0, 1)`; distance-attenuated meteor rim `meteorFacing * (0.55 + 0.45 * smoothstep(72, 36, Math.hypot(wx, wy, wz)))`; anatomical modulation from `detailOut` (`-creviceShadow`, `+ridgeHighlight`, wrist rim/recess); power curve mapped to `[0.02, 0.96]`.
- Expose `STONE_WAYPOINTS` and `computeAO` on `globalThis.__cosmicHandCanonical` for audit verification.

- [ ] **Step 3: Run `node test/cosmic-hands.mjs` and verify every palette, AO, and dynamic-range assertion passes**

Run: `node test/cosmic-hands.mjs`
Expected: PASS (`exit 0`), all 14 blocks used with top-3 highlights `>= 3%`, `palmHollowAO < 0.85`, zero banned/unknown blocks.

- [ ] **Step 4: Commit palette & shading upgrade**

```powershell
git add shell/design.jsx
git commit -m "feat: add 14-stop dark-stone palette, 4-step AO, and anatomical shading"
```

---

### Task 5: Full Verification, Headless `.schematic` Export & Live Viewer Check

**Files:**
- Produces: `out/cosmic-hands.schematic` (gitignored export output; verify only, do not commit binary schematic unless requested)

- [ ] **Step 1: Run all relevant verification scripts**

Run:
```powershell
node test/cosmic-hands.mjs
node test/gradient.mjs
node shell/export.mjs out/cosmic-hands.schematic
```
Expected: All three commands exit `0`; `export.mjs` prints `OK  out\cosmic-hands.schematic`, zero unknown blocks, zero out-of-bounds problems, and material distribution matching the 14 stone stops.

- [ ] **Step 2: Verify live preview hot-reload on `http://127.0.0.1:7777/`**

Inspect the running dev server (`node shell/dev-server.mjs`) or use the browser subagent to confirm `http://127.0.0.1:7777/` renders the Cosmic Hands cleanly with zero magenta unknown-block cubes and matches the upward-cradling pose of `Hand reference.png`.

---

## Self-Review

1. **Spec coverage:** Every spec item is mapped to a task — Stage 1 canonical anatomy & widened early-reject + wrist recess (Task 2), Stage 2 upward-cradling `makeBasisFrame` + `R_SAFE = 36` + zero `smax` shaving + expanded `SIZE` (Task 3), 14-stop Grimstone-free palette + zero purple accents + 4-step `d0`-corrected AO + symmetric wrap diffuse + underside lift + meteor rim + anatomical modulation (Task 4), and automated Stage 3 + 3-view ASCII + headless `.schematic` export + live viewer check (Tasks 1 & 5).
2. **Step scan:** Every step specifies exact functions, inputs, formulas, commands, and expected outputs without vague placeholders.
3. **Type & name consistency:** `SIZE`, `CX`, `CY`, `CZ`, `R_METEOR`, `R_SAFE`, `STONE_WAYPOINTS`, `makeHandRig`, `LEFT_RIG`, `RIGHT_RIG`, `makeBasisFrame`, `LEFT_FRAME`, `RIGHT_FRAME`, `sdCanonicalPalm`, `evalCanonicalHand`, `evalFrame`, `evalWorld`, `computeAO`, and `globalThis.__cosmicHandCanonical` match verbatim across Tasks 1–4.
4. **Review Focus coverage:** All 5 failure modes in Review Focus are explicitly tested by `test/cosmic-hands.mjs` in Tasks 1, 3, and 4.
5. **Proportion:** Concise task list without duplicating full code transcripts.
