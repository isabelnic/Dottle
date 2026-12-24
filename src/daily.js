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

export function shuffled(list, seed) {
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

// Preview links only (Vercel branch previews and localhost): ?date=YYYY-MM-DD
// pretends it is that day, e.g. ?date=2027-04-01 to see the April Fools' board.
// Ignored on the live site, so players can't peek at future puzzles.
function previewDate() {
  if (typeof window === "undefined") return null;
  const host = window.location.hostname;
  if (!(host === "localhost" || host === "127.0.0.1" || host.includes("-git-"))) return null;
  const d = new URLSearchParams(window.location.search).get("date");
  return d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null;
}

export function todayKey(now = new Date()) {
  const forced = previewDate();
  if (forced) return forced;
  const parts = Object.fromEntries(UK_DATE.formatToParts(now).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

// Puzzle number for a date: 1 on the first day, 2 the day after, ...
export function puzzleNumber(dateKey, firstDay = FIRST_DAY) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const day = Date.UTC(y, m - 1, d);
  const first = Date.UTC(firstDay.getFullYear(), firstDay.getMonth(), firstDay.getDate());
  return Math.floor((day - first) / 86_400_000) + 1;
}

// The puzzle pool: independent countries only, or everything in hard mode
export function puzzlePool(manifest, hard) {
  return manifest.filter((m) => m.answer && !m.special && (hard || !m.territory));
}

// Places taken out of the normal daily after it launched. They stay in the
// shuffle (and are then skipped) so the days already played keep their country.
const RETIRED_FROM_DAILY = new Set(["SJ"]);

// Fixed puzzles for special dates (by the UK date). These replace that day's
// usual country without shifting the rest of the rotation.
const SPECIAL_DAYS = {
  "12-25": "CX", // Christmas Day: Christmas Island
  "04-01": "WADIYA", // April Fools' Day: Wadiya, from the film The Dictator
};

// Easter Sunday (Western churches) for a year, as "MM-DD"
// (the Anonymous Gregorian algorithm)
export function easterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// The id of the special place for a date, or null on an ordinary day
export function specialIdFor(dateKey) {
  const monthDay = dateKey.slice(5);
  if (monthDay === easterSunday(Number(dateKey.slice(0, 4)))) return "EASTER";
  return SPECIAL_DAYS[monthDay] ?? null;
}

export function dailyCountry(manifest, dateKey, hard) {
  const special = specialIdFor(dateKey);
  const specialCountry = special && manifest.find((m) => m.id === special && m.answer);
  if (specialCountry) return specialCountry;

  const inShuffle = (m) =>
    m.answer && !m.special && (hard || !m.territory || RETIRED_FROM_DAILY.has(m.id));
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
