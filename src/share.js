import { puzzleNumber } from "./daily";

const SITE = "https://dottle-game.vercel.app";

// A spoiler-free summary of a finished round: the score, then one arrow per
// guess (pointing from that guess towards the answer) and 🎉 for the right one.
export function shareText(round, maxWrong) {
  const title =
    round.mode === "daily" ? `Dottle #${puzzleNumber(round.dateKey)}` : "Dottle (practice)";
  const score =
    round.status === "won" ? `${round.guesses.length}/${maxWrong}` : round.gaveUp ? "🏳️" : `X/${maxWrong}`;
  const arrows = round.guesses.map((g) => g.arrow).join("");
  return [`${title} ${score}`, arrows, SITE].filter(Boolean).join("\n");
}

// Use the phone's share sheet where there is one, otherwise copy to the
// clipboard. Resolves to "shared", "copied" or "failed".
export async function shareResult(text) {
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    try {
      await navigator.share({ text });
      return "shared";
    } catch (e) {
      if (e?.name === "AbortError") return "cancelled";
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch {
    return "failed";
  }
}
