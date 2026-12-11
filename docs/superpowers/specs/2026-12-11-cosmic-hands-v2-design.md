# Cosmic Hands Meteor Frame (v2) — Design Specification

**Date:** 2026-12-11  
**Target file:** `shell/design.jsx`  
**Reference inputs:** `corrective_agent_prompt_for_cosmic_hands.txt`, `Hand reference.png`, `dark gradiant.png`, `cosmic_hands_meteor_build_guide.txt`

---

## 1. Intent & Why

Full rebuild of the hollow 3D sculpted voxel **Cosmic Hands** framing a `R_meteor = 34` GTNH Blood Magic meteor centered at world `(0, 0, 0)`.

The v1 implementation in `shell/design.jsx` suffered from severe geometric and shading defects confirmed by audit:
1. **Amputated digits:** Both thumbs (`r = 29.8–31.2`) and six fingertips were sheared off by the keep-out guard `smax(d, R_SAFE - rMeteor, 0.8)` at `R_SAFE = 40.0`.
2. **Inverted finger order & displaced pose:** `mirrorY: true` on a horizontal `+Z` orientation placed Pinky on top (`+Y`) and Index at the bottom (`-Y`), while wrist origins at `z = -6` pushed palm centers ~15 blocks too far forward and left the top and bottom poles of the meteor unframed (`wy ∈ [-25, +25]`).
3. **Collapsed dynamic range & broken AO:** `86.2%` of shell voxels collapsed into 5 dark blocks (top 3 highlight blocks totaled `0.1%`), single-step AO without `d0` subtraction read `1.00` inside the 14-block-wide palm hollow, `LIGHT_DIR.x = -0.28` created left/right asymmetry and double-darkened `-Y` undersides, and `gradientSampler` passed `steps === waypoints.length` making `spacing: "distance"` a no-op.
4. **Anisotropic & dead-code accent artifacts:** `etfuturum:deepslate@0` (pillar, `+3.0 L*` top-vs-side shift) and `etfuturum:blackstone@0` (`TB≠S`) striped diagonal curves, `chisel:grimstone` was undesired, and `violetMask` produced random confetti while joint/wrist channels were dead code.

v2 replaces both geometry and shading with a clean, verified 3-stage pipeline matching the upward-cradling asymmetric silhouette of `Hand reference.png` and using a smooth 14-stop Survival-friendly dark-stone palette.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **Real human hand anatomy via 3-stage pipeline:**
  - Stage 1: Canonical axis-aligned local right-hand SDF (`det = +1`) with sculpted palm, concave hollow, thenar/hypothenar pads, 4 dorsal tendons, tightly packed MCP knuckles, tapered fingers with joint swells and hover-flick curl easing, opposable thumb, and chamfered + recessed flat wrist cut.
  - Stage 2: Parameterized FK curl/splay overrides + 100% rigid orthonormal placement frames (`makeBasisFrame`) cradling the `R_meteor = 34` sphere from low-outer wrists upward and inward (`Hand reference.png` Direction 1).
  - Stage 3: Automated verification of Stage 3 anatomical sanity metrics, clearances, 3-view ASCII silhouettes, and 14-stop material distribution.
- **100% hollow surface shell** (`nonShellInteriorCubes === 0`) constructed exclusively of **100% full opaque blocks**.
- **Pure dark-stone gradient shading** using GTNH 2.9 Survival-accessible, isotropic (`faces = 1`) blocks including bricks/cracked stone bridges, excluding `chisel:grimstone`.

### Non-Goals
- No purple, violet, magenta, or emissive crystal accents (`ExtraUtilities:greenscreen`, `chisel:voidstone`, `chisel:neonite`, `chisel:antiBlock`, etc. removed).
- No placeholder meteor sphere blocks in the exported `.schematic` (the player spawns the real Blood Magic meteor in-game).
- No `<Slab>`, `<Stairs>`, `<ArchShape>`, or Forge Multipart `<Strip>`/`<Corner>` microblocks on the hands.

### Anti-Goals
- **Zero keep-out shaving (`shavedByKeepOut === 0`):** No `smax` keep-out clipper silently amputating fingers or thumbs; `R_safe >= 36.0` must hold naturally on the raw hand SDF.
- **Zero anisotropic or pillar blocks** (`etfuturum:deepslate@0`, `etfuturum:blackstone@0`, etc. banned).
- **Zero `chisel:grimstone@*` blocks.**
- **Zero gravity-affected blocks** (`concrete_powder`, `gravel`, `sand`).
- **Zero late-game planet-tier blocks** (`GalacticraftAmunRa`, `GalaxySpace`).

---

## 3. Technical Constraints

- **Meteor anchor:** `(0, 0, 0)` in world coordinates; `R_meteor = 34`.
- **Keep-out clearance:** `minDistanceToMeteorCenter >= 36.0` across all solid hand voxels, with `shavedByKeepOut === 0`.
- **Drop column clearance:** `wy > 34 && Math.hypot(wx, wz) < 34` must contain `0` hand voxels.
- **Front fingertip gap:** `12–18` blocks of clear air between Left and Right fingertips across the front center.
- **Bounding box:** Expand `SIZE` and `[CX, CY, CZ]` (initial target `SIZE = [168, 112, 112]`, `[CX, CY, CZ] = [84, 52, 48]`, tunable during Stage 2 fitting) so `clippedBoundaryVoxels === 0` (all voxels strictly inside `[1..SX-2, 1..SY-2, 1..SZ-2]`).
- **Shell integrity:** `nonShellInteriorCubes === 0`.
- **Declarative React output:** `shell/design.jsx` must remain purely declarative (`<Structure>` + `<Block>` / `<GradientStrip>`) with zero React state/effects so `node shell/export.mjs` succeeds cleanly.

---

## 4. Approaches Considered & Chosen

- **Rejected — Non-linear spherical SDF warp:** Distorts wrist cross-sections and palm proportions, violating the rigid-matrix requirement.
- **Approach 1 — Fixed canonical FK + rigid matrices:** Uses identical joint angles for both hands; simpler, but restricts the natural asymmetry between the Left Hand (splayed across upper-left-front showing dorsal side) and Right Hand (more upright showing concave inner palm).
- **Approach 2 (Chosen) — Single canonical anatomical skeleton + parameterized FK overrides + rigid orthonormal frames + 3-view audit:** Keeps Stage 1 palm, proportions, and segment lengths unified and rigid-matrix placement 100% unwarped, while exposing light per-hand FK curl/splay parameters (`makeHandRig`) and validating silhouette & clearances via automated Stage 3 metrics + Front/Top/Side ASCII projections.

---

## 5. Detailed Design

### A. Stage 1 — Canonical Local-Space Hand (`det = +1`)
Local coordinate convention:
- `lz = 0` at flat wrist cut plane; fingers extend toward `+lz`.
- `+lx` = inner palm face; `-lx` = dorsal back of hand.
- `ly`: `+ly` = Index / Thumb side; `-ly` = Pinky side.

Key anatomical rules:
1. **Solid Palm (`lz = 0..36`):** Width (`ly`) tapers smoothly from `~20` at `lz = 0` to `~31` across the knuckle ridge (`lz = 32..36`). Thickness (`lx`) is `9–11` across the slab body (`midPalm` at `lz = 18` spans `>= 26` wide and `8–11` thick). Includes:
   - **Thenar Mound:** Teardrop ellipsoid bulging `+lx` on the `+ly, low-lz` quadrant (`lz = 6..24`).
   - **Hypothenar Ridge:** Elongated pad along the `-ly` edge (`lz = 4..30`).
   - **Concave Palm Hollow:** Smooth subtraction (`smax`) on the `+lx` center (`lz = 14..28`, `ly = -6..6`) calibrated so minimum remaining palm thickness at the hollow center stays `>= 8.2` blocks (never thinning below `8`).
   - **Dorsal Tendons & MCP Bumps:** 4 extensor tendon ridges fanning on `-lx` from wrist toward each MCP anchor, plus subtle dorsal MCP knuckle spheres.
2. **Tightly Packed Knuckle Ridge (MCP Anchors):**
   - Index `(0, +11.8, 34.0)`, Middle `(0, +3.5, 36.0)`, Ring `(0, -4.8, 34.0)`, Pinky `(0, -12.4, 30.0)`. Adjacent proximal bases have `1–3` blocks of air gap (verifiable at `lz = 36..38`).
3. **Tapered Fingers & Per-Finger `smin` Isolation:**
   - Segment lengths (Proximal / Intermediate / Distal): Index `15.0/10.0/7.5` (`32.5`), Middle `17.0/11.0/8.0` (`36.0`), Ring `15.5/10.0/7.5` (`33.0`), Pinky `12.0/8.0/6.0` (`26.0`).
   - Radii (base → PIP → DIP → tip): Index `3.6→2.9→2.3→1.85`, Middle `3.8→3.1→2.4→1.95`, Ring `3.5→2.8→2.2→1.80`, Pinky `3.0→2.3→1.8→1.45`.
   - Compute each finger's SDF (`dFinger`) independently with `+0.35` joint swell `smin`, then combine fingers with `Math.min` (preventing cross-finger `smin` webbing bloat) before blending into the palm with `smin(dPalm, dFingers, 2.0)`.
   - Distal joint curl eases off (`~10–12°`) for hover-flick tension.
4. **Opposable Thumb:** Anchored on the thenar mound (`[3.2, 13.0, 11.5]`), lengths `14.0 / 11.0`, radii `4.5 → 3.5 → 2.5`, fused into the palm with `smin(..., 3.0)`.
5. **Flat Wrist Cut (`lz = 0`):** Clipped with `Math.max(d, -lz)`, featuring a 1-block outer rim bevel chamfer (`lz < 1.2`) **and** a genuine 1-block recessed inner plate (`lz < 1.2` inside the inner core of the wrist cross-section, leaving a crisp outer rim).
6. **Widened Early-Reject Bounds:** Expand `evalCanonicalHand` bounding-box early-reject to `lz < -16 || lz > 88 || Math.abs(ly) > 48 || lx < -26 || lx > 52` so `12.0`-block AO probes outward from the wrist cut or dorsal surface never hit a false `10.0` cliff.

### B. Stage 2 — Upward-Cradling Asymmetric Rigid Frames (Direction 1)
Build orthonormal frames via `makeBasisFrame({ palmCenter, palmLocalZ = 18, ezDir, exHint, handedness })`:
- `ez = norm3(ezDir)` (wrist-to-knuckle axis)
- `ex = norm3(exHint - dot(exHint, ez) * ez)` (inner palm normal)
- `ey = handedness > 0 ? norm3(cross(ez, ex)) : norm3(cross(ex, ez))` (ensuring `det = +1` for Right Hand and `det = -1` for Left Hand)
- `origin = palmCenter - palmLocalZ * ez`

Target poses (with zero non-rigid scaling/warping):
- **Left Hand (`-X`, `handedness: -1`, `det = -1`):** Wrist low-left-back, reaching upward (`+Y`) and slightly forward (`+Z`). Rolled slightly forward (`ex.z < 0`) so its dorsal back tilts toward the front camera, while `ey` points `+Z / -Y` so the thumb frames the lower-left-front arc and the four splayed fingers arch across the upper-left face (`wy` spanning roughly `-28..+38`).
- **Right Hand (`+X`, `handedness: +1`, `det = +1`):** Wrist low-right-back, reaching upward (`+Y`) and slightly forward (`+Z`). Held more upright/open (`ex.z > 0`) so its concave inner palm is visible from the front camera, while `ey` points `+Z / -Y` so the thumb frames the lower-right-front arc and the four fingers fan smoothly along the upper-right rim (`wy` spanning roughly `-27..+38`).
- **Raw SDF Clearance:** No `smax` keep-out cutter; `evalWorld(wx, wy, wz)` is strictly `Math.min(dL, dR)` so any intrusion inside `R_SAFE = 36.0` must be resolved by adjusting frame pose / FK angles rather than shearing geometry.

### C. 14-Stop Grimstone-Free Survival Dark-Stone Palette
All 14 blocks verified in `library/src/generated/catalog.json` as `shape: "cube"`, `alpha: "opaque"`, `light: 0`, `faces: 1` (isotropic across all 6 faces), neutral-to-cool chroma (`C* <= 3.6`), zero Grimstone, strictly monotonic CIELAB `L*` (`4.7 → 53.3`, max step `ΔL* = 6.9`):

| Slot | Registry Key | Display Name | Hex | L* | ΔL* | Contrast |
|---:|---|---|---|---:|---:|---:|
| 0 | `minecraft:coal_block@0` | Block of Coal | `#101010` | 4.7 | — | 0.033 |
| 1 | `appliedenergistics2:tile.BlockSkyStone@0` | Sky Stone | `#1d1f1f` | 11.6 | +6.9 | 0.021 |
| 2 | `appliedenergistics2:tile.BlockSkyStone@2` | Sky Stone Brick | `#222423` | 14.0 | +2.4 | 0.042 |
| 3 | `Railcraft:cube@6` | Abyssal Stone | `#2c2c2c` | 18.0 | +4.0 | 0.035 |
| 4 | `ProjRed\|Exploration:projectred.exploration.stone@2` | Basalt Cobblestone | `#303030` | 19.9 | +1.9 | 0.055 |
| 5 | `gregtech:gt.blockgranites@1` | Black Granite Cobblestone | `#3a383a` | 23.8 | +3.9 | 0.074 |
| 6 | `etfuturum:deepslate_bricks@1` | Cracked Deepslate Bricks | `#414141` | 27.5 | +3.8 | 0.089 |
| 7 | `etfuturum:deepslate_bricks@0` | Deepslate Bricks | `#474747` | 30.2 | +2.6 | 0.086 |
| 8 | `etfuturum:cobbled_deepslate@0` | Cobbled Deepslate | `#4d4d51` | 32.9 | +2.7 | 0.082 |
| 9 | `BiomesOPlenty:ashStone@0` | Ash Stone | `#565656` | 36.6 | +3.7 | 0.042 |
| 10 | `chisel:nucrete@1` | Structural Concrete | `#5f5f5d` | 40.3 | +3.7 | 0.049 |
| 11 | `etfuturum:tuff@0` | Tuff | `#6c6d67` | 45.8 | +5.5 | 0.080 |
| 12 | `minecraft:stonebrick@2` | Cracked Stone Bricks | `#767676` | 49.6 | +3.9 | 0.073 |
| 13 | `minecraft:cobblestone@0` | Cobblestone | `#807f80` | 53.3 | +3.7 | 0.115 |

Sampled via `gradientSampler(STONE_WAYPOINTS, STONE_WAYPOINTS.length, { mode: "noise", randomness: 0.24, scale: 6, octaves: 2, seed: 17 })` (omitting unused `spacing`/`uniformity` since `steps === waypoints.length`).

### D. 3D Shading & Anatomical Surface Modulation
1. **4-Step `d0`-Corrected SDF Ambient Occlusion:**
   Probe at `steps = [1.5, 3.5, 7.0, 12.0]` along surface normal `n` using raw `evalWorld` (no keep-out shell), weights `w = [0.55, 0.65, 0.90, 0.75]`:
   `occ += w * clamp(1 - (evalWorld(p + s*n) - d0) / s, 0, 1)`, `ao = clamp(1 - 1.75 * (occ / wsum), 0.12, 1.0)`.
   Produces true darkening inside the 14-block-wide palm hollow and inter-finger webbing without false cliffs.
2. **Symmetric Key Light + Underside Compensation:**
   - `LIGHT_DIR = norm3([0.0, 0.74, 0.67])` (balanced in X so Left and Right hands shade symmetrically).
   - Wrap diffuse: `wrap = clamp((dot(n, LIGHT_DIR) + 0.45) / 1.45, 0, 1)`.
   - Underside lift: `+0.14 * clamp(-n[1], 0, 1)` to offset Minecraft/Viewer's automatic `SHADE[DOWN] = 0.5` multiplier.
3. **Distance-Attenuated Meteor Rim Bounce:**
   `meteorProx = smoothstep(72, 36, rMeteor)` and `meteorRim = meteorFacing * (0.55 + 0.45 * meteorProx)`, illuminating the inner palm rim, curled palmar pads, and fingertips closest to the meteor.
4. **Hand-Local Anatomical Detail (`detailOut`):**
   - `creviceShadow` (`-0.12..-0.16`): deep palm hollow center, inter-finger webbing valleys, palmar flexion creases, and recessed wrist plate.
   - `ridgeHighlight` (`+0.08..+0.14`): 4 dorsal extensor tendons, dorsal MCP/PIP/DIP knuckle caps, fingertip rims, and flat wrist outer bevel rim.
5. **Full Dynamic Range Curve:**
   Combine terms and apply a gentle curve (`Math.pow(clamp(rawT, 0, 1), 0.88)`) mapped to `[0.02, 0.96]` so all 14 blocks (from `#101010` deepest crevices to `#807f80` meteor-lit fingertip rims) appear naturally without clipping or saturation collapse.

---

## 6. Verification Criteria & Builder-Tuned Parameters

### Automated Acceptance Thresholds
- `minDist >= 36.0` and `shavedByKeepOut === 0`
- `detL === -1` and `detR === +1`
- Finger world-Y ordering: `Middle` and `Index` sit higher than `Thumb` (`Thumb` anchors lower-front arc)
- `palmZ18.widthY >= 26`, `palmZ18.thickX` in `8..11` (and hollow minimum thickness `>= 8.0`)
- `knuckleGap` at proximal split: `1..3` blocks air between adjacent finger shafts
- `dropColViolations === 0`, `clippedBoundaryVoxels === 0`, `nonShellInteriorCubes === 0`
- Center fingertip air gap: `12..18` blocks
- Every one of the 14 `STONE_WAYPOINTS` has `count > 0` (top 3 highlight blocks combined `>= 3%`), `0` unknown blocks, `0` Grimstone/anisotropic/purple blocks
- `node shell/export.mjs out/cosmic-hands.schematic` exits `0`

### Left to Builder Tuning (Task 3)
- Exact `palmCenter`, `ezDir`, `exHint`, per-hand `fingerSplay`, `fingerCurls`, `thumbYaw`, `thumbPitch`, `thumbCurls`, and final `SIZE` / `[CX, CY, CZ]` — tuned iteratively against the 3-view ASCII projections (`Front`, `Top`, `Side`) and clearance assertions until the pose matches `Hand reference.png`.
