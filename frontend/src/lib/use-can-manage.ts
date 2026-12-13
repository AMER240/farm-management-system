"use client";

import { useApiQuery } from "@/lib/api/use-api-query";
import { useOptionalSession } from "@/lib/auth/session";
import { isManager } from "@/lib/navigation";
import type { Role, User } from "@/types/users";

/**
 * Determines whether the current user can create or edit crop resources
 * (ADMIN or MANAGER). Strictly fail-closed: returns `false` while loading,
 * when unauthenticated (e.g. 401 or signed-out session), on errors, or for WORKER.
 */
export function useCanManage(roleOverride?: Role): boolean {
  const session = useOptionalSession();
  const shouldFetchMe = roleOverride === undefined && session === null;
  const { data, isLoading } = useApiQuery<User>(shouldFetchMe ? "/auth/me" : null);

  if (roleOverride !== undefined) return isManager(roleOverride);
  if (session !== null) return session.user !== null && isManager(session.user.role);
  if (isLoading || !data) return false;
  return isManager(data.role);
}
