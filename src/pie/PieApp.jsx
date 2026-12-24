import { useEffect, useMemo, useState } from "react";
import SvgBoard from "../components/SvgBoard";
import CountryAutocomplete from "../components/CountryAutocomplete";
import PieChart from "./PieChart";
import { normalizeName, namesFor } from "../names";
import { distanceKm, bearingDeg, directionArrow } from "../geo";
import { todayKey, puzzlePool } from "../daily";
import { shareResult } from "../share";
import { REPORT_URL } from "../links";
import { areTwins, pieMatch } from "./match";
import { dailyPie, loadPieDaily, pieNumber, savePieDaily } from "./daily";

// Easy things to change: how many guesses, and after how many wrong ones each clue appears
const MAX_WRONG = 8;
const CLUE_AT = { outline: 3, capital: 5, greyFlag: 7 };

const SITE = "https://dottle-game.vercel.app/pie/";
const flagUrl = (id) => `/pie/flags/${id.toLowerCase()}.svg`;
const percentText = (p) => `${p < 10 ? p : Math.round(p)}%`;

const newRound = (country, extra) => ({
  id: country.id,
  guesses: [], // { id, name, km, arrow, match, correct }
  status: "playing", // "playing" | "won" | "lost"
  ...extra,
});

function startDaily(countries) {
  const dateKey = todayKey();
  const country = dailyPie(countries, dateKey);
  if (!country) return null;
  const saved = loadPieDaily(dateKey);
  if (saved && saved.id === country.id) return { ...saved, mode: "daily", dateKey };
  return newRound(country, { mode: "daily", dateKey });
}

const startPractice = (countries) =>
  newRound(countries[Math.floor(Math.random() * countries.length)], { mode: "practice" });

function finishedMessage(round, answer) {
  if (round.gaveUp) return `🏳️ You gave up. The answer was: ${answer}`;
  if (round.status === "lost") return `❌ Out of guesses. The answer was: ${answer}`;
  const n = round.guesses.length;
  const won = `🎉 Congratulations, you got it in ${n} ${n === 1 ? "guess" : "guesses"}!`;
  const last = round.guesses[n - 1];
  return last.id === round.id
    ? won
    : `${won} The answer was ${answer}, but ${last.name}'s flag makes the same pie, so it counts.`;
}

function shareText(round) {
  const title = round.mode === "daily" ? `Flag Pie #${pieNumber(round.dateKey)}` : "Flag Pie (practice)";
  const score =
    round.status === "won" ? `${round.guesses.length}/${MAX_WRONG}` : round.gaveUp ? "🏳️" : `X/${MAX_WRONG}`;
  const guesses = round.guesses.map((g) => (g.correct ? "🎉" : `${g.match}% ${g.arrow}`));
  return [`🥧 ${title} ${score}`, ...guesses, SITE].join("\n");
}

export default function PieApp() {
  const [countries, setCountries] = useState([]); // manifest entries, each with its pie
  const [round, setRound] = useState(null);
  const [guess, setGuess] = useState("");
  const [note, setNote] = useState("");
  const [showInfo, setShowInfo] = useState(false);
  const [failed, setFailed] = useState(false);
  const [shareLabel, setShareLabel] = useState("📤 Share");

  const byId = useMemo(() => new Map(countries.map((c) => [c.id, c])), [countries]);
  const current = round ? byId.get(round.id) : null;

  const options = useMemo(
    () =>
      countries
        .map((c) => ({ label: c.answer, terms: namesFor(c).map(normalizeName) }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [countries]
  );
  const byName = useMemo(
    () => new Map(countries.flatMap((c) => namesFor(c).map((n) => [normalizeName(n), c]))),
    [countries]
  );

  useEffect(() => {
    const getJson = (url) =>
      fetch(url).then((res) => {
        if (!res.ok) throw new Error(`Failed to load ${url}`);
        return res.json();
      });
    Promise.all([getJson("/svgs/manifest.json"), getJson("/pie/pies.json")])
      .then(([manifest, pies]) => {
        // The same countries as Dottle's daily: no territories
        const list = puzzlePool(manifest, false)
          .filter((c) => pies[c.id])
          .map((c) => ({ ...c, pie: pies[c.id] }));
        setCountries(list);
        setRound(startDaily(list));
      })
      .catch((e) => {
        console.error(e);
        setFailed(true);
      });
  }, []);

  useEffect(() => {
    if (round?.mode === "daily") {
      const { mode: _mode, dateKey, ...progress } = round;
      savePieDaily(dateKey, progress);
    }
  }, [round]);

  const start = (mode) => {
    setRound(mode === "daily" ? startDaily(countries) : startPractice(countries));
    setGuess("");
    setNote("");
  };
  const mode = round?.mode ?? "daily";
  const pickMode = (m) => {
    setShowInfo(false);
    if (countries.length > 0 && !(showInfo && m === mode)) start(m);
  };

  const isOver = round ? round.status !== "playing" : false;
  const wrongCount = round ? round.guesses.filter((g) => !g.correct).length : 0;
  const reached = (n) => isOver || wrongCount >= n;
  const message = isOver && current ? finishedMessage(round, current.answer) : note;
  const capital = current?.topCities?.find((c) => c.capital)?.name;

  const giveUp = () => {
    setRound({ ...round, status: "lost", gaveUp: true });
    setGuess("");
  };

  const submitGuess = (e) => {
    e.preventDefault();
    if (!current || isOver) return;
    const typed = normalizeName(guess);
    if (!typed) return;

    const guessed = byName.get(typed);
    if (!guessed) {
      setNote(`🤔 "${guess.trim()}" isn't a country in the list. Pick one from the suggestions.`);
      return;
    }
    setGuess("");
    if (round.guesses.some((g) => g.id === guessed.id)) {
      setNote(`🔁 You already guessed ${guessed.answer}.`);
      return;
    }

    // Flags with the same pie can't be told apart, so either is right
    const correct = guessed.id === current.id || areTwins(guessed.pie, current.pie);
    const entry = {
      id: guessed.id,
      name: guessed.answer,
      km: Math.round(distanceKm(guessed.centre, current.centre)),
      arrow: directionArrow(bearingDeg(guessed.centre, current.centre)),
      // Only a right answer shows 100%
      match: correct ? 100 : Math.min(99, Math.round(pieMatch(guessed.pie, current.pie))),
      correct,
    };
    const nextWrong = wrongCount + (correct ? 0 : 1);
    setRound({
      ...round,
      guesses: [...round.guesses, entry],
      status: correct ? "won" : nextWrong >= MAX_WRONG ? "lost" : "playing",
    });
    setNote("❌ Wrong");
  };

  async function share() {
    const result = await shareResult(shareText(round));
    if (result === "copied") setShareLabel("✅ Copied!");
    else if (result === "failed") setShareLabel("Couldn't copy");
    else return;
    setTimeout(() => setShareLabel("📤 Share"), 2000);
  }

  return (
    <div className="app">
      <header className="top">
        <div className="title-row">
          <h1>Flag Pie</h1>
          <div className="modes">
            <button type="button" className={mode === "daily" && !showInfo ? "active" : ""} onClick={() => pickMode("daily")}>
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
          <div className="tagline muted">Guess the country from the colours in its flag</div>
        </div>
        {current && !showInfo && (
          <div className="status-row">
            {!isOver && mode === "practice" && (
              <button type="button" className="give-up" onClick={giveUp}>
                🏳️ Give up
              </button>
            )}
            <div className="status" role="status">
              {message && <span>{message}</span>}
              <span className="muted">
                {wrongCount} of {MAX_WRONG}
              </span>
            </div>
          </div>
        )}
      </header>

      {showInfo && <PieInfo onClose={() => setShowInfo(false)} />}

      {current && !showInfo && (
        <div className="game">
          <div className="play">
            <PieChart
              pie={current.pie}
              className="flag-pie"
              label={`Pie chart: ${current.pie.map(([hex, p]) => `${hex} ${percentText(p)}`).join(", ")}`}
            />
            <ul className="pie-key">
              {current.pie.map(([hex, p]) => (
                <li key={hex} title={hex}>
                  <span className="swatch" style={{ background: hex }} />
                  {percentText(p)}
                </li>
              ))}
            </ul>

            <form onSubmit={submitGuess} className="guess-form">
              <div style={{ flex: 1, minWidth: 0 }}>
                <CountryAutocomplete options={options} value={guess} onChange={setGuess} onPick={setGuess} disabled={isOver} />
              </div>
              <button type="submit" disabled={isOver}>
                Guess
              </button>
              {isOver && (
                <button type="button" onClick={share}>
                  {shareLabel}
                </button>
              )}
              {isOver && mode === "practice" && (
                <button type="button" onClick={() => start("practice")}>
                  Next
                </button>
              )}
            </form>

            <div className="pie-guesses">
              {[...round.guesses].reverse().map((g) => (
                <div key={g.id} className={`pie-guess${g.correct ? " correct" : ""}`}>
                  <PieChart pie={byId.get(g.id).pie} label={`${g.name}'s pie`} />
                  <span className="name">{g.name}</span>
                  <span>{g.match}% match</span>
                  <span className="km">{g.km.toLocaleString()} km</span>
                  <span>{g.id === round.id ? "🎉" : g.arrow}</span>
                </div>
              ))}
            </div>
          </div>

          {reached(CLUE_AT.outline) && (
            <div className="hints pie-hints">
              {isOver && (
                <>
                  <h2>{current.answer}</h2>
                  <img src={flagUrl(current.id)} alt={`Flag of ${current.answer}`} />
                </>
              )}
              {!isOver && reached(CLUE_AT.greyFlag) && (
                <>
                  <h2>The flag, without its colours</h2>
                  <img src={flagUrl(current.id)} alt="The flag in black and white" className="grey" />
                </>
              )}
              {reached(CLUE_AT.capital) && capital && (
                <p>
                  Capital: <b>{capital}</b> 👑
                </p>
              )}
              <h2>Outline</h2>
              <SvgBoard src={`/svgs/${current.file}`} revealOutline />
            </div>
          )}
        </div>
      )}

      {!current && <div>{failed ? "Something went wrong loading the game. Try refreshing the page." : "Loading…"}</div>}

      <div className="other-game">
        <a href="/" className="report-button">
          📍 Play <b>Dottle</b>: guess the country from its cities
        </a>
      </div>
      <div className="report">
        <a href={REPORT_URL} target="_blank" rel="noopener noreferrer" className="report-button">
          💬 Report a problem or suggest an idea
        </a>
      </div>
      <footer className="credits muted small">
        Flags from <a href="https://github.com/hampusborgos/country-flags">country-flags</a>, based on{" "}
        <a href="https://commons.wikimedia.org/wiki/Sovereign-state_flags">Wikimedia Commons</a>. Map data ©{" "}
        <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> and{" "}
        <a href="https://www.naturalearthdata.com/">Natural Earth</a>. Capitals from{" "}
        <a href="https://www.geonames.org/">GeoNames</a>.
      </footer>
    </div>
  );
}

function PieInfo({ onClose }) {
  return (
    <div className="info-page">
      <h2>How to play</h2>
      <p>
        The pie chart shows how much of a country&apos;s flag is each colour. Guess the country. You have {MAX_WRONG}{" "}
        guesses.
      </p>
      <p>After each guess you&apos;ll see:</p>
      <ul>
        <li>your guess&apos;s own pie, and how closely its colours match the answer&apos;s</li>
        <li>how far away the answer is, with an arrow pointing towards it</li>
      </ul>
      <table className="info-table">
        <thead>
          <tr>
            <th>Wrong guesses</th>
            <th>Clue</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>{CLUE_AT.outline}</td>
            <td>The country&apos;s outline</td>
          </tr>
          <tr>
            <td>{CLUE_AT.capital}</td>
            <td>The capital city</td>
          </tr>
          <tr>
            <td>{CLUE_AT.greyFlag}</td>
            <td>The flag in black and white</td>
          </tr>
        </tbody>
      </table>
      <p>
        <b>Look-alikes:</b> some flags make the same pie, such as Indonesia and Monaco. If your guess can&apos;t be told
        apart from the answer, it counts as right.
      </p>
      <p>
        <b>How the colours are measured:</b> by the area you can see on the flag in its official proportions. Shades of
        the same colour are counted together, and anything under half a percent is left out.
      </p>
      <p>
        <b>Daily</b> is the same for everyone, with a new flag at midnight UK time. <b>Practice</b> is a random country
        each round. Both use 197 countries, and no territories.
      </p>
      <button type="button" onClick={onClose}>
        Back to the game
      </button>
    </div>
  );
}
