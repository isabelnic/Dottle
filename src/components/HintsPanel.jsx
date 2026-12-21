function fmtPop(n) {
  if (typeof n !== "number") return "";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}k`;
  return `${n}`;
}

function fmtElev(n) {
  if (typeof n !== "number") return "";
  return `${Math.round(n)} m`;
}

// The clues column. App.jsx decides when each clue unlocks.
export default function HintsPanel({
  country,
  revealScale,
  revealPopulations,
  revealElevations,
  revealCity1,
  revealCity2,
  revealCity3,
  revealFlag,
  hasFailed,
}) {
  if (!country) return null;

  // Hide the whole hints box until the first clue unlocks
  if (!revealScale) return null;

  const cities = country.topCities || [];

  const citiesSorted = [...cities].sort(
    (a, b) => (b?.population || 0) - (a?.population || 0)
  );

  const top3 = citiesSorted.slice(0, 3);

  const top3Pops = top3
    .map((c) => c?.population)
    .filter((p) => typeof p === "number" && p > 0);

  // Elevation is null when the data has none; show "?" in its place so the
  // three values still line up with the three cities
  const top3Elevs = top3.map((c) => (typeof c?.dem === "number" ? c.dem : null));
  const hasAnyElev = top3Elevs.some((e) => e !== null);

  // The capital gets a crown after its name
  const cityLabel = (c) => (c ? (c.capital ? `${c.name} 👑` : c.name) : undefined);
  const city3 = cityLabel(citiesSorted[2]);
  const city2 = cityLabel(citiesSorted[1]);
  const city1 = cityLabel(citiesSorted[0]);

  return (
    <div style={{ marginTop: 12, padding: 12, border: "1px solid #eee", borderRadius: 10 }}>
      <div style={{ fontWeight: 600, marginBottom: 6 }}>Hints</div>

      {/* Scale bar (first clue): drawn in the bottom-left of the board */}
      <div style={{ fontSize: 16 }}>📏 scale bar</div>

      {revealPopulations && (
        <>
          <div style={{ opacity: 0.75, marginTop: 12, marginBottom: 4 }}>Top 3 city populations</div>
          {top3Pops.length > 0 ? (
            <div style={{ fontSize: 18 }}>{top3Pops.map(fmtPop).join(" · ")}</div>
          ) : (
            <div style={{ opacity: 0.75 }}>Population data unavailable.</div>
          )}
        </>
      )}

      {revealElevations && (
        <>
          <div style={{ opacity: 0.75, marginTop: 12, marginBottom: 4 }}>Top 3 city elevations</div>
          {hasAnyElev ? (
            <div style={{ fontSize: 18 }}>
              {top3Elevs.map((e) => (e === null ? "?" : fmtElev(e))).join(" · ")}
            </div>
          ) : (
            <div style={{ opacity: 0.75 }}>Elevation data unavailable.</div>
          )}
        </>
      )}

      {/* City names, least populated of the three first */}
      {(revealCity3 || revealCity2 || revealCity1) && (
        <>
          <div style={{ opacity: 0.75, marginTop: 12, marginBottom: 4 }}>City names</div>
          <div style={{ fontSize: 16, lineHeight: 1.4 }}>
            {revealCity3 && <div>3rd most populated: {city3 || "Unavailable"}</div>}
            {revealCity2 && <div>2nd most populated: {city2 || "Unavailable"}</div>}
            {revealCity1 && <div>Most populated: {city1 || "Unavailable"}</div>}
          </div>
        </>
      )}

      {/* Flag */}
      {revealFlag && (
        <>
          <div style={{ opacity: 0.75, marginTop: 12, marginBottom: 4 }}>Flag</div>
          {country.flagUrl ? (
            <img
              src={country.flagUrl}
              alt="Flag"
              style={{ width: "100%", borderRadius: 8, border: "1px solid #ddd", display: "block" }}
            />
          ) : (
            <div style={{ opacity: 0.75 }}>Flag data unavailable.</div>
          )}
        </>
      )}

      {hasFailed && (
        <div style={{ marginTop: 12, opacity: 0.75 }}>
          Answer: <strong>{country.answer}</strong>
        </div>
      )}
    </div>
  );
}