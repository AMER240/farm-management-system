"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api/client";
import type { ArchivedFilter, Paginated } from "@/types/common";

// Selects have no pager. Follow the API's page size until all choices are available.
export function usePlantingOptions<T>(
  path: "/fields" | "/crop-types" | null,
  archived: ArchivedFilter = "false",
) {
  const key = path ? `${path}:${archived}` : null;
  const [result, setResult] = useState<{ key: string; items: T[]; error?: unknown }>();

  useEffect(() => {
    if (!path || !key) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function load(url: string, resultKey: string) {
      const items: T[] = [];
      for (let page = 1; ; page++) {
        const data = await api.get<Paginated<T>>(url, {
          query: { page, limit: 100, archived },
          signal,
        });
        if (signal.aborted) return;
        items.push(...data.items);
        if (!data.items.length || page * data.limit >= data.total) break;
      }
      setResult({ key: resultKey, items });
    }
    load(path, key).catch((error: unknown) => {
      if (!signal.aborted) setResult({ key, items: [], error });
    });
    return () => controller.abort();
  }, [path, archived, key]);

  const current = result?.key === key ? result : undefined;
  return { items: current?.items ?? [], error: current?.error, isLoading: !!key && !current };
}
