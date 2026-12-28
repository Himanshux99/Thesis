import { ClipboardCheckIcon } from "@/components/icons/clipboard-check";
import { GraduationCapIcon } from "@/components/icons/graduation-cap";
import { UsersRoundIcon } from "@/components/icons/users-round";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { auth } from "@/lib/auth";
import { homeFor } from "@/modules/auth/page-viewer";
import type { Role } from "@/modules/auth/guard";

const FEATURES = [
  [UsersRoundIcon, "Form your team", "Create a team, share its code and lock it when everyone is in."],
  [GraduationCapIcon, "Get a mentor", "Rank the mentors you want, by their expertise. They answer round by round."],
  [ClipboardCheckIcon, "Topics and reviews", "Agree a topic with your mentor, then follow each review and your marks."],
] as const;

export default async function Home() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session) redirect(homeFor(session.user.role as Role));
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-10 p-6">
      <header className="flex flex-col gap-4">
        <h1 className="text-4xl font-bold tracking-tight">Project Hub</h1>
        <p className="max-w-xl text-lg text-muted-foreground">Run your final-year project in one place: team, mentor, topic and reviews.</p>
        <div className="flex flex-wrap gap-2">
          <Link href="/login" className={buttonVariants()}>
            Log in
          </Link>
          <Link href="/signup" className={buttonVariants({ variant: "outline" })}>
            Create a student account
          </Link>
        </div>
      </header>
      <ul className="grid gap-6 sm:grid-cols-3">
        {FEATURES.map(([Icon, title, text]) => (
          <li key={title} className="flex flex-col gap-2 border-t pt-4">
            <Icon className="size-5" aria-hidden="true" />
            <h2 className="font-semibold">{title}</h2>
            <p className="text-sm text-muted-foreground">{text}</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
