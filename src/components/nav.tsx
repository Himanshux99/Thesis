"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, use, useRef } from "react";
import { BellIcon } from "@/components/icons/bell";
import { CalendarCogIcon } from "@/components/icons/calendar-cog";
import { CalendarDaysIcon } from "@/components/icons/calendar-days";
import { ClipboardCheckIcon } from "@/components/icons/clipboard-check";
import { GraduationCapIcon } from "@/components/icons/graduation-cap";
import { HomeIcon } from "@/components/icons/home";
import { UserPlusIcon } from "@/components/icons/user-plus";
import { UsersIcon } from "@/components/icons/users";
import { UsersRoundIcon } from "@/components/icons/users-round";
import { cn } from "@/lib/utils";

type AnimatedIcon = React.ForwardRefExoticComponent<
  React.HTMLAttributes<HTMLDivElement> & React.RefAttributes<{ startAnimation: () => void; stopAnimation: () => void }>
>;

const ICONS: Record<string, AnimatedIcon> = {
  "/admin": UsersRoundIcon,
  "/admin/mentors": GraduationCapIcon,
  "/admin/timeline": CalendarDaysIcon,
  "/admin/cycle": CalendarCogIcon,
  "/admin/users": UsersIcon,
  "/admin/students": UserPlusIcon,
  "/admin/marks": ClipboardCheckIcon,
  "/mentor": GraduationCapIcon,
  "/student": HomeIcon,
  "/notifications": BellIcon,
};

export function Nav({ links, unread }: { links: string[][]; unread: Promise<number> }) {
  const path = usePathname();
  return (
    <nav className="order-3 -mx-1 flex w-full flex-wrap gap-1 pb-2 md:order-2 md:mx-0 md:flex-col md:flex-nowrap md:p-0">
      {links.map(([href, label]) => (
        <NavLink key={href} href={href} label={label} here={href === "/admin" ? path === href : path.startsWith(href)} unread={unread} />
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
        "flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors",
        here ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
      )}
    >
      <Icon ref={icon} aria-hidden="true" />
      {label}
      {href === "/notifications" && (
        <Suspense fallback={null}>
          <Badge count={unread} here={here} />
        </Suspense>
      )}
    </Link>
  );
}

function Badge({ count, here }: { count: Promise<number>; here: boolean }) {
  const unread = use(count);
  if (!unread) return null;
  return (
    <span
      className={cn(
        "min-w-5 rounded-full px-1.5 text-center text-xs leading-5 font-semibold tabular-nums md:ml-auto",
        here ? "bg-background text-foreground" : "bg-primary text-primary-foreground",
      )}
    >
      {unread}
    </span>
  );
}
