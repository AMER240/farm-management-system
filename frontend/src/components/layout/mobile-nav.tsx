"use client";

import { Menu, X } from "lucide-react";
import { useRef } from "react";
import type { Role } from "@/types/users";
import { Brand } from "./brand";
import { NavLinks } from "./nav-links";

/** Menu button and slide-in menu for screens without the fixed sidebar. */
export function MobileNav({ role }: { role?: Role }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const close = () => dialogRef.current?.close();

  return (
    <div className="lg:hidden">
      <button
        type="button"
        aria-label="Menüyü aç"
        aria-haspopup="dialog"
        onClick={() => dialogRef.current?.showModal()}
        className="grid size-11 place-items-center rounded-md hover:bg-canvas"
      >
        <Menu aria-hidden className="size-5" />
      </button>
      <dialog
        ref={dialogRef}
        aria-label="Menü"
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
        className="m-0 h-dvh max-h-none w-72 max-w-[85vw] bg-soil text-soil-ink backdrop:bg-soil/55"
      >
        <div className="flex min-h-full flex-col gap-6 p-3">
          <div className="flex items-center justify-between">
            <Brand />
            <button
              type="button"
              aria-label="Menüyü kapat"
              onClick={close}
              className="grid size-11 place-items-center rounded-md hover:bg-soil-hover focus-visible:outline-wheat"
            >
              <X aria-hidden className="size-5" />
            </button>
          </div>
          <NavLinks role={role} onNavigate={close} />
        </div>
      </dialog>
    </div>
  );
}
