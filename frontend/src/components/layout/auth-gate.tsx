"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { buttonClasses } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/states";
import { ApiError } from "@/lib/api/errors";
import { useSession } from "@/lib/auth/session";
import { canOpen, homePath, isManagerHome } from "@/lib/navigation";
import { AppShell } from "./app-shell";
import { UserMenu } from "./user-menu";

/**
 * Shows the app only to signed-in users, and each page only to its roles.
 * This is for usability: the backend checks every request itself.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const pathname = usePathname();
  const router = useRouter();

  const isAllowed = user !== null && canOpen(user.role, pathname);
  // Dashboard and reports send a worker to their tasks instead of refusing.
  const redirectTo = !user
    ? "/login"
    : !isAllowed && isManagerHome(pathname)
      ? homePath(user.role)
      : null;

  useEffect(() => {
    if (redirectTo) router.replace(redirectTo);
  }, [redirectTo, router]);

  if (!user || redirectTo) return null;
  return (
    <AppShell role={user.role} userMenu={<UserMenu />}>
      {isAllowed ? (
        children
      ) : (
        <>
          <ErrorState error={new ApiError(403)} />
          <Link href={homePath(user.role)} className={`${buttonClasses("secondary")} self-center`}>
            Ana sayfaya dön
          </Link>
        </>
      )}
    </AppShell>
  );
}
