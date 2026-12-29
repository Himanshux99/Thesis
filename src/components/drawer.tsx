"use client";

import { MenuIcon, XIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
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
  const menu = useRef<HTMLButtonElement>(null);
  const closer = useRef<HTMLButtonElement>(null);
  // On the document: a control that disables itself drops focus out of the drawer.
  useEffect(() => {
    if (!open) return;
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", escape);
    // Stops the page scrolling under the drawer. Phones only, so widening the window releases it.
    const lock = ["max-md:overflow-hidden", "max-md:overscroll-none"];
    document.documentElement.classList.add(...lock);
    closer.current?.focus();
    const opener = menu.current;
    return () => {
      document.removeEventListener("keydown", escape);
      document.documentElement.classList.remove(...lock);
      opener?.focus();
    };
  }, [open]);
  return (
    <div className="md:min-h-0 print:hidden">
      <div className="flex items-center justify-between px-3.5 py-2.5 md:hidden">
        {brand}
        <span className="ml-auto mr-2">{badge}</span>
        <Button ref={menu} variant="outline" size="sm" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}>
          <MenuIcon aria-hidden="true" />
        </Button>
      </div>
      <aside
        // Also for the current page, where the path does not change.
        onClick={(e) => (e.target as Element).closest("a") && close()}
        className={cn(
          "flex flex-col overflow-y-auto overscroll-contain px-3 pt-[18px] pb-3.5 md:h-full",
          "max-md:fixed max-md:inset-0 max-md:z-30 max-md:bg-app",
          !open && "max-md:hidden",
        )}
      >
        <div className="mb-3 flex items-center justify-between px-0.5 md:hidden">
          {brand}
          <Button ref={closer} variant="outline" size="sm" aria-label="Close menu" onClick={close}>
            <XIcon aria-hidden="true" />
          </Button>
        </div>
        {children}
      </aside>
    </div>
  );
}
