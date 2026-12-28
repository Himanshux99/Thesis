import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Panel } from "@/components/blocks";
import { Shell } from "@/components/shell";
import { getViewer, HttpError } from "@/modules/auth/guard";
import { PasswordForm } from "./password-form";

export default async function AccountPage() {
  const viewer = await getViewer(await headers()).catch((error) => {
    if (error instanceof HttpError && error.status === 401) redirect("/login");
    throw error;
  });
  return (
    <Shell viewer={viewer} title="Your account">
      <Panel title="Change password" className="max-w-md">
        <p className="break-words text-muted-foreground">{viewer.user.email}</p>
        <PasswordForm />
      </Panel>
    </Shell>
  );
}
