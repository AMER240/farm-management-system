"use client";

import { CircleAlert, CircleCheck, X } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { cx } from "@/lib/cx";

interface ToastItem {
  id: number;
  kind: "success" | "error";
  message: string;
}

interface ToastApi {
  success: (message: string) => void;
  /** Stays until dismissed. Inside an open modal, show the error in the modal instead. */
  error: (message: string) => void;
}

const SUCCESS_DURATION_MS = 5000;
const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside <ToastProvider>");
  return context;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(0);

  const remove = useCallback(
    (id: number) => setToasts((current) => current.filter((toast) => toast.id !== id)),
    [],
  );

  const toastApi = useMemo<ToastApi>(() => {
    const add = (kind: ToastItem["kind"], message: string) => {
      const id = nextId.current++;
      setToasts((current) => [...current, { id, kind, message }]);
      if (kind === "success") setTimeout(() => remove(id), SUCCESS_DURATION_MS);
    };
    return {
      success: (message) => add("success", message),
      error: (message) => add("error", message),
    };
  }, [remove]);

  return (
    <ToastContext value={toastApi}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col gap-2 sm:left-auto sm:w-96"
      >
        {toasts.map((toast) => (
          <Toast key={toast.id} toast={toast} onDismiss={() => remove(toast.id)} />
        ))}
      </div>
    </ToastContext>
  );
}

function Toast({ toast, onDismiss }: { toast: ToastItem; onDismiss: () => void }) {
  const isError = toast.kind === "error";
  const Icon = isError ? CircleAlert : CircleCheck;
  return (
    <div
      role={isError ? "alert" : undefined}
      className="pointer-events-auto flex items-start gap-3 rounded-lg border border-line bg-surface p-3 shadow-lg"
    >
      <Icon
        aria-hidden
        className={cx("mt-0.5 size-5 shrink-0", isError ? "text-danger" : "text-success")}
      />
      <p className="min-w-0 flex-1 text-sm wrap-break-word">{toast.message}</p>
      <button
        type="button"
        aria-label="Bildirimi kapat"
        onClick={onDismiss}
        className="grid size-6 shrink-0 place-items-center rounded text-ink-muted hover:bg-canvas"
      >
        <X aria-hidden className="size-4" />
      </button>
    </div>
  );
}
