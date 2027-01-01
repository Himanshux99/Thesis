import { Meter, SURFACE } from "@/components/blocks";

// A stage of the year, drawn as a folder with how far along it is.
export function Folder({ title, color, when, done, all, what }: { title: string; color: string; when: string; done: number; all: number; what: string }) {
  const percent = all ? Math.round((done / all) * 100) : 0;
  return (
    <div className="relative mt-3.5 flex flex-col rounded-xl rounded-tl-none bg-card px-3.5 pt-3 pb-3.5 drop-shadow-[0_4px_6px_#0000000f] before:absolute before:bottom-[calc(100%-1px)] before:left-0 before:h-3.5 before:w-[52%] before:rounded-tl-[10px] before:bg-card after:absolute after:bottom-[calc(100%-1px)] after:left-[calc(52%-14px)] after:h-3.5 after:w-[26px] after:origin-bottom after:skew-x-[32deg] after:rounded-tr-[9px] after:bg-card">
      <svg width="20" height="17" viewBox="0 0 20 17" aria-hidden="true">
        <path d="M1 3a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V14a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2z" fill={color} />
        <path d="M1 7h18v7a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2z" fill="#fff" opacity=".28" />
      </svg>
      <h3 className="mt-2 mb-0.5 text-base font-medium tracking-tight">{title}</h3>
      <p className="text-[13.5px] text-muted-foreground">{when}</p>
      <p className="text-[13.5px] text-muted-foreground">
        {done} of {all} {what}
      </p>
      <div className="mt-auto flex items-center gap-2.5 pt-3 text-[13.5px] tabular-nums">
        <Meter value={done} max={all} color={color} className="flex-1" />
        {percent}%
      </div>
    </div>
  );
}

// Teams by where they stand, as a half circle.
export function Gauge({ total, segments }: { total: number; segments: { label: string; value: number; color: string }[] }) {
  const length = Math.PI * 80;
  const shown = segments.filter((s) => s.value > 0);
  return (
    <div className={`${SURFACE} p-5`}>
      <h2 className="text-[17px] font-medium tracking-tight">Team progress</h2>
      <div className="relative mx-auto mt-3.5 mb-2.5 max-w-[220px]">
        <svg viewBox="0 0 200 104" className="w-full" aria-hidden="true">
          {!total && <path d="M20 100a80 80 0 0 1 160 0" fill="none" stroke="#dcdcdc" strokeWidth="24" />}
          {shown.map((segment, i) => {
            const before = shown.slice(0, i).reduce((sum, s) => sum + s.value, 0);
            return (
              <path
                key={segment.label}
                d="M20 100a80 80 0 0 1 160 0"
                fill="none"
                stroke={segment.color}
                strokeWidth="24"
                strokeDasharray={`${Math.max((segment.value / total) * length - 3, 1)} 600`}
                strokeDashoffset={-(before / total) * length}
              />
            );
          })}
        </svg>
        <p className="absolute inset-x-0 bottom-0 text-center text-[13.5px] text-muted-foreground">
          Total teams
          <span className="block text-[26px] leading-tight font-medium text-foreground">{total}</span>
        </p>
      </div>
      <ul>
        {segments.map((s) => (
          <li key={s.label} className="flex items-center gap-2 py-1 text-sm">
            <span aria-hidden="true" className="size-[9px] rounded-[2px]" style={{ background: s.color }} />
            {s.label}
            <span className="ml-auto font-medium tabular-nums">{s.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
