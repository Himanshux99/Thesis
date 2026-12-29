import { CalendarDaysIcon } from "@/components/icons/calendar-days";
import Link from "next/link";
import { Empty, SURFACE } from "@/components/blocks";
import { AuthScreen, SERIF } from "@/components/public";
import { db } from "@/lib/db";
import { divisionsOf } from "@/modules/workflow/divisions";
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
      cycles: { where: { active: true }, select: { id: true, name: true, divisions: true }, orderBy: { name: "asc" } },
    },
    orderBy: { code: "asc" },
  });
  const join = /^\/join\/([A-Z0-9]{1,20})$/.exec(next)?.[1];
  // Someone signing up from a join link lands in that team's batch.
  const team = join ? await db.team.findUnique({ where: { code: join }, select: { departmentId: true, cycleId: true } }) : null;
  return (
    <AuthScreen
      title={
        <>
          Create a student <em className={SERIF}>account</em>
        </>
      }
      intro="Use your @vit.edu.in address and a password of 8 characters or more."
    >
      {!departments.length && (
        <Empty icon={CalendarDaysIcon} title="Sign-up is not open yet">
          No department has opened a batch. Check back after your coordinator announces it.
        </Empty>
      )}
      <div className={`${SURFACE} p-[22px]`}>
        <SignupForm departments={departments.map((d) => ({ ...d, cycles: d.cycles.map((c) => ({ ...c, divisions: divisionsOf(c) })) }))} next={join ? next : "/"} preset={team} />
      </div>
      <p className="mt-[18px] text-center text-[14.5px] text-[#484848]">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-foreground underline underline-offset-4">
          Log in
        </Link>
      </p>
    </AuthScreen>
  );
}
