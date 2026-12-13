"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api/client";
import type { Paginated } from "@/types/common";

// Selects have no pager. Follow the API's page size until all choices are available.
export function usePlantingOptions<T>(path: "/fields" | "/crop-types" | null) {
  const [result, setResult] = useState<{ path: string; items: T[]; error?: unknown }>();

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function load(url: string) {
      const items: T[] = [];
      for (let page = 1; ; page++) {
        const data = await api.get<Paginated<T>>(url, { query: { page, limit: 100 }, signal });
        if (signal.aborted) return;
        items.push(...data.items);
        if (!data.items.length || page * data.limit >= data.total) break;
      }
      setResult({ path: url, items });
    }
    load(path).catch((error: unknown) => {
      if (!signal.aborted) setResult({ path, items: [], error });
    });
    return () => controller.abort();
  }, [path]);

  const current = result?.path === path ? result : undefined;
  return { items: current?.items ?? [], error: current?.error, isLoading: !!path && !current };
}
