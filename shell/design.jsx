// Cosmic Hands Meteor Frame — 3-Stage Canonical Anatomy & Rigid World Placement
// Meteor anchor sphere: center [CX, CY, CZ] = [84, 52, 48], R_m = 34 (keep-out R_safe = 36.0)

const { Structure, Block, GradientStrip, gradientSampler } = window.GtnhBlueprint;

const SIZE = [168, 112, 112];
const CX = 84;
const CY = 52;
const CZ = 48;
const R_METEOR = 34;
const R_SAFE = 36.0;

// Approved 14-stop Grimstone-free GTNH 2.9 Survival dark-stone palette (isotropic faces=1, CIELAB L* 4.7 -> 53.3)
const STONE_WAYPOINTS = [
  "minecraft:coal_block@0",
  "appliedenergistics2:tile.BlockSkyStone@0",
  "appliedenergistics2:tile.BlockSkyStone@2",
  "Railcraft:cube@6",
  "ProjRed|Exploration:projectred.exploration.stone@2",
  "gregtech:gt.blockgranites@1",
  "etfuturum:deepslate_bricks@1",
  "etfuturum:deepslate_bricks@0",
  "etfuturum:cobbled_deepslate@0",
  "BiomesOPlenty:ashStone@0",
  "chisel:nucrete@1",
  "etfuturum:tuff@0",
  "minecraft:stonebrick@2",
  "minecraft:cobblestone@0",
];

// ---------------- Math & SDF Primitives ----------------
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const mix = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const DEG = Math.PI / 180;

function norm3(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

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
    const dir = norm3([
      Math.sin(cumCurl),
      Math.cos(cumCurl) * sy,
      Math.cos(cumCurl) * cz,
    ]);
    // Unit normal toward inner palmar flexor side, orthogonal to dir in the curl plane
    const flexNormal = [
      Math.cos(cumCurl),
      -Math.sin(cumCurl) * sy,
      -Math.sin(cumCurl) * cz,
    ];
    const next = [
      p[0] + dir[0] * lengths[i],
      p[1] + dir[1] * lengths[i],
      p[2] + dir[2] * lengths[i],
    ];
    segs.push({ a: p, b: next, r1: radii[i], r2: radii[i + 1], flexNormal });
    p = next;
  }
  return segs;
}

function buildThumbSegments(origin, yawDeg, pitchDeg, curlsDeg, lengths, radii) {
  // Opposable thumb: starts at (+3.2, +13.0, 11.5), angles forward (+Z), outward (+Y), inward (+X)
  const yaw = yawDeg * DEG;
  const pitch = pitchDeg * DEG;
  const segs = [];
  let p = [origin[0], origin[1], origin[2]];
  let cIn = 0;

  for (let i = 0; i < lengths.length; i++) {
    cIn += curlsDeg[i] * DEG;
    const dir = norm3([
      Math.sin(pitch + cIn),
      Math.cos(pitch + cIn) * Math.sin(yaw) * (1 - 0.35 * i),
      Math.cos(pitch + cIn) * Math.cos(yaw),
    ]);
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

const CANONICAL_FINGER_SPECS = [
  {
    name: "index",
    origin: [0.0, 11.8, 34.0],
    splayDeg: 9,
    curlsDeg: [22, 32, 10],
    lengths: [15.0, 10.0, 7.5],
    radii: [3.6, 2.9, 2.3, 1.85],
  },
  {
    name: "middle",
    origin: [0.0, 3.5, 36.0],
    splayDeg: 2,
    curlsDeg: [23, 34, 11],
    lengths: [17.0, 11.0, 8.0],
    radii: [3.8, 3.1, 2.4, 1.95],
  },
  {
    name: "ring",
    origin: [0.0, -4.8, 34.0],
    splayDeg: -4,
    curlsDeg: [24, 36, 11],
    lengths: [15.5, 10.0, 7.5],
    radii: [3.5, 2.8, 2.2, 1.8],
  },
  {
    name: "pinky",
    origin: [0.0, -12.4, 30.0],
    splayDeg: -9,
    curlsDeg: [25, 38, 12],
    lengths: [12.0, 8.0, 6.0],
    radii: [3.0, 2.3, 1.8, 1.45],
  },
];

function resolveFingerOverride(ovr, idx, name, fallback) {
  if (ovr == null) return fallback;
  if (Array.isArray(ovr)) return ovr[idx] ?? fallback;
  if (typeof ovr === "object") return ovr[name] ?? fallback;
  return fallback;
}

function makeHandRig(overrides = {}) {
  const {
    fingerSplay,
    fingerCurls,
    thumbYaw = 32,
    thumbPitch = 22,
    thumbCurls = [10, 26],
  } = overrides;

  const fingers = CANONICAL_FINGER_SPECS.map((spec, idx) => {
    const splayDeg = resolveFingerOverride(fingerSplay, idx, spec.name, spec.splayDeg);
    const curlsDeg = resolveFingerOverride(fingerCurls, idx, spec.name, spec.curlsDeg);
    return {
      name: spec.name,
      origin: [...spec.origin],
      splayDeg,
      curlsDeg: [...curlsDeg],
      lengths: [...spec.lengths],
      radii: [...spec.radii],
      segs: buildFingerSegments(spec.origin, splayDeg, curlsDeg, spec.lengths, spec.radii),
    };
  });

  const thumbOrigin = [3.2, 13.0, 11.5];
  const thumbLengths = [14.0, 11.0];
  const thumbRadii = [4.5, 3.5, 2.5];
  const thumb = {
    origin: thumbOrigin,
    yawDeg: thumbYaw,
    pitchDeg: thumbPitch,
    curlsDeg: [...thumbCurls],
    lengths: thumbLengths,
    radii: thumbRadii,
    segs: buildThumbSegments(thumbOrigin, thumbYaw, thumbPitch, thumbCurls, thumbLengths, thumbRadii),
  };

  return { fingers, thumb };
}

const CANONICAL_RIG = makeHandRig();

function sdCanonicalPalm(lx, ly, lz, detailOut = null) {
  // Contiguous sculpted palm slab from z = 0..36:
  // Width ~20 at wrist, widening smoothly to ~31 at knuckles; >=26 wide at z=18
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
    5.4 * smoothstep(2.5, -13.5, ly);
  const dSlab = smax(dXY, lz - zTop, 2.2);

  // Thenar mound (+X/+Y/low-Z thumb muscle pad)
  const dThenar = sdEllipsoid(lx, ly, lz, 3.3, 8.2, 12.5, 3.6, 5.8, 10.5);
  let d = smin(dSlab, dThenar, 2.8);

  // Hypothenar ridge (outer heel on -Y)
  const dHypo = sdRoundCone(lx, ly, lz, 1.3, -9.8, 4.0, 1.6, -11.8, 25.0, 3.3, 3.6);
  d = smin(d, dHypo, 2.4);

  // Dorsal tendons (4 subtle extensor ridges along back -X) + MCP knuckle bumps
  let dTendons = 1e6;
  for (let i = 0; i < CANONICAL_FINGER_SPECS.length; i++) {
    const f = CANONICAL_FINGER_SPECS[i];
    const [, my, mz] = f.origin;
    const wyStart = my * 0.48;
    const tend = sdRoundCone(
      lx, ly, lz,
      -4.1, wyStart, 2.5,
      -3.8, my, mz - 1.5,
      1.35, 1.65
    );
    const knuckleBump = sdSphere(lx, ly, lz, -2.0, my, mz - 0.8, f.radii[0] * 0.92);
    dTendons = Math.min(dTendons, tend, knuckleBump);
  }
  d = smin(d, dTendons, 1.8);

  // Concave palm hollow (+X face, z=14..28, y=-6..6) calibrated so min thickness at center >= 8.2
  const dHollow = sdEllipsoid(lx, ly, lz, 7.3, 0.2, 20.5, 4.2, 7.2, 8.2);
  d = smax(d, -dHollow, 2.0);

  if (detailOut) {
    const hollowProx =
      lx > 1.0 && lz > 11.0 && lz < 30.0
        ? smoothstep(2.4, 0.0, Math.abs(dHollow))
        : 0;
    const tendonProx =
      smoothstep(1.5, 0.0, Math.abs(dTendons)) * smoothstep(-2.0, -4.5, lx);
    detailOut.creviceShadow = hollowProx * 0.95;
    detailOut.ridgeHighlight = tendonProx * 0.85;
  }

  return d;
}

function evalCanonicalHand(lx, ly, lz, rig = CANONICAL_RIG, detailOut = null) {
  // Widened early-reject envelope so 12-block AO probes never hit a discontinuous 10.0 cliff
  if (lz < -16.0 || lz > 88.0 || Math.abs(ly) > 48.0 || lx < -26.0 || lx > 52.0) {
    if (detailOut) {
      detailOut.creviceShadow = 0;
      detailOut.ridgeHighlight = 0;
    }
    const bx = lx < -6.0 ? -6.0 - lx : lx > 40.0 ? lx - 40.0 : 0.0;
    const by = Math.abs(ly) > 26.0 ? Math.abs(ly) - 26.0 : 0.0;
    const bz = lz < 0.0 ? -lz : lz > 72.0 ? lz - 72.0 : 0.0;
    return Math.max(12.0, Math.hypot(bx, by, bz));
  }

  const activeRig = rig && rig.fingers ? rig : CANONICAL_RIG;
  const dPalm = sdCanonicalPalm(lx, ly, lz, detailOut);

  // Isolated per-finger accumulation (zero cross-finger webbing bloat) combined via Math.min
  let dFingers = 1e6;
  let bestFingerD = 1e6;
  let secondFingerD = 1e6;
  let innerCreaseHint = 0;
  let dorsalKnuckleHint = 0;
  let minTipD = 1e6;

  for (let fi = 0; fi < activeRig.fingers.length; fi++) {
    const f = activeRig.fingers[fi];
    let dFinger = 1e6;
    for (let si = 0; si < f.segs.length; si++) {
      const s = f.segs[si];
      const segD = sdRoundCone(
        lx, ly, lz,
        s.a[0], s.a[1], s.a[2],
        s.b[0], s.b[1], s.b[2],
        s.r1, s.r2
      );
      dFinger = Math.min(dFinger, segD);
      if (si === 1 || si === 2) {
        const jD = sdSphere(lx, ly, lz, s.a[0], s.a[1], s.a[2], s.r1 + 0.35);
        dFinger = smin(dFinger, jD, 0.8);
        if (detailOut && jD < 1.2) {
          const jointProx = 1 - clamp(jD / 1.2, 0, 1);
          const prevFlex = f.segs[si - 1].flexNormal;
          const jf = norm3([
            prevFlex[0] + s.flexNormal[0],
            prevFlex[1] + s.flexNormal[1],
            prevFlex[2] + s.flexNormal[2],
          ]);
          const flexProj =
            (lx - s.a[0]) * jf[0] +
            (ly - s.a[1]) * jf[1] +
            (lz - s.a[2]) * jf[2];
          if (flexProj > 0.4) {
            innerCreaseHint = Math.max(innerCreaseHint, jointProx);
          } else if (flexProj < -0.3) {
            dorsalKnuckleHint = Math.max(dorsalKnuckleHint, jointProx);
          }
        }
      }
      if (detailOut && si === f.segs.length - 1) {
        const tipD = Math.hypot(lx - s.b[0], ly - s.b[1], lz - s.b[2]) - s.r2;
        if (tipD < minTipD) minTipD = tipD;
      }
    }
    dFingers = Math.min(dFingers, dFinger);
    if (detailOut) {
      if (dFinger < bestFingerD) {
        secondFingerD = bestFingerD;
        bestFingerD = dFinger;
      } else if (dFinger < secondFingerD) {
        secondFingerD = dFinger;
      }
    }
  }

  let d = smin(dPalm, dFingers, 2.0);

  // Thumb fused smoothly into Thenar mound (k = 3.0)
  let dThumb = 1e6;
  for (let si = 0; si < activeRig.thumb.segs.length; si++) {
    const s = activeRig.thumb.segs[si];
    const segD = sdRoundCone(
      lx, ly, lz,
      s.a[0], s.a[1], s.a[2],
      s.b[0], s.b[1], s.b[2],
      s.r1, s.r2
    );
    dThumb = Math.min(dThumb, segD);
    if (si === 1) {
      const tjD = sdSphere(lx, ly, lz, s.a[0], s.a[1], s.a[2], s.r1 + 0.35);
      dThumb = smin(dThumb, tjD, 0.9);
    }
    if (detailOut && si === activeRig.thumb.segs.length - 1) {
      const tipD = Math.hypot(lx - s.b[0], ly - s.b[1], lz - s.b[2]) - s.r2;
      if (tipD < minTipD) minTipD = tipD;
    }
  }
  d = smin(d, dThumb, 3.0);

  // Flat wrist cut at z = 0 with outer 1-block bevel chamfer + true 1-block recessed inner plate
  let wristRimMask = 0;
  let wristRecessMask = 0;
  if (lz < 8.0) {
    const rimChamfer = lz < 1.2 ? clamp(1.2 - lz, 0, 1.5) * 0.75 : 0;
    d += rimChamfer;
    d = Math.max(d, -lz);

    const rRecess = 1.6;
    const qrx = Math.abs(lx) - (2.8 - rRecess);
    const qry = Math.abs(ly - 0.2) - (7.4 - rRecess);
    const dCoreXY =
      Math.hypot(Math.max(qrx, 0), Math.max(qry, 0)) +
      Math.min(Math.max(qrx, qry), 0) -
      rRecess;
    const dRecess = smax(dCoreXY, lz - 1.05, 0.25);
    d = smax(d, -dRecess, 0.25);

    if (detailOut && lz > -0.6 && lz < 2.2) {
      wristRimMask = smoothstep(1.6, 0.4, lz) * smoothstep(-0.3, 0.6, dCoreXY);
      wristRecessMask = smoothstep(1.8, 0.6, lz) * smoothstep(0.3, -0.5, dCoreXY);
    }
  }

  if (detailOut) {
    const webbingProx =
      lz > 28.0 && lz < 44.0 && bestFingerD < 1.8 && secondFingerD < 2.4
        ? smoothstep(2.0, 0.0, Math.abs(bestFingerD - secondFingerD)) *
          smoothstep(2.2, 0.2, bestFingerD)
        : 0;
    const palmFingerCrease =
      lx > 0.5 && lz > 30.0 && lz < 38.0 && dPalm < 1.5 && bestFingerD < 1.5
        ? 0.55
        : 0;
    const tipMask = smoothstep(4.2, 0.6, minTipD);

    detailOut.creviceShadow = clamp(
      Math.max(
        detailOut.creviceShadow,
        webbingProx * 0.85,
        palmFingerCrease,
        innerCreaseHint * 0.8,
        wristRecessMask * 0.9
      ),
      0,
      1
    );
    detailOut.ridgeHighlight = clamp(
      Math.max(
        detailOut.ridgeHighlight,
        dorsalKnuckleHint * 0.85,
        tipMask * 0.85,
        wristRimMask * 0.9
      ),
      0,
      1
    );
  }

  return d;
}

// ---------------- STAGE 2: Rigid World Transform & Pose Placement ----------------

function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function makeBasisFrame({ palmCenter, palmLocalZ = 18, ezDir, exHint, handedness }) {
  if (handedness !== 1 && handedness !== -1) {
    throw new Error(`makeBasisFrame: handedness must be 1 or -1, got ${handedness}`);
  }
  const ezLen = Math.hypot(ezDir[0], ezDir[1], ezDir[2]);
  if (ezLen < 1e-6) {
    throw new Error("makeBasisFrame: ezDir must be non-zero");
  }
  const ez = [ezDir[0] / ezLen, ezDir[1] / ezLen, ezDir[2] / ezLen];

  const exHintLen = Math.hypot(exHint[0], exHint[1], exHint[2]);
  if (exHintLen < 1e-6) {
    throw new Error("makeBasisFrame: exHint must be non-zero");
  }
  const proj = dot3(exHint, ez);
  const exRaw = [
    exHint[0] - proj * ez[0],
    exHint[1] - proj * ez[1],
    exHint[2] - proj * ez[2],
  ];
  const exLen = Math.hypot(exRaw[0], exRaw[1], exRaw[2]);
  if (exLen < 1e-6 * exHintLen) {
    throw new Error("makeBasisFrame: exHint must not be collinear with ezDir");
  }
  const ex = [exRaw[0] / exLen, exRaw[1] / exLen, exRaw[2] / exLen];
  const ey = handedness > 0 ? norm3(cross3(ez, ex)) : norm3(cross3(ex, ez));
  const origin = [
    palmCenter[0] - palmLocalZ * ez[0],
    palmCenter[1] - palmLocalZ * ez[1],
    palmCenter[2] - palmLocalZ * ez[2],
  ];
  return { origin, ex, ey, ez, handedness };
}

function evalFrame(frame, wx, wy, wz, rig = CANONICAL_RIG, detailOut = null) {
  const dx = wx - frame.origin[0];
  const dy = wy - frame.origin[1];
  const dz = wz - frame.origin[2];
  const lx = dx * frame.ex[0] + dy * frame.ex[1] + dz * frame.ex[2];
  const ly = dx * frame.ey[0] + dy * frame.ey[1] + dz * frame.ey[2];
  const lz = dx * frame.ez[0] + dy * frame.ez[1] + dz * frame.ez[2];
  return evalCanonicalHand(lx, ly, lz, rig, detailOut);
}

// Per-hand FK rigs: cohesive natural curls across all 4 fingers with Middle crown arch >= Ring & > Pinky
const LEFT_RIG = makeHandRig({
  fingerSplay: [11, 3, -4, -10],
  fingerCurls: {
    index: [19, 29, 12],
    middle: [20, 30, 12],
    ring: [20, 29, 13],
    pinky: [15, 20, 9],
  },
  thumbYaw: 44,
  thumbPitch: 24,
  thumbCurls: [14, 24],
});

const RIGHT_RIG = makeHandRig({
  fingerSplay: [9, 4, -4, -9],
  fingerCurls: {
    index: [20, 32, 13],
    middle: [21, 34, 14],
    ring: [20, 30, 13],
    pinky: [14, 19, 9],
  },
  thumbYaw: 15,
  thumbPitch: 44,
  thumbCurls: [22, 24],
});

// Asymmetric upward-cradling frames hugging R=34 meteor around [0,0,0] with >=36 natural clearance
// Left hand (-X, det=-1): wrist low-left reaching upward-inward-forward, slight dorsal tilt (ex.z < 0)
// Right hand (+X, det=+1): wrist low-right reaching upward-inward-forward, open concave palm (ex.z > 0)
const LEFT_FRAME = makeBasisFrame({
  palmCenter: [-43.8, -5.4, 24.2],
  palmLocalZ: 18,
  ezDir: [0.31, 0.935, 0.175],
  exHint: [0.91, 0.14, -0.06],
  handedness: -1,
});

const RIGHT_FRAME = makeBasisFrame({
  palmCenter: [45.0, -3.2, 24.0],
  palmLocalZ: 18,
  ezDir: [-0.30, 0.944, 0.14],
  exHint: [-0.90, 0.16, 0.14],
  handedness: 1,
});

function evalWorld(wx, wy, wz, detailOut = null) {
  const dL = evalFrame(LEFT_FRAME, wx, wy, wz, LEFT_RIG, null);
  const dR = evalFrame(RIGHT_FRAME, wx, wy, wz, RIGHT_RIG, null);
  if (dR < dL) {
    if (detailOut) evalFrame(RIGHT_FRAME, wx, wy, wz, RIGHT_RIG, detailOut);
    return dR;
  }
  if (detailOut) evalFrame(LEFT_FRAME, wx, wy, wz, LEFT_RIG, detailOut);
  return dL;
}

// ---------------- Shading & AO ----------------
const LIGHT_DIR = norm3([0.0, 0.74, 0.67]);

const AO_STEPS = [1.5, 3.5, 7.0, 12.0];
const AO_WEIGHTS = [0.55, 0.65, 0.90, 0.75];
const AO_WEIGHT_SUM = AO_WEIGHTS.reduce((a, b) => a + b, 0);

function computeAO(wx, wy, wz, nx, ny, nz, d0 = evalWorld(wx, wy, wz)) {
  let occ = 0;
  for (let k = 0; k < AO_STEPS.length; k++) {
    const s = AO_STEPS[k];
    const dSample = evalWorld(wx + nx * s, wy + ny * s, wz + nz * s);
    occ += AO_WEIGHTS[k] * clamp(1 - (dSample - d0) / s, 0, 1);
  }
  return clamp(1 - 1.75 * (occ / AO_WEIGHT_SUM), 0.12, 1.0);
}

// Expose Stage 1, Stage 2, and Shading contract cleanly for audit checks without touching React output
if (typeof globalThis !== "undefined") {
  globalThis.__cosmicHandCanonical = {
    SIZE,
    CX,
    CY,
    CZ,
    R_METEOR,
    R_SAFE,
    STONE_WAYPOINTS,
    FINGERS: CANONICAL_RIG.fingers,
    THUMB: CANONICAL_RIG.thumb,
    LEFT_RIG,
    RIGHT_RIG,
    LEFT_FRAME,
    RIGHT_FRAME,
    makeHandRig,
    makeBasisFrame,
    evalCanonicalHand,
    evalFrame,
    evalWorld,
    computeAO,
  };
}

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
    mode: "noise",
    randomness: 0.24,
    scale: 6,
    octaves: 2,
    seed: 17,
  });

  const ops = [];
  const detail = {
    creviceShadow: 0,
    ridgeHighlight: 0,
  };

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
        const d0 = distField[i];
        detail.creviceShadow = 0;
        detail.ridgeHighlight = 0;
        evalWorld(wx, wy, wz, detail);

        // Surface normal via SDF gradient
        const nx = distField[i + 1] - distField[i - 1];
        const ny = distField[i + SX * SZ] - distField[i - SX * SZ];
        const nz = distField[i + SX] - distField[i - SX];
        const nl = Math.hypot(nx, ny, nz) || 1;
        const n = [nx / nl, ny / nl, nz / nl];

        // Symmetric wrap diffuse + underside lift (compensating viewer SHADE[DOWN] = 0.5)
        const wrap = clamp((dot3(n, LIGHT_DIR) + 0.45) / 1.45, 0, 1);
        const undersideLift = 0.14 * clamp(-n[1], 0, 1);

        // 4-step d0-corrected SDF ambient occlusion
        const ao = computeAO(wx, wy, wz, n[0], n[1], n[2], d0);

        // Distance-attenuated meteor rim bounce
        const rMeteor = Math.hypot(wx, wy, wz) || 1;
        const meteorFacing = clamp((-n[0] * wx - n[1] * wy - n[2] * wz) / rMeteor, 0, 1);
        const meteorProx = smoothstep(72, 36, rMeteor);
        const meteorRim = meteorFacing * (0.55 + 0.45 * meteorProx);

        // Anatomical surface modulation + two-lobe key/rim lighting mapped across [0.02, 0.96]
        const keyOrRim = Math.max(0.82 * wrap, 0.78 * meteorRim) + 0.18 * Math.min(wrap, meteorRim);
        const rawT =
          (0.04 + keyOrRim + undersideLift) * (0.16 + 0.84 * ao) -
          0.17 * detail.creviceShadow +
          0.16 * detail.ridgeHighlight;
        const shadeT = mix(0.02, 0.96, Math.pow(clamp(rawT, 0, 1), 0.88));
        const blockKey = stoneSampler.sample(x, y, z, shadeT);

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
      <GradientStrip blocks={STONE_WAYPOINTS} steps={STONE_WAYPOINTS.length} />
      {DESIGN_OPS}
    </Structure>
  );
}
