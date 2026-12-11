"use client";

import { useState, type ReactNode } from "react";
import { getErrorMessage } from "@/lib/api/errors";
import { Button } from "./button";
import { Modal, ModalActions } from "./modal";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: ReactNode;
  /** Names the action: "Kaydı sil", not "Evet". */
  confirmLabel: string;
  variant?: "primary" | "danger";
  /** Close the dialog here on success. If it throws, the dialog stays open and shows the error. */
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
}

export function ConfirmDialog({ open, ...props }: ConfirmDialogProps) {
  return open ? <OpenConfirmDialog {...props} /> : null;
}

function OpenConfirmDialog({
  title,
  description,
  confirmLabel,
  variant = "danger",
  onConfirm,
  onClose,
}: Omit<ConfirmDialogProps, "open">) {
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm() {
    setIsPending(true);
    setError(null);
    try {
      await onConfirm();
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Modal open title={title} description={description} onClose={onClose} isBusy={isPending}>
      {error && (
        <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
      <ModalActions>
        <Button variant="secondary" disabled={isPending} onClick={onClose}>
          Vazgeç
        </Button>
        <Button variant={variant} isLoading={isPending} onClick={handleConfirm}>
          {confirmLabel}
        </Button>
      </ModalActions>
    </Modal>
  );
}
