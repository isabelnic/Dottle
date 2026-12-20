import { useEffect, useMemo, useState } from "react";
import SvgBoard from "./components/SvgBoard";
import CountryAutocomplete from "./components/CountryAutocomplete";
import HintsPanel from "./components/HintsPanel";
import GuessList from "./components/GuessList";
import { normalizeName, namesFor } from "./names";
import { distanceKm, bearingDeg, directionArrow } from "./geo";


const MAX_WRONG_BEFORE_POPULATIONS = 2;
const MAX_WRONG_BEFORE_EVAVATION = 4;
const MAX_WRONG_BEFORE_OUTLINE = 6;
const MAX_WRONG_BEFORE_CITY_3 = 8;
const MAX_WRONG_BEFORE_CITY_2 = 9;
const MAX_WRONG_BEFORE_CITY_1 = 10;
const MAX_WRONG_BEFORE_FLAG = 11;
const MAX_WRONG = 12;



export default function App() {
  const [manifest, setManifest] = useState([]);
  const [current, setCurrent] = useState(null);

  const [guess, setGuess] = useState("");
  const [wrongCount, setWrongCount] = useState(0);
  const [message, setMessage] = useState("");
  const [isRevealed, setIsRevealed] = useState(false);
  // Past guesses this round: { id, name, km, arrow, correct }
  const [guesses, setGuesses] = useState([]);
  // Hard mode adds territories (Bermuda, Greenland, Réunion...) to the puzzles.
  // Remembered in the browser between visits.
  const [hardMode, setHardMode] = useState(() => localStorage.getItem("dottle-hard-mode") === "1");

  const revealCity3 = wrongCount >= MAX_WRONG_BEFORE_CITY_3;
  const revealCity2 = wrongCount >= MAX_WRONG_BEFORE_CITY_2;
  const revealCity1 = wrongCount >= MAX_WRONG_BEFORE_CITY_1;

  const revealFlag = wrongCount >= MAX_WRONG_BEFORE_FLAG;
  const hasFailed = wrongCount >= MAX_WRONG;
  // With only one or two dots there's nothing to reason about, so those
  // places (Vatican City, Monaco, Bermuda...) show their outline from the start
  const FEW_CITIES = 2;
  const hasFewCities = (current?.topCities?.length ?? 0) <= FEW_CITIES;
  const revealOutline = hasFewCities || wrongCount >= MAX_WRONG_BEFORE_OUTLINE;

  const countryOptions = useMemo(() => {
    // Each option is shown by its main name but can be found by any alias.
    return manifest
      .filter((m) => m.answer)
      .map((m) => ({
        label: m.answer,
        terms: namesFor(m).map(normalizeName),
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [manifest]);

  // Look up a country by any of its names, e.g. "viet nam" -> Vietnam's entry
  const countryByName = useMemo(() => {
    const map = new Map();
    for (const m of manifest) {
      for (const n of namesFor(m)) map.set(normalizeName(n), m);
    }
    return map;
  }, [manifest]);

  useEffect(() => {
    async function loadManifest() {
      const res = await fetch("/svgs/manifest.json");
      if (!res.ok) throw new Error("Failed to load manifest.json");
      const data = await res.json();
      setManifest(data);
    }
    loadManifest().catch(console.error);
  }, []);

  const pickRandom = (hard = hardMode) => {
    const pool = hard ? manifest : manifest.filter((m) => !m.territory);
    if (pool.length === 0) return;
    const next = pool[Math.floor(Math.random() * pool.length)];
    setIsRevealed(false);
    setCurrent(next);
    setGuess("");
    setWrongCount(0);
    setMessage("");
    setGuesses([]);
  };

  useEffect(() => {
    if (manifest.length > 0 && !current) pickRandom();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manifest]);


  const svgSrc = useMemo(() => {
    if (!current) return "";
    return `/svgs/${current.file}`;
  }, [current]);

  const submitGuess = (e) => {
    e.preventDefault();
    if (!current) return;

    const g = normalizeName(guess);
    if (!g) return;

    // Only real countries count, and each country only once
    const guessed = countryByName.get(g);
    if (!guessed) {
      setMessage(`🤔 "${guess.trim()}" isn't a country in the list. Pick one from the suggestions.`);
      return;
    }
    if (guesses.some((x) => x.id === guessed.id)) {
      setMessage(`🔁 You already guessed ${guessed.answer}.`);
      setGuess("");
      return;
    }

    const isCorrect = guessed.id === current.id;
    const km = isCorrect ? 0 : distanceKm(guessed.centre, current.centre);
    setGuesses((prev) => [
      ...prev,
      {
        id: guessed.id,
        name: guessed.answer,
        km: Math.round(km),
        arrow: isCorrect ? "🎉" : directionArrow(bearingDeg(guessed.centre, current.centre)),
        correct: isCorrect,
      },
    ]);
    setGuess("");

    if (isCorrect) {
      setMessage("✅ Correct!");
      setTimeout(() => pickRandom(), 600);
    } else {
      const nextWrong = wrongCount + 1;
      setWrongCount(nextWrong);

      if (nextWrong >= MAX_WRONG) {
        setIsRevealed(true);
        setMessage(`❌ Out of guesses. The answer was: ${current.answer}`);
        return;
      }

      setMessage("❌ Wrong. Try again.");
    }
  };

  return (
    // this is the main app container
    <div style={{ padding: 24, fontFamily: "system-ui, sans-serif" }}>
      <h1 style={{ marginTop: 0 }}>Dottle</h1>

      <label style={{ display: "inline-flex", alignItems: "center", gap: 8, marginBottom: 16, cursor: "pointer" }}>
        <input
          type="checkbox"
          checked={hardMode}
          onChange={(e) => {
            const on = e.target.checked;
            setHardMode(on);
            localStorage.setItem("dottle-hard-mode", on ? "1" : "0");
            pickRandom(on); // start a new round in the new mode
          }}
        />
        Hard mode <span style={{ opacity: 0.7 }}>(adds territories like Bermuda and Greenland)</span>
      </label>

      {current && (
        <div style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
          {/* LEFT: board + inputs */}
          <div>
          <SvgBoard src={svgSrc} revealOutline={revealOutline} />
          {hasFewCities && (
            <div style={{ marginTop: 6, fontSize: 13, opacity: 0.7 }}>
              Only {current.topCities.length === 1 ? "one city" : "two cities"} here, so the outline is shown from the start.
            </div>
          )}

          <form
            onSubmit={submitGuess}
            style={{
              marginTop: 16,
              display: "flex",
              gap: 8,
              width: "100%",
              alignItems: "stretch",
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <CountryAutocomplete
                options={countryOptions}
                value={guess}
                onChange={setGuess}
                onPick={(name) => setGuess(name)}
                disabled={isRevealed}
              />
            </div>

            <button type="submit" disabled={isRevealed} style={{ padding: "10px 18px", whiteSpace: "nowrap" }}>
              Guess
            </button>

            <button type="button" onClick={() => pickRandom()} style={{ padding: "10px 18px", whiteSpace: "nowrap" }}>
              Skip
            </button>
          </form>

          <div style={{ marginTop: 10 }}>
            <div>{message}</div>
            <div style={{ opacity: 0.7 }}>Wrong guesses: {wrongCount}</div>
          </div>

          <GuessList guesses={guesses} />
        </div>
        {/* RIGHT: all hints live here */}
        <div style={{ width: 320, maxWidth: "40vw" }}>
          <HintsPanel 
            country={current} 
            wrongCount={wrongCount} 
            revealCity1={revealCity1}
            revealCity2={revealCity2}
            revealCity3={revealCity3}
            revealFlag={revealFlag}
            hasFailed={hasFailed} 
          />
        </div>
      </div>
    )}

      {!current && <div>Loading…</div>}
    </div>
  );
}