"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api/client";
import type { Paginated } from "@/types/common";
import type { AssignableUser } from "@/types/users";

/**
 * Loads every page of active assignable users via the safe BE-02 endpoint
 * `GET /users/assignable` (accessible to ADMIN and MANAGER; never calls ADMIN-only `/users`).
 */
export function useAssignableUsers(enabled: boolean) {
  const [result, setResult] = useState<{ items: AssignableUser[]; error?: unknown }>();

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const { signal } = controller;

    async function load() {
      const items: AssignableUser[] = [];
      for (let page = 1; ; page++) {
        const data = await api.get<Paginated<AssignableUser>>("/users/assignable", {
          query: { page, limit: 100 },
          signal,
        });
        if (signal.aborted) return;
        items.push(...data.items);
        if (!data.items.length || page * data.limit >= data.total) break;
      }
      setResult({ items });
    }

    load().catch((error: unknown) => {
      if (!signal.aborted) setResult({ items: [], error });
    });
    return () => controller.abort();
  }, [enabled]);

  return {
    items: enabled ? (result?.items ?? []) : [],
    error: enabled ? result?.error : undefined,
    isLoading: enabled && !result,
  };
}
