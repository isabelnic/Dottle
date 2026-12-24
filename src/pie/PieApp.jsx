import { useEffect, useMemo, useState } from "react";
import SvgBoard from "../components/SvgBoard";
import CountryAutocomplete from "../components/CountryAutocomplete";
import PieChart from "./PieChart";
import { normalizeName, namesFor } from "../names";
import { distanceKm, bearingDeg, directionArrow } from "../geo";
import { todayKey, puzzlePool } from "../daily";
import { shareResult } from "../share";
import { REPORT_URL } from "../links";
import { pieMatch } from "./match";
import { dailyPie, loadPieDaily, pieNumber, savePieDaily } from "./daily";

// Easy things to change: how many guesses, and after how many wrong ones each clue appears
const MAX_WRONG = 8;
const CLUE_AT = { outline: 3, capital: 5, greyFlag: 7 };

const SITE = "https://dottle-game.vercel.app/pie/";
const flagUrl = (id) => `/pie/flags/${id.toLowerCase()}.svg`;
const percentText = (p) => `${p < 10 ? p : Math.round(p)}%`;

const listNames = (names) => new Intl.ListFormat("en-GB").format(names);

// A round only stores the country, the guesses ({ id }) and whether the player
// gave up. Everything else is worked out from those by progressOf().
const newRound = (country, extra) => ({ id: country.id, guesses: [], ...extra });

function progressOf(round, country) {
  const isRight = (g) => country.answers.includes(g.id);
  const found = round.guesses.filter(isRight).map((g) => g.id);
  const wrongCount = round.guesses.length - found.length;
  const status =
    found.length === country.answers.length
      ? "won"
      : round.gaveUp || wrongCount >= MAX_WRONG
        ? "lost"
        : "playing";
  return { found, wrongCount, status };
}

function startDaily(countries) {
  const dateKey = todayKey();
  const country = dailyPie(countries, dateKey);
  if (!country) return null;
  const saved = loadPieDaily(dateKey);
  const guesses = saved?.id === country.id ? saved.guesses.map(({ id }) => ({ id })) : [];
  return newRound(country, { guesses, mode: "daily", dateKey });
}

const startPractice = (countries) =>
  newRound(countries[Math.floor(Math.random() * countries.length)], { mode: "practice" });

function finishedMessage(round, status, names) {
  const n = round.guesses.length;
  const many = names.length > 1;
  if (status === "won") {
    const what = many ? `found ${listNames(names)}` : "got it";
    return `🎉 Congratulations, you ${what} in ${n} ${n === 1 ? "guess" : "guesses"}!`;
  }
  const answer = `The ${many ? "answers were" : "answer was"}: ${listNames(names)}`;
  return `${round.gaveUp ? "🏳️ You gave up." : "❌ Out of guesses."} ${answer}`;
}

const matchPercent = (a, b) => Math.min(99, Math.round(pieMatch(a.pie, b.pie))); // only a right answer is 100%
const arrowTo = (from, to) => directionArrow(bearingDeg(from.centre, to.centre));

function shareText(round, country, byId) {
  const { found, status } = progressOf(round, country);
  const total = country.answers.length;
  const title = round.mode === "daily" ? `Pie-Flaggle #${pieNumber(round.dateKey)}` : "Pie-Flaggle (practice)";
  // Right guesses don't use up a try, so a shared pie allows a few more
  const max = MAX_WRONG + total - 1;
  const score = status === "won" ? `${round.guesses.length}/${max}` : round.gaveUp ? "🏳️" : `X/${max}`;
  const shared = total > 1 ? ` (found ${found.length} of ${total})` : "";
  const guesses = round.guesses.map(({ id }) => {
    const c = byId.get(id);
    return found.includes(id) ? "✅" : `${matchPercent(c, country)}% ${arrowTo(c, country)}`;
  });
  return [`🥧 ${title} ${score}${shared}`, ...guesses, SITE].join("\n");
}

export default function PieApp() {
  const [countries, setCountries] = useState([]); // manifest entries, each with its pie, tiny colours and answers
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
      .then(([manifest, { flags, groups }]) => {
        // The same countries as Dottle's daily: no territories
        const list = puzzlePool(manifest, false)
          .filter((c) => flags[c.id])
          .map((c) => {
            const group = groups.find((g) => g.includes(c.id)) ?? [];
            return {
              ...c,
              pie: flags[c.id].slices,
              tiny: flags[c.id].tiny,
              // Every country with this pie, this one first
              answers: [c.id, ...group.filter((id) => id !== c.id)],
            };
          });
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

  const { found, wrongCount, status } = current
    ? progressOf(round, current)
    : { found: [], wrongCount: 0, status: "playing" };
  const isOver = status !== "playing";
  const reached = (n) => wrongCount >= n;
  const answers = current ? current.answers.map((id) => byId.get(id)) : [];
  // Clues, distances and arrows are all about the first country not found yet
  const target = (!isOver && answers.find((c) => !found.includes(c.id))) || current;
  const message = isOver
    ? finishedMessage(
        round,
        status,
        answers.map((c) => c.answer)
      )
    : note;

  const giveUp = () => {
    setRound({ ...round, gaveUp: true });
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

    setRound({ ...round, guesses: [...round.guesses, { id: guessed.id }] });
    const isRight = current.answers.includes(guessed.id);
    setNote(isRight ? `✅ ${guessed.answer} is right! Found ${found.length + 1} of ${answers.length}.` : "❌ Wrong");
  };

  async function share() {
    const result = await shareResult(shareText(round, current, byId));
    if (result === "copied") setShareLabel("✅ Copied!");
    else if (result === "failed") setShareLabel("Couldn't copy");
    else return;
    setTimeout(() => setShareLabel("📤 Share"), 2000);
  }

  return (
    <div className="app">
      <header className="top">
        <div className="title-row">
          <h1>Pie-Flaggle</h1>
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
          <div className="tagline muted">Guess the country from its flag&apos;s colours</div>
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
            {answers.length > 1 && (
              <p className="pie-count">
                {answers.length} countries share this pie. Find {answers.length === 2 ? "both" : "them all"}!
              </p>
            )}
            <div className="pie-row">
              <PieChart
                pie={current.pie}
                className="flag-pie"
                label={`Pie chart: ${current.pie.map(([hex, p]) => `${hex} ${percentText(p)}`).join(", ")}`}
              />
              <div className="pie-key">
                <ul>
                  {current.pie.map(([hex, p]) => (
                    <li key={hex} title={hex}>
                      <span className="swatch" style={{ background: hex }} />
                      {percentText(p)}
                    </li>
                  ))}
                </ul>
                {current.tiny.length > 0 && (
                  <>
                    <div className="tiny-title">Less than 0.5%{current.tiny.length > 1 && " each"}</div>
                    <ul className="tiny">
                      {current.tiny.map((hex) => (
                        <li key={hex} title={hex}>
                          <span className="swatch" style={{ background: hex }} role="img" aria-label={hex} />
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            </div>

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
              {[...round.guesses].reverse().map(({ id }) => {
                const c = byId.get(id);
                const right = found.includes(id);
                return (
                  <div key={id} className={`pie-guess${right ? " correct" : ""}`}>
                    <PieChart pie={c.pie} label={`${c.answer}'s pie`} />
                    <span className="name">{c.answer}</span>
                    <span>{right ? 100 : matchPercent(c, current)}% match</span>
                    <span className="km">
                      {!right && `${Math.round(distanceKm(c.centre, target.centre)).toLocaleString()} km`}
                    </span>
                    <span>{right ? "✅" : arrowTo(c, target)}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {isOver && (
            <div className="hints pie-hints">
              {answers.map((c) => (
                <div key={c.id} className="answer">
                  <h2>{c.answer}</h2>
                  <img src={flagUrl(c.id)} alt={`Flag of ${c.answer}`} />
                  <Capital country={c} />
                  <SvgBoard src={`/svgs/${c.file}`} revealOutline />
                </div>
              ))}
            </div>
          )}
          {!isOver && reached(CLUE_AT.outline) && (
            <div className="hints pie-hints">
              {found.length > 0 && <p>Clues for a country you haven&apos;t found yet:</p>}
              {reached(CLUE_AT.greyFlag) && (
                <>
                  <h2>The flag, without its colours</h2>
                  <img src={flagUrl(target.id)} alt="The flag in black and white" className="grey" />
                </>
              )}
              {reached(CLUE_AT.capital) && <Capital country={target} />}
              <h2>Outline</h2>
              <SvgBoard src={`/svgs/${target.file}`} revealOutline />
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

function Capital({ country }) {
  const capital = country.topCities?.find((c) => c.capital)?.name;
  if (!capital) return null;
  return (
    <p>
      Capital: <b>{capital}</b> 👑
    </p>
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
        <b>Shared pies:</b> some countries have the same colours in the same amounts, such as Indonesia and Monaco. When
        that happens you&apos;re told how many countries there are, and you have to find them all. Right guesses
        don&apos;t use up your {MAX_WRONG}. The clues, distances and arrows are for one you haven&apos;t found yet.
      </p>
      <p>
        <b>How the colours are measured:</b> by the area you can see on the flag in its official proportions. Shades of
        the same colour are counted together. Colours under 0.5% are too small to draw, so they&apos;re listed beside the
        pie instead.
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
