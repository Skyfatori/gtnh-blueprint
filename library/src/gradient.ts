// Gradient strips, nearest-colour block lookup, and palette suggestions over the GTNH catalog
// (core/gradient.js does the perceptual CIELAB/CIEDE2000 & noise maths).
import { BLOCKS, blockKey, lookup, type CatalogBlock } from "./catalog";
// @ts-ignore - plain JS shared with the Node tools
import {
  gradientStrip,
  gradientSlot,
  nearestByLab,
  generatePalette,
  hexRgb,
  rgbLab,
} from "./core/gradient.js";

/**
 * Blocks an in-between slot may use:
 * - "opaque": full opaque cubes with one texture on every side (default),
 * - "glass": see-through full cubes (stained glass and the like),
 * - "cubes": any full cube.
 * Ores, beehives, light sources and busy textures (see `busy`) are left out
 * unless named as waypoints.
 */
export type GradientPool = "opaque" | "glass" | "cubes";
export type GradientMetric = "ciede2000" | "cie76";
export type GradientSpacing = "even" | "distance";
export type GradientMode = "bands" | "dither" | "noise" | "map";
export type PaletteRole = "base" | "wall" | "accent" | "extra";

type Lab = [number, number, number];

interface Candidate {
  key: string;
  lab: Lab;
  contrast: number;
}

/** The colour a block shows on its side, tint included (Lapis Caelestis, leaves...). */
export function blockLab(b: CatalogBlock): Lab {
  const rgb = hexRgb(b.color) as number[];
  const tint = b.tint ? (hexRgb(b.tint) as number[]) : [255, 255, 255];
  return rgbLab(rgb.map((c, i) => (c * tint[i]) / 255) as [number, number, number]) as Lab;
}

// Ores (speckles on a base texture) and beehives aren't building blocks, whatever their average colour.
const SKIP = /\bores?\b|hive/i;
/** Legacy threshold reference; candidate selection now uses continuous uniformity weighting. */
export const CALM_CONTRAST = 0.12;
/** Extreme noisy/checkered textures above this spread are excluded unless `busy` is true. */
const MAX_CALM_CONTRAST = 0.22;

const basePools = new Map<string, Candidate[]>();

function basePool(kind: GradientPool, busy: boolean, sameSides?: boolean): Candidate[] {
  const id = `${kind}:${busy ? "busy" : "calm"}:${sameSides === undefined ? "auto" : sameSides ? "same" : "any"}`;
  let list = basePools.get(id);
  if (list) return list;
  list = [];
  for (const [key, b] of Object.entries(BLOCKS)) {
    if (b.shape !== "cube" || SKIP.test(b.display) || SKIP.test(key) || b.light || b.tags.includes("lamp")) continue;
    const contrast = b.contrast ?? 0;
    if (!busy && contrast > MAX_CALM_CONTRAST) continue;
    if (kind === "opaque" && (b.alpha !== "opaque" || (sameSides !== false && new Set(b.faces).size !== 1))) continue;
    if (kind === "glass" && b.alpha === "opaque") continue;
    if (sameSides === true && new Set(b.faces).size !== 1) continue;
    list.push({ key, lab: blockLab(b), contrast });
  }
  basePools.set(id, list);
  return list;
}

export interface FilterOptions {
  pool?: GradientPool;
  /** Let the steps use busy, speckled or checkered textures too. Default false. */
  busy?: boolean;
  /** Require identical texture on all 6 faces (defaults to true for pool="opaque"). */
  sameSides?: boolean;
  /** Only allow blocks from these mod IDs (case-insensitive, e.g. ["Ztones", "chisel"]). */
  mods?: string[];
  /** Exclude blocks from these mod IDs (case-insensitive). */
  excludeMods?: string[];
  /** Block references to exclude completely from selection. */
  exclude?: string[];
}

function filteredCandidates(opts: FilterOptions): { candidates: Candidate[]; excludeSet: Set<string> | null } {
  const kind = opts.pool ?? "opaque";
  let list = basePool(kind, !!opts.busy, opts.sameSides);
  if (opts.mods?.length || opts.excludeMods?.length) {
    const allow = opts.mods?.length ? new Set(opts.mods.map(m => m.toLowerCase())) : null;
    const deny = opts.excludeMods?.length ? new Set(opts.excludeMods.map(m => m.toLowerCase())) : null;
    list = list.filter(c => {
      const mod = (BLOCKS[c.key]?.mod ?? "").toLowerCase();
      if (allow && !allow.has(mod)) return false;
      if (deny && deny.has(mod)) return false;
      return true;
    });
  }
  const excludeSet = opts.exclude?.length ? new Set(opts.exclude.map(r => blockKey(r))) : null;
  return { candidates: list, excludeSet };
}

export interface StripOptions extends FilterOptions {
  /** No block twice in the strip. Default true. */
  unique?: boolean;
  /** Colour difference metric: "ciede2000" (default) or "cie76". */
  metric?: GradientMetric;
  /** Weight on texture contrast*100 (default 0.30). Set 0 for pure average colour. */
  uniformity?: number;
  /** Waypoint placement: "even" (default) or "distance" (weighted by perceptual jump). */
  spacing?: GradientSpacing;
  /** Block references to softly steer away from during selection. */
  avoid?: string[];
  /** Penalty in ΔE added to avoided blocks. Default 15. */
  avoidPenalty?: number;
}

/**
 * A strip of `length` block keys stepping in colour through `waypoints` (block
 * references, in order). Unknown waypoints are reported in `problems` and skipped.
 */
export function gradientBlocks(waypoints: string[], length: number, opts: StripOptions = {}) {
  const problems: string[] = [];
  const points: { key: string; lab: Lab }[] = [];
  for (const ref of waypoints) {
    const b = lookup(ref);
    if (!b) problems.push(`unknown block "${ref}"`);
    else points.push({ key: blockKey(ref), lab: blockLab(b) });
  }
  const { candidates, excludeSet } = filteredCandidates(opts);
  const avoidSet = opts.avoid?.length ? new Set(opts.avoid.map(r => blockKey(r))) : null;
  const strip: string[] = gradientStrip(points, candidates, length, {
    unique: opts.unique ?? true,
    metric: opts.metric ?? "ciede2000",
    uniformity: opts.uniformity ?? 0.30,
    spacing: opts.spacing ?? "even",
    exclude: excludeSet,
    avoid: avoidSet,
    avoidPenalty: opts.avoidPenalty ?? 15,
  });
  return { strip, problems };
}

export interface ColorMatch {
  key: string;
  display: string;
  color: string;
  mod: string;
  deltaE: number;
  score: number;
  contrast: number;
}

export interface NearestOptions extends FilterOptions {
  /** Max number of results. Default 12. */
  count?: number;
  metric?: GradientMetric;
  uniformity?: number;
  avoid?: string[];
  avoidPenalty?: number;
}

/**
 * Rank real GTNH catalog blocks closest to a "#rrggbb" hex colour or existing block ref.
 */
export function nearestBlocks(colorOrRef: string, opts: NearestOptions = {}): ColorMatch[] {
  const s = colorOrRef.trim();
  let targetLab: Lab | null = null;
  if (/^#[0-9a-fA-F]{6}$/.test(s)) {
    targetLab = rgbLab(hexRgb(s) as [number, number, number]) as Lab;
  } else {
    const b = lookup(s);
    if (b) targetLab = blockLab(b);
  }
  if (!targetLab) return [];

  const { candidates, excludeSet } = filteredCandidates(opts);
  const avoidSet = opts.avoid?.length ? new Set(opts.avoid.map(r => blockKey(r))) : null;
  const ranked = nearestByLab(targetLab, candidates, opts.count ?? 12, {
    metric: opts.metric ?? "ciede2000",
    uniformity: opts.uniformity ?? 0.30,
    exclude: excludeSet,
    avoid: avoidSet,
    avoidPenalty: opts.avoidPenalty ?? 15,
  });
  return ranked.map((r: { key: string; deltaE: number; score: number; contrast: number }) => {
    const b = BLOCKS[r.key];
    return {
      key: r.key,
      display: b?.display ?? r.key,
      color: b?.color ?? "#808080",
      mod: b?.mod ?? "",
      deltaE: Number(r.deltaE.toFixed(2)),
      score: Number(r.score.toFixed(2)),
      contrast: Number(r.contrast.toFixed(3)),
    };
  });
}

export interface PaletteSlot {
  key: string;
  role: PaletteRole;
  display: string;
  color: string;
  mod: string;
}

export interface PaletteOptions extends FilterOptions {
  /** Locked block refs per slot (null/undefined slots are auto-generated). */
  locked?: (string | null | undefined)[];
  /** Number of palette slots. Default 5. */
  count?: number;
  /** Seed for deterministic reshuffling. Default 1. */
  seed?: number;
  metric?: GradientMetric;
}

export interface PaletteSuggestion {
  slots: PaletteSlot[];
  problems: string[];
}

/**
 * Generate a cohesive Base / Wall / Accent / Extra building palette from optional locked anchors.
 */
export function suggestPalette(opts: PaletteOptions = {}): PaletteSuggestion {
  const problems: string[] = [];
  const count = Math.max(1, opts.count ?? 5);
  const lockedResolved: ({ key: string; lab: Lab } | null)[] = Array(count).fill(null);
  if (opts.locked) {
    for (let i = 0; i < count && i < opts.locked.length; i++) {
      const ref = opts.locked[i];
      if (!ref) continue;
      const b = lookup(ref);
      if (!b) problems.push(`unknown block "${ref}"`);
      else lockedResolved[i] = { key: blockKey(ref), lab: blockLab(b) };
    }
  }
  const { candidates, excludeSet } = filteredCandidates(opts);
  const raw = generatePalette(lockedResolved, candidates, count, opts.seed ?? 1, {
    metric: opts.metric ?? "ciede2000",
    exclude: excludeSet,
  });
  const slots: PaletteSlot[] = raw.map((slot: { key: string; role: string }) => {
    const b = BLOCKS[slot.key];
    return {
      key: slot.key,
      role: slot.role as PaletteRole,
      display: b?.display ?? slot.key,
      color: b?.color ?? "#808080",
      mod: b?.mod ?? "",
    };
  });
  return { slots, problems };
}

export interface SamplerOptions extends StripOptions {
  mode?: GradientMode;
  randomness?: number;
  scale?: number;
  octaves?: number;
  seed?: number;
}

/**
 * Precompute a gradient strip and return a fast `(x, y, z, t) => blockKey` sampler
 * for procedural builds in design.jsx.
 */
export function gradientSampler(waypoints: string[], steps: number, opts: SamplerOptions = {}) {
  const { strip, problems } = gradientBlocks(waypoints, steps, opts);
  const slotOpts = {
    mode: opts.mode ?? "bands",
    randomness: opts.randomness ?? 0.5,
    scale: opts.scale ?? 4,
    octaves: opts.octaves ?? 2,
    seed: opts.seed ?? 1,
  };
  const fallback = waypoints[0] ? blockKey(waypoints[0]) : "minecraft:stone@0";
  return {
    strip,
    problems,
    sample(x: number, y: number, z: number, t: number): string {
      if (!strip.length) return fallback;
      const clampedT = Math.max(0, Math.min(1, t));
      return strip[gradientSlot(clampedT, x, y, z, strip.length, slotOpts)];
    },
  };
}
