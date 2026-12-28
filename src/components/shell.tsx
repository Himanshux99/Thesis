import { LockIcon } from "@/components/icons/lock";
import Link from "next/link";
import { Fragment } from "react";
import { hasRole, type Viewer } from "@/modules/auth/guard";
import { unreadCount } from "@/modules/notifications";
import { BatchSwitcher } from "./batch-switcher";
import { Frame } from "./frame";
import { LogOut } from "./log-out";
import { Nav } from "./nav";

const ADMIN_LINKS = [
  ["/admin", "Teams"],
  ["/admin/mentors", "Mentors"],
  ["/admin/timeline", "Forms & timeline"],
  ["/admin/cycle", "Batches"],
  ["/admin/users", "Users"],
  ["/admin/students", "Unteamed"],
  ["/admin/marks", "Marks"],
];
const HOME = { student: "Home", mentor: "My teams" };

export function Shell({
  viewer,
  title,
  back,
  children,
}: {
  viewer: Viewer;
  title: React.ReactNode;
  back?: { href: string; label: string };
  children: React.ReactNode;
}) {
  const { user } = viewer;
  // Not awaited: the badge streams in, and the page does not wait for it.
  const unread = unreadCount(user.id);
  const links =
    user.role === "super_admin"
      ? [...ADMIN_LINKS, ...(hasRole(user, "mentor") ? [["/mentor", "Mentoring"]] : [])]
      : [[`/${user.role}`, HOME[user.role]]];
  return (
    <Frame
      title={title}
      back={back}
      nav={<Nav links={[...links, ["/notifications", "Notifications"]]} unread={unread} />}
      account={
        <>
          {viewer.batches.length > 1 && <BatchSwitcher batches={viewer.batches} value={viewer.scope.cycleId} />}
          <Link href="/account" title="Your account" className="max-w-32 truncate text-sm font-medium underline underline-offset-4 md:max-w-none md:px-1">
            {user.name}
          </Link>
          <LogOut />
        </>
      }
    >
      <span hidden data-batch={viewer.scope.cycleId} />
      {viewer.readOnly && (
        <p className="flex items-center gap-2 rounded-lg bg-warning/10 px-4 py-3 text-sm font-medium text-warning">
          <LockIcon className="size-4 shrink-0" aria-hidden="true" />
          This batch is closed to you. You can read it but not change it.
        </p>
      )}
      {/* Remounted per batch, so no form keeps what was typed for another. */}
      <Fragment key={viewer.scope.cycleId}>{children}</Fragment>
    </Frame>
  );
}
