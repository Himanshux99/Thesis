"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, Suspense, use, useRef } from "react";
import { BellIcon } from "@/components/icons/bell";
import { CalendarCogIcon } from "@/components/icons/calendar-cog";
import { CalendarDaysIcon } from "@/components/icons/calendar-days";
import { ChartColumnIcon } from "@/components/icons/chart-column";
import { ClipboardCheckIcon } from "@/components/icons/clipboard-check";
import { GraduationCapIcon } from "@/components/icons/graduation-cap";
import { HomeIcon } from "@/components/icons/home";
import { MessageSquareIcon } from "@/components/icons/message-square";
import { UserPlusIcon } from "@/components/icons/user-plus";
import { UsersIcon } from "@/components/icons/users";
import { UsersRoundIcon } from "@/components/icons/users-round";
import { cn } from "@/lib/utils";
import { LinkPending } from "./link-pending";
import { TeamTree } from "./team-tree";

type AnimatedIcon = React.ForwardRefExoticComponent<
  React.HTMLAttributes<HTMLDivElement> & React.RefAttributes<{ startAnimation: () => void; stopAnimation: () => void }>
>;

const ICONS: Record<string, AnimatedIcon> = {
  "/admin": UsersRoundIcon,
  "/admin/mentors": GraduationCapIcon,
  "/admin/timeline": CalendarDaysIcon,
  "/admin/cycle": CalendarCogIcon,
  "/admin/batch": ClipboardCheckIcon,
  "/admin/users": UsersIcon,
  "/admin/students": UserPlusIcon,
  "/admin/marks": ClipboardCheckIcon,
  "/admin/analytics": ChartColumnIcon,
  "/mentor": GraduationCapIcon,
  "/student": HomeIcon,
  "/student/topics": MessageSquareIcon,
  "/student/reviews": ClipboardCheckIcon,
  "/notifications": BellIcon,
};

export function Nav({ groups, unread, teams }: { groups: [string, string[][]][]; unread: Promise<number>; teams?: Promise<{ id: string; name: string }[]> }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col">
      {groups.map(([title, links]) => (
        <div key={title} className="flex flex-col gap-0.5">
          <p className="mt-3 mb-1 ml-2.5 text-[13px] text-muted-foreground">{title}</p>
          {links.map(([href, label]) => (
            <Fragment key={href}>
              {/* A team's page is marked in the tree, not on "My teams" as well. */}
              <NavLink href={href} label={label} here={["/admin", "/student", "/mentor"].includes(href) ? path === href : path.startsWith(href)} unread={unread} />
              {href === "/mentor" && teams && (
                <Suspense fallback={null}>
                  <TeamTree teams={teams} path={path} />
                </Suspense>
              )}
            </Fragment>
          ))}
        </div>
      ))}
    </nav>
  );
}

function NavLink({ href, label, here, unread }: { href: string; label: string; here: boolean; unread: Promise<number> }) {
  const Icon = ICONS[href];
  const icon = useRef<React.ComponentRef<AnimatedIcon>>(null);
  // The whole link plays the icon, not just the icon itself.
  const play = () => icon.current?.startAnimation();
  const stop = () => icon.current?.stopAnimation();
  return (
    <Link
      href={href}
      aria-current={here ? "page" : undefined}
      onMouseEnter={play}
      onMouseLeave={stop}
      onFocus={play}
      onBlur={stop}
      className={cn(
        "flex min-h-9 items-center gap-2.5 rounded-lg border border-transparent px-2.5 text-[14.5px] transition-colors",
        here ? "bg-white font-medium shadow-lift [&>:first-child]:text-brand" : "hover:bg-accent has-data-pending:bg-accent",
      )}
    >
      <Icon ref={icon} aria-hidden="true" />
      <span>{label}</span>
      <LinkPending />
      {href === "/notifications" && (
        <Suspense fallback={null}>
          <Badge count={unread} />
        </Suspense>
      )}
    </Link>
  );
}

export function Badge({ count }: { count: Promise<number> }) {
  const unread = use(count);
  if (!unread) return null;
  return (
    <span className="min-w-5 rounded-full ml-auto bg-brand px-1.5 text-center text-xs leading-5 font-semibold text-white tabular-nums">
      {unread}
    </span>
  );
}
