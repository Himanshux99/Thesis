import { ArrowLeftIcon } from "@/components/icons/arrow-left";
import Link from "next/link";
import { Drawer } from "./drawer";

export function Brand({ className = "" }: { className?: string }) {
  return (
    <p className={`flex items-center gap-2 text-lg font-semibold tracking-tight ${className}`}>
      <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
        <rect x="2" y="2" width="9" height="9" rx="2.5" fill="#0061c9" />
        <rect x="13" y="2" width="9" height="9" rx="4.5" fill="#5a9ee6" />
        <rect x="2" y="13" width="9" height="9" rx="4.5" fill="#a6cbf3" />
        <rect x="13" y="13" width="9" height="9" rx="2.5" fill="#0061c9" />
      </svg>
      Project Hub
    </p>
  );
}

// The framed app: a sidebar (a drawer on phones) beside the page.
export function Frame({ nav, account, badge, children }: { nav: React.ReactNode; account: React.ReactNode; badge?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col bg-panel p-1.5 md:p-2.5 md:not-print:h-dvh md:not-print:flex-none print:bg-white print:p-0">
      <div className="flex flex-1 flex-col rounded-[14px] border border-white bg-app md:grid md:min-h-0 md:grid-cols-[216px_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)] print:block">
        <Drawer brand={<Brand />} badge={badge}>
          <Brand className="px-2 max-md:hidden" />
          {nav}
          <div className="mt-auto flex flex-col gap-2.5 pt-4">{account}</div>
        </Drawer>
        {children}
      </div>
    </div>
  );
}

// The page column.
export function Page({
  title,
  back,
  subtitle,
  actions,
  children,
}: {
  title: React.ReactNode;
  back?: { href: string; label: string };
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <main className="relative min-w-0 flex-1 md:not-print:overflow-y-auto rounded-b-[13px] bg-canvas px-3.5 pt-4 pb-8 md:rounded-r-[13px] md:rounded-bl-none md:border-l md:border-white md:px-6 md:pt-[22px] md:pb-6 print:bg-white print:p-0">
      <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3.5">
          <div className="flex min-w-0 flex-col gap-0.5">
            {back && (
              <Link href={back.href} className="flex w-fit items-center gap-1 py-1 text-sm font-medium text-muted-foreground hover:text-foreground">
                <ArrowLeftIcon className="size-4" aria-hidden="true" />
                {back.label}
              </Link>
            )}
            <h1 className="text-[25px] leading-tight font-medium tracking-tight break-words">{title}</h1>
            {subtitle && <p className="text-muted-foreground">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2.5 max-sm:w-full print:hidden">{actions}</div>}
        </div>
        {children}
      </div>
    </main>
  );
}
