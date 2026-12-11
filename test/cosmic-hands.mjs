// Automated Stage 1-3 Geometry, Palette, Shading & 3-View Audit for Cosmic Hands (v2).
// Run: node test/cosmic-hands.mjs
import { readFileSync, existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import path from "node:path";
import url from "node:url";
import React from "../library/node_modules/react/index.js";
import { rgbLab, hexRgb } from "../library/src/core/gradient.js";

const here = path.dirname(url.fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

let fail = 0;
const check = (label, cond, detail = "") => {
  const tag = cond ? "OK  " : "FAIL";
  console.log(`${tag} ${label}${detail ? ` (${detail})` : ""}`);
  if (!cond) fail++;
};

// ---------------- 1. Headless React + Babel loader (mirrors shell/export.mjs) ----------------
async function loadDesign() {
  const distPath = path.join(root, "library/dist/index.js");
  if (!existsSync(distPath)) {
    throw new Error(`Missing ${distPath} — build library first (cd library && npm run build)`);
  }

  global.window = global;
  global.self = global;
  global.module = undefined;
  await import(pathToFileURL(path.join(root, "shell/babel.min.js")).href);
  const Babel = globalThis.Babel;

  const RENDERING = { collector: null };
  const dispatcher = {
    readContext(ctx) { return RENDERING.collector ?? ctx._currentValue; },
    useContext(ctx) { return dispatcher.readContext(ctx); },
    useRef(init) { return { current: init }; },
    useCallback(fn) { return fn; },
    useMemo(fn) { return fn(); },
    useState(init) { return [typeof init === "function" ? init() : init, () => {}]; },
    useReducer(_reducer, init) { return [init, () => {}]; },
    useEffect() {},
    useLayoutEffect() {},
    useImperativeHandle() {},
    useDebugValue() {},
  };
  const internals = React.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED;
  internals.ReactCurrentDispatcher.current = dispatcher;

  const stubCreateContext = (defaultValue) => ({
    $$odContext: true,
    defaultValue,
    _currentValue: defaultValue,
    Provider: () => null,
  });
  global.window = {
    React: {
      Fragment: React.Fragment,
      createElement: React.createElement,
      createContext: stubCreateContext,
      useContext: dispatcher.useContext,
    },
  };

  const lib = await import(pathToFileURL(distPath).href);
  const structures = [];
  const withCollector = (collector, fn) => {
    const prev = RENDERING.collector;
    RENDERING.collector = collector;
    try { return fn(); } finally { RENDERING.collector = prev; }
  };
  function walk(el, collector) {
    if (el == null || typeof el === "boolean" || typeof el === "string" || typeof el === "number") return;
    if (Array.isArray(el)) { el.forEach((k) => walk(k, collector)); return; }
    if (!el.props) return;
    const { type, props } = el;
    if (type === lib.Structure) {
      const fresh = { ops: [], problems: [] };
      withCollector(fresh, () => walk(props.children, collector));
      structures.push({ name: props.name, size: props.size, ...fresh });
      return;
    }
    if (typeof type === "function") {
      walk(type({ ...props, children: props.children }), collector);
      return;
    }
    if (props.children) walk(props.children, collector);
  }

  const src = readFileSync(path.join(root, "shell/design.jsx"), "utf8");
  const code = Babel.transform(src, {
    filename: "design.jsx",
    presets: [["env", { modules: "commonjs" }], "react"],
  }).code;
  const mod = { exports: {} };
  new Function("React", "window", "module", "exports", code)(
    React,
    { GtnhBlueprint: lib },
    mod,
    mod.exports
  );
  const Default = mod.exports.default || mod.exports;
  if (typeof Default !== "function") throw new Error("shell/design.jsx must default-export a function");
  withCollector(null, () => walk(Default({}), null));
  if (!structures.length) throw new Error("No <Structure> emitted by shell/design.jsx");

  const s = structures[0];
  const grid = lib.buildGrid(s.size, s.ops);
  return { lib, structure: s, grid, api: globalThis.__cosmicHandCanonical ?? {} };
}

// ---------------- Vector / Frame Helpers ----------------
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const len3 = (v) => Math.hypot(v[0], v[1], v[2]);
const frameDet = (f) => dot3(f.ex, cross3(f.ey, f.ez));
const localToWorld = (f, p) => [
  f.origin[0] + p[0] * f.ex[0] + p[1] * f.ey[0] + p[2] * f.ez[0],
  f.origin[1] + p[0] * f.ex[1] + p[1] * f.ey[1] + p[2] * f.ez[1],
  f.origin[2] + p[0] * f.ex[2] + p[1] * f.ey[2] + p[2] * f.ez[2],
];

// ---------------- Main Audit ----------------
async function main() {
  const { structure, grid, api } = await loadDesign();
  const catalog = JSON.parse(
    readFileSync(path.join(root, "library/src/generated/catalog.json"), "utf8")
  ).blocks;

  console.log("=== Cosmic Hands v2 Audit ===");
  console.log(`Structure: "${structure.name}" size=${structure.size.join("x")} blocks=${grid.count} parts=${grid.partCount}`);

  check("structure: zero placement problems", structure.problems.length === 0, `${structure.problems.length}`);
  check("structure: zero grid problems", grid.problems.length === 0, `${grid.problems.length}`);
  check("structure: zero microblock parts", grid.partCount === 0, `${grid.partCount}`);

  let shapeTileCount = 0;
  for (const [, cell] of grid.entries()) {
    if (cell.shape) shapeTileCount++;
  }
  check("structure: zero ArchitectureCraft shape blocks", shapeTileCount === 0, `${shapeTileCount}`);

  // ---------------- Contract Exports ----------------
  const requiredKeys = [
    "SIZE", "CX", "CY", "CZ", "R_METEOR", "R_SAFE",
    "STONE_WAYPOINTS", "LEFT_RIG", "RIGHT_RIG",
    "LEFT_FRAME", "RIGHT_FRAME",
    "evalCanonicalHand", "evalFrame", "evalWorld", "computeAO",
  ];
  const missingExports = requiredKeys.filter((k) => api[k] === undefined);
  check(
    "exports: __cosmicHandCanonical exposes full v2 contract",
    missingExports.length === 0,
    missingExports.length ? `missing: ${missingExports.join(", ")}` : "all 15 symbols present"
  );

  const hasEvalCanonical = typeof api.evalCanonicalHand === "function";
  const hasEvalWorld = typeof api.evalWorld === "function";
  const hasFrames = Boolean(api.LEFT_FRAME && api.RIGHT_FRAME);
  const canonRig = api.RIGHT_RIG ?? null;
  const evalCanon = (lx, ly, lz, rig = canonRig) =>
    rig ? api.evalCanonicalHand(lx, ly, lz, rig) : api.evalCanonicalHand(lx, ly, lz);

  // ---------------- 1. Stage 1 Canonical Metrics ----------------
  console.log("\n--- Stage 1: Canonical Hand Metrics ---");
  if (hasEvalCanonical) {
    let minY18 = Infinity, maxY18 = -Infinity;
    for (let ly = -28; ly <= 28; ly += 0.25) {
      for (let lx = -16; lx <= 16; lx += 0.25) {
        if (evalCanon(lx, ly, 18) <= 0) {
          if (ly < minY18) minY18 = ly;
          if (ly > maxY18) maxY18 = ly;
        }
      }
    }
    const widthY18 = maxY18 - minY18;
    check("stage1: palm widthY at lz=18 >= 26", widthY18 >= 26, `widthY=${widthY18.toFixed(2)}`);

    const xSpanAt = (ly) => {
      let lo = Infinity, hi = -Infinity;
      for (let lx = -16; lx <= 16; lx += 0.1) {
        if (evalCanon(lx, ly, 18) <= 0) {
          if (lx < lo) lo = lx;
          if (lx > hi) hi = lx;
        }
      }
      return hi >= lo ? hi - lo : 0;
    };
    const hollowSpan0 = xSpanAt(0);
    const slabSpanM4 = xSpanAt(-4);
    check(
      "stage1: palm slab thickX at (ly=-4, lz=18) in 8..11",
      slabSpanM4 >= 8 && slabSpanM4 <= 11,
      `thickX=${slabSpanM4.toFixed(2)}`
    );
    check(
      "stage1: palm hollow lx span at (0, 18) >= 8.0 and <= 11",
      hollowSpan0 >= 8.0 && hollowSpan0 <= 11.0,
      `hollowSpanX=${hollowSpan0.toFixed(2)}`
    );

    // Knuckle gap at lz = 36..38
    const sliceRuns = (lz) => {
      const runs = [];
      let inRun = false, start = 0;
      for (let ly = -22; ly <= 22; ly += 0.1) {
        let hit = false;
        for (let lx = -12; lx <= 18; lx += 0.1) {
          if (evalCanon(lx, ly, lz) <= 0) { hit = true; break; }
        }
        if (hit && !inRun) { inRun = true; start = ly; }
        else if (!hit && inRun) { inRun = false; runs.push([start, ly - 0.1]); }
      }
      if (inRun) runs.push([start, 22]);
      const gaps = [];
      for (let i = 0; i < runs.length - 1; i++) gaps.push(runs[i + 1][0] - runs[i][1]);
      return { lz, runs, gaps };
    };
    const knuckleSlices = [36, 36.5, 37, 37.5, 38].map(sliceRuns);
    const validKnuckle = knuckleSlices.find(
      (s) => s.runs.length === 4 && s.gaps.every((g) => g >= 1.0 && g <= 3.0)
    );
    const summaryKnuckle = knuckleSlices
      .map((s) => `z=${s.lz}:[${s.gaps.map((g) => g.toFixed(2)).join(",")}]`)
      .join(" ");
    check(
      "stage1: adjacent finger bases at lz=36..38 have 4 shafts & 1..3 block air gaps",
      Boolean(validKnuckle),
      validKnuckle
        ? `z=${validKnuckle.lz} gaps=[${validKnuckle.gaps.map((g) => g.toFixed(2)).join(", ")}]`
        : summaryKnuckle
    );

    // AO early-reject reach test at lz = -12 (and dorsal lx = -18)
    const dBackZ = evalCanon(0, 0, -12);
    const dBackX = evalCanon(-18, 0, 18);
    check(
      "stage1: evalCanonicalHand at lz=-12 >= 11 (no 10.0 AO cliff)",
      dBackZ >= 11.0,
      `d(0,0,-12)=${dBackZ.toFixed(2)}, d(-18,0,18)=${dBackX.toFixed(2)}`
    );

    // Wrist center recess at lz = 0.5 vs lz = 1.5
    const dWrist05 = evalCanon(0, 0, 0.5);
    const dWrist15 = evalCanon(0, 0, 1.5);
    check(
      "stage1: inner wrist center (0,0,0.5) recessed (d > 0) relative to (0,0,1.5) (d <= 0)",
      dWrist05 > 0 && dWrist15 <= 0,
      `d(0.5)=${dWrist05.toFixed(2)}, d(1.5)=${dWrist15.toFixed(2)}`
    );
  } else {
    check("stage1: evalCanonicalHand available", false);
  }

  // ---------------- 2. Stage 2 & 3 World Clearances + Handedness ----------------
  console.log("\n--- Stage 2 & 3: World Clearances, Handedness & Shell ---");
  const [SX, SY, SZ] = api.SIZE ?? structure.size;
  const CX = api.CX ?? Math.floor(SX / 2);
  const CY = api.CY ?? Math.floor(SY / 2);
  const CZ = api.CZ ?? Math.floor(SZ / 2);
  const R_METEOR = api.R_METEOR ?? 34;

  let detL = NaN, detR = NaN;
  if (hasFrames) {
    detL = frameDet(api.LEFT_FRAME);
    detR = frameDet(api.RIGHT_FRAME);
    const orthoErr = (f) => Math.max(
      Math.abs(len3(f.ex) - 1),
      Math.abs(len3(f.ey) - 1),
      Math.abs(len3(f.ez) - 1),
      Math.abs(dot3(f.ex, f.ey)),
      Math.abs(dot3(f.ey, f.ez)),
      Math.abs(dot3(f.ez, f.ex))
    );
    check("stage2: LEFT_FRAME det === -1 and orthonormal", Math.abs(detL + 1) < 1e-4 && orthoErr(api.LEFT_FRAME) < 1e-4, `detL=${detL.toFixed(5)}`);
    check("stage2: RIGHT_FRAME det === +1 and orthonormal", Math.abs(detR - 1) < 1e-4 && orthoErr(api.RIGHT_FRAME) < 1e-4, `detR=${detR.toFixed(5)}`);
    check(
      "stage2: LEFT_FRAME dorsal tilt (ex.z < 0) and RIGHT_FRAME open palm (ex.z > 0)",
      api.LEFT_FRAME.ex[2] < 0 && api.RIGHT_FRAME.ex[2] > 0,
      `L.ex.z=${api.LEFT_FRAME.ex[2].toFixed(3)}, R.ex.z=${api.RIGHT_FRAME.ex[2].toFixed(3)}`
    );

    if (typeof api.makeBasisFrame === "function") {
      const throwsOn = (fn) => {
        try { fn(); return false; } catch { return true; }
      };
      const baseValid =
        throwsOn(() => api.makeBasisFrame({ palmCenter: [0, 0, 0], ezDir: [0, 1, 0], exHint: [1, 0, 0], handedness: 2 })) &&
        throwsOn(() => api.makeBasisFrame({ palmCenter: [0, 0, 0], ezDir: [0, 0, 0], exHint: [1, 0, 0], handedness: 1 })) &&
        throwsOn(() => api.makeBasisFrame({ palmCenter: [0, 0, 0], ezDir: [0, 1, 0], exHint: [0, 0, 0], handedness: 1 })) &&
        throwsOn(() => api.makeBasisFrame({ palmCenter: [0, 0, 0], ezDir: [0, 1, 0], exHint: [0, 2, 0], handedness: 1 }));
      check("stage2: makeBasisFrame rejects invalid handedness, zero, and collinear inputs", baseValid);
    }

    // Handedness / Finger world-Y ordering & cohesive curl checks on both hands
    const leftRig = api.LEFT_RIG ?? (api.FINGERS && api.THUMB ? { fingers: api.FINGERS, thumb: api.THUMB } : null);
    const rightRig = api.RIGHT_RIG ?? (api.FINGERS && api.THUMB ? { fingers: api.FINGERS, thumb: api.THUMB } : null);
    if (leftRig && rightRig) {
      const checkHandY = (name, frame, rig) => {
        const index = rig.fingers.find((f) => f.name === "index");
        const middle = rig.fingers.find((f) => f.name === "middle");
        const ring = rig.fingers.find((f) => f.name === "ring");
        const pinky = rig.fingers.find((f) => f.name === "pinky");
        if (!index || !middle || !pinky) {
          check(`stage2: ${name} index/middle/pinky fingers present`, false, "missing finger spec");
          return null;
        }
        const thumbTipLocal = rig.thumb.segs[rig.thumb.segs.length - 1].b;
        const middleTipLocal = middle.segs[middle.segs.length - 1].b;
        const pinkyTipLocal = pinky.segs[pinky.segs.length - 1].b;
        const indexMcpW = localToWorld(frame, index.origin);
        const middleTipW = localToWorld(frame, middleTipLocal);
        const pinkyTipW = localToWorld(frame, pinkyTipLocal);
        const thumbTipW = localToWorld(frame, thumbTipLocal);
        const pinkyCurl = pinky.curlsDeg.reduce((a, b) => a + b, 0);
        check(
          `stage2: ${name} Middle_Tip.y > Thumb_Tip.y`,
          middleTipW[1] > thumbTipW[1],
          `Middle_Tip.y=${middleTipW[1].toFixed(2)}, Thumb_Tip.y=${thumbTipW[1].toFixed(2)}`
        );
        check(
          `stage2: ${name} Index_MCP.y > Thumb_Tip.y`,
          indexMcpW[1] > thumbTipW[1],
          `Index_MCP.y=${indexMcpW[1].toFixed(2)}, Thumb_Tip.y=${thumbTipW[1].toFixed(2)}`
        );
        check(
          `stage2: ${name} Middle_Tip.y > Pinky_Tip.y`,
          middleTipW[1] > pinkyTipW[1],
          `Middle_Tip.y=${middleTipW[1].toFixed(2)}, Pinky_Tip.y=${pinkyTipW[1].toFixed(2)}`
        );
        if (ring) {
          const ringTipW = localToWorld(frame, ring.segs[ring.segs.length - 1].b);
          const ringCurl = ring.curlsDeg.reduce((a, b) => a + b, 0);
          check(
            `stage2: ${name} Middle_Tip.y >= Ring_Tip.y - 0.5`,
            middleTipW[1] >= ringTipW[1] - 0.5,
            `Middle_Tip.y=${middleTipW[1].toFixed(2)}, Ring_Tip.y=${ringTipW[1].toFixed(2)}`
          );
          check(
            `stage2: ${name} ring total curl >= 45 deg`,
            ringCurl >= 45,
            `ringCurl=${ringCurl}deg (${ring.curlsDeg.join(",")})`
          );
        }
        check(
          `stage2: ${name} pinky total curl >= 35 deg`,
          pinkyCurl >= 35,
          `pinkyCurl=${pinkyCurl}deg (${pinky.curlsDeg.join(",")})`
        );
        return { index, middle, indexTipW: localToWorld(frame, index.segs[index.segs.length - 1].b), middleTipW };
      };
      const lTips = checkHandY("Left", api.LEFT_FRAME, leftRig);
      const rTips = checkHandY("Right", api.RIGHT_FRAME, rightRig);

      // Front fingertip air gap between Left and Right Index/Middle tips
      if (lTips && rTips) {
        const lCandidates = [
          { name: "L_Index", pos: lTips.indexTipW, r: lTips.index.segs[lTips.index.segs.length - 1].r2 },
          { name: "L_Middle", pos: lTips.middleTipW, r: lTips.middle.segs[lTips.middle.segs.length - 1].r2 },
        ];
        const rCandidates = [
          { name: "R_Index", pos: rTips.indexTipW, r: rTips.index.segs[rTips.index.segs.length - 1].r2 },
          { name: "R_Middle", pos: rTips.middleTipW, r: rTips.middle.segs[rTips.middle.segs.length - 1].r2 },
        ];
        let minTipGap = Infinity;
        let pairLabel = "";
        for (const lc of lCandidates) {
          for (const rc of rCandidates) {
            const d = Math.hypot(lc.pos[0] - rc.pos[0], lc.pos[1] - rc.pos[1], lc.pos[2] - rc.pos[2]) - lc.r - rc.r;
            if (d < minTipGap) {
              minTipGap = d;
              pairLabel = `${lc.name}<->${rc.name}`;
            }
          }
        }
        check(
          "stage2: front Index/Middle fingertip air gap in 12..18",
          minTipGap >= 12 && minTipGap <= 18,
          `gap=${minTipGap.toFixed(2)} (${pairLabel})`
        );
      }
      // Verify evalFrame(frame, wx, wy, wz, rig, detailOut) matches evalCanonicalHand(lx, ly, lz, rig, detailOut)
      if (hasEvalCanonical && typeof api.evalFrame === "function") {
        const testLocal = [0.0, 3.5, 48.0];
        const testWorld = localToWorld(api.LEFT_FRAME, testLocal);
        const dCan = { creviceShadow: 0, ridgeHighlight: 0 };
        const dFrm = { creviceShadow: 0, ridgeHighlight: 0 };
        const vCan = api.evalCanonicalHand(testLocal[0], testLocal[1], testLocal[2], leftRig, dCan);
        const vFrm = api.evalFrame(api.LEFT_FRAME, testWorld[0], testWorld[1], testWorld[2], leftRig, dFrm);
        const matchDetail =
          Math.abs(vCan - vFrm) < 1e-4 &&
          Math.abs(dCan.creviceShadow - dFrm.creviceShadow) < 1e-4 &&
          Math.abs(dCan.ridgeHighlight - dFrm.ridgeHighlight) < 1e-4;
        check(
          "stage2: evalFrame(frame, wx, wy, wz, rig, detailOut) matches evalCanonicalHand",
          matchDetail,
          `dDiff=${Math.abs(vCan - vFrm).toExponential(2)}`
        );
      }
    }
  }

  // Scan full SDF volume for raw vs world clearances, keep-out shaving, drop column, boundary clip
  let rawMinDist = Infinity;
  let worldMinDist = Infinity;
  let shavedSolid = 0;
  let keepOutMismatch = 0;
  let sdfDropCol = 0;
  let sdfBoundarySolid = 0;
  let minRawWy = Infinity, maxRawWy = -Infinity;

  const has5ArgEvalFrame =
    typeof api.evalFrame === "function" &&
    (api.evalFrame.length >= 5 || Boolean(api.LEFT_RIG && api.RIGHT_RIG));
  const evalFrameSafe = (frame, rig, wx, wy, wz) => {
    if (has5ArgEvalFrame && rig) {
      return api.evalFrame(frame, wx, wy, wz, rig);
    }
    if (rig) {
      const dx = wx - frame.origin[0];
      const dy = wy - frame.origin[1];
      const dz = wz - frame.origin[2];
      const lx = dx * frame.ex[0] + dy * frame.ex[1] + dz * frame.ex[2];
      const ly = dx * frame.ey[0] + dy * frame.ey[1] + dz * frame.ey[2];
      const lz = dx * frame.ez[0] + dy * frame.ez[1] + dz * frame.ez[2];
      return api.evalCanonicalHand(lx, ly, lz, rig);
    }
    return api.evalFrame(frame, wx, wy, wz);
  };

  if (hasEvalWorld && hasFrames && hasEvalCanonical) {
    const lRig = api.LEFT_RIG ?? null;
    const rRig = api.RIGHT_RIG ?? null;
    for (let y = 0; y < SY; y++) {
      const wy = y - CY;
      for (let z = 0; z < SZ; z++) {
        const wz = z - CZ;
        for (let x = 0; x < SX; x++) {
          const wx = x - CX;
          const dL = evalFrameSafe(api.LEFT_FRAME, lRig, wx, wy, wz);
          const dR = evalFrameSafe(api.RIGHT_FRAME, rRig, wx, wy, wz);
          const rawD = Math.min(dL, dR);
          const worldD = api.evalWorld(wx, wy, wz);

          if (rawD <= 0) {
            const r = Math.hypot(wx, wy, wz);
            if (r < rawMinDist) rawMinDist = r;
            if (wy < minRawWy) minRawWy = wy;
            if (wy > maxRawWy) maxRawWy = wy;
            if (wy > R_METEOR && Math.hypot(wx, wz) < R_METEOR) sdfDropCol++;
            if (x === 0 || x === SX - 1 || y === 0 || y === SY - 1 || z === 0 || z === SZ - 1) {
              sdfBoundarySolid++;
            }
          }
          if (worldD <= 0) {
            const r = Math.hypot(wx, wy, wz);
            if (r < worldMinDist) worldMinDist = r;
          }
          if (rawD <= 0 && worldD > 0) shavedSolid++;
          if (Math.abs(worldD - rawD) > 1e-4) keepOutMismatch++;
        }
      }
    }
  }

  // Emitted voxel checks from compiled grid
  let emittedMinDist = Infinity;
  let emittedDropCol = 0;
  let emittedBoundaryOut = 0;
  let nonShellInteriorCubes = 0;
  let minEmitWy = Infinity, maxEmitWy = -Infinity;

  const dirs6 = [[1,0,0], [-1,0,0], [0,1,0], [0,-1,0], [0,0,1], [0,0,-1]];
  for (const [pos] of grid.entries()) {
    const [x, y, z] = pos;
    const wx = x - CX, wy = y - CY, wz = z - CZ;
    const r = Math.hypot(wx, wy, wz);
    if (r < emittedMinDist) emittedMinDist = r;
    if (wy < minEmitWy) minEmitWy = wy;
    if (wy > maxEmitWy) maxEmitWy = wy;
    if (wy > R_METEOR && Math.hypot(wx, wz) < R_METEOR) emittedDropCol++;
    if (x < 1 || x > SX - 2 || y < 1 || y > SY - 2 || z < 1 || z > SZ - 2) emittedBoundaryOut++;

    let openNeighbors = 0;
    for (const [dx, dy, dz] of dirs6) {
      if (!grid.get([x + dx, y + dy, z + dz])) { openNeighbors++; break; }
    }
    if (openNeighbors === 0) nonShellInteriorCubes++;
  }

  const minDist = Math.min(rawMinDist, emittedMinDist);
  const shavedByKeepOut = shavedSolid + keepOutMismatch;
  const dropColViolations = sdfDropCol + emittedDropCol;
  const clippedBoundaryVoxels = sdfBoundarySolid + emittedBoundaryOut;

  check(
    "stage3: minDist >= 36.0 (raw SDF & emitted blocks)",
    minDist >= 36.0,
    `rawMin=${rawMinDist.toFixed(2)}, worldMin=${worldMinDist.toFixed(2)}, emittedMin=${emittedMinDist.toFixed(2)}`
  );
  check(
    "stage3: shavedByKeepOut === 0 (evalWorld === Math.min(dL, dR))",
    shavedByKeepOut === 0,
    `shavedSolid=${shavedSolid}, keepOutMismatch=${keepOutMismatch}`
  );
  check(
    "stage3: dropColViolations === 0 (wy > 34 && hypot(wx,wz) < 34)",
    dropColViolations === 0,
    `sdf=${sdfDropCol}, emitted=${emittedDropCol}`
  );
  check(
    "stage3: clippedBoundaryVoxels === 0 ([1..SX-2, 1..SY-2, 1..SZ-2])",
    clippedBoundaryVoxels === 0,
    `sdfBorder=${sdfBoundarySolid}, emittedBorder=${emittedBoundaryOut}`
  );
  check(
    "stage3: nonShellInteriorCubes === 0 (100% hollow surface shell)",
    nonShellInteriorCubes === 0,
    `interior=${nonShellInteriorCubes}`
  );
  check(
    "stage3: vertical world span covers wy <= -24 to wy >= +32",
    minEmitWy <= -24 && maxEmitWy >= 32,
    `emittedWy=[${minEmitWy}, ${maxEmitWy}], rawWy=[${minRawWy}, ${maxRawWy}]`
  );

  // ---------------- 3. Palette & Dynamic Range ----------------
  console.log("\n--- Stage 4A: Palette & Dynamic Range ---");
  const bannedAccentRe = /greenscreen|voidstone|neonite|antiBlock|crystalBlock|amethyst/i;
  const bannedWorldRe = /concrete_powder|gravel|sand(?!stone)|GalacticraftAmunRa|GalaxySpace/i;

  const mats = grid.materials();
  let unknownBlocks = 0;
  let grimstoneBlocks = 0;
  let anisotropicBlocks = 0;
  let nonCubeOrTranslucentOrLit = 0;
  let purpleAccentBlocks = 0;
  let bannedModOrGravityBlocks = 0;

  for (const m of mats) {
    const entry = catalog[m.key];
    if (!entry) {
      unknownBlocks += m.count;
      continue;
    }
    if (/grimstone/i.test(m.key)) grimstoneBlocks += m.count;
    if (new Set(entry.faces).size !== 1) anisotropicBlocks += m.count;
    if (entry.shape !== "cube" || entry.alpha !== "opaque" || (entry.light ?? 0) !== 0) {
      nonCubeOrTranslucentOrLit += m.count;
    }
    if (bannedAccentRe.test(m.key)) purpleAccentBlocks += m.count;
    if (bannedWorldRe.test(m.key)) bannedModOrGravityBlocks += m.count;
  }

  check("palette: zero unknown emitted blocks", unknownBlocks === 0, `${unknownBlocks}`);
  check("palette: zero Grimstone emitted blocks", grimstoneBlocks === 0, `${grimstoneBlocks}`);
  check("palette: zero anisotropic (faces != 1) emitted blocks", anisotropicBlocks === 0, `${anisotropicBlocks}`);
  check("palette: 100% opaque cube light=0 emitted blocks", nonCubeOrTranslucentOrLit === 0, `${nonCubeOrTranslucentOrLit}`);
  check("palette: zero purple/accent blocks", purpleAccentBlocks === 0, `${purpleAccentBlocks}`);
  check("palette: zero gravity/planet-tier blocks", bannedModOrGravityBlocks === 0, `${bannedModOrGravityBlocks}`);

  const countByKey = new Map(mats.map((m) => [m.key, m.count]));
  if (Array.isArray(api.STONE_WAYPOINTS)) {
    const wp = api.STONE_WAYPOINTS;
    check("palette: STONE_WAYPOINTS has 14 stops", wp.length === 14, `len=${wp.length}`);

    let wpValid = true;
    const wpInvalidReasons = [];
    const lStars = [];
    for (const k of wp) {
      const entry = catalog[k];
      if (!entry) {
        wpValid = false;
        wpInvalidReasons.push(`${k}:missing`);
        lStars.push(NaN);
        continue;
      }
      const faceCount = new Set(entry.faces).size;
      const light = entry.light ?? 0;
      const isGrim = /grimstone/i.test(k);
      if (entry.shape !== "cube" || entry.alpha !== "opaque" || light !== 0 || faceCount !== 1 || isGrim) {
        wpValid = false;
        wpInvalidReasons.push(`${k}(shape=${entry.shape},alpha=${entry.alpha},light=${light},faces=${faceCount},grim=${isGrim})`);
      }
      lStars.push(rgbLab(hexRgb(entry.color))[0]);
    }
    check(
      "palette: every STONE_WAYPOINTS key is cube/opaque/light=0/faces=1/non-Grimstone",
      wpValid,
      wpInvalidReasons.join("; ")
    );

    let monotonic = lStars.every((v) => Number.isFinite(v));
    for (let i = 1; i < lStars.length; i++) {
      if (!(lStars[i] > lStars[i - 1])) monotonic = false;
    }
    check(
      "palette: STONE_WAYPOINTS CIELAB L* strictly monotonically increasing",
      monotonic,
      lStars.map((l) => (Number.isFinite(l) ? l.toFixed(1) : "NaN")).join(" -> ")
    );

    const missingStops = wp.filter((k) => (countByKey.get(k) ?? 0) === 0);
    check(
      "palette: all 14 STONE_WAYPOINTS stops have count > 0",
      wp.length === 14 && missingStops.length === 0,
      missingStops.length ? `zero-count: ${missingStops.join(", ")}` : "all 14 active"
    );

    const top3Keys = wp.slice(-3);
    const top3Count = top3Keys.reduce((acc, k) => acc + (countByKey.get(k) ?? 0), 0);
    const top3Pct = grid.count > 0 ? (100 * top3Count) / grid.count : 0;
    check(
      "palette: combined top-3 brightest stops >= 3% of shell blocks",
      top3Pct >= 3.0,
      `${top3Pct.toFixed(2)}% (${top3Count}/${grid.count})`
    );
  } else {
    check("palette: STONE_WAYPOINTS exported & 14-stop monotonic checks", false, "STONE_WAYPOINTS not exported");
    check("palette: combined top-3 brightest stops >= 3% of shell blocks", false, "STONE_WAYPOINTS not exported");
  }

  console.log("\nMaterial distribution:");
  for (const m of mats) {
    const entry = catalog[m.key];
    const lStr = entry ? `L*=${rgbLab(hexRgb(entry.color))[0].toFixed(1).padStart(4)}` : "L*= ?? ";
    const pct = grid.count > 0 ? ((100 * m.count) / grid.count).toFixed(2).padStart(5) : " 0.00";
    console.log(`  ${String(m.count).padStart(6)} (${pct}%)  ${lStr}  ${m.key}  [${m.display}]`);
  }

  // ---------------- 4. AO Probes ----------------
  console.log("\n--- Stage 4B: AO Probes ---");
  if (typeof api.computeAO === "function" && hasEvalWorld && hasFrames && hasEvalCanonical) {
    const gradNormal = (wx, wy, wz) => {
      const e = 0.5;
      const nx = api.evalWorld(wx + e, wy, wz) - api.evalWorld(wx - e, wy, wz);
      const ny = api.evalWorld(wx, wy + e, wz) - api.evalWorld(wx, wy - e, wz);
      const nz = api.evalWorld(wx, wy, wz + e) - api.evalWorld(wx, wy, wz - e);
      const nl = Math.hypot(nx, ny, nz) || 1;
      return [nx / nl, ny / nl, nz / nl];
    };

    const findSurfaceProbe = (name, frame, rig, startLocal, dirLocal) => {
      let lp = [...startLocal];
      let hit = false;
      for (let step = 0; step < 250; step++) {
        const lx = startLocal[0] + dirLocal[0] * (step * 0.1);
        const ly = startLocal[1] + dirLocal[1] * (step * 0.1);
        const lz = startLocal[2] + dirLocal[2] * (step * 0.1);
        if (evalCanon(lx, ly, lz, rig) <= 0) {
          lp = [lx, ly, lz];
          hit = true;
          break;
        }
      }
      if (!hit) return { name, hit: false, ao: NaN };
      const wp = localToWorld(frame, lp);
      const n = gradNormal(wp[0], wp[1], wp[2]);
      const d0 = api.evalWorld(wp[0], wp[1], wp[2]);
      const ao = api.computeAO(wp[0], wp[1], wp[2], n[0], n[1], n[2], d0);
      return { name, hit: true, wp, d0, ao };
    };

    const lRig = api.LEFT_RIG ?? null;
    const rRig = api.RIGHT_RIG ?? null;
    const palmR = findSurfaceProbe("Right palmHollow", api.RIGHT_FRAME, rRig, [10, 0, 20.5], [-1, 0, 0]);
    const palmL = findSurfaceProbe("Left palmHollow", api.LEFT_FRAME, lRig, [10, 0, 20.5], [-1, 0, 0]);
    const dorsalR = findSurfaceProbe("Right dorsal", api.RIGHT_FRAME, rRig, [-12, 0, 18], [1, 0, 0]);
    const dorsalL = findSurfaceProbe("Left dorsal", api.LEFT_FRAME, lRig, [-12, 0, 18], [1, 0, 0]);
    const wristR = findSurfaceProbe("Right wrist", api.RIGHT_FRAME, rRig, [0, 6, -4], [0, 0, 1]);
    const wristL = findSurfaceProbe("Left wrist", api.LEFT_FRAME, lRig, [0, 6, -4], [0, 0, 1]);

    const probes = [palmR, palmL, dorsalR, dorsalL, wristR, wristL];
    for (const p of probes) {
      console.log(`  AO ${p.name.padEnd(18)}: ${p.hit ? `ao=${p.ao.toFixed(3)} d0=${p.d0.toFixed(3)}` : "MISS"}`);
    }

    check(
      "ao: Right & Left palmHollow computeAO < 0.85",
      palmR.hit && palmL.hit && palmR.ao < 0.85 && palmL.ao < 0.85,
      `R=${palmR.ao?.toFixed(3)}, L=${palmL.ao?.toFixed(3)}`
    );
    const allInBounds = probes.every((p) => p.hit && p.ao >= 0.12 && p.ao <= 1.0);
    check(
      "ao: all wrist/dorsal/palm probes satisfy 0.12 <= ao <= 1.0",
      allInBounds,
      probes.map((p) => `${p.name}:${p.hit ? p.ao.toFixed(3) : "MISS"}`).join(", ")
    );
  } else {
    check("ao: computeAO exported & probes pass", false, "computeAO not exported");
  }

  // ---------------- 5. 3-View ASCII Silhouettes ----------------
  console.log("\n--- 3-View ASCII Silhouettes (# = hand voxel, o = meteor R=34) ---");
  const voxels = [];
  for (const [pos] of grid.entries()) {
    voxels.push([pos[0] - CX, pos[1] - CY, pos[2] - CZ]);
  }

  function renderProjection(title, uRange, vRange, uStep, vStep, projectFn, circleFn) {
    const [uMin, uMax] = uRange;
    const [vMin, vMax] = vRange;
    const uCols = Math.ceil((uMax - uMin + 1) / uStep);
    const vRows = Math.ceil((vMax - vMin + 1) / vStep);
    const occupied = new Uint8Array(uCols * vRows);

    for (const [wx, wy, wz] of voxels) {
      const [u, v] = projectFn(wx, wy, wz);
      const uc = Math.floor((u - uMin) / uStep);
      const vr = Math.floor((vMax - v) / vStep);
      if (uc >= 0 && uc < uCols && vr >= 0 && vr < vRows) {
        occupied[vr * uCols + uc] = 1;
      }
    }

    console.log(`\n${title} (u=[${uMin}..${uMax}] step=${uStep}, v=[${vMin}..${vMax}] step=${vStep})`);
    for (let vr = 0; vr < vRows; vr++) {
      const vCenter = vMax - (vr + 0.5) * vStep;
      let line = "";
      for (let uc = 0; uc < uCols; uc++) {
        const uCenter = uMin + (uc + 0.5) * uStep;
        if (occupied[vr * uCols + uc]) line += "#";
        else if (circleFn(uCenter, vCenter)) line += "o";
        else line += " ";
      }
      const label = String(Math.round(vCenter)).padStart(4);
      console.log(`${label} |${line.replace(/\s+$/, "")}`);
    }
  }

  const xBounds = [-CX, SX - 1 - CX];
  const yBounds = [-CY, SY - 1 - CY];
  const zBounds = [-CZ, SZ - 1 - CZ];
  const meteorCircle = (a, b) => a * a + b * b <= R_METEOR * R_METEOR;

  renderProjection(
    "Front (XY: -X Left .. +X Right, +Y Top .. -Y Bottom)",
    xBounds, yBounds, 2, 4,
    (wx, wy) => [wx, wy],
    meteorCircle
  );
  renderProjection(
    "Top (XZ: -X Left .. +X Right, +Z Front Top .. -Z Back Bottom)",
    xBounds, zBounds, 2, 4,
    (wx, _wy, wz) => [wx, wz],
    meteorCircle
  );
  renderProjection(
    "Side (ZY: -Z Back Left .. +Z Front Right, +Y Top .. -Y Bottom)",
    zBounds, yBounds, 2, 4,
    (_wx, wy, wz) => [wz, wy],
    meteorCircle
  );

  console.log(`\nSummary: ${fail === 0 ? "ALL CHECKS PASSED" : `${fail} CHECK(S) FAILED`}`);
  if (fail > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err.stack || err.message);
  process.exit(1);
});
