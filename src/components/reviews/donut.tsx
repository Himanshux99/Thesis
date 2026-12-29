// A percentage as a ring, with the number in the middle.
export function Donut({ percent }: { percent: number }) {
  return (
    <span
      className="grid size-16 shrink-0 place-items-center rounded-full"
      style={{ background: `conic-gradient(var(--brand) ${percent}%, var(--muted) 0)` }}
    >
      <span className="grid size-12 place-items-center rounded-full bg-card text-sm font-semibold tabular-nums">{percent}%</span>
    </span>
  );
}
