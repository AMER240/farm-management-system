"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/ui/states";

export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return <ErrorState error={error} onRetry={retry} />;
}
