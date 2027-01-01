import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Brand } from "./frame";

export const PANE = "m-2 rounded-[10px] bg-panel outline-8 -outline-offset-1 outline-white";
export const SERIF = "font-serif font-normal italic tracking-tight text-brand text-[1.1em]";

export function PublicNav({ children, actions = true }: { children?: React.ReactNode; actions?: boolean }) {
  return (
    <header className="flex items-center justify-between gap-3 px-4 py-4 md:px-11">
      <Link href="/">
        <Brand />
      </Link>
      {children}
      {actions && (
      <div className="flex gap-2.5">
        <Link href="/login" className={buttonVariants({ variant: "outline", size: "sm", className: "max-sm:hidden" })}>
          Log in
        </Link>
        <Link href="/signup" className={buttonVariants({ size: "sm" })}>
          Create account
        </Link>
      </div>
      )}
    </header>
  );
}

// Log in and sign up: one narrow column under the header.
export function AuthScreen({ title, intro, children }: { title: React.ReactNode; intro: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-[1240px] flex-1 flex-col p-2.5">
      <div className={`${PANE} flex flex-1 flex-col`}>
        <PublicNav actions={false} />
        <main className="m-auto flex w-[min(420px,100%-32px)] flex-col pt-6 pb-12">
          <h1 className="text-4xl leading-[1.08] font-medium tracking-tighter">{title}</h1>
          <p className="mt-2 mb-[22px] text-[#484848]">{intro}</p>
          {children}
        </main>
      </div>
    </div>
  );
}
