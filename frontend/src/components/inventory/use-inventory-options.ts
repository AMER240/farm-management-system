"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api/client";
import type { ArchivedFilter, Paginated } from "@/types/common";
import type { InventoryItem } from "@/types/inventory";

/**
 * Loads every page of `/inventory/items` for select dropdowns (movement filter
 * and movement form), keeping previous items visible during refetch.
 */
export function useInventoryOptions(
  enabled = true,
  archived: ArchivedFilter = "false",
) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{
    version: number;
    archived: ArchivedFilter;
    items: InventoryItem[];
    error?: unknown;
  }>();

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const { signal } = controller;

    async function load() {
      const items: InventoryItem[] = [];
      for (let page = 1; ; page++) {
        const data = await api.get<Paginated<InventoryItem>>("/inventory/items", {
          query: { page, limit: 100, archived },
          signal,
        });
        if (signal.aborted) return;
        items.push(...data.items);
        if (!data.items.length || page * data.limit >= data.total) break;
      }
      setResult({ version, archived, items });
    }

    load().catch((error: unknown) => {
      if (!signal.aborted) setResult({ version, archived, items: [], error });
    });
    return () => controller.abort();
  }, [enabled, archived, version]);

  const refetch = useCallback(() => setVersion((v) => v + 1), []);
  const isCurrent =
    result !== undefined && result.version === version && result.archived === archived;

  return {
    items: result?.items ?? [],
    error: isCurrent ? result.error : undefined,
    isLoading: enabled && !isCurrent,
    refetch,
  };
}
