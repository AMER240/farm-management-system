"use client";

import { useState, type SubmitEvent } from "react";

export type FormErrors<V> = Partial<Record<keyof V, string>>;

interface UseFormOptions<V> {
  initialValues: V;
  /** Returns a message for each invalid field. */
  validate: (values: V) => FormErrors<V>;
  /** Runs only for valid values. If it throws, the error ends up in `submitError`. */
  onSubmit: (values: V) => Promise<void>;
}

/**
 * State for a form of text inputs and selects. Spread `bind("name")` into
 * <Input>, <Select> or <Textarea>, and show `submitError` with <FormError>.
 */
export function useForm<V extends Record<string, string>>({
  initialValues,
  validate,
  onSubmit,
}: UseFormOptions<V>) {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState<FormErrors<V>>({});
  const [submitError, setSubmitError] = useState<unknown>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function bind(name: keyof V & string) {
    return {
      name,
      value: values[name],
      error: errors[name],
      onChange: (event: { target: { value: string } }) => {
        // Read now: the updater below may run after the event is over.
        const { value } = event.target;
        setValues((current) => ({ ...current, [name]: value }));
        setErrors((current) => ({ ...current, [name]: undefined }));
      },
    };
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validate(values);
    setErrors(found);
    setSubmitError(null);
    if (Object.values(found).some(Boolean)) return;

    setIsSubmitting(true);
    try {
      await onSubmit(values);
    } catch (caught) {
      setSubmitError(caught);
    } finally {
      setIsSubmitting(false);
    }
  }

  return { bind, submitError, isSubmitting, handleSubmit };
}
