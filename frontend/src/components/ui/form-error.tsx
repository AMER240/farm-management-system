import { ApiError, getErrorMessage } from "@/lib/api/errors";

/** Shows an API or form failure inside an open modal or form (toasts appear behind modals). */
export function FormError({ error }: { error: unknown }) {
  if (!error) return null;
  const details = error instanceof ApiError ? error.details : [];
  return (
    <div role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
      <p className="font-medium">{getErrorMessage(error)}</p>
      {details.length > 0 && (
        <p lang="en" className="mt-0.5 text-xs">
          {details.join("; ")}
        </p>
      )}
    </div>
  );
}
