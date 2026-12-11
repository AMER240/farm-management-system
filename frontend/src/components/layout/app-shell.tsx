import type { ReactNode } from "react";
import { cx } from "@/lib/cx";
import type { Role } from "@/types/users";
import { Brand } from "./brand";
import { MobileNav } from "./mobile-nav";
import { NavLinks } from "./nav-links";

interface AppShellProps {
  children: ReactNode;
  /** Limits the menu to what this role may open. Set by FE-02. */
  role?: Role;
  /** Right side of the header: user name and logout. Set by FE-02. */
  userMenu?: ReactNode;
}

/** Sidebar, header and content area shared by every page behind login. */
export function AppShell({ children, role, userMenu }: AppShellProps) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <a
        href="#content"
        className="sr-only z-50 rounded-md bg-surface px-4 py-3 font-semibold text-brand focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        İçeriğe geç
      </a>
      <aside className="sticky top-0 hidden h-dvh flex-col gap-7 overflow-y-auto bg-soil px-3 py-5 lg:flex">
        <Brand />
        <NavLinks role={role} />
      </aside>
      <div className="flex min-w-0 flex-col">
        <header
          className={cx(
            "sticky top-0 z-10 flex h-14 items-center gap-2 border-b border-line bg-surface px-2 sm:px-4 lg:px-8",
            // Nothing to show beside the sidebar until there is a user menu.
            !userMenu && "lg:hidden",
          )}
        >
          <MobileNav role={role} />
          <span className="font-semibold lg:hidden">Çiftlik Yönetimi</span>
          <div className="ml-auto">{userMenu}</div>
        </header>
        <main
          id="content"
          tabIndex={-1}
          className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 outline-none lg:px-8 lg:py-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
