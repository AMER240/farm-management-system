import { ApiError, getErrorMessage } from "@/lib/api/errors";

/** Why saving failed. Goes above the buttons of a form or modal; renders nothing without an error. */
export function FormError({ error }: { error: unknown }) {
  if (!error) return null;
  const details = error instanceof ApiError ? error.details : [];
  return (
    <div role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
      <p>{getErrorMessage(error)}</p>
      {details.length > 0 && <p lang="en">{details.join("; ")}</p>}
    </div>
  );
}
