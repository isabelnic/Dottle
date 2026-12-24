const point = (percent) => {
  const angle = (percent / 100) * 2 * Math.PI;
  return `${(50 + 48 * Math.sin(angle)).toFixed(3)} ${(50 - 48 * Math.cos(angle)).toFixed(3)}`;
};

// A flag's colours as a pie: biggest slice first, clockwise from the top.
// The grey edge keeps white slices visible on white and black ones on black.
export default function PieChart({ pie, label, className }) {
  const total = pie.reduce((t, [, percent]) => t + percent, 0);
  const starts = pie.map((_, i) => pie.slice(0, i).reduce((t, [, percent]) => t + percent, 0));

  return (
    <svg viewBox="0 0 100 100" className={className} role="img" aria-label={label}>
      {pie.map(([hex, percent], i) => {
        const from = (100 * starts[i]) / total;
        const size = (100 * percent) / total;
        return (
          <path
            key={hex}
            d={`M50 50L${point(from)}A48 48 0 ${size > 50 ? 1 : 0} 1 ${point(from + size)}Z`}
            fill={hex}
            stroke="#888"
            strokeWidth="0.4"
            strokeLinejoin="round"
          />
        );
      })}
    </svg>
  );
}
