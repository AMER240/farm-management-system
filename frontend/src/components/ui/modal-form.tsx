import type { ReactNode, SubmitEvent } from "react";
import { Button } from "./button";
import { FormError } from "./form-error";
import { ModalActions } from "./modal";

interface ModalFormProps {
  /** These three come from useForm. */
  handleSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
  submitError: unknown;
  isSubmitting: boolean;
  submitLabel: string;
  onCancel: () => void;
  children: ReactNode;
}

/** Form inside a modal: the fields, then the server error, then cancel and submit. */
export function ModalForm({
  handleSubmit,
  submitError,
  isSubmitting,
  submitLabel,
  onCancel,
  children,
}: ModalFormProps) {
  return (
    // Validation messages come from useForm, not from the browser.
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-5">
      {children}
      <FormError error={submitError} />
      <ModalActions>
        <Button variant="secondary" disabled={isSubmitting} onClick={onCancel}>
          Vazgeç
        </Button>
        <Button type="submit" isLoading={isSubmitting}>
          {submitLabel}
        </Button>
      </ModalActions>
    </form>
  );
}
