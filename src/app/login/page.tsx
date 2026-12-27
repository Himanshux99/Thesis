import Link from "next/link";
import { LoginForm } from "./login-form";

// Only a join link may be returned to, so the address cannot send anyone elsewhere.
const safeNext = (next?: string) => (next && /^\/join\/[A-Z0-9]{1,20}$/.test(next) ? next : "/");

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 p-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold tracking-tight">Project Hub</h1>
        <p className="text-muted-foreground">
          {next === "/" ? "Teams, mentors, topics and reviews for your final-year project." : "Log in to join the team that invited you."}
        </p>
      </header>
      <div className="rounded-xl bg-card p-5 ring-1 ring-foreground/10">
        <LoginForm next={next} />
      </div>
      <p className="text-center text-sm text-muted-foreground">
        New student?{" "}
        <Link href={next === "/" ? "/signup" : `/signup?next=${next}`} className="font-semibold text-foreground underline underline-offset-4">
          Create an account
        </Link>
      </p>
      <p className="text-center text-sm text-muted-foreground">Forgot your password? Ask the admin for a temporary one.</p>
    </main>
  );
}
