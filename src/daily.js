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

// Today's date in the UK (Europe/London, so GMT in winter and BST in
// summer), e.g. "2026-12-21". The puzzle switches over for everyone at the
// same moment: UK midnight.
const UK_DATE = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function todayKey(now = new Date()) {
  const parts = Object.fromEntries(UK_DATE.formatToParts(now).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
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

// Places taken out of the normal daily after it launched. They stay in the
// shuffle (and are then skipped) so the days already played keep their country.
const RETIRED_FROM_DAILY = new Set(["SJ"]);

// Fixed puzzles for special dates (month-day, by the UK date). These replace
// that day's usual country without shifting the rest of the rotation.
const SPECIAL_DAYS = { "12-25": "CX" }; // Christmas Day: Christmas Island

export function dailyCountry(manifest, dateKey, hard) {
  const special = SPECIAL_DAYS[dateKey.slice(5)];
  const specialCountry = special && manifest.find((m) => m.id === special && m.answer);
  if (specialCountry) return specialCountry;

  const inShuffle = (m) =>
    m.answer && (hard || !m.territory || RETIRED_FROM_DAILY.has(m.id));
  const all = manifest.filter(inShuffle).sort((a, b) => a.id.localeCompare(b.id));
  const pool = new Set(puzzlePool(manifest, hard));
  const order = shuffled(all, hard ? SEED_HARD : SEED_NORMAL).filter((m) => pool.has(m));
  if (order.length === 0) return null;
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
