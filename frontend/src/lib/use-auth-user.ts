"use client";

import { useApiQuery } from "@/lib/api/use-api-query";
import { useOptionalSession } from "@/lib/auth/session";
import type { Role } from "@/types/users";
import type { User } from "@/types/users";

export interface AuthActor {
  id: string;
  role: Role;
}

/**
 * Resolves the signed-in user's id and role in a strictly fail-closed manner:
 * returns `null` while loading, when signed out, on 401, or on any error.
 * Uses FE-02's `SessionProvider` when mounted inside it; falls back to `/auth/me`
 * only when rendered standalone without an explicit `actorOverride`.
 */
export function useAuthActor(actorOverride?: AuthActor): {
  actor: AuthActor | null;
  isLoading: boolean;
} {
  const session = useOptionalSession();
  const shouldFetchMe = actorOverride === undefined && session === null;
  const { data, isLoading } = useApiQuery<User>(shouldFetchMe ? "/auth/me" : null);

  if (actorOverride !== undefined) return { actor: actorOverride, isLoading: false };
  if (session !== null) {
    return {
      actor: session.user ? { id: session.user.id, role: session.user.role } : null,
      isLoading: false,
    };
  }
  if (isLoading || !data) return { actor: null, isLoading };
  return { actor: { id: data.id, role: data.role }, isLoading: false };
}
