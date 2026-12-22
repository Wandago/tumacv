// The last seven days as a row of dots with their weekday letter: filled on
// days with activity, today ringed. Drawn in currentColor, like StepPills.
//   days: [{ letter: "M", isOn: true }], oldest first
export default function WeekDots({ days, label, className }) {
  const step = 28;
  return (
    <svg className={className} width={days.length * step} height={40} viewBox={`0 0 ${days.length * step} 40`} role="img" aria-label={label} focusable="false">
      {days.map((d, i) => {
        const cx = i * step + 12;
        return (
          <g key={i} fill="currentColor">
            <circle cx={cx} cy={12} r={9} opacity={d.isOn ? 1 : 0.18} />
            {i === days.length - 1 && <circle cx={cx} cy={12} r={11} fill="none" stroke="currentColor" strokeWidth={1.5} />}
            <text x={cx} y={37} textAnchor="middle" fontSize={11} opacity={0.75} fontFamily="var(--font-family-body)">{d.letter}</text>
          </g>
        );
      })}
    </svg>
  );
}
