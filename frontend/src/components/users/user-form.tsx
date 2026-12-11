"use client";

import { useState, type SubmitEvent } from "react";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Input, Select } from "@/components/ui/form-fields";
import { ModalActions } from "@/components/ui/modal";
import { api } from "@/lib/api/client";
import { roleLabels, toOptions } from "@/lib/labels";
import type { Role, User, UserInput } from "@/types/users";

type Values = { name: string; email: string; role: Role | ""; password: string };
type Errors = Partial<Record<keyof Values, string>>;

const roleOptions = toOptions(roleLabels);

function validate(values: Values, isNew: boolean): Errors {
  const errors: Errors = {};
  if (!values.name.trim()) errors.name = "Ad girin.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
    errors.email = "Geçerli bir e-posta adresi girin, örneğin ad@ciftlik.com.";
  }
  if (!values.role) errors.role = "Rol seçin.";
  if (isNew && !values.password) errors.password = "Şifre girin.";
  return errors;
}

/** Only what differs from the saved user, so that saving does not undo someone else's edit. */
function getChanges(user: User, input: UserInput): Partial<UserInput> {
  return {
    ...(input.name !== user.name && { name: input.name }),
    ...(input.email !== user.email && { email: input.email }),
    ...(input.role !== user.role && { role: input.role }),
    ...(input.password && { password: input.password }),
  };
}

interface UserFormProps {
  /** The user to edit, or undefined to create one. */
  user?: User;
  onSaved: (user: User) => void;
  onCancel: () => void;
}

export function UserForm({ user, onSaved, onCancel }: UserFormProps) {
  const [values, setValues] = useState<Values>({
    name: user?.name ?? "",
    email: user?.email ?? "",
    role: user?.role ?? "",
    password: "",
  });
  const [errors, setErrors] = useState<Errors>({});
  const [submitError, setSubmitError] = useState<unknown>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const bind = (name: keyof Values) => ({
    name,
    value: values[name],
    error: errors[name],
    onChange: (event: { target: { value: string } }) => {
      setValues((current) => ({ ...current, [name]: event.target.value }));
      setErrors((current) => ({ ...current, [name]: undefined }));
    },
  });

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validate(values, !user);
    setErrors(found);
    setSubmitError(null);
    if (Object.keys(found).length > 0) return;

    const input: UserInput = {
      name: values.name.trim(),
      email: values.email.trim().toLowerCase(),
      role: values.role as Role,
      password: values.password,
    };
    setIsSubmitting(true);
    try {
      onSaved(
        user
          ? await api.patch<User>(`/users/${user.id}`, getChanges(user, input))
          : await api.post<User>("/users", input),
      );
    } catch (caught) {
      setSubmitError(caught);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-5">
      <Input label="Ad soyad" required autoComplete="off" {...bind("name")} />
      <Input label="E-posta" type="email" required autoComplete="off" {...bind("email")} />
      <Select label="Rol" required placeholder="Seçin" options={roleOptions} {...bind("role")} />
      <Input
        label={user ? "Yeni şifre" : "Şifre"}
        type="password"
        required={!user}
        autoComplete="new-password"
        hint={user ? "Boş bırakırsanız şifre değişmez." : undefined}
        {...bind("password")}
      />
      <FormError error={submitError} />
      <ModalActions>
        <Button variant="secondary" disabled={isSubmitting} onClick={onCancel}>
          Vazgeç
        </Button>
        <Button type="submit" isLoading={isSubmitting}>
          {user ? "Değişiklikleri kaydet" : "Kullanıcı ekle"}
        </Button>
      </ModalActions>
    </form>
  );
}
