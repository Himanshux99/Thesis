import Link from "next/link";
import { SURFACE } from "@/components/blocks";
import { AuthScreen, SERIF } from "@/components/public";
import { LoginForm } from "./login-form";

// Only a join link may be returned to, so the address cannot send anyone elsewhere.
const safeNext = (next?: string) => (next && /^\/join\/[A-Z0-9]{1,20}$/.test(next) ? next : "/");

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  return (
    <AuthScreen
      title={
        <>
          Welcome back to <em className={SERIF}>Project Hub</em>
        </>
      }
      intro={next === "/" ? "Teams, mentors, topics and reviews for your final-year project." : "Log in to join the team that invited you."}
    >
      <div className={`${SURFACE} p-[22px]`}>
        <LoginForm next={next} />
      </div>
      <p className="mt-[18px] text-center text-[14.5px] text-[#484848]">
        New student?{" "}
        <Link href={next === "/" ? "/signup" : `/signup?next=${next}`} className="font-semibold text-foreground underline underline-offset-4">
          Create an account
        </Link>
      </p>
      <p className="mt-[18px] text-center text-[14.5px] text-[#484848]">Forgot your password? Ask the admin for a temporary one.</p>
    </AuthScreen>
  );
}
