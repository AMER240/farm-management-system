"use client";

import { useState, type ReactNode } from "react";
import { Button } from "./button";
import { FormError } from "./form-error";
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
  const [error, setError] = useState<unknown>(null);

  async function handleConfirm() {
    setIsPending(true);
    setError(null);
    try {
      await onConfirm();
    } catch (caught) {
      setError(caught);
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Modal open title={title} description={description} onClose={onClose} isBusy={isPending}>
      <FormError error={error} />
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
