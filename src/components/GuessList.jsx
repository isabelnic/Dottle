// The guesses made so far this round, newest at the top, each with how far
// away it is and which way to go, like Worldle.
export default function GuessList({ guesses }) {
  if (guesses.length === 0) return null;

  return (
    <div style={{ marginTop: 12, width: 420, maxWidth: "90vw" }}>
      {[...guesses].reverse().map((g) => (
        <div
          key={g.id}
          style={{
            display: "grid",
            gridTemplateColumns: "1fr auto auto auto",
            gap: 12,
            alignItems: "center",
            padding: "6px 10px",
            marginBottom: 4,
            borderRadius: 8,
            border: "1px solid #8886",
            background: g.correct ? "#2e7d3233" : "transparent",
            textAlign: "left",
          }}
        >
          <span>{g.name}</span>
          <span style={{ opacity: 0.8 }}>{g.km.toLocaleString()} km</span>
          <span aria-label="direction">{g.arrow}</span>
          <span style={{ opacity: 0.8, width: 40, textAlign: "right" }}>{g.percent}%</span>
        </div>
      ))}
    </div>
  );
}
