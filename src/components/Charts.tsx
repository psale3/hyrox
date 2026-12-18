export function LineChart({ points }: { points: { label: string; value: number }[] }) {
  if (points.length < 2) return null;
  const width = 320;
  const height = 112;
  const pad = 10;
  const values = points.map((point) => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const coords = points.map((point, index) => {
    const x = pad + (index / (points.length - 1)) * (width - pad * 2);
    const y = pad + (1 - (point.value - min) / span) * (height - pad * 2);
    return { ...point, x, y };
  });
  const path = coords.map((point, index) => `${index === 0 ? "M" : "L"}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");
  return (
    <svg className="chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={points.map((point) => `${point.label} ${point.value}`).join(", ")}>
      <path d={path} fill="none" stroke="currentColor" strokeWidth="2.5" />
      {coords.map((point, index) => (
        <circle key={`${point.label}-${index}`} cx={point.x} cy={point.y} r="4" />
      ))}
    </svg>
  );
}
