"use client";

import { Toast } from "@base-ui/react/toast";
import { CircleCheckIcon } from "@/components/icons/circle-check";

export const toasts = Toast.createToastManager();

function List() {
  return Toast.useToastManager().toasts.map((toast) => (
    // Never takes clicks, so it cannot cover a button.
    <Toast.Root
      key={toast.id}
      toast={toast}
      className="pointer-events-none flex items-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-medium text-primary-foreground shadow-lg transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0"
    >
      <CircleCheckIcon className="size-4 shrink-0" aria-hidden="true" />
      <Toast.Title />
    </Toast.Root>
  ));
}

export function Toaster() {
  return (
    <Toast.Provider toastManager={toasts} timeout={3500}>
      <Toast.Portal>
        <Toast.Viewport className="pointer-events-none fixed inset-x-4 top-4 z-50 flex flex-col items-center gap-2 md:inset-x-auto md:top-auto md:right-6 md:bottom-6 md:items-end">
          <List />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}
