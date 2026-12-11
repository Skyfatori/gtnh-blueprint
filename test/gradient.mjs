// Gradient strips, CIEDE2000, uniformity scoring, palette generation, and noise placement.
import {
  rgbLab,
  hexRgb,
  dist2,
  deltaE,
  deltaE2000,
  labChroma,
  labHueDiff,
  gradientStrip,
  gradientSlot,
  nearestByLab,
  generatePalette,
  fractalNoise,
  cellNoise,
} from "../library/src/core/gradient.js";

let fail = 0;
const check = (label, cond) => { console.log(`${cond ? "OK  " : "FAIL"} ${label}`); if (!cond) fail++; };
const near = (a, b, e = 0.05) => Math.abs(a - b) < e;

{
  const white = rgbLab([255, 255, 255]), black = rgbLab([0, 0, 0]), red = rgbLab(hexRgb("#ff0000"));
  check("lab: white is L 100, a = b = 0", near(white[0], 100) && near(white[1], 0) && near(white[2], 0));
  check("lab: black is L 0", near(black[0], 0));
  check("lab: sRGB red matches the reference (53.24, 80.09, 67.20)", near(red[0], 53.24) && near(red[1], 80.09, 0.1) && near(red[2], 67.2, 0.1));
  check("ciede2000: identical colour is 0 and symmetric", near(deltaE2000(red, red), 0, 1e-6) && near(deltaE2000(red, white), deltaE2000(white, red), 1e-6));
  check("ciede2000: Sharma pair (50,2.6772,-79.7751) vs (50,0,-82.7485) ~ 2.0425",
    near(deltaE2000([50, 2.6772, -79.7751], [50, 0, -82.7485]), 2.0425, 0.01));
  check("chroma & hueDiff: neutral grey has chroma ~ 0; red vs green hue diff > 90",
    near(labChroma(white), 0, 0.01) && labHueDiff(red, rgbLab([0, 255, 0])) > 90);
}

{
  const grey = v => ({ key: `g${v}`, lab: rgbLab([v, v, v]), contrast: 0 });
  const cands = [0, 32, 64, 96, 128, 160, 192, 224, 255].map(grey);
  const strip = gradientStrip([grey(0), grey(255)], cands, 9);
  check("strip: waypoints at the ends", strip[0] === "g0" && strip[8] === "g255");
  check("strip: 9 steps of greys in order", strip.join() === cands.map(c => c.key).join());
  const three = gradientStrip([grey(0), grey(128), grey(255)], cands, 5);
  check("strip: middle waypoint sits in the middle slot", three[2] === "g128" && three.length === 5);
  const dupes = gradientStrip([grey(0), grey(255)], [grey(128)], 6, { unique: true });
  check("strip: falls back to repeats when unique candidates run out", dupes.length === 6 && dupes.slice(1, 5).every(k => k === "g128"));
  const uniq = gradientStrip([grey(0), grey(255)], cands, 9, { unique: true });
  check("strip: unique strips never repeat a block", new Set(uniq).size === uniq.length);
  check("strip: one waypoint fills the strip", gradientStrip([grey(10)], cands, 4).every(k => k === "g10"));

  // Uniformity scoring: calm texture beats slightly closer noisy texture
  const noisyClose = { key: "noisy", lab: rgbLab([119, 119, 119]), contrast: 0.25 };
  const calmNear = { key: "calm", lab: rgbLab([115, 115, 115]), contrast: 0.01 };
  const pickedCalm = gradientStrip([grey(0), grey(255)], [noisyClose, calmNear], 3, { uniformity: 0.30 });
  const pickedPure = gradientStrip([grey(0), grey(255)], [noisyClose, calmNear], 3, { uniformity: 0 });
  check("strip: uniformity penalty prefers smooth texture over noisy close match", pickedCalm[1] === "calm" && pickedPure[1] === "noisy");

  // Exclude & avoid
  const excl = gradientStrip([grey(0), grey(255)], cands, 5, { exclude: ["g128"], avoid: ["g96"] });
  check("strip: exclude skips banned block", !excl.includes("g128"));

  // Distance-weighted spacing: large jump (0 -> 220) gets more steps than tiny jump (220 -> 255)
  const weighted = gradientStrip([grey(0), grey(220), grey(255)], cands, 9, { spacing: "distance" });
  const midIdx = weighted.indexOf("g220");
  check("strip: distance spacing shifts middle waypoint toward smaller jump", midIdx > 5 && midIdx < 8);
}

{
  // nearestByLab & generatePalette
  const samplePool = [
    { key: "neutral_base", lab: [72, 1, -1], contrast: 0.02 },
    { key: "analog_wall", lab: [62, 4, -8], contrast: 0.03 },
    { key: "calm_mid", lab: [52, 0, 0], contrast: 0.01 },
    { key: "noisy_mid", lab: [50, 0, 0], contrast: 0.30 },
    { key: "cyan_accent", lab: [68, -28, -24], contrast: 0.02 },
    { key: "blue_extra", lab: [60, -10, -20], contrast: 0.02 },
  ];
  const nearRes = nearestByLab([50, 0, 0], samplePool, 2, { uniformity: 0.30, exclude: ["analog_wall"] });
  check("nearest: excludes banned & ranks calm_mid over noisy_mid", nearRes.length === 2 && nearRes[0].key === "calm_mid" && nearRes.every(r => r.key !== "analog_wall"));

  const palA = generatePalette([null, null, null, null], samplePool, 4, 7);
  const palB = generatePalette([null, null, null, null], samplePool, 4, 7);
  const palLocked = generatePalette([{ key: "calm_mid", lab: [52, 0, 0] }, null, null], samplePool, 3, 7);
  check("palette: deterministic for same seed", JSON.stringify(palA.map(s => s.key)) === JSON.stringify(palB.map(s => s.key)));
  check("palette: assigns neutral base & contrasting accent", labChroma(palA[0].lab) < 14 && labChroma(palA[2].lab) > 16 && palA.map(s => s.role).join() === "base,wall,accent,extra");
  check("palette: locked slot 0 is preserved", palLocked[0].key === "calm_mid" && palLocked.length === 3);
}

{
  const n = 6, slots = [];
  for (let y = 0; y < 12; y++) slots.push(gradientSlot((y + 0.5) / 12, 0, y, 0, n, { mode: "bands" }));
  check("bands: even bands, two layers each, bottom to top", slots.join() === "0,0,1,1,2,2,3,3,4,4,5,5");
  const a = [], b = [];
  for (let x = 0; x < 20; x++) for (let y = 0; y < 20; y++) {
    a.push(gradientSlot(y / 20, x, y, 0, n, { mode: "noise", seed: 7 }));
    b.push(gradientSlot(y / 20, x, y, 0, n, { mode: "noise", seed: 7 }));
  }
  check("noise: same seed, same blocks", a.join() === b.join());
  const c = [];
  for (let x = 0; x < 20; x++) for (let y = 0; y < 20; y++) c.push(gradientSlot(y / 20, x, y, 0, n, { mode: "noise", seed: 8 }));
  check("noise: another seed, another arrangement", a.join() !== c.join());
  check("noise: slots stay in range", a.every(s => s >= 0 && s < n));
  const map = new Set();
  for (let x = 0; x < 64; x++) for (let z = 0; z < 64; z++) map.add(gradientSlot(0, x, 0, z, n, { mode: "map", scale: 6 }));
  check("map: uses every slot over a large area", map.size === n);
  let lo = 1, hi = -1;
  for (let i = 0; i < 2000; i++) { const v = fractalNoise(i * 0.37, i * 0.11, 0); lo = Math.min(lo, v); hi = Math.max(hi, v); }
  check("noise: fractal noise stays within [-1, 1]", lo >= -1 && hi <= 1);
  check("noise: cell noise is repeatable", cellNoise(3, 4, 5, 1) === cellNoise(3, 4, 5, 1) && cellNoise(3, 4, 5, 1) !== cellNoise(3, 4, 6, 1));
}

console.log(fail ? `\n${fail} failed` : "\nall passed");
process.exit(fail ? 1 : 0);
