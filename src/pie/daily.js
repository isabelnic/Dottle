// Pie-Flaggle's daily puzzle. Works like Dottle's (../daily.js) with its own
// order and numbering, so the two games don't share answers.
import { puzzleNumber, shuffled } from "../daily";

const FIRST_DAY = new Date(2026, 11, 24); // 24 Dec 2026, puzzle #1
const SEED = 20261224;

export const pieNumber = (dateKey) => puzzleNumber(dateKey, FIRST_DAY);

export function dailyPie(pool, dateKey) {
  if (pool.length === 0) return null;
  // Countries that share a pie are one puzzle, so only the first of them gets a day
  const used = new Set();
  const order = shuffled([...pool].sort((a, b) => a.id.localeCompare(b.id)), SEED).filter((c) => {
    if (used.has(c.id)) return false;
    c.answers.forEach((id) => used.add(id));
    return true;
  });
  const n = pieNumber(dateKey) - 1;
  return order[((n % order.length) + order.length) % order.length];
}

const saveKey = (dateKey) => `flagpie-daily-${dateKey}`;

export function loadPieDaily(dateKey) {
  try {
    return JSON.parse(localStorage.getItem(saveKey(dateKey)) || "null");
  } catch {
    return null;
  }
}

export function savePieDaily(dateKey, round) {
  localStorage.setItem(saveKey(dateKey), JSON.stringify(round));
}
