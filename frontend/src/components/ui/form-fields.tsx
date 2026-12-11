import { ChevronDown } from "lucide-react";
import { useId, type ComponentProps, type ReactNode } from "react";
import { cx } from "@/lib/cx";

// `className` on these fields applies to the wrapper, for use in form grids.

interface FieldProps {
  label: string;
  hint?: string;
  error?: string;
}

const controlClasses =
  "w-full rounded-md border bg-surface px-3 text-base text-ink placeholder:text-ink-muted disabled:bg-canvas disabled:text-ink-muted sm:text-sm";

/** Links the control to its label and message. */
function useField({ id, hint, error }: { id?: string; hint?: string; error?: string }) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const messageId = error || hint ? `${controlId}-message` : undefined;
  return {
    controlId,
    messageId,
    controlProps: {
      id: controlId,
      "aria-describedby": messageId,
      "aria-invalid": error ? true : undefined,
    },
    borderClass: error ? "border-danger" : "border-line-strong",
  };
}

interface FieldFrameProps extends FieldProps {
  controlId: string;
  messageId?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}

function FieldFrame({
  label,
  hint,
  error,
  controlId,
  messageId,
  required,
  className,
  children,
}: FieldFrameProps) {
  return (
    <div className={cx("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={controlId} className="text-sm font-medium">
        {label}
        {required && (
          <span aria-hidden className="text-danger">
            {" *"}
          </span>
        )}
      </label>
      {children}
      {messageId && (
        <p id={messageId} className={cx("text-sm", error ? "text-danger" : "text-ink-muted")}>
          {error || hint}
        </p>
      )}
    </div>
  );
}

export function Input({
  label,
  hint,
  error,
  className,
  ...props
}: FieldProps & ComponentProps<"input">) {
  const { controlId, messageId, controlProps, borderClass } = useField({
    id: props.id,
    hint,
    error,
  });
  return (
    <FieldFrame
      {...{ label, hint, error, controlId, messageId, className }}
      required={props.required}
    >
      <input {...props} {...controlProps} className={cx(controlClasses, borderClass, "h-11")} />
    </FieldFrame>
  );
}

export function Textarea({
  label,
  hint,
  error,
  className,
  ...props
}: FieldProps & ComponentProps<"textarea">) {
  const { controlId, messageId, controlProps, borderClass } = useField({
    id: props.id,
    hint,
    error,
  });
  return (
    <FieldFrame
      {...{ label, hint, error, controlId, messageId, className }}
      required={props.required}
    >
      <textarea
        rows={3}
        {...props}
        {...controlProps}
        className={cx(controlClasses, borderClass, "py-2.5")}
      />
    </FieldFrame>
  );
}

interface SelectProps extends FieldProps, Omit<ComponentProps<"select">, "children"> {
  options: readonly { value: string; label: string }[];
  /** Adds a first option with an empty value, e.g. "Tümü" or "Seçin". */
  placeholder?: string;
}

export function Select({
  label,
  hint,
  error,
  className,
  options,
  placeholder,
  ...props
}: SelectProps) {
  const { controlId, messageId, controlProps, borderClass } = useField({
    id: props.id,
    hint,
    error,
  });
  return (
    <FieldFrame
      {...{ label, hint, error, controlId, messageId, className }}
      required={props.required}
    >
      <div className="relative">
        <select
          {...props}
          {...controlProps}
          className={cx(controlClasses, borderClass, "h-11 appearance-none pr-9")}
        >
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-muted"
        />
      </div>
    </FieldFrame>
  );
}
