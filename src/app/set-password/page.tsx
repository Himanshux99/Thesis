import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ApiForm } from "@/components/api-form";
import { SURFACE } from "@/components/blocks";
import { LogOut } from "@/components/log-out";
import { AuthScreen, SERIF } from "@/components/public";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export default async function SetPasswordPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  const user = await db.user.findUniqueOrThrow({ where: { id: session.user.id }, select: { email: true, mustChangePassword: true } });
  if (!user.mustChangePassword) redirect("/");
  return (
    <AuthScreen
      title={
        <>
          Set your own <em className={SERIF}>password</em>
        </>
      }
      intro="Your account was made for you, and its first password can be guessed. Choose a new one to continue."
    >
      <div className={`${SURFACE} flex flex-col gap-3 p-[22px]`}>
        <p className="break-words text-muted-foreground">{user.email}</p>
        <ApiForm url="/api/account/first-password" label="Set password" done="Password set" goTo="/">
          <Label htmlFor="password">New password</Label>
          <Input id="password" name="password" type="password" placeholder="At least 8 characters" autoComplete="new-password" required minLength={8} maxLength={128} />
          <Label htmlFor="again">Confirm new password</Label>
          <Input id="again" name="again" type="password" placeholder="Type the new password again" autoComplete="new-password" required minLength={8} maxLength={128} />
        </ApiForm>
      </div>
      <div className="mt-[18px] flex justify-center">
        <LogOut />
      </div>
    </AuthScreen>
  );
}
