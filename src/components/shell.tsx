import { LockIcon } from "@/components/icons/lock";
import Link from "next/link";
import { Fragment, Suspense } from "react";
import { hasRole, type Viewer } from "@/modules/auth/guard";
import { unreadCount } from "@/modules/notifications";
import { acceptedTeams } from "@/modules/allocation";
import { Initials } from "./blocks";
import { BatchSwitcher } from "./batch-switcher";
import { Frame, Page } from "./frame";
import { LogOut } from "./log-out";
import { Badge, Nav } from "./nav";

const ADMIN_LINKS: [string, string[][]][] = [
  ["Allocation", [["/admin", "Teams"], ["/admin/mentors", "Mentors"], ["/admin/timeline", "Forms & timeline"]]],
  ["Setup", [["/admin/cycle", "Batches"], ["/admin/batch", "Batch setup"], ["/admin/users", "Users"], ["/admin/students", "Unteamed"]]],
  ["Results", [["/admin/marks", "Marks"], ["/admin/analytics", "Analytics"], ["/notifications", "Notifications"]]],
];
const HOME = { student: "Home", mentor: "My teams" };
const STUDENT_LINKS = [["/student/topics", "Topics"], ["/student/reviews", "Reviews"]];

export function Sidebar({ viewer, children }: { viewer: Viewer; children: React.ReactNode }) {
  const { user } = viewer;
  // Not awaited: the badge streams in, and the page does not wait for it.
  const unread = unreadCount(user.id);
  const teams = hasRole(user, "mentor") ? acceptedTeams(viewer) : undefined;
  const groups: [string, string[][]][] =
    user.role === "super_admin"
      ? ADMIN_LINKS.map(([title, links]) => [title, title === "Allocation" && hasRole(user, "mentor") ? [...links, ["/mentor", "Mentoring"]] : links])
      : [["Overview", [[`/${user.role}`, HOME[user.role]], ...(user.role === "student" ? STUDENT_LINKS : []), ["/notifications", "Notifications"]]]];
  return (
    <Frame
      nav={<Nav groups={groups} unread={unread} teams={teams} />}
      badge={
        <Suspense fallback={null}>
          <Badge count={unread} />
        </Suspense>
      }
      account={
        <>
          {viewer.batches.length > 1 && <BatchSwitcher batches={viewer.batches} value={viewer.scope.cycleId} />}
          <Link href="/account" title="Your account" className="flex min-w-0 items-center gap-2.5 rounded-lg bg-card p-2 text-sm leading-tight font-medium shadow-soft hover:bg-white">
            <Initials name={user.name} />
            <span className="min-w-0">
              <span className="block truncate">{user.name}</span>
              <span className="block text-[13px] font-normal text-muted-foreground">Your account</span>
            </span>
          </Link>
          <LogOut />
        </>
      }
    >
      {children}
    </Frame>
  );
}

// One page's content, beside the sidebar.
export function Shell({
  viewer,
  title,
  back,
  subtitle,
  actions,
  children,
}: {
  viewer: Viewer;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  title: React.ReactNode;
  back?: { href: string; label: string };
  children: React.ReactNode;
}) {
  return (
    <Page title={title} back={back} subtitle={subtitle} actions={actions}>
      <span hidden data-batch={viewer.scope.cycleId} />
      {viewer.readOnly && (
        <p className="flex items-center gap-2 rounded-lg bg-warning/10 px-4 py-3 text-sm font-medium text-warning">
          <LockIcon className="size-4 shrink-0" aria-hidden="true" />
          This batch is closed to you. You can read it but not change it.
        </p>
      )}
      {/* Remounted per batch, so no form keeps what was typed for another. */}
      <Fragment key={viewer.scope.cycleId}>{children}</Fragment>
    </Page>
  );
}
