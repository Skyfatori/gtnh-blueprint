// Standalone colour-matching and palette-building widgets inspired by Tessera (1.7.10).
// Works outside a <Structure> alongside <Palette> and <GradientStrip>.
import { useMemo, useState } from "react";
import { BlockIcon } from "./Structure";
import {
  nearestBlocks,
  suggestPalette,
  type GradientMetric,
  type GradientPool,
} from "./gradient";

const CARD_STYLE = {
  fontFamily: "ui-sans-serif, system-ui, sans-serif",
  background: "#15171c",
  color: "#e6e8eb",
  padding: 14,
  borderRadius: 10,
};

export interface ColorMatcherProps {
  /** Initial "#rrggbb" hex colour or block reference (e.g. "Ztones:tile.iszmBlock@1"). */
  hex?: string;
  /** Number of matching GTNH blocks to display. Default 12. */
  count?: number;
  pool?: GradientPool;
  uniformity?: number;
  metric?: GradientMetric;
  mods?: string[];
  exclude?: string[];
}

/**
 * Interactive colour-to-block matcher: pick a hex colour (or paste a block ref)
 * and see the closest GTNH blocks ranked by CIEDE2000 + texture uniformity.
 */
export function ColorMatcher({
  hex = "#b6b7b5",
  count = 12,
  pool = "opaque",
  uniformity = 0.30,
  metric = "ciede2000",
  mods,
  exclude,
}: ColorMatcherProps) {
  const [query, setQuery] = useState(hex);
  const [copied, setCopied] = useState("");
  const results = useMemo(
    () => nearestBlocks(query, { count, pool, uniformity, metric, mods, exclude }),
    [query, count, pool, uniformity, metric, mods?.join(), exclude?.join()],
  );
  const pickerHex = /^#[0-9a-fA-F]{6}$/.test(query.trim()) ? query.trim() : "#808080";

  return (
    <div style={CARD_STYLE}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 10 }}>
        <input
          type="color"
          value={pickerHex}
          onChange={e => setQuery(e.target.value)}
          style={{ width: 38, height: 34, padding: 0, border: "1px solid #2f3540", borderRadius: 6, background: "#1d2026", cursor: "pointer" }}
        />
        <input
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="#rrggbb or mod:block@meta"
          style={{ flex: 1, padding: "8px 10px", borderRadius: 6, border: "1px solid #2f3540", background: "#1d2026", color: "inherit", fontSize: 13 }}
        />
        <span style={{ fontSize: 12, color: "#8b93a1" }}>{copied ? `copied ${copied}` : `${results.length} matches`}</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 6 }}>
        {results.map(m => (
          <button
            key={m.key}
            onClick={() => { navigator.clipboard?.writeText(m.key).catch(() => {}); setCopied(m.key); }}
            title={`${m.key}\nΔE ${m.deltaE} · score ${m.score} · contrast ${m.contrast}`}
            style={{ display: "flex", gap: 8, alignItems: "center", textAlign: "left", background: "#1d2026", border: "1px solid #262b34", borderRadius: 6, padding: 6, color: "inherit", cursor: "pointer" }}
          >
            <BlockIcon block={m.key} size={32} />
            <span style={{ minWidth: 0, flex: 1 }}>
              <span style={{ display: "block", fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.display}</span>
              <span style={{ display: "block", fontSize: 11, color: "#8b93a1", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.key}</span>
            </span>
            <span style={{ fontSize: 11, color: "#9aa5b4", whiteSpace: "nowrap" }}>ΔE {m.deltaE}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export interface PaletteBuilderProps {
  /** Initial locked block refs per slot. */
  locked?: (string | null)[];
  /** Number of slots (Base / Wall / Accent / Extras). Default 5. */
  count?: number;
  /** Initial seed. Default 1. */
  seed?: number;
  pool?: GradientPool;
  mods?: string[];
  exclude?: string[];
}

/**
 * Interactive Base / Wall / Accent / Extra palette generator with slot locking
 * and seeded reshuffling (ported from Tessera's Palette tab).
 */
export function PaletteBuilder({
  locked = [],
  count = 5,
  seed = 1,
  pool = "opaque",
  mods,
  exclude,
}: PaletteBuilderProps) {
  const [curSeed, setCurSeed] = useState(seed);
  const [locks, setLocks] = useState<(string | null)[]>(() =>
    Array.from({ length: count }, (_, i) => locked[i] ?? null),
  );
  const [copied, setCopied] = useState("");

  const { slots, problems } = useMemo(
    () => suggestPalette({ locked: locks, count, seed: curSeed, pool, mods, exclude }),
    [locks.join("|"), count, curSeed, pool, mods?.join(), exclude?.join()],
  );

  const toggleLock = (idx: number, key: string) => {
    setLocks(prev => {
      const next = prev.slice();
      next[idx] = next[idx] ? null : key;
      return next;
    });
  };

  return (
    <div style={CARD_STYLE}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 10 }}>
        <button
          onClick={() => setCurSeed(s => s + 1)}
          style={{ padding: "6px 12px", borderRadius: 6, border: "1px solid #384152", background: "#232833", color: "inherit", cursor: "pointer", fontSize: 13 }}
        >
          Reshuffle (seed {curSeed})
        </button>
        <span style={{ fontSize: 12, color: "#8b93a1" }}>
          Click lock to anchor a slot · Click block to copy{copied ? ` · copied ${copied}` : ""}
        </span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 8 }}>
        {slots.map((slot, i) => {
          const isLocked = !!locks[i];
          return (
            <div key={`${i}-${slot.key}`} style={{ display: "flex", gap: 8, alignItems: "center", background: "#1d2026", border: `1px solid ${isLocked ? "#4d78cc" : "#262b34"}`, borderRadius: 6, padding: 8 }}>
              <button
                onClick={() => { navigator.clipboard?.writeText(slot.key).catch(() => {}); setCopied(slot.key); }}
                style={{ display: "flex", gap: 8, alignItems: "center", flex: 1, minWidth: 0, background: "transparent", border: "none", padding: 0, color: "inherit", textAlign: "left", cursor: "pointer" }}
              >
                <BlockIcon block={slot.key} size={32} />
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 10, textTransform: "uppercase", color: "#7ea8f8" }}>{slot.role}</span>
                  <span style={{ display: "block", fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{slot.display}</span>
                  <span style={{ display: "block", fontSize: 11, color: "#8b93a1", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{slot.key}</span>
                </span>
              </button>
              <button
                onClick={() => toggleLock(i, slot.key)}
                style={{ fontSize: 11, padding: "4px 7px", borderRadius: 5, border: "1px solid #2f3540", background: isLocked ? "#2a416b" : "#15171c", color: "inherit", cursor: "pointer" }}
              >
                {isLocked ? "Locked" : "Lock"}
              </button>
            </div>
          );
        })}
      </div>
      {problems.map(p => <div key={p} style={{ color: "#f3c46b", fontSize: 12, marginTop: 6 }}>⚠ {p}</div>)}
    </div>
  );
}
