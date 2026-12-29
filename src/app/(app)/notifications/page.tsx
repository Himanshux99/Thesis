import { BellIcon } from "@/components/icons/bell";
import { ChevronRightIcon } from "@/components/icons/chevron-right";
import { MailIcon } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ApiForm } from "@/components/api-form";
import { Empty, SURFACE } from "@/components/blocks";
import { PushButton } from "@/components/push-button";
import { Shell } from "@/components/shell";
import { showTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { HttpError } from "@/modules/auth/guard";
import { currentViewer } from "@/modules/auth/page-viewer";
import { listNotifications } from "@/modules/notifications";

// An envelope with a dot: unread, press to mark it read.
const UnreadMail = () => (
  <span aria-hidden="true" className="relative">
    <MailIcon className="size-5" />
    <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-brand ring-2 ring-white" />
  </span>
);

export default async function NotificationsPage() {
  const viewer = await currentViewer().catch((error) => {
    if (error instanceof HttpError && error.status === 401) redirect("/login");
    throw error;
  });
  const list = await listNotifications(viewer);
  return (
    <Shell
      viewer={viewer}
      title="Notifications"
      actions={
        <>
          {process.env.VAPID_PUBLIC_KEY && <PushButton publicKey={process.env.VAPID_PUBLIC_KEY} />}
          {list.some((n) => !n.readAt) && <ApiForm url="/api/notifications/read" label="Mark all read" variant="outline" done="All marked read" className="max-sm:w-full" />}
        </>
      }
    >
        {!list.length ? (
          <Empty icon={BellIcon} title="Nothing yet.">
            Updates about your team, mentor, topics and reviews appear here.
          </Empty>
        ) : (
          <ul className={cn(SURFACE, "divide-y overflow-hidden")}>
            {list.map((n) => (
              <li key={n.id} className="flex items-center hover:bg-muted">
                <Link href={n.link ?? "/"} className="flex min-w-0 flex-1 items-center gap-3 p-4">
                  <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", !n.readAt && "bg-brand")} />
                  <span className="min-w-0 flex-1 break-words">
                    {!n.readAt && <span className="sr-only">Unread: </span>}
                    <span className={cn("block text-sm", !n.readAt && "font-semibold")}>{n.text}</span>
                    <span className="block text-xs text-muted-foreground">{showTime(n.createdAt)}</span>
                  </span>
                  <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </Link>
                {!n.readAt && (
                  <ApiForm url="/api/notifications/read" label="Mark read" ariaLabel={`Mark read: ${n.text}`} variant="ghost" compact icon={<UnreadMail />} done="Marked read" className="pr-2">
                    <input type="hidden" name="id" value={n.id} />
                  </ApiForm>
                )}
              </li>
            ))}
          </ul>
        )}
    </Shell>
  );
}
