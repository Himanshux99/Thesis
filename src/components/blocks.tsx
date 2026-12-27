import type { LucideIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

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
        <CardTitle className="min-w-0 font-semibold break-words">
          <h2>{title}</h2>
        </CardTitle>
        {aside}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">{children}</CardContent>
    </Card>
  );
}

const TONES = {
  neutral: "bg-muted text-foreground",
  done: "bg-success/10 text-success",
  wait: "bg-warning/10 text-warning",
  bad: "bg-destructive/10 text-destructive",
};
export type Tone = keyof typeof TONES;

export function Status({ tone = "neutral", children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={cn("inline-block w-fit max-w-full rounded-md px-2 py-1 text-xs font-semibold break-words", TONES[tone])}>{children}</span>;
}

// An empty screen says what happens next.
export function Empty({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-input px-6 py-8 text-center">
      <Icon className="size-6 text-muted-foreground" aria-hidden="true" />
      <p className="font-medium">{title}</p>
      {children && <div className="max-w-sm text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}

export function Initials({ name }: { name: string }) {
  return (
    <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold uppercase">
      {name
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0])
        .join("")}
    </span>
  );
}

export const CHECK_ROW = "flex min-h-10 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm has-checked:border-primary has-checked:bg-muted";
