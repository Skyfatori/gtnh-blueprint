// Cosmic Hands Meteor Frame — 3-Stage Canonical Anatomy & Rigid World Placement
// Meteor anchor sphere: center [CX, CY, CZ] = [74, 44, 42], R_m = 34 (keep-out R_safe = 40.0)

const { Structure, Block, GradientStrip, gradientSampler } = window.GtnhBlueprint;

const SIZE = [148, 96, 102];
const CX = 74;
const CY = 44;
const CZ = 42;
const R_METEOR = 34;
const R_SAFE = 40.0;

// Approved dark stone / cobbled gradient (dark gradiant.png, 12 stops, GTNH 2.9 verified)
const STONE_WAYPOINTS = [
  "minecraft:coal_block@0",
  "minecraft:obsidian@0",
  "etfuturum:blackstone@0",
  "etfuturum:blackstone@1",
  "etfuturum:deepslate_bricks@2",
  "chisel:grimstone@1",
  "etfuturum:deepslate_bricks@0",
  "etfuturum:cobbled_deepslate@0",
  "etfuturum:deepslate@0",
  "etfuturum:tuff@0",
  "minecraft:stone@0",
  "minecraft:cobblestone@0",
];

// Recessed violet/purple crystal accents
const PURPLE_LAPIS = "ExtraUtilities:greenscreen@10";
const MAGENTA_LAPIS = "ExtraUtilities:greenscreen@2";
const VOIDSTONE = "chisel:voidstone@0";

// ---------------- Math & SDF Primitives ----------------
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const mix = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const DEG = Math.PI / 180;

function smin(a, b, k) {
  if (k <= 0) return a < b ? a : b;
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1);
  return mix(b, a, h) - k * h * (1 - h);
}

function smax(a, b, k) {
  return -smin(-a, -b, k);
}

function sdSphere(px, py, pz, cx, cy, cz, r) {
  return Math.hypot(px - cx, py - cy, pz - cz) - r;
}

function sdEllipsoid(px, py, pz, cx, cy, cz, rx, ry, rz) {
  const x = (px - cx) / rx;
  const y = (py - cy) / ry;
  const z = (pz - cz) / rz;
  const k0 = Math.hypot(x, y, z);
  if (k0 < 1e-6) return -Math.min(rx, ry, rz);
  const k1 = Math.hypot(x / rx, y / ry, z / rz);
  return (k0 * (k0 - 1)) / k1;
}

function sdRoundCone(px, py, pz, ax, ay, az, bx, by, bz, r1, r2) {
  const bax = bx - ax;
  const bay = by - ay;
  const baz = bz - az;
  const l2 = bax * bax + bay * bay + baz * baz;
  if (l2 < 1e-8) return Math.hypot(px - ax, py - ay, pz - az) - Math.max(r1, r2);
  const rr = r1 - r2;
  const a2 = l2 - rr * rr;
  const il2 = 1.0 / l2;

  const pax = px - ax;
  const pay = py - ay;
  const paz = pz - az;
  const y = pax * bax + pay * bay + paz * baz;
  const z = y - l2;

  const x0 = pax * l2 - bax * y;
  const x1 = pay * l2 - bay * y;
  const x2 = paz * l2 - baz * y;
  const x2sq = x0 * x0 + x1 * x1 + x2 * x2;
  const y2 = y * y * l2;
  const z2 = z * z * l2;

  const k = Math.sign(rr) * rr * rr * x2sq;
  if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2sq + z2) * il2 - r2;
  if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2sq + y2) * il2 - r1;
  return (Math.sqrt(x2sq * a2 * il2) + y * rr) * il2 - r1;
}

// ---------------- STAGE 1: Canonical Local-Space Hand ----------------
// Local space conventions:
// - Wrist cut flat at lz = 0, fingers extend toward +lz
// - Inner palm faces +lx, dorsal back faces -lx
// - Lateral width along ly: Pinky at -ly, Index/Thumb at +ly

function buildFingerSegments(origin, splayDeg, curlsDeg, lengths, radii) {
  const splay = splayDeg * DEG;
  const sy = Math.sin(splay);
  const cz = Math.cos(splay);
  const segs = [];
  let p = [origin[0], origin[1], origin[2]];
  let cumCurl = 0;

  for (let i = 0; i < lengths.length; i++) {
    cumCurl += curlsDeg[i] * DEG;
    // Constrained FK: curl rotates strictly inside the finger plane (toward +lx), zero lateral twist
    const dir = [
      Math.sin(cumCurl),
      Math.cos(cumCurl) * sy,
      Math.cos(cumCurl) * cz,
    ];
    const next = [
      p[0] + dir[0] * lengths[i],
      p[1] + dir[1] * lengths[i],
      p[2] + dir[2] * lengths[i],
    ];
    segs.push({ a: p, b: next, r1: radii[i], r2: radii[i + 1] });
    p = next;
  }
  return segs;
}

function buildThumbSegments(origin, yawDeg, pitchDeg, curlsDeg, lengths, radii) {
  // Opposable thumb: starts at (+3.5, +13.0, 12.0), angles forward (+Z), outward (+Y), inward (+X)
  const yaw = yawDeg * DEG;
  const pitch = pitchDeg * DEG;
  const segs = [];
  let p = [origin[0], origin[1], origin[2]];
  let cIn = 0;

  for (let i = 0; i < lengths.length; i++) {
    cIn += curlsDeg[i] * DEG;
    const raw = [
      Math.sin(pitch + cIn),
      Math.cos(pitch + cIn) * Math.sin(yaw) * (1 - 0.35 * i),
      Math.cos(pitch + cIn) * Math.cos(yaw),
    ];
    const len = Math.hypot(raw[0], raw[1], raw[2]);
    const dir = [raw[0] / len, raw[1] / len, raw[2] / len];
    const next = [
      p[0] + dir[0] * lengths[i],
      p[1] + dir[1] * lengths[i],
      p[2] + dir[2] * lengths[i],
    ];
    segs.push({ a: p, b: next, r1: radii[i], r2: radii[i + 1] });
    p = next;
  }
  return segs;
}

// Finger proportions & tightly packed MCP knuckle anchors
const FINGERS = [
  {
    name: "index",
    origin: [0.0, 11.5, 34.0],
    splayDeg: 9,
    curlsDeg: [22, 32, 11],
    lengths: [15.0, 10.0, 7.5],
    radii: [3.8, 3.0, 2.3, 1.85],
  },
  {
    name: "middle",
    origin: [0.0, 3.5, 36.0],
    splayDeg: 2,
    curlsDeg: [23, 34, 12],
    lengths: [17.0, 11.0, 8.0],
    radii: [4.0, 3.2, 2.4, 1.95],
  },
  {
    name: "ring",
    origin: [0.0, -4.5, 34.0],
    splayDeg: -5,
    curlsDeg: [24, 36, 13],
    lengths: [15.5, 10.0, 7.5],
    radii: [3.7, 2.9, 2.2, 1.8],
  },
  {
    name: "pinky",
    origin: [0.0, -12.0, 30.0],
    splayDeg: -12,
    curlsDeg: [25, 38, 14],
    lengths: [12.0, 8.0, 6.0],
    radii: [3.1, 2.4, 1.8, 1.45],
  },
].map((f) => ({
  ...f,
  segs: buildFingerSegments(f.origin, f.splayDeg, f.curlsDeg, f.lengths, f.radii),
}));

const THUMB = (() => {
  const origin = [3.5, 13.0, 12.0];
  const radii = [4.6, 3.6, 2.6];
  const lengths = [14.0, 11.0];
  return {
    origin,
    segs: buildThumbSegments(origin, 32, 22, [10, 26], lengths, radii),
  };
})();

function sdCanonicalPalm(lx, ly, lz) {
  // Contiguous sculpted palm slab from z = 0..36:
  // Width ~20 at wrist, widening smoothly to ~31 at knuckles; ~27 wide at z=18
  const t = clamp(lz / 36.0, 0, 1);
  const hw = mix(10.2, 15.8, Math.pow(t, 0.72));
  const ht = 4.9 + 0.35 * Math.sin(Math.PI * t);
  const yMid = mix(0.2, -0.35, t);
  const rEdge = 2.4;

  // Rounded box cross-section in XY
  const qx = Math.abs(lx) - (ht - rEdge);
  const qy = Math.abs(ly - yMid) - (hw - rEdge);
  const dXY =
    Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
    Math.min(Math.max(qx, qy), 0) -
    rEdge;

  // Knuckle arch line slopes from Middle/Index down toward Pinky (-Y)
  const zTop =
    35.8 -
    1.8 * smoothstep(3.5, 13.5, ly) -
    5.4 * smoothstep(-2.0, -13.5, ly);
  const dSlab = smax(dXY, lz - zTop, 2.2);

  // Thenar mound (+X/+Y/low-Z thumb muscle pad, thickening pad to ~12-13)
  const dThenar = sdEllipsoid(lx, ly, lz, 3.3, 8.2, 12.5, 3.6, 5.8, 10.5);
  let d = smin(dSlab, dThenar, 2.8);

  // Hypothenar ridge (outer heel on -Y)
  const dHypo = sdRoundCone(lx, ly, lz, 1.3, -9.8, 4.0, 1.6, -11.8, 25.0, 3.3, 3.6);
  d = smin(d, dHypo, 2.4);

  // Dorsal tendons (4 subtle extensor ridges along back -X) + knuckle bumps
  let dTendons = 1e6;
  for (let i = 0; i < FINGERS.length; i++) {
    const f = FINGERS[i];
    const [mx, my, mz] = f.origin;
    const wyStart = my * 0.48;
    const tend = sdRoundCone(
      lx,
      ly,
      lz,
      -4.1,
      wyStart,
      2.5,
      -3.8,
      my,
      mz - 1.5,
      1.35,
      1.65
    );
    const knuckleBump = sdSphere(lx, ly, lz, -2.0, my, mz - 0.8, f.radii[0] * 0.92);
    dTendons = Math.min(dTendons, tend, knuckleBump);
  }
  d = smin(d, dTendons, 1.8);

  // Concave palm hollow (+X face, z=14..28, y=-6..6) carving ~2.5-3.5 inward while keeping >=8 thick
  const dHollow = sdEllipsoid(lx, ly, lz, 6.4, 0.2, 20.5, 4.4, 7.2, 8.2);
  d = smax(d, -dHollow, 2.0);

  return d;
}

function evalCanonicalHand(lx, ly, lz, detailOut = null) {
  // Fast early Z/XY reject for grid evaluation outside local envelope
  if (lz < -2.0 || lz > 72.0 || Math.abs(ly) > 34.0 || lx < -12.0 || lx > 38.0) {
    return 10.0;
  }

  const dPalm = sdCanonicalPalm(lx, ly, lz);

  // Fingers + joint spheres (webbing fused cleanly into MCP ridge with smin k=2.0)
  let dFingers = 1e6;
  let creaseHint = 0;
  for (let fi = 0; fi < FINGERS.length; fi++) {
    const f = FINGERS[fi];
    for (let si = 0; si < f.segs.length; si++) {
      const s = f.segs[si];
      const segD = sdRoundCone(
        lx,
        ly,
        lz,
        s.a[0],
        s.a[1],
        s.a[2],
        s.b[0],
        s.b[1],
        s.b[2],
        s.r1,
        s.r2
      );
      dFingers = Math.min(dFingers, segD);
      if (si === 1 || si === 2) {
        const jD = sdSphere(lx, ly, lz, s.a[0], s.a[1], s.a[2], s.r1 + 0.35);
        dFingers = smin(dFingers, jD, 0.8);
        if (jD < 1.2) creaseHint = Math.max(creaseHint, 1 - clamp(jD / 1.2, 0, 1));
      }
    }
  }

  let d = smin(dPalm, dFingers, 2.0);

  // Thumb fused smoothly into Thenar mound (k = 3.0)
  let dThumb = 1e6;
  for (let si = 0; si < THUMB.segs.length; si++) {
    const s = THUMB.segs[si];
    const segD = sdRoundCone(
      lx,
      ly,
      lz,
      s.a[0],
      s.a[1],
      s.a[2],
      s.b[0],
      s.b[1],
      s.b[2],
      s.r1,
      s.r2
    );
    dThumb = Math.min(dThumb, segD);
    if (si === 1) {
      dThumb = smin(dThumb, sdSphere(lx, ly, lz, s.a[0], s.a[1], s.a[2], s.r1 + 0.35), 0.9);
    }
  }
  d = smin(d, dThumb, 3.0);

  // Flat wrist cut at z = 0 with 1-block bevel chamfer + recessed inner plate
  if (lz < 3.0) {
    // Chamfer narrows slightly right on the z=0..1 rim
    const rimChamfer = lz < 1.2 ? (1.2 - lz) * 0.75 : 0;
    d += rimChamfer;
    d = Math.max(d, -lz);
  }

  if (detailOut) {
    // Crevice / palm hollow / tendon groove hints for recessed violet accent placement
    const dHollowProx = Math.abs(sdEllipsoid(lx, ly, lz, 6.4, 0.2, 20.5, 4.4, 7.2, 8.2));
    const palmCrease =
      lx > 1.2 && lz > 12 && lz < 32 && dHollowProx < 2.2 ? 1.0 : 0.0;
    const wristChannel = lz >= 0 && lz < 2.4 && d < -0.6 ? 1.0 : 0.0;
    detailOut.violetMask = Math.max(palmCrease * 0.9, wristChannel * 0.85, creaseHint * 0.65);
    detailOut.isInner = lx > 1.5 ? 1 : 0;
  }

  return d;
}

// ---------------- STAGE 2: Rigid World Transform & Pose Placement ----------------
function norm3(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

function makeHandFrame({ origin, mirrorY, mirrorX, pitchDeg, yawDeg, rollDeg }) {
  // Base orthogonal basis before mirror: canonical +X, +Y, +Z
  let ex = [mirrorX ? -1 : 1, 0, 0];
  let ey = [0, mirrorY ? -1 : 1, 0];
  let ez = [0, 0, 1];

  const rotAxis = (v, ax, deg) => {
    const a = deg * DEG;
    const c = Math.cos(a);
    const s = Math.sin(a);
    if (ax === "X") return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c];
    if (ax === "Y") return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
    return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]];
  };

  // Apply Pitch (X), Yaw (Y), and local Roll around ez (Z)
  for (const ax of ["X", "Y"]) {
    const deg = ax === "X" ? pitchDeg : yawDeg;
    ex = rotAxis(ex, ax, deg);
    ey = rotAxis(ey, ax, deg);
    ez = rotAxis(ez, ax, deg);
  }
  const r = rollDeg * DEG;
  const cr = Math.cos(r);
  const sr = Math.sin(r);
  const exRolled = [
    ex[0] * cr + ey[0] * sr,
    ex[1] * cr + ey[1] * sr,
    ex[2] * cr + ey[2] * sr,
  ];
  const eyRolled = [
    -ex[0] * sr + ey[0] * cr,
    -ex[1] * sr + ey[1] * cr,
    -ex[2] * sr + ey[2] * cr,
  ];
  ex = norm3(exRolled);
  ey = norm3(eyRolled);
  ez = norm3(ez);

  return { origin, ex, ey, ez };
}

function evalFrame(frame, wx, wy, wz, detailOut = null) {
  const dx = wx - frame.origin[0];
  const dy = wy - frame.origin[1];
  const dz = wz - frame.origin[2];
  const lx = dx * frame.ex[0] + dy * frame.ex[1] + dz * frame.ex[2];
  const ly = dx * frame.ey[0] + dy * frame.ey[1] + dz * frame.ey[2];
  const lz = dx * frame.ez[0] + dy * frame.ez[1] + dz * frame.ez[2];
  return evalCanonicalHand(lx, ly, lz, detailOut);
}

// Asymmetric sculptural hand frames hugging R=34 meteor around [0,0,0]
// Left hand (-X): palm facing +X, ~18 deg forward roll, wrist back-left-low reaching forward-up
// Right hand (+X): opposite-handed mirror, slightly higher and more upright so concave palm shows
const LEFT_FRAME = makeHandFrame({
  origin: [-52.0, -14.0, -6.0],
  mirrorX: false,
  mirrorY: true,
  pitchDeg: -19,
  yawDeg: 19.5,
  rollDeg: -16,
});

const RIGHT_FRAME = makeHandFrame({
  origin: [52.0, -10.0, -5.5],
  mirrorX: true,
  mirrorY: true,
  pitchDeg: -22,
  yawDeg: -19.5,
  rollDeg: -7,
});

function evalWorld(wx, wy, wz, detailOut = null) {
  const dL = evalFrame(LEFT_FRAME, wx, wy, wz, detailOut);
  const dR = evalFrame(RIGHT_FRAME, wx, wy, wz, detailOut ? {} : null);
  let d = dL;
  if (dR < dL) {
    d = dR;
    if (detailOut) evalFrame(RIGHT_FRAME, wx, wy, wz, detailOut);
  }
  // Smooth meteor keep-out safety guard (only kicks in if any edge tries to breach R_SAFE = 40)
  const rMeteor = Math.hypot(wx, wy, wz);
  d = smax(d, R_SAFE - rMeteor, 0.8);
  return d;
}

// Expose Stage 1 & Stage 2 functions cleanly for audit checks without touching React output
if (typeof globalThis !== "undefined") {
  globalThis.__cosmicHandCanonical = {
    SIZE,
    CX,
    CY,
    CZ,
    R_METEOR,
    R_SAFE,
    FINGERS,
    THUMB,
    LEFT_FRAME,
    RIGHT_FRAME,
    evalCanonicalHand,
    evalFrame,
    evalWorld,
  };
}

// ---------------- Hash & Shading ----------------
function hash3(x, y, z) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const LIGHT_DIR = norm3([-0.28, 0.80, 0.52]);

function buildCosmicHandsOps() {
  const [SX, SY, SZ] = SIZE;
  const total = SX * SY * SZ;
  const distField = new Float32Array(total);
  const solid = new Uint8Array(total);

  const idx = (x, y, z) => (y * SZ + z) * SX + x;

  for (let y = 0; y < SY; y++) {
    const wy = y - CY;
    for (let z = 0; z < SZ; z++) {
      const wz = z - CZ;
      for (let x = 0; x < SX; x++) {
        const wx = x - CX;
        const d = evalWorld(wx, wy, wz);
        const i = idx(x, y, z);
        distField[i] = d;
        if (d <= 0) solid[i] = 1;
      }
    }
  }

  const stoneSampler = gradientSampler(STONE_WAYPOINTS, STONE_WAYPOINTS.length, {
    spacing: "distance",
    uniformity: 0.35,
    mode: "noise",
    randomness: 0.28,
    scale: 5,
    octaves: 2,
    seed: 17,
  });

  const ops = [];
  const detail = { violetMask: 0, isInner: 0 };

  for (let y = 1; y < SY - 1; y++) {
    const wy = y - CY;
    for (let z = 1; z < SZ - 1; z++) {
      const wz = z - CZ;
      for (let x = 1; x < SX - 1; x++) {
        const i = idx(x, y, z);
        if (!solid[i]) continue;

        // 100% hollow surface shell extraction (only voxels touching air on a 6-face)
        const isShell =
          !solid[i - 1] ||
          !solid[i + 1] ||
          !solid[i - SX] ||
          !solid[i + SX] ||
          !solid[i - SX * SZ] ||
          !solid[i + SX * SZ];
        if (!isShell) continue;

        const wx = x - CX;
        evalWorld(wx, wy, wz, detail);

        // Surface normal via SDF gradient
        const nx = distField[i + 1] - distField[i - 1];
        const ny = distField[i + SX * SZ] - distField[i - SX * SZ];
        const nz = distField[i + SX] - distField[i - SX];
        const nl = Math.hypot(nx, ny, nz) || 1;
        const n = [nx / nl, ny / nl, nz / nl];

        const diff = Math.max(
          0,
          n[0] * LIGHT_DIR[0] + n[1] * LIGHT_DIR[1] + n[2] * LIGHT_DIR[2]
        );

        // Crevice / AO approximation from offset SDF step
        const aoSample = evalWorld(
          wx + n[0] * 2.5,
          wy + n[1] * 2.5,
          wz + n[2] * 2.5
        );
        const ao = clamp(aoSample / 2.5, 0.25, 1.0);

        // Subtle rim glow facing toward the meteor center
        const invR = 1.0 / (Math.hypot(wx, wy, wz) || 1);
        const meteorFacing = clamp(
          (-n[0] * wx - n[1] * wy - n[2] * wz) * invR,
          0,
          1
        );

        const h = hash3(x, y, z);
        let blockKey;

        // Recessed violet highlights on inner palm creases, joint recesses, and wrist bevel
        if (detail.violetMask > 0.72 && h < 0.36 && meteorFacing > 0.15) {
          blockKey =
            h < 0.14
              ? VOIDSTONE
              : h < 0.27
              ? PURPLE_LAPIS
              : MAGENTA_LAPIS;
        } else {
          // Baked shading along dark-stone gradient [0=coal_block .. 1=cobblestone]
          const shadeT = clamp(
            0.14 + 0.56 * diff * ao + 0.22 * meteorFacing + 0.10 * clamp((wy + 16) / 48, 0, 1),
            0.0,
            0.96
          );
          blockKey = stoneSampler.sample(x, y, z, shadeT);
        }

        ops.push(<Block key={`${x},${y},${z}`} block={blockKey} at={[x, y, z]} />);
      }
    }
  }

  return ops;
}

const DESIGN_OPS = buildCosmicHandsOps();

export default function Design() {
  return (
    <Structure name="Cosmic Hands Meteor Frame" size={SIZE} viewHeight={680} showGrid>
      <GradientStrip blocks={STONE_WAYPOINTS} steps={STONE_WAYPOINTS.length} spacing="distance" />
      {DESIGN_OPS}
    </Structure>
  );
}
