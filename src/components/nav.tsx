"use client";

import { BellIcon, CalendarCogIcon, CalendarClockIcon, HouseIcon, UserRoundSearchIcon, UsersIcon, UsersRoundIcon, ClipboardListIcon, GraduationCapIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, use } from "react";
import { cn } from "@/lib/utils";

const ICONS: Record<string, typeof BellIcon> = {
  "/admin": UsersRoundIcon,
  "/admin/mentors": GraduationCapIcon,
  "/admin/timeline": CalendarClockIcon,
  "/admin/cycle": CalendarCogIcon,
  "/admin/users": UsersIcon,
  "/admin/students": UserRoundSearchIcon,
  "/admin/marks": ClipboardListIcon,
  "/mentor": GraduationCapIcon,
  "/student": HouseIcon,
  "/notifications": BellIcon,
};

export function Nav({ links, unread }: { links: string[][]; unread: Promise<number> }) {
  const path = usePathname();
  return (
    <nav className="order-3 -mx-1 flex w-full flex-wrap gap-1 pb-2 md:order-2 md:mx-0 md:flex-col md:flex-nowrap md:p-0">
      {links.map(([href, label]) => {
        const Icon = ICONS[href];
        const here = href === "/admin" ? path === href : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={here ? "page" : undefined}
            className={cn(
              "flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors",
              here ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            {label}
            {href === "/notifications" && (
              <Suspense fallback={null}>
                <Badge count={unread} here={here} />
              </Suspense>
            )}
          </Link>
        );
      })}
    </nav>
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
