// Colour gradients between blocks: a strip of blocks whose colours step
// evenly (or distance-weighted) from one waypoint block to the next, a seeded
// noise field that lays that strip across boxes/radial fields/custom shapes,
// plus nearest-colour matching and automatic Base/Wall/Accent palette creation.
//
// Colours are compared in CIELAB (D65) using CIEDE2000 (or CIE76), paired with
// Tessera-style texture-uniformity scoring so flat building blocks beat noisy ones.

// ---- colour ------------------------------------------------------------

/** "#rrggbb" -> [r, g, b] in 0..255. */
export function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const lin = c => (c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const f = t => t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116;

/** sRGB [0..255] -> CIELAB [L, a, b] (D65 white). */
export function rgbLab([r, g, b]) {
  const R = lin(r), G = lin(g), B = lin(b);
  const x = (0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047;
  const y = 0.2126729 * R + 0.7151522 * G + 0.0721750 * B;
  const z = (0.0193339 * R + 0.1191920 * G + 0.9503041 * B) / 1.08883;
  const fx = f(x), fy = f(y), fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/** Squared CIE76 distance between two Lab colours. */
export const dist2 = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;

/** Euclidean CIE76 distance between two Lab colours. */
export const deltaE = (p, q) => Math.sqrt(dist2(p, q));

const D2R = Math.PI / 180;
const POW25_7 = 25 ** 7;

/** CIEDE2000 perceptual colour difference (kL = kC = kH = 1). */
export function deltaE2000(p, q) {
  const [L1, a1, b1] = p;
  const [L2, a2, b2] = q;
  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const Cbar = 0.5 * (C1 + C2);
  const Cbar7 = Cbar ** 7;
  const G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + POW25_7)));

  const a1p = (1 + G) * a1;
  const a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1);
  const C2p = Math.hypot(a2p, b2);

  const hp = (b, ap) => (b === 0 && ap === 0 ? 0 : (Math.atan2(b, ap) / D2R + 360) % 360);
  const h1p = hp(b1, a1p);
  const h2p = hp(b2, a2p);

  const dLp = L2 - L1;
  const dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) {
    const dh = h2p - h1p;
    if (Math.abs(dh) <= 180) dhp = dh;
    else if (dh > 180) dhp = dh - 360;
    else dhp = dh + 360;
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(dhp * 0.5 * D2R);

  const Lbp = 0.5 * (L1 + L2);
  const Cbp = 0.5 * (C1p + C2p);
  let hbp = h1p + h2p;
  if (C1p * C2p !== 0) {
    if (Math.abs(h1p - h2p) <= 180) hbp = 0.5 * (h1p + h2p);
    else if (h1p + h2p < 360) hbp = 0.5 * (h1p + h2p + 360);
    else hbp = 0.5 * (h1p + h2p - 360);
  }

  const T =
    1 -
    0.17 * Math.cos((hbp - 30) * D2R) +
    0.24 * Math.cos(2 * hbp * D2R) +
    0.32 * Math.cos((3 * hbp + 6) * D2R) -
    0.20 * Math.cos((4 * hbp - 63) * D2R);

  const dTheta = 30 * Math.exp(-(((hbp - 275) / 25) ** 2));
  const Cbp7 = Cbp ** 7;
  const RC = 2 * Math.sqrt(Cbp7 / (Cbp7 + POW25_7));
  const L50 = (Lbp - 50) ** 2;
  const SL = 1 + (0.015 * L50) / Math.sqrt(20 + L50);
  const SC = 1 + 0.045 * Cbp;
  const SH = 1 + 0.015 * Cbp * T;
  const RT = -Math.sin(2 * dTheta * D2R) * RC;

  const tL = dLp / SL;
  const tC = dCp / SC;
  const tH = dHp / SH;
  return Math.sqrt(tL * tL + tC * tC + tH * tH + RT * tC * tH);
}

/** Chroma (saturation) in CIELAB. */
export const labChroma = lab => Math.hypot(lab[1], lab[2]);

/** Shortest angular hue difference in degrees [0..180] in CIELAB. */
export function labHueDiff(a, b) {
  const da = Math.atan2(a[2], a[1]) / D2R;
  const db = Math.atan2(b[2], b[1]) / D2R;
  const d = Math.abs(da - db) % 360;
  return d > 180 ? 360 - d : d;
}

const pickDist = metric => (metric === "cie76" ? deltaE : deltaE2000);
const toSet = v => (!v ? null : v instanceof Set ? v : new Set(v));

function candidateScore(c, targetLab, distFn, uniformity, avoidSet, avoidPenalty) {
  let score = distFn(c.lab, targetLab) + uniformity * ((c.contrast ?? 0) * 100);
  if (avoidSet && avoidSet.has(c.key)) score += avoidPenalty;
  return score;
}

// ---- strip -------------------------------------------------------------

/**
 * A strip of `length` block keys from waypoint to waypoint. Waypoints sit at
 * evenly spaced (or perceptual-distance-weighted) slots; every slot between
 * gets the candidate minimizing `distance(lab, target) + uniformity * (contrast * 100)`.
 *
 * waypoints:  [{ key, lab }] (at least 1)
 * candidates: [{ key, lab, contrast? }] blocks the in-between slots may use
 * options:
 *   unique:       no block twice in the strip (default true)
 *   metric:       "ciede2000" (default) | "cie76"
 *   uniformity:   weight on texture contrast*100 (default 0.30)
 *   spacing:      "even" (default) | "distance" (proportional to perceptual jump)
 *   exclude:      Set/iterable of block keys never chosen as in-between steps
 *   avoid:        Set/iterable of block keys penalized by avoidPenalty
 *   avoidPenalty: score penalty for avoided blocks (default 15)
 */
export function gradientStrip(waypoints, candidates, length, opts = {}) {
  const {
    unique = true,
    metric = "ciede2000",
    uniformity = 0.30,
    spacing = "even",
    exclude = null,
    avoid = null,
    avoidPenalty = 15,
  } = opts;

  if (!waypoints.length) return [];
  const n = waypoints.length;
  length = Math.max(length, n);
  if (n === 1) return Array(length).fill(waypoints[0].key);

  const distFn = pickDist(metric);
  const excludeSet = toSet(exclude);
  const avoidSet = toSet(avoid);

  // Compute monotonic slot indices for each waypoint.
  const at = Array(n);
  at[0] = 0;
  at[n - 1] = length - 1;
  if (n > 2) {
    if (spacing === "distance") {
      const cum = [0];
      for (let i = 0; i < n - 1; i++) {
        cum.push(cum[i] + Math.max(1e-3, distFn(waypoints[i].lab, waypoints[i + 1].lab)));
      }
      const total = cum[n - 1] || 1;
      for (let i = 1; i < n - 1; i++) {
        const raw = Math.round((cum[i] / total) * (length - 1));
        at[i] = Math.min(length - 1 - (n - 1 - i), Math.max(at[i - 1] + 1, raw));
      }
    } else {
      for (let i = 1; i < n - 1; i++) {
        const raw = Math.round(i * (length - 1) / (n - 1));
        at[i] = Math.min(length - 1 - (n - 1 - i), Math.max(at[i - 1] + 1, raw));
      }
    }
  }

  const out = Array(length);
  const used = new Set(waypoints.map(w => w.key));
  waypoints.forEach((w, i) => { out[at[i]] = w.key; });

  for (let s = 0; s < n - 1; s++) {
    const a = waypoints[s], b = waypoints[s + 1], i0 = at[s], i1 = at[s + 1];
    for (let i = i0 + 1; i < i1; i++) {
      const t = (i - i0) / (i1 - i0);
      const want = [0, 1, 2].map(k => a.lab[k] + (b.lab[k] - a.lab[k]) * t);
      let best = null, bestS = Infinity, any = null, anyS = Infinity;
      for (const c of candidates) {
        if (excludeSet && excludeSet.has(c.key)) continue;
        const sc = candidateScore(c, want, distFn, uniformity, avoidSet, avoidPenalty);
        if (sc < anyS) { anyS = sc; any = c; }
        if (unique && used.has(c.key)) continue;
        if (sc < bestS) { bestS = sc; best = c; }
      }
      const pick = best ?? any ?? a;
      used.add(pick.key);
      out[i] = pick.key;
    }
  }
  return out;
}

// ---- nearest colour & palette generator --------------------------------

/**
 * Rank candidates nearest to `targetLab` using `metric` + `uniformity` penalty.
 * Returns up to `count` entries: [{ key, deltaE, score, contrast }].
 */
export function nearestByLab(targetLab, candidates, count = 12, opts = {}) {
  const {
    metric = "ciede2000",
    uniformity = 0.30,
    exclude = null,
    avoid = null,
    avoidPenalty = 15,
  } = opts;
  const distFn = pickDist(metric);
  const excludeSet = toSet(exclude);
  const avoidSet = toSet(avoid);
  const scored = [];
  for (const c of candidates) {
    if (excludeSet && excludeSet.has(c.key)) continue;
    const d = distFn(c.lab, targetLab);
    const score = d + uniformity * ((c.contrast ?? 0) * 100) + (avoidSet && avoidSet.has(c.key) ? avoidPenalty : 0);
    scored.push({ key: c.key, deltaE: d, score, contrast: c.contrast ?? 0 });
  }
  scored.sort((a, b) => a.score - b.score || a.deltaE - b.deltaE);
  return scored.slice(0, Math.max(0, count));
}

function makePrng(seed) {
  let s = (Number(seed) | 0) || 1;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ANCHOR_PATTERN = [0, 1, 0, 1, 2];
const NEUTRAL_LAB = [70, 0, 0];

/**
 * Seeded Base / Wall / Accent / Extra palette builder (ported from Tessera's PaletteEngine).
 * `locked` is an array of `{ key, lab } | null` slots to keep fixed.
 */
export function generatePalette(locked, candidates, count = 5, seed = 1, opts = {}) {
  const { metric = "ciede2000", exclude = null } = opts;
  const distFn = pickDist(metric);
  const excludeSet = toSet(exclude);
  const pool = excludeSet ? candidates.filter(c => !excludeSet.has(c.key)) : candidates.slice();
  const rnd = makePrng(seed);

  const out = Array(Math.max(0, count)).fill(null);
  const used = new Set();
  if (Array.isArray(locked)) {
    for (let i = 0; i < out.length && i < locked.length; i++) {
      if (locked[i]) {
        out[i] = locked[i];
        used.add(locked[i].key);
      }
    }
  }
  if (!pool.length) return [];

  const pickOr = (list) => {
    if (list.length) return list[Math.floor(rnd() * list.length)];
    const unused = pool.filter(c => !used.has(c.key));
    if (unused.length) return unused[Math.floor(rnd() * unused.length)];
    return pool[Math.floor(rnd() * pool.length)];
  };

  const near = (anchorLab, lo, hi) =>
    pool.filter(c => {
      if (used.has(c.key)) return false;
      const d = distFn(anchorLab, c.lab);
      return d >= lo && d <= hi;
    });

  // Slot 0: neutral structural base
  if (out.length > 0 && !out[0]) {
    const neutrals = pool.filter(c => !used.has(c.key) && labChroma(c.lab) < 14);
    out[0] = pickOr(neutrals);
    used.add(out[0].key);
  }
  const baseLab = out[0]?.lab ?? NEUTRAL_LAB;
  const baseChroma = labChroma(baseLab);

  // Slot 1: analogous wall
  if (out.length > 1 && !out[1]) {
    let wall = near(baseLab, 8, 32);
    if (!wall.length) wall = near(baseLab, 3, 50);
    out[1] = pickOr(wall);
    used.add(out[1].key);
  }

  // Slot 2: contrasting accent
  if (out.length > 2 && !out[2]) {
    const colorful = pool.filter(c => !used.has(c.key) && labChroma(c.lab) > 16);
    let accent = colorful;
    if (baseChroma >= 10) {
      const shifted = colorful.filter(c => labHueDiff(baseLab, c.lab) > 40);
      if (shifted.length) accent = shifted;
    }
    out[2] = pickOr(accent);
    used.add(out[2].key);
  }

  // Slots 3+: extras anchored on core slots
  const core = Math.min(3, out.length);
  for (let i = 3; i < out.length; i++) {
    if (out[i]) continue;
    const anchorIdx = ANCHOR_PATTERN[(i - 3) % ANCHOR_PATTERN.length] % core;
    const anchorLab = out[anchorIdx]?.lab ?? NEUTRAL_LAB;
    let extra = near(anchorLab, 6, 28);
    if (!extra.length) extra = near(anchorLab, 3, 45);
    out[i] = pickOr(extra);
    used.add(out[i].key);
  }

  return out.map((item, idx) => ({
    key: item.key,
    lab: item.lab,
    role: idx === 0 ? "base" : idx === 1 ? "wall" : idx === 2 ? "accent" : "extra",
  }));
}

// ---- noise -------------------------------------------------------------

// A 32-bit integer hash of (x, y, z, seed): repeatable, no state.
function hash(x, y, z, seed) {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(z, 0x9e3779b1) ^ Math.imul(seed, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}

/** White noise in [-1, 1) for one integer cell. */
export const cellNoise = (x, y, z, seed) => hash(x, y, z, seed) / 2147483648 - 1;

const smooth = t => t * t * (3 - 2 * t);

// Value noise: random values at the integer lattice, blended smoothly between.
function valueNoise(x, y, z, seed) {
  const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
  const tx = smooth(x - x0), ty = smooth(y - y0), tz = smooth(z - z0);
  const v = (i, j, k) => cellNoise(x0 + i, y0 + j, z0 + k, seed);
  const lerp = (p, q, t) => p + (q - p) * t;
  return lerp(
    lerp(lerp(v(0, 0, 0), v(1, 0, 0), tx), lerp(v(0, 1, 0), v(1, 1, 0), tx), ty),
    lerp(lerp(v(0, 0, 1), v(1, 0, 1), tx), lerp(v(0, 1, 1), v(1, 1, 1), tx), ty),
    tz);
}

/**
 * Coherent noise in about [-1, 1]: `octaves` layers of value noise, each at
 * twice the frequency and half the weight of the one before. `scale` is the
 * size of the largest features, in blocks.
 */
export function fractalNoise(x, y, z, { scale = 4, octaves = 2, seed = 1 } = {}) {
  let sum = 0, weight = 0, amp = 1, freq = 1 / Math.max(scale, 0.5);
  for (let o = 0; o < Math.max(1, octaves); o++) {
    sum += amp * valueNoise(x * freq, y * freq, z * freq, seed + o * 1013);
    weight += amp; amp /= 2; freq *= 2;
  }
  return sum / weight;
}

// ---- laying a strip across space ---------------------------------------

/**
 * Which slot of a strip of `n` blocks goes at a position. `t` is how far
 * along the gradient axis the position is (0 at the start, 1 at the end);
 * (x, y, z) are its block coordinates, for the noise.
 *
 * mode "bands":  even bands along the axis
 *      "dither": bands, each block pushed by white noise
 *      "noise":  bands, pushed by coherent noise (organic, interlocking edges)
 *      "map":    no axis: the slot comes from coherent noise alone
 * randomness 0..1: how far noise can push a block, up to 3 slots at 1.
 */
export function gradientSlot(t, x, y, z, n, { mode = "bands", randomness = 0.5, scale = 4, octaves = 2, seed = 1 } = {}) {
  const clamp = i => Math.min(n - 1, Math.max(0, i));
  if (mode === "map") {
    const v = fractalNoise(x, y, z, { scale, octaves, seed });
    // Value noise piles up near 0; stretch it so every slot is used.
    return clamp(Math.floor((Math.max(-1, Math.min(1, v * 1.8)) + 1) / 2 * n));
  }
  let pos = t * n;
  if (mode === "dither") pos += cellNoise(x, y, z, seed) * 3 * randomness;
  else if (mode === "noise") pos += fractalNoise(x, y, z, { scale, octaves, seed }) * 3 * randomness * 1.8;
  return clamp(Math.floor(pos));
}
