// The "Info" page: how to play Dottle. Opened from the Info button next to
// Daily / Practice.
const CLUE_TEXT = {
  scaleBar: "📏 A scale bar on the map",
  populations: "Populations of the 3 biggest cities",
  elevations: "Elevations of the 3 biggest cities",
  outline: "The country's outline",
  city3: "Name of the 3rd biggest city",
  city2: "Name of the 2nd biggest city",
  city1: "Name of the biggest city",
  flag: "The flag",
};

export default function InfoPage({ clueAt, maxWrong, onClose }) {
  const clues = Object.entries(clueAt).sort((a, b) => a[1] - b[1]);

  return (
    <div className="info-page">
      <h2>How to play</h2>
      <p>
        Each dot is a city located in its geographically proportional position, a maximum of the top 10 is
        shown. Bigger dots mean bigger populations. Dot sizes are scaled against the country's most populated
        city, which always gets the biggest dot, whether or not it is the capital. The capital is a 👑. Guess
        which country it is.
      </p>
      <p>
        After each guess you'll see how far away your guess is and an arrow pointing towards the answer. You
        have {maxWrong} guesses.
      </p>

      <table className="info-table">
        <thead>
          <tr>
            <th>Wrong guesses</th>
            <th>Clue</th>
          </tr>
        </thead>
        <tbody>
          {clues.map(([key, n]) => (
            <tr key={key}>
              <td>{n}</td>
              <td>{CLUE_TEXT[key] ?? key}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p>
        <b>How distance is measured:</b> each country's centre is the centre of mass of its mainland (its
        largest piece of land, so islands and overseas territories don't pull it away). The distance shown is
        the straight-line distance over the Earth's surface between your guess's centre and the answer's
        centre, and the arrow points from one to the other.
      </p>

      <h3>Modes</h3>
      <ul>
        <li>
          <b>Daily:</b> everyone gets the same country, with a new one at midnight UK time. Your progress is saved.
        </li>
        <li>
          <b>Practice:</b> a random country each round. You can give up, then press Next for another.
        </li>
        <li>
          <b>Hard mode</b> (Practice only): adds crown dependencies, overseas territories, etc.
        </li>
      </ul>

      <h3>Sharing</h3>
      <p>When a round ends, press 📤 Share to copy your result without giving away the answer.</p>

      <button type="button" onClick={onClose}>
        Back to the game
      </button>
    </div>
  );
}
