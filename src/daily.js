// The daily puzzle: everyone gets the same country on the same day.
//
// The pool is shuffled once with a fixed seed, then day N of the game uses
// entry N of that shuffled list. That way no country repeats until every
// country in the pool has had its day.

const FIRST_DAY = new Date(2026, 11, 20); // 20 Dec 2026, puzzle #1
const SEED_NORMAL = 20261221;
const SEED_HARD = 19700101;

// Small seeded random number generator (mulberry32)
function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(list, seed) {
  const rand = seededRandom(seed);
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Today's date in the player's own time zone, e.g. "2026-12-21"
export function todayKey(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// Puzzle number for a date: 1 on the first day, 2 the day after, ...
export function puzzleNumber(dateKey) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const day = Date.UTC(y, m - 1, d);
  const first = Date.UTC(FIRST_DAY.getFullYear(), FIRST_DAY.getMonth(), FIRST_DAY.getDate());
  return Math.floor((day - first) / 86_400_000) + 1;
}

// The puzzle pool: independent countries only, or everything in hard mode
export function puzzlePool(manifest, hard) {
  return manifest.filter((m) => m.answer && (hard || !m.territory));
}

export function dailyCountry(manifest, dateKey, hard) {
  const pool = puzzlePool(manifest, hard).sort((a, b) => a.id.localeCompare(b.id));
  if (pool.length === 0) return null;
  const order = shuffled(pool, hard ? SEED_HARD : SEED_NORMAL);
  const n = puzzleNumber(dateKey) - 1;
  return order[((n % order.length) + order.length) % order.length];
}

// Saved progress for one day's puzzle, so a refresh doesn't lose it
const saveKey = (dateKey, hard) => `dottle-daily-${dateKey}-${hard ? "hard" : "normal"}`;

export function loadDaily(dateKey, hard) {
  try {
    return JSON.parse(localStorage.getItem(saveKey(dateKey, hard)) || "null");
  } catch {
    return null;
  }
}

export function saveDaily(dateKey, hard, round) {
  localStorage.setItem(saveKey(dateKey, hard), JSON.stringify(round));
}
