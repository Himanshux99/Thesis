import Link from "next/link";
import { redirect } from "next/navigation";
import { ApiForm } from "@/components/api-form";
import { Panel } from "@/components/blocks";
import { Shell } from "@/components/shell";
import { pageViewer } from "@/modules/auth/page-viewer";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { findTeam } from "@/modules/teams";

// The shareable join link. Opening it changes nothing; joining takes a button press.
export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code.toUpperCase();
  if (!/^[A-Z0-9]{1,20}$/.test(code)) redirect("/");
  if (!(await auth.api.getSession({ headers: await headers() }))) redirect(`/login?next=/join/${code}`);
  const viewer = await pageViewer("student");
  const team = await findTeam(viewer);
  return (
    <Shell viewer={viewer} title="Join a team">
      <Panel
        className="max-w-md"
        title={
          <>
            Team <span className="font-mono tracking-wider">{code}</span>
          </>
        }
      >
      {team ? (
        <p>You are already in a team. Leave or delete it first.</p>
      ) : (
        <ApiForm url="/api/teams/join" label="Join this team" done="You joined the team">
          <input type="hidden" name="code" value={code} />
        </ApiForm>
      )}
        <Link href="/student" className="py-1 font-medium underline underline-offset-4">
          Go to your team
        </Link>
      </Panel>
    </Shell>
  );
}
