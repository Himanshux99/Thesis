import { ArrowLeftIcon } from "@/components/icons/arrow-left";
import Link from "next/link";

// The sidebar (a top bar on phones) and the page column. Shared with the loading screen so nothing jumps.
export function Frame({
  nav,
  account,
  title,
  back,
  children,
}: {
  nav: React.ReactNode;
  account?: React.ReactNode;
  title: React.ReactNode;
  back?: { href: string; label: string };
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b bg-background px-4 pt-3 md:sticky md:top-0 md:h-dvh md:w-60 md:shrink-0 md:flex-col md:flex-nowrap md:items-stretch md:gap-6 md:overflow-y-auto md:border-r md:border-b-0 md:py-5 print:hidden">
        <p className="order-1 text-base font-bold tracking-tight md:px-3">Project Hub</p>
        {nav}
        <div className="order-2 ml-auto flex min-w-0 flex-wrap items-center justify-end gap-x-3 gap-y-2 md:order-3 md:mt-auto md:ml-0 md:flex-col md:flex-nowrap md:items-stretch md:gap-2 md:border-t md:pt-4">{account}</div>
      </header>
      <main className="mx-auto flex w-full max-w-5xl min-w-0 flex-col gap-4 p-4 pb-12 md:gap-6 md:p-8">
        <div className="flex flex-col gap-1">
          {back && (
            <Link href={back.href} className="flex w-fit items-center gap-1 py-1 text-sm font-medium text-muted-foreground hover:text-foreground">
              <ArrowLeftIcon className="size-4" aria-hidden="true" />
              {back.label}
            </Link>
          )}
          <h1 className="text-2xl font-bold tracking-tight break-words">{title}</h1>
        </div>
        {children}
      </main>
    </div>
  );
}
