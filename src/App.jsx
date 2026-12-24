import { useEffect, useMemo, useState } from "react";
import SvgBoard from "./components/SvgBoard";
import CountryAutocomplete from "./components/CountryAutocomplete";
import HintsPanel from "./components/HintsPanel";
import GuessList from "./components/GuessList";
import Splash from "./components/Splash";
import InfoPage from "./components/InfoPage";
import { normalizeName, namesFor } from "./names";
import { distanceKm, bearingDeg, directionArrow } from "./geo";
import { todayKey, puzzlePool, dailyCountry, loadDaily, saveDaily } from "./daily";
import { REPORT_URL } from "./links";
import { shareText, shareResult } from "./share";

// Clues, in the order they appear: each one unlocks after this many wrong guesses
const CLUE_AT = {
  scaleBar: 1,
  populations: 2,
  elevations: 3,
  outline: 4,
  city3: 5,
  city2: 6,
  city1: 7,
  flag: 8,
};
const MAX_WRONG = 12;

// With only one or two dots there's nothing to reason about, so those places
// (Vatican City, Monaco, Bermuda...) show their outline from the start
const FEW_CITIES = 2;

const newRound = (country, extra = {}) => ({
  id: country.id,
  guesses: [], // { id, name, km, arrow, correct }
  wrongCount: 0,
  status: "playing", // "playing" | "won" | "lost"
  ...extra,
});

const wonMessage = (guessCount) =>
  `🎉 Congratulations, you got it in ${guessCount} ${guessCount === 1 ? "guess" : "guesses"}!`;

const finishedMessage = (round) =>
  round.status === "won"
    ? wonMessage(round.guesses.length)
    : "❌ Out of guesses on today's puzzle. Come back tomorrow, or try Practice.";

// The daily puzzle is always normal mode: Hard mode is for Practice only
function startDaily(manifest) {
  const hard = false;
  const dateKey = todayKey();
  const country = dailyCountry(manifest, dateKey, hard);
  if (!country) return null;
  const saved = loadDaily(dateKey, hard);
  // Only trust saved progress if it's for the same country
  if (saved && saved.id === country.id) return { ...saved, mode: "daily", dateKey };
  return newRound(country, { mode: "daily", dateKey });
}

function startPractice(manifest, hard) {
  const pool = puzzlePool(manifest, hard);
  if (pool.length === 0) return null;
  return newRound(pool[Math.floor(Math.random() * pool.length)], { mode: "practice" });
}

export default function App() {
  const [manifest, setManifest] = useState([]);
  const [round, setRound] = useState(null);
  const [guess, setGuess] = useState("");
  const [trick, setTrick] = useState(null);
  const [message, setMessage] = useState("");
  // Hard mode adds territories (Bermuda, Greenland, Réunion...) to the puzzles.
  // It and the daily/practice choice are remembered between visits.
  const [hardMode, setHardMode] = useState(() => localStorage.getItem("dottle-hard-mode") === "1");
  // Always open on the daily puzzle
  const [mode, setMode] = useState("daily");
  const [showInfo, setShowInfo] = useState(false);
  // Leaving the Info page back to the mode you were in keeps your round
  const pickMode = (m) => {
    setShowInfo(false);
    if (!(showInfo && m === mode)) switchTo(m, hardMode);
  };

  const byId = useMemo(() => new Map(manifest.map((m) => [m.id, m])), [manifest]);
  const current = round ? byId.get(round.id) : null;

  // Special places (Easter Island, Wadiya) can only be guessed on their own day
  const guessable = useMemo(
    () => manifest.filter((m) => m.answer && (!m.special || m.id === current?.id)),
    [manifest, current]
  );

  const countryOptions = useMemo(() => {
    // Each option is shown by its main name but can be found by any alias.
    return guessable
      .map((m) => ({ label: m.answer, terms: namesFor(m).map(normalizeName) }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [guessable]);

  // Look up a country by any of its names, e.g. "viet nam" -> Vietnam's entry
  const countryByName = useMemo(() => {
    const map = new Map();
    for (const m of guessable) {
      for (const n of namesFor(m)) map.set(normalizeName(n), m);
    }
    return map;
  }, [guessable]);

  useEffect(() => {
    fetch("/svgs/manifest.json")
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load manifest.json");
        return res.json();
      })
      .then((data) => {
        setManifest(data);
        setRound(mode === "daily" ? startDaily(data) : startPractice(data, hardMode));
        if (mode === "daily") {
          const saved = loadDaily(todayKey(), false);
          if (saved && saved.status !== "playing") setMessage(finishedMessage(saved));
        }
      })
      .catch(console.error);
    // Runs once on load; later mode changes call switchTo()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the daily puzzle's progress saved as it changes
  useEffect(() => {
    if (round?.mode === "daily") {
      const { mode: _mode, dateKey, ...progress } = round;
      saveDaily(dateKey, false, progress);
    }
  }, [round]);

  const switchTo = (nextMode, hard) => {
    setMode(nextMode);
    const next = nextMode === "daily" ? startDaily(manifest) : startPractice(manifest, hard);
    setRound(next);
    setGuess("");
    setMessage(next && next.status !== "playing" ? finishedMessage(next) : "");
  };

  const wrongCount = round?.wrongCount ?? 0;
  const isOver = round?.status !== "playing";

  const [shareLabel, setShareLabel] = useState("📤 Share");
  async function share() {
    const result = await shareResult(shareText(round, MAX_WRONG));
    if (result === "copied") setShareLabel("✅ Copied!");
    else if (result === "failed") setShareLabel("Couldn't copy");
    else return;
    setTimeout(() => setShareLabel("📤 Share"), 2000);
  }
  const lost = round?.status === "lost";
  const reached = (n) => wrongCount >= n || lost;

  const hasFewCities = (current?.topCities?.length ?? 0) <= FEW_CITIES;
  const revealScale = reached(CLUE_AT.scaleBar) || round?.status === "won";
  const revealOutline = hasFewCities || reached(CLUE_AT.outline) || round?.status === "won";

  // Ends the round and shows the answer and every clue
  const giveUp = () => {
    if (!current || isOver || round.mode !== "practice") return;
    setRound({ ...round, status: "lost", gaveUp: true });
    setGuess("");
    setMessage(`🏳️ You gave up. The answer was: ${current.answer}`);
  };

  const submitGuess = (e) => {
    e.preventDefault();
    if (!current || isOver) return;

    const g = normalizeName(guess);
    if (!g) return;

    // Only real countries count, and each country only once
    const guessed = countryByName.get(g);
    if (!guessed) {
      setMessage(`🤔 "${guess.trim()}" isn't a country in the list. Pick one from the suggestions.`);
      return;
    }
    // Joke boards (Wadiya): guessing the real country behind it pops up a
    // message instead, and costs no guess
    if (current.trick && guessed.id === current.trick.guess) {
      setTrick(current.trick);
      setGuess("");
      return;
    }
    if (round.guesses.some((x) => x.id === guessed.id)) {
      setMessage(`🔁 You already guessed ${guessed.answer}.`);
      setGuess("");
      return;
    }

    const isCorrect = guessed.id === current.id;
    const km = isCorrect ? 0 : distanceKm(guessed.centre, current.centre);
    const entry = {
      id: guessed.id,
      name: guessed.answer,
      km: Math.round(km),
      arrow: isCorrect ? "🎉" : directionArrow(bearingDeg(guessed.centre, current.centre)),
      correct: isCorrect,
    };
    const nextWrong = wrongCount + (isCorrect ? 0 : 1);
    const status = isCorrect ? "won" : nextWrong >= MAX_WRONG ? "lost" : "playing";

    setRound({ ...round, guesses: [...round.guesses, entry], wrongCount: nextWrong, status });
    setGuess("");

    if (status === "won") setMessage(wonMessage(round.guesses.length + 1));
    else if (status === "lost") setMessage(`❌ Out of guesses. The answer was: ${current.answer}`);
    else setMessage("❌ Wrong");
  };

  return (
    <div className="app">
      <header className="top">
        <div className="title-row">
        <h1 aria-label="Dottle">
          D<Splash />ttle
        </h1>
        <div className="modes" role="tablist">
          <button
            type="button"
            className={mode === "daily" && !showInfo ? "active" : ""}
            onClick={() => pickMode("daily")}
          >
            Daily
          </button>
          <button
            type="button"
            className={mode === "practice" && !showInfo ? "active" : ""}
            onClick={() => pickMode("practice")}
          >
            Practice
          </button>
          <button type="button" className={showInfo ? "active" : ""} onClick={() => setShowInfo(true)}>
            Info
          </button>
        </div>
        <div className="tagline muted">Guess the country from its city locations populations</div>
        </div>
        {!showInfo && (
        <div className="controls">
        {/* Hard mode is for Practice only */}
        {mode === "practice" && (
        <label className="hard-toggle">
          <input
            type="checkbox"
            checked={hardMode}
            onChange={(e) => {
              const on = e.target.checked;
              setHardMode(on);
              localStorage.setItem("dottle-hard-mode", on ? "1" : "0");
              switchTo("practice", on); // start a round in the new mode
            }}
          />
          Hard mode: <span className="muted">adds crown dependencies, overseas territories, etc.</span>
        </label>
        )}
        {/* Give up (Practice only: the daily puzzle has to be played out)
            and how the round is going, just above the map */}
        {current && (
          <div className="status-row">
            {!isOver && round.mode === "practice" && (
              <button type="button" className="give-up" onClick={giveUp}>
                🏳️ Give up
              </button>
            )}
            <div className="status">
              {message && <span>{message}</span>}
              <span className="muted">
                {wrongCount} of {MAX_WRONG}
              </span>
            </div>
          </div>
        )}
        </div>
        )}
      </header>

      {showInfo && <InfoPage clueAt={CLUE_AT} maxWrong={MAX_WRONG} onClose={() => setShowInfo(false)} />}

      {current && !showInfo && (
        <div className="game">
          {/* LEFT: board + inputs */}
          <div className="play">
            <div className="board-stack">
              <SvgBoard src={`/svgs/${current.file}`} revealOutline={revealOutline} revealScale={revealScale} />
              {/* Special days can show a picture over the map once the round ends */}
              {isOver && current.endImage && <img className="end-image" src={current.endImage} alt="" />}
            </div>
            {hasFewCities && (
              <div className="muted small" style={{ marginTop: 6 }}>
                Only {current.topCities.length === 1 ? "one city" : "two cities"} here, so the outline is shown from
                the start.
              </div>
            )}

            <form onSubmit={submitGuess} className="guess-form">
              <div style={{ flex: 1, minWidth: 0 }}>
                <CountryAutocomplete
                  options={countryOptions}
                  value={guess}
                  onChange={setGuess}
                  onPick={(name) => setGuess(name)}
                  disabled={isOver}
                />
              </div>
              <button type="submit" disabled={isOver}>
                Guess
              </button>
              {isOver && (
                <button type="button" onClick={share}>
                  {shareLabel}
                </button>
              )}
              {/* No Skip: once a practice round is over, Next starts another */}
              {round.mode === "practice" && isOver && (
                <button type="button" onClick={() => switchTo("practice", hardMode)}>
                  Next
                </button>
              )}
            </form>


            <GuessList guesses={round.guesses} />
          </div>

          {/* RIGHT (below on phones): the clues */}
          <div className="hints">
            <HintsPanel
              country={current}
              revealScale={reached(CLUE_AT.scaleBar)}
              revealPopulations={reached(CLUE_AT.populations)}
              revealElevations={reached(CLUE_AT.elevations)}
              revealCity3={reached(CLUE_AT.city3)}
              revealCity2={reached(CLUE_AT.city2)}
              revealCity1={reached(CLUE_AT.city1)}
              revealFlag={reached(CLUE_AT.flag)}
              hasFailed={lost}
            />
          </div>
        </div>
      )}

      {!current && <div>Loading…</div>}

      <div className="other-game">
        <a href="/pie/" className="report-button">
          🥧 Try our other game, <b>Pie-Flaggle</b>: guess the country from its flag&apos;s colours
        </a>
      </div>

      <div className="report">
        <a href={REPORT_URL} target="_blank" rel="noopener noreferrer" className="report-button">
          💬 Report a problem or suggest an idea
        </a>
      </div>

      {trick && (
        <div className="trick-overlay" role="dialog" aria-modal="true" onClick={() => setTrick(null)}>
          <div className="trick-card" onClick={(e) => e.stopPropagation()}>
            <img src={trick.image} alt="" />
            <div className="trick-bubble">{trick.text}</div>
            <button type="button" className="trick-button" autoFocus onClick={() => setTrick(null)}>
              Keep guessing
            </button>
          </div>
        </div>
      )}

      <footer className="credits muted small">
        Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> and{" "}
        <a href="https://www.naturalearthdata.com/">Natural Earth</a>. City data from{" "}
        <a href="https://www.geonames.org/">GeoNames</a>.
      </footer>
    </div>
  );
}
