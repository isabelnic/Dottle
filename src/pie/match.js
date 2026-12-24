// Comparing flag pies. A pie is a list of slices, biggest first:
// [["#ce1126", 50], ["#ffffff", 50]] (colour, % of the flag's area).
// Used by the game and by scripts/build_pies.mjs.

// sRGB hex -> CIE Lab, where distance is close to how different colours look
export function hexToLab(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

// How different two colours look (CIE94): 0 = the same, about 10 = shades of
// one colour, 40 or more = different colours
export function colourDistance(hexA, hexB) {
  const [l1, a1, b1] = hexToLab(hexA);
  const [l2, a2, b2] = hexToLab(hexB);
  const c1 = Math.hypot(a1, b1);
  const c2 = Math.hypot(a2, b2);
  const dC = c1 - c2;
  const dH2 = Math.max(0, (a1 - a2) ** 2 + (b1 - b2) ** 2 - dC ** 2);
  const c = Math.sqrt(c1 * c2);
  return Math.sqrt((l1 - l2) ** 2 + (dC / (1 + 0.045 * c)) ** 2 + dH2 / (1 + 0.015 * c) ** 2);
}

// Shades closer than SAME count as one colour; further than DIFFERENT share
// nothing; in between counts partly
const SAME = 14;
const DIFFERENT = 34;
const alike = (a, b) =>
  Math.min(1, Math.max(0, (DIFFERENT - colourDistance(a, b)) / (DIFFERENT - SAME)));

// How much of two pies is the same, 0-100: pair up the most similar colours
// first and add up the area they share
export function pieMatch(pieA, pieB) {
  const pairs = [];
  pieA.forEach(([ca], i) =>
    pieB.forEach(([cb], j) => {
      const s = alike(ca, cb);
      if (s > 0) pairs.push([s, i, j]);
    })
  );
  pairs.sort((p, q) => q[0] - p[0]);
  const leftA = pieA.map((s) => s[1]);
  const leftB = pieB.map((s) => s[1]);
  let total = 0;
  for (const [s, i, j] of pairs) {
    const shared = Math.min(leftA[i], leftB[j]);
    leftA[i] -= shared;
    leftB[j] -= shared;
    total += s * shared;
  }
  return Math.min(100, total);
}

// Do two flags make the same pie? They do if they have the same slices, each
// the same size (give or take half a percent) and a similar shade.
const SAME_SHADE = 13;
const SAME_SIZE = 0.5;
function samePie(a, b) {
  if (a.slices.length !== b.slices.length || a.tiny.length || b.tiny.length) return false;
  const left = [...b.slices];
  return a.slices.every(([hex, percent]) => {
    left.sort((p, q) => colourDistance(hex, p[0]) - colourDistance(hex, q[0]));
    const [otherHex, otherPercent] = left.shift();
    return colourDistance(hex, otherHex) <= SAME_SHADE && Math.abs(percent - otherPercent) <= SAME_SIZE;
  });
}

// Groups of countries that share a pie (Belgium and Germany...). In the game
// every country in the group has to be found. If A matches B and B matches C,
// all three are one group.
export function sharedPies(flags) {
  const groups = [];
  for (const id of Object.keys(flags)) {
    const joins = groups.filter((g) => g.some((other) => samePie(flags[id], flags[other])));
    const rest = groups.filter((g) => !joins.includes(g));
    groups.splice(0, groups.length, ...rest, [...joins.flat(), id]);
  }
  return groups.filter((g) => g.length > 1).map((g) => g.sort());
}
