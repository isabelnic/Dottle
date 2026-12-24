// Works out how much of each flag is each colour, and writes public/pie/pies.json.
//
//   npm run build:pies
//
// Flags are public/pie/flags/<iso2>.svg, in their official proportions. Each is
// drawn 800 px wide with edge smoothing off, so pixels have the flag's own
// colours, and the pixels are counted. That measures what you can see: colours
// hidden behind something else, or listed in the file but unused, don't count.
import fs from "node:fs";
import { Resvg } from "@resvg/resvg-js";
import { colourDistance, sharedPies } from "../src/pie/match.js";

const FLAGS = new URL("../public/pie/flags/", import.meta.url);
const OUT = new URL("../public/pie/pies.json", import.meta.url);

const WIDTH = 800;
const MERGE_BELOW = 14; // shades closer than this become one slice (see match.js)
const IGNORE_PERCENT = 0.01; // a few stray pixels, too small to see on any flag
const MIN_PERCENT = 0.5; // smaller colours are too thin to draw, so they are only listed ("tiny")

function countColours(svg) {
  const image = new Resvg(svg, {
    fitTo: { mode: "width", value: WIDTH },
    shapeRendering: 0, // no edge smoothing
  }).render();
  const px = image.pixels;
  const counts = new Map();
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue; // outside the flag (Nepal)
    const hex = "#" + [px[i], px[i + 1], px[i + 2]].map((v) => v.toString(16).padStart(2, "0")).join("");
    counts.set(hex, (counts.get(hex) || 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]);
}

function makePie(counts) {
  // Biggest colour first: each one joins the nearest slice if it's just a
  // shade of it, otherwise it starts a slice of its own
  const slices = [];
  for (const [hex, n] of counts) {
    let best = null;
    let bestD = MERGE_BELOW;
    for (const s of slices) {
      const d = colourDistance(hex, s.hex);
      if (d < bestD) [best, bestD] = [s, d];
    }
    if (best) best.n += n;
    else slices.push({ hex, n });
  }
  const all = slices.reduce((t, s) => t + s.n, 0);
  slices.sort((a, b) => b.n - a.n);
  const percent = (s) => (100 * s.n) / all;
  return {
    slices: slices.filter((s) => percent(s) >= MIN_PERCENT).map((s) => [s.hex, Math.round(10 * percent(s)) / 10]),
    tiny: slices.filter((s) => percent(s) < MIN_PERCENT && percent(s) >= IGNORE_PERCENT).map((s) => s.hex),
  };
}

const pies = {};
for (const file of fs.readdirSync(FLAGS).filter((f) => f.endsWith(".svg")).sort()) {
  const id = file.slice(0, -4).toUpperCase();
  pies[id] = makePie(countColours(fs.readFileSync(new URL(file, FLAGS), "utf8")));
}
const groups = sharedPies(pies);
const lines = Object.entries(pies).map(([id, pie]) => `    ${JSON.stringify(id)}: ${JSON.stringify(pie)}`);
fs.writeFileSync(OUT, `{\n  "flags": {\n${lines.join(",\n")}\n  },\n  "groups": ${JSON.stringify(groups)}\n}\n`);

console.log(`${lines.length} flags`);
console.log("Countries that share a pie (players have to find them all):");
for (const g of groups) console.log(`  ${g.join(" ")}`);
