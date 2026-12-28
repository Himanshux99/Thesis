"use client";

import { MenuIcon, XIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// The sidebar. On a phone it is behind a menu button, and closes on moving to another page.
export function Drawer({ brand, badge, children }: { brand: React.ReactNode; badge?: React.ReactNode; children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [shownAt, setShownAt] = useState(path);
  if (shownAt !== path) {
    setShownAt(path);
    setOpen(false);
  }
  const close = () => setOpen(false);
  // On the document: a control that disables itself drops focus out of the drawer.
  useEffect(() => {
    if (!open) return;
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [open]);
  return (
    <div className="print:hidden">
      <div className="flex items-center justify-between px-3.5 py-2.5 md:hidden">
        {brand}
        <span className="ml-auto mr-2">{badge}</span>
        <Button variant="outline" size="sm" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <XIcon aria-hidden="true" /> : <MenuIcon aria-hidden="true" />}
        </Button>
      </div>
      {open && <div aria-hidden="true" className="fixed inset-0 z-20 bg-black/40 md:hidden" onClick={close} />}
      <aside
        // Also for the current page, where the path does not change.
        onClick={(e) => (e.target as Element).closest("a") && close()}
        className={cn(
          "flex flex-col overflow-y-auto px-3 pt-[18px] pb-3.5 md:sticky md:top-2.5 md:h-[calc(100dvh-20px)]",
          "max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-30 max-md:w-[260px] max-md:bg-app",
          !open && "max-md:hidden",
        )}
      >
        {children}
      </aside>
    </div>
  );
}
