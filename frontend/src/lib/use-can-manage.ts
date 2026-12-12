"use client";

import { useApiQuery } from "@/lib/api/use-api-query";
import { isManager } from "@/lib/navigation";
import type { Role, User } from "@/types/users";

/**
 * Determines whether the current user can create or edit crop resources
 * (ADMIN or MANAGER). When `roleOverride` is supplied, it is used directly.
 * Otherwise `/auth/me` is checked: while loading it stays read-only so a WORKER
 * never sees write actions flash; if `/auth/me` returns 401 (before FE-02 login
 * is wired into the layout), writes remain enabled for local development.
 */
export function useCanManage(roleOverride?: Role): boolean {
  const { data, error, isLoading } = useApiQuery<User>(roleOverride ? null : "/auth/me");
  if (roleOverride) return isManager(roleOverride);
  if (isLoading) return false;
  if (data) return isManager(data.role);
  return error?.status === 401;
}
