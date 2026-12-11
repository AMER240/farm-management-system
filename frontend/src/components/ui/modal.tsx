"use client";

import { X } from "lucide-react";
import { useId, useLayoutEffect, useRef, type ReactNode } from "react";

interface ModalProps {
  open: boolean;
  /** Called for the close button and Escape. Clicking outside does not close, so typed text is safe. */
  onClose: () => void;
  title: string;
  description?: ReactNode;
  /** Blocks closing, e.g. while a request runs. */
  isBusy?: boolean;
  children?: ReactNode;
}

/**
 * Dialog on the native <dialog>, which traps focus and restores it on close.
 * Content unmounts when closed, so forms inside start fresh each time.
 */
export function Modal({ open, ...props }: ModalProps) {
  return open ? <OpenModal {...props} /> : null;
}

function OpenModal({
  onClose,
  title,
  description,
  isBusy = false,
  children,
}: Omit<ModalProps, "open">) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        // Ignore cancel events bubbling from inside, e.g. a dismissed file picker.
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        if (!isBusy) onClose();
      }}
      onClose={(event) => {
        // The browser may close the dialog without a cancel event. If it is
        // open again, this is a late event from Strict Mode's extra cleanup.
        if (event.target === event.currentTarget && !event.currentTarget.open) onClose();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl bg-surface text-ink shadow-2xl backdrop:bg-soil/55"
    >
      <div className="relative flex flex-col gap-5 p-5 sm:p-6">
        <div className="flex flex-col gap-1 pr-10">
          <h2 id={titleId} className="text-lg font-semibold">
            {title}
          </h2>
          {description && (
            <p id={descriptionId} className="text-sm text-ink-muted">
              {description}
            </p>
          )}
        </div>
        {children}
        {/* Last in the DOM so the dialog opens with focus on its first field. */}
        <button
          type="button"
          aria-label="Kapat"
          disabled={isBusy}
          onClick={onClose}
          className="absolute top-3 right-3 grid size-10 place-items-center rounded-md text-ink-muted hover:bg-canvas disabled:opacity-55"
        >
          <X aria-hidden className="size-5" />
        </button>
      </div>
    </dialog>
  );
}

/** Right-aligned row for the buttons at the end of a modal or form. */
export function ModalActions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap justify-end gap-2">{children}</div>;
}
