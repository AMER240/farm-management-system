"use client";

import { useCallback, useEffect, useState } from "react";
import { api, toQueryString, type QueryParams } from "./client";
import { ApiError } from "./errors";

interface Result<T> {
  path: string;
  url: string;
  version: number;
  data?: T;
  error?: ApiError;
}

/**
 * Loads a GET endpoint and reloads it when the path or query changes.
 * Pass `null` as the path to wait. Call `refetch` after a mutation.
 *
 * While another page or filter of the same path loads, `data` keeps the
 * previous result and `isLoading` is true.
 */
export function useApiQuery<T>(path: string | null, query?: QueryParams) {
  const url = path === null ? null : path + toQueryString(query);
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<Result<T> | null>(null);

  useEffect(() => {
    if (path === null || url === null) return;
    const controller = new AbortController();
    api.get<T>(url, { signal: controller.signal }).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ path, url, version, data });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        if (!(error instanceof ApiError)) console.error(error);
        setResult({
          path,
          url,
          version,
          error: error instanceof ApiError ? error : new ApiError(-1),
        });
      },
    );
    return () => controller.abort();
  }, [path, url, version]);

  const refetch = useCallback(() => setVersion((v) => v + 1), []);

  const isCurrent = result !== null && result.url === url && result.version === version;
  return {
    data: result?.path === path ? result?.data : undefined,
    error: isCurrent ? result.error : undefined,
    isLoading: url !== null && !isCurrent,
    refetch,
  };
}
