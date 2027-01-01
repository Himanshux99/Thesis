import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export const SURFACE = "rounded-xl border border-white bg-card shadow-soft";
export const LINK = "font-medium underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground";

// The accent marks what an icon stands for.
export function IconTile({ icon: Icon, className }: { icon: React.ElementType; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("flex size-[30px] shrink-0 items-center justify-center rounded-[7px] bg-white text-brand shadow-soft", className)}>
      <Icon size={18} />
    </span>
  );
}

// A titled section of a page.
export function Panel({
  title,
  aside,
  children,
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "title"> & { title: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <Card {...props} className={cn("overflow-visible [--card-spacing:--spacing(4)] sm:[--card-spacing:--spacing(5)]", className)}>
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <CardTitle className="min-w-0 text-[17px] font-medium tracking-tight break-words">
            <h2>{title}</h2>
          </CardTitle>
        </div>
        {aside}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">{children}</CardContent>
    </Card>
  );
}

const TONES = {
  neutral: "border-[#e2e2e2] bg-[#f0f0f0] text-[#3c3c3c]",
  accent: "border-[#bcd8f8] bg-brand-soft text-brand-ink",
  done: "border-[#c5e8d5] bg-[#e0f3e9] text-success",
  wait: "border-[#fbdcae] bg-[#fff0da] text-warning",
  bad: "border-[#f8caca] bg-[#fde8e8] text-destructive",
};
export type Tone = keyof typeof TONES;

export function Status({ tone = "neutral", children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={cn("inline-block w-fit max-w-full rounded-md border px-2 py-0.5 text-[12.5px] font-medium break-words", TONES[tone])}>{children}</span>;
}

// An empty screen says what happens next.
export function Empty({ icon: Icon, title, children }: { icon: React.ElementType; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1.5 rounded-xl border border-dashed border-[#bdbdbd] bg-[#f6f6f6] px-5 py-14 text-center">
      <IconTile icon={Icon} className="mb-1.5 size-11" />
      <p className="text-base font-medium">{title}</p>
      {children && <div className="max-w-sm text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}

// One headline number.
export function Stat({ label, value, icon: Icon, children }: { label: string; value: React.ReactNode; icon?: React.ElementType; children?: React.ReactNode }) {
  return (
    <div className={cn(SURFACE, "flex flex-col px-4 py-3.5")}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm">{label}</p>
        {Icon && <IconTile icon={Icon} className="text-foreground" />}
      </div>
      <p className=" pt-2.5 text-[28px] leading-none font-medium tracking-tight tabular-nums">{value}</p>
      {children && <div className="mt-1.5 text-[13px] text-muted-foreground">{children}</div>}
    </div>
  );
}

export function Stats({ items }: { items: readonly (readonly [string, React.ReactNode, React.ElementType?])[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map(([label, value, icon]) => (
        <Stat key={label} label={label} value={value} icon={icon} />
      ))}
    </div>
  );
}

export function Meter({ value, max, className, color }: { value: number; max: number; className?: string; color?: string }) {
  return (
    <div aria-hidden="true" className={cn("h-[5px] overflow-hidden rounded-full bg-[#dcdcdc]", className)}>
      <div className="h-full rounded-full bg-brand" style={{ width: `${max ? Math.min(100, (value / max) * 100) : 0}%`, background: color }} />
    </div>
  );
}

const AVATARS = ["bg-[#cdeee9] text-[#0d5c52]", "bg-[#e2dafa] text-[#4a349b]", "bg-[#d5e5fe] text-[#164f9f]", "bg-[#fde6c2] text-[#7a4700]", "bg-[#e3e3e3] text-[#333]"];

export function Initials({ name, className }: { name: string; className?: string }) {
  // The same person keeps the same colour.
  const tint = AVATARS[[...name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % AVATARS.length];
  return (
    <span aria-hidden="true" className={cn("flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold uppercase", tint, className)}>
      {name
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0])
        .join("")}
    </span>
  );
}

export const CHECK_ROW = "flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-lg border bg-white px-3 py-2 text-sm transition-colors hover:border-input has-checked:border-brand has-checked:bg-[#f4f9ff] has-disabled:cursor-not-allowed has-disabled:opacity-50";
