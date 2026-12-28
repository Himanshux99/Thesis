import { BellIcon } from "@/components/icons/bell";
import { ChevronRightIcon } from "@/components/icons/chevron-right";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ApiForm } from "@/components/api-form";
import { Empty } from "@/components/blocks";
import { PushButton } from "@/components/push-button";
import { Shell } from "@/components/shell";
import { showTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { getViewer, HttpError } from "@/modules/auth/guard";
import { listNotifications } from "@/modules/notifications";

export default async function NotificationsPage() {
  const viewer = await getViewer(await headers()).catch((error) => {
    if (error instanceof HttpError && error.status === 401) redirect("/login");
    throw error;
  });
  const list = await listNotifications(viewer);
  return (
    <Shell viewer={viewer} title="Notifications">
      <div className="flex max-w-2xl flex-col gap-4">
        <div className="flex flex-wrap items-start gap-2">
          {process.env.VAPID_PUBLIC_KEY && <PushButton publicKey={process.env.VAPID_PUBLIC_KEY} />}
          {list.some((n) => !n.readAt) && <ApiForm url="/api/notifications/read" label="Mark all read" variant="outline" compact done="All marked read" />}
        </div>
        {!list.length ? (
          <Empty icon={BellIcon} title="Nothing yet.">
            Updates about your team, mentor, topics and reviews appear here.
          </Empty>
        ) : (
          <ul className="divide-y overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
            {list.map((n) => (
              <li key={n.id}>
                <Link href={n.link ?? "/"} className="flex items-center gap-3 p-4 hover:bg-muted">
                  <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", !n.readAt && "bg-primary")} />
                  <span className="min-w-0 flex-1 break-words">
                    {!n.readAt && <span className="sr-only">Unread: </span>}
                    <span className={cn("block text-sm", !n.readAt && "font-semibold")}>{n.text}</span>
                    <span className="block text-xs text-muted-foreground">{showTime(n.createdAt)}</span>
                  </span>
                  <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Shell>
  );
}
