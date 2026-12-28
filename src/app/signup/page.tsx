import { CalendarDaysIcon } from "@/components/icons/calendar-days";
import Link from "next/link";
import { Empty } from "@/components/blocks";
import { db } from "@/lib/db";
import { SignupForm } from "./signup-form";

export const dynamic = "force-dynamic"; // departments come from the database

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next = "" } = await searchParams;
  // Departments without a cycle cannot do anything yet.
  const departments = await db.department.findMany({
    where: { cycles: { some: { active: true } } },
    select: {
      id: true,
      code: true,
      divisions: { select: { name: true }, orderBy: { name: "asc" } },
      cycles: { where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } },
    },
    orderBy: { code: "asc" },
  });
  const join = /^\/join\/([A-Z0-9]{1,20})$/.exec(next)?.[1];
  // Someone signing up from a join link lands in that team's batch.
  const team = join ? await db.team.findUnique({ where: { code: join }, select: { departmentId: true, cycleId: true } }) : null;
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 p-4 py-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight">Create a student account</h1>
        <p className="text-muted-foreground">Use your @vit.edu.in address and a password of 8 characters or more.</p>
      </header>
      {!departments.length && (
        <Empty icon={CalendarDaysIcon} title="Sign-up is not open yet">
          No department has opened a batch. Check back after your coordinator announces it.
        </Empty>
      )}
      <div className="rounded-xl bg-card p-5 ring-1 ring-foreground/10">
        <SignupForm departments={departments} next={join ? next : "/"} preset={team} />
      </div>
      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-foreground underline underline-offset-4">
          Log in
        </Link>
      </p>
    </main>
  );
}
